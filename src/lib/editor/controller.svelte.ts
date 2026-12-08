import { EMPTY_DIAGRAM_XML } from '../bpmn/emptyDiagram';
import { elementLabel, isProcess, isSequenceFlow, isUserTask } from '../bpmn/labels';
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
  name: string;
  documentation: string;
  isProcess: boolean;
  isExecutable: boolean;
  isUserTask: boolean;
  isSequenceFlow: boolean;
  assignee: string;
  candidateGroups: string;
  condition: string;
}

export type AutosaveState = 'idle' | 'saving' | 'saved' | 'error';
export type EditorStatus = 'loading' | 'ready' | 'error';

class EditorController {
  #modeler: Modeler | null = null;
  #selected: BpmnElement | null = null;
  #fileHandle: FileSystemFileHandle | null = null;
  #saveTimer: ReturnType<typeof setTimeout> | null = null;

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

  async init(container: HTMLElement): Promise<void> {
    if (this.#modeler) return;
    this.status = 'loading';
    try {
      const { createModeler } = await import('../bpmn/modeler');
      const modeler = createModeler(container);
      this.#modeler = modeler;
      this.#wire(modeler);

      const stored = await loadDocument();
      this.fileName = stored?.name ?? 'process.bpmn';
      this.lastSavedAt = stored?.updatedAt ?? null;
      await modeler.importXML(stored?.xml ?? EMPTY_DIAGRAM_XML);
      this.#fit();
      this.status = 'ready';
      this.#refresh();
    } catch (error) {
      this.status = 'error';
      this.error = message(error);
    }
  }

  destroy(): void {
    if (this.#saveTimer) clearTimeout(this.#saveTimer);
    this.#modeler?.destroy();
    this.#modeler = null;
    this.#selected = null;
  }

  async newDiagram(): Promise<void> {
    if (this.dirty && !window.confirm('Отменить несохранённые изменения?')) return;
    this.#fileHandle = null;
    this.fileName = 'process.bpmn';
    await this.#import(EMPTY_DIAGRAM_XML);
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
      this.dirty = false;
    } catch (error) {
      this.error = message(error);
    }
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
    this.elementCount = getService(this.#modeler, 'elementRegistry')
      .getAll()
      .filter((element: { parent?: unknown }) => Boolean(element.parent)).length;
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
      name: bo.name ?? '',
      documentation: readDocumentation(bo),
      isProcess: isProcess(element.type),
      isExecutable: Boolean(bo.isExecutable),
      isUserTask: isUserTask(element.type),
      isSequenceFlow: isSequenceFlow(element.type),
      assignee: readAssignee(bo),
      candidateGroups: readCandidateGroups(bo),
      condition: readCondition(bo)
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
}

export const editor = new EditorController();

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}