/**
 * Project normalization — the single gate every untrusted ProjectIR passes
 * through (opened files, Figma imports, localStorage restores, pasted JSON).
 *
 * Guarantees the rest of the app can rely on:
 *   - every screen/widget/asset has a unique id
 *   - every numeric field is finite and clamped to a sane range
 *   - every color is a valid #RRGGBB
 *   - unknown widget types degrade to containers instead of crashing
 *   - styles/flex/anims/events always have every field present
 */
import type {
  AnimIR,
  AssetIR,
  EventIR,
  ProjectIR,
  ScreenIR,
  StyleIR,
  WidgetIR,
  WidgetType,
} from './types';
import { createScreen, defaultFlex, defaultStyle, uid } from './factory';

export interface NormalizeResult {
  project: ProjectIR;
  warnings: string[];
}

const WIDGET_TYPES: WidgetType[] = [
  'container', 'label', 'button', 'image', 'slider',
  'switch', 'checkbox', 'bar', 'arc', 'textarea',
  'dropdown', 'roller', 'spinner', 'led',
  'chart', 'table', 'tabview', 'list', 'buttonmatrix',
  'spinbox', 'scale', 'calendar', 'keyboard',
];

/** Allowed `variant` values per widget type; first entry is the default. */
const VARIANTS: Partial<Record<WidgetType, string[]>> = {
  chart: ['line', 'bar'],
  tabview: ['top', 'bottom', 'left', 'right'],
  scale: ['horizontal', 'vertical', 'round'],
  keyboard: ['text_lower', 'text_upper', 'number', 'special'],
};

/** Widgets whose `value` is an index into their `text` lines. */
const INDEX_VALUE_TYPES: WidgetType[] = ['dropdown', 'roller', 'tabview', 'list'];
const ALIGNS = [
  'top_left', 'top_mid', 'top_right', 'left_mid', 'center',
  'right_mid', 'bottom_left', 'bottom_mid', 'bottom_right',
];
const ANIM_KINDS = ['fade_in', 'slide_in_left', 'slide_in_right', 'slide_in_top', 'slide_in_bottom', 'grow'];
const ANIM_PATHS = ['linear', 'ease_in', 'ease_out', 'ease_in_out', 'overshoot', 'bounce'];
const TRIGGERS = ['clicked', 'long_pressed', 'value_changed'];

