import React, { useRef, useState } from 'react';
import { useStore } from '../state/store';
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
  const resetProject = useStore((s) => s.resetProject);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const past = useStore((s) => s.past);
  const future = useStore((s) => s.future);
  const project = useStore((s) => s.project);
  const setProject = useStore((s) => s.setProject);

  const [figmaOpen, setFigmaOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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
        alert(`Project opened with ${warnings.length} fix-up(s):\n\n${warnings.slice(0, 12).join('\n')}${warnings.length > 12 ? '\n…' : ''}`);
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

      <button
        className="btn ghost"
        title="Start over with the sample project"
        onClick={() => {
          if (confirm('Replace the current project with the sample? (Undo can bring it back.)')) resetProject();
        }}
      >
        New
      </button>
      <button className="btn" onClick={() => fileRef.current?.click()}>Open</button>
      <button className="btn" onClick={() => downloadJson(`${project.name}.blox.json`, project)}>Save</button>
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
