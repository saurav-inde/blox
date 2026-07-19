/**
 * Shared layout math for the canvas and the preview.
 *
 * Mirrors LVGL semantics:
 *   - lv_pct sizes resolve against the parent's CONTENT area
 *   - lv_obj_align anchors the widget to a point of the parent's content
 *     area, then applies x/y as offsets (so bottom/right anchors usually
 *     carry negative offsets)
 */
import React from 'react';
import type { AlignIR, WidgetIR } from '../ir/types';

export interface ResolvedBox {
  /** resolved pixel size */
  w: number;
  h: number;
  /** resolved pixel position inside the parent's content area */
  left: number;
  top: number;
}

export function resolveBox(w: WidgetIR, parentW: number, parentH: number): ResolvedBox {
  const rw = w.wUnit === 'pct' ? Math.max(1, (parentW * w.w) / 100) : w.w;
  const rh = w.hUnit === 'pct' ? Math.max(1, (parentH * w.h) / 100) : w.h;

  const a: AlignIR = w.align ?? 'top_left';
  const hPart = a === 'center' || a === 'top_mid' || a === 'bottom_mid'
    ? 'mid'
    : a.includes('right') ? 'right' : 'left';
  const vPart = a === 'center' || a === 'left_mid' || a === 'right_mid'
    ? 'mid'
    : a.includes('bottom') ? 'bottom' : 'top';

  const left =
    hPart === 'left' ? w.x
    : hPart === 'mid' ? (parentW - rw) / 2 + w.x
    : parentW - rw + w.x;
  const top =
    vPart === 'top' ? w.y
    : vPart === 'mid' ? (parentH - rh) / 2 + w.y
    : parentH - rh + w.y;

  return { w: rw, h: rh, left, top };
}

/** Content-area size of a widget (inside its padding) for resolving children. */
export function contentSize(w: WidgetIR, rw: number, rh: number): { w: number; h: number } {
  return {
    w: Math.max(0, rw - w.style.padLeft - w.style.padRight),
    h: Math.max(0, rh - w.style.padTop - w.style.padBottom),
  };
}

export function flexContainerStyles(w: WidgetIR): React.CSSProperties {
  if (!w.flex.enabled) return {};
  return {
    display: 'flex',
    flexDirection: w.flex.direction === 'row' ? 'row' : 'column',
    flexWrap: w.flex.wrap ? 'wrap' : 'nowrap',
    justifyContent:
      w.flex.main === 'start' ? 'flex-start'
      : w.flex.main === 'end' ? 'flex-end'
      : w.flex.main === 'center' ? 'center'
      : w.flex.main.replace('space_', 'space-'),
    alignItems: w.flex.cross === 'start' ? 'flex-start' : w.flex.cross === 'end' ? 'flex-end' : 'center',
    gap: w.flex.gap,
  };
}
