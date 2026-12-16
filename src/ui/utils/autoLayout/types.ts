import type { Position } from '../../../core/types';

export type AutoLayoutView = 'mcd' | 'mld' | 'mct' | 'mcc';
export type AutoLayoutDirection = 'LR' | 'TB';
export type AutoLayoutSpacing = 'compact' | 'normal' | 'spacious';

export interface LayoutNodeInput {
  id: string;
  type?: string;
  width?: number;
  height?: number;
  measured?: {
    width?: number;
    height?: number;
  };
  position?: Position;
  pinned?: boolean;
  meta?: {
    attrCount?: number;
    colCount?: number;
    actionCount?: number;
  };
}

export interface LayoutEdgeInput {
  id?: string;
  source: string;
  target: string;
  /** Keep this edge's direction fixed even when undirected BFS orientation is enabled (e.g. inheritance). */
  directed?: boolean;
  kind?: 'link' | 'inheritance' | 'constraint' | 'fk' | 'flow';
}

export interface AutoLayoutOptions {
  direction?: AutoLayoutDirection;
  spacing?: AutoLayoutSpacing;
  selectionOnly?: boolean;
  selectedIds?: Iterable<string>;
  respectPinned?: boolean;
  pinnedIds?: Iterable<string>;
}

export interface SpacingValues {
  nodeNode: number;
  betweenLayers: number;
  edgeNode: number;
  componentGap: number;
  isolatedGap: number;
}

export interface ViewLayoutStrategy {
  view: AutoLayoutView;
  defaultDirection: AutoLayoutDirection;
  undirected: boolean;
  resolveSize: (node: LayoutNodeInput) => { width: number; height: number };
  prepareEdges: (edges: LayoutEdgeInput[], nodes: LayoutNodeInput[]) => LayoutEdgeInput[];
  getSpacing: (spacing: AutoLayoutSpacing) => SpacingValues;
}
