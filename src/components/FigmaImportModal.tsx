import React, { useState } from 'react';
import { useStore } from '../state/store';
import { importFromJson, importFromRest } from '../figma/importer';

export function FigmaImportModal({ onClose }: { onClose: () => void }) {
  const setProject = useStore((s) => s.setProject);
  const [mode, setMode] = useState<'rest' | 'paste'>('rest');
  const [token, setToken] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [json, setJson] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setError(null);
    setBusy(true);
    try {
      const project =
        mode === 'rest'
          ? await importFromRest(token.trim(), fileUrl.trim())
          : importFromJson(JSON.parse(json));
      setProject(project);
      onClose();
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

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
                  type="text"
                  placeholder="figd_..."
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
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
                radii, strokes and shadows are mapped to LVGL styles.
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
