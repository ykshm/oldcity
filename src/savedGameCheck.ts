/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Evaluation as UntypedEvaluation } from './evaluation';
import { getGift, GIFT_BUILDINGS, getGiftCentre, LANDFILL, LOAN } from './giftTable';
import { NOTHING as NO_COUNTS } from './gifts';
import { Simulation as UntypedSimulation } from './simulation';
import { ALLBITS, packValue, unpackValue, ZONEBIT } from './tileFlags';
import * as TileValues from './tileValues';

/*
 * Makes sure that a game which comes from outside, as a file, is one that the simulation can go on with. In there may be
 * anything, and the simulation trusts what it is given: a single number that isn't one would spread to everything else.
 *
 * What is returned is put together from the parts that are known, so nothing else gets through. Saving has to be changed
 * along with this. test/cityFile.ts finds out if it wasn't.
 */

const Evaluation = UntypedEvaluation as any;
const Simulation = UntypedSimulation as any;

export const MAP_WIDTH = 120;
export const MAP_HEIGHT = 100;
const MAX_TIME = 48 * 10000; // Ten thousand years
const MAX_COUNT = 1e7; // Far more than there can be of anything on the map
const MAX_MONEY = 1e12;
const MONTHS_OF_POPULATION = 13;
const PROBLEM_COUNT = 7;
const MAX_PROBLEMS = 4;
const MAX_MILESTONES = 5;
const HISTORY_LENGTH = 120;

type Check = (value: unknown) => unknown;
interface Checks { [name: string]: Check; }
interface Values { [name: string]: unknown; }

class Unacceptable extends Error {}

const refuse = (): never => { throw new Unacceptable('A saved game has values that it can\'t have'); };

const isObject = (value: unknown): value is Values => typeof value === 'object' && value !== null && !Array.isArray(value);

const number = (min: number, max: number): Check => (value) =>
  typeof value === 'number' && value >= min && value <= max ? value : refuse();
const integer = (min: number, max: number): Check => (value) =>
  number(min, max)(value) === Math.floor(value as number) ? value : refuse();
const boolean: Check = (value) => typeof value === 'boolean' ? value : refuse();
const oneOf = (values: unknown[]): Check => (value) => values.indexOf(value) !== -1 ? value : refuse();
const nullable = (check: Check): Check => (value) => value === null ? null : check(value);
// May be missing
const optional = (check: Check): Check => (value) => value === undefined ? undefined : check(value);
const list = (min: number, max: number, check: Check): Check => (value) =>
  Array.isArray(value) && value.length >= min && value.length <= max ? value.map(check) : refuse();
const object = (checks: Checks): Check => (value) => {
  if (!isObject(value)) {
    return refuse();
  }
  const result: Values = {};
  Object.keys(checks).forEach((name) => {
    const checked = checks[name](Object.prototype.hasOwnProperty.call(value, name) ? value[name] : undefined);
    if (checked !== undefined) {
      result[name] = checked;
    }
  });
  return result;
};
const each = (names: string[], check: Check): Checks =>
  names.reduce((all, name) => ({...all, [name]: check}), {} as Checks);


// The middle tiles of everything that the simulation treats as a zone, with the length of its sides
const centres: {[tile: number]: number} = {};
const addCentres = (size: number, ...tiles: number[]) => tiles.forEach((tile) => { centres[tile] = size; });
addCentres(3, TileValues.FREEZ, TileValues.HOSPITAL, TileValues.CHURCH, TileValues.COMCLR, TileValues.INDCLR,
           TileValues.FIRESTATION, TileValues.POLICESTATION, ...GIFT_BUILDINGS.map(getGiftCentre));
addCentres(4, TileValues.PORT, TileValues.POWERPLANT, TileValues.STADIUM, TileValues.FULLSTADIUM, TileValues.NUCLEAR);
addCentres(6, TileValues.AIRPORT);
// One for each size and value of what grows there
[[TileValues.RZB, TileValues.HOSPITALBASE], [TileValues.CZB, TileValues.INDBASE], [TileValues.IZB, TileValues.PORTBASE]]
  .forEach(([first, end]) => {
    for (let tile = first; tile < end; tile += 9) {
      addCentres(3, tile);
    }
  });

// The simulation looks at the whole building when it comes to the middle one. So that one must be a middle one, and the
// building must not stick out of the map. Parts of it may be gone, though: that is what disasters do
const mapCheck: Check = (value) => {
  if (!Array.isArray(value) || value.length !== MAP_WIDTH * MAP_HEIGHT) {
    return refuse();
  }
  return value.map((entry: unknown, i) => {
    const raw = isObject(entry) ? entry.value as number : refuse();
    const tile = unpackValue(raw);
    // Whatever else is in the number is refused by this
    if (tile >= TileValues.TILE_COUNT || raw !== (packValue(tile) | raw & ALLBITS)) {
      return refuse();
    }
    const size = centres[tile];
    if (size === undefined) {
      // The simulation takes no notice of the flag on bare land, trees and water. A bridge that closes may leave it there
      return (raw & ZONEBIT) === 0 || tile < TileValues.FLOOD ? {value: raw} : refuse();
    }
    const x = i % MAP_WIDTH;
    const y = Math.floor(i / MAP_WIDTH);
    return x >= 1 && y >= 1 && x - 1 + size <= MAP_WIDTH && y - 1 + size <= MAP_HEIGHT ? {value: raw} : refuse();
  });
};


