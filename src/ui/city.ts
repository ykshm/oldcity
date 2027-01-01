/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { BaseTool } from '../baseTool';
import { GameMap } from '../gameMap';
import { getStages, GiftBuildingId, GiftId, GIFTS, GiftToolId, PresentId } from '../giftTable';
import { countFreeLand, findGiftsOnMap, GiftProgress } from '../gifts';
import * as Messages from '../messages';
import { Simulation as UntypedSimulation } from '../simulation';
import { SPRITE_MONSTER, SPRITE_TORNADO } from '../spriteConstants';
import { Storage as UntypedStorage } from '../storage';
import { NUCLEAR } from '../tileValues';
import { BudgetSettings, BudgetSituation, estimateIncome, estimateNeeds, SERVICES, Upkeep } from './budgetPlan';
import { Construction, Place } from './construction';
import { History, HistoryRange, readHistory } from './history';
import { inspect, Inspection } from './inspection';
import { Sprite } from './mapView';
import { Announcement } from './notices';
import { SpriteMotion } from './spriteMotion';

/*
 * The city being played: the simulation, the passing of time, and saving and loading.
 *
 * This is the only part of the new screen that deals with the simulation's internals.
 */

// The simulation is written in plain Javascript
const Simulation = UntypedSimulation as any;
const Storage = UntypedStorage as any;

export const canStore: boolean = Storage.canStore;

export interface CityDate {
  year: number;
  month: number; // From 0
}

export interface Demand {
  residential: number;
  commercial: number;
  industrial: number;
}

// Our own addition to the saved game. The simulation neither reads nor writes it
export interface ScreenState {
  centreX: number;
  centreY: number;
  tileSize: number;
  speed: number;
  population: number;
  // The following are absent in cities saved by earlier versions
  // How many of MILESTONES the city has passed
  milestones?: number;
  // The taxes collected for the year that is over, if the player had yet to decide on its budget
  taxesDue?: number;
  // What has been set aside for the bank from those. Absent if nothing
  repaymentDue?: number;
  survey?: Survey;
  populations?: number[];
}

// What came out of the last yearly evaluation of the city
export interface Survey {
  approval: number;   // In percent
  problems: number[]; // As in strings.problems, the worst first
  assessedValue: number;
  lastScore: number;  // A year earlier
}

export interface Report {
  survey: Survey | null;
  population: number;
  // Compared with a year ago. Null if the city is younger, or that isn't known
  populationChange: number | null;
  score: number;
  cityClass: string;
  level: number;
  demand: Demand; // Each from -1 (far too many) to 1 (far too few)
}

export type GiftState = 'locked' | 'earned' | 'placed';

// One of the buildings that the city can be given
export interface GiftStatus {
  id: GiftId;
  // Earned if there are some left to place
  state: GiftState;
  // How many the city has been given, and how many of them are on the map
  given: number;
  placed: number;
  // The same for each of the buildings. There are two if the player can choose
  buildings: Array<{id: GiftBuildingId, placed: number}>;
  // Whether that goes for any of them
  hasNoPower: boolean;
  // Towards the next one, or the last one if there are no more
  progress: GiftProgress[];
}

// The water that the city may turn into land
export interface LandfillStatus {
  // How many places it can still fill
  left: number;
  // How often it has been given some
  stages: number;
  freeLand: number;
}

export type Disaster = 'monster' | 'fire' | 'flood' | 'crash' | 'meltdown' | 'tornado' | 'earthquake';
export const DISASTERS: Disaster[] = ['monster', 'fire', 'flood', 'crash', 'meltdown', 'tornado', 'earthquake'];

export const LEVELS: number[] = [Simulation.LEVEL_EASY, Simulation.LEVEL_MED, Simulation.LEVEL_HARD];
export const SPEEDS: number[] = [Simulation.SPEED_SLOW, Simulation.SPEED_MED, Simulation.SPEED_FAST];

// As in the original game. The simulation itself starts every city with the first of these
export const STARTING_FUNDS = [20000, 10000, 5000];

// The largest demand the simulation reports (see valves.js)
const DEMAND_RANGES: Demand = {residential: 2000, commercial: 1500, industrial: 1500};

