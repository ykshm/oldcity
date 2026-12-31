/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Zooming the map with the wheel of a mouse, on a simulated computer. See README.md

const {camera, check, finish, mapPoint, near, newCity, open, pause, picture, run, settled} = require('./common.cjs');

const COMPUTER = {width: 1100, height: 520, scale: 1};
const NOTCH = 100;
const GUARD = 380; // ms after which a press isn't taken for the second half of a double one

const lookAt = (page, x, y, tileSize) => page.evaluate(([cx, cy, size]) => {
  const c = window.oldCity.camera;
  c.tileSize = size;
  c.centreOn(cx, cy);
  window.oldCity.needsRender = true;
}, [x, y, tileSize]);
const isSame = (a, b) => a.x === b.x && a.y === b.y && a.tileSize === b.tileSize;
const show = ({x, y, tileSize}) => `${x.toFixed(2)}, ${y.toFixed(2)}, ${tileSize.toFixed(2)}`;
const placement = (page) => page.evaluate(() => {
  const {end, plan, start, tool} = window.oldCity.placement;
  return JSON.stringify({cells: plan && plan.cells.length, end, start, tool});
});
const pageState = (page) => page.evaluate(() => [window.visualViewport.scale, window.innerWidth, window.innerHeight,
  window.devicePixelRatio, window.scrollX, window.scrollY, document.getElementById('app').scrollTop].join());


