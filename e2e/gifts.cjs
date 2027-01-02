/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The buildings that the city is given: the setting, earning them, putting them on the map, and saving. See README.md

const {DEVICES, buildTown, check, checkLayout, finish, newCity, open, pause, picture, run, settled, text} =
  require('./common.cjs');

const GUARD = 450; // ms for which a sheet that just opened, and the map after it closed, ignore presses
const TALL = {width: 393, height: 852, scale: 3};
const POLICE = 774, FIRE_STATION = 765;

// Each once. All but one of them have been given, if that one is to be next
const KINDS = ['mayor-house', 'zoo', 'police-hq', 'fire-hq', 'leisure', 'expo', 'library', 'monument', 'clock-tower', 'crab-statue',
               'bank', 'large-park', 'windmill', 'station'];

const openPage = (page) => page.evaluate(() => window.oldCity.sheets.sheet.current);
const waitForPage = async (page, name, timeout = 60000) => {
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
const link = (page) => page.locator('[data-link="gifts"]');
const openGifts = async (page) => {
  await openMenu(page);
  await link(page).tap();
  await waitForPage(page, 'gifts');
};
const toggleGifts = async (page) => {
  await openMenu(page);
  await page.locator('#sheetBody button', {hasText: /^設定$/}).tap();
  await waitForPage(page, 'settings');
  await page.locator('[data-setting="gifts"]').tap();
  await closeSheet(page);
};
const stateOf = (page, id) => page.locator(`[data-gift="${id}"] .giftState`).innerText();
const placeButton = (page, id) => page.locator(`[data-gift="${id}"] .giftButton`);
// One of two buildings, in the list as well as in the sheet for a new one
const choiceButton = (page, id) => page.locator(`[data-choice="${id}"] .giftButton`);
const choose = async (page, id) => {
  await choiceButton(page, id).tap();
  await pause(GUARD);
};
const pressFooter = async (page, label) => {
  await page.locator('#sheetFooter button', {hasText: label}).tap();
  await pause(GUARD);
};

const pressedCategories = (page) => page.locator('#toolbar [aria-pressed="true"]').evaluateAll((all) =>
  all.map((button) => button.dataset.tool).join());
const tool = (page) => page.evaluate(() => window.oldCity.placement.tool);
const isMarked = (page) => page.evaluate(() => window.oldCity.placement.plan !== null);
const tiles = (page) => page.evaluate(() => window.oldCity.city.map.getTileValuesForPainting(0, 0, 120, 100, []).join());
const funds = (page) => page.evaluate(() => window.oldCity.city.funds);
const find = (page, value) => page.evaluate((v) => {
  const {map} = window.oldCity.city;
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 120; x++)
      if (map.getTileValue(x, y) === v)
        return {x, y};
  return null;
}, value);
const screenPoint = (page, x, y) => page.evaluate(([mx, my]) => {
  const p = window.oldCity.camera.mapToScreen({left: mx + 0.5, top: my + 0.5, right: 0, bottom: 0});
  return [p.left, p.top];
}, [x, y]);
const pressMap = async (page, x, y) => {
  await page.touchscreen.tap(...await screenPoint(page, x, y));
  await pause(GUARD);
  await settled(page);
};
const time = (page) => page.evaluate(() => {
  const s = window.oldCity.city.simulation;
  return s._cityTime * 16 + (s._phaseCycle || 16);
});
const lookAt = async (page, x, y, tileSize = 24) => {
  await page.evaluate(([cx, cy, size]) => {
    const c = window.oldCity.camera;
    c.tileSize = size;
    c.centreOn(cx, cy);
    window.oldCity.needsRender = true;
  }, [x, y, tileSize]);
  await pause(50);
};
const setPaused = (page, value) => page.evaluate((v) => window.oldCity.city.setPaused(v), value);
const flatten = (page) => page.evaluate(() => {
  const {map} = window.oldCity.city;
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 120; x++)
      map.setTile(x, y, 0, 0);
});
const putStations = (page, value, y) => page.evaluate(([v, row]) => {
  for (const x of [20, 24, 28, 32, 36, 40])
    window.oldCity.city.map.putZone(x, row, v, 3);
}, [value, y]);
// Lets time fly
const passMonths = (page, months) => page.evaluate((m) => {
  const {simulation} = window.oldCity.city;
  const speed = simulation._speed;
  simulation._speed = 2; // A city that is paused never gets power
  for (let i = 0; i < 64 * m; i++)
    simulation._simulate(simulation._constructSimData());
  simulation._speed = speed;
}, months);
// What is stored of the setting. Undefined if the player never touched it
const storedSetting = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('oldcityPreferences') || '{}').hasGifts);
const storeSetting = (page, value) => page.evaluate((v) => localStorage.setItem('oldcityPreferences',
  JSON.stringify({...JSON.parse(localStorage.getItem('oldcityPreferences') || '{}'), hasGifts: v})), value);
const enable = (page) => storeSetting(page, true);


