/**
 * LVGL 9.x C code generator.
 *
 * Takes the project IR and emits `ui.h` + `ui.c`:
 *   - one create function per screen
 *   - per-object style calls (colors, opacity, radius, borders, padding,
 *     shadows, typography with Montserrat font mapping, flex layout)
 *   - lv_anim_t entrance animations with easing paths
 *   - event registration + weak callback stubs the app can override
 *   - LV_IMAGE_DECLARE + lv_image_set_src for uploaded image assets
 *
 * Defensive by construction: every number is finite-checked and clamped,
 * every identifier is sanitized, deduplicated, and checked against C
 * keywords — malformed IR degrades to compilable output, never to broken C.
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
  /** asset idents referenced via lv_image_set_src (need their .c files) */
  usedAssets: string[];
}

/** LVGL ships Montserrat in these sizes (LV_FONT_MONTSERRAT_N). */
const MONTSERRAT_SIZES = [
  8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44,
  46, 48,
];

/** Round + clamp, tolerating NaN/Infinity/undefined from malformed IR. */
function num(v: number | undefined, fallback = 0, min = -1e9, max = 1e9): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.round(Math.min(max, Math.max(min, v)));
}

export function nearestFontSize(px: number): number {
  const target = Number.isFinite(px) ? px : 14;
  let best = MONTSERRAT_SIZES[0];
  for (const s of MONTSERRAT_SIZES) {
    if (Math.abs(s - target) < Math.abs(best - target)) best = s;
  }
  return best;
}

function hexToLv(hex: string): string {
  const h = (typeof hex === 'string' ? hex : '')
    .replace('#', '')
    .replace(/[^0-9a-fA-F]/g, '')
    .slice(0, 6)
    .toUpperCase()
    .padEnd(6, '0');
  return `lv_color_hex(0x${h})`;
}

function opaToLv(pct: number): string {
  const clamped = num(pct, 100, 0, 100);
  if (clamped === 100) return 'LV_OPA_COVER';
  if (clamped === 0) return 'LV_OPA_TRANSP';
  return `(${Math.round((clamped / 100) * 255)})`;
}

const C_KEYWORDS = new Set([
  'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do',
  'double', 'else', 'enum', 'extern', 'float', 'for', 'goto', 'if', 'inline',
  'int', 'long', 'register', 'restrict', 'return', 'short', 'signed',
  'sizeof', 'static', 'struct', 'switch', 'typedef', 'union', 'unsigned',
  'void', 'volatile', 'while', '_Bool', 'true', 'false', 'bool', 'NULL',
]);

export function sanitizeIdent(name: string): string {
  let id = (typeof name === 'string' ? name : '')
    .normalize('NFKD')
    .replace(/[^\x00-\x7F]/g, '') // strip non-ASCII (emoji, accents remainder)
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  if (!id) id = 'obj';
  if (/^[0-9]/.test(id)) id = `w_${id}`;
  if (C_KEYWORDS.has(id)) id = `${id}_w`;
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
  return `"${(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')
    // strip other C0 control chars that would break the literal
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')}"`;
}

