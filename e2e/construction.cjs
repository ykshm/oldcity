/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Building, inspecting places and announcements, on simulated iPhones. See README.md

const {DEVICES, camera, check, checkLayout, finish, mapPoint, near, newCity, open, pause, picture, run, settled, text} =
  require('./common.cjs');

const BUILDINGS = {residential: 'zones', commercial: 'zones', industrial: 'zones', coal: 'power', nuclear: 'power',
                   port: 'transport', airport: 'transport', park: 'facilities', police: 'facilities',
                   fire: 'facilities', stadium: 'facilities'};
const LINES = {road: 'transport', rail: 'transport', wire: 'power', bulldozer: 'bulldoze'};
const GUARD = 380; // ms after which a press isn't taken for the second half of a double one


// An empty map with trees in the columns 40 to 49, a river in the columns 60 to 65, and a road along row 70
const prepareMap = (page, funds = 1000000) => page.evaluate((amount) => {
  const {city} = window.oldCity;
  const TREES = 37, RIVER = 2, ROAD = 66, BURNABLE = 0x2000, BULLDOZABLE = 0x1000;
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 120; x++) {
      if (y === 70 && (x < 60 || x > 65))
        city.map.setTile(x, y, ROAD, BURNABLE | BULLDOZABLE);
      else if (x >= 40 && x < 50)
        city.map.setTile(x, y, TREES, BURNABLE | BULLDOZABLE);
      else
        city.map.setTile(x, y, x >= 60 && x < 66 ? RIVER : 0, 0);
    }
  city.setPaused(true);
  city.simulation.budget.setFunds(amount);
  window.oldCity.hud.showAnnouncement(null);
}, funds);

const state = (page) => page.evaluate(() => {
  const {city} = window.oldCity;
  return {funds: city.funds, tiles: city.map.getTileValuesForPainting(0, 0, 120, 100, []).join()};
});
const isSame = (a, b) => a.funds === b.funds && a.tiles === b.tiles;
const setFunds = (page, funds) => page.evaluate((f) => window.oldCity.city.simulation.budget.setFunds(f), funds);
const lookAt = async (page, x, y, tileSize = 32) => {
  await page.evaluate(([cx, cy, size]) => {
    const c = window.oldCity.camera;
    c.tileSize = size;
    c.centreOn(cx, cy);
    window.oldCity.needsRender = true;
  }, [x, y, tileSize]);
  await pause(50);
};
const screenPoint = (page, x, y) => page.evaluate(([mx, my]) => {
  const p = window.oldCity.camera.mapToScreen({left: mx + 0.5, top: my + 0.5, right: 0, bottom: 0});
  return [p.left, p.top];
}, [x, y]);

const chooseTool = async (page, tool) => {
  const category = BUILDINGS[tool] || LINES[tool];
  await page.locator(`#toolbar [data-tool="${category}"]`).tap();
  if (tool !== 'bulldozer')
    await page.locator(`#toolRow [data-build="${tool}"]`).tap();
};
const tapAt = async (touch, point, wait = GUARD) => {
  await touch.gesture([point], [point], {steps: 1});
  await pause(wait);
};
const tapTile = async (s, x, y, wait) => tapAt(s.touch, await screenPoint(s.page, x, y), wait);
const cancel = async (page) => {
  await page.locator('#cancelPlanButton').tap();
  await pause(GUARD);
};

const label = async (page) => (await page.locator('#planLabel').isVisible()) ? (await text(page, 'planLabel')).trim() : null;
const price = (string) => {
  const match = /\$([\d,]+)/.exec(string || '');
  return match === null ? null : Number(match[1].replace(/,/g, ''));
};
const isBuildEnabled = (page) => page.locator('#buildButton').isEnabled();

// Presses the button, and returns what was shown and what was paid
const build = async (page) => {
  const shown = await label(page);
  const button = await text(page, 'buildButton');
  const before = await state(page);
  await page.locator('#buildButton').tap();
  await pause(GUARD);
  const after = await state(page);
  return {shown, button, spent: before.funds - after.funds, changed: before.tiles !== after.tiles,
          isGone: await label(page) === null && !await page.locator('#actionBar').isVisible()};
};
const checkBuilt = (name, result, expected) =>
  check(name, result.spent === expected && price(result.shown) === expected && price(result.button) === expected &&
        result.changed && result.isGone, `${result.shown.replace(/\n/g, ' / ')}; paid $${result.spent}`);