const STEPS_PER_MONTH = 4;
const STEPS_PER_YEAR = 48;
const MONTHS_PER_YEAR = 12;

export interface SavedCity {
  date: CityDate;
  funds: number;
  population: number;
  name: string;
  screen: ScreenState | null;
  data: any;
}

const enum CensusState { Reliable, Loaded, Counting }

// How long the simulation makes us wait between steps, in ms (see Simulation.prototype._simFrame). As in the current
// version by the original developer: 3, 10 and 30 steps a second. A month takes 64 steps
export const STEP_INTERVALS: number[] = [];
STEP_INTERVALS[Simulation.SPEED_SLOW] = 333;
STEP_INTERVALS[Simulation.SPEED_MED] = 100;
STEP_INTERVALS[Simulation.SPEED_FAST] = 33;

// How long vehicles, monsters etc. take from one step to the next, in ms. From the same version.
// The distance of a step is up to the simulation
const SPRITE_INTERVALS: number[] = [];
SPRITE_INTERVALS[Simulation.SPEED_SLOW] = 1000 / 15;
SPRITE_INTERVALS[Simulation.SPEED_MED] = 1000 / 30;
SPRITE_INTERVALS[Simulation.SPEED_FAST] = 1000 / 30;

// Announced when the population first reaches these figures
const MILESTONES: Array<[string, number]> = [
  [Messages.REACHED_TOWN, 2000],
  [Messages.REACHED_CITY, 10000],
  [Messages.REACHED_CAPITAL, 50000],
  [Messages.REACHED_METROPOLIS, 100000],
  [Messages.REACHED_MEGALOPOLIS, 500000],
];

export class City {
  readonly map: any;
  readonly simulation: any;
  readonly construction: Construction;

  // Called when any of the figures below may have changed
  onFiguresChanged: () => void = () => undefined;
  // Called after each step of the simulation
  onStep: () => void = () => undefined;
  // Called when the simulation has news for the player
  onAnnouncement: (announcement: Announcement) => void = () => undefined;
  // Called when something can be heard, with the message for it, and the sprite it comes from, if any
  onSound: (message: string, sprite: Sprite | null) => void = () => undefined;
  // Called when the city is given a building, or landfill
  onGift: (id: PresentId) => void = () => undefined;
  // Called when a year is over and time waits for settleBudget
  onBudgetDue: () => void = () => undefined;

  demand: Demand;

  private speed: number;
  private isRunning = false;
  private isHeld = false;
  private timer = 0;
  private lastStepTime = 0;
  private motion = new SpriteMotion();
  private isYearOver = false;
  private isShort = false;
  private upkeep: Upkeep;
  private lastAnnouncement: Announcement | null = null;

  private survey: Survey | null = null;
  // One a month, the latest last
  private populations: number[] = [];

  // A city is usually saved halfway through a count of the population. Until the simulation has counted afresh, we show
  // the figure from when the city was saved
  private populationHint: number;
  private loadedMonth = -1;
  private census = CensusState.Reliable;
  private milestones = 0;

  constructor(map: any, level: number, readonly name: string, saved: SavedCity | null) {
    this.map = map;
    this.simulation = new Simulation(map, level, Simulation.SPEED_MED, saved === null ? null : saved.data);
    this.speed = Simulation.SPEED_MED;
    this.demand = {residential: 0, commercial: 0, industrial: 0};
    this.populationHint = 0;

    if (saved !== null) {
      BaseTool.load(saved.data);
      // The constructor loaded the city already, but then scanned the map as if the power was off, and counted the
      // population twice. The original game loads it again too
      this.simulation.load(saved.data);
      this.speed = this.simulation._speed || (saved.screen && saved.screen.speed) || Simulation.SPEED_MED;
      this.demand = {residential: saved.data.resValve, commercial: saved.data.comValve,
                     industrial: saved.data.indValve};
      this.populationHint = saved.population;
      this.loadedMonth = saved.date.month;
      this.census = CensusState.Loaded;
      this.milestones = saved.screen && saved.screen.milestones !== undefined ? saved.screen.milestones :
        MILESTONES.filter(([, population]) => saved.population >= population).length;
      if (saved.screen) {
        this.survey = saved.screen.survey || null;
        this.populations = saved.screen.populations || [];
        if (saved.screen.taxesDue !== undefined) {
          // Back to where Budget.prototype.doBudgetNow left off. The simulation doesn't save this
          this.simulation.budget.taxFund = saved.screen.taxesDue;
          this.simulation.budget.awaitingValues = true;
          this.simulation.gifts.lastRepayment = saved.screen.repaymentDue || 0;
          this.isYearOver = true;
        }
      }
    }

    this.upkeep = this.countUpkeep();
    this.construction = new Construction(map, this.simulation.budget);
    this.listen();
  }

