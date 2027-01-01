/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { GIFTS } from "../src/giftTable";
import * as Messages from "../src/messages";
import { inspect } from "../src/ui/inspection";
import { placeLabel } from "../src/ui/labelLayout";
import { getGiftSubject, getNoticeKind, isCondition, Notices } from "../src/ui/notices";
import { strings } from "../src/ui/strings";
const { GameMap } = require("../src/gameMap.js");
const { Simulation } = require("../src/simulation.js");
const { Text } = require("../src/text.js");

const DATE = {year: 1900, month: 0};

describe("announcements", () => {
    const make = () => new Notices((x, y) => x >= 0 && y >= 0 && x < 120 && y < 100);
    const subject = (notices: Notices) => notices.current === null ? null : notices.current.subject;

    it("should all have a text and a kind", () => {
        for (const message of Object.keys(Text.messageText)) {
            expect(strings.announcements[message]).toMatch(/[ぁ-ん]/);
            expect(getNoticeKind(message)).not.toBeNull();
        }
        const gifts = GIFTS.map(({id}) => id as string).concat("landfill").map(getGiftSubject);
        expect(Object.keys(strings.announcements).sort()).toEqual(Object.keys(Text.messageText).concat(gifts).sort());
    });

    it("should report each gift for a while, and keep it", () => {
        const notices = make();
        GIFTS.forEach(({id}, i) => {
            const gift = getGiftSubject(id);
            expect(getNoticeKind(gift)).toBe("good");
            expect(isCondition(gift)).toBe(false);
            expect(notices.announce({subject: gift}, DATE, 10000 * i)).toBe(true);
            notices.advance(10000 * i + 5000);
            expect(notices.current).toBeNull();
        });
        expect(notices.history.map((entry) => entry.subject)).toEqual(GIFTS.map(({id}) => getGiftSubject(id)).reverse());
    });

    it("should know for a while that there was a disaster", () => {
        const notices = make();
        expect(notices.isDisasterRecent(0)).toBe(false);
        notices.announce({subject: Messages.FIRE_REPORTED}, DATE, 1000);
        expect(notices.isDisasterRecent(20000)).toBe(true);
        expect(notices.isDisasterRecent(21000)).toBe(false);
    });

    it("should disappear after some seconds, disasters later", () => {
        const notices = make();
        expect(notices.announce({subject: Messages.NEED_STADIUM}, DATE, 0)).toBe(true);
        expect(notices.advance(4999)).toBe(false);
        expect(notices.advance(5000)).toBe(true);
        expect(notices.current).toBeNull();

        notices.announce({subject: Messages.FIRE_REPORTED, data: {x: 3, y: 4}}, DATE, 10000);
        expect(notices.current).toMatchObject({kind: "disaster", place: {x: 3, y: 4}});
        notices.advance(21999);
        expect(subject(notices)).toBe(Messages.FIRE_REPORTED);
        notices.advance(22000);
        expect(notices.current).toBeNull();
    });

    // Announces it every ten seconds, and counts how often it appears
    const countAppearances = (message: string, seconds: number, monthsPerMinute: number) => {
        const notices = make();
        let appearances = 0;
        for (let now = 0; now < seconds * 1000; now += 100) {
            const wasShown = notices.current !== null;
            if (now % 10000 === 0) {
                const months = Math.floor(now / 60000 * monthsPerMinute);
                notices.announce({subject: message}, {year: 1900 + Math.floor(months / 12), month: months % 12}, now);
            }
            notices.advance(now);
            appearances += !wasShown && notices.current !== null ? 1 : 0;
        }
        return {appearances, notices};
    };

    it("should mention what lasts only once a year, and only once a minute", () => {
        // Fast: a year takes 15 seconds. Slow: two minutes
        expect(countAppearances(Messages.NOT_ENOUGH_POWER, 180, 48).appearances).toBe(3);
        const {appearances, notices} = countAppearances(Messages.NOT_ENOUGH_POWER, 180, 6);
        expect(appearances).toBe(2);
        expect(notices.history).toHaveLength(1);
        expect(notices.history[0].count).toBe(2);
    });

    it("should always mention what happened", () => {
        const notices = make();
        for (const now of [0, 13000, 26000]) {
            notices.advance(now);
            expect(notices.announce({subject: Messages.PLANE_CRASHED}, DATE, now)).toBe(true);
        }
    });

    it("should know what lasts from what happened", () => {
        const events = Object.keys(Text.messageText).filter((message) => !isCondition(message));
        expect(events.sort()).toEqual(Messages.DISASTER_MESSAGES.concat(Messages.CRASHES, [
            Messages.WELCOME, Messages.REACHED_TOWN, Messages.REACHED_CITY, Messages.REACHED_CAPITAL,
            Messages.REACHED_METROPOLIS, Messages.REACHED_MEGALOPOLIS]).sort());
    });

    it("should refer to the latest place when repeated while shown", () => {
        const notices = make();
        notices.announce({subject: Messages.HEAVY_TRAFFIC, data: {x: 1, y: 1}}, DATE, 0);
        expect(notices.announce({subject: Messages.HEAVY_TRAFFIC, data: {x: 2, y: 2}}, DATE, 4000)).toBe(true);
        expect(notices.current).toMatchObject({place: {x: 2, y: 2}});
        // Or it would stay for as long as the traffic does
        expect(notices.advance(5000)).toBe(true);
        expect(notices.current).toBeNull();

        notices.announce({subject: Messages.FIRE_REPORTED, data: {x: 1, y: 1}}, DATE, 10000);
        notices.announce({subject: Messages.FIRE_REPORTED, data: {x: 2, y: 2}}, DATE, 20000);
        expect(notices.advance(31000)).toBe(false);
        expect(notices.current).toMatchObject({place: {x: 2, y: 2}});
    });

    it("should give disasters precedence, and silence lesser news for a while", () => {
        const notices = make();
        notices.announce({subject: Messages.TORNADO_SIGHTED}, DATE, 0);
        notices.announce({subject: Messages.NEED_STADIUM}, DATE, 100);
        notices.announce({subject: Messages.HIGH_CRIME}, DATE, 200);
        expect(subject(notices)).toBe(Messages.TORNADO_SIGHTED);
        notices.advance(12000);
        expect(subject(notices)).toBe(Messages.HIGH_CRIME);
        notices.advance(17000);
        expect(notices.announce({subject: Messages.NEED_SEAPORT}, DATE, 19000)).toBe(false);
        expect(notices.announce({subject: Messages.NEED_AIRPORT}, DATE, 21000)).toBe(true);
        expect(notices.history.map((entry) => entry.subject)).toEqual([
            Messages.NEED_AIRPORT, Messages.NEED_SEAPORT, Messages.HIGH_CRIME, Messages.NEED_STADIUM,
            Messages.TORNADO_SIGHTED]);
    });

    it("should leave time to read one before the next", () => {
        const notices = make();
        notices.announce({subject: Messages.NEED_STADIUM}, DATE, 0);
        notices.announce({subject: Messages.HIGH_CRIME}, DATE, 500);
        expect(notices.advance(2000)).toBe(false);
        expect(notices.advance(2500)).toBe(true);
        expect(subject(notices)).toBe(Messages.HIGH_CRIME);
    });

    it("should ignore places that are not on the map, and unknown subjects", () => {
        const notices = make();
        notices.announce({subject: Messages.HIGH_POLLUTION, data: {x: -1, y: 5}}, DATE, 0);
        expect(notices.current).toMatchObject({place: null});
        expect(notices.announce({subject: "nonsense"}, DATE, 10000)).toBe(false);
    });
});

