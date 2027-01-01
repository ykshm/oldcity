/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The screen for computers, with a mouse and keys. See README.md

const {FONT, buildTown, check, finish, near, open, pause, picture, run, text} = require('./common.cjs');

const LAPTOP = {width: 1280, height: 800, scale: 1};
const MONITOR = {width: 1920, height: 1080, scale: 1};
const LEFT = 176; // Where the map begins
const TOP = 44;

// The checks for phones have a browser with touch. This one has a mouse
const openDesktop = (browser, url, device, options = {}) => {
  const withMouse = {newContext: (o) => browser.newContext({...o, hasTouch: false, isMobile: false})};
  return open(withMouse, url, device, {isMobile: false, ...options});
};

const layout = (page) => page.evaluate(() => document.documentElement.dataset.layout);
const state = (page) => page.evaluate(() => {
  const g = window.oldCity, c = g.camera;
  return {x: c.x, y: c.y, size: c.tileSize, width: c.viewport.width, height: c.viewport.height, tool: g.tool, funds: g.city.funds,
          centre: c.getCentre(), inspected: g.marks.inspected, hovered: g.hovered, zoom: document.getElementById('zoomSize').textContent,
          speed: g.city.speedSetting, isPaused: g.city.isPaused, steps: g.zoomSteps.map((s) => s.tileSize)};
});
const tile = (page, x, y) => page.evaluate(([a, b]) => window.oldCity.city.map.getTileValue(a, b), [x, y]);
// The middle of a tile, on the page
const pointAt = (page, x, y) => page.evaluate(([a, b]) => {
  const r = document.getElementById('map').getBoundingClientRect();
  const s = window.oldCity.camera.mapToScreen({left: a + 0.5, top: b + 0.5, right: a + 0.5, bottom: b + 0.5});
  return [r.left + s.left, r.top + s.top];
}, [x, y]);
const moveTo = async (page, x, y, options) => page.mouse.move(...await pointAt(page, x, y), options);
const clickAt = async (page, x, y, options) => page.mouse.click(...await pointAt(page, x, y), options);
const choose = (page, tool) => page.locator(`[data-build="${tool}"]`).click();
const look = async (page, x, y, size = 32) => {
  await page.evaluate(([a, b, s]) => {
    const g = window.oldCity;
    g.camera.tileSize = s;
    g.camera.centreOn(a, b);
    g.needsRender = true;
  }, [x, y, size]);
  await frames(page);
};
const frames = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const isRoad = (value) => value >= 64 && value <= 206;
const closed = (page) => page.evaluate(() => document.getElementById('window').getBoundingClientRect().width === 0);
const closeWindow = async (page) => {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('window').getBoundingClientRect().width === 0);
};
const box2 = (page, id) => page.evaluate((i) => document.getElementById(i).getBoundingClientRect().toJSON(), id);
const isOpen = (page, name, id = 'window') => page.waitForFunction(([n, i]) => {
  const e = document.getElementById(i);
  return e !== null && e.getBoundingClientRect().width > 0 && e.dataset.page === n && !e.classList.contains('isGuarded');
}, [name, id], {timeout: 5000}).then(() => true, () => false);
// On the screen for phones
const isSheetOpen = (page, name) => page.waitForFunction((n) => !document.getElementById('sheetLayer').hidden &&
  document.getElementById('sheet').dataset.page === n && !document.getElementById('sheet').classList.contains('isGuarded'), name,
  {timeout: 5000}).then(() => true, () => false);

const found = async (page, name = 'みどり市') => {
  await page.locator('#newCityButton').click();
  await page.locator('#cityName').fill(name);
  await page.locator('#startCityButton').click();
  await page.waitForFunction(() => window.oldCity !== undefined);
};
// Bare land, with the time standing still
const clear = (page) => page.evaluate(() => {
  const {city} = window.oldCity;
  city.setPaused(true);
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 120; x++)
      city.map.setTile(x, y, 0, 0);
  window.oldCity.hud.update();
  window.oldCity.sheets.openCongratulations = () => undefined;
});

// How far the simulation got. The steps of a month are 1 to 15, then 0
const getTime = (page) => page.evaluate(() => {
  const {_cityTime: month, _phaseCycle: step} = window.oldCity.city.simulation;
  return month * 16 + (step + 15) % 16;
});

// Everything is on the screen, nothing overlaps, and all texts fit
const findFaults = (page) => page.evaluate(() => {
  const faults = [];
  const isShown = (e) => e.getBoundingClientRect().width > 0;
  const parts = ['desktopBar', 'palette', 'mapArea', 'newsBar'].map((id) => document.getElementById(id));
  const groups = [parts, [...document.querySelectorAll('#desktopBar > *')].filter(isShown),
                  [...document.querySelectorAll('.tool')], [...document.querySelectorAll('#newsBar > *')].filter(isShown)];
  for (const group of groups) {
    for (const [i, e] of group.entries()) {
      const r = e.getBoundingClientRect();
      const name = e.id || e.dataset.build || e.textContent;
      if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)
        faults.push(`${name} is off screen`);
      for (const other of group.slice(0, i)) {
        const o = other.getBoundingClientRect();
        if (r.left < o.right - 0.5 && o.left < r.right - 0.5 && r.top < o.bottom - 0.5 && o.top < r.bottom - 0.5)
          faults.push(`${name} overlaps ${other.id || other.dataset.build}`);
      }
      const parent = e.parentElement.getBoundingClientRect();
      if (r.bottom > parent.bottom + 0.5 || r.right > parent.right + 0.5)
        faults.push(`${name} sticks out`);
    }
  }
  for (const e of document.querySelectorAll('#gameScreen *')) {
    if (!isShown(e) || e.children.length > 0 || e.textContent.trim() === '' || e.closest('.window, .picture, .menuList'))
      continue;
    if (parseFloat(getComputedStyle(e).fontSize) < 12)
      faults.push(`"${e.textContent}" is too small`);
    const range = document.createRange();
    range.selectNodeContents(e);
    const box = (e.closest('button, #chosenTool, #whenBox') || e).getBoundingClientRect();
    if (range.getBoundingClientRect().width > box.width + 0.5)
      faults.push(`"${e.textContent}" does not fit`);
  }
  const canvas = document.getElementById('map');
  const r = canvas.getBoundingClientRect();
  if (canvas.width !== Math.round(r.width * devicePixelRatio) || canvas.height !== Math.round(r.height * devicePixelRatio))
    faults.push('the canvas has another size than its place');
  if (r.right < innerWidth || document.documentElement.scrollHeight > innerHeight)
    faults.push('the map does not fill the window');
  return faults;
});