async function checkPlay(browser, url) {
  const s = await open(browser, url, DEVICES.iphoneSE);
  const {page} = s;
  await newCity(page);
  await flatten(page);

  // On from the start
  await openMenu(page);
  check('default: the menu has them', await link(page).count() === 1);
  await page.locator('#sheetBody button', {hasText: /^設定$/}).tap();
  await waitForPage(page, 'settings');
  check('default: they are on in the settings', await page.locator('[data-setting="gifts"]').getAttribute('aria-checked') === 'true' &&
        await storedSetting(page) === undefined);
  await closeSheet(page);

  // Off
  await toggleGifts(page);
  check('off: is remembered', await storedSetting(page) === false);
  await putStations(page, POLICE, 20);
  await openMenu(page);
  check('off: the menu says nothing about it', await link(page).count() === 0);
  await closeSheet(page);
  await passMonths(page, 5);
  await pause(1500);
  check('off: nothing is given', await openPage(page) === null &&
        await page.evaluate(() => window.oldCity.notices.history.every(({subject}) => !/Gift/.test(subject))));

  // On
  await setPaused(page, true);
  await toggleGifts(page);
  await openGifts(page);
  check('list: has fourteen kinds and the landfill, none of them given yet', await page.locator('[data-gift]').count() === 15 &&
        await page.locator('.giftState', {hasText: /^まだ$/}).count() === 15);
  check('list: tells how far the city is', (await page.locator('[data-gift="police-hq"]').innerText()).includes('1つ目 警察署 6 / 6\n2つ目 警察署 12\n3つ目 警察署 18') &&
        (await page.locator('[data-gift="library"]').innerText()).includes('3つまでもらえる\n1つ目 学校 0 / 3\n2つ目 学校 6\n3つ目 学校 9'));
  // All that is known about each, before anything has been given
  const EFFECTS = {
    'mayor-house': ['地価が上がる(大)'], 'zoo': ['地価が上がる(中)', '収入 年 $100(電力が要る)'],
    'police-hq': ['防犯(警察署の1.5倍)', '電力か道路が無いと弱くなる'], 'fire-hq': ['防火(消防署の1.5倍)', '電力か道路が無いと弱くなる'],
    'leisure': ['収入 年 $200(電力が要る)', '収入 年 $300(電力が要る)', '周りの犯罪が増える'], 'expo': ['収入 年 $100(電力が要る)'],
    'library': ['地価が上がる(中)', '収入 年 $100(電力が要る)'], 'monument': ['地価が上がる(特大)'],
    'clock-tower': ['地価が上がる(中)', '収入 年 $100(電力が要る)'], 'crab-statue': ['地価が上がる(特大)'],
    'bank': ['地価が上がる(中)', '置くと $10,000 を借りる'], 'large-park': ['地価が上がる(大)'],
    'windmill': ['地価が上がる(中)', '収入 年 $100(電力が要る)'], 'station': ['収入 年 $100(電力が要る)'],
    'landfill': ['水を3×3マスずつ平地にする'],
  };
  for (const id of [...KINDS, 'landfill']) {
    const row = await page.locator(`[data-gift="${id}"]`).innerText();
    check(`list: tells what it takes and what it does: ${id}`, /条件\s*\S/.test(row) && /効果\s*\S/.test(row) &&
          EFFECTS[id].every((effect) => row.includes(effect)), row.replace(/\n/g, ' '));
  }
  const rows = page.locator('#sheetBody');
  for (let i = 1, end = false; !end; i++) {
    await picture(page, `show/not-yet-${i}`);
    end = await rows.evaluate((e) => {
      const before = e.scrollTop;
      e.scrollTop += e.clientHeight - 60;
      return e.scrollTop === before;
    });
    await pause(100);
  }
  await closeSheet(page);

  await page.evaluate(() => window.oldCity.city.setSpeed(3));
  await waitForPage(page, 'gift');
  let t = await time(page);
  await pause(500);
  check('given: comes up when the requirement is met, and time waits', await text(page, 'sheetTitle') === '警察本部をもらいました' &&
        await time(page) === t, await text(page, 'sheetTitle'));
  check('given: tells what it does', (await text(page, 'sheetBody')).includes('防犯(警察署の1.5倍)'));
  await setPaused(page, true);
  await pressFooter(page, '後で');
  check('later: leads back to the map', await openPage(page) === null && await tool(page) === null);
  await openMenu(page);
  check('later: the menu tells that there is one', (await link(page).innerText()).includes('置けるもの 1'), await link(page).innerText());
  await page.locator('#sheetBody button', {hasText: /^お知らせの履歴$/}).tap();
  await waitForPage(page, 'history');
  check('later: it is in the history', (await text(page, 'sheetBody')).includes('警察本部をもらいました'));
  await closeSheet(page);

  // Choosing a place, and thinking better of it
  await lookAt(page, 60, 50);
  await page.locator('#toolbar [data-tool="facilities"]').tap();
  await openGifts(page);
  check('list: only what was given can be placed', await page.locator('.giftButton').count() === 1 &&
        await stateOf(page, 'police-hq') === 'もらった数 1 / 置いた数 0');
  await placeButton(page, 'police-hq').tap();
  await pause(GUARD);
  await settled(page);
  const before = await tiles(page);
  const money = await funds(page);
  check('placing: marks a place, without choosing any of the buttons below', await tool(page) === 'police-hq' &&
        await isMarked(page) && await pressedCategories(page) === '' && !await page.locator('#toolRow').isVisible(),
        await pressedCategories(page));
  check('placing: is free', await text(page, 'buildButton') === '建てる $0' && await page.locator('#buildButton').isEnabled());
  let faults = await checkLayout(page);
  check('placing: everything fits', faults.length === 0, faults.join('; '));
  const at = await page.evaluate(() => window.oldCity.placement.start);
  await pressMap(page, at.x, at.y);
  check('placing: pressing the outline does not build', await tiles(page) === before &&
        (await text(page, 'noticeText')).includes('プレゼントは'), await text(page, 'noticeText'));
  await pressMap(page, at.x + 4, at.y - 3);
  check('placing: pressing elsewhere moves it', JSON.stringify(await page.evaluate(() => window.oldCity.placement.start)) ===
        JSON.stringify({x: at.x + 4, y: at.y - 3}));
  await page.locator('#cancelPlanButton').tap();
  await pause(GUARD);
  check('placing: can be given up', await tiles(page) === before && await funds(page) === money && await tool(page) === null &&
        !await isMarked(page) && await pressedCategories(page) === 'view');

  // Building it
  await openGifts(page);
  await placeButton(page, 'police-hq').tap();
  await pause(GUARD);
  await settled(page);
  await page.locator('#buildButton').tap();
  await pause(GUARD);
  let there = await find(page, 987);
  check('building: puts it on the map for free, and the tool away', there !== null && await funds(page) === money &&
        await tool(page) === null && await pressedCategories(page) === 'view', JSON.stringify(there));
  await openGifts(page);
  check('building: the list knows, and there is no second one', (await stateOf(page, 'police-hq')).startsWith('もらった数 1 / 置いた数 1') &&
        await page.locator('.giftButton').count() === 0, await stateOf(page, 'police-hq'));
  await closeSheet(page);

  // Asking about it
  await pressMap(page, there.x + 1, there.y);
  check('asking: gives the name and the effect', await text(page, 'inspectedZone') === '警察本部' &&
        await text(page, 'inspectedNote') ===
        '防犯(警察署の1.5倍)\n電力か道路が無いと弱くなる\n電力も道路も無く、効果は4分の1', await text(page, 'inspectedNote'));
  await pressMap(page, there.x + 3, there.y - 3); // Not where the card is
  check('asking: about something else', await text(page, 'inspectedZone') === '空き地' &&
        !await page.locator('#inspectedNote').isVisible());

  // Losing it
  await page.locator('#toolbar [data-tool="bulldoze"]').tap();
  await pressMap(page, there.x, there.y);
  await page.locator('#buildButton').tap();
  await pause(GUARD);
  await page.locator('#toolbar [data-tool="view"]').tap();
  check('losing: it can be pulled down', await find(page, 987) === null);
  await openGifts(page);
  check('losing: it can be placed again', await stateOf(page, 'police-hq') === 'もらった数 1 / 置いた数 0');
  await placeButton(page, 'police-hq').tap();
  await pause(GUARD);
  await pressMap(page, 62, 52);
  await page.locator('#buildButton').tap();
  await pause(GUARD);
  there = await find(page, 987);
  check('losing: and is back', there !== null);

  // During a disaster
  await putStations(page, FIRE_STATION, 26);
  await page.evaluate(() => {
    const {city} = window.oldCity;
    city.map.cityCentreX = city.map.cityCentreY = 90;
    city.startDisaster('tornado');
    for (const sprite of city.sprites)
      sprite.count = 1e9;
    city.setSpeed(3);
  });
  await page.waitForFunction(() => window.oldCity.city.simulation.gifts.isEarned('fire-hq'), null, {timeout: 60000});
  await pause(1500);
  check('disaster: the sheet waits', await openPage(page) === null);
  await page.evaluate(() => {
    window.oldCity.city.simulation.spriteManager.spriteList.length = 0;
  });
  await pause(500);
  check('disaster: also for a while after it', await openPage(page) === null);
  // A menu that is open is left alone
  await openMenu(page);
  await page.evaluate(() => { window.oldCity.notices.lastDisaster = -Infinity; });
  await pause(1500);
  check('disaster: and for other sheets', await openPage(page) === 'menu');
  await closeSheet(page);
  await waitForPage(page, 'gift');
  check('disaster: then it comes', await text(page, 'sheetTitle') === '消防本部をもらいました');
  await setPaused(page, true);

  // Straight from there
  await pressFooter(page, /^置く$/);
  check('given: can be placed at once', await tool(page) === 'fire-hq' && await isMarked(page));

  // Off again, with one in hand
  await page.evaluate(() => window.oldCity.save());
  await toggleGifts(page);
  check('off: takes the tool away', await tool(page) === null && !await isMarked(page) && await pressedCategories(page) === 'view');
  check('off: what is there stays', await find(page, 987) !== null);
  await openMenu(page);
  check('off: is no longer in the menu', await link(page).count() === 0);
  await closeSheet(page);
  await toggleGifts(page);

  // Coming back
  await pause(600);
  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await pause(GUARD);
  await openGifts(page);
  check('coming back: everything is as it was', (await stateOf(page, 'police-hq')).startsWith('もらった数 1 / 置いた数 1') &&
        await stateOf(page, 'fire-hq') === 'もらった数 1 / 置いた数 0' && await stateOf(page, 'zoo') === 'まだ' &&
        JSON.stringify(await find(page, 987)) === JSON.stringify(there));
  check('coming back: the city is saved as version 9', await page.evaluate(() =>
    window.savedCities()[0].version) === 9);
  await finish(s, 'play');
}


