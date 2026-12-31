/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The sounds: that they load, start, stop and are asked for at the right moments. Nothing is listened to. See README.md

const {DEVICES, check, checkLayout, finish, newCity, open, pause, picture, run} = require('./common.cjs');

const FILES = ['a', 'boing', 'e', 'o', 'oop', 'rumble', 'sorry', 'uhuh'];
const GUARD = 450; // ms for which the game ignores presses after some of them

// Keeps a record of what the page does with sounds, in window.sounds
const spy = () => {
  const names = new WeakMap();
  const log = window.sounds = {contexts: [], decoded: {}, played: [], startedBy: []};
  const {arrayBuffer} = Response.prototype;
  Response.prototype.arrayBuffer = async function() {
    const data = await arrayBuffer.call(this);
    names.set(data, this.url.replace(/.*\/|\..*/g, ''));
    return data;
  };
  const {decodeAudioData} = BaseAudioContext.prototype;
  BaseAudioContext.prototype.decodeAudioData = function(data, onDone, onFailed) {
    const name = names.get(data);
    return decodeAudioData.call(this, data, (buffer) => {
      names.set(buffer, name);
      log.decoded[name] = {duration: buffer.duration,
                           loudest: buffer.getChannelData(0).reduce((most, v) => Math.max(most, Math.abs(v)), 0)};
      onDone(buffer);
    }, onFailed);
  };
  const {start} = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function(...args) {
    log.played.push(`${names.get(this.buffer)} ${Math.round(this.playbackRate.value * 100)}`);
    return start.apply(this, args);
  };
  const Original = window.AudioContext;
  window.AudioContext = class extends Original {
    constructor(...args) {
      super(...args);
      log.contexts.push(this);
      log.startedBy.push(window.event ? window.event.type : 'nothing');
    }
  };
};

const openPage = async (browser, url, {preferences = null, isMissing = false, hasNoAudio = false} = {}) => {
  const s = await open(browser, url, DEVICES.iphoneSE, {isEmpty: true});
  s.requests = [];
  s.page.on('request', (r) => {
    if (/\/sounds\//.test(r.url()))
      s.requests.push(r.url().replace(/.*\/|\..*/g, ''));
  });
  await s.context.addInitScript(spy);
  if (hasNoAudio)
    await s.context.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; });
  if (preferences !== null)
    await s.context.addInitScript((p) => {
      if (localStorage.getItem('oldcityPreferences') === null)
        localStorage.setItem('oldcityPreferences', p);
    }, JSON.stringify(preferences));
  if (isMissing)
    await s.page.route('**/sounds/*', (route) => route.fulfill({status: 404, body: 'Not here'}));
  await s.page.goto(url + '?debug=1');
  await s.page.locator('#newCityButton').waitFor();
  return s;
};

const log = (page) => page.evaluate(() => ({
  decoded: window.sounds.decoded, played: window.sounds.played,
  states: window.sounds.contexts.map((c) => c.state), time: window.sounds.contexts.map((c) => c.currentTime),
}));
const isRunning = (page) => page.waitForFunction(() => {
  const {contexts} = window.sounds;
  return contexts.length > 0 && contexts[contexts.length - 1].state === 'running';
}, null, {timeout: 5000}).then(() => true, () => false);
// What was played since the last time
const takePlayed = (page) => page.evaluate(() => window.sounds.played.splice(0).join());

const clearMap = (page) => page.evaluate(() => {
  const {city} = window.oldCity;
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 120; x++)
      city.map.setTile(x, y, 0, 0);
  city.setPaused(true);
  city.simulation.budget.setFunds(1000000);
  window.oldCity.hud.showAnnouncement(null);
  window.oldCity.camera.tileSize = 24;
  window.oldCity.camera.centreOn(60, 50);
});
const tapTile = async ({page, touch}, x, y) => {
  const point = await page.evaluate(([mx, my]) => {
    const p = window.oldCity.camera.mapToScreen({left: mx + 0.5, top: my + 0.5, right: 0, bottom: 0});
    return [p.left, p.top];
  }, [x, y]);
  await touch.gesture([point], [point], {steps: 1});
  await pause(GUARD);
};
const tapButton = async (page, selector) => {
  await page.locator(selector).tap();
  await pause(GUARD);
};
const chooseTool = async (page, category, tool) => {
  await page.locator(`#toolbar [data-tool="${category}"]`).tap();
  if (tool !== undefined)
    await page.locator(`#toolRow [data-build="${tool}"]`).tap();
};
const openSettings = async (page) => {
  await tapButton(page, '#menuButton');
  await page.locator('#sheetBody button', {hasText: /^設定$/}).tap();
  await pause(GUARD);
};
const setHidden = (page, isHidden) => page.evaluate((hidden) => {
  if (hidden)
    Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'});
  else
    delete document.visibilityState;
  document.dispatchEvent(new Event('visibilitychange'));
}, isHidden);


