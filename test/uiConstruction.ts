/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Construction, findArea, findBulldozerTarget, findPath, LARGEST_AREA, Place, ToolName } from "../src/ui/construction";
import { Placement } from "../src/ui/placement";
const { BaseTool } = require("../src/baseTool.js");
const { Budget } = require("../src/budget.js");
const { GameMap } = require("../src/gameMap.js");
const { MapGenerator } = require("../src/mapGenerator.js");

const BUILDINGS: ToolName[] = ["residential", "commercial", "industrial", "coal", "nuclear", "port", "airport", "park",
                               "police", "fire", "stadium"];
const LINES: ToolName[] = ["road", "rail", "wire", "bulldozer"];

const RIVER = 2;
const TREE = 37;
const RUBBLE = 44;
const FIRE = 56;
const BULLDOZABLE = 0x1000;
const BURNABLE = 0x2000;

function setUp(funds: number = 1000000) {
    const map = new GameMap(40, 30);
    const budget = new Budget();
    budget.totalFunds = funds;
    return {budget, construction: new Construction(map, budget), map};
}

const contents = (map: any): string => JSON.stringify(map.getTileValuesForPainting(0, 0, map.width, map.height, []));

const fill = (map: any, left: number, top: number, right: number, bottom: number, value: number, flags: number) => {
    for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
            map.setTile(x, y, value, flags);
        }
    }
};

const isBare = (map: any): boolean =>
    map.getTileValuesForPainting(0, 0, map.width, map.height, []).every((value: number) => value === 0);

const line = (x1: number, y1: number, x2: number, y2: number) => findPath({x: x1, y: y1}, {x: x2, y: y2}, true);

const area = (x1: number, y1: number, x2: number, y2: number) => findArea({x: x1, y: y1}, {x: x2, y: y2});

