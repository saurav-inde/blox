import React from 'react';
import type { WidgetType } from '../ir/types';

const ITEMS: { type: WidgetType; icon: string; name: string }[] = [
  { type: 'container', icon: '▭', name: 'Container' },
  { type: 'label', icon: 'T', name: 'Label' },
  { type: 'button', icon: '▢', name: 'Button' },
  { type: 'image', icon: '◍', name: 'Image' },
  { type: 'slider', icon: '⊸', name: 'Slider' },
  { type: 'switch', icon: '⏽', name: 'Switch' },
  { type: 'checkbox', icon: '☑', name: 'Checkbox' },
  { type: 'bar', icon: '▬', name: 'Bar' },
  { type: 'arc', icon: '◠', name: 'Arc' },
  { type: 'textarea', icon: '⌨', name: 'TextArea' },
  { type: 'dropdown', icon: '▾', name: 'Dropdown' },
  { type: 'roller', icon: '☰', name: 'Roller' },
  { type: 'spinner', icon: '◌', name: 'Spinner' },
  { type: 'led', icon: '●', name: 'LED' },
  { type: 'chart', icon: '◫', name: 'Chart' },
  { type: 'table', icon: '▦', name: 'Table' },
  { type: 'tabview', icon: '❏', name: 'TabView' },
  { type: 'list', icon: '▤', name: 'List' },
  { type: 'buttonmatrix', icon: '⊞', name: 'Btn Matrix' },
  { type: 'spinbox', icon: '±', name: 'Spinbox' },
  { type: 'scale', icon: '⊣', name: 'Scale' },
  { type: 'calendar', icon: '▥', name: 'Calendar' },
  { type: 'keyboard', icon: '␣', name: 'Keyboard' },
];

export function Palette() {
  return (
    <div className="panel-section">
      <div className="panel-title">Widgets</div>
      <div className="palette-grid">
        {ITEMS.map((it) => (
          <div
            key={it.type}
            className="palette-item"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('blox/widget', it.type);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            title={`Drag onto the canvas to add ${it.name}`}
          >
            <span className="icon">{it.icon}</span>
            <span className="name">{it.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