  static found(map: any, level: number, name: string): City {
    // The tools share this setting. It may still be that of the last city
    BaseTool.setAutoBulldoze(true);
    const city = new City(map, level, name, null);
    city.simulation.budget.setFunds(STARTING_FUNDS[level]);
    return city;
  }

  static resume(saved: SavedCity): City {
    return new City(new GameMap(saved.data.width, saved.data.height), Simulation.LEVEL_EASY, saved.data.name, saved);
  }

  get funds(): number {
    return this.simulation.budget.totalFunds;
  }

  get date(): CityDate {
    return this.simulation.getDate();
  }

  get population(): number {
    return this.census === CensusState.Reliable ? this.simulation.evaluation.cityPop : this.populationHint;
  }

  get sprites(): Sprite[] {
    return this.simulation.spriteManager.spriteList;
  }

  // The same as they should be painted at this moment, which may be on the way to where they are
  getSpritesToPaint(): Sprite[] {
    return this.motion.place(this.sprites);
  }

  get isPaused(): boolean {
    return this.simulation.isPaused();
  }

  // Which speed the city has when it isn't paused
  get speedSetting(): number {
    return this.speed;
  }

  // Also ends a pause
  setSpeed(speed: number) {
    this.speed = speed;
    this.setPaused(false);
  }

  get isBudgetDue(): boolean {
    return this.isYearOver;
  }

  getBudget(): BudgetSituation {
    const {budget, _census: census, _gameLevel: level, gifts} = this.simulation;
    const toPercent = (share: number) => Math.round(share * 100);
    const {road, police, fire} = estimateNeeds(this.upkeep, level);
    return {
      funds: budget.totalFunds,
      // When due, the bank has had its share already
      debt: this.isYearOver && gifts.debt !== null ? gifts.debt + gifts.lastRepayment : gifts.debt,
      getIncome: (taxRate) => this.isYearOver ? budget.taxFund + gifts.lastRepayment :
        estimateIncome(census.totalPop, census.landValueAverage, taxRate, level) + gifts.income,
      getRepayment: (available) => this.isYearOver ? gifts.lastRepayment : gifts.getRepayment(available),
      giftIncome: gifts.income,
      isDue: this.isYearOver,
      isInhabited: this.isYearOver || this.population > 0 && census.totalPop > 0,
      isShort: this.isShort,
      needs: this.isYearOver ? {fire: budget.fireMaintenanceBudget, police: budget.policeMaintenanceBudget,
                                road: budget.roadMaintenanceBudget} : {fire, police, road},
      settings: {funding: {fire: toPercent(budget.firePercent), police: toPercent(budget.policePercent),
                           road: toPercent(budget.roadPercent)}, taxRate: budget.cityTax},
      year: this.date.year - 1,
    };
  }

  // Pass null to leave the settings as they are. If a year is over, this pays the bill, and time passes again
  settleBudget(settings: BudgetSettings | null) {
    const {budget} = this.simulation;
    if (settings !== null) {
      SERVICES.forEach((service) => { budget[service + 'Percent'] = settings.funding[service] / 100; });
      budget.setTax(settings.taxRate);
    }

    if (this.isYearOver) {
      this.isYearOver = this.isShort = false;
      budget.doBudgetWindow();
      this.schedule();
    } else if (settings !== null) {
      budget.updateFundEffects();
    }
  }

