import React, { useState } from 'react';
import { useStore } from '../state/store';
import { importFromJson, importFromRest } from '../figma/importer';
import type { ProjectIR } from '../ir/types';

const MAX_PASTE_BYTES = 25 * 1024 * 1024;

export function FigmaImportModal({ onClose }: { onClose: () => void }) {
  const setProject = useStore((s) => s.setProject);
  const [mode, setMode] = useState<'rest' | 'paste'>('rest');
  const [token, setToken] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [json, setJson] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* import succeeded but produced warnings — let the user review before applying */
  const [pending, setPending] = useState<{ project: ProjectIR; warnings: string[] } | null>(null);

  const run = async () => {
    setError(null);
    setBusy(true);
    try {
      let result;
      if (mode === 'rest') {
        result = await importFromRest(token.trim(), fileUrl.trim());
      } else {
        if (json.length > MAX_PASTE_BYTES) {
          throw new Error('Pasted JSON is larger than 25 MB — export a smaller selection from the plugin.');
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(json);
        } catch (e) {
          throw new Error(`Not valid JSON: ${e instanceof Error ? e.message.slice(0, 120) : e}`);
        }
        result = importFromJson(parsed);
      }
      if (result.warnings.length > 0) {
        setPending(result);
      } else {
        setProject(result.project);
        onClose();
      }
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  if (pending) {
    const screens = pending.project.screens.length;
    const widgets = pending.project.screens.reduce(function count(acc, s): number {
      const walk = (list: any[]): number => list.reduce((a, w) => a + 1 + walk(w.children), 0);
      return acc + walk(s.children);
    }, 0);
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <div className="modal-head">
            <span>Import ready — {screens} screen{screens === 1 ? '' : 's'}, {widgets} widgets</span>
            <button className="btn ghost small" onClick={onClose}>✕</button>
          </div>
          <div className="modal-body">
            <div className="hint">
              The design was converted with {pending.warnings.length} note{pending.warnings.length === 1 ? '' : 's'}.
              Nothing blocking — review and apply.
            </div>
            <ul className="warning-list">
              {pending.warnings.slice(0, 50).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
              {pending.warnings.length > 50 && <li>…and {pending.warnings.length - 50} more.</li>}
            </ul>
          </div>
          <div className="modal-foot">
            <button className="btn" onClick={() => setPending(null)}>Back</button>
            <button
              className="btn primary"
              onClick={() => {
                setProject(pending.project);
                onClose();
              }}
            >
              Apply import
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Import from Figma</span>
          <button className="btn ghost small" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="seg" style={{ maxWidth: 260 }}>
            <button className={mode === 'rest' ? 'on' : ''} onClick={() => setMode('rest')}>Figma API</button>
            <button className={mode === 'paste' ? 'on' : ''} onClick={() => setMode('paste')}>Paste JSON</button>
          </div>

          {mode === 'rest' ? (
            <>
              <div className="field">
                <label>Personal access token</label>
                <input
                  type="password"
                  placeholder="figd_..."
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  autoComplete="off"
                  style={{ height: 30, background: 'var(--bg-3)', border: '1px solid transparent', borderRadius: 6, color: 'var(--text-0)', padding: '0 10px' }}
                />
              </div>
              <div className="field">
                <label>File URL or key</label>
                <input
                  type="text"
                  placeholder="https://www.figma.com/design/abc123/My-UI"
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  style={{ height: 30, background: 'var(--bg-3)', border: '1px solid transparent', borderRadius: 6, color: 'var(--text-0)', padding: '0 10px' }}
                />
              </div>
              <div className="hint">
                Create a token in Figma → Settings → Security → Personal access tokens.
                The token is used directly from your browser and never stored.
                Top-level frames become screens; auto-layout becomes LVGL flex; text, fills,
                radii, strokes and shadows are mapped to LVGL styles. If your browser blocks
                the request (CORS), use the plugin + Paste JSON path instead.
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label>Figma JSON (REST response, node tree, or Blox plugin export)</label>
                <textarea
                  rows={8}
                  value={json}
                  onChange={(e) => setJson(e.target.value)}
                  placeholder='{"document": {...}} or [{"type":"FRAME", ...}]'
                  style={{ background: 'var(--bg-3)', border: '1px solid transparent', borderRadius: 6, color: 'var(--text-0)', padding: 8, fontFamily: 'var(--mono)', fontSize: 11 }}
                />
              </div>
              <div className="hint">
                Use the bundled Figma plugin (<b>figma-plugin/</b> in the repo) to copy your
                selection as JSON, or paste a <b>GET /v1/files/:key</b> response.
              </div>
            </>
          )}

          {error && <div className="error">{error}</div>}
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className="btn primary"
            disabled={busy || (mode === 'rest' ? !token || !fileUrl : !json.trim())}
            onClick={run}
          >
            {busy ? 'Importing…' : 'Import'}
          </button>
        </div>
      </div>
    </div>
  );
}