// No text in a window is cut off or overlaps another
const findWindowFaults = (page) => page.evaluate(() => {
  const faults = [];
  for (const frame of document.querySelectorAll('.window')) {
    const f = frame.getBoundingClientRect();
    if (f.width === 0)
      continue;
    const boxes = [];
    for (const e of frame.querySelectorAll('*')) {
      if (e.children.length > 0 || e.textContent.trim() === '' || e.getBoundingClientRect().width === 0)
        continue;
      if (parseFloat(getComputedStyle(e).fontSize) < 12)
        faults.push(`"${e.textContent}" is too small`);
      const range = document.createRange();
      range.selectNodeContents(e);
      const r = range.getBoundingClientRect();
      const b = (e.closest('button') || e.parentElement).getBoundingClientRect();
      if (r.left < f.left + 4 || r.right > f.right - 4 || r.left < b.left - 0.5 || r.right > b.right + 0.5)
        faults.push(`"${e.textContent}" does not fit`);
      if (e.closest('.windowBody') !== null) {
        for (const [text, o] of boxes)
          if (r.left < o.right - 1 && o.left < r.right - 1 && r.top < o.bottom - 4 && o.top < r.bottom - 4)
            faults.push(`"${e.textContent}" overlaps "${text}"`);
        boxes.push([e.textContent, r]);
      }
    }
    const body = frame.querySelector('.windowBody');
    if (body.scrollWidth > body.clientWidth)
      faults.push('the contents are too wide');
  }
  return faults;
});


async function checkChoice(browser, url) {
  for (const [name, device] of [['laptop', LAPTOP], ['monitor', MONITOR]]) {
    const s = await openDesktop(browser, url, device);
    const {page} = s;
    await found(page);
    check(`${name}: gets the screen for computers by itself`, await layout(page) === 'desktop' &&
          await page.locator('#palette').isVisible());
    let faults = await findFaults(page);
    check(`${name}: everything fits`, faults.length === 0, faults.join('; '));
    const {tool, size, isPaused} = await state(page);
    check(`${name}: starts with asking, at twice the size, with the time running`, tool === 'query' && size === 32 && !isPaused);
    await buildTown(page);
    await page.evaluate(() => {
      const g = window.oldCity;
      g.city.simulation.budget.setFunds(1234567890);
      g.city.demand = {residential: 2000, commercial: -1500, industrial: 700};
      g.city.setPaused(true);
      g.hud.update();
      g.needsRender = true;
    });
    faults = await findFaults(page);
    check(`${name}: large figures fit`, faults.length === 0, faults.join('; '));
    await picture(page, `desktop-${name}`);
    await finish(s, name);
  }

  // Nobody with a finger must get there. Chromium stands in for Safari
  for (const [name, device] of [
    ['iPhone', {width: 390, height: 664, scale: 3}],
    ['iPhone on its side', {width: 956, height: 440, scale: 3}],
    ['iPad', {width: 1024, height: 1292, scale: 2}],
    ['iPad on its side', {width: 1366, height: 950, scale: 2}]]) {
    const s = await open(browser, url, device);
    await s.page.locator('#newCityButton').tap();
    await s.page.locator('#startCityButton').tap();
    await s.page.waitForFunction(() => window.oldCity !== undefined);
    check(`${name}: keeps the screen for phones`, await layout(s.page) === 'mobile' && await s.page.locator('#toolbar').isVisible());
    await s.page.locator('#menuButton').tap();
    await isSheetOpen(s.page, 'menu');
    await s.page.locator('#sheet .row', {hasText: '設定'}).tap();
    await isSheetOpen(s.page, 'settings');
    const canChoose = await s.page.locator('[data-choice="layout"] button').last().isEnabled();
    check(`${name}: can choose the other one only if there is room`, canChoose === name.startsWith('iPad'));
    await finish(s, name);
  }
}


