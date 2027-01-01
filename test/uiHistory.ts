/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Census as UntypedCensus } from "../src/census";
import { ALL_SERIES, findEntry, getValueTicks, getYearTicks, HISTORY_LENGTH, readHistory, spread, toDate } from "../src/ui/history";

const Census = UntypedCensus as any;

// A city after some months, each with one more zone than the last. The phase: after the notes were taken
const makeCensus = (months: number) => {
    const census = new Census();
    for (let month = 1; month <= months; month++) {
        census.resPop = month * 8;
        census.comPop = month * 2;
        census.indPop = 3;
        census.crimeAverage = census.pollutionAverage = 100;
        census.take10Census({cashFlow: 400});
        if (month % 10 === 0) {
            census.take120Census();
        }
    }
    return census;
};
const read = (months: number, range: 10 | 120 = 10) => readHistory(makeCensus(months), range, months * 4, 10);

describe("the history of the city", () => {
    it("should be empty at first", () => {
        const history = read(0);
        expect(history.length).toBe(0);
        expect(history.times).toEqual([]);
        ALL_SERIES.forEach((series) => expect(history.values[series]).toEqual([]));
    });

    it("should begin with the founding of the city", () => {
        const {length, times, values} = read(3);
        expect(length).toBe(3);
        expect(times).toEqual([4, 8, 12]);
        expect(values.residential).toEqual([160, 320, 480]);
        expect(values.commercial).toEqual([320, 640, 960]);
        expect(values.industrial).toEqual([480, 480, 480]);
        expect(values.crime).toEqual([25, 43, 57]);
        expect(values.money).toEqual([400, 400, 400]);
    });

    it("should count people as the population of the city does", () => {
        const census = makeCensus(5);
        const {values} = readHistory(census, 10, 20, 10);
        const sum = values.residential[4] + values.commercial[4] + values.industrial[4];
        expect(sum).toBe((census.resPop + (census.comPop + census.indPop) * 8) * 20);
    });

    it("should keep the last 120, and another 120 for every tenth month", () => {
        const months = read(1300);
        expect([months.length, months.times[0], months.times[119]]).toEqual([120, 1181 * 4, 5200]);
        expect(months.values.residential[119]).toBe(1300 * 160);
        const years = read(1300, 120);
        expect([years.length, years.times[0], years.times[119]]).toEqual([120, 110 * 4, 5200]);
        expect(years.values.residential[0]).toBe(110 * 160);
        expect(read(25, 120).times).toEqual([40, 80]);
    });

    it("should know that the notes of this month are yet to come", () => {
        const census = makeCensus(3);
        expect(readHistory(census, 10, 16, 5).times).toEqual([4, 8, 12]);
        expect(readHistory(census, 10, 15, 5).times).toEqual([4, 8, 12]);
        expect(readHistory(makeCensus(4), 10, 16, 10).times).toEqual([4, 8, 12, 16]);
    });

    it("should leave the notes as they are", () => {
        const census = makeCensus(30);
        const before = JSON.stringify(census);
        readHistory(census, 10, 120, 10);
        readHistory(census, 120, 120, 10);
        expect(JSON.stringify(census)).toBe(before);
    });
});

describe("the scales of the graphs", () => {
    it("should have round figures that enclose the values", () => {
        expect(getValueTicks(0, 400, 5)).toEqual([0, 100, 200, 300, 400]);
        expect(getValueTicks(0, 9120, 5)).toEqual([0, 5000, 10000]);
        expect(getValueTicks(0, 11000, 5)).toEqual([0, 5000, 10000, 15000]);
        expect(getValueTicks(0, 255, 4)).toEqual([0, 100, 200, 300]);
        expect(getValueTicks(-540, 100, 4)).toEqual([-1000, -500, 0, 500]);
        expect(getValueTicks(0, 0, 4)).toEqual([0, 1]);
        for (const [min, max] of [[-2560, 2540], [-20, 0], [0, 1234567], [-7, 3]]) {
            const ticks = getValueTicks(min, max, 4);
            expect(ticks[0]).toBeLessThanOrEqual(min);
            expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
            expect(ticks).toContain(0);
            expect(ticks.length).toBeLessThanOrEqual(4);
        }
    });

    it("should say where the years begin", () => {
        const ticks = getYearTicks(read(3));
        expect(ticks.map(({year}) => year)).toEqual([1901, 1902, 1903, 1904, 1905, 1906, 1907, 1908, 1909, 1910]);
        // January 1901 is the twelfth entry
        expect(ticks[0].place).toBeCloseTo(11 / (HISTORY_LENGTH - 1));
        expect(getYearTicks(read(200)).map(({year}) => year)[0]).toBe(1907);
        expect(getYearTicks(read(3, 120)).map(({year}) => year)).toEqual([1910, 1920, 1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000]);
    });

    it("should know the month of an entry", () => {
        expect(toDate(4)).toEqual({month: 1, year: 1900});
        expect(toDate(48 * 12 + 44)).toEqual({month: 11, year: 1912});
    });

    it("should find the entry that the mouse points at", () => {
        const history = read(50);
        expect(findEntry(0, history)).toBe(0);
        expect(findEntry(20.4 / 119, history)).toBe(20);
        expect(findEntry(0.9, history)).toBe(49);
        expect(findEntry(-1, history)).toBe(0);
    });

    it("should keep the names of the lines apart", () => {
        expect(spread([10, 50], 15, 100)).toEqual([10, 50]);
        expect(spread([10, 12, 11], 15, 100)).toEqual([10, 40, 25]);
        expect(spread([80, 90, 95], 15, 100)).toEqual([55, 70, 85]);
    });
});
