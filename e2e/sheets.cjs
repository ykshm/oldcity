/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The menu, the budget and the other sheets, and making a new city. See README.md

const {DEVICES, buildTown, camera, check, checkLayout, finish, near, newCity, open, pause, picture, run, settled, text} =
  require('./common.cjs');

const GUARD = 450; // ms for which a sheet that just opened, and the map after it closed, ignore presses
const SLIDERS = {taxRate: '税率', road: '道路・線路', police: '警察', fire: '消防'};

const openPage = (page) => page.evaluate(() => window.oldCity.sheets.sheet.current);
const waitForPage = async (page, name, timeout = 30000) => {
  await page.waitForFunction((n) => window.oldCity.sheets.sheet.current === n, name, {timeout});
  await pause(GUARD);
};
const closeSheet = async (page) => {
  await page.locator('#sheetClose').tap();
  await pause(GUARD);
};
const openMenu = async (page) => {
  await page.locator('#menuButton').tap();
  await waitForPage(page, 'menu');
};
const MENU = {budget: '予算', status: '都市の状況', disasters: '災害', history: 'お知らせの履歴', settings: '設定'};
const openFromMenu = async (page, name) => {
  await openMenu(page);
  await page.locator('#sheetBody button', {hasText: new RegExp(`^${MENU[name]}$`)}).tap();
  await waitForPage(page, name);
};

const slider = (page, name) => page.locator(`[role="slider"][aria-label="${SLIDERS[name]}"]`);
const valueOf = async (page, name) => Number(await slider(page, name).getAttribute('aria-valuenow'));
const step = (page, name, up) => page.locator(`button[aria-label="${SLIDERS[name]}を1${up ? '上げる' : '下げる'}"]`).tap();
const press = async (page, label) => {
  await page.locator('#sheetFooter button', {hasText: label}).tap();
  await pause(GUARD);
};
// Slides the knob to a share of the line's length
const slide = async ({page, touch}, name, share) => {
  await slider(page, name).scrollIntoViewIfNeeded();
  const from = await slider(page, name).locator('.sliderKnob').boundingBox();
  const track = await slider(page, name).locator('.sliderTrack').boundingBox();
  const y = from.y + from.height / 2;
  await touch.gesture([[from.x + from.width / 2, y]], [[track.x + track.width * share, y]], {steps: 8});
  // Once Playwright has taken a picture, Chromium makes no click of a tap that follows a drag at once. Without pictures it
  // does, as before the first one
  await pause(GUARD);
};

const amount = (string) => Number(string.replace('−', '-').replace(/[^\d-]/g, ''));
const summary = async (page) => {
  const [income, spending, balance, after] = (await page.locator('.summary dd').allInnerTexts()).map(amount);
  return {income, spending, balance, after};
};
const budget = (page) => page.evaluate(() => {
  const b = window.oldCity.city.simulation.budget;
  return {tax: b.cityTax, road: b.roadPercent, police: b.policePercent, fire: b.firePercent, funds: b.totalFunds,
          awaiting: b.awaitingValues, auto: b.autoBudget};
});
const time = (page) => page.evaluate(() => {
  const s = window.oldCity.city.simulation;
  // The first of the 16 phases is the one that moves the date on
  return s._cityTime * 16 + (s._phaseCycle || 16);
});
const setSpeed = (page, speed) => page.evaluate((v) => window.oldCity.city.setSpeed(v), speed);
const setAuto = (page, value) => page.evaluate((v) => { window.oldCity.city.isAutoBudget = v; }, value);

// A town with roads, police and fire stations. Time stands still
const makeTown = async (page) => {
  await page.evaluate(() => window.oldCity.city.setPaused(true));
  await buildTown(page);
  await page.evaluate(() => {
    const {city} = window.oldCity;
    city.map.putZone(80, 28, 774, 3);
    city.map.putZone(84, 28, 774, 3);
    city.map.putZone(80, 34, 765, 3);
    // Celebrations get in the way
    window.oldCity.sheets.openCongratulations = () => undefined;
  });
};