async function checkBuilding(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  await look(page, 60, 50);

  await choose(page, 'residential');
  check('tools: the one chosen is marked', await page.locator('[data-build="residential"]').getAttribute('aria-pressed') === 'true' &&
        await text(page, 'chosenName') === '住宅地' && (await text(page, 'chosenNote')).startsWith('$100'));
  await moveTo(page, 50, 45);
  await frames(page);
  check('tools: the price is next to the mouse', await text(page, 'cursorTitle') === '住宅地 $100');

  let funds = (await state(page)).funds;
  await page.mouse.down();
  check('building: happens as the button goes down', await tile(page, 50, 45) === 244 && (await state(page)).funds === funds - 100);
  check('building: the funds follow', await text(page, 'funds') === '$' + (funds - 100).toLocaleString('en-US'));
  await page.mouse.up();
  await clickAt(page, 50, 45);
  check('building: says why it is impossible', (await text(page, 'newsText')).includes('建てられません') &&
        (await state(page)).funds === funds - 100, await text(page, 'newsText'));

  // Roads
  await choose(page, 'road');
  await moveTo(page, 48, 50);
  await page.mouse.down();
  await moveTo(page, 62, 50);
  await picture(page, 'desktop-road');
  await moveTo(page, 62, 55);
  await page.mouse.up();
  const values = await page.evaluate(() => {
    const {map} = window.oldCity.city;
    const line = [];
    for (let x = 48; x <= 62; x++)
      line.push(map.getTileValue(x, 50));
    for (let y = 51; y <= 55; y++)
      line.push(map.getTileValue(62, y));
    return line;
  });
  check('road: has no gaps, however fast the mouse is', values.every(isRoad), values.join());
  await page.keyboard.down('Shift');
  await moveTo(page, 48, 57);
  await page.mouse.down();
  await moveTo(page, 52, 57, {steps: 4});
  await moveTo(page, 58, 60, {steps: 4});
  await page.mouse.up();
  await page.keyboard.up('Shift');
  check('road: stays straight with the Shift key', isRoad(await tile(page, 58, 57)) && !isRoad(await tile(page, 58, 60)) &&
        !isRoad(await tile(page, 56, 58)));

  // Zones and expensive buildings
  await choose(page, 'industrial');
  await moveTo(page, 65, 45);
  await page.mouse.down();
  await moveTo(page, 74, 45, {steps: 5});
  await page.mouse.up();
  check('zones: one after another', (await Promise.all([65, 68, 71, 74].map((x) => tile(page, x, 45)))).every((v) => v === 616));
  await choose(page, 'police');
  funds = (await state(page)).funds;
  await moveTo(page, 50, 41);
  await page.mouse.down();
  await moveTo(page, 62, 41, {steps: 5});
  await page.mouse.up();
  check('expensive buildings: just one', (await state(page)).funds === funds - 500);

  // The bulldozer
  await choose(page, 'bulldozer');
  await clickAt(page, 51, 46);
  check('bulldozer: takes the whole building', await tile(page, 50, 45) === 0 && await tile(page, 49, 44) === 0);
  await moveTo(page, 47, 49);
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await moveTo(page, 60, 58, {steps: 4});
  await frames(page);
  const title = await text(page, 'planTitle');
  check('bulldozer: with the Shift key, it marks an area first', isRoad(await tile(page, 50, 50)) && /撤去 \d+マス \$\d+/.test(title), title);
  await picture(page, 'desktop-area');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  check('bulldozer: and clears it when the button goes up', await tile(page, 50, 50) === 0 && await tile(page, 58, 57) === 0 &&
        isRoad(await tile(page, 62, 52)) && await page.locator('#planLabel').isHidden());
  await moveTo(page, 61, 49);
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await moveTo(page, 63, 56);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  check('bulldozer: Esc gives the area up', isRoad(await tile(page, 62, 52)));

  // Money
  await page.evaluate(() => { window.oldCity.city.simulation.budget.setFunds(45); });
  await choose(page, 'road');
  await moveTo(page, 50, 60);
  await page.mouse.down();
  await moveTo(page, 58, 60, {steps: 3});
  await page.mouse.up();
  check('money: building stops where it runs out', isRoad(await tile(page, 53, 60)) && !isRoad(await tile(page, 54, 60)) &&
        (await state(page)).funds === 5 && (await text(page, 'newsText')).includes('資金が足りない'), await text(page, 'newsText'));
  check('money: tools that cost too much are marked', await page.locator('.tool.tooExpensive').count() === 13, String(await page.locator('.tool.tooExpensive').count()));
  await clickAt(page, 50, 54);
  check('money: too little to begin with', await text(page, 'newsText') === '資金が足りません' && !isRoad(await tile(page, 50, 54)));
  await finish(s, 'building');
}


async function checkMap(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  await look(page, 60, 50);

  // Asking
  await clickAt(page, 55, 48);
  let now = await state(page);
  check('asking: with the left button at first', now.inspected && now.inspected.x === 55 && now.inspected.y === 48 &&
        await text(page, 'inspectedZone') === '空き地');
  await choose(page, 'road');
  await clickAt(page, 58, 52, {button: 'right'});
  now = await state(page);
  check('asking: with the right button and any tool', now.inspected && now.inspected.x === 58 && now.inspected.y === 52 &&
        await tile(page, 58, 52) === 0 && await page.locator('#inspection').isVisible());
  await picture(page, 'desktop-inspection');
  await page.keyboard.press('Escape');
  check('asking: Esc puts the answer away', await page.locator('#inspection').isHidden() && (await state(page)).tool === 'road');
  await page.keyboard.press('Escape');
  check('keys: another Esc puts the tool away', (await state(page)).tool === 'query');
  await choose(page, 'road');

  // Dragging the map
  for (const [name, button] of [['right', 'right'], ['middle', 'middle'], ['space', 'left']]) {
    await look(page, 60, 50);
    const before = await state(page);
    await page.mouse.move(700, 400);
    if (name === 'space')
      await page.keyboard.down('Space');
    await page.mouse.down({button});
    await page.mouse.move(600, 340, {steps: 5});
    const pointer = await page.evaluate(() => getComputedStyle(document.getElementById('map')).cursor);
    await page.mouse.up({button});
    if (name === 'space')
      await page.keyboard.up('Space');
    now = await state(page);
    check(`moving: ${name}`, near(now.x - before.x, 100, 0.01) && near(now.y - before.y, 60, 0.01) && now.inspected === null &&
          now.funds === before.funds && pointer === 'grabbing', `${now.x - before.x}, ${now.y - before.y}, ${pointer}`);
  }

  // Keys
  for (const [key, dx, dy] of [['ArrowRight', 1, 0], ['ArrowUp', 0, -1], ['KeyA', -1, 0], ['KeyS', 0, 1]]) {
    await look(page, 60, 50);
    const before = await state(page);
    await page.keyboard.down(key);
    await pause(250);
    await page.keyboard.up(key);
    now = await state(page);
    const [mx, my] = [now.x - before.x, now.y - before.y];
    await pause(100);
    const after = await state(page);
    check(`keys: ${key} moves the map until it goes up`, Math.sign(mx) === dx && Math.sign(my) === dy &&
          near(after.x, now.x, 20) && near(after.y, now.y, 20), `${mx.toFixed()}, ${my.toFixed()}`);
  }
  await choose(page, 'park');
  await page.keyboard.down('KeyB');
  const held = (await state(page)).tool;
  await page.keyboard.up('KeyB');
  check('keys: B is for the bulldozer as long as it is down', held === 'bulldozer' && (await state(page)).tool === 'park');
  await page.keyboard.press('KeyX');
  const next = (await state(page)).tool;
  await page.keyboard.press('KeyZ');
  check('keys: X and Z go through the tools', next === 'stadium' && (await state(page)).tool === 'park');
  await page.keyboard.press('Space');
  check('keys: the space bar presses no button', (await state(page)).tool === 'park');

  // Building goes on while the map moves below the mouse
  await choose(page, 'road');
  await look(page, 60, 50);
  await moveTo(page, 60, 50);
  await page.mouse.down();
  await page.keyboard.down('KeyD');
  await pause(300);
  await page.keyboard.up('KeyD');
  await page.mouse.up();
  const roads = await page.evaluate(() => [60, 61, 62, 63, 64, 65].map((x) => window.oldCity.city.map.getTileValue(x, 50)));
  check('keys: the map can move while a road is drawn', roads.every(isRoad), roads.join());

  // The wheel
  await choose(page, 'query');
  await look(page, 60, 50);
  await page.mouse.move(900, 300);
  const turn = async (delta) => {
    await page.mouse.wheel(0, delta);
    await pause(120);
  };
  const held2 = (await state(page)).hovered;
  await turn(-100);
  now = await state(page);
  check('wheel: one step larger, around the mouse', now.size === 48 && now.zoom === '3倍' && now.hovered.x === held2.x &&
        now.hovered.y === held2.y, `${now.size}`);
  await turn(-100);
  check('wheel: no further', (await state(page)).size === 48 && await page.locator('#zoomIn').isDisabled());
  await turn(100);
  await turn(100);
  now = await state(page);
  check('wheel: two steps smaller', now.size === 16 && now.zoom === '1倍');
  await turn(100);
  now = await state(page);
  check('wheel: then the whole map', near(now.size, 7.28, 0.01) && now.zoom === '全体' && await page.locator('#zoomOut').isDisabled());
  await frames(page);
  await picture(page, 'desktop-whole');
  await page.locator('#zoomIn').click();
  await page.locator('#zoomIn').click();
  check('zoom buttons: do the same', (await state(page)).size === 32);

  // Speeds
  const speeds = [];
  for (let i = 0; i < 4; i++) {
    await page.locator('#speedButtons button').nth(i).click();
    const {isPaused, speed} = await state(page);
    speeds.push(isPaused ? 0 : speed);
  }
  check('speed: four buttons', speeds.join() === '0,1,2,3' && await page.locator('#paused').isHidden() &&
        await page.locator('#speedButtons button').nth(3).getAttribute('aria-checked') === 'true', speeds.join());
  await finish(s, 'map');
}