describe("inspecting a place", () => {
    it("should describe the tile and its surroundings", () => {
        const map = new GameMap(120, 100);
        map.putZone(11, 11, 244, 3);
        const {blockMaps} = new Simulation(map, Simulation.LEVEL_EASY, Simulation.SPEED_MED, null);
        blockMaps.populationDensityMap.worldSet(11, 11, 130);
        blockMaps.landValueMap.worldSet(11, 11, 90);
        blockMaps.crimeRateMap.worldSet(11, 11, 70);
        blockMaps.pollutionDensityMap.worldSet(11, 11, 10);

        const growth = [-5, 0, 50, 101].map((rate) => {
            blockMaps.rateOfGrowthMap.worldSet(11, 11, rate);
            return inspect(map, 11, 11, blockMaps).growth;
        });
        expect(growth).toEqual([0, 1, 2, 3]);
        expect(inspect(map, 11, 11, blockMaps)).toMatchObject(
            {crime: 1, density: 2, landValue: 2, pollution: 1, zone: "residential"});
    });

    it("should have a name for every tile", () => {
        const map = new GameMap(1, 1);
        const {blockMaps} = new Simulation(new GameMap(120, 100), Simulation.LEVEL_EASY, Simulation.SPEED_MED, null);
        const zones: {[tile: number]: string} = {};
        for (let tile = 0; tile < 1060; tile++) {
            map.setTile(0, 0, tile, 0);
            zones[tile] = inspect(map, 0, 0, blockMaps).zone;
            expect(strings.zones[zones[tile]]).toBeDefined();
        }
        expect([0, 2, 37, 66, 150, 208, 226, 409, 418, 427, 616, 716, 765, 774, 816, 840, 862, 1055].map((t) => zones[t]))
            .toEqual(["clear", "water", "trees", "road", "road", "wire", "rail", "hospital", "school", "commercial",
                      "industrial", "airport", "fireStation", "police", "nuclear", "park", "rubble", "gift"]);

        const schools = Object.keys(zones).map(Number).filter((tile) => zones[tile] === "school");
        expect(schools).toEqual([414, 415, 416, 417, 418, 419, 420, 421, 422]);
        expect(strings.zones.school).toBe("学校");
        expect(JSON.stringify(strings)).not.toMatch(/教会|church/i);
    });
});

describe("placing labels", () => {
    const clear = {left: 0, top: 100, right: 390, bottom: 500};
    const size = {width: 100, height: 40};
    const target = (left: number, top: number, length: number = 32) =>
        ({left, top, right: left + length, bottom: top + length});

    it("should prefer the space above, then below, then beside", () => {
        expect(placeLabel(size, [target(200, 300)], clear, [])).toEqual({left: 166, top: 250});
        expect(placeLabel(size, [target(200, 120)], clear, [])).toEqual({left: 166, top: 162});
        expect(placeLabel(size, [{left: 50, top: 90, right: 200, bottom: 510}], clear, [])).toEqual({left: 210, top: 280});
    });

    it("should keep to the clear area, and avoid obstacles", () => {
        expect(placeLabel(size, [target(0, 300)], clear, []).left).toBe(8);
        expect(placeLabel(size, [target(370, 300)], clear, []).left).toBe(282);
        const obstacle = {left: 180, top: 240, right: 230, bottom: 290};
        expect(placeLabel(size, [target(200, 300)], clear, [obstacle])).toEqual({left: 166, top: 342});
    });

    it("should fall back on the next target when the first fills the screen", () => {
        const everything = {left: -100, top: 0, right: 500, bottom: 600};
        expect(placeLabel(size, [everything, target(200, 300)], clear, [])).toEqual({left: 166, top: 250});
    });
});
