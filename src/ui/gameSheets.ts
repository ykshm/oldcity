/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { getGift, Gift, GiftToolId, PresentId } from '../giftTable';
import { makeBudgetPage } from './budgetSheet';
import { City, Disaster, DISASTERS, SPEEDS } from './city';
import { askConfirmation } from './confirmation';
import { Place } from './construction';
import { create, createButton, setVisible } from './dom';
import { setFont } from './fonts';
import { makeGiftPage, makeGiftsPage, makeLandfillPage } from './giftSheet';
import { HistoryEntry, Notices } from './notices';
import { hasRoomForDesktop, readTraits } from './layout';
import { FontName, LayoutSetting, preferences } from './preferences';
import { createScreenInfo } from './screenInfo';
import { createChoice, createHeading, createLink, createNote, createSwitch, Sheet, SheetPage } from './sheet';
import { sounds } from './sounds';
import { getSpeedCue } from './soundTable';
import { makeStatusPage } from './statusSheet';
import { strings } from './strings';

/*
 * The menu and everything it leads to, and the sheets that come up by themselves.
 */

export interface GameSheetsListener {
  // A sheet was opened or put away
  onToggled(isOpen: boolean): void;
  // The player changed something that has to be shown and saved
  onChanged(): void;
  onShowPlace(place: Place): void;
  // The place is null if nothing came of it
  onDisaster(disaster: Disaster, place: Place | null): void;
  onNewCity(): void;
  // Another kind of screen may have to take over from this one
  onLayoutChosen(): void;
  // The player wants to put something that the city was given on the map
  onPlaceGift(id: GiftToolId): void;
  // Is the city being saved without trouble?
  isSaved(): boolean;
}

const PAUSED = 0; // Not one of SPEEDS

export class GameSheets {
  private sheet: Sheet;