async function checkWindows(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await page.evaluate(() => { window.oldCity.sheets.openCongratulations = () => undefined; });
  const box = (id = 'window') => page.evaluate((i) => {
    const r = document.getElementById(i).getBoundingClientRect();
    return {left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width};
  }, id);
  const isInside = async (id) => {
    const {left, top, right, bottom, width} = await box(id);
    return width > 300 && width < 600 && left >= 0 && top >= 0 && right <= 1280 && bottom <= 800;
  };
  const fits = async (name, id) => {
    const faults = await findWindowFaults(page);
    check(`${name}: is in view, and everything in it fits`, await isInside(id) && faults.length === 0, faults.join('; '));
  };

  check('windows: none at first, and no sheet', await page.locator('.window:visible').count() === 0 &&
        await page.locator('#sheetLayer').count() === 0);
  await clickAt(page, 55, 48);
  check('windows: there is a card about a place', await page.locator('#inspection').isVisible());

  // The budget
  await page.locator('#openBudget').click();
  check('budget: opens, and puts the card away', await isOpen(page, 'budget') && await page.locator('#inspection').isHidden());
  await fits('budget');
  const before = await state(page);
  await page.keyboard.press('KeyB');
  await page.keyboard.press('ArrowRight');
  const after = await state(page);
  const time = () => getTime(page);
  const since = await time();
  await pause(400);
  check('budget: the keys leave the map alone, and time stands still', before.x === after.x && after.tool === 'query' &&
        await time() === since);
  const settings = () => page.evaluate(() => window.oldCity.city.getBudget().settings);
  const old = await settings();
  await page.locator('#window .step').nth(1).click();
  const knob = await page.locator('#window .sliderKnob').nth(2).boundingBox();
  await page.mouse.move(knob.x + 6, knob.y + 10);
  await page.mouse.down();
  await page.mouse.move(knob.x - 60, knob.y + 10, {steps: 5});
  await page.mouse.up();
  await picture(page, 'desktop-budget');
  await page.keyboard.press('Escape');
  check('budget: Esc keeps it as it was', await closed(page) && JSON.stringify(await settings()) === JSON.stringify(old));
  await page.locator('#funds').click();
  check('funds: lead to the budget', await isOpen(page, 'budget'));
  await page.locator('#window .step').nth(1).click();
  await page.locator('#window .step').nth(4).click();
  await page.locator('#window .primary').click();
  const {funding, taxRate} = await settings();
  check('budget: deciding changes it', await closed(page) && taxRate === old.taxRate + 1 && funding.police === old.funding.police - 1,
        JSON.stringify([taxRate, funding]));

  // Moving a window
  await page.locator('#openBudget').click();
  await isOpen(page, 'budget');
  const first = await box();
  const drag = async (dx, dy) => {
    const {left, top} = await box();
    await page.mouse.move(left + 100, top + 12);
    await page.mouse.down();
    await page.mouse.move(left + 100 + dx, top + 12 + dy, {steps: 4});
    await page.mouse.up();
  };
  await drag(-120, 60);
  const moved = await box();
  check('moving: a window follows the mouse', near(moved.left, first.left - 120, 1) && near(moved.top, first.top + 60, 1));
  await drag(-1000, -700);
  const corner = await box();
  await drag(1250, 780);
  const other = await box();
  check('moving: it stays on the screen', corner.left === 0 && corner.top === 0 && near(other.right, 1280, 1) && near(other.bottom, 800, 1),
        JSON.stringify([corner, other]));
  await page.setViewportSize({width: 1100, height: 640});
  await pause(200);
  const smaller = await box();
  check('moving: also when the page gets smaller', smaller.right <= 1100 && smaller.bottom <= 640);
  await page.setViewportSize({width: 1280, height: 800});
  await pause(200);
  await page.mouse.click(300, 600);
  check('moving: a press behind it does nothing', await isOpen(page, 'budget'));
  await page.locator('#window .windowClose').click();
  check('moving: the button in the corner closes it', await closed(page));
  await page.locator('#openBudget').click();
  await isOpen(page, 'budget');
  const again = await box();
  check('moving: it comes back where it was', near(again.left, other.left, 1) && near(again.top, other.top, 1));
  await closeWindow(page);

  // The state of the city can stay open
  await page.locator('#demandGauge').click();
  check('status: opens', await isOpen(page, 'status', 'statusWindow'));
  await fits('status', 'statusWindow');
  await picture(page, 'desktop-status');
  await page.evaluate(() => window.oldCity.city.setPaused(false));
  const then = await time();
  await pause(500);
  check('status: time goes on', await time() > then);
  await choose(page, 'road');
  await clear(page);
  await look(page, 60, 50);
  await clickAt(page, 50, 52);
  check('status: the map can be used behind it', isRoad(await tile(page, 50, 52)) && await page.locator('#statusWindow').isVisible());
  await page.evaluate(() => {
    const g = window.oldCity;
    g.city.simulation.evaluation.cityScore = 777;
    g.isStale = true;
  });
  await pause(500);
  check('status: what it shows is up to date', (await text(page, 'statusWindow')).includes('777'));
  await page.locator('#openBudget').click();
  check('status: another window can come in front of it', await isOpen(page, 'budget') && await page.locator('#statusWindow').isVisible());
  await page.keyboard.press('Escape');
  check('status: Esc closes the one in front first', await closed(page) && await page.locator('#statusWindow').isVisible());
  await page.keyboard.press('Escape');
  check('status: then this one', await page.locator('#statusWindow').isHidden() && (await state(page)).tool === 'road');

  // The others
  await page.locator('#openHistory').click();
  check('history: opens', await isOpen(page, 'history'));
  await fits('history');
  await closeWindow(page);
  await page.evaluate(() => window.oldCity.openSettings());
  check('settings: open', await isOpen(page, 'settings'));
  await fits('settings');
  await picture(page, 'desktop-settings');
  await page.locator('[data-setting="grid"]').click();
  check('settings: can be changed', await page.locator('[data-setting="grid"]').getAttribute('aria-checked') === 'false');
  await page.locator('[data-setting="grid"]').click();
  await page.locator('[data-setting="font"] button').nth(FONT === 'pixel' ? 1 : 0).click();
  await pause(300);
  await fits('settings with the other font');
  await page.locator('[data-setting="font"] button').nth(FONT === 'pixel' ? 0 : 1).click();
  await closeWindow(page);
  await finish(s, 'windows');
}


