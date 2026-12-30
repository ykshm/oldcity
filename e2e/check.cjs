/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Plays the built game on simulated iPhones. See README.md

const {spawn} = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');
const {chromium} = require('playwright');

const DIST = path.resolve(process.env.DIST || path.join(__dirname, '..', 'dist'));
const PICTURES = process.argv[2] || null;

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


// Lays out a town and some roads directly on the map: there are no building tools on the new screen yet
const buildTown = (page) => page.evaluate(() => {
  const map = window.oldCity.city.map;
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
});


async function open(browser, url, device, {storageState, query = '?debug=1', cpu = 1} = {}) {
  const context = await browser.newContext({
    viewport: {width: device.width, height: device.height}, deviceScaleFactor: device.scale,
    hasTouch: true, isMobile: true, storageState,
  });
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
  await page.goto(url + query);
  await page.locator('#newCityButton').waitFor();
  return {context, page, cdp, touch: new Touch(cdp), problems, outside};
}

const picture = async (page, name) => {
  if (PICTURES !== null)
    await page.screenshot({path: path.join(PICTURES, name + '.png')});
};

const newCity = async (page) => {
  await page.locator('#newCityButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
};

const finish = async ({context, problems, outside}, name) => {
  // Chromium asks for this by itself
  const relevant = problems.filter((p) => !/favicon/.test(p) && !/404 \(File not found\)/.test(p));
  check(`${name}: no errors or warnings`, relevant.length === 0, relevant.join('; '));
  check(`${name}: nothing outside is contacted`, outside.length === 0, outside.join('; '));
  await context.close();
};


async function checkGestures(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page, touch} = s;
  check('start: no saved city, so only a new one is offered', !await page.locator('#continueButton').isVisible());
  await picture(page, 'start-empty');
  const pagesBefore = await page.evaluate(() => history.length);
  await newCity(page);
  let c = await camera(page);
  check('start: tiles measure 32px', c.tileSize === 32);
  check('start: the page history does not grow', await page.evaluate(() => history.length) === pagesBefore);

  // Dragging
  let before = c;
  await touch.send('touchStart', [[200, 300]]);
  await touch.move([[200, 300]], [[203, 302]], 1);
  c = await camera(page);
  check('drag: the map follows from the first pixel', near(before.x - c.x, 3, 0.01) && near(before.y - c.y, 2, 0.01));
  await touch.move([[203, 302]], [[87, 451]]);
  c = await camera(page);
  check('drag: the map moves as far as the finger', near(before.x - c.x, -113, 0.01) && near(before.y - c.y, 151, 0.01),
        `${before.x - c.x}, ${before.y - c.y}`);
  await pause(150);
  await touch.send('touchEnd', []);
  await settled(page);
  let after = await camera(page);
  check('drag: resting before lifting leaves the map in place', near(after.x, c.x, 0.01) && near(after.y, c.y, 0.01));

  // Flinging
  await touch.gesture([[300, 300]], [[200, 300]], {steps: 6});
  c = await camera(page);
  await pause(100);
  const during = await camera(page);
  await settled(page);
  after = await camera(page);
  check('fling: the map glides on, and stops', during.x > c.x && after.x > during.x && after.x - c.x < 600,
        `${Math.round(after.x - c.x)}px further`);
  check('fling: only in the direction of the finger', near(after.y, c.y, 0.5));

  // Tapping
  await page.evaluate(() => {
    window.taps = [];
    window.oldCity.gestures.onTap = (x, y) => window.taps.push([x, y]);
  });
  before = await camera(page);
  const target = await mapPoint(page, 150, 250);
  await touch.gesture([[150, 250]], [[150, 250]], {steps: 1});
  await touch.gesture([[150, 250]], [[190, 250]], {rest: 100});
  await touch.gesture([[150, 250], [250, 250]], [[150, 250], [250, 250]], {steps: 1});
  await settled(page);
  const taps = await page.evaluate(() => window.taps);
  check('tap: distinguished from drags and pinches', taps.length === 1, `${taps.length} taps`);
  check('tap: reports the right place', near(taps[0][0], target.x, 0.01) && near(taps[0][1], target.y, 0.01));

  // Pinching. The fingers' midpoint moves too
  const from = [[150, 300], [250, 340]];
  const to = [[120, 330], [260, 386]];
  const held = await mapPoint(page, 200, 320);
  await touch.send('touchStart', from);
  await touch.move(from, to);
  const heldAfter = await mapPoint(page, 190, 358);
  c = await camera(page);
  check('pinch: zooms by as much as the fingers spread', near(c.tileSize, 32 * 1.4, 0.01), `${c.tileSize}`);
  check('pinch: the point between the fingers stays there',
        near(held.x, heldAfter.x, 0.01) && near(held.y, heldAfter.y, 0.01));
  await touch.send('touchEnd', []);
  await settled(page);

  // DevTools can't lift just one of the fingers, so make up the events for this
  const [atLift, atEnd] = await page.evaluate(() => {
    const map = document.getElementById('map');
    const cam = window.oldCity.camera;
    const send = (type, pointerId, clientX, clientY) => map.dispatchEvent(new PointerEvent(type,
      {pointerId, clientX, clientY, isPrimary: pointerId === 101, pointerType: 'touch', bubbles: true}));
    send('pointerdown', 101, 150, 300);
    send('pointerdown', 102, 250, 340);
    send('pointermove', 102, 260, 350);
    const before = cam.x;
    send('pointerup', 101, 150, 300);
    const lifted = cam.x;
    send('pointermove', 102, 290, 350);
    const moved = cam.x;
    send('pointerup', 102, 290, 350);
    return [lifted - before, lifted - moved];
  });
  check('pinch: lifting one finger does not move the map', atLift === 0);
  check('pinch: the remaining finger drags', near(atEnd, 30, 0.01), `${atEnd}`);
  c = await camera(page);
  await pause(300);
  after = await camera(page);
  check('pinch: is not followed by a fling', near(after.x, c.x, 0.01));

  // The limits
  await touch.gesture([[180, 300], [210, 300]], [[10, 300], [380, 300]]);
  await settled(page);
  c = await camera(page);
  check('zoom: stops at 48px', c.tileSize === 48);
  await page.waitForTimeout(100);
  await picture(page, 'zoom-largest');

  for (let i = 0; i < 3; i++)
    await touch.gesture([[20, 300], [370, 300]], [[180, 300], [210, 300]]);
  await settled(page);
  c = await camera(page);
  check('zoom: stops when the whole map fits', near(c.tileSize, c.min, 0.001) && near(c.min, 390 / 120, 0.001), `${c.tileSize}`);
  check('zoom: the whole map lies between the bars',
        -c.x >= c.viewport.left - 0.01 && 120 * c.tileSize - c.x <= c.viewport.right + 0.01 &&
        -c.y >= c.viewport.top && 100 * c.tileSize - c.y <= c.viewport.bottom);

  // The edges of the map
  await page.evaluate(() => { const g = window.oldCity.camera; g.tileSize = 32; g.centreOn(60, 50); });
  for (const [name, sx, sy] of [['top left', 1, 1], ['bottom right', -1, -1]]) {
    for (let i = 0; i < 14; i++)
      await touch.gesture([[195 - sx * 150, 320 - sy * 200]], [[195 + sx * 150, 320 + sy * 200]], {steps: 3, delay: 8});
    await settled(page);
    c = await camera(page);
    const pauseButton = await page.locator('#pauseButton').boundingBox();
    const ok = sx > 0 ? -c.x >= c.viewport.left && -c.y >= c.viewport.top :
      120 * 32 - c.x <= c.viewport.right && 100 * 32 - c.y <= pauseButton.y;
    check(`edges: the ${name} corner can be moved clear of the bars`, ok);
    await page.waitForTimeout(100);
    await picture(page, `edge-${name.replace(' ', '-')}`);
  }

  // Beyond the edge, the map resists and springs back
  before = await camera(page);
  await touch.send('touchStart', [[300, 300]]);
  await touch.move([[300, 300]], [[100, 300]]);
  c = await camera(page);
  await touch.send('touchEnd', []);
  await settled(page);
  after = await camera(page);
  check('edges: the map gives way less than the finger moves, and springs back',
        c.x - before.x > 20 && c.x - before.x < 150 && near(after.x, before.x, 0.01), `${Math.round(c.x - before.x)}px`);

  await finish(s, 'gestures');
}