// A town that grew while there were no gifts, and is opened with them: as it was stored, and from a file
async function checkGrown(browser, url) {
  const s = await open(browser, url, TALL);
  const {page} = s;
  await storeSetting(page, false);
  await page.reload();
  await newCity(page);
  await setPaused(page, true);
  await page.evaluate(() => { window.oldCity.sheets.openCongratulations = () => undefined; });
  await buildTown(page, {areGiftsGiven: false});
  await putStations(page, POLICE, 76);
  await putStations(page, FIRE_STATION, 80);
  await passMonths(page, 30);
  await page.evaluate(() => {
    const game = window.oldCity;
    game.city.hasDisasters = false;
    game.city.isAutoBudget = true;
    game.hasUnsavedChanges = true;
    game.save();
  });
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'),
    page.locator('#sheetBody button', {hasText: 'ファイルに書き出す'}).tap()]);
  const file = await download.path();
  const come = async () => {
    await page.goto('about:blank');
    await page.goto(url + '?debug=1');
    await page.locator('#continueButton').waitFor();
  };
  const play = async () => {
    await page.locator('#continueButton').tap();
    await page.waitForFunction(() => window.oldCity !== undefined);
    await page.evaluate(() => { window.oldCity.sheets.openCongratulations = () => undefined; });
    await pause(GUARD);
  };

  await come();
  await play();
  await page.evaluate(() => window.oldCity.city.setSpeed(3));
  await pause(5000);
  check('grown: whoever turned them off is still without them', await openPage(page) === null &&
        await page.evaluate(() => !window.oldCity.city.hasGifts && window.oldCity.city.simulation.gifts.earned.length === 0));

  for (const way of ['stored', 'from a file']) {
    await come();
    // As if the setting had never been touched
    await page.evaluate(() => localStorage.setItem('oldcityPreferences', '{}'));
    await come();
    if (way === 'from a file') {
      await page.locator('#cityFile').setInputFiles(file);
      await page.waitForFunction(() => window.savedCities().length === 2);
      await pause(GUARD);
    }
    await play();
    const isEmpty = await page.evaluate(() => window.oldCity.city.simulation.gifts.earned.length <= 1 &&
      window.oldCity.city.hasGifts);
    check(`grown, ${way}: starts with nothing, or the first of them`, isEmpty);
    await page.evaluate(() => window.oldCity.city.setSpeed(3));
    const news = [];
    for (let i = 0; i < 5; i++) {
      await waitForPage(page, 'gift');
      const {month, year} = await page.evaluate(() => window.oldCity.city.date);
      news.push({month: year * 12 + month, title: await text(page, 'sheetTitle')});
      if (i === 0)
        await picture(page, `grown-${way.replace(/ /g, '-')}`);
      await pressFooter(page, '後で');
    }
    const earned = await page.evaluate(() => window.oldCity.city.simulation.gifts.earned.slice());
    const places = earned.map((id) => KINDS.indexOf(id));
    check(`grown, ${way}: they come in their order`, ['police-hq', 'fire-hq', 'leisure'].every((id) => earned.includes(id)) &&
          places.every((place, i) => i === 0 || place >= places[i - 1]), earned.join());
    check(`grown, ${way}: one a month`, news.every(({month}, i) => i === 0 || month > news[i - 1].month), JSON.stringify(news));
    check(`grown, ${way}: none is on the map by itself`, await page.evaluate(() =>
      window.oldCity.city.getGifts().every(({placed}) => placed === 0)));
  }
  await finish(s, 'grown');
}


// The buildings whose tiles don't fit below the flags: being given them, putting them on the map, asking, and coming back
async function checkHighTiles(browser, url) {
  const s = await open(browser, url, TALL);
  const {page} = s;
  await enable(page);
  await page.reload();
  await newCity(page);
  await setPaused(page, true);
  await flatten(page);
  // The pictures that the tile image has for them
  const looks = (x, y) => page.evaluate(([cx, cy]) => {
    const {map} = window.oldCity.city;
    const view = window.oldCity.view;
    // Read from a copy, as reading from the game's own canvases would make them slower
    const copy = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
    const read = (source, left, top) => {
      copy.drawImage(source, left, top, 16, 16, 0, 0, 16, 16);
      return copy.getImageData(0, 0, 16, 16).data.join();
    };
    const wrong = [];
    for (let i = 0; i < 9; i++) {
      const [mx, my] = [cx - 1 + i % 3, cy - 1 + Math.floor(i / 3)];
      const value = map.getTileValue(mx, my);
      const block = view.blocks[Math.floor(my / 16) * view.blocksPerRow + Math.floor(mx / 16)];
      if (read(block.canvas, mx % 16 * 16, my % 16 * 16) !== read(view.tileImage, value % 32 * 16, Math.floor(value / 32) * 16))
        wrong.push(value);
    }
    return wrong.join();
  }, [x, y]);

  const BUILDINGS = [
    {id: 'casino', gift: 'leisure', title: '遊園地かカジノを置けます', name: 'カジノ', centre: 1037, x: 60,
     note: '収入 年 $300(電力が要る)\n周りの犯罪が増える', counts: {roads: 300},
     lack: '\n隣に道路が無く、犯罪の増加は半分'},
    {id: 'crab-statue', name: 'カニの像', centre: 1046, x: 66, note: '地価が上がる(特大)',
     counts: {population: 500020}},
    {id: 'clock-tower', name: '時計塔', centre: 1055, x: 72, note: '地価が上がる(中)\n収入 年 $100(電力が要る)', counts: {}, year: 1950},
    {id: 'large-park', name: '大きな公園', centre: 1064, x: 78, note: '地価が上がる(大)', counts: {parks: 300}},
    {id: 'windmill', name: '風車', centre: 1073, x: 84, note: '地価が上がる(中)\n収入 年 $100(電力が要る)', counts: {zones: 150}},
    {id: 'station', name: '駅', centre: 1082, x: 90, note: '収入 年 $100(電力が要る)', counts: {rails: 500}},
  ];
  for (const {id, gift = id, name, title = `${name}をもらいました`, centre, x, note, counts, year = 1900} of BUILDINGS) {
    // Everything else has been given already, so this one is next
    await page.evaluate(([wanted, some, inYear, all]) => {
      const {simulation} = window.oldCity.city;
      const {gifts} = simulation;
      gifts.earned = all.filter((other) => other !== wanted);
      gifts.waiting = [];
      Object.assign(gifts.counts, some);
      simulation._cityTime = Math.max(simulation._cityTime, (inYear - 1900) * 48);
      simulation._cityTime += (6 - simulation._cityTime % 4) % 4; // The time of the month for it
      simulation._judgeGifts();
    }, [gift, counts, year, KINDS]);
    await waitForPage(page, 'gift');
    check(`${id}: is given`, await text(page, 'sheetTitle') === title &&
          (await text(page, 'sheetBody')).includes(note), await text(page, 'sheetBody'));
    await picture(page, `${id}-given`);
    await lookAt(page, x, 50);
    if (gift === id)
      await pressFooter(page, /^置く$/);
    else
      await choose(page, id);
    await settled(page);
    await pressMap(page, x, 50);
    await page.locator('#buildButton').tap();
    await pause(GUARD);
    check(`${id}: is built`, JSON.stringify(await find(page, centre)) === JSON.stringify({x, y: 50}),
          JSON.stringify(await find(page, centre)));
    check(`${id}: the rules see it`, await page.evaluate(() => window.oldCity.city.getGifts()
      .filter(({state}) => state === 'placed').length) === BUILDINGS.findIndex((other) => other.id === id) + 1);
  }

  // Power, as those without it blink
  await page.evaluate(() => {
    const {map} = window.oldCity.city;
    map.putZone(58, 57, 750, 4);
    for (let y = 52; y <= 55; y++)
      map.setTile(60, y, 211, 0x7000);
    for (const x of [62, 63, 64, 68, 69, 70, 74, 75, 76, 80, 81, 82, 86, 87, 88])
      map.setTile(x, 50, 210, 0x7000);
  });
  await passMonths(page, 3);
  await page.evaluate(() => {
    const game = window.oldCity;
    game.newGifts = [];
    game.notices.next = game.notices.current = null;
    game.hud.showAnnouncement(null);
    game.hud.update();
  });
  await pause(1500);
  check('high tiles: have power', await page.evaluate(() => ['casino', 'crab-statue', 'clock-tower', 'large-park',
    'windmill', 'station'].every((id) => window.oldCity.city.simulation.gifts.isPowered(id))));

  const checkBoth = async (when) => {
    for (const {id, name, centre, x, note, lack = ''} of BUILDINGS) {
      await lookAt(page, x, 50);
      await pause(300);
      check(`${id}: ${when}: is on the map, with its own pictures`, JSON.stringify(await find(page, centre)) ===
            JSON.stringify({x, y: 50}) && await looks(x, 50) === '', await looks(x, 50));
      await pressMap(page, x + 1, 49);
      check(`${id}: ${when}: asking gives the name and the effect`, await text(page, 'inspectedZone') === name &&
            await text(page, 'inspectedNote') === note + lack, await text(page, 'inspectedNote'));
      const faults = await checkLayout(page);
      check(`${id}: ${when}: everything fits`, faults.length === 0, faults.join('; '));
      if (when === 'placed')
        await picture(page, `show/${id}-placed`);
    }
  };
  await checkBoth('placed');
  await openGifts(page);
  check('high tiles: the list has them', await stateOf(page, 'leisure') === 'もらった数 1 / 置いた数 1(遊園地 0、カジノ 1)' &&
        await stateOf(page, 'large-park') === 'もらった数 1 / 置いた数 1' &&
        await stateOf(page, 'crab-statue') === '設置済み' && await stateOf(page, 'clock-tower') === '設置済み');
  await page.locator('#sheetBody').evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await picture(page, 'high-tiles-list');
  // The pictures in the list are of the right tiles, not of ground
  check('high tiles: the list shows them', await page.evaluate(() => ['casino', 'crab-statue', 'clock-tower', 'large-park', 'windmill',
    'station'].every((id) => {
    const copy = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
    copy.drawImage(document.querySelector(`[data-gift="${id}"] canvas, [data-choice="${id}"] canvas`), 0, 0);
    const {data} = copy.getImageData(0, 0, 48, 48);
    let orange = 0;
    for (let i = 0; i < data.length; i += 4)
      orange += data[i] === 255 && data[i + 1] === 127 && data[i + 2] === 0;
    return orange > 100;
  })));
  await closeSheet(page);

  // The whole map at once, for which there is a smaller copy
  await lookAt(page, 60, 50, await page.evaluate(() => window.oldCity.camera.minTileSize));
  await pause(500);
  await picture(page, 'high-tiles-far');

  const before = await tiles(page);
  await page.evaluate(() => window.oldCity.save());
  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await setPaused(page, true);
  await pause(GUARD);
  check('high tiles: come back with the city', await tiles(page) === before);
  await checkBoth('coming back');
  await finish(s, 'high tiles');
}


