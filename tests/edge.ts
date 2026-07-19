import { normalizeProject } from '../src/ir/normalize';
import { generate, sanitizeIdent } from '../src/codegen/lvgl';
import { importFromJson } from '../src/figma/importer';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let pass = 0, fail = 0;
function check(name: string, cond: boolean, extra = '') {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
}

/* ── 1. Adversarial project through normalize + codegen ── */
const evil = {
  name: '../../etc/passwd */ #include <evil>',
  screens: [
    {
      name: 'switch', // C keyword as screen name
      width: NaN, height: -50, bgColor: 'not-a-color',
      children: [
        { type: 'label', name: 'switch', text: 'quote " backslash \\ newline \n tab \t nul \x00 emoji 🚀', x: Infinity, y: -99999999, w: 0, h: NaN,
          style: { bgOpa: 250, radius: -5, fontSize: 9999, textColor: '#ZZZZZZ' } },
        { type: 'label', name: 'switch', text: 'duplicate name' }, // ident collision
        { type: 'slider', name: 'int', min: 100, max: 0, value: 5000 }, // keyword + inverted range
        { type: 'made_up_widget', name: '🚀🚀🚀', children: [{ type: 'button', name: '', text: null }] },
        { type: 'image', name: 'img1', src: 'asset:nonexistent' },
        { type: 'image', name: 'img2', src: 'LV_SYMBOL_EVIL"); system("rm -rf /' },
        { type: 'button', name: 'b', events: [{ trigger: 'clicked', callback: 'ui_b' }, { trigger: 'bogus', callback: 'x' }, { trigger: 'clicked', callback: '' }] },
        { type: 'container', name: 'deep', children: [] },
      ],
    },
    { name: 'switch', width: 480, height: 320, children: [] }, // duplicate screen name -> fn collision
    'not-an-object',
    null,
  ],
  assets: [{ id: 'a1', name: 'x', dataUrl: 'not-a-data-url' }],
};
// build a 30-deep nesting chain to test depth truncation
let cursor: any = (evil.screens[0] as any).children[7];
for (let i = 0; i < 30; i++) {
  const child = { type: 'container', name: `d${i}`, children: [] as any[] };
  cursor.children = [child];
  cursor = child;
}

const { project, warnings } = normalizeProject(evil);
console.log(`normalize produced ${warnings.length} warnings`);
check('normalize: screens recovered', project.screens.length === 2);
check('normalize: bad asset dropped', project.assets.length === 0);
check('normalize: dangling asset ref reset', JSON.stringify(project).includes('LV_SYMBOL_IMAGE'));
check('normalize: unknown type -> container', JSON.stringify(project).includes('"container"'));
check('normalize: min/max swapped', (() => {
  const s = project.screens[0].children.find(w => w.name === 'int');
  return !!s && s.min === 0 && s.max === 100 && s.value === 100;
})());

