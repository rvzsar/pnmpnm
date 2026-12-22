export interface OverviewPoint {
  x: number;
  y: number;
}

export interface OverviewShape extends OverviewPoint {
  id: string;
  elementId: string;
  type: string;
  name: string;
  width: number;
  height: number;
  parentId?: string;
}

export interface OverviewEdge {
  id: string;
  elementId: string;
  type: string;
  points: OverviewPoint[];
  sourceId?: string;
  targetId?: string;
  parentId?: string;
}

export interface OverviewEntry {
  id: string;
  name: string;
  type: string;
  documentation: string;
  parentId?: string;
  condition?: string;
  isDefault?: boolean;
  extensionKey?: string;
}

export interface OverviewQualityNode {
  id: string;
  type: string;
  incoming: Array<{ target: { id: string } }>;
  outgoing: Array<{ source: { id: string }; target: { id: string } }>;
}

export interface OverviewData {
  shapes: OverviewShape[];
  edges: OverviewEdge[];
  entries: OverviewEntry[];
  quality: OverviewQualityNode[];
  bounds: { x: number; y: number; width: number; height: number } | null;
  size: number;
}
