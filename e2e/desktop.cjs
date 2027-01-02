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
  check('settings: the sounds don\'t speak of a phone', !(await text(page, 'window')).includes('iPhone') &&
        (await page.locator('[data-setting="sounds"]').innerText()).includes('音量'));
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
  for (const [name, id] of [['budget', 'window'], ['status', 'statusWindow'], ['graph', 'graphWindow'], ['history', 'window']]) {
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
  // A mouse that is where the list appears
  await page.mouse.move(260, 150);
  await page.keyboard.press('F10');
  for (let i = 0; i < 4; i++)
    await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await pause(200);
  const isLeftToKeys = await focused() === 'budget' && await isListShown();
  await page.mouse.move(262, 152);
  const isFollowing = await focused() !== 'budget';
  check('menu keys: a mouse only takes over if it moves', isLeftToKeys && isFollowing);
  for (let i = 0; i < 2; i++)
    await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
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

  // Returns whether they were on
  const toggle = async () => {
    await page.locator('[data-menu="settings"]').click();
    const wasOn = await page.locator('[data-item="gifts"]').getAttribute('aria-checked');
    await page.locator('[data-item="gifts"]').click();
    await page.keyboard.press('Escape');
    return wasOn === 'true';
  };
  check('gifts: in the palette from the start', await button('gifts').isVisible() && await button('landfill').isVisible());
  check('gifts: on in the menu from the start', await toggle());
  check('gifts: not in the palette while they are off', await button('gifts').isHidden() && await button('landfill').isHidden());
  check('gifts: off in the menu then', !await toggle());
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


// Lets years pass in a moment, as if they had been played
const passTime = (page, years) => page.evaluate((count) => {
  const {city} = window.oldCity;
  const {simulation} = city;
  window.oldCity.sheets.openCongratulations = () => undefined;
  city.isAutoBudget = true;
  city.hasDisasters = false;
  city.setPaused(false);
  const end = simulation._cityTime + count * 48;
  while (simulation._cityTime < end) {
    if (city.funds < 20000)
      simulation.budget.setFunds(50000);
    city.lastStepTime = 0;
    simulation._lastTickTime = -1;
    city.tick();
  }
  city.setPaused(true);
  window.oldCity.isStale = true;
}, years);

// What the small map shows at a place: the colour, and whether it is what the city's figures ask for
const OVERLAYS = {
  crime: ['crimeRateMap', 2], density: ['populationDensityMap', 2], landValue: ['landValueMap', 2], pollution: ['pollutionDensityMap', 2],
  traffic: ['trafficDensityMap', 2], fire: ['fireStationEffectMap', 8], police: ['policeStationEffectMap', 8], growth: ['rateOfGrowthMap', 8],
};
// From a copy, as reading the canvas itself would change how the browser draws it
const readCanvas = `((canvas) => {
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const context = copy.getContext('2d', {willReadFrequently: true});
  context.drawImage(canvas, 0, 0);
  return context.getImageData(0, 0, copy.width, copy.height).data;
})`;
const compareOverview = (page, kind) => page.evaluate(([[name, size], isGrowth, offset, read]) => {
  const data = eval(read)(document.getElementById('overviewCanvas'));
  const blocks = window.oldCity.city.simulation.blockMaps[name];
  const colours = isGrowth ? ['255,0,0', '255,127,0', '0,160,0', '0,255,0'] : ['191,191,191', '255,255,0', '255,127,0', '255,0,0'];
  let wrong = 0, marked = 0;
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 120; x++) {
      const v = blocks.get(Math.floor(x / size), Math.floor(y / size)) + offset;
      const level = isGrowth ? (v < -100 ? 0 : v < -20 ? 1 : v > 100 ? 3 : v > 20 ? 2 : -1) : Math.min(Math.floor(v / 50), 4) - 1;
      const at = ((y * 2 + 1) * 240 + x * 2 + 1) * 4;
      const colour = [data[at], data[at + 1], data[at + 2]].join();
      if (level >= 0)
        marked++;
      if (level >= 0 ? colour !== colours[level] : colours.includes(colour))
        wrong++;
    }
  return {marked, wrong};
}, [OVERLAYS[kind], kind === 'growth', kind === 'pollution' ? 10 : 0, readCanvas]);

const overviewState = (page) => page.evaluate((read) => {
  const canvas = document.getElementById('overviewCanvas');
  const data = eval(read)(document.getElementById('overviewCanvas'));
  let sum = 0;
  for (let i = 0; i < data.length; i += 4)
    sum = (sum * 31 + data[i] * 7 + data[i + 1] * 3 + data[i + 2]) % 1000000007;
  const box = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  return {frame: box('overviewFrame'), isShown: canvas.getBoundingClientRect().width > 0, map: box('overviewMap'), panel: box('overview'),
          kind: document.getElementById('overviewKind').textContent, legend: document.getElementById('overviewLegend').innerText.split(/\s+/).join(' '), sum};
}, readCanvas);
const findOverviewFaults = (page, isMoved = false) => page.evaluate((hasLeft) => {
  const faults = [];
  const panel = document.getElementById('overview').getBoundingClientRect();
  const area = document.getElementById('mapArea').getBoundingClientRect();
  if (!hasLeft && (Math.abs(panel.right - area.right) > 0.5 || Math.abs(panel.bottom - area.bottom) > 0.5))
    faults.push('it is not in the corner');
  if (panel.left < 0 || panel.top < 0 || panel.right > innerWidth + 0.5 || panel.bottom > innerHeight + 0.5)
    faults.push('it is not on the screen');
  const list = document.getElementById('overviewList');
  if (!list.hidden) {
    const r = list.getBoundingClientRect();
    if (r.top < 0 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight)
      faults.push('the list is cut off');
    if (Math.min(Math.abs(r.right - panel.left), Math.abs(r.left - panel.right)) > 2.5)
      faults.push('the list is not next to it');
  }
  let last = null;
  for (const e of document.querySelectorAll('#overview *')) {
    if (e.children.length > 0 || e.textContent.trim() === '' || e.getBoundingClientRect().width === 0)
      continue;
    const range = document.createRange();
    range.selectNodeContents(e);
    const r = range.getBoundingClientRect();
    const b = (e.closest('#overviewList') || e.closest('#overviewLegend, button, #overviewKind, #overviewTitle')).getBoundingClientRect();
    if (r.left < b.left || r.right > b.right || r.height > 24)
      faults.push(`"${e.textContent}" does not fit`);
    if (e.closest('#overviewLegend') !== null) {
      if (last !== null && r.left < last + 4)
        faults.push(`"${e.textContent}" is too close`);
      last = r.right;
    }
  }
  return faults;
}, isMoved);
const showKind = async (page, kind) => {
  await page.locator('#overviewChoose').click();
  await page.locator(`[data-kind="${kind}"]`).click();
  // It looks at the city twice a second
  await pause(650);
};


