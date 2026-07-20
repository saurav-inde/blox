/*
 * Minimal LVGL 9.x API surface — ONLY for Blox's gcc compile test.
 *
 * This is NOT LVGL. It declares just enough types, macros and (inline, no-op)
 * functions for the C that Blox generates to compile and link with a real
 * toolchain. If Blox ever emits a call this header doesn't cover, the compile
 * test fails — which is exactly the signal we want: the generator must only
 * emit real LVGL 9 API.
 *
 * Coverage is intentionally exhaustive over what src/codegen/lvgl.ts and
 * src/codegen/assets.ts can produce.
 */
#ifndef LVGL_STUB_H
#define LVGL_STUB_H

#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

/* ── Core types ─────────────────────────────────────────────────── */
typedef struct { int _blox; } lv_obj_t;
typedef struct _lv_event_t lv_event_t;         /* opaque: only used by pointer */
typedef struct { int _blox; } lv_anim_t;
typedef struct { int _blox; } lv_font_t;
typedef struct { int _blox; } lv_chart_series_t;
typedef struct { uint8_t blue, green, red; } lv_color_t;
typedef uint8_t lv_opa_t;

typedef struct {
    uint32_t magic;
    uint32_t cf;
    uint32_t flags;
    uint32_t w;
    uint32_t h;
    uint32_t stride;
} lv_image_header_t;

typedef struct {
    lv_image_header_t header;
    uint32_t data_size;
    const uint8_t * data;
} lv_image_dsc_t;

typedef void (*lv_event_cb_t)(lv_event_t * e);
typedef void (*lv_anim_exec_xcb_t)(void *, int32_t);
typedef int32_t (*lv_anim_path_cb_t)(const lv_anim_t *);

/* ── Macros / enumerated constants ──────────────────────────────── */
#define LV_UNUSED(x) ((void)(x))
#define LV_IMAGE_DECLARE(name) extern const lv_image_dsc_t name

#define LV_PART_MAIN        0x00
#define LV_PART_INDICATOR   0x01
#define LV_STATE_CHECKED    0x01
#define LV_OBJ_FLAG_SCROLLABLE 0x01

#define LV_OPA_TRANSP       0
#define LV_OPA_COVER        255
#define LV_GRAD_DIR_VER     1

#define LV_RADIUS_CIRCLE    0x7FFF

#define LV_TEXT_ALIGN_LEFT   0
#define LV_TEXT_ALIGN_CENTER 1
#define LV_TEXT_ALIGN_RIGHT  2

#define LV_FLEX_FLOW_ROW          0
#define LV_FLEX_FLOW_COLUMN       1
#define LV_FLEX_FLOW_ROW_WRAP     2
#define LV_FLEX_FLOW_COLUMN_WRAP  3

#define LV_FLEX_ALIGN_START         0
#define LV_FLEX_ALIGN_CENTER        1
#define LV_FLEX_ALIGN_END           2
#define LV_FLEX_ALIGN_SPACE_BETWEEN 3
#define LV_FLEX_ALIGN_SPACE_AROUND  4
#define LV_FLEX_ALIGN_SPACE_EVENLY  5

#define LV_ALIGN_TOP_LEFT     1
#define LV_ALIGN_TOP_MID      2
#define LV_ALIGN_TOP_RIGHT    3
#define LV_ALIGN_LEFT_MID     4
#define LV_ALIGN_CENTER       5
#define LV_ALIGN_RIGHT_MID    6
#define LV_ALIGN_BOTTOM_LEFT  7
#define LV_ALIGN_BOTTOM_MID   8
#define LV_ALIGN_BOTTOM_RIGHT 9

#define LV_ANIM_OFF 0
#define LV_ANIM_ON  1

#define LV_EVENT_CLICKED       1
#define LV_EVENT_LONG_PRESSED  2
#define LV_EVENT_VALUE_CHANGED 3

#define LV_CHART_TYPE_LINE      1
#define LV_CHART_TYPE_BAR       2
#define LV_CHART_AXIS_PRIMARY_Y 0

#define LV_PALETTE_BLUE  0
#define LV_PALETTE_RED   1
#define LV_PALETTE_GREEN 2
#define LV_PALETTE_AMBER 3

#define LV_DIR_TOP    1
#define LV_DIR_BOTTOM 2
#define LV_DIR_LEFT   4
#define LV_DIR_RIGHT  8

