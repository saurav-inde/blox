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

const SERIES_COLORS = ['var(--accent)', '#FF6B6B', '#33C6A8', '#FFCE7A'];

const MONO = "'Montserrat', 'Inter', sans-serif";

function parseSeries(text?: string): number[][] {
  return (text ?? '')
    .split('\n')
    .map((l) => l.split(/[,\s]+/).map(Number).filter((n) => Number.isFinite(n)))
    .filter((s) => s.length > 0);
}

function ChartVisual({ w, pw, ph }: { w: WidgetIR; pw: number; ph: number }) {
  const s = w.style;
  const min = w.min ?? 0;
  const max = w.max ?? 100;
  const series = parseSeries(w.text);
  if (series.length === 0) series.push([min, (min + max) / 2, max]);
  const pad = 6;
  const iw = Math.max(1, pw - pad * 2);
  const ih = Math.max(1, ph - pad * 2);
  const isBar = w.variant === 'bar';
  const yFor = (v: number) => {
    const t = max === min ? 0 : (v - min) / (max - min);
    return pad + ih * (1 - Math.max(0, Math.min(1, t)));
  };
  return (
    <div style={{ ...boxStyle(s), width: '100%', height: '100%', overflow: 'hidden', padding: 0 }}>
      <svg width="100%" height="100%" viewBox={`0 0 ${pw} ${ph}`} preserveAspectRatio="none">
        {[0.25, 0.5, 0.75].map((g) => (
          <line key={g} x1={pad} x2={pw - pad} y1={pad + ih * g} y2={pad + ih * g} stroke={hexWithOpa(s.textColor, 10)} strokeWidth={1} />
        ))}
        {series.map((data, si) => {
          const color = SERIES_COLORS[si % SERIES_COLORS.length];
          const step = data.length > 1 ? iw / (data.length - 1) : 0;
          if (isBar) {
            const slot = iw / Math.max(1, data.length);
            const bw = Math.max(2, slot * 0.6);
            return data.map((v, i) => {
              const cx = pad + (data.length > 1 ? step * i : iw / 2);
              const y = yFor(v);
              return <rect key={`${si}-${i}`} x={cx - bw / 2} y={y} width={bw} height={Math.max(0, pad + ih - y)} fill={color} rx={1} opacity={0.85} />;
            });
          }
          const pts = data.map((v, i) => `${pad + step * i},${yFor(v)}`).join(' ');
          return <polyline key={si} points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />;
        })}
      </svg>
    </div>
  );
}