export function num(v: unknown, fallback: number, min = -1e9, max = 1e9): number {
  const n = typeof v === 'string' ? Number(v) : (v as number);
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function color(v: unknown, fallback: string): string {
  if (typeof v !== 'string') return fallback;
  const s = v.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  // accept #RGB shorthand
  const m = s.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
  if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`.toUpperCase();
  return fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.length > 0 ? v.slice(0, 512) : fallback;
}

function normalizeStyle(raw: any, warnings: string[]): StyleIR {
  const d = defaultStyle();
  if (!raw || typeof raw !== 'object') return d;
  const s: StyleIR = {
    bgColor: color(raw.bgColor, d.bgColor),
    bgOpa: num(raw.bgOpa, d.bgOpa, 0, 100),
    radius: num(raw.radius, d.radius, 0, 2048),
    borderWidth: num(raw.borderWidth, d.borderWidth, 0, 128),
    borderColor: color(raw.borderColor, d.borderColor),
    padTop: num(raw.padTop, d.padTop, 0, 1024),
    padRight: num(raw.padRight, d.padRight, 0, 1024),
    padBottom: num(raw.padBottom, d.padBottom, 0, 1024),
    padLeft: num(raw.padLeft, d.padLeft, 0, 1024),
    shadowWidth: num(raw.shadowWidth, d.shadowWidth, 0, 256),
    shadowColor: color(raw.shadowColor, d.shadowColor),
    shadowOfsY: num(raw.shadowOfsY, d.shadowOfsY, -256, 256),
    shadowOpa: num(raw.shadowOpa, d.shadowOpa, 0, 100),
    textColor: color(raw.textColor, d.textColor),
    fontSize: num(raw.fontSize, d.fontSize, 6, 96),
    textAlign: ['left', 'center', 'right'].includes(raw.textAlign) ? raw.textAlign : d.textAlign,
    letterSpace: num(raw.letterSpace, d.letterSpace, -20, 40),
    lineSpace: num(raw.lineSpace, d.lineSpace, -20, 60),
  };
  if (typeof raw.gradColor === 'string') {
    const g = color(raw.gradColor, '');
    if (g) s.gradColor = g;
  }
  return s;
}

function normalizeWidget(
  raw: any,
  warnings: string[],
  seenIds: Set<string>,
  depth: number,
): WidgetIR | null {
  if (!raw || typeof raw !== 'object') return null;
  if (depth > 24) {
    warnings.push('Widget tree deeper than 24 levels was truncated.');
    return null;
  }

  let type: WidgetType = raw.type;
  if (!WIDGET_TYPES.includes(type)) {
    warnings.push(`Unknown widget type "${String(raw.type)}" converted to container.`);
    type = 'container';
  }

  let id = typeof raw.id === 'string' && raw.id ? raw.id : uid();
  if (seenIds.has(id)) {
    warnings.push(`Duplicate widget id "${id}" was regenerated.`);
    id = uid();
  }
  seenIds.add(id);

  const flexRaw = raw.flex && typeof raw.flex === 'object' ? raw.flex : {};
  const flexDefaults = defaultFlex();

  /* type-aware range defaults: LED brightness is 0..255, index widgets
     (dropdown/roller/tabview/list) clamp value to their option count */
  const defMax =
    type === 'led' ? 255
    : INDEX_VALUE_TYPES.includes(type)
      ? Math.max(1, (typeof raw.text === 'string' ? raw.text.split('\n').filter(Boolean).length : 32) - 1)
      : 100;
  let min = num(raw.min, 0, -1e6, 1e6);
  let max = num(raw.max, defMax, -1e6, 1e6);
  if (min > max) {
    warnings.push(`"${str(raw.name, type)}": min > max — swapped.`);
    [min, max] = [max, min];
  }
  if (min === max) max = min + 1;

  const w: WidgetIR = {
    id,
    type,
    name: str(raw.name, type),
    x: num(raw.x, 0, -20000, 20000),
    y: num(raw.y, 0, -20000, 20000),
    // % sizes are clamped to 1..100, px sizes to 1..8192
    w: raw.wUnit === 'pct' ? num(raw.w, 50, 1, 100) : num(raw.w, 100, 1, 8192),
    h: raw.hUnit === 'pct' ? num(raw.h, 50, 1, 100) : num(raw.h, 50, 1, 8192),
    align: ALIGNS.includes(raw.align) ? raw.align : 'top_left',
    wUnit: raw.wUnit === 'pct' ? 'pct' : 'px',
    hUnit: raw.hUnit === 'pct' ? 'pct' : 'px',
    hidden: !!raw.hidden,
    style: normalizeStyle(raw.style, warnings),
    flex: {
      enabled: !!flexRaw.enabled,
      direction: flexRaw.direction === 'column' ? 'column' : 'row',
      wrap: !!flexRaw.wrap,
      main: ['start', 'center', 'end', 'space_between', 'space_around', 'space_evenly'].includes(flexRaw.main)
        ? flexRaw.main
        : flexDefaults.main,
      cross: ['start', 'center', 'end'].includes(flexRaw.cross) ? flexRaw.cross : flexDefaults.cross,
      gap: num(flexRaw.gap, flexDefaults.gap, 0, 512),
    },
    anims: [],
    events: [],
    children: [],
  };

  if (typeof raw.text === 'string') w.text = raw.text.slice(0, 4096);
  if (raw.value !== undefined) w.value = num(raw.value, min, min, max);
  if (raw.min !== undefined || raw.max !== undefined || w.value !== undefined) {
    w.min = min;
    w.max = max;
    if (w.value === undefined) w.value = min;
  }
  if (raw.checked !== undefined) w.checked = !!raw.checked;
  if (typeof raw.src === 'string') w.src = raw.src.slice(0, 256);

  const allowedVariants = VARIANTS[type];
  if (allowedVariants) {
    w.variant =
      typeof raw.variant === 'string' && allowedVariants.includes(raw.variant)
        ? raw.variant
        : allowedVariants[0];
  }

  if (Array.isArray(raw.anims)) {
    for (const a of raw.anims.slice(0, 8)) {
      if (!a || typeof a !== 'object') continue;
      w.anims.push({
        id: typeof a.id === 'string' ? a.id : uid('a'),
        kind: ANIM_KINDS.includes(a.kind) ? a.kind : 'fade_in',
        duration: num(a.duration, 400, 0, 60000),
        delay: num(a.delay, 0, 0, 60000),
        path: ANIM_PATHS.includes(a.path) ? a.path : 'ease_out',
      } as AnimIR);
    }
  }

  if (Array.isArray(raw.events)) {
    for (const ev of raw.events.slice(0, 8)) {
      if (!ev || typeof ev !== 'object') continue;
      const cb = str(ev.callback, '').replace(/[^a-zA-Z0-9_]/g, '_');
      if (!cb) {
        warnings.push(`"${w.name}": event with empty callback name was dropped.`);
        continue;
      }
      w.events.push({
        trigger: TRIGGERS.includes(ev.trigger) ? ev.trigger : 'clicked',
        callback: cb,
      } as EventIR);
    }
  }

  if (Array.isArray(raw.children)) {
    if (type !== 'container' && raw.children.length > 0 && type !== 'button') {
      warnings.push(`"${w.name}" (${type}) had children — moved up is not supported, kept anyway.`);
    }
    for (const c of raw.children.slice(0, 256)) {
      const cw = normalizeWidget(c, warnings, seenIds, depth + 1);
      if (cw) w.children.push(cw);
    }
  }

  return w;
}

function normalizeScreen(raw: any, warnings: string[], seenIds: Set<string>): ScreenIR | null {
  if (!raw || typeof raw !== 'object') return null;
  let id = typeof raw.id === 'string' && raw.id ? raw.id : uid('scr');
  if (seenIds.has(id)) id = uid('scr');
  seenIds.add(id);

  const screen: ScreenIR = {
    id,
    name: str(raw.name, 'Screen'),
    width: num(raw.width, 480, 16, 8192),
    height: num(raw.height, 320, 16, 8192),
    bgColor: color(raw.bgColor, '#12151C'),
    shape: raw.shape === 'circle' ? 'circle' : 'rect',
    children: [],
  };
  if (Array.isArray(raw.children)) {
    for (const c of raw.children.slice(0, 512)) {
      const w = normalizeWidget(c, warnings, seenIds, 0);
      if (w) screen.children.push(w);
    }
  }
  return screen;
}

function normalizeAsset(raw: any, warnings: string[], seenIds: Set<string>): AssetIR | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.dataUrl !== 'string' || !raw.dataUrl.startsWith('data:image/')) {
    warnings.push(`Asset "${str(raw.name, '?')}" has no valid image data — dropped.`);
    return null;
  }
  let id = typeof raw.id === 'string' && raw.id ? raw.id : uid('img');
  if (seenIds.has(id)) id = uid('img');
  seenIds.add(id);
  return {
    id,
    name: str(raw.name, 'image'),
    width: num(raw.width, 0, 1, 4096),
    height: num(raw.height, 0, 1, 4096),
    dataUrl: raw.dataUrl,
  };
}

export function normalizeProject(input: unknown): NormalizeResult {
  const warnings: string[] = [];
  const raw = (input ?? {}) as any;
  const seenIds = new Set<string>();

  const screens: ScreenIR[] = [];
  if (Array.isArray(raw.screens)) {
    for (const s of raw.screens.slice(0, 64)) {
      const scr = normalizeScreen(s, warnings, seenIds);
      if (scr) screens.push(scr);
    }
  }
  if (screens.length === 0) {
    warnings.push('Project had no usable screens — created an empty one.');
    screens.push(createScreen());
  }

  const assets: AssetIR[] = [];
  if (Array.isArray(raw.assets)) {
    for (const a of raw.assets.slice(0, 128)) {
      const asset = normalizeAsset(a, warnings, seenIds);
      if (asset) assets.push(asset);
    }
  }

  /* drop dangling asset references */
  const assetIds = new Set(assets.map((a) => a.id));
  const fixRefs = (list: WidgetIR[]) => {
    for (const w of list) {
      if (w.type === 'image' && w.src?.startsWith('asset:')) {
        const refId = w.src.slice('asset:'.length);
        if (!assetIds.has(refId)) {
          warnings.push(`"${w.name}" referenced a missing image asset — reset to placeholder symbol.`);
          w.src = 'LV_SYMBOL_IMAGE';
        }
      }
      fixRefs(w.children);
    }
  };
  screens.forEach((s) => fixRefs(s.children));

  return {
    project: {
      name: str(raw.name, 'blox-project').replace(/[^a-zA-Z0-9._-]+/g, '-'),
      lvgl: '9.x',
      screens,
      assets,
    },
    warnings,
  };
}