async function checkOn(browser, url) {
  const s = await openPage(browser, url);
  const {page} = s;
  await pause(500);
  let l = await log(page);
  check('before the first press: nothing is made or read', l.states.length === 0 && s.requests.length === 0);
  await page.locator('#newCityButton').tap();
  await pause(500);
  check('before the game: nothing is read', s.requests.length === 0, s.requests.join());
  await page.locator('#startCityButton').tap();
  await page.waitForFunction(() => window.oldCity !== undefined);
  check('the game: sounds are running', await isRunning(page), (await log(page)).states.join());
  await page.waitForFunction((n) => Object.keys(window.sounds.decoded).length === n, FILES.length, {timeout: 5000})
    .catch(() => undefined);
  l = await log(page);
  check('the game: each file is read once', s.requests.slice().sort().join() === FILES.join(), s.requests.join());
  check('the game: every file can be decoded, and is not silent', FILES.every((name) => l.decoded[name] !== undefined &&
        l.decoded[name].duration > 0.05 && l.decoded[name].loudest > 0.1), JSON.stringify(l.decoded));
  // This Chromium lets sounds begin at any time. iOS doesn't
  const startedBy = await page.evaluate(() => window.sounds.startedBy.join());
  check('the game: there is one context, made by a press', startedBy === 'click', startedBy);
  await clearMap(page);
  await takePlayed(page);

  // Tools
  await chooseTool(page, 'zones', 'residential');
  check('choosing a tool: silent', await takePlayed(page) === '');
  await tapTile(s, 60, 50);
  check('marking a place: silent', await takePlayed(page) === '');
  await tapButton(page, '#buildButton');
  let heard = await takePlayed(page);
  check('building: is heard', heard === 'o 140', heard);

  await chooseTool(page, 'transport', 'road');
  await tapTile(s, 57, 46);
  await tapTile(s, 63, 46);
  await tapButton(page, '#buildButton');
  heard = await takePlayed(page);
  check('building a road: is heard once', heard === 'e 100' &&
        await page.evaluate(() => window.oldCity.city.map.getTileValue(60, 46) >= 64), heard);

  await chooseTool(page, 'facilities', 'park');
  await tapTile(s, 60, 54);
  await tapButton(page, '#cancelPlanButton');
  heard = await takePlayed(page);
  check('cancelling: is heard', heard === 'oop 100', heard);

  await chooseTool(page, 'bulldoze');
  await tapTile(s, 57, 46);
  await tapButton(page, '#buildButton');
  heard = await takePlayed(page);
  check('bulldozing: is heard', heard === 'rumble 100', heard);

  // The button is only wrong for the moment until the plan is worked out again. Presses by hand can't be relied on to hit it
  const buildAfter = (change) => page.evaluate((code) => {
    const game = window.oldCity;
    new Function('city', code)(game.city);
    game.build();
  }, change);
  await chooseTool(page, 'zones', 'commercial');
  await tapTile(s, 60, 54);
  await buildAfter('city.simulation.budget.setFunds(10)');
  heard = await takePlayed(page);
  check('building without the money: is refused', heard === 'sorry 100', heard);
  await page.evaluate(() => window.oldCity.city.simulation.budget.setFunds(100000));
  await tapButton(page, '#cancelPlanButton');
  await tapTile(s, 60, 54);
  await takePlayed(page);
  await buildAfter('const {start} = window.oldCity.placement; city.map.setTile(start.x, start.y, 2, 0)');
  heard = await takePlayed(page);
  check('building where something is in the way: is refused', heard === 'uhuh 100', heard);
  await tapButton(page, '#cancelPlanButton');

  await chooseTool(page, 'view');
  await takePlayed(page);
  await tapTile(s, 60, 50);
  heard = await takePlayed(page);
  check('looking at a place: is heard', heard === 'e 200', heard);

  // Time
  await tapButton(page, '#pauseButton');
  await tapButton(page, '#pauseButton');
  heard = await takePlayed(page);
  check('pausing: is heard', heard === 'boing 120,boing 90', heard);
  await tapButton(page, '#menuButton');
  for (const label of ['遅い', '速い', '停止']) {
    await page.locator('#sheetBody .choice button', {hasText: label}).tap();
    await pause(200);
  }
  heard = await takePlayed(page);
  check('the speed: is heard', heard === 'boing 110,boing 130,boing 90', heard);
  await tapButton(page, '#sheetClose');

  // Out of sight
  await setHidden(page, true);
  await pause(300);
  check('out of sight: sounds stop', (await log(page)).states.join() === 'suspended', (await log(page)).states.join());
  await setHidden(page, false);
  check('back again: sounds are running', await isRunning(page));
  const before = (await log(page)).time[0];
  await tapTile(s, 60, 50);
  await pause(1200);
  l = await log(page);
  check('back again: they go on as before', l.states.length === 1 && l.time[0] > before && l.played.join() === 'e 200',
        `${l.states.join()} ${l.played.join()}`);
  check('back again: nothing is read again', s.requests.length === FILES.length);
  await takePlayed(page);

  // As reported of iOS: running, but time stands still
  await page.evaluate(() => {
    Object.defineProperty(window.sounds.contexts[0], 'currentTime', {get: () => 5});
  });
  await setHidden(page, true);
  await setHidden(page, false);
  await tapTile(s, 63, 50);
  await pause(1200);
  l = await log(page);
  check('stuck after coming back: starts afresh', l.states.join() === 'closed,running', l.states.join());
  await takePlayed(page);
  await tapTile(s, 60, 50);
  heard = await takePlayed(page);
  check('stuck after coming back: is heard again', heard === 'e 200' && s.requests.length === FILES.length, heard);

  // Turning them off
  await openSettings(page);
  const button = page.locator('[data-setting="sounds"]');
  check('the setting: is on at first', await button.getAttribute('aria-checked') === 'true');
  const faults = await checkLayout(page);
  check('the setting: fits', faults.length === 0, faults.join('; '));
  await button.scrollIntoViewIfNeeded();
  await picture(page, 'sounds-setting');
  await button.tap();
  await pause(300);
  check('turned off: the context is closed', (await log(page)).states.join() === 'closed,closed');
  await tapButton(page, '#sheetClose');
  await takePlayed(page);
  await tapTile(s, 60, 50);
  check('turned off: silent', await takePlayed(page) === '' && (await log(page)).states.length === 2);
  await openSettings(page);
  await button.tap();
  check('turned on again: running', await isRunning(page));
  await button.tap();
  await tapButton(page, '#sheetClose');
  await finish(s, 'on');
}