interface Ctx {
  lines: string[];
  decls: { ident: string; comment: string }[];
  callbacks: Map<string, string>; // final name -> trigger comment
  callbackRename: Map<string, string>; // raw -> final
  fonts: Set<number>;
  usedIdents: Set<string>;
  usedAssets: Set<string>;
  assetIdents: Map<string, string>; // asset id -> C ident
  animCount: number;
  animSetters: Set<string>;
  localCount: number; // unique suffix for function-local helper vars (chart series, btnm maps)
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

/** Callbacks share the C namespace with object idents; keep them distinct
 *  while still letting several widgets point at the SAME callback. */
function resolveCallback(ctx: Ctx, raw: string): string {
  const existing = ctx.callbackRename.get(raw);
  if (existing) return existing;
  let name = sanitizeIdent(raw);
  while (ctx.usedIdents.has(name)) name = `${name}_cb`;
  ctx.callbackRename.set(raw, name);
  return name;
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
  dropdown: 'lv_dropdown_create',
  roller: 'lv_roller_create',
  spinner: 'lv_spinner_create',
  led: 'lv_led_create',
  chart: 'lv_chart_create',
  table: 'lv_table_create',
  tabview: 'lv_tabview_create',
  list: 'lv_list_create',
  buttonmatrix: 'lv_buttonmatrix_create',
  spinbox: 'lv_spinbox_create',
  scale: 'lv_scale_create',
  calendar: 'lv_calendar_create',
  keyboard: 'lv_keyboard_create',
};

const LV_ALIGN: Record<string, string> = {
  top_left: 'LV_ALIGN_TOP_LEFT',
  top_mid: 'LV_ALIGN_TOP_MID',
  top_right: 'LV_ALIGN_TOP_RIGHT',
  left_mid: 'LV_ALIGN_LEFT_MID',
  center: 'LV_ALIGN_CENTER',
  right_mid: 'LV_ALIGN_RIGHT_MID',
  bottom_left: 'LV_ALIGN_BOTTOM_LEFT',
  bottom_mid: 'LV_ALIGN_BOTTOM_MID',
  bottom_right: 'LV_ALIGN_BOTTOM_RIGHT',
};

const TEXT_WIDGETS = [
  'label', 'button', 'checkbox', 'textarea', 'dropdown', 'roller',
  'table', 'list', 'buttonmatrix', 'spinbox', 'tabview', 'calendar', 'scale',
];

function emitStyle(ctx: Ctx, ident: string, w: WidgetIR) {
  const s = w.style;
  // widgets whose parts draw their own background — don't fight the theme
  const isDefaultBgWidget = ['slider', 'switch', 'bar', 'arc', 'spinner', 'led'].includes(w.type);

  if (!isDefaultBgWidget) {
    emit(ctx, `lv_obj_set_style_bg_color(${ident}, ${hexToLv(s.bgColor)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_bg_opa(${ident}, ${opaToLv(s.bgOpa)}, LV_PART_MAIN);`);
    if (s.gradColor) {
      emit(ctx, `lv_obj_set_style_bg_grad_color(${ident}, ${hexToLv(s.gradColor)}, LV_PART_MAIN);`);
      emit(ctx, `lv_obj_set_style_bg_grad_dir(${ident}, LV_GRAD_DIR_VER, LV_PART_MAIN);`);
    }
    emit(ctx, `lv_obj_set_style_radius(${ident}, ${num(s.radius, 0, 0, 2048)}, LV_PART_MAIN);`);
  } else {
    // Track color for track-based widgets
    emit(ctx, `lv_obj_set_style_bg_color(${ident}, ${hexToLv(s.bgColor)}, LV_PART_MAIN);`);
  }

  if (num(s.borderWidth, 0, 0, 128) > 0) {
    emit(ctx, `lv_obj_set_style_border_width(${ident}, ${num(s.borderWidth, 0, 0, 128)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_border_color(${ident}, ${hexToLv(s.borderColor)}, LV_PART_MAIN);`);
  } else if (w.type === 'container' || w.type === 'textarea') {
    emit(ctx, `lv_obj_set_style_border_width(${ident}, 0, LV_PART_MAIN);`);
  }

  const padTop = num(s.padTop, 0, 0, 1024);
  const padRight = num(s.padRight, 0, 0, 1024);
  const padBottom = num(s.padBottom, 0, 0, 1024);
  const padLeft = num(s.padLeft, 0, 0, 1024);
  if (padTop === padRight && padTop === padBottom && padTop === padLeft) {
    if (padTop !== 0 || w.type === 'container') {
      emit(ctx, `lv_obj_set_style_pad_all(${ident}, ${padTop}, LV_PART_MAIN);`);
    }
  } else {
    emit(ctx, `lv_obj_set_style_pad_top(${ident}, ${padTop}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_pad_right(${ident}, ${padRight}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_pad_bottom(${ident}, ${padBottom}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_pad_left(${ident}, ${padLeft}, LV_PART_MAIN);`);
  }

  if (num(s.shadowWidth, 0, 0, 256) > 0) {
    emit(ctx, `lv_obj_set_style_shadow_width(${ident}, ${num(s.shadowWidth, 0, 0, 256)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_shadow_color(${ident}, ${hexToLv(s.shadowColor)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_shadow_offset_y(${ident}, ${num(s.shadowOfsY, 0, -256, 256)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_shadow_opa(${ident}, ${opaToLv(s.shadowOpa)}, LV_PART_MAIN);`);
  }

  const hasText = TEXT_WIDGETS.includes(w.type);
  if (hasText) {
    const font = nearestFontSize(s.fontSize);
    ctx.fonts.add(font);
    emit(ctx, `lv_obj_set_style_text_color(${ident}, ${hexToLv(s.textColor)}, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_text_font(${ident}, &lv_font_montserrat_${font}, LV_PART_MAIN);`);
    if (s.textAlign !== 'left') {
      emit(ctx, `lv_obj_set_style_text_align(${ident}, ${TEXT_ALIGN[s.textAlign] ?? 'LV_TEXT_ALIGN_LEFT'}, LV_PART_MAIN);`);
    }
    if (num(s.letterSpace, 0, -20, 40) !== 0) {
      emit(ctx, `lv_obj_set_style_text_letter_space(${ident}, ${num(s.letterSpace, 0, -20, 40)}, LV_PART_MAIN);`);
    }
    if (num(s.lineSpace, 0, -20, 60) !== 0 && w.type !== 'button') {
      emit(ctx, `lv_obj_set_style_text_line_space(${ident}, ${num(s.lineSpace, 0, -20, 60)}, LV_PART_MAIN);`);
    }
  }

  if (w.type === 'image' && w.src?.startsWith('LV_SYMBOL')) {
    const font = nearestFontSize(Math.max(12, Math.min(48, num(w.h, 24, 1, 8192))));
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
  const main = FLEX_MAIN[w.flex.main] ?? 'LV_FLEX_ALIGN_START';
  const cross = FLEX_MAIN[w.flex.cross] ?? 'LV_FLEX_ALIGN_CENTER';
  emit(ctx, `lv_obj_set_flex_flow(${ident}, ${flow});`);
  emit(ctx, `lv_obj_set_flex_align(${ident}, ${main}, ${cross}, ${cross});`);
  emit(ctx, `lv_obj_set_style_pad_gap(${ident}, ${num(w.flex.gap, 8, 0, 512)}, LV_PART_MAIN);`);
}

function emitAnims(ctx: Ctx, ident: string, w: WidgetIR) {
  for (const a of w.anims ?? []) {
    if (!ANIM_PATHS[a.path]) continue; // unknown easing — skip rather than emit broken C
    ctx.animCount += 1;
    const v = `anim_${ctx.animCount}`;
    const duration = num(a.duration, 400, 0, 60000);
    const delay = num(a.delay, 0, 0, 60000);
    const wx = num(w.x, 0, -20000, 20000);
    const wy = num(w.y, 0, -20000, 20000);
    emit(ctx, '');
    emit(ctx, `/* ${a.kind} on ${ident} */`);
    emit(ctx, `lv_anim_t ${v};`);
    emit(ctx, `lv_anim_init(&${v});`);
    emit(ctx, `lv_anim_set_var(&${v}, ${ident});`);
    emit(ctx, `lv_anim_set_duration(&${v}, ${duration});`);
    emit(ctx, `lv_anim_set_delay(&${v}, ${delay});`);
    emit(ctx, `lv_anim_set_path_cb(&${v}, ${ANIM_PATHS[a.path]});`);
    switch (a.kind) {
      case 'fade_in':
        ctx.animSetters.add('opa');
        emit(ctx, `lv_anim_set_values(&${v}, LV_OPA_TRANSP, LV_OPA_COVER);`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_opa_cb);`);
        break;
      case 'slide_in_left':
        ctx.animSetters.add('x');
        emit(ctx, `lv_anim_set_values(&${v}, ${wx - 40}, ${wx});`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_x_cb);`);
        break;
      case 'slide_in_right':
        ctx.animSetters.add('x');
        emit(ctx, `lv_anim_set_values(&${v}, ${wx + 40}, ${wx});`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_x_cb);`);
        break;
      case 'slide_in_top':
        ctx.animSetters.add('y');
        emit(ctx, `lv_anim_set_values(&${v}, ${wy - 40}, ${wy});`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_y_cb);`);
        break;
      case 'slide_in_bottom':
        ctx.animSetters.add('y');
        emit(ctx, `lv_anim_set_values(&${v}, ${wy + 40}, ${wy});`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_y_cb);`);
        break;
      case 'grow':
        ctx.animSetters.add('scale');
        emit(ctx, `lv_anim_set_values(&${v}, 128, 256);`);
        emit(ctx, `lv_anim_set_exec_cb(&${v}, blox_anim_scale_cb);`);
        break;
      default:
        // unknown kind (future IR version) — drop the half-emitted anim safely
        emit(ctx, `/* unsupported animation kind skipped */`);
        continue;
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
  if (!CREATE_FN[w.type]) return; // unknown type — normalize should prevent this
  const ident = uniqueIdent(ctx, `ui_${sanitizeIdent(w.name)}`);
  ctx.decls.push({ ident, comment: `${w.type} "${w.name}"` });

  emit(ctx, '');
  emit(ctx, `/* ── ${w.name} (${w.type}) ─────────────── */`);
  emit(ctx, `${ident} = ${CREATE_FN[w.type]}(${parentIdent});`);

  /* size first (lv_pct for percentage units), then position/anchor */
  const wExpr = w.wUnit === 'pct' ? `lv_pct(${num(w.w, 50, 1, 100)})` : `${num(w.w, 1, 1, 8192)}`;
  const hExpr = w.hUnit === 'pct' ? `lv_pct(${num(w.h, 50, 1, 100)})` : `${num(w.h, 1, 1, 8192)}`;
  emit(ctx, `lv_obj_set_size(${ident}, ${wExpr}, ${hExpr});`);
  if (!parentIsFlex) {
    const align = LV_ALIGN[w.align] && w.align !== 'top_left' ? LV_ALIGN[w.align] : null;
    if (align) {
      emit(ctx, `lv_obj_align(${ident}, ${align}, ${num(w.x, 0, -20000, 20000)}, ${num(w.y, 0, -20000, 20000)});`);
    } else {
      emit(ctx, `lv_obj_set_pos(${ident}, ${num(w.x, 0, -20000, 20000)}, ${num(w.y, 0, -20000, 20000)});`);
    }
  }

  /* value widgets: guarantee min < max and value within range */
  let vmin = num(w.min, 0, -1e6, 1e6);
  let vmax = num(w.max, 100, -1e6, 1e6);
  if (vmin > vmax) [vmin, vmax] = [vmax, vmin];
  if (vmin === vmax) vmax = vmin + 1;
  const value = num(w.value, vmin, vmin, vmax);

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
      emit(ctx, `lv_slider_set_range(${ident}, ${vmin}, ${vmax});`);
      emit(ctx, `lv_slider_set_value(${ident}, ${value}, LV_ANIM_OFF);`);
      break;
    case 'bar':
      emit(ctx, `lv_bar_set_range(${ident}, ${vmin}, ${vmax});`);
      emit(ctx, `lv_bar_set_value(${ident}, ${value}, LV_ANIM_OFF);`);
      break;
    case 'arc':
      emit(ctx, `lv_arc_set_range(${ident}, ${vmin}, ${vmax});`);
      emit(ctx, `lv_arc_set_value(${ident}, ${value});`);
      emit(ctx, `lv_arc_set_bg_angles(${ident}, 135, 45);`);
      break;
    case 'textarea':
      if (w.text) emit(ctx, `lv_textarea_set_text(${ident}, ${cString(w.text)});`);
      emit(ctx, `lv_textarea_set_placeholder_text(${ident}, "Type here...");`);
      break;
    case 'dropdown': {
      const options = (w.text ?? 'Option 1').split('\n').filter((o) => o.length > 0);
      emit(ctx, `lv_dropdown_set_options(${ident}, ${cString(options.join('\n'))});`);
      const sel = num(w.value, 0, 0, Math.max(0, options.length - 1));
      if (sel > 0) emit(ctx, `lv_dropdown_set_selected(${ident}, ${sel});`);
      break;
    }
    case 'roller': {
      const options = (w.text ?? 'Option 1').split('\n').filter((o) => o.length > 0);
      emit(ctx, `lv_roller_set_options(${ident}, ${cString(options.join('\n'))}, LV_ROLLER_MODE_NORMAL);`);
      emit(ctx, `lv_roller_set_visible_row_count(${ident}, 3);`);
      const sel = num(w.value, 0, 0, Math.max(0, options.length - 1));
      if (sel > 0) emit(ctx, `lv_roller_set_selected(${ident}, ${sel}, LV_ANIM_OFF);`);
      break;
    }
    case 'spinner':
      emit(ctx, `lv_spinner_set_anim_params(${ident}, 1000, 200);`);
      emit(ctx, `lv_obj_set_style_arc_color(${ident}, ${hexToLv(w.style.bgColor)}, LV_PART_INDICATOR);`);
      break;
    case 'led':
      emit(ctx, `lv_led_set_color(${ident}, ${hexToLv(w.style.bgColor)});`);
      emit(ctx, `lv_led_set_brightness(${ident}, ${num(w.value, 255, 0, 255)});`);
      emit(ctx, w.checked === false ? `lv_led_off(${ident});` : `lv_led_on(${ident});`);
      break;
    case 'chart': {
      emit(ctx, `lv_chart_set_type(${ident}, ${w.variant === 'bar' ? 'LV_CHART_TYPE_BAR' : 'LV_CHART_TYPE_LINE'});`);
      const series = (w.text ?? '')
        .split('\n')
        .map((l) => l.split(/[,\s]+/).map(Number).filter((n) => Number.isFinite(n)))
        .filter((s) => s.length > 0);
      if (series.length === 0) series.push([vmin, Math.round((vmin + vmax) / 2), vmax]);
      const pointCount = Math.max(1, ...series.map((s) => s.length));
      emit(ctx, `lv_chart_set_point_count(${ident}, ${pointCount});`);
      emit(ctx, `lv_chart_set_range(${ident}, LV_CHART_AXIS_PRIMARY_Y, ${vmin}, ${vmax});`);
      const palette = ['LV_PALETTE_BLUE', 'LV_PALETTE_RED', 'LV_PALETTE_GREEN', 'LV_PALETTE_AMBER'];
      series.forEach((data, si) => {
        ctx.localCount += 1;
        const ser = `chart_ser_${ctx.localCount}`;
        emit(ctx, `lv_chart_series_t * ${ser} = lv_chart_add_series(${ident}, lv_palette_main(${palette[si % palette.length]}), LV_CHART_AXIS_PRIMARY_Y);`);
        for (const v of data) emit(ctx, `lv_chart_set_next_value(${ident}, ${ser}, ${num(v, 0, -1e6, 1e6)});`);
      });
      break;
    }
    case 'table': {
      const rows = (w.text ?? '').split('\n').map((r) => r.split('|'));
      const nCols = Math.max(1, ...rows.map((r) => r.length));
      const nRows = Math.max(1, rows.length);
      emit(ctx, `lv_table_set_column_count(${ident}, ${nCols});`);
      emit(ctx, `lv_table_set_row_count(${ident}, ${nRows});`);
      rows.forEach((cells, r) => {
        cells.forEach((cell, c) => {
          const t = cell.trim();
          if (t) emit(ctx, `lv_table_set_cell_value(${ident}, ${r}, ${c}, ${cString(t)});`);
        });
      });
      break;
    }
    case 'tabview': {
      const DIR: Record<string, string> = { top: 'LV_DIR_TOP', bottom: 'LV_DIR_BOTTOM', left: 'LV_DIR_LEFT', right: 'LV_DIR_RIGHT' };
      const vertical = w.variant === 'left' || w.variant === 'right';
      emit(ctx, `lv_tabview_set_tab_bar_position(${ident}, ${DIR[w.variant ?? 'top'] ?? 'LV_DIR_TOP'});`);
      emit(ctx, `lv_tabview_set_tab_bar_size(${ident}, ${vertical ? 80 : 40});`);
      const tabs = (w.text ?? '').split('\n').map((t) => t.trim()).filter(Boolean);
      if (tabs.length === 0) tabs.push('Tab 1');
      for (const t of tabs) emit(ctx, `lv_tabview_add_tab(${ident}, ${cString(t)});`);
      break;
    }
    case 'list': {
      const items = (w.text ?? '').split('\n').map((i) => i.trim()).filter(Boolean);
      if (items.length === 0) items.push('Item 1');
      for (const item of items) {
        if (item.startsWith('# ')) emit(ctx, `lv_list_add_text(${ident}, ${cString(item.slice(2).trim())});`);
        else emit(ctx, `lv_list_add_button(${ident}, NULL, ${cString(item)});`);
      }
      break;
    }
    case 'buttonmatrix': {
      const rows = (w.text ?? '').split('\n').map((r) => r.split(/\s+/).filter(Boolean)).filter((r) => r.length > 0);
      if (rows.length === 0) rows.push(['Btn']);
      const entries: string[] = [];
      rows.forEach((row, i) => {
        for (const b of row) entries.push(cString(b));
        if (i < rows.length - 1) entries.push('"\\n"');
      });
      entries.push('""'); // LVGL map terminator
      ctx.localCount += 1;
      const mapName = `btnm_map_${ctx.localCount}`;
      // static storage: lv_buttonmatrix keeps the pointer, it must outlive this function
      emit(ctx, `static const char * ${mapName}[] = {${entries.join(', ')}};`);
      emit(ctx, `lv_buttonmatrix_set_map(${ident}, ${mapName});`);
      break;
    }
    case 'spinbox': {
      emit(ctx, `lv_spinbox_set_range(${ident}, ${vmin}, ${vmax});`);
      const digits = Math.max(1, String(Math.abs(vmin)).length, String(Math.abs(vmax)).length);
      emit(ctx, `lv_spinbox_set_digit_format(${ident}, ${digits}, 0);`);
      emit(ctx, `lv_spinbox_set_value(${ident}, ${value});`);
      break;
    }
    case 'scale': {
      const MODE: Record<string, string> = {
        horizontal: 'LV_SCALE_MODE_HORIZONTAL_BOTTOM',
        vertical: 'LV_SCALE_MODE_VERTICAL_LEFT',
        round: 'LV_SCALE_MODE_ROUND_INNER',
      };
      emit(ctx, `lv_scale_set_mode(${ident}, ${MODE[w.variant ?? 'horizontal'] ?? MODE.horizontal});`);
      emit(ctx, `lv_scale_set_range(${ident}, ${vmin}, ${vmax});`);
      emit(ctx, `lv_scale_set_total_tick_count(${ident}, 21);`);
      emit(ctx, `lv_scale_set_major_tick_every(${ident}, 5);`);
      emit(ctx, `lv_scale_set_label_show(${ident}, true);`);
      if (w.variant === 'round') emit(ctx, `lv_scale_set_angle_range(${ident}, 270);`);
      break;
    }
    case 'calendar': {
      const m = (w.text ?? '').match(/^\s*(\d{4})-(\d{1,2})-(\d{1,2})/);
      const y = num(m ? Number(m[1]) : 2024, 2024, 1970, 9999);
      const mo = num(m ? Number(m[2]) : 1, 1, 1, 12);
      const d = num(m ? Number(m[3]) : 1, 1, 1, 31);
      emit(ctx, `lv_calendar_set_today_date(${ident}, ${y}, ${mo}, ${d});`);
      emit(ctx, `lv_calendar_set_showed_date(${ident}, ${y}, ${mo});`);
      emit(ctx, `lv_calendar_header_arrow_create(${ident});`);
      break;
    }
    case 'keyboard': {
      const MODE: Record<string, string> = {
        text_lower: 'LV_KEYBOARD_MODE_TEXT_LOWER',
        text_upper: 'LV_KEYBOARD_MODE_TEXT_UPPER',
        number: 'LV_KEYBOARD_MODE_NUMBER',
        special: 'LV_KEYBOARD_MODE_SPECIAL',
      };
      emit(ctx, `lv_keyboard_set_mode(${ident}, ${MODE[w.variant ?? 'text_lower'] ?? MODE.text_lower});`);
      break;
    }
    case 'image':
      if (w.src?.startsWith('asset:')) {
        const assetIdent = ctx.assetIdents.get(w.src.slice('asset:'.length));
        if (assetIdent) {
          ctx.usedAssets.add(assetIdent);
          emit(ctx, `lv_image_set_src(${ident}, &${assetIdent});`);
        } else {
          emit(ctx, `lv_image_set_src(${ident}, LV_SYMBOL_IMAGE); /* missing asset reference */`);
        }
      } else if (w.src?.startsWith('LV_SYMBOL') && /^LV_SYMBOL_[A-Z0-9_]+$/.test(w.src)) {
        emit(ctx, `lv_image_set_src(${ident}, ${w.src});`);
      } else if (w.src) {
        emit(ctx, `/* unrecognized image source ${cString(w.src)} */`);
        emit(ctx, `lv_image_set_src(${ident}, LV_SYMBOL_IMAGE);`);
      }
      break;
    case 'container':
      emit(ctx, `lv_obj_remove_flag(${ident}, LV_OBJ_FLAG_SCROLLABLE);`);
      break;
  }

  emitStyle(ctx, ident, w);
  emitFlex(ctx, ident, w);

  for (const ev of w.events ?? []) {
    if (!EVENT_CODES[ev.trigger]) continue;
    const raw = ev.callback || `on_${sanitizeIdent(w.name)}_${ev.trigger}`;
    const cb = resolveCallback(ctx, raw);
    ctx.callbacks.set(cb, `${ev.trigger} on "${w.name}"`);
    emit(ctx, `lv_obj_add_event_cb(${ident}, ${cb}, ${EVENT_CODES[ev.trigger]}, NULL);`);
  }

  emitAnims(ctx, ident, w);

  for (const child of w.children ?? []) {
    emitWidget(ctx, child, ident, w.flex.enabled);
  }
}

function generateScreen(ctx: Ctx, screen: ScreenIR, usedFns: Set<string>): { ident: string; fn: string } {
  const scrIdent = uniqueIdent(ctx, `ui_scr_${sanitizeIdent(screen.name)}`);
  ctx.decls.push({ ident: scrIdent, comment: `screen "${screen.name}"` });

  /* two screens named "Home" must not collide on the create function */
  let fn = `ui_${sanitizeIdent(screen.name)}_screen_create`;
  let n = 2;
  while (usedFns.has(fn)) fn = `ui_${sanitizeIdent(screen.name)}_${n++}_screen_create`;
  usedFns.add(fn);

  ctx.lines.push(`void ${fn}(void)`);
  ctx.lines.push('{');
  emit(ctx, `${scrIdent} = lv_obj_create(NULL);`);
  emit(ctx, `lv_obj_set_style_bg_color(${scrIdent}, ${hexToLv(screen.bgColor)}, LV_PART_MAIN);`);
  emit(ctx, `lv_obj_set_style_bg_opa(${scrIdent}, LV_OPA_COVER, LV_PART_MAIN);`);
  emit(ctx, `lv_obj_remove_flag(${scrIdent}, LV_OBJ_FLAG_SCROLLABLE);`);
  if (screen.shape === 'circle') {
    /* Round display: make the root a disc and clip anything past the bezel so
       corner content never shows on a physically circular panel. */
    emit(ctx, `/* round display */`);
    emit(ctx, `lv_obj_set_style_radius(${scrIdent}, LV_RADIUS_CIRCLE, LV_PART_MAIN);`);
    emit(ctx, `lv_obj_set_style_clip_corner(${scrIdent}, true, LV_PART_MAIN);`);
  }

  for (const w of screen.children) {
    emitWidget(ctx, w, scrIdent, false);
  }

  ctx.lines.push('}');
  ctx.lines.push('');
  return { ident: scrIdent, fn };
}

export function generate(project: ProjectIR, assetIdents: Map<string, string> = new Map()): GeneratedCode {
  const ctx: Ctx = {
    lines: [],
    decls: [],
    callbacks: new Map(),
    callbackRename: new Map(),
    fonts: new Set(),
    usedIdents: new Set(),
    usedAssets: new Set(),
    assetIdents,
    animCount: 0,
    animSetters: new Set(),
    localCount: 0,
  };

  const usedFns = new Set<string>();
  const screenIdents: { ident: string; fn: string }[] = [];
  for (const screen of project.screens ?? []) {
    screenIdents.push(generateScreen(ctx, screen, usedFns));
  }

  const banner = `/*******************************************************************
 * ${(project.name ?? 'blox-project').replace(/\*\//g, '')} — generated by Blox (https://github.com/saurav-inde/blox)
 * LVGL ${project.lvgl ?? '9.x'} · DO NOT EDIT BY HAND, regenerate instead.
 *******************************************************************/`;

  /* ---------- ui.h ---------- */
  const header: string[] = [banner, '', '#ifndef BLOX_UI_H', '#define BLOX_UI_H', '', '#include "lvgl.h"', '', '#ifdef __cplusplus', 'extern "C" {', '#endif', ''];
  header.push('/* Objects */');
  for (const d of ctx.decls) {
    header.push(`extern lv_obj_t * ${d.ident};${' '.repeat(Math.max(1, 34 - d.ident.length))}/* ${d.comment} */`);
  }
  header.push('');
  if (ctx.usedAssets.size > 0) {
    header.push('/* Image assets (compile the matching ui_img_*.c files) */');
    for (const a of ctx.usedAssets) {
      header.push(`LV_IMAGE_DECLARE(${a});`);
    }
    header.push('');
  }
  header.push('/* Screen constructors */');
  for (const s of screenIdents) {
    header.push(`void ${s.fn}(void);`);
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
  if (screenIdents.length === 0) {
    src.push('    /* project has no screens */');
  }
  for (const s of screenIdents) {
    src.push(`    ${s.fn}();`);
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
    usedAssets: [...ctx.usedAssets],
  };
}