const code = generate(project, new Map());
writeFileSync(join(tmpdir(), 'blox-edge-ui.h'), code.header);
writeFileSync(join(tmpdir(), 'blox-edge-ui.c'), code.source);
check('codegen: no NaN in output', !code.source.includes('NaN') && !code.source.includes('Infinity'));
check('codegen: keyword ident escaped', code.source.includes('ui_switch_w') || code.source.includes('ui_int_w'));
check('codegen: duplicate idents deduped', code.source.includes('ui_switch_w_2') || /ui_\w+_2/.test(code.source));
check('codegen: callback/ident collision solved', !code.header.match(/extern lv_obj_t \* (\w+);[\s\S]*void \1\(lv_event_t/));
check('codegen: injection neutralized', !code.source.includes('system("rm'));
check('codegen: screen fn deduped', code.header.includes('_2_screen_create'));

/* ── 2. Empty-ish project ── */
const empty = normalizeProject({}).project;
const emptyCode = generate(empty, new Map());
check('empty project generates ui_init', emptyCode.source.includes('void ui_init(void)'));

/* ── 3. Figma importer edge cases ── */
try {
  importFromJson({ foo: 'bar' });
  check('importer: rejects frameless json', false);
} catch (e) {
  check('importer: rejects frameless json', true);
}
const weird = importFromJson([
  {
    type: 'FRAME', name: 'F',
    absoluteBoundingBox: { x: 0, y: 0, width: 400, height: 300 },
    children: [
      { type: 'TEXT', name: 'ok', absoluteBoundingBox: { x: 10, y: 10, width: 50, height: 20 }, characters: 'hi' },
      { type: 'TEXT', name: 'nobox' }, // no bounding box
      { type: 'RECTANGLE', name: 'zero', absoluteBoundingBox: { x: 0, y: 0, width: 0, height: 0 } },
      { type: 'RECTANGLE', name: 'rot', rotation: 45, absoluteBoundingBox: { x: 5, y: 5, width: 40, height: 40 } },
      { type: 'STICKY', name: 'sticky', absoluteBoundingBox: { x: 0, y: 0, width: 10, height: 10 } },
      { type: 'VECTOR', name: 'vec', absoluteBoundingBox: { x: 1, y: 1, width: 20, height: 20 } },
    ],
  },
]);
check('importer: survives junk nodes', weird.project.screens[0].children.length === 3, `got ${weird.project.screens[0].children.length}`);
check('importer: warns on rotation', weird.warnings.some(w => w.includes('rotation')));
check('importer: warns on no-box', weird.warnings.some(w => w.includes('bounding box')));
check('importer: warns on zero-size', weird.warnings.some(w => w.includes('zero-size')));
check('importer: warns on unsupported type', weird.warnings.some(w => w.includes('STICKY')));
check('importer: warns on vector approx', weird.warnings.some(w => w.includes('approximated')));

/* ── 4. Full widget coverage + anchors + pct sizing ── */
const allWidgets = normalizeProject({
  name: 'coverage',
  screens: [{
    name: 'All', width: 800, height: 480,
    children: [
      { type: 'container', name: 'card', x: 10, y: 10, w: 50, h: 40, wUnit: 'pct', hUnit: 'pct',
        flex: { enabled: true, direction: 'column', gap: 10 },
        children: [
          { type: 'label', name: 'lbl', text: 'hello', w: 100, h: 20 },
          { type: 'slider', name: 'sld', value: 30, min: 0, max: 100, w: 120, h: 10 },
        ] },
      { type: 'button', name: 'ok', text: 'OK', align: 'bottom_mid', x: 0, y: -16, w: 120, h: 40,
        events: [{ trigger: 'clicked', callback: 'on_ok' }] },
      { type: 'dropdown', name: 'dd', text: 'A\nB\nC', value: 1, w: 120, h: 36 },
      { type: 'roller', name: 'rl', text: 'x\ny\nz', value: 2, w: 100, h: 90 },
      { type: 'spinner', name: 'sp', w: 48, h: 48 },
      { type: 'led', name: 'ld', checked: false, value: 128, w: 20, h: 20, align: 'top_right', x: -10, y: 10 },
      { type: 'switch', name: 'sw', checked: true, w: 50, h: 26 },
      { type: 'checkbox', name: 'cb', text: 'ok?', w: 100, h: 22 },
      { type: 'bar', name: 'br', value: 70, w: 150, h: 8 },
      { type: 'arc', name: 'ar', value: 45, w: 120, h: 120, align: 'center' },
      { type: 'textarea', name: 'ta', text: 'hi', w: 160, h: 60 },
      { type: 'image', name: 'im', src: 'LV_SYMBOL_HOME', w: 32, h: 32 },
    ],
  }],
  assets: [],
});
check('coverage: no warnings on valid project', allWidgets.warnings.length === 0, allWidgets.warnings.join('; '));
const cov = generate(allWidgets.project, new Map());
writeFileSync(join(tmpdir(), 'blox-cov-ui.h'), cov.header);
writeFileSync(join(tmpdir(), 'blox-cov-ui.c'), cov.source);
check('coverage: pct sizes emit lv_pct', cov.source.includes('lv_obj_set_size(ui_card, lv_pct(50), lv_pct(40))'));
check('coverage: anchor emits lv_obj_align', cov.source.includes('lv_obj_align(ui_ok, LV_ALIGN_BOTTOM_MID, 0, -16)'));
check('coverage: center anchor', cov.source.includes('lv_obj_align(ui_ar, LV_ALIGN_CENTER'));
check('coverage: dropdown options + selection', cov.source.includes('lv_dropdown_set_options(ui_dd, "A\\nB\\nC")') && cov.source.includes('lv_dropdown_set_selected(ui_dd, 1)'));
check('coverage: roller', cov.source.includes('lv_roller_set_options') && cov.source.includes('lv_roller_set_selected(ui_rl, 2, LV_ANIM_OFF)'));
check('coverage: spinner params', cov.source.includes('lv_spinner_set_anim_params(ui_sp, 1000, 200)'));
check('coverage: led off + brightness', cov.source.includes('lv_led_off(ui_ld)') && cov.source.includes('lv_led_set_brightness(ui_ld, 128)'));
check('coverage: flex child skips set_pos', !cov.source.match(/lv_obj_set_pos\(ui_lbl/));

/* ── 5. Figma constraints → anchors/pct ── */
const constrained = importFromJson([
  {
    type: 'FRAME', name: 'R',
    absoluteBoundingBox: { x: 0, y: 0, width: 400, height: 300 },
    children: [
      { type: 'RECTANGLE', name: 'br-badge', absoluteBoundingBox: { x: 360, y: 270, width: 30, height: 20 },
        constraints: { horizontal: 'RIGHT', vertical: 'BOTTOM' } },
      { type: 'RECTANGLE', name: 'stretchy', absoluteBoundingBox: { x: 20, y: 10, width: 360, height: 50 },
        constraints: { horizontal: 'LEFT_RIGHT', vertical: 'TOP' } },
      { type: 'RECTANGLE', name: 'centered', absoluteBoundingBox: { x: 150, y: 125, width: 100, height: 50 },
        constraints: { horizontal: 'CENTER', vertical: 'CENTER' } },
    ],
  },
]);
const rScreen = constrained.project.screens[0];
const badge = rScreen.children.find((w) => w.name === 'br-badge')!;
const stretchy = rScreen.children.find((w) => w.name === 'stretchy')!;
const centered = rScreen.children.find((w) => w.name === 'centered')!;
check('figma: RIGHT/BOTTOM -> bottom_right anchor', badge.align === 'bottom_right' && badge.x === -10 && badge.y === -10, JSON.stringify({ a: badge.align, x: badge.x, y: badge.y }));
check('figma: LEFT_RIGHT -> pct width', stretchy.wUnit === 'pct' && stretchy.w === 90, JSON.stringify({ u: stretchy.wUnit, w: stretchy.w }));
check('figma: CENTER/CENTER -> center anchor', centered.align === 'center' && centered.x === 0 && centered.y === 0);

/* ── 6. Figma image fill → figma: ref + warning ── */
const imgFill = importFromJson([
  {
    type: 'FRAME', name: 'P',
    absoluteBoundingBox: { x: 0, y: 0, width: 200, height: 200 },
    children: [
      { type: 'RECTANGLE', name: 'photo', id: '12:34',
        absoluteBoundingBox: { x: 10, y: 10, width: 80, height: 80 },
        fills: [{ type: 'IMAGE' }] },
    ],
  },
]);
const photo = imgFill.project.screens[0].children[0];
check('figma: image fill -> image widget with figma ref', photo.type === 'image' && photo.src === 'figma:12:34');
check('figma: image fill warning present', imgFill.warnings.some((w) => w.includes('image fills')));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