async function checkOverview(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  await buildTown(page);
  await page.evaluate(() => {
    const {map} = window.oldCity.city;
    [[50, 25, 774], [62, 39, 774], [44, 53, 765], [74, 32, 765]].forEach(([x, y, tile]) => map.putZone(x, y, tile, 3));
    // Without power
    map.putZone(20, 80, 244, 3);
  });
  await passTime(page, 6);
  await look(page, 60, 50);
  await pause(600);

  // The frame
  let now = await overviewState(page);
  const isFrameRight = async () => {
    const {frame, map} = await overviewState(page);
    const scale = (map.width - 2) / 120;
    const {x, y, size, width, height} = await state(page);
    const clamp = (value, most) => Math.min(Math.max(value, 0), most);
    const wanted = [clamp(x / size, 120), clamp(y / size, 100), clamp((x + width) / size, 120), clamp((y + height) / size, 100)];
    return [frame.left - map.left - 1, frame.top - map.top - 1, frame.right - map.left - 1, frame.bottom - map.top - 1]
      .every((value, i) => near(value, wanted[i] * scale, 1.01));
  };
  let faults = (await findFaults(page)).concat(await findOverviewFaults(page));
  check('overview: is there from the start, in the corner', now.isShown && now.kind === 'すべて' && near(now.map.width, 242, 0.5) &&
        faults.length === 0, faults.join('; '));
  check('overview: the frame is around what is on the screen', await isFrameRight());
  await picture(page, 'desktop-overview');

  // Going somewhere
  const at = (x, y) => [now.map.left + 1 + x * 2, now.map.top + 1 + y * 2];
  await page.mouse.click(...at(30, 70));
  await pause(300);
  let {centre} = await state(page);
  check('overview: a press goes there', near(centre.x, 30, 0.6) && near(centre.y, 70, 0.6) && await isFrameRight(), JSON.stringify(centre));
  await page.mouse.move(...at(33, 72));
  await page.mouse.down();
  await page.mouse.move(...at(53, 62), {steps: 5});
  await frames(page);
  ({centre} = await state(page));
  const isHeld = near(centre.x, 50, 0.6) && near(centre.y, 60, 0.6) && await isFrameRight();
  await page.mouse.move(...at(140, 150), {steps: 5});
  await frames(page);
  const edge = (await state(page)).centre;
  await page.mouse.move(...at(53, 62), {steps: 5});
  await page.mouse.up();
  await frames(page);
  ({centre} = await state(page));
  check('overview: the frame can be dragged without a jump', isHeld && near(centre.x, 50, 0.6) && near(centre.y, 60, 0.6), JSON.stringify(centre));
  check('overview: it stops at the edge', edge.x > 95 && edge.x < 120 && edge.y > 80 && edge.y < 100, JSON.stringify(edge));
  await page.mouse.click(...at(56, 64));
  await pause(400);
  ({centre} = await state(page));
  check('overview: a press within the frame goes there too', near(centre.x, 56, 0.6) && near(centre.y, 64, 0.6), JSON.stringify(centre));
  await choose(page, 'road');
  const funds = (await state(page)).funds;
  await page.mouse.click(...at(60, 45));
  await pause(100);
  check('overview: nothing is built by that', (await state(page)).funds === funds && (await state(page)).tool === 'road');
  await page.locator('#zoomOut').click();
  await frames(page);
  check('overview: the frame follows the size of the map', await isFrameRight());
  await page.locator('#zoomIn').click();
  await page.keyboard.down('ArrowLeft');
  await pause(200);
  await page.keyboard.up('ArrowLeft');
  await frames(page);
  check('overview: and the keys', await isFrameRight());

  // The kinds
  const sums = [(await overviewState(page)).sum];
  await page.locator('#overviewChoose').click();
  faults = await findOverviewFaults(page);
  check('overview: there are fourteen kinds', await page.locator('.overviewItem:visible').count() === 14 && faults.length === 0, faults.join('; '));
  await picture(page, 'desktop-overview-list');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await pause(650);
  check('overview: the keys choose one', (await overviewState(page)).kind === '住宅' && await page.locator('#overviewList').isHidden());
  await page.locator('#overviewKind').click();
  const before = await state(page);
  await page.mouse.click(400, 300);
  check('overview: a press elsewhere only closes the list', await page.locator('#overviewList').isHidden() &&
        (await state(page)).funds === before.funds);
  await page.locator('#overviewChoose').click();
  await page.keyboard.press('Escape');
  check('overview: so does Esc', await page.locator('#overviewList').isHidden() && (await state(page)).tool === 'road');
  for (const kind of ['residential', 'commercial', 'industrial', 'transport', 'density', 'growth', 'landValue', 'crime', 'pollution',
                      'traffic', 'power', 'fire', 'police']) {
    await showKind(page, kind);
    const {legend, sum} = await overviewState(page);
    sums.push(sum);
    faults = await findOverviewFaults(page);
    const {marked, wrong} = kind in OVERLAYS ? await compareOverview(page, kind) : {marked: 1, wrong: 0};
    check(`overview: ${kind} shows what the city knows`, wrong === 0 && marked > 0 && legend !== '' && faults.length === 0,
          `${marked} marked, ${wrong} wrong, ${legend} ${faults.join('; ')}`);
  }
  check('overview: each kind has another picture', new Set(sums).size === 14, sums.join());
  await picture(page, 'desktop-overview-police');
  await showKind(page, 'power');
  await page.mouse.move(...at(20, 80));
  const here = await page.locator('.overviewLevel.isHere').innerText();
  await page.mouse.move(...at(36, 25));
  check('overview: the words tell what is under the mouse', here === '停電' && await page.locator('.overviewLevel.isHere').innerText() === '電気あり', here);
  const {sum: old} = await overviewState(page);
  await page.evaluate(() => window.oldCity.city.map.putZone(10, 10, 244, 3));
  await pause(700);
  check('overview: keeps up with the city', (await overviewState(page)).sum !== old);

  // What is built below it
  await clear(page);
  await look(page, 60, 50);
  await page.evaluate(() => window.oldCity.city.simulation.budget.setFunds(20000));
  await page.mouse.move(now.panel.left - 100, 600);
  await page.mouse.down();
  await page.mouse.move(now.panel.left + 100, 600, {steps: 4});
  const isSeeThrough = await page.evaluate(() => getComputedStyle(document.getElementById('overview')).opacity < 0.5);
  await page.mouse.up();
  await page.mouse.move(400, 300);
  check('overview: what is being built below it can be seen', isSeeThrough &&
        await page.evaluate(() => getComputedStyle(document.getElementById('overview')).opacity === '1'));

  // Folding it up
  await page.locator('#overviewFold').click();
  now = await overviewState(page);
  faults = (await findFaults(page)).concat(await findOverviewFaults(page));
  check('overview: can be folded up', !now.isShown && now.panel.height < 30 && now.panel.width < 140 && faults.length === 0, faults.join('; '));
  await picture(page, 'desktop-overview-folded');
  await pause(3600);
  const again = async () => {
    await page.reload();
    await page.locator('#continueButton').click();
    await page.waitForFunction(() => window.oldCity !== undefined);
    await page.evaluate(() => window.oldCity.city.setPaused(true));
    await pause(300);
  };
  await again();
  check('overview: stays so after loading the page again', !(await overviewState(page)).isShown);
  await page.locator('[data-menu="windows"]').click();
  const isOn = await page.locator('[data-item="overview"]').getAttribute('aria-checked');
  await page.locator('[data-item="overview"]').click();
  await page.keyboard.press('Escape');
  await pause(100);
  now = await overviewState(page);
  check('overview: the menu brings it back, with the same kind', isOn === 'false' && now.isShown && now.kind === '電力' && await isFrameRight());
  await again();
  now = await overviewState(page);
  check('overview: that is remembered too', now.isShown && now.kind === '電力');

  // Sizes
  for (const [width, height] of [[960, 540], [1120, 700], [1180, 740], [1920, 1080], [1280, 800]]) {
    await page.setViewportSize({width, height});
    await pause(450);
    for (const kind of ['growth', 'power']) {
      await showKind(page, kind);
      faults = (await findFaults(page)).concat(await findOverviewFaults(page));
      const {panel} = await overviewState(page);
      const area = (width - LEFT) * (height - TOP - 28);
      check(`overview: ${width}x${height}, ${kind}`, faults.length === 0 && await isFrameRight() && panel.width * panel.height < area * 0.12,
            `${Math.round(panel.width * panel.height / area * 100)}% ${faults.join('; ')}`);
    }
    await page.locator('#overviewChoose').click();
    faults = await findOverviewFaults(page);
    check(`overview: ${width}x${height}, the list`, faults.length === 0, faults.join('; '));
    await picture(page, `desktop-overview-${width}`);
    await page.keyboard.press('Escape');
  }
  await finish(s, 'overview');
}


