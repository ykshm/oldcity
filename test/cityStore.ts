/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

describe("the cities in the browser", () => {

    let store: {[key: string]: string};
    let capacity: number;
    let now: number;

    const load = (name: string) => require(`../src/${name}`);
    const cityStore = () => load("ui/cityStore");

    beforeEach(() => {
        store = {};
        capacity = Infinity;
        now = 1000;
        (globalThis as any).window = {
            localStorage: {
                getItem: (key: string) => key in store ? store[key] : null,
                key: (i: number) => Object.keys(store)[i],
                get length() { return Object.keys(store).length; },
                removeItem: (key: string) => { delete store[key]; },
                setItem: (key: string, value: string) => {
                    const others = Object.keys(store).filter((other) => other !== key);
                    if (others.reduce((sum, other) => sum + store[other].length, value.length) > capacity) {
                        throw new Error("Full");
                    }
                    store[key] = value;
                },
            },
        };
        jest.spyOn(Date, "now").mockImplementation(() => now++);
        jest.spyOn(console, "warn").mockImplementation(() => undefined);
        jest.resetModules();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        delete (globalThis as any).window;
    });

    const VIEW = {centreX: 30, centreY: 40, tileSize: 16};
    const found = (name: string) => {
        const {GameMap} = load("gameMap.js");
        return load("ui/city").City.found(new GameMap(120, 100), 0, name);
    };
    const names = () => cityStore().listCities().map(({summary}: any) => summary && summary.name);
    const keyOf = (name: string) =>
        cityStore().listCities().filter(({summary}: any) => summary !== null && summary.name === name)[0].key;
    const resume = (key: string) => load("ui/city").City.resume(cityStore().openCity(key));

    // As the versions that kept one city did
    const storeOld = (version: number, name: string = "Old") => {
        const city = found(name);
        city.simulation.budget.setFunds(4321);
        store.oldcityGame = JSON.stringify({...city.describe(VIEW), version});
    };

    it("should be none at first", () => {
        store.oldcityPreferences = "{}";
        expect(cityStore().listCities()).toEqual([]);
        expect(cityStore().isFull()).toBe(false);
        expect(cityStore().openCity("oldcityPreferences.")).toBeNull();
    });

    it("should be listed with the one played last first", () => {
        const first = found("First");
        const second = found("Second");
        expect(first.save(VIEW)).toBe("saved");
        expect(second.save(VIEW)).toBe("saved");
        expect(names()).toEqual(["Second", "First"]);
        first.simulation._cityTime = 48 * 5 + 9;
        first.simulation.budget.setFunds(777);
        first.save(VIEW);
        expect(names()).toEqual(["First", "Second"]);
        expect(Object.keys(store)).toHaveLength(2);
        expect(cityStore().listCities()[0]).toMatchObject(
            {fault: null, summary: {date: {month: 2, year: 1905}, funds: 777, name: "First", population: 0}});
    });

    it("should go on separately", () => {
        found("First").save(VIEW);
        found("Second").save(VIEW);
        const again = resume(keyOf("First"));
        again.simulation.budget.setFunds(1);
        expect(again.save(VIEW)).toBe("saved");
        expect(names()).toEqual(["First", "Second"]);
        expect(resume(keyOf("First")).funds).toBe(1);
        expect(resume(keyOf("Second")).funds).toBe(20000);
    });

    it.each([4, 7, 8])("should include the only one of an earlier version, saved as version %s", (version) => {
        storeOld(version);
        const before = store.oldcityGame;
        expect(cityStore().listCities()).toMatchObject([{key: "oldcityGame", playedAt: 0, summary: {funds: 4321, name: "Old"}}]);
        // Looking changes nothing
        expect(store).toEqual({oldcityGame: before});

        found("New").save(VIEW);
        expect(names()).toEqual(["New", "Old"]);
        expect(store.oldcityGame).toBe(before);

        const old = resume("oldcityGame");
        expect(old.funds).toBe(4321);
        old.save(VIEW);
        expect(names()).toEqual(["Old", "New"]);
        expect(JSON.parse(store.oldcityGame).version).toBe(9);
        expect(resume("oldcityGame").funds).toBe(4321);
    });

    it("should be listed even if they can't be read, and stay as they are", () => {
        storeOld(99);
        found("Good").save(VIEW);
        store["oldcityCity.b-d"] = "{\"name\": \"Ba";
        const before = {...store};
        expect(cityStore().listCities().map(({fault, key}: any) => [/^oldcityCity\.[0-9a-z]+$/.test(key) ? "" : key, fault]))
            .toEqual([["", null], ["oldcityCity.b-d", "broken"], ["oldcityGame", "newer"]]);
        expect(cityStore().openCity("oldcityGame")).toBeNull();
        expect(store).toEqual(before);
    });

    it("should be deleted one by one", () => {
        found("First").save(VIEW);
        found("Second").save(VIEW);
        storeOld(8);
        const {listCities, removeCity} = cityStore();
        expect(removeCity(listCities()[1])).toBe(true);
        expect(names()).toEqual(["Second", "Old"]);
        expect(removeCity(listCities()[1])).toBe(true);
        expect(names()).toEqual(["Second"]);
    });

    it("should not be deleted if another tab has gone on with them", () => {
        const city = found("First");
        city.save(VIEW);
        const {listCities, removeCity} = cityStore();
        const listed = listCities()[0];
        city.save(VIEW);
        expect(removeCity(listed)).toBe(false);
        expect(names()).toEqual(["First"]);
        // Gone already
        const again = listCities()[0];
        store = {};
        expect(removeCity(again)).toBe(true);
    });

    it("should be full at the limit, which doesn't stop those that are played", () => {
        const {isFull, MAX_CITIES} = cityStore();
        const cities = [];
        for (let i = 0; i < MAX_CITIES; i++) {
            expect(isFull()).toBe(false);
            cities.push(found("City " + i));
            cities[i].save(VIEW);
        }
        expect(isFull()).toBe(true);
        expect(cities[3].save(VIEW)).toBe("saved");
        expect(names()).toHaveLength(MAX_CITIES);
        cityStore().removeCity(cityStore().listCities()[0]);
        expect(isFull()).toBe(false);
    });

    it("should stay when there is no room for more", () => {
        const first = found("First");
        first.save(VIEW);
        const before = {...store};
        capacity = store[Object.keys(store)[0]].length + 1000;
        const second = found("Second");
        expect(() => second.save(VIEW)).toThrow("Full");
        expect(store).toEqual(before);
        // The same one again is no more than there is
        expect(first.save(VIEW)).toBe("saved");
        capacity = 1000;
        expect(() => first.save(VIEW)).toThrow("Full");
        expect(names()).toEqual(["First"]);
        // And once there is room, it is saved after all
        capacity = Infinity;
        expect(second.save(VIEW)).toBe("saved");
        expect(names()).toEqual(["Second", "First"]);
    });

    describe("in two tabs", () => {
        it("should become two if both go on with the same one", () => {
            found("City").save(VIEW);
            const key = keyOf("City");
            const [here, there] = [resume(key), resume(key)];
            here.simulation.budget.setFunds(1);
            there.simulation.budget.setFunds(2);
            expect(here.save(VIEW)).toBe("saved");
            expect(there.save(VIEW)).toBe("copied");
            // Just once
            here.simulation.budget.setFunds(3);
            there.simulation.budget.setFunds(4);
            expect(here.save(VIEW)).toBe("saved");
            expect(there.save(VIEW)).toBe("saved");
            expect(cityStore().listCities().map(({summary}: any) => summary.funds)).toEqual([4, 3]);
            expect(resume(key).funds).toBe(3);
        });

        it("should notice what an earlier version of the game saved, too", () => {
            storeOld(8);
            const city = resume("oldcityGame");
            storeOld(8, "Changed");
            expect(city.save(VIEW)).toBe("copied");
            expect(names()).toEqual(["Old", "Changed"]);
        });

        it("should keep one that is being played while another tab deletes it", () => {
            const city = found("City");
            city.save(VIEW);
            cityStore().removeCity(cityStore().listCities()[0]);
            expect(names()).toEqual([]);
            expect(city.save(VIEW)).toBe("saved");
            expect(names()).toEqual(["City"]);
        });
    });

    describe("finding out whether there is room", () => {
        it("should leave nothing behind", () => {
            expect(cityStore().canStore).toBe(true);
            expect(store).toEqual({});
        });

        it("should say no without room for a city", () => {
            capacity = 1000;
            expect(cityStore().canStore).toBe(false);
            expect(store).toEqual({});
        });

        it("should not ask for more than it takes to save a city again", () => {
            found("City").save(VIEW);
            const key = Object.keys(store)[0];
            capacity = store[key].length + 10;
            jest.resetModules();
            expect(cityStore().canStore).toBe(true);
            expect(names()).toEqual(["City"]);
        });

        it("should say no if the browser blocks it", () => {
            Object.defineProperty((globalThis as any).window, "localStorage", {get: () => { throw new Error("Blocked"); }});
            expect(cityStore().canStore).toBe(false);
            expect(cityStore().listCities()).toEqual([]);
            expect(cityStore().isFull()).toBe(false);
            expect(cityStore().openCity("oldcityGame")).toBeNull();
        });
    });
});
