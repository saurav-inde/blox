/**
 * Figma → Blox IR importer.
 *
 * Two entry points:
 *   - importFromRest(token, fileKey): pulls the file over the Figma REST API
 *   - importFromJson(json): accepts a pasted document (REST response body,
 *     a raw node tree, or the export of the bundled Figma plugin)
 *
 * Mapping rules:
 *   FRAME / GROUP / COMPONENT / INSTANCE / RECTANGLE / ELLIPSE → container
 *   TEXT                                                       → label
 *   frame named "button*" / "btn*" with a text child            → button
 *   Auto-layout (layoutMode)                                    → LVGL flex
 *   fills / cornerRadius / strokes / padding / itemSpacing      → style
 */
import type { ProjectIR, ScreenIR, WidgetIR } from '../ir/types';
import { createScreen, createWidget, uid } from '../ir/factory';
import { normalizeProject } from '../ir/normalize';

export interface ImportResult {
  project: ProjectIR;
  warnings: string[];
}

interface FigmaColor {
  r: number;
  g: number;
  b: number;
  a?: number;
}

interface FigmaPaint {
  type: string;
  visible?: boolean;
  color?: FigmaColor;
  opacity?: number;
  gradientStops?: { color: FigmaColor }[];
}

interface FigmaNode {
  id: string;
  name: string;
  type: string;
  visible?: boolean;
  children?: FigmaNode[];
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number };
  fills?: FigmaPaint[];
  strokes?: FigmaPaint[];
  strokeWeight?: number;
  cornerRadius?: number;
  rectangleCornerRadii?: number[];
  rotation?: number;
  opacity?: number;
  characters?: string;
  style?: {
    fontSize?: number;
    fontWeight?: number;
    textAlignHorizontal?: string;
    letterSpacing?: number;
    lineHeightPx?: number;
  };
  layoutMode?: 'HORIZONTAL' | 'VERTICAL' | 'NONE';
  itemSpacing?: number;
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  primaryAxisAlignItems?: string;
  counterAxisAlignItems?: string;
  effects?: { type: string; visible?: boolean; radius?: number; color?: FigmaColor; offset?: { x: number; y: number } }[];
}

