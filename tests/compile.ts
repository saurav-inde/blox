/**
 * gcc compile test — proves Blox emits REAL, compilable LVGL 9 C.
 *
 * For a spread of projects (the sample, both round-display templates, and a
 * "kitchen sink" that exercises every widget, variant, layout, animation,
 * event and an image asset) we:
 *   1. run the generator → ui.h / ui.c (+ asset .c),
 *   2. drop them next to a minimal LVGL 9 API stub and a main() that calls
 *      ui_init(),
 *   3. compile AND link with `gcc -std=c11 -Wall -Wextra`.
 *
 * If the generator ever emits something that isn't valid C or references an
 * API the stub doesn't declare, gcc fails and so does this test.
 */
import { generate } from '../src/codegen/lvgl';
import { rgbaToC, assetIdent } from '../src/codegen/assets';
import { normalizeProject } from '../src/ir/normalize';
import { sampleProject } from '../src/ir/factory';
import { smartwatchTemplate, roundGaugeTemplate } from '../src/ir/templates';
import type { AssetIR, ProjectIR } from '../src/ir/types';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra = '') {
  if (cond) {
    pass++;
    console.log(`  PASS ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name} ${extra}`);
  }
}

/* npm scripts run from the package root; fall back to a couple of candidates. */
const STUB_DIR = [
  join(process.cwd(), 'tests', 'lvgl_stub'),
  join(process.cwd(), 'lvgl_stub'),
].find((p) => existsSync(join(p, 'lvgl.h'))) ?? join(process.cwd(), 'tests', 'lvgl_stub');

/* Locate a C compiler. */
function findCC(): string {
  for (const cc of [process.env.CC, 'gcc', 'cc', 'clang']) {
    if (!cc) continue;
    try {
      execFileSync(cc, ['--version'], { stdio: 'ignore' });
      return cc;
    } catch {
      /* try next */
    }
  }
  throw new Error('No C compiler (gcc/cc/clang) found on PATH.');
}

/* An 8×8 test image so the asset → lv_image_dsc_t path is exercised. */
function testAsset(): AssetIR {
  return { id: 'imgtest', name: 'logo', width: 8, height: 8, dataUrl: 'data:image/png;base64,unused' };
}

/* Every widget type, variant, layout, anim kind + path, events, an asset. */
function kitchenSink(): ProjectIR {
  const animKinds = ['fade_in', 'slide_in_left', 'slide_in_right', 'slide_in_top', 'slide_in_bottom', 'grow'];
  const animPaths = ['linear', 'ease_in', 'ease_out', 'ease_in_out', 'overshoot', 'bounce'];
  const anims = animKinds.map((kind, i) => ({ id: `a${i}`, kind, duration: 300 + i * 40, delay: i * 30, path: animPaths[i] }));

  return normalizeProject({
    name: 'kitchen-sink',
    screens: [
      {
        name: 'Base', width: 800, height: 480, bgColor: '#101319', shape: 'rect',
        children: [
          { type: 'container', name: 'card', x: 10, y: 10, w: 40, h: 60, wUnit: 'pct', hUnit: 'pct',
            style: { bgColor: '#1B2029', gradColor: '#0E1116', radius: 16, borderWidth: 2, borderColor: '#2E3646',
                     shadowWidth: 24, shadowColor: '#000000', shadowOfsY: 8, shadowOpa: 40,
                     padTop: 12, padRight: 12, padBottom: 12, padLeft: 12 },
            flex: { enabled: true, direction: 'column', wrap: true, main: 'space_between', cross: 'center', gap: 10 },
            children: [
              { type: 'label', name: 'title', text: 'Hello "world"\nline2\ttab', w: 200, h: 24, style: { fontSize: 22, textAlign: 'center', letterSpace: 1, lineSpace: 3 }, anims },
              { type: 'button', name: 'go', text: 'Go', w: 120, h: 44, events: [{ trigger: 'clicked', callback: 'on_go' }, { trigger: 'long_pressed', callback: 'on_go_hold' }] },
              { type: 'switch', name: 'sw', checked: true, w: 52, h: 28, events: [{ trigger: 'value_changed', callback: 'on_sw' }] },
              { type: 'checkbox', name: 'cb', text: 'agree', checked: false, w: 120, h: 22 },
            ] },
          { type: 'slider', name: 'sld', value: 40, min: 0, max: 100, w: 200, h: 12, align: 'bottom_left', x: 20, y: -20 },
          { type: 'bar', name: 'bar', value: 70, min: 0, max: 100, w: 200, h: 8, align: 'bottom_left', x: 20, y: -8 },
          { type: 'arc', name: 'arc', value: 62, min: 0, max: 100, w: 140, h: 140, align: 'center' },
          { type: 'textarea', name: 'ta', text: 'draft', w: 200, h: 64, align: 'top_right', x: -10, y: 10 },
          { type: 'dropdown', name: 'dd', text: 'A\nB\nC', value: 1, w: 140, h: 36, align: 'top_mid' },
          { type: 'roller', name: 'rl', text: 'Mon\nTue\nWed', value: 2, w: 120, h: 96, align: 'right_mid', x: -10 },
          { type: 'spinner', name: 'sp', w: 48, h: 48, align: 'bottom_right', x: -10, y: -10 },
          { type: 'led', name: 'led', checked: false, value: 200, w: 20, h: 20, align: 'top_left', x: 10, y: 10 },
          { type: 'image', name: 'sym', src: 'LV_SYMBOL_WIFI', w: 28, h: 28, align: 'top_right', x: -50, y: 10 },
          { type: 'image', name: 'logo', src: 'asset:imgtest', w: 64, h: 64, align: 'bottom_mid', x: 0, y: -10 },
        ],
      },
      {
        name: 'Ext', width: 800, height: 480, bgColor: '#0E1116', shape: 'rect',
        children: [
          { type: 'chart', name: 'cpu', text: '10,40,25,60\n30,20,45,35', min: 0, max: 100, variant: 'line', w: 260, h: 150 },
          { type: 'chart', name: 'bars', text: '5,9,3,7', min: 0, max: 10, variant: 'bar', w: 200, h: 120, x: 280 },
          { type: 'table', name: 'grid', text: 'Name|Age\nAlice|30', w: 240, h: 100, x: 500 },
          { type: 'tabview', name: 'tabs', text: 'Home\nStats', value: 1, variant: 'bottom', w: 260, h: 160, y: 160 },
          { type: 'list', name: 'menu', text: '# Section\nInbox\nSent', value: 0, w: 180, h: 160, x: 280, y: 160 },
          { type: 'buttonmatrix', name: 'pad', text: '1 2 3\n4 5 6', w: 200, h: 120, x: 480, y: 160 },
          { type: 'spinbox', name: 'qty', value: 12, min: -50, max: 999, w: 120, h: 40, y: 340 },
          { type: 'scale', name: 'ruler', min: 0, max: 100, variant: 'vertical', w: 60, h: 200, x: 140, y: 280 },
          { type: 'scale', name: 'dial', min: 0, max: 100, variant: 'round', w: 140, h: 140, x: 220, y: 320 },
          { type: 'calendar', name: 'cal', text: '2026-07-19', w: 240, h: 120, x: 380, y: 340 },
          { type: 'keyboard', name: 'kb', variant: 'number', w: 200, h: 120, x: 560, y: 340 },
        ],
      },
    ],
    assets: [testAsset()],
  }).project;
}

