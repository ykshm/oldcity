/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Checks that several cities are kept, and that they can be written to files and read from them, on both kinds of screen.
// See README.md

const fs = require('fs');
const {DEVICES, buildTown, check, checkLayout, defineSavedCities, finish, near, open, pause, picture, run,
       text} = require('./common.cjs');

const GUARD = 450; // ms for which some presses are ignored after the last one
const MAX_CITIES = 20;
const PHONE = {width: 390, height: 844, scale: 3};
const LAPTOP = {width: 1280, height: 800, scale: 1};

// The two kinds of screen. Everything is done on each
const KINDS = {
  desktop: {
    device: LAPTOP,
    fromMenu: async (page, item) => {
      await page.locator('[data-menu="city"]').click();
      await page.locator(`[data-item="${item}"]`).click();
    },
    open: (browser, url, device, options) =>
      open({newContext: (o) => browser.newContext({...o, hasTouch: false, isMobile: false})}, url, device, {isMobile: false, ...options}),
    press: (locator) => locator.click(),
    sizes: [[960, 540], [1920, 1080], [1280, 800]],
  },
  mobile: {
    device: PHONE,
    fromMenu: async (page, item) => {
      await page.locator('#menuButton').tap();
      await pause(GUARD);
      const name = {cities: '都市の一覧へ', export: 'ファイルに書き出す', newCity: '新しい都市'}[item];
      await page.locator('#sheetBody button', {hasText: name}).tap();
    },
    open,
    press: (locator) => locator.tap(),
    sizes: [[375, 548], [430, 740], [390, 844]],
  },
};

const savedCities = (page) => page.evaluate(() => window.savedCities().map(({key, map, name, playedAt, totalFunds, version}) =>
  ({funds: totalFunds, key, map, name, playedAt, version})));
const isPlaying = (page, name) => page.waitForFunction((n) => window.oldCity !== undefined && window.oldCity.city.name === n, name);
const isAsking = (page) => page.locator('#confirmation').isVisible();
const isOnStart = (page) => page.locator('#loadCityButton').waitFor();
const names = (page) => page.locator('#cityList .cityName').allInnerTexts();
const row = (page, name) => page.locator('.cityRow', {has: page.locator('.cityName', {hasText: new RegExp(`^${name}$`)})});
const mapOf = (page) => page.evaluate(() => window.oldCity.city.map.getTileValuesForPainting(0, 0, 120, 100, []).map((t) => t & 0x3ff));
const chooseFile = (page, name, content) =>
  page.locator('#cityFile').setInputFiles({buffer: Buffer.from(content), mimeType: 'application/json', name});

// How the first screen looks, apart from what checkLayout finds
const findFaults = (page, kind) => page.evaluate((isDesktop) => {
  const faults = [];
  const content = document.getElementById('startContent').getBoundingClientRect();
  if (content.left < 0 || content.right > innerWidth + 0.5 || (isDesktop && (content.top < 0 || content.bottom > innerHeight)))
    faults.push(`it is too large: ${JSON.stringify(content)}`);
  for (const e of isDesktop ? document.querySelectorAll('#cityList, #aboutLink') : []) {
    const r = e.getBoundingClientRect();
    if (r.height > 0 && (r.height < 30 || r.bottom > content.bottom))
      faults.push(`${e.id} is cut off: ${r.top} to ${r.bottom}`);
  }
  for (const e of document.querySelectorAll('#startContent button, #startContent .cityRow')) {
    const r = e.getBoundingClientRect();
    if (r.width > 0 && (r.left < content.left || r.right > content.right + 0.5))
      faults.push(`"${e.textContent}" sticks out`);
    for (const child of e.matches('button') ? e.querySelectorAll('*') : []) {
      const c = child.getBoundingClientRect();
      if (c.width > 0 && (c.right > r.right + 0.5 || c.bottom > r.bottom + 0.5 || c.top < r.top - 0.5))
        faults.push(`"${child.textContent}" sticks out of its button`);
    }
  }
  return faults;
}, kind === 'desktop');

