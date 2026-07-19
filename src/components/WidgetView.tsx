import React from 'react';
import type { StyleIR, WidgetIR } from '../ir/types';
import { useStore } from '../state/store';

/** Map LVGL symbol names to close unicode/emoji stand-ins for the canvas. */
const SYMBOLS: Record<string, string> = {
  LV_SYMBOL_WIFI: '\u{1F4F6}',
  LV_SYMBOL_BATTERY_FULL: '\u{1F50B}',
  LV_SYMBOL_PLAY: '▶',
  LV_SYMBOL_PAUSE: '⏸',
  LV_SYMBOL_STOP: '⏹',
  LV_SYMBOL_PREV: '⏮',
  LV_SYMBOL_NEXT: '⏭',
  LV_SYMBOL_AUDIO: '♫',
  LV_SYMBOL_BLUETOOTH: '\u{1F537}',
  LV_SYMBOL_SETTINGS: '⚙',
  LV_SYMBOL_HOME: '⌂',
  LV_SYMBOL_POWER: '⏻',
  LV_SYMBOL_OK: '✓',
  LV_SYMBOL_CLOSE: '✕',
  LV_SYMBOL_LEFT: '‹',
  LV_SYMBOL_RIGHT: '›',
  LV_SYMBOL_UP: '⌃',
  LV_SYMBOL_DOWN: '⌄',
  LV_SYMBOL_BELL: '\u{1F514}',
  LV_SYMBOL_IMAGE: '\u{1F5BC}',
  LV_SYMBOL_CHARGE: '⚡',
  LV_SYMBOL_WARNING: '⚠',
  LV_SYMBOL_GPS: '➤',
  LV_SYMBOL_USB: '⎙',
  LV_SYMBOL_TRASH: '\u{1F5D1}',
  LV_SYMBOL_EDIT: '✎',
  LV_SYMBOL_REFRESH: '⟳',
};

export function symbolGlyph(src?: string): string {
  if (!src) return '?';
  return SYMBOLS[src] ?? '▣';
}

export function hexWithOpa(hex: string, opaPct: number): string {
  const a = Math.round((Math.max(0, Math.min(100, opaPct)) / 100) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
}

function boxStyle(s: StyleIR): React.CSSProperties {
  const css: React.CSSProperties = {
    background: s.gradColor
      ? `linear-gradient(180deg, ${hexWithOpa(s.bgColor, s.bgOpa)}, ${s.gradColor})`
      : hexWithOpa(s.bgColor, s.bgOpa),
    borderRadius: s.radius,
    paddingTop: s.padTop,
    paddingRight: s.padRight,
    paddingBottom: s.padBottom,
    paddingLeft: s.padLeft,
  };
  if (s.borderWidth > 0) {
    css.boxShadow = `inset 0 0 0 ${s.borderWidth}px ${s.borderColor}`;
  }
  if (s.shadowWidth > 0) {
    const shadow = `0 ${s.shadowOfsY}px ${s.shadowWidth}px ${hexWithOpa(s.shadowColor, s.shadowOpa)}`;
    css.boxShadow = css.boxShadow ? `${css.boxShadow}, ${shadow}` : shadow;
  }
  return css;
}

function textStyle(s: StyleIR): React.CSSProperties {
  return {
    color: s.textColor,
    fontSize: s.fontSize,
    textAlign: s.textAlign,
    letterSpacing: s.letterSpace,
    lineHeight: `${s.fontSize + s.lineSpace + 4}px`,
    fontFamily: "'Montserrat', 'Inter', sans-serif",
    fontWeight: 500,
  };
}

function ImageVisual({ w }: { w: WidgetIR }) {
  const assets = useStore((st) => st.project.assets);
  const s = w.style;

  if (w.src?.startsWith('asset:')) {
    const asset = assets.find((a) => `asset:${a.id}` === w.src);
    if (asset) {
      return (
        <img
          src={asset.dataUrl}
          alt={asset.name}
          draggable={false}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            borderRadius: s.radius,
            display: 'block',
            pointerEvents: 'none',
          }}
        />
      );
    }
    /* dangling reference — render an explicit broken-asset placeholder */
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 11,
          color: '#ff6b6b',
          background: 'rgba(255,107,107,0.08)',
          border: '1px dashed rgba(255,107,107,0.5)',
          borderRadius: s.radius,
        }}
      >
        missing
      </div>
    );
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: Math.min(w.w, w.h) * 0.7,
        color: s.textColor,
        background: hexWithOpa(s.bgColor, s.bgOpa),
        borderRadius: s.radius,
      }}
    >
      {symbolGlyph(w.src)}
    </div>
  );
}