describe("finding out what construction would do", () => {

    beforeEach(() => BaseTool.setAutoBulldoze(true));
    afterEach(() => jest.restoreAllMocks());

    it.each(BUILDINGS.concat(LINES))("should foresee what %s costs and changes on any kind of terrain", (tool) => {
        // Always the same map. On some there is little room for an airport
        let state = 1;
        const seeded = jest.spyOn(Math, "random").mockImplementation(() => {
            state = state * 16807 % 2147483647;
            return state / 2147483647;
        });
        const map = MapGenerator(120, 100);
        const budget = new Budget();
        budget.totalFunds = 10000000;
        const construction = new Construction(map, budget);
        const size = construction.getSize(tool);
        const isLine = LINES.indexOf(tool) !== -1;
        let successes = 0;

        // A bit of everything for the tools to run into
        const clutter: ToolName[] = ["road", "rail", "wire", "residential", "coal", "airport"];
        for (let i = 0; i < 400; i++) {
            const other = clutter[i % clutter.length];
            const x = (i * 37) % 100 + 8;
            const y = (i * 23) % 80 + 8;
            construction.build(other, i % clutter.length < 3 ? line(x, y, x + i % 9, y + i % 7) : [{x, y}]);
        }
        seeded.mockRestore();

        for (let i = 0; i < 400; i++) {
            const x = (i * 53) % 108 + 3;
            const y = (i * 31) % 88 + 3;
            const places = tool === "bulldozer" ? findArea({x, y}, {x: (x + i) % 60, y: y + i % 11}) : isLine ? findPath({x, y}, {x: (x + i) % 120, y: (y + 3 * i) % 100}, i % 2 === 0) :
                [construction.clampPlace(tool, {x, y})];

            const random = jest.spyOn(Math, "random");
            const before = contents(map);
            const fundsBefore = budget.totalFunds;
            const plan = construction.preview(tool, places);
            expect(random).not.toHaveBeenCalled();
            expect(contents(map)).toBe(before);
            expect(budget.totalFunds).toBe(fundsBefore);
            random.mockRestore();

            const spent = construction.build(tool, places);
            expect(spent).toBe(plan.cost);
            expect(spent).toBe(fundsBefore - budget.totalFunds);
            expect(spent > 0).toBe(plan.verdict === "ok");
            if (tool === "bulldozer") {
                // Only what gets cleared. All else is skipped
                expect(plan).toMatchObject({blockedCount: 0, buildCount: plan.cells.length});
                expect(new Set(plan.cells.map((cell) => `${cell.x},${cell.y}`)).size).toBe(plan.cells.length);
            } else {
                expect(plan.cells.length).toBe(isLine ? places.length : size * size);
                expect(plan.buildings).toEqual([]);
            }

            if (spent > 0) {
                successes++;
            } else {
                expect(contents(map)).toBe(before);
            }
        }

        expect(successes).toBeGreaterThan(20);
    });

    it("should outline exactly the tiles that a building covers", () => {
        for (const tool of BUILDINGS) {
            const {construction, map} = setUp();
            const {cells} = construction.preview(tool, [{x: 20, y: 15}]);
            construction.build(tool, [{x: 20, y: 15}]);

            const outlined = cells.map(({x, y}) => `${x},${y}`).sort();
            const changed: string[] = [];
            for (let y = 0; y < map.height; y++) {
                for (let x = 0; x < map.width; x++) {
                    if (map.getTileValue(x, y) !== 0) {
                        changed.push(`${x},${y}`);
                    }
                }
            }
            expect(outlined).toEqual(changed.sort());
        }
    });

    it("should include the cost of clearing trees", () => {
        const {construction, map} = setUp();
        fill(map, 10, 10, 11, 11, TREE, BULLDOZABLE | BURNABLE);

        expect(construction.preview("residential", [{x: 11, y: 11}]).cost).toBe(104);
        expect(construction.preview("road", line(9, 10, 12, 10)).cost).toBe(42);
        expect(construction.preview("wire", line(9, 10, 12, 10)).cost).toBe(22);
    });

    it("should tell that parks and, without auto-bulldozing, all buildings need clear land", () => {
        const {construction, map} = setUp();
        fill(map, 10, 10, 11, 11, TREE, BULLDOZABLE | BURNABLE);

        expect(construction.preview("park", [{x: 11, y: 11}]).verdict).toBe("needsClearing");
        BaseTool.setAutoBulldoze(false);
        expect(construction.preview("residential", [{x: 11, y: 11}]).verdict).toBe("needsClearing");
    });

    it("should tell land from water, and count the cost of bridges", () => {
        const {construction, map} = setUp();
        fill(map, 10, 0, 14, 29, RIVER, 0);

        expect(construction.preview("residential", [{x: 11, y: 11}]).verdict).toBe("blocked");
        expect(construction.preview("road", [{x: 12, y: 11}]).verdict).toBe("blocked");

        const plan = construction.preview("road", line(8, 11, 16, 11));
        expect(plan).toMatchObject({blockedCount: 0, buildCount: 9, cost: 4 * 10 + 5 * 50, verdict: "ok"});
        expect(construction.preview("rail", line(8, 11, 16, 11)).cost).toBe(4 * 20 + 5 * 100);
        expect(construction.preview("wire", line(8, 11, 16, 11)).cost).toBe(4 * 5 + 5 * 25);
    });

    it("should leave out existing roads and what is in the way", () => {
        const {construction} = setUp();
        construction.build("road", line(10, 5, 10, 15));
        construction.build("residential", [{x: 15, y: 10}]);

        const plan = construction.preview("road", line(8, 10, 18, 10));
        expect(plan.cells.map(({state}) => state)).toEqual(
            ["build", "build", "present", "build", "build", "build", "blocked", "blocked", "blocked", "build", "build"]);
        expect(plan).toMatchObject({blockedCount: 3, buildCount: 7, cost: 70, verdict: "ok"});
        expect(construction.preview("road", line(10, 6, 10, 9)).verdict).toBe("nothing");
    });

    it("should tell when the money runs out", () => {
        const {budget, construction} = setUp(100);
        expect(construction.preview("residential", [{x: 11, y: 11}]).verdict).toBe("ok");
        expect(construction.preview("road", line(1, 1, 11, 1)).verdict).toBe("noMoney");

        budget.totalFunds = 99;
        expect(construction.preview("residential", [{x: 11, y: 11}]).verdict).toBe("noMoney");
    });

    it("should bulldoze a building from any of its tiles, and outline all of it", () => {
        for (const tool of BUILDINGS.filter((name) => name !== "park")) {
            const {construction, map} = setUp();
            const size = construction.getSize(tool);

            for (let i = 0; i < size * size; i++) {
                construction.build(tool, [{x: 20, y: 15}]);
                const place = {x: 19 + i % size, y: 14 + Math.floor(i / size)};
                const plan = construction.preview("bulldozer", [place]);
                expect(plan).toMatchObject({buildCount: size * size, cost: 1 + size * size, verdict: "ok"});
                expect(plan.cells.length).toBe(size * size);
                expect(plan.cells.every(({x, y}) => x >= 19 && x < 19 + size && y >= 14 && y < 14 + size)).toBe(true);

                expect(construction.build("bulldozer", [place])).toBe(1 + size * size);
                expect(isBare(map)).toBe(true);
            }
        }
    });

    it("should aim the bulldozer at the right one of several buildings", () => {
        const {construction, map} = setUp();
        construction.build("residential", [{x: 11, y: 11}]);
        construction.build("coal", [{x: 14, y: 11}]);

        expect(findBulldozerTarget(map, {x: 12, y: 12})).toEqual({x: 11, y: 11});
        expect(findBulldozerTarget(map, {x: 13, y: 10})).toEqual({x: 14, y: 11});
        expect(findBulldozerTarget(map, {x: 16, y: 13})).toEqual({x: 14, y: 11});
        expect(findBulldozerTarget(map, {x: 20, y: 20})).toEqual({x: 20, y: 20});
    });

    it("should have nothing to bulldoze on empty land", () => {
        const {construction} = setUp();
        expect(construction.preview("bulldozer", line(3, 3, 6, 3)).verdict).toBe("nothing");
    });

    it("should bulldoze everything in an area, and skip what can't be", () => {
        const {construction, map} = setUp();
        fill(map, 5, 5, 6, 6, TREE, BULLDOZABLE | BURNABLE);
        fill(map, 7, 0, 8, 29, RIVER, 0);
        construction.build("road", line(4, 8, 10, 8));
        construction.build("wire", line(4, 9, 6, 9));
        construction.build("rail", line(4, 10, 6, 10));

        const places = area(4, 4, 10, 12);
        const plan = construction.preview("bulldozer", places);
        expect(plan).toMatchObject({blockedCount: 0, buildCount: 4 + 7 + 3 + 3, buildings: [], cost: 17, verdict: "ok"});
        expect(construction.build("bulldozer", places)).toBe(17);
        // The river is still there, also where the bridge was
        for (let y = 4; y <= 12; y++) {
            for (let x = 4; x <= 10; x++) {
                expect(map.getTileValue(x, y)).toBe(x === 7 || x === 8 ? RIVER : 0);
            }
        }
        expect(construction.preview("bulldozer", places).verdict).toBe("nothing");
    });

    it("should bring down all of a building that is partly in the area, and count it", () => {
        const {construction, map} = setUp();
        construction.build("residential", [{x: 11, y: 11}]);
        construction.build("coal", [{x: 21, y: 11}]);
        construction.build("residential", [{x: 11, y: 20}]);

        // The right column of the house, the bare land in between, and the left column of the power plant
        const places = area(12, 5, 20, 15);
        const plan = construction.preview("bulldozer", places);
        expect(plan.buildings).toEqual([{size: 3, x: 10, y: 10}, {size: 4, x: 20, y: 10}]);
        // Each costs $1 to blow up, and $1 for the rubble on each of its tiles, in the area or not
        expect(plan).toMatchObject({buildCount: 9 + 16, cost: 1 + 9 + 1 + 16, verdict: "ok"});
        expect(construction.build("bulldozer", places)).toBe(27);
        expect(map.getTileValue(11, 20)).toBe(244);
        fill(map, 10, 19, 12, 21, 0, 0);
        expect(isBare(map)).toBe(true);
    });

    it.each(["residential", "coal", "airport", "casino", "bank"] as ToolName[])("should leave no rubble of %s", (tool) => {
        const {budget, construction, map} = setUp();
        const size = construction.getSize(tool);
        const total = 1 + size * size;
        // All of it, a corner of it, one tile of it
        for (const places of [area(19, 14, 18 + size, 13 + size), area(10, 10, 19, 14), [{x: 18 + size, y: 13 + size}]]) {
            construction.build(tool, [{x: 20, y: 15}]);
            // Rubble from before: next to the building, but not in the area
            fill(map, 19 + size, 14 + size, 20 + size, 14 + size, RUBBLE, BULLDOZABLE);

            budget.totalFunds = total - 1;
            expect(construction.preview("bulldozer", places)).toMatchObject({cost: total, verdict: "noMoney"});
            budget.totalFunds = total;
            expect(construction.preview("bulldozer", places))
                .toMatchObject({buildCount: size * size, cost: total, verdict: "ok"});
            expect(construction.build("bulldozer", places)).toBe(total);

            expect(map.getTileValue(19 + size, 14 + size)).toBe(RUBBLE);
            expect(map.getTileValue(20 + size, 14 + size)).toBe(RUBBLE);
            fill(map, 19 + size, 14 + size, 20 + size, 14 + size, 0, 0);
            expect(isBare(map)).toBe(true);
            budget.totalFunds = 1000000;
        }
    });

    it("should leave no rubble of buildings on fire", () => {
        for (const tool of ["residential", "coal", "airport"] as ToolName[]) {
            const {construction, map} = setUp();
            const size = construction.getSize(tool);
            construction.build(tool, [{x: 20, y: 15}]);
            // As a fire does: all of it can be cleared tile by tile, and one tile is in flames
            for (let y = 14; y < 14 + size; y++) {
                for (let x = 19; x < 19 + size; x++) {
                    map.addTileFlags(x, y, BULLDOZABLE);
                }
            }
            map.setTile(21, 16, FIRE, 0);

            // The flames themselves can't be cleared, but come down with the building
            const places = area(19, 14, 18 + size, 13 + size);
            const plan = construction.preview("bulldozer", places);
            expect(plan).toMatchObject({verdict: "ok"});
            expect(plan.buildings.length).toBeGreaterThan(0);
            expect(construction.build("bulldozer", places)).toBe(plan.cost);
            expect(plan.cells.length).toBe(size * size);
            expect(isBare(map)).toBe(true);
        }
    });

    it("should count every kind of building once", () => {
        for (const tool of BUILDINGS.filter((name) => name !== "park").concat("casino")) {
            const {construction} = setUp();
            const size = construction.getSize(tool);
            construction.build(tool, [{x: 20, y: 15}]);
            expect(construction.preview("bulldozer", area(10, 10, 30, 25)).buildings).toEqual([{size, x: 19, y: 14}]);
        }
    });

    it("should tell when there isn't enough money for all of the area", () => {
        const {budget, construction, map} = setUp(9);
        fill(map, 5, 5, 6, 9, TREE, BULLDOZABLE | BURNABLE);
        expect(construction.preview("bulldozer", area(5, 5, 6, 9))).toMatchObject({cost: 10, verdict: "noMoney"});
        budget.totalFunds = 10;
        expect(construction.preview("bulldozer", area(5, 5, 6, 9)).verdict).toBe("ok");
    });

    it("should refuse areas that take too long to work out", () => {
        const {construction, map} = setUp();
        fill(map, 0, 0, 39, 29, TREE, BULLDOZABLE | BURNABLE);
        const rows = LARGEST_AREA / 40;
        expect(construction.preview("bulldozer", area(0, 0, 39, rows - 1)))
            .toMatchObject({cost: LARGEST_AREA, verdict: "ok"});
        expect(construction.preview("bulldozer", area(0, 0, 39, rows)))
            .toMatchObject({buildCount: 0, buildings: [], cells: [], cost: 0, verdict: "tooLarge"});
        // Others aren't affected
        fill(map, 1, 28, 1, 28, 0, 0);
        expect(construction.preview("road", new Array(LARGEST_AREA + 1).fill({x: 1, y: 28})).verdict).toBe("ok");
    });

    it("should keep buildings on the map", () => {
        const {construction} = setUp();
        expect(construction.clampPlace("airport", {x: 0, y: 0})).toEqual({x: 1, y: 1});
        expect(construction.clampPlace("airport", {x: 39, y: 29})).toEqual({x: 35, y: 25});
        expect(construction.clampPlace("park", {x: 39, y: 29})).toEqual({x: 39, y: 29});
        expect(construction.preview("airport", [{x: 35, y: 25}]).verdict).toBe("ok");
    });
});

