/**
 * Blox Intermediate Representation (IR).
 *
 * Everything — the Figma importer, the drag & drop canvas and the C code
 * generator — reads and writes this schema. Neither side knows about the
 * other, which keeps the pipeline honest:
 *
 *   Figma ──▶ IR ◀── Editor canvas
 *              │
 *              ▼
 *        LVGL C codegen
 */

export type WidgetType =
  | 'container'
  | 'label'
  | 'button'
  | 'image'
  | 'slider'
  | 'switch'
  | 'checkbox'
  | 'bar'
  | 'arc'
  | 'textarea'
  | 'dropdown'
  | 'roller'
  | 'spinner'
  | 'led'
  | 'chart'
  | 'table'
  | 'tabview'
  | 'list'
  | 'buttonmatrix'
  | 'spinbox'
  | 'scale'
  | 'calendar'
  | 'keyboard';

/** LVGL alignment anchors (LV_ALIGN_*). x/y become offsets from the anchor,
 *  which is what makes a layout survive different screen sizes. */
export type AlignIR =
  | 'top_left'
  | 'top_mid'
  | 'top_right'
  | 'left_mid'
  | 'center'
  | 'right_mid'
  | 'bottom_left'
  | 'bottom_mid'
  | 'bottom_right';

/** px = absolute pixels, pct = percentage of parent (lv_pct). */
export type SizeUnit = 'px' | 'pct';

export type TextAlign = 'left' | 'center' | 'right';
export type FontWeight = 'regular' | 'bold';

export interface StyleIR {
  /** Background */
  bgColor: string;
  /** 0..100 (%) — maps to LV_OPA_* */
  bgOpa: number;
  /** Gradient (optional second stop, vertical) */
  gradColor?: string;
  radius: number;
  borderWidth: number;
  borderColor: string;
  /** Padding, px */
  padTop: number;
  padRight: number;
  padBottom: number;
  padLeft: number;
  /** Drop shadow */
  shadowWidth: number;
  shadowColor: string;
  shadowOfsY: number;
  shadowOpa: number;
  /** Typography (labels, buttons, checkboxes, textareas) */
  textColor: string;
  fontSize: number;
  textAlign: TextAlign;
  letterSpace: number;
  lineSpace: number;
}

export interface FlexIR {
  enabled: boolean;
  direction: 'row' | 'column';
  wrap: boolean;
  /** main-axis alignment */
  main: 'start' | 'center' | 'end' | 'space_between' | 'space_around' | 'space_evenly';
  /** cross-axis alignment */
  cross: 'start' | 'center' | 'end';
  gap: number;
}

export type AnimKind =
  | 'fade_in'
  | 'slide_in_left'
  | 'slide_in_right'
  | 'slide_in_top'
  | 'slide_in_bottom'
  | 'grow';

export type AnimPath =
  | 'linear'
  | 'ease_in'
  | 'ease_out'
  | 'ease_in_out'
  | 'overshoot'
  | 'bounce';

export interface AnimIR {
  id: string;
  kind: AnimKind;
  /** ms */
  duration: number;
  /** ms */
  delay: number;
  path: AnimPath;
}

export type EventTrigger = 'clicked' | 'long_pressed' | 'value_changed';

export interface EventIR {
  trigger: EventTrigger;
  /** C callback name, e.g. on_play_clicked */
  callback: string;
}

export interface WidgetIR {
  id: string;
  type: WidgetType;
  /** Human name — becomes the C identifier (sanitized) */
  name: string;
  /** offsets from the align anchor (top_left → classic x/y) */
  x: number;
  y: number;
  /** size values; interpreted per wUnit/hUnit */
  w: number;
  h: number;
  align: AlignIR;
  wUnit: SizeUnit;
  hUnit: SizeUnit;
  hidden: boolean;
  /**
   * Multi-purpose text payload. Its meaning depends on `type`:
   *   label / button / checkbox / textarea → the displayed string
   *   dropdown / roller / list             → one option/item per line
   *                                          (list: a "# " prefix marks a section header)
   *   tabview                              → one tab title per line
   *   table                                → one row per line, cells split by "|"
   *   buttonmatrix                         → one row per line, buttons split by spaces
   *   chart                                → one series per line, values split by comma/space
   *   calendar                             → shown/today date as "YYYY-MM-DD"
   */
  text?: string;
  /**
   * Numeric payload. slider / bar / arc / spinbox → current value;
   * dropdown / roller / list / tabview → selected index.
   */
  value?: number;
  /** value range — slider / bar / arc / spinbox / scale / chart (chart = y-axis range) */
  min?: number;
  max?: number;
  /** switch / checkbox / led */
  checked?: boolean;
  /**
   * Widget sub-type, whitelisted per `type` in normalize:
   *   chart    → 'line' | 'bar'
   *   tabview  → 'top' | 'bottom' | 'left' | 'right'   (tab-bar position)
   *   scale    → 'horizontal' | 'vertical' | 'round'   (LV_SCALE_MODE_*)
   *   keyboard → 'text_lower' | 'text_upper' | 'number' | 'special'
   */
  variant?: string;
  /** image: LVGL symbol name (e.g. "LV_SYMBOL_PLAY") or asset ref */
  src?: string;
  style: StyleIR;
  flex: FlexIR;
  anims: AnimIR[];
  events: EventIR[];
  children: WidgetIR[];
}

export interface AssetIR {
  id: string;
  /** Human name — becomes the C identifier ui_img_<name> */
  name: string;
  width: number;
  height: number;
  /** data:image/... URL; decoded to ARGB8888 at export time */
  dataUrl: string;
}

/** Physical shape of the target display. `circle` = round smartwatch /
 *  instrument-cluster panel: the framebuffer is still square, but the visible
 *  pixels form a disc, so the editor clips off-disc content and the codegen
 *  rounds the screen and enables corner clipping. */
export type ScreenShape = 'rect' | 'circle';

export interface ScreenIR {
  id: string;
  name: string;
  width: number;
  height: number;
  bgColor: string;
  /** `rect` (default) or `circle` for round displays. */
  shape: ScreenShape;
  children: WidgetIR[];
}

export interface ProjectIR {
  name: string;
  lvgl: '9.x';
  screens: ScreenIR[];
  assets: AssetIR[];
}