#define LV_ROLLER_MODE_NORMAL 0

#define LV_SCALE_MODE_HORIZONTAL_BOTTOM 0
#define LV_SCALE_MODE_VERTICAL_LEFT     1
#define LV_SCALE_MODE_ROUND_INNER       2

#define LV_KEYBOARD_MODE_TEXT_LOWER 0
#define LV_KEYBOARD_MODE_TEXT_UPPER 1
#define LV_KEYBOARD_MODE_NUMBER     2
#define LV_KEYBOARD_MODE_SPECIAL    3

#define LV_IMAGE_HEADER_MAGIC   0x19
#define LV_COLOR_FORMAT_ARGB8888 0x10

/* Symbols are UTF-8 glyph strings in real LVGL; any string works here. */
#define LV_SYMBOL_IMAGE        "\xEF\x87\x85"
#define LV_SYMBOL_WIFI         "\xEF\x87\xAB"
#define LV_SYMBOL_BATTERY_FULL "\xEF\x89\x80"
#define LV_SYMBOL_PLAY         "\xEF\x81\x8B"
#define LV_SYMBOL_PAUSE        "\xEF\x81\x8C"
#define LV_SYMBOL_STOP         "\xEF\x81\x8D"
#define LV_SYMBOL_PREV         "\xEF\x81\x88"
#define LV_SYMBOL_NEXT         "\xEF\x81\x91"
#define LV_SYMBOL_AUDIO        "\xEF\x80\x81"
#define LV_SYMBOL_BLUETOOTH    "\xEF\x8A\x93"
#define LV_SYMBOL_SETTINGS     "\xEF\x80\x93"
#define LV_SYMBOL_HOME         "\xEF\x80\x95"
#define LV_SYMBOL_POWER        "\xEF\x80\x91"
#define LV_SYMBOL_OK           "\xEF\x80\x8C"
#define LV_SYMBOL_CLOSE        "\xEF\x80\x8D"
#define LV_SYMBOL_LEFT         "\xEF\x81\x93"
#define LV_SYMBOL_RIGHT        "\xEF\x81\x94"
#define LV_SYMBOL_UP           "\xEF\x81\xA2"
#define LV_SYMBOL_DOWN         "\xEF\x81\xA3"
#define LV_SYMBOL_BELL         "\xEF\x83\xB3"
#define LV_SYMBOL_CHARGE       "\xEF\x83\xA7"
#define LV_SYMBOL_WARNING      "\xEF\x81\xB1"
#define LV_SYMBOL_GPS          "\xEF\x84\xA4"
#define LV_SYMBOL_USB          "\xEF\x8A\x87"
#define LV_SYMBOL_TRASH        "\xEF\x8B\xAD"
#define LV_SYMBOL_EDIT         "\xEF\x8C\x84"
#define LV_SYMBOL_REFRESH      "\xEF\x80\xA1"

#ifndef LV_ATTRIBUTE_MEM_ALIGN
#define LV_ATTRIBUTE_MEM_ALIGN
#endif

/* Montserrat fonts referenced by &lv_font_montserrat_N (defined in lv_stub.c) */
#define LV_FONT_DECL(n) extern const lv_font_t lv_font_montserrat_##n;
LV_FONT_DECL(8)  LV_FONT_DECL(10) LV_FONT_DECL(12) LV_FONT_DECL(14)
LV_FONT_DECL(16) LV_FONT_DECL(18) LV_FONT_DECL(20) LV_FONT_DECL(22)
LV_FONT_DECL(24) LV_FONT_DECL(26) LV_FONT_DECL(28) LV_FONT_DECL(30)
LV_FONT_DECL(32) LV_FONT_DECL(34) LV_FONT_DECL(36) LV_FONT_DECL(38)
LV_FONT_DECL(40) LV_FONT_DECL(42) LV_FONT_DECL(44) LV_FONT_DECL(46)
LV_FONT_DECL(48)
#undef LV_FONT_DECL

/* ── Object creators (all take one parent, return an object) ─────── */
#define LV_CREATE(name) \
    static inline lv_obj_t * name(lv_obj_t * parent) { (void)parent; static lv_obj_t o; return &o; }