async function checkOff(browser, url) {
  const s = await openPage(browser, url, {preferences: {hasSounds: false}});
  const {page} = s;
  await newCity(page);
  await clearMap(page);
  await chooseTool(page, 'zones', 'residential');
  await tapTile(s, 60, 50);
  await tapButton(page, '#buildButton');
  await setHidden(page, true);
  await setHidden(page, false);
  await tapButton(page, '#pauseButton');
  await pause(500);
  const l = await log(page);
  check('off: nothing is made, read or played', l.states.length === 0 && s.requests.length === 0 && l.played.length === 0);
  await openSettings(page);
  await page.locator('[data-setting="sounds"]').tap();
  check('off: can be turned on', await isRunning(page));
  await pause(500);
  check('off: then the files are read', s.requests.length === FILES.length);
  await finish(s, 'off');
}


async function checkWithout(browser, url) {
  for (const [name, options] of [['missing files', {isMissing: true}], ['no audio', {hasNoAudio: true}]]) {
    const s = await openPage(browser, url, options);
    const {page} = s;
    await newCity(page);
    await pause(500);
    await clearMap(page);
    await chooseTool(page, 'zones', 'residential');
    await tapTile(s, 60, 50);
    await tapButton(page, '#buildButton');
    const isBuilt = await page.evaluate(() => window.oldCity.city.map.getTileValue(60, 50) === 244);
    check(`${name}: building works, silently`, isBuilt && await takePlayed(page) === '');
    check(`${name}: as expected`, s.requests.length === (options.isMissing ? FILES.length : 0), s.requests.join());
    await tapButton(page, '#pauseButton');
    await tapButton(page, '#menuButton');
    check(`${name}: the menu works`, await page.locator('#sheetTitle').innerText() === 'メニュー');
    // The answers of 404 are what is being tried here
    s.problems = s.problems.filter((p) => !/^404 .*\/sounds\/|status of 404/.test(p));
    await finish(s, name);
  }
}


run(async (browser, url) => {
  await checkOn(browser, url);
  await checkOff(browser, url);
  await checkWithout(browser, url);
});
