import React, { useEffect } from 'react';
import { Toolbar } from './components/Toolbar';
import { Palette } from './components/Palette';
import { LayersPanel } from './components/LayersPanel';
import { Canvas } from './components/Canvas';
import { Inspector } from './components/Inspector';
import { CodePanel } from './components/CodePanel';
import { Preview } from './components/Preview';
import { Welcome } from './components/Welcome';
import { Toasts } from './components/Toasts';
import { useStore, markOnboarded } from './state/store';

/** Last-resort net: a render crash shows a recovery screen instead of white. */
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="crash-screen">
          <h2>Something went wrong</h2>
          <p>Your project is autosaved — reloading usually recovers it.</p>
          <pre>{String(this.state.error?.stack ?? this.state.error)}</pre>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn primary" onClick={() => location.reload()}>Reload editor</button>
            <button
              className="btn"
              onClick={() => {
                if (confirm('Clear the autosaved project and start fresh? This cannot be undone.')) {
                  localStorage.removeItem('blox:project:v1');
                  location.reload();
                }
              }}
            >
              Reset project & reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function Shell() {
  const showCode = useStore((s) => s.showCode);
  const showPreview = useStore((s) => s.showPreview);
  const showWelcome = useStore((s) => s.showWelcome);
  const setWelcome = useStore((s) => s.setWelcome);
  const setFigma = useStore((s) => s.setFigma);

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

      if (e.key === 'Escape') {
        if (st.showPreview) st.togglePreview();
        else if (st.showCode) st.toggleCode();
        else st.select(null);
        return;
      }

      /* everything below acts on the editor — ignore while previewing */
      if (st.showPreview) return;

      if (e.key.toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey) {
        st.togglePreview();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && st.selectedId) {
        e.preventDefault();
        st.removeWidget(st.selectedId);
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
      {showPreview && <Preview />}
      {showWelcome && (
        <Welcome
          onClose={() => {
            setWelcome(false);
            markOnboarded();
          }}
          onImportFigma={() => setFigma(true)}
        />
      )}
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Shell />
    </ErrorBoundary>
  );
}