LV_CREATE(lv_obj_create)
LV_CREATE(lv_label_create)
LV_CREATE(lv_button_create)
LV_CREATE(lv_image_create)
LV_CREATE(lv_slider_create)
LV_CREATE(lv_switch_create)
LV_CREATE(lv_checkbox_create)
LV_CREATE(lv_bar_create)
LV_CREATE(lv_arc_create)
LV_CREATE(lv_textarea_create)
LV_CREATE(lv_dropdown_create)
LV_CREATE(lv_roller_create)
LV_CREATE(lv_spinner_create)
LV_CREATE(lv_led_create)
LV_CREATE(lv_chart_create)
LV_CREATE(lv_table_create)
LV_CREATE(lv_tabview_create)
LV_CREATE(lv_list_create)
LV_CREATE(lv_buttonmatrix_create)
LV_CREATE(lv_spinbox_create)
LV_CREATE(lv_scale_create)
LV_CREATE(lv_calendar_create)
LV_CREATE(lv_keyboard_create)
LV_CREATE(lv_calendar_header_arrow_create)
#undef LV_CREATE

/* ── Style setters: (obj, value, selector) ──────────────────────── */
#define LV_STYLE_SET(name, T) \
    static inline void name(lv_obj_t * o, T v, int sel) { (void)o; (void)v; (void)sel; }
LV_STYLE_SET(lv_obj_set_style_bg_color, lv_color_t)
LV_STYLE_SET(lv_obj_set_style_bg_opa, lv_opa_t)
LV_STYLE_SET(lv_obj_set_style_bg_grad_color, lv_color_t)
LV_STYLE_SET(lv_obj_set_style_bg_grad_dir, int)
LV_STYLE_SET(lv_obj_set_style_radius, int32_t)
LV_STYLE_SET(lv_obj_set_style_border_width, int32_t)
LV_STYLE_SET(lv_obj_set_style_border_color, lv_color_t)
LV_STYLE_SET(lv_obj_set_style_pad_all, int32_t)
LV_STYLE_SET(lv_obj_set_style_pad_top, int32_t)
LV_STYLE_SET(lv_obj_set_style_pad_right, int32_t)
LV_STYLE_SET(lv_obj_set_style_pad_bottom, int32_t)
LV_STYLE_SET(lv_obj_set_style_pad_left, int32_t)
LV_STYLE_SET(lv_obj_set_style_pad_gap, int32_t)
LV_STYLE_SET(lv_obj_set_style_shadow_width, int32_t)
LV_STYLE_SET(lv_obj_set_style_shadow_color, lv_color_t)
LV_STYLE_SET(lv_obj_set_style_shadow_offset_y, int32_t)
LV_STYLE_SET(lv_obj_set_style_shadow_opa, lv_opa_t)
LV_STYLE_SET(lv_obj_set_style_text_color, lv_color_t)
LV_STYLE_SET(lv_obj_set_style_text_font, const lv_font_t *)
LV_STYLE_SET(lv_obj_set_style_text_align, int)
LV_STYLE_SET(lv_obj_set_style_text_letter_space, int32_t)
LV_STYLE_SET(lv_obj_set_style_text_line_space, int32_t)
LV_STYLE_SET(lv_obj_set_style_clip_corner, bool)
LV_STYLE_SET(lv_obj_set_style_arc_color, lv_color_t)
LV_STYLE_SET(lv_obj_set_style_opa, lv_opa_t)
LV_STYLE_SET(lv_obj_set_style_transform_scale, int32_t)
#undef LV_STYLE_SET

/* ── Geometry / layout ──────────────────────────────────────────── */
static inline int32_t lv_pct(int32_t x) { return x; }
static inline void lv_obj_set_size(lv_obj_t * o, int32_t w, int32_t h) { (void)o; (void)w; (void)h; }
static inline void lv_obj_align(lv_obj_t * o, int a, int32_t x, int32_t y) { (void)o; (void)a; (void)x; (void)y; }
static inline void lv_obj_set_pos(lv_obj_t * o, int32_t x, int32_t y) { (void)o; (void)x; (void)y; }
static inline void lv_obj_center(lv_obj_t * o) { (void)o; }
static inline void lv_obj_set_x(lv_obj_t * o, int32_t x) { (void)o; (void)x; }
static inline void lv_obj_set_y(lv_obj_t * o, int32_t y) { (void)o; (void)y; }
static inline void lv_obj_set_flex_flow(lv_obj_t * o, int flow) { (void)o; (void)flow; }
static inline void lv_obj_set_flex_align(lv_obj_t * o, int m, int c, int t) { (void)o; (void)m; (void)c; (void)t; }
static inline void lv_obj_remove_flag(lv_obj_t * o, int f) { (void)o; (void)f; }
static inline void lv_obj_add_state(lv_obj_t * o, int s) { (void)o; (void)s; }
static inline void lv_obj_add_event_cb(lv_obj_t * o, lv_event_cb_t cb, int code, void * ud) { (void)o; (void)cb; (void)code; (void)ud; }