async function checkBudget(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page, touch} = s;
  await newCity(page);
  await openFromMenu(page, 'budget');
  check('budget: without residents, there is nothing to pay', (await text(page, 'sheetBody')).includes('住民がいない'));
  await closeSheet(page);

  await makeTown(page);
  await setAuto(page, false);
  await setSpeed(page, 3);

  // Opens by itself in January
  await waitForPage(page, 'budget', 240000);
  check('budget: comes up in January', (await text(page, 'date')).endsWith('年1月') &&
        /年の予算$/.test(await text(page, 'sheetTitle')), `${await text(page, 'date')}, ${await text(page, 'sheetTitle')}`);
  let t = await time(page);
  await pause(1000);
  check('budget: time waits for it', await time(page) === t);
  let before = await budget(page);
  let shown = await summary(page);
  check('budget: the figures add up', shown.balance === shown.income - shown.spending &&
        shown.after === before.funds + shown.balance && shown.income > 0 && shown.spending > 0, JSON.stringify(shown));
  await picture(page, 'budget-due');

  // The buttons and the slider
  await step(page, 'road', false);
  check('budget: "-" takes off one', await valueOf(page, 'road') === 99);
  await step(page, 'road', true);
  check('budget: "+" adds one, up to the end', await valueOf(page, 'road') === 100 &&
        !await page.locator('button[aria-label="道路・線路を1上げる"]').isEnabled());
  const seen = await page.evaluate(() => {
    window.seen = [];
    new MutationObserver(() => window.seen.push(document.querySelector('.summary').textContent))
      .observe(document.querySelector('.summary'), {characterData: true, childList: true, subtree: true});
  }).then(async () => {
    await slide(s, 'road', 0.4);
    return page.evaluate(() => new Set(window.seen).size);
  });
  check('budget: the knob follows the finger', near(await valueOf(page, 'road'), 40, 1), String(await valueOf(page, 'road')));
  check('budget: the figures change while it moves', seen > 3, `${seen} times`);
  for (const [name, share, end] of [['fire', -0.2, 0], ['fire', 1.3, 100], ['taxRate', 1.3, 20], ['taxRate', -0.2, 0]]) {
    await slide(s, name, share);
    check(`budget: ${name} can be pushed to ${end}`, await valueOf(page, name) === end);
  }
  const line = await slider(page, 'police').locator('.sliderTrack').boundingBox();
  await touch.gesture([[line.x + line.width * 0.25, line.y]], [[line.x + line.width * 0.25, line.y]], {steps: 1});
  check('budget: pressing the line brings the knob there', near(await valueOf(page, 'police'), 25, 1));
  check('budget: nothing changes before deciding', JSON.stringify(await budget(page)) === JSON.stringify(before));

  await press(page, '元に戻す');
  check('budget: can be reset', await valueOf(page, 'taxRate') === 7 && await valueOf(page, 'road') === 100 &&
        await valueOf(page, 'police') === 100 && JSON.stringify(await summary(page)) === JSON.stringify(shown));

  // Deciding
  await slide(s, 'road', 0.6);
  await step(page, 'taxRate', true);
  await step(page, 'taxRate', true);
  const road = await valueOf(page, 'road');
  shown = await summary(page);
  await page.evaluate(() => window.oldCity.city.setSpeed(1));
  await press(page, '決定');
  let after = await budget(page);
  check('budget: the funds change by what was shown', after.funds - before.funds === shown.balance && after.funds === shown.after,
        `${before.funds} to ${after.funds}`);
  check('budget: the settings are applied', after.tax === 9 && near(after.road, road / 100, 0.005) && !after.awaiting);
  t = await time(page);
  await pause(1500);
  check('budget: time goes on', await time(page) > t);

  // The next year uses them. Closing leaves them, and pays
  await setSpeed(page, 3);
  await waitForPage(page, 'budget', 240000);
  before = await budget(page);
  shown = await summary(page);
  const income = await page.evaluate(() => {
    const {simulation: {_census: c}} = window.oldCity.city;
    return Math.floor(Math.floor(c.totalPop * c.landValueAverage / 120) * 9 * 1.4);
  });
  check('budget: the next year is reckoned with the new tax rate', shown.income === income, `${shown.income}, ${income}`);
  check('budget: ... and the new share', await valueOf(page, 'road') === road && await valueOf(page, 'taxRate') === 9);
  await slide(s, 'road', 0.1);
  await step(page, 'taxRate', true);
  await closeSheet(page);
  after = await budget(page);
  check('budget: closing keeps the settings and pays', after.tax === 9 && near(after.road, road / 100, 0.005) &&
        after.funds - before.funds === shown.balance && !after.awaiting);

  // At any time, from the menu
  await page.evaluate(() => window.oldCity.city.setPaused(true));
  await openFromMenu(page, 'budget');
  before = await budget(page);
  shown = await summary(page);
  check('budget: is an estimate during the year', (await text(page, 'sheetBody')).includes('見込み') &&
        shown.balance === shown.income - shown.spending, JSON.stringify(shown));
  await slide(s, 'fire', 0.5);
  await closeSheet(page);
  check('budget: closing changes nothing', JSON.stringify(await budget(page)) === JSON.stringify(before));
  await openFromMenu(page, 'budget');
  await slide(s, 'fire', 0.5);
  const fire = await valueOf(page, 'fire');
  await press(page, '決定');
  after = await budget(page);
  check('budget: deciding applies without paying yet', after.fire === fire / 100 && after.funds === before.funds);

  // Left alone during the year, the bill can be closed by the page going away
  await setSpeed(page, 3);
  await waitForPage(page, 'budget', 240000);
  shown = await summary(page);
  before = await budget(page);
  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').tap();
  await waitForPage(page, 'budget');
  check('budget: is still due after coming back', JSON.stringify(await summary(page)) === JSON.stringify(shown));
  await press(page, '決定');
  check('budget: ... and paid once', (await budget(page)).funds - before.funds === shown.balance);

  // Automatically
  await makeTown(page);
  await setAuto(page, true);
  const year = await page.evaluate(() => window.oldCity.city.date.year);
  const funds = (await budget(page)).funds;
  await setSpeed(page, 3);
  await page.waitForFunction((y) => window.oldCity.city.date.year > y && window.oldCity.city.date.month > 0, year, {timeout: 240000});
  check('budget: an automatic one does not come up', await openPage(page) === null && (await budget(page)).funds !== funds);

  // Until the money runs out
  await page.evaluate(() => {
    const {city} = window.oldCity;
    city.simulation.budget.setTax(0);
    city.simulation.budget.setFunds(100);
  });
  await waitForPage(page, 'budget', 240000);
  check('budget: without enough money, an automatic one comes up', (await text(page, 'sheetBody')).includes('自動予算をオフ'));
  await picture(page, 'budget-short');
  shown = await summary(page);
  await press(page, '決定');
  // Shares are whole percentages, so that a dollar or two may remain
  check('budget: ... and takes what there is', (await budget(page)).funds === shown.after && shown.after < 5, `$${shown.after} left`);
  await finish(s, 'budget');
}


