/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The map, the figures, time and saving, on simulated iPhones. See README.md

const fs = require('fs');
const path = require('path');
const {DEVICES, PICTURES, buildTown, camera, check, checkLayout, finish, mapPoint, near, newCity, open, pause, picture,
       run, settled, text} = require('./common.cjs');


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

  // Lifting the finger at full speed
  await touch.gesture([[300, 300]], [[200, 330]], {steps: 4});
  c = await camera(page);
  await pause(500);
  after = await camera(page);
  check('drag: the map stops where the finger leaves it', after.x === c.x && after.y === c.y);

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
  const isSame = (a, b) => a.x === b.x && a.y === b.y && a.tileSize === b.tileSize;
  await touch.send('touchEnd', []);
  await pause(500);
  check('pinch: lifting both fingers changes nothing', isSame(await camera(page), c));

  // DevTools can't lift just one of the fingers, so make up the events for this
  const lifts = await page.evaluate(() => {
    const map = document.getElementById('map');
    const cam = window.oldCity.camera;
    const send = (type, pointerId, clientX, clientY) => map.dispatchEvent(new PointerEvent(type,
      {pointerId, clientX, clientY, isPrimary: pointerId === 101, pointerType: 'touch', bubbles: true}));
    const now = () => [cam.x, cam.y, cam.tileSize].join();
    send('pointerdown', 101, 150, 300);
    send('pointerdown', 102, 250, 340);
    send('pointermove', 102, 260, 350);
    const before = now();
    send('pointerup', 101, 150, 300);
    const lifted = now();
    send('pointermove', 102, 265, 346);
    const slipped = now();
    send('pointermove', 102, 270, 350);
    const start = cam.x;
    send('pointermove', 102, 300, 350);
    const moved = start - cam.x;
    const last = now();
    send('pointerup', 102, 300, 350);
    return {before, last, lifted, moved, slipped};
  });
  check('pinch: lifting one finger does not move the map', lifts.lifted === lifts.before);
  check('pinch: neither does the other when it slips while lifting', lifts.slipped === lifts.before);
  check('pinch: but it can go on to drag', near(lifts.moved, 30, 0.01), `${lifts.moved}`);
  await pause(500);
  c = await camera(page);
  check('pinch: the map stops where the last finger leaves it', [c.x, c.y, c.tileSize].join() === lifts.last);

  // The limits
  await touch.gesture([[180, 300], [210, 300]], [[10, 300], [380, 300]]);
  await settled(page);
  c = await camera(page);
  check('zoom: stops at 48px', c.tileSize === 48);
  await touch.gesture([[180, 300], [210, 300]], [[10, 300], [380, 300]]);
  check('zoom: spreading the fingers further changes nothing', isSame(await camera(page), c));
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

  // Pinching on, with trembling fingers that also wander off. The map must not even tremble
  const seen = new Set();
  const look = async () => {
    const now = await camera(page);
    seen.add([now.x, now.y, now.tileSize].join());
  };
  await look();
  await touch.send('touchStart', [[60, 200], [330, 420]]);
  for (let i = 0; i <= 20; i++) {
    const tremble = i % 2 * 3;
    await touch.send('touchMove', [[60 + 4 * i + tremble, 200 + 3 * i], [330 - 5 * i - tremble, 420 + 4 * i]]);
    await pause(16);
    await look();
  }
  await touch.send('touchEnd', []);
  await pause(500);
  await look();
  check('zoom: pinching on at the smallest size changes nothing', seen.size === 1, [...seen].join(' | '));

  // Down to the smallest size away from the middle of the map: nothing is left to correct when the fingers leave
  await page.evaluate(() => { const g = window.oldCity.camera; g.tileSize = 20; g.centreOn(100, 85); });
  await touch.send('touchStart', [[40, 150], [350, 520]]);
  let isInRange = true;
  for (let i = 1; i <= 25; i++) {
    await touch.send('touchMove', [[40 + 6 * i, 150 + 7 * i], [350 - 6 * i, 520 - 7 * i]]);
    await pause(16);
    isInRange = isInRange && await page.evaluate(() => window.oldCity.camera.isWithinRange);
  }
  c = await camera(page);
  await touch.send('touchEnd', []);
  await pause(500);
  check('zoom: the map stays within its limits all the way', isInRange && c.tileSize === c.min, `${c.tileSize}`);
  check('zoom: and does not move when the fingers leave', isSame(await camera(page), c));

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

  before = await camera(page);
  await touch.send('touchStart', [[300, 300]]);
  await touch.move([[300, 300]], [[100, 300]]);
  c = await camera(page);
  await touch.send('touchEnd', []);
  await pause(500);
  check('edges: the map stops dead', isSame(c, before) && isSame(await camera(page), before));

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

  // Fast, to see the town grow and pass a new year, with its budget
  const setSpeed = (speed) => page.evaluate((v) => {
    window.oldCity.city.speed = v;
    window.oldCity.city.setPaused(false);
  }, speed);
  await setSpeed(3);
  await page.waitForFunction(() => {
    // Reaching the size of a town is announced in a sheet, for which time stops
    window.oldCity.sheets.sheet.close();
    return window.oldCity.city.date.year >= 1902;
  }, null, {timeout: 180000});
  await page.waitForFunction(() => window.oldCity.city.population > 0, null, {timeout: 180000});
  await setSpeed(2);
  await pause(100);
  await page.evaluate(() => window.oldCity.sheets.sheet.close());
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
  const makeTornado = (move) => page.evaluate((isMoving) => {
    const {city, camera: c} = window.oldCity;
    const manager = city.simulation.spriteManager;
    c.centreOn(20, 50);
    manager.spriteList = [];
    const tornado = manager.makeSprite(6, 20 * 16, 50 * 16);
    tornado.count = 100000;
    tornado.move = () => { if (isMoving) tornado.x += tornado.x < 40 * 16 ? 8 : -20 * 16; };
  }, move);
  await makeTornado(false);
  // How often things happen. A step may be late, never early
  for (const [speed, name, seconds, steps, moves] of [[1, 'slow', 6, 3, 15], [2, 'normal', 3, 10, 30], [3, 'fast', 3, 30, 30]]) {
    await setSpeed(speed);
    await pause(400);
    const seen = await page.evaluate((time) => new Promise((resolve) => {
      const {city, view} = window.oldCity;
      const {animator} = view;
      const manager = city.simulation.spriteManager;
      const count = {steps: 0, moves: 0, frames: 0, refreshes: 0};
      const frameTimes = [];
      const {onStep} = city;
      const {advance} = animator;
      city.onStep = () => { count.steps++; onStep(); };
      animator.advance = (now, isPaused) => {
        const result = advance.call(animator, now, isPaused);
        count.refreshes++;
        if (animator.isStepping) {
          count.frames++;
          frameTimes.push(now);
        }
        return result;
      };
      const start = manager.spriteCycle;
      setTimeout(() => {
        city.onStep = onStep;
        animator.advance = advance;
        count.moves = manager.spriteCycle - start;
        const gaps = frameTimes.slice(1).map((t, i) => t - frameTimes[i]);
        resolve({...count, shortest: Math.min(...gaps), longest: Math.max(...gaps)});
      }, time);
    }), seconds * 1000);
    const perSecond = (n) => (n / seconds).toFixed(1);
    const detail = `${perSecond(seen.steps)} steps, ${perSecond(seen.moves)} moves, ${perSecond(seen.frames)} pictures ` +
      `(${seen.shortest.toFixed(0)} to ${seen.longest.toFixed(0)}ms apart), ${perSecond(seen.refreshes)} refreshes a second`;
    check(`time: ${steps} steps a second when ${name}`, seen.steps >= steps * seconds * 0.85 - 1 && seen.steps <= steps * seconds + 1, detail);
    check(`vehicles: move ${moves} times a second when ${name}`, near(seen.moves, moves * seconds, 3), detail);
    check(`tiles: change 5 times a second when ${name}`, near(seen.frames, 5 * seconds, 1), detail);
  }

  // Between two steps they are shown on the way, except where they jump
  await makeTornado(true);
  await pause(300);
  const places = await page.evaluate(() => new Promise((resolve) => {
    const {city, view} = window.oldCity;
    const {render} = view;
    const list = [];
    view.render = (sprites) => {
      render.call(view, sprites);
      list.push([sprites[0].x, city.sprites[0].x]);
      if (list.length === 200) {
        view.render = render;
        resolve(list);
      }
    };
  }));
  const ways = places.slice(1).map(([x], i) => x - places[i][0]).filter((way) => way > -100);
  check('vehicles: are shown moving evenly', ways.filter((way) => near(way, 4, 0.1)).length > ways.length * 0.9 &&
        Math.max(...ways) < 17, `${ways.slice(0, 12).map((way) => way.toFixed(1)).join(' ')}`);
  check('vehicles: are not shown crossing the map in a jump', ways.length >= 190 && places.every(([x, is]) => x > is - 9),
        `${places.length - 1 - ways.length} jumps`);
  await makeTornado(false);
  await setSpeed(2);
  await pause(100);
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
  await page.locator('#startCityButton').tap();
  check('overwrite: is asked first', await page.locator('#confirmation').isVisible());
  await picture(page, 'start-confirm');
  await pause(500);
  await page.locator('#cancelButton').tap();
  check('overwrite: can be declined', !await page.locator('#confirmation').isVisible() &&
        await page.evaluate(() => localStorage.getItem('oldcityGame') !== null));
  await page.locator('#newCityBack').tap();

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
  await s.page.locator('#startCityButton').tap();
  await pause(500);
  await s.page.locator('#confirmButton').tap();
  await s.page.waitForFunction(() => window.oldCity !== undefined);
  check('overwrite: starts afresh', await text(s.page, 'date') === '1900年1月' && await text(s.page, 'funds') === '$20,000');
  await finish(s, 'overwriting');

  return storageState;
}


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

  // When the whole map is in view, a reduced copy of it is shown. It must look the same as reducing the map itself
  const difference = await page.evaluate(() => {
    const {city, camera: c, view} = window.oldCity;
    const pixels = () => {
      const copy = document.createElement('canvas');
      copy.width = view.canvas.width;
      copy.height = view.canvas.height;
      copy.getContext('2d').drawImage(view.canvas, 0, 0);
      return copy.getContext('2d').getImageData(0, 0, copy.width, copy.height).data;
    };
    city.setPaused(true);
    c.tileSize = c.minTileSize;
    c.centreOn(60, 50);
    view.render([]);
    view.lastScaleChange = -Infinity;
    view.render([]);
    const isCopy = view.reduced !== null;
    // Something changes
    city.map.setTile(60, 50, 840, 0);
    city.map.setTile(3, 97, 840, 0);
    view.render([]);
    const copied = pixels();
    view.lastScaleChange = Infinity;
    view.render([]);
    const direct = pixels();
    let largest = 0;
    for (let i = 0; i < direct.length; i++)
      largest = Math.max(largest, Math.abs(direct[i] - copied[i]));
    c.tileSize = 32;
    view.render([]);
    return {isCopy, isDropped: view.reduced === null, largest};
  });
  check('drawing: the reduced copy of the map looks the same', difference.isCopy && difference.isDropped &&
        difference.largest === 0, JSON.stringify(difference));

  // Saving takes a few milliseconds, so it waits until the map stands still, for up to 10 seconds. One that is overdue
  // from the movements above would not wait that long, so it gets the time to happen first
  await settled(page);
  await pause(1500);
  await page.evaluate(() => {
    const g = window.oldCity;
    const original = g.city.save.bind(g.city);
    window.saves = [];
    window.saveTimes = [];
    g.city.save = (screen) => {
      window.saves.push(g.gestures.isActive());
      window.saveTimes.push(performance.now());
      original(screen);
    };
  });
  await touch.send('touchStart', [[300, 300]]);
  // The answer may come before the page has dealt with the touch
  const isNoticed = await page.waitForFunction(() => window.oldCity.gestures.isActive(), null, {timeout: 3000})
    .then(() => true, () => false);
  await page.evaluate(() => {
    const g = window.oldCity;
    // One that was due anyway, just before the touch, doesn't count
    window.saves = [];
    window.cancelled = 0;
    addEventListener('pointercancel', () => window.cancelled++, true);
    g.hasUnsavedChanges = true;
    window.due = performance.now();
    g.autoSave.schedule(0);
  });
  const moveUntil = async (isDone) => {
    for (let i = 0; !(await page.evaluate(isDone)); i++)
      await touch.move([i % 2 === 0 ? [300, 300] : [100, 400]], [i % 2 === 0 ? [100, 400] : [300, 300]], 25);
  };
  await moveUntil(() => performance.now() - window.due > 5000);
  const {early, moved} = await page.evaluate(() => ({early: window.saves.length, moved: performance.now() - window.due}));
  await touch.send('touchEnd', []);
  await page.waitForFunction(() => window.saves.length > 0, null, {timeout: 10000});
  const saves = await page.evaluate(() => window.saves);
  check('saving: waits until the map stands still', isNoticed && early === 0 && saves.every((isMoving) => !isMoving),
        `touch noticed: ${isNoticed}, ${early} early in ${(moved / 1000).toFixed(1)}s, then ${saves.join()}, ` +
        `${await page.evaluate(() => window.cancelled)} touches cancelled`);

  // A finger that never leaves the map
  await touch.send('touchStart', [[300, 300]]);
  await page.waitForFunction(() => window.oldCity.gestures.isActive(), null, {timeout: 3000});
  await page.evaluate(() => {
    const g = window.oldCity;
    window.saves = [];
    window.saveTimes = [];
    window.due = performance.now();
    g.hasUnsavedChanges = true;
    g.autoSave.schedule(0);
  });
  await moveUntil(() => window.saves.length > 0 || performance.now() - window.due > 20000);
  const forced = await page.evaluate(() => ({saves: window.saves, delays: window.saveTimes.map((t) => t - window.due)}));
  await touch.send('touchEnd', []);
  check('saving: waits for no longer than 10 seconds', forced.saves.length === 1 && forced.saves[0] &&
        forced.delays[0] >= 9990 && forced.delays[0] < 11500,
        `${forced.delays.map((delay) => (delay / 1000).toFixed(2)).join()}s after it was due, moving: ${forced.saves.join()}`);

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