// Moving it by its title, as the windows are
async function checkOverviewMove(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  await buildTown(page);
  await look(page, 60, 50);
  await pause(600);
  const box = () => box2(page, 'overview');
  const drag = async (dx, dy) => {
    const {left, top} = await box();
    await page.mouse.move(left + 60, top + 11);
    await page.mouse.down();
    await page.mouse.move(left + 60 + dx, top + 11 + dy, {steps: 5});
    await page.mouse.up();
    await frames(page);
  };
  const isAt = (r, left, top) => near(r.left, left, 1) && near(r.top, top, 1);
  const isShown = async () => (await box()).height > 100;
  const isStored = () => page.evaluate(() => 'overview' in (JSON.parse(localStorage.getItem('oldcityPreferences') || '{}').windowPlaces || {}));
  const pressBack = async () => {
    await page.locator('[data-menu="windows"]').click();
    const isOff = await page.locator('[data-item="overviewBack"]').getAttribute('aria-disabled') === 'true';
    if (isOff)
      await page.keyboard.press('Escape');
    else
      await page.locator('[data-item="overviewBack"]').click();
    await frames(page);
    return isOff;
  };
  const again = async () => {
    await page.reload();
    await page.locator('#continueButton').click();
    await page.waitForFunction(() => window.oldCity !== undefined);
    await page.evaluate(() => window.oldCity.city.setPaused(true));
    await pause(300);
  };

  const home = await box();
  check('map, moving: there is nothing to undo at first', await pressBack() && !await isStored());
  await choose(page, 'road');
  const before = await state(page);
  await drag(-400, -250);
  let now = await box();
  let faults = (await findFaults(page)).concat(await findOverviewFaults(page, true));
  check('map, moving: it follows the mouse', isAt(now, home.left - 400, home.top - 250) && near(now.height, home.height, 0.5) &&
        faults.length === 0, faults.join('; '));
  const after = await state(page);
  check('map, moving: nothing else happens', after.x === before.x && after.y === before.y && after.funds === before.funds && after.tool === 'road');
  await picture(page, 'desktop-overview-moved');

  // What was below it is free now
  await page.evaluate(([x, y]) => {
    const {camera, city} = window.oldCity;
    const place = camera.screenToMap(x, y);
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++)
        city.map.setTile(Math.floor(place.x) + i, Math.floor(place.y) + j, 0, 0);
  }, [home.left + 120 - LEFT, home.top + 120 - TOP]);
  await page.mouse.click(home.left + 120, home.top + 120);
  check('map, moving: the place below it can be built on', (await state(page)).funds < after.funds);

  // What it does stays the same
  const {map} = await overviewState(page);
  await page.mouse.click(map.left + 1 + 60, map.top + 1 + 140);
  await pause(300);
  let {centre} = await state(page);
  check('map, moving: a press in it goes there', near(centre.x, 30, 0.6) && near(centre.y, 70, 0.6) && isAt(await box(), now.left, now.top),
        JSON.stringify(centre));
  await page.mouse.move(map.left + 1 + 60, map.top + 1 + 140);
  await page.mouse.down();
  await page.mouse.move(map.left + 1 + 100, map.top + 1 + 120, {steps: 5});
  await page.mouse.up();
  await frames(page);
  ({centre} = await state(page));
  check('map, moving: dragging the frame works', near(centre.x, 50, 0.6) && near(centre.y, 60, 0.6) && isAt(await box(), now.left, now.top),
        JSON.stringify(centre));
  await showKind(page, 'power');
  check('map, moving: another kind can be chosen', (await overviewState(page)).kind === '電力');
  await showKind(page, 'all');
  await page.mouse.move(now.left - 60, now.top + 100);
  await page.mouse.down();
  await page.mouse.move(now.left + 60, now.top + 100, {steps: 4});
  const opacity = () => page.evaluate(() => Number(getComputedStyle(document.getElementById('overview')).opacity));
  const isSeeThrough = await opacity() < 0.5;
  await page.mouse.move(now.left - 60, now.top + 100, {steps: 4});
  const isSolid = await opacity() === 1;
  await page.mouse.up();
  check('map, moving: what is being built below it can be seen', isSeeThrough && isSolid);

  // A double click, and presses that are close to one
  const {left, top} = now;
  await page.mouse.dblclick(left + 60, top + 11);
  const isFolded = !await isShown();
  await page.mouse.dblclick(left + 60, top + 11);
  check('map, moving: a double click folds it up and opens it', isFolded && await isShown() && isAt(await box(), left, top));
  await page.mouse.move(left + 60, top + 11);
  await page.mouse.down();
  await page.mouse.move(left + 61, top + 12);
  await page.mouse.up();
  await page.mouse.down({clickCount: 2});
  await page.mouse.up({clickCount: 2});
  check('map, moving: also with a hand that is not quite still', !await isShown() && isAt(await box(), left, top));
  await page.locator('#overviewFold').click();
  await page.mouse.move(left + 60, top + 11);
  await page.mouse.down();
  await page.mouse.move(left + 90, top + 31, {steps: 3});
  await page.mouse.move(left + 62, top + 11, {steps: 3});
  await page.mouse.up();
  await page.mouse.down({clickCount: 2});
  await page.mouse.up({clickCount: 2});
  check('map, moving: moving it and pressing again is no double click', await isShown() && isAt(await box(), left + 2, top));

  // The edges, and what is there
  for (const [name, dx, dy, x, y] of [['upper left', -1500, -900, 0, 0], ['upper right', 1500, 0, 1280 - home.width, 0],
                                      ['lower right', 0, 900, 1280 - home.width, 800 - home.height], ['lower left', -1500, 0, 0, 800 - home.height]]) {
    await drag(dx, dy);
    now = await box();
    await page.locator('#overviewChoose').click();
    faults = await findOverviewFaults(page, true);
    await page.keyboard.press('Escape');
    const isInFront = await page.evaluate(([a, b]) => document.elementFromPoint(a, b).closest('#overview') !== null, [now.left + 60, now.top + 11]);
    check(`map, moving: it stops at the ${name}, in front, with its list`, isAt(now, x, y) && isInFront && faults.length === 0,
          JSON.stringify([now.left, now.top, isInFront]) + faults.join('; '));
  }

  // Loading the page again
  await drag(300, -200);
  const last = await box();
  await pause(3600);
  await again();
  now = await box();
  check('map, moving: it is there after loading the page again', isAt(now, last.left, last.top) && isAt(now, 300, 800 - home.height - 200));

  // Folded up
  await page.locator('#overviewFold').click();
  await drag(1500, 900);
  const small = await box();
  await picture(page, 'desktop-overview-moved-folded');
  await page.locator('#overviewFold').click();
  const large = await box();
  check('map, moving: it can be moved while folded up, and opens on the screen', small.height < 30 && near(small.right, 1280, 1) &&
        near(small.bottom, 800, 1) && near(large.right, 1280, 1) && near(large.bottom, 800, 1) && large.height > 100, JSON.stringify([small, large]));
  await page.locator('#overviewFold').click();
  check('map, moving: folding it up again puts it where it was', isAt(await box(), small.left, small.top));
  await again();
  check('map, moving: that is remembered too', isAt(await box(), small.left, small.top) && !await isShown());
  await page.locator('#overviewFold').click();

  // Another size of the page
  await page.setViewportSize({width: 960, height: 540});
  await pause(450);
  now = await box();
  faults = (await findFaults(page)).concat(await findOverviewFaults(page, true));
  check('map, moving: it stays on a smaller page', near(now.right, 960, 1) && near(now.bottom, 540, 1) && faults.length === 0, faults.join('; '));
  await drag(-300, -150);
  await picture(page, 'desktop-overview-moved-960');
  const middle = await box();
  check('map, moving: it can be moved there', isAt(middle, now.left - 300, now.top - 150));
  await page.setViewportSize({width: 1280, height: 800});
  await pause(450);
  check('map, moving: it stays there on a larger page', isAt(await box(), middle.left, middle.top));

  // And back
  await page.locator('[data-menu="windows"]').click();
  await picture(page, 'desktop-overview-back');
  await page.keyboard.press('Escape');
  const wasOff = await pressBack();
  now = await box();
  check('map, moving: the menu puts it back', !wasOff && isAt(now, home.left, home.top) && !await isStored() && await pressBack());
  await page.setViewportSize({width: 1100, height: 640});
  await pause(450);
  faults = await findOverviewFaults(page);
  check('map, moving: then it keeps to the corner again', faults.length === 0, faults.join('; '));
  await page.setViewportSize({width: 1280, height: 800});
  await pause(450);

  // The windows that stay open follow the same rules
  await page.locator('#openStatus').click();
  await isOpen(page, 'status', 'statusWindow');
  const title = async () => {
    const r = await box2(page, 'statusWindow');
    return [r.left + 100, r.top + 12];
  };
  await page.mouse.move(...await title());
  await page.mouse.down();
  await page.mouse.move(600, 0, {steps: 4});
  await page.mouse.up();
  const high = await box2(page, 'statusWindow');
  await page.mouse.move(...await title());
  await page.mouse.down();
  await page.mouse.move(600, 200, {steps: 4});
  await page.mouse.up();
  const low = await box2(page, 'statusWindow');
  check('map, moving: a window can be taken away from the top as well', high.top === 0 && near(low.top, 188, 1), JSON.stringify([high.top, low.top]));
  await finish(s, 'map, moving');
}


