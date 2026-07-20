import { create } from 'zustand';
import type { AssetIR, ProjectIR, ScreenIR, WidgetIR, WidgetType } from '../ir/types';
import { createScreen, createWidget, sampleProject } from '../ir/factory';
import { normalizeProject } from '../ir/normalize';

const HISTORY_LIMIT = 100;
const STORAGE_KEY = 'blox:project:v1';

export interface EditorState {
  project: ProjectIR;
  activeScreenId: string;
  selectedId: string | null; // widget id, or null (screen selected)
  zoom: number;
  showCode: boolean;
  showPreview: boolean;
  showWelcome: boolean;
  showFigma: boolean;
  past: ProjectIR[];
  future: ProjectIR[];

  // selection / view
  selectScreen: (id: string) => void;
  select: (id: string | null) => void;
  setZoom: (z: number) => void;
  toggleCode: () => void;
  togglePreview: () => void;
  setWelcome: (v: boolean) => void;
  setFigma: (v: boolean) => void;

  // history
  commit: () => void; // snapshot current project into `past`
  undo: () => void;
  redo: () => void;

  // mutations (call commit() *before* the first mutation of a gesture)
  addWidget: (type: WidgetType, parentId: string | null, x: number, y: number) => string;
  updateWidget: (id: string, patch: Partial<WidgetIR>) => void;
  updateStyle: (id: string, patch: Partial<WidgetIR['style']>) => void;
  updateFlex: (id: string, patch: Partial<WidgetIR['flex']>) => void;
  removeWidget: (id: string) => void;
  moveInTree: (id: string, dir: -1 | 1) => void;
  updateScreen: (id: string, patch: Partial<ScreenIR>) => void;
  addScreen: () => void;
  removeScreen: (id: string) => void;
  setProject: (p: ProjectIR) => void;
  resetProject: () => void;
  addAsset: (asset: AssetIR) => void;
  removeAsset: (id: string) => void;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

export function findWidget(children: WidgetIR[], id: string): WidgetIR | null {
  for (const w of children) {
    if (w.id === id) return w;
    const hit = findWidget(w.children, id);
    if (hit) return hit;
  }
  return null;
}

export function findParentList(screen: ScreenIR, id: string): WidgetIR[] | null {
  const walk = (list: WidgetIR[]): WidgetIR[] | null => {
    for (const w of list) {
      if (w.id === id) return list;
      const hit = walk(w.children);
      if (hit) return hit;
    }
    return null;
  };
  return walk(screen.children);
}

/** Restore last session; anything unparseable falls back to the sample. */
function loadInitialProject(): ProjectIR {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return sampleProject();
    const { project } = normalizeProject(JSON.parse(raw));
    return project;
  } catch {
    return sampleProject();
  }
}

