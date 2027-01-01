/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The church of the original game, which this one shows as a school. See docs/simulation-fixes.md

describe("the church", () => {

    let modules: any;
    let T: any;
    let F: any;
    let map: any;
    let simulation: any;

    const X = 30;
    const Y = 30;

    beforeEach(() => {
        jest.resetModules();
        modules = {
            ...require("../src/baseTool.js"),
            ...require("../src/blockMapUtils.js"),
            ...require("../src/budget.js"),
            ...require("../src/census.js"),
            ...require("../src/gameMap.js"),
            ...require("../src/gameTools.js"),
            ...require("../src/miscTiles.js"),
            ...require("../src/simulation.js"),
            ...require("../src/spriteUtils.js"),
        };
        T = require("../src/tileValues");
        F = require("../src/tileFlags");
        map = new modules.GameMap(120, 100);
        for (let x = 0; x < 120; x++) {
            for (let y = 0; y < 100; y++) {
                map.setTile(x, y, T.DIRT, 0);
            }
        }
        simulation = new modules.Simulation(map, modules.Simulation.LEVEL_EASY, modules.Simulation.SPEED_MED, null);
    });

    afterEach(() => jest.restoreAllMocks());

    const around = (x: number = X, y: number = Y) =>
        [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => map.getTileValue(x - 1 + i % 3, y - 1 + Math.floor(i / 3)));
    const nineFrom = (first: number) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => first + i);

    const scan = (cityTime: number = 1) => {
        simulation._cityTime = cityTime;
        simulation._clearCensus();
        simulation._mapScanner.mapScan(0, 120, simulation._constructSimData());
    };

    it.each([[0, 1], [1, 0], [2, -1]])("should be needed by every 256 residents: %s", (churches, need) => {
        const census = new modules.Census();
        census.resPop = 256 + 255;
        census.churchPop = churches;
        census.hospitalPop = 1;

        census.take10Census(new modules.Budget());

        expect([census.needChurch, census.needHospital]).toEqual([need, 0]);
    });

    // An empty zone that is powered, in demand, and always chosen to grow. Returns how many random numbers it took
    const growEmptyZone = (needs: {needHospital: number, needChurch: number}) => {
        map.putZone(X, Y, T.FREEZ, 3);
        map.addTileFlags(X, Y, F.POWERBIT);
        simulation._powerManager.setTilePower = () => undefined;
        simulation._valves.resValve = 2000;
        simulation.blockMaps.landValueMap.worldSet(X, Y, 250);
        Object.assign(simulation._census, needs);
        const random = jest.spyOn(Math, "random").mockReturnValue(0.5);
        random.mockClear();
        scan();
        return random.mock.calls.length;
    };

    it("should be built in an empty zone, but only when no hospital is needed", () => {
        const census = simulation._census;
        expect(growEmptyZone({needChurch: 1, needHospital: 1})).toBe(3);
        expect(around()).toEqual(nineFrom(T.HOSPITALBASE));
        expect([census.needHospital, census.needChurch]).toEqual([0, 1]);

        // Choosing it takes no random number of its own
        expect(growEmptyZone({needChurch: 1, needHospital: 0})).toBe(3);
        expect(around()).toEqual(nineFrom(T.CHURCHBASE));
        expect(map.getTileFlags(X, Y)).toBe(F.BNCNBIT | F.ZONEBIT | F.BULLBIT | F.POWERBIT);
        expect([census.needHospital, census.needChurch]).toEqual([0, 0]);

        for (const needChurch of [0, -1]) {
            expect(growEmptyZone({needChurch, needHospital: -1})).toBe(3);
            expect(around()).toEqual(nineFrom(T.RESBASE));
        }
    });

    it("should be counted by each scan of the map, apart from hospitals and homes", () => {
        map.putZone(X, Y, T.CHURCH, 3);
        map.putZone(X + 10, Y, T.CHURCH, 3);
        map.putZone(X + 20, Y, T.HOSPITAL, 3);
        for (let i = 0; i < 2; i++) {
            scan();
            const {churchPop, hospitalPop, resPop, resZonePop, unpoweredZoneCount} = simulation._census;
            expect([churchPop, hospitalPop, resPop, resZonePop, unpoweredZoneCount]).toEqual([2, 1, 0, 0, 3]);
        }
    });

    it("should turn back into an empty zone one time in 21 when there are too many", () => {
        const scanWith = (needChurch: number, chance: number) => {
            map.putZone(X, Y, T.CHURCH, 3);
            Object.assign(simulation._census, {needChurch, needHospital: -1});
            const random = jest.spyOn(Math, "random").mockReturnValue(chance);
            random.mockClear();
            scan();
            return [map.getTileValue(X, Y), random.mock.calls.length];
        };
        expect(scanWith(-1, 0.99 / 21)).toEqual([T.FREEZ, 1]);
        expect(around()).toEqual(nineFrom(T.RESBASE));
        expect(scanWith(-1, 1.01 / 21)).toEqual([T.CHURCH, 1]);
        expect(scanWith(0, 0)).toEqual([T.CHURCH, 0]);
        expect(scanWith(1, 0)).toEqual([T.CHURCH, 0]);
    });

    it("should be repaired every 16 steps of the city's time", () => {
        map.putZone(X, Y, T.CHURCH, 3);
        map.setTile(X + 1, Y + 1, T.DIRT, 0);
        scan(15);
        expect(map.getTileValue(X + 1, Y + 1)).toBe(T.DIRT);
        scan(16);
        expect(around()).toEqual(nineFrom(T.CHURCHBASE));
    });

    // The original works this out from the number of the tile. A hospital counts as 16
    it("should count as 24 residents for the density of the population", () => {
        const densityOf = (centre: number) => {
            map.putZone(X, Y, centre, 3);
            modules.BlockMapUtils.populationDensityScan(map, simulation.blockMaps);
            return simulation.blockMaps.populationDensityMap.worldGet(X, Y);
        };
        expect(densityOf(T.CHURCH)).toBe(densityOf(T.RZB + 9));
        expect(densityOf(T.HOSPITAL)).toBe(densityOf(T.RZB));
        expect(densityOf(T.CHURCH)).toBeGreaterThan(densityOf(T.HOSPITAL));
    });

    it("should burn, be trampled and be cleared like a hospital", () => {
        const {BaseTool, GameTools, MiscTiles, SpriteUtils} = modules;
        BaseTool.setAutoBulldoze(true);
        jest.spyOn(Math, "random").mockReturnValue(0);
        const explosions = jest.spyOn(simulation.spriteManager, "makeExplosionAt").mockImplementation(() => undefined);
        const burn: any[] = [];
        MiscTiles.registerHandlers({addAction: (_: any, action: any) => burn.push(action)});

        const outcomes = [T.HOSPITAL, T.CHURCH].map((centre) => {
            explosions.mockClear();
            // What belongs to the building is told apart from what has become of it
            const look = (x: number) => around(x).map((value, i) => value === centre - 4 + i ? "standing" : value)
                .concat([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => map.getTileFlags(x - 1 + i % 3, Y - 1 + Math.floor(i / 3))));
            [X, X + 10, X + 20, X + 30].forEach((x) => map.putZone(x, Y, centre, 3));
            map.setTile(X - 1, Y, T.FIRE, F.ANIMBIT);
            burn[0](map, X - 1, Y, simulation._constructSimData());
            SpriteUtils.destroyMapTile(simulation.spriteManager, map, simulation.blockMaps, (X + 11) * 16, (Y + 1) * 16);
            SpriteUtils.destroyMapTile(simulation.spriteManager, map, simulation.blockMaps, (X + 20) * 16, Y * 16);
            const {bulldozer} = GameTools(map);
            bulldozer.doTool(X + 30, Y);
            bulldozer.modifyIfEnoughFunding({spend: () => undefined, totalFunds: 500});
            return [look(X), look(X + 10), look(X + 20), look(X + 30), explosions.mock.calls.length];
        });
        expect(outcomes[1]).toEqual(outcomes[0]);
        expect(JSON.stringify(outcomes[0][3])).not.toContain("standing");
    });
});