async function checkSizes(page, kind, name) {
  for (const [width, height] of KINDS[kind].sizes) {
    await page.setViewportSize({width, height});
    await pause(300);
    const faults = await findFaults(page, kind);
    if (kind === 'mobile')
      faults.push(...await checkLayout(page));
    check(`${kind}, ${name}: ${width}x${height}`, faults.length === 0, faults.join('; '));
    await picture(page, `${kind}-${name}-${width}x${height}`);
  }
}

const found = async (page, press, name) => {
  await page.locator('#cityName').fill(name);
  await press(page.locator('#startCityButton'));
  await isPlaying(page, name);
};


async function checkCities(browser, url, kind) {
  const {device, fromMenu, open: openKind, press} = KINDS[kind];
  const s = await openKind(browser, url, device);
  const {page} = s;
  check(`${kind}: no cities at first`, await page.locator('#continueRow').isHidden() && await page.locator('#otherCities').isHidden() &&
        await page.locator('#loadCityButton').isVisible());
  await checkSizes(page, kind, 'none');

  await press(page.locator('#newCityButton'));
  await found(page, press, 'みなと町');
  await buildTown(page);
  await page.evaluate(() => {
    const g = window.oldCity;
    g.city.simulation.budget.setFunds(4321);
    g.city.setPaused(true);
    g.camera.centreOn(40, 30);
    g.hasUnsavedChanges = true;
  });
  const first = await mapOf(page);
  if (kind === 'mobile') {
    await page.locator('#menuButton').tap();
    await pause(GUARD);
    const faults = await checkLayout(page);
    check('mobile: the menu fits', faults.length === 0, faults.join('; '));
    await picture(page, 'mobile-menu');
    await page.locator('#sheetClose').tap();
    await pause(GUARD);
  } else {
    await page.locator('[data-menu="city"]').click();
    await page.locator('[data-item="cities"]').hover();
    await picture(page, 'desktop-menu');
    await page.keyboard.press('Escape');
  }

  // To the first screen
  await fromMenu(page, 'cities');
  await isOnStart(page);
  let cities = await savedCities(page);
  check(`${kind}: going to the list saves the city`, cities.length === 1 && cities[0].funds === 4321 && cities[0].version === 9 &&
        await page.evaluate(() => window.oldCity === undefined));
  check(`${kind}: one city is there to go on with`, (await text(page, 'continueSummary')).includes('みなと町') &&
        await page.locator('#otherCities').isHidden());
  await checkSizes(page, kind, 'one');

  // A second one, from there
  await press(page.locator('#newCityButton'));
  check(`${kind}: another name is suggested only if the usual one is taken`, await page.locator('#cityName').inputValue() === 'マイタウン');
  await found(page, press, 'やまの里');
  await page.evaluate(() => window.oldCity.city.setPaused(true));
  await page.waitForFunction(() => window.savedCities().length === 2);
  cities = await savedCities(page);
  check(`${kind}: the first city stays when another begins`, cities.length === 2 && cities[0].name === 'やまの里' &&
        cities[1].name === 'みなと町' && cities[1].funds === 4321);

  // A third one, from within the game
  await fromMenu(page, 'newCity');
  await page.locator('#newCityScreen').waitFor();
  await pause(GUARD);
  await found(page, press, 'マイタウン');
  await page.evaluate(() => window.oldCity.city.setPaused(true));
  await page.waitForFunction(() => window.savedCities().length === 3);
  await fromMenu(page, 'cities');
  await isOnStart(page);
  check(`${kind}: the others are listed, the one played last first`, (await text(page, 'continueSummary')).includes('マイタウン') &&
        String(await names(page)) === 'やまの里,みなと町' && (await text(page, 'cityCount')).includes('3'), String(await names(page)));
  const fact = await row(page, 'みなと町').innerText();
  check(`${kind}: with the date and the population`, fact.includes('1900年1月') && fact.includes('人口'), fact.replace(/\s+/g, ' '));
  check(`${kind}: with pictures of their maps`, await page.waitForFunction(() =>
    [].every.call(document.querySelectorAll('.cityMap'), (c) => c.toDataURL().length > 3000)).then(() => true));
  await checkSizes(page, kind, 'several');
  await press(page.locator('#newCityButton'));
  check(`${kind}: the usual name is taken now`, await page.locator('#cityName').inputValue() === 'マイタウン2');
  await press(page.locator('#newCityBack'));

  // Going on with the first
  await press(row(page, 'みなと町').locator('.cityButton'));
  await isPlaying(page, 'みなと町');
  const back = await page.evaluate(() => ({centre: window.oldCity.camera.getCentre(), funds: window.oldCity.city.funds,
                                            isPaused: window.oldCity.city.isPaused}));
  check(`${kind}: going on with one from the list`, back.funds === 4321 && back.isPaused && near(back.centre.x, 40, 0.1) &&
        near(back.centre.y, 30, 0.1) && String(await mapOf(page)) === String(first));
  await page.evaluate(() => { const g = window.oldCity; g.city.simulation.budget.setFunds(777); g.hasUnsavedChanges = true; g.save(); });
  cities = await savedCities(page);
  check(`${kind}: it is saved where it was`, cities.length === 3 && cities[0].name === 'みなと町' && cities[0].funds === 777);

  // Reloading
  await page.reload();
  await isOnStart(page);
  check(`${kind}: after reloading, it is the one to go on with`, (await text(page, 'continueSummary')).includes('みなと町') &&
        String(await names(page)) === 'マイタウン,やまの里');
  await press(page.locator('#continueButton'));
  await isPlaying(page, 'みなと町');
  check(`${kind}: ... and goes on`, await page.evaluate(() => window.oldCity.city.funds) === 777);

  // Straight to another
  await fromMenu(page, 'cities');
  await isOnStart(page);
  await press(row(page, 'やまの里').locator('.cityButton'));
  await isPlaying(page, 'やまの里');
  check(`${kind}: the screen is that of the other city`, await page.locator('#gameScreen').isVisible() &&
        await page.evaluate(() => document.querySelectorAll('#gameScreen').length) === 1);
  await fromMenu(page, 'cities');
  await isOnStart(page);
  check(`${kind}: the one just played comes first`, (await text(page, 'continueSummary')).includes('やまの里'));

  // Deleting
  const more = async (name) => {
    await press(name === null ? page.locator('#continueMore') : row(page, name).locator('.cityMore'));
    await pause(GUARD);
  };
  await more('みなと町');
  await picture(page, `${kind}-more`);
  check(`${kind}: what can be done with a city`, await text(page, 'confirmationTitle') === 'みなと町' &&
        await page.locator('#otherButton').isVisible());
  await press(page.locator('#cancelButton'));
  check(`${kind}: nothing, for example`, !await isAsking(page) && (await savedCities(page)).length === 3);
  await more('みなと町');
  await press(page.locator('#confirmButton'));
  check(`${kind}: deleting is asked about`, await isAsking(page) && (await text(page, 'confirmationTitle')).includes('「みなと町」を消しますか') &&
        (await savedCities(page)).length === 3, await text(page, 'confirmationText'));
  // The second of two hasty presses does nothing
  await page.locator('#confirmButton').dispatchEvent('click');
  check(`${kind}: two presses in a row don't delete it`, (await savedCities(page)).length === 3);
  await pause(GUARD);
  await picture(page, `${kind}-delete`);
  if (kind === 'mobile') {
    const faults = await checkLayout(page);
    check('mobile: the question fits', faults.length === 0, faults.join('; '));
    await page.locator('#cancelButton').tap();
  } else {
    await page.keyboard.press('Escape');
  }
  check(`${kind}: it can be declined`, !await isAsking(page) && (await savedCities(page)).length === 3);
  await more('みなと町');
  await press(page.locator('#confirmButton'));
  await pause(GUARD);
  await press(page.locator('#confirmButton'));
  cities = await savedCities(page);
  check(`${kind}: only that one is deleted`, String(cities.map(({name}) => name)) === 'やまの里,マイタウン' &&
        String(await names(page)) === 'マイタウン');
  await more(null);
  await press(page.locator('#confirmButton'));
  await pause(GUARD);
  await press(page.locator('#confirmButton'));
  check(`${kind}: after deleting the first one, the next is on top`, (await text(page, 'continueSummary')).includes('マイタウン') &&
        await page.locator('#otherCities').isHidden() && (await savedCities(page)).length === 1);
  await finish(s, `${kind}, cities`);
}