async function checkSheets(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page, touch} = s;
  await newCity(page);
  await makeTown(page);

  // Three ways to close, and none for the map to notice
  const c = await camera(page);
  await openMenu(page);
  await touch.gesture([[200, 60]], [[200, 60]], {steps: 1});
  await pause(GUARD);
  check('sheet: pressing outside closes it', await openPage(page) === null);
  await openMenu(page);
  const header = await page.locator('#sheetHeader').boundingBox();
  await touch.gesture([[195, header.y + 15]], [[195, header.y + 40]], {steps: 5, rest: 150});
  check('sheet: pulling a little leaves it open', await openPage(page) === 'menu');
  // Until it is back in its place, the next touch might miss it
  await pause(GUARD);
  await touch.gesture([[195, header.y + 15]], [[195, header.y + 160]]);
  await pause(GUARD);
  check('sheet: pulling it down closes it', await openPage(page) === null && !await page.locator('#sheetLayer').isVisible());
  await openMenu(page);
  await touch.gesture([[200, 100]], [[260, 180]]);
  await touch.gesture([[200, 500]], [[260, 300]]);
  const d = await camera(page);
  check('sheet: the map stays where it was', c.x === d.x && c.y === d.y);
  check('sheet: the page does not move', await page.evaluate(() => window.scrollX === 0 && window.scrollY === 0));
  if (await openPage(page) !== null)
    await closeSheet(page);

  // Speed
  const stepsIn = async (ms) => {
    const from = await time(page);
    await pause(ms);
    return await time(page) - from;
  };
  const steps = {};
  for (const speed of ['停止', '遅い', '普通', '速い']) {
    await openMenu(page);
    await page.locator('#sheetBody .choice button', {hasText: speed}).tap();
    check(`speed: ${speed} is marked`, await page.locator('#sheetBody .choice [aria-checked="true"]').innerText() === speed);
    const whileOpen = await stepsIn(400);
    await closeSheet(page);
    steps[speed] = await stepsIn(2000);
    check(`speed: ${speed} agrees with the button`, whileOpen === 0 &&
          await page.locator('#paused').isVisible() === (speed === '停止'));
  }
  check('speed: makes a difference', steps['停止'] === 0 && steps['遅い'] > 0 && steps['普通'] > steps['遅い'] * 1.5 &&
        steps['速い'] > steps['普通'] * 1.5, JSON.stringify(steps));
  await page.locator('#pauseButton').tap();
  await openMenu(page);
  check('speed: pausing outside shows in the menu', await page.locator('#sheetBody .choice [aria-checked="true"]').innerText() === '停止');
  await closeSheet(page);

  // State of the city, after a year's evaluation
  await setSpeed(page, 3);
  await page.waitForFunction(() => window.oldCity.city.date.year >= 1902, null, {timeout: 240000});
  await page.evaluate(() => window.oldCity.city.setPaused(true));
  await page.locator('#figures').tap();
  await waitForPage(page, 'status');
  const e = await page.evaluate(() => {
    const {evaluation: v, _census} = window.oldCity.city.simulation;
    const names = ['犯罪', '公害', '住宅', '税金', '交通', '失業', '火災'];
    return {yes: v.cityYes, assessed: v.cityAssessedValue, score: v.cityScore, delta: v.cityScoreDelta,
            cityClass: v.cityClass, population: window.oldCity.city.population,
            problems: [0, 1, 2, 3].map((i) => names[v.getProblemNumber(i)]).filter((n) => n), census: _census !== undefined};
  });
  const statistics = {};
  for (const row of await page.locator('.statistics > div').all())
    statistics[await row.locator('dt').innerText()] = (await row.locator('dd').innerText());
  const approval = (await page.locator('.approvalLegend strong').allInnerTexts()).map(amount);
  check('status: opinions agree with the simulation', approval[0] === e.yes && approval[1] === 100 - e.yes, approval.join());
  check('status: problems agree with the simulation',
        (await page.locator('.problems li').allInnerTexts()).join() === e.problems.join() && e.problems.length > 0, e.problems.join());
  check('status: figures agree with the simulation', amount(statistics['評価額']) === e.assessed &&
        amount(statistics['得点'].split('前')[0]) === e.score && amount(statistics['得点'].split('前年比')[1].replace('+', '')) === e.delta &&
        amount(statistics['人口'].split('前')[0]) === e.population &&
        statistics['都市の等級'] === {VILLAGE: '村', TOWN: '町', CITY: '市', CAPITAL: '首都'}[e.cityClass] &&
        statistics['難易度'] === 'やさしい', JSON.stringify(statistics));
  await picture(page, 'status');
  await closeSheet(page);

  // Settings
  await openFromMenu(page, 'settings');
  const states = async () => (await page.locator('[role="switch"]').all()
    .then((all) => Promise.all(all.map((b) => b.getAttribute('aria-checked'))))).join();
  check('settings: as the game starts', await states() === 'true,true,false,true,true,false', await states());
  for (const name of ['autoBulldoze', 'autoBudget', 'disasters', 'grid', 'sounds'])
    await page.locator(`[data-setting="${name}"]`).tap();
  check('settings: apply at once', await page.evaluate(() => {
    const {city} = window.oldCity;
    return !city.isAutoBulldoze && !city.simulation.budget.autoBudget && city.simulation.disasterManager.disastersEnabled;
  }) && await states() === 'false,false,true,false,false,false');
  const info = await text(page, 'screenInfo');
  check('settings: tell about the screen', /^画面 \d+×\d+ .*余白 上0 右0 下0 左0 .*タブ .*版 [0-9a-f]{12}$/.test(info), info);
  await picture(page, 'settings-changed');
  await page.locator('#sheetBack').tap();
  await waitForPage(page, 'menu');
  await closeSheet(page);

  // The history
  await page.evaluate(() => window.oldCity.city.startDisaster('fire'));
  await openFromMenu(page, 'history');
  const entry = page.locator('.history button').first();
  check('history: the latest is first, with its date', (await entry.innerText()).includes('火災') &&
        (await entry.innerText()).includes('1902年'), (await entry.innerText()).replace(/\n/g, ' '));
  await picture(page, 'history');
  const place = await page.evaluate(() => window.oldCity.notices.history[0].place);
  await entry.tap();
  await settled(page);
  let at = await camera(page);
  check('history: leads to the place', await openPage(page) === null && near(at.centre.x, place.x, 12) && near(at.centre.y, place.y, 12));

  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').tap();
  await openFromMenu(page, 'settings');
  check('settings: are kept', await states() === 'false,false,true,false,false,false', await states());
  await closeSheet(page);
  await page.locator('#figures').tap();
  await waitForPage(page, 'status');
  check('status: the last survey is kept', (await page.locator('.problems li').allInnerTexts()).join() === e.problems.join() &&
        amount(await page.locator('.approvalLegend strong').first().innerText()) === e.yes);
  await closeSheet(page);

  // Disasters
  await openFromMenu(page, 'disasters');
  check('disasters: no meltdown without a nuclear power plant', !await page.locator('[data-disaster="meltdown"]').isEnabled());
  check('disasters: one has to be chosen first', !await page.locator('#sheetFooter button').isEnabled());
  await closeSheet(page);
  await page.evaluate(() => { window.oldCity.city.map.setTile(110, 50, 2, 0); });
  for (const name of ['monster', 'fire', 'flood', 'crash', 'tornado', 'meltdown', 'earthquake']) {
    // The disasters before it may have destroyed the power plant
    await page.evaluate(() => { window.oldCity.city.map.putZone(100, 60, 816, 4); });
    await openFromMenu(page, 'disasters');
    await page.locator(`[data-disaster="${name}"]`).tap();
    await page.locator('#sheetFooter button').tap();
    await pause(GUARD);
    if (name === 'monster') {
      await picture(page, 'disaster-confirm');
      await page.locator('#cancelButton').tap();
      check('disasters: can be called off', await openPage(page) === 'disasters' &&
            await page.evaluate(() => window.oldCity.city.sprites.every((sprite) => sprite.type !== 5)));
      await page.locator('#sheetFooter button').tap();
      await pause(GUARD);
    }
    await page.locator('#confirmButton').tap();
    await pause(200);
    await settled(page);
    at = await camera(page);
    const notice = await page.evaluate(() => {
      const {notices} = window.oldCity;
      return {current: document.getElementById('noticeText').textContent, last: notices.history[0]};
    });
    // Floods are a matter of luck
    const failed = notice.current.includes('場所がありません');
    check(`disasters: ${name} happens, and is shown`, await openPage(page) === null && (name === 'flood' && failed ||
          near(at.centre.x, notice.last.place.x, 14) && near(at.centre.y, notice.last.place.y, 14)), notice.current);
    await picture(page, `disaster-${name}`);
    if (name === 'monster') {
      // Once more. It stays the only one, and nothing claims that it failed
      const look = () => page.evaluate(() => {
        const {city, notices} = window.oldCity;
        const monsters = city.sprites.filter((sprite) => sprite.type === 5);
        return {count: monsters.length, news: notices.history.length, text: document.getElementById('noticeText').textContent,
                time: monsters[0].count};
      });
      await page.evaluate(() => { window.oldCity.city.sprites.find((sprite) => sprite.type === 5).count = 7; });
      const before = await look();
      await openFromMenu(page, 'disasters');
      await page.locator('[data-disaster="monster"]').tap();
      await page.locator('#sheetFooter button').tap();
      await pause(GUARD);
      await page.locator('#confirmButton').tap();
      await pause(200);
      await settled(page);
      const after = await look();
      const centre = (await camera(page)).centre;
      check('disasters: a second monster is not made, the first one turns', before.count === 1 && after.count === 1 &&
            after.time === 1000 && await openPage(page) === null, JSON.stringify(after));
      check('disasters: nothing is said about that, and the map stays', after.news === before.news &&
            !after.text.includes('場所がありません') && near(centre.x, at.centre.x, 0.01) && near(centre.y, at.centre.y, 0.01), after.text);
    }
    await setSpeed(page, 3);
    await pause(2500);
    await page.evaluate(() => {
      if (window.oldCity.sheets.isOpen)
        window.oldCity.sheets.sheet.close();
      window.oldCity.city.setPaused(true);
    });
    await pause(GUARD);
  }

  // Pressing the announcement
  await page.evaluate(() => { window.oldCity.camera.centreOn(5, 5); });
  await setSpeed(page, 1);
  await page.evaluate(() => window.oldCity.city.startDisaster('fire'));
  await pause(500);
  const target = await page.evaluate(() => window.oldCity.notices.current && window.oldCity.notices.current.place);
  await page.locator('#noticeAction').tap();
  await settled(page);
  at = await camera(page);
  check('disasters: the announcement leads there', target && near(at.centre.x, target.x, 14) && near(at.centre.y, target.y, 14));

  await finish(s, 'sheets');
}


