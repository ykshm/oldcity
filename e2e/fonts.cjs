/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The font made of dots and the smooth one: loading, failing to load, sharpness, and switching. See README.md

const {DEVICES, FONT, check, checkLayout, finish, newCity, open, pause, picture, run} = require('./common.cjs');

const GUARD = 450;
const isLoaded = (page) => page.evaluate(() =>
  Array.from(document.fonts).filter((face) => face.family.includes('Old City Pixel') && face.status === 'loaded').length === 2);
const waitForFonts = async (page) => {
  for (let i = 0; i < 50 && !await isLoaded(page); i++)
    await pause(100);
  await pause(300);
};
const familyOf = (page) => page.evaluate(() => document.documentElement.dataset.font);

// What a text takes in the font it is shown in. Characters are 1em or half of that in the one made of dots
const widthOf = (page, text) => page.evaluate((t) => {
  const span = document.createElement('span');
  span.textContent = t;
  span.style.cssText = 'position: absolute; white-space: nowrap; font-size: 24px';
  document.getElementById('app').appendChild(span);
  const {width} = span.getBoundingClientRect();
  span.remove();
  return width;
}, text);

// How many of a text's pixels are neither of the two colours it should consist of, as a share of those that aren't
// background
const blurOf = async (page, selector) => {
  const shot = await page.locator(selector).screenshot();
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    // Without the rounded corners
    const inset = Math.round(image.height * 0.25);
    const {data: d} = context.getImageData(inset, inset, image.width - 2 * inset, image.height - 2 * inset);
    const counts = {};
    for (let i = 0; i < d.length; i += 4)
      counts[d.slice(i, i + 3).join()] = (counts[d.slice(i, i + 3).join()] || 0) + 1;
    const [background, text = 0, ...others] = Object.values(counts).sort((a, b) => b - a);
    const blurred = others.reduce((a, b) => a + b, 0);
    return background === undefined ? 1 : blurred / (text + blurred);
  }, shot.toString('base64'));
};

// Marks a road, then answers with the pixels of the mark at its start
const markRoad = (page) => page.evaluate(() => {
  const g = window.oldCity;
  g.city.setPaused(true);
  for (let x = 50; x < 70; x++)
    for (let y = 40; y < 60; y++)
      g.city.map.setTile(x, y, 0, 0);
  g.camera.tileSize = 32;
  g.camera.centreOn(60, 50);
  g.selectTool('road');
  g.placement.press({x: 58, y: 50}, 0, 'move');
  g.placement.setEnd({x: 62, y: 50}, 0);
  g.updatePlan();
});
const readMark = (page) => page.evaluate(() => {
  const {camera: c, canvas} = window.oldCity;
  const {left, top} = c.mapToScreen({left: 58, top: 50, right: 59, bottom: 51});
  const ratio = devicePixelRatio;
  const size = 32 * ratio;
  const copy = document.createElement('canvas');
  copy.width = copy.height = size;
  const context = copy.getContext('2d', {willReadFrequently: true});
  context.drawImage(canvas, left * ratio, top * ratio, size, size, 0, 0, size, size);
  return Array.from(context.getImageData(0, 0, size, size).data).join();
});


async function checkLoading(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  const isDotted = FONT === 'pixel';
  if (isDotted)
    await waitForFonts(page);
  check('fonts: only what is used is loaded', await isLoaded(page) === isDotted && await familyOf(page) === FONT);
  const files = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name)
    .filter((name) => name.endsWith('.woff2')));
  check('fonts: from the same site, each once', files.length === (isDotted ? 2 : 0) && files.every((name) => name.startsWith(url)),
        files.length + ' files');
  const license = await page.evaluate(async () => (await fetch('fonts/PixelMplus-LICENSE.txt')).text());
  check('fonts: their license comes along', license.includes('Unlimited permission is granted') && license.includes('itouhiro') &&
        license.includes('modified versions of PixelMplus12'));
  await finish(s, 'loading');
}


async function checkSharpness(browser, url) {
  for (const name of ['iphone14', 'iphoneSE', 'proMax']) {
    const s = await open(browser, url, DEVICES[name]);
    const {page} = s;
    await waitForFonts(page);
    const blurs = {};
    const look = async (selector) => { blurs[selector] = await blurOf(page, selector); };
    await look('#newCityButton');
    await page.locator('#newCityButton').tap();
    await pause(100);
    for (const selector of ['#anotherMapButton', '#startCityButton', '#levels button:nth-child(2)'])
      await look(selector);
    await page.locator('#startCityButton').tap();
    await page.waitForFunction(() => window.oldCity !== undefined);
    await markRoad(page);
    await pause(300);
    await look('#buildButton');
    await look('#funds');
    await page.locator('#menuButton').tap();
    await pause(GUARD);
    for (const selector of ['.shortcuts button:nth-child(1)', '.shortcuts button:nth-child(2)', '#sheetBody .choice button:nth-child(2)',
                            '#sheetBody .choice button:nth-child(4)'])
      await look(selector);
    const worst = Math.max(...Object.values(blurs));
    check(`fonts: sharp on ${name}`, worst < 0.02,
          Object.keys(blurs).map((key) => `${key} ${(blurs[key] * 100).toFixed(1)}%`).join(', '));
    await finish(s, `sharpness on ${name}`);
  }
}