async function checkEveryTool(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  await newCity(page);
  await prepareMap(page);

  const costs = {residential: 100, commercial: 100, industrial: 100, coal: 3000, nuclear: 5000, port: 3000,
                 airport: 10000, park: 10, police: 500, fire: 500, stadium: 5000};
  const sizes = {coal: 4, nuclear: 4, port: 4, airport: 6, park: 1, stadium: 4};
  let row = 3;
  for (const tool of Object.keys(BUILDINGS)) {
    const size = sizes[tool] || 3;
    await chooseTool(page, tool);

    await lookAt(page, 20, row);
    let before = await state(page);
    await tapTile(s, 20, row);
    check(`${tool}: marking changes nothing`, isSame(before, await state(page)));
    await picture(page, `tool-${tool}`);
    checkBuilt(`${tool}: costs what the label says`, await build(page), costs[tool]);
    check(`${tool}: stands where the outline was`, await page.evaluate(([x, y, n]) => {
      const {map} = window.oldCity.city;
      const isBuilt = (tx, ty) => map.getTileValue(tx, ty) > 36;
      return isBuilt(x, y) && isBuilt(x + n - 1, y + n - 1) && !isBuilt(x + n, y) && !isBuilt(x - 1, y);
    }, [size > 1 ? 19 : 20, size > 1 ? row - 1 : row, size]));

    // Among trees
    await lookAt(page, 44, row);
    await tapTile(s, 44, row);
    if (tool === 'park') {
      check('park: trees have to be cleared first', !await isBuildEnabled(page) &&
            (await label(page)).includes('先に撤去'), (await label(page)).replace(/\n/g, ' / '));
      await cancel(page);
    } else {
      checkBuilt(`${tool}: clearing trees is included`, await build(page), costs[tool] + size * size);
    }

    // On the river
    await lookAt(page, 62, row);
    before = await state(page);
    await tapTile(s, 62, row);
    check(`${tool}: not on water`, !await isBuildEnabled(page) && (await label(page)).includes('ここには建てられません'));
    await page.locator('#buildButton').tap({force: true});
    await tapTile(s, 62, row);
    check(`${tool}: pressing anyway does nothing`, isSame(before, await state(page)));
    await cancel(page);
    row += size + 2 > 7 ? 9 : 7;
  }

  const prices = {road: [10, 50], rail: [20, 100], wire: [5, 25]};
  for (const tool of Object.keys(prices)) {
    const [land, water] = prices[tool];
    const y = {road: 85, rail: 88, wire: 91}[tool];
    await chooseTool(page, tool);

    await lookAt(page, 20, y);
    const before = await state(page);
    await tapTile(s, 16, y);
    check(`${tool}: the start asks for an end`, (await label(page)).includes('終点を押してください'));
    checkBuilt(`${tool}: one tile`, await build(page), land);
    await tapTile(s, 18, y);
    await tapTile(s, 24, y);
    await picture(page, `tool-${tool}`);
    await cancel(page);
    check(`${tool}: marking and cancelling changes nothing`,
          (await state(page)).funds === before.funds - land);
    await tapTile(s, 14, y);
    await tapTile(s, 18, y);
    check(`${tool}: skips what is there`, (await label(page)).includes('4マス'), await label(page));
    checkBuilt(`${tool}: pays only for the rest`, await build(page), 4 * land);

    await lookAt(page, 40, y);
    await tapTile(s, 37, y);
    await tapTile(s, 42, y);
    checkBuilt(`${tool}: through trees`, await build(page), 6 * land + 3);

    await lookAt(page, 63, y);
    await tapTile(s, 58, y);
    await tapTile(s, 67, y);
    await picture(page, `bridge-${tool}`);
    checkBuilt(`${tool}: across the river`, await build(page), 4 * land + 6 * water);
  }

  // Across the existing road, and through a building
  await lookAt(page, 10, 70);
  await chooseTool(page, 'road');
  await tapTile(s, 10, 67);
  await tapTile(s, 10, 73);
  checkBuilt('road: across another road', await build(page), 60);

  await chooseTool(page, 'residential');
  await lookAt(page, 13, 76);
  await tapTile(s, 13, 73);
  await build(page);
  await chooseTool(page, 'road');
  await tapTile(s, 11, 73);
  await tapTile(s, 15, 73);
  check('road: tells how much is in the way', (await label(page)).includes('3マスは建てられません'),
        (await label(page)).replace(/\n/g, ' / '));
  await picture(page, 'road-blocked');
  checkBuilt('road: pays only for what is built', await build(page), 20);

  // The bulldozer. The corner of the building will do
  await chooseTool(page, 'bulldozer');
  await tapTile(s, 14, 74);
  await picture(page, 'bulldoze-building');
  check('bulldozer: marks the whole building, and says so', (await label(page)).includes('9マス') &&
        (await label(page)).includes('建物1つを含む'), await label(page));
  checkBuilt('bulldozer: a building', await build(page), 10);
  check('bulldozer: nothing remains', await page.evaluate(() => {
    const {map} = window.oldCity.city;
    return [12, 13, 14].every((x) => [72, 73, 74].every((y) => map.getTileValue(x, y) === 0));
  }));
  await lookAt(page, 10, 70);
  // One tile, by pressing it once or twice
  await tapTile(s, 10, 67);
  check('bulldozer: asks for the opposite corner', (await label(page)).includes('対角の角を押してください'));
  checkBuilt('bulldozer: one tile', await build(page), 1);
  await tapTile(s, 10, 68);
  await tapTile(s, 10, 68);
  checkBuilt('bulldozer: one tile, pressed twice', await build(page), 1);
  await tapTile(s, 5, 66);
  check('bulldozer: empty land has nothing to clear', !await isBuildEnabled(page));
  await cancel(page);

  await finish(s, 'every tool');
}


