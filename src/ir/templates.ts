/**
 * Starter templates offered on the welcome screen. Each returns a fresh,
 * normalized-clean ProjectIR so the editor opens onto something real —
 * including a round smartwatch face that shows off circular-display support,
 * Blox's headline capability.
 */
import type { ProjectIR, ScreenShape } from './types';
import { createScreen, createWidget, sampleProject, uid } from './factory';

export interface TemplateInfo {
  id: string;
  title: string;
  blurb: string;
  /** target display, for the card preview */
  shape: ScreenShape;
  w: number;
  h: number;
  build: () => ProjectIR;
}

/** An empty rectangular project at a given resolution. */
function blank(name: string, w: number, h: number, shape: ScreenShape): ProjectIR {
  const screen = createScreen('Main', w, h, shape);
  return { name, lvgl: '9.x', screens: [screen], assets: [] };
}

/** Round smartwatch watch-face (466×466) — the circular-display showcase. */
export function smartwatchTemplate(): ProjectIR {
  const screen = createScreen('Watchface', 466, 466, 'circle');
  screen.bgColor = '#05070B';

  const ring = createWidget('arc', 0, 0);
  ring.name = 'StepsRing';
  ring.align = 'center';
  ring.w = 430;
  ring.h = 430;
  ring.min = 0;
  ring.max = 100;
  ring.value = 72;
  ring.style.bgColor = '#161C26';
  ring.anims.push({ id: uid('a'), kind: 'grow', duration: 700, delay: 80, path: 'overshoot' });

  const time = createWidget('label', 0, -18);
  time.name = 'Time';
  time.align = 'center';
  time.text = '10:24';
  time.w = 260;
  time.h = 80;
  time.style.fontSize = 72;
  time.style.textAlign = 'center';
  time.style.textColor = '#FFFFFF';
  time.style.bgOpa = 0;
  time.anims.push({ id: uid('a'), kind: 'fade_in', duration: 400, delay: 220, path: 'ease_out' });

  const date = createWidget('label', 0, 44);
  date.name = 'Date';
  date.align = 'center';
  date.text = 'MON 21 JUL';
  date.w = 240;
  date.h = 24;
  date.style.fontSize = 18;
  date.style.textAlign = 'center';
  date.style.textColor = '#6ED0FF';
  date.style.letterSpace = 2;
  date.style.bgOpa = 0;
  date.anims.push({ id: uid('a'), kind: 'fade_in', duration: 400, delay: 300, path: 'ease_out' });

  const heart = createWidget('image', 0, -96);
  heart.name = 'HeartIcon';
  heart.align = 'center';
  heart.src = 'LV_SYMBOL_CHARGE';
  heart.w = 26;
  heart.h = 26;
  heart.style.textColor = '#FF6B6B';

  const bpm = createWidget('label', 0, -66);
  bpm.name = 'Bpm';
  bpm.align = 'center';
  bpm.text = '68 BPM';
  bpm.w = 120;
  bpm.h = 20;
  bpm.style.fontSize = 15;
  bpm.style.textAlign = 'center';
  bpm.style.textColor = '#8A93A6';
  bpm.style.bgOpa = 0;

  const steps = createWidget('label', 0, 96);
  steps.name = 'Steps';
  steps.align = 'center';
  steps.text = '7,240 steps';
  steps.w = 180;
  steps.h = 20;
  steps.style.fontSize = 15;
  steps.style.textAlign = 'center';
  steps.style.textColor = '#33C6A8';
  steps.style.bgOpa = 0;
  steps.anims.push({ id: uid('a'), kind: 'slide_in_bottom', duration: 420, delay: 360, path: 'ease_out' });

  screen.children.push(ring, heart, bpm, time, date, steps);
  return { name: 'smartwatch-face', lvgl: '9.x', screens: [screen], assets: [] };
}

/** Round instrument gauge (480×480) for automotive / industrial clusters. */
export function roundGaugeTemplate(): ProjectIR {
  const screen = createScreen('Gauge', 480, 480, 'circle');
  screen.bgColor = '#0A0E14';

  const scale = createWidget('scale', 0, 0);
  scale.name = 'Dial';
  scale.align = 'center';
  scale.w = 440;
  scale.h = 440;
  scale.variant = 'round';
  scale.min = 0;
  scale.max = 160;
  scale.style.textColor = '#9AA6BB';
  scale.style.fontSize = 16;
  scale.style.bgOpa = 0;

  const value = createWidget('label', 0, -6);
  value.name = 'Speed';
  value.align = 'center';
  value.text = '84';
  value.w = 200;
  value.h = 90;
  value.style.fontSize = 80;
  value.style.textAlign = 'center';
  value.style.textColor = '#FFFFFF';
  value.style.bgOpa = 0;
  value.anims.push({ id: uid('a'), kind: 'fade_in', duration: 500, delay: 150, path: 'ease_out' });

  const unit = createWidget('label', 0, 62);
  unit.name = 'Unit';
  unit.align = 'center';
  unit.text = 'km/h';
  unit.w = 120;
  unit.h = 24;
  unit.style.fontSize = 18;
  unit.style.textAlign = 'center';
  unit.style.textColor = '#5B8CFF';
  unit.style.letterSpace = 2;
  unit.style.bgOpa = 0;

  screen.children.push(scale, value, unit);
  return { name: 'round-gauge', lvgl: '9.x', screens: [screen], assets: [] };
}

export const TEMPLATES: TemplateInfo[] = [
  {
    id: 'sample',
    title: 'Thermostat demo',
    blurb: 'A styled home-control screen with an arc, card, slider and animations — the guided tour.',
    shape: 'rect',
    w: 480,
    h: 320,
    build: sampleProject,
  },
  {
    id: 'smartwatch',
    title: 'Smartwatch face',
    blurb: '466×466 round display with a steps ring, time and heart-rate — shows off circular screens.',
    shape: 'circle',
    w: 466,
    h: 466,
    build: smartwatchTemplate,
  },
  {
    id: 'gauge',
    title: 'Round gauge',
    blurb: '480×480 instrument cluster dial for automotive & industrial round panels.',
    shape: 'circle',
    w: 480,
    h: 480,
    build: roundGaugeTemplate,
  },
  {
    id: 'blank-hvga',
    title: 'Blank · 480×320',
    blurb: 'Empty HVGA landscape panel — the classic embedded touch display.',
    shape: 'rect',
    w: 480,
    h: 320,
    build: () => blank('blox-project', 480, 320, 'rect'),
  },
  {
    id: 'blank-wvga',
    title: 'Blank · 800×480',
    blurb: 'Empty WVGA panel for larger dashboards and HMIs.',
    shape: 'rect',
    w: 800,
    h: 480,
    build: () => blank('blox-project', 800, 480, 'rect'),
  },
  {
    id: 'blank-round',
    title: 'Blank round · 400×400',
    blurb: 'Empty circular canvas — start a round wearable or dial from scratch.',
    shape: 'circle',
    w: 400,
    h: 400,
    build: () => blank('blox-round', 400, 400, 'circle'),
  },
];
