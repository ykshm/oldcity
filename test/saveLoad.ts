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
        expect(again.gifts).toEqual(saveData.gifts);
        expect([gifts.debt, gifts.landfillStages, gifts.landfillLeft]).toEqual([null, 0, 0]);
        expect(gifts.notePlaced("bank")).toBe(10000);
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

    it("should store games as version 6", () => {
        modules.Storage.saveGame({name: "Test"});
        expect(JSON.parse(store.oldcityGame).version).toBe(6);
    });

    it("should reject an unknown version", () => {
        store.oldcityGame = JSON.stringify({version: 99});

        expect(() => modules.Storage.getSavedGame()).toThrow("Unknown save version!");
    });
});
