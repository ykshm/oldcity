/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Plays a city for more than twenty years, by pressing what a player would press. See README.md

const {DEVICES, check, finish, newCity, open, pause, picture, run, text} = require('./common.cjs');

const GUARD = 450; // ms for which some presses are ignored after the last one
const CATEGORIES = {residential: 'zones', commercial: 'zones', industrial: 'zones', coal: 'power', nuclear: 'power',
                    police: 'facilities', fire: 'facilities', road: 'transport', wire: 'power'};
const COLUMNS = 8;
const WIDTH = 4 + 3 * COLUMNS + 5;
const HEIGHT = 16;

// The top left corner of land for the city, without water. Null if there is none
const findLand = (page) => page.evaluate(([width, height]) => {
  const {map} = window.oldCity.city;
  const isLand = (x, y) => {
    const tile = map.getTileValue(x, y);
    return tile === 0 || tile >= 21 && tile <= 43;
  };
  const isFree = (left, top) => {
    for (let y = top; y < top + height; y++)
      for (let x = left; x < left + width; x++)
        if (!isLand(x, y))
          return false;
    return true;
  };
  for (let top = 2; top + height < map.height - 2; top += 2)
    for (let left = 2; left + width < map.width - 2; left += 2)
      if (isFree(left, top))
        return [left, top];
  return null;
}, [WIDTH, HEIGHT]);

const press = async ({page, touch}, x, y) => {
  const point = await page.evaluate(([mx, my]) => {
    const c = window.oldCity.camera;
    c.tileSize = 24;
    c.centreOn(mx, my);
    const p = c.mapToScreen({left: mx + 0.5, top: my + 0.5, right: 0, bottom: 0});
    return [p.left, p.top];
  }, [x, y]);
  await touch.gesture([point], [point], {steps: 1});
  await pause(GUARD);
};

const status = (page) => page.evaluate(() => {
  const {city} = window.oldCity;
  return {funds: city.funds, population: city.population, year: city.date.year};
});

// Returns what was paid
const build = async (s, tool, ...places) => {
  const {page} = s;
  const category = page.locator(`#toolbar [data-tool="${CATEGORIES[tool]}"]`);
  if (await category.getAttribute('aria-pressed') !== 'true')
    await category.tap();
  await page.locator(`#toolRow [data-build="${tool}"]`).tap();
  for (const [x, y] of places)
    await press(s, x, y);
  const {funds} = await status(page);
  await page.locator('#buildButton').tap({timeout: 5000});
  await pause(GUARD);
  return funds - (await status(page)).funds;
};
const putToolsAway = (page) => page.locator('#toolbar [data-tool="view"]').tap();

const openFromMenu = async (page, label) => {
  await page.locator('#menuButton').tap();
  await pause(GUARD);
  await page.locator('#sheetBody button', {hasText: new RegExp(`^${label}$`)}).tap();
  await pause(GUARD);
};
const closeSheet = async (page) => {
  await page.locator('#sheetClose').tap();
  await pause(GUARD);
};
// The speeds are in the menu itself
const setSpeed = async (page, label) => {
  await openFromMenu(page, label);
  await closeSheet(page);
};
const toggleAutoBudget = async (page) => {
  await openFromMenu(page, '設定');
  await page.locator('[data-setting="autoBudget"]').tap();
  await closeSheet(page);
};

const history = [];
const describeHistory = () => history.map((h) => `${h.year}: ${h.population}`).join(', ');
const budgets = []; // The years in which one was decided on
let celebrations = 0;
const gifts = []; // What the city was given. None of it is built

// Lets time pass until the given year, answering whatever comes up
async function playUntil({page}, year) {
  // The budget of a new year comes up shortly after the year begins
  let looks = 0;
  for (;;) {
    const now = await status(page);
    if (history.length === 0 || history[history.length - 1].year !== now.year)
      history.push(now);
    const sheet = await page.evaluate(() => window.oldCity.sheets.sheet.current);
    if (sheet === 'budget' || sheet === 'congratulations') {
      await pause(GUARD);
      await page.locator('#sheetFooter .primary').tap();
      if (sheet === 'budget')
        budgets.push(now.year);
      else
        celebrations++;
      await pause(GUARD);
    } else if (sheet === 'gift') {
      await pause(GUARD);
      gifts.push(await text(page, 'sheetTitle'));
      await page.locator('#sheetFooter button', {hasText: '後で'}).tap();
      await pause(GUARD);
    } else if (now.year >= year && ++looks === 5) {
      return;
    }
    await pause(200);
  }
}