// The schools that a town builds by itself, and the libraries that it is given for them
async function checkSchools(browser, url) {
  const s = await open(browser, url, TALL);
  const {page} = s;
  await enable(page);
  await page.reload();
  await newCity(page);
  await setPaused(page, true);
  await page.evaluate(() => {
    window.oldCity.sheets.openCongratulations = () => undefined;
    window.oldCity.city.hasGifts = false;
  });
  await buildTown(page, {areGiftsGiven: false});
  let years = 0;
  for (; years < 30 && await find(page, 418) === null; years++)
    await passMonths(page, 12);
  const calm = () => page.evaluate(() => {
    const game = window.oldCity;
    game.newGifts = [];
    game.notices.lastDisaster = -Infinity;
    game.notices.next = game.notices.current = null;
    game.hud.showAnnouncement(null);
    game.hud.update();
  });
  await calm();
  const school = await find(page, 418);
  check('school: is built by the town itself', school !== null, `${years} years`);
  await lookAt(page, school.x, school.y);
  await pause(3000);
  await pressMap(page, school.x + 1, school.y + 1);
  check('school: asking gives the name', await text(page, 'inspectedZone') === '学校', await text(page, 'inspectedZone'));
  let faults = await checkLayout(page);
  check('school: everything fits', faults.length === 0, faults.join('; '));
  await picture(page, 'show/school-in-town');
  await pressMap(page, school.x + 1, school.y + 1);

  // Room for the libraries, next to the power plants
  const give = async (schools) => {
    await page.evaluate(([count, kinds]) => {
      const {city} = window.oldCity;
      const {simulation} = city;
      const {gifts} = simulation;
      city.hasGifts = true;
      gifts.earned = gifts.earned.filter((id) => id === 'library').concat(kinds.filter((id) => id !== 'library'),
        ['leisure', 'leisure']);
      gifts.landfill.stages = 3; // Some maps have little land
      gifts.counts.schools = count;
      simulation._cityTime += (6 - simulation._cityTime % 4) % 4; // The time of the month for it
      simulation._judgeGifts();
    }, [schools, KINDS]);
    await pause(700);
  };
  const row = () => page.locator('[data-gift="library"]').innerText();
  const place = async (x) => {
    await pressMap(page, x, 22);
    await page.locator('#buildButton').tap();
    await pause(GUARD);
  };
  await lookAt(page, 64, 22);
  await give(2);
  check('library: takes more than two schools', await openPage(page) === null);
  await give(3);
  await waitForPage(page, 'gift');
  check('library: is given for three', await text(page, 'sheetTitle') === '図書館をもらいました' &&
        (await text(page, 'sheetBody')).includes('1つ目 学校 3(済み)\n2つ目 学校 6\n3つ目 学校 9'), await text(page, 'sheetBody'));
  faults = await checkLayout(page);
  check('library: the sheet fits', faults.length === 0, faults.join('; '));
  await picture(page, 'show/library-given');
  await pressFooter(page, /^置く$/);
  await place(61);
  check('library: is built', JSON.stringify(await find(page, 969)) === JSON.stringify({x: 61, y: 22}));
  await give(5);
  check('library: five schools are not enough for another', await openPage(page) === null);
  await openGifts(page);
  check('library: the list tells what the next one takes', (await row()).includes('1つ目 学校 3(済み)\n2つ目 学校 5 / 6\n3つ目 学校 9') &&
        await stateOf(page, 'library') === 'もらった数 1 / 置いた数 1' && await placeButton(page, 'library').count() === 0, await row());
  await closeSheet(page);

  await give(9);
  await waitForPage(page, 'gift');
  await pressFooter(page, '後で');
  await give(0);
  await waitForPage(page, 'gift');
  check('library: the third comes a month after the second', (await text(page, 'sheetBody')).includes('3つ目 学校 9(済み)'));
  await pressFooter(page, '後で');
  await openGifts(page);
  check('library: two are left to place', await stateOf(page, 'library') === 'もらった数 3 / 置いた数 1');
  await page.locator('[data-gift="library"]').scrollIntoViewIfNeeded();
  faults = await checkLayout(page);
  check('library: the list fits', faults.length === 0, faults.join('; '));
  await picture(page, 'show/library-list');
  await placeButton(page, 'library').tap();
  await pause(GUARD);
  await place(64);
  await openGifts(page);
  check('library: one is left to place', await stateOf(page, 'library') === 'もらった数 3 / 置いた数 2');
  await placeButton(page, 'library').tap();
  await pause(GUARD);
  await place(67);
  const before = await tiles(page);
  await page.evaluate(() => window.oldCity.save());
  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await setPaused(page, true);
  await pause(GUARD);
  check('library: all come back with the city', await tiles(page) === before);
  await page.evaluate(() => { window.oldCity.city.hasGifts = false; });
  await passMonths(page, 3);
  await page.evaluate(() => { window.oldCity.city.hasGifts = true; });
  await calm();
  check('library: each of them brings in money', await page.evaluate(() => window.oldCity.city.simulation.gifts.income) === 300);
  await openGifts(page);
  check('library: none is left to place', await stateOf(page, 'library') === 'もらった数 3 / 置いた数 3' &&
        await placeButton(page, 'library').count() === 0);
  await closeSheet(page);
  await lookAt(page, 64, 22);
  await pause(300);
  await picture(page, 'show/library-three');

  // One is lost
  await page.evaluate(() => {
    for (let y = 21; y <= 23; y++)
      for (let x = 66; x <= 68; x++)
        window.oldCity.city.map.setTile(x, y, 0, 0);
  });
  await openGifts(page);
  check('library: what is lost can be placed again', await stateOf(page, 'library') === 'もらった数 3 / 置いた数 2' &&
        await placeButton(page, 'library').count() === 1);
  await closeSheet(page);
  await finish(s, 'schools');
}


