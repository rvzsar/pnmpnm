import { EMPTY_DIAGRAM_XML } from '../bpmn/emptyDiagram';
import { elementDescription, elementLabel, gatewayKind, isProcess, isSequenceFlow, isUserTask } from '../bpmn/labels';
import { checkQuality, type QualityCheck } from '../bpmn/quality';
import { findTemplate } from '../bpmn/templates';
import type { Modeler } from '../bpmn/modeler';
import { getService } from '../bpmn/service';
import { readAssignee, readCandidateGroups, readCondition, readDocumentation } from '../bpmn/properties';
import type { BpmnBusinessObject, BpmnElement } from '../bpmn/types';
import { downloadBlob, downloadText, openBpmnFile, saveBpmnFile } from '../files/fileAccess';
import { cleanBpmnSvg, svgToPng } from '../files/imageExport';
import { baseName } from '../files/fileName';
import { loadDocument, saveDocument } from '../storage/autosave';

export interface SelectionSnapshot {
  id: string;
  type: string;
  typeLabel: string;
  description: string;
  name: string;
  documentation: string;
  isProcess: boolean;
  isExecutable: boolean;
  isUserTask: boolean;
  isSequenceFlow: boolean;
  assignee: string;
  candidateGroups: string;
  condition: string;
  isGateway: boolean;
  gatewayType: string;
  outgoingCount: number;
}

type FlowElement = BpmnElement & {
  incoming?: BpmnElement[];
  outgoing?: BpmnElement[];
};

export type AutosaveState = 'idle' | 'saving' | 'saved' | 'error';
export type EditorStatus = 'loading' | 'ready' | 'error';

class EditorController {
  #modeler: Modeler | null = null;
  #selected: BpmnElement | null = null;
  #fileHandle: FileSystemFileHandle | null = null;
  #saveTimer: ReturnType<typeof setTimeout> | null = null;
  #paletteButton: HTMLButtonElement | null = null;
  #popupObserver: MutationObserver | null = null;

  selection = $state<SelectionSnapshot | null>(null);
  canUndo = $state(false);
  canRedo = $state(false);
  dirty = $state(false);
  fileName = $state('process.bpmn');
  status = $state<EditorStatus>('loading');
  autosave = $state<AutosaveState>('idle');
  error = $state<string | null>(null);
  elementCount = $state(0);
  zoom = $state(1);
  lastSavedAt = $state<number | null>(null);
  simulationActive = $state(false);
  welcomeVisible = $state(false);
  quality = $state<QualityCheck[]>([]);
  tourVisible = $state(false);
  tourStep = $state(0);

