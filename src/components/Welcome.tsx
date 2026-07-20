import React from 'react';
import { useStore } from '../state/store';
import { toast } from '../state/toast';
import { TEMPLATES, type TemplateInfo } from '../ir/templates';

/** Scale a template's real resolution into the 116px thumbnail area. */
function thumbSize(t: TemplateInfo): { w: number; h: number } {
  const maxW = 150;
  const maxH = 92;
  const scale = Math.min(maxW / t.w, maxH / t.h);
  return { w: Math.round(t.w * scale), h: Math.round(t.h * scale) };
}

export function Welcome({ onClose, onImportFigma }: { onClose: () => void; onImportFigma: () => void }) {
  const setProject = useStore((s) => s.setProject);

  const pick = (t: TemplateInfo) => {
    setProject(t.build());
    toast.success(`Started from “${t.title}”.`);
    onClose();
  };

  return (
    <div
      className="welcome-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Start a new Blox project"
    >
      <div className="welcome-card" onClick={(e) => e.stopPropagation()}>
        <div className="welcome-hero">
          <span className="kicker">◑ Figma → LVGL C</span>
          <h1>
            Design embedded UIs like a website.
            <br />
            Ship <span className="grad">real LVGL 9 C code</span>.
          </h1>
          <p>
            Blox is the drag-and-drop editor that turns a design — yours or a Figma import —
            into clean, compilable <code>ui.c</code> / <code>ui.h</code>. Rectangular panels and{' '}
            <b>round smartwatch &amp; instrument displays</b>, with real flex layout, fonts,
            animations and event stubs.
          </p>
          <div className="welcome-usp">
            <span><i className="dot" /> <b>Round displays</b>, first-class</span>
            <span><i className="dot" /> <b>23 LVGL widgets</b> + charts</span>
            <span><i className="dot" /> <b>gcc-verified</b> output</span>
            <span><i className="dot" /> <b>Figma import</b> with constraints</span>
          </div>
        </div>

        <div className="welcome-body">
          <div className="section-label">Start from a template</div>
          <div className="tpl-grid">
            {TEMPLATES.map((t) => {
              const sz = thumbSize(t);
              return (
                <button key={t.id} className="tpl-card" onClick={() => pick(t)}>
                  <div className="tpl-thumb">
                    <div
                      className={`tpl-device ${t.shape}`}
                      style={{ width: sz.w, height: t.shape === 'circle' ? sz.w : sz.h }}
                    >
                      {t.shape === 'circle' ? '◯' : `${t.w}×${t.h}`}
                    </div>
                  </div>
                  <div className="tpl-meta">
                    <div className="tpl-title">
                      {t.title}
                      <span className={`tpl-badge ${t.shape}`}>{t.shape === 'circle' ? 'Round' : 'Rect'}</span>
                    </div>
                    <div className="tpl-blurb">{t.blurb}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="welcome-foot">
          <button
            className="btn"
            onClick={() => {
              onClose();
              onImportFigma();
            }}
          >
            <svg width="12" height="12" viewBox="0 0 12 18" fill="none" aria-hidden>
              <path d="M3 3a3 3 0 013-3h0v6H6a3 3 0 01-3-3z" fill="#F24E1E" />
              <path d="M6 0h0a3 3 0 110 6H6V0z" fill="#FF7262" />
              <path d="M6 6h0a3 3 0 110 6H6V6z" fill="#1ABCFE" transform="translate(3 0)" />
              <path d="M3 9a3 3 0 013-3h0v6H6a3 3 0 01-3-3z" fill="#A259FF" />
              <path d="M3 15a3 3 0 013-3h0v3a3 3 0 11-3 0z" fill="#0ACF83" />
            </svg>
            Import from Figma
          </button>
          <span className="grow" />
          <span className="muted">You can reopen this from <b>New</b> in the toolbar.</span>
          <button className="btn ghost" onClick={onClose}>
            Continue to editor
          </button>
        </div>
      </div>
    </div>
  );
}