async function checkMenus(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  await look(page, 60, 50);
  const title = (name) => page.locator(`[data-menu="${name}"]`);
  const item = (name) => page.locator(`[data-item="${name}"]`);
  const isListShown = () => page.locator('.menuList').isVisible();
  const focused = () => page.evaluate(() => document.activeElement.dataset.item || document.activeElement.dataset.menu || null);

  // The mouse
  await clickAt(page, 55, 48);
  await title('city').click();
  check('menus: a press opens one, and puts the card away', await item('newCity').isVisible() && await page.locator('#inspection').isHidden() &&
        await title('city').getAttribute('aria-expanded') === 'true');
  for (const name of ['game', 'city', 'settings', 'disasters', 'windows']) {
    await title(name).hover();
    const faults = await page.evaluate(() => {
      const list = document.querySelector('.menuList').getBoundingClientRect();
      return [...document.querySelectorAll('.menuItem, .menuNote')].filter((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        const r = range.getBoundingClientRect();
        return r.left < list.left || r.right > list.right || r.bottom > list.bottom || r.height > 24;
      }).map((e) => e.textContent);
    });
    check(`menus: ${name} opens as the mouse gets there, and fits`, await title(name).getAttribute('aria-expanded') === 'true' &&
          faults.length === 0, faults.join('; '));
    await picture(page, 'desktop-menu-' + name);
  }
  await choose(page, 'road').catch(() => undefined);
  await page.mouse.click(...await pointAt(page, 62, 52));
  check('menus: a press elsewhere only closes it', !await isListShown() && await tile(page, 62, 52) === 0);
  await title('windows').click();
  await title('windows').click();
  check('menus: so does another press of the name', !await isListShown());
  const from = await title('windows').boundingBox();
  await page.mouse.move(from.x + 10, from.y + 10);
  await page.mouse.down();
  await item('history').hover();
  await page.mouse.up();
  check('menus: one pull is enough', !await isListShown() && await isOpen(page, 'history'));
  await closeWindow(page);
  for (const [name, id] of [['budget', 'window'], ['status', 'statusWindow'], ['history', 'window']]) {
    await title('windows').click();
    await item(name).click();
    check(`menus: lead to ${name}`, await isOpen(page, name, id));
    await page.keyboard.press('Escape');
  }

  // The keys
  await page.keyboard.press('F10');
  check('menu keys: F10 opens the first', await isListShown() && await focused() === 'game');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const firstItem = await focused();
  const {x, tool} = await state(page);
  const hadGrid = await page.evaluate(() => JSON.parse(localStorage.getItem('oldcityPreferences') || '{}').hasGrid);
  for (let i = 0; i < 3; i++)
    await page.keyboard.press('ArrowDown');
  const grid = await focused();
  await page.keyboard.press('Space');
  const hasGrid = await page.evaluate(() => JSON.parse(localStorage.getItem('oldcityPreferences') || '{}').hasGrid);
  check('menu keys: reach the settings, and change them', firstItem === 'autoBulldoze' && grid === 'grid' && hadGrid !== false &&
        hasGrid === false && await item('grid').getAttribute('aria-checked') === 'false', `${firstItem}, ${grid}, ${hadGrid}, ${hasGrid}`);
  await page.keyboard.press('Enter');
  await page.keyboard.press('KeyB');
  check('menu keys: none of them get to the map', (await state(page)).x === x && (await state(page)).tool === tool);
  await page.keyboard.press('Escape');
  const isClosed = !await isListShown() && await focused() === 'settings';
  await page.keyboard.press('Escape');
  check('menu keys: Esc closes the menu, then leaves the bar', isClosed && await focused() === null);
  // The browser goes on from where it was, which is in the bar
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  check('menu keys: the bar can be reached with Tab', await focused() === 'settings');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  check('menu keys: Enter opens a window', await isOpen(page, 'budget') && !await isListShown());
  await closeWindow(page);
  await page.keyboard.press('KeyX');
  check('menu keys: after that, the keys are for the map again', (await state(page)).tool !== tool);

  // A disaster asks first. Esc says no
  await choose(page, 'query');
  await title('disasters').click();
  check('disasters: no meltdown without a plant', await item('meltdown').getAttribute('aria-disabled') === 'true');
  await item('meltdown').click({force: true});
  check('disasters: nor does a press do anything', await isListShown() && await page.locator('#confirmation').isHidden());
  await item('tornado').click();
  check('disasters: there is a question', await page.locator('#confirmation').isVisible() &&
        await page.evaluate(() => window.oldCity.city.isHeld !== false));
  await picture(page, 'desktop-question');
  await pause(450);
  await page.keyboard.press('Escape');
  const sprites = () => page.evaluate(() => window.oldCity.city.sprites.length);
  check('disasters: Esc answers no', await page.locator('#confirmation').isHidden() && await sprites() === 0);
  await title('disasters').click();
  await item('tornado').click();
  await pause(450);
  await page.locator('#confirmButton').click();
  await picture(page, 'desktop-disaster');
  check('disasters: happen', (await text(page, 'newsText')).includes('竜巻') && await page.locator('#newsPlace').isVisible(),
        await text(page, 'newsText'));
  const faults = await findFaults(page);
  check('disasters: the news fit', faults.length === 0, faults.join('; '));
  await finish(s, 'menus');
}