async function checkHandling(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page, touch} = s;
  await newCity(page);
  await prepareMap(page);
  await lookAt(page, 20, 20);
  const placement = () => page.evaluate(() => {
    const p = window.oldCity.placement;
    return {tool: p.tool, start: p.start, end: p.end};
  });
  const pressed = () => page.evaluate(() => [].map.call(document.querySelectorAll('[aria-pressed="true"]'),
                                                         (e) => e.dataset.tool || e.dataset.build).join(' '));

  // Choosing tools
  check('tools: starts with looking', await pressed() === 'view' && !await page.locator('#toolRow').isVisible());
  await page.locator('#toolbar [data-tool="zones"]').tap();
  check('tools: a category starts with its first tool', await pressed() === 'residential zones');
  await page.locator('#toolRow [data-build="industrial"]').tap();
  await page.locator('#toolbar [data-tool="power"]').tap();
  await page.locator('#toolbar [data-tool="zones"]').tap();
  check('tools: a category remembers its last tool', await pressed() === 'industrial zones');
  await page.locator('#toolbar [data-tool="bulldoze"]').tap();
  check('tools: the bulldozer has no row', !await page.locator('#toolRow').isVisible() &&
        (await placement()).tool === 'bulldozer');
  await page.locator('#toolbar [data-tool="view"]').tap();
  check('tools: looking puts the tool away', (await placement()).tool === null);

  // Dragging the map never builds, whatever the tool
  let before = await state(page);
  for (const tool of ['residential', 'road', 'bulldozer', 'park']) {
    await chooseTool(page, tool);
    await touch.gesture([[300, 300]], [[120, 380]]);
    await settled(page);
    check(`${tool}: dragging the map marks nothing`, (await placement()).start === null);
  }
  check('dragging the map builds nothing', isSame(before, await state(page)));

  // Fast double tap
  await chooseTool(page, 'residential');
  await lookAt(page, 20, 20);
  for (const gap of [30, 90, 160]) {
    const point = await screenPoint(page, 20, 20);
    await tapAt(touch, point, gap);
    await tapAt(touch, point);
    check(`double tap with ${gap}ms between: marks, but builds nothing`,
          isSame(before, await state(page)) && await label(page) !== null);
    await cancel(page);
  }
  // Where the button appears
  const low = await page.evaluate(() => {
    const r = document.getElementById('toolRow').getBoundingClientRect();
    return [250, r.top - 30];
  });
  await tapAt(touch, low, 60);
  await tapAt(touch, low);
  check('double tap where the button appears: builds nothing', isSame(before, await state(page)) && await label(page) !== null);
  const box = await page.evaluate(() => {
    const {camera: c, placement: p} = window.oldCity;
    const {left, top, right, bottom} = c.mapToScreen({left: p.start.x - 1, top: p.start.y - 1, right: p.start.x + 2, bottom: p.start.y + 2});
    const bar = document.getElementById('actionBar').getBoundingClientRect();
    return {left, top, right, bottom, bar: bar.top};
  });
  check('a mark behind the button is brought into view', box.bottom <= box.bar, `${Math.round(box.bottom)} <= ${Math.round(box.bar)}`);
  await cancel(page);

  // Pressing the outline builds
  await lookAt(page, 20, 20);
  await tapTile(s, 20, 20);
  await tapTile(s, 21, 21);
  let after = await state(page);
  check('pressing the outline builds', before.funds - after.funds === 100 && await label(page) === null);
  check('the tool stays', (await placement()).tool === 'residential');

  // Expensive ones take the button
  before = after;
  await chooseTool(page, 'coal');
  await lookAt(page, 20, 28);
  await tapTile(s, 20, 28);
  await settled(page);
  await tapTile(s, 20, 28);
  check('pressing the outline of a power plant does not build it', isSame(before, await state(page)) &&
        await label(page) !== null && (await text(page, 'noticeText')).includes('「建てる」'));
  const plant = await build(page);
  checkBuilt('... but the button does', plant, 3000);
  after = await state(page);
  await chooseTool(page, 'residential');
  await lookAt(page, 20, 20);

  // Moving the outline
  before = after;
  await tapTile(s, 24, 20);
  await tapTile(s, 24, 23);
  check('pressing elsewhere moves the outline', (await placement()).start.y === 23);
  let from = await screenPoint(page, 24, 23);
  let c = await camera(page);
  await touch.gesture([from], [[from[0] - 70, from[1] - 100]]);
  let p = await placement();
  check('dragging the outline moves it by whole tiles', p.start.x === 22 && p.start.y === 20, `${p.start.x}, ${p.start.y}`);
  let d = await camera(page);
  check('... and leaves the map in place', near(c.x, d.x, 0.01) && near(c.y, d.y, 0.01));

  // To the edge of the screen
  await pause(GUARD);
  from = await screenPoint(page, 22, 20);
  await touch.send('touchStart', [from]);
  await touch.move([from], [[384, from[1]]]);
  await pause(1200);
  await touch.send('touchEnd', []);
  p = await placement();
  d = await camera(page);
  check('dragging to the edge moves the map along', d.x - c.x > 200 && p.start.x > 35,
        `${Math.round(d.x - c.x)}px, to column ${p.start.x}`);
  check('... and the outline stays on the screen', (await screenPoint(page, p.start.x, p.start.y))[0] < 390);

  // Outside of the outline, the map moves
  await settled(page);
  c = await camera(page);
  await pause(GUARD);
  await touch.gesture([[100, 420]], [[20, 460]], {rest: 150});
  await settled(page);
  d = await camera(page);
  check('dragging elsewhere moves the map', near(c.x - d.x, -80, 0.5) && near(c.y - d.y, 40, 0.5) &&
        (await placement()).start.x === p.start.x);

  // Two fingers, one of them on the outline
  from = await screenPoint(page, p.start.x, p.start.y);
  await touch.gesture([from, [from[0] - 120, from[1]]], [[from[0] + 30, from[1]], [from[0] - 180, from[1]]]);
  await settled(page);
  const zoomed = await camera(page);
  check('two fingers zoom, even on the outline', zoomed.tileSize > 40 && (await placement()).start.x === p.start.x);
  await cancel(page);
  check('none of this built anything', isSame(before, await state(page)));

  // Without money
  await setFunds(page, 99);
  await lookAt(page, 30, 20);
  await tapTile(s, 30, 20);
  check('without money: says so, and refuses', (await label(page)).includes('資金が足りません') && !await isBuildEnabled(page));
  check('without money: the prices tell', await page.locator('#toolRow .tooExpensive').count() === 3);
  await picture(page, 'no-money');
  await setFunds(page, 100);
  await pause(400);
  await page.evaluate(() => { window.oldCity.isStale = true; });
  await pause(400);
  check('the label follows the funds', await isBuildEnabled(page));
  await cancel(page);

  // A surprise between looking and pressing
  await setFunds(page, 5000);
  await tapTile(s, 30, 20);
  await page.evaluate(() => window.oldCity.city.map.setTile(30, 20, 37, 0x3000));
  before = await state(page);
  await page.locator('#buildButton').tap();
  await pause(GUARD);
  check('a different price than shown is never charged', isSame(before, await state(page)) && price(await label(page)) === 101 &&
        (await text(page, 'noticeText')).includes('もう一度'));
  await cancel(page);

  await finish(s, 'handling');
}


