/**
 * LVGL 9.x C code generator.
 *
 * Takes the project IR and emits `ui.h` + `ui.c`:
 *   - one create function per screen
 *   - per-object style calls (colors, opacity, radius, borders, padding,
 *     shadows, typography with Montserrat font mapping, flex layout)
 *   - lv_anim_t entrance animations with easing paths
 *   - event registration + weak callback stubs the app can override
 */
import type {
  AnimIR,
  ProjectIR,
  ScreenIR,
  StyleIR,
  WidgetIR,
} from '../ir/types';

export interface GeneratedCode {
  header: string; // ui.h
  source: string; // ui.c
  fonts: number[]; // Montserrat sizes that must be enabled in lv_conf.h
}

/** LVGL ships Montserrat in these sizes (LV_FONT_MONTSERRAT_N). */
const MONTSERRAT_SIZES = [
  8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44,
  46, 48,
];

export function nearestFontSize(px: number): number {
  let best = MONTSERRAT_SIZES[0];
  for (const s of MONTSERRAT_SIZES) {
    if (Math.abs(s - px) < Math.abs(best - px)) best = s;
  }
  return best;
}

function hexToLv(hex: string): string {
  const h = hex.replace('#', '').slice(0, 6).toUpperCase().padEnd(6, '0');
  return `lv_color_hex(0x${h})`;
}

function opaToLv(pct: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (clamped === 100) return 'LV_OPA_COVER';
  if (clamped === 0) return 'LV_OPA_TRANSP';
  return `(${Math.round((clamped / 100) * 255)})`;
}

export function sanitizeIdent(name: string): string {
  let id = name
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  if (!id) id = 'obj';
  if (/^[0-9]/.test(id)) id = `w_${id}`;
  return id;
}

const ANIM_PATHS: Record<AnimIR['path'], string> = {
  linear: 'lv_anim_path_linear',
  ease_in: 'lv_anim_path_ease_in',
  ease_out: 'lv_anim_path_ease_out',
  ease_in_out: 'lv_anim_path_ease_in_out',
  overshoot: 'lv_anim_path_overshoot',
  bounce: 'lv_anim_path_bounce',
};

const TEXT_ALIGN: Record<StyleIR['textAlign'], string> = {
  left: 'LV_TEXT_ALIGN_LEFT',
  center: 'LV_TEXT_ALIGN_CENTER',
  right: 'LV_TEXT_ALIGN_RIGHT',
};

const FLEX_MAIN: Record<string, string> = {
  start: 'LV_FLEX_ALIGN_START',
  center: 'LV_FLEX_ALIGN_CENTER',
  end: 'LV_FLEX_ALIGN_END',
  space_between: 'LV_FLEX_ALIGN_SPACE_BETWEEN',
  space_around: 'LV_FLEX_ALIGN_SPACE_AROUND',
  space_evenly: 'LV_FLEX_ALIGN_SPACE_EVENLY',
};

