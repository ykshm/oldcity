/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { EmergencyServices } from './emergencyServices.js';
import { findGiftByTile, getGift, getGiftBuilding, getGiftCentre, getStages, Gift, GIFT_BUILDINGS, GiftBuilding, GiftBuildingId,
         GiftId, GiftMeasure, GiftRequirement, GIFTS, GiftToolId, LANDFILL, LOAN, PresentId } from './giftTable';
import { Commercial } from './commercial.js';
import { Industrial } from './industrial.js';
import { Residential } from './residential.js';
import { COMBASE, DIRT, FOUNTAIN, HOSPITALBASE, INDBASE, LASTRUBBLE, PORTBASE, RESBASE, RUBBLE, WOODS2, WOODS5, WOODS_HIGH,
         WOODS_LOW } from './tileValues';

/*
 * Which gifts the city has been given, and what those on the map do.
 *
 * Nothing in here draws random numbers, and nothing of it is kept in the other parts of the simulation. So a city without
 * any of these buildings on its map develops exactly as it would without this file, whatever it has been given.
 */

interface GameMap {
  width: number;
  height: number;
  getTile(x: number, y: number): any;
  getTileValue(x: number, y: number): number;
}

// Counted at the end of a scan of the map. The census itself is halfway through its next count most of the time
type Counts = {[measure in Exclude<GiftMeasure, 'year' | 'funds'>]: number};

export const NOTHING: Counts = {airports: 0, fireStations: 0, parks: 0, policeStations: 0, population: 0, ports: 0, rails: 0, roads: 0,
                         schools: 0, stadiums: 0, zones: 0};

interface Found {
  [id: string]: {count: number, powered: number};
}

// What the city still owes the bank. Null if it has never borrowed. It stays when the bank is gone
export interface Loan {
  remaining: number;
}

// How many of LANDFILL.stages the city has been given, and how many places it has yet to fill
export interface Landfill {
  stages: number;
  left: number;
}

export interface SavedGifts {
  earned: GiftId[];
  waiting: PresentId[];
  counts?: Counts;
  loan: Loan | null;
  landfill: Landfill;
}

export interface GiftProgress extends GiftRequirement {
  current: number;
  isMet: boolean;
}

export class Gifts {
  // Whether the city can earn any more. What it already has keeps working
  enabled = false;
  // What the bank got at the end of the last year
  lastRepayment = 0;

  // In the order in which they were given. Those of which there can be more may be in here several times
  private earned: GiftId[] = [];
  // Met their requirements, but there is only one gift a month. The same goes for these, and
  // for the landfill
  private waiting: PresentId[] = [];

  private loan: Loan | null = null;
  private landfill: Landfill = {left: 0, stages: 0};

  private counts: Counts = {...NOTHING};
  // Those on the map, and how many had power, as of the last scan of the map and as of the one under way
  private found: Found = {};
  private scanned: Found = {};

  // Call at the start of a scan of the map
  startScan() {
    this.scanned = {};
  }

  // ... and at its end, before the census is cleared again
  endScan(census: any, map: GameMap) {
    this.found = this.scanned;
    this.counts = countFrom(census, map);
  }

  registerHandlers(mapScanner: any) {
    mapScanner.addAction((tile: any) => isCentre(tile.getValue()), giftFound);
  }

  note(id: GiftBuildingId, isPowered: boolean) {
    addTo(this.scanned, id, isPowered);
  }

  // What the buildings bring in each year
  get income(): number {
    return this.sumPowered(({effects}) => effects.income);
  }

  // Whether all of them are. Null if there is none, or it was built just now
  isPowered(id: GiftBuildingId): boolean | null {
    return id in this.found ? this.found[id].powered === this.found[id].count : null;
  }

  isEarned(id: GiftId): boolean {
    return this.getGiven(id) > 0;
  }

  // How many the city has been given so far, wherever they are now, and whichever of two the player has chosen
  getGiven(id: GiftId): number {
    return countOf(this.earned, id);
  }

  // Null if the city has never borrowed, and 0 if everything is paid back
  get debt(): number | null {
    return this.loan && this.loan.remaining;
  }

