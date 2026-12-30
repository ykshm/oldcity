/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { BaseTool } from '../baseTool';
import { GameMap } from '../gameMap';
import { MapGenerator } from '../mapGenerator';
import * as Messages from '../messages';
import { Simulation as UntypedSimulation } from '../simulation';
import { Storage as UntypedStorage } from '../storage';
import { Construction } from './construction';
import { inspect, Inspection } from './inspection';
import { Sprite } from './mapView';
import { Announcement } from './notices';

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
  // How many of MILESTONES the city has passed. Absent in cities saved by earlier versions
  milestones?: number;
}

export interface SavedCity {
  date: CityDate;
  funds: number;
  population: number;
  screen: ScreenState | null;
  data: any;
}

const enum CensusState { Reliable, Loaded, Counting }

// How long the simulation makes us wait between steps, in ms (see Simulation.prototype._simFrame)
const STEP_INTERVALS: number[] = [];
STEP_INTERVALS[Simulation.SPEED_SLOW] = 100;
STEP_INTERVALS[Simulation.SPEED_MED] = 50;
STEP_INTERVALS[Simulation.SPEED_FAST] = 10;

// Vehicles move this many times a second. In the original it was once per screen refresh
const SPRITE_STEP = 1000 / 60;
const MAX_SPRITE_STEPS = 4;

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

  demand: Demand;

  private speed: number;
  private isRunning = false;
  private timer = 0;
  private lastStepTime = 0;
  private spriteTime = 0;
  private budgetNeeded = false;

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
    }

    this.construction = new Construction(map, this.simulation.budget);
    this.listen();
  }

  static generate(name: string): City {
    return new City(MapGenerator(), Simulation.LEVEL_EASY, name, null);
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

  get isPaused(): boolean {
    return this.simulation.isPaused();
  }

  // What the player gets to know about a place on the map
  inspect(x: number, y: number): Inspection {
    return inspect(this.map, x, y, this.simulation.blockMaps);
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

  // Moves the vehicles, given the time since the last call. Returns true if any may have moved
  moveSprites(elapsed: number): boolean {
    if (!this.isRunning || this.isPaused) {
      return false;
    }

    // Screens don't refresh at exactly 60Hz. Without this we would now and then move twice, or not at all
    this.spriteTime += Math.abs(elapsed - SPRITE_STEP) < 1.5 ? SPRITE_STEP : elapsed;
    // Rounding errors must not cost us a step either
    const steps = Math.floor(this.spriteTime / SPRITE_STEP + 0.001);
    this.spriteTime = Math.max(0, this.spriteTime - steps * SPRITE_STEP);

    for (let i = 0; i < Math.min(steps, MAX_SPRITE_STEPS); i++) {
      this.simulation.spriteManager.moveObjects(this.simulation._constructSimData());
    }

    return steps > 0;
  }

  // Throws if there is no room
  save(screen: {centreX: number, centreY: number, tileSize: number}) {
    const data: any = {name: this.name};
    BaseTool.save(data);
    this.simulation.save(data);

    const state: ScreenState = {centreX: screen.centreX, centreY: screen.centreY, tileSize: screen.tileSize,
                                speed: this.speed, population: this.population,
                                milestones: this.milestones};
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
      this.budgetNeeded = true;
    });

    simulation.addEventListener(Messages.FRONT_END_MESSAGE, (announcement: Announcement) => {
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

    if (!this.isRunning || this.isPaused) {
      return;
    }

    const wait = this.lastStepTime + STEP_INTERVALS[this.speed] - Date.now();
    this.timer = window.setTimeout(this.tick, Math.max(0, Math.min(wait, STEP_INTERVALS[this.speed])));
  }

  private tick = () => {
    if (Date.now() - this.lastStepTime >= STEP_INTERVALS[this.speed]) {
      this.simulation.simTick();
      this.lastStepTime = Date.now();

      if (this.budgetNeeded) {
        // Until there is a budget screen, carry on with the current settings
        this.budgetNeeded = false;
        this.simulation.budget.doBudgetWindow();
      }

      this.onStep();
    }

    this.schedule();
  }
}


export function loadSavedCity(): SavedCity | null {
  if (!canStore) {
    return null;
  }

  const data = Storage.getSavedGame();
  if (data === null) {
    return null;
  }

  const screen: ScreenState | null = data.screen || null;
  return {
    data,
    date: {year: 1900 + Math.floor(data._cityTime / 48), month: Math.floor(data._cityTime % 48) >> 2},
    funds: data.totalFunds,
    population: screen !== null ? screen.population : (data.resPop + (data.comPop + data.indPop) * 8) * 20,
    screen,
  };
}