async function checkLines(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page, touch} = s;
  await newCity(page);
  await prepareMap(page);
  const before = await state(page);
  const roadAt = (x, y) => page.evaluate(([tx, ty]) => {
    const value = window.oldCity.city.map.getTileValue(tx, ty);
    return value >= 64 && value < 79;
  }, [x, y]);

  // Longer than the screen
  await chooseTool(page, 'road');
  await lookAt(page, 6, 20);
  await tapTile(s, 4, 20);
  for (let i = 0; i < 4; i++)
    await touch.gesture([[340, 300]], [[60, 300]], {steps: 5, rest: 150});
  await settled(page);
  const c = await camera(page);
  await tapTile(s, 36, 24);
  check('line: the map can be moved in between', c.x > 600, `${Math.round(c.x)}px`);
  check('line: longer than the screen', (await label(page)).includes('37マス $370'), await label(page));
  check('line: offers to turn', await page.locator('#turnButton').isVisible());
  await picture(page, 'line-long');
  checkBuilt('line: builds all of it', await build(page), 370);
  check('line: horizontally first, as it is wider', await roadAt(30, 20) && await roadAt(36, 22) && !await roadAt(4, 22));

  // The other way round the corner
  await lookAt(page, 12, 34);
  await tapTile(s, 9, 32);
  await tapTile(s, 14, 37);
  await page.locator('#turnButton').tap();
  await pause(GUARD);
  await picture(page, 'line-turned');
  await tapTile(s, 14, 36);
  checkBuilt('line: the end can be chosen again', await build(page), 100);
  check('line: turned, vertically first', await roadAt(9, 35) && await roadAt(12, 36) && !await roadAt(12, 32));

  // Dragging from the start
  await tapTile(s, 9, 40 - 1);
  await tapTile(s, 14, 39);
  check('line: straight ones have no corner to turn', !await page.locator('#turnButton').isVisible());
  await cancel(page);
  await lookAt(page, 80, 20);
  await tapTile(s, 77, 18);
  const from = await screenPoint(page, 77, 18);
  const to = await screenPoint(page, 82, 21);
  await touch.gesture([from], [to]);
  await pause(GUARD);
  check('line: dragging from the start draws it', (await label(page)).includes('9マス $90'), await label(page));
  const end = await screenPoint(page, 80, 21);
  await touch.gesture([to], [end]);
  await pause(GUARD);
  checkBuilt('line: the end can be dragged', await build(page), 70);

  check('line: nothing else was paid for', before.funds - (await state(page)).funds === 370 + 100 + 70);
  await finish(s, 'lines');
}


// The bulldozer clears a rectangle
async function checkAreas(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page, touch} = s;
  await newCity(page);
  await prepareMap(page);
  const marked = () => page.evaluate(() => {
    const {start, end, plan} = window.oldCity.placement;
    return {start, end, verdict: plan && plan.verdict, buildings: plan && plan.buildings.length};
  });
  const values = (left, top, right, bottom) => page.evaluate(([x1, y1, x2, y2]) => {
    const result = [];
    for (let y = y1; y <= y2; y++)
      for (let x = x1; x <= x2; x++)
        result.push(window.oldCity.city.map.getTileValue(x, y));
    return result;
  }, [left, top, right, bottom]);
  await page.evaluate(() => {
    const {map} = window.oldCity.city;
    map.putZone(56, 26, 244, 3);
    map.putZone(52, 30, 750, 4);
    map.putZone(56, 40, 716, 6);
    // Rubble near them
    map.setTile(58, 34, 44, 0x1000);
    map.setTile(59, 34, 44, 0x1000);
  });
  await chooseTool(page, 'bulldozer');

  // Trees and bare land
  await lookAt(page, 50, 20);
  let before = await state(page);
  await tapTile(s, 47, 16);
  await tapTile(s, 52, 21);
  check('area: only counts what can be cleared', (await label(page)).includes('18マス $18') &&
        !(await label(page)).includes('建物'), await label(page));
  check('area: has no corner to turn', !await page.locator('#turnButton').isVisible());
  check('area: marking changes nothing', isSame(before, await state(page)));
  await picture(page, 'area');

  // Pressing the map moves the corner, wherever it is
  await tapTile(s, 48, 18);
  check('area: pressing inside moves the corner', (await label(page)).includes('6マス $6') &&
        isSame(before, await state(page)), await label(page));
  await tapTile(s, 45, 14);
  check('area: the corner can be on any side', (await label(page)).includes('9マス $9'), await label(page));
  const from = await screenPoint(page, 45, 14);
  const to = await screenPoint(page, 49, 19);
  await touch.gesture([from], [to]);
  await pause(GUARD);
  check('area: the corner can be dragged', (await label(page)).includes('12マス $12'), await label(page));
  await cancel(page);
  check('area: cancelling changes nothing', isSame(before, await state(page)) && (await marked()).start === null);

  // Dragging from the first corner
  await tapTile(s, 47, 16);
  await touch.gesture([await screenPoint(page, 47, 16)], [await screenPoint(page, 49, 18)]);
  await pause(GUARD);
  checkBuilt('area: dragging from the first corner draws it', await build(page), 9);
  check('area: clears exactly that', (await values(46, 15, 50, 19)).join() ===
        [37, 37, 37, 37, 0, 37, 0, 0, 0, 0, 37, 0, 0, 0, 0, 37, 0, 0, 0, 0, 37, 37, 37, 37, 0].join());

  // Buildings, of which some are only partly in the area
  await lookAt(page, 53, 27);
  before = await state(page);
  await tapTile(s, 48, 24);
  await tapTile(s, 56, 29);
  const shown = await label(page);
  check('area: tells how many buildings are in it', shown.includes('建物2つを含む') && (await marked()).buildings === 2,
        shown.replace(/\n/g, ' / '));
  await picture(page, 'area-buildings');
  await tapTile(s, 56, 26);
  await tapTile(s, 56, 29);
  check('area: with buildings, pressing the map never clears it', isSame(before, await state(page)));
  // 12 trees, and the house and the power plant: $1 for blowing each up, and $1 for each of its tiles
  check('area: the label includes the rubble outside of the area', price(shown) === 12 + 10 + 17, shown.replace(/\n/g, ' / '));
  checkBuilt('area: with buildings, the button does', await build(page), 39);
  check('area: buildings partly in it come down altogether, and leave no rubble',
        (await values(50, 24, 58, 33)).every((value) => value === 0));
  check('area: rubble from before stays', (await values(58, 34, 59, 34)).join() === '44,44');
  check('area: others stay', (await values(56, 40, 56, 40))[0] === 716);

  // Land and river
  await lookAt(page, 62, 70);
  await tapTile(s, 57, 68);
  await tapTile(s, 64, 72);
  checkBuilt('area: skips bare land and water', await build(page), 3);
  await tapTile(s, 57, 66);
  await tapTile(s, 60, 68);
  check('area: may have nothing to clear', (await label(page)).includes('撤去できるものがありません') &&
        !await isBuildEnabled(page));
  await cancel(page);

  // Without money
  await setFunds(page, 5);
  await lookAt(page, 44, 50);
  before = await state(page);
  await tapTile(s, 42, 50);
  await tapTile(s, 44, 51);
  check('area: without enough money, says so and refuses', (await label(page)).includes('資金が足りません') &&
        price(await label(page)) === 6 && !await isBuildEnabled(page));
  await picture(page, 'area-no-money');
  await tapTile(s, 43, 51);
  check('area: a smaller one can be paid for', await isBuildEnabled(page));
  await cancel(page);
  check('area: none of this costs anything', isSame(before, await state(page)));

  // All of the map
  await setFunds(page, 1000000);
  await page.evaluate(() => {
    const c = window.oldCity.camera;
    c.tileSize = c.minTileSize;
    c.centreOn(60, 50);
    window.oldCity.needsRender = true;
  });
  await pause(200);
  before = await state(page);
  await tapTile(s, 50, 45);
  const longest = await page.evaluate(() => {
    const g = window.oldCity;
    window.longest = 0;
    g.onFrame = (duration) => { window.longest = Math.max(window.longest, duration); };
    const start = performance.now();
    g.placement.start = {x: 0, y: 0};
    g.placement.setEnd({x: 119, y: 99}, performance.now());
    g.updatePlan();
    return performance.now() - start;
  });
  await pause(1000);
  check('area: all of the map is refused, with the reason', (await label(page)).includes('範囲が広すぎます(1,000マスまで)') &&
        !await isBuildEnabled(page) && isSame(before, await state(page)), await label(page));
  const frame = await page.evaluate(() => window.longest);
  check('area: all of the map does not freeze the game', longest < 100 && frame < 100,
        `${longest.toFixed(1)}ms, longest frame ${frame.toFixed(1)}ms`);
  await picture(page, 'area-too-large');
  await cancel(page);
  await finish(s, 'areas');
}


