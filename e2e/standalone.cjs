/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The game as opened from the home screen: no toolbars, and the notch and the home indicator over it. Only the size
// and the insets are simulated. See README.md

const {buildTown, check, checkLayout, finish, open, pause, picture, run} = require('./common.cjs');

const DEVICES = {
  standalone14: {width: 390, height: 844, scale: 3, insets: {top: 47, right: 0, bottom: 34, left: 0}},
  standaloneProMax: {width: 430, height: 932, scale: 3, insets: {top: 59, right: 0, bottom: 34, left: 0}},
  standaloneSE: {width: 375, height: 667, scale: 2, insets: {top: 20, right: 0, bottom: 0, left: 0}},
  standaloneLandscape: {width: 844, height: 390, scale: 3, insets: {top: 0, right: 47, bottom: 21, left: 47}},
};


// Nothing to read or press may be behind the notch or the home indicator
const checkInsets = (page, insets) => page.evaluate(({top, right, bottom, left}) => {
  const faults = [];
  for (const e of document.querySelectorAll('#app *, body > main *, body > header *')) {
    const isText = e.children.length === 0 && e.textContent.trim() !== '';
    if (!isText && !e.matches('button, a, input, svg, [role="slider"]'))
      continue;
    const r = e.getBoundingClientRect();
    const scroller = e.closest('[data-scrollable]');
    if (r.width === 0 || getComputedStyle(e).visibility === 'hidden')
      continue;
    // What scrolls may be anywhere, as long as the end can be moved clear. Its sides can't
    const isScrolling = scroller !== null && scroller.scrollHeight > scroller.clientHeight;
    if (r.left < left - 0.5 || r.right > innerWidth - right + 0.5 ||
        !isScrolling && (r.top < top - 0.5 || r.bottom > innerHeight - bottom + 0.5))
      faults.push(`${e.id || e.textContent.trim() || e.tagName} (${[r.left, r.top, r.right, r.bottom].map(Math.round)})`);
  }
  return faults;
}, insets);


// Phones have been seen to show less of the page than 100vh. A body with a transform takes the place of the screen for
// what is fixed inside it, which gives the game a screen shorter than 100vh
const SHORTENED = {
  shortSE: {width: 375, height: 667, scale: 2, missing: 20, insets: {top: 20, right: 0, bottom: 0, left: 0}},
  shortSENoInsets: {width: 375, height: 667, scale: 2, missing: 20, insets: {top: 0, right: 0, bottom: 0, left: 0}},
  short14: {width: 390, height: 844, scale: 3, missing: 47, insets: {top: 47, right: 0, bottom: 34, left: 0}},
  shortLandscape: {width: 667, height: 375, scale: 2, missing: 20, insets: {top: 0, right: 0, bottom: 0, left: 0}},
  SEBlackBar: {width: 375, height: 647, scale: 2, missing: 0, insets: {top: 0, right: 0, bottom: 0, left: 0}},
  s14BlackBar: {width: 390, height: 797, scale: 3, missing: 0, insets: {top: 0, right: 0, bottom: 34, left: 0}},
};

// Returns what is wrong with the screen, given how much of it is shown
const checkBars = (page, {missing, insets}) => page.evaluate(([hidden, bottomInset]) => {
  const faults = [];
  const end = innerHeight - hidden;
  const toolbar = document.getElementById('toolbar').getBoundingClientRect();
  if (Math.abs(toolbar.bottom - end) > 0.5)
    faults.push(`the bar ends at ${toolbar.bottom}, not ${end}`);
  for (const e of document.querySelectorAll('#toolbar span, #sheet:not([hidden]) #sheetFooter button')) {
    const r = e.getBoundingClientRect();
    if (r.width > 0 && r.bottom > end - bottomInset)
      faults.push(`${e.textContent} is cut off`);
  }
  // Nothing may lie on top of the texts
  for (const e of document.querySelectorAll('#toolbar span, #funds, #date, #population, .demandItem')) {
    const r = e.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (top === null || !(e.contains(top) || top.contains(e)))
      faults.push(`${e.textContent} is covered by ${top && top.id}`);
  }
  for (const e of document.querySelectorAll('#app, #app *')) {
    const style = getComputedStyle(e);
    if ((style.backdropFilter || 'none') !== 'none' || style.filter !== 'none' || (style.maskImage || 'none') !== 'none')
      faults.push(`${e.id} is blurred or masked`);
  }
  return faults;
}, [missing, insets.bottom]);

