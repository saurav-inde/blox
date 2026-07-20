import React, { useRef, useState } from 'react';
import { useStore } from '../state/store';
import { useSelectedWidget } from './Canvas';
import { defaultAnim, uid } from '../ir/factory';
import { nearestFontSize } from '../codegen/lvgl';
import { MAX_ASSET_DIM } from '../codegen/assets';
import type { AnimIR, AnimKind, AnimPath, EventTrigger, WidgetIR } from '../ir/types';

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

/** Image source picker: LVGL symbol or uploaded asset. */
function ImageSourceSection({ w }: { w: WidgetIR }) {
  const assets = useStore((s) => s.project.assets);
  const updateWidget = useStore((s) => s.updateWidget);
  const addAsset = useStore((s) => s.addAsset);
  const removeAsset = useStore((s) => s.removeAsset);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isAsset = w.src?.startsWith('asset:');

  const upload = (file: File) => {
    setUploadError(null);
    if (!/^image\/(png|jpeg|webp|svg\+xml|gif)$/.test(file.type)) {
      setUploadError(`Unsupported file type "${file.type || 'unknown'}" — use PNG, JPEG, WebP, GIF or SVG.`);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(`File is ${(file.size / 1024 / 1024).toFixed(1)} MB — max is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setUploadError('Could not read the file.');
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (!iw || !ih) {
          setUploadError('Image decoded to zero size.');
          return;
        }
        if (iw > MAX_ASSET_DIM || ih > MAX_ASSET_DIM) {
          setUploadError(`Note: ${iw}×${ih} exceeds ${MAX_ASSET_DIM}px — it will be downscaled at C export.`);
        }
        const asset = {
          id: uid('img'),
          name: file.name.replace(/\.[^.]+$/, '') || 'image',
          width: iw,
          height: ih,
          dataUrl,
        };
        addAsset(asset);
        useStore.getState().updateWidget(w.id, { src: `asset:${asset.id}` });
      };
      img.onerror = () => setUploadError('Browser could not decode this image.');
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="prop-row single">
      <div className="field">
        <label>Source</label>
        <div className="seg" style={{ marginBottom: 6 }}>
          <button
            className={!isAsset ? 'on' : ''}
            onClick={() => {
              useStore.getState().commit();
              updateWidget(w.id, { src: 'LV_SYMBOL_IMAGE' });
            }}
          >
            Symbol
          </button>
          <button
            className={isAsset ? 'on' : ''}
            onClick={() => {
              if (assets.length > 0) {
                useStore.getState().commit();
                updateWidget(w.id, { src: `asset:${assets[0].id}` });
              } else {
                fileRef.current?.click();
              }
            }}
          >
            Image asset
          </button>
        </div>
        {isAsset && (
          <>
            {assets.map((a) => (
              <div key={a.id} className="asset-row" style={{ background: w.src === `asset:${a.id}` ? 'var(--accent-soft)' : undefined }}>
                <img className="asset-thumb" src={a.dataUrl} alt="" />
                <span
                  style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer' }}
                  onClick={() => {
                    useStore.getState().commit();
                    updateWidget(w.id, { src: `asset:${a.id}` });
                  }}
                >
                  {a.name} <span style={{ color: 'var(--text-2)' }}>{a.width}×{a.height}</span>
                </span>
                <button
                  className="chip-x"
                  title="Remove asset from project"
                  onClick={() => removeAsset(a.id)}
                >
                  ✕
                </button>
              </div>
            ))}
            <button className="btn small" style={{ marginTop: 4 }} onClick={() => fileRef.current?.click()}>
              ⬆ Upload image…
            </button>
          </>
        )}
        {uploadError && (
          <div style={{ color: uploadError.startsWith('Note:') ? '#ffce7a' : 'var(--danger)', fontSize: 10.5, marginTop: 4, lineHeight: 1.5 }}>
            {uploadError}
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
}

/* ── tiny field helpers ─────────────────────────────────────────── */

function Num({
  label,
  value,
  onChange,
  min,
  max,
  step,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      <input
        type="number"
        value={Number.isFinite(value) ? Math.round(value) : 0}
        min={min}
        max={max}
        step={step ?? 1}
        onFocus={() => useStore.getState().commit()}
        onChange={(e) => {
          const v = Number(e.target.value);
          // empty/garbage input must never poison the IR with NaN
          if (Number.isFinite(v)) onChange(v);
        }}
      />
    </div>
  );
}

function Txt({ label, value, onChange, area }: { label: string; value: string; onChange: (v: string) => void; area?: boolean }) {
  return (
    <div className="field">
      <label>{label}</label>
      {area ? (
        <textarea value={value} onFocus={() => useStore.getState().commit()} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input type="text" value={value} onFocus={() => useStore.getState().commit()} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="color-field">
        <input type="color" value={value} onFocus={() => useStore.getState().commit()} onChange={(e) => onChange(e.target.value)} />
        <input
          type="text"
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            if (/^#[0-9a-fA-F]{6}$/.test(v)) onChange(v);
          }}
        />
      </div>
    </div>
  );
}

function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { v: T; l: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="seg">
        {options.map((o) => (
          <button
            key={o.v}
            className={o.v === value ? 'on' : ''}
            onClick={() => {
              useStore.getState().commit();
              onChange(o.v);
            }}
          >
            {o.l}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ── sections ───────────────────────────────────────────────────── */

const SYMBOL_OPTIONS = [
  'LV_SYMBOL_IMAGE', 'LV_SYMBOL_WIFI', 'LV_SYMBOL_BATTERY_FULL', 'LV_SYMBOL_PLAY', 'LV_SYMBOL_PAUSE',
  'LV_SYMBOL_STOP', 'LV_SYMBOL_PREV', 'LV_SYMBOL_NEXT', 'LV_SYMBOL_AUDIO', 'LV_SYMBOL_BLUETOOTH',
  'LV_SYMBOL_SETTINGS', 'LV_SYMBOL_HOME', 'LV_SYMBOL_POWER', 'LV_SYMBOL_OK', 'LV_SYMBOL_CLOSE',
  'LV_SYMBOL_BELL', 'LV_SYMBOL_CHARGE', 'LV_SYMBOL_WARNING', 'LV_SYMBOL_GPS', 'LV_SYMBOL_TRASH',
  'LV_SYMBOL_EDIT', 'LV_SYMBOL_REFRESH',
];

const ANIM_KINDS: { v: AnimKind; l: string }[] = [
  { v: 'fade_in', l: 'Fade in' },
  { v: 'slide_in_left', l: 'Slide ←' },
  { v: 'slide_in_right', l: 'Slide →' },
  { v: 'slide_in_top', l: 'Slide ↓' },
  { v: 'slide_in_bottom', l: 'Slide ↑' },
  { v: 'grow', l: 'Grow' },
];

const ANIM_PATHS: { v: AnimPath; l: string }[] = [
  { v: 'linear', l: 'Linear' },
  { v: 'ease_in', l: 'Ease in' },
  { v: 'ease_out', l: 'Ease out' },
  { v: 'ease_in_out', l: 'Ease in-out' },
  { v: 'overshoot', l: 'Overshoot' },
  { v: 'bounce', l: 'Bounce' },
];

const TRIGGERS: { v: EventTrigger; l: string }[] = [
  { v: 'clicked', l: 'Clicked' },
  { v: 'long_pressed', l: 'Long press' },
  { v: 'value_changed', l: 'Value changed' },
];

function ScreenInspector() {
  const project = useStore((s) => s.project);
  const activeScreenId = useStore((s) => s.activeScreenId);
  const updateScreen = useStore((s) => s.updateScreen);
  const screen = project.screens.find((sc) => sc.id === activeScreenId);
  if (!screen) return null;
  return (
    <>
      <div className="panel-section">
        <div className="panel-title">Screen</div>
        <div className="prop-row single">
          <Txt label="Name" value={screen.name} onChange={(v) => updateScreen(screen.id, { name: v })} />
        </div>
        <div className="prop-row single">
          <Seg
            label="Shape"
            value={screen.shape ?? 'rect'}
            options={[{ v: 'rect', l: '▭ Rectangular' }, { v: 'circle', l: '◯ Circular' }]}
            onChange={(v) => {
              useStore.getState().commit();
              if (v === 'circle') {
                const d = Math.min(screen.width, screen.height);
                updateScreen(screen.id, { shape: v, width: d, height: d });
              } else {
                updateScreen(screen.id, { shape: v });
              }
            }}
          />
        </div>
        {screen.shape === 'circle' ? (
          <div className="prop-row single">
            <Num
              label="Diameter"
              value={screen.width}
              onChange={(v) => {
                const d = Math.max(32, v);
                updateScreen(screen.id, { width: d, height: d });
              }}
            />
          </div>
        ) : (
          <div className="prop-row">
            <Num label="Width" value={screen.width} onChange={(v) => updateScreen(screen.id, { width: Math.max(32, v) })} />
            <Num label="Height" value={screen.height} onChange={(v) => updateScreen(screen.id, { height: Math.max(32, v) })} />
          </div>
        )}
        <div className="prop-row single">
          <Color label="Background" value={screen.bgColor} onChange={(v) => updateScreen(screen.id, { bgColor: v })} />
        </div>
        <div className="prop-row">
          <div className="field">
            <label>Presets</label>
            <select
              value=""
              onChange={(e) => {
                if (!e.target.value) return;
                const [dims, shape] = e.target.value.split(':');
                const [w, h] = dims.split('x').map(Number);
                useStore.getState().commit();
                updateScreen(screen.id, { width: w, height: h, shape: (shape as 'circle' | 'rect') ?? 'rect' });
              }}
            >
              <option value="">Pick…</option>
              <optgroup label="Rectangular">
                <option value="320x240:rect">320 × 240 (QVGA)</option>
                <option value="480x320:rect">480 × 320 (HVGA)</option>
                <option value="800x480:rect">800 × 480 (WVGA)</option>
                <option value="1024x600:rect">1024 × 600</option>
              </optgroup>
              <optgroup label="Round displays">
                <option value="240x240:circle">240 round (GC9A01)</option>
                <option value="360x360:circle">360 round (AMOLED)</option>
                <option value="466x466:circle">466 round (smartwatch)</option>
                <option value="480x480:circle">480 round (cluster)</option>
              </optgroup>
            </select>
          </div>
        </div>
      </div>
      <div className="inspector-empty">
        Select a widget on the canvas
        <br />
        to edit its properties.
      </div>
    </>
  );
}

export function Inspector() {
  const w = useSelectedWidget();
  const updateWidget = useStore((s) => s.updateWidget);
  const updateStyle = useStore((s) => s.updateStyle);
  const updateFlex = useStore((s) => s.updateFlex);

  if (!w) return <ScreenInspector />;

  const hasText = ['label', 'button', 'checkbox', 'textarea'].includes(w.type);
  const hasOptions = ['dropdown', 'roller'].includes(w.type);
  const hasValue = ['slider', 'bar', 'arc', 'spinbox'].includes(w.type);
  const hasChecked = ['switch', 'checkbox'].includes(w.type);
  const hasTypography =
    hasText || hasOptions ||
    ['table', 'list', 'buttonmatrix', 'spinbox', 'tabview', 'calendar', 'scale'].includes(w.type);
  const mappedFont = nearestFontSize(w.style.fontSize);

  const patchAnim = (id: string, patch: Partial<AnimIR>) => {
    useStore.getState().commit();
    updateWidget(w.id, { anims: w.anims.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  };

  return (
    <>
      {/* identity */}
      <div className="panel-section">
        <div className="panel-title">{w.type}</div>
        <div className="prop-row single">
          <Txt label="Name" value={w.name} onChange={(v) => updateWidget(w.id, { name: v })} />
        </div>
        {hasText && (
          <div className="prop-row single">
            <Txt label="Text" value={w.text ?? ''} onChange={(v) => updateWidget(w.id, { text: v })} area={w.type === 'textarea'} />
          </div>
        )}
        {hasOptions && (
          <>
            <div className="prop-row single">
              <Txt label="Options (one per line)" value={w.text ?? ''} onChange={(v) => updateWidget(w.id, { text: v })} area />
            </div>
            <div className="prop-row single">
              <Num
                label="Selected index"
                value={w.value ?? 0}
                min={0}
                onChange={(v) => updateWidget(w.id, { value: Math.max(0, v) })}
              />
            </div>
          </>
        )}
        {w.type === 'chart' && (
          <>
            <div className="prop-row single">
              <Seg
                label="Type"
                value={w.variant ?? 'line'}
                options={[{ v: 'line', l: 'Line' }, { v: 'bar', l: 'Bar' }]}
                onChange={(v) => updateWidget(w.id, { variant: v })}
              />
            </div>
            <div className="prop-row single">
              <Txt label="Series (one per line, comma-separated)" value={w.text ?? ''} onChange={(v) => updateWidget(w.id, { text: v })} area />
            </div>
            <div className="prop-row">
              <Num label="Y min" value={w.min ?? 0} onChange={(v) => updateWidget(w.id, { min: v })} />
              <Num label="Y max" value={w.max ?? 100} onChange={(v) => updateWidget(w.id, { max: v })} />
            </div>
          </>
        )}
        {w.type === 'table' && (
          <div className="prop-row single">
            <Txt label="Rows (cells split by | )" value={w.text ?? ''} onChange={(v) => updateWidget(w.id, { text: v })} area />
          </div>
        )}
        {w.type === 'tabview' && (
          <>
            <div className="prop-row single">
              <Seg
                label="Tab bar"
                value={w.variant ?? 'top'}
                options={[{ v: 'top', l: 'Top' }, { v: 'bottom', l: 'Bot' }, { v: 'left', l: 'Left' }, { v: 'right', l: 'Right' }]}
                onChange={(v) => updateWidget(w.id, { variant: v })}
              />
            </div>
            <div className="prop-row single">
              <Txt label="Tabs (one per line)" value={w.text ?? ''} onChange={(v) => updateWidget(w.id, { text: v })} area />
            </div>
            <div className="prop-row single">
              <Num label="Active tab" value={w.value ?? 0} min={0} onChange={(v) => updateWidget(w.id, { value: Math.max(0, v) })} />
            </div>
          </>
        )}
        {w.type === 'list' && (
          <>
            <div className="prop-row single">
              <Txt label="Items (one per line, '# ' = section)" value={w.text ?? ''} onChange={(v) => updateWidget(w.id, { text: v })} area />
            </div>
            <div className="prop-row single">
              <Num label="Selected item" value={w.value ?? 0} min={0} onChange={(v) => updateWidget(w.id, { value: Math.max(0, v) })} />
            </div>
          </>
        )}
        {w.type === 'buttonmatrix' && (
          <div className="prop-row single">
            <Txt label="Buttons (space = next, line = new row)" value={w.text ?? ''} onChange={(v) => updateWidget(w.id, { text: v })} area />
          </div>
        )}
        {w.type === 'scale' && (
          <div className="prop-row single">
            <Seg
              label="Mode"
              value={w.variant ?? 'horizontal'}
              options={[{ v: 'horizontal', l: 'Horiz' }, { v: 'vertical', l: 'Vert' }, { v: 'round', l: 'Round' }]}
              onChange={(v) => updateWidget(w.id, { variant: v })}
            />
          </div>
        )}
        {w.type === 'scale' && (
          <div className="prop-row">
            <Num label="Min" value={w.min ?? 0} onChange={(v) => updateWidget(w.id, { min: v })} />
            <Num label="Max" value={w.max ?? 100} onChange={(v) => updateWidget(w.id, { max: v })} />
          </div>
        )}
        {w.type === 'calendar' && (
          <div className="prop-row single">
            <Txt label="Date (YYYY-MM-DD)" value={w.text ?? ''} onChange={(v) => updateWidget(w.id, { text: v })} />
          </div>
        )}
        {w.type === 'keyboard' && (
          <div className="prop-row single">
            <Seg
              label="Mode"
              value={w.variant ?? 'text_lower'}
              options={[{ v: 'text_lower', l: 'abc' }, { v: 'text_upper', l: 'ABC' }, { v: 'number', l: '123' }, { v: 'special', l: '#+=' }]}
              onChange={(v) => updateWidget(w.id, { variant: v })}
            />
          </div>
        )}
        {w.type === 'led' && (
          <>
            <div className="prop-row">
              <Num label="Brightness" value={w.value ?? 255} min={0} max={255} onChange={(v) => updateWidget(w.id, { value: Math.max(0, Math.min(255, v)) })} />
              <div className="field">
                <label>State</label>
                <div className="seg">
                  <button className={w.checked !== false ? 'on' : ''} onClick={() => { useStore.getState().commit(); updateWidget(w.id, { checked: true }); }}>On</button>
                  <button className={w.checked === false ? 'on' : ''} onClick={() => { useStore.getState().commit(); updateWidget(w.id, { checked: false }); }}>Off</button>
                </div>
              </div>
            </div>
          </>
        )}
        {w.type === 'image' && (
          <>
            <ImageSourceSection w={w} />
            {!w.src?.startsWith('asset:') && (
              <div className="prop-row single">
                <div className="field">
                  <label>Symbol</label>
                  <select
                    value={w.src ?? ''}
                    onChange={(e) => {
                      useStore.getState().commit();
                      updateWidget(w.id, { src: e.target.value });
                    }}
                  >
                    {SYMBOL_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s.replace('LV_SYMBOL_', '')}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </>
        )}
        {hasValue && (
          <div className="prop-row quad" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <Num label="Min" value={w.min ?? 0} onChange={(v) => updateWidget(w.id, { min: v })} />
            <Num label="Max" value={w.max ?? 100} onChange={(v) => updateWidget(w.id, { max: v })} />
            <Num label="Value" value={w.value ?? 0} onChange={(v) => updateWidget(w.id, { value: v })} />
          </div>
        )}
        {hasChecked && (
          <div className="check-row">
            <span>Checked</span>
            <input
              type="checkbox"
              checked={!!w.checked}
              onChange={(e) => {
                useStore.getState().commit();
                updateWidget(w.id, { checked: e.target.checked });
              }}
            />
          </div>
        )}
      </div>

      {/* layout */}
      <div className="panel-section">
        <div className="panel-title">Layout</div>
        <div className="prop-row" style={{ gridTemplateColumns: 'auto 1fr' }}>
          <div className="field">
            <label>Anchor</label>
            <div className="align-grid">
              {(['top_left', 'top_mid', 'top_right', 'left_mid', 'center', 'right_mid', 'bottom_left', 'bottom_mid', 'bottom_right'] as const).map((a) => (
                <button
                  key={a}
                  className={w.align === a ? 'on' : ''}
                  title={a.replace('_', ' ')}
                  onClick={() => {
                    useStore.getState().commit();
                    // keep the widget visually in place is complex; just reset offsets
                    updateWidget(w.id, { align: a, x: 0, y: 0 });
                  }}
                />
              ))}
            </div>
          </div>
          <div className="field">
            <label>Offsets (from anchor)</label>
            <div className="prop-row" style={{ marginBottom: 0 }}>
              <Num label="X" value={w.x} onChange={(v) => updateWidget(w.id, { x: v })} />
              <Num label="Y" value={w.y} onChange={(v) => updateWidget(w.id, { y: v })} />
            </div>
          </div>
        </div>
        <div className="prop-row">
          <div className="field">
            <label>W {w.wUnit === 'pct' ? '(%)' : '(px)'}</label>
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                type="number"
                value={Number.isFinite(w.w) ? Math.round(w.w) : 0}
                min={1}
                max={w.wUnit === 'pct' ? 100 : 8192}
                style={{ flex: 1, minWidth: 0 }}
                onFocus={() => useStore.getState().commit()}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) updateWidget(w.id, { w: Math.max(1, v) });
                }}
              />
              <button
                className="btn small"
                title="Toggle px / % of parent"
                onClick={() => {
                  useStore.getState().commit();
                  updateWidget(w.id, { wUnit: w.wUnit === 'pct' ? 'px' : 'pct', w: w.wUnit === 'pct' ? 100 : 50 });
                }}
              >
                {w.wUnit === 'pct' ? '%' : 'px'}
              </button>
            </div>
          </div>
          <div className="field">
            <label>H {w.hUnit === 'pct' ? '(%)' : '(px)'}</label>
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                type="number"
                value={Number.isFinite(w.h) ? Math.round(w.h) : 0}
                min={1}
                max={w.hUnit === 'pct' ? 100 : 8192}
                style={{ flex: 1, minWidth: 0 }}
                onFocus={() => useStore.getState().commit()}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) updateWidget(w.id, { h: Math.max(1, v) });
                }}
              />
              <button
                className="btn small"
                title="Toggle px / % of parent"
                onClick={() => {
                  useStore.getState().commit();
                  updateWidget(w.id, { hUnit: w.hUnit === 'pct' ? 'px' : 'pct', h: w.hUnit === 'pct' ? 50 : 30 });
                }}
              >
                {w.hUnit === 'pct' ? '%' : 'px'}
              </button>
            </div>
          </div>
        </div>
        <div className="prop-row quad">
          <Num label="Pad T" value={w.style.padTop} onChange={(v) => updateStyle(w.id, { padTop: v })} />
          <Num label="Pad R" value={w.style.padRight} onChange={(v) => updateStyle(w.id, { padRight: v })} />
          <Num label="Pad B" value={w.style.padBottom} onChange={(v) => updateStyle(w.id, { padBottom: v })} />
          <Num label="Pad L" value={w.style.padLeft} onChange={(v) => updateStyle(w.id, { padLeft: v })} />
        </div>
      </div>

      {/* auto layout (containers) */}
      {w.type === 'container' && (
        <div className="panel-section">
          <div className="panel-title">
            Auto layout
            <input
              type="checkbox"
              checked={w.flex.enabled}
              onChange={(e) => {
                useStore.getState().commit();
                updateFlex(w.id, { enabled: e.target.checked });
              }}
            />
          </div>
          {w.flex.enabled && (
            <>
              <div className="prop-row">
                <Seg
                  label="Direction"
                  value={w.flex.direction}
                  options={[{ v: 'row', l: '→ Row' }, { v: 'column', l: '↓ Column' }]}
                  onChange={(v) => updateFlex(w.id, { direction: v })}
                />
                <Num label="Gap" value={w.flex.gap} onChange={(v) => updateFlex(w.id, { gap: v })} min={0} />
              </div>
              <div className="prop-row single">
                <div className="field">
                  <label>Main axis</label>
                  <select
                    value={w.flex.main}
                    onChange={(e) => {
                      useStore.getState().commit();
                      updateFlex(w.id, { main: e.target.value as any });
                    }}
                  >
                    <option value="start">Start</option>
                    <option value="center">Center</option>
                    <option value="end">End</option>
                    <option value="space_between">Space between</option>
                    <option value="space_around">Space around</option>
                    <option value="space_evenly">Space evenly</option>
                  </select>
                </div>
              </div>
              <div className="prop-row">
                <Seg
                  label="Cross axis"
                  value={w.flex.cross}
                  options={[{ v: 'start', l: 'Start' }, { v: 'center', l: 'Center' }, { v: 'end', l: 'End' }]}
                  onChange={(v) => updateFlex(w.id, { cross: v })}
                />
                <Seg
                  label="Wrap"
                  value={w.flex.wrap ? 'yes' : 'no'}
                  options={[{ v: 'no', l: 'No' }, { v: 'yes', l: 'Wrap' }]}
                  onChange={(v) => updateFlex(w.id, { wrap: v === 'yes' })}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* fill & stroke */}
      <div className="panel-section">
        <div className="panel-title">Fill & border</div>
        <div className="prop-row">
          <Color label="Fill" value={w.style.bgColor} onChange={(v) => updateStyle(w.id, { bgColor: v })} />
          <Num label="Opacity %" value={w.style.bgOpa} min={0} max={100} onChange={(v) => updateStyle(w.id, { bgOpa: Math.max(0, Math.min(100, v)) })} />
        </div>
        <div className="prop-row">
          <Num label="Radius" value={w.style.radius} min={0} onChange={(v) => updateStyle(w.id, { radius: v })} />
          <Num label="Border W" value={w.style.borderWidth} min={0} onChange={(v) => updateStyle(w.id, { borderWidth: v })} />
        </div>
        {w.style.borderWidth > 0 && (
          <div className="prop-row single">
            <Color label="Border color" value={w.style.borderColor} onChange={(v) => updateStyle(w.id, { borderColor: v })} />
          </div>
        )}
        <div className="prop-row">
          <Num label="Shadow" value={w.style.shadowWidth} min={0} onChange={(v) => updateStyle(w.id, { shadowWidth: v })} />
          <Num label="Shadow Y" value={w.style.shadowOfsY} onChange={(v) => updateStyle(w.id, { shadowOfsY: v })} />
        </div>
        {w.style.shadowWidth > 0 && (
          <div className="prop-row">
            <Color label="Shadow color" value={w.style.shadowColor} onChange={(v) => updateStyle(w.id, { shadowColor: v })} />
            <Num label="Shadow %" value={w.style.shadowOpa} min={0} max={100} onChange={(v) => updateStyle(w.id, { shadowOpa: v })} />
          </div>
        )}
      </div>

      {/* typography */}
      {(hasTypography || w.type === 'image') && (
        <div className="panel-section">
          <div className="panel-title">Typography</div>
          <div className="prop-row">
            <Color label="Color" value={w.style.textColor} onChange={(v) => updateStyle(w.id, { textColor: v })} />
            <Num label="Size" value={w.style.fontSize} min={8} max={48} onChange={(v) => updateStyle(w.id, { fontSize: v })} />
          </div>
          {hasTypography && (
            <>
              <div className="prop-row">
                <Seg
                  label="Align"
                  value={w.style.textAlign}
                  options={[{ v: 'left', l: '⟸' }, { v: 'center', l: '≡' }, { v: 'right', l: '⟹' }]}
                  onChange={(v) => updateStyle(w.id, { textAlign: v })}
                />
                <Num label="Letter sp." value={w.style.letterSpace} onChange={(v) => updateStyle(w.id, { letterSpace: v })} />
              </div>
              <div style={{ color: 'var(--text-2)', fontSize: 10.5, marginTop: 2 }}>
                → lv_font_montserrat_{mappedFont}
              </div>
            </>
          )}
        </div>
      )}

      {/* animations */}
      <div className="panel-section">
        <div className="panel-title">
          Animations
          <button
            className="btn ghost small"
            onClick={() => {
              useStore.getState().commit();
              updateWidget(w.id, { anims: [...w.anims, defaultAnim()] });
            }}
          >
            ＋
          </button>
        </div>
        {w.anims.length === 0 && (
          <div style={{ color: 'var(--text-2)', fontSize: 11 }}>No entrance animation.</div>
        )}
        {w.anims.map((a) => (
          <div key={a.id} className="anim-chip" style={{ flexWrap: 'wrap' }}>
            <select value={a.kind} onChange={(e) => patchAnim(a.id, { kind: e.target.value as AnimKind })}>
              {ANIM_KINDS.map((k) => (
                <option key={k.v} value={k.v}>{k.l}</option>
              ))}
            </select>
            <select value={a.path} onChange={(e) => patchAnim(a.id, { path: e.target.value as AnimPath })}>
              {ANIM_PATHS.map((p) => (
                <option key={p.v} value={p.v}>{p.l}</option>
              ))}
            </select>
            <input
              type="number"
              style={{ width: 56 }}
              value={a.duration}
              title="Duration (ms)"
              onChange={(e) => patchAnim(a.id, { duration: Number(e.target.value) })}
            />
            <input
              type="number"
              style={{ width: 50 }}
              value={a.delay}
              title="Delay (ms)"
              onChange={(e) => patchAnim(a.id, { delay: Number(e.target.value) })}
            />
            <button
              className="chip-x"
              onClick={() => {
                useStore.getState().commit();
                updateWidget(w.id, { anims: w.anims.filter((x) => x.id !== a.id) });
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      {/* events */}
      <div className="panel-section" style={{ borderBottom: 'none' }}>
        <div className="panel-title">
          Events
          <button
            className="btn ghost small"
            onClick={() => {
              useStore.getState().commit();
              const cb = `on_${w.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_clicked`;
              updateWidget(w.id, { events: [...w.events, { trigger: 'clicked', callback: cb }] });
            }}
          >
            ＋
          </button>
        </div>
        {w.events.length === 0 && <div style={{ color: 'var(--text-2)', fontSize: 11 }}>No callbacks.</div>}
        {w.events.map((ev, i) => (
          <div key={i} className="event-chip" style={{ flexWrap: 'wrap' }}>
            <select
              value={ev.trigger}
              onChange={(e) => {
                useStore.getState().commit();
                const events = w.events.map((x, j) => (j === i ? { ...x, trigger: e.target.value as EventTrigger } : x));
                updateWidget(w.id, { events });
              }}
            >
              {TRIGGERS.map((t) => (
                <option key={t.v} value={t.v}>{t.l}</option>
              ))}
            </select>
            <input
              type="text"
              style={{ flex: 1, minWidth: 90, fontFamily: 'var(--mono)' }}
              value={ev.callback}
              onFocus={() => useStore.getState().commit()}
              onChange={(e) => {
                const events = w.events.map((x, j) => (j === i ? { ...x, callback: e.target.value } : x));
                updateWidget(w.id, { events });
              }}
            />
            <button
              className="chip-x"
              onClick={() => {
                useStore.getState().commit();
                updateWidget(w.id, { events: w.events.filter((_, j) => j !== i) });
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
