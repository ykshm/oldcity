/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// What the checks have in common. See README.md

const {spawn} = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');
const {chromium} = require('playwright');

const DIST = path.resolve(process.env.DIST || path.join(__dirname, '..', 'dist'));
const PICTURES = process.argv[2] || null;

// Which of the fonts to use. The one made of dots unless told otherwise
const FONT = process.env.FONT || 'pixel';

const DEVICES = {
  iphone14: {width: 390, height: 664, scale: 3},
  iphoneSE: {width: 375, height: 667, scale: 2},
  iphoneSEToolbars: {width: 375, height: 548, scale: 2},
  proMax: {width: 430, height: 740, scale: 3},
  landscape14: {width: 750, height: 342, scale: 3},
  landscapeSE: {width: 667, height: 331, scale: 2},
};

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
  if (!ok)
    failures++;
};
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));


async function serve() {
  const port = await new Promise((resolve) => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
      const chosen = probe.address().port;
      probe.close(() => resolve(chosen));
    });
  });
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', DIST],
                       {stdio: 'ignore'});
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(url);
      return {server, url};
    } catch (e) {
      await pause(100);
    }
  }
  throw new Error('The server did not start');
}


// A finger or two on the screen. Real touches arrive once per screen refresh, hence the pauses
class Touch {
  constructor(cdp) {
    this.cdp = cdp;
  }

  send(type, points) {
    return this.cdp.send('Input.dispatchTouchEvent',
                         {type, touchPoints: points.map(([x, y], id) => ({x, y, id, radiusX: 10, radiusY: 10}))});
  }

  // Moves the fingers from one set of points to another, in steps
  async move(from, to, steps = 10, delay = 16) {
    for (let i = 1; i <= steps; i++) {
      await this.send('touchMove', from.map(([x, y], n) => [x + (to[n][0] - x) * i / steps,
                                                            y + (to[n][1] - y) * i / steps]));
      await pause(delay);
    }
  }

  async gesture(from, to, {steps, delay, rest = 0} = {}) {
    await this.send('touchStart', from);
    await this.move(from, to, steps, delay);
    await pause(rest);
    await this.send('touchEnd', []);
  }
}


const camera = (page) => page.evaluate(() => {
  const c = window.oldCity.camera;
  return {x: c.x, y: c.y, tileSize: c.tileSize, min: c.minTileSize, viewport: c.viewport, centre: c.getCentre()};
});
const settled = (page) => page.waitForFunction(() => !window.oldCity.gestures.isActive());
const mapPoint = (page, x, y) => page.evaluate(([sx, sy]) => window.oldCity.camera.screenToMap(sx, sy), [x, y]);
const text = (page, id) => page.locator('#' + id).innerText();


// Lays out a town and some roads directly on the map. There is enough road for several gifts, and more come as the town
// grows. Their sheets would hold the game up, so all there can be have been given already, unless the check is about them
const buildTown = (page, {areGiftsGiven = true} = {}) => page.evaluate((areGiven) => {
  const map = window.oldCity.city.map;
  if (areGiven) {
    const {gifts} = window.oldCity.city.simulation;
    const numbers = {'mayor-house': 1, 'zoo': 2, 'police-hq': 3, 'fire-hq': 3, 'leisure': 3, 'expo': 1, 'library': 3, 'monument': 1,
                     'clock-tower': 1, 'crab-statue': 1, 'bank': 1, 'large-park': 3, 'windmill': 2, 'station': 2};
    gifts.earned = [].concat(...Object.keys(numbers).map((id) => new Array(numbers[id]).fill(id)));
    gifts.landfill = {left: 0, stages: 3};
  }
  const ROAD = 66, ROAD_WITH_WIRE = 77, RESIDENTIAL = 244, COMMERCIAL = 427, INDUSTRIAL = 616;
  const BURNABLE = 0x2000, BULLDOZABLE = 0x1000, CONDUCTIVE = 0x4000;
  const left = 34, top = 24, columns = 15, bands = 7;

  for (let y = top - 6; y < top + bands * 7 + 2; y++)
    for (let x = left - 6; x < left + columns * 3 + 4; x++)
      map.setTile(x, y, 0, 0);

  for (let band = 0; band < bands; band++) {
    const y = top + band * 7;
    for (let column = 0; column < columns; column++) {
      const x = left + column * 3 + 1;
      const kind = [RESIDENTIAL, COMMERCIAL, RESIDENTIAL, INDUSTRIAL, RESIDENTIAL][(column + band * 2) % 5];
      map.putZone(x, y + 1, kind, 3);
      map.putZone(x, y + 5, kind, 3);
    }
    for (let x = left - 1; x <= left + columns * 3; x++)
      map.setTile(x, y + 3, ROAD, BURNABLE | BULLDOZABLE);
    map.setTile(left, y + 3, ROAD_WITH_WIRE, BURNABLE | BULLDOZABLE | CONDUCTIVE);
  }
  for (let y = top + 3; y <= top + (bands - 1) * 7 + 3; y++)
    for (const x of [left - 1, left + columns * 3])
      if ((y - top) % 7 !== 3)
        map.setTile(x, y, ROAD + 1, BURNABLE | BULLDOZABLE);

  for (let i = 0; i < 6; i++)
    map.putZone(left + i * 4 + 1, top - 3, 750, 4);
}, areGiftsGiven);