  async init(container: HTMLElement): Promise<void> {
    if (this.#modeler) return;
    this.status = 'loading';
    try {
      const { createModeler } = await import('../bpmn/modeler');
      const modeler = createModeler(container);
      this.#modeler = modeler;
      this.#wire(modeler);
      this.#initPalette(container);

      const stored = await loadDocument();
      this.fileName = stored?.name ?? 'process.bpmn';
      this.lastSavedAt = stored?.updatedAt ?? null;
      await modeler.importXML(stored?.xml ?? EMPTY_DIAGRAM_XML);
      this.#fit();
      this.status = 'ready';
      this.#refresh();

      const meaningful = getService<any>(modeler, 'elementRegistry')
        .getAll()
        .some((element: { parent?: unknown }) => Boolean(element.parent));
      this.welcomeVisible = !stored || !meaningful;
    } catch (error) {
      this.status = 'error';
      this.error = message(error);
    }
  }

  destroy(): void {
    if (this.#saveTimer) clearTimeout(this.#saveTimer);
    this.#paletteButton?.remove();
    this.#paletteButton = null;
    this.#popupObserver?.disconnect();
    this.#popupObserver = null;
    this.#modeler?.destroy();
    this.#modeler = null;
    this.#selected = null;
  }

  async newDiagram(): Promise<void> {
    if (this.dirty && !window.confirm('Отменить несохранённые изменения?')) return;
    this.#fileHandle = null;
    this.fileName = 'process.bpmn';
    await this.#import(EMPTY_DIAGRAM_XML);
    this.welcomeVisible = true;
    this.dirty = false;
  }

  async open(): Promise<void> {
    if (this.dirty && !window.confirm('Отменить несохранённые изменения?')) return;
    try {
      const file = await openBpmnFile();
      if (!file) return;
      await this.#import(file.text);
      this.#fileHandle = file.handle ?? null;
      this.fileName = file.name;
      this.welcomeVisible = false;
      this.dirty = false;
    } catch (error) {
      this.error = message(error);
    }
  }

  async loadTemplate(id: string): Promise<void> {
    const template = findTemplate(id);
    if (!template) return;
    await this.#import(template.xml);
    this.fileName = template.fileName;
    this.welcomeVisible = false;
    this.dirty = true;
  }

  dismissWelcome(): void {
    this.welcomeVisible = false;
    this.startTour();
  }

  startTour(): void {
    if (readTourSeen()) return;
    this.tourVisible = true;
    this.tourStep = 0;
  }

  nextTourStep(): void {
    if (this.tourStep >= 2) {
      this.dismissTour();
      return;
    }
    this.tourStep += 1;
  }

  dismissTour(): void {
    this.tourVisible = false;
    writeTourSeen();
  }

  async save(): Promise<void> {
    if (!this.#modeler) return;
    try {
      const xml = await this.#exportXML();
      const result = await saveBpmnFile(xml, this.fileName, this.#fileHandle);
      if (!result) return;
      if (result.handle) this.#fileHandle = result.handle;
      this.fileName = result.name;
      this.dirty = false;
    } catch (error) {
      this.error = message(error);
    }
  }

  async exportSvg(): Promise<void> {
    if (!this.#modeler) return;
    try {
      const { svg } = await this.#modeler.saveSVG();
      downloadText(cleanBpmnSvg(svg ?? ''), `${baseName(this.fileName)}.svg`, 'image/svg+xml');
    } catch (error) {
      this.error = message(error);
    }
  }

  async exportPng(): Promise<void> {
    if (!this.#modeler) return;
    try {
      const { svg } = await this.#modeler.saveSVG();
      const png = await svgToPng(cleanBpmnSvg(svg ?? ''), 2);
      downloadBlob(png, `${baseName(this.fileName)}.png`);
    } catch (error) {
      this.error = message(error);
    }
  }

  undo(): void {
    if (!this.#modeler || this.simulationActive) return;
    getService(this.#modeler, 'commandStack').undo();
  }

  redo(): void {
    if (!this.#modeler || this.simulationActive) return;
    getService(this.#modeler, 'commandStack').redo();
  }

  toggleSimulation(): void {
    if (!this.#modeler) return;
    getService<{ toggleMode: (active?: boolean) => void }>(this.#modeler, 'toggleMode').toggleMode();
  }

  quickAppendTask(): void {
    const source = this.#selected as (BpmnElement & {
      x?: number;
      y?: number;
      width?: number;
      height?: number;
    }) | null;

    if (!source || this.simulationActive || !this.#modeler || source.type === 'bpmn:EndEvent') return;

    try {
      const elementFactory = getService<any>(this.#modeler, 'elementFactory');
      const modeling = getService<any>(this.#modeler, 'modeling');
      const selection = getService<any>(this.#modeler, 'selection');
      const directEditing = getService<any>(this.#modeler, 'directEditing');

      const shape = elementFactory.createShape({ type: 'bpmn:Task' });
      shape.businessObject.name = this.#suggestName('bpmn:Task');

      const created = modeling.appendShape(source, shape, {
        x: (source.x ?? 0) + (source.width ?? 0) + 80,
        y: (source.y ?? 0) + ((source.height ?? 0) - 80) / 2
      });

      if (created) {
        selection.select(created);
        directEditing.activate(created);
      }
    } catch {
      // Some elements cannot have an appended task; keep the shortcut silent.
    }
  }

  setGatewayType(kind: string): void {
    const element = this.#selected;
    if (!element || this.simulationActive || !this.#modeler) return;

    const type =
      kind === 'parallel'
        ? 'bpmn:ParallelGateway'
        : kind === 'inclusive'
          ? 'bpmn:InclusiveGateway'
          : 'bpmn:ExclusiveGateway';

    if (element.type === type) return;

    const bpmnReplace = getService<any>(this.#modeler, 'bpmnReplace');
    const replacement = bpmnReplace.replaceElement(element, { type });
    const next = replacement ?? getService<any>(this.#modeler, 'elementRegistry').get(element.id);

    if (next) {
      this.#selected = next;
      this.selection = this.#snapshot(next);
    }
  }

  labelBranches(): void {
    const element = this.#selected;
    if (!element || this.simulationActive) return;
    const outgoing = (element as FlowElement).outgoing ?? [];
    if (outgoing.length !== 2) return;
    const modeling = this.#modeling();
    modeling.updateProperties(outgoing[0], { name: 'Да' });
    modeling.updateProperties(outgoing[1], { name: 'Нет' });
  }

  zoomIn(): void {
    this.#zoomBy(1.2);
  }

  zoomOut(): void {
    this.#zoomBy(1 / 1.2);
  }

  fit(): void {
    this.#fit();
  }

  updateName(value: string): void {
    this.#update((element) => this.#modeling().updateProperties(element, { name: value }));
  }

  updateDocumentation(value: string): void {
    this.#update((element) => {
      const moddle = getService(this.#modeler!, 'moddle');
      const documentation = value
        ? [moddle.create('bpmn:Documentation', { text: value })]
        : [];
      this.#modeling().updateProperties(element, { documentation });
    });
  }

  updateExecutable(value: boolean): void {
    this.#update((element) => this.#modeling().updateProperties(element, { isExecutable: value }));
  }

  updateAssignee(value: string): void {
    this.#update((element) =>
      this.#modeling().updateProperties(element, { assignee: value || undefined })
    );
  }

  updateCandidateGroups(value: string): void {
    this.#update((element) =>
      this.#modeling().updateProperties(element, { candidateGroups: value || undefined })
    );
  }

  updateCondition(value: string): void {
    this.#update((element) => {
      const moddle = getService(this.#modeler!, 'moddle');
      const conditionExpression = value
        ? moddle.create('bpmn:FormalExpression', { body: value })
        : undefined;
      this.#modeling().updateProperties(element, { conditionExpression });
    });
  }

  #wire(modeler: Modeler): void {
    const eventBus = getService(modeler, 'eventBus');

    eventBus.on('selection.changed', (event: { newSelection: BpmnElement[] }) => {
      const element = event.newSelection[0] ?? null;
      this.#selected = element;
      this.selection = element ? this.#snapshot(element) : null;
    });

    eventBus.on('commandStack.changed', () => {
      this.#refresh();
      this.dirty = true;
      this.#scheduleAutosave();
    });

    eventBus.on('canvas.viewbox.changed', () => {
      this.zoom = getService(modeler, 'canvas').zoom();
    });

    eventBus.on('tokenSimulation.toggleMode', (event: { active: boolean }) => {
      this.simulationActive = event.active;
    });

    eventBus.on('popupMenu.opened', () => this.#localizePopup());
    eventBus.on('popupMenu.closed', () => {
      this.#popupObserver?.disconnect();
      this.#popupObserver = null;
    });

    eventBus.on('create.start', (event: { elements: BpmnElement[] }) => {
      for (const element of event.elements) {
        const bo = element.businessObject as BpmnBusinessObject;
        if (bo.name) continue;
        bo.name = this.#suggestName(element.type);
      }
    });
  }

  async #import(xml: string): Promise<void> {
    if (!this.#modeler) return;
    this.#stopSimulation();
    this.status = 'loading';
    this.error = null;
    try {
      await this.#modeler.importXML(xml);
      this.#selected = null;
      this.selection = null;
      this.#fit();
      this.#refresh();
      this.status = 'ready';
      this.dirty = true;
      this.#scheduleAutosave();
    } catch (error) {
      this.status = 'error';
      this.error = message(error);
    }
  }

  async #exportXML(): Promise<string> {
    const { xml } = await this.#modeler!.saveXML({ format: true });
    return xml ?? '';
  }

  #scheduleAutosave(): void {
    if (this.#saveTimer) clearTimeout(this.#saveTimer);
    this.#saveTimer = setTimeout(() => {
      void this.#autosave();
    }, 900);
  }

  async #autosave(): Promise<void> {
    if (!this.#modeler) return;
    this.autosave = 'saving';
    try {
      const xml = await this.#exportXML();
      const updatedAt = Date.now();
      await saveDocument({ xml, name: this.fileName, updatedAt });
      this.lastSavedAt = updatedAt;
      this.autosave = 'saved';
    } catch (error) {
      this.autosave = 'error';
      this.error = message(error);
    }
  }

  #refresh(): void {
    if (!this.#modeler) return;
    const commandStack = getService(this.#modeler, 'commandStack');
    this.canUndo = commandStack.canUndo();
    this.canRedo = commandStack.canRedo();
    const registry = getService<any>(this.#modeler, 'elementRegistry');
    this.elementCount = registry
      .getAll()
      .filter((element: { parent?: unknown }) => Boolean(element.parent)).length;
    this.quality = checkQuality(registry.getAll());
  }

  #fit(): void {
    if (!this.#modeler) return;
    const canvas = getService(this.#modeler, 'canvas');
    canvas.zoom('fit-viewport');
    this.zoom = canvas.zoom();
  }

  #zoomBy(factor: number): void {
    if (!this.#modeler) return;
    const canvas = getService(this.#modeler, 'canvas');
    const next = Math.min(4, Math.max(0.2, canvas.zoom() * factor));
    canvas.zoom(next);
    this.zoom = next;
  }

  #snapshot(element: BpmnElement): SelectionSnapshot {
    const bo = element.businessObject as BpmnBusinessObject;
    return {
      id: element.id,
      type: element.type,
      typeLabel: elementLabel(element.type),
      description: elementDescription(element.type),
      name: bo.name ?? '',
      documentation: readDocumentation(bo),
      isProcess: isProcess(element.type),
      isExecutable: Boolean(bo.isExecutable),
      isUserTask: isUserTask(element.type),
      isSequenceFlow: isSequenceFlow(element.type),
      assignee: readAssignee(bo),
      candidateGroups: readCandidateGroups(bo),
      condition: readCondition(bo),
      isGateway: element.type.endsWith('Gateway'),
      gatewayType: gatewayKind(element.type),
      outgoingCount: (element as FlowElement).outgoing?.length ?? 0
    };
  }

  #stopSimulation(): void {
    if (!this.simulationActive || !this.#modeler) return;
    getService<{ toggleMode: (active?: boolean) => void }>(this.#modeler, 'toggleMode').toggleMode(false);
  }

  #update(mutator: (element: BpmnElement) => void): void {
    const element = this.#selected;
    if (!element || this.simulationActive) return;
    mutator(element);
    this.selection = this.#snapshot(element);
  }

  #modeling(): any {
    return getService(this.#modeler!, 'modeling');
  }

  #initPalette(container: HTMLElement): void {
    const palette = container.querySelector<HTMLElement>('.djs-palette');
    if (!palette) return;

    let simple = readSimplePalette();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'palette-mode-toggle';

    const apply = () => {
      palette.classList.toggle('simple-mode', simple);
      button.textContent = simple ? 'Все' : 'Базовые';
      button.title = simple ? 'Показать все элементы' : 'Оставить базовые элементы';
      button.setAttribute('aria-pressed', String(!simple));
    };

    button.addEventListener('click', () => {
      simple = !simple;
      writeSimplePalette(simple);
      apply();
    });

    palette.appendChild(button);
    this.#paletteButton = button;
    apply();
  }

  #localizePopup(): void {
    const popup = document.querySelector<HTMLElement>('.djs-popup');
    if (!popup) return;

    const apply = () => {
      const input = popup.querySelector<HTMLInputElement>('.djs-popup-search input');
      if (input?.getAttribute('aria-label') === 'Search') input.setAttribute('aria-label', 'Поиск');

      const list = popup.querySelector('[role="listbox"]');
      if (list?.getAttribute('aria-label') === 'Results') list.setAttribute('aria-label', 'Результаты');

      const count = popup.querySelector('.djs-popup-search-count');
      if (count?.textContent) {
        count.textContent = count.textContent.replace(/(\d+)\s+results?\s+found/, (_, amount: string) => `Найдено: ${amount}`);
      }

      const docs = popup.querySelector<HTMLElement>('.djs-popup-footer-docs');
      if (docs) {
        docs.setAttribute('aria-label', 'Открыть документацию по элементу');
        for (const node of docs.childNodes) {
          if (node.nodeType === 3 && node.textContent?.includes('Open entry documentation')) {
            node.textContent = node.textContent.replace('Open entry documentation', 'Открыть документацию');
          }
        }
      }
    };

    apply();
    this.#popupObserver?.disconnect();
    this.#popupObserver = new MutationObserver(apply);
    this.#popupObserver.observe(popup, { childList: true, subtree: true, characterData: true });
  }

  #suggestName(type: string): string {
    const registry = getService<any>(this.#modeler!, 'elementRegistry');
    const existing = registry
      .getAll()
      .filter((element: { parent?: unknown; type?: string }) => element.parent && element.type === type).length;
    const base = SUGGESTED_NAMES[type] ?? elementLabel(type);
    const index = existing + 1;

    if ((type === 'bpmn:StartEvent' || type === 'bpmn:EndEvent') && index === 1) {
      return base;
    }

    return `${base} ${index}`;
  }
}

export const editor = new EditorController();

const SUGGESTED_NAMES: Record<string, string> = {
  'bpmn:StartEvent': 'Старт',
  'bpmn:EndEvent': 'Финиш',
  'bpmn:ExclusiveGateway': 'Развилка',
  'bpmn:ParallelGateway': 'Параллельная развилка',
  'bpmn:InclusiveGateway': 'Развилка по условиям',
  'bpmn:EventBasedGateway': 'Развилка по событию',
  'bpmn:Task': 'Задача',
  'bpmn:UserTask': 'Пользовательская задача',
  'bpmn:ServiceTask': 'Сервисная задача',
  'bpmn:ScriptTask': 'Скрипт-задача',
  'bpmn:SubProcess': 'Подпроцесс',
  'bpmn:Participant': 'Пул',
  'bpmn:Lane': 'Дорожка',
  'bpmn:IntermediateCatchEvent': 'Событие',
  'bpmn:IntermediateThrowEvent': 'Событие',
  'bpmn:BoundaryEvent': 'Граничное событие',
  'bpmn:DataObjectReference': 'Данные',
  'bpmn:DataStoreReference': 'Хранилище',
  'bpmn:TextAnnotation': 'Аннотация',
  'bpmn:Group': 'Группа'
};

function readSimplePalette(): boolean {
  try {
    return localStorage.getItem('bpm.palette.simple') !== 'false';
  } catch {
    return true;
  }
}

function writeSimplePalette(simple: boolean): void {
  try {
    localStorage.setItem('bpm.palette.simple', String(simple));
  } catch {
    // localStorage may be unavailable in private mode; the UI still works.
  }
}

function readTourSeen(): boolean {
  try {
    return localStorage.getItem('bpm.tour.seen') === 'true';
  } catch {
    return true;
  }
}

function writeTourSeen(): void {
  try {
    localStorage.setItem('bpm.tour.seen', 'true');
  } catch {
    // ignore
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}