export const useStore = create<EditorState>((set, get) => ({
  project: loadInitialProject(),
  activeScreenId: '',
  selectedId: null,
  zoom: 1.25,
  showCode: false,
  showPreview: false,
  showWelcome: false,
  showFigma: false,
  past: [],
  future: [],

  selectScreen: (id) => set({ activeScreenId: id, selectedId: null }),
  select: (id) => set({ selectedId: id }),
  setZoom: (z) => set({ zoom: Math.min(4, Math.max(0.25, Number.isFinite(z) ? z : 1)) }),
  toggleCode: () => set((s) => ({ showCode: !s.showCode })),
  togglePreview: () => set((s) => ({ showPreview: !s.showPreview })),
  setWelcome: (v) => set({ showWelcome: v }),
  setFigma: (v) => set({ showFigma: v }),

  commit: () =>
    set((s) => ({
      past: [...s.past.slice(-HISTORY_LIMIT + 1), clone(s.project)],
      future: [],
    })),

  undo: () =>
    set((s) => {
      if (s.past.length === 0) return s;
      const prev = s.past[s.past.length - 1];
      return {
        project: prev,
        past: s.past.slice(0, -1),
        future: [clone(s.project), ...s.future],
        selectedId: null,
      };
    }),

  redo: () =>
    set((s) => {
      if (s.future.length === 0) return s;
      const next = s.future[0];
      return {
        project: next,
        past: [...s.past, clone(s.project)],
        future: s.future.slice(1),
        selectedId: null,
      };
    }),

  addWidget: (type, parentId, x, y) => {
    get().commit();
    const safeX = Number.isFinite(x) ? Math.round(x) : 20;
    const safeY = Number.isFinite(y) ? Math.round(y) : 20;
    const w = createWidget(type, safeX, safeY);
    set((s) => {
      const project = clone(s.project);
      const screen = project.screens.find((sc) => sc.id === s.activeScreenId);
      if (!screen) return s;
      // keep the drop inside the screen so widgets can't be born unreachable
      w.x = Math.max(0, Math.min(w.x, screen.width - Math.min(w.w, screen.width)));
      w.y = Math.max(0, Math.min(w.y, screen.height - Math.min(w.h, screen.height)));
      if (parentId) {
        const parent = findWidget(screen.children, parentId);
        if (parent && parent.type === 'container') parent.children.push(w);
        else screen.children.push(w);
      } else {
        screen.children.push(w);
      }
      return { project, selectedId: w.id };
    });
    return w.id;
  },

  updateWidget: (id, patch) =>
    set((s) => {
      const project = clone(s.project);
      const screen = project.screens.find((sc) => sc.id === s.activeScreenId);
      if (!screen) return s;
      const w = findWidget(screen.children, id);
      if (!w) return s;
      Object.assign(w, patch);
      return { project };
    }),

  updateStyle: (id, patch) =>
    set((s) => {
      const project = clone(s.project);
      const screen = project.screens.find((sc) => sc.id === s.activeScreenId);
      if (!screen) return s;
      const w = findWidget(screen.children, id);
      if (!w) return s;
      Object.assign(w.style, patch);
      return { project };
    }),

  updateFlex: (id, patch) =>
    set((s) => {
      const project = clone(s.project);
      const screen = project.screens.find((sc) => sc.id === s.activeScreenId);
      if (!screen) return s;
      const w = findWidget(screen.children, id);
      if (!w) return s;
      Object.assign(w.flex, patch);
      return { project };
    }),

  removeWidget: (id) => {
    get().commit();
    set((s) => {
      const project = clone(s.project);
      const screen = project.screens.find((sc) => sc.id === s.activeScreenId);
      if (!screen) return s;
      const list = findParentList(screen, id);
      if (!list) return s;
      const idx = list.findIndex((w) => w.id === id);
      list.splice(idx, 1);
      return { project, selectedId: null };
    });
  },

  moveInTree: (id, dir) => {
    get().commit();
    set((s) => {
      const project = clone(s.project);
      const screen = project.screens.find((sc) => sc.id === s.activeScreenId);
      if (!screen) return s;
      const list = findParentList(screen, id);
      if (!list) return s;
      const idx = list.findIndex((w) => w.id === id);
      const next = idx + dir;
      if (next < 0 || next >= list.length) return s;
      const [w] = list.splice(idx, 1);
      list.splice(next, 0, w);
      return { project };
    });
  },

  updateScreen: (id, patch) =>
    set((s) => {
      const project = clone(s.project);
      const screen = project.screens.find((sc) => sc.id === id);
      if (!screen) return s;
      Object.assign(screen, patch);
      return { project };
    }),

  addScreen: () => {
    get().commit();
    set((s) => {
      const project = clone(s.project);
      const scr = createScreen(`Screen ${project.screens.length + 1}`);
      project.screens.push(scr);
      return { project, activeScreenId: scr.id, selectedId: null };
    });
  },

  removeScreen: (id) => {
    get().commit();
    set((s) => {
      if (s.project.screens.length <= 1) return s;
      const project = clone(s.project);
      project.screens = project.screens.filter((sc) => sc.id !== id);
      const activeScreenId =
        s.activeScreenId === id ? project.screens[0].id : s.activeScreenId;
      return { project, activeScreenId, selectedId: null };
    });
  },

  setProject: (p) => {
    get().commit();
    // defensive: every externally-sourced project passes the normalize gate
    const { project } = normalizeProject(p);
    set({
      project,
      activeScreenId: project.screens[0]?.id ?? '',
      selectedId: null,
    });
  },

  resetProject: () => {
    get().commit();
    const project = sampleProject();
    set({ project, activeScreenId: project.screens[0].id, selectedId: null });
  },

  addAsset: (asset) => {
    get().commit();
    set((s) => {
      const project = clone(s.project);
      project.assets.push(asset);
      return { project };
    });
  },

  removeAsset: (id) => {
    get().commit();
    set((s) => {
      const project = clone(s.project);
      project.assets = project.assets.filter((a) => a.id !== id);
      // widgets pointing at the removed asset fall back to a placeholder
      const fix = (list: WidgetIR[]) => {
        for (const w of list) {
          if (w.type === 'image' && w.src === `asset:${id}`) w.src = 'LV_SYMBOL_IMAGE';
          fix(w.children);
        }
      };
      project.screens.forEach((sc) => fix(sc.children));
      return { project };
    });
  },
}));

/** Debug/testing handle — lets devtools and E2E tests reach the live store. */
if (typeof window !== 'undefined') {
  (window as any).__blox = useStore;
}

/** Initialize activeScreenId on first load. */
const init = useStore.getState();
if (!init.activeScreenId && init.project.screens.length > 0) {
  useStore.setState({ activeScreenId: init.project.screens[0].id });
}

/** First-run onboarding: open the welcome/template gallery once. */
const ONBOARD_KEY = 'blox:onboarded:v1';
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(ONBOARD_KEY)) {
    useStore.setState({ showWelcome: true });
  }
} catch {
  /* localStorage blocked (private mode) — just skip onboarding */
}
export function markOnboarded() {
  try {
    localStorage.setItem(ONBOARD_KEY, '1');
  } catch {
    /* ignore */
  }
}

/** Autosave (debounced). Quota overflows (huge image assets) fail softly. */
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let warnedQuota = false;
useStore.subscribe((state, prev) => {
  if (state.project === prev.project) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.project));
    } catch {
      if (!warnedQuota) {
        warnedQuota = true;
        console.warn('Blox: autosave skipped — project too large for localStorage (likely big image assets). Use Save to keep a .blox.json file.');
      }
    }
  }, 600);
});
