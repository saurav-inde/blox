# Blox

**A Figma-grade drag & drop UI editor that generates real LVGL C code.**

Design embedded UIs the way you design websites — visually, with proper typography,
padding, auto-layout and animations — then export clean, compilable `ui.c` / `ui.h`
for [LVGL 9](https://lvgl.io). Import straight from Figma, or build from scratch on
the canvas.

```
Figma ──▶  IR (JSON)  ◀── Drag & drop editor
                │
                ▼
        LVGL 9 C code generator
          ui.h · ui.c · font notes · event stubs
```

## Features

- **Figma-style editor** — dark chrome, layers tree, widget palette, canvas with
  drag/move/resize handles, arrow-key nudging, zoom, undo/redo.
- **Real styling, not approximations** — background color/opacity/gradients, corner
  radius, borders, per-side padding, drop shadows, text color/size/align/letter-spacing.
  Font sizes map automatically to the nearest `lv_font_montserrat_*` and the export
  tells you exactly which `LV_FONT_MONTSERRAT_*` defines to enable in `lv_conf.h`.
- **Auto-layout → LVGL flex** — row/column, wrap, gap, main/cross alignment, exported
  as `lv_obj_set_flex_flow` / `lv_obj_set_flex_align`.
- **Animations** — fade, slides, grow entrance animations with easing paths
  (`lv_anim_path_overshoot`, `bounce`, …) exported as real `lv_anim_t` setups.
- **Events** — attach `clicked` / `long_pressed` / `value_changed` callbacks in the
  inspector; the generator emits registration plus `__attribute__((weak))` stubs so
  the project links immediately and you override them in your app code.
- **23 widgets** — container, label, button, image, slider, switch, checkbox, bar,
  arc, textarea, dropdown, roller, spinner, LED, plus chart (line/bar, multi-series),
  table, tabview, list, button matrix, spinbox, scale, calendar and keyboard.
  Multi-screen projects with per-screen constructors and `ui_init()` that loads the
  first screen.
- **Responsive across screen sizes** — all 9 LVGL alignment anchors
  (`lv_obj_align`) with offset editing, plus percent sizing (`lv_pct`) with a
  px↔% toggle. Figma constraints (RIGHT/BOTTOM/CENTER/SCALE) map to anchors and
  % sizes automatically, so an import survives a different display resolution.
  See `BETA.md` for the full feature scorecard.
- **Runtime preview** (`▶ Preview` / press `P`) — plays your entrance animations with
  easing curves matching `lv_anim_path_*`, and widgets are live: sliders drag,
  switches/checkboxes toggle, buttons press. Interactions never touch the document.
- **Image asset pipeline** — upload PNG/JPEG/WebP/GIF/SVG in the inspector, see it on
  the canvas, and export it as an LVGL 9 `lv_image_dsc_t` C array (ARGB8888, with
  stride and `LV_IMAGE_HEADER_MAGIC`). Only assets actually referenced by a widget
  are emitted; oversized images are auto-downscaled at export.
- **Autosave & crash safety** — the project autosaves to localStorage (with quota
  fallback), an error boundary offers recovery instead of a white screen, and every
  externally-sourced project (file open, Figma import, restore) passes a normalization
  gate that clamps values, dedupes ids, repairs dangling asset refs, and degrades
  unknown widget types gracefully.
- **Figma import, two ways**
  1. **Figma REST API** — paste a personal access token + file URL; top-level frames
     become screens, auto-layout becomes flex, `TEXT` → `lv_label`, fills/radii/strokes/
     shadows → styles, frames named `button*` → `lv_button` with a `clicked` stub.
  2. **Bundled Figma plugin** (`figma-plugin/`) — copies your selection as JSON to
     paste into the editor. No token needed.
- **Portable projects** — save/open `.blox.json` files; the IR is stable, versionable
  JSON you can diff and commit.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # edge-case suite: adversarial IR → normalize → codegen
```

Draw something (or hit **Import Figma**), then **⟨/⟩ Export C code** → download
`ui.h` + `ui.c` and drop them into your LVGL project:

```c
#include "ui.h"

int main(void)
{
    lv_init();
    /* ...display/input driver setup... */
    ui_init();          /* builds all screens, loads the first one */
    while (1) {
        lv_timer_handler();
        usleep(5000);
    }
}
```

Override the generated weak event stubs anywhere in your application:

```c
void on_boost_clicked(lv_event_t * e)
{
    heater_boost();
}
```

## Architecture

| Layer | Where | What |
|---|---|---|
| Figma importer | `src/figma/importer.ts` | REST/plugin JSON → IR; auto-layout, fills, strokes, shadows, text styles; per-node fault isolation + warnings report |
| IR schema | `src/ir/types.ts` | The single source of truth; both frontends and the codegen speak only IR |
| Normalization gate | `src/ir/normalize.ts` | Validates/repairs every untrusted project: clamps, dedupes, fills defaults |
| Editor | `src/components/` | React + Zustand canvas, inspector, layers, undo/redo history, autosave |
| Runtime preview | `src/components/Preview.tsx` | Plays lv_anim-equivalent animations, interactive widgets, zero document mutation |
| Code generator | `src/codegen/lvgl.ts` | IR → `ui.h`/`ui.c` for LVGL 9: widgets, styles, flex, fonts, anims, events. Malformed IR degrades to compilable C, never broken C |
| Asset pipeline | `src/codegen/assets.ts` | data-URL images → `lv_image_dsc_t` ARGB8888 C arrays |
| Figma plugin | `figma-plugin/` | Serializes a Figma selection into importer-compatible JSON |
| Edge-case suite | `tests/edge.ts` | Adversarial IR (C keywords, NaN, injections, 30-deep nesting, inverted ranges) must produce warning-free compilable C |

The canvas renders LVGL widgets with faithful CSS approximations today. The roadmap
replaces it with **LVGL compiled to WebAssembly** rendering into the same canvas, so
preview and firmware are pixel-identical.

## Roadmap

Full status scorecard: [BETA.md](./BETA.md).

- [x] Runtime preview with animations & interactive widgets
- [x] Image asset pipeline (PNG/SVG → `lv_image_dsc_t` C arrays)
- [x] Alignment anchors + `lv_pct` responsive sizing (Figma constraints mapped)
- [x] Figma image fills fetched as PNG assets (API import)
- [ ] Widget state styling (pressed/checked/disabled)
- [ ] LVGL-in-WASM pixel-perfect preview
- [ ] Custom font conversion (TTF → `lv_font_conv`)
- [ ] Screen transitions & navigation flows
- [ ] Styles/tokens panel (shared `lv_style_t` generation instead of per-object calls)
- [ ] Live device preview over serial/Wi-Fi
- [x] Common widgets: chart, table, tabview, list, button matrix, spinbox, scale, calendar, keyboard
- [ ] Remaining niche widgets: menu, tileview, msgbox, span, canvas, animimg

## Licensing & sustainability

Blox is **AGPL-3.0**. That's deliberate — it's the same open-core/dual-license model
used by successful design-tool businesses:

- **Free forever** for open-source and personal use under AGPL.
- **Commercial license** (planned) for companies that want to embed Blox, ship a
  closed-source fork, or avoid AGPL obligations.
- **Blox Pro** (planned, hosted): live Figma sync, team projects, asset/font pipeline
  in the cloud, priority widgets. The editor and codegen stay open.

If Blox saves you time, star the repo and tell an embedded friend — that's the growth
engine while it's early.

## Contributing

PRs welcome. The IR (`src/ir/types.ts`) is the contract — new widgets need
(1) a factory preset, (2) a canvas visual, (3) inspector fields, (4) codegen mapping.
Keep all four in sync and the whole pipeline stays honest.