async function checkFiles(browser, url, kind) {
  const {device, fromMenu, open: openKind, press} = KINDS[kind];
  const s = await openKind(browser, url, device);
  const {page} = s;
  await press(page.locator('#newCityButton'));
  await found(page, press, 'みなと/町');
  await buildTown(page);
  await page.evaluate(() => { const g = window.oldCity; g.city.setPaused(true); g.hasUnsavedChanges = true; g.save(); });
  const map = await mapOf(page);

  // From the game
  const download = async (act) => {
    const [file] = await Promise.all([page.waitForEvent('download'), act()]);
    return {content: fs.readFileSync(await file.path(), 'utf8'), name: file.suggestedFilename()};
  };
  const fromGame = await download(() => fromMenu(page, 'export'));
  check(`${kind}: the file is named after the city`, fromGame.name === 'みなと_町-1900-01.oldcity.json', fromGame.name);
  const written = JSON.parse(fromGame.content);
  check(`${kind}: the file says what it is`, written.format === 'oldcity-city' && written.version === 9 &&
        String(Object.keys(written)) === 'format,version,city' && !fromGame.content.includes('playedAt'), `${fromGame.content.length} characters`);
  check(`${kind}: the game is still there`, await page.locator('#gameScreen').isVisible() && await page.evaluate(() => window.oldCity !== undefined));

  // From the list
  await fromMenu(page, 'cities');
  await isOnStart(page);
  await press(page.locator('#continueMore'));
  await pause(GUARD);
  const fromList = await download(() => press(page.locator('#otherButton')));
  check(`${kind}: a saved city gives the same file`, JSON.stringify(JSON.parse(fromList.content).city.map) === JSON.stringify(written.city.map) &&
        fromList.name === fromGame.name && !await isAsking(page));

  // And back
  await chooseFile(page, fromGame.name, fromGame.content);
  await page.waitForFunction(() => window.savedCities().length === 2);
  let cities = await savedCities(page);
  check(`${kind}: reading the file adds a city`, cities[0].name === 'みなと/町' && cities[0].map === cities[1].map && cities[0].key !== cities[1].key);
  check(`${kind}: the page says so`, (await text(page, 'startMessage')).includes('読み込んで') && String(await names(page)) === 'みなと/町',
        await text(page, 'startMessage'));
  await checkSizes(page, kind, 'loaded');
  await press(page.locator('#continueButton'));
  await isPlaying(page, 'みなと/町');
  check(`${kind}: it is the same city`, String(await mapOf(page)) === String(map));
  await page.evaluate(() => { const g = window.oldCity; g.city.simulation.budget.setFunds(1); g.hasUnsavedChanges = true; g.save(); });
  cities = await savedCities(page);
  check(`${kind}: the two are separate from then on`, cities.length === 2 && cities[0].funds === 1 && cities[1].funds === 20000);
  await fromMenu(page, 'cities');
  await isOnStart(page);

  // What isn't right
  const change = (edit) => {
    const file = JSON.parse(fromGame.content);
    edit(file);
    return JSON.stringify(file);
  };
  const bad = {
    'another file': ['hello', 'このゲームの都市のファイルではない'],
    'half a file': [fromGame.content.slice(0, 20000), '途中で切れています'],
    'impossible values': [change((file) => { file.city.cityTax = 1000; }), 'あり得ない値'],
    'later version': [change((file) => { file.version = 10; }), '新しい版のゲーム'],
    'too large': [fromGame.content + new Array(1100000).join(' '), '大きすぎます'],
  };
  for (const name of Object.keys(bad)) {
    const [content, reason] = bad[name];
    await chooseFile(page, 'x.json', content);
    await page.locator('#confirmation').waitFor();
    await pause(GUARD);
    check(`${kind}: ${name}: is not read, and the page says why`, (await text(page, 'confirmationText')).includes(reason) &&
          await page.locator('#confirmButton').isHidden() && await page.locator('#otherButton').isHidden() &&
          (await savedCities(page)).length === 2, await text(page, 'confirmationText'));
    if (name === 'another file' || name === 'later version')
      await picture(page, `${kind}-failed-${name.replace(' ', '-')}`);
    await press(page.locator('#cancelButton'));
  }

  // No room
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(...args) {
      if (window.isFull)
        throw new DOMException('Full', 'QuotaExceededError');
      original.apply(this, args);
    };
    window.isFull = true;
  });
  await chooseFile(page, 'x.json', fromGame.content);
  await page.locator('#confirmation').waitFor();
  check(`${kind}: no room: says so`, (await text(page, 'confirmationText')).includes('場所が足りません') && (await savedCities(page)).length === 2);
  await pause(GUARD);
  await press(page.locator('#cancelButton'));

  // Leaving a city that can't be saved
  await press(page.locator('#continueButton'));
  await isPlaying(page, 'みなと/町');
  await page.evaluate(() => { window.oldCity.city.simulation.budget.setFunds(99); });
  for (const item of ['cities', 'newCity']) {
    await fromMenu(page, item);
    await page.locator('#confirmation').waitFor();
    await pause(GUARD);
    check(`${kind}: no room: leaving is asked about (${item})`, (await text(page, 'confirmationTitle')).includes('保存できていません'));
    if (item === 'cities')
      await picture(page, `${kind}-leave`);
    await press(page.locator('#cancelButton'));
    await pause(GUARD);
  }
  check(`${kind}: no room: declining leads back`, await page.locator('#gameScreen').isVisible() &&
        await page.evaluate(() => window.oldCity.city.funds) === 99);
  const rescued = await download(() => fromMenu(page, 'export'));
  check(`${kind}: no room: the city can still go to a file`, JSON.parse(rescued.content).city.totalFunds === 99);
  await pause(GUARD);
  await page.evaluate(() => { window.isFull = false; });
  await fromMenu(page, 'cities');
  await isOnStart(page);
  check(`${kind}: with room again, leaving saves it`, (await savedCities(page))[0].funds === 99);
  await finish(s, `${kind}, files`);
}