  getReport(): Report {
    const {evaluation, _gameLevel: level} = this.simulation;
    const {demand, populations} = this;
    const yearAgo = populations[populations.length - 1 - MONTHS_PER_YEAR];
    return {
      cityClass: evaluation.cityClass,
      demand: {
        commercial: demand.commercial / DEMAND_RANGES.commercial,
        industrial: demand.industrial / DEMAND_RANGES.industrial,
        residential: demand.residential / DEMAND_RANGES.residential,
      },
      level,
      population: this.population,
      populationChange: yearAgo === undefined ? null : this.population - yearAgo,
      score: evaluation.cityScore,
      survey: this.survey,
    };
  }

  // For the graphs. The simulation keeps these, and saves them
  getHistory(range: HistoryRange): History {
    const {_census: census, _cityTime: time, _phaseCycle: nextPhase} = this.simulation;
    return readHistory(census, range, time, nextPhase);
  }

  // What the simulation knows about each part of the map. Only to be read
  get blockMaps(): any {
    return this.simulation.blockMaps;
  }

  get isAutoBudget(): boolean {
    return this.simulation.budget.autoBudget;
  }

  set isAutoBudget(value: boolean) {
    this.simulation.budget.setAutoBudget(value);
  }

  get isAutoBulldoze(): boolean {
    return (BaseTool as any).getAutoBulldoze();
  }

  set isAutoBulldoze(value: boolean) {
    BaseTool.setAutoBulldoze(value);
  }

  get hasDisasters(): boolean {
    return this.simulation.disasterManager.disastersEnabled;
  }

  set hasDisasters(value: boolean) {
    this.simulation.disasterManager.disastersEnabled = value;
  }

  // Whether the city can be given any more buildings. Those it has stay as they are
  get hasGifts(): boolean {
    return this.simulation.gifts.enabled;
  }

  set hasGifts(value: boolean) {
    this.simulation.gifts.enabled = value;
  }

  getGifts(): GiftStatus[] {
    const {gifts} = this.simulation;
    const placed = findGiftsOnMap(this.map).map(({id}) => id);
    return GIFTS.map((gift) => {
      const given = gifts.getGiven(gift.id);
      const buildings = gift.buildings.map(({id}) => ({id, placed: placed.filter((other) => other === id).length}));
      const count = buildings.reduce((sum, building) => sum + building.placed, 0);
      return {
        buildings,
        given,
        hasNoPower: buildings.some(({id}) => gifts.isPowered(id) === false),
        id: gift.id,
        placed: count,
        progress: gifts.getProgress(gift, this.date.year, this.funds, Math.min(given, getStages(gift).length - 1)),
        state: given > count ? 'earned' : count > 0 ? 'placed' : 'locked',
      };
    });
  }

  // How many of them the city has been given
  getGiven(id: GiftId): number {
    return this.simulation.gifts.getGiven(id);
  }

  getLandfill(): LandfillStatus {
    const {landfillLeft: left, landfillStages: stages} = this.simulation.gifts;
    return {freeLand: countFreeLand(this.map), left, stages};
  }

  canPlaceGift(id: GiftToolId): boolean {
    if (id === 'landfill') {
      return this.hasGifts && this.simulation.gifts.landfillLeft > 0;
    }
    return this.hasGifts && this.getGifts().some(({buildings, state}) =>
      state === 'earned' && buildings.some((building) => building.id === id));
  }

  // One of them has just been built. The bank pays out its loan, and there is less left of the landfill
  notePlacedGift(id: GiftToolId) {
    const amount = this.simulation.gifts.notePlaced(id);
    if (amount > 0) {
      this.simulation.budget.spend(-amount);
    }
  }

  // What the city owes the bank. Null if it has never borrowed
  get debt(): number | null {
    return this.simulation.gifts.debt;
  }

  // Is there something going on that takes the player's attention? Fires are too common, and may smoulder for long
  get isInDisaster(): boolean {
    return this.simulation.disasterManager._floodCount > 0 ||
           this.sprites.some(({type}) => type === SPRITE_MONSTER || type === SPRITE_TORNADO);
  }