  constructor(private city: City, private notices: Notices, private tileImage: HTMLImageElement,
              private listener: GameSheetsListener) {
    this.sheet = new Sheet((isOpen) => listener.onToggled(isOpen));
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  close() {
    this.sheet.close();
  }

  dispose() {
    this.sheet.dispose();
  }

  openMenu = () => {
    const {city, listener} = this;
    const shortcuts = create('div', 'shortcuts');
    shortcuts.appendChild(createButton('', strings.menuItems.budget, () => this.openBudget(this.openMenu)));
    shortcuts.appendChild(createButton('', strings.menuItems.status, () => this.openStatus(this.openMenu)));

    const speed = createChoice(strings.menuItems.speed,
      [PAUSED].concat(SPEEDS).map((value, i) => ({texts: [strings.speeds[i]], value})), (value) => {
        if (value === PAUSED) {
          city.setPaused(true);
        } else {
          city.setSpeed(value);
        }
        showSpeed();
        sounds.play(getSpeedCue(value));
        listener.onChanged();
      });
    const showSpeed = () => speed.select(city.isPaused ? PAUSED : city.speedSetting);
    showSpeed();

    const links = create('div', 'rows');
    if (city.hasGifts) {
      const count = city.getGifts().filter(({state}) => state === 'earned').length +
        (city.getLandfill().left > 0 ? 1 : 0);
      const link = createLink(strings.menuItems.gifts(count), this.openGifts);
      link.setAttribute('data-link', 'gifts');
      links.appendChild(link);
    }
    links.appendChild(createLink(strings.menuItems.disasters, this.openDisasters));
    links.appendChild(createLink(strings.menuItems.history, this.openHistory));
    links.appendChild(createLink(strings.menuItems.settings, this.openSettings));
    links.appendChild(createLink(strings.menuItems.newCity, () => {
      this.sheet.close();
      listener.onNewCity();
    }));
    const about = create('a', 'row', strings.about);
    about.href = 'about.html';
    about.target = '_blank';
    about.rel = 'noopener';
    links.appendChild(about);

    const content = [shortcuts, createHeading(strings.menuItems.speed), speed.element, links];
    if (!listener.isSaved()) {
      content.unshift(createNote(strings.saveFailed));
    }
    this.sheet.open({content, name: 'menu', title: strings.menu});
  }

  // Leaving it in any way other than deciding keeps the settings. Even so, a bill that is due gets paid: the original
  // game stood still from then on
  openBudget(onBack?: () => void) {
    const {city, listener} = this;
    let isDecided = false;
    const {page, getSettings} = makeBudgetPage(city.getBudget(), () => {
      isDecided = true;
      this.sheet.close();
    });
    this.sheet.open({...page, onBack: city.isBudgetDue ? undefined : onBack, onLeave: () => {
      city.settleBudget(isDecided ? getSettings() : null);
      listener.onChanged();
    }});
  }

  openStatus(onBack?: () => void) {
    this.sheet.open({...makeStatusPage(this.city.name, this.city.getReport()), onBack});
  }

  openCongratulations(subject: string) {
    const {name} = this.city;
    const {rank, population} = strings.milestones[subject];
    const text = create('p', 'congratulations', strings.congratulations(name, rank, population));
    this.sheet.open({
      content: [text],
      footer: [createButton('primary', strings.carryOn, () => this.sheet.close())],
      name: 'congratulations',
      title: strings.congratulationsTitle(rank),
    });
  }

  // The city has just been given a building, or landfill
  openGift(id: PresentId) {
    const {city, tileImage} = this;
    const later = () => this.sheet.close();
    const place = (tool: GiftToolId) => this.placeGift(tool);
    this.sheet.open(id === 'landfill' ? makeLandfillPage(city.getLandfill(), tileImage, later, place) :
                    makeGiftPage(getGift(id) as Gift, city.getGiven(id), city.debt, tileImage, later, place));
  }

  private openGifts = () => {
    const {city, tileImage} = this;
    const page = makeGiftsPage(city.getGifts(), city.getLandfill(), city.debt, tileImage, (id) => this.placeGift(id));
    this.sheet.open({...page, onBack: this.openMenu});
  }

  private placeGift(id: GiftToolId) {
    this.sheet.close();
    this.listener.onPlaceGift(id);
  }

  private openDisasters = () => {
    const hasPlant = this.city.hasNuclearPlant;
    let chosen: Disaster | null = null;
    const start = createButton('danger', strings.disasters.start, () => {
      const disaster = chosen as Disaster;
      askConfirmation({
        confirm: strings.disasters.start,
        onConfirm: () => {
          this.sheet.close();
          this.listener.onDisaster(disaster, this.city.startDisaster(disaster));
        },
        text: strings.disasters.confirmation,
        title: strings.disasters.question(strings.disasters.names[disaster]),
      });
    });
    start.disabled = true;

    const list = create('div', 'rows');
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', strings.menuItems.disasters);
    const buttons = DISASTERS.map((disaster) => {
      const button = createButton('row choiceRow', '', () => {
        chosen = disaster;
        start.disabled = false;
        buttons.forEach((other) => other.setAttribute('aria-checked', String(other === button)));
      });
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', 'false');
      button.setAttribute('data-disaster', disaster);
      const isPossible = disaster !== 'meltdown' || hasPlant;
      button.disabled = !isPossible;
      const texts = create('span', 'rowTexts');
      texts.appendChild(create('span', 'rowTitle', strings.disasters.names[disaster]));
      texts.appendChild(create('span', 'rowNote', isPossible ? strings.disasters.notes[disaster] : strings.disasters.noPlant));
      button.appendChild(create('span', 'radio'));
      button.appendChild(texts);
      list.appendChild(button);
      return button;
    });

    this.sheet.open({content: [list], footer: [start], name: 'disasters', onBack: this.openMenu,
                     title: strings.menuItems.disasters});
  }

  openSettings = () => {
    const {city, listener} = this;
    const {autoBudget, autoBulldoze, disasters, font, gifts, grid, layout, sounds: soundTexts} = strings.settings;
    const list = create('div', 'rows');
    const add = (name: string, texts: {title: string, note: string}, isOn: boolean, set: (isOn: boolean) => void) => {
      const button = createSwitch(texts.title, texts.note, isOn, (value) => {
        set(value);
        listener.onChanged();
      });
      button.setAttribute('data-setting', name);
      list.appendChild(button);
    };
    add('autoBulldoze', autoBulldoze, city.isAutoBulldoze, (value) => { city.isAutoBulldoze = value; });
    add('autoBudget', autoBudget, city.isAutoBudget, (value) => { city.isAutoBudget = value; });
    add('disasters', disasters, city.hasDisasters, (value) => { city.hasDisasters = value; });
    add('grid', grid, preferences.hasGrid, (value) => { preferences.hasGrid = value; });
    add('sounds', soundTexts, sounds.isOn, (value) => sounds.setOn(value));
    add('gifts', gifts, city.hasGifts, (value) => { city.hasGifts = preferences.hasGifts = value; });

    const fonts = createChoice(font.title, (['pixel', 'smooth'] as FontName[]).map((value) =>
      ({texts: [font.names[value]], value})), (value) => {
        setFont(value);
        fonts.select(value);
        listener.onChanged();
      });
    fonts.select(preferences.font);
    fonts.element.setAttribute('data-setting', 'font');

    const layouts = createChoice(layout.title, (['auto', 'mobile', 'desktop'] as LayoutSetting[]).map((value) =>
      ({texts: [layout.names[value]], value})), (value) => {
        preferences.layout = value;
        layouts.select(value);
        listener.onLayoutChosen();
      });
    layouts.select(preferences.layout);
    layouts.element.setAttribute('data-choice', 'layout');
    // On a phone, there would be no way back
    const isTooSmall = !hasRoomForDesktop(readTraits()) && preferences.layout !== 'desktop';
    (layouts.element.lastElementChild as HTMLButtonElement).disabled = isTooSmall;

    const info = createScreenInfo();
    this.sheet.open({
      content: [list, createHeading(font.title), fonts.element, createHeading(layout.title), layouts.element,
                createNote(isTooSmall ? layout.tooSmall : layout.note), info.element],
      name: 'settings',
      onBack: this.openMenu,
      onLeave: info.dispose,
      title: strings.menuItems.settings,
    });
  }

  openHistory = () => {
    const {history} = this.notices;
    const list = create('ol', 'rows history');
    history.forEach((entry) => {
      const item = create('li');
      item.appendChild(this.makeEntry(entry));
      list.appendChild(item);
    });
    const page: SheetPage = {
      content: history.length === 0 ? [createNote(strings.history.empty)] : [list],
      name: 'history',
      onBack: this.openMenu,
      title: strings.menuItems.history,
    };
    this.sheet.open(page);
  }

  private makeEntry(entry: HistoryEntry): HTMLElement {
    const hasPlace = entry.place !== null;
    const element = hasPlace ? createButton('row', '', () => {
      // By now, a monster may be elsewhere
      const place = this.notices.locate(entry, this.city.sprites) as Place;
      this.sheet.close();
      this.listener.onShowPlace(place);
    }) : create('div', 'row');

    element.appendChild(create('span', 'dot ' + entry.kind));
    const texts = create('span', 'rowTexts');
    const date = strings.date(entry.date.year, entry.date.month);
    texts.appendChild(create('span', 'rowNote', entry.count > 1 ? strings.history.repeated(date, entry.count) : date));
    texts.appendChild(create('span', 'rowTitle', strings.announcements[entry.subject]));
    element.appendChild(texts);
    const action = create('span', 'rowAction', strings.showPlace);
    setVisible(action, hasPlace);
    element.appendChild(action);
    return element;
  }
}
