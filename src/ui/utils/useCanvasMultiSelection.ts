import { useCallback, useEffect, useState } from 'react';
import type { NodeChange } from '@xyflow/react';

/**
 * Tracks React Flow multi-selection (Shift+click / Shift+drag selection box)
 * locally per view without breaking the single `selectedItem` used by Inspector.
 */
export function useCanvasMultiSelection(selectedItemId: string | null) {
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(() => new Set());

  // Clear local multi-selection when the global selection is explicitly cleared (e.g. Escape / Delete)
  useEffect(() => {
    if (selectedItemId === null) {
      setSelectedNodeIds((prev) => (prev.size > 0 ? new Set() : prev));
    }
  }, [selectedItemId]);

  const applySelectionChanges = useCallback((changes: NodeChange[]) => {
    const selectChanges = changes.filter(
      (c): c is Extract<NodeChange, { type: 'select' }> => c.type === 'select'
    );
    if (selectChanges.length === 0) return;

    setSelectedNodeIds((prev) => {
      const next = new Set(prev);
      for (const c of selectChanges) {
        if (c.selected) {
          next.add(c.id);
        } else {
          next.delete(c.id);
        }
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedNodeIds((prev) => (prev.size > 0 ? new Set() : prev));
  }, []);

  const isNodeSelected = useCallback(
    (id: string) => (selectedNodeIds.size > 0 ? selectedNodeIds.has(id) : selectedItemId === id),
    [selectedNodeIds, selectedItemId]
  );

  return {
    selectedNodeIds,
    applySelectionChanges,
    clearSelection,
    isNodeSelected,
  };
}