async function checkCharacters(browser, url) {
  const s = await open(browser, url, DEVICES.iphoneSE);
  const {page} = s;
  await waitForFonts(page);
  check('characters: figures, signs and letters are half as wide as kanji', await widthOf(page, '0123456789$,.%+−-Az') === 19 * 12 &&
        await widthOf(page, '都市〜「」、。ーア') === 9 * 24);
  await page.locator('#newCityButton').tap();
  await page.locator('#cityName').fill('龘靐市東京');
  await picture(page, 'rare-characters');
  await page.locator('#startCityButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await page.locator('#figures').tap();
  await pause(GUARD);
  await page.locator('.statistics').scrollIntoViewIfNeeded();
  await picture(page, 'rare-characters-status');
  const faults = await checkLayout(page);
  check('characters: those the font lacks are shown in the smooth one', faults.length === 0 &&
        (await page.locator('.statistics').innerText()).includes('龘靐市東京'), faults.join('; '));
  await finish(s, 'characters');
}


// Arriving late, or never
async function checkSlowness(browser, url) {
  for (const isLost of [false, true]) {
    const name = isLost ? 'lost' : 'late';
    const s = await open(browser, 'about:blank', DEVICES.iphone14, {query: '', isEmpty: true});
    const {page, problems} = s;
    let release;
    const released = new Promise((resolve) => { release = resolve; });
    await page.route('**/*.woff2', async (route) => {
      await released;
      await (isLost ? route.abort() : route.continue());
    });
    // Waiting for everything to load would be waiting for the fonts
    await page.goto(url + '?debug=1', {waitUntil: 'commit'});
    await page.locator('#newCityButton').waitFor();
    check(`${name}: the game can be started before the fonts are there`, !await isLoaded(page));
    await newCity(page);
    await markRoad(page);
    await pause(500);
    const before = await readMark(page);
    const widthBefore = await page.evaluate(() => document.getElementById('planLabel').offsetWidth);
    release();
    await pause(1000);
    const after = await readMark(page);
    await picture(page, `font-${name}-after`);
    const placed = await page.evaluate(() => {
      const label = document.getElementById('planLabel').getBoundingClientRect();
      const {left, right} = window.oldCity.camera.mapToScreen({left: 58, top: 50, right: 63, bottom: 51});
      return {off: Math.abs(label.left + label.right - left - right) / 2, width: label.width};
    });
    const faults = await checkLayout(page);
    if (isLost) {
      check('lost: the smooth font is used instead', !await isLoaded(page) && after === before && faults.length === 0, faults.join('; '));
      const expected = problems.filter((p) => !/ERR_FAILED|preload/.test(p));
      check('lost: nothing else goes wrong', expected.length === 0, expected.join('; '));
      await s.context.close();
    } else {
      check('late: what was painted on the map is painted again', await isLoaded(page) && after !== before);
      check('late: labels are placed again', placed.width !== widthBefore && placed.off <= 1 && faults.length === 0,
            `${widthBefore}px, then ${placed.width}px, ${placed.off}px off; ${faults.join('; ')}`);
      await finish({...s, problems: problems.filter((p) => !/preload/.test(p)), outside: []}, 'late');
    }
  }
}


async function checkSwitching(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  await newCity(page);
  await markRoad(page);
  await pause(300);
  const openSettings = async () => {
    await page.locator('#menuButton').tap();
    await pause(GUARD);
    await page.locator('#sheetBody button', {hasText: '設定'}).tap();
    await pause(GUARD);
  };
  const choose = (label) => page.locator('[data-setting="font"] button', {hasText: label}).tap();
  const chosen = () => page.locator('[data-setting="font"] [aria-checked="true"]').innerText();
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('oldcityPreferences')));

  const dotted = await readMark(page);
  await openSettings();
  check('switching: starts with the one made of dots', await chosen() === 'ドット' && await familyOf(page) === 'pixel');
  await page.locator('[data-setting="grid"]').tap();
  await choose('なめらか');
  await pause(300);
  check('switching: to the smooth one', await chosen() === 'なめらか' && await familyOf(page) === 'smooth' &&
        (await page.evaluate(() => getComputedStyle(document.getElementById('sheetTitle')).fontSize)) === '20px');
  check('switching: also on the map', await readMark(page) !== dotted);
  check('switching: other settings stay', JSON.stringify(await stored()) === '{"hasGrid":false,"font":"smooth"}', JSON.stringify(await stored()));
  const faults = await checkLayout(page);
  check('switching: everything fits', faults.length === 0, faults.join('; '));

  await page.reload();
  await page.locator('#continueButton').waitFor();
  await pause(300);
  check('switching: is remembered, and nothing is loaded for nothing', await familyOf(page) === 'smooth' && !await isLoaded(page));
  await page.locator('#continueButton').tap();
  await openSettings();
  await choose('ドット');
  await waitForFonts(page);
  check('switching: and back', await isLoaded(page) && await chosen() === 'ドット' && (await stored()).hasGrid === false);
  await finish(s, 'switching');
}


async function checkOtherPages(browser, url) {
  const s = await open(browser, url, DEVICES.iphone14);
  const {page} = s;
  for (const name of ['about.html', 'name_license.html']) {
    await page.goto(url + name);
    check(`${name}: keeps the smooth font`, await page.evaluate(() => !getComputedStyle(document.body).fontFamily.includes('Pixel') &&
          performance.getEntriesByType('resource').every((e) => !e.name.endsWith('.woff2'))));
  }
  await page.goto(url + 'about.html');
  check('about: names the font and its license', (await page.locator('main').innerText()).includes('PixelMplus12') &&
        await page.evaluate(async () => (await fetch(document.querySelector('a[href^="fonts/"]').href)).ok));
  await finish(s, 'other pages');
}


run(async (browser, url) => {
  await checkLoading(browser, url);
  await checkOtherPages(browser, url);
  if (FONT !== 'pixel')
    return;
  await checkSharpness(browser, url);
  await checkCharacters(browser, url);
  await checkSlowness(browser, url);
  await checkSwitching(browser, url);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
