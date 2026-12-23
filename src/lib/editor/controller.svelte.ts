import { EMPTY_DIAGRAM_XML } from '../bpmn/emptyDiagram';
import { elementDescription, elementLabel, gatewayKind, isProcess, isSequenceFlow, isUserTask } from '../bpmn/labels';
import { checkQuality, type QualityCheck } from '../bpmn/quality';
import type { SearchEntry } from '../bpmn/search';
import { findTemplate } from '../bpmn/templates';
import type { Modeler } from '../bpmn/modeler';
import { getService } from '../bpmn/service';
import {
  BpmnParseError,
  parseBpmnInWorker,
  shouldParseInWorker
} from '../bpmn/importDefinitions';
import { hydrateModdleGraph } from '../bpmn/hydrateDefinitions';
import { serializeModdleGraph, type SerializedDefinitions, type SerializedNode } from '../bpmn/moddleGraph';
import { buildProcessGraph } from '../processGraph/build';
import { buildIndex, buildSemanticStructure } from '../processGraph';
import type { ProcessGraph } from '../processGraph/types';
import { suggestNextSteps, type NextStep } from '../bpmn/nextSteps';
import { CanvasOverlays } from './canvasOverlays';
import { DocumentCommands } from './documentCommands';
import { SearchIndex } from './searchIndex';
import { message } from '../errors';
import { buildStructure, type StructureNode } from '../bpmn/structure';
import { diffOverviews, type DiffSummary } from '../overview/diff';
import { commands as registry, type CommandApi, type CommandContext } from './commands';
import { buildOverview } from '../overview/build';
import { parseXmlInMain } from '../bpmn/parseXmlInMain';
import { processToMarkdown, type DescriptionNode } from '../bpmn/description';
import { LARGE_DIAGRAM_LIMIT, openXml } from './importer';
import { updateBreadcrumbs } from '../bpmn/rootStack';
import type { OverviewData } from '../overview/types';
import { overviewToSvg } from '../overview/exportSvg';
import { readAssignee, readCandidateGroups, readCondition, readDocumentation } from '../bpmn/properties';
import type { BpmnBusinessObject, BpmnElement } from '../bpmn/types';
import { contentBounds } from '../minimap/geometry';
import { downloadBlob, downloadText, openBpmnFile, saveBpmnFile } from '../files/fileAccess';
import { cleanBpmnSvg, svgToPng } from '../files/imageExport';
import { baseName } from '../files/fileName';
import { describeHistory } from '../storage/historyLabels';
import {
  loadDocument,
  loadSnapshotByKey,
  loadSnapshots,
  saveDocument,
  type RecentDocument,
  type StoredSnapshot
} from '../storage/autosave';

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
export type Theme = 'light' | 'dark';

export interface Viewbox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type MinimapKind = 'task' | 'event' | 'gateway' | 'other';

export interface MinimapShape extends Viewbox {
  kind: MinimapKind;
}

export interface MinimapEdge {
  points: Array<{ x: number; y: number }>;
}

export interface MinimapSnapshot {
  version: number;
  viewbox: Viewbox;
  bounds: Viewbox | null;
  shapes: MinimapShape[];
  edges: MinimapEdge[];
}

type DiagramElement = BpmnElement & {
  parent?: unknown;
  labelTarget?: unknown;
  gfx?: Element;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  waypoints?: Array<{ x: number; y: number }>;
};