// The right to build an amusement park or a casino, and the three newest buildings, in a town
async function checkChoice(browser, url) {
  const s = await open(browser, url, TALL);
  const {page} = s;
  await enable(page);
  await page.reload();
  await newCity(page);
  await setPaused(page, true);
  await page.evaluate(() => {
    window.oldCity.sheets.openCongratulations = () => undefined;
    window.oldCity.city.hasGifts = false;
  });
  await buildTown(page, {areGiftsGiven: false});
  await passMonths(page, 36);
  const calm = () => page.evaluate(() => {
    const game = window.oldCity;
    game.newGifts = [];
    game.notices.lastDisaster = -Infinity;
    game.notices.next = game.notices.current = null;
    game.hud.showAnnouncement(null);
    game.hud.update();
  });
  await calm();
  // Everything that is not in question has been given once. Leisure as often as it really was
  const give = async (counts, next = null) => {
    await page.evaluate(([some, wanted, all]) => {
      const {city} = window.oldCity;
      const {simulation} = city;
      const {gifts} = simulation;
      city.hasGifts = true;
      gifts.earned = gifts.earned.filter((id) => id === 'leisure').concat(all.filter((id) => id !== 'leisure' && id !== wanted));
      gifts.landfill.stages = 3; // Some maps have little land
      Object.assign(gifts.counts, {zones: 0}, some);
      simulation._cityTime += (6 - simulation._cityTime % 4) % 4; // The time of the month for it
      simulation._judgeGifts();
    }, [counts, next, KINDS]);
    await pause(700);
  };
  const build = async (x) => {
    await settled(page);
    await pressMap(page, x, 22);
    await page.locator('#buildButton').tap();
    await pause(GUARD);
  };
  const isAt = async (centre, x) => JSON.stringify(await find(page, centre)) === JSON.stringify({x, y: 22});
  // The outline comes up in the middle, and a press close to it wouldn't move it
  await lookAt(page, 69, 30, 20);

  await give({roads: 299});
  check('choice: takes more road', await openPage(page) === null);
  await give({roads: 300});
  await waitForPage(page, 'gift');
  const sheet = await text(page, 'sheetBody');
  check('choice: both are shown, with what they do', await text(page, 'sheetTitle') === '遊園地かカジノを置けます' &&
        /遊園地\s*収入 年 \$200\(電力が要る\)/.test(sheet) && /カジノ\s*収入 年 \$300\(電力が要る\)\s*周りの犯罪が増える/.test(sheet) &&
        sheet.includes('1つ目 道路のマス 300(済み)\n2つ目 道路のマス 400\n3つ目 道路のマス 500'), sheet);
  let faults = await checkLayout(page);
  check('choice: the sheet fits', faults.length === 0, faults.join('; '));
  await picture(page, 'show/choice-given');
  await choose(page, 'amusement-park');
  check('choice: the park was chosen', await tool(page) === 'amusement-park' && await isMarked(page));
  await build(61);
  check('choice: and is built', await isAt(1005, 61));
  await openGifts(page);
  check('choice: there is no other to place', await stateOf(page, 'leisure') === 'もらった数 1 / 置いた数 1(遊園地 1、カジノ 0)' &&
        await choiceButton(page, 'casino').count() === 0, await stateOf(page, 'leisure'));
  await closeSheet(page);

  // Two at once. Both at the same time in the sheet would be too many
  await give({roads: 500});
  await waitForPage(page, 'gift');
  await pressFooter(page, '後で');
  await give({roads: 0});
  await waitForPage(page, 'gift');
  await pressFooter(page, '後で');
  await openMenu(page);
  await page.locator('#sheetBody button', {hasText: /^お知らせの履歴$/}).tap();
  await waitForPage(page, 'history');
  check('choice: it is in the history', (await text(page, 'sheetBody')).includes('遊園地かカジノをもらいました'));
  await closeSheet(page);
  await openMenu(page);
  check('choice: counts as one thing to place in the menu', (await link(page).innerText()).includes('置けるもの 1'));
  await closeSheet(page);
  await openGifts(page);
  check('choice: the list has both, and how many of them', await stateOf(page, 'leisure') ===
        'もらった数 3 / 置いた数 1(遊園地 1、カジノ 0)' && await choiceButton(page, 'casino').count() === 1 &&
        await choiceButton(page, 'amusement-park').count() === 1, await stateOf(page, 'leisure'));
  await page.locator('[data-gift="leisure"]').scrollIntoViewIfNeeded();
  faults = await checkLayout(page);
  check('choice: the list fits', faults.length === 0, faults.join('; '));
  await picture(page, 'show/choice-list');
  await choose(page, 'casino');
  await build(64);
  await openGifts(page);
  await choose(page, 'casino');
  await build(67);
  await openGifts(page);
  check('choice: all three are on the map', await stateOf(page, 'leisure') === 'もらった数 3 / 置いた数 3(遊園地 1、カジノ 2)' &&
        await page.locator('.hasChoices .giftButton').count() === 0, await stateOf(page, 'leisure'));
  await closeSheet(page);

  // One is lost, and the player takes the other kind instead
  const clear = (x) => page.evaluate((left) => {
    for (let y = 21; y <= 23; y++)
      for (let i = left; i < left + 3; i++)
        window.oldCity.city.map.setTile(i, y, 0, 0);
  }, x - 1);
  await clear(64);
  await openGifts(page);
  check('choice: what is lost can be placed again', await stateOf(page, 'leisure') === 'もらった数 3 / 置いた数 2(遊園地 1、カジノ 1)' &&
        await page.locator('.hasChoices .giftButton').count() === 2);
  await choose(page, 'amusement-park');
  await build(64);
  check('choice: as the other kind', await page.evaluate(() => window.oldCity.city.map.getTileValue(64, 22)) === 1005);

  // The three newest
  for (const [id, name, counts, x, centre] of [['large-park', '大きな公園', {parks: 300}, 70, 1064],
                                               ['windmill', '風車', {zones: 150}, 73, 1073],
                                               ['station', '駅', {rails: 500}, 76, 1082]]) {
    await give({parks: 0, rails: 0, roads: 0, ...counts}, id);
    await waitForPage(page, 'gift');
    check(`${id}: is given`, await text(page, 'sheetTitle') === `${name}をもらいました`, await text(page, 'sheetTitle'));
    faults = await checkLayout(page);
    check(`${id}: the sheet fits`, faults.length === 0, faults.join('; '));
    await picture(page, `show/${id}-given`);
    await pressFooter(page, /^置く$/);
    await build(x);
    check(`${id}: is built`, await isAt(centre, x), JSON.stringify(await find(page, centre)));
  }
  await page.evaluate(() => { window.oldCity.city.hasGifts = false; });
  await passMonths(page, 3);
  await page.evaluate(() => { window.oldCity.city.hasGifts = true; });
  await calm();
  // In the town, one that has everything and one that has no power
  for (const [x, name] of [[67, 'casino'], [73, 'windmill']]) {
    await lookAt(page, x, 24);
    await pressMap(page, x, 22);
    await picture(page, `show/asking-${name}`);
    await pressMap(page, x, 22);
  }
  await page.evaluate(() => window.oldCity.city.map.putZone(20, 10, 987, 3));
  await lookAt(page, 20, 14);
  await pressMap(page, 20, 10);
  check('asking: tells what is missing', (await text(page, 'inspectedNote')).endsWith('電力も道路も無く、効果は4分の1'),
        await text(page, 'inspectedNote'));
  await picture(page, 'show/asking-no-power');
  await pressMap(page, 20, 10);
  await page.evaluate(() => {
    for (let y = 9; y <= 11; y++)
      for (let x = 19; x <= 21; x++)
        window.oldCity.city.map.setTile(x, y, 0, 0);
  });
  check('choice: all of them bring in money', await page.evaluate(() => window.oldCity.city.simulation.gifts.income) === 900,
        String(await page.evaluate(() => window.oldCity.city.simulation.gifts.income)));
  await lookAt(page, 71, 26, 21);
  await pause(3000);
  await picture(page, 'show/new-in-town');
  await lookAt(page, 73, 22, 40);
  await pause(500);
  await picture(page, 'show/new-in-town-close');
  for (const [x, name] of [[61, '遊園地'], [67, 'カジノ'], [70, '大きな公園'], [73, '風車'], [76, '駅']]) {
    await lookAt(page, x, 22);
    await pressMap(page, x, 22);
    check(`asking: ${name}`, await text(page, 'inspectedZone') === name, await text(page, 'inspectedZone'));
  }

  // The whole list, for the owner
  const before = await tiles(page);
  await page.evaluate(() => window.oldCity.save());
  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await setPaused(page, true);
  await pause(GUARD);
  check('choice: everything comes back with the city', await tiles(page) === before);
  await openGifts(page);
  check('choice: along with what was given', await stateOf(page, 'leisure') === 'もらった数 3 / 置いた数 3(遊園地 2、カジノ 1)',
        await stateOf(page, 'leisure'));
  const body = page.locator('#sheetBody');
  const [height, total] = await body.evaluate((e) => [e.clientHeight, e.scrollHeight]);
  for (let i = 0; i * (height - 60) < total - 60; i++) {
    await body.evaluate((e, top) => { e.scrollTop = top; }, i * (height - 60));
    await pause(100);
    await picture(page, `show/list-${i + 1}`);
  }
  await closeSheet(page);
  await finish(s, 'choice');
}