async function checkGraph(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  const graph = () => page.evaluate(() => {
    const line = (name) => {
      const path = document.querySelector(`path[data-series="${name}"]`);
      return path === null ? null : path.getAttribute('d').slice(1).split(/[Lh]/).map((p) => p.split(' ').map(Number)).filter((p) => p.length === 2);
    };
    const values = {};
    document.querySelectorAll('.graphSwitch').forEach((e) => { values[e.dataset.series] = e.querySelector('.graphValue').textContent; });
    return {crime: line('crime'), home: line('residential'), money: line('money'), shop: line('commercial'), values,
            graphs: [...document.querySelectorAll('.graph')].map((e) => e.dataset.graph).join(),
            when: document.querySelector('.graphDate').textContent,
            years: [...document.querySelectorAll('.graph:last-of-type text')].map((e) => e.textContent).filter((t) => /^(19|20)\d\d$/.test(t))};
  });
  const fits = async (name) => {
    const faults = await findWindowFaults(page);
    const r = await box2(page, 'graphWindow');
    const isInside = await page.evaluate(({left, top, right, bottom}) => left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight, r);
    const textFaults = await page.evaluate(() => {
      const found = [];
      for (const svg of document.querySelectorAll('.graph')) {
        const b = svg.getBoundingClientRect();
        const boxes = [];
        for (const e of svg.querySelectorAll('text')) {
          const t = e.getBoundingClientRect();
          if (t.left < b.left - 0.5 || t.right > b.right + 0.5)
            found.push(`"${e.textContent}" is cut off`);
          for (const [text, o] of boxes)
            if (t.left < o.right && o.left < t.right && t.top + 3 < o.bottom - 3 && o.top + 3 < t.bottom - 3)
              found.push(`"${e.textContent}" overlaps "${text}"`);
          boxes.push([e.textContent, t]);
        }
      }
      return found;
    });
    check(`graph: ${name}: fits`, isInside && faults.length + textFaults.length === 0, faults.concat(textFaults).join('; '));
  };

  await page.locator('#openGraph').click();
  let now = await graph();
  check('graph: opens from the bar, and says that there is nothing yet', await isOpen(page, 'graph', 'graphWindow') && now.home === null &&
        (await text(page, 'graphWindow')).includes('まだ記録がありません'));
  await fits('without anything');
  await buildTown(page);
  await passTime(page, 0.5);
  await pause(500);
  now = await graph();
  const few = now.home.length;
  check('graph: begins at the left, with few entries', few >= 5 && few <= 7 && now.home[0][0] === 54 && now.years[0] === '1901', `${few}`);
  await fits('with few entries');
  await passTime(page, 2);
  await pause(500);
  now = await graph();
  const isGrown = now.home.length === few + 24;
  const people = await page.evaluate(() => {
    const {_census: {resHist10, comHist10, indHist10, crimeHist10}} = window.oldCity.city.simulation;
    return {crime: crimeHist10[0], sum: (resHist10[0] + comHist10[0] + indHist10[0]) * 160, home: resHist10[0] * 160};
  });
  const number = (value) => Number(value.replace(/[^\d]/g, ''));
  check('graph: grows with time', isGrown, `${few}, ${now.home.length}`);
  check('graph: has the figures of the city', number(now.values.residential) === people.home && number(now.values.crime) === people.crime &&
        number(now.values.residential) + number(now.values.commercial) + number(now.values.industrial) === people.sum, JSON.stringify(now.values));
  // While the time runs
  await page.evaluate(() => window.oldCity.city.setSpeed(3));
  await pause(3500);
  const {length} = (await graph()).home;
  check('graph: also while the city goes on by itself', length > few + 24, String(length));
  await page.evaluate(() => window.oldCity.city.setPaused(true));

  // Back to another time
  await passTime(page, 25);
  await pause(500);
  now = await graph();
  check('graph: ten years are 120 months', now.home.length === 120 && now.home[119][0] === 452 && now.years.length === 10);
  const plot = await page.locator('[data-graph="people"]').boundingBox();
  await page.mouse.move(plot.x + 54, plot.y + 40);
  const first = await graph();
  const oldest = await page.evaluate(() => window.oldCity.city.simulation._census.resHist10[119] * 160);
  check('graph: the mouse shows the figures of another time', first.when !== now.when && number(first.values.residential) === oldest &&
        await page.locator('.graphCursor').first().getAttribute('visibility') === 'visible', `${first.when} ${now.when}`);
  await page.mouse.move(900, 20);
  await fits('ten years');
  await picture(page, 'desktop-graph-10');
  await page.locator('#graphWindow .choice button').nth(1).click();
  now = await graph();
  check('graph: the other range has an entry for every ten months', near(now.home.length, 33, 1) && now.years[0] === '1910' && now.years[1] === '1920',
        `${now.home.length} ${now.years.join()}`);
  await fits('a hundred and twenty');
  await picture(page, 'desktop-graph-120');
  await page.locator('#graphWindow .choice button').nth(0).click();

  // The lines
  await page.locator('.graphSwitch[data-series="residential"]').click();
  now = await graph();
  check('graph: a line can be left out', now.home === null && now.shop !== null &&
        await page.locator('.graphSwitch[data-series="residential"]').getAttribute('aria-checked') === 'false');
  await page.locator('.graphSwitch[data-series="money"]').click();
  now = await graph();
  check('graph: with its graph, if nothing is left in that', now.graphs === 'people,troubles' && now.years.length === 10);
  await fits('fewer lines');
  for (const name of ['commercial', 'industrial', 'crime', 'pollution'])
    await page.locator(`.graphSwitch[data-series="${name}"]`).click();
  check('graph: says so if none is left', (await graph()).graphs === '' && (await text(page, 'graphWindow')).includes('選ばれていません'));
  for (const name of ['residential', 'commercial', 'industrial', 'crime', 'pollution', 'money'])
    await page.locator(`.graphSwitch[data-series="${name}"]`).click();
  check('graph: they all come back', (await graph()).graphs === 'people,troubles,money');

  // Together with the other window that can stay open
  await page.locator('#openStatus').click();
  await isOpen(page, 'status', 'statusWindow');
  const g = await box2(page, 'graphWindow');
  const o = await box2(page, 'statusWindow');
  check('graph: leaves room for the state of the city', g.right <= o.left, `${g.right} ${o.left}`);
  await page.mouse.click(g.left + 200, g.top + 12);
  await page.keyboard.press('Escape');
  const isStatusLeft = await page.locator('#graphWindow').isHidden() && await page.locator('#statusWindow').isVisible();
  await page.keyboard.press('Escape');
  check('graph: Esc closes the one in use first', isStatusLeft && await page.locator('#statusWindow').isHidden());
  await page.locator('[data-menu="windows"]').click();
  await page.locator('[data-item="graph"]').click();
  check('graph: opens from the menu', await isOpen(page, 'graph', 'graphWindow'));
  await choose(page, 'road');
  check('graph: the rest can be used behind it', (await state(page)).tool === 'road');

  // Its place, and sizes
  const {left, top} = await box2(page, 'graphWindow');
  await page.mouse.move(left + 150, top + 12);
  await page.mouse.down();
  await page.mouse.move(left + 280, top + 72, {steps: 4});
  await page.mouse.up();
  await pause(3600);
  await page.reload();
  await page.locator('#continueButton').click();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await page.evaluate(() => window.oldCity.city.setPaused(true));
  await page.locator('#openGraph').click();
  await isOpen(page, 'graph', 'graphWindow');
  const moved = await box2(page, 'graphWindow');
  now = await graph();
  check('graph: after loading the page again, it is where it was, with all of the entries', near(moved.left, left + 130, 1) &&
        near(moved.top, top + 60, 1) && now.home.length === 120, JSON.stringify([moved.left, moved.top, now.home.length]));
  for (const [width, height] of [[960, 540], [1920, 1080], [1280, 800]]) {
    await page.setViewportSize({width, height});
    await pause(450);
    await fits(`${width}x${height}`);
    await picture(page, `desktop-graph-${width}`);
  }

  // What was chosen
  await page.locator('#graphWindow .choice button').nth(1).click();
  await page.locator('.graphSwitch[data-series="crime"]').click();
  await page.locator('.graphSwitch[data-series="money"]').click();
  await page.reload();
  await page.locator('#continueButton').click();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await page.locator('#openGraph').click();
  await isOpen(page, 'graph', 'graphWindow');
  now = await graph();
  check('graph: the range and the lines are still those that were chosen', now.crime === null && now.money === null && now.home !== null &&
        await page.locator('#graphWindow .choice button').nth(1).getAttribute('aria-checked') === 'true' &&
        await page.locator('.graphSwitch[aria-checked="false"]').count() === 2);
  await finish(s, 'graph');
}