describe("paths", () => {
    const show = (path: Place[]) => path.map(({x, y}) => `${x}${y}`).join(" ");

    it("should be straight, or turn once", () => {
        expect(show(findPath({x: 1, y: 1}, {x: 1, y: 1}, true))).toBe("11");
        expect(show(findPath({x: 1, y: 1}, {x: 4, y: 1}, false))).toBe("11 21 31 41");
        expect(show(findPath({x: 3, y: 3}, {x: 1, y: 1}, true))).toBe("33 23 13 12 11");
        expect(show(findPath({x: 3, y: 3}, {x: 1, y: 1}, false))).toBe("33 32 31 21 11");
    });
});

describe("areas", () => {
    it("should be the same from whichever corner", () => {
        const expected = [[1, 2], [2, 2], [3, 2], [1, 3], [2, 3], [3, 3]].map(([x, y]) => ({x, y}));
        expect(findArea({x: 1, y: 2}, {x: 3, y: 3})).toEqual(expected);
        expect(findArea({x: 3, y: 3}, {x: 1, y: 2})).toEqual(expected);
        expect(findArea({x: 3, y: 2}, {x: 1, y: 3})).toEqual(expected);
        expect(findArea({x: 5, y: 5}, {x: 5, y: 5})).toEqual([{x: 5, y: 5}]);
    });
});