// Borrowing, and what the budget says about it until it is paid back
async function checkBank(browser, url) {
  const s = await open(browser, url, TALL);
  const {page} = s;
  await enable(page);
  await page.reload();
  await newCity(page);
  await setPaused(page, true);
  await page.evaluate(() => { window.oldCity.sheets.openCongratulations = () => undefined; });
  await buildTown(page, {areGiftsGiven: false});
  await page.evaluate(() => { window.oldCity.city.hasGifts = false; });
  await passMonths(page, 30);
  await page.evaluate(() => {
    const game = window.oldCity;
    game.city.hasGifts = true;
    game.notices.lastDisaster = -Infinity;
    game.notices.next = game.notices.current = null;
    game.hud.showAnnouncement(null);
    game.hud.update();
  });

  // Everything else has been given already
  await page.evaluate((kinds) => {
    const {simulation} = window.oldCity.city;
    const {gifts} = simulation;
    gifts.earned = kinds.filter((id) => id !== 'bank').concat(['leisure', 'leisure']);
    gifts.waiting = [];
    gifts.landfill.stages = 3; // Some maps have little land
    gifts.counts.population = 10000;
    simulation.budget.setFunds(2000);
    simulation._cityTime += (6 - simulation._cityTime % 4) % 4; // The time of the month for it
    simulation._judgeGifts();
  }, KINDS);
  check('bank: is not given to a city with enough money', await page.evaluate(() =>
    !window.oldCity.city.simulation.gifts.isEarned('bank')));
  await page.evaluate(() => {
    const {simulation} = window.oldCity.city;
    simulation.budget.setFunds(1999);
    simulation._judgeGifts();
  });
  await waitForPage(page, 'gift');
  const TERMS = '置くと $10,000 を借りる\n借りられるのは1回だけ\n毎年 $500、合計 $10,500 を返す\n撤去しても、返済は続く';
  check('bank: is given, along with the terms', await text(page, 'sheetTitle') === '銀行をもらいました' &&
        (await text(page, 'sheetBody')).includes(TERMS) && (await text(page, 'sheetBody')).includes('資金 $2,000未満'),
        await text(page, 'sheetBody'));
  let faults = await checkLayout(page);
  check('bank: everything fits', faults.length === 0, faults.join('; '));
  await picture(page, 'show/bank-given');
  await pressFooter(page, '後で');
  await openGifts(page);
  check('bank: the list has the terms too', (await page.locator('[data-gift="bank"]').innerText()).includes(TERMS));
  await lookAt(page, 61, 22);
  await placeButton(page, 'bank').tap();
  await pause(GUARD);
  await pressMap(page, 61, 22);
  check('bank: nothing is borrowed before it is built', await funds(page) === 1999);
  const spent = await page.evaluate(() => window.oldCity.placement.plan.cost);
  await page.locator('#buildButton').tap();
  await pause(GUARD);
  check('bank: brings the money when it is built', await funds(page) === 1999 - spent + 10000 &&
        (await text(page, 'funds')).includes('11,999'), await text(page, 'funds'));
  await openGifts(page);
  check('bank: the list tells what is owed', (await page.locator('[data-gift="bank"]').innerText())
    .includes('返済の残り $10,500(毎年 $500)') && (await stateOf(page, 'bank')).startsWith('設置済み'));
  await page.locator('[data-gift="bank"]').scrollIntoViewIfNeeded();
  await picture(page, 'show/bank-list');
  await closeSheet(page);
  await pressMap(page, 61, 22);
  check('bank: asking tells it too', (await text(page, 'inspectedNote')).includes('返済の残り $10,500'));

  // Building it again
  const pullDown = () => page.evaluate(() => {
    for (let y = 21; y <= 23; y++)
      for (let x = 60; x <= 62; x++)
        window.oldCity.city.map.setTile(x, y, 0, 0);
  });
  await pullDown();
  const before = await funds(page);
  await openGifts(page);
  check('bank: can be placed again, without a second loan', await stateOf(page, 'bank') === 'もらった(未設置)' &&
        !(await page.locator('[data-gift="bank"]').innerText()).includes('借りる'));
  await placeButton(page, 'bank').tap();
  await pause(GUARD);
  await pressMap(page, 61, 22);
  await page.locator('#buildButton').tap();
  await pause(GUARD);
  check('bank: which brings nothing', await find(page, 1028) !== null && await funds(page) === before);
  // The payments go on without it
  await pullDown();

  // The budget
  const repayment = () => page.locator('[data-budget="repayment"]').innerText();
  const figures = async () => (await page.locator('.summary dd').allInnerTexts()).map((figure) =>
    Number(figure.replace('−', '-').replace(/[^-0-9]/g, '')));
  const openBudget = async () => {
    await openMenu(page);
    await page.locator('#sheetBody button', {hasText: /^予算$/}).tap();
    await waitForPage(page, 'budget');
  };
  await openBudget();
  check('budget: expects the payment', /銀行への返済\s*\$500\s*残り \$10,000/.test(await repayment()), await repayment());
  let [income, spending, balance, after] = await figures();
  check('budget: counts it as spending', balance === income - spending && after === before + balance &&
        spending === 500 + await page.evaluate(() => {
          const {road, police, fire} = window.oldCity.city.getBudget().needs;
          return road + police + fire;
        }), `${income} ${spending} ${balance} ${after}`);
  faults = await checkLayout(page);
  check('budget: everything fits', faults.length === 0, faults.join('; '));
  await page.locator('[data-budget="repayment"]').scrollIntoViewIfNeeded();
  await picture(page, 'show/bank-budget');
  await closeSheet(page);

  // The end of the year
  await page.evaluate(() => {
    const {city} = window.oldCity;
    const {simulation} = city;
    city.isAutoBudget = false;
    city.hasDisasters = false;
    simulation._cityTime += 47 - simulation._cityTime % 48;
    simulation._phaseCycle = 0;
    city.setSpeed(3);
  });
  await waitForPage(page, 'budget');
  const dueRow = await repayment();
  const dueFigures = await figures();
  [income, spending, balance, after] = dueFigures;
  check('due: the bank gets its share', /銀行への返済\s*\$500\s*残り \$10,000/.test(dueRow) && spending >= 500 &&
        balance === income - spending, `${dueRow} ${dueFigures}`);
  await page.locator('[data-budget="repayment"]').scrollIntoViewIfNeeded();
  await picture(page, 'show/bank-due');

  const comeBack = async () => {
    await page.goto('about:blank');
    await page.goto(url + '?debug=1');
    await page.locator('#continueButton').tap();
    await page.waitForFunction(() => window.oldCity !== undefined);
    await pause(GUARD);
  };
  await page.evaluate(() => window.oldCity.save());
  await comeBack();
  await waitForPage(page, 'budget');
  check('due: is the same after coming back in the middle of it', await repayment() === dueRow &&
        (await figures()).join() === dueFigures.join(), `${await repayment()} ${await figures()}`);
  await page.locator('#sheetFooter button', {hasText: /^決定$/}).tap();
  await pause(100);
  await setPaused(page, true);
  await pause(GUARD);
  check('due: that is what the city has left', await funds(page) === after, `${await funds(page)}, expected ${after}`);
  await page.evaluate(() => window.oldCity.save());
  await comeBack();
  await openGifts(page);
  check('coming back: what is owed is still known', (await page.locator('[data-gift="bank"]').innerText())
    .includes('返済の残り $10,000(毎年 $500)'));
  await closeSheet(page);

  // Paid back
  await page.evaluate(() => { window.oldCity.city.simulation.gifts.loan.remaining = 0; });
  await openBudget();
  check('budget: is silent when nothing is owed any more', await page.locator('[data-budget="repayment"]').count() === 0);
  await closeSheet(page);
  await finish(s, 'bank');
}


