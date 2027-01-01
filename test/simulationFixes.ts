/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// One test for each of the porting errors described in docs/simulation-fixes.md

describe("the corrected porting errors", () => {

    const WIDTH = 120;
    const HEIGHT = 100;

    // The modules are untyped Javascript, hence the "any"
    let modules: any;
    let T: any;
    let F: any;
    let map: any;

    beforeEach(() => {
        jest.resetModules();
        modules = {
            ...require("../src/airplaneSprite.js"),
            ...require("../src/blockMapUtils.js"),
            ...require("../src/budget.js"),
            ...require("../src/census.js"),
            ...require("../src/commercial.js"),
            ...require("../src/disasterManager.js"),
            ...require("../src/eventEmitter.js"),
            ...require("../src/gameMap.js"),
            ...require("../src/gameTools.js"),
            ...require("../src/mapGenerator.js"),
            ...require("../src/miscTiles.js"),
            ...require("../src/residential.js"),
            ...require("../src/simulation.js"),
            ...require("../src/tile"),
            ...require("../src/traffic.js"),
            ...require("../src/zoneUtils.js"),
            Messages: require("../src/messages"),
        };
        T = require("../src/tileValues");
        F = require("../src/tileFlags");
        map = new modules.GameMap(WIDTH, HEIGHT);
        for (let x = 0; x < WIDTH; x++) {
            for (let y = 0; y < HEIGHT; y++) {
                map.setTile(x, y, T.DIRT, 0);
            }
        }
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    // With 0 every dice roll comes up, and every range gives its lowest value
    const fixRandom = (value: number) => jest.spyOn(Math, "random").mockReturnValue(value);

    const newSimulation = (savedGame: any = null, level: number = modules.Simulation.LEVEL_EASY) =>
        new modules.Simulation(map, level, modules.Simulation.SPEED_MED, savedGame);

    const roadBetween = (x1: number, x2: number, y: number) => {
        for (let x = x1; x <= x2; x++) {
            map.setTile(x, y, T.ROADS, F.BULLBIT | F.BURNBIT);
        }
    };

    // The function that a module registers for the tiles which the map scan finds
    const scanAction = (module: any, tile: any) => {
        const actions: any[] = [];
        module.registerHandlers({addAction: (criterion: any, action: any) => actions.push({criterion, action})},
                                {addAction: () => undefined});
        return actions.filter(({criterion}) =>
            typeof criterion === "function" ? criterion(tile) : criterion === tile.getValue())[0].action;
    };

    const scan = (simulation: any, module: any, x: number, y: number) =>
        scanAction(module, map.getTile(x, y))(map, x, y, simulation._constructSimData());

    const tileValuesAround = (x: number, y: number) => {
        const values: number[] = [];
        for (let yy = y - 1; yy <= y + 1; yy++) {
            for (let xx = x - 1; xx <= x + 1; xx++) {
                values.push(map.getTileValue(xx, yy));
            }
        }
        return values;
    };

    describe("traffic", () => {
        it("should find the way along a road, and leave traffic behind", () => {
            const simulation = newSimulation();
            map.putZone(10, 10, T.RZB, 3);
            map.putZone(25, 10, T.CZB, 3);
            // This starts where the search for a road next to the zone finds it first, so there is only one way to go
            roadBetween(11, 26, 12);

            const result = simulation._traffic.makeTraffic(10, 10, simulation.blockMaps, (tile: number) =>
                tile >= T.COMBASE && tile < T.INDBASE);

            expect(result).toBe(modules.Traffic.ROUTE_FOUND);
            const density = simulation.blockMaps.trafficDensityMap;
            expect(density.worldGet(16, 12)).toBeGreaterThan(0);
            expect(density.worldGet(16, 14)).toBe(0);
        });

        it("should give up when the road leads nowhere", () => {
            const simulation = newSimulation();
            map.putZone(10, 10, T.RZB, 3);
            roadBetween(9, 60, 12);

            const result = simulation._traffic.makeTraffic(10, 10, simulation.blockMaps, () => false);

            expect(result).toBe(modules.Traffic.NO_ROUTE_FOUND);
            expect(simulation.blockMaps.trafficDensityMap.data.every((n: number) => n === 0)).toBe(true);
        });

        it("should appear in a city as time passes", () => {
            jest.useFakeTimers();
            // The industry has no power, so hardly anyone moves in, and in some of these cities nobody ever drives. In
            // this one somebody does
            let state = 1000003;
            jest.spyOn(Math, "random").mockImplementation(() => {
                state = state * 16807 % 2147483647;
                return state / 2147483647;
            });
            const simulation = newSimulation();
            const tools = modules.GameTools(map);
            const build = (name: string, x: number, y: number) => {
                tools[name].doTool(x, y, simulation.blockMaps);
                expect(tools[name].modifyIfEnoughFunding(simulation.budget)).toBe(true);
            };
            build("coal", 7, 10);
            for (let i = 0; i < 4; i++) {
                build("residential", 11 + 3 * i, 10);
                build("commercial", 23 + 3 * i, 10);
                build("industrial", 11 + 3 * i, 14);
            }
            for (let x = 10; x <= 33; x++) {
                build("road", x, 12);
            }

            let busiest = 0;
            for (let i = 0; i < 5 * 48 * 16; i++) {
                jest.advanceTimersByTime(100);
                simulation.simTick();
                busiest = Math.max(busiest, ...simulation.blockMaps.trafficDensityMap.data);
            }

            expect(busiest).toBeGreaterThan(0);
            expect(simulation._census.trafficAverage).toBeGreaterThanOrEqual(0);
        });

        it.each([[1, true], [0, false]])("should let shops grow if the result of a trip is %s: %s", (trip, grows) => {
            const simulation = newSimulation();
            map.putZone(10, 10, T.CZB, 3);
            map.addTileFlags(10, 10, F.POWERBIT);
            simulation.blockMaps.landValueMap.worldSet(10, 10, 250);
            simulation._valves.comValve = 1500;
            simulation._traffic.makeTraffic = () => trip;
            // All dice rolls come up, except that the last one, for growth, gives -32768
            jest.spyOn(Math, "random").mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValue(0.5);

            scan(simulation, modules.Commercial, 10, 10);

            expect(map.getTileValue(10, 10) > T.CZB).toBe(grows);
        });
    });

    describe("the simulation", () => {
        it("should record the cash flow of the city", () => {
            jest.useFakeTimers();
            const simulation = newSimulation();
            simulation.budget.cashFlow = 200;
            for (let i = 0; i < 48 * 16 - 1; i++) {
                jest.advanceTimersByTime(100);
                simulation.simTick();
            }

            expect(simulation._census.moneyHist10[1]).toBe(138);
            expect(simulation._census.moneyHist120[0]).toBe(138);
        });

        it("should return to the first year after a million years", () => {
            const simulation = newSimulation();
            simulation._cityTime = 48 * (1000000 - 1900);

            simulation._updateTime();

            expect(simulation.getDate()).toEqual({month: 0, year: 1900});
        });

        it.each([[1, 1 / 300], [2, 1 / 100]])("should use the level of the saved game for disasters: %s", (level, roll) => {
            const saveData = {};
            newSimulation(null, level).save(saveData);
            const loaded = newSimulation(saveData);
            loaded.disasterManager.disastersEnabled = true;
            const setFire = jest.spyOn(loaded.disasterManager, "setFire").mockReturnValue(undefined);
            // Low enough for a disaster at this level, but not at the level below it
            fixRandom(roll);

            loaded.disasterManager.doDisasters(loaded._census);
            expect(setFire).toHaveBeenCalledTimes(1);
            expect(loaded.evaluation.gameLevel).toBe("" + level);

            loaded.disasterManager.setLevel(level - 1);
            loaded.disasterManager.doDisasters(loaded._census);
            expect(setFire).toHaveBeenCalledTimes(1);
        });

        it("should complain, and mark the city down, when police and fire stations are underfunded", () => {
            const simulation = newSimulation();
            const {Messages} = modules;
            const messages: string[] = [];
            simulation.addEventListener(Messages.FRONT_END_MESSAGE, (m: any) => messages.push(m.subject));
            simulation._census.totalPop = 21;
            const scoreFor = (effect: number) => {
                simulation.budget.policeEffect = simulation.budget.fireEffect = effect;
                simulation.evaluation.cityScore = 500;
                simulation.evaluation.getScore(simulation._constructSimData());
                [57, 60].forEach((time) => {
                    simulation._cityTime = time;
                    simulation._sendMessages();
                });
                return simulation.evaluation.cityScore;
            };
            simulation.evaluation.doProblems(simulation._census, simulation.budget, simulation.blockMaps);

            const funded = scoreFor(1000);
            expect(messages).toEqual([]);
            const unfunded = scoreFor(0);

            expect(unfunded).toBeLessThan(funded);
            expect(messages).toEqual([Messages.FIRE_STATION_NEEDS_FUNDING, Messages.POLICE_NEEDS_FUNDING]);
        });
    });

    describe("fire", () => {
        it("should spread to neighbouring tiles that can burn", () => {
            const simulation = newSimulation();
            map.setTile(10, 10, T.FIRE, F.ANIMBIT);
            map.setTile(11, 10, T.WOODS, F.BURNBIT | F.BULLBIT);
            fixRandom(0);

            scan(simulation, modules.MiscTiles, 10, 10);

            expect(map.getTileValue(11, 10)).toBe(T.FIRE);
            expect(map.getTileValue(9, 10)).toBe(T.DIRT);
        });

        it("should make industry next to it explode", () => {
            const simulation = newSimulation();
            map.putZone(11, 10, T.IZB + 9, 3);
            map.setTile(10, 10, T.FIRE, F.ANIMBIT);
            fixRandom(0);

            scan(simulation, modules.MiscTiles, 10, 10);

            expect(map.getTileValue(11, 10)).toBe(T.FIRE);
            expect(map.getTile(12, 11).isBulldozable()).toBe(true);
            const sprites = simulation.spriteManager.getSpriteList();
            expect(sprites.map((s: any) => [s.worldX, s.worldY])).toEqual([[11, 10]]);
        });

        it("should only make the built-up tiles of a burning zone bulldozable", () => {
            const simulation = newSimulation();
            map.putZone(10, 10, T.CZB, 3);
            map.setTile(11, 11, T.RADTILE, 0);
            // Not part of the zone. This row used to decide the outcome
            map.setTile(9, 0, T.ROADS, 0);

            modules.ZoneUtils.fireZone(map, 10, 10, simulation.blockMaps);

            expect(map.getTile(9, 9).isBulldozable()).toBe(true);
            expect(map.getTile(10, 9).isBulldozable()).toBe(true);
            expect(map.getTile(11, 11).isBulldozable()).toBe(false);
        });

        it("should break out around an explosion", () => {
            const simulation = newSimulation();
            simulation.spriteManager.makeExplosion(20, 20);
            for (let i = 0; i < 20; i++) {
                simulation.spriteManager.moveObjects(simulation._constructSimData());
            }

            const burning = tileValuesAround(20, 20).map((value) => value >= T.FIREBASE && value < T.ROADBASE);
            expect(burning).toEqual([true, false, true, false, true, false, true, false, true]);
        });
    });

    it("should let floods start on empty land by the water", () => {
        const {disasterManager} = newSimulation();
        for (let x = 0; x < WIDTH; x++) {
            for (let y = 0; y < HEIGHT; y++) {
                map.setTile(x, y, x % 2 ? T.DIRT : T.WATER_HIGH, 0);
            }
        }

        disasterManager.makeFlood();

        let flooded = 0;
        for (let x = 1; x < WIDTH; x += 2) {
            for (let y = 0; y < HEIGHT; y++) {
                flooded += map.getTileValue(x, y) === T.FLOOD ? 1 : 0;
            }
        }
        expect(flooded).toBe(1);
    });

    describe("residential zones", () => {
        const HOUSED = 8;

        // The population of the zone as the census counts it
        const populationAfterScan = (simulation: any) => {
            scan(simulation, modules.Residential, 10, 10);
            return modules.Residential.getZonePopulation(map, 10, 10, map.getTileValue(10, 10));
        };

        it("should hold 16, 24, 32 or 40 people, whatever the land value", () => {
            const {getZonePopulation} = modules.Residential;
            for (let i = 0; i < 16; i++) {
                const value = T.RZB + i * 9;
                expect(getZonePopulation(map, 10, 10, value)).toBe(16 + (i % 4) * 8);
                expect(getZonePopulation(map, 10, 10, new modules.Tile(value))).toBe(16 + (i % 4) * 8);
            }
        });

        it("should empty step by step, down to single houses and then an empty zone", () => {
            const simulation = newSimulation();
            map.putZone(10, 10, T.RZB + 27, 3);
            // The zone tries to reach a road each time, and there is none
            fixRandom(0);

            expect([1, 2, 3].map(() => populationAfterScan(simulation))).toEqual([32, 24, 16]);

            expect(populationAfterScan(simulation)).toBe(HOUSED);
            expect(map.getTileValue(10, 10)).toBe(T.FREEZ);
            expect(map.getTile(10, 10).isZone()).toBe(true);
            const houses = tileValuesAround(10, 10);
            houses.splice(4, 1);
            expect(houses.every((value) => value >= T.LHTHR && value <= T.HHTHR)).toBe(true);
            // Nothing outside the zone changes
            expect(map.getTileValue(8, 10)).toBe(T.DIRT);
            expect(map.getTileValue(12, 10)).toBe(T.DIRT);

            const populations = [];
            for (let i = 0; i < HOUSED; i++) {
                populations.push(populationAfterScan(simulation));
            }
            expect(populations).toEqual([7, 6, 5, 4, 3, 2, 1, 0]);
            // Exactly what a new residential zone looks like
            expect(tileValuesAround(10, 10)).toEqual([240, 241, 242, 243, 244, 245, 246, 247, 248]);
        });

        it("should grow through every density", () => {
            const simulation = newSimulation();
            map.putZone(10, 10, T.RZB, 3);
            map.addTileFlags(10, 10, F.POWERBIT);
            roadBetween(8, 12, 12);
            simulation.blockMaps.landValueMap.worldSet(10, 10, 250);
            simulation._valves.resValve = 1500;
            simulation._traffic.makeTraffic = () => modules.Traffic.ROUTE_FOUND;
            fixRandom(0);
            // The roll for growth is the only one that needs a value other than 0
            jest.spyOn(require("../src/random").Random, "getRandom16Signed").mockReturnValue(-32768);

            expect([1, 2, 3, 4].map(() => populationAfterScan(simulation))).toEqual([24, 32, 40, 40]);
        });
    });

    it.each([
        [900, 1000, 0.85],
        [990, 1000, 0.94],
        [400, 1000, 0.35],
    ])("should scale the score by the share of people who left: %s remain of %s", (now, before, scale) => {
        const simulation = newSimulation();
        const {evaluation} = simulation;
        evaluation.doProblems(simulation._census, simulation.budget, simulation.blockMaps);
        simulation.budget.cityTax = 0;
        const scoreFor = (delta: number) => {
            evaluation.cityPop = now;
            evaluation.cityPopDelta = delta;
            evaluation.cityScore = 0;
            evaluation.getScore(simulation._constructSimData());
            return evaluation.cityScore;
        };

        const unchanged = scoreFor(0);
        expect(unchanged).toBeGreaterThan(400);
        // The score is rounded on the way
        expect(Math.abs(scoreFor(now - before) - unchanged * scale)).toBeLessThanOrEqual(1);
    });

    it.each([[0, 1], [1, 0], [2, -1]])("should judge the need for hospitals when there are %s", (hospitals, need) => {
        const census = new modules.Census();
        census.resPop = 256;
        census.hospitalPop = hospitals;

        census.take10Census(new modules.Budget());

        expect(census.needHospital).toBe(need);
    });

    it("should measure crime", () => {
        const {blockMaps, _census} = newSimulation();
        blockMaps.landValueMap.worldSet(10, 10, 28);

        modules.BlockMapUtils.crimeScan(_census, blockMaps);

        expect(blockMaps.crimeRateMap.worldGet(10, 10)).toBe(100);
        expect(_census.crimeAverage).toBe(100);
    });

    it.each([true, false])("should let aircraft collide only if disasters are on: %s", (enabled) => {
        const simulation = newSimulation();
        simulation.disasterManager.disastersEnabled = enabled;
        const {SPRITE_AIRPLANE, SPRITE_HELICOPTER} = require("../src/spriteConstants");
        // They don't come out of an airport at the same place
        simulation.spriteManager.makeSprite(SPRITE_AIRPLANE, 800, 800);
        simulation.spriteManager.makeSprite(SPRITE_HELICOPTER, 800, 800);

        simulation.spriteManager.moveObjects(simulation._constructSimData());

        expect(simulation.spriteManager.getSprite(SPRITE_AIRPLANE) === null).toBe(enabled);
    });

    it("should make lakes", () => {
        // This gives a straight river from west to east, and lakes to the north of it with their corner at (37, 31)
        fixRandom(0.3);

        const generated = modules.MapGenerator(WIDTH, HEIGHT);

        expect(generated.getTileValue(39, 33)).toBe(T.RIVER);
        expect(generated.getTileValue(39, 39)).not.toBe(T.RIVER);
        expect(generated.getTileValue(39, 47)).toBe(T.CHANNEL);
    });

    it("should join wires to a new building", () => {
        const simulation = newSimulation();
        const tools = modules.GameTools(map);
        const build = (name: string, x: number, y: number) => {
            tools[name].doTool(x, y, simulation.blockMaps);
            expect(tools[name].modifyIfEnoughFunding(simulation.budget)).toBe(true);
        };
        // At the edge of the map, as the tiles beyond it must be left alone
        build("wire", 3, 1);
        expect(map.getTileValue(3, 1)).toBe(T.LHPOWER);
        build("wire", 3, 0);
        expect(map.getTileValue(3, 1)).toBe(T.LVPOWER);

        build("residential", 1, 1);

        // The wire now also connects to the west
        expect(map.getTileValue(3, 1)).toBe(T.LVPOWER5);
    });

    describe("a budget that allocates nothing", () => {
        const collect = (roads: number, stations: number, isAuto: boolean) => {
            const budget = new modules.Budget();
            budget.autoBudget = isAuto;
            budget.setFunds(1000);
            budget.setTax(0);
            budget.roadPercent = budget.policePercent = budget.firePercent = 0;
            budget.collectTax(0, {fireStationPop: stations, landValueAverage: 85, policeStationPop: stations, railTotal: 0,
                                  roadTotal: roads, totalPop: 100});
            if (!isAuto) {
                budget.doBudgetWindow();
            }
            return budget;
        };

        it.each([true, false])("should cost nothing, have no effect and stay as it is (automatic: %s)", (isAuto) => {
            const budget = collect(100, 1, isAuto);
            expect(budget.totalFunds).toBe(1000);
            expect([budget.roadPercent, budget.policePercent, budget.firePercent]).toEqual([0, 0, 0]);
            expect([budget.roadEffect, budget.policeEffect, budget.fireEffect]).toEqual([0, 0, 0]);
            expect(budget.awaitingValues).toBe(false);
        });

        it("should cost nothing either when there is nothing to maintain", () => {
            const budget = collect(0, 0, true);
            expect(budget.totalFunds).toBe(1000);
            expect([budget.roadEffect, budget.policeEffect, budget.fireEffect]).toEqual([32, 1000, 1000]);
        });
    });

    describe("event listeners", () => {
        it("should belong to one instance", () => {
            const Emitter = modules.EventEmitter(function() { /* No state */ });
            const first = new Emitter();
            const second = new Emitter();
            const listener = jest.fn();
            first.addEventListener("event", listener);

            second._emitEvent("event", 1);
            expect(listener).not.toHaveBeenCalled();

            first._emitEvent("event", 2);
            expect(listener.mock.calls).toEqual([[2]]);

            first.removeEventListener("event", listener);
            first._emitEvent("event", 3);
            expect(listener).toHaveBeenCalledTimes(1);
        });

        it("should not hear about another city", () => {
            const first = newSimulation();
            const second = newSimulation();
            const {Messages} = modules;
            const heard: number[] = [];
            first.addEventListener(Messages.FUNDS_CHANGED, (funds: number) => heard.push(funds));

            second.budget.setFunds(1);
            first.budget.setFunds(2);

            expect(heard).toEqual([2]);
        });
    });
});