function toHex(c: FigmaColor): string {
  const h = (v: number) =>
    Math.round(Math.max(0, Math.min(1, v)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`.toUpperCase();
}

function firstSolidFill(fills?: FigmaPaint[]): { color: string; opa: number } | null {
  if (!fills) return null;
  for (const f of fills) {
    if (f.visible === false) continue;
    if (f.type === 'SOLID' && f.color) {
      return {
        color: toHex(f.color),
        opa: Math.round((f.opacity ?? f.color.a ?? 1) * 100),
      };
    }
    if (f.type.startsWith('GRADIENT') && f.gradientStops?.length) {
      return { color: toHex(f.gradientStops[0].color), opa: 100 };
    }
  }
  return null;
}

function mapAlign(v?: string): 'start' | 'center' | 'end' | 'space_between' {
  switch (v) {
    case 'CENTER':
      return 'center';
    case 'MAX':
      return 'end';
    case 'SPACE_BETWEEN':
      return 'space_between';
    default:
      return 'start';
  }
}

function isButtonish(node: FigmaNode): boolean {
  const n = node.name.toLowerCase();
  if (!(n.startsWith('button') || n.startsWith('btn') || n.includes('button'))) return false;
  return (node.children ?? []).some((c) => c.type === 'TEXT');
}

function convertNode(node: FigmaNode, parentBox: { x: number; y: number }, warnings: string[], depth = 0): WidgetIR | null {
  if (!node || typeof node !== 'object') return null;
  if (node.visible === false) return null;
  if (depth > 24) {
    warnings.push(`"${node.name ?? '?'}": nested deeper than 24 levels — subtree skipped.`);
    return null;
  }
  const box = node.absoluteBoundingBox;
  if (!box || !Number.isFinite(box.x) || !Number.isFinite(box.y)) {
    warnings.push(`"${node.name ?? node.type ?? '?'}": no usable bounding box — skipped.`);
    return null;
  }
  if (box.width < 0.5 || box.height < 0.5) {
    warnings.push(`"${node.name}": zero-size node skipped.`);
    return null;
  }
  if (typeof node.rotation === 'number' && Math.abs(node.rotation) > 0.5) {
    warnings.push(`"${node.name}": rotation (${Math.round(node.rotation)}°) is not supported by LVGL layout — imported unrotated.`);
  }

  const x = Math.round(box.x - parentBox.x);
  const y = Math.round(box.y - parentBox.y);
  const w = Math.max(1, Math.round(box.width));
  const h = Math.max(1, Math.round(box.height));

  /* TEXT → label */
  if (node.type === 'TEXT') {
    const widget = createWidget('label', x, y);
    widget.name = node.name;
    widget.w = w;
    widget.h = h;
    widget.text = node.characters ?? node.name;
    const fill = firstSolidFill(node.fills);
    if (fill) widget.style.textColor = fill.color;
    widget.style.bgOpa = 0;
    if (node.style?.fontSize) widget.style.fontSize = Math.round(node.style.fontSize);
    if (node.style?.textAlignHorizontal === 'CENTER') widget.style.textAlign = 'center';
    if (node.style?.textAlignHorizontal === 'RIGHT') widget.style.textAlign = 'right';
    if (node.style?.letterSpacing) widget.style.letterSpace = Math.round(node.style.letterSpacing);
    return widget;
  }

  /* Frame named button* with a text child → button */
  if (isButtonish(node)) {
    const widget = createWidget('button', x, y);
    widget.name = node.name;
    widget.w = w;
    widget.h = h;
    const textChild = (node.children ?? []).find((c) => c.type === 'TEXT');
    widget.text = textChild?.characters ?? node.name;
    const fill = firstSolidFill(node.fills);
    if (fill) {
      widget.style.bgColor = fill.color;
      widget.style.bgOpa = fill.opa;
    }
    const textFill = textChild ? firstSolidFill(textChild.fills) : null;
    if (textFill) widget.style.textColor = textFill.color;
    if (textChild?.style?.fontSize) widget.style.fontSize = Math.round(textChild.style.fontSize);
    if (typeof node.cornerRadius === 'number') widget.style.radius = Math.round(node.cornerRadius);
    widget.events.push({ trigger: 'clicked', callback: `on_${node.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_clicked` });
    return widget;
  }

  const containerTypes = ['FRAME', 'GROUP', 'COMPONENT', 'INSTANCE', 'RECTANGLE', 'ELLIPSE', 'VECTOR', 'BOOLEAN_OPERATION', 'LINE', 'COMPONENT_SET'];
  if (!containerTypes.includes(node.type)) {
    warnings.push(`"${node.name}": unsupported node type ${node.type} — skipped.`);
    return null;
  }
  if (['VECTOR', 'BOOLEAN_OPERATION', 'LINE'].includes(node.type)) {
    warnings.push(`"${node.name}": ${node.type} approximated as a filled container (export it as an image asset for exact shapes).`);
  }

  const widget = createWidget('container', x, y);
  widget.name = node.name;
  widget.w = w;
  widget.h = h;
  widget.style.padTop = 0;
  widget.style.padRight = 0;
  widget.style.padBottom = 0;
  widget.style.padLeft = 0;

  const fill = firstSolidFill(node.fills);
  if (fill) {
    widget.style.bgColor = fill.color;
    widget.style.bgOpa = fill.opa;
  } else {
    widget.style.bgOpa = 0;
  }

  if (node.type === 'ELLIPSE') {
    widget.style.radius = Math.round(Math.max(w, h) / 2);
  } else if (typeof node.cornerRadius === 'number') {
    widget.style.radius = Math.round(node.cornerRadius);
  } else if (node.rectangleCornerRadii?.length) {
    widget.style.radius = Math.round(node.rectangleCornerRadii[0]);
  }

  const stroke = firstSolidFill(node.strokes);
  if (stroke && node.strokeWeight) {
    widget.style.borderWidth = Math.round(node.strokeWeight);
    widget.style.borderColor = stroke.color;
  }

  const shadow = node.effects?.find((e) => e.type === 'DROP_SHADOW' && e.visible !== false);
  if (shadow) {
    widget.style.shadowWidth = Math.round(shadow.radius ?? 8);
    widget.style.shadowOfsY = Math.round(shadow.offset?.y ?? 4);
    if (shadow.color) {
      widget.style.shadowColor = toHex(shadow.color);
      widget.style.shadowOpa = Math.round((shadow.color.a ?? 0.3) * 100);
    }
  }

  /* Auto-layout → flex */
  if (node.layoutMode && node.layoutMode !== 'NONE') {
    widget.flex.enabled = true;
    widget.flex.direction = node.layoutMode === 'HORIZONTAL' ? 'row' : 'column';
    widget.flex.gap = Math.round(node.itemSpacing ?? 8);
    widget.flex.main = mapAlign(node.primaryAxisAlignItems);
    const cross = mapAlign(node.counterAxisAlignItems);
    widget.flex.cross = cross === 'space_between' ? 'center' : cross;
    widget.style.padTop = Math.round(node.paddingTop ?? 0);
    widget.style.padRight = Math.round(node.paddingRight ?? 0);
    widget.style.padBottom = Math.round(node.paddingBottom ?? 0);
    widget.style.padLeft = Math.round(node.paddingLeft ?? 0);
  }

  for (const child of node.children ?? []) {
    if (isButtonish(node)) break;
    try {
      const cw = convertNode(child, { x: box.x, y: box.y }, warnings, depth + 1);
      if (cw) widget.children.push(cw);
    } catch (e) {
      // one malformed node must not sink the whole import
      warnings.push(`"${(child as any)?.name ?? '?'}": failed to convert (${e instanceof Error ? e.message : e}) — skipped.`);
    }
  }

  return widget;
}

function framesToScreens(frames: FigmaNode[], warnings: string[]): ScreenIR[] {
  const screens: ScreenIR[] = [];
  for (const frame of frames) {
    const box = frame.absoluteBoundingBox;
    if (!box || !Number.isFinite(box.width) || box.width < 1 || box.height < 1) {
      warnings.push(`Frame "${frame?.name ?? '?'}" has no usable size — skipped.`);
      continue;
    }
    if (box.width > 8192 || box.height > 8192) {
      warnings.push(`Frame "${frame.name}" is larger than 8192px — clamped.`);
    }
    const screen = createScreen(
      frame.name || 'Screen',
      Math.min(8192, Math.round(box.width)),
      Math.min(8192, Math.round(box.height)),
    );
    screen.id = uid('scr');
    const fill = firstSolidFill(frame.fills);
    if (fill) screen.bgColor = fill.color;
    for (const child of frame.children ?? []) {
      try {
        const w = convertNode(child, { x: box.x, y: box.y }, warnings);
        if (w) screen.children.push(w);
      } catch (e) {
        warnings.push(`"${(child as any)?.name ?? '?'}": failed to convert (${e instanceof Error ? e.message : e}) — skipped.`);
      }
    }
    if (screen.children.length === 0) {
      warnings.push(`Frame "${frame.name}" imported with no convertible children.`);
    }
    screens.push(screen);
  }
  return screens;
}

/** Find top-level frames regardless of whether we got a full REST payload,
 *  a document node, a page, or a plugin selection export. */
function extractFrames(root: any): FigmaNode[] {
  if (!root) return [];
  if (Array.isArray(root)) return root.filter((n) => n?.absoluteBoundingBox);
  if (root.document) return extractFrames(root.document);
  if (root.type === 'DOCUMENT') {
    return (root.children ?? []).flatMap((page: FigmaNode) =>
      (page.children ?? []).filter((n) => n.type === 'FRAME' || n.type === 'COMPONENT'),
    );
  }
  if (root.type === 'CANVAS') {
    return (root.children ?? []).filter((n: FigmaNode) => n.type === 'FRAME' || n.type === 'COMPONENT');
  }
  if (root.absoluteBoundingBox) return [root];
  if (root.nodes) {
    // GET /files/:key/nodes response
    return Object.values(root.nodes)
      .map((v: any) => v?.document)
      .filter(Boolean);
  }
  return [];
}

export function importFromJson(json: unknown, projectName = 'figma-import'): ImportResult {
  const frames = extractFrames(json);
  if (frames.length === 0) {
    throw new Error(
      'No frames found. Paste a Figma REST API response, a document node, or the Blox plugin export.',
    );
  }
  if (frames.length > 64) {
    throw new Error(`File contains ${frames.length} frames — Blox imports at most 64. Export a selection instead.`);
  }
  const warnings: string[] = [];
  const screens = framesToScreens(frames, warnings);
  if (screens.length === 0) throw new Error('Frames were found but none could be converted.');

  /* every import passes through the same validation gate as opened files */
  const normalized = normalizeProject({ name: projectName, lvgl: '9.x', screens, assets: [] });
  return { project: normalized.project, warnings: [...warnings, ...normalized.warnings] };
}

export function parseFileKey(urlOrKey: string): string {
  const m = urlOrKey.match(/figma\.com\/(?:file|design)\/([a-zA-Z0-9]+)/);
  return m ? m[1] : urlOrKey.trim();
}

export async function importFromRest(token: string, urlOrKey: string): Promise<ImportResult> {
  const key = parseFileKey(urlOrKey);
  if (!/^[a-zA-Z0-9]+$/.test(key)) {
    throw new Error('That does not look like a Figma file URL or key.');
  }
  let res: Response;
  try {
    res = await fetch(`https://api.figma.com/v1/files/${encodeURIComponent(key)}`, {
      headers: { 'X-Figma-Token': token },
    });
  } catch (e) {
    throw new Error(
      'Network error reaching api.figma.com — check your connection (or CORS/adblock), or use the plugin + Paste JSON path instead.',
    );
  }
  if (res.status === 403) throw new Error('Figma rejected the token (403). Generate a personal access token with file read scope.');
  if (res.status === 404) throw new Error('File not found (404). Check the URL/key and that the token can access this file.');
  if (res.status === 429) throw new Error('Figma rate limit hit (429). Wait a minute and retry.');
  if (!res.ok) throw new Error(`Figma API error ${res.status}: ${res.statusText}.`);
  let body: any;
  try {
    body = await res.json();
  } catch {
    throw new Error('Figma returned a non-JSON response — try again.');
  }
  return importFromJson(body, typeof body?.name === 'string' ? body.name : 'figma-import');
}
