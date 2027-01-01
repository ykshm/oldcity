/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * What the city was like in the past, for the graphs: the figures that the simulation notes down (census.js), in units that
 * mean something to the player. And the arithmetic for drawing them.
 *
 * Nothing here changes the simulation, or needs a browser.
 */

export type Series = 'residential' | 'commercial' | 'industrial' | 'crime' | 'pollution' | 'money';
export const ALL_SERIES: Series[] = ['residential', 'commercial', 'industrial', 'crime', 'pollution', 'money'];

// The names of the original. There are 120 entries for each. Those of the second are ten months apart, which makes 100 years
export type HistoryRange = 10 | 120;
export const HISTORY_LENGTH = 120;

// In the steps of the city's time, of which a year has 48
const STEPS_PER_MONTH = 4;
const MONTHS_PER_YEAR = 12;
const STEPS_PER_YEAR = STEPS_PER_MONTH * MONTHS_PER_YEAR;
const FIRST_YEAR = 1900;
const INTERVALS: {[range in HistoryRange]: number} = {10: STEPS_PER_MONTH, 120: STEPS_PER_MONTH * 10};
// When in such a step the simulation takes its notes (see simulate in simulation.js)
const NOTING_PHASE = 9;

const SOURCES: {[series in Series]: string} = {
  commercial: 'comHist', crime: 'crimeHist', industrial: 'indHist', money: 'moneyHist', pollution: 'pollutionHist',
  residential: 'resHist',
};

// As many people as the city's population counts for each of these (see getPopulation in evaluation.js)
const PEOPLE = 160;
// The income of a year less its expenses, in steps of $20, where 128 stands for 0. There is no room for more than that
const MONEY_STEP = 20;
const MONEY_MIDDLE = 128;
export const MONEY_RANGE = {max: (255 - MONEY_MIDDLE) * MONEY_STEP, min: -MONEY_MIDDLE * MONEY_STEP};

function convert(series: Series, value: number): number {
  switch (series) {
    case 'crime':
    case 'pollution': return value;
    case 'money': return (value - MONEY_MIDDLE) * MONEY_STEP;
    default: return value * PEOPLE;
  }
}

export interface History {
  range: HistoryRange;
  // The oldest first. None before the city was founded
  values: {[series in Series]: number[]};
  length: number;
  // The city's time at each of them
  times: number[];
}

// nextPhase: what the simulation does next
export function readHistory(census: any, range: HistoryRange, cityTime: number, nextPhase: number): History {
  const interval = INTERVALS[range];
  const raw = (series: Series): number[] => census[SOURCES[series] + range];
  // Before the city was founded, there are zeros. Later on there are none for the money, unless all of it is lost
  let length = HISTORY_LENGTH;
  while (length > 0 && ALL_SERIES.every((series) => !raw(series)[length - 1])) {
    length--;
  }

  const isYetToCome = cityTime % interval === 0 && nextPhase > 0 && nextPhase <= NOTING_PHASE;
  const last = (Math.floor(cityTime / interval) - (isYetToCome ? 1 : 0)) * interval;
  const values = {} as {[series in Series]: number[]};
  ALL_SERIES.forEach((series) => {
    values[series] = raw(series).slice(0, length).reverse().map((value) => convert(series, value));
  });
  const times = values.money.map((_, i) => last - (length - 1 - i) * interval);
  return {length, range, times, values};
}

export const toDate = (time: number) =>
  ({month: Math.floor(time % STEPS_PER_YEAR / STEPS_PER_MONTH), year: FIRST_YEAR + Math.floor(time / STEPS_PER_YEAR)});

// The years to write below the graph, and where they begin, from 0 at the left to 1 at the right. A city that is younger
// than the graph is long begins at the left, and has the rest of it ahead
export function getYearTicks({range, times}: History): Array<{year: number, place: number}> {
  const interval = INTERVALS[range];
  const first = times.length === 0 ? interval : times[0];
  const length = (HISTORY_LENGTH - 1) * interval;
  const step = range === 10 ? 1 : 10;
  const ticks = [];
  for (let year = Math.ceil(first / STEPS_PER_YEAR / step) * step; year * STEPS_PER_YEAR <= first + length; year += step) {
    ticks.push({place: (year * STEPS_PER_YEAR - first) / length, year: FIRST_YEAR + year});
  }
  return ticks;
}

// Round figures for the scale at the side, with 0 among them. They enclose all of the values
export function getValueTicks(min: number, max: number, most: number): number[] {
  const low = Math.min(min, 0);
  const high = Math.max(max, 0);
  for (let size = 1; ; size *= 10) {
    for (const factor of [1, 2, 5]) {
      const step = size * factor;
      const first = Math.floor(low / step);
      const last = Math.max(Math.ceil(high / step), first + 1);
      if (last - first < most) {
        return Array.from({length: last - first + 1}, (_, i) => (first + i) * step);
      }
    }
  }
}

// Which of them is nearest to a place from 0 to 1
export const findEntry = (place: number, {length}: History) =>
  Math.min(Math.max(Math.round(place * (HISTORY_LENGTH - 1)), 0), length - 1);

// Moves labels apart that would overlap, each as little as possible, in the order they have. All within 0 to room
export function spread(places: number[], size: number, room: number): number[] {
  const order = places.map((_, i) => i).sort((a, b) => places[a] - places[b] || a - b);
  const result = places.slice();
  let lowest = 0;
  order.forEach((i) => {
    result[i] = Math.max(result[i], lowest);
    lowest = result[i] + size;
  });
  let highest = room - size;
  order.reverse().forEach((i) => {
    result[i] = Math.min(result[i], highest);
    highest = result[i] - size;
  });
  return result;
}