run(async (browser, url) => {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  await newCity(page);
  let land = await findLand(page);
  for (let i = 0; land === null && i < 30; i++) {
    await openFromMenu(page, '新しい都市');
    await page.locator('#startCityButton').tap();
    await pause(GUARD);
    land = await findLand(page);
  }
  const [left, top] = land;
  const showTown = () => page.evaluate(([x, y]) => {
    window.oldCity.camera.tileSize = 14;
    window.oldCity.camera.centreOn(x, y);
  }, [left + 14, top + 7]);

  // Two bands, each of a road between two rows of zones. The zones pass on the power, except across the road
  await setSpeed(page, '停止');
  const zonesLeft = left + 4;
  const right = zonesLeft + 3 * COLUMNS;
  let paid = await build(s, 'coal', [left + 1, top + 1]);
  const kinds = ['residential', 'industrial', 'residential', 'commercial', 'residential', 'industrial', 'residential', 'residential'];
  for (const y of [top, top + 7]) {
    paid += await build(s, 'road', [zonesLeft, y + 3], [right, y + 3]);
    paid += await build(s, 'wire', [zonesLeft + 1, y + 3]);
    for (let column = 0; column < COLUMNS; column++) {
      paid += await build(s, kinds[column], [zonesLeft + 3 * column + 1, y + 1]);
      paid += await build(s, kinds[(column + 3) % COLUMNS], [zonesLeft + 3 * column + 1, y + 5]);
    }
  }
  paid += await build(s, 'road', [right, top + 3], [right, top + 10]);
  check('play: a town is built by hand', paid > 6000 && paid < 9000, `$${paid}`);
  await putToolsAway(page);
  await setSpeed(page, '速い');

  await playUntil(s, 1903);
  const early = await status(page);
  check('play: people move in', early.population > 0, JSON.stringify(early));
  await showTown();
  await picture(page, 'play-1903');
  await build(s, 'police', [left + 1, top + 6]);
  await build(s, 'fire', [left + 1, top + 9]);
  await putToolsAway(page);

  // Budgets by hand for a few years
  await toggleAutoBudget(page);
  await playUntil(s, 1907);
  check('play: the budget comes up every year', [1904, 1905, 1906].every((year) => budgets.filter((y) => y === year).length === 1),
        budgets.join(', '));
  await toggleAutoBudget(page);

  await openFromMenu(page, '予算');
  await picture(page, 'play-budget');
  await page.locator('button[aria-label="税率を1下げる"]').tap();
  await page.locator('#sheetFooter .primary').tap();
  await pause(GUARD);
  check('play: the tax is changed', await page.evaluate(() => window.oldCity.city.simulation.budget.cityTax) === 6);

  await playUntil(s, 1910);
  await openFromMenu(page, '都市の状況');
  await picture(page, 'play-status');
  check('play: the state of the city is shown', (await text(page, 'sheetBody')).includes('市民の支持'));
  await closeSheet(page);

  // Leaving and coming back
  const left1910 = await status(page);
  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  const resumed = await status(page);
  check('play: the city is still there after leaving', Math.abs(resumed.funds - left1910.funds) < 1000 &&
        resumed.year - left1910.year <= 1 &&
        Math.abs(resumed.population - left1910.population) <= left1910.population * 0.3, JSON.stringify([left1910, resumed]));

  await playUntil(s, 1914);
  const grown = await status(page);
  check('play: the city has grown', grown.population > early.population && grown.population >= 2000 && celebrations > 0,
        describeHistory());
  await showTown();
  await picture(page, 'play-1914');

  // One disaster a year. The meltdown takes a nuclear power plant
  const disasters = ['fire', 'flood', 'tornado', 'crash', 'monster', 'meltdown', 'earthquake'];
  for (let i = 0; i < disasters.length; i++) {
    if (disasters[i] === 'meltdown') {
      if ((await status(page)).funds < 6000)
        await page.evaluate(() => window.oldCity.city.simulation.budget.setFunds(6000));
      const spent = await build(s, 'nuclear', [left + 1, top + 13]);
      check('play: a nuclear power plant is built', spent >= 5000, `$${spent}`);
      await putToolsAway(page);
    }
    await openFromMenu(page, '災害');
    await page.locator(`[data-disaster="${disasters[i]}"]`).tap();
    await page.locator('#sheetFooter button').tap();
    await pause(GUARD);
    await page.locator('#confirmButton').tap();
    await pause(1500);
    const notice = await text(page, 'noticeText');
    check(`play: ${disasters[i]} is answered`, notice !== '', notice);
    await picture(page, `play-${disasters[i]}`);
    await playUntil(s, 1915 + i);
  }
  await openFromMenu(page, 'お知らせの履歴');
  await picture(page, 'play-history');
  await closeSheet(page);

  await playUntil(s, 1923);
  const end = await status(page);
  check('play: time goes on after 23 years', end.year >= 1923, describeHistory());
  await showTown();
  await picture(page, 'play-1923');
  check('play: the city is given something, without a visit to the settings', gifts.length > 0, gifts.join(', '));
  console.log(`     ${budgets.length} budgets, ${celebrations} celebrations, $${end.funds}`);
  await finish(s, 'play');
});