// Where a finger is the pointer, the sheet for sharing opens instead
async function checkSharing(browser, url) {
  const s = await open(browser, url, PHONE, {isEmpty: true});
  const {page} = s;
  await page.addInitScript(() => {
    window.shared = [];
    navigator.canShare = ({files}) => files.length === 1;
    navigator.share = ({files: [file], ...others}) => {
      // Safari insists on this
      const isPressed = navigator.userActivation.isActive;
      return file.text().then((content) => {
        window.shared.push({content, isPressed, name: file.name, others: Object.keys(others).length, type: file.type});
        if (window.shareError !== undefined)
          throw new DOMException('No', window.shareError);
      });
    };
  });
  let downloads = 0;
  page.on('download', () => downloads++);
  await page.goto(url + '?debug=1');
  await page.locator('#newCityButton').tap();
  await found(page, (locator) => locator.tap(), 'みなと町');
  const share = async (error) => {
    await page.evaluate((e) => { window.shared = []; window.shareError = e; }, error);
    await KINDS.mobile.fromMenu(page, 'export');
    await page.waitForFunction(() => window.shared.length === 1);
    await pause(GUARD);
    return page.evaluate(() => window.shared[0]);
  };
  const file = await share();
  check('sharing: is given the file and nothing else', file.isPressed && file.name === 'みなと町-1900-01.oldcity.json' && file.others === 0 &&
        file.type === 'application/json' && JSON.parse(file.content).format === 'oldcity-city' && downloads === 0, file.name);
  await share('AbortError');
  check('sharing: changing one\'s mind is fine', downloads === 0);
  await share('NotAllowedError');
  check('sharing: a download if it doesn\'t work', downloads === 1, String(downloads));
  await finish(s, 'sharing');
}