// For the page: what is saved of the cities, the one played last first
const defineSavedCities = () => {
  window.savedCities = () => Object.keys(localStorage).filter((key) => key === 'oldcityGame' || key.startsWith('oldcityCity.'))
    .map((key) => ({key, ...JSON.parse(localStorage.getItem(key))}))
    .sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0));
  // The value of a tile, without what else is known about it
  window.savedTile = ({map}, x, y) => {
    const at = (y * 120 + x) * 3;
    return [0, 1, 2].reduce((value, i) =>
      value * 64 + 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.indexOf(map[at + i]), 0) & 0x3ff;
  };
};


async function open(browser, url, device, {storageState, query = '?debug=1', cpu = 1, isEmpty = false, isMobile = true} = {}) {
  const context = await browser.newContext({
    viewport: {width: device.width, height: device.height}, deviceScaleFactor: device.scale,
    hasTouch: true, isMobile, storageState,
  });
  await context.addInitScript(defineSavedCities);
  await context.addInitScript((font) => {
    try {
      const stored = JSON.parse(localStorage.getItem('oldcityPreferences')) || {};
      if (font !== 'pixel')
        localStorage.setItem('oldcityPreferences', JSON.stringify({...stored, font}));
    } catch (e) {} // Some checks take the storage away
  }, FONT);
  const page = await context.newPage();
  const problems = [];
  const outside = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning')
      problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('request', (r) => {
    if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url()))
      outside.push(r.url());
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('favicon.ico'))
      problems.push(`${r.status()} ${r.url()}`);
  });
  const cdp = await context.newCDPSession(page);
  if (cpu > 1)
    await cdp.send('Emulation.setCPUThrottlingRate', {rate: cpu});
  if (!isEmpty) {
    await page.goto(url + query);
    await page.locator('#newCityButton').waitFor();
  }
  return {context, page, cdp, touch: new Touch(cdp), problems, outside};
}

const picture = async (page, name) => {
  if (PICTURES !== null)
    await page.screenshot({path: path.join(PICTURES, name + '.png')});
};