// The window of a first screen: in the middle, with all of its texts in view
const findStartFaults = (page, id) => page.evaluate((i) => {
  const faults = [];
  const f = document.getElementById(i).getBoundingClientRect();
  if (Math.abs(f.left + f.right - innerWidth) > 2 || Math.abs(f.top + f.bottom - innerHeight) > 2)
    faults.push('it is not in the middle');
  if (f.left < 0 || f.top < 0)
    faults.push('it is too large');
  const boxes = [];
  for (const e of document.querySelectorAll(`#${i} *`)) {
    if (e.children.length > 0 || e.textContent.trim() === '' || e.getBoundingClientRect().width === 0 || e.closest('#newCityBack'))
      continue;
    if (parseFloat(getComputedStyle(e).fontSize) < 12)
      faults.push(`"${e.textContent}" is too small`);
    const range = document.createRange();
    range.selectNodeContents(e);
    const r = range.getBoundingClientRect();
    const b = (e.closest('button') || e.parentElement).getBoundingClientRect();
    if (r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom || r.right > f.right || r.bottom > f.bottom)
      faults.push(`"${e.textContent}" does not fit`);
    for (const [text, o] of boxes)
      if (r.left < o.right && o.left < r.right && r.top < o.bottom - 2 && o.top < r.bottom - 2)
        faults.push(`"${e.textContent}" overlaps "${text}"`);
    boxes.push([e.textContent, r]);
  }
  return faults;
}, id);
const SIZES = [[960, 540], [1920, 1080], [1280, 800]];