const gift: Check = (value) => typeof value === 'string' && getGift(value) !== null ? value : refuse();
const MAX_GIFTS = 100;
const MAX_LANDFILL = LANDFILL.stages.length * LANDFILL.places;
const gifts = object({
  counts: optional(object(each(Object.keys(NO_COUNTS), optional(number(0, MAX_COUNT))))),
  earned: list(0, MAX_GIFTS, gift),
  landfill: object({left: integer(0, MAX_LANDFILL), stages: integer(0, LANDFILL.stages.length)}),
  loan: nullable(object({remaining: number(0, LOAN.total)})),
  waiting: list(0, MAX_GIFTS, (value) => value === 'landfill' ? value : gift(value)),
});

const speeds = [Simulation.SPEED_SLOW, Simulation.SPEED_MED, Simulation.SPEED_FAST];

// What the screen adds, see ScreenState in src/ui/city.ts
const screen = object({
  // The middle of the screen may be a little outside of the map. The camera takes care of that
  centreX: number(-MAP_WIDTH, 2 * MAP_WIDTH),
  centreY: number(-MAP_HEIGHT, 2 * MAP_HEIGHT),
  milestones: optional(integer(0, MAX_MILESTONES)),
  population: number(0, MAX_COUNT),
  populations: optional(list(0, MONTHS_OF_POPULATION, number(0, MAX_COUNT))),
  repaymentDue: optional(number(0, LOAN.payment)),
  speed: oneOf(speeds),
  survey: optional(object({
    approval: number(0, 100),
    assessedValue: number(-MAX_MONEY, MAX_MONEY),
    lastScore: number(-MAX_COUNT, MAX_COUNT),
    problems: list(0, MAX_PROBLEMS, integer(0, PROBLEM_COUNT - 1)),
  })),
  taxesDue: optional(number(-MAX_MONEY, MAX_MONEY)),
  tileSize: number(0.1, 1000),
});

const history = list(HISTORY_LENGTH, HISTORY_LENGTH, number(-MAX_COUNT, MAX_COUNT));

const game = object({
  ...each(['autoBudget', 'autoBulldoze', 'disastersEnabled'], boolean),
  ...each(['cityCentreX', 'pollutionMaxX'], integer(0, MAP_WIDTH - 1)),
  ...each(['cityCentreY', 'pollutionMaxY'], integer(0, MAP_HEIGHT - 1)),
  ...each(['firePercent', 'policePercent', 'roadPercent'], number(0, 1)),
  ...each(['fireSpend', 'policeSpend', 'roadSpend', 'fireMaintenanceBudget', 'policeMaintenanceBudget', 'roadMaintenanceBudget'],
          number(0, MAX_MONEY)),
  ...each(['fireEffect', 'policeEffect'], number(0, 1000)),
  ...each(['resPop', 'comPop', 'indPop', 'totalPop'], number(0, MAX_COUNT)),
  ...each(['crimeAverage', 'crimeRamp', 'landValueAverage', 'pollutionAverage', 'pollutionRamp'], number(-1000, 1000)),
  ...each(['resHist10', 'resHist120', 'comHist10', 'comHist120', 'indHist10', 'indHist120', 'crimeHist10', 'crimeHist120',
           'moneyHist10', 'moneyHist120', 'pollutionHist10', 'pollutionHist120'], history),
  _cityTime: integer(0, MAX_TIME),
  _gameLevel: oneOf([Simulation.LEVEL_EASY, Simulation.LEVEL_MED, Simulation.LEVEL_HARD]),
  _speed: oneOf([Simulation.SPEED_PAUSED].concat(speeds)),
  cityClass: oneOf([Evaluation.CC_VILLAGE, Evaluation.CC_TOWN, Evaluation.CC_CITY, Evaluation.CC_CAPITAL,
                    Evaluation.CC_METROPOLIS, Evaluation.CC_MEGALOPOLIS]),
  cityScore: number(-MAX_COUNT, MAX_COUNT),
  cityTax: integer(0, 20),
  comValve: number(-1500, 1500),
  gifts,
  height: oneOf([MAP_HEIGHT]),
  indValve: number(-1500, 1500),
  map: mapCheck,
  name: (value) => typeof value === 'string' ? value : refuse(),
  resValve: number(-2000, 2000),
  roadEffect: number(0, 32),
  screen: (value) => value === undefined || value === null ? undefined : screen(value),
  totalFunds: number(-MAX_MONEY, MAX_MONEY),
  width: oneOf([MAP_WIDTH]),
});

// Takes what Storage.readGame returns, and returns the same without anything that doesn't belong there. Throws if something
// is missing, or has a value that it can't have
export const checkSavedGame = (value: unknown): any => game(value);