async function checkWheel(browser, url) {
  const s = await open(browser, url, COMPUTER, {isMobile: false});
  const {page} = s;
  await newCity(page);
  await page.evaluate(() => {
    const {city} = window.oldCity;
    city.setPaused(true);
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 120; x++)
        city.map.setTile(x, y, 0, 0);
    window.wheels = [];
    // After the listeners of the page itself
    window.addEventListener('wheel', (e) => window.wheels.push(e.defaultPrevented));
  });
  // The events arrive some time after they were sent
  const turn = async (deltaY, deltaX = 0) => {
    const count = await page.evaluate(() => window.wheels.length);
    await page.mouse.wheel(deltaX, deltaY);
    await page.waitForFunction((n) => window.wheels.length > n, count, {timeout: 5000});
  };
  const pageBefore = await pageState(page);
  const [px, py] = [760, 190];

  // Larger and smaller, around the pointer
  await lookAt(page, 60, 50, 24);
  await page.mouse.move(px, py);
  const place = await mapPoint(page, px, py);
  const isThere = async () => {
    const now = await mapPoint(page, px, py);
    return near(now.x, place.x, 0.001) && near(now.y, place.y, 0.001);
  };
  await turn(-NOTCH);
  let c = await camera(page);
  check('wheel: away from oneself makes the map larger', near(c.tileSize, 24 * 1.2, 0.001), show(c));
  check('wheel: the place under the pointer stays there', await isThere());
  await settled(page);
  check('wheel: nothing moves afterwards', isSame(await camera(page), c));
  await turn(NOTCH);
  await turn(NOTCH);
  c = await camera(page);
  check('wheel: towards oneself makes it smaller', near(c.tileSize, 24 / 1.2, 0.001), show(c));
  check('wheel: the place under the pointer still stays there', await isThere());
  await turn(-NOTCH / 4);
  check('wheel: a small turn does little', near((await camera(page)).tileSize, 20 * Math.pow(1.2, 0.25), 0.001) &&
        await isThere());
  c = await camera(page);
  await turn(0, NOTCH);
  check('wheel: sideways does nothing', isSame(await camera(page), c));

  // Pinching on a trackpad
  await page.keyboard.down('Control');
  await turn(-10);
  check('trackpad: pinching zooms by as much as the fingers spread',
        near((await camera(page)).tileSize, c.tileSize * Math.exp(0.1), 0.001) && await isThere());
  c = await camera(page);
  await turn(NOTCH);
  check('wheel: the Ctrl key makes no difference', near((await camera(page)).tileSize, c.tileSize / 1.2, 0.001));
  await page.keyboard.up('Control');

  // The limits
  await lookAt(page, 60, 50, 24);
  let isWithin = true;
  const turnMany = async (deltaY) => {
    for (let i = 0; i < 14; i++) {
      await turn(deltaY);
      isWithin = isWithin && await page.evaluate(() => window.oldCity.camera.isWithinRange);
    }
  };
  await turnMany(-NOTCH);
  c = await camera(page);
  check('limits: stops at 48px', c.tileSize === 48, show(c));
  await page.mouse.move(100, 400);
  await turn(-NOTCH);
  check('limits: turning on changes nothing', isSame(await camera(page), c));
  await page.waitForTimeout(100);
  await picture(page, 'wheel-largest');
  await turnMany(NOTCH);
  c = await camera(page);
  check('limits: stops when the whole map fits', c.tileSize === c.min, show(c));
  await page.mouse.move(px, py);
  await turn(NOTCH);
  await settled(page);
  check('limits: turning on changes nothing there either', isSame(await camera(page), c));
  check('limits: the map stays within its limits all the way', isWithin);
  await page.waitForTimeout(100);
  await picture(page, 'wheel-smallest');

  // What is marked stays marked
  const mark = async (name, prepare) => {
    await lookAt(page, 60, 50, 24);
    await prepare();
    await settled(page);
    const before = await placement(page);
    const size = (await camera(page)).tileSize;
    await page.mouse.move(px, py);
    const held = await mapPoint(page, px, py);
    await turn(-NOTCH);
    const after = await mapPoint(page, px, py);
    await settled(page);
    await page.waitForTimeout(100);
    await picture(page, `wheel-${name}`);
    check(`${name}: stays marked while the map is zoomed`, JSON.parse(before).start !== null &&
          await placement(page) === before && near((await camera(page)).tileSize, size * 1.2, 0.001) &&
          near(held.x, after.x, 0.001) && near(held.y, after.y, 0.001), before);
  };
  const press = async (x, y) => {
    await pause(GUARD);
    await page.mouse.click(x, y);
  };
  await mark('building', async () => {
    await page.locator('#toolbar [data-tool="zones"]').click();
    await page.locator('#toolRow [data-build="residential"]').click();
    await press(500, 200);
  });
  await page.locator('#cancelPlanButton').click();
  await mark('line', async () => {
    await page.locator('#toolbar [data-tool="transport"]').click();
    await page.locator('#toolRow [data-build="road"]').click();
    await press(500, 200);
  });
  // Its other end
  await press(700, 200);
  check('line: can be finished after zooming', JSON.parse(await placement(page)).end !== null, await placement(page));
  await settled(page);
  await page.locator('#cancelPlanButton').click();
  await mark('gift', () => page.evaluate(() => {
    window.oldCity.city.canPlaceGift = () => true;
    window.oldCity.placeGift('police-hq');
  }));
  await page.locator('#cancelPlanButton').click();
  await pause(GUARD);

  // While the mouse drags the map
  await page.locator('#toolbar [data-tool="view"]').click();
  await lookAt(page, 60, 50, 24);
  await page.mouse.move(500, 250);
  await page.mouse.down();
  await page.mouse.move(540, 260);
  const held = await mapPoint(page, 540, 260);
  await turn(-NOTCH);
  await page.mouse.move(600, 220);
  const after = await mapPoint(page, 600, 220);
  await page.mouse.up();
  check('drag: goes on from there after zooming', near(held.x, after.x, 0.001) && near(held.y, after.y, 0.001));

  // Saving treats it like fingers on the map
  await settled(page);
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    const g = window.oldCity;
    const original = g.city.save.bind(g.city);
    window.saves = [];
    g.city.save = (screen) => {
      window.saves.push([g.gestures.isActive(), screen.tileSize]);
      original(screen);
    };
    window.wasActive = [];
    addEventListener('wheel', () => window.wasActive.push(g.gestures.isActive()));
    g.hasUnsavedChanges = false;
  });
  await turn(-NOTCH / 2);
  await page.evaluate(() => window.oldCity.autoSave.schedule(0));
  await page.waitForFunction(() => window.saves.length > 0, null, {timeout: 5000});
  const saves = await page.evaluate(() => window.saves);
  check('saving: waits until the wheel is at rest, and keeps the size', await page.evaluate(() => window.wasActive.join()) === 'true' &&
        saves.length === 1 && !saves[0][0] && saves[0][1] === (await camera(page)).tileSize, JSON.stringify(saves));

  // The bars
  c = await camera(page);
  for (const id of ['topBar', 'toolbar']) {
    const box = await page.locator('#' + id).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await turn(-NOTCH);
  }
  check('bars: the wheel does nothing there', isSame(await camera(page), c));

  // Only what scrolls or zooms the page is kept from the browser
  check('page: every turn over the map was kept from the browser',
        await page.evaluate(() => window.wheels.slice(0, -2).every((isPrevented) => isPrevented)));

  // A sheet
  await page.locator('#menuButton').click();
  await page.waitForFunction(() => window.oldCity.sheets.isOpen);
  await pause(400);
  c = await camera(page);
  const body = await page.locator('#sheetBody').boundingBox();
  await page.mouse.move(body.x + body.width / 2, body.y + body.height / 2);
  const scrolled = () => page.evaluate(() => document.getElementById('sheetBody').scrollTop);
  check('sheet: has something to scroll', await page.evaluate(() => {
    const e = document.getElementById('sheetBody');
    return e.scrollTop === 0 && e.scrollHeight > e.clientHeight;
  }));
  await turn(NOTCH);
  await pause(400);
  const depth = await scrolled();
  check('sheet: the wheel scrolls it', depth > 0, `${depth}px`);
  await turn(5000);
  await turn(NOTCH);
  await page.mouse.move(20, 200); // Beside the sheet
  await turn(-NOTCH);
  await pause(400);
  check('sheet: the map stays as it is', isSame(await camera(page), c));
  await page.keyboard.down('Control');
  await page.mouse.move(body.x + body.width / 2, body.y + body.height / 2);
  await turn(-NOTCH);
  await page.keyboard.up('Control');
  check('sheet: the Ctrl key does not zoom the page',
        await page.evaluate(() => window.wheels[window.wheels.length - 1]) && isSame(await camera(page), c));
  await picture(page, 'wheel-sheet');

  await pause(200);
  const pageAfter = await pageState(page);
  check('page: neither zooms nor scrolls', pageAfter === pageBefore, pageAfter);
  await finish(s, 'wheel');
}


run(checkWheel);