async function checkStart(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  const backdrop = () => page.evaluate((read) => {
    const canvas = document.getElementById('startBackdrop');
    const data = eval(read)(canvas);
    let empty = 0;
    for (let i = 0; i < data.length; i += 4)
      if (data[i] + data[i + 1] + data[i + 2] === 0)
        empty++;
    return {width: canvas.width, height: canvas.height, empty: empty / (data.length / 4)};
  }, readCanvas);
  const colour = (id) => page.evaluate((i) => getComputedStyle(document.getElementById(i)).backgroundColor, id);
  const preview = () => page.evaluate(() => document.getElementById('newCityMap').toDataURL());
  const grey = 'rgb(191, 191, 191)';

  check('start: a grey window in front of a map', await layout(page) === 'desktop' && await colour('startContent') === grey &&
        await page.locator('#continueButton').isHidden() && await page.locator('#aboutLink').isVisible());
  for (const [width, height] of SIZES) {
    await page.setViewportSize({width, height});
    await pause(100);
    const {empty, ...size} = await backdrop();
    const faults = await findStartFaults(page, 'startContent');
    check(`start: ${width}x${height}`, faults.length === 0 && size.width === width && size.height === height && empty < 0.1,
          faults.join('; ') + JSON.stringify({empty, ...size}));
    await picture(page, `desktop-start-${width}`);
  }

  // The size of the window decides here, too
  await page.setViewportSize({width: 700, height: 700});
  await page.waitForFunction(() => document.documentElement.dataset.layout === 'mobile', null, {timeout: 5000});
  check('start: in a small window, it is that for phones', await colour('startContent') !== grey &&
        await page.locator('#startBackdrop').isHidden() && (await page.locator('#newCityButton').boundingBox()).height >= 52);
  await picture(page, 'desktop-start-as-phone');
  await page.locator('#newCityButton').click();
  check('start: so is the next one', (await box2(page, 'newCityContent')).height > 500 && await page.locator('#newCityCancel').isHidden());
  await page.setViewportSize({width: 1280, height: 800});
  await page.waitForFunction(() => document.documentElement.dataset.layout === 'desktop', null, {timeout: 5000});
  check('start: and back again, in the middle of it', await colour('newCityFrame') === grey && (await backdrop()).width === 1280);
  await page.keyboard.press('Escape');
  check('new city: Esc leads back', await page.locator('#newCityScreen').isHidden() && await page.locator('#newCityButton').isVisible());

  await page.locator('#newCityButton').click();
  check('new city: one window at a time, with the name to be typed', await page.locator('#newCityButton').isHidden() &&
        await page.evaluate(() => document.activeElement.id) === 'cityName');
  for (const [width, height] of SIZES) {
    await page.setViewportSize({width, height});
    await pause(100);
    const faults = await findStartFaults(page, 'newCityFrame');
    const map = await box2(page, 'newCityMap');
    const wanted = {960: 360, 1280: 480, 1920: 720}[width];
    check(`new city: ${width}x${height}`, faults.length === 0 && near(map.width - 4, wanted, 0.1) && near(map.height - 4, wanted / 1.2, 0.1),
          faults.join('; ') + map.width);
    await picture(page, `desktop-new-city-${width}`);
  }
  const first = await preview();
  await page.locator('#anotherMapButton').click();
  const second = await preview();
  check('new city: another map', first !== second && second.length > 1000);
  for (const id of ['newCityBack', 'newCityCancel']) {
    await page.locator('#' + id).click();
    const isBack = await page.locator('#newCityButton').isVisible();
    await page.locator('#newCityButton').click();
    check(`new city: ${id} leads back`, isBack);
  }
  await page.locator('#levels button').nth(1).click();
  await page.keyboard.press('Tab');
  await page.locator('#cityName').selectText();
  await page.keyboard.type('Green');
  const isLand = await page.evaluate((read) => {
    const canvas = document.getElementById('newCityMap');
    const data = eval(read)(canvas);
    const size = canvas.width / 120;
    window.chosenMap = [];
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 120; x++) {
        const at = (Math.floor((y + 0.5) * size) * canvas.width + Math.floor((x + 0.5) * size)) * 4;
        window.chosenMap.push(data[at + 2] > data[at] && data[at + 2] > data[at + 1]);
      }
    return window.chosenMap.filter((isWater) => !isWater).length;
  }, readCanvas);
  await page.locator('#startCityButton').click();
  await page.waitForFunction(() => window.oldCity !== undefined);
  const same = await page.evaluate(() => window.chosenMap.filter((isWater, i) => {
    const value = window.oldCity.city.map.getTileValue(i % 120, Math.floor(i / 120));
    return isWater === (value >= 2 && value <= 4);
  }).length / 12000);
  const {funds} = await state(page);
  check('new city: begins with what was chosen', funds === 10000 && await text(page, 'cityLabel') === 'Green' && same > 0.95 && isLand > 0,
        `${funds}, ${same}`);
  check('new city: the pictures of the first screens are gone', await page.evaluate(() =>
    ['startBackdrop', 'newCityMap', 'savedMap'].every((id) => document.getElementById(id).width === 0)));

  // From the game, and back
  await buildTown(page);
  await look(page, 60, 45);
  await page.evaluate(() => { window.oldCity.hasUnsavedChanges = true; window.oldCity.save(); });
  await page.locator('[data-menu="city"]').click();
  await page.locator('[data-item="newCity"]').click();
  check('new city: in front of the game', await page.locator('#palette').isVisible() && await colour('newCityFrame') === grey);
  const since = await getTime(page);
  await page.keyboard.press('Escape');
  check('new city: Esc leads back to the game', await page.locator('#newCityScreen').isHidden() &&
        await text(page, 'cityLabel') === 'Green' && await getTime(page) - since < 4);
  await choose(page, 'road');
  check('new city: the game can be used again', (await state(page)).tool === 'road');

  await page.reload();
  await page.locator('#continueButton').waitFor();
  await pause(200);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({width, height});
    await pause(100);
    const faults = await findStartFaults(page, 'startContent');
    const summary = await text(page, 'continueSummary');
    check(`start with a city: ${width}x${height}`, faults.length === 0 && summary.includes('Green') && summary.includes('$10,000') &&
          (await box2(page, 'savedMap')).width === 244, faults.join('; '));
    await picture(page, `desktop-start-city-${width}`);
  }
  await page.locator('#continueButton').click();
  await page.waitForFunction(() => window.oldCity !== undefined);
  check('start with a city: goes on with it', await text(page, 'cityLabel') === 'Green' && await layout(page) === 'desktop' &&
        isRoad(await tile(page, 50, 27)));
  await finish(s, 'start');

  // Chosen by the player, with and without room
  for (const [setting, width, expected] of [['mobile', 1280, 'mobile'], ['desktop', 500, 'desktop']]) {
    const other = await openDesktop(browser, url, {width, height: 700, scale: 1}, {storageState: {cookies: [], origins: [{
      origin: url.slice(0, -1), localStorage: [{name: 'oldcityPreferences', value: JSON.stringify({layout: setting})}]}]}});
    const isRight = await layout(other.page) === expected;
    await other.page.locator('#newCityButton').click();
    await other.page.locator('#startCityButton').click();
    await other.page.waitForFunction(() => window.oldCity !== undefined);
    check(`start: ${setting}, if the player chose it`, isRight && await layout(other.page) === expected);
    await finish(other, `start ${setting}`);
  }
}