// Turning water into land
async function checkLandfill(browser, url) {
  const s = await open(browser, url, DEVICES.iphoneSE);
  const {page} = s;
  await enable(page);
  await page.reload();
  await newCity(page);
  await setPaused(page, true);
  // A coast in the west, with 1,400 tiles of land, and a channel in the sea
  await page.evaluate(() => {
    const {map} = window.oldCity.city;
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 120; x++)
        map.setTile(x, y, x < 14 ? 0 : x === 14 ? 17 : x === 30 ? 4 : 2, x === 14 ? 0x1000 : 0);
  });
  await lookAt(page, 20, 50);
  await passMonths(page, 2);
  await waitForPage(page, 'gift');
  const LEFT = (count) => `残り ${count} 区画`;
  check('landfill: is given when there is little land', await text(page, 'sheetTitle') === '埋立地をもらいました' &&
        (await text(page, 'sheetBody')).includes('空き地が1,500、1,000、500マスを下回るごとに、3区画') &&
        (await text(page, 'sheetBody')).includes(LEFT(3)), await text(page, 'sheetBody'));
  await picture(page, 'show/landfill-given');
  await pressFooter(page, '後で');
  await openMenu(page);
  check('landfill: the menu tells that there is something', (await link(page).innerText()).includes('置けるもの 1'));
  await closeSheet(page);
  await openGifts(page);
  check('landfill: the list tells how much, and how much land there is', await stateOf(page, 'landfill') === LEFT(3) &&
        (await page.locator('[data-gift="landfill"]').innerText()).includes('今の空き地 1,400マス') &&
        await page.locator('.giftButton').count() === 1);
  await page.locator('[data-gift="landfill"]').scrollIntoViewIfNeeded();
  await picture(page, 'show/landfill-list');

  await placeButton(page, 'landfill').tap();
  await pause(GUARD);
  await settled(page);
  const money = await funds(page);
  const before = await tiles(page);
  await pressMap(page, 18, 50);
  check('landfill: marks some water', await tool(page) === 'landfill' && await page.locator('#buildButton').isEnabled() &&
        await text(page, 'buildButton') === '埋め立てる' && await text(page, 'planTitle') === '埋立地 $0', await text(page, 'planTitle'));
  let faults = await checkLayout(page);
  check('landfill: everything fits', faults.length === 0, faults.join('; '));
  await picture(page, 'show/landfill-before');
  await pressMap(page, 18, 50);
  check('landfill: pressing the outline does nothing', await tiles(page) === before &&
        (await text(page, 'noticeText')).includes('埋め立てる'), await text(page, 'noticeText'));

  const isRefused = async () => await text(page, 'planNote') === '水の上だけに置けます' &&
    await page.locator('#buildButton').isDisabled() && await text(page, 'buildButton') === '埋め立てる';
  await pressMap(page, 14, 54);
  check('landfill: partly on land, it is refused', await isRefused(), await text(page, 'planNote'));
  await picture(page, 'show/landfill-refused');
  await pressMap(page, 12, 46);
  check('landfill: on land, it is refused', await isRefused());
  await lookAt(page, 28, 50);
  await pressMap(page, 29, 50);
  const isTooClose = async () => await text(page, 'planNote') === '船の通り道のそばには置けません' &&
    await page.locator('#buildButton').isDisabled();
  check('landfill: on the channel, it is refused', await isTooClose(), await text(page, 'planNote'));
  await pressMap(page, 28, 53);
  check('landfill: next to the channel, it is refused', await isTooClose(), await text(page, 'planNote'));
  faults = await checkLayout(page);
  check('landfill: the reason fits', faults.length === 0, faults.join('; '));
  await picture(page, 'show/landfill-near-channel');
  await pressMap(page, 27, 56);
  check('landfill: one tile away from it, it is not', await page.locator('#buildButton').isEnabled());

  await lookAt(page, 20, 50);
  await pressMap(page, 18, 50);
  await page.locator('#buildButton').tap();
  await pause(GUARD);
  const after = (await tiles(page)).split(',');
  const changed = before.split(',').reduce((all, tile, i) => tile === after[i] ? all :
    [...all, `${i % 120},${Math.floor(i / 120)}:${tile}>${after[i]}`], []);
  const expected = [49, 50, 51].reduce((all, y) => [...all, ...[17, 18, 19].map((x) => `${x},${y}:2>0`)], []);
  check('landfill: turns nine tiles of water into land, for free', changed.join() === expected.join() &&
        await funds(page) === money && await tool(page) === null, changed.join(' '));
  await pause(1500);
  await picture(page, 'show/landfill-after');
  await openGifts(page);
  check('landfill: there is one less', await stateOf(page, 'landfill') === LEFT(2));
  await placeButton(page, 'landfill').tap();
  await pause(GUARD);
  await pressMap(page, 18, 51);
  check('landfill: what is land now is no water', await isRefused());
  await page.locator('#cancelPlanButton').tap();
  await pause(GUARD);

  await page.evaluate(() => window.oldCity.save());
  await page.goto('about:blank');
  await page.goto(url + '?debug=1');
  await page.locator('#continueButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await setPaused(page, true);
  await pause(GUARD);
  check('landfill: the land is there after coming back', (await tiles(page)).split(',').join() === after.join());
  for (const count of [2, 1]) {
    await openGifts(page);
    check(`landfill: ${count} left`, await stateOf(page, 'landfill') === LEFT(count));
    await placeButton(page, 'landfill').tap();
    await pause(GUARD);
    await pressMap(page, 18, 50 + 3 * (3 - count));
    await page.locator('#buildButton').tap();
    await pause(GUARD);
  }
  await openGifts(page);
  check('landfill: is used up', await stateOf(page, 'landfill') === LEFT(0) && await page.locator('.giftButton').count() === 0);
  await closeSheet(page);
  await openMenu(page);
  check('landfill: the menu knows', !(await link(page).innerText()).includes('置けるもの'));
  await closeSheet(page);

  // It is land like any other
  await page.locator('#toolbar [data-tool="zones"]').tap();
  await pressMap(page, 18, 50);
  check('landfill: can be built on', await page.locator('#buildButton').isEnabled());
  await finish(s, 'landfill');
}


