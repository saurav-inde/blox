import React, { useCallback, useRef, useState } from 'react';
import { useStore, findWidget } from '../state/store';
import type { WidgetIR, WidgetType } from '../ir/types';
import { WidgetVisual, hexWithOpa } from './WidgetView';
import { resolveBox, contentSize, flexContainerStyles } from './layout';

type DragMode =
  | { kind: 'move'; id: string; startX: number; startY: number; origX: number; origY: number }
  | {
      kind: 'resize';
      id: string;
      edge: string;
      startX: number;
      startY: number;
      orig: { x: number; y: number; w: number; h: number };
      /** parent content-area px dims, for px↔pct conversion */
      parentW: number;
      parentH: number;
      wUnit: 'px' | 'pct';
      hUnit: 'px' | 'pct';
    };

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;

const HANDLE_POS: Record<string, React.CSSProperties> = {
  nw: { left: -4, top: -4, cursor: 'nwse-resize' },
  n: { left: 'calc(50% - 4px)', top: -4, cursor: 'ns-resize' },
  ne: { right: -4, top: -4, cursor: 'nesw-resize' },
  e: { right: -4, top: 'calc(50% - 4px)', cursor: 'ew-resize' },
  se: { right: -4, bottom: -4, cursor: 'nwse-resize' },
  s: { left: 'calc(50% - 4px)', bottom: -4, cursor: 'ns-resize' },
  sw: { left: -4, bottom: -4, cursor: 'nesw-resize' },
  w: { left: -4, top: 'calc(50% - 4px)', cursor: 'ew-resize' },
};