async function checkEdge(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  const {width, height} = await state(page);
  const right = LEFT + width;
  const bottom = TOP + height;
  const begin = async (tool) => {
    await page.evaluate(() => window.oldCity.city.simulation.budget.setFunds(20000));
    await choose(page, tool);
    await look(page, 60, 50);
    await page.mouse.move(700, 300);
    return state(page);
  };
  const rest = async (ms) => {
    const from = await state(page);
    const time = Date.now();
    await pause(ms);
    const to = await state(page);
    return {x: to.x - from.x, y: to.y - from.y, time: Date.now() - time};
  };

  // Each of the edges
  for (const [name, x, y, dx, dy] of [['right', right - 10, 300, 1, 0], ['left', LEFT + 10, 300, -1, 0], ['top', 700, TOP + 10, 0, -1],
                                      ['bottom', 700, bottom - 10, 0, 1], ['outside', 700, TOP - 20, 0, -1]]) {
    await begin('road');
    await page.mouse.down();
    await page.mouse.move(x, y, {steps: 8});
    const moved = await rest(500);
    const along = moved.x * dx + moved.y * dy;
    await page.mouse.up();
    await frames(page);
    const after = await rest(200);
    check(`edge: ${name}: the map moves that way, not too fast, until the button goes up`, along > 60 && along < moved.time * 0.3 + 60 &&
          near(moved.x * dy + moved.y * dx, 0, 0.01) && near(after.x, 0, 0.01) && near(after.y, 0, 0.01), JSON.stringify([moved, after]));
  }

  // One road, without gaps
  await clear(page);
  const before = await begin('road');
  await moveTo(page, 60, 50);
  await page.mouse.down();
  const {y} = await page.evaluate(() => window.oldCity.mouse.point);
  await page.mouse.move(right - 5, y + TOP, {steps: 8});
  await pause(1500);
  await picture(page, 'desktop-edge');
  await page.mouse.up();
  const now = await state(page);
  const roads = await page.evaluate(() => {
    const line = [];
    for (let x = 60; x < 120; x++)
      line.push(window.oldCity.city.map.getTileValue(x, 50));
    return line;
  });
  const length = roads.findIndex((v) => !isRoad(v));
  const inView = Math.floor((before.x + width) / 32) - 60;
  check('edge: the road goes on with the map, without gaps', length > inView + 5 && roads.slice(length).every((v) => v === 0) &&
        now.funds === 20000 - length * 10, `${length}, ${inView}, ${now.funds}`);

  // An area
  const start = await begin('bulldozer');
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.move(1000, bottom - 5, {steps: 5});
  await pause(700);
  await frames(page);
  const marked = await page.evaluate(() => {
    const {plan, start: from} = window.oldCity.placement;
    return {from, isMarked: plan !== null};
  });
  const held = await state(page);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  check('edge: an area to bulldoze, too', held.y - start.y > 60 && marked.isMarked && near(held.x, start.x, 0.01), `${held.y - start.y}`);

  // When nothing is drawn
  for (const [name, tool, isDown] of [['no button down', 'road', false], ['asking', 'query', true], ['a police station', 'police', true]]) {
    await begin(tool);
    if (isDown)
      await page.mouse.down();
    await page.mouse.move(right - 5, 300, {steps: 5});
    const moved = await rest(300);
    if (isDown)
      await page.mouse.up();
    check(`edge: stays where it is: ${name}`, moved.x === 0 && moved.y === 0);
  }
  await begin('road');
  await page.mouse.move(right - 10, 400);
  await page.mouse.down();
  const moved = await rest(300);
  await page.mouse.up();
  check('edge: stays where it is: a press right there', moved.x === 0 && moved.y === 0 && (await state(page)).funds === 19990);
  await finish(s, 'edge');
}