const newCity = async (page) => {
  await page.locator('#newCityButton').tap();
  await page.locator('#startCityButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
};

const finish = async ({context, problems, outside}, name) => {
  // Chromium asks for this by itself
  const relevant = problems.filter((p) => !/favicon/.test(p) && !/404 \(File not found\)/.test(p));
  check(`${name}: no errors or warnings`, relevant.length === 0, relevant.join('; '));
  check(`${name}: nothing outside is contacted`, outside.length === 0, outside.join('; '));
  await context.close();
};


// Everything pressable must be large enough, on screen, and not overlap. Texts must fit
const checkLayout = (page) => page.evaluate(() => {
  const faults = [];
  const boxes = [];
  // What covers the screen, if anything. Only this can be pressed
  const cover = ['confirmationBox', 'sheet', 'newCityScreen', 'startScreen'].map((id) => document.getElementById(id))
    .find((e) => e.getBoundingClientRect().width > 0) || document;
  for (const e of cover.querySelectorAll('button, a, input, [role="button"], [role="slider"]')) {
    const r = e.getBoundingClientRect();
    // What scrolls may be out of sight for now
    const scroller = e.closest('[data-scrollable]');
    if (r.width === 0 || e.id === 'startScreen')
      continue;
    const name = e.id || e.dataset.tool || e.getAttribute('aria-label') || e.textContent;
    if (scroller !== null && scroller.scrollHeight > scroller.clientHeight) {
      if (r.width < 44 || r.height < 44)
        faults.push(`${name} is ${r.width}x${r.height}`);
      const s = scroller.getBoundingClientRect();
      if (r.left < s.left || r.right > s.right + 0.5)
        faults.push(`${name} is cut off`);
      continue;
    }
    if (r.width < 44 || r.height < 44)
      faults.push(`${name} is ${r.width}x${r.height}`);
    if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)
      faults.push(`${name} is off screen`);
    for (const [other, o] of boxes)
      if (r.left < o.right - 0.5 && o.left < r.right - 0.5 && r.top < o.bottom - 0.5 && o.top < r.bottom - 0.5)
        faults.push(`${name} overlaps ${other}`);
    boxes.push([name, r]);
  }
  for (const e of document.querySelectorAll('#app *')) {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || e.children.length > 0 || e.textContent.trim() === '' || e.closest('svg'))
      continue;
    if (parseFloat(getComputedStyle(e).fontSize) < (document.documentElement.dataset.font === 'pixel' ? 12 : 13))
      faults.push(`"${e.textContent}" is too small`);
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')
      faults.push(`"${e.textContent}" does not fit`);
  }
  for (const e of cover === document ? [] : cover.querySelectorAll('#savedMap:not([hidden]), #newCityMap'))
    if (e.getBoundingClientRect().width < 100)
      faults.push(`${e.id} is too small`);
  // Lines made of several texts, and rows of buttons
  for (const e of document.querySelectorAll('.budgetLabel, .summary, .choice, .row, .statistics > div, .problems')) {
    const parts = [].map.call(e.children, (child) => child.getBoundingClientRect()).filter((r) => r.width > 0);
    if (parts.length > 0 && Math.max(...parts.map((r) => r.right)) > e.getBoundingClientRect().right + 0.5)
      faults.push(`"${e.textContent}" is cut off`);
    if (e.matches('.summary') && parts.some((r, i) => i > 0 && r.left < parts[i - 1].right + 3))
      faults.push('the summary is too tight');
  }
  const bar = ['funds', 'date', 'paused', 'demand', 'menuButton'].map((id) => document.getElementById(id))
    .filter((e) => e.getBoundingClientRect().width > 0);
  for (let i = 1; i < bar.length; i++)
    if (bar[i].getBoundingClientRect().left < bar[i - 1].getBoundingClientRect().right)
      faults.push(`${bar[i].id} overlaps ${bar[i - 1].id}`);
  if (document.getElementById('population').getBoundingClientRect().width > 0) {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('population'));
    if (range.getBoundingClientRect().right > document.getElementById('demand').getBoundingClientRect().left)
      faults.push('population overlaps demand');
  }
  if (document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth)
    faults.push('the page scrolls');
  return faults;
});


// Runs the given checks one after another, in one browser
async function run(play) {
  if (PICTURES !== null)
    fs.mkdirSync(PICTURES, {recursive: true});

  const {server, url} = await serve();
  const browser = await chromium.launch({env: {...process.env, LC_ALL: 'C.UTF-8'}}); // For the names of files
  try {
    await play(browser, url);
  } finally {
    await browser.close();
    server.kill();
  }

  console.log(failures === 0 ? 'All checks passed' : `${failures} checks failed`);
  process.exitCode = failures === 0 ? 0 : 1;
}


module.exports = {DEVICES, FONT, PICTURES, buildTown, camera, check, checkLayout, defineSavedCities, finish, mapPoint, near, newCity, open, pause,
                  picture, run, settled, text};
