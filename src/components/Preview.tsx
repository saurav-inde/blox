import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../state/store';
import type { AnimIR, AnimPath, WidgetIR } from '../ir/types';
import { WidgetVisual } from './WidgetView';
import { resolveBox, contentSize, flexContainerStyles } from './layout';

/**
 * Runtime preview: plays the same entrance animations the generated
 * lv_anim code will run, with easing curves matching LVGL's anim paths,
 * and makes widgets interactive (sliders drag, switches/checkboxes
 * toggle, buttons press) without touching the project document.
 */

/* Easing functions mirroring lv_anim_path_* */
const EASE: Record<AnimPath, (t: number) => number> = {
  linear: (t) => t,
  ease_in: (t) => t * t * t,
  ease_out: (t) => 1 - Math.pow(1 - t, 3),
  ease_in_out: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  overshoot: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  bounce: (t) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

interface Entrance {
  opacity: number;
  dx: number;
  dy: number;
  scale: number;
}

function useEntrance(anims: AnimIR[], runKey: number): Entrance {
  const [state, setState] = useState<Entrance>({ opacity: 1, dx: 0, dy: 0, scale: 1 });

  useEffect(() => {
    if (!anims || anims.length === 0) {
      setState({ opacity: 1, dx: 0, dy: 0, scale: 1 });
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const e: Entrance = { opacity: 1, dx: 0, dy: 0, scale: 1 };
      let done = true;
      for (const a of anims) {
        const dur = Math.max(1, a.duration);
        const t = Math.min(1, Math.max(0, (now - start - a.delay) / dur));
        if (t < 1) done = false;
        const p = (EASE[a.path] ?? EASE.linear)(t);
        switch (a.kind) {
          case 'fade_in':
            e.opacity = Math.min(e.opacity, p);
            break;
          case 'slide_in_left':
            e.dx += -40 * (1 - p);
            break;
          case 'slide_in_right':
            e.dx += 40 * (1 - p);
            break;
          case 'slide_in_top':
            e.dy += -40 * (1 - p);
            break;
          case 'slide_in_bottom':
            e.dy += 40 * (1 - p);
            break;
          case 'grow':
            e.scale = Math.min(e.scale, 0.5 + 0.5 * p);
            break;
        }
        // widgets are invisible until their first frame starts (like lv_anim delay)
        if (now - start < a.delay && a.kind === 'fade_in') e.opacity = 0;
      }
      setState(e);
      if (!done) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [anims, runKey]);

  return state;
}

function PreviewNode({
  w,
  parentFlex,
  parentW,
  parentH,
  runKey,
}: {
  w: WidgetIR;
  parentFlex: boolean;
  parentW: number;
  parentH: number;
  runKey: number;
}) {
  const [value, setValue] = useState(w.value ?? 0);
  const [checked, setChecked] = useState(!!w.checked);
  const [pressed, setPressed] = useState(false);
  const dragRef = useRef<HTMLDivElement>(null);

  // reset interaction state on replay
  useEffect(() => {
    setValue(w.value ?? 0);
    setChecked(!!w.checked);
  }, [runKey, w.value, w.checked]);

  const entrance = useEntrance(w.anims, runKey);

  if (w.hidden) return null;

  const box = resolveBox(w, parentW, parentH);
  const inner = contentSize(w, box.w, box.h);

  const outer: React.CSSProperties = parentFlex
    ? { position: 'relative', width: box.w, height: box.h, flex: 'none' }
    : { position: 'absolute', left: box.left, top: box.top, width: box.w, height: box.h };

  const transformParts: string[] = [];
  if (entrance.dx || entrance.dy) transformParts.push(`translate(${entrance.dx}px, ${entrance.dy}px)`);
  if (entrance.scale !== 1) transformParts.push(`scale(${entrance.scale})`);
  if (pressed && (w.type === 'button' || w.type === 'image')) transformParts.push('scale(0.96)');

  const flexStyles = flexContainerStyles(w);

  const live: WidgetIR = { ...w, value, checked };

  const setSliderFromEvent = (e: React.PointerEvent) => {
    const el = dragRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const min = w.min ?? 0;
    const max = w.max ?? 100;
    setValue(Math.round(min + pct * (max - min)));
  };

  const interactive: React.HTMLAttributes<HTMLDivElement> & { ref?: React.Ref<HTMLDivElement> } = {};
  if (w.type === 'switch' || w.type === 'checkbox') {
    interactive.onClick = () => setChecked((c) => !c);
    interactive.style = { cursor: 'pointer' };
  } else if (w.type === 'led') {
    interactive.onClick = () => setChecked((c) => !c);
    interactive.style = { cursor: 'pointer' };
  } else if (w.type === 'dropdown' || w.type === 'roller' || w.type === 'tabview' || w.type === 'list') {
    const count = Math.max(1, (w.text ?? '').split('\n').filter((l) => l.trim() && !l.trim().startsWith('# ')).length);
    interactive.onClick = () => setValue((v) => (v + 1) % count);
    interactive.style = { cursor: 'pointer' };
  } else if (w.type === 'spinbox') {
    const min = w.min ?? 0;
    const max = w.max ?? 100;
    interactive.onClick = () => setValue((v) => (v >= max ? min : v + 1));
    interactive.style = { cursor: 'pointer' };
  } else if (w.type === 'button') {
    interactive.onPointerDown = () => setPressed(true);
    interactive.onPointerUp = () => setPressed(false);
    interactive.onPointerLeave = () => setPressed(false);
    interactive.style = { cursor: 'pointer' };
  } else if (w.type === 'slider' || w.type === 'arc' || w.type === 'bar') {
    interactive.onPointerDown = (e) => {
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      setSliderFromEvent(e);
    };
    interactive.onPointerMove = (e) => {
      if (e.buttons > 0) setSliderFromEvent(e);
    };
    interactive.style = { cursor: 'pointer', touchAction: 'none' };
  }

  return (
    <div
      ref={dragRef}
      style={{
        ...outer,
        opacity: entrance.opacity,
        transform: transformParts.length ? transformParts.join(' ') : undefined,
        transition: pressed ? 'transform 80ms' : undefined,
        ...interactive.style,
      }}
      onClick={interactive.onClick}
      onPointerDown={interactive.onPointerDown}
      onPointerUp={interactive.onPointerUp}
      onPointerMove={interactive.onPointerMove}
      onPointerLeave={interactive.onPointerLeave}
    >
      <WidgetVisual w={live} rw={box.w} rh={box.h} />
      {w.children.length > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: `${w.style.padTop}px ${w.style.padRight}px ${w.style.padBottom}px ${w.style.padLeft}px`,
            ...flexStyles,
          }}
        >
          {w.children.map((c) => (
            <PreviewNode key={c.id} w={c} parentFlex={w.flex.enabled} parentW={inner.w} parentH={inner.h} runKey={runKey} />
          ))}
        </div>
      )}
    </div>
  );
}