async function checkCelebration(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  await newCity(page);
  await buildTown(page);
  await setSpeed(page, 3);
  await waitForPage(page, 'congratulations', 240000);
  check('celebration: tells of the new size', /になりました$/.test(await text(page, 'sheetTitle')), await text(page, 'sheetTitle'));
  await picture(page, 'congratulations');
  await press(page, '続ける');
  check('celebration: time goes on', await openPage(page) === null);
  await finish(s, 'celebration');
}


async function checkNewCity(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  const preview = () => page.evaluate(() => document.getElementById('newCityMap').toDataURL());
  await page.locator('#newCityButton').tap();
  const first = await preview();
  await page.locator('#anotherMapButton').tap();
  check('new city: another map is another map', await preview() !== first);
  await page.locator('#newCityBack').tap();
  check('new city: leads back to the start', await page.locator('#newCityButton').isVisible() &&
        !await page.locator('#newCityScreen').isVisible());

  await page.locator('#newCityButton').tap();
  await page.locator('#cityName').tap();
  await page.setViewportSize({width: 390, height: 370}); // As with a keyboard
  await page.locator('#cityName').fill('みなと町');
  const field = await page.locator('#cityName').boundingBox();
  check('new city: the name can be seen while typing', field.y >= 0 && field.y + field.height < 330);
  const cut = (await checkLayout(page)).filter((fault) => /cut off/.test(fault));
  check('new city: nothing is cut off meanwhile', cut.length === 0, cut.join('; '));
  await picture(page, 'new-city-keyboard');
  await page.locator('#cityName').press('Enter');
  await page.setViewportSize({width: 390, height: 664});
  await page.locator('#levels button', {hasText: '難しい'}).tap();
  await page.locator('#startCityButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  const of = () => page.evaluate(() => {
    const {city} = window.oldCity;
    return {name: city.name, funds: city.funds, level: city.simulation._gameLevel,
            tiles: city.map.getTileValuesForPainting(0, 0, 120, 100, []).join()};
  });
  let city = await of();
  check('new city: has the name and the level', city.name === 'みなと町' && city.funds === 5000 && city.level === 2 &&
        await text(page, 'funds') === '$5,000');

  // From the game, and back
  await page.evaluate(() => { window.first = window.oldCity; window.oldCity.city.setPaused(true); });
  const toNewCity = async () => {
    await openMenu(page);
    await page.locator('#sheetBody button', {hasText: '新しい都市'}).tap();
    await page.locator('#newCityScreen').waitFor();
    await pause(GUARD);
  };
  await toNewCity();
  await page.locator('#startCityButton').tap();
  check('new city: asks before replacing one', (await text(page, 'confirmationText')).includes('みなと町'));
  await pause(GUARD);
  await picture(page, 'new-city-confirm');
  await page.locator('#cancelButton').tap();
  await page.locator('#newCityBack').tap();
  await pause(300);
  check('new city: leads back to the game', JSON.stringify(await of()) === JSON.stringify(city) &&
        await page.locator('#gameScreen').isVisible() && await page.evaluate(() => window.first === window.oldCity));
  await setSpeed(page, 2);
  let t = await time(page);
  await pause(800);
  check('new city: ... which goes on', await time(page) > t);

  // Another
  await toNewCity();
  t = await time(page);
  await pause(800);
  check('new city: the game rests meanwhile', await time(page) === t);
  await page.locator('#levels button', {hasText: '普通'}).tap();
  await page.locator('#startCityButton').tap();
  await pause(GUARD);
  await page.locator('#confirmButton').tap();
  await page.waitForFunction(() => window.oldCity !== window.first);
  city = await of();
  check('second city: is a new one', city.name !== 'みなと町' && city.funds === 10000 && city.level === 1 &&
        await text(page, 'date') === '1900年1月');
  const old = () => page.evaluate(() => {
    const {_cityTime, _phaseCycle, spriteManager} = window.first.city.simulation;
    return [_cityTime, _phaseCycle, spriteManager.spriteCycle].join();
  });
  const oldBefore = await old();
  const measured = await page.evaluate(() => new Promise((resolve) => {
    const {simulation} = window.oldCity.city;
    const from = [simulation._cityTime * 16 + simulation._phaseCycle, simulation.spriteManager.spriteCycle];
    setTimeout(() => resolve([simulation._cityTime * 16 + simulation._phaseCycle - from[0],
                              simulation.spriteManager.spriteCycle - from[1]]), 3000);
  }));
  check('second city: time passes at the normal rate', measured[0] >= 25 && measured[0] <= 31 && near(measured[1], 90, 5),
        measured.join());
  check('second city: the first one has stopped', await old() === oldBefore);
  await page.locator('#pauseButton').tap();
  check('second city: buttons work once', await page.locator('#paused').isVisible());
  await openMenu(page);
  check('second city: the menu opens', await page.locator('.shortcuts button').count() === 2);
  await closeSheet(page);
  const paid = await page.evaluate(() => {
    const {city} = window.oldCity;
    for (let y = 10; y < 14; y++)
      for (let x = 10; x < 14; x++)
        city.map.setTile(x, y, 0, 0);
    const before = city.funds;
    city.construction.build('police', [{x: 11, y: 11}]);
    return before - city.funds;
  });
  check('second city: pays once', paid === 500, String(paid));
  // A hidden page saves; it must be the second city
  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').waitFor();
  check('second city: is the one saved', !(await text(page, 'continueSummary')).includes('みなと町'));
  await finish(s, 'new city');
}