async function checkGifts(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  await page.evaluate(() => { window.oldCity.city.setPaused(true); });
  await look(page, 60, 50);
  const button = (name) => page.locator(`[data-build="${name}"]`);
  const give = (earned, landfill) => page.evaluate(([e, l]) => {
    const g = window.oldCity;
    g.city.simulation.gifts.earned = e;
    g.city.simulation.gifts.landfill = {left: l, stages: l > 0 ? 1 : 0};
    g.checkGifts();
  }, [earned, landfill]);

  check('gifts: not in the palette while there are none', await button('gifts').isHidden() && await button('landfill').isHidden());
  await page.locator('[data-menu="settings"]').click();
  await page.locator('[data-item="gifts"]').click();
  await page.keyboard.press('Escape');
  check('gifts: turning them on adds two tools', await button('gifts').isVisible() && await button('landfill').isVisible());
  let faults = await findFaults(page);
  check('gifts: the palette still fits', faults.length === 0, faults.join('; '));
  await button('gifts').click();
  check('gifts: with none to place, the list shows what it takes', await isOpen(page, 'gifts'));
  faults = await findWindowFaults(page);
  check('gifts: the list fits', faults.length === 0, faults.join('; '));
  await closeWindow(page);
  await button('landfill').click();
  check('gifts: so it does for the landfill', await isOpen(page, 'gifts'));
  await closeWindow(page);

  // Just one: no window in between
  await give(['mayor-house'], 0);
  check('gifts: the palette says how many there are', (await button('gifts').innerText()).includes('1つ置ける'));
  await button('gifts').click();
  check('gifts: a single one is marked at once', await page.locator('#giftBar').isVisible() && await closed(page) &&
        await text(page, 'chosenName') === '市長公邸' && await button('gifts').getAttribute('aria-pressed') === 'true' &&
        await button('query').getAttribute('aria-pressed') === 'false');
  await clickAt(page, 55, 46);
  const marked = await page.evaluate(() => ({...window.oldCity.placement.start, tile: window.oldCity.city.map.getTileValue(55, 46)}));
  check('gifts: a click only marks the place', marked.x === 55 && marked.y === 46 && marked.tile === 0);
  await frames(page);
  await picture(page, 'desktop-gift');
  await page.locator('#buildButton').click();
  check('gifts: the button builds', await tile(page, 55, 46) !== 0 && await page.locator('#giftBar').isHidden() &&
        (await button('gifts').innerText()).includes('今は無い') && await text(page, 'chosenName') === '調べる');
  await clickAt(page, 55, 46);
  check('gifts: asking tells what it does', await text(page, 'inspectedZone') === '市長公邸' &&
        (await text(page, 'inspectedNote')).includes('地価'), await text(page, 'inspectedNote'));
  await picture(page, 'desktop-gift-inspection');

  // The amusement park or the casino
  await page.evaluate(() => window.oldCity.city.onGift('leisure'));
  await page.evaluate(() => { window.oldCity.city.simulation.gifts.earned = ['mayor-house', 'leisure', 'leisure']; });
  check('gifts: the news come in a window, with the two to choose from', await isOpen(page, 'gift') &&
        await page.locator('#window .giftChoice').count() === 2);
  faults = await findWindowFaults(page);
  check('gifts: that fits', faults.length === 0, faults.join('; '));
  await picture(page, 'desktop-gift-news');
  await page.locator('#window .windowFooter button').click();
  await page.evaluate(() => window.oldCity.checkGifts());
  check('gifts: later', await closed(page) && (await button('gifts').innerText()).includes('2つ置ける'));
  await button('gifts').click();
  check('gifts: the tool asks which', await isOpen(page, 'giftChooser') && await page.locator('#window .giftChoice').count() === 2);
  faults = await findWindowFaults(page);
  check('gifts: the question fits', faults.length === 0, faults.join('; '));
  await page.locator('#window .windowFooter button').click();
  check('gifts: the list is a step away', await isOpen(page, 'gifts'));
  await picture(page, 'desktop-gifts');
  await closeWindow(page);
  for (const [id, name, x] of [['casino', 'カジノ', 60], ['amusement-park', '遊園地', 66]]) {
    await button('gifts').click();
    await isOpen(page, 'giftChooser');
    await page.locator(`#window [data-choice="${id}"] .giftButton`).click();
    check(`gifts: ${id} is chosen`, await closed(page) && await text(page, 'chosenName') === name);
    await clickAt(page, x, 50);
    await page.locator('#buildButton').click();
  }
  const placed = await page.evaluate(() => window.oldCity.city.getGifts().find(({id}) => id === 'leisure').buildings
    .map(({id, placed: n}) => `${id} ${n}`).join());
  check('gifts: one of each was built', placed === 'amusement-park 1,casino 1', placed);
  await give(['mayor-house', 'leisure', 'leisure', 'library'], 0);
  await button('gifts').click();
  await page.keyboard.press('Escape');
  check('gifts: Esc gives up', await page.locator('#giftBar').isHidden() && (await state(page)).tool === 'query' &&
        (await button('gifts').innerText()).includes('1つ置ける'));

  // The landfill goes on until there is none left
  await page.evaluate(() => {
    const {map} = window.oldCity.city;
    for (let y = 53; y < 60; y++)
      for (let x = 50; x < 62; x++)
        map.setTile(x, y, 2, 0);
    window.oldCity.needsRender = true;
  });
  await give(['mayor-house'], 2);
  check('landfill: the palette says how much there is', (await button('landfill').innerText()).includes('残り 2'));
  await button('landfill').click();
  await clickAt(page, 52, 51);
  check('landfill: not on land', await page.locator('#buildButton').isDisabled() && (await text(page, 'planNote')).includes('水の上'));
  await clickAt(page, 52, 55);
  await page.locator('#buildButton').click();
  check('landfill: fills the water', await tile(page, 52, 55) === 0 && await tile(page, 53, 56) === 0 && await tile(page, 55, 56) === 2);
  await moveTo(page, 57, 56);
  await frames(page);
  check('landfill: stays in hand, and the mouse shows the next place', await text(page, 'chosenName') === '埋立地' &&
        (await text(page, 'chosenNote')).includes('残り 1') && await page.locator('#cursorLabel').isVisible());
  await picture(page, 'desktop-landfill');
  await clickAt(page, 57, 56);
  await page.locator('#buildButton').click();
  check('landfill: until there is none left', await tile(page, 57, 56) === 0 && (await state(page)).tool === 'query' &&
        await page.locator('#giftBar').isHidden() && await text(page, 'chosenName') === '調べる');

  // The smallest window
  await give(['mayor-house', 'library'], 3);
  await page.setViewportSize({width: 960, height: 540});
  await pause(450);
  faults = await findFaults(page);
  const shown = await page.evaluate(() => {
    const list = document.getElementById('paletteTools');
    return {all: list.scrollHeight <= list.clientHeight, badges: [...document.querySelectorAll('.toolBadge')].map((e) => e.innerText).join()};
  });
  check('small: all of the tools are in view, with the numbers', faults.length === 0 && shown.all && shown.badges === '1,3',
        faults.join('; ') + JSON.stringify(shown));
  await picture(page, 'desktop-small');
  for (const open of ['openBudget', 'openSettings', 'openGifts', 'openStatus', 'openHistory']) {
    await page.evaluate((name) => window.oldCity.sheets[name](), open);
    await pause(450);
    faults = await findWindowFaults(page);
    const id = open === 'openStatus' ? 'statusWindow' : 'window';
    const {left, top, right, bottom} = await box2(page, id);
    check(`small: ${open}`, faults.length === 0 && left >= 0 && top >= 0 && right <= 960 && bottom <= 540, faults.join('; '));
    await page.keyboard.press('Escape');
  }
  await finish(s, 'gifts');
}