  // A meltdown takes a nuclear power plant
  get hasNuclearPlant(): boolean {
    for (let x = 0; x < this.map.width; x++) {
      for (let y = 0; y < this.map.height; y++) {
        if (this.map.getTileValue(x, y) === NUCLEAR) {
          return true;
        }
      }
    }
    return false;
  }

  // Returns where it happens, or null if it didn't: a flood takes water, for example
  startDisaster(disaster: Disaster): Place | null {
    const {disasterManager, spriteManager} = this.simulation;
    this.lastAnnouncement = null;

    switch (disaster) {
      case 'monster': spriteManager.makeMonster(); break;
      case 'fire': disasterManager.makeFire(); break;
      case 'flood': disasterManager.makeFlood(); break;
      case 'crash': disasterManager.makeCrash(); break;
      case 'meltdown': disasterManager.makeMeltdown(); break;
      case 'tornado': spriteManager.makeTornado(); break;
      case 'earthquake': disasterManager.makeEarthquake(); break;
    }

    const {data = {}} = (this.lastAnnouncement || {}) as Announcement;
    return data.x === undefined || data.y === undefined ? null : {x: data.x, y: data.y};
  }

  // What the player gets to know about a place on the map
  inspect(x: number, y: number): Inspection {
    return inspect(this.map, x, y, this.simulation.blockMaps, this.debt);
  }

  setPaused(paused: boolean) {
    this.simulation.setSpeed(paused ? Simulation.SPEED_PAUSED : this.speed);
    this.schedule();
  }

  // Starts and stops the clock, for example when the page is hidden. This is separate from pausing, which is the
  // player's choice, and is saved
  setRunning(running: boolean) {
    this.isRunning = running;
    this.schedule();
  }

  // Stops the clock while the player is occupied with a sheet. As in the original, vehicles move on
  setHeld(held: boolean) {
    this.isHeld = held;
    this.schedule();
  }

  // Moves the vehicles, given the time since the last call. Returns true if any have to be painted anew
  moveSprites(elapsed: number): boolean {
    if (!this.isRunning || this.isPaused) {
      return false;
    }

    // The last one may be about to disappear
    const hadSprites = this.sprites.length > 0;
    const steps = this.motion.countSteps(elapsed, SPRITE_INTERVALS[this.speed]);
    for (let i = 0; i < steps; i++) {
      this.motion.remember(this.sprites);
      this.simulation.spriteManager.moveObjects(this.simulation._constructSimData());
    }

    return hadSprites || this.sprites.length > 0;
  }

  // Throws if there is no room
  save(screen: {centreX: number, centreY: number, tileSize: number}) {
    const data: any = {name: this.name};
    BaseTool.save(data);
    this.simulation.save(data);

    const state: ScreenState = {centreX: screen.centreX, centreY: screen.centreY, tileSize: screen.tileSize,
                                speed: this.speed, population: this.population,
                                milestones: this.milestones, populations: this.populations};
    if (this.survey !== null) {
      state.survey = this.survey;
    }
    if (this.isYearOver) {
      state.taxesDue = this.simulation.budget.taxFund;
      if (this.simulation.gifts.lastRepayment > 0) {
        state.repaymentDue = this.simulation.gifts.lastRepayment;
      }
    }
    data.screen = state;
    Storage.saveGame(data);
  }

  private listen() {
    const changed = () => this.onFiguresChanged();
    const simulation = this.simulation;

    simulation.addEventListener(Messages.FUNDS_CHANGED, changed);

    [Messages.POPULATION_UPDATED, Messages.DATE_UPDATED].forEach((message) => {
      simulation.addEventListener(message, () => {
        this.checkCensus();
        changed();
      });
    });

    simulation.addEventListener(Messages.VALVES_UPDATED, (demand: Demand) => {
      this.demand = demand;
      changed();
    });

    simulation.addEventListener(Messages.BUDGET_NEEDED, () => {
      this.isYearOver = true;
    });

    simulation.addEventListener(Messages.GIFT_EARNED, (id: PresentId) => this.onGift(id));

    Messages.SPRITE_SOUNDS.forEach((message) => {
      simulation.spriteManager.addEventListener(message, ({sprite}: {sprite: Sprite}) => this.onSound(message, sprite));
    });
    this.construction.onSound = (message) => this.onSound(message, null);

    simulation.addEventListener(Messages.FRONT_END_MESSAGE, (announcement: Announcement) => {
      this.lastAnnouncement = announcement;
      if (this.isNews(announcement.subject)) {
        this.onAnnouncement(announcement);
      }
    });
  }