// How fast the animated tiles are, measured on what is painted
async function checkTileRate(browser, url) {
  const s = await open(browser, url, DEVICES.iphoneSE);
  const {page} = s;
  // An earlier version let the player choose, and stored it
  await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('oldcityPreferences')) || {};
    localStorage.setItem('oldcityPreferences', JSON.stringify({...stored, hasGrid: false, tileRate: 10}));
  });
  await page.reload();
  await newCity(page);
  await page.evaluate(() => {
    const {camera, city, gestures} = window.oldCity;
    gestures.reset();
    for (let x = 50; x < 70; x++)
      for (let y = 40; y < 60; y++)
        city.map.setTile(x, y, 0, 0);
    // Smoke, of which all eight pictures differ
    city.map.setTile(60, 44, 844, 0x0800);
    camera.tileSize = 32;
    camera.centreOn(60, 50);
  });

  // The times at which another picture is seen in the place of a tile, until the time is over or it shows rubble
  const watch = (x, y, time) => page.evaluate(([left, top, duration]) => new Promise((resolve) => {
    const {camera, canvas, city} = window.oldCity;
    const place = camera.mapToScreen({left, top, right: left + 1, bottom: top + 1});
    const size = 32 * devicePixelRatio;
    const copy = document.createElement('canvas');
    copy.width = copy.height = size;
    const context = copy.getContext('2d', {willReadFrequently: true});
    const start = performance.now();
    const times = [];
    let last = null;
    const look = (now) => {
      context.drawImage(canvas, place.left * devicePixelRatio, place.top * devicePixelRatio, size, size, 0, 0, size, size);
      const picture = context.getImageData(0, 0, size, size).data.join();
      if (last !== null && picture !== last)
        times.push(now);
      last = picture;
      const value = city.map.getTileValue(left, top);
      if (now - start > duration || value >= 44 && value <= 47)
        resolve({duration: now - start, times, value});
      else
        requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }), [x, y, time]);

  await openFromMenu(page, 'settings');
  const settings = await page.locator('#sheet [data-setting]').evaluateAll((all) => all.map((e) => e.dataset.setting));
  check('speed of the tiles: is not among the settings',
        settings.join() === 'autoBulldoze,autoBudget,disasters,grid,sounds,gifts,font', settings.join());
  check('speed of the tiles: the other settings stored with it are kept',
        await page.locator('[data-setting="grid"]').getAttribute('aria-checked') === 'false');

  // The sheet covers the lower half, and the city waits for it. The tiles don't
  const {times} = await watch(60, 44, 6000);
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  const measured = 1000 * gaps.length / (times[times.length - 1] - times[0]);
  check('speed of the tiles: 5 pictures a second, whatever is stored', near(measured, 5, 0.15) &&
        Math.max(...gaps) - Math.min(...gaps) < 40,
        `${measured.toFixed(2)}, ${Math.min(...gaps).toFixed(0)} to ${Math.max(...gaps).toFixed(0)}ms apart`);

  await page.evaluate(() => window.oldCity.city.map.setTile(62, 44, 860, 0x0800));
  const explosion = await watch(62, 44, 5000);
  check('speed of the tiles: an explosion soon leaves rubble', explosion.value >= 44 && explosion.value <= 47 &&
        explosion.duration < 1000, `${explosion.duration.toFixed(0)}ms`);
  await finish(s, 'speed of the tiles');
}


