/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Earthquakes: the menu, the announcement, the damage, and the shaking of the map. See README.md

const {DEVICES, buildTown, camera, check, checkLayout, finish, near, newCity, open, pause, picture, run, settled,
       text} = require('./common.cjs');

const GUARD = 450; // ms for which the game ignores presses after some of them
const SHAKE = 1000; // ms

const countDamage = (page) => page.evaluate(() => {
  const {map} = window.oldCity.city;
  let fires = 0, rubble = 0;
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const value = map.getTileValue(x, y);
      fires += value >= 56 && value <= 63 ? 1 : 0;
      rubble += value >= 44 && value <= 47 ? 1 : 0;
    }
  return {fires, rubble};
});

// Keeps a record of how far the picture of the map was from its place, in window.offsets
const watchOffsets = (page) => page.evaluate(() => {
  const {view} = window.oldCity;
  const {render} = view;
  window.offsets = [];
  view.render = (sprites, offset) => {
    window.offsets.push([offset.x, offset.y]);
    render.call(view, sprites, offset);
  };
});
const takeOffsets = (page) => page.evaluate(() => window.offsets.splice(0));
const isStill = ([x, y]) => x === 0 && y === 0;
const isSame = (a, b) => a.x === b.x && a.y === b.y && a.tileSize === b.tileSize;

const start = async (browser, url, options) => {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  await page.emulateMedia(options);
  await newCity(page);
  await page.evaluate(() => window.oldCity.city.setPaused(true));
  await buildTown(page);
  await page.evaluate(() => {
    // Where the simulation would find it to be
    window.oldCity.city.map.cityCentreX = 56;
    window.oldCity.city.map.cityCentreY = 48;
  });
  await watchOffsets(page);
  return s;
};

const quake = async (page) => {
  await page.locator('#menuButton').tap();
  await page.locator('#sheetBody button', {hasText: '災害'}).first().tap();
  await pause(GUARD);
  await page.locator('[data-disaster="earthquake"]').tap();
  await picture(page, 'sheet');
  const faults = await checkLayout(page);
  check('the sheet: everything fits', faults.length === 0, faults.join('; '));
  await page.locator('#sheetFooter .danger').tap();
  await pause(GUARD);
  check('the question names it', (await page.locator('#confirmationBox').innerText()).includes('地震を起こしますか'));
  await picture(page, 'confirm');
  await page.locator('#confirmButton').tap();
};