async function checkInspection(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page, touch} = s;
  await newCity(page);
  await prepareMap(page);
  await lookAt(page, 58, 68);
  const card = async () => (await page.locator('#inspection').isVisible()) ?
    (await text(page, 'inspection')).replace(/\s+/g, ' ') : null;

  await tapTile(s, 59, 70);
  check('inspect: shows all there is to know', /^道路 人口密度 .+ 地価 .+ 犯罪 .+ 公害 .+ 成長 .+$/.test(await card()), await card());
  await picture(page, 'inspect');
  await tapTile(s, 62, 72);
  check('inspect: moves on to another place', (await card()).startsWith('水面'), await card());
  const box = await page.locator('#inspection').boundingBox();
  await tapAt(touch, [box.x + 50, box.y + 30]);
  check('inspect: pressing the card puts it away', await card() === null);
  await pause(GUARD);
  await tapTile(s, 57, 66);
  await touch.gesture([[150, 220]], [[200, 270]]);
  await settled(page);
  check('inspect: so does moving the map', await card() === null);
  await tapTile(s, 57, 66);
  await chooseTool(page, 'road');
  check('inspect: and choosing a tool', await card() === null);
  await finish(s, 'inspection');
}


async function checkAnnouncements(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  await newCity(page);
  check('news: welcomes the player', await text(page, 'noticeText') === 'Old City へようこそ');
  await prepareMap(page);
  const say = (subject, data) => page.evaluate(([m, d]) =>
    window.oldCity.city.simulation._emitEvent('Front-end Message', {subject: m, data: d}), [subject, data]);
  const isShown = () => page.locator('#notice.isShown').isVisible();
  const kind = () => page.evaluate(() => document.getElementById('notice').className);
  await page.evaluate(() => { window.oldCity.notices.dismiss(performance.now()); });

  await say('More residential needed');
  check('news: in Japanese', await text(page, 'noticeText') === '住宅地が足りません' && await isShown());
  await picture(page, 'news-neutral');
  await pause(5600);
  check('news: disappears', !await isShown());
  await say('More residential needed');
  await pause(300);
  check('news: is not repeated right away', !await isShown());
  for (let i = 0; i < 5; i++) {
    await say('Not enough power');
    await pause(1200);
  }
  await pause(300);
  check('news: a power cut that goes on is mentioned once', !await isShown() && await page.evaluate(() =>
    window.oldCity.notices.history.filter((entry) => entry.subject === 'Not enough power')[0].count) === 1);

  await lookAt(page, 30, 30);
  await say('Fire!', {showable: true, x: 90, y: 80});
  await pause(300);
  check('news: a disaster stands out', (await kind()).includes('disaster') && await isShown());
  await picture(page, 'news-disaster');
  await say('Stadium needed');
  check('news: a disaster is not replaced by wishes', await text(page, 'noticeText') === '火災が発生しました');

  // The map works as if nothing were in front of it
  await pause(GUARD);
  const box = await page.locator('#notice').boundingBox();
  const button = await page.locator('#noticeAction').boundingBox();
  check('news: is as wide as its text', box.width < 280, `${Math.round(box.width)}px`);
  check('news: has a button large enough for a finger', button.width >= 44 && button.height >= 44,
        `${Math.round(button.width)}x${Math.round(button.height)}`);
  const under = [box.x + 50, box.y + box.height / 2];
  const was = await camera(page);
  await s.touch.gesture([under], [[under[0] + 60, under[1] + 80]]);
  const is = await camera(page);
  check('news: the map can be dragged from there', near(was.x - is.x, 60, 0.01) && near(was.y - is.y, 80, 0.01));
  await chooseTool(page, 'road');
  const place = await mapPoint(page, ...under);
  await tapAt(s.touch, under, 50);
  const start = await page.evaluate(() => window.oldCity.placement.start);
  check('news: the place behind it can be marked', start !== null && start.x === Math.floor(place.x) &&
        start.y === Math.floor(place.y), JSON.stringify([start, place]));
  await pause(500);
  check('news: what is marked is moved clear of it', await isShown());
  await page.evaluate(() => {
    const {camera: c, placement: p} = window.oldCity;
    c.y = p.start.y * c.tileSize - document.getElementById('notice').getBoundingClientRect().top - 5;
    c.x = p.start.x * c.tileSize - 60;
    window.oldCity.needsRender = true;
  });
  await pause(400);
  check('news: makes way for what is marked', !await isShown());
  await picture(page, 'news-made-way');
  await page.locator('#cancelPlanButton').tap();
  await pause(GUARD);
  check('news: and comes back', await isShown());
  await page.locator('#toolbar [data-tool="view"]').tap();
  await pause(GUARD);

  await page.locator('#noticeAction').tap();
  await settled(page);
  const {centre} = await camera(page);
  check('news: the button shows the place', near(centre.x, 90.5, 0.1) && near(centre.y, 80.5, 0.1), `${centre.x}, ${centre.y}`);
  await pause(300);
  check('news: and puts it away', !await isShown());

  // From the simulation itself
  await page.evaluate(() => {
    const {city} = window.oldCity;
    city.map.putZone(20, 20, 244, 3);
    city.simulation.disasterManager.setFire(1, false);
  });
  check('news: all of it is recorded', await page.evaluate(() => window.oldCity.notices.history.length) >= 4);
  await finish(s, 'announcements');
}


