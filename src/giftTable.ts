/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * The buildings that the city is given for reaching something. All the numbers are in GIFTS below, and nowhere else: the
 * rules and the texts of the screen both follow it. See docs/design/gifts.md and docs/gifts-implementation.md.
 *
 * scripts/art/gifts.json repeats the ids and the tiles, for the scripts that draw them. test/gifts.ts compares the two.
 *
 * Most gifts are a building. For one of them the player chooses between two, each time that one is put on the map.
 *
 * This file depends on nothing, so that anything that deals with tiles can use it.
 */

export type GiftBuildingId = 'mayor-house' | 'library' | 'zoo' | 'police-hq' | 'fire-hq' | 'amusement-park' | 'expo' |
                             'monument' | 'clock-tower' | 'casino' | 'crab-statue' | 'bank' | 'large-park' |
                             'windmill' | 'station';

// Leisure is the right to build either an amusement park or a casino
export type GiftId = Exclude<GiftBuildingId, 'amusement-park' | 'casino'> | 'leisure';

// Also given to the city, but not a building: the right to turn some water into land. See LANDFILL
export type PresentId = GiftId | 'landfill';

// What the player puts on the map
export type GiftToolId = GiftBuildingId | 'landfill';

// What the city is measured by. Schools are the churches of the original, see tileValues.ts. Roads and rails are counted as
// for their upkeep: a bridge for cars is five tiles, and one with heavy traffic has one more. Zones are homes, shops and
// industry that somebody lives or works in
export type GiftMeasure = 'population' | 'year' | 'roads' | 'policeStations' | 'fireStations' | 'stadiums' | 'ports' |
                          'airports' | 'schools' | 'funds' | 'parks' | 'rails' | 'zones';

export interface GiftRequirement {
  measure: GiftMeasure;
  needed: number;
  // Exactly that many isn't enough
  isMore?: boolean;
  // It has to be less than that. Exactly that many is too much
  isLess?: boolean;
}

// In dollars
export interface GiftLoan {
  // What the city receives
  amount: number;
  // What it has to pay back in the end, and each year
  total: number;
  payment: number;
}

export interface GiftEffects {
  // How much each of the nine tiles adds to the terrain that makes land near it valuable. A tree adds 15
  landValue?: number;
  // Dollars a year. Takes power
  income?: number;
  // As a police or fire station, of which each has 1000. Halved without power, and halved without a road
  police?: number;
  fire?: number;
  // The opposite of police, on the same scale. Nothing at all without power, but also halved without a road
  crime?: number;
  // Comes with the first one that is built, and never again. The city owes it, whatever becomes of the building
  loan?: GiftLoan;
}

export interface GiftBuilding {
  id: GiftBuildingId;
  // Top left of the 3 by 3 tiles, which are numbered row by row
  firstTile: number;
  effects: GiftEffects;
}

export interface Gift {
  id: GiftId;
  // If there are two, the player chooses one of them for each that the city is given
  buildings: GiftBuilding[];
  // All must be met
  requirements: GiftRequirement[];
  // Some are given several times. What the second one takes, the third, and so on
  further?: GiftRequirement[][];
}

export const GIFT_SIZE = 3;