async function checkArea(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  await look(page, 60, 50, 16);
  await page.evaluate(() => {
    const {map} = window.oldCity.city;
    for (let y = 40; y < 62; y++)
      for (let x = 32; x < 90; x++)
        map.setTile(x, y, 66, 0x3000);
    map.putZone(41, 45, 244, 3);
  });
  await choose(page, 'bulldozer');
  check('area: the palette says how', (await text(page, 'chosenNote')).includes('Shift'));
  await page.keyboard.down('Shift');
  await moveTo(page, 41, 44);
  await page.mouse.down();
  await moveTo(page, 44, 50, {steps: 3});
  await frames(page);
  let label = await text(page, 'planLabel');
  const funds = (await state(page)).funds;
  const price = Number(/\$(\d+)/.exec(label)[1]);
  check('area: shows the cost, the buildings and what comes next', label.includes('建物1つ') && label.includes('離すと撤去') &&
        await page.locator('#cursorLabel').isHidden(), label);
  await page.keyboard.up('Shift');
  await page.mouse.up();
  check('area: costs what it said', (await state(page)).funds === funds - price && await tile(page, 40, 44) === 0 &&
        await tile(page, 44, 50) === 0 && isRoad(await tile(page, 45, 50)) && (await text(page, 'newsText')).includes(`$${price}`),
        await text(page, 'newsText'));
  await page.keyboard.down('Shift');
  await moveTo(page, 46, 40);
  await page.mouse.down();
  await moveTo(page, 90, 65, {steps: 3});
  await frames(page);
  label = await text(page, 'planLabel');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  check('area: no more than 1,000 tiles', label.includes('1,000マスまで') && label.includes('今は 1,170マス') && isRoad(await tile(page, 50, 50)) &&
        (await text(page, 'newsText')).includes('広すぎ'), label);
  await finish(s, 'area');
}


