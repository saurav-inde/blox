/* Link-time definitions for the Blox gcc compile test.
 * Only the Montserrat font objects are referenced by address in generated C;
 * everything else is inline in lvgl.h. */
#include "lvgl.h"

#define LV_FONT_DEF(n) const lv_font_t lv_font_montserrat_##n = {0};
LV_FONT_DEF(8)  LV_FONT_DEF(10) LV_FONT_DEF(12) LV_FONT_DEF(14)
LV_FONT_DEF(16) LV_FONT_DEF(18) LV_FONT_DEF(20) LV_FONT_DEF(22)
LV_FONT_DEF(24) LV_FONT_DEF(26) LV_FONT_DEF(28) LV_FONT_DEF(30)
LV_FONT_DEF(32) LV_FONT_DEF(34) LV_FONT_DEF(36) LV_FONT_DEF(38)
LV_FONT_DEF(40) LV_FONT_DEF(42) LV_FONT_DEF(44) LV_FONT_DEF(46)
LV_FONT_DEF(48)
#undef LV_FONT_DEF
