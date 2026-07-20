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
  constraints?: { horizontal?: string; vertical?: string };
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

function firstSolidFill(
  fills?: FigmaPaint[],
): { color: string; opa: number; grad?: string } | null {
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
      const stops = f.gradientStops;
      return {
        color: toHex(stops[0].color),
        opa: 100,
        grad: stops.length > 1 ? toHex(stops[stops.length - 1].color) : undefined,
      };
    }
  }
  return null;
}

function hasImageFill(fills?: FigmaPaint[]): boolean {
  return !!fills?.some((f) => f.type === 'IMAGE' && f.visible !== false);
}

/** Figma constraints → LVGL align anchor + offsets (+ % size for SCALE/STRETCH).
 *  This is what makes an imported layout survive a different display size. */
function applyConstraints(
  widget: WidgetIR,
  node: FigmaNode,
  parentW: number,
  parentH: number,
  warnings: string[],
) {
  const c = node.constraints;
  if (!c || parentW <= 0 || parentH <= 0) return;
  const { x, y, w, h } = widget; // x/y currently top-left px

  let hPart: 'left' | 'mid' | 'right' = 'left';
  switch (c.horizontal) {
    case 'RIGHT':
      hPart = 'right';
      widget.x = -(parentW - (x + w));
      break;
    case 'CENTER':
      hPart = 'mid';
      widget.x = Math.round(x + w / 2 - parentW / 2);
      break;
    case 'LEFT_RIGHT':
    case 'SCALE':
      widget.wUnit = 'pct';
      widget.w = Math.max(1, Math.min(100, Math.round((w / parentW) * 100)));
      warnings.push(`"${widget.name}": ${c.horizontal} constraint → width ${widget.w}% of parent.`);
      break;
  }
  let vPart: 'top' | 'mid' | 'bottom' = 'top';
  switch (c.vertical) {
    case 'BOTTOM':
      vPart = 'bottom';
      widget.y = -(parentH - (y + h));
      break;
    case 'CENTER':
      vPart = 'mid';
      widget.y = Math.round(y + h / 2 - parentH / 2);
      break;
    case 'TOP_BOTTOM':
    case 'SCALE':
      widget.hUnit = 'pct';
      widget.h = Math.max(1, Math.min(100, Math.round((h / parentH) * 100)));
      warnings.push(`"${widget.name}": ${c.vertical} constraint → height ${widget.h}% of parent.`);
      break;
  }

  const key = `${vPart}_${hPart}`;
  const MAP: Record<string, WidgetIR['align']> = {
    top_left: 'top_left',
    top_mid: 'top_mid',
    top_right: 'top_right',
    mid_left: 'left_mid',
    mid_mid: 'center',
    mid_right: 'right_mid',
    bottom_left: 'bottom_left',
    bottom_mid: 'bottom_mid',
    bottom_right: 'bottom_right',
  };
  widget.align = MAP[key] ?? 'top_left';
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

function convertNode(node: FigmaNode, parentBox: { x: number; y: number; w: number; h: number }, warnings: string[], depth = 0): WidgetIR | null {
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
    applyConstraints(widget, node, parentBox.w, parentBox.h, warnings);
    return widget;
  }

  /* Image fill → image widget backed by a Figma render (fetched on API import) */
  if (hasImageFill(node.fills)) {
    const widget = createWidget('image', x, y);
    widget.name = node.name;
    widget.w = w;
    widget.h = h;
    widget.src = `figma:${node.id}`;
    if (node.type === 'ELLIPSE') widget.style.radius = Math.round(Math.max(w, h) / 2);
    else if (typeof node.cornerRadius === 'number') widget.style.radius = Math.round(node.cornerRadius);
    applyConstraints(widget, node, parentBox.w, parentBox.h, warnings);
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
    applyConstraints(widget, node, parentBox.w, parentBox.h, warnings);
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
    if (fill.grad) widget.style.gradColor = fill.grad;
  } else {
    widget.style.bgOpa = 0;
  }
  /* layer opacity multiplies into background opacity */
  if (typeof node.opacity === 'number' && node.opacity < 1) {
    widget.style.bgOpa = Math.round(widget.style.bgOpa * Math.max(0, node.opacity));
  }

  if (node.type === 'ELLIPSE') {
    widget.style.radius = Math.round(Math.max(w, h) / 2);
  } else if (typeof node.cornerRadius === 'number') {
    widget.style.radius = Math.round(node.cornerRadius);
  } else if (node.rectangleCornerRadii?.length) {
    const radii = node.rectangleCornerRadii;
    widget.style.radius = Math.round(Math.max(...radii));
    if (new Set(radii.map(Math.round)).size > 1) {
      warnings.push(`"${node.name}": mixed corner radii (${radii.join('/')}) — LVGL supports one radius, using the largest.`);
    }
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
      const cw = convertNode(child, { x: box.x, y: box.y, w, h }, warnings, depth + 1);
      if (cw) widget.children.push(cw);
    } catch (e) {
      // one malformed node must not sink the whole import
      warnings.push(`"${(child as any)?.name ?? '?'}": failed to convert (${e instanceof Error ? e.message : e}) — skipped.`);
    }
  }

  applyConstraints(widget, node, parentBox.w, parentBox.h, warnings);
  return widget;
}

