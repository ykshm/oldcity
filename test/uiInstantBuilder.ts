/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Construction, Place, ToolName } from "../src/ui/construction";
import { DESKTOP_TOOLS, getNeighbour } from "../src/ui/desktopTools";
import { InstantBuilder, tracePath } from "../src/ui/instantBuilder";
const { BaseTool } = require("../src/baseTool.js");
const { Budget } = require("../src/budget.js");
const { GameMap } = require("../src/gameMap.js");

const ROADS_FROM = 64;
const ROADS_TO = 206;
const RUBBLE = 44;
const BULLDOZABLE = 0x1000;

function setUp(funds: number = 100000) {
    const map = new GameMap(40, 30);
    const budget = new Budget();
    budget.totalFunds = funds;
    const builder = new InstantBuilder(new Construction(map, budget), (x, y) => map.testBounds(x, y));
    return {budget, builder, map};
}

const at = (x: number, y: number): Place => ({x, y});

// Where there are roads, for example "3,4 3,5"
const findRoads = (map: any): string => {
    const found: string[] = [];
    for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
            const value = map.getTileValue(x, y);
            if (value >= ROADS_FROM && value <= ROADS_TO) {
                found.push(`${x},${y}`);
            }
        }
    }
    return found.join(" ");
};

const countZones = (map: any): number => {
    let count = 0;
    for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
            count += map.getTile(x, y).isZone() ? 1 : 0;
        }
    }
    return count;
};

describe("the way of the mouse", () => {

    it("should connect any two places without going across a corner", () => {
        const from = at(10, 10);
        for (let x = 0; x <= 20; x++) {
            for (let y = 0; y <= 20; y++) {
                const path = tracePath(from, at(x, y));
                expect(path.length).toBe(Math.abs(x - 10) + Math.abs(y - 10));
                let last = from;
                path.forEach((place) => {
                    expect(Math.abs(place.x - last.x) + Math.abs(place.y - last.y)).toBe(1);
                    last = place;
                });
                expect(last).toEqual(at(x, y));
            }
        }
    });

    it("should stay close to the straight line", () => {
        tracePath(at(0, 0), at(30, 10)).forEach(({x, y}) => expect(Math.abs(y - x / 3)).toBeLessThanOrEqual(1.01));
    });
});