function cString(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

interface Ctx {
  lines: string[];
  decls: { ident: string; comment: string }[];
  callbacks: Map<string, string>; // name -> trigger comment
  fonts: Set<number>;
  usedIdents: Set<string>;
  animCount: number;
  animSetters: Set<string>;
}

function uniqueIdent(ctx: Ctx, base: string): string {
  let ident = base;
  let n = 2;
  while (ctx.usedIdents.has(ident)) {
    ident = `${base}_${n}`;
    n += 1;
  }
  ctx.usedIdents.add(ident);
  return ident;
}

function emit(ctx: Ctx, line: string) {
  ctx.lines.push(line.length ? `    ${line}` : '');
}

const CREATE_FN: Record<WidgetIR['type'], string> = {
  container: 'lv_obj_create',
  label: 'lv_label_create',
  button: 'lv_button_create',
  image: 'lv_image_create',
  slider: 'lv_slider_create',
  switch: 'lv_switch_create',
  checkbox: 'lv_checkbox_create',
  bar: 'lv_bar_create',
  arc: 'lv_arc_create',
  textarea: 'lv_textarea_create',
};

function emitStyle(ctx: Ctx, ident: string, w: WidgetIR) {
  const s = w.style;
  const isDefaultBgWidget = ['slider', 'switch', 'bar', 'arc'].includes(w.type);

  if (!isDefaultBgWidget) {
    emit(ctx, `lv_obj_set_style_bg_color(${ident}, ${hexToLv(s.bgColor)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_bg_opa(${ident}, ${opaToLv(s.bgOpa)}, LV_PART_MAIN);`);
    if (s.gradColor) {
      emit(ctx, `lv_obj_set_style_bg_grad_color(${ident}, ${hexToLv(s.gradColor)}, LV_PART_MAIN);`);
      emit(ctx, `lv_obj_set_style_bg_grad_dir(${ident}, LV_GRAD_DIR_VER, LV_PART_MAIN);`);
    }
    emit(ctx, `lv_obj_set_style_radius(${ident}, ${Math.round(s.radius)}, LV_PART_MAIN);`);
  } else {
    // Track color for track-based widgets
    emit(ctx, `lv_obj_set_style_bg_color(${ident}, ${hexToLv(s.bgColor)}, LV_PART_MAIN);`);
  }

  if (s.borderWidth > 0) {
    emit(ctx, `lv_obj_set_style_border_width(${ident}, ${Math.round(s.borderWidth)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_border_color(${ident}, ${hexToLv(s.borderColor)}, LV_PART_MAIN);`);
  } else if (w.type === 'container' || w.type === 'textarea') {
    emit(ctx, `lv_obj_set_style_border_width(${ident}, 0, LV_PART_MAIN);`);
  }

  const { padTop, padRight, padBottom, padLeft } = s;
  if (padTop === padRight && padTop === padBottom && padTop === padLeft) {
    if (padTop !== 0 || w.type === 'container') {
      emit(ctx, `lv_obj_set_style_pad_all(${ident}, ${Math.round(padTop)}, LV_PART_MAIN);`);
    }
  } else {
    emit(ctx, `lv_obj_set_style_pad_top(${ident}, ${Math.round(padTop)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_pad_right(${ident}, ${Math.round(padRight)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_pad_bottom(${ident}, ${Math.round(padBottom)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_pad_left(${ident}, ${Math.round(padLeft)}, LV_PART_MAIN);`);
  }

  if (s.shadowWidth > 0) {
    emit(ctx, `lv_obj_set_style_shadow_width(${ident}, ${Math.round(s.shadowWidth)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_shadow_color(${ident}, ${hexToLv(s.shadowColor)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_shadow_offset_y(${ident}, ${Math.round(s.shadowOfsY)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_shadow_opa(${ident}, ${opaToLv(s.shadowOpa)}, LV_PART_MAIN);`);
  }

  const hasText = ['label', 'button', 'checkbox', 'textarea'].includes(w.type);
  if (hasText) {
    const font = nearestFontSize(s.fontSize);
    ctx.fonts.add(font);
    emit(ctx, `lv_obj_set_style_text_color(${ident}, ${hexToLv(s.textColor)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_text_font(${ident}, &lv_font_montserrat_${font}, LV_PART_MAIN);`);
    if (s.textAlign !== 'left') {
      emit(ctx, `lv_obj_set_style_text_align(${ident}, ${TEXT_ALIGN[s.textAlign]}, LV_PART_MAIN);`);
    }
    if (s.letterSpace !== 0) {
      emit(ctx, `lv_obj_set_style_text_letter_space(${ident}, ${Math.round(s.letterSpace)}, LV_PART_MAIN);`);
    }
    if (s.lineSpace !== 0 && w.type !== 'button') {
      emit(ctx, `lv_obj_set_style_text_line_space(${ident}, ${Math.round(s.lineSpace)}, LV_PART_MAIN);`);
    }
  }

  if (w.type === 'image' && w.src?.startsWith('LV_SYMBOL')) {
    const font = nearestFontSize(Math.max(12, Math.min(48, w.h)));
    ctx.fonts.add(font);
    emit(ctx, `lv_obj_set_style_text_color(${ident}, ${hexToLv(s.textColor)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_text_font(${ident}, &lv_font_montserrat_${font}, LV_PART_MAIN);`);
  }
}

function emitFlex(ctx: Ctx, ident: string, w: WidgetIR) {
  if (!w.flex.enabled) return;
  const flow =
    w.flex.direction === 'row'
      ? w.flex.wrap
        ? 'LV_FLEX_FLOW_ROW_WRAP'
        : 'LV_FLEX_FLOW_ROW'
      : w.flex.wrap
        ? 'LV_FLEX_FLOW_COLUMN_WRAP'
        : 'LV_FLEX_FLOW_COLUMN';
  emit(ctx, `lv_obj_set_flex_flow(${ident}, ${flow});`);
  emit(
    ctx,
    `lv_obj_set_flex_align(${ident}, ${FLEX_MAIN[w.flex.main]}, ${FLEX_MAIN[w.flex.cross]}, ${FLEX_MAIN[w.flex.cross]});`,
  );
  emit(ctx, `lv_obj_set_style_pad_gap(${ident}, ${Math.round(w.flex.gap)}, LV_PART_MAIN);`);
}

function emitAnims(ctx: Ctx, ident: string, w: WidgetIR) {
  for (const a of w.anims) {
    ctx.animCount += 1;
    const v = `anim_${ctx.animCount}`;
    emit(ctx, '');
    emit(ctx, `/* ${a.kind} on ${ident} */`);
    emit(ctx, `lv_anim_t ${v};`);
    emit(ctx, `lv_anim_init(&${v});`);
    emit(ctx, `lv_anim_set_var(&${v}, ${ident});`);
    emit(ctx, `lv_anim_set_duration(&${v}, ${a.duration});`);
    emit(ctx, `lv_anim_set_delay(&${v}, ${a.delay});`);
    emit(ctx, `lv_anim_set_path_cb(&${v}, ${ANIM_PATHS[a.path]});`);
    switch (a.kind) {
      case 'fade_in':
        ctx.animSetters.add('opa');
        emit(ctx, `lv_anim_set_values(&${v}, LV_OPA_TRANSP, LV_OPA_COVER);`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_opa_cb);`);
        break;
      case 'slide_in_left':
        ctx.animSetters.add('x');
        emit(ctx, `lv_anim_set_values(&${v}, ${Math.round(w.x - 40)}, ${Math.round(w.x)});`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_x_cb);`);
        break;
      case 'slide_in_right':
        ctx.animSetters.add('x');
        emit(ctx, `lv_anim_set_values(&${v}, ${Math.round(w.x + 40)}, ${Math.round(w.x)});`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_x_cb);`);
        break;
      case 'slide_in_top':
        ctx.animSetters.add('y');
        emit(ctx, `lv_anim_set_values(&${v}, ${Math.round(w.y - 40)}, ${Math.round(w.y)});`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_y_cb);`);
        break;
      case 'slide_in_bottom':
        ctx.animSetters.add('y');
        emit(ctx, `lv_anim_set_values(&${v}, ${Math.round(w.y + 40)}, ${Math.round(w.y)});`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_y_cb);`);
        break;
      case 'grow':
        ctx.animSetters.add('scale');
        emit(ctx, `lv_anim_set_values(&${v}, 128, 256);`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_scale_cb);`);
        break;
    }
    if (a.kind === 'fade_in') {
      emit(ctx, `lv_obj_set_style_opa(${ident}, LV_OPA_TRANSP, LV_PART_MAIN);`);
    }
    emit(ctx, `lv_anim_start(&${v});`);
  }
}