async function checkQuake(browser, url) {
  const s = await start(browser, url, {});
  const {page, touch} = s;
  await picture(page, 'before');
  const before = await countDamage(page);
  await takeOffsets(page);
  await quake(page);
  await pause(120);
  await picture(page, 'shaking');
  await settled(page);
  check('the announcement appears', await text(page, 'noticeText') === '大地震が発生しました', await text(page, 'noticeText'));
  const {centre} = await camera(page);
  check('the map shows the middle of the city', near(centre.x, 56.5, 1) && near(centre.y, 48.5, 3), JSON.stringify(centre));
  await pause(SHAKE);
  const offsets = await takeOffsets(page);
  const furthest = Math.max(...offsets.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
  check('the map shakes, but not far', furthest > 2 && furthest <= 6, `${furthest.toFixed(1)}px`);
  check('and stops', isStill(offsets[offsets.length - 1]));
  const damage = await countDamage(page);
  check('there are fires and rubble', damage.fires > before.fires && damage.rubble > before.rubble, JSON.stringify(damage));
  await pause(300);
  await picture(page, 'after');

  // From here on the camera stays where it is
  const place = await camera(page);
  const during = await page.evaluate(async () => {
    const game = window.oldCity;
    const canvas = document.getElementById('map');
    game.city.startDisaster('earthquake');
    await new Promise((resolve) => setTimeout(resolve, 200));
    const isActive = game.gestures.isActive();
    const last = window.offsets[window.offsets.length - 1];
    game.save();
    const {screen} = JSON.parse(localStorage.getItem('oldcityGame'));
    const centre = game.camera.getCentre();
    await new Promise((resolve) => setTimeout(resolve, 1100));
    // What is on the screen now, and what it should be
    const picture = canvas.toDataURL();
    game.view.render(game.city.getSpritesToPaint(), {x: 0, y: 0});
    const isBack = picture === canvas.toDataURL();
    game.view.render(game.city.getSpritesToPaint(), {x: 1, y: 0});
    return {isActive, isBack, isSaved: screen.centreX === centre.x && screen.centreY === centre.y, last,
            wouldDiffer: picture !== canvas.toDataURL()};
  });
  check('shaking: is not taken for the player moving the map', !during.isActive && !isStill(during.last), during.last.join());
  check('shaking: the position is saved without it', during.isSaved);
  check('afterwards: the camera is exactly where it was', isSame(await camera(page), place));
  check('afterwards: so is the picture', during.isBack && during.wouldDiffer);

  // Moving the map while it shakes
  await page.evaluate(() => { window.oldCity.city.startDisaster('earthquake'); });
  await takeOffsets(page);
  await touch.gesture([[200, 300]], [[140, 260]], {steps: 10, rest: 120});
  check('shaking: the map can be moved', !(await takeOffsets(page)).every(isStill));
  await settled(page);
  const moved = await camera(page);
  check('shaking: it follows the finger', near(moved.x - place.x, 60, 12) && near(moved.y - place.y, 40, 12),
        `${moved.x - place.x}, ${moved.y - place.y}`);
  await pause(SHAKE);

  // The announcement leads there, and stays in the history
  await page.evaluate(() => { window.oldCity.camera.centreOn(10, 10); });
  await page.locator('#noticeAction').tap();
  await settled(page);
  const there = (await camera(page)).centre;
  check('pressing the announcement leads there', near(there.x, 56.5, 1) && near(there.y, 48.5, 3), JSON.stringify(there));
  await page.locator('#menuButton').tap();
  await page.locator('#sheetBody button', {hasText: 'お知らせの履歴'}).tap();
  await pause(GUARD);
  check('it is in the history', (await page.locator('#sheetBody').innerText()).includes('大地震が発生しました'));
  await page.locator('#sheetClose').tap();
  await pause(GUARD);

  // Resuming
  const last = await countDamage(page);
  await page.evaluate(() => window.oldCity.save());
  await page.reload();
  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await pause(300);
  await page.evaluate(() => window.oldCity.city.setPaused(true));
  const resumed = await countDamage(page);
  check('resuming: the damage is still there', resumed.fires === last.fires && resumed.rubble === last.rubble,
        JSON.stringify(resumed));
  await finish(s, 'earthquake');
}


async function checkRandom(browser, url) {
  const s = await start(browser, url, {});
  const {page} = s;
  await takeOffsets(page);
  const count = await page.evaluate(() => {
    const {disasterManager, _census} = window.oldCity.city.simulation;
    const {random} = Math;
    const dice = [0, 6.5 / 9];
    Math.random = () => dice.length > 0 ? dice.shift() : random();
    disasterManager.disastersEnabled = true;
    disasterManager.doDisasters(_census);
    Math.random = random;
    return window.oldCity.notices.history[0].subject;
  });
  await pause(200);
  check('by itself: it is announced', count === 'Earthquake' && await text(page, 'noticeText') === '大地震が発生しました');
  check('by itself: the map shakes', !(await takeOffsets(page)).every(isStill));
  await finish(s, 'random');
}


async function checkReducedMotion(browser, url) {
  const s = await start(browser, url, {reducedMotion: 'reduce'});
  const {page} = s;
  await quake(page);
  await pause(SHAKE);
  const offsets = await takeOffsets(page);
  check('less motion: the map does not shake', offsets.length > 0 && offsets.every(isStill), `${offsets.length} frames`);
  const {fires, rubble} = await countDamage(page);
  check('less motion: the earthquake happens all the same', fires > 0 && rubble > 0 &&
        await text(page, 'noticeText') === '大地震が発生しました');
  await finish(s, 'less motion');
}


run(async (browser, url) => {
  await checkQuake(browser, url);
  await checkRandom(browser, url);
  await checkReducedMotion(browser, url);
});
