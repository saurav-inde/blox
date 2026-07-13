import React, { useEffect } from 'react';
import { Toolbar } from './components/Toolbar';
import { Palette } from './components/Palette';
import { LayersPanel } from './components/LayersPanel';
import { Canvas } from './components/Canvas';
import { Inspector } from './components/Inspector';
import { CodePanel } from './components/CodePanel';
import { useStore } from './state/store';

export default function App() {
  const showCode = useStore((s) => s.showCode);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const editing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      const st = useStore.getState();

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (editing) return;
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (editing) return;

      if ((e.key === 'Delete' || e.key === 'Backspace') && st.selectedId) {
        e.preventDefault();
        st.removeWidget(st.selectedId);
      }
      if (e.key === 'Escape') {
        if (st.showCode) st.toggleCode();
        else st.select(null);
      }
      /* nudge with arrows */
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && st.selectedId) {
        e.preventDefault();
        const screen = st.project.screens.find((sc) => sc.id === st.activeScreenId);
        if (!screen) return;
        const find = (list: typeof screen.children): (typeof screen.children)[number] | null => {
          for (const w of list) {
            if (w.id === st.selectedId) return w;
            const hit = find(w.children);
            if (hit) return hit;
          }
          return null;
        };
        const w = find(screen.children);
        if (!w) return;
        const step = e.shiftKey ? 10 : 1;
        const patch =
          e.key === 'ArrowUp' ? { y: w.y - step }
          : e.key === 'ArrowDown' ? { y: w.y + step }
          : e.key === 'ArrowLeft' ? { x: w.x - step }
          : { x: w.x + step };
        st.updateWidget(w.id, patch);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app">
      <Toolbar />
      <div className="left-panel">
        <Palette />
        <LayersPanel />
      </div>
      <Canvas />
      <div className="right-panel">
        <Inspector />
      </div>
      {showCode && <CodePanel />}
    </div>
  );
}