  // Call when one has been built. Returns the money that comes with it, which is up to the caller to hand over
  notePlaced(id: GiftToolId): number {
    if (id === 'landfill') {
      this.landfill.left = Math.max(0, this.landfill.left - 1);
      return 0;
    }
    const {loan} = (getGiftBuilding(id) as GiftBuilding).effects;
    if (loan === undefined || this.loan !== null) {
      return 0;
    }
    this.loan = {remaining: loan.total};
    return loan.amount;
  }

  // What the bank would get, if the city had this much left after paying for everything else. One dollar stays, as
  // automatic budgeting gives up when there is nothing left. What the city can't pay is still owed the year after
  getRepayment(available: number): number {
    return Math.max(0, Math.min(LOAN.payment, this.debt || 0, available - 1));
  }

  // Pays it. Budget.prototype.collectTax calls this once a year
  repay(available: number): number {
    this.lastRepayment = this.getRepayment(available);
    if (this.loan !== null) {
      this.loan.remaining -= this.lastRepayment;
    }
    return this.lastRepayment;
  }

  get landfillLeft(): number {
    return this.landfill.left;
  }

  get landfillStages(): number {
    return this.landfill.stages;
  }

  // Towards the first one, or a later one if there can be more. They are counted from 0
  getProgress(gift: Gift, year: number, funds: number, stage: number = 0): GiftProgress[] {
    return getStages(gift)[stage].map((requirement) => {
      const {isLess, isMore, measure, needed} = requirement;
      const current = measure === 'year' ? year : measure === 'funds' ? funds : this.counts[measure];
      return {...requirement, current,
              isMet: isLess ? current < needed : isMore ? current > needed : current >= needed};
    });
  }

  // Call once a month. Returns the gift that the city receives, or null
  judge(year: number, funds: number, map: GameMap): PresentId | null {
    if (!this.enabled) {
      return null;
    }

    GIFTS.forEach((gift) => {
      const isMet = (stage: number) => this.getProgress(gift, year, funds, stage).every((progress) => progress.isMet);
      for (let next = this.getGiven(gift.id) + countOf(this.waiting, gift.id); next < getStages(gift).length && isMet(next); next++) {
        this.waiting.push(gift.id);
      }
    });

    // The stages are passed in their order, so it is enough to know how many
    const passed = this.landfill.stages + countOf(this.waiting, 'landfill');
    if (passed < LANDFILL.stages.length) {
      const freeLand = countFreeLand(map);
      LANDFILL.stages.slice(passed).filter((stage) => freeLand < stage).forEach(() => this.waiting.push('landfill'));
    }

    const next = this.waiting.shift();
    if (next === undefined) {
      return null;
    }
    if (next === 'landfill') {
      this.landfill.stages++;
      this.landfill.left += LANDFILL.places;
    } else {
      this.earned.push(next);
    }
    return next;
  }

  save(saveData: any) {
    const {counts, earned, landfill, loan, waiting} = this;
    const saved: SavedGifts = {counts: {...counts}, earned: earned.slice(), landfill: {...landfill},
                               loan: loan && {...loan}, waiting: waiting.slice()};
    saveData.gifts = saved;
  }

  // The map and the census must have been loaded already
  load(saveData: any, map: GameMap, census: any) {
    const {earned = [], waiting = [], counts, landfill, loan}: Partial<SavedGifts> = saveData.gifts || {};
    // No more of each than there can be
    const isPossible = (id: GiftId, earlier: string[]) => {
      const gift = getGift(id);
      return gift !== null && countOf(earlier, id) < getStages(gift).length;
    };
    this.earned = earned.filter((id, i) => isPossible(id, earned.slice(0, i)));
    this.landfill = {left: 0, stages: 0, ...landfill};
    let stagesLeft = LANDFILL.stages.length - this.landfill.stages;
    this.waiting = waiting.filter((id, i) => id === 'landfill' ? stagesLeft-- > 0 :
      isPossible(id, [...this.earned, ...waiting.slice(0, i)]));
    // Older games don't know of all of them
    this.counts = counts ? {...NOTHING, ...counts, ...countOnMap(map)} : countFrom(census, map);
    this.loan = loan ? {...loan} : null;
    this.lastRepayment = 0;

    this.found = {};
    findGiftsOnMap(map).forEach(({id, isPowered}) => addTo(this.found, id, isPowered));
  }

