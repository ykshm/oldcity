/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { EmergencyServices } from './emergencyServices.js';
import { findGiftByTile, getGift, getGiftCentre, Gift, GiftId, GiftMeasure, GiftRequirement, GIFTS, LOAN } from './giftTable';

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

// What the city still owes the bank. Null if it has never borrowed. It stays when the bank is gone
export interface Loan {
  remaining: number;
}

// How often the city was given land to win from the water, and how many places of it are left
export interface Landfill {
  stages: number;
  left: number;
}

export interface SavedGifts {
  earned: GiftId[];
  waiting: GiftId[];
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

  // In the order in which they were given
  private earned: GiftId[] = [];
  // Met their requirements, but there is only one gift a month
  private waiting: GiftId[] = [];

  private loan: Loan | null = null;
  // Nothing changes this yet: the landfill is still to come. It is here so that saved cities have it
  private landfill: Landfill = {left: 0, stages: 0};

  private counts: Counts = countFrom(null);
  // Those on the map, and whether they had power, as of the last scan of the map and as of the one under way
  private found: {[id: string]: boolean} = {};
  private scanned: {[id: string]: boolean} = {};

  // Call at the start of a scan of the map
  startScan() {
    this.scanned = {};
  }

  // ... and at its end, before the census is cleared again
  endScan(census: any) {
    this.found = this.scanned;
    this.counts = countFrom(census);
  }

  registerHandlers(mapScanner: any) {
    mapScanner.addAction((tile: any) => isCentre(tile.getValue()), giftFound);
  }

  note(id: GiftId, isPowered: boolean) {
    this.scanned[id] = isPowered;
  }

  // What the buildings bring in each year
  get income(): number {
    return this.sumPowered((gift) => gift.effects.income);
  }

  // What they add to the score
  get score(): number {
    return this.sumPowered((gift) => gift.effects.score);
  }

  // Null if there is none, or it was built just now
  isPowered(id: GiftId): boolean | null {
    return id in this.found ? this.found[id] : null;
  }

  isEarned(id: GiftId): boolean {
    return this.earned.indexOf(id) !== -1;
  }

  // Null if the city has never borrowed, and 0 if everything is paid back
  get debt(): number | null {
    return this.loan && this.loan.remaining;
  }

  // Call when one has been built. Returns the money that comes with it, which is up to the caller to hand over
  notePlaced(id: GiftId): number {
    const {loan} = (getGift(id) as Gift).effects;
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

  getProgress(gift: Gift, year: number, funds: number): GiftProgress[] {
    return gift.requirements.map((requirement) => {
      const {isLess, isMore, measure, needed} = requirement;
      const current = measure === 'year' ? year : measure === 'funds' ? funds : this.counts[measure];
      return {...requirement, current,
              isMet: isLess ? current < needed : isMore ? current > needed : current >= needed};
    });
  }

  // Call once a month. Returns the gift that the city receives, or null
  judge(year: number, funds: number): GiftId | null {
    if (!this.enabled) {
      return null;
    }

    GIFTS.forEach((gift) => {
      const isKnown = this.isEarned(gift.id) || this.waiting.indexOf(gift.id) !== -1;
      if (!isKnown && this.getProgress(gift, year, funds).every(({isMet}) => isMet)) {
        this.waiting.push(gift.id);
      }
    });

    const next = this.waiting.shift();
    if (next === undefined) {
      return null;
    }
    this.earned.push(next);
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
    const clean = (ids: GiftId[]) => ids.filter((id, i) => getGift(id) !== null && ids.indexOf(id) === i);
    this.earned = clean(earned);
    this.waiting = clean(waiting).filter((id) => !this.isEarned(id));
    this.counts = counts ? {...countFrom(null), ...counts} : countFrom(census);
    this.loan = loan ? {...loan} : null;
    this.lastRepayment = 0;
    this.landfill = {left: 0, stages: 0, ...landfill};

    this.found = {};
    findGiftsOnMap(map).forEach(({id, isPowered}) => { this.found[id] = isPowered; });
  }

  private sumPowered(getValue: (gift: Gift) => number | undefined): number {
    return GIFTS.reduce((sum, gift) => sum + (this.found[gift.id] === true && getValue(gift) || 0), 0);
  }
}


function isCentre(tile: number): boolean {
  const gift = findGiftByTile(tile);
  return gift !== null && getGiftCentre(gift) === tile;
}


// The population as in Evaluation.prototype.getPopulation, which can't be asked without having it announce the figure
function countFrom(census: any): Counts {
  if (census === null) {
    return {airports: 0, fireStations: 0, policeStations: 0, population: 0, ports: 0, roads: 0, stadiums: 0};
  }
  return {
    airports: census.airportPop,
    fireStations: census.fireStationPop,
    policeStations: census.policeStationPop,
    population: (census.resPop + (census.comPop + census.indPop) * 8) * 20,
    ports: census.seaportPop,
    roads: census.roadTotal,
    stadiums: census.stadiumPop,
  };
}


// What the scan of the map does when it comes to the middle of one of the buildings
function giftFound(map: GameMap, x: number, y: number, simData: any) {
  const {effects, id} = findGiftByTile(map.getTileValue(x, y)) as Gift;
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


// Looks at the map itself, so it is right even between two scans. A building whose middle is gone doesn't count
export function findGiftsOnMap(map: GameMap): Array<{id: GiftId, x: number, y: number, isPowered: boolean}> {
  const found: Array<{id: GiftId, x: number, y: number, isPowered: boolean}> = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const value = map.getTileValue(x, y);
      if (isCentre(value)) {
        found.push({id: (findGiftByTile(value) as Gift).id, isPowered: map.getTile(x, y).isPowered(), x, y});
      }
    }
  }
  return found;
}