function WidgetNode({
  w,
  parentFlex,
  parentW,
  parentH,
  zoom,
  drag,
  setDrag,
}: {
  w: WidgetIR;
  parentFlex: boolean;
  /** parent content-area size in px (for pct sizes and align anchors) */
  parentW: number;
  parentH: number;
  zoom: number;
  drag: DragMode | null;
  setDrag: (d: DragMode | null) => void;
}) {
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const commit = useStore((s) => s.commit);
  const [hover, setHover] = useState(false);
  const [dropHint, setDropHint] = useState(false);

  if (w.hidden) return null;

  const selected = selectedId === w.id;
  const isDraggingThis = drag !== null && 'id' in drag && drag.id === w.id;

  const onPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    select(w.id);
    if (parentFlex) return; // flex children are laid out by the parent
    commit();
    setDrag({
      kind: 'move',
      id: w.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: w.x,
      origY: w.y,
    });
  };

  const onHandleDown = (edge: string) => (e: React.PointerEvent) => {
    e.stopPropagation();
    commit();
    setDrag({
      kind: 'resize',
      id: w.id,
      edge,
      startX: e.clientX,
      startY: e.clientY,
      orig: { x: w.x, y: w.y, w: w.w, h: w.h },
      parentW,
      parentH,
      wUnit: w.wUnit,
      hUnit: w.hUnit,
    });
  };

  const isContainer = w.type === 'container';

  const onDragOver = (e: React.DragEvent) => {
    if (!isContainer) return;
    e.preventDefault();
    e.stopPropagation();
    setDropHint(true);
  };

  const onDrop = (e: React.DragEvent) => {
    if (!isContainer) return;
    e.preventDefault();
    e.stopPropagation();
    setDropHint(false);
    const type = e.dataTransfer.getData('blox/widget') as WidgetType;
    if (!type) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (e.clientX - rect.left) / zoom;
    const y = (e.clientY - rect.top) / zoom;
    useStore.getState().addWidget(type, w.id, x, y);
  };

  const box = resolveBox(w, parentW, parentH);
  const inner = contentSize(w, box.w, box.h);

  const outer: React.CSSProperties = parentFlex
    ? { position: 'relative', width: box.w, height: box.h, flex: 'none' }
    : { position: 'absolute', left: box.left, top: box.top, width: box.w, height: box.h };

  const flexChildStyles = flexContainerStyles(w);

  return (
    <div
      className={`wnode${selected ? ' selected' : ''}${hover && !selected ? ' hovered' : ''}${dropHint ? ' drop-hint' : ''}`}
      style={{ ...outer, borderRadius: w.style.radius, zIndex: selected ? 30 : undefined }}
      onPointerDown={onPointerDown}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onDragOver={onDragOver}
      onDragLeave={() => setDropHint(false)}
      onDrop={onDrop}
    >
      <WidgetVisual w={w} rw={box.w} rh={box.h} />

      {/* children live inside the content box */}
      {w.children.length > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: `${w.style.padTop}px ${w.style.padRight}px ${w.style.padBottom}px ${w.style.padLeft}px`,
            ...flexChildStyles,
          }}
        >
          {w.children.map((c) => (
            <WidgetNode
              key={c.id}
              w={c}
              parentFlex={w.flex.enabled}
              parentW={inner.w}
              parentH={inner.h}
              zoom={zoom}
              drag={drag}
              setDrag={setDrag}
            />
          ))}
        </div>
      )}

      <div className="sel-outline" />

      {selected && !parentFlex && (
        <>
          {HANDLES.map((h) => (
            <div key={h} className="handle" style={HANDLE_POS[h]} onPointerDown={onHandleDown(h)} />
          ))}
          {isDraggingThis && (
            <div className="size-badge">
              {Math.round(w.x)}, {Math.round(w.y)} · {Math.round(w.w)}×{Math.round(w.h)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function Canvas() {
  const project = useStore((s) => s.project);
  const activeScreenId = useStore((s) => s.activeScreenId);
  const zoom = useStore((s) => s.zoom);
  const select = useStore((s) => s.select);
  const updateWidget = useStore((s) => s.updateWidget);
  const setZoom = useStore((s) => s.setZoom);

  const [drag, setDrag] = useState<DragMode | null>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);

  const screen = project.screens.find((s) => s.id === activeScreenId);

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!drag) return;
      const dx = (e.clientX - drag.startX) / zoom;
      const dy = (e.clientY - drag.startY) / zoom;
      if (drag.kind === 'move') {
        updateWidget(drag.id, {
          x: Math.round(drag.origX + dx),
          y: Math.round(drag.origY + dy),
        });
      } else {
        const o = drag.orig;
        /* percent-sized axes take their delta in % of the parent content area */
        const dwUnit = drag.wUnit === 'pct' ? (dx / Math.max(1, drag.parentW)) * 100 : dx;
        const dhUnit = drag.hUnit === 'pct' ? (dy / Math.max(1, drag.parentH)) * 100 : dy;
        const minW = drag.wUnit === 'pct' ? 2 : 8;
        const minH = drag.hUnit === 'pct' ? 2 : 8;
        let { x, y, w, h } = o;
        if (drag.edge.includes('e')) w = Math.max(minW, o.w + dwUnit);
        if (drag.edge.includes('s')) h = Math.max(minH, o.h + dhUnit);
        if (drag.edge.includes('w')) {
          w = Math.max(minW, o.w - dwUnit);
          if (drag.wUnit === 'px') x = o.x + (o.w - w);
        }
        if (drag.edge.includes('n')) {
          h = Math.max(minH, o.h - dhUnit);
          if (drag.hUnit === 'px') y = o.y + (o.h - h);
        }
        updateWidget(drag.id, {
          x: Math.round(x),
          y: Math.round(y),
          w: Math.min(drag.wUnit === 'pct' ? 100 : 8192, Math.round(w)),
          h: Math.min(drag.hUnit === 'pct' ? 100 : 8192, Math.round(h)),
        });
      }
    },
    [drag, zoom, updateWidget],
  );

  const endDrag = useCallback(() => setDrag(null), []);

  const onWheel = useCallback(
    (e: React.WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9));
    },
    [zoom, setZoom],
  );

  if (!screen) return <div className="canvas-area" />;

  const onSurfaceDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('blox/widget') as WidgetType;
    if (!type || !surfaceRef.current) return;
    const rect = surfaceRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / zoom;
    const y = (e.clientY - rect.top) / zoom;
    useStore.getState().addWidget(type, null, x, y);
  };

  const round = screen.shape === 'circle';

  return (
    <div
      className="canvas-area"
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onWheel={onWheel}
    >
      <div className="canvas-inner">
        <div
          className={`screen-frame${round ? ' round' : ''}`}
          style={{
            width: screen.width * zoom,
            height: screen.height * zoom,
          }}
        >
          <div className="screen-label">
            {round ? '◯ ' : '▭ '}{screen.name} · {screen.width}×{screen.height}
          </div>
          <div
            style={{
              width: screen.width,
              height: screen.height,
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
            }}
          >
            <div
              ref={surfaceRef}
              className="screen-surface"
              style={{ background: screen.bgColor, borderRadius: round ? '50%' : undefined }}
              onPointerDown={() => select(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={onSurfaceDrop}
            >
              {screen.children.map((w) => (
                <WidgetNode
                  key={w.id}
                  w={w}
                  parentFlex={false}
                  parentW={screen.width}
                  parentH={screen.height}
                  zoom={zoom}
                  drag={drag}
                  setDrag={setDrag}
                />
              ))}
              {/* safe-area guide for round displays (content should stay inside) */}
              {round && <div className="round-safe" />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** re-exported for keyboard shortcuts in App */
export function useSelectedWidget(): WidgetIR | null {
  const project = useStore((s) => s.project);
  const activeScreenId = useStore((s) => s.activeScreenId);
  const selectedId = useStore((s) => s.selectedId);
  if (!selectedId) return null;
  const screen = project.screens.find((sc) => sc.id === activeScreenId);
  if (!screen) return null;
  return findWidget(screen.children, selectedId);
}

export { hexWithOpa };
