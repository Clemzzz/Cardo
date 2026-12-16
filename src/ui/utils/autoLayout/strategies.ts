import type {
  AutoLayoutSpacing,
  AutoLayoutView,
  LayoutNodeInput,
  SpacingValues,
  ViewLayoutStrategy,
} from './types';

function measuredOrFallback(
  node: LayoutNodeInput,
  fallbackWidth: number,
  fallbackHeight: number
): { width: number; height: number } {
  const mw = node.measured?.width;
  const mh = node.measured?.height;
  const width =
    typeof mw === 'number' && Number.isFinite(mw) && mw > 0
      ? mw
      : typeof node.width === 'number' && Number.isFinite(node.width) && node.width > 0
        ? node.width
        : fallbackWidth;
  const height =
    typeof mh === 'number' && Number.isFinite(mh) && mh > 0
      ? mh
      : typeof node.height === 'number' && Number.isFinite(node.height) && node.height > 0
        ? node.height
        : fallbackHeight;
  return { width, height };
}

const SPACING_SCALE: Record<AutoLayoutSpacing, number> = {
  compact: 0.72,
  normal: 1,
  spacious: 1.4,
};

function scaleSpacing(base: SpacingValues, spacing: AutoLayoutSpacing): SpacingValues {
  const f = SPACING_SCALE[spacing] ?? 1;
  return {
    nodeNode: Math.round(base.nodeNode * f),
    betweenLayers: Math.round(base.betweenLayers * f),
    edgeNode: Math.round(base.edgeNode * f),
    componentGap: Math.round(base.componentGap * f),
    isolatedGap: Math.round(base.isolatedGap * f),
  };
}

const MCD_STRATEGY: ViewLayoutStrategy = {
  view: 'mcd',
  defaultDirection: 'TB',
  undirected: true,
  resolveSize(node) {
    if (node.type === 'mcdEntity') {
      const attrCount = node.meta?.attrCount ?? 0;
      return measuredOrFallback(node, 200, 48 + Math.max(1, attrCount) * 24);
    }
    if (node.type === 'mcdAssociation') {
      const attrCount = node.meta?.attrCount ?? 0;
      return measuredOrFallback(node, 150, attrCount > 0 ? 52 + attrCount * 22 : 48);
    }
    if (node.type === 'mcdInheritance') {
      return measuredOrFallback(node, 60, 52);
    }
    if (node.type === 'mcdConstraint') {
      return measuredOrFallback(node, 52, 52);
    }
    if (node.type === 'mcdNote') {
      return measuredOrFallback(node, 240, 80);
    }
    return measuredOrFallback(node, 200, 120);
  },
  prepareEdges(edges) {
    return edges.map((e) => ({
      ...e,
      directed: e.directed || e.kind === 'inheritance' || Boolean(e.id?.startsWith('edge_inh_')),
    }));
  },
  getSpacing(spacing) {
    return scaleSpacing(
      {
        nodeNode: 64,
        betweenLayers: 96,
        edgeNode: 32,
        componentGap: 80,
        isolatedGap: 40,
      },
      spacing
    );
  },
};

const MLD_STRATEGY: ViewLayoutStrategy = {
  view: 'mld',
  defaultDirection: 'LR',
  undirected: false,
  resolveSize(node) {
    const colCount = node.meta?.colCount ?? 0;
    return measuredOrFallback(node, 240, 52 + Math.max(1, colCount) * 24);
  },
  prepareEdges(edges) {
    // In MldView, FK edges are drawn from referencing table (source) -> referenced table (target).
    // For hierarchical layout, place the referenced table upstream -> referencing table downstream.
    return edges.map((e) => {
      if (e.kind === 'fk' || e.id?.startsWith('fk__')) {
        return { ...e, source: e.target, target: e.source, directed: true };
      }
      return { ...e, directed: true };
    });
  },
  getSpacing(spacing) {
    return scaleSpacing(
      {
        nodeNode: 64,
        betweenLayers: 110,
        edgeNode: 36,
        componentGap: 90,
        isolatedGap: 48,
      },
      spacing
    );
  },
};

const MCT_STRATEGY: ViewLayoutStrategy = {
  view: 'mct',
  defaultDirection: 'LR',
  undirected: false,
  resolveSize(node) {
    if (node.type === 'mctOperation') {
      const actionCount = node.meta?.actionCount ?? 0;
      return measuredOrFallback(node, 260, 64 + Math.max(1, actionCount) * 22);
    }
    if (node.type === 'mctSync') {
      return measuredOrFallback(node, 130, 56);
    }
    return measuredOrFallback(node, 190, 68);
  },
  prepareEdges(edges) {
    return edges.map((e) => ({ ...e, directed: true }));
  },
  getSpacing(spacing) {
    return scaleSpacing(
      {
        nodeNode: 60,
        betweenLayers: 100,
        edgeNode: 32,
        componentGap: 80,
        isolatedGap: 40,
      },
      spacing
    );
  },
};

const MCC_STRATEGY: ViewLayoutStrategy = {
  view: 'mcc',
  defaultDirection: 'LR',
  undirected: false,
  resolveSize(node) {
    return measuredOrFallback(node, 200, 84);
  },
  prepareEdges(edges) {
    return edges.map((e) => ({ ...e, directed: true }));
  },
  getSpacing(spacing) {
    return scaleSpacing(
      {
        nodeNode: 72,
        betweenLayers: 130,
        edgeNode: 40,
        componentGap: 90,
        isolatedGap: 48,
      },
      spacing
    );
  },
};

export const VIEW_STRATEGIES: Record<AutoLayoutView, ViewLayoutStrategy> = {
  mcd: MCD_STRATEGY,
  mld: MLD_STRATEGY,
  mct: MCT_STRATEGY,
  mcc: MCC_STRATEGY,
};

export function getViewStrategy(view: AutoLayoutView): ViewLayoutStrategy {
  return VIEW_STRATEGIES[view];
}
