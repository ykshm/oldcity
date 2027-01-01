// Old City, a modified version of micropolisJS. GNU GPL v3 with additional terms, see LICENSE
// Draws the pictures of the tools, cut from the game's tile image, for the mock-ups in this folder
const TILES = {airport: [709, 6], coal: [745, 4], commercial: [531, 3], fire: [761, 3], industrial: [639, 3], nuclear: [811, 4],
  park: [840, 1], police: [770, 3], port: [693, 4], rail: [226, 1], residential: [333, 3], road: [66, 1], stadium: [795, 4],
  wire: [210, 1]};
const sheet = new Image();
function icon(canvas, name, w, h, scale) {
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  if (name === 'bulldozer' || name === 'query') {
    c.fillStyle = name === 'query' ? '#fff' : '#cc7f66'; c.fillRect(0, 0, w, h);
    c.fillStyle = name === 'query' ? '#ff7f00' : '#000';
    c.font = '700 ' + (h >= 48 ? 36 : 24) + 'px Dots'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(name === 'query' ? '?' : '×', w / 2, h / 2 + 1);
    return;
  }
  const [tile, size] = TILES[name];
  const s = scale || 1, full = size * 16 * s;
  // A single tile is repeated until the space is full
  const repeatX = size === 1 ? Math.ceil(w / full) : 1, repeatY = size === 1 && name === 'park' ? Math.ceil(h / full) : 1;
  c.fillStyle = '#cc7f66'; c.fillRect(0, 0, w, h);
  for (let a = 0; a < repeatX; a++) for (let b = 0; b < repeatY; b++) for (let i = 0; i < size * size; i++) {
    const t = tile + i;
    c.drawImage(sheet, t % 32 * 16, Math.floor(t / 32) * 16, 16, 16,
      Math.round((w - full * repeatX) / 2) + a * full + i % size * 16 * s,
      Math.round((h - full * repeatY) / 2) + b * full + Math.floor(i / size) * 16 * s, 16 * s, 16 * s);
  }
}
function demand(e, r, c, i) {
  e.className = 'demand';
  e.innerHTML = '<u><s style="left:3px">住</s><s style="left:20px">商</s><s style="left:37px">工</s></u>';
  [[r, '#00e600', 6], [c, '#6666e6', 23], [i, '#ffff00', 40]].forEach(([v, colour, x]) => {
    const b = document.createElement('em');
    b.style.cssText = `left:${x}px;background:${colour};height:${Math.abs(v)}px;top:${v > 0 ? 13 - v : 25}px`;
    e.appendChild(b);
  });
}
sheet.onload = () => document.fonts.load('700 24px Dots', '?×').then(() => {
  document.querySelectorAll('canvas[data-tool]').forEach((e) =>
    icon(e, e.dataset.tool, +e.dataset.w, +e.dataset.h, +e.dataset.s || 1));
  document.querySelectorAll('[data-demand]').forEach((e) => demand(e, ...e.dataset.demand.split(',').map(Number)));
  document.body.dataset.ready = '1';
});
sheet.src = '../../../images/tiles.png';