// A town that grows by itself, and the budget. Also takes the pictures for the owner
async function checkTown(browser, url) {
  const s = await open(browser, url, TALL);
  const {page} = s;
  await enable(page);
  await page.reload();
  await newCity(page);
  await setPaused(page, true);
  await page.evaluate(() => { window.oldCity.sheets.openCongratulations = () => undefined; });
  await buildTown(page, {areGiftsGiven: false});
  // It has enough road and zones for others, whose sheets would be in the way
  await page.evaluate((kinds) => {
    window.oldCity.city.simulation.gifts.earned = kinds.filter((id) => id !== 'mayor-house').concat(['leisure', 'leisure']);
  }, KINDS);
  let years = 0;
  for (; years < 20 && !await page.evaluate(() => window.oldCity.city.simulation.gifts.isEarned('mayor-house')); years++)
    await passMonths(page, 12);
  // The simulation has announced more than it would have in that time
  await page.evaluate(() => {
    const game = window.oldCity;
    game.newGifts = game.newGifts.filter((id) => id === 'mayor-house');
    game.notices.lastDisaster = -Infinity;
    game.notices.next = game.notices.current = null;
    game.hud.showAnnouncement(null);
    game.hud.update();
  });
  check('town: the population earns the first one', years < 20, `${years} years`);
  await lookAt(page, 58, 26);
  await waitForPage(page, 'gift');
  check('town: which is the house', await text(page, 'sheetTitle') === '市長公邸をもらいました');
  await picture(page, 'show/2-given');
  let faults = await checkLayout(page);
  check('town: everything fits', faults.length === 0, faults.join('; '));
  await pressFooter(page, /^置く$/);
  // Next to the houses, and to the right of the power plants
  await pressMap(page, 61, 22);
  await pause(3000);
  await picture(page, 'show/3-placing');
  await page.locator('#buildButton').tap();
  await pause(2500);
  check('town: is built', JSON.stringify(await find(page, 960)) === JSON.stringify({x: 61, y: 22}));
  // Next to the other buildings, it gets power within two months, as that isn't looked at every time
  // By then there might be another gift, and its sheet could open before anything here can prevent it
  await page.evaluate(() => { window.oldCity.city.hasGifts = false; });
  await passMonths(page, 3);
  await page.evaluate(() => { window.oldCity.city.hasGifts = true; });
  await pause(1000);
  check('town: has power', await page.evaluate(() => window.oldCity.city.simulation.gifts.isPowered('mayor-house')));
  await page.evaluate(() => {
    window.oldCity.notices.next = window.oldCity.notices.current = null;
    window.oldCity.hud.showAnnouncement(null);
  });
  await pause(500);
  await picture(page, 'show/4-placed');
  await openGifts(page);
  await picture(page, 'show/1-list');
  await closeSheet(page);

  // The money
  await page.evaluate(() => {
    const {gifts} = window.oldCity.city.simulation;
    gifts.found = {'zoo': {count: 1, powered: 1}, 'amusement-park': {count: 1, powered: 1}, 'library': {count: 1, powered: 0}};
  });
  await openMenu(page);
  await page.locator('#sheetBody button', {hasText: /^予算$/}).tap();
  await waitForPage(page, 'budget');
  const [income, tax] = await page.evaluate(() => {
    const {city} = window.oldCity;
    const situation = city.getBudget();
    const withGifts = situation.getIncome(7);
    city.simulation.gifts.found = {};
    return [withGifts, city.getBudget().getIncome(7)];
  });
  check('budget: tells about the income', (await text(page, 'sheetBody')).includes('収入のうち $300 は') && income === tax + 300 &&
        (await page.locator('.summary dd').first().innerText()) === '$' + income.toLocaleString('en-US'));
  faults = await checkLayout(page);
  check('budget: everything fits', faults.length === 0, faults.join('; '));
  await picture(page, 'budget');
  await closeSheet(page);
  await finish(s, 'town');
}


// Every state of every building, on several screens
async function checkScreens(browser, url) {
  for (const [name, device] of [['se', DEVICES.iphoneSE], ['tall', TALL], ['toolbars', DEVICES.iphoneSEToolbars],
                                ['landscape', DEVICES.landscapeSE]]) {
    const s = await open(browser, url, device);
    const {page} = s;
    await enable(page);
    await page.reload();
    await newCity(page);
    await setPaused(page, true);
    await flatten(page);
    await page.evaluate(() => {
      const {gifts} = window.oldCity.city.simulation;
      gifts.earned = ['mayor-house', 'zoo', 'leisure', 'leisure', 'leisure', 'expo', 'library', 'large-park', 'windmill', 'windmill'];
      gifts.counts = {airports: 1, fireStations: 2, parks: 456, policeStations: 1, population: 234560, ports: 1, rails: 1234,
                      roads: 12345, schools: 12, stadiums: 1, zones: 678};
      gifts.found = {library: {count: 1, powered: 0}};
      gifts.landfill = {left: 3, stages: 1};
      window.oldCity.city.map.putZone(20, 20, 969, 3);
      window.oldCity.city.map.putZone(30, 20, 960, 3);
      window.oldCity.city.map.putZone(34, 20, 1037, 3);
    });
    const report = async (what) => {
      const faults = await checkLayout(page);
      check(`${name}: ${what}: everything fits`, faults.length === 0, faults.join('; '));
      await picture(page, `${name}-${what}`);
    };
    await openMenu(page);
    await report('menu');
    await closeSheet(page);
    await openGifts(page);
    check(`${name}: tells that there is no power`, await stateOf(page, 'library') ===
          'もらった数 1 / 置いた数 1(停電あり)');
    await report('list');
    await page.locator('#sheetBody').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await report('list-end');
    await closeSheet(page);
    for (const id of [...KINDS, 'landfill']) {
      await page.evaluate((i) => window.oldCity.sheets.openGift(i), id);
      await pause(GUARD);
      await report(`given-${id}`);
      check(`${name}: given-${id}: the title takes one line`, await page.locator('#sheetTitle').evaluate((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        return new Set([...range.getClientRects()].map(({top}) => top)).size === 1;
      }));
      if (id === 'leisure')
        check(`${name}: both choices can be reached at once`, await page.evaluate(() => {
          const {bottom} = document.getElementById('sheetBody').getBoundingClientRect();
          return [...document.querySelectorAll('.giftChoice .giftButton')].every((e) => e.getBoundingClientRect().bottom <= bottom);
        }));
      await closeSheet(page);
    }
    await lookAt(page, 20, 20);
    await pressMap(page, 20, 20);
    check(`${name}: asking about the library`, await text(page, 'inspectedNote') ===
          '地価が上がる(中)\n収入 年 $100(電力が要る)\n電力が無く、収入は入らない', await text(page, 'inspectedNote'));
    await report('asking');
    await finish(s, name);
  }
}


run(async (browser, url) => {
  await checkPlay(browser, url);
  await checkGrown(browser, url);
  await checkHighTiles(browser, url);
  await checkSchools(browser, url);
  await checkChoice(browser, url);
  await checkBank(browser, url);
  await checkLandfill(browser, url);
  await checkTown(browser, url);
  await checkScreens(browser, url);
});
