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

/* ── 7. Extended widgets: full coverage + variants ── */
const moreWidgets = normalizeProject({
  name: 'more',
  screens: [{
    name: 'More', width: 800, height: 600,
    children: [
      { type: 'chart', name: 'cpu', text: '10,40,25,60\n30,20,45,35', min: 0, max: 100, variant: 'line', w: 240, h: 140 },
      { type: 'chart', name: 'bars', text: '5,9,3,7', min: 0, max: 10, variant: 'bar', w: 200, h: 120 },
      { type: 'table', name: 'grid', text: 'Name|Age\nAlice|30\nBob|25', w: 240, h: 120 },
      { type: 'tabview', name: 'tabs', text: 'Home\nStats\nSettings', value: 1, variant: 'bottom', w: 260, h: 160 },
      { type: 'list', name: 'menu', text: '# Section\nInbox\nSent', value: 0, w: 180, h: 160 },
      { type: 'buttonmatrix', name: 'pad', text: '1 2 3\n4 5 6', w: 200, h: 120 },
      { type: 'spinbox', name: 'qty', value: 12, min: 0, max: 999, w: 120, h: 40 },
      { type: 'scale', name: 'ruler', min: 0, max: 100, variant: 'vertical', w: 60, h: 200 },
      { type: 'scale', name: 'dial', min: 0, max: 100, variant: 'round', w: 140, h: 140 },
      { type: 'calendar', name: 'cal', text: '2026-07-19', w: 240, h: 220 },
      { type: 'keyboard', name: 'kb', variant: 'number', w: 320, h: 140 },
    ],
  }],
  assets: [],
});
check('more: no warnings on valid project', moreWidgets.warnings.length === 0, moreWidgets.warnings.join('; '));
check('more: invalid variant falls back to default', (() => {
  const bad = normalizeProject({ screens: [{ name: 'S', children: [{ type: 'scale', name: 's', variant: 'nonsense' }] }] });
  return bad.project.screens[0].children[0].variant === 'horizontal';
})());
const more = generate(moreWidgets.project, new Map());
writeFileSync(join(tmpdir(), 'blox-more-ui.h'), more.header);
writeFileSync(join(tmpdir(), 'blox-more-ui.c'), more.source);
check('more: no NaN/Infinity in output', !more.source.includes('NaN') && !more.source.includes('Infinity'));
check('more: chart line type + series + values', more.source.includes('lv_chart_set_type(ui_cpu, LV_CHART_TYPE_LINE)') && more.source.includes('lv_chart_add_series(ui_cpu') && more.source.includes('lv_chart_set_next_value(ui_cpu'));
check('more: chart bar variant', more.source.includes('lv_chart_set_type(ui_bars, LV_CHART_TYPE_BAR)'));
check('more: chart y-range from min/max', more.source.includes('lv_chart_set_range(ui_cpu, LV_CHART_AXIS_PRIMARY_Y, 0, 100)'));
check('more: chart series idents unique', more.source.includes('chart_ser_1') && more.source.includes('chart_ser_3'));
check('more: table dims + cells', more.source.includes('lv_table_set_column_count(ui_grid, 2)') && more.source.includes('lv_table_set_row_count(ui_grid, 3)') && more.source.includes('lv_table_set_cell_value(ui_grid, 0, 0, "Name")') && more.source.includes('lv_table_set_cell_value(ui_grid, 1, 1, "30")'));
check('more: tabview position + tabs', more.source.includes('lv_tabview_set_tab_bar_position(ui_tabs, LV_DIR_BOTTOM)') && more.source.includes('lv_tabview_add_tab(ui_tabs, "Home")') && more.source.includes('lv_tabview_add_tab(ui_tabs, "Settings")'));
check('more: list button + section header', more.source.includes('lv_list_add_text(ui_menu, "Section")') && more.source.includes('lv_list_add_button(ui_menu, NULL, "Inbox")'));
check('more: buttonmatrix static map + newline + terminator', /static const char \* btnm_map_\d+\[\] = \{"1", "2", "3", "\\n", "4", "5", "6", ""\};/.test(more.source) && /lv_buttonmatrix_set_map\(ui_pad, btnm_map_\d+\)/.test(more.source));
check('more: spinbox range + value + digit format', more.source.includes('lv_spinbox_set_range(ui_qty, 0, 999)') && more.source.includes('lv_spinbox_set_value(ui_qty, 12)') && more.source.includes('lv_spinbox_set_digit_format(ui_qty, 3, 0)'));
check('more: scale vertical mode + ticks', more.source.includes('lv_scale_set_mode(ui_ruler, LV_SCALE_MODE_VERTICAL_LEFT)') && more.source.includes('lv_scale_set_total_tick_count(ui_ruler, 21)') && more.source.includes('lv_scale_set_major_tick_every(ui_ruler, 5)'));
check('more: scale round mode + angle range', more.source.includes('lv_scale_set_mode(ui_dial, LV_SCALE_MODE_ROUND_INNER)') && more.source.includes('lv_scale_set_angle_range(ui_dial, 270)'));
check('more: calendar today/showed/header', more.source.includes('lv_calendar_set_today_date(ui_cal, 2026, 7, 19)') && more.source.includes('lv_calendar_set_showed_date(ui_cal, 2026, 7)') && more.source.includes('lv_calendar_header_arrow_create(ui_cal)'));
check('more: keyboard number mode', more.source.includes('lv_keyboard_set_mode(ui_kb, LV_KEYBOARD_MODE_NUMBER)'));
check('more: all extended widgets created', ['lv_chart_create', 'lv_table_create', 'lv_tabview_create', 'lv_list_create', 'lv_buttonmatrix_create', 'lv_spinbox_create', 'lv_scale_create', 'lv_calendar_create', 'lv_keyboard_create'].every((fn) => more.source.includes(fn)));