async function checkTimeAndSaving(browser, url) {
  let s = await open(browser, url, DEVICES.iphone14);
  let {page, touch} = s;
  await newCity(page);
  await buildTown(page);

  const date = await text(page, 'date');
  await page.waitForFunction((old) => document.getElementById('date').textContent !== old, date, {timeout: 20000});
  check('time: passes', true, `${date} to ${await text(page, 'date')}`);

  // 48 steps of 50ms, as the original would have taken. Timers are never early, but may be late
  const steps = await page.evaluate(() => new Promise((resolve) => {
    let count = 0;
    const city = window.oldCity.city;
    const original = city.onStep;
    city.onStep = () => { count++; original(); };
    setTimeout(() => { city.onStep = original; resolve(count); }, 3000);
  }));
  check('time: about 20 steps a second', steps >= 45 && steps <= 60, `${steps} in 3 seconds`);

  // Fast, to see the town grow and pass a new year, with its budget
  const setSpeed = (speed) => page.evaluate((v) => {
    window.oldCity.city.speed = v;
    window.oldCity.city.setPaused(false);
  }, speed);
  await page.evaluate(() => { window.oldCity.city.simulation.budget.autoBudget = false; });
  await setSpeed(3);
  await page.waitForFunction(() => window.oldCity.city.date.year >= 1902, null, {timeout: 60000});
  await page.waitForFunction(() => window.oldCity.city.population > 0, null, {timeout: 60000});
  await setSpeed(2);
  await pause(100);
  check('figures: the budget is carried on without asking',
        !await page.evaluate(() => window.oldCity.city.simulation.budget.awaitingValues));
  const figures = await page.evaluate(() => {
    const {funds, population, date: d} = window.oldCity.city;
    return {funds, population, year: d.year};
  });
  const shown = {funds: await text(page, 'funds'), population: await text(page, 'population'), date: await text(page, 'date')};
  check('figures: the bar shows them', shown.funds !== '$20,000' && /[1-9]/.test(shown.population) &&
        shown.date.startsWith(String(figures.year)), Object.values(shown).join(' '));
  check('figures: the demand is shown', await page.evaluate(() =>
        [].some.call(document.querySelectorAll('.bar'), (b) => parseFloat(b.style.height) > 0)));

  // Vehicles, or in this case a tornado
  const moves = await page.evaluate(() => new Promise((resolve) => {
    const {city, camera: c} = window.oldCity;
    const manager = city.simulation.spriteManager;
    c.centreOn(20, 50);
    const tornado = manager.makeSprite(6, 20 * 16, 50 * 16);
    tornado.count = 1000;
    tornado.move = () => undefined;
    const start = manager.spriteCycle;
    setTimeout(() => resolve(manager.spriteCycle - start), 2000);
  }));
  check('vehicles: move 60 times a second', near(moves, 120, 6), `${moves} in 2 seconds`);
  await picture(page, 'sprite');
  await page.evaluate(() => { window.oldCity.city.simulation.spriteManager.spriteList = []; });

  // Pausing
  await page.locator('#pauseButton').tap();
  check('pause: is announced', await page.locator('#paused').isVisible());
  const stopped = () => page.evaluate(() => {
    const {city} = window.oldCity;
    return JSON.stringify([city.simulation._phaseCycle, city.simulation._cityTime, city.simulation.spriteManager.spriteCycle]);
  });
  let first = await stopped();
  await pause(1000);
  check('pause: time and vehicles stand still', await stopped() === first);
  await page.locator('#pauseButton').tap();
  await pause(500);
  check('pause: ends', await stopped() !== first && !await page.locator('#paused').isVisible());

  // Hiding the page
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'});
    localStorage.clear();
    document.dispatchEvent(new Event('visibilitychange'));
  });
  first = await stopped();
  await pause(700);
  check('hidden: the city is saved', await page.evaluate(() => localStorage.getItem('oldcityGame') !== null));
  check('hidden: time and vehicles stand still', await stopped() === first);
  await page.evaluate(() => {
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await pause(500);
  check('hidden: carries on when shown', await stopped() !== first);

  // Leaving and coming back
  await touch.gesture([[100, 300], [300, 300]], [[120, 280], [270, 330]]);
  await touch.gesture([[300, 300]], [[180, 200]]);
  await settled(page);
  await page.locator('#pauseButton').tap();
  const state = () => page.evaluate(() => {
    const {city, camera: c} = window.oldCity;
    const tiles = city.map.getTileValuesForPainting(0, 0, 120, 100, []);
    return {name: city.name, funds: city.funds, population: city.population, date: city.date, tiles,
            centre: c.getCentre(), tileSize: c.tileSize};
  });
  const left = await state();
  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').waitFor();
  const summary = (await text(page, 'continueSummary')).replace(/\s+/g, ' ');
  check('resume: the button describes the city', summary.includes(`${left.date.year}年${left.date.month + 1}月`) &&
        summary.replace(/,/g, '').includes(`人口 ${left.population}`) &&
        summary.replace(/,/g, '').includes(`$${left.funds}`), summary);
  await picture(page, 'start-saved');

  await page.locator('#newCityButton').tap();
  check('overwrite: is asked first', await page.locator('#confirmation').isVisible());
  await picture(page, 'start-confirm');
  await page.locator('#cancelButton').tap();
  check('overwrite: can be declined', !await page.locator('#confirmation').isVisible() &&
        await page.evaluate(() => localStorage.getItem('oldcityGame') !== null));

  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  const back = await state();
  check('resume: the same city', back.name === left.name && back.funds === left.funds &&
        back.population === left.population && JSON.stringify(back.date) === JSON.stringify(left.date) &&
        left.tiles.filter((t) => (t & 0x3ff) >= 240).length > 500);
  const changed = left.tiles.filter((t, i) => t !== back.tiles[i]).length;
  check('resume: the same map', changed === 0, `${changed} tiles differ`);
  check('resume: the same place', near(back.centre.x, left.centre.x, 0.01) && near(back.centre.y, left.centre.y, 0.01) &&
        near(back.tileSize, left.tileSize, 0.001));
  check('resume: still paused', await page.locator('#paused').isVisible());

  // The simulation's first count after loading may be incomplete. That must not show
  const populations = page.evaluate(() => new Promise((resolve) => {
    const seen = [];
    const timer = setInterval(() => seen.push(document.getElementById('population').textContent), 50);
    setTimeout(() => { clearInterval(timer); resolve(seen); }, 6000);
  }));
  await page.locator('#pauseButton').tap();
  const numbers = (await populations).map((p) => Number(p.replace(/\D/g, '')));
  check('resume: the population does not jump', numbers.every((n) => near(n, left.population, left.population * 0.35)),
        `${left.population}, then ${Math.min(...numbers)} to ${Math.max(...numbers)}`);

  const storageState = await s.context.storageState();
  await finish(s, 'time and saving');

  // Starting over
  s = await open(browser, url, DEVICES.iphone14, {storageState});
  await s.page.locator('#newCityButton').tap();
  await s.page.locator('#overwriteButton').tap();
  await s.page.waitForFunction(() => window.oldCity !== undefined);
  check('overwrite: starts afresh', await text(s.page, 'date') === '1900年1月' && await text(s.page, 'funds') === '$20,000');
  await finish(s, 'overwriting');

  return storageState;
}


// Everything pressable must be large enough, on screen, and not overlap. Texts must fit
const checkLayout = (page) => page.evaluate(() => {
  const faults = [];
  const boxes = [];
  for (const e of document.querySelectorAll('button, a')) {
    const r = e.getBoundingClientRect();
    if (r.width === 0)
      continue;
    const name = e.id || e.dataset.tool;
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
    if (parseFloat(getComputedStyle(e).fontSize) < 13)
      faults.push(`"${e.textContent}" is too small`);
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')
      faults.push(`"${e.textContent}" does not fit`);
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


async function checkScreens(browser, url, storageState) {
  for (const name of Object.keys(DEVICES)) {
    const s = await open(browser, url, DEVICES[name], {storageState});
    const {page, touch} = s;
    let faults = await checkLayout(page);
    check(`${name}: the start screen fits`, faults.length === 0, faults.join('; '));
    await picture(page, `${name}-start`);

    await page.locator('#continueButton').tap();
    await page.waitForFunction(() => window.oldCity !== undefined);
    await page.evaluate(() => { const c = window.oldCity.camera; c.tileSize = 32; c.centreOn(52, 44); });
    await pause(400);
    faults = await checkLayout(page);
    check(`${name}: the game screen fits`, faults.length === 0, faults.join('; '));
    await picture(page, `${name}-game`);

    // The longest figures to be expected, paused
    await page.evaluate(() => {
      const {city, hud} = window.oldCity;
      city.setPaused(true);
      Object.defineProperty(city, 'funds', {value: 12345678});
      Object.defineProperty(city, 'population', {value: 1234560});
      Object.defineProperty(city, 'date', {value: {year: 1999, month: 11}});
      city.demand = {residential: 2000, commercial: -1500, industrial: 1500};
      hud.update();
      hud.showNotice('お知らせの表示');
    });
    await pause(300);
    faults = await checkLayout(page);
    check(`${name}: long figures fit`, faults.length === 0, faults.join('; '));
    await picture(page, `${name}-long`);

    const {width, height} = DEVICES[name];
    for (let i = 0; i < 4; i++)
      await touch.gesture([[width * 0.1, height / 2], [width * 0.9, height / 2]],
                          [[width * 0.45, height / 2], [width * 0.55, height / 2]], {steps: 5});
    await settled(page);
    const c = await camera(page);
    check(`${name}: the whole map can be seen`, near(c.tileSize, c.min, 0.001) &&
          120 * c.tileSize <= c.viewport.right - c.viewport.left + 0.01 &&
          100 * c.tileSize <= c.viewport.bottom - c.viewport.top + 0.01);
    await pause(100);
    await picture(page, `${name}-whole`);

    await finish(s, name);
  }
}


async function checkRotation(browser, url, storageState) {
  const s = await open(browser, url, DEVICES.iphone14, {storageState});
  const {page} = s;
  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await page.evaluate(() => { const g = window.oldCity.camera; g.tileSize = 32; g.centreOn(52, 44); });

  for (const [name, width, height] of [['rotated', 750, 342], ['rotated back', 390, 664], ['toolbars hidden', 390, 745]]) {
    await page.setViewportSize({width, height});
    await pause(400);
    const c = await camera(page);
    const canvas = await page.evaluate(() => {
      const e = document.getElementById('map');
      return [e.width, e.height];
    });
    check(`${name}: the same place is in the middle`, near(c.centre.x, 52, 0.01) && near(c.centre.y, 44, 0.01) && c.tileSize === 32);
    check(`${name}: the canvas fills the screen`, canvas[0] === width * 3 && canvas[1] === height * 3);
    await picture(page, name.replace(' ', '-'));
  }
  await finish(s, 'rotation');
}


async function measureFrames(browser, url, storageState) {
  const s = await open(browser, url, DEVICES.iphone14, {storageState, cpu: 4});
  const {page, touch} = s;
  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);

  for (const [name, tileSize] of [['at 32px', 32], ['at 12px', 12], ['with the whole map in view', 1]]) {
    await page.evaluate((size) => {
      const {camera: c} = window.oldCity;
      c.tileSize = c.clampTileSize(size);
      c.centreOn(52, 44);
      window.frames = [];
    }, tileSize);
    await pause(500);
    await page.evaluate(() => { 
      window.times = [];
      window.intervals = [];
      window.oldCity.onFrame = (duration, interval) => { window.times.push(duration); window.intervals.push(interval); };
    });
    for (let i = 0; i < 4; i++) {
      await touch.gesture([[300, 300]], [[100, 400]], {steps: 25});
      await touch.gesture([[100, 400]], [[300, 300]], {steps: 25});
    }
    const times = (await page.evaluate(() => window.times)).sort((a, b) => a - b);
    const intervals = (await page.evaluate(() => window.intervals)).sort((a, b) => a - b);
    const at = (share) => times[Math.floor(share * (times.length - 1))];
    check(`speed: moving the map ${name}, on a processor slowed down 4 times`, at(0.95) < 8,
          `${times.length} frames, median ${at(0.5).toFixed(1)}ms, 95% under ${at(0.95).toFixed(1)}ms, longest ${at(1).toFixed(1)}ms; median interval ${intervals[intervals.length >> 1].toFixed(1)}ms`);
  }

  // Everything else that competes with the frames
  const others = await page.evaluate(() => {
    const {city, camera: c} = window.oldCity;
    const time = (f) => { const start = performance.now(); f(); return performance.now() - start; };
    const steps = [];
    for (let i = 0; i < 160; i++) {
      city.simulation._lastTickTime = -1;
      steps.push(time(() => city.simulation.simTick()));
    }
    return {step: Math.max(...steps), save: time(() => city.save({centreX: 1, centreY: 1, tileSize: c.tileSize}))};
  });
  console.log(`     longest step of the simulation ${others.step.toFixed(1)}ms, saving ${others.save.toFixed(1)}ms (slowed down 4 times)`);
  await finish(s, 'speed');
}


async function checkOtherPages(browser, url) {
  const context = await browser.newContext({viewport: {width: 390, height: 664}, isMobile: true, hasTouch: true});
  for (const file of ['about.html', 'name_license.html', 'classic.html']) {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const response = await page.goto(url + file);
    check(`${file} opens`, response.ok() && errors.length === 0, errors.join('; '));
    await page.close();
  }
  await context.close();
}


(async () => {
  if (PICTURES !== null)
    fs.mkdirSync(PICTURES, {recursive: true});

  const {server, url} = await serve();
  const browser = await chromium.launch();
  try {
    await checkGestures(browser, url);
    const storageState = await checkTimeAndSaving(browser, url);
    if (PICTURES !== null)
      fs.writeFileSync(path.join(PICTURES, 'storage.json'), JSON.stringify(storageState));
    await checkScreens(browser, url, storageState);
    await checkRotation(browser, url, storageState);
    await measureFrames(browser, url, storageState);
    await checkOtherPages(browser, url);
  } finally {
    await browser.close();
    server.kill();
  }

  console.log(failures === 0 ? 'All checks passed' : `${failures} checks failed`);
  process.exitCode = failures === 0 ? 0 : 1;
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
