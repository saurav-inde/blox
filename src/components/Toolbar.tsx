import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { toast } from '../state/toast';
import { FigmaImportModal } from './FigmaImportModal';
import { normalizeProject } from '../ir/normalize';

function downloadJson(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function Toolbar() {
  const zoom = useStore((s) => s.zoom);
  const setZoom = useStore((s) => s.setZoom);
  const toggleCode = useStore((s) => s.toggleCode);
  const togglePreview = useStore((s) => s.togglePreview);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const past = useStore((s) => s.past);
  const future = useStore((s) => s.future);
  const project = useStore((s) => s.project);
  const setProject = useStore((s) => s.setProject);
  const figmaOpen = useStore((s) => s.showFigma);
  const setFigmaOpen = useStore((s) => s.setFigma);
  const setWelcome = useStore((s) => s.setWelcome);

  const [showShortcuts, setShowShortcuts] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!showShortcuts) return;
    const close = () => setShowShortcuts(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [showShortcuts]);

  const openProject = (file: File) => {
    if (file.size > 50 * 1024 * 1024) {
      alert('Project file larger than 50 MB — refusing to open.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => alert('Could not read the file.');
    reader.onload = () => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (e) {
        alert(`This file is not valid JSON: ${e instanceof Error ? e.message.slice(0, 120) : e}`);
        return;
      }
      const { project: p, warnings } = normalizeProject(parsed);
      setProject(p);
      if (warnings.length > 0) {
        toast.info(`Opened “${p.name}” with ${warnings.length} auto-fix${warnings.length > 1 ? 'es' : ''} (see console).`);
        console.info('Blox project fix-ups:\n' + warnings.join('\n'));
      } else {
        toast.success(`Opened “${p.name}”.`);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="topbar">
      <div className="logo">
        <div className="logo-mark"><span /><span /><span /><span /></div>
        Blox <small>LVGL UI editor</small>
      </div>

      <button className="btn ghost" title="Undo (Ctrl+Z)" disabled={past.length === 0} onClick={undo}>↶</button>
      <button className="btn ghost" title="Redo (Ctrl+Shift+Z)" disabled={future.length === 0} onClick={redo}>↷</button>

      <div className="spacer" />

      <div className="zoom-chip">
        <button onClick={() => setZoom(zoom / 1.25)}>−</button>
        <span className="value">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom(zoom * 1.25)}>＋</button>
      </div>

      <button className="btn" onClick={() => setFigmaOpen(true)}>
        <svg width="12" height="12" viewBox="0 0 12 18" fill="none">
          <path d="M3 3a3 3 0 013-3h0v6H6a3 3 0 01-3-3z" fill="#F24E1E" />
          <path d="M6 0h0a3 3 0 110 6H6V0z" fill="#FF7262" />
          <path d="M6 6h0a3 3 0 110 6H6V6z" fill="#1ABCFE" transform="translate(3 0)" />
          <path d="M3 9a3 3 0 013-3h0v6H6a3 3 0 01-3-3z" fill="#A259FF" />
          <path d="M3 15a3 3 0 013-3h0v3a3 3 0 11-3 0z" fill="#0ACF83" />
        </svg>
        Import Figma
      </button>

      <button className="btn" onClick={togglePreview} title="Run the UI with animations (P)">▶ Preview</button>

      <div style={{ position: 'relative' }}>
        <button
          className="btn ghost"
          title="Keyboard shortcuts"
          aria-label="Keyboard shortcuts"
          onPointerDown={(e) => { e.stopPropagation(); setShowShortcuts((v) => !v); }}
        >
          ⌨
        </button>
        {showShortcuts && (
          <div className="shortcut-pop" onPointerDown={(e) => e.stopPropagation()}>
            <h4>Keyboard shortcuts</h4>
            {[
              ['Undo / Redo', 'Ctrl/⌘ Z · ⇧Z'],
              ['Preview', 'P'],
              ['Nudge selection', '↑ ↓ ← → (⇧ = 10px)'],
              ['Delete widget', 'Del / ⌫'],
              ['Zoom canvas', 'Ctrl/⌘ + scroll'],
              ['Deselect / close', 'Esc'],
            ].map(([k, v]) => (
              <div className="krow" key={k}>
                <span>{k}</span>
                <kbd>{v}</kbd>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        className="btn ghost"
        title="New project — pick a template or device"
        onClick={() => setWelcome(true)}
      >
        New
      </button>
      <button className="btn" onClick={() => fileRef.current?.click()}>Open</button>
      <button
        className="btn"
        onClick={() => {
          downloadJson(`${project.name}.blox.json`, project);
          toast.success(`Saved ${project.name}.blox.json`);
        }}
      >
        Save
      </button>
      <input
        ref={fileRef}
        type="file"
        accept=".json,.blox.json,application/json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) openProject(f);
          e.target.value = '';
        }}
      />

      <button className="btn primary" onClick={toggleCode}>⟨/⟩ Export C code</button>

      {figmaOpen && <FigmaImportModal onClose={() => setFigmaOpen(false)} />}
    </div>
  );
}