async function checkScreens(browser, url) {
  for (const name of Object.keys(DEVICES)) {
    const s = await open(browser, url, DEVICES[name]);
    const {page} = s;
    const report = async (what) => {
      await pause(GUARD);
      const faults = await checkLayout(page);
      check(`${name}: ${what} fits`, faults.length === 0, faults.join('; '));
      await picture(page, `${name}-${what}`);
      // The end of what has to be scrolled
      const isLong = await page.evaluate(() => [].some.call(document.querySelectorAll('[data-scrollable]'), (e) => {
        if (e.offsetWidth === 0 || e.id === 'startScreen' || e.scrollHeight <= e.clientHeight)
          return false;
        e.scrollTop = e.scrollHeight;
        return true;
      }));
      if (isLong)
        await picture(page, `${name}-${what}-end`);
    };

    await page.locator('#newCityButton').tap();
    await report('new-city');
    await page.locator('#startCityButton').tap();
    await page.waitForFunction(() => window.oldCity !== undefined);
    await makeTown(page);
    await setSpeed(page, 3);
    await page.waitForFunction(() => window.oldCity.city.date.year >= 1901, null, {timeout: 240000});
    await page.evaluate(() => window.oldCity.city.setPaused(true));
    // Something for the history, large figures, and the longest name
    await page.evaluate(() => {
      const {city} = window.oldCity;
      city.name = 'あいうえおかきくけこさしすせそ';
      city.startDisaster('fire');
      city.startDisaster('monster');
      city.onAnnouncement({subject: 'Need more roads'});
      city.simulation.budget.setFunds(12345678);
      city.simulation._census.totalPop = 240000;
      city.simulation._census.landValueAverage = 200;
      city.upkeep = {roads: 9000, rails: 3000, policeStations: 60, fireStations: 60};
    });

    await openMenu(page);
    await report('menu');
    await closeSheet(page);
    for (const sheet of ['budget', 'status', 'disasters', 'history', 'settings']) {
      await openFromMenu(page, sheet);
      if (sheet === 'disasters')
        await page.locator('[data-disaster="monster"]').tap();
      await report(sheet);
      if (sheet === 'disasters') {
        await page.locator('#sheetFooter button').tap();
        await report('confirmation');
        await page.locator('#cancelButton').tap();
      }
      await closeSheet(page);
    }
    await page.goto('about:blank');
    await page.goto(url + '?debug=1');
    await page.locator('#continueButton').waitFor();
    await report('start');
    await finish(s, name);
  }
}


run(async (browser, url) => {
  await checkBudget(browser, url);
  await checkSheets(browser, url);
  await checkCelebration(browser, url);
  await checkNewCity(browser, url);
  await checkTileRate(browser, url);
  await checkScreens(browser, url);
});