async function checkControls(browser, url) {
  const s = await openDesktop(browser, url, LAPTOP);
  const {page} = s;
  await found(page);
  await clear(page);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({width, height});
    await pause(450);
    await page.locator('[data-menu="game"]').click();
    await page.locator('[data-item="controls"]').click();
    const isShown = await isOpen(page, 'controls', 'controlsWindow');
    const faults = await findWindowFaults(page);
    const r = await box2(page, 'controlsWindow');
    const isWhole = await page.evaluate(() => {
      const body = document.querySelector('#controlsWindow .windowBody');
      return body.scrollHeight <= body.clientHeight;
    });
    check(`controls: ${width}x${height}: all of it is in view`, isShown && isWhole && faults.length === 0 && r.left >= 0 && r.top >= 0 &&
          r.right <= width && r.bottom <= height, faults.join('; '));
    await picture(page, `desktop-controls-${width}`);
    if (width !== 1280)
      await page.keyboard.press('Escape');
  }
  const words = await text(page, 'controlsWindow');
  check('controls: name the mouse and the keys', ['W A S D', 'スペース', 'Shift', 'ホイール', 'Esc', 'F10'].every((word) => words.includes(word)));
  await choose(page, 'road');
  await look(page, 60, 50);
  await clickAt(page, 50, 52);
  check('controls: can be tried with the window open', isRoad(await tile(page, 50, 52)) && await page.locator('#controlsWindow').isVisible());
  await page.keyboard.press('Escape');
  check('controls: Esc closes it', await page.locator('#controlsWindow').isHidden() && (await state(page)).tool === 'road');
  await finish(s, 'controls');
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
  for (const [width, height] of [[1100, 700], [960, 540], [1000, 600], [1120, 640], [1160, 700], [1279, 667], [1281, 796], [1920, 1080], [2560, 1300], [1280, 800]]) {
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
  await checkStart(browser, url);
  await checkChoice(browser, url);
  await checkBuilding(browser, url);
  await checkEdge(browser, url);
  await checkControls(browser, url);
  await checkMap(browser, url);
  await checkWindows(browser, url);
  await checkMenus(browser, url);
  await checkGifts(browser, url);
  await checkArea(browser, url);
  await checkOverview(browser, url);
  await checkOverviewMove(browser, url);
  await checkGraph(browser, url);
  await checkSwitching(browser, url);
  await checkSharpScreen(browser, url);
});