// While the city lives
async function checkLiving(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  await newCity(page);
  await prepareMap(page);
  await page.evaluate(() => { window.oldCity.city.speed = 3; window.oldCity.city.setPaused(false); });
  await lookAt(page, 25, 30);

  let paid = 0;
  let isExact = true;
  for (let i = 0; i < 12; i++) {
    const tool = ['residential', 'road', 'wire', 'industrial'][i % 4];
    await chooseTool(page, tool);
    await tapTile(s, 21 + i % 3 * 4, 26 + Math.floor(i / 3) * 3);
    if (tool === 'road' || tool === 'wire')
      await tapTile(s, 27, 26 + i % 9);
    if (!await isBuildEnabled(page)) {
      await cancel(page);
      continue;
    }
    // Taxes may arrive at any moment, so ask the budget itself
    await page.evaluate(() => {
      const {budget} = window.oldCity.city.simulation;
      const spend = budget.spend;
      window.spent = 0;
      budget.spend = function(amount) { window.spent += amount; spend.call(this, amount); };
      window.restore = () => { budget.spend = spend; };
    });
    const shown = price(await label(page));
    await page.locator('#buildButton').tap();
    await pause(GUARD);
    const spent = await page.evaluate(() => { window.restore(); return window.spent; });
    isExact = isExact && spent === shown;
    paid += spent;
  }
  check('living city: always charged as shown', isExact && paid > 300, `$${paid}`);
  await finish(s, 'living city');
}


// What was built is saved soon, once for everything built in a row
async function checkSaving(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  await newCity(page);
  await prepareMap(page);
  await lookAt(page, 25, 30);
  await page.evaluate(() => {
    const g = window.oldCity;
    const saveCity = g.city.save.bind(g.city);
    const build = g.placement.build.bind(g.placement);
    window.builds = [];
    window.saves = [];
    g.city.save = (screen) => {
      saveCity(screen);
      window.saves.push({time: performance.now(), stored: localStorage.getItem('oldcityGame')});
    };
    g.placement.build = () => {
      window.builds.push(performance.now());
      return build();
    };
    // The one that happens every 30 seconds must not get in between
    g.autoSave.cancel();
    g.autoSave.schedule();
  });

  await chooseTool(page, 'residential');
  for (const x of [22, 25, 28]) {
    await tapTile(s, x, 30);
    await page.locator('#buildButton').tap();
    await pause(GUARD);
  }
  await page.waitForFunction(() => window.saves.length > 0, null, {timeout: 10000}).catch(() => undefined);
  await pause(4000);
  const {builds, isComplete, saves} = await page.evaluate(() => {
    const {map} = window.oldCity.city;
    const zones = [22, 25, 28].map((x) => map.getTileValue(x, 30));
    const last = window.saves[window.saves.length - 1];
    const stored = last && JSON.parse(last.stored).map;
    const saved = stored && [22, 25, 28].map((x) => stored[30 * 120 + x].value & 0x3ff);
    return {builds: window.builds, saves: window.saves.map(({time}) => time),
            isComplete: zones.every((tile) => tile === 244) && String(saved) === String(zones)};
  });
  const last = builds[builds.length - 1];
  check('saving: soon after building, once for three buildings', builds.length === 3 && saves.length === 1 && isComplete &&
        saves[0] - last > 2900 && saves[0] - last < 4500,
        `${builds.length} built in ${((last - builds[0]) / 1000).toFixed(1)}s, ` +
        `saved ${saves.map((time) => ((time - last) / 1000).toFixed(2)).join()}s after the last, complete: ${isComplete}`);
  await finish(s, 'saving');
}


