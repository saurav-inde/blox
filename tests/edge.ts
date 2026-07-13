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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
