import React from 'react';
import { useStore } from '../state/store';
import type { WidgetIR } from '../ir/types';

const TYPE_ICONS: Record<string, string> = {
  container: '▭',
  label: 'T',
  button: '▢',
  image: '◍',
  slider: '⊸',
  switch: '⏽',
  checkbox: '☑',
  bar: '▬',
  arc: '◠',
  textarea: '⌨',
  dropdown: '▾',
  roller: '☰',
  spinner: '◌',
  led: '●',
  chart: '◫',
  table: '▦',
  tabview: '❏',
  list: '▤',
  buttonmatrix: '⊞',
  spinbox: '±',
  scale: '⊣',
  calendar: '▥',
  keyboard: '␣',
};

function LayerRow({ w, depth }: { w: WidgetIR; depth: number }) {
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const removeWidget = useStore((s) => s.removeWidget);
  const moveInTree = useStore((s) => s.moveInTree);
  const updateWidget = useStore((s) => s.updateWidget);

  return (
    <>
      <div
        className={`layer-row${selectedId === w.id ? ' selected' : ''}`}
        style={{ paddingLeft: 6 + depth * 14, opacity: w.hidden ? 0.45 : 1 }}
        onClick={() => select(w.id)}
      >
        <span className="type-icon">{TYPE_ICONS[w.type] ?? '▪'}</span>
        <span className="layer-name">{w.name}</span>
        <span className="row-actions">
          <button title="Move up" onClick={(e) => { e.stopPropagation(); moveInTree(w.id, -1); }}>↑</button>
          <button title="Move down" onClick={(e) => { e.stopPropagation(); moveInTree(w.id, 1); }}>↓</button>
          <button
            title={w.hidden ? 'Show' : 'Hide'}
            onClick={(e) => { e.stopPropagation(); useStore.getState().commit(); updateWidget(w.id, { hidden: !w.hidden }); }}
          >
            {w.hidden ? '◌' : '👁'}
          </button>
          <button title="Delete" onClick={(e) => { e.stopPropagation(); removeWidget(w.id); }}>✕</button>
        </span>
      </div>
      {w.children.map((c) => (
        <LayerRow key={c.id} w={c} depth={depth + 1} />
      ))}
    </>
  );
}

export function LayersPanel() {
  const project = useStore((s) => s.project);
  const activeScreenId = useStore((s) => s.activeScreenId);
  const selectScreen = useStore((s) => s.selectScreen);
  const addScreen = useStore((s) => s.addScreen);
  const removeScreen = useStore((s) => s.removeScreen);

  const screen = project.screens.find((s) => s.id === activeScreenId);

  return (
    <>
      <div className="panel-section">
        <div className="panel-title">
          Screens
          <button className="btn ghost small" onClick={addScreen} title="Add screen">＋</button>
        </div>
        {project.screens.map((sc) => (
          <div
            key={sc.id}
            className={`screen-row${sc.id === activeScreenId ? ' active' : ''}`}
            onClick={() => selectScreen(sc.id)}
          >
            <span className="type-icon">▣</span>
            <span className="layer-name">{sc.name}</span>
            {project.screens.length > 1 && (
              <span className="row-actions">
                <button title="Delete screen" onClick={(e) => { e.stopPropagation(); removeScreen(sc.id); }}>✕</button>
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="panel-section" style={{ borderBottom: 'none' }}>
        <div className="panel-title">Layers</div>
        {screen?.children.length === 0 && (
          <div style={{ color: 'var(--text-2)', fontSize: 11, padding: '4px 6px', lineHeight: 1.6 }}>
            Drag widgets from the palette onto the canvas.
          </div>
        )}
        {screen?.children.map((w) => (
          <LayerRow key={w.id} w={w} depth={0} />
        ))}
      </div>
    </>
  );
}
