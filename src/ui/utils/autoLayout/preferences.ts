import type { AutoLayoutDirection, AutoLayoutSpacing, AutoLayoutView } from './types';
import { getViewStrategy } from './strategies';

export interface ViewLayoutPreferences {
  direction: AutoLayoutDirection;
  spacing: AutoLayoutSpacing;
  respectPinned: boolean;
}

const STORAGE_KEY = 'cardo:autoLayout:prefs:v1';

type StoredPrefsMap = Partial<Record<AutoLayoutView, Partial<ViewLayoutPreferences>>>;

function readAllPrefs(): StoredPrefsMap {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as StoredPrefsMap) : {};
  } catch {
    return {};
  }
}

function writeAllPrefs(map: StoredPrefsMap): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota or storage errors
  }
}

export function loadViewLayoutPreferences(view: AutoLayoutView): ViewLayoutPreferences {
  const strategy = getViewStrategy(view);
  const stored = readAllPrefs()[view];
  return {
    direction: stored?.direction === 'LR' || stored?.direction === 'TB' ? stored.direction : strategy.defaultDirection,
    spacing:
      stored?.spacing === 'compact' || stored?.spacing === 'normal' || stored?.spacing === 'spacious'
        ? stored.spacing
        : 'normal',
    respectPinned: typeof stored?.respectPinned === 'boolean' ? stored.respectPinned : true,
  };
}

export function saveViewLayoutPreferences(
  view: AutoLayoutView,
  patch: Partial<ViewLayoutPreferences>
): ViewLayoutPreferences {
  const all = readAllPrefs();
  const current = loadViewLayoutPreferences(view);
  const next: ViewLayoutPreferences = { ...current, ...patch };
  all[view] = next;
  writeAllPrefs(all);
  return next;
}