async function checkSwitching(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  await look(page, 40, 30);
  await choose(page, 'residential');
  await clickAt(page, 40, 30);
  await page.locator('#speedButtons button').nth(3).click();
  await pause(1500);
  const facts = async () => ({time: await getTime(page), ...await page.evaluate(() => {
    const g = window.oldCity;
    const {x, y} = g.camera.getCentre();
    return {funds: g.city.funds, zone: g.city.map.getTileValue(40, 30), x, y,
            speed: g.city.speedSetting, isPaused: g.city.isPaused, history: g.notices.history.map(({subject}) => subject).join(),
            name: g.city.name, size: g.camera.tileSize};
  })});
  const isSame = (a, b) => a.funds === b.funds && a.zone === b.zone && near(a.x, b.x, 0.5) && near(a.y, b.y, 0.5) &&
    a.speed === b.speed && a.isPaused === b.isPaused && b.history.endsWith(a.history) && a.name === b.name && a.size === b.size &&
    b.time >= a.time && b.time - a.time < 200;

  await page.evaluate(() => window.oldCity.openSettings());
  await isOpen(page, 'settings');
  let before = await facts();
  await page.locator('[data-choice="layout"] button').nth(1).click();
  await page.waitForFunction(() => document.documentElement.dataset.layout === 'mobile');
  check('switching: to the one for phones, with the settings open in a sheet', await page.locator('#toolbar').count() === 1 &&
        await isSheetOpen(page, 'settings') && await page.locator('.window').count() === 0);
  let after = await facts();
  check('switching: the same city, time, speed and place', isSame(before, after), JSON.stringify([before, after]));
  await page.locator('#sheetClose').click();
  await page.waitForFunction(() => document.getElementById('sheetLayer').hidden);
  await pause(500);
  check('switching: time goes on', (await facts()).time > after.time);
  await picture(page, 'desktop-as-phone');

  await page.locator('#menuButton').click();
  await isSheetOpen(page, 'menu');
  await page.locator('#sheet .row', {hasText: '設定'}).click();
  await isSheetOpen(page, 'settings');
  before = await facts();
  await page.locator('[data-choice="layout"] button').nth(0).click();
  await page.waitForFunction(() => document.documentElement.dataset.layout === 'desktop');
  after = await facts();
  check('switching: and back again, with the settings in a window', isSame(before, after) && await isOpen(page, 'settings') &&
        await page.locator('#sheetLayer').count() === 0, JSON.stringify([before, after]));
  await closeWindow(page);

  // The window
  await page.setViewportSize({width: 800, height: 700});
  await page.waitForFunction(() => document.documentElement.dataset.layout === 'mobile', null, {timeout: 5000});
  check('window: when small, the one for phones takes over', isSame({...after, size: (await facts()).size}, await facts()),
        JSON.stringify([after, await facts()]));
  await page.setViewportSize({width: 980, height: 700});
  await pause(600);
  check('window: a little more isn\'t enough to go back', await layout(page) === 'mobile');
  await page.setViewportSize({width: 1100, height: 700});
  await page.waitForFunction(() => document.documentElement.dataset.layout === 'desktop', null, {timeout: 5000});
  for (const [width, height] of [[1100, 700], [960, 540], [1000, 600], [1279, 667], [1281, 796], [1920, 1080], [2560, 1300], [1280, 800]]) {
    const {centre} = await state(page);
    await page.setViewportSize({width, height});
    await pause(450);
    const now = await state(page);
    const faults = await findFaults(page);
    check(`window: ${width}x${height}`, faults.length === 0 && near(now.centre.x, centre.x, 0.6) && near(now.centre.y, centre.y, 0.6) &&
          now.width === width - LEFT && now.height === height - TOP - 28 && now.steps.includes(now.size) &&
          await layout(page) === 'desktop', faults.join('; '));
  }
  // Not while a window is open
  await page.locator('#openBudget').click();
  await isOpen(page, 'budget');
  await page.setViewportSize({width: 700, height: 700});
  await pause(700);
  const isWaiting = await layout(page) === 'desktop' && await isOpen(page, 'budget');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.documentElement.dataset.layout === 'mobile', null, {timeout: 5000});
  check('window: waits until the one in it is closed', isWaiting);
  await page.setViewportSize({width: 1280, height: 800});
  await page.waitForFunction(() => document.documentElement.dataset.layout === 'desktop', null, {timeout: 5000});

  // Chosen by the player, it stays even if the window is too small
  await page.evaluate(() => window.oldCity.openSettings());
  await isOpen(page, 'settings');
  await page.locator('[data-choice="layout"] button').nth(2).click();
  await closeWindow(page);
  await page.setViewportSize({width: 800, height: 500});
  await pause(700);
  const canScroll = await page.evaluate(() => {
    const app = document.getElementById('app');
    app.scrollLeft = 1000;
    const {right} = document.getElementById('mapArea').getBoundingClientRect();
    return app.scrollWidth === 960 && right === innerWidth;
  });
  check('window: if chosen, it stays and can be scrolled', await layout(page) === 'desktop' && canScroll);
  // The mouse still hits what it points at
  await choose(page, 'road');
  await page.mouse.move(500, 300);
  await frames(page);
  const hit = await page.evaluate(() => {
    const r = document.getElementById('map').getBoundingClientRect();
    const p = window.oldCity.camera.screenToMap(500 - r.left, 300 - r.top);
    const {hovered} = window.oldCity;
    return hovered !== null && hovered.x === Math.floor(p.x) && hovered.y === Math.floor(p.y);
  });
  check('window: the mouse hits the right place when scrolled', hit);
  await page.setViewportSize({width: 1280, height: 800});
  await pause(500);

  // Saving and carrying on
  await page.evaluate(() => window.oldCity.city.setPaused(true));
  await look(page, 70, 60);
  await clickAt(page, 70, 60);
  await pause(3600);
  before = await facts();
  await page.reload();
  await page.locator('#continueButton').click();
  await page.waitForFunction(() => window.oldCity !== undefined);
  after = await facts();
  check('saving: the city goes on after loading the page again', await layout(page) === 'desktop' && after.funds === before.funds &&
        isRoad(await tile(page, 70, 60)) && after.zone === before.zone && near(after.x, before.x, 0.1) && after.size === before.size &&
        after.name === 'みどり市' && await text(page, 'cityLabel') === 'みどり市', JSON.stringify([before, after]));

  // A new city from here
  await page.locator('[data-menu="city"]').click();
  await page.locator('[data-item="newCity"]').click();
  await page.locator('#newCityScreen').waitFor();
  const {tool} = await state(page);
  await page.locator('#newCityBack').focus();
  await page.keyboard.press('KeyR');
  check('new city: the keys do nothing behind it', (await state(page)).tool === tool);
  await page.locator('#cityName').fill('もう一つ');
  await page.locator('#startCityButton').click();
  await pause(450);
  await page.locator('#confirmButton').click();
  await page.waitForFunction(() => document.getElementById('cityLabel') && document.getElementById('cityLabel').textContent === 'もう一つ');
  check('new city: begins on the same screen', await layout(page) === 'desktop' && (await text(page, 'newsText')).includes('ようこそ'));
  await finish(s, 'switching');
}


// At twice the pixels, as on many laptops
async function checkSharpScreen(browser, url) {
  for (const scale of [1.25, 1.5, 2]) {
    const s = await openDesktop(browser, url, {width: 1280, height: 720, scale});
    const {page} = s;
    await found(page);
    const {size} = await state(page);
    const faults = await findFaults(page);
    check(`${scale} pixels: each dot of the map has the same size`, near(size * scale / 16 % 1, 0, 1e-6) ||
          near(size * scale / 16 % 1, 1, 1e-6), String(size));
    check(`${scale} pixels: everything fits`, faults.length === 0, faults.join('; '));
    await finish(s, `${scale} pixels`);
  }
}


run(async (browser, url) => {
  console.log(`Font: ${FONT}`);
  await checkChoice(browser, url);
  await checkBuilding(browser, url);
  await checkMap(browser, url);
  await checkWindows(browser, url);
  await checkMenus(browser, url);
  await checkGifts(browser, url);
  await checkArea(browser, url);
  await checkSwitching(browser, url);
  await checkSharpScreen(browser, url);
});