  private sumPowered(getValue: (building: GiftBuilding) => number | undefined): number {
    return GIFT_BUILDINGS.reduce((sum, building) => building.id in this.found ?
      sum + this.found[building.id].powered * (getValue(building) || 0) : sum, 0);
  }
}


function addTo(found: Found, id: GiftBuildingId, isPowered: boolean) {
  const {count, powered} = found[id] || {count: 0, powered: 0};
  found[id] = {count: count + 1, powered: powered + (isPowered ? 1 : 0)};
}


const countOf = (ids: string[], wanted: string): number => ids.filter((id) => id === wanted).length;


function isCentre(tile: number): boolean {
  const building = findGiftByTile(tile);
  return building !== null && getGiftCentre(building) === tile;
}


// The population as in Evaluation.prototype.getPopulation, which can't be asked without having it announce the figure
function countFrom(census: any, map: GameMap): Counts {
  return {
    ...countOnMap(map),
    airports: census.airportPop,
    fireStations: census.fireStationPop,
    policeStations: census.policeStationPop,
    population: (census.resPop + (census.comPop + census.indPop) * 8) * 20,
    ports: census.seaportPop,
    rails: census.railTotal,
    roads: census.roadTotal,
    schools: census.churchPop,
    stadiums: census.stadiumPop,
  };
}


// What the census leaves out. Parks are what the tool for them makes, trees and fountains, and not the trees that were there
// before. The census also counts zones that are empty. Hospitals and schools are no zones here, just as in the census
export function countOnMap(map: GameMap): {parks: number, zones: number} {
  let parks = 0;
  let zones = 0;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const value = map.getTileValue(x, y);
      if (value === FOUNTAIN || (value >= WOODS2 && value <= WOODS5)) {
        parks++;
      } else if (value >= RESBASE && value < PORTBASE && map.getTile(x, y).isZone() && getZonePopulation(map, x, y, value) > 0) {
        zones++;
      }
    }
  }
  return {parks, zones};
}


const getZonePopulation = (map: GameMap, x: number, y: number, value: number): number =>
  value < HOSPITALBASE ? Residential.getZonePopulation(map, x, y, value) :
  value < COMBASE ? 0 :
  value < INDBASE ? Commercial.getZonePopulation(map, x, y, value) :
  Industrial.getZonePopulation(map, x, y, value);


// What the scan of the map does when it comes to the middle of one of the buildings
function giftFound(map: GameMap, x: number, y: number, simData: any) {
  const {effects, id} = findGiftByTile(map.getTileValue(x, y)) as GiftBuilding;
  const isPowered = map.getTile(x, y).isPowered();
  simData.gifts.note(id, isPowered);
  if (effects.police) {
    EmergencyServices.addCover(map, x, y, simData, 'policeStationMap', effects.police);
  }
  if (effects.fire) {
    EmergencyServices.addCover(map, x, y, simData, 'fireStationMap', effects.fire);
  }
  if (effects.crime && isPowered) {
    EmergencyServices.addCover(map, x, y, simData, 'policeStationMap', -effects.crime);
  }
}


// Land that is bare, or takes no more than the bulldozer: trees and rubble, but not parks. What burns isn't free
export function countFreeLand(map: GameMap): number {
  let count = 0;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const value = map.getTileValue(x, y);
      if (value === DIRT || (value >= WOODS_LOW && value <= WOODS_HIGH) || (value >= RUBBLE && value <= LASTRUBBLE)) {
        count++;
      }
    }
  }
  return count;
}


// Looks at the map itself, so it is right even between two scans. A building whose middle is gone doesn't count
export function findGiftsOnMap(map: GameMap): Array<{id: GiftBuildingId, x: number, y: number, isPowered: boolean}> {
  const found: Array<{id: GiftBuildingId, x: number, y: number, isPowered: boolean}> = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const value = map.getTileValue(x, y);
      if (isCentre(value)) {
        found.push({id: (findGiftByTile(value) as GiftBuilding).id, isPowered: map.getTile(x, y).isPowered(), x, y});
      }
    }
  }
  return found;
}