class EditorController {
  #modeler: Modeler | null = null;
  #selected: BpmnElement | null = null;
  #fileHandle: FileSystemFileHandle | null = null;
  #saveTimer: ReturnType<typeof setTimeout> | null = null;
  #idleAutosave: number | null = null;
  #autosaveQueue: Promise<void> = Promise.resolve();
  #paletteButton: HTMLButtonElement | null = null;
  #paletteSearch: HTMLInputElement | null = null;
  #coachTimer: ReturnType<typeof setTimeout> | null = null;
  #structureTimer: number | null = null;
  #structureIsIdle = false;
  #overlays: CanvasOverlays | null = null;
  #search: SearchIndex | null = null;
  #documents = new DocumentCommands({
    hasModeler: () => Boolean(this.#modeler),
    getDirty: () => this.dirty,
    getFileName: () => this.fileName,
    getRenameValue: () => this.renameValue,
    setFileName: (name: string) => {
      this.fileName = name;
    },
    setRenaming: (value: boolean) => {
      this.renaming = value;
    },
    setWelcome: (value: boolean) => {
      this.welcomeVisible = value;
    },
    setDirty: (value: boolean) => {
      this.dirty = value;
    },
    setError: (value: string | null) => {
      this.error = value;
    },
    setLastSavedAt: (value: number | null) => {
      this.lastSavedAt = value;
    },
    setRecent: (value: RecentDocument[]) => {
      this.recent = value;
    },
    setRecoveryVisible: (value: boolean) => {
      this.recoveryVisible = value;
    },
    clearFileHandle: () => {
      this.#fileHandle = null;
    },
    importXml: (xml: string) => this.#import(xml),
    confirm: (text: string) => window.confirm(text)
  });
  #popupObserver: MutationObserver | null = null;
  #searchIndexTimer: ReturnType<typeof setTimeout> | null = null;
  #storageAvailable = true;
  #rootElement: DiagramElement | null = null;
  #rootStack: DiagramElement[] = [];
  #searchResultFrame = 0;
  #decorated = new WeakMap<Element, string>();
  #lastElements: DiagramElement[] = [];
  #semanticGraph: ProcessGraph | null = null;
  #semanticSignature = '';
  #semanticVersion = 0;
  #viewportFrame = 0;
  #lastAutosavedVersion = -1;
  #overviewGraph: SerializedDefinitions | null = null;
  #overviewXml = '';
  #overviewQuality: QualityCheck[] = [];
  #overviewNodes = new Map<string, SerializedNode>();
  #overviewControls: {
    zoomIn: () => void;
    zoomOut: () => void;
    fit: () => void;
    focus: (id: string) => void;
    toPng: () => string | null;
  } | null = null;
  #minimapCache: {
    version: number;
    bounds: Viewbox | null;
    shapes: MinimapShape[];
    edges: MinimapEdge[];
  } = { version: -1, bounds: null, shapes: [], edges: [] };

  selection = $state<SelectionSnapshot | null>(null);
  selectionCount = $state(0);
  structureOpen = $state(false);
  structureLimit = $state(150);
  diffOpen = $state(false);
  diff = $state.raw<DiffSummary | null>(null);
  #diffIds: string[] = [];
  structure = $state.raw<StructureNode[]>([]);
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
  searchOpen = $state(false);
  searchQuery = $state('');
  searchResults = $state<SearchEntry[]>([]);
  searchIndex = $state(0);
  searchFocusToken = $state(0);
  viewport = $state<Viewbox>({ x: 0, y: 0, width: 0, height: 0 });
  diagramVersion = $state(0);
  theme = $state<Theme>(readTheme());
  breadcrumbs = $state<Array<{ id: string; name: string }>>([]);
  storageAvailable = $state(true);
  readOnly = $state(false);
  overviewMode = $state(false);
  overview = $state.raw<OverviewData | null>(null);
  overviewFocusId = $state('');
  overviewFocusToken = $state(0);
  importProgress = $state<{ stage: string; percent: number } | null>(null);
  recent = $state<RecentDocument[]>([]);
  commandOpen = $state(false);
  commands = registry;
  coach = $state<{ id: string; text: string } | null>(null);
  canvasMenuOpen = $state(false);
  canvasMenuQuery = $state('');
  canvasMenuIndex = $state(0);
  renaming = $state(false);
  renameValue = $state('');
  inspectorOpen = $state(false);
  inspectorPinned = $state(readInspectorPreference());
  historyOpen = $state(false);
  snapshots = $state<StoredSnapshot[]>([]);
  historyLabels = $state<string[]>([]);
  recoveryVisible = $state(false);
  recoveryAt = $state<number | null>(null);
  #readOnlyOptOut = false;

  /** Overview mode: hide labels before they become unreadable and paint-heavy. */
  get labelsHidden(): boolean {
    return this.elementCount > 200 && this.zoom < 0.45;
  }

  async init(container: HTMLElement): Promise<void> {
    if (this.#modeler) return;
    this.status = 'loading';
    try {
      const { createModeler } = await import('../bpmn/modeler');
      const modeler = createModeler(container);
      this.#modeler = modeler;
      this.#search = new SearchIndex(modeler);
      this.#overlays = new CanvasOverlays(modeler, {
        quickAppend: () => this.quickAppendTask(),
        nextStep: (action) => this.runNextStep(action),
        focusIssue: (id) => this.focusQualityIssue(id)
      });
      this.#wire(modeler);
      this.#initPalette(container);

      let stored: Awaited<ReturnType<typeof loadDocument>>;
      try {
        stored = await loadDocument();
      } catch {
        this.#storageAvailable = false;
        this.storageAvailable = false;
        this.autosave = 'error';
      }

      this.fileName = stored?.name ?? 'process.bpmn';
      this.lastSavedAt = stored?.updatedAt ?? null;
      await this.#openXml(stored?.xml ?? EMPTY_DIAGRAM_XML);
      this.status = 'ready';
      if (!this.overviewMode) {
        this.#fit();
        this.#refresh();
        this.#applyLargeDiagramGuard();
      }

      const meaningful = this.overviewMode
        ? (this.overview?.entries.length ?? 0) > 0
        : this.#lastElements.some((element) => Boolean(element.parent));
      this.welcomeVisible = !stored || !meaningful;
      this.inspectorOpen = this.inspectorPinned;
      await this.#documents.refreshRecent();
      if (stored) {
        this.recoveryVisible = true;
        this.recoveryAt = stored.updatedAt;
      }
    } catch (error) {
      this.status = 'error';
      this.error = message(error);
    }
  }

  destroy(): void {
    this.#cancelStructure();
    this.#clearDiffHighlight();
    if (this.#coachTimer) clearTimeout(this.#coachTimer);
    if (this.#saveTimer) clearTimeout(this.#saveTimer);
    if (this.#idleAutosave !== null) cancelIdleCallback(this.#idleAutosave);
    if (this.#searchIndexTimer) clearTimeout(this.#searchIndexTimer);
    if (this.#searchResultFrame) cancelAnimationFrame(this.#searchResultFrame);
    if (this.#viewportFrame) cancelAnimationFrame(this.#viewportFrame);
    this.#searchIndexTimer = null;
    this.#paletteButton?.remove();
    this.#paletteButton = null;
    this.#paletteSearch?.remove();
    this.#paletteSearch = null;
    this.#overlays?.clear();
    this.#popupObserver?.disconnect();
    this.#popupObserver = null;
    this.#modeler?.destroy();
    this.#modeler = null;
    this.#selected = null;
  }

  async newDiagram(): Promise<void> {
    if (!this.#modeler) {
      this.error = 'Редактор ещё загружается, попробуйте снова.';
      return;
    }
    if (this.dirty && !window.confirm('Отменить несохранённые изменения?')) return;
    this.#fileHandle = null;
    this.fileName = 'process.bpmn';
    await this.#import(EMPTY_DIAGRAM_XML);
    this.welcomeVisible = true;
    this.dirty = false;
  }

  async open(): Promise<void> {
    if (!this.#modeler) {
      this.error = 'Редактор ещё загружается, попробуйте снова.';
      return;
    }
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
    this.#fileHandle = null;
    this.fileName = template.fileName;
    this.welcomeVisible = false;
    this.dirty = true;
  }

  dismissRecovery(): void {
    this.recoveryVisible = false;
  }

  async discardRecovery(): Promise<void> {
    await this.#documents.discardRecovery();
  }

  async openRecent(name: string): Promise<void> {
    await this.#documents.openRecent(name);
  }

  async openDroppedFile(file: File): Promise<void> {
    await this.#documents.openDropped(file);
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
      const xml = this.overviewMode ? this.#overviewXml : await this.#exportXML();
      const result = await saveBpmnFile(xml, this.fileName, this.#fileHandle);
      if (!result) return;
      if (result.handle) this.#fileHandle = result.handle;
      this.fileName = result.name;
      this.dirty = false;
      this.error = null;
    } catch (error) {
      this.error = message(error);
    }
  }

  exportDescription(): void {
    if (!this.#modeler || this.overviewMode) {
      this.error = 'Описание доступно в режиме редактирования.';
      return;
    }
    const root = getService<any>(this.#modeler, 'canvas').getRootElement() as DiagramElement;
    const graph = this.#semanticGraph;
    const index = graph ? buildIndex(graph) : undefined;
    const rootNode = graph?.nodes.find((node) => node.id === root.id);
    const effectiveRootId = rootNode?.kind === 'participant' && rootNode.processRef
      ? rootNode.processRef
      : root.id;
    const nodes: DescriptionNode[] = graph && index
      ? graph.nodes
          .filter((node) => node.id === effectiveRootId || index.scopeOf(node.id) === effectiveRootId &&
            !['process', 'participant', 'lane', 'data', 'annotation'].includes(node.kind))
          .map((node) => ({
            id: node.id,
            name: node.name,
            type: node.type,
            documentation: node.documentation,
            incoming: [...node.incoming],
            outgoing: [...node.outgoing],
            default: node.defaultFlowId,
            role: node.role
          }))
      : [];
    downloadText(
      processToMarkdown(nodes, this.fileName),
      `${baseName(this.fileName)}.md`,
      'text/markdown'
    );
    this.error = null;
  }

  async exportSvg(): Promise<void> {
    if (this.overviewMode) {
      if (!this.overview) return;
      downloadText(
        overviewToSvg(this.overview),
        `${baseName(this.fileName)}.svg`,
        'image/svg+xml'
      );
      this.error = null;
      return;
    }
    if (!this.#modeler) return;
    try {
      const { svg } = await this.#modeler.saveSVG();
      downloadText(cleanBpmnSvg(svg ?? ''), `${baseName(this.fileName)}.svg`, 'image/svg+xml');
      this.error = null;
    } catch (error) {
      this.error = message(error);
    }
  }

  async exportPng(): Promise<void> {
    if (this.overviewMode) {
      const url = this.#overviewControls?.toPng();
      if (!url) {
        this.error = 'Не удалось подготовить PNG.';
        return;
      }
      const blob = await (await fetch(url)).blob();
      downloadBlob(blob, `${baseName(this.fileName)}.png`);
      this.error = null;
      return;
    }
    if (!this.#modeler) return;
    try {
      const { svg } = await this.#modeler.saveSVG();
      const png = await svgToPng(cleanBpmnSvg(svg ?? ''), 2);
      downloadBlob(png, `${baseName(this.fileName)}.png`);
      this.error = null;
    } catch (error) {
      this.error = message(error);
    }
  }

  undo(): void {
    if (!this.#modeler || this.simulationActive || this.readOnly) return;
    getService(this.#modeler, 'commandStack').undo();
  }

  redo(): void {
    if (!this.#modeler || this.simulationActive || this.readOnly) return;
    getService(this.#modeler, 'commandStack').redo();
  }

  allowEditing(): void {
    if (this.overviewMode) {
      void this.#leaveOverview();
      return;
    }
    this.#readOnlyOptOut = true;
    this.readOnly = false;
    this.#syncQuickAdd();
  }

  async #leaveOverview(): Promise<void> {
    if (!this.#modeler || !this.#overviewXml) return;
    this.status = 'loading';
    this.error = null;
    try {
      if (this.#overviewGraph) {
        try {
          await this.#importGraph(this.#overviewGraph);
        } catch (error) {
          console.warn('Cached worker import failed, retrying on the main thread.', error);
          await this.#modeler!.importXML(this.#overviewXml);
        }
      } else {
        await this.#modeler!.importXML(this.#overviewXml);
      }
      this.overviewMode = false;
      this.overview = null;
      this.#overviewGraph = null;
      this.#overviewXml = '';
      this.#overviewNodes.clear();
      this.#overviewControls = null;
      this.#selected = null;
      this.selection = null;
      this.#readOnlyOptOut = true;
      this.readOnly = false;
      this.#fit();
      this.#refresh();
      this.status = 'ready';
    } catch (error) {
      this.status = 'error';
      this.error = message(error);
    }
  }

  toggleSimulation(): void {
    if (this.overviewMode || !this.#modeler) return;
    getService<{ toggleMode: (active?: boolean) => void }>(this.#modeler, 'toggleMode').toggleMode();
  }

  #syncQuickAdd(element: BpmnElement | null = this.#selected): void {
    this.#overlays?.syncQuickAdd(
      element,
      this.selection,
      !this.readOnly && !this.simulationActive && !this.overviewMode
    );
  }

  #syncQuality(): void {
    this.#overlays?.syncQuality(this.quality, !this.overviewMode);
  }

  #appendShape(type: string): void {
    const source = this.#selected as (BpmnElement & {
      x?: number;
      y?: number;
      width?: number;
      height?: number;
    }) | null;

    if (!source || this.simulationActive || this.readOnly || !this.#modeler) return;
    if (source.type === 'bpmn:EndEvent') return;

    try {
      const elementFactory = getService<any>(this.#modeler, 'elementFactory');
      const modeling = getService<any>(this.#modeler, 'modeling');
      const selection = getService<any>(this.#modeler, 'selection');
      const directEditing = getService<any>(this.#modeler, 'directEditing');

      const shape = elementFactory.createShape({ type });
      shape.businessObject.name = this.#suggestName(type);

      const created = modeling.appendShape(source, shape, {
        x: (source.x ?? 0) + (source.width ?? 0) + 80,
        y: (source.y ?? 0) + ((source.height ?? 0) - 80) / 2
      });

      if (created) {
        selection.select(created);
        directEditing.activate(created);
      }
    } catch {
      // Some elements cannot accept an appended shape; keep the shortcut silent.
    }
  }

  createNode(type: string): void {
    if (!this.#modeler || this.readOnly || this.simulationActive || this.overviewMode) return;
    if (this.#selected?.type.endsWith('SequenceFlow')) {
      this.insertIntoFlow();
      return;
    }
    if (this.#selected) {
      this.#appendShape(type);
      return;
    }
    try {
      const viewbox = getService<any>(this.#modeler, 'canvas').viewbox();
      const shape = getService<any>(this.#modeler, 'elementFactory').createShape({ type });
      shape.businessObject.name = this.#suggestName(type);
      const created = this.#modeling().createShape(
        shape,
        { x: viewbox.x + viewbox.width / 2, y: viewbox.y + viewbox.height / 2 },
        this.#rootElement
      );
      if (created) getService<any>(this.#modeler, 'selection').select(created);
    } catch {
      // Cannot create in this context; leave the canvas unchanged.
    }
  }

  replaceSelected(type: string): void {
    const element = this.#selected;
    if (!element || !this.#modeler || this.readOnly || this.simulationActive || this.overviewMode) return;
    if (element.type === type) return;
    const next = getService<any>(this.#modeler, 'bpmnReplace').replaceElement(element, { type });
    if (next) {
      this.#selected = next;
      this.selection = this.#snapshot(next);
    }
  }

  quickAppendTask(): void {
    this.#appendShape('bpmn:Task');
  }

  runNextStep(action: NextStep['action']): void {
    switch (action) {
      case 'task':
        this.quickAppendTask();
        break;
      case 'gateway':
        this.appendGateway();
        break;
      case 'end':
        this.#appendShape('bpmn:EndEvent');
        break;
      case 'subprocess':
        this.#appendShape('bpmn:SubProcess');
        break;
      case 'open':
        this.openSubprocess();
        break;
      case 'insert':
        this.insertIntoFlow();
        break;
      case 'straighten':
        this.straightenConnection();
        break;
      case 'branches':
        this.labelBranches();
        break;
    }
  }

  alignSelection(alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'): void {
    const elements = this.#alignedSelection(2);
    if (!elements) return;
    const boxes = elements.map((element) => ({
      x: element.x ?? 0,
      y: element.y ?? 0,
      width: element.width ?? 0,
      height: element.height ?? 0
    }));
    const values: Record<string, number> = {
      left: Math.min(...boxes.map((box) => box.x)),
      right: Math.max(...boxes.map((box) => box.x + box.width)),
      top: Math.min(...boxes.map((box) => box.y)),
      bottom: Math.max(...boxes.map((box) => box.y + box.height)),
      center:
        boxes.reduce((sum, box) => sum + box.x + box.width / 2, 0) / boxes.length,
      middle:
        boxes.reduce((sum, box) => sum + box.y + box.height / 2, 0) / boxes.length
    };
    this.#modeling().alignElements(elements, { [alignment]: values[alignment] });
  }

  distributeSelection(axis: 'x' | 'y'): void {
    const elements = this.#alignedSelection(3);
    if (elements) {
      this.#modeling().distributeElements([elements], axis, axis === 'x' ? 'width' : 'height');
    }
  }

  #alignedSelection(minimum: number): DiagramElement[] | null {
    if (!this.#modeler || this.readOnly || this.simulationActive || this.overviewMode) return null;
    const selected = getService<any>(this.#modeler, 'selection').get() as DiagramElement[];
    if (selected.length < minimum) return null;
    const parent = selected[0].parent;
    if (
      selected.some(
        (element) =>
          element.parent !== parent ||
          element.type === 'bpmn:BoundaryEvent' ||
          (element as { waypoints?: unknown }).waypoints
      )
    ) {
      return null;
    }
    return selected;
  }

  straightenConnection(): void {
    const element = this.#selected;
    if (!element || !this.#modeler || this.readOnly || this.simulationActive || this.overviewMode) return;
    if (!(element as { waypoints?: unknown }).waypoints) return;
    this.#modeling().layoutConnection(element);
  }

  insertIntoFlow(): void {
    const element = this.#selected;
    if (!element || !this.#modeler || this.readOnly || this.simulationActive || this.overviewMode) return;
    if (!element.type.endsWith('SequenceFlow')) return;
    getService<any>(this.#modeler, 'insertOnFlow').execute(element, 'bpmn:Task');
  }

  openSubprocess(): void {
    const element = this.#selected as DiagramElement | null;
    if (!element || element.type !== 'bpmn:SubProcess' || !this.#modeler || this.overviewMode) return;
    const plane = getService<any>(this.#modeler, 'elementRegistry').get(
      `${element.id}_plane`
    ) as DiagramElement | undefined;
    if (plane) getService<any>(this.#modeler, 'canvas').setRootElement(plane);
    else this.#modeling().toggleCollapse(element);
  }

  appendGateway(): void {
    this.#appendShape('bpmn:ExclusiveGateway');
  }

  deleteSelected(): void {
    const element = this.#selected;
    if (!element || this.simulationActive || this.readOnly || !this.#modeler) return;
    this.#modeling().removeElements([element]);
  }

  setGatewayType(kind: string): void {
    const element = this.#selected;
    if (!element || this.simulationActive || this.readOnly || !this.#modeler) return;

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
    if (!element || this.simulationActive || this.readOnly) return;
    const outgoing = (element as FlowElement).outgoing ?? [];
    if (outgoing.length !== 2) return;
    const modeling = this.#modeling();
    modeling.updateProperties(outgoing[0], { name: 'Да' });
    modeling.updateProperties(outgoing[1], { name: 'Нет' });
  }

  zoomIn(): void {
    if (this.overviewMode) {
      this.#overviewControls?.zoomIn();
      return;
    }
    this.#zoomBy(1.2);
  }

  zoomOut(): void {
    if (this.overviewMode) {
      this.#overviewControls?.zoomOut();
      return;
    }
    this.#zoomBy(1 / 1.2);
  }

  fit(): void {
    this.#fit();
  }

  setOverviewControls(controls: {
    zoomIn: () => void;
    zoomOut: () => void;
    fit: () => void;
    focus: (id: string) => void;
    toPng: () => string | null;
  } | null): void {
    this.#overviewControls = controls;
  }

  setOverviewZoom(scale: number): void {
    this.zoom = scale;
  }

  selectOverviewElement(id: string): void {
    if (!this.overviewMode) return;
    const node = this.#overviewNodes.get(id);
    if (!node) return;
    const snapshot = this.#snapshot({
      id,
      type: node.type,
      businessObject: { ...node.props, $attrs: node.attrs ?? {} } as unknown as BpmnBusinessObject
    } as BpmnElement);
    snapshot.documentation = this.overview?.entries.find((entry) => entry.id === id)?.documentation ?? '';
    this.selection = snapshot;
    this.quality = [];
    if (!this.inspectorPinned) this.inspectorOpen = true;
    this.overviewFocusId = id;
    this.overviewFocusToken += 1;
  }

  goToRoot(index: number): void {
    if (this.overviewMode || !this.#modeler) return;
    const root = this.#rootStack[index];
    if (!root || root === this.#rootElement) return;
    getService<any>(this.#modeler, 'canvas').setRootElement(root);
  }

  goToParentRoot(): void {
    this.goToRoot(this.#rootStack.length - 2);
  }

  focusQualityIssue(elementId: string): void {
    if (this.overviewMode) {
      this.selectOverviewElement(elementId);
      return;
    }
    if (!this.#modeler) return;
    const element = getService<any>(this.#modeler, 'elementRegistry').get(elementId) as
      | BpmnElement
      | undefined;
    if (!element) return;
    getService<any>(this.#modeler, 'selection').select(element);
    getService<any>(this.#modeler, 'canvas').scrollToElement(element, 80);
  }

  async openHistory(): Promise<void> {
    try {
      this.snapshots = await loadSnapshots();
      this.historyLabels = describeHistory(this.snapshots);
      this.historyOpen = true;
    } catch (error) {
      this.error = message(error);
    }
  }

  closeHistory(): void {
    this.historyOpen = false;
  }

  async restoreSnapshot(key: string): Promise<void> {
    if (!this.#modeler) return;
    if (this.dirty && !window.confirm('Отменить несохранённые изменения?')) return;
    try {
      const document = await loadSnapshotByKey(key);
      if (!document) return;
      await this.#import(document.xml);
      this.fileName = document.name;
      this.welcomeVisible = false;
      this.dirty = false;
      this.historyOpen = false;
    } catch (error) {
      this.error = message(error);
    }
  }

  clearOverviewSelection(): void {
    if (!this.overviewMode) return;
    this.selection = null;
    this.quality = this.#overviewQuality;
    if (!this.inspectorPinned) this.inspectorOpen = false;
  }

  beginRename(): void {
    this.#documents.beginRename();
  }

  cancelRename(): void {
    this.#documents.cancelRename();
  }

  async commitRename(): Promise<void> {
    await this.#documents.commitRename();
  }

  async deleteDiagram(name = this.fileName): Promise<void> {
    await this.#documents.deleteDiagram(name);
  }

  #showCoach(id: string, text: string): void {
    if (readCoachSeen(id)) return;
    this.coach = { id, text };
    if (this.#coachTimer) clearTimeout(this.#coachTimer);
    this.#coachTimer = setTimeout(() => {
      this.#coachTimer = null;
      this.dismissCoach();
    }, 9000);
  }

  dismissCoach(): void {
    if (!this.coach) return;
    writeCoachSeen(this.coach.id);
    this.coach = null;
    if (this.#coachTimer) {
      clearTimeout(this.#coachTimer);
      this.#coachTimer = null;
    }
  }

  toggleCanvasMenu(): void {
    this.canvasMenuOpen = !this.canvasMenuOpen;
    if (this.canvasMenuOpen) {
      this.canvasMenuQuery = '';
      this.canvasMenuIndex = 0;
    }
  }

  closeCanvasMenu(): void {
    this.canvasMenuOpen = false;
  }

  moveCanvasMenu(delta: number, count: number): void {
    if (!count) return;
    this.canvasMenuIndex = (this.canvasMenuIndex + delta + count) % count;
  }

  toggleInspector(): void {
    this.inspectorOpen = !this.inspectorOpen;
    this.inspectorPinned = this.inspectorOpen;
    writeInspectorPreference(this.inspectorPinned);
  }

  commandApi: CommandApi = {
    insertIntoFlow: () => this.insertIntoFlow(),
    createNode: (type) => this.createNode(type),
    replaceSelected: (type) => this.replaceSelected(type),
    newDiagram: () => this.newDiagram(),
    open: () => this.open(),
    save: () => this.save(),
    beginRename: () => this.beginRename(),
    deleteDiagram: () => this.deleteDiagram(),
    openSearch: () => this.openSearch(),
    fit: () => this.fit(),
    toggleTheme: () => this.toggleTheme(),
    toggleSimulation: () => this.toggleSimulation(),
    toggleStructure: () => this.toggleStructure(),
    exportSvg: () => this.exportSvg(),
    exportPng: () => this.exportPng(),
    exportDescription: () => this.exportDescription(),
    openDiff: () => this.openDiff(),
    startTour: () => this.startTour(),
    undo: () => this.undo(),
    redo: () => this.redo(),
    alignSelection: (alignment) => this.alignSelection(alignment),
    distributeSelection: (axis) => this.distributeSelection(axis)
  };

  commandContext(): CommandContext {
    return {
      selection: this.selection,
      selectionCount: this.selectionCount,
      theme: this.theme,
      simulationActive: this.simulationActive,
      readOnly: this.readOnly,
      overviewMode: this.overviewMode,
      canUndo: this.canUndo,
      canRedo: this.canRedo
    };
  }

  runCommand(id: string): void {
    const command = this.commands.find((item) => item.id === id);
    if (!command) return;
    this.commandOpen = false;
    this.canvasMenuOpen = false;
    command.run(this.commandApi);
  }

  toggleStructure(): void {
    this.structureOpen = !this.structureOpen;
    if (this.structureOpen) this.#scheduleStructure(true);
  }

  showMoreStructure(): void {
    this.structureLimit += 150;
  }

  toggleCommands(): void {
    this.commandOpen = !this.commandOpen;
  }

  closeCommands(): void {
    this.commandOpen = false;
  }

  openDiff(): void {
    this.diffOpen = true;
  }

  closeDiff(): void {
    this.diffOpen = false;
    this.#clearDiffHighlight();
  }

  async runDiff(beforeXml: string, afterXml: string): Promise<void> {
    this.error = null;
    try {
      const parse = (xml: string) =>
        xml.length > 250_000 ? this.#parseXML(xml) : parseXmlInMain(xml);
      const [beforeGraph, afterGraph] = await Promise.all([parse(beforeXml), parse(afterXml)]);
      if (!beforeGraph || !afterGraph) {
        this.error = 'Не удалось разобрать один из файлов.';
        return;
      }
      this.#clearDiffHighlight();
      this.diff = diffOverviews(buildOverview(beforeGraph), buildOverview(afterGraph));
      this.diffOpen = true;

      const changed = new Set(
        this.diff.entries.filter((entry) => !entry.removed).map((entry) => entry.id)
      );
      if (this.#modeler) {
        const registry = getService<any>(this.#modeler, 'elementRegistry');
        for (const id of changed) {
          const element = registry.get(id) as DiagramElement | undefined;
          const gfx = element?.gfx;
          if (!gfx?.classList) continue;
          const entry = this.diff.entries.find((item) => item.id === id);
          gfx.classList.add(entry?.added ? 'bpmn-diff-added' : 'bpmn-diff-changed');
          this.#diffIds.push(id);
        }
      }
    } catch (error) {
      this.error = message(error);
    }
  }

  #clearDiffHighlight(): void {
    if (!this.#modeler) return;
    const registry = getService<any>(this.#modeler, 'elementRegistry');
    for (const id of this.#diffIds) {
      const gfx = (registry.get(id) as DiagramElement | undefined)?.gfx;
      gfx?.classList?.remove('bpmn-diff-added', 'bpmn-diff-changed');
    }
    this.#diffIds = [];
  }

  openSearch(): void {
    if (!this.#search?.hasMap || this.#search.version !== this.diagramVersion) {
      this.#flushSearchIndex();
    }
    this.searchOpen = true;
    this.searchFocusToken += 1;
  }

  closeSearch(): void {
    this.searchOpen = false;
    this.searchQuery = '';
    this.searchResults = [];
    this.searchIndex = 0;
  }

  setSearchQuery(query: string): void {
    this.searchQuery = query;
    this.searchResults = this.#search?.query(query, this.diagramVersion) ?? [];
    this.searchIndex = 0;
  }

  advanceSearchSelection(): void {
    const count = this.searchResults.length;
    if (!count) return;
    if (!this.#search!.cycled) {
      this.#search!.cycled = true;
      this.selectSearchResult(this.searchIndex);
      return;
    }
    this.searchIndex = (this.searchIndex + 1) % count;
    this.selectSearchResult(this.searchIndex);
  }

  moveSearchSelection(delta: number): void {
    const count = this.searchResults.length;
    if (!count) return;
    this.searchIndex = (this.searchIndex + delta + count) % count;
    this.#search!.cycled = true;
  }

  selectSearchResult(index = this.searchIndex): void {
    if (!this.#modeler && !this.overviewMode) return;
    const entry = this.searchResults[index];
    if (!entry) return;

    if (this.overviewMode) {
      this.searchIndex = index;
      this.selectOverviewElement(entry.id);
      return;
    }

    const element = getService<any>(this.#modeler!, 'elementRegistry').get(entry.id) as
      | BpmnElement
      | undefined;
    if (!element) return;

    this.searchIndex = index;
    getService<any>(this.#modeler!, 'selection').select(element);
    getService<any>(this.#modeler!, 'canvas').scrollToElement(element, 80);
  }

  getMinimapSnapshot(): MinimapSnapshot {
    if (this.#minimapCache.version !== this.diagramVersion) this.#rebuildMinimap();
    return {
      version: this.diagramVersion,
      viewbox: this.viewport,
      bounds: this.#minimapCache.bounds,
      shapes: this.#minimapCache.shapes,
      edges: this.#minimapCache.edges
    };
  }

  centerViewportAt(point: { x: number; y: number }): void {
    if (!this.#modeler) return;
    const canvas = getService<any>(this.#modeler, 'canvas');
    const viewbox = canvas.viewbox();
    if (!viewbox.width || !viewbox.height) return;

    canvas.viewbox({
      x: point.x - viewbox.width / 2,
      y: point.y - viewbox.height / 2,
      width: viewbox.width,
      height: viewbox.height
    });
    this.#syncViewport();
  }

  toggleTheme(): void {
    this.theme = this.theme === 'dark' ? 'light' : 'dark';
    writeTheme(this.theme);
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
    // Rules veto UI actions, but programmatic modeling and undo/redo bypass
    // them. Guard the command stack itself so read-only cannot be edited.
    const commandStack = getService<any>(modeler, 'commandStack');
    const execute = commandStack.execute.bind(commandStack);
    const undo = commandStack.undo.bind(commandStack);
    const redo = commandStack.redo.bind(commandStack);
    commandStack.execute = (command: string, context: unknown) => {
      if (!this.readOnly) execute(command, context);
    };
    commandStack.undo = () => {
      if (!this.readOnly) undo();
    };
    commandStack.redo = () => {
      if (!this.readOnly) redo();
    };

    eventBus.on('selection.changed', (event: { newSelection: BpmnElement[] }) => {
      const element = event.newSelection[0] ?? null;
      this.#selected = element;
      this.selectionCount = event.newSelection.length;
      this.selection = element ? this.#snapshot(element) : null;
      if (!element) {
        this.quality = checkQuality(this.#lastElements, this.#semanticGraph ?? undefined);
        this.#syncQuality();
      }
      if (!this.inspectorPinned) this.inspectorOpen = Boolean(element);
      this.#syncQuickAdd(element);
      if (element?.type.endsWith('Gateway')) {
        this.#showCoach('gateway', 'Развилка (шлюз): выберите тип, затем подпишите ветки «Да/Нет».');
      }
    });

    eventBus.on(
      'commandStack.canExecute',
      2000,
      (event: { preventDefault: () => void; stopPropagation: () => void }) => {
        if (!this.readOnly) return;
        event.preventDefault();
        event.stopPropagation();
      }
    );

    eventBus.on('commandStack.changed', () => {
      this.#refresh();
      this.dirty = true;
      this.#scheduleAutosave();
    });

    eventBus.on('elements.changed', (event: { elements: DiagramElement[] }) => {
      this.#search?.updateFromElements(event.elements);
      if (this.searchOpen) this.#scheduleSearchResults();
    });

    eventBus.on('canvas.viewbox.changed', () => {
      this.#syncViewport();
    });

    eventBus.on('root.set', (event: { element: DiagramElement }) => {
      this.#rootElement = event.element ?? null;
      this.#syncRootStack(event.element);
      if (this.#rootStack.length > 1) {
        this.#showCoach('subprocess', 'Вы внутри подпроцесса. Хлебные крошки сверху вернут на предыдущий уровень.');
      }
    });

    eventBus.on('tokenSimulation.toggleMode', (event: { active: boolean }) => {
      this.simulationActive = event.active;
      this.#syncQuickAdd();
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
    this.#search?.reset();
    const previousOptOut = this.#readOnlyOptOut;
    this.readOnly = false;
    this.#readOnlyOptOut = false;
    this.#overlays?.clear();
    this.#clearDiffHighlight();
    this.diff = null;
    this.diffOpen = false;
    if (!this.inspectorPinned) this.inspectorOpen = false;
    try {
      await this.#openXml(xml);
      this.#selected = null;
      this.selection = null;
      if (!this.overviewMode) {
        this.#fit();
        this.#refresh();
        this.#applyLargeDiagramGuard();
      }
      this.status = 'ready';
      this.dirty = true;
      this.#scheduleAutosave();
    } catch (error) {
      this.status = 'error';
      this.error = message(error);
      // A failed import keeps the previous diagram; restore its read-only guard.
      this.#readOnlyOptOut = previousOptOut;
      this.#applyLargeDiagramGuard();
    }
  }

  async #parseXML(xml: string): Promise<SerializedDefinitions | null> {
    if (!shouldParseInWorker(xml)) return null;
    try {
      return (await parseBpmnInWorker(xml)).definitions;
    } catch (error) {
      // Malformed documents surface as errors; worker/transport failures fall back.
      if (error instanceof BpmnParseError) throw error;
      return null;
    }
  }

  async #importGraph(graph: SerializedDefinitions): Promise<void> {
    const modeler = this.#modeler!;
    const moddle = getService<{
      create: (type: string, attrs?: Record<string, unknown>) => unknown;
    }>(modeler, 'moddle');
    await modeler.importDefinitions(
      hydrateModdleGraph(graph, moddle) as Parameters<Modeler['importDefinitions']>[0]
    );
  }

  async #openXml(xml: string): Promise<void> {
    await openXml(xml, {
      parse: (value) => this.#parseXML(value),
      importGraph: (graph) => this.#importGraph(graph),
      importXML: async (value) => {
        await this.#modeler!.importXML(value);
      },
      enterOverview: (graph, overview) => this.#enterOverview(xml, graph, overview),
      setProgress: (progress) => {
        this.importProgress = progress;
      },
      nextFrame: () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    });
  }

  #enterOverview(xml: string, graph: SerializedDefinitions, overview: OverviewData): void {
    this.#overlays?.clear();
    this.#overviewGraph = graph;
    this.#overviewXml = xml;
    this.#overviewNodes = new Map(
      graph.nodes
        .filter((node) => typeof node.props.id === 'string')
        .map((node) => [String(node.props.id), node])
    );
    this.overview = overview;
    this.overviewMode = true;
    this.readOnly = true;
    this.#readOnlyOptOut = false;
    this.elementCount = overview.entries.length;
    this.structure = buildStructure(
      overview.entries.map((entry) => ({
        id: entry.id,
        type: entry.type,
        businessObject: { name: entry.name }
      })) as never[]
    );
    this.#overviewQuality = checkQuality(overview.quality as never[]);
    this.quality = this.#overviewQuality;
    this.diagramVersion += 1;
    const entries = new Map(
      overview.entries.map((entry) => [
        entry.id,
        { ...entry, typeLabel: elementLabel(entry.type) }
      ])
    );
    this.#search?.seed([...entries.values()], this.diagramVersion);
  }

  async #exportXML(formatted = true): Promise<string> {
    const { xml } = await this.#modeler!.saveXML({ format: formatted });
    return xml ?? '';
  }

  #scheduleAutosave(): void {
    if (this.#saveTimer) clearTimeout(this.#saveTimer);
    if (this.#idleAutosave !== null) {
      cancelIdleCallback(this.#idleAutosave);
      this.#idleAutosave = null;
    }
    this.#saveTimer = setTimeout(() => {
      this.#saveTimer = null;
      this.#scheduleIdleAutosave();
    }, 900);
  }

  #scheduleIdleAutosave(): void {
    const run = () => {
      this.#idleAutosave = null;
      // Serialize writes so an older snapshot can never overwrite a newer one.
      this.#autosaveQueue = this.#autosaveQueue.then(() => this.#autosave());
    };

    if (typeof requestIdleCallback === 'function') {
      // Give typing and dragging priority; the timeout keeps background tabs saving.
      this.#idleAutosave = requestIdleCallback(run, { timeout: 2000 });
    } else {
      run();
    }
  }

  async #autosave(): Promise<void> {
    if (!this.#modeler || !this.#storageAvailable) return;
    const version = this.diagramVersion;
    // Nothing changed since the last snapshot: skip a full XML serialization.
    if (version === this.#lastAutosavedVersion) return;
    this.autosave = 'saving';
    try {
      // Autosave is machine-readable only; skip the formatter for large diagrams.
      const xml = this.overviewMode ? this.#overviewXml : await this.#exportXML(false);
      const updatedAt = Date.now();
      await saveDocument({ xml, name: this.fileName, updatedAt });
      this.#lastAutosavedVersion = version;
      this.lastSavedAt = updatedAt;
      this.autosave = 'saved';
      await this.#documents.refreshRecent();
    } catch (error) {
      this.autosave = 'error';
      this.error = message(error);
    }
  }

  #syncRootStack(root: DiagramElement | null): void {
    if (!root) {
      this.#rootStack = [];
      this.breadcrumbs = [];
      return;
    }
    const nodeOf = (element: DiagramElement) => {
      const ancestors: string[] = [];
      let parent = element.parent as DiagramElement | undefined;
      while (parent) {
        ancestors.push(parent.id);
        parent = parent.parent as DiagramElement | undefined;
      }
      return {
        id: element.id,
        name: (element.businessObject?.name as string) || 'Процесс',
        ancestors
      };
    };

    const nextNode = nodeOf(root);
    const nodes = updateBreadcrumbs(
      this.#rootStack.map(nodeOf),
      nextNode
    );
    this.#rootStack = nodes.map((node) =>
      node.id === nextNode.id ? root : this.#rootStack.find((element) => element.id === node.id)!
    );
    this.breadcrumbs = nodes.map(({ id, name }) => ({ id, name }));
  }

  #applyLargeDiagramGuard(): void {
    if (!this.#readOnlyOptOut && this.elementCount > LARGE_DIAGRAM_LIMIT) this.readOnly = true;
  }

  #cancelStructure(): void {
    if (this.#structureTimer === null) return;
    if (this.#structureIsIdle && typeof cancelIdleCallback === 'function') {
      cancelIdleCallback(this.#structureTimer);
    } else {
      clearTimeout(this.#structureTimer);
    }
    this.#structureTimer = null;
  }

  #scheduleStructure(immediate = false): void {
    this.#cancelStructure();
    if (immediate) {
      this.#rebuildStructure();
      return;
    }
    const run = () => {
      this.#structureTimer = null;
      this.#rebuildStructure();
    };
    if (typeof requestIdleCallback === 'function') {
      this.#structureIsIdle = true;
      this.#structureTimer = requestIdleCallback(run, { timeout: 600 });
    } else {
      this.#structureIsIdle = false;
      this.#structureTimer = setTimeout(run, 300) as unknown as number;
    }
  }

  #rebuildStructure(): void {
    if (!this.#modeler || this.overviewMode) return;
    this.structure = this.#semanticGraph
      ? buildSemanticStructure(this.#semanticGraph)
      : buildStructure(this.#lastElements as never[]);
  }

  #refresh(): void {
    if (!this.#modeler || this.overviewMode) return;
    const commandStack = getService(this.#modeler, 'commandStack');
    this.canUndo = commandStack.canUndo();
    this.canRedo = commandStack.canRedo();

    // One registry snapshot feeds every consumer of this refresh.
    const all = getService<any>(this.#modeler, 'elementRegistry').getAll() as DiagramElement[];
    this.#lastElements = all;
    this.#scheduleStructure();
    const definitions = this.#modeler.getDefinitions();
    if (definitions) {
      const serialized = serializeModdleGraph(definitions as never);
      // Exclude DI and non-semantic moddle objects before comparing. If only
      // bounds/waypoints changed, skip the semantic builder entirely.
      const diTypes = new Set([
        'bpmn:Diagram', 'bpmn:BPMNPlane', 'bpmn:BPMNShape', 'bpmn:BPMNEdge'
      ]);
      // Keep expressions and documentation in the signature: editing their
      // body changes semantic output even though they are not graph nodes.
      const semanticNodes = serialized.nodes.filter((node) =>
        node.type.startsWith('bpmn:') && !node.type.endsWith('Label') && !diTypes.has(node.type)
      );
      const signature = JSON.stringify(semanticNodes);
      if (signature !== this.#semanticSignature) {
        this.#semanticSignature = signature;
        this.#semanticVersion += 1;
        this.#semanticGraph = buildProcessGraph(serialized, this.#semanticVersion);
      }
    }
    let count = 0;
    for (const element of all) if (element.parent) count += 1;
    this.elementCount = count;
    // The checklist is only rendered without a selection; skip the graph walk on edits.
    if (!this.#selected) {
      this.quality = checkQuality(all, this.#semanticGraph ?? undefined);
      this.#syncQuality();
    }
    this.#decorateElementClasses(all);
    this.diagramVersion += 1;
    // Element events keep the map current even while the panel is closed.
    if (this.#search?.hasMap) this.#search.version = this.diagramVersion;

    // A full search rebuild is only needed after an import; edits update the
    // index incrementally through `elements.changed`.
    if (this.searchOpen && !this.#search?.hasMap) this.#scheduleSearchIndex();
  }

  #decorateElementClasses(all: DiagramElement[]): void {
    for (const element of all) {
      const gfx = element.gfx;
      if (!gfx?.classList) continue;

      const kind = elementKind(element.type);
      const terminate = isTerminateEvent(element);
      const key = terminate ? kind + '|terminate' : kind;
      // classList writes are the expensive part; skip elements that did not change kind.
      if (this.#decorated.get(gfx) === key) continue;

      for (const name of ELEMENT_KIND_CLASSES) gfx.classList.remove(name);
      if (kind) gfx.classList.add(kind);
      if (terminate) gfx.classList.add('bpmn-kind-terminate');
      this.#decorated.set(gfx, key);
    }
  }

  #fit(): void {
    if (this.overviewMode) {
      this.#overviewControls?.fit();
      return;
    }
    if (!this.#modeler) return;
    const canvas = getService(this.#modeler, 'canvas');
    canvas.zoom('fit-viewport');
    this.#syncViewport();
  }

  #syncViewport(): void {
    // Pan/zoom fires many events per frame; coalesce them into one state update.
    if (this.overviewMode || !this.#modeler || this.#viewportFrame) return;
    this.#viewportFrame = requestAnimationFrame(() => {
      this.#viewportFrame = 0;
      if (!this.#modeler) return;
      const viewbox = getService<any>(this.#modeler, 'canvas').viewbox();
      const current = this.viewport;
      if (
        viewbox.x !== current.x ||
        viewbox.y !== current.y ||
        viewbox.width !== current.width ||
        viewbox.height !== current.height
      ) {
        this.viewport = {
          x: viewbox.x,
          y: viewbox.y,
          width: viewbox.width,
          height: viewbox.height
        };
      }
      if (viewbox.scale !== this.zoom) this.zoom = viewbox.scale;
    });
  }

  #scheduleSearchIndex(): void {
    if (this.#searchIndexTimer) clearTimeout(this.#searchIndexTimer);
    this.#searchIndexTimer = setTimeout(() => {
      this.#searchIndexTimer = null;
      this.#search?.rebuild();
    }, 250);
  }

  #flushSearchIndex(): void {
    if (this.#searchIndexTimer) {
      clearTimeout(this.#searchIndexTimer);
      this.#searchIndexTimer = null;
    }
    this.#search?.rebuild();
  }

  #scheduleSearchResults(): void {
    if (!this.searchOpen || this.#searchResultFrame) return;
    this.#searchResultFrame = requestAnimationFrame(() => {
      this.#searchResultFrame = 0;
      if (this.searchOpen) this.setSearchQuery(this.searchQuery);
    });
  }

  #rebuildMinimap(): void {
    const shapes: MinimapShape[] = [];
    const edges: MinimapEdge[] = [];

    if (this.#modeler) {
      const registry = getService<any>(this.#modeler, 'elementRegistry');
      const root = getService<any>(this.#modeler, 'canvas').getRootElement();
      for (const element of registry.getAll() as DiagramElement[]) {
        if (!element.parent || element.labelTarget || rootOf(element) !== root) continue;

        if (element.waypoints?.length) {
          edges.push({ points: element.waypoints });
          continue;
        }

        if (
          typeof element.x !== 'number' ||
          typeof element.y !== 'number' ||
          !element.width ||
          !element.height
        ) {
          continue;
        }

        shapes.push({
          x: element.x,
          y: element.y,
          width: element.width,
          height: element.height,
          kind: minimapKind(element.type)
        });
      }
    }

    this.#minimapCache = {
      version: this.diagramVersion,
      bounds: contentBounds(
        shapes,
        edges.map((edge) => edge.points)
      ),
      shapes,
      edges
    };
  }

  #zoomBy(factor: number): void {
    if (this.overviewMode || !this.#modeler) return;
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
    if (!element || this.simulationActive || this.readOnly || this.overviewMode) return;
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
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'palette-search';
    search.placeholder = 'Поиск';
    search.setAttribute('aria-label', 'Поиск элементов палитры');
    search.addEventListener('input', () => {
      const query = search.value.trim().toLowerCase();
      for (const entry of palette.querySelectorAll<HTMLElement>('.entry')) {
        const text = `${entry.title} ${entry.dataset.action} ${entry.textContent ?? ''}`.toLowerCase();
        entry.style.display = text.includes(query) ? '' : 'none';
      }
    });

    palette.append(button, search);
    this.#paletteButton = button;
    this.#paletteSearch = search;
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

function readCoachSeen(id: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(`bpm.coach.${id}`) === 'true';
  } catch {
    return false;
  }
}

function writeCoachSeen(id: string): void {
  try {
    localStorage.setItem(`bpm.coach.${id}`, 'true');
  } catch {
    // localStorage may be unavailable; the tip simply repeats next session.
  }
}

function readInspectorPreference(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem('bpm.inspector.pinned') === 'true';
  } catch {
    return false;
  }
}

function writeInspectorPreference(pinned: boolean): void {
  try {
    localStorage.setItem('bpm.inspector.pinned', String(pinned));
  } catch {
    // localStorage may be unavailable; the session state still works.
  }
}


const ELEMENT_KIND_CLASSES = [
  'bpmn-kind-task',
  'bpmn-kind-event',
  'bpmn-kind-gateway',
  'bpmn-kind-data',
  'bpmn-kind-annotation',
  'bpmn-kind-pool',
  'bpmn-kind-terminate'
] as const;

function rootOf(element: DiagramElement): DiagramElement | null {
  let current: DiagramElement | undefined = element;
  while (current?.parent) current = current.parent as DiagramElement;
  return current ?? null;
}

function isTerminateEvent(element: DiagramElement): boolean {
  const definitions = (element.businessObject as { eventDefinitions?: Array<{ $type?: string }> })
    .eventDefinitions;
  return Boolean(definitions?.some((definition) => definition.$type === 'bpmn:TerminateEventDefinition'));
}

function elementKind(type: string): string {
  if (type.includes('Event')) return 'bpmn-kind-event';
  if (type.includes('Gateway')) return 'bpmn-kind-gateway';
  if (type.includes('Data')) return 'bpmn-kind-data';
  if (type.includes('TextAnnotation')) return 'bpmn-kind-annotation';
  if (type.includes('Participant') || type.includes('Lane')) return 'bpmn-kind-pool';
  if (type.includes('Task') || type.includes('SubProcess') || type.includes('CallActivity')) {
    return 'bpmn-kind-task';
  }
  return '';
}

function minimapKind(type: string): 'task' | 'event' | 'gateway' | 'other' {
  if (type.includes('Event')) return 'event';
  if (type.includes('Gateway')) return 'gateway';
  if (type.includes('Task') || type.includes('SubProcess') || type.includes('CallActivity')) {
    return 'task';
  }
  return 'other';
}

function readTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = localStorage.getItem('bpm.theme');
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // localStorage may be unavailable; fall back to the system preference.
  }

  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function writeTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem('bpm.theme', theme);
  } catch {
    // The theme still applies for this session.
  }
}