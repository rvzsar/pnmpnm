export type NodeKind =
  | 'process'
  | 'participant'
  | 'lane'
  | 'activity'
  | 'event'
  | 'gateway'
  | 'data'
  | 'annotation'
  | 'other';

export type EdgeKind = 'sequence' | 'message' | 'association' | 'dataAssociation';

export interface EventDefinitionInfo {
  type: string;
  name?: string;
  refId?: string;
  activityRef?: string;
  waitForCompletion?: boolean;
  condition?: string;
  parallelMultiple?: boolean;
}

export interface ProcessNode {
  id: string;
  type: string;
  kind: NodeKind;
  name: string;
  documentation: string;
  parentId?: string;
  processRef?: string;
  laneIds: string[];
  role?: string;
  /** Sequence edge ids only; derived from sourceRef/targetRef. */
  incoming: string[];
  outgoing: string[];
  defaultFlowId?: string;
  eventDefinitions: EventDefinitionInfo[];
  attachedToRefId?: string;
  /** CatchEvent parallelMultiple attribute. */
  parallelMultiple?: boolean;
  /** Boundary: cancelActivity. Event subprocess: isInterrupting. */
  cancelActivity?: boolean;
  isInterrupting?: boolean;
  isForCompensation?: boolean;
  isAdHoc?: boolean;
  triggeredByEvent?: boolean;
  isCompensationHandler?: boolean;
}

export interface ProcessEdge {
  id: string;
  type: string;
  kind: EdgeKind;
  sourceId?: string;
  /** All source refs for a multi-source data association; sourceId is the first. */
  sourceIds?: string[];
  targetId?: string;
  name: string;
  condition?: string;
  isDefault?: boolean;
  parentId?: string;
}

export type GraphIssueCode = 'DANGLING_SOURCE' | 'DANGLING_TARGET' | 'DUPLICATE_ID';

export interface GraphIssue {
  code: GraphIssueCode;
  id: string;
  edgeId?: string;
}

/** Semantic-only model. DI/bounds live outside so dragging never invalidates it. */
export interface ProcessGraph {
  version: number;
  rootIds: string[];
  nodes: ProcessNode[];
  edges: ProcessEdge[];
  issues: GraphIssue[];
}

export interface ProcessGraphIndex {
  graph: ProcessGraph;
  nodeById: Map<string, ProcessNode>;
  edgeById: Map<string, ProcessEdge>;
  children: Map<string, string[]>;
  outgoingSeq: Map<string, string[]>;
  incomingSeq: Map<string, string[]>;
  scopeOf: (id: string) => string | undefined;
  lanePathOf: (id: string) => string[];
}

export function isGateway(node: ProcessNode): boolean {
  return node.kind === 'gateway';
}

export function isStart(node: ProcessNode): boolean {
  return node.type === 'bpmn:StartEvent';
}

export function isEnd(node: ProcessNode): boolean {
  return node.type === 'bpmn:EndEvent';
}

export function isActivity(node: ProcessNode): boolean {
  return node.kind === 'activity' || node.type === 'bpmn:SubProcess' || node.type === 'bpmn:CallActivity';
}
