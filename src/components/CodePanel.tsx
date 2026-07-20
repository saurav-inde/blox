import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { generate } from '../codegen/lvgl';
import { dedupeAssetIdents, generateAssetC } from '../codegen/assets';
import { toast } from '../state/toast';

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
  const [tab, setTab] = useState<string>('ui.c');
  const [copied, setCopied] = useState(false);
  const [assetFiles, setAssetFiles] = useState<Record<string, string>>({});
  const [assetsPending, setAssetsPending] = useState(false);

  const assetIdents = useMemo(() => dedupeAssetIdents(project.assets), [project.assets]);
  const code = useMemo(() => generate(project, assetIdents), [project, assetIdents]);
  const irJson = useMemo(() => JSON.stringify(project, null, 2), [project]);

  /* Asset C files decode via <img>/<canvas>, which is async — generate them
     only for assets actually referenced by a widget. */
  useEffect(() => {
    let live = true;
    const used = new Set(code.usedAssets);
    const wanted = project.assets.filter((a) => used.has(assetIdents.get(a.id) ?? ''));
    if (wanted.length === 0) {
      setAssetFiles({});
      return;
    }
    setAssetsPending(true);
    (async () => {
      const out: Record<string, string> = {};
      for (const a of wanted) {
        const ident = assetIdents.get(a.id)!;
        try {
          const f = await generateAssetC(a, ident);
          out[f.filename] = f.content;
        } catch (e) {
          out[`${ident}.c`] = `/* Blox: failed to encode asset "${a.name}": ${e instanceof Error ? e.message : e} */\n`;
        }
      }
      if (live) {
        setAssetFiles(out);
        setAssetsPending(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [project.assets, code.usedAssets, assetIdents]);

  const tabs = ['ui.c', 'ui.h', ...Object.keys(assetFiles).sort(), 'ir.json'];
  const activeTab = tabs.includes(tab) ? tab : 'ui.c';

  const current =
    activeTab === 'ui.c' ? code.source
    : activeTab === 'ui.h' ? code.header
    : activeTab === 'ir.json' ? irJson
    : assetFiles[activeTab] ?? '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(current);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard unavailable (permissions) — user can still select text */
    }
  };

  const downloadAll = () => {
    download('ui.h', code.header);
    download('ui.c', code.source);
    for (const [name, content] of Object.entries(assetFiles)) {
      download(name, content);
    }
    const n = 2 + Object.keys(assetFiles).length;
    toast.success(`Exported ${n} file${n > 1 ? 's' : ''} — drop them into your LVGL project.`);
  };

  return (
    <div className="code-overlay" onClick={toggleCode}>
      <div className="code-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="code-tabs" style={{ flexWrap: 'wrap' }}>
          {tabs.map((t) => (
            <button key={t} className={`tab${activeTab === t ? ' on' : ''}`} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
          {assetsPending && <span style={{ color: 'var(--text-2)', fontSize: 11 }}>encoding assets…</span>}
          <div style={{ flex: 1 }} />
          <button className="btn small" onClick={copy}>{copied ? '✓ Copied' : 'Copy'}</button>
          <button className="btn small" onClick={() => download(activeTab, current)}>Download</button>
          <button className="btn small" onClick={downloadAll}>Download all</button>
          <button className="btn ghost small" onClick={toggleCode}>✕</button>
        </div>
        {code.fonts.length > 0 && activeTab !== 'ir.json' && (
          <div className="font-note">
            Enable in <b>lv_conf.h</b>: {code.fonts.map((f) => `LV_FONT_MONTSERRAT_${f}`).join(', ')}
            {code.usedAssets.length > 0 && (
              <> · Compile the <b>ui_img_*.c</b> asset files alongside ui.c.</>
            )}
          </div>
        )}
        <div className="code-body">
          <pre>{current}</pre>
        </div>
      </div>
    </div>
  );
}
