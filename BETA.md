# Blox — Beta Readiness Checklist

Last updated for the state of `claude/figma-lvgl-codegen-oo08jq`. This is the
honest scorecard: ✅ done & verified, 🟡 partial (works with limits), ❌ not yet.
"Verified" means exercised end-to-end in the browser and/or the generated C
compiled with `gcc -Wall -Wextra` against LVGL v9.2.2 headers.

**Verdict: ready for a _private_ beta** (share with friendly embedded devs,
expect rough edges) — not yet a public launch. The core promise — draw/import →
compiling LVGL C — holds. The biggest gaps for public beta are widget states,
custom fonts, and the WASM-exact preview.

## Editor

| Feature | Status | Notes |
|---|---|---|
| Drag & drop from palette (incl. into containers) | ✅ | |
| Move/resize handles, arrow-key nudge, zoom | ✅ | |
| Undo/redo history | ✅ | 100 steps |
| Layers tree: select, reorder, hide, delete | ✅ | no drag-reparenting yet ❌ |
| Multi-screen projects | ✅ | add/remove/switch |
| Autosave + restore (localStorage) | ✅ | quota-safe fallback for huge assets |
| Save/Open `.blox.json` | ✅ | passes normalization gate on open |
| Crash recovery (error boundary) | ✅ | |
| Runtime preview: animations + interactive widgets | ✅ | easing matches `lv_anim_path_*` |
| Multi-select, copy/paste, duplicate | ❌ | top of the post-beta list |
| Snap/alignment guides | ❌ | |

## Screen sizes & responsive layout

| Feature | Status | Notes |
|---|---|---|
| Arbitrary screen size + presets (QVGA→1024×600, watch) | ✅ | |
| Alignment anchors (`lv_obj_align`, all 9 anchors) | ✅ | verified: widgets follow a 480×320→800×480 resize |
| Percent sizing (`lv_pct`) with px↔% toggle | ✅ | resize handles convert deltas in % |
| Flex auto-layout (direction, wrap, gap, alignment) | ✅ | |
| Figma constraints → anchors/% | ✅ | RIGHT/BOTTOM/CENTER/LEFT_RIGHT/SCALE |
| Grid layout (`lv_layout_grid`) | ❌ | flex covers most cases |
| Rotated / round-display masking | ❌ | round preset exists; no mask preview |

## Widgets (23 of ~30 LVGL widgets)

| Widget | Canvas | Codegen | Preview |
|---|---|---|---|
| container, label, button, image | ✅ | ✅ | ✅ |
| slider, bar, arc, switch, checkbox | ✅ | ✅ | ✅ interactive |
| textarea, dropdown, roller, spinner, LED | ✅ | ✅ | ✅ |
| chart (line/bar, multi-series), table, tabview, list | ✅ | ✅ | ✅ tabview/list cycle |
| button matrix, spinbox, scale (h/v/round), calendar, keyboard | ✅ | ✅ | ✅ spinbox steps |
| menu, tileview, msgbox, win, span, canvas, animimg, imagebutton | ❌ | ❌ | ❌ |

The original 14 compile warning-free against LVGL 9.2.2 (`npm test` + gcc). The 9 new
widgets (chart→keyboard above) are verified two ways here: exact generated-C API calls
are asserted in `tests/edge.ts`, and every one is rendered in-browser (canvas + preview,
zero console errors). **A gcc/LVGL-9.2.2 compile pass for the 9 new widgets is still
pending** — the APIs target 9.2.2 (`lv_chart_*`, `lv_table_*`, `lv_tabview_add_tab`,
`lv_list_add_button`, `lv_buttonmatrix_set_map`, `lv_spinbox_*`, `lv_scale_*`,
`lv_calendar_*`, `lv_keyboard_set_mode`) but should be compiled before public beta.

## Styling

| Feature | Status | Notes |
|---|---|---|
| Bg color/opacity, vertical gradient | ✅ | |
| Radius, borders, per-side padding, shadows | ✅ | |
| Typography: color, size, align, letter/line spacing | ✅ | size maps to nearest built-in Montserrat |
| Font checklist for `lv_conf.h` in export | ✅ | |
| Custom fonts (TTF → `lv_font_conv`) | ❌ | Montserrat only |
| Widget states (pressed/checked/disabled styles) | ❌ | theme defaults apply |
| Shared styles / design tokens (`lv_style_t`) | ❌ | per-object calls today |

## Animations & events

| Feature | Status | Notes |
|---|---|---|
| Entrance anims: fade, 4 slides, grow; 6 easing paths | ✅ | real `lv_anim_t` code |
| Event triggers: clicked, long-press, value-changed | ✅ | weak stubs, override in app code |
| Screen-to-screen navigation actions | ❌ | callbacks are stubs; wire manually |
| Scroll/gesture events, timeline animations | ❌ | |

## Figma import

| Case | Status | Notes |
|---|---|---|
| REST API import (token + URL) with typed errors | ✅ | 403/404/429/CORS messages |
| Plugin JSON / pasted REST JSON | ✅ | |
| Frames → screens; nested frames/groups → containers | ✅ | |
| Auto-layout → flex (direction, gap, padding, alignment) | ✅ | |
| Solid fills, gradients (2-stop), strokes, shadows, radii | ✅ | mixed per-corner radii → largest + warning |
| Layer opacity | ✅ | multiplied into bg opacity |
| TEXT → label (size, color, align, letter-spacing) | ✅ | multi-weight/multi-style text runs 🟡 flattened |
| `button*`-named frames → lv_button + click stub | ✅ | heuristic |
| Constraints → anchors / % sizes | ✅ | |
| Image fills → PNG renders → assets | 🟡 | API mode fetches at 2x; S3 CORS can block download → placeholder + warning; paste mode always placeholder |
| Vector shapes (VECTOR/BOOLEAN/STAR) | 🟡 | approximated as filled containers + warning; export as image for exact art |
| Rotation | ❌ | imported unrotated + warning (LVGL transform not generated) |
| Component variants/instances swap | ❌ | instances import as plain frames |
| Malformed nodes / junk JSON | ✅ | per-node fault isolation; import never dies wholesale |

## Code generation

| Feature | Status | Notes |
|---|---|---|
| LVGL 9 `ui.c`/`ui.h`, per-screen constructors, `ui_init` | ✅ | |
| Styles, flex, anchors, `lv_pct`, fonts, anims, events | ✅ | |
| Image assets → `lv_image_dsc_t` ARGB8888 C arrays | ✅ | auto-downscale >1024px |
| Ident safety: C keywords, dedupe, injection-proof strings | ✅ | adversarial suite (`npm test`, 50 checks) |
| Compiles `-Wall -Wextra` clean vs LVGL 9.2.2 | 🟡 | original 14 verified; 9 new widgets codegen-asserted + browser-rendered, gcc pass pending |
| LVGL 8.x output | ❌ | 9.x only |
| RTOS/board project templates (ESP-IDF, PlatformIO) | ❌ | you get portable ui.c/ui.h |
| Round-trip (edit generated C back into Blox) | ❌ | IR JSON is the source of truth |

## Ship-blockers before *public* beta (recommended order)

1. gcc/LVGL-9.2.2 compile pass for the 9 new widgets (chart→keyboard) to promote
   them from 🟡 to ✅ — codegen shape + browser render are already verified.
2. Widget states styling (pressed/checked at minimum) — visible fidelity gap.
3. Custom font pipeline (TTF upload → `lv_font_conv` data + auto `lv_conf.h`).
4. Copy/paste/duplicate + drag-reparenting in the layers tree.
5. LVGL-in-WASM preview for pixel-exact rendering.
