// Blox Figma plugin — serializes the current selection (or page frames)
// into the node JSON that the Blox editor's "Paste JSON" importer accepts.
//
// Install: Figma → Plugins → Development → Import plugin from manifest…

const PICK_PROPS = [
  'id', 'name', 'type', 'visible', 'characters', 'cornerRadius',
  'strokeWeight', 'opacity', 'layoutMode', 'itemSpacing',
  'paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom',
  'primaryAxisAlignItems', 'counterAxisAlignItems',
];

function serializePaint(paint) {
  if (!paint || paint.visible === false) return null;
  if (paint.type === 'SOLID') {
    return {
      type: 'SOLID',
      color: { r: paint.color.r, g: paint.color.g, b: paint.color.b },
      opacity: paint.opacity !== undefined ? paint.opacity : 1,
    };
  }
  if (paint.type.indexOf('GRADIENT') === 0 && paint.gradientStops) {
    return {
      type: paint.type,
      gradientStops: paint.gradientStops.map(function (s) {
        return { color: { r: s.color.r, g: s.color.g, b: s.color.b, a: s.color.a } };
      }),
    };
  }
  return null;
}

function serializeNode(node) {
  const out = {};
  for (const key of PICK_PROPS) {
    try {
      if (node[key] !== undefined && node[key] !== figma.mixed) out[key] = node[key];
    } catch (e) { /* some props throw on some node types */ }
  }

  if (node.absoluteBoundingBox) {
    out.absoluteBoundingBox = {
      x: node.absoluteBoundingBox.x,
      y: node.absoluteBoundingBox.y,
      width: node.absoluteBoundingBox.width,
      height: node.absoluteBoundingBox.height,
    };
  }

  try {
    if (Array.isArray(node.fills)) {
      out.fills = node.fills.map(serializePaint).filter(Boolean);
    }
  } catch (e) {}
  try {
    if (Array.isArray(node.strokes)) {
      out.strokes = node.strokes.map(serializePaint).filter(Boolean);
    }
  } catch (e) {}
  try {
    if (Array.isArray(node.effects)) {
      out.effects = node.effects
        .filter(function (ef) { return ef.type === 'DROP_SHADOW' && ef.visible !== false; })
        .map(function (ef) {
          return {
            type: ef.type,
            radius: ef.radius,
            offset: ef.offset,
            color: ef.color,
          };
        });
    }
  } catch (e) {}

  if (node.type === 'TEXT') {
    out.style = {
      fontSize: node.fontSize !== figma.mixed ? node.fontSize : 14,
      textAlignHorizontal: node.textAlignHorizontal,
      letterSpacing:
        node.letterSpacing !== figma.mixed && node.letterSpacing.unit === 'PIXELS'
          ? node.letterSpacing.value
          : 0,
    };
  }

  if ('children' in node) {
    out.children = node.children.map(serializeNode);
  }
  return out;
}

const selection = figma.currentPage.selection.length
  ? figma.currentPage.selection
  : figma.currentPage.children.filter(function (n) { return n.type === 'FRAME'; });

const payload = JSON.stringify(selection.map(serializeNode), null, 2);

figma.showUI(
  '<style>body{font-family:Inter,sans-serif;background:#16181f;color:#e8eaf0;margin:0;padding:12px}' +
  'textarea{width:100%;height:300px;background:#1e222b;color:#c9d1e3;border:1px solid #333947;border-radius:6px;font-family:monospace;font-size:11px;padding:8px;box-sizing:border-box}' +
  'button{margin-top:8px;background:#5b8cff;color:#fff;border:none;border-radius:6px;padding:8px 14px;font-weight:600;cursor:pointer}' +
  'p{font-size:11px;color:#9aa1b0;margin:0 0 8px}</style>' +
  '<p>Copy this JSON, then use <b>Import Figma → Paste JSON</b> in Blox.</p>' +
  '<textarea id="t" readonly></textarea><br/><button id="c">Copy to clipboard</button>' +
  '<script>' +
  'const t=document.getElementById("t");' +
  'window.onmessage=(e)=>{t.value=e.data.pluginMessage;};' +
  'document.getElementById("c").onclick=()=>{t.select();document.execCommand("copy");};' +
  '</script>',
  { width: 420, height: 420 }
);

figma.ui.postMessage(payload);