/* ── Colors ─────────────────────────────────────────────────────── */
static inline lv_color_t lv_color_hex(uint32_t c) { lv_color_t r; r.red = (c >> 16) & 0xFF; r.green = (c >> 8) & 0xFF; r.blue = c & 0xFF; return r; }
static inline lv_color_t lv_palette_main(int p) { (void)p; lv_color_t r = {0, 0, 0}; return r; }

/* ── Screen loading ─────────────────────────────────────────────── */
static inline void lv_screen_load(lv_obj_t * o) { (void)o; }

/* ── Widget setters ─────────────────────────────────────────────── */
static inline void lv_label_set_text(lv_obj_t * o, const char * t) { (void)o; (void)t; }
static inline void lv_checkbox_set_text(lv_obj_t * o, const char * t) { (void)o; (void)t; }
static inline void lv_slider_set_range(lv_obj_t * o, int32_t a, int32_t b) { (void)o; (void)a; (void)b; }
static inline void lv_slider_set_value(lv_obj_t * o, int32_t v, int anim) { (void)o; (void)v; (void)anim; }
static inline void lv_bar_set_range(lv_obj_t * o, int32_t a, int32_t b) { (void)o; (void)a; (void)b; }
static inline void lv_bar_set_value(lv_obj_t * o, int32_t v, int anim) { (void)o; (void)v; (void)anim; }
static inline void lv_arc_set_range(lv_obj_t * o, int32_t a, int32_t b) { (void)o; (void)a; (void)b; }
static inline void lv_arc_set_value(lv_obj_t * o, int32_t v) { (void)o; (void)v; }
static inline void lv_arc_set_bg_angles(lv_obj_t * o, int32_t a, int32_t b) { (void)o; (void)a; (void)b; }
static inline void lv_textarea_set_text(lv_obj_t * o, const char * t) { (void)o; (void)t; }
static inline void lv_textarea_set_placeholder_text(lv_obj_t * o, const char * t) { (void)o; (void)t; }
static inline void lv_dropdown_set_options(lv_obj_t * o, const char * t) { (void)o; (void)t; }
static inline void lv_dropdown_set_selected(lv_obj_t * o, uint32_t i) { (void)o; (void)i; }
static inline void lv_roller_set_options(lv_obj_t * o, const char * t, int mode) { (void)o; (void)t; (void)mode; }
static inline void lv_roller_set_visible_row_count(lv_obj_t * o, uint32_t n) { (void)o; (void)n; }
static inline void lv_roller_set_selected(lv_obj_t * o, uint32_t i, int anim) { (void)o; (void)i; (void)anim; }
static inline void lv_spinner_set_anim_params(lv_obj_t * o, uint32_t t, uint32_t a) { (void)o; (void)t; (void)a; }
static inline void lv_led_set_color(lv_obj_t * o, lv_color_t c) { (void)o; (void)c; }
static inline void lv_led_set_brightness(lv_obj_t * o, uint8_t b) { (void)o; (void)b; }
static inline void lv_led_on(lv_obj_t * o) { (void)o; }
static inline void lv_led_off(lv_obj_t * o) { (void)o; }
static inline void lv_image_set_src(lv_obj_t * o, const void * src) { (void)o; (void)src; }

static inline void lv_chart_set_type(lv_obj_t * o, int type) { (void)o; (void)type; }
static inline void lv_chart_set_point_count(lv_obj_t * o, uint32_t n) { (void)o; (void)n; }
static inline void lv_chart_set_range(lv_obj_t * o, int axis, int32_t a, int32_t b) { (void)o; (void)axis; (void)a; (void)b; }
static inline lv_chart_series_t * lv_chart_add_series(lv_obj_t * o, lv_color_t c, int axis) { (void)o; (void)c; (void)axis; static lv_chart_series_t s; return &s; }
static inline void lv_chart_set_next_value(lv_obj_t * o, lv_chart_series_t * s, int32_t v) { (void)o; (void)s; (void)v; }