async function checkGrid(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14, {cpu: 4});
  const {page} = s;
  await newCity(page);
  await prepareMap(page);

  // How far the pixels on either side of the edges of a tile are from those in the original, without the grid
  const strengthAt = (x, y) => page.evaluate(([tileX, tileY]) => {
    const {camera: c, view} = window.oldCity;
    const canvas = document.getElementById('map');
    const ratio = canvas.width / c.viewport.width;
    const left = Math.round(tileX * c.tileSize * ratio) - Math.round(c.x * ratio);
    const top = Math.round((tileY + 0.5) * c.tileSize * ratio) - Math.round(c.y * ratio);
    // Reading from the map itself would change how the browser keeps it
    const sample = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
    const read = () => {
      sample.drawImage(canvas, left - 4, top, 8, 1, 0, 0, 8, 1);
      return sample.getImageData(0, 0, 8, 1).data;
    };
    view.render([]);
    const shown = read();
    const paint = view.paintForeground;
    view.paintForeground = () => undefined;
    view.render([]);
    const plain = read();
    view.paintForeground = paint;
    return [0, 1, 2, 3, 4, 5, 6, 7].map((i) => Math.max(...[0, 1, 2].map((n) => Math.abs(shown[4 * i + n] - plain[4 * i + n]))));
  }, [x, y]);
  const isShown = (strength) => strength[3] > 25 || strength[4] > 25;

  await lookAt(page, 53, 70);
  check('grid: not while looking', !isShown(await strengthAt(55, 66)));
  for (const tool of ['road', 'residential', 'bulldozer']) {
    await chooseTool(page, tool);
    check(`grid: shown with the tool ${tool}`, isShown(await strengthAt(55, 66)));
  }
  await lookAt(page, 53, 70);
  for (const [name, x, y] of [['bare land', 55, 66], ['a road', 55, 70], ['trees', 47, 66]]) {
    const strength = await strengthAt(x, y);
    check(`grid: visible on ${name}, and sharp`, Math.max(strength[3], strength[4]) > 60 &&
          strength[0] === 0 && strength[7] === 0 && [1, 2, 5, 6].every((i) => strength[i] > 0), strength.join());
  }
  await lookAt(page, 59, 66);
  check('grid: visible on water', isShown(await strengthAt(62, 66)));
  await lookAt(page, 53, 70, 12);
  check('grid: shown from 12px on', isShown(await strengthAt(55, 66)));

  // While the map moves, with the most lines there can be
  const time = (isOn) => page.evaluate((on) => new Promise((resolve) => {
    const game = window.oldCity;
    const paint = game.view.paintForeground;
    if (!on)
      game.view.paintForeground = () => undefined;
    const work = [], intervals = [];
    game.onFrame = (duration, interval) => {
      game.camera.x += 1;
      game.needsRender = true;
      work.push(duration);
      intervals.push(interval);
      if (work.length === 120) {
        game.onFrame = null;
        game.view.paintForeground = paint;
        resolve([work, intervals].map((list) => list.slice(20).sort((a, b) => a - b)[50]));
      }
    };
  }), isOn);
  const [plainWork, plainInterval] = await time(false);
  const [work, interval] = await time(true);
  // The time between frames includes what the browser does with the lines. That is right at the limit of a frame here, so
  // it says little about the game. See docs/flaky-checks.md
  check('grid: takes the game little time, on a processor slowed down 4 times', work - plainWork < 2,
        `${plainWork.toFixed(1)}ms of work without, ${work.toFixed(1)}ms with; ` +
        `for information, a frame every ${plainInterval.toFixed(1)}ms and ${interval.toFixed(1)}ms`);
  await s.cdp.send('Emulation.setCPUThrottlingRate', {rate: 1});
  await pause(500);
  const [fullSpeedWork, fullSpeedInterval] = await time(true);
  check('grid: keeps the map moving smoothly, at full speed', fullSpeedInterval < 17.5,
        `${fullSpeedWork.toFixed(1)}ms of work every ${fullSpeedInterval.toFixed(1)}ms`);
  await s.cdp.send('Emulation.setCPUThrottlingRate', {rate: 4});

  await lookAt(page, 53, 70, 11);
  check('grid: not on smaller tiles', !isShown(await strengthAt(55, 66)));

  await lookAt(page, 53, 70);
  await page.locator('#menuButton').tap();
  await pause(450);
  await page.locator('#sheetBody button', {hasText: '設定'}).tap();
  await pause(450);
  await page.locator('[data-setting="grid"]').tap();
  check('grid: can be turned off', !isShown(await strengthAt(55, 66)));
  await page.reload();
  await page.locator('#continueButton').tap();
  await chooseTool(page, 'road');
  await lookAt(page, 53, 70);
  check('grid: stays off', !isShown(await strengthAt(55, 66)));
  await finish(s, 'grid');
}


async function measurePlans(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14, {cpu: 4});
  const {page} = s;
  await newCity(page);
  const times = await page.evaluate(() => {
    const {placement} = window.oldCity;
    placement.selectTool('road');
    placement.press({x: 0, y: 0}, 0, false);
    placement.setEnd({x: 119, y: 99}, 0);
    const result = [];
    for (let i = 0; i < 40; i++) {
      const start = performance.now();
      placement.refresh();
      result.push(performance.now() - start);
    }
    placement.selectTool(null);
    return result.sort((a, b) => a - b);
  });
  check('speed: planning the longest possible road, on a processor slowed down 4 times', times[20] < 16,
        `median ${times[20].toFixed(1)}ms, longest ${times[39].toFixed(1)}ms`);

  // The largest area, full of trees or of buildings
  for (const kind of ['trees', 'houses']) {
    const areaTimes = await page.evaluate((what) => {
      const {city, placement} = window.oldCity;
      for (let y = 0; y < 100; y++)
        for (let x = 0; x < 120; x++)
          city.map.setTile(x, y, what === 'trees' ? 37 : 0, what === 'trees' ? 0x3000 : 0);
      for (let y = 1; what === 'houses' && y < 99; y += 3)
        for (let x = 1; x < 119; x += 3)
          city.map.putZone(x, y, 244, 3);
      placement.selectTool('bulldozer');
      placement.press({x: 0, y: 0}, 0, 'none');
      placement.setEnd({x: 39, y: 24}, 0);
      const result = [];
      for (let i = 0; i < 40; i++) {
        const start = performance.now();
        placement.refresh();
        result.push(performance.now() - start);
      }
      const isPlanned = placement.plan.buildCount >= 1000;
      placement.selectTool(null);
      return isPlanned ? result.sort((a, b) => a - b) : null;
    }, kind);
    check(`speed: planning the largest area full of ${kind}, slowed down 4 times`, areaTimes !== null && areaTimes[20] < 25,
          areaTimes && `median ${areaTimes[20].toFixed(1)}ms, longest ${areaTimes[39].toFixed(1)}ms`);
  }
  await finish(s, 'speed');
}