interface Case {
  name: string;
  project: ProjectIR;
  assets?: AssetIR[];
}

const cases: Case[] = [
  { name: 'sample', project: sampleProject() },
  { name: 'smartwatch_round', project: smartwatchTemplate() },
  { name: 'gauge_round', project: roundGaugeTemplate() },
  { name: 'kitchen_sink', project: kitchenSink(), assets: [testAsset()] },
];

const cc = findCC();
console.log(`Using compiler: ${cc}`);
const root = mkdtempSync(join(tmpdir(), 'blox-gcc-'));

const MAIN_C = `#include "ui.h"\nint main(void) { ui_init(); return 0; }\n`;

let compiledCircle = false;

for (const c of cases) {
  const dir = join(root, c.name);
  mkdirSync(dir, { recursive: true });

  const assetMap = new Map<string, string>();
  for (const a of c.assets ?? []) assetMap.set(a.id, assetIdent(a));

  const code = generate(c.project, assetMap);
  writeFileSync(join(dir, 'ui.h'), code.header);
  writeFileSync(join(dir, 'ui.c'), code.source);
  writeFileSync(join(dir, 'main.c'), MAIN_C);

  if (c.project.screens.some((s) => s.shape === 'circle')) {
    compiledCircle = compiledCircle || code.source.includes('LV_RADIUS_CIRCLE');
  }

  /* asset .c: synthesize raw RGBA (no DOM needed — rgbaToC is pure) */
  const assetCFiles: string[] = [];
  for (const a of c.assets ?? []) {
    if (!code.usedAssets.includes(assetMap.get(a.id)!)) continue;
    const rgba = new Uint8ClampedArray(a.width * a.height * 4);
    for (let i = 0; i < rgba.length; i++) rgba[i] = (i * 37) & 0xff;
    const ident = assetMap.get(a.id)!;
    const fname = `${ident}.c`;
    writeFileSync(join(dir, fname), rgbaToC(ident, a.width, a.height, rgba));
    assetCFiles.push(fname);
  }

  const sources = ['ui.c', 'main.c', ...assetCFiles, join(STUB_DIR, 'lv_stub.c')];
  const args = [
    '-std=c11', '-Wall', '-Wextra',
    `-I${STUB_DIR}`, `-I${dir}`,
    ...sources.map((s) => (s.startsWith('/') ? s : join(dir, s))),
    '-o', join(dir, 'app'),
  ];

  try {
    const out = execFileSync(cc, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const warnings = out.toString().trim();
    check(`${c.name}: compiles + links clean`, true);
    if (warnings) console.log(`    (compiler notes)\n${warnings}`);
  } catch (e: any) {
    const stderr = (e.stderr?.toString?.() ?? String(e)).split('\n').slice(0, 30).join('\n');
    check(`${c.name}: compiles + links clean`, false, `\n${stderr}`);
  }
}

check('circular screen emits LV_RADIUS_CIRCLE in compiled C', compiledCircle);

/* keep artifacts on failure for debugging, clean up on success */
if (fail === 0) rmSync(root, { recursive: true, force: true });
else console.log(`\nArtifacts kept for inspection at: ${root}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