// If several are earned at the same time, those higher up are handed over first
export const GIFTS: Gift[] = [
  {
    buildings: [{effects: {landValue: 25}, firstTile: 956, id: 'mayor-house'}],
    id: 'mayor-house',
    requirements: [{measure: 'population', needed: 2000, isMore: true}],
  },
  {
    buildings: [{effects: {landValue: 15, income: 100}, firstTile: 974, id: 'zoo'}],
    further: [[{measure: 'stadiums', needed: 3}, {measure: 'population', needed: 2000}]],
    id: 'zoo',
    requirements: [{measure: 'stadiums', needed: 1}, {measure: 'population', needed: 2000}],
  },
  {
    buildings: [{effects: {police: 1500}, firstTile: 983, id: 'police-hq'}],
    further: [[{measure: 'policeStations', needed: 12}], [{measure: 'policeStations', needed: 18}]],
    id: 'police-hq',
    requirements: [{measure: 'policeStations', needed: 6}],
  },
  {
    buildings: [{effects: {fire: 1500}, firstTile: 992, id: 'fire-hq'}],
    further: [[{measure: 'fireStations', needed: 12}], [{measure: 'fireStations', needed: 18}]],
    id: 'fire-hq',
    requirements: [{measure: 'fireStations', needed: 6}],
  },
  {
    // Kilometres of road, of which each counts as ten tiles here: 30, 40 and 50
    buildings: [
      {effects: {income: 200}, firstTile: 1001, id: 'amusement-park'},
      {effects: {crime: 500, income: 300}, firstTile: 1033, id: 'casino'},
    ],
    further: [[{measure: 'roads', needed: 400}], [{measure: 'roads', needed: 500}]],
    id: 'leisure',
    requirements: [{measure: 'roads', needed: 300}],
  },
  {
    buildings: [{effects: {income: 100}, firstTile: 1010, id: 'expo'}],
    id: 'expo',
    requirements: [{measure: 'ports', needed: 1}, {measure: 'airports', needed: 1},
                   {measure: 'population', needed: 10000}],
  },
  {
    // There is a school for every 5,120 residents, shops and industry not counted
    buildings: [{effects: {landValue: 15, income: 100}, firstTile: 965, id: 'library'}],
    further: [[{measure: 'schools', needed: 6}], [{measure: 'schools', needed: 9}]],
    id: 'library',
    requirements: [{measure: 'schools', needed: 3}],
  },
  {
    buildings: [{effects: {landValue: 40}, firstTile: 870, id: 'monument'}],
    id: 'monument',
    requirements: [{measure: 'population', needed: 50000, isMore: true}],
  },
  {
    buildings: [{effects: {landValue: 15, income: 100}, firstTile: 1051, id: 'clock-tower'}],
    id: 'clock-tower',
    requirements: [{measure: 'year', needed: 1950}],
  },
  {
    buildings: [{effects: {landValue: 40}, firstTile: 1042, id: 'crab-statue'}],
    id: 'crab-statue',
    requirements: [{measure: 'population', needed: 500000, isMore: true}],
  },
  {
    buildings: [{effects: {landValue: 15, loan: {amount: 10000, payment: 500, total: 10500}}, firstTile: 1024, id: 'bank'}],
    id: 'bank',
    requirements: [{measure: 'population', needed: 10000}, {measure: 'funds', needed: 2000, isLess: true}],
  },
  {
    buildings: [{effects: {landValue: 25}, firstTile: 1060, id: 'large-park'}],
    further: [[{measure: 'parks', needed: 600}], [{measure: 'parks', needed: 900}]],
    id: 'large-park',
    requirements: [{measure: 'parks', needed: 300}],
  },
  {
    buildings: [{effects: {landValue: 15, income: 100}, firstTile: 1069, id: 'windmill'}],
    further: [[{measure: 'zones', needed: 500}]],
    id: 'windmill',
    requirements: [{measure: 'zones', needed: 150}],
  },
  {
    // 50 and 200 kilometres of railway. It needs none next to it, and trains take no notice of it
    buildings: [{effects: {income: 100}, firstTile: 1078, id: 'station'}],
    further: [[{measure: 'rails', needed: 2000}]],
    id: 'station',
    requirements: [{measure: 'rails', needed: 500}],
  },
];

// Each time that the free land of the city falls below the next of the stages, it is given a few places. A place is water
// of size by size tiles. It is used up when it is filled, and never comes back
export const LANDFILL = {
  places: 3,
  size: 3,
  stages: [1500, 1000, 500],
};

export const GIFT_BUILDINGS = GIFTS.reduce((all, {buildings}) => all.concat(buildings), [] as GiftBuilding[]);

const buildingsByTile: {[tile: number]: GiftBuilding} = {};
GIFT_BUILDINGS.forEach((building) => {
  for (let i = 0; i < GIFT_SIZE * GIFT_SIZE; i++) {
    buildingsByTile[building.firstTile + i] = building;
  }
});

// The building that the tile is a part of, if it is one of these
export const findGiftByTile = (tile: number): GiftBuilding | null => buildingsByTile[tile] || null;

export const isGiftTile = (tile: number): boolean => buildingsByTile[tile] !== undefined;

// Only one of them lends money
export const LOAN = GIFT_BUILDINGS.map(({effects}) => effects.loan).filter((loan) => loan !== undefined)[0] as GiftLoan;

export const getGift = (id: string): Gift | null => GIFTS.filter((gift) => gift.id === id)[0] || null;

export const getGiftBuilding = (id: string): GiftBuilding | null =>
  GIFT_BUILDINGS.filter((building) => building.id === id)[0] || null;

// What each of them takes. As many as the city can be given in all
export const getStages = ({further = [], requirements}: Gift): GiftRequirement[][] => [requirements, ...further];

// Is this a tool for one of these buildings, or the landfill?
export const isGiftTool = (id: string): id is GiftToolId => id === 'landfill' || getGiftBuilding(id) !== null;

// The tile in the middle carries the flag of a zone
export const getGiftCentre = ({firstTile}: GiftBuilding): number => firstTile + GIFT_SIZE + 1;
