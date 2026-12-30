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
        expect(saved).toMatchObject({...JSON.parse(JSON.stringify(saveData)), gifts: {earned: [], waiting: []}, name: "Old"});
        const loaded = newSimulation(saved);
        expect(loaded.disasterManager.disastersEnabled).toBe(true);
        expect(loaded.gifts.isEarned("library")).toBe(false);
    });

    it("should store games as version 5", () => {
        modules.Storage.saveGame({name: "Test"});
        expect(JSON.parse(store.oldcityGame).version).toBe(5);
    });

    it("should reject an unknown version", () => {
        store.oldcityGame = JSON.stringify({version: 99});

        expect(() => modules.Storage.getSavedGame()).toThrow("Unknown save version!");
    });
});