const checkShortened = async (browser, url, name) => {
  const device = SHORTENED[name];
  const s = await open(browser, url, device);
  const {page, cdp} = s;
  await cdp.send('Emulation.setSafeAreaInsetsOverride', {insets: device.insets});
  if (device.missing > 0)
    await page.addStyleTag({content: `body { transform: translateZ(0); height: calc(100% - ${device.missing}px) !important; }`});
  await pause(300);
  await picture(page, `${name}-start`);
  await page.locator('#newCityButton').tap();
  await pause(300);
  await picture(page, `${name}-new-city`);
  const start = await page.locator('#startCityButton').boundingBox();
  check(`${name}: the button to start is on the screen`,
        start.y + start.height <= device.height - device.missing - device.insets.bottom);
  await page.locator('#startCityButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  await page.locator('[data-tool="zones"]').tap();
  await pause(500);
  await page.touchscreen.tap(device.width / 2, device.height / 2);
  await pause(500);
  const faults = await checkBars(page, device);
  check(`${name}: the bars are whole and clear`, faults.length === 0, faults.join('; '));
  await picture(page, `${name}-building`);
  if (await page.locator('#cancelPlanButton').isVisible())
    await page.locator('#cancelPlanButton').tap();
  await page.locator('#menuButton').tap();
  await pause(450);
  await page.locator('#sheetBody button', {hasText: '設定'}).tap();
  await pause(450);
  const last = page.locator('#screenInfo');
  await last.scrollIntoViewIfNeeded();
  const box = await last.boundingBox();
  check(`${name}: the end of the settings can be seen`,
        box.y + box.height <= device.height - device.missing - device.insets.bottom + 0.5, JSON.stringify(box));
  await picture(page, `${name}-settings`);
  await finish(s, name);
};


run(async (browser, url) => {
  for (const name of Object.keys(SHORTENED))
    await checkShortened(browser, url, name);

  for (const name of Object.keys(DEVICES)) {
    const device = DEVICES[name];
    const s = await open(browser, url, device);
    const {page, cdp} = s;
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {insets: device.insets});
    await pause(300);
    const isSet = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('div'));
      probe.style.padding = 'var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left)';
      const {padding} = getComputedStyle(probe);
      probe.remove();
      return padding;
    });
    const {top, right, bottom, left} = device.insets;
    check(`${name}: is simulated`, [top, right, bottom, left].every((inset) => isSet.includes(`${inset}px`)), isSet);

    const report = async (what, isWhole = true) => {
      await pause(450);
      // The buttons of a sheet lie on top of the game, which stays where it was
      const faults = (await checkInsets(page, device.insets)).concat(isWhole ? await checkLayout(page) : []);
      check(`${name}: ${what} is clear of the notch and the home indicator`, faults.length === 0, faults.join('; '));
      await picture(page, `${name}-${what.replace(/ /g, '-')}`);
    };

    await report('the start screen');
    await page.locator('#newCityButton').tap();
    await report('the new city screen');
    await page.locator('#startCityButton').tap();
    await page.waitForFunction(() => window.oldCity !== undefined);
    await buildTown(page);
    await report('the game');

    const fills = await page.evaluate(() => {
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      return box('topBar').top === 0 && box('toolbar').bottom === innerHeight && box('map').height === innerHeight &&
             box('map').width === innerWidth;
    });
    check(`${name}: the map and the bars reach the edges`, fills);

    await page.locator('[data-tool="zones"]').tap();
    await page.locator('#toolRow button').first().tap();
    await page.evaluate(() => window.oldCity.camera.centreOn(33, 60));
    await pause(500);
    await page.touchscreen.tap(device.width / 2, device.height / 2);
    await report('building');
    await pause(500);
    if (await page.locator('#cancelPlanButton').isVisible())
      await page.locator('#cancelPlanButton').tap();
    await page.locator('[data-tool="view"]').tap();

    await page.locator('#menuButton').tap();
    await report('the menu');
    await page.locator('#sheetBody button', {hasText: '予算'}).first().tap();
    await report('the budget');
    await page.locator('#sheetBack').tap();
    await pause(450);
    await page.locator('#sheetBody button', {hasText: '都市の一覧へ'}).tap();
    await report('the start screen with a city');
    await page.locator('#continueMore').tap();
    await report('the question');
    await page.locator('#cancelButton').tap();

    for (const file of ['about', 'name_license']) {
      await page.goto(`${url}${file}.html`);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', {insets: device.insets});
      await pause(200);
      const faults = (await checkInsets(page, device.insets)).filter((fault) => !/,\d{3,}\)$/.test(fault));
      check(`${name}: the page ${file} is clear of the notch`, faults.length === 0, faults.slice(0, 5).join('; '));
      await picture(page, `${name}-${file}`);
    }
    await finish(s, name);
  }
});