/** A top-level frame maps to a round display when it's drawn as an ellipse or
 *  its name signals a wearable/instrument dial. Round panels are square in
 *  memory, so a circular screen is squared to its shorter side. */
function isRoundFrame(frame: FigmaNode): boolean {
  if (frame.type === 'ELLIPSE') return true;
  const n = (frame.name ?? '').toLowerCase();
  return /\b(round|circle|circular|watch|watchface|wearable|dial|gauge)\b/.test(n);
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
    const round = isRoundFrame(frame);
    let sw = Math.min(8192, Math.round(box.width));
    let sh = Math.min(8192, Math.round(box.height));
    if (round && sw !== sh) {
      const d = Math.min(sw, sh);
      warnings.push(`Frame "${frame.name}" detected as a round display → squared to ${d}×${d}.`);
      sw = d;
      sh = d;
    } else if (round) {
      warnings.push(`Frame "${frame.name}" detected as a round display.`);
    }
    const screen = createScreen(frame.name || 'Screen', sw, sh, round ? 'circle' : 'rect');
    screen.id = uid('scr');
    const fill = firstSolidFill(frame.fills);
    if (fill) screen.bgColor = fill.color;
    for (const child of frame.children ?? []) {
      try {
        const w = convertNode(child, { x: box.x, y: box.y, w: screen.width, h: screen.height }, warnings);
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

  const refs = collectFigmaRefs(normalized.project);
  if (refs.length > 0) {
    warnings.push(
      `${refs.length} node(s) use image fills. API import fetches them as PNG assets automatically; in Paste JSON mode they stay as placeholders.`,
    );
  }
  return { project: normalized.project, warnings: [...warnings, ...normalized.warnings] };
}

/** widgets whose src points at a Figma node render ("figma:<nodeId>") */
function collectFigmaRefs(project: ProjectIR): { nodeId: string; widget: WidgetIR }[] {
  const refs: { nodeId: string; widget: WidgetIR }[] = [];
  const walk = (list: WidgetIR[]) => {
    for (const w of list) {
      if (w.type === 'image' && w.src?.startsWith('figma:')) {
        refs.push({ nodeId: w.src.slice('figma:'.length), widget: w });
      }
      walk(w.children);
    }
  };
  project.screens.forEach((s) => walk(s.children));
  return refs;
}

const MAX_RENDER_FETCHES = 40;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('could not read blob'));
    r.readAsDataURL(blob);
  });
}

/** Fetch PNG renders for image-fill nodes and attach them as project assets. */
async function fetchNodeRenders(
  token: string,
  fileKey: string,
  project: ProjectIR,
  warnings: string[],
): Promise<void> {
  const refs = collectFigmaRefs(project);
  if (refs.length === 0) return;
  const batch = refs.slice(0, MAX_RENDER_FETCHES);
  if (refs.length > batch.length) {
    warnings.push(`Only the first ${MAX_RENDER_FETCHES} of ${refs.length} image nodes were fetched.`);
  }

  let urls: Record<string, string | null> = {};
  try {
    const ids = batch.map((r) => r.nodeId).join(',');
    const res = await fetch(
      `https://api.figma.com/v1/images/${encodeURIComponent(fileKey)}?ids=${encodeURIComponent(ids)}&format=png&scale=2`,
      { headers: { 'X-Figma-Token': token } },
    );
    if (!res.ok) throw new Error(`images endpoint returned ${res.status}`);
    const body = await res.json();
    urls = body.images ?? {};
  } catch (e) {
    warnings.push(`Could not request node renders (${e instanceof Error ? e.message : e}) — image fills fall back to placeholders.`);
  }

  for (const ref of batch) {
    const url = urls[ref.nodeId];
    if (!url) {
      ref.widget.src = 'LV_SYMBOL_IMAGE';
      warnings.push(`"${ref.widget.name}": Figma produced no render for this node — placeholder used.`);
      continue;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const dataUrl = await blobToDataUrl(await res.blob());
      const asset = {
        id: uid('img'),
        name: ref.widget.name || 'figma-image',
        width: Math.round(ref.widget.w),
        height: Math.round(ref.widget.h),
        dataUrl,
      };
      project.assets.push(asset);
      ref.widget.src = `asset:${asset.id}`;
    } catch (e) {
      ref.widget.src = 'LV_SYMBOL_IMAGE';
      warnings.push(
        `"${ref.widget.name}": render download failed (${e instanceof Error ? e.message : e}; possibly CORS) — placeholder used. Export it manually and upload as an asset.`,
      );
    }
  }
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
  const result = importFromJson(body, typeof body?.name === 'string' ? body.name : 'figma-import');
  /* second pass: pull PNG renders for image-fill nodes into project assets */
  await fetchNodeRenders(token, parseFileKey(urlOrKey), result.project, result.warnings);
  return result;
}