const EVENT_CODES: Record<string, string> = {
  clicked: 'LV_EVENT_CLICKED',
  long_pressed: 'LV_EVENT_LONG_PRESSED',
  value_changed: 'LV_EVENT_VALUE_CHANGED',
};

function emitWidget(ctx: Ctx, w: WidgetIR, parentIdent: string, parentIsFlex: boolean) {
  if (w.hidden) return;
  const ident = uniqueIdent(ctx, `ui_${sanitizeIdent(w.name)}`);
  ctx.decls.push({ ident, comment: `${w.type} "${w.name}"` });

  emit(ctx, '');
  emit(ctx, `/* ── ${w.name} (${w.type}) ─────────────── */`);
  emit(ctx, `${ident} = ${CREATE_FN[w.type]}(${parentIdent});`);

  if (!parentIsFlex) {
    emit(ctx, `lv_obj_set_pos(${ident}, ${Math.round(w.x)}, ${Math.round(w.y)});`);
  }
  emit(ctx, `lv_obj_set_size(${ident}, ${Math.round(w.w)}, ${Math.round(w.h)});`);

  switch (w.type) {
    case 'label':
      emit(ctx, `lv_label_set_text(${ident}, ${cString(w.text ?? '')});`);
      break;
    case 'button': {
      const lbl = uniqueIdent(ctx, `${ident}_label`);
      ctx.decls.push({ ident: lbl, comment: `label of "${w.name}"` });
      emit(ctx, `${lbl} = lv_label_create(${ident});`);
      emit(ctx, `lv_label_set_text(${lbl}, ${cString(w.text ?? '')});`);
      emit(ctx, `lv_obj_center(${lbl});`);
      break;
    }
    case 'checkbox':
      emit(ctx, `lv_checkbox_set_text(${ident}, ${cString(w.text ?? '')});`);
      if (w.checked) emit(ctx, `lv_obj_add_state(${ident}, LV_STATE_CHECKED);`);
      break;
    case 'switch':
      if (w.checked) emit(ctx, `lv_obj_add_state(${ident}, LV_STATE_CHECKED);`);
      break;
    case 'slider':
      emit(ctx, `lv_slider_set_range(${ident}, ${w.min ?? 0}, ${w.max ?? 100});`);
      emit(ctx, `lv_slider_set_value(${ident}, ${w.value ?? 0}, LV_ANIM_OFF);`);
      break;
    case 'bar':
      emit(ctx, `lv_bar_set_range(${ident}, ${w.min ?? 0}, ${w.max ?? 100});`);
      emit(ctx, `lv_bar_set_value(${ident}, ${w.value ?? 0}, LV_ANIM_OFF);`);
      break;
    case 'arc':
      emit(ctx, `lv_arc_set_range(${ident}, ${w.min ?? 0}, ${w.max ?? 100});`);
      emit(ctx, `lv_arc_set_value(${ident}, ${w.value ?? 0});`);
      emit(ctx, `lv_arc_set_bg_angles(${ident}, 135, 45);`);
      break;
    case 'textarea':
      if (w.text) emit(ctx, `lv_textarea_set_text(${ident}, ${cString(w.text)});`);
      emit(ctx, `lv_textarea_set_placeholder_text(${ident}, "Type here...");`);
      break;
    case 'image':
      if (w.src?.startsWith('LV_SYMBOL')) {
        emit(ctx, `lv_image_set_src(${ident}, ${w.src});`);
      } else if (w.src) {
        emit(ctx, `lv_image_set_src(${ident}, &${sanitizeIdent(w.src)}); /* image asset */`);
      }
      break;
    case 'container':
      emit(ctx, `lv_obj_remove_flag(${ident}, LV_OBJ_FLAG_SCROLLABLE);`);
      break;
  }

  emitStyle(ctx, ident, w);
  emitFlex(ctx, ident, w);

  for (const ev of w.events) {
    const cb = sanitizeIdent(ev.callback || `on_${sanitizeIdent(w.name)}_${ev.trigger}`);
    ctx.callbacks.set(cb, `${ev.trigger} on "${w.name}"`);
    emit(ctx, `lv_obj_add_event_cb(${ident}, ${cb}, ${EVENT_CODES[ev.trigger]}, NULL);`);
  }

  emitAnims(ctx, ident, w);

  for (const child of w.children) {
    emitWidget(ctx, child, ident, w.flex.enabled);
  }
}