async function checkScreens(browser, url) {
  for (const name of Object.keys(DEVICES)) {
    const s = await open(browser, url, DEVICES[name]);
    const {page} = s;
    await newCity(page);
    await prepareMap(page, 20000);
    await page.evaluate(() => {
      const {map} = window.oldCity.city;
      map.putZone(26, 20, 333 + 4, 3);
      map.putZone(26, 23, 531 + 4, 3);
      map.putZone(26, 26, 639 + 4, 3);
      map.putZone(23, 20, 244, 3);
    });

    // Returns what is wrong with the marks and labels
    const faultsOf = async () => (await checkLayout(page)).concat(await page.evaluate(() => {
      const faults = [];
      const {camera: c, placement: p, marks} = window.oldCity;
      const box = (id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return {name: id, left: r.left, top: r.top, right: r.right, bottom: r.bottom};
      };
      const overlap = (a, b) => a.right > a.left && b.right > b.left &&
        a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const bars = ['topBar', 'toolbar', 'toolRow', 'actionBar', 'pauseButton'].map(box);
      const labels = ['planLabel', 'inspection'].map(box).filter((b) => b.right > b.left);
      let mark = null;
      if (p.plan !== null) {
        const last = p.end || p.start;
        const cells = p.isLine ? [last] : p.plan.cells;
        mark = {name: 'mark', ...c.mapToScreen({left: cells[0].x, top: cells[0].y, right: cells[cells.length - 1].x + 1,
                                                 bottom: cells[cells.length - 1].y + 1})};
      } else if (marks.inspected !== null) {
        const {x, y} = marks.inspected;
        mark = {name: 'mark', ...c.mapToScreen({left: x, top: y, right: x + 1, bottom: y + 1})};
      }
      const things = mark === null ? labels : labels.concat(mark);
      for (const thing of things) {
        for (const bar of bars)
          if (overlap(thing, bar))
            faults.push(`${bar.name} covers ${thing.name}`);
        if (thing.left < -1 || thing.top < -1 || thing.right > innerWidth + 1 || thing.bottom > innerHeight + 1)
          faults.push(`${thing.name} is off screen`);
      }
      if (mark !== null && labels.some((l) => overlap(l, mark)))
        faults.push('the label covers the mark');
      if (labels.length === 0)
        faults.push('no label');
      return faults;
    }));
    const report = async (what) => {
      const faults = await faultsOf();
      check(`${name}: ${what}`, faults.length === 0, faults.join('; '));
      await picture(page, `${name}-${what.replace(/\W+/g, '-')}`);
    };

    const view = (await camera(page)).viewport;
    const corners = [[view.left + 20, view.top + 20], [view.right - 20, view.top + 70],
                     [view.left + 20, view.bottom - 20], [view.right - 70, view.bottom - 20]];
    await lookAt(page, 24, 22);
    await tapTile(s, 25, 21);
    await report('inspecting');
    for (const [i, corner] of corners.entries()) {
      await lookAt(page, 24, 22);
      await tapAt(s.touch, corner);
      await report(`inspecting at corner ${i}`);
    }

    for (const tool of ['residential', 'road', 'airport', 'stadium', 'nuclear', 'bulldozer']) {
      await chooseTool(page, tool);
      await lookAt(page, 21, 24);
      await tapTile(s, 21, 24);
      await settled(page);
      await report(tool);
      await cancel(page);
      const clear = await page.evaluate(() => window.oldCity.camera.getClearArea());
      const barTop = await page.evaluate(() => document.getElementById('buildArea').getBoundingClientRect().bottom);
      for (const [i, corner] of [[view.left + 20, clear.top + 20], [view.right - 20, clear.top + 70],
                                 [view.left + 20, barTop - 20], [view.right - 20, barTop - 90]].entries()) {
        if (tool === 'airport' && name.startsWith('landscape'))
          continue; // Higher than the space there is
        await lookAt(page, 80, 30);
        await tapAt(s.touch, corner);
        await settled(page);
        await pause(50);
        await report(`${tool} at corner ${i}`);
        await cancel(page);
      }
    }

    await chooseTool(page, 'road');
    await lookAt(page, 80, 40);
    const across = name.startsWith('landscape') ? 2 : 4;
    await tapTile(s, 77, 40 - across);
    await tapTile(s, 82, 40);
    await report('road with a corner');
    await cancel(page);
    await chooseTool(page, 'bulldozer');
    await lookAt(page, 24, 24);
    await tapTile(s, 22, 24 - across);
    await tapTile(s, 27, 24);
    await report('area');
    await cancel(page);
    await chooseTool(page, 'road');
    await lookAt(page, 80, 40);
    await setFunds(page, 5);
    await tapTile(s, 78, 39);
    await report('no money');
    await cancel(page);
    await finish(s, name);
  }
}


run(async (browser, url) => {
  await checkEveryTool(browser, url);
  await checkHandling(browser, url);
  await checkLines(browser, url);
  await checkAreas(browser, url);
  await checkInspection(browser, url);
  await checkAnnouncements(browser, url);
  await checkLiving(browser, url);
  await checkSaving(browser, url);
  await checkGrid(browser, url);
  await measurePlans(browser, url);
  await checkScreens(browser, url);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
