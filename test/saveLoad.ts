/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

describe("saving and loading", () => {

    let store: {[key: string]: string};
    let modules: any;

    beforeEach(() => {
        store = {};
        (globalThis as any).window = {
            localStorage: {
                getItem: (key: string) => key in store ? store[key] : null,
                setItem: (key: string, value: string) => { store[key] = value; },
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

    it("should reject an unknown version", () => {
        store.oldcityGame = JSON.stringify({version: 99});

        expect(() => modules.Storage.getSavedGame()).toThrow("Unknown save version!");
    });
});