// With what earlier versions of the game have left, and with as many as there can be
async function checkLimit(browser, url, kind) {
  const {device, fromMenu, open: openKind, press} = KINDS[kind];
  const s = await openKind(browser, url, device);
  const {page} = s;
  await press(page.locator('#newCityButton'));
  await found(page, press, '古い町');
  await buildTown(page);
  await page.evaluate(() => { const g = window.oldCity; g.city.setPaused(true); g.hasUnsavedChanges = true; g.save(); });
  const map = await mapOf(page);

  // As version 8 stored it: one city, and the map at length
  await page.evaluate(() => {
    const [{key, playedAt, ...city}] = window.savedCities();
    const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const tiles = [];
    for (let i = 0; i < city.map.length; i += 3)
      tiles.push({value: [0, 1, 2].reduce((value, n) => value * 64 + digits.indexOf(city.map[i + n]), 0)});
    // Not when leaving the page, either
    window.oldCity.dispose();
    localStorage.removeItem(key);
    localStorage.setItem('oldcityGame', JSON.stringify({...city, map: tiles, version: 8}));
  });
  await page.reload();
  await isOnStart(page);
  check(`${kind}: the city of an earlier version is there`, (await text(page, 'continueSummary')).includes('古い町'));
  await press(page.locator('#newCityButton'));
  await found(page, press, '新しい町');
  await fromMenu(page, 'cities');
  await isOnStart(page);
  check(`${kind}: ... and in the list once there is another`, String(await names(page)) === '古い町');
  await press(row(page, '古い町').locator('.cityButton'));
  await isPlaying(page, '古い町');
  check(`${kind}: ... and goes on as it was`, String(await mapOf(page)) === String(map));
  await fromMenu(page, 'cities');
  await isOnStart(page);
  let cities = await savedCities(page);
  check(`${kind}: ... and is saved as version 9`, cities.length === 2 && cities[0].key === 'oldcityGame' && cities[0].version === 9);

  // Full. Two of them can't be read
  await page.evaluate((max) => {
    const stored = JSON.parse(localStorage.getItem('oldcityGame'));
    const all = ['ながいなまえのまちだよこれは', 'WWWWWWWWWWWWWWW', '海辺', '峠の茶屋'];
    for (let i = 2; i < max; i++)
      localStorage.setItem('oldcityCity.test' + i, i === 4 ? '{"name":' : JSON.stringify({
        ...stored, name: i < 6 ? all[i - 2] : '都市' + i, playedAt: stored.playedAt - i * 1000, version: i === 5 ? 99 : 9,
        _cityTime: i * 397, screen: {...stored.screen, population: i * 54321},
      }));
  }, MAX_CITIES);
  await page.reload();
  await isOnStart(page);
  check(`${kind}: at the limit, nothing can be added`, await page.locator('#newCityButton').isDisabled() &&
        await page.locator('#loadCityButton').isDisabled() && (await text(page, 'fullNote')).includes('20') &&
        (await names(page)).length === MAX_CITIES - 1);
  check(`${kind}: what can't be read is there, with the reason`, await page.locator('.cityRow', {hasText: '新しい版で'}).count() === 1 &&
        await page.locator('.cityRow', {hasText: '壊れています'}).count() === 1);
  await page.waitForFunction(() => [].every.call(document.querySelectorAll('.cityMap'), (c) =>
    c.toDataURL().length > 3000));
  await checkSizes(page, kind, 'full');
  const last = row(page, '都市19');
  await last.scrollIntoViewIfNeeded();
  await pause(200);
  await picture(page, `${kind}-full-end`);

  // By hand
  await page.evaluate(() => { document.getElementById('startScreen').scrollTop = 0; document.getElementById('cityList').scrollTop = 0; });
  const scrolled = () => page.evaluate(() => document.getElementById('startScreen').scrollTop + document.getElementById('cityList').scrollTop);
  if (kind === 'mobile') {
    await s.touch.gesture([[150, 800]], [[150, 400]]);
    await pause(600);
    check('mobile: a swipe beginning on a city scrolls, and opens nothing', await scrolled() > 200 &&
          await page.evaluate(() => window.oldCity === undefined), String(await scrolled()));
  } else {
    const box = await page.locator('#cityList').boundingBox();
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.wheel(0, 300);
    await pause(300);
    check('desktop: the wheel scrolls the list', await scrolled() > 200, String(await scrolled()));
  }

  await press(page.locator('.cityRow', {hasText: '新しい版で'}).locator('.cityMore'));
  await pause(GUARD);
  check(`${kind}: what can't be read can only be deleted`, await page.locator('#otherButton').isHidden() &&
        await page.locator('#confirmButton').isVisible(), await text(page, 'confirmationText'));
  await picture(page, `${kind}-unreadable`);
  await press(page.locator('#cancelButton'));

  // Within the game
  await page.evaluate(() => { document.getElementById('startScreen').scrollTop = 0; });
  await press(page.locator('#continueButton'));
  await isPlaying(page, '古い町');
  await fromMenu(page, 'newCity');
  await page.locator('#confirmation').waitFor();
  await pause(GUARD);
  check(`${kind}: at the limit, the game says so as well`, await text(page, 'confirmationTitle') === '都市がいっぱいです');
  await picture(page, `${kind}-full-game`);
  await press(page.locator('#cancelButton'));
  await pause(GUARD);
  check(`${kind}: ... and goes on`, await page.evaluate(() => window.oldCity !== undefined) && await page.locator('#gameScreen').isVisible() &&
        await page.locator('#newCityScreen').isHidden());
  await fromMenu(page, 'newCity');
  await page.locator('#confirmation').waitFor();
  await pause(GUARD);
  await press(page.locator('#otherButton'));
  await isOnStart(page);
  await row(page, '都市19').locator('.cityMore').scrollIntoViewIfNeeded();
  await press(row(page, '都市19').locator('.cityMore'));
  await pause(GUARD);
  await press(page.locator('#confirmButton'));
  await pause(GUARD);
  await press(page.locator('#confirmButton'));
  cities = await savedCities(page).catch(() => null);
  check(`${kind}: with one less, there is room again`, await page.locator('#newCityButton').isEnabled() &&
        await page.locator('#loadCityButton').isEnabled() && await page.locator('#fullNote').isHidden());
  // The ones that can't be read are noted in the console
  s.problems.splice(0, s.problems.length, ...s.problems.filter((p) => !p.startsWith('Unreadable saved game')));
  await finish(s, `${kind}, limit`);
}