// A browser that has no room, or is told not to keep anything
async function checkFailedSaves(browser, url, storageState) {
  const full = () => {
    window.isFull = true;
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (window.isFull)
        throw new DOMException('Full', 'QuotaExceededError');
      original.call(this, key, value);
    };
  };
  const blocked = () => Object.defineProperty(window, 'localStorage', {get: () => { throw new DOMException('Blocked', 'SecurityError'); }});

  for (const [name, prepare, state] of [['full', full, undefined], ['blocked', blocked, undefined], ['full, with a city', full, storageState]]) {
    const context = await browser.newContext({viewport: {width: 390, height: 664}, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
                                              storageState: state});
    await context.addInitScript(prepare);
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning')
        problems.push(m.text());
    });
    await page.goto(url + '?debug=1');
    await page.locator('#newCityButton').waitFor();
    check(`storage ${name}: the start screen says so`, (await text(page, 'startMessage')).includes('保存できません'));
    if (state === undefined) {
      await picture(page, `storage-${name}-start`);
      await newCity(page);
    } else {
      await page.locator('#continueButton').tap();
      await page.waitForFunction(() => window.oldCity !== undefined);
      await page.evaluate(() => {
        const g = window.oldCity;
        g.city.setPaused(false);
        g.hasUnsavedChanges = true;
        g.autoSave.schedule(0);
      });
      await pause(300);
    }
    check(`storage ${name}: the game says so`, (await text(page, 'noticeText')).includes('保存できません') &&
          await page.locator('#notice').isVisible());
    await picture(page, `storage-${name}-game`);
    const before = await page.evaluate(() => {
      const g = window.oldCity;
      window.notices = [];
      const original = g.hud.showNotice.bind(g.hud);
      g.hud.showNotice = (...texts) => { window.notices.push(texts[0]); original(...texts); };
      return g.city.simulation._cityTime * 16 + g.city.simulation._phaseCycle;
    });
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => { const g = window.oldCity; g.hasUnsavedChanges = true; g.autoSave.schedule(0); });
      await pause(300);
    }
    const after = await page.evaluate(() => {
      const {simulation} = window.oldCity.city;
      return simulation._cityTime * 16 + simulation._phaseCycle;
    });
    check(`storage ${name}: says so once, and the game goes on`, await page.evaluate(() => window.notices.length) === 0 && after > before);
    await page.locator('#menuButton').tap();
    await pause(500);
    check(`storage ${name}: the menu says so too`, (await text(page, 'sheetBody')).includes('保存できません'));
    if (name === 'full') {
      await picture(page, 'storage-full-menu');
      await page.evaluate(() => { window.isFull = false; });
      await page.locator('#sheetClose').tap();
      await page.evaluate(() => { const g = window.oldCity; g.hasUnsavedChanges = true; g.autoSave.schedule(0); });
      await pause(500);
      await page.locator('#menuButton').tap();
      await pause(500);
      check('storage: saves again once there is room', await page.evaluate(() => localStorage.getItem('oldcityGame') !== null) &&
            !(await text(page, 'sheetBody')).includes('保存できません'));
    }
    check(`storage ${name}: no errors`, problems.length === 0, problems.join('; '));
    await context.close();
  }
}