function TableVisual({ w }: { w: WidgetIR }) {
  const s = w.style;
  const rows = (w.text ?? '').split('\n').map((r) => r.split('|'));
  const nCols = Math.max(1, ...rows.map((r) => r.length));
  return (
    <div style={{ ...boxStyle(s), width: '100%', height: '100%', overflow: 'hidden', padding: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${nCols}, minmax(0, 1fr))`, fontSize: s.fontSize, color: s.textColor, fontFamily: MONO }}>
        {rows.map((cells, r) =>
          Array.from({ length: nCols }).map((_, c) => (
            <div
              key={`${r}-${c}`}
              style={{
                padding: '4px 8px',
                borderBottom: `1px solid ${hexWithOpa(s.textColor, 12)}`,
                borderRight: c < nCols - 1 ? `1px solid ${hexWithOpa(s.textColor, 8)}` : 'none',
                background: r === 0 ? hexWithOpa(s.textColor, 6) : 'transparent',
                fontWeight: r === 0 ? 700 : 500,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                textAlign: s.textAlign,
              }}
            >
              {(cells[c] ?? '').trim()}
            </div>
          )),
        )}
      </div>
    </div>
  );
}

function TabviewVisual({ w }: { w: WidgetIR }) {
  const s = w.style;
  const tabs = (w.text ?? '').split('\n').map((t) => t.trim()).filter(Boolean);
  const active = Math.min(Math.max(0, tabs.length - 1), Math.max(0, w.value ?? 0));
  const pos = w.variant ?? 'top';
  const vertical = pos === 'left' || pos === 'right';
  const bar = (
    <div style={{ display: 'flex', flexDirection: vertical ? 'column' : 'row', flex: 'none', background: hexWithOpa(s.textColor, 6) }}>
      {tabs.map((t, i) => (
        <div
          key={i}
          style={{
            padding: '6px 12px',
            fontSize: s.fontSize * 0.9,
            textAlign: 'center',
            color: i === active ? '#fff' : hexWithOpa(s.textColor, 55),
            borderBottom: !vertical ? `2px solid ${i === active ? 'var(--accent)' : 'transparent'}` : undefined,
            borderRight: vertical ? `2px solid ${i === active ? 'var(--accent)' : 'transparent'}` : undefined,
            fontWeight: i === active ? 700 : 500,
            whiteSpace: 'nowrap',
            fontFamily: MONO,
          }}
        >
          {t}
        </div>
      ))}
    </div>
  );
  const content = (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: hexWithOpa(s.textColor, 35), fontSize: 12, fontFamily: MONO }}>
      {tabs[active] ?? ''}
    </div>
  );
  return (
    <div style={{ ...boxStyle(s), width: '100%', height: '100%', overflow: 'hidden', padding: 0, display: 'flex', flexDirection: vertical ? 'row' : 'column' }}>
      {pos === 'bottom' || pos === 'right' ? (
        <>
          {content}
          {bar}
        </>
      ) : (
        <>
          {bar}
          {content}
        </>
      )}
    </div>
  );
}

function ListVisual({ w }: { w: WidgetIR }) {
  const s = w.style;
  const items = (w.text ?? '').split('\n').map((i) => i.trim()).filter(Boolean);
  const active = w.value ?? -1;
  let btnIdx = -1;
  return (
    <div style={{ ...boxStyle(s), width: '100%', height: '100%', overflow: 'hidden', padding: 0, fontFamily: MONO }}>
      {items.map((it, i) => {
        const header = it.startsWith('# ');
        if (!header) btnIdx += 1;
        const isActive = !header && btnIdx === active;
        return (
          <div
            key={i}
            style={{
              padding: header ? '7px 12px 3px' : '9px 12px',
              fontSize: header ? s.fontSize * 0.76 : s.fontSize,
              color: header ? hexWithOpa(s.textColor, 45) : isActive ? '#fff' : s.textColor,
              textTransform: header ? 'uppercase' : 'none',
              letterSpacing: header ? 0.6 : 0,
              background: isActive ? 'var(--accent)' : 'transparent',
              fontWeight: header ? 700 : 500,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {header ? it.slice(2).trim() : it}
          </div>
        );
      })}
    </div>
  );
}

function ButtonMatrixVisual({ w }: { w: WidgetIR }) {
  const s = w.style;
  const rows = (w.text ?? '').split('\n').map((r) => r.split(/\s+/).filter(Boolean)).filter((r) => r.length > 0);
  return (
    <div style={{ ...boxStyle(s), width: '100%', height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 4, padding: 6 }}>
      {rows.map((row, r) => (
        <div key={r} style={{ display: 'flex', gap: 4, flex: 1 }}>
          {row.map((b, c) => (
            <div
              key={c}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: hexWithOpa(s.textColor, 10),
                borderRadius: Math.min(6, s.radius || 6),
                color: s.textColor,
                fontSize: s.fontSize,
                fontFamily: MONO,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                minWidth: 0,
              }}
            >
              {b}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function ScaleVisual({ w, pw, ph }: { w: WidgetIR; pw: number; ph: number }) {
  const s = w.style;
  const variant = w.variant ?? 'horizontal';
  const min = w.min ?? 0;
  const max = w.max ?? 100;
  const total = 21;
  const majorEvery = 5;
  const ticks = Array.from({ length: total });
  const labelFor = (i: number) => Math.round(min + (i / (total - 1)) * (max - min));

  if (variant === 'round') {
    const R = Math.min(pw, ph) * 0.42;
    const startAngle = 135;
    const sweep = 270;
    return (
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        {ticks.map((_, i) => {
          const major = i % majorEvery === 0;
          const ang = startAngle + (i / (total - 1)) * sweep;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: 1.5,
                height: major ? R * 0.28 : R * 0.16,
                background: hexWithOpa(s.textColor, major ? 90 : 45),
                transformOrigin: 'center center',
                transform: `translate(-50%, -50%) rotate(${ang}deg) translateY(${-R}px)`,
              }}
            />
          );
        })}
      </div>
    );
  }

  const vertical = variant === 'vertical';
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {ticks.map((_, i) => {
        const major = i % majorEvery === 0;
        const at = `${(i / (total - 1)) * 100}%`;
        return vertical ? (
          <div key={i} style={{ position: 'absolute', top: at, left: 0, height: 1, width: major ? '55%' : '30%', background: hexWithOpa(s.textColor, major ? 90 : 45) }} />
        ) : (
          <div key={i} style={{ position: 'absolute', left: at, top: 0, width: 1, height: major ? '55%' : '30%', background: hexWithOpa(s.textColor, major ? 90 : 45) }} />
        );
      })}
      {ticks.map((_, i) => {
        if (i % majorEvery !== 0) return null;
        const at = `${(i / (total - 1)) * 100}%`;
        return vertical ? (
          <div key={`l${i}`} style={{ position: 'absolute', left: '58%', top: at, transform: 'translateY(-50%)', fontSize: s.fontSize * 0.85, color: s.textColor, fontFamily: MONO }}>{labelFor(i)}</div>
        ) : (
          <div key={`l${i}`} style={{ position: 'absolute', top: '60%', left: at, transform: 'translateX(-50%)', fontSize: s.fontSize * 0.85, color: s.textColor, fontFamily: MONO }}>{labelFor(i)}</div>
        );
      })}
    </div>
  );
}

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function CalendarVisual({ w }: { w: WidgetIR }) {
  const s = w.style;
  const m = (w.text ?? '').match(/^\s*(\d{4})-(\d{1,2})-(\d{1,2})/);
  const year = m ? Number(m[1]) : 2024;
  const month = m ? Math.min(12, Math.max(1, Number(m[2]))) : 1;
  const today = m ? Number(m[3]) : 0;
  const startDow = new Date(year, month - 1, 1).getDay();
  const daysIn = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysIn; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return (
    <div style={{ ...boxStyle(s), width: '100%', height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column', fontFamily: MONO, color: s.textColor, padding: 8, gap: 2 }}>
      <div style={{ textAlign: 'center', fontWeight: 700, fontSize: s.fontSize }}>{MONTHS[month - 1]} {year}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', fontSize: s.fontSize * 0.8, opacity: 0.55 }}>
        {DOW.map((d, i) => (
          <div key={i} style={{ textAlign: 'center', padding: '1px 0' }}>{d}</div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gridAutoRows: '1fr', flex: 1, fontSize: s.fontSize * 0.82 }}>
        {cells.map((d, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {d ? (
              <span
                style={{
                  width: '1.7em',
                  height: '1.7em',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  background: d === today ? 'var(--accent)' : 'transparent',
                  color: d === today ? '#fff' : s.textColor,
                }}
              >
                {d}
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function KeyboardVisual({ w }: { w: WidgetIR }) {
  const s = w.style;
  const mode = w.variant ?? 'text_lower';
  let rows: string[][];
  if (mode === 'number') {
    rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['+/-', '0', '.']];
  } else if (mode === 'special') {
    rows = [['1', '2', '3', '4', '5'], ['!', '@', '#', '$', '%'], ['&', '*', '(', ')', '-'], ['⌫', '_', '=', '+', '↵']];
  } else {
    const upper = mode === 'text_upper';
    const r1 = 'qwertyuiop';
    const r2 = 'asdfghjkl';
    const r3 = 'zxcvbnm';
    const to = (str: string) => (upper ? str.toUpperCase() : str).split('');
    rows = [to(r1), to(r2), [...to(r3), '⌫'], ['123', '␣', '↵']];
  }
  return (
    <div style={{ ...boxStyle(s), width: '100%', height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 3, padding: 5 }}>
      {rows.map((row, r) => (
        <div key={r} style={{ display: 'flex', gap: 3, flex: 1, justifyContent: 'center' }}>
          {row.map((k, c) => (
            <div
              key={c}
              style={{
                flex: k === '␣' ? 4 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: hexWithOpa(s.textColor, 10),
                borderRadius: 4,
                color: s.textColor,
                fontSize: s.fontSize * 0.85,
                fontFamily: MONO,
                minWidth: 0,
              }}
            >
              {k}
            </div>
          ))}
        </div>
      ))}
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
    case 'chart':
      return <ChartVisual w={w} pw={pw} ph={ph} />;
    case 'table':
      return <TableVisual w={w} />;
    case 'tabview':
      return <TabviewVisual w={w} />;
    case 'list':
      return <ListVisual w={w} />;
    case 'buttonmatrix':
      return <ButtonMatrixVisual w={w} />;
    case 'spinbox':
      return (
        <div style={{ ...boxStyle(s), width: '100%', height: '100%', display: 'flex', alignItems: 'center', ...textStyle(s), padding: 0 }}>
          <div style={{ width: '22%', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.5, fontSize: s.fontSize * 1.1 }}>−</div>
          <div style={{ flex: 1, textAlign: 'center', fontWeight: 600, overflow: 'hidden' }}>{w.value ?? 0}</div>
          <div style={{ width: '22%', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.5, fontSize: s.fontSize * 1.1 }}>+</div>
        </div>
      );
    case 'scale':
      return <ScaleVisual w={w} pw={pw} ph={ph} />;
    case 'calendar':
      return <CalendarVisual w={w} />;
    case 'keyboard':
      return <KeyboardVisual w={w} />;
    case 'container':
    default:
      return <div style={{ ...boxStyle(s), width: '100%', height: '100%' }} />;
  }
}