export function Preview() {
  const project = useStore((s) => s.project);
  const activeScreenId = useStore((s) => s.activeScreenId);
  const togglePreview = useStore((s) => s.togglePreview);
  const [screenId, setScreenId] = useState(activeScreenId);
  const [runKey, setRunKey] = useState(0);

  const screen = project.screens.find((s) => s.id === screenId) ?? project.screens[0];

  const fit = useMemo(() => {
    if (!screen) return 1;
    const maxW = window.innerWidth * 0.82;
    const maxH = window.innerHeight * 0.74;
    return Math.min(2, maxW / screen.width, maxH / screen.height);
  }, [screen?.width, screen?.height]);

  if (!screen) return null;

  return (
    <div className="preview-overlay">
      <div className="preview-toolbar">
        <span className="preview-title">▶ Preview — {screen.name}</span>
        {project.screens.length > 1 && (
          <select
            value={screen.id}
            onChange={(e) => {
              setScreenId(e.target.value);
              setRunKey((k) => k + 1);
            }}
          >
            {project.screens.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
        <button className="btn small" onClick={() => setRunKey((k) => k + 1)}>⟳ Replay</button>
        <button className="btn small" onClick={togglePreview}>✕ Close (Esc)</button>
      </div>
      <div className="preview-stage">
        <div
          className={`preview-device${screen.shape === 'circle' ? ' round' : ''}`}
          style={{
            width: screen.width * fit,
            height: screen.height * fit,
            borderRadius: screen.shape === 'circle' ? '50%' : undefined,
          }}
        >
          <div
            style={{
              width: screen.width,
              height: screen.height,
              transform: `scale(${fit})`,
              transformOrigin: 'top left',
              background: screen.bgColor,
              position: 'relative',
              overflow: 'hidden',
              borderRadius: screen.shape === 'circle' ? '50%' : undefined,
            }}
          >
            {screen.children.map((w) => (
              <PreviewNode
                key={`${w.id}_${runKey}`}
                w={w}
                parentFlex={false}
                parentW={screen.width}
                parentH={screen.height}
                runKey={runKey}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