/**
 * Pure visual rendering of one widget (no interaction) — approximates how
 * LVGL draws it, so the canvas stays honest about the final result.
 */
export function WidgetVisual({ w, rw, rh }: { w: WidgetIR; rw?: number; rh?: number }): React.ReactElement {
  const s = w.style;
  /* resolved pixel dims (percent-sized widgets pass them in) */
  const pw = rw ?? w.w;
  const ph = rh ?? w.h;
  const pct =
    w.max !== undefined && w.min !== undefined && w.max !== w.min
      ? (((w.value ?? 0) - w.min) / (w.max - w.min)) * 100
      : (w.value ?? 0);

  switch (w.type) {
    case 'label':
      return (
        <div style={{ ...boxStyle(s), ...textStyle(s), width: '100%', height: '100%', overflow: 'hidden', display: 'flex', alignItems: 'flex-start', justifyContent: s.textAlign === 'center' ? 'center' : s.textAlign === 'right' ? 'flex-end' : 'flex-start' }}>
          <span style={{ width: '100%' }}>{w.text ?? ''}</span>
        </div>
      );
    case 'button':
      return (
        <div
          style={{
            ...boxStyle(s),
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...textStyle(s),
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          {w.text ?? ''}
        </div>
      );
    case 'slider': {
      const knob = Math.max(s.fontSize, 18);
      return (
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          <div style={{ position: 'absolute', inset: 0, background: hexWithOpa(s.bgColor, s.bgOpa), borderRadius: 999 }} />
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${pct}%`, background: 'var(--accent)', borderRadius: 999 }} />
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: `${pct}%`,
              width: knob,
              height: knob,
              transform: 'translate(-50%, -50%)',
              background: '#fff',
              borderRadius: '50%',
              boxShadow: '0 1px 4px rgba(0,0,0,0.5)',
            }}
          />
        </div>
      );
    }
    case 'bar':
      return (
        <div style={{ position: 'relative', width: '100%', height: '100%', background: hexWithOpa(s.bgColor, s.bgOpa), borderRadius: s.radius || 999, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${pct}%`, background: 'var(--accent)', borderRadius: 'inherit' }} />
        </div>
      );
    case 'switch': {
      const on = !!w.checked;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: 999,
            background: on ? 'var(--accent)' : hexWithOpa(s.bgColor, s.bgOpa),
            position: 'relative',
            transition: 'background 150ms',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: 3,
              bottom: 3,
              aspectRatio: '1',
              left: on ? 'auto' : 3,
              right: on ? 3 : 'auto',
              background: '#fff',
              borderRadius: '50%',
              boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
            }}
          />
        </div>
      );
    }
    case 'checkbox': {
      const box = Math.max(14, s.fontSize + 2);
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', height: '100%', ...textStyle(s) }}>
          <div
            style={{
              width: box,
              height: box,
              flex: 'none',
              borderRadius: 4,
              background: w.checked ? 'var(--accent)' : 'transparent',
              border: w.checked ? 'none' : `2px solid ${hexWithOpa('#9aa1b0', 70)}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              fontSize: box * 0.7,
            }}
          >
            {w.checked ? '✓' : ''}
          </div>
          <span>{w.text ?? ''}</span>
        </div>
      );
    }
    case 'arc': {
      const start = 135;
      const sweepTotal = 270;
      const sweep = (Math.max(0, Math.min(100, pct)) / 100) * sweepTotal;
      const thickness = Math.max(6, Math.min(pw, ph) * 0.09);
      const trackColor = hexWithOpa(s.bgColor === '#12151C' ? '#3A4152' : s.bgColor, 100);
      return (
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background: `conic-gradient(from ${start + 90}deg, var(--accent) 0deg ${sweep}deg, ${trackColor} ${sweep}deg ${sweepTotal}deg, transparent ${sweepTotal}deg 360deg)`,
              WebkitMask: `radial-gradient(farthest-side, transparent calc(100% - ${thickness}px), #000 calc(100% - ${thickness}px + 1px))`,
              mask: `radial-gradient(farthest-side, transparent calc(100% - ${thickness}px), #000 calc(100% - ${thickness}px + 1px))`,
            }}
          />
        </div>
      );
    }
    case 'image':
      return <ImageVisual w={w} />;
    case 'textarea':
      return (
        <div style={{ ...boxStyle(s), width: '100%', height: '100%', ...textStyle(s), overflow: 'hidden' }}>
          {w.text ? w.text : <span style={{ color: hexWithOpa(s.textColor, 40) }}>Type here...</span>}
        </div>
      );
    case 'dropdown': {
      const options = (w.text ?? '').split('\n').filter(Boolean);
      const selected = options[Math.min(options.length - 1, Math.max(0, w.value ?? 0))] ?? '';
      return (
        <div style={{ ...boxStyle(s), width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: 8, ...textStyle(s), overflow: 'hidden' }}>
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selected}</span>
          <span style={{ opacity: 0.6, fontSize: s.fontSize * 0.8 }}>▾</span>
        </div>
      );
    }
    case 'roller': {
      const options = (w.text ?? '').split('\n').filter(Boolean);
      const sel = Math.min(options.length - 1, Math.max(0, w.value ?? 0));
      const rowH = ph / 3;
      const row = (i: number, highlight: boolean) => (
        <div
          key={i}
          style={{
            height: rowH,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: highlight ? '#FFFFFF' : hexWithOpa(s.textColor, 45),
            background: highlight ? 'var(--accent)' : 'transparent',
            fontSize: s.fontSize,
            fontFamily: "'Montserrat', 'Inter', sans-serif",
            overflow: 'hidden',
            whiteSpace: 'nowrap',
          }}
        >
          {options[i] ?? ''}
        </div>
      );
      return (
        <div style={{ ...boxStyle(s), width: '100%', height: '100%', overflow: 'hidden', padding: 0 }}>
          {row(sel - 1, false)}
          {row(sel, true)}
          {row(sel + 1, false)}
        </div>
      );
    }
    case 'spinner': {
      const thickness = Math.max(4, Math.min(pw, ph) * 0.12);
      return (
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          <div
            className="blox-spin"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background: `conic-gradient(from 0deg, ${s.bgColor} 0deg 100deg, ${hexWithOpa('#3A4152', 100)} 100deg 360deg)`,
              WebkitMask: `radial-gradient(farthest-side, transparent calc(100% - ${thickness}px), #000 calc(100% - ${thickness}px + 1px))`,
              mask: `radial-gradient(farthest-side, transparent calc(100% - ${thickness}px), #000 calc(100% - ${thickness}px + 1px))`,
            }}
          />
        </div>
      );
    }
    case 'led': {
      const on = w.checked !== false;
      const brightness = Math.max(0, Math.min(255, w.value ?? 255)) / 255;
      const glow = on ? brightness : 0.08;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            background: s.bgColor,
            opacity: 0.25 + glow * 0.75,
            boxShadow: on ? `0 0 ${12 * glow}px ${4 * glow}px ${hexWithOpa(s.bgColor, Math.round(glow * 70))}` : 'none',
          }}
        />
      );
    }
    case 'container':
    default:
      return <div style={{ ...boxStyle(s), width: '100%', height: '100%' }} />;
  }
}