describe("what is marked on the map", () => {
    const setUpPlacement = (tool: ToolName, funds?: number) => {
        const parts = setUp(funds);
        const placement = new Placement(parts.construction);
        placement.selectTool(tool);
        return {...parts, placement};
    };

    it("should not build on a quick second press, but on a later one", () => {
        const {map, placement} = setUpPlacement("residential");
        expect(placement.press({x: 10, y: 10}, 1000, "build")).toBe("marked");
        expect(placement.press({x: 11, y: 11}, 1299, "build")).toBe("ignored");
        expect(placement.isGuarded(1299)).toBe(true);
        expect(placement.press({x: 11, y: 11}, 1300, "build")).toBe("build");
        expect(map.getTileValue(10, 10)).toBe(0);

        expect(placement.build()).toMatchObject({cost: 100, tool: "residential"});
        expect(map.getTileValue(10, 10)).toBe(244);
        expect(placement.tool).toBe("residential");
        expect(placement.plan).toBeNull();
    });

    it("should move when pressed elsewhere, or too small to press", () => {
        const {placement} = setUpPlacement("residential");
        placement.press({x: 10, y: 10}, 0, "build");
        expect(placement.press({x: 20, y: 10}, 1000, "build")).toBe("marked");
        expect(placement.start).toEqual({x: 20, y: 10});
        expect(placement.press({x: 21, y: 10}, 2000, "move")).toBe("marked");
        expect(placement.start).toEqual({x: 21, y: 10});
    });

    it("should leave an expensive building to the button", () => {
        const {map, placement} = setUpPlacement("coal");
        placement.press({x: 10, y: 10}, 0, "none");
        expect(placement.press({x: 10, y: 10}, 100, "none")).toBe("ignored");
        expect(placement.press({x: 11, y: 11}, 1000, "none")).toBe("useButton");
        expect(placement.start).toEqual({x: 10, y: 10});
        expect(map.getTileValue(10, 10)).toBe(0);
        expect(placement.press({x: 20, y: 10}, 2000, "none")).toBe("marked");
    });

    it("should never build a road by pressing the map", () => {
        const {placement} = setUpPlacement("road");
        for (const [x, y] of [[5, 5], [9, 5], [9, 5], [5, 5], [5, 9]]) {
            expect(placement.press({x, y}, x * y * 1000, "build")).toBe("marked");
        }
        expect(placement).toMatchObject({end: {x: 5, y: 9}, start: {x: 5, y: 5}});
    });

    it("should keep the direction of a line while its end moves, unless told to turn", () => {
        const {placement} = setUpPlacement("road");
        const corner = () => (placement.plan as any).cells[2];
        placement.press({x: 5, y: 5}, 0, "build");
        placement.setEnd({x: 6, y: 5}, 0);
        placement.setEnd({x: 7, y: 12}, 0);
        expect(corner()).toMatchObject({x: 7, y: 5});
        expect(placement.hasCorner).toBe(true);
        placement.turnCorner(0);
        expect(corner()).toMatchObject({x: 5, y: 7});
        placement.setEnd({x: 5, y: 12}, 0);
        expect(placement.hasCorner).toBe(false);
    });

    it("should bulldoze the area between two corners, but never by pressing the map", () => {
        const {map, placement} = setUpPlacement("bulldozer");
        fill(map, 5, 5, 8, 9, TREE, BULLDOZABLE | BURNABLE);
        placement.press({x: 8, y: 9}, 0, "build");
        expect(placement.plan).toMatchObject({buildCount: 1, cost: 1});
        expect(placement.press({x: 8, y: 9}, 1000, "build")).toBe("marked");
        expect(placement.press({x: 6, y: 7}, 2000, "build")).toBe("marked");
        expect(placement).toMatchObject({hasCorner: false, isArea: true, plan: {buildCount: 9, cost: 9}});
        // Another place moves the corner
        placement.press({x: 4, y: 8}, 3000, "build");
        expect(placement.isGuarded(3299)).toBe(true);
        expect(placement.plan).toMatchObject({buildCount: 8, cost: 8});
        expect(placement.getBounds()).toEqual({bottom: 10, left: 4, right: 9, top: 8});
        expect(placement.build()).toMatchObject({cost: 8, tool: "bulldozer"});
        expect(map.getTileValue(5, 7)).toBe(TREE);
        expect(map.getTileValue(5, 8)).toBe(0);
    });

    it("should include the outer parts of buildings in the bounds of an area", () => {
        const {construction, placement} = setUpPlacement("bulldozer");
        construction.build("coal", [{x: 11, y: 11}]);
        placement.press({x: 12, y: 12}, 0, "build");
        placement.press({x: 20, y: 12}, 1000, "build");
        expect(placement.getBounds()).toEqual({bottom: 14, left: 10, right: 21, top: 10});
    });

    it("should notice when a building in the area burns down, even at the same cost", () => {
        const {construction, map, placement} = setUpPlacement("bulldozer");
        construction.build("residential", [{x: 11, y: 11}]);
        placement.press({x: 10, y: 10}, 0, "build");
        placement.press({x: 13, y: 12}, 1000, "build");
        const cost = (placement.plan as any).cost;
        // Without the $1 for blowing it up, but with a tree that has grown next to it
        fill(map, 10, 10, 12, 12, RUBBLE, BULLDOZABLE);
        map.setTile(13, 10, TREE, BULLDOZABLE | BURNABLE);
        expect(placement.build()).toBeNull();
        expect(placement.plan).toMatchObject({buildings: [], cost});
        expect(placement.build()).toMatchObject({cost});
    });

    it("should refuse to build anything but what was shown", () => {
        const {budget, map, placement} = setUpPlacement("residential", 1000);
        placement.press({x: 10, y: 10}, 0, "build");
        map.setTile(11, 11, TREE, BULLDOZABLE | BURNABLE);
        expect(placement.build()).toBeNull();
        expect(budget.totalFunds).toBe(1000);
        expect((placement.plan as any).cost).toBe(101);
        expect(placement.build()).toMatchObject({cost: 101});
        expect(budget.totalFunds).toBe(899);
    });

    it("should follow changes of the funds", () => {
        const {budget, placement} = setUpPlacement("residential", 1000);
        placement.press({x: 10, y: 10}, 0, "build");
        expect(placement.refresh()).toBe(false);
        budget.totalFunds = 50;
        expect(placement.refresh()).toBe(true);
        expect(placement.isBuildable).toBe(false);
        expect(placement.build()).toBeNull();
    });
});