  // The simulation congratulates us again after loading, and whenever the city has shrunk and grown back. Once is enough
  private isNews(subject: string): boolean {
    const index = MILESTONES.map(([message]) => message).indexOf(subject);
    if (index === -1) {
      return true;
    }
    if (index < this.milestones) {
      return false;
    }
    this.milestones = index + 1;
    return true;
  }

  // The simulation publishes a fresh count shortly after the month changes
  private checkCensus() {
    if (this.census === CensusState.Loaded) {
      if (this.date.month !== this.loadedMonth) {
        this.census = CensusState.Counting;
      }
    } else if (this.census === CensusState.Counting) {
      // Either the new figure has just arrived, or it is the same as the wrong one was, and a month has passed
      this.census = CensusState.Reliable;
    }
  }

  // The original called simTick without rest, and let it decide whether enough time had passed. We call it only when
  // the time has come
  private schedule() {
    window.clearTimeout(this.timer);

    if (!this.isRunning || this.isPaused || this.isHeld || this.isYearOver) {
      return;
    }

    const wait = this.lastStepTime + STEP_INTERVALS[this.speed] - Date.now();
    this.timer = window.setTimeout(this.tick, Math.max(0, Math.min(wait, STEP_INTERVALS[this.speed])));
  }

  private tick = () => {
    if (Date.now() - this.lastStepTime >= STEP_INTERVALS[this.speed]) {
      const wasAutoBudget = this.isAutoBudget;
      this.simulation.simTick();
      this.lastStepTime = Date.now();
      this.takeNotes();
      this.onStep();

      if (this.isYearOver) {
        this.isShort = wasAutoBudget && !this.isAutoBudget;
        this.onBudgetDue();
      }
    }

    this.schedule();
  }

  // Keeps what the simulation knows only for a moment, or forgets when it is saved
  private takeNotes() {
    const {evaluation, _cityTime: time, _phaseCycle: nextPhase} = this.simulation;

    if (nextPhase === 9) {
      // It has just been over the whole map
      this.upkeep = this.countUpkeep();
    }

    if (nextPhase === 10 && time % STEPS_PER_YEAR === 0 || this.survey === null) {
      this.survey = {
        approval: evaluation.cityYes,
        assessedValue: evaluation.cityAssessedValue,
        lastScore: evaluation.cityScore - evaluation.cityScoreDelta,
        // A number too high stands for none
        problems: [0, 1, 2, 3].map((i) => evaluation.getProblemNumber(i))
          .filter((problem) => problem !== null && problem < evaluation.problemVotes.length),
      };
    }

    if (nextPhase === 11 && time % STEPS_PER_MONTH === 0) {
      this.populations = this.populations.concat(this.population).slice(-MONTHS_PER_YEAR - 1);
    }
  }

  private countUpkeep(): Upkeep {
    const {roadTotal, railTotal, policeStationPop, fireStationPop} = this.simulation._census;
    return {fireStations: fireStationPop, policeStations: policeStationPop, rails: railTotal, roads: roadTotal};
  }
}


export function loadSavedCity(): SavedCity | null {
  let data: any;
  try {
    data = Storage.getSavedGame();
  } catch (error) {
    // There may be nothing wrong with the city, if there is one at all
    if (!canStore) {
      return null;
    }
    throw error;
  }
  if (data === null) {
    return null;
  }

  const screen: ScreenState | null = data.screen || null;
  return {
    data,
    date: {year: 1900 + Math.floor(data._cityTime / 48), month: Math.floor(data._cityTime % 48) >> 2},
    funds: data.totalFunds,
    name: data.name || '',
    population: screen !== null ? screen.population : (data.resPop + (data.comPop + data.indPop) * 8) * 20,
    screen,
  };
}