// With nothing but what can't be read
async function checkUnreadable(browser, url, kind) {
  const {device, open: openKind, press} = KINDS[kind];
  const s = await openKind(browser, url, device);
  const {page} = s;
  const broken = '{"name":"みなと町","map":[';
  await page.evaluate((stored) => localStorage.setItem('oldcityGame', stored), broken);
  await page.reload();
  await isOnStart(page);
  check(`${kind}: a city that can't be read is not hidden`, await page.locator('#continueRow').isHidden() &&
        (await text(page, 'otherCitiesTitle')) === '保存した都市' && (await text(page, 'cityList')).includes('壊れています'));
  await checkSizes(page, kind, 'only-unreadable');
  await press(page.locator('#newCityButton'));
  await found(page, press, '新しい町');
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith('oldcityCity.')));
  check(`${kind}: ... nor is it overwritten`, await page.evaluate(() => localStorage.getItem('oldcityGame')) === broken);
  s.problems.splice(0, s.problems.length, ...s.problems.filter((p) => !p.startsWith('Unreadable saved game')));
  await finish(s, `${kind}, unreadable`);
}


// The same city in two tabs
async function checkTabs(browser, url, kind) {
  const {device, fromMenu, open: openKind, press} = KINDS[kind];
  const s = await openKind(browser, url, device);
  const {page} = s;
  await press(page.locator('#newCityButton'));
  await found(page, press, 'ふたご');
  await fromMenu(page, 'cities');
  await isOnStart(page);

  const other = await s.context.newPage();
  await other.addInitScript(defineSavedCities);
  await other.goto(url + '?debug=1');
  for (const tab of [page, other]) {
    await tab.bringToFront();
    await press(tab.locator('#continueButton'));
    await isPlaying(tab, 'ふたご');
  }
  const save = (tab, funds) => tab.evaluate((f) => {
    const g = window.oldCity;
    g.city.simulation.budget.setFunds(f);
    g.hasUnsavedChanges = true;
    g.save();
  }, funds);
  await save(page, 111);
  await save(other, 222);
  await pause(600);
  const cities = await savedCities(page);
  check(`${kind}, two tabs: neither overwrites the other`, String(cities.map(({funds}) => funds).sort()) === '111,222');
  check(`${kind}, two tabs: the player is told`, (await text(other, kind === 'desktop' ? 'newsText' : 'noticeText')).includes('別の都市として'),
        await text(other, kind === 'desktop' ? 'newsText' : 'noticeText'));
  await picture(other, `${kind}-two-tabs`);
  await save(page, 333);
  await save(other, 444);
  check(`${kind}, two tabs: once is enough`, String((await savedCities(page)).map(({funds}) => funds).sort()) === '333,444');
  await other.close();
  await finish(s, `${kind}, two tabs`);
}


