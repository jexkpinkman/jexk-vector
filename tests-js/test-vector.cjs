const fs = require('fs');
const V = require('/tmp/vector-core.cjs');

// synthetic logo: transparent bg, white circle, black ring segment, red square, blue triangle
const w = 400, h = 400;
const rgba = new Uint8ClampedArray(w * h * 4);
function set(x, y, r, g, b) {
  const i = (y * w + x) * 4;
  rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255;
}
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const d = Math.hypot(x - 200, y - 200);
  if (d < 180) set(x, y, 245, 245, 245);            // white disc
  if (d < 180 && d > 150) set(x, y, 20, 20, 25);    // black ring
  if (x > 150 && x < 250 && y > 150 && y < 250) set(x, y, 220, 40, 40); // red square
  if (y > 260 && y < 330 && Math.abs(x - 200) < (330 - y)) set(x, y, 40, 80, 220); // blue triangle
  // jpeg-ish noise
  const i = (y * w + x) * 4;
  if (rgba[i + 3]) for (let c = 0; c < 3; c++) rgba[i + c] += ((x * 7 + y * 13) % 9) - 4;
}

const t0 = Date.now();
const result = V.trace(rgba, w, h, 8);
console.log('trace ms', Date.now() - t0);
console.log('layers', result.layers.map(l => `${l.name} ${l.color} regions=${l.regions}`).join(' | '));
if (result.layers.length < 3 || result.layers.length > 8) throw new Error('layer count off');

const svg = V.masterSvg(result);
fs.writeFileSync('/tmp/vector-test.svg', svg);
if (!svg.includes('<svg') || !svg.includes('fill-rule="evenodd"')) throw new Error('svg bad');

const xml = V.alightMotionXml(result);
fs.writeFileSync('/tmp/vector-test.xml', xml);
if (!xml.includes('<scene') || !xml.includes('<shape')) throw new Error('xml bad');

// layer RGBA sanity
result.layers.forEach(l => {
  const buf = V.layerRgba(result, l);
  let opaque = 0;
  for (let i = 3; i < buf.length; i += 4) if (buf[i] === 255) opaque++;
  console.log(l.name, 'opaque px', opaque);
  if (!opaque) throw new Error('empty layer ' + l.name);
});

// zip with svg/xml/readme + fake png bytes (browser supplies real PNGs)
const enc = new TextEncoder();
const entries = [
  { name: 'vector.svg', data: enc.encode(svg) },
  { name: 'alight-motion-project.xml', data: enc.encode(xml) },
  ...result.layers.map(l => ({ name: l.name + '.svg', data: enc.encode(V.layerSvg(result, l)) })),
  { name: 'README.txt', data: enc.encode('Jexk Vector layers') },
];
const zip = V.zipStore(entries);
fs.writeFileSync('/tmp/vector-test.zip', zip);
console.log('zip bytes', zip.length, 'entries', entries.length);
console.log('OK');
