/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

describe("saving and loading", () => {

    let store: {[key: string]: string};
    let modules: any;
    let capacity: number;

    beforeEach(() => {
        store = {};
        capacity = Infinity;
        (globalThis as any).window = {
            localStorage: {
                getItem: (key: string) => key in store ? store[key] : null,
                removeItem: (key: string) => { delete store[key]; },
                setItem: (key: string, value: string) => {
                    if (value.length > capacity) {
                        throw new Error("Full");
                    }
                    store[key] = value;
                },
            },
        };

        jest.resetModules();
        modules = {
            ...require("../src/baseTool.js"),
            ...require("../src/gameMap.js"),
            ...require("../src/simulation.js"),
            ...require("../src/storage.js"),
        };
    });

    afterEach(() => {
        delete (globalThis as any).window;
    });

    const newSimulation = (savedGame: any) => {
        const {GameMap, Simulation} = modules;
        return new Simulation(new GameMap(120, 100), Simulation.LEVEL_EASY, Simulation.SPEED_MED, savedGame);
    };

    describe("finding out whether there is room", () => {
        const canStore = () => {
            jest.resetModules();
            return require("../src/storage.js").Storage.canStore;
        };

        it("should leave nothing behind", () => {
            expect(canStore()).toBe(true);
            expect(store).toEqual({});
        });

        it("should say no without room for a city", () => {
            capacity = 1000;
            expect(canStore()).toBe(false);
            expect(store).toEqual({});
        });

        it("should not take twice the room of a city", () => {
            modules.Storage.saveGame({name: "Test"});
            capacity = 1000;
            expect(canStore()).toBe(true);
            expect(modules.Storage.getSavedGame()).toMatchObject({name: "Test"});
        });

        it("should say no if the browser blocks it", () => {
            Object.defineProperty((globalThis as any).window, "localStorage", {get: () => { throw new Error("Blocked"); }});
            expect(canStore()).toBe(false);
        });
    });

    it("should store the game under this game's own key", () => {
        modules.Storage.saveGame({name: "Test"});

        expect(Object.keys(store)).toEqual(["oldcityGame"]);
        expect(modules.Storage.getSavedGame()).toMatchObject({name: "Test", isSavedGame: true});
    });

    it.each([true, false])("should restore auto-bulldoze when it is %s", (value) => {
        const {BaseTool, Storage} = modules;
        const saveData = {};
        BaseTool.setAutoBulldoze(value);
        BaseTool.save(saveData);
        Storage.saveGame(saveData);

        BaseTool.setAutoBulldoze(!value);
        BaseTool.load(Storage.getSavedGame());

        expect(BaseTool.getAutoBulldoze()).toBe(value);
    });

    it.each([true, false])("should restore the disasters setting when it is %s", (value) => {
        const saveData = {};
        const simulation = newSimulation(null);
        simulation.disasterManager.disastersEnabled = value;
        simulation.save(saveData);
        modules.Storage.saveGame(saveData);

        const loaded = newSimulation(modules.Storage.getSavedGame());

        expect(loaded.disasterManager.disastersEnabled).toBe(value);
    });

    it.each([1, 2, 3])("should turn disasters off when converting a version %s game", (version) => {
        store.oldcityGame = JSON.stringify({version, width: 120, height: 100});

        expect(modules.Storage.getSavedGame().disastersEnabled).toBe(false);
    });

    it("should open a version 4 game as a city without gifts, and otherwise as it is", () => {
        const saveData: any = {};
        const simulation = newSimulation(null);
        simulation.disasterManager.disastersEnabled = true;
        simulation.save(saveData);
        delete saveData.gifts;
        store.oldcityGame = JSON.stringify({...saveData, name: "Old", version: 4});

        const saved = modules.Storage.getSavedGame();
        expect(saved).toMatchObject({...JSON.parse(JSON.stringify(saveData)), gifts: NO_GIFTS, name: "Old"});
        const loaded = newSimulation(saved);
        expect(loaded.disasterManager.disastersEnabled).toBe(true);
        expect(loaded.gifts.isEarned("library")).toBe(false);
    });

    const NO_GIFTS = {earned: [], landfill: {left: 0, stages: 0}, loan: null, waiting: []};

    it.each([1, 2, 3, 4])("should open a version %s game without gifts, a loan or landfill", (version) => {
        store.oldcityGame = JSON.stringify({version, width: 120, height: 100});
        expect(modules.Storage.getSavedGame().gifts).toEqual(NO_GIFTS);
    });

    it("should open a version 5 game with its gifts, and otherwise as it is", () => {
        const saveData: any = {};
        newSimulation(null).save(saveData);
        const {counts} = saveData.gifts;
        saveData.gifts = {counts: {...counts, roads: 12}, earned: ["library"], waiting: ["zoo"]};
        store.oldcityGame = JSON.stringify({...saveData, name: "Old", version: 5});

        const saved = modules.Storage.getSavedGame();
        const gifts = {...saveData.gifts, landfill: {left: 0, stages: 0}, loan: null};
        expect(saved).toMatchObject({...JSON.parse(JSON.stringify(saveData)), gifts, name: "Old"});
        const again: any = {};
        const loaded = newSimulation(saved);
        loaded.load(saved); // As the game does, see City
        loaded.save(again);
        expect(again.gifts).toEqual(gifts);
        expect(again.map).toEqual(saveData.map);
    });

    // The first version of the program to write these had neither the bank nor the landfill
    it("should open a version 6 game with its gifts, without a loan and landfill", () => {
        const saveData: any = {};
        newSimulation(null).save(saveData);
        saveData.gifts = {...saveData.gifts, earned: ["library", "casino"], landfill: {left: 0, stages: 0}, loan: null,
                          waiting: ["crab-statue"]};
        store.oldcityGame = JSON.stringify({...saveData, name: "Old", version: 6});

        const again: any = {};
        const {gifts} = newSimulation(modules.Storage.getSavedGame());
        gifts.save(again);
        expect(again.gifts).toEqual({...saveData.gifts, earned: ["library", "leisure"]});
        expect([gifts.debt, gifts.landfillStages, gifts.landfillLeft]).toEqual([null, 0, 0]);
        expect(gifts.notePlaced("bank")).toBe(10000);
    });

    it.each([5, 6])("should give the clock tower of a version %s game its new tiles, with all flags", (version) => {
        const {findGiftsOnMap} = require("../src/gifts");
        const F = require("../src/tileFlags");
        const simulation = newSimulation(null);
        const map = simulation._map;
        // With every set of flags that a tile may have, and the neighbours of the numbers in question
        for (let i = 0; i < 64 * 11; i++) {
            map.setTile(i % 120, 50 + Math.floor(i / 120), 413 + i % 11, Math.floor(i / 11) * F.BIT_START);
        }
        map.putZone(20, 20, 418, 3); // Where the tower used to be
        map.addTileFlags(20, 20, F.POWERBIT);
        map.putZone(30, 20, 1037, 3);
        const saveData: any = {};
        simulation.save(saveData);
        saveData.gifts.earned = ["clock-tower", "casino"];
        store.oldcityGame = JSON.stringify({...saveData, version});

        // Not a whole city, as that would work out the power anew
        const load = () => {
            const loadedMap = new modules.GameMap(120, 100);
            loadedMap.load(modules.Storage.getSavedGame());
            return loadedMap;
        };
        const loaded = load();
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const value = map.getTileValue(x, y);
                expect(loaded.getTileValue(x, y)).toBe(value >= 414 && value <= 422 ? value + 637 : value);
                expect(loaded.getTileFlags(x, y)).toBe(map.getTileFlags(x, y));
            }
        }
        expect(findGiftsOnMap(loaded).filter(({y}: any) => y === 20)).toEqual(
            [{id: "clock-tower", isPowered: true, x: 20, y: 20}, {id: "casino", isPowered: false, x: 30, y: 20}]);

        // Once is enough. What the new version stores there is another building
        const again: any = {};
        loaded.putZone(40, 20, 418, 3);
        loaded.save(again);
        modules.Storage.saveGame(again);
        expect(load().getTileValue(40, 20)).toBe(418);
        expect(load().getTileValue(20, 20)).toBe(1055);
    });

    describe("amusement parks and casinos, which are now given together", () => {
        const PARK = 1005;
        const CASINO = 1037;
        // centres: what is on the map. Returns what the city has after opening it
        const open = (version: number, earned: string[], waiting: string[], centres: number[], flags: number = 0) => {
            const simulation = newSimulation(null);
            for (let x = 0; x < 120; x++) {
                for (let y = 8; y < 13; y++) {
                    simulation._map.setTile(x, y, 0, 0);
                }
            }
            centres.forEach((centre, i) => {
                simulation._map.putZone(10 + 4 * i, 10, centre, 3);
                simulation._map.addTileFlags(10 + 4 * i, 10, flags);
            });
            const saveData: any = {};
            simulation.save(saveData);
            saveData.gifts = {...saveData.gifts, earned, waiting};
            store.oldcityGame = JSON.stringify({...saveData, version});
            const saved = modules.Storage.getSavedGame();
            const loaded = newSimulation(saved);
            loaded.load(saved); // As the game does, see City
            const again: any = {};
            loaded.save(again);
            return [again.gifts.earned, again.gifts.waiting];
        };

        it.each([5, 6, 7])("should be counted in a version %s game", (version) => {
            expect(open(version, [], [], [])).toEqual([[], []]);
            expect(open(version, ["amusement-park"], [], [PARK])).toEqual([["leisure"], []]);
            expect(open(version, ["amusement-park"], [], [])).toEqual([["leisure"], []]);
            expect(open(version, ["zoo", "casino", "expo", "amusement-park"], [], [PARK]))
                .toEqual([["zoo", "leisure", "expo", "leisure"], []]);
            expect(open(version, ["casino"], ["fire-hq", "amusement-park"], [CASINO]))
                .toEqual([["leisure"], ["fire-hq", "leisure"]]);
        });

        it("should be counted on the map if there are more, up to three", () => {
            expect(open(7, [], [], [PARK, CASINO])).toEqual([["leisure", "leisure"], []]);
            expect(open(7, ["zoo", "casino"], [], [CASINO, CASINO])).toEqual([["zoo", "leisure", "leisure"], []]);
            expect(open(7, ["casino"], ["amusement-park"], [PARK, PARK, CASINO, CASINO])).toEqual([["leisure", "leisure", "leisure"], []]);
            // With and without power
            expect(open(7, [], [], [PARK], require("../src/tileFlags").POWERBIT)).toEqual([["leisure"], []]);
            // Only once
            expect(open(8, ["leisure"], [], [PARK, CASINO])).toEqual([["leisure"], []]);
        });

        it("should leave the other gifts to the city, as one of each", () => {
            const earned = ["police-hq", "fire-hq", "zoo", "expo", "monument", "crab-statue", "library", "mayor-house", "clock-tower", "bank"];
            expect(open(7, earned, [], [])).toEqual([earned, []]);
            const saved = modules.Storage.getSavedGame();
            const {gifts} = newSimulation(saved);
            gifts.enabled = true;
            earned.forEach((id) => expect(gifts.getGiven(id)).toBe(1));
            // No more of them before the city is large enough for the second
            const map = {getTileValue: () => 0, height: 100, width: 120};
            expect(gifts.judge(1900, 20000, map)).toBeNull();
        });
    });

    // What a version of the program does with a game from a later one. It must not guess, as it can't read the tiles
    it("should refuse a game from a later version", () => {
        modules.Storage.saveGame({name: "Test"});
        const saved = JSON.parse(store.oldcityGame);
        store.oldcityGame = JSON.stringify({...saved, version: saved.version + 1});
        expect(() => modules.Storage.getSavedGame()).toThrow("Unknown save version!");
        // Stored as it was, so that the right version can still open it
        expect(JSON.parse(store.oldcityGame)).toEqual({...saved, version: saved.version + 1});
    });

    it("should store games as version 8", () => {
        modules.Storage.saveGame({name: "Test"});
        expect(JSON.parse(store.oldcityGame).version).toBe(8);
    });

    it("should reject an unknown version", () => {
        store.oldcityGame = JSON.stringify({version: 99});

        expect(() => modules.Storage.getSavedGame()).toThrow("Unknown save version!");
    });
});