describe("building at once", () => {

    beforeEach(() => BaseTool.setAutoBulldoze(true));

    it("should build where the mouse is pressed", () => {
        const {budget, builder, map} = setUp();
        const {built, failure} = builder.begin("residential", at(5, 5));
        expect(failure).toBe(null);
        expect(built.length).toBe(9);
        expect(map.getTile(5, 5).isZone()).toBe(true);
        expect(budget.totalFunds).toBe(99900);
        expect(builder.end()).toEqual({cost: 100, count: 1, tool: "residential"});
        expect(builder.isActive).toBe(false);
    });

    it("should build a whole road, however fast the mouse is", () => {
        const {budget, builder, map} = setUp();
        builder.begin("road", at(3, 3));
        expect(builder.moveTo(at(7, 3), false).built.length).toBe(4);
        expect(builder.moveTo(at(7, 5), false).built.length).toBe(2);
        expect(findRoads(map)).toBe("3,3 4,3 5,3 6,3 7,3 7,4 7,5");
        expect(budget.totalFunds).toBe(99930);
        // Back across the same places costs nothing
        expect(builder.moveTo(at(3, 3), false).failure).toBe(null);
        builder.end();
        expect(builder.moveTo(at(20, 3), false).built).toEqual([]);
    });

    it("should keep to a straight line if asked to", () => {
        const {builder, map} = setUp();
        builder.begin("road", at(3, 3));
        builder.moveTo(at(5, 4), true);
        // It has a direction now, and sticks to it
        builder.moveTo(at(6, 9), true);
        builder.end();
        expect(findRoads(map)).toBe("3,3 4,3 5,3 6,3");

        builder.begin("road", at(20, 3));
        builder.moveTo(at(20, 5), true);
        // Without the key, it follows the mouse again
        builder.moveTo(at(21, 5), false);
        // With it, the line starts afresh
        builder.moveTo(at(21, 7), true);
        builder.moveTo(at(25, 8), true);
        builder.end();
        expect(findRoads(map)).toBe("3,3 4,3 5,3 6,3 20,3 20,4 20,5 21,5 21,6 21,7 21,8");
    });

    it("should stop where the money runs out", () => {
        const {budget, builder, map} = setUp(35);
        builder.begin("road", at(3, 3));
        const {built, failure} = builder.moveTo(at(12, 3), false);
        expect(built.length).toBe(2);
        expect(failure).toBe("noMoney");
        expect(findRoads(map)).toBe("3,3 4,3 5,3");
        expect(budget.totalFunds).toBe(5);
        // For good, even if there is money again. It is said once
        budget.totalFunds = 1000;
        expect(builder.moveTo(at(14, 3), false)).toEqual({built: [], failure: null});
        expect(builder.end()).toEqual({cost: 30, count: 3, tool: "road"});
    });

    it("should say at once if there is too little money, or something in the way", () => {
        const {builder, map} = setUp(50);
        expect(builder.begin("residential", at(5, 5)).failure).toBe("noMoney");
        builder.end();
        const other = setUp();
        other.builder.begin("coal", at(5, 5));
        other.builder.end();
        expect(other.builder.begin("residential", at(5, 5))).toEqual({built: [], failure: "blocked"});
        other.builder.end();
        expect(countZones(map)).toBe(0);
        BaseTool.setAutoBulldoze(false);
        other.map.setTile(20, 20, RUBBLE, BULLDOZABLE);
        expect(other.builder.begin("residential", at(20, 20)).failure).toBe("needsClearing");
    });

    it("should let a road start on another one without complaint", () => {
        const {builder} = setUp();
        builder.begin("road", at(3, 3));
        builder.end();
        expect(builder.begin("road", at(3, 3))).toEqual({built: [], failure: null});
        expect(builder.moveTo(at(3, 4), false).built.length).toBe(1);
    });

    it("should put zones next to each other as the mouse is dragged", () => {
        const {builder, map} = setUp();
        builder.begin("industrial", at(5, 5));
        // Neither the overlapping ones nor those in between are mentioned
        expect(builder.moveTo(at(7, 5), false)).toEqual({built: [], failure: null});
        builder.moveTo(at(14, 5), false);
        expect(builder.end()).toEqual({cost: 400, count: 4, tool: "industrial"});
        expect([5, 8, 11, 14].every((x) => map.getTile(x, 5).isZone())).toBe(true);
    });

    it.each(["police", "fire", "stadium", "coal", "nuclear", "port", "airport"] as ToolName[])(
        "should build a single %s", (tool) => {
        const {builder, map} = setUp();
        builder.begin(tool, at(5, 5));
        builder.moveTo(at(30, 5), false);
        builder.moveTo(at(30, 20), true);
        expect((builder.end() as any).count).toBe(1);
        expect(countZones(map)).toBe(1);
    });

    it("should clear a building together with its rubble, and whatever else the mouse crosses", () => {
        const {builder, map} = setUp();
        builder.begin("residential", at(5, 5));
        builder.end();
        builder.begin("road", at(10, 5));
        builder.moveTo(at(12, 5), false);
        builder.end();
        builder.begin("bulldozer", at(4, 4));
        expect(countZones(map)).toBe(0);
        builder.moveTo(at(12, 5), false);
        expect((builder.end() as any).cost).toBe(10 + 3);
        expect(map.getTileValuesForPainting(0, 0, 40, 30, []).every((value: number) => value === 0)).toBe(true);
    });

    it("should leave out what is beyond the map, and where the mouse was elsewhere", () => {
        const {builder, map} = setUp();
        builder.begin("road", at(37, 3));
        builder.moveTo(at(45, 3), false);
        builder.leave();
        builder.moveTo(at(30, 8), false);
        builder.moveTo(at(31, 8), false);
        builder.end();
        expect(findRoads(map)).toBe("37,3 38,3 39,3 30,8 31,8");
    });
});

describe("the tools on the screen for computers", () => {
    it("should come one after another, and begin again", () => {
        expect(getNeighbour("query", 1)).toBe("wire");
        expect(getNeighbour("query", -1)).toBe("bulldozer");
        expect(getNeighbour("bulldozer", -1)).toBe("airport");
        expect(getNeighbour("airport", 1)).toBe("bulldozer");
        expect(new Set(DESKTOP_TOOLS).size).toBe(16);
    });
});
