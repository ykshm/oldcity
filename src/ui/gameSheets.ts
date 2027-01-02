/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { getGift, Gift, GiftBuilding, GiftToolId, PresentId } from '../giftTable';
import { makeBudgetPage } from './budgetSheet';
import { City, Disaster, DISASTERS, SPEEDS } from './city';
import { askConfirmation } from './confirmation';
import { Place } from './construction';
import { makeControlsPage } from './controlsPage';
import { create, createButton, setVisible } from './dom';
import { setFont } from './fonts';
import { makeChooserPage, makeGiftPage, makeGiftsPage, makeLandfillPage } from './giftSheet';
import { GraphPage } from './graphPage';
import { HistoryEntry, Notices } from './notices';
import { hasRoomForDesktop, readTraits } from './layout';
import { FontName, LayoutSetting, preferences } from './preferences';
import { createScreenInfo } from './screenInfo';
import { createChoice, createHeading, createLink, createNote, createSwitch, PageHolder, Sheet, SheetPage } from './sheet';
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
  onCities(): void;
  onExport(): void;
  // Another kind of screen may have to take over from this one
  onLayoutChosen(): void;
  // The player wants to put something that the city was given on the map
  onPlaceGift(id: GiftToolId): void;
  // Is the city being saved without trouble?
  isSaved(): boolean;
}

const PAUSED = 0; // Not one of SPEEDS

// Something that is either on or off
export interface Setting {
  name: string;
  texts: {title: string, note: string};
  isOn: boolean;
  set(isOn: boolean): void;
}

// A window that can stay open while the game goes on
export interface AsideHolder extends PageHolder {
  readonly hasFocus: boolean;
  setInFront(isInFront: boolean): void;
  update(page: SheetPage): void;
}

export type AsideName = 'status' | 'graph' | 'controls';

// What shows the pages on a computer. onUsed: the player turned to one of those aside
export type MakeWindows = (onToggled: (isOpen: boolean) => void, onUsed: (name: AsideName) => void) =>
  {main: PageHolder} & {[name in AsideName]: AsideHolder};

export class GameSheets {
  private sheet: PageHolder;
  // On a computer: what stays open while the game goes on, the one used last at the end
  private asides: AsideHolder[] = [];
  private windows: ReturnType<MakeWindows> | null = null;
  private graph: GraphPage | null = null;

  constructor(private city: City, private notices: Notices, private tileImage: HTMLImageElement,
              private listener: GameSheetsListener, makeWindows: MakeWindows | null = null) {
    const onToggled = (isOpen: boolean) => listener.onToggled(isOpen);
    if (makeWindows === null) {
      this.sheet = new Sheet(onToggled);
    } else {
      const windows = this.windows = makeWindows(onToggled, (name) => this.bringToFront(windows[name]));
      this.sheet = windows.main;
      this.asides = [windows.status, windows.graph, windows.controls];
    }
  }

