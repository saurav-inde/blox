import React, { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { generate } from '../codegen/lvgl';

function download(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function CodePanel() {
  const project = useStore((s) => s.project);
  const toggleCode = useStore((s) => s.toggleCode);
  const [tab, setTab] = useState<'ui.c' | 'ui.h' | 'ir.json'>('ui.c');
  const [copied, setCopied] = useState(false);

  const code = useMemo(() => generate(project), [project]);
  const irJson = useMemo(() => JSON.stringify(project, null, 2), [project]);

  const current = tab === 'ui.c' ? code.source : tab === 'ui.h' ? code.header : irJson;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(current);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard unavailable (permissions) — user can still select text */
    }
  };

  return (
    <div className="code-overlay" onClick={toggleCode}>
      <div className="code-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="code-tabs">
          {(['ui.c', 'ui.h', 'ir.json'] as const).map((t) => (
            <button key={t} className={`tab${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
          <div style={{ flex: 1 }} />
          <button className="btn small" onClick={copy}>{copied ? '✓ Copied' : 'Copy'}</button>
          <button className="btn small" onClick={() => download(tab, current)}>Download</button>
          <button
            className="btn small"
            onClick={() => {
              download('ui.h', code.header);
              download('ui.c', code.source);
            }}
          >
            Download all
          </button>
          <button className="btn ghost small" onClick={toggleCode}>✕</button>
        </div>
        {code.fonts.length > 0 && tab !== 'ir.json' && (
          <div className="font-note">
            Enable in <b>lv_conf.h</b>: {code.fonts.map((f) => `LV_FONT_MONTSERRAT_${f}`).join(', ')}
          </div>
        )}
        <div className="code-body">
          <pre>{current}</pre>
        </div>
      </div>
    </div>
  );
}