async function checkOtherPages(browser, url) {
  const context = await browser.newContext({viewport: {width: 390, height: 664}, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
  for (const file of ['about.html', 'name_license.html', 'LICENSE.txt', 'COPYING.txt']) {
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('request', (r) => {
      if (!r.url().startsWith(url))
        problems.push(r.url());
    });
    page.on('response', (r) => {
      if (r.status() >= 400)
        problems.push(`${r.status()} ${r.url()}`);
    });
    await page.goto(url + file);
    check(`${file}: opens`, problems.length === 0, problems.join('; '));
    if (file.endsWith('.html')) {
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      check(`${file}: is as wide as the screen`, width === 390, `${width}px`);
      await picture(page, file.replace('.html', ''));
    }
    await page.close();
  }

  // There and back. The first tab has the start screen
  const page = await context.newPage();
  await page.goto(url);
  const opened = context.waitForEvent('page');
  await page.locator('#aboutLink').tap();
  const about = await opened;
  await about.waitForLoadState();
  await about.locator('a[href="name_license.html"]').first().tap();
  await about.waitForURL('**/name_license.html');
  await about.locator('.back').tap();
  await about.waitForURL('**/about.html');
  await about.locator('.back').tap();
  await about.waitForURL('**/index.html');
  await about.locator('#newCityButton').waitFor();
  check('about: leads to the licence and back to the game', true);
  await about.close();

  // Straight back, which closes the tab if the browser allows it
  const openedAgain = context.waitForEvent('page');
  await page.locator('#aboutLink').tap();
  const again = await openedAgain;
  await again.waitForLoadState();
  // The page may close before the answer to the tap has come
  await again.locator('.back').tap().catch(() => undefined);
  await pause(1000);
  check('about: leads straight back', again.isClosed() || again.url().endsWith('/index.html'),
        again.isClosed() ? 'closed' : again.url());

  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    const found = await (await fetch(link.href)).json();
    const icons = found.icons.map((icon) => icon.src)
      .concat([].map.call(document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]'), (e) => e.getAttribute('href')));
    const loaded = await Promise.all(icons.map(async (icon) => (await fetch(icon)).ok));
    return {display: found.display, name: found.name, icons: icons.length, complete: loaded.every((ok) => ok)};
  });
  check('home screen: the manifest and the icons are there', manifest.display === 'standalone' &&
        manifest.name === 'Old City' && manifest.icons === 4 && manifest.complete, JSON.stringify(manifest));
  await context.close();

  const plain = await browser.newContext({javaScriptEnabled: false, viewport: {width: 390, height: 664}});
  const unscripted = await plain.newPage();
  await unscripted.goto(url);
  check('without Javascript: says that it is needed', await unscripted.locator('#noScript').isVisible());
  await picture(unscripted, 'no-script');
  await plain.close();
}


run(async (browser, url) => {
  await checkGestures(browser, url);
  const storageState = await checkTimeAndSaving(browser, url);
  if (PICTURES !== null)
    fs.writeFileSync(path.join(PICTURES, 'storage.json'), JSON.stringify(storageState));
  await checkScreens(browser, url, storageState);
  await checkRotation(browser, url, storageState);
  await checkFailedSaves(browser, url, storageState);
  await measureFrames(browser, url, storageState);
  await checkOtherPages(browser, url);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