/* ── 8. Figma auto-layout → flex, nested button, round-display detection ── */
const autolayout = importFromJson([
  {
    type: 'FRAME', name: 'Card', absoluteBoundingBox: { x: 0, y: 0, width: 400, height: 300 },
    children: [
      {
        type: 'FRAME', name: 'row', layoutMode: 'HORIZONTAL', itemSpacing: 12,
        primaryAxisAlignItems: 'SPACE_BETWEEN', counterAxisAlignItems: 'CENTER',
        paddingLeft: 8, paddingRight: 8, paddingTop: 6, paddingBottom: 6,
        absoluteBoundingBox: { x: 10, y: 10, width: 380, height: 60 },
        children: [
          { type: 'TEXT', name: 'lead', characters: 'Lead', absoluteBoundingBox: { x: 18, y: 24, width: 60, height: 20 } },
          { type: 'FRAME', name: 'button-cta', absoluteBoundingBox: { x: 300, y: 20, width: 80, height: 32 },
            children: [{ type: 'TEXT', name: 'cta', characters: 'Buy', absoluteBoundingBox: { x: 320, y: 26, width: 40, height: 18 } }] },
        ],
      },
    ],
  },
]);
const row = autolayout.project.screens[0].children.find((w) => w.name === 'row')!;
check('figma: auto-layout → flex enabled', !!row && row.flex.enabled && row.flex.direction === 'row');
check('figma: auto-layout gap + main-align mapped', row.flex.gap === 12 && row.flex.main === 'space_between' && row.flex.cross === 'center');
check('figma: auto-layout padding mapped', row.style.padLeft === 8 && row.style.padTop === 6);
const cta = row.children.find((w) => w.name === 'button-cta')!;
check('figma: named "button*" with text child → button widget', !!cta && cta.type === 'button' && cta.text === 'Buy');
check('figma: button gets a clicked callback', cta.events.some((e) => e.trigger === 'clicked'));

const roundImport = importFromJson([
  { type: 'FRAME', name: 'Watchface', absoluteBoundingBox: { x: 0, y: 0, width: 466, height: 466 },
    children: [{ type: 'TEXT', name: 't', characters: '10:24', absoluteBoundingBox: { x: 180, y: 200, width: 100, height: 60 } }] },
  { type: 'ELLIPSE', name: 'Dial', absoluteBoundingBox: { x: 0, y: 0, width: 400, height: 400 },
    children: [{ type: 'TEXT', name: 's', characters: '80', absoluteBoundingBox: { x: 180, y: 180, width: 40, height: 40 } }] },
  { type: 'FRAME', name: 'Settings', absoluteBoundingBox: { x: 0, y: 0, width: 480, height: 320 },
    children: [{ type: 'TEXT', name: 'x', characters: 'hi', absoluteBoundingBox: { x: 10, y: 10, width: 40, height: 20 } }] },
]);
const wf = roundImport.project.screens.find((s) => s.name === 'Watchface')!;
const dial = roundImport.project.screens.find((s) => s.name === 'Dial')!;
const settings = roundImport.project.screens.find((s) => s.name === 'Settings')!;
check('figma: watch-named frame → circular screen', wf.shape === 'circle');
check('figma: ELLIPSE frame → circular screen', dial.shape === 'circle');
check('figma: ordinary frame stays rectangular', settings.shape === 'rect');
check('figma: round detection warns', roundImport.warnings.some((w) => w.includes('round display')));

/* ── 9. Circular screen codegen ── */
const circle = normalizeProject({
  name: 'round', screens: [{ name: 'Face', width: 466, height: 466, shape: 'circle',
    children: [{ type: 'label', name: 'time', text: '10:24', align: 'center', w: 200, h: 60 }] }],
});
check('circle: normalize keeps shape', circle.project.screens[0].shape === 'circle');
const circleCode = generate(circle.project, new Map());
check('circle: codegen emits LV_RADIUS_CIRCLE', circleCode.source.includes('LV_RADIUS_CIRCLE'));
check('circle: codegen enables corner clipping', circleCode.source.includes('lv_obj_set_style_clip_corner'));
const rectDefault = normalizeProject({ screens: [{ name: 'R', children: [] }] });
check('circle: missing shape defaults to rect (no round code)', rectDefault.project.screens[0].shape === 'rect' && !generate(rectDefault.project, new Map()).source.includes('LV_RADIUS_CIRCLE'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