static inline void lv_table_set_column_count(lv_obj_t * o, uint32_t n) { (void)o; (void)n; }
static inline void lv_table_set_row_count(lv_obj_t * o, uint32_t n) { (void)o; (void)n; }
static inline void lv_table_set_cell_value(lv_obj_t * o, uint32_t r, uint32_t c, const char * t) { (void)o; (void)r; (void)c; (void)t; }

static inline void lv_tabview_set_tab_bar_position(lv_obj_t * o, int d) { (void)o; (void)d; }
static inline void lv_tabview_set_tab_bar_size(lv_obj_t * o, int32_t s) { (void)o; (void)s; }
static inline lv_obj_t * lv_tabview_add_tab(lv_obj_t * o, const char * t) { (void)o; (void)t; static lv_obj_t x; return &x; }

static inline void lv_list_add_text(lv_obj_t * o, const char * t) { (void)o; (void)t; }
static inline lv_obj_t * lv_list_add_button(lv_obj_t * o, const void * icon, const char * t) { (void)o; (void)icon; (void)t; static lv_obj_t x; return &x; }

static inline void lv_buttonmatrix_set_map(lv_obj_t * o, const char * const map[]) { (void)o; (void)map; }

static inline void lv_spinbox_set_range(lv_obj_t * o, int32_t a, int32_t b) { (void)o; (void)a; (void)b; }
static inline void lv_spinbox_set_digit_format(lv_obj_t * o, uint32_t d, uint32_t s) { (void)o; (void)d; (void)s; }
static inline void lv_spinbox_set_value(lv_obj_t * o, int32_t v) { (void)o; (void)v; }

static inline void lv_scale_set_mode(lv_obj_t * o, int m) { (void)o; (void)m; }
static inline void lv_scale_set_range(lv_obj_t * o, int32_t a, int32_t b) { (void)o; (void)a; (void)b; }
static inline void lv_scale_set_total_tick_count(lv_obj_t * o, uint32_t n) { (void)o; (void)n; }
static inline void lv_scale_set_major_tick_every(lv_obj_t * o, uint32_t n) { (void)o; (void)n; }
static inline void lv_scale_set_label_show(lv_obj_t * o, bool show) { (void)o; (void)show; }
static inline void lv_scale_set_angle_range(lv_obj_t * o, uint32_t a) { (void)o; (void)a; }

static inline void lv_calendar_set_today_date(lv_obj_t * o, uint32_t y, uint32_t m, uint32_t d) { (void)o; (void)y; (void)m; (void)d; }
static inline void lv_calendar_set_showed_date(lv_obj_t * o, uint32_t y, uint32_t m) { (void)o; (void)y; (void)m; }

static inline void lv_keyboard_set_mode(lv_obj_t * o, int m) { (void)o; (void)m; }

/* ── Animations ─────────────────────────────────────────────────── */
static inline void lv_anim_init(lv_anim_t * a) { (void)a; }
static inline void lv_anim_set_var(lv_anim_t * a, void * var) { (void)a; (void)var; }
static inline void lv_anim_set_duration(lv_anim_t * a, uint32_t d) { (void)a; (void)d; }
static inline void lv_anim_set_delay(lv_anim_t * a, uint32_t d) { (void)a; (void)d; }
static inline void lv_anim_set_path_cb(lv_anim_t * a, lv_anim_path_cb_t cb) { (void)a; (void)cb; }
static inline void lv_anim_set_values(lv_anim_t * a, int32_t s, int32_t e) { (void)a; (void)s; (void)e; }
static inline void lv_anim_set_exec_cb(lv_anim_t * a, lv_anim_exec_xcb_t cb) { (void)a; (void)cb; }
static inline void lv_anim_start(lv_anim_t * a) { (void)a; }

static inline int32_t lv_anim_path_linear(const lv_anim_t * a) { (void)a; return 0; }
static inline int32_t lv_anim_path_ease_in(const lv_anim_t * a) { (void)a; return 0; }
static inline int32_t lv_anim_path_ease_out(const lv_anim_t * a) { (void)a; return 0; }
static inline int32_t lv_anim_path_ease_in_out(const lv_anim_t * a) { (void)a; return 0; }
static inline int32_t lv_anim_path_overshoot(const lv_anim_t * a) { (void)a; return 0; }
static inline int32_t lv_anim_path_bounce(const lv_anim_t * a) { (void)a; return 0; }

#endif /* LVGL_STUB_H */