function generateScreen(ctx: Ctx, screen: ScreenIR): string {
  const scrIdent = uniqueIdent(ctx, `ui_scr_${sanitizeIdent(screen.name)}`);
  ctx.decls.push({ ident: scrIdent, comment: `screen "${screen.name}"` });

  ctx.lines.push(`void ui_${sanitizeIdent(screen.name)}_screen_create(void)`);
  ctx.lines.push('{');
  emit(ctx, `${scrIdent} = lv_obj_create(NULL);`);
  emit(ctx, `lv_obj_set_style_bg_color(${scrIdent}, ${hexToLv(screen.bgColor)}, LV_PART_MAIN);`);
  emit(ctx, `lv_obj_set_style_bg_opa(${scrIdent}, LV_OPA_COVER, LV_PART_MAIN);`);
  emit(ctx, `lv_obj_remove_flag(${scrIdent}, LV_OBJ_FLAG_SCROLLABLE);`);

  for (const w of screen.children) {
    emitWidget(ctx, w, scrIdent, false);
  }

  ctx.lines.push('}');
  ctx.lines.push('');
  return scrIdent;
}

export function generate(project: ProjectIR): GeneratedCode {
  const ctx: Ctx = {
    lines: [],
    decls: [],
    callbacks: new Map(),
    fonts: new Set(),
    usedIdents: new Set(),
    animCount: 0,
    animSetters: new Set(),
  };

  const screenIdents: { ident: string; name: string }[] = [];
  for (const screen of project.screens) {
    const ident = generateScreen(ctx, screen);
    screenIdents.push({ ident, name: sanitizeIdent(screen.name) });
  }

  const banner = `/*******************************************************************
 * ${project.name} — generated by Blox (https://github.com/saurav-inde/blox)
 * LVGL ${project.lvgl} · DO NOT EDIT BY HAND, regenerate instead.
 *******************************************************************/`;

  /* ---------- ui.h ---------- */
  const header: string[] = [banner, '', '#ifndef BLOX_UI_H', '#define BLOX_UI_H', '', '#include "lvgl.h"', '', '#ifdef __cplusplus', 'extern "C" {', '#endif', ''];
  header.push('/* Objects */');
  for (const d of ctx.decls) {
    header.push(`extern lv_obj_t * ${d.ident};${' '.repeat(Math.max(1, 34 - d.ident.length))}/* ${d.comment} */`);
  }
  header.push('');
  header.push('/* Screen constructors */');
  for (const s of screenIdents) {
    header.push(`void ui_${s.name}_screen_create(void);`);
  }
  header.push('');
  header.push('/* Build every screen and load the first one */');
  header.push('void ui_init(void);');
  header.push('');
  if (ctx.callbacks.size > 0) {
    header.push('/* Event callbacks — implement these in your application code.');
    header.push(' * Weak stubs are generated so the project links out of the box. */');
    for (const [cb, comment] of ctx.callbacks) {
      header.push(`void ${cb}(lv_event_t * e); /* ${comment} */`);
    }
    header.push('');
  }
  header.push('#ifdef __cplusplus');
  header.push('} /* extern "C" */');
  header.push('#endif');
  header.push('');
  header.push('#endif /* BLOX_UI_H */');

  /* ---------- ui.c ---------- */
  const src: string[] = [banner, '', '#include "ui.h"', ''];

  src.push('/* Objects */');
  for (const d of ctx.decls) {
    src.push(`lv_obj_t * ${d.ident};`);
  }
  src.push('');

  if (ctx.animSetters.size > 0) {
    src.push('/* Animation exec callbacks */');
    if (ctx.animSetters.has('x'))
      src.push('static void blox_anim_x_cb(void * var, int32_t v) { lv_obj_set_x((lv_obj_t *)var, v); }');
    if (ctx.animSetters.has('y'))
      src.push('static void blox_anim_y_cb(void * var, int32_t v) { lv_obj_set_y((lv_obj_t *)var, v); }');
    if (ctx.animSetters.has('opa'))
      src.push('static void blox_anim_opa_cb(void * var, int32_t v) { lv_obj_set_style_opa((lv_obj_t *)var, (lv_opa_t)v, LV_PART_MAIN); }');
    if (ctx.animSetters.has('scale'))
      src.push('static void blox_anim_scale_cb(void * var, int32_t v) { lv_obj_set_style_transform_scale((lv_obj_t *)var, v, LV_PART_MAIN); }');
    src.push('');
  }

  if (ctx.callbacks.size > 0) {
    src.push('/* Weak event stubs — override them in your own sources */');
    for (const [cb, comment] of ctx.callbacks) {
      src.push(`__attribute__((weak)) void ${cb}(lv_event_t * e)`);
      src.push('{');
      src.push(`    /* TODO: handle ${comment} */`);
      src.push('    LV_UNUSED(e);');
      src.push('}');
      src.push('');
    }
  }

  src.push(...ctx.lines);

  src.push('void ui_init(void)');
  src.push('{');
  for (const s of screenIdents) {
    src.push(`    ui_${s.name}_screen_create();`);
  }
  if (screenIdents.length > 0) {
    src.push(`    lv_screen_load(${screenIdents[0].ident});`);
  }
  src.push('}');
  src.push('');

  const fonts = [...ctx.fonts].sort((a, b) => a - b);
  if (fonts.length > 0) {
    const note = [
      '/*',
      ' * Required fonts — enable these in lv_conf.h:',
      ...fonts.map((f) => ` *   #define LV_FONT_MONTSERRAT_${f} 1`),
      ' */',
      '',
    ];
    src.splice(2, 0, ...note);
  }

  return {
    header: header.join('\n'),
    source: src.join('\n'),
    fonts,
  };
}