run(async (browser, url) => {
  for (const kind of Object.keys(KINDS)) {
    await checkCities(browser, url, kind);
    await checkFiles(browser, url, kind);
    await checkLimit(browser, url, kind);
    await checkUnreadable(browser, url, kind);
    await checkTabs(browser, url, kind);
  }
  await checkSharing(browser, url);

  // Held sideways
  const s = await open(browser, url, DEVICES.landscape14);
  await s.page.locator('#newCityButton').tap();
  await found(s.page, (locator) => locator.tap(), 'よこなが');
  await s.page.evaluate(() => {
    window.oldCity.save();
    window.oldCity.dispose();
    const [{key, ...city}] = window.savedCities();
    for (let i = 0; i < 4; i++)
      localStorage.setItem('oldcityCity.test' + i, JSON.stringify({...city, name: '都市' + i}));
  });
  await s.page.reload();
  await isOnStart(s.page);
  const faults = [...await checkLayout(s.page), ...await findFaults(s.page, 'mobile')];
  check('landscape: the list fits', faults.length === 0, faults.join('; '));
  await picture(s.page, 'mobile-landscape');
  await s.page.evaluate(() => { document.getElementById('startScreen').scrollTop = 1000; });
  await picture(s.page, 'mobile-landscape-end');
  await finish(s, 'landscape');
});