  // On a computer, the menus at the top lead everywhere. There is no page to go back to
  private get backToMenu(): (() => void) | undefined {
    return this.windows === null ? this.openMenu : undefined;
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  close() {
    this.sheet.close();
  }

  // Is any of those open that stay open while the game goes on?
  get isAsideOpen(): boolean {
    return this.asides.some(({isOpen}) => isOpen);
  }

  get isAsideFocused(): boolean {
    return this.asides.some(({hasFocus, isOpen}) => isOpen && hasFocus);
  }

  // The one in use, or else the one in front
  closeAside() {
    const open = this.asides.filter(({isOpen}) => isOpen);
    const aside = open.filter(({hasFocus}) => hasFocus)[0] || open[open.length - 1];
    if (aside !== undefined) {
      aside.close();
    }
  }

  private bringToFront(aside: AsideHolder) {
    this.asides = this.asides.filter((other) => other !== aside).concat(aside);
    this.asides.forEach((other) => other.setInFront(other === aside));
  }

  dispose() {
    this.sheet.dispose();
    this.asides.forEach((aside) => aside.dispose());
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
    links.appendChild(createLink(strings.menuItems.cities, () => {
      this.sheet.close();
      listener.onCities();
    }));
    links.appendChild(createLink(strings.menuItems.exportCity, () => {
      this.sheet.close();
      listener.onExport();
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
    (this.windows === null ? this.sheet : this.windows.status).open({...this.makeStatus(), onBack});
  }

  // Only on a computer
  openGraph() {
    if (this.windows !== null) {
      this.graph = this.graph || new GraphPage((range) => this.city.getHistory(range));
      // First, as its size decides where there is room for the window
      this.graph.update();
      this.windows.graph.open(this.graph.getPage());
    }
  }

  // What the mouse and the keys do. It can stay open, so that the player can try it. Only on a computer
  openControls() {
    if (this.windows !== null) {
      this.windows.controls.open(makeControlsPage());
    }
  }

  // While the city goes on
  refreshAsides() {
    if (this.windows !== null && this.windows.status.isOpen) {
      this.windows.status.update(this.makeStatus());
    }
    if (this.windows !== null && this.windows.graph.isOpen && this.graph !== null) {
      this.graph.update();
    }
  }

  private makeStatus = (): SheetPage => makeStatusPage(this.city.name, this.city.getReport());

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
    const note = this.windows === null ? strings.gifts.laterNote :
      strings.desktop.laterNote(id === 'landfill' ? strings.gifts.names.landfill : strings.gifts.title);
    this.sheet.open(id === 'landfill' ? makeLandfillPage(city.getLandfill(), tileImage, later, place, note) :
                    makeGiftPage(getGift(id) as Gift, city.getGiven(id), city.debt, tileImage, later, place, note));
  }

  openGifts = () => {
    const {city, tileImage} = this;
    const page = makeGiftsPage(city.getGifts(), city.getLandfill(), city.debt, tileImage, (id) => this.placeGift(id));
    this.sheet.open({...page, onBack: this.backToMenu});
  }

  // For the tool on the screen for computers: what there is to place now. If that is just one thing, it takes no window
  chooseGift() {
    const {city, tileImage} = this;
    const gifts = city.getGifts().filter(({state}) => state === 'earned');
    const buildings = gifts.reduce((all, {id}) => all.concat((getGift(id) as Gift).buildings), [] as GiftBuilding[]);
    if (buildings.length === 0) {
      this.openGifts();
    } else if (buildings.length === 1) {
      this.listener.onPlaceGift(buildings[0].id);
    } else {
      this.sheet.open(makeChooserPage(gifts, buildings, city.debt, tileImage, (id) => this.placeGift(id), this.openGifts));
    }
  }

  private placeGift(id: GiftToolId) {
    this.sheet.close();
    this.listener.onPlaceGift(id);
  }

  private ask(disaster: Disaster, onAgreed: () => void, onCancel?: () => void) {
    askConfirmation({
      confirm: strings.disasters.start,
      onCancel,
      onConfirm: () => {
        onAgreed();
        this.listener.onDisaster(disaster, this.city.startDisaster(disaster));
      },
      text: strings.disasters.confirmation,
      title: strings.disasters.question(strings.disasters.names[disaster]),
    });
  }

  // For the menu on a computer. The city waits for the answer, as it does for a window
  askForDisaster(disaster: Disaster) {
    const onAnswered = () => this.listener.onToggled(false);
    this.listener.onToggled(true);
    this.ask(disaster, onAnswered, onAnswered);
  }

  private openDisasters = () => {
    const hasPlant = this.city.hasNuclearPlant;
    let chosen: Disaster | null = null;
    const start = createButton('danger', strings.disasters.start, () => {
      this.ask(chosen as Disaster, () => this.sheet.close());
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

    this.sheet.open({content: [list], footer: [start], name: 'disasters', onBack: this.backToMenu,
                     title: strings.menuItems.disasters});
  }

  // In the settings, and in the menu on a computer
  getSettings(): Setting[] {
    const {city, listener} = this;
    const {autoBudget, autoBulldoze, disasters, gifts, grid, sounds: soundTexts} = strings.settings;
    const settings: Setting[] = [];
    const add = (name: string, texts: {title: string, note: string}, isOn: boolean, set: (isOn: boolean) => void) => {
      settings.push({isOn, name, set: (value) => {
        set(value);
        listener.onChanged();
      }, texts});
    };
    add('autoBulldoze', autoBulldoze, city.isAutoBulldoze, (value) => { city.isAutoBulldoze = value; });
    add('autoBudget', autoBudget, city.isAutoBudget, (value) => { city.isAutoBudget = value; });
    add('disasters', disasters, city.hasDisasters, (value) => { city.hasDisasters = value; });
    add('grid', grid, preferences.hasGrid, (value) => { preferences.hasGrid = value; });
    // The switch on the side of an iPhone says nothing to somebody with a mouse
    add('sounds', this.windows === null ? soundTexts : {...soundTexts, note: strings.desktop.soundNote}, sounds.isOn, (value) => sounds.setOn(value));
    add('gifts', gifts, city.hasGifts, (value) => { city.hasGifts = preferences.hasGifts = value; });
    return settings;
  }

  openSettings = () => {
    const {listener} = this;
    const {font, layout} = strings.settings;
    const list = create('div', 'rows');
    this.getSettings().forEach(({isOn, name, set, texts}) => {
      const button = createSwitch(texts.title, texts.note, isOn, set);
      button.setAttribute('data-setting', name);
      list.appendChild(button);
    });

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
      onBack: this.backToMenu,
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
      onBack: this.backToMenu,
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
