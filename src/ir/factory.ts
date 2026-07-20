import type {
  AnimIR,
  FlexIR,
  ProjectIR,
  ScreenIR,
  StyleIR,
  WidgetIR,
  WidgetType,
} from './types';

let counter = 0;
export function uid(prefix = 'w'): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}`;
}

export function defaultStyle(overrides: Partial<StyleIR> = {}): StyleIR {
  return {
    bgColor: '#2A2F3A',
    bgOpa: 100,
    radius: 8,
    borderWidth: 0,
    borderColor: '#3E4757',
    padTop: 0,
    padRight: 0,
    padBottom: 0,
    padLeft: 0,
    shadowWidth: 0,
    shadowColor: '#000000',
    shadowOfsY: 4,
    shadowOpa: 30,
    textColor: '#EDEFF3',
    fontSize: 14,
    textAlign: 'left',
    letterSpace: 0,
    lineSpace: 2,
    ...overrides,
  };
}

export function defaultFlex(overrides: Partial<FlexIR> = {}): FlexIR {
  return {
    enabled: false,
    direction: 'row',
    wrap: false,
    main: 'start',
    cross: 'center',
    gap: 8,
    ...overrides,
  };
}

export function defaultAnim(kind: AnimIR['kind'] = 'fade_in'): AnimIR {
  return { id: uid('a'), kind, duration: 400, delay: 0, path: 'ease_out' };
}

interface TypePreset {
  name: string;
  w: number;
  h: number;
  style: Partial<StyleIR>;
  extra: Partial<WidgetIR>;
}

const PRESETS: Record<WidgetType, TypePreset> = {
  container: {
    name: 'Container',
    w: 200,
    h: 120,
    style: { bgColor: '#232834', bgOpa: 100, radius: 12, padTop: 12, padRight: 12, padBottom: 12, padLeft: 12 },
    extra: {},
  },
  label: {
    name: 'Label',
    w: 120,
    h: 22,
    style: { bgOpa: 0, radius: 0, fontSize: 16 },
    extra: { text: 'Label' },
  },
  button: {
    name: 'Button',
    w: 120,
    h: 44,
    style: { bgColor: '#5B8CFF', radius: 10, textColor: '#FFFFFF', fontSize: 14, textAlign: 'center' },
    extra: { text: 'Button' },
  },
  image: {
    name: 'Image',
    w: 48,
    h: 48,
    style: { bgOpa: 0, textColor: '#EDEFF3' },
    extra: { src: 'LV_SYMBOL_IMAGE' },
  },
  slider: {
    name: 'Slider',
    w: 180,
    h: 12,
    style: { bgColor: '#3A4152', radius: 6 },
    extra: { value: 40, min: 0, max: 100 },
  },
  switch: {
    name: 'Switch',
    w: 52,
    h: 28,
    style: { bgColor: '#3A4152', radius: 14 },
    extra: { checked: true },
  },
  checkbox: {
    name: 'Checkbox',
    w: 130,
    h: 24,
    style: { bgOpa: 0, fontSize: 14 },
    extra: { text: 'Checkbox', checked: false },
  },
  bar: {
    name: 'Bar',
    w: 180,
    h: 10,
    style: { bgColor: '#3A4152', radius: 5 },
    extra: { value: 65, min: 0, max: 100 },
  },
  arc: {
    name: 'Arc',
    w: 140,
    h: 140,
    style: { bgOpa: 0, bgColor: '#3A4152' },
    extra: { value: 62, min: 0, max: 100 },
  },
  textarea: {
    name: 'TextArea',
    w: 200,
    h: 64,
    style: { bgColor: '#1B1F29', radius: 8, borderWidth: 1, borderColor: '#3E4757', padTop: 10, padRight: 12, padBottom: 10, padLeft: 12, fontSize: 14 },
    extra: { text: '' },
  },
  dropdown: {
    name: 'Dropdown',
    w: 150,
    h: 36,
    style: { bgColor: '#1B1F29', radius: 8, borderWidth: 1, borderColor: '#3E4757', padTop: 8, padRight: 12, padBottom: 8, padLeft: 12, fontSize: 14 },
    extra: { text: 'Option 1\nOption 2\nOption 3', value: 0, min: 0, max: 32 },
  },
  roller: {
    name: 'Roller',
    w: 120,
    h: 100,
    style: { bgColor: '#1B1F29', radius: 10, fontSize: 14, textAlign: 'center' },
    extra: { text: 'Mon\nTue\nWed\nThu\nFri\nSat\nSun', value: 2, min: 0, max: 32 },
  },
  spinner: {
    name: 'Spinner',
    w: 56,
    h: 56,
    style: { bgOpa: 0, bgColor: '#5B8CFF' },
    extra: {},
  },
  led: {
    name: 'LED',
    w: 24,
    h: 24,
    style: { bgColor: '#33C6A8', bgOpa: 100 },
    extra: { checked: true, value: 220, min: 0, max: 255 },
  },
  chart: {
    name: 'Chart',
    w: 240,
    h: 140,
    style: { bgColor: '#1B2029', radius: 10, borderWidth: 1, borderColor: '#2E3646', padTop: 8, padRight: 8, padBottom: 8, padLeft: 8 },
    extra: { text: '10,40,25,60,45,70,55\n30,20,45,35,55,40,65', min: 0, max: 100, variant: 'line' },
  },
  table: {
    name: 'Table',
    w: 240,
    h: 132,
    style: { bgColor: '#1B2029', radius: 8, borderWidth: 1, borderColor: '#2E3646', fontSize: 13 },
    extra: { text: 'Name|Score\nAlice|92\nBob|75\nCarol|88' },
  },
  tabview: {
    name: 'TabView',
    w: 260,
    h: 168,
    style: { bgColor: '#1B2029', radius: 10, fontSize: 14 },
    extra: { text: 'Home\nStats\nSettings', value: 0, variant: 'top' },
  },
  list: {
    name: 'List',
    w: 190,
    h: 168,
    style: { bgColor: '#1B2029', radius: 10, fontSize: 14 },
    extra: { text: '# Inbox\nPrimary\nSocial\nPromotions', value: 0 },
  },
  buttonmatrix: {
    name: 'ButtonMatrix',
    w: 200,
    h: 150,
    style: { bgColor: '#1B2029', radius: 10, fontSize: 16, textColor: '#EDEFF3' },
    extra: { text: '1 2 3\n4 5 6\n7 8 9\n0' },
  },
  spinbox: {
    name: 'Spinbox',
    w: 120,
    h: 40,
    style: { bgColor: '#1B1F29', radius: 8, borderWidth: 1, borderColor: '#3E4757', fontSize: 16, textAlign: 'center' },
    extra: { value: 25, min: 0, max: 100 },
  },
  scale: {
    name: 'Scale',
    w: 220,
    h: 48,
    style: { bgOpa: 0, textColor: '#8A93A6', fontSize: 12 },
    extra: { min: 0, max: 100, variant: 'horizontal' },
  },
  calendar: {
    name: 'Calendar',
    w: 244,
    h: 224,
    style: { bgColor: '#1B2029', radius: 12, fontSize: 13, textColor: '#EDEFF3' },
    extra: { text: '2024-06-15' },
  },
  keyboard: {
    name: 'Keyboard',
    w: 340,
    h: 150,
    style: { bgColor: '#151922', radius: 8, fontSize: 14, textColor: '#EDEFF3' },
    extra: { variant: 'text_lower' },
  },
};

export function createWidget(type: WidgetType, x = 20, y = 20): WidgetIR {
  const p = PRESETS[type];
  return {
    id: uid(),
    type,
    name: p.name,
    x,
    y,
    w: p.w,
    h: p.h,
    align: 'top_left',
    wUnit: 'px',
    hUnit: 'px',
    hidden: false,
    style: defaultStyle(p.style),
    flex: defaultFlex(),
    anims: [],
    events: [],
    children: [],
    ...p.extra,
  };
}

export function createScreen(
  name = 'Main',
  width = 480,
  height = 320,
  shape: ScreenIR['shape'] = 'rect',
): ScreenIR {
  return { id: uid('scr'), name, width, height, bgColor: '#12151C', shape, children: [] };
}

/** A polished starter screen so the editor never opens onto a void. */
export function sampleProject(): ProjectIR {
  const screen = createScreen('Home', 480, 320);

  const title = createWidget('label', 24, 22);
  title.name = 'Title';
  title.text = 'Living Room';
  title.w = 200;
  title.h = 30;
  title.style.fontSize = 22;
  title.style.textColor = '#FFFFFF';
  title.anims.push({ id: uid('a'), kind: 'slide_in_left', duration: 350, delay: 0, path: 'ease_out' });

  const subtitle = createWidget('label', 24, 52);
  subtitle.name = 'Subtitle';
  subtitle.text = 'Thermostat';
  subtitle.w = 160;
  subtitle.h = 20;
  subtitle.style.fontSize = 14;
  subtitle.style.textColor = '#8A93A6';
  subtitle.anims.push({ id: uid('a'), kind: 'slide_in_left', duration: 350, delay: 60, path: 'ease_out' });

  const arc = createWidget('arc', 40, 92);
  arc.name = 'TempArc';
  arc.w = 176;
  arc.h = 176;
  arc.value = 64;
  arc.style.bgColor = '#2A3040';
  arc.anims.push({ id: uid('a'), kind: 'grow', duration: 500, delay: 120, path: 'overshoot' });

  const tempLabel = createWidget('label', 88, 158);
  tempLabel.name = 'TempValue';
  tempLabel.text = '21.5°';
  tempLabel.w = 84;
  tempLabel.h = 36;
  tempLabel.style.fontSize = 28;
  tempLabel.style.textAlign = 'center';
  tempLabel.style.textColor = '#FFFFFF';

  const card = createWidget('container', 252, 92);
  card.name = 'ControlCard';
  card.w = 204;
  card.h = 176;
  card.style.bgColor = '#1B2029';
  card.style.radius = 16;
  card.style.shadowWidth = 24;
  card.style.shadowOpa = 35;
  card.style.padTop = 16;
  card.style.padRight = 16;
  card.style.padBottom = 16;
  card.style.padLeft = 16;
  card.anims.push({ id: uid('a'), kind: 'slide_in_bottom', duration: 450, delay: 180, path: 'ease_out' });

  const cardTitle = createWidget('label', 0, 0);
  cardTitle.name = 'CardTitle';
  cardTitle.text = 'Comfort';
  cardTitle.w = 100;
  cardTitle.h = 20;
  cardTitle.style.fontSize = 14;
  cardTitle.style.textColor = '#C6CBD6';

  const slider = createWidget('slider', 0, 40);
  slider.name = 'TargetTemp';
  slider.w = 172;
  slider.value = 55;

  const powerRow = createWidget('label', 0, 84);
  powerRow.name = 'EcoLabel';
  powerRow.text = 'Eco mode';
  powerRow.w = 90;
  powerRow.h = 22;
  powerRow.style.fontSize = 13;
  powerRow.style.textColor = '#8A93A6';

  const sw = createWidget('switch', 120, 80);
  sw.name = 'EcoSwitch';
  sw.events.push({ trigger: 'value_changed', callback: 'on_eco_toggled' });

  const btn = createWidget('button', 0, 116);
  btn.name = 'BoostBtn';
  btn.text = 'Boost';
  btn.w = 172;
  btn.h = 40;
  btn.events.push({ trigger: 'clicked', callback: 'on_boost_clicked' });

  card.children.push(cardTitle, slider, powerRow, sw, btn);

  const wifi = createWidget('image', 428, 24);
  wifi.name = 'WifiIcon';
  wifi.src = 'LV_SYMBOL_WIFI';
  wifi.w = 24;
  wifi.h = 24;

  screen.children.push(title, subtitle, arc, tempLabel, card, wifi);

  return { name: 'blox-project', lvgl: '9.x', screens: [screen], assets: [] };
}
