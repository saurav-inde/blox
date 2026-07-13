# Blox Figma plugin

Exports your Figma selection as node JSON that the Blox editor understands.

## Install (development)

1. Open the Figma **desktop** app.
2. `Plugins → Development → Import plugin from manifest…`
3. Pick `figma-plugin/manifest.json` from this repo.

## Use

1. Select the frames you want to export (or nothing, to export all top-level frames on the page).
2. Run **Blox — Export to LVGL** from the plugins menu.
3. Copy the JSON from the plugin window.
4. In the Blox editor: **Import Figma → Paste JSON → Import**.

Alternatively, skip the plugin entirely and use **Import Figma → Figma API** in the
editor with a personal access token — Blox will pull the file through Figma's REST API.
