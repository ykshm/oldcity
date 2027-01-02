/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

describe("cities as files", () => {

    const PHASES_PER_YEAR = 16 * 48;
    const VIEW = {centreX: 30, centreY: 40, tileSize: 16};

    function seedRandom(seed: number) {
        let state = seed;
        jest.spyOn(Math, "random").mockImplementation(() => {
            state = (state + 0x6D2B79F5) | 0;
            let t = Math.imul(state ^ (state >>> 15), 1 | state);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        });
    }

    // Everything from the same copy of the modules, as they share some settings
    let modules: any;
    let grown: any;
    let text: string;

    const run = (city: any, steps: number) => {
        for (let i = 0; i < steps; i++) {
            jest.advanceTimersByTime(100);
            city.simulation.simTick();
            city.takeNotes();
            city.simulation.spriteManager.moveObjects(city.simulation._constructSimData());
        }
    };
    const resume = (data: any) => modules.City.resume({
        ...modules.describe(data), data, slot: new modules.CitySlot(),
    });
    const roundTrip = (data: any) => JSON.parse(JSON.stringify(data));
    const open = (fileText: string = text) => {
        const {data, fault} = modules.readCityFile(fileText);
        expect(fault).toBeNull();
        return data;
    };
    const makeMap = (edit: (map: any) => void) => {
        const map = new modules.GameMap(120, 100);
        map.load(grown);
        edit(map);
        const saved: any = {};
        map.save(saved);
        return saved.map;
    };

    beforeAll(() => {
        (globalThis as any).window = {clearTimeout: () => undefined, setTimeout: () => 0};
        jest.useFakeTimers();
        jest.resetModules();
        modules = {
            ...require("../src/gameMap.js"),
            ...require("../src/storage.js"),
            ...require("../src/savedGameCheck"),
            ...require("../src/tileFlags"),
            ...require("../src/ui/city"),
            ...require("../src/ui/cityFile"),
            CitySlot: require("../src/ui/cityStore").CitySlot,
            describe: (data: any) => ({date: {month: Math.floor(data._cityTime % 48) >> 2, year: 1900}, population: data.screen.population,
                                       screen: data.screen}),
        };

        seedRandom(7);
        const city = modules.City.found(new modules.GameMap(120, 100), 1, "みなと町");
        const {budget, disasterManager} = city.simulation;
        budget.setFunds(1000000);
        disasterManager.disastersEnabled = true;
        city.hasGifts = true;
        const at = (x: number, y: number) => [{x, y}];
        city.construction.build("coal", at(20, 20));
        for (let y = 20; y < 50; y++) {
            city.construction.build("wire", at(23, y));
        }
        for (let row = 0; row < 8; row++) {
            for (let x = 24; x < 72; x++) {
                city.construction.build(row % 2 === 0 ? "road" : "wire", at(x, 20 + 4 * row));
            }
            for (let x = 25; x < 70; x += 3) {
                city.construction.build(["residential", "commercial", "residential", "industrial"][(row + x) % 4], at(x, 22 + 4 * row));
            }
        }
        ["police", "fire"].forEach((tool, i) => city.construction.build(tool, at(75, 22 + 4 * i)));
        run(city, 3 * PHASES_PER_YEAR + 7);
        city.startDisaster("fire");
        city.startDisaster("earthquake");
        run(city, PHASES_PER_YEAR);
        grown = roundTrip(city.describe(VIEW));
        text = modules.writeCityFile(city.describe(VIEW));
    });

    afterAll(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        delete (globalThis as any).window;
    });

    it("should hold the city, and nothing else", () => {
        const file = JSON.parse(modules.writeCityFile({...grown, extra: 1, isSavedGame: true, playedAt: 123, version: 9}));
        expect(Object.keys(file)).toEqual(["format", "version", "city"]);
        expect([file.format, file.version]).toEqual(["oldcity-city", 9]);
        // With this, a value that is saved from now on but not known to the check is found
        expect(Object.keys(file.city).sort()).toEqual(Object.keys(grown).sort());
        expect(text.length).toBeLessThan(modules.MAX_FILE_SIZE / 10);
    });

    it("should be the same city again", () => {
        expect(grown.screen.population).toBeGreaterThan(100);
        expect(grown.map.filter(({value}: any) => value & 0x400).length).toBeGreaterThan(50);
        const {isSavedGame, version, ...data} = open();
        expect(data).toEqual(grown);
    });

    it("should go on in the same way", () => {
        const play = (data: any) => {
            jest.setSystemTime(new Date(2000, 0, 1));
            seedRandom(99);
            const city = resume(data);
            run(city, 3 * PHASES_PER_YEAR);
            return roundTrip(city.describe(VIEW));
        };
        const original = play(roundTrip(grown));
        const again = play(open());
        expect(again).toEqual(original);
        expect(again.map).not.toEqual(grown.map);
        expect(again._cityTime).toBeGreaterThan(grown._cityTime + 140);
    });

    it("should keep a budget that waits for the player", () => {
        const waiting = {...grown, screen: {...grown.screen, repaymentDue: 500, taxesDue: 1234}};
        expect(resume(open(modules.writeCityFile(waiting))).isBudgetDue).toBe(true);
    });

    it("should include cities that were saved by earlier versions and not played since", () => {
        const {gifts, ...old} = grown;
        const data = modules.Storage.readGame({...roundTrip(old), version: 4});
        expect(open(modules.writeCityFile(data)).gifts.earned).toEqual([]);
        // The first versions didn't store what the screen adds
        const {screen, ...older} = data;
        expect(open(modules.writeCityFile(older)).screen).toBeUndefined();
    });

    it("should refuse to write what couldn't be read", () => {
        expect(() => modules.writeCityFile({...grown, totalFunds: NaN})).toThrow();
        expect(() => modules.writeCityFile({})).toThrow();
    });

    describe("that are something else", () => {
        const faultOf = (fileText: string) => {
            const {data, fault} = modules.readCityFile(fileText);
            expect(data).toBeNull();
            return fault;
        };
        const change = (edit: (file: any) => void) => {
            const file = JSON.parse(text);
            edit(file);
            return faultOf(JSON.stringify(file));
        };

        it.each(["", "hello", "null", "7", "[]", "{}", "\"oldcity-city\"", "{\"format\":\"other\",\"version\":9}",
                 "\u0000\u0001PNG"])("should be told apart: %j", (other) => {
            expect(faultOf(other)).toBe("notCity");
        });

        it("should not open if they end too early, or are nested without end", () => {
            expect(faultOf(text.slice(0, -1))).toBe("notCity");
            expect(faultOf(text.slice(0, 20000))).toBe("notCity");
            expect(faultOf(new Array(500000).join("["))).toBe("notCity");
        });

        it("should be recognised as those of a later version", () => {
            expect(change((file) => { file.version = 10; })).toBe("newer");
            // Whatever that may look like
            expect(faultOf(JSON.stringify({format: "oldcity-city", version: 12}))).toBe("newer");
        });

        it.each([0, 1, 8, 8.5, -1, "9", null, undefined, {}])("should not open with the version %p", (version) => {
            expect(change((file) => { file.version = version; })).toBe("broken");
        });

        it("should not open without a city", () => {
            expect(change((file) => { delete file.city; })).toBe("broken");
            expect(change((file) => { file.city = []; })).toBe("broken");
            expect(change((file) => { file.city = {}; })).toBe("broken");
        });

        it("should not open if anything is missing", () => {
            Object.keys(grown).filter((name) => name !== "screen").forEach((name) => {
                expect([name, change((file) => { delete file.city[name]; })]).toEqual([name, "broken"]);
            });
        });

        it("should not open with values of another kind", () => {
            Object.keys(grown).forEach((name) => {
                [{}, [], "x", 1e300, -1e300].filter((value) => !(name === "name" && value === "x")).forEach((value) => {
                    expect([name, value, change((file) => { file.city[name] = value; })]).toEqual([name, value, "broken"]);
                });
            });
        });

        it.each([
            ["_cityTime", -1], ["_cityTime", 1.5], ["_gameLevel", 3], ["_speed", 4], ["cityTax", 21], ["cityTax", -1], ["cityTax", 7.5],
            ["width", 121], ["height", 1], ["cityCentreX", 120], ["pollutionMaxY", 100], ["roadPercent", 1.01], ["cityClass", "__proto__"],
            ["resValve", 2001], ["name", 5], ["autoBudget", 1], ["resHist10", [1, 2]], ["map", ""], ["totalFunds", "100"], ["totalFunds", null],
        ])("should not open with %s as %p", (name, value) => {
            expect(change((file) => { file.city[name as string] = value; })).toBe("broken");
        });

        it.each([
            ["problems", (city: any) => { city.screen.survey.problems = [7]; }],
            ["speed", (city: any) => { city.screen.speed = 0; }],
            ["tile size", (city: any) => { city.screen.tileSize = 0; }],
            ["place", (city: any) => { city.screen.centreX = null; }],
            ["populations", (city: any) => { city.screen.populations = [1, "2"]; }],
            ["gift", (city: any) => { city.gifts.earned = ["constructor"]; }],
            ["gifts waiting", (city: any) => { city.gifts.waiting = [null]; }],
            ["loan", (city: any) => { city.gifts.loan = {remaining: -5}; }],
            ["landfill", (city: any) => { city.gifts.landfill.left = 1000; }],
            ["counts", (city: any) => { city.gifts.counts.parks = "many"; }],
            ["history", (city: any) => { city.resHist120[119] = null; }],
        ] as Array<[string, (city: any) => void]>)("should not open with an impossible %s", (_, edit) => {
            expect(change((file) => edit(file.city))).toBe("broken");
        });

        it.each([
            ["a tile that there is no picture for", (map: any) => { map._data[500].value = 1 << 16 | 64; }],
            ["bits that mean nothing", (map: any) => { map._data[500].value = 1 << 17; }],
            ["a zone that has no middle", (map: any) => map.setTile(50, 50, 245, 0x400)],
            ["the flag of a zone on a road", (map: any) => map.setTile(50, 50, 66, 0x400)],
            ["a house half out of the map", (map: any) => map.setTile(0, 50, 244, 0x400)],
            ["a factory half out of the map", (map: any) => map.setTile(50, 99, 625, 0x400)],
            ["a port half out of the map", (map: any) => map.setTile(118, 50, 698, 0x400)],
            ["an airport half out of the map", (map: any) => map.setTile(50, 96, 716, 0)],
        ] as Array<[string, (map: any) => void]>)("should not open with %s", (_, edit) => {
            const map = modules.Storage.writeGame({map: makeMap(edit)}).map;
            expect(change((file) => { file.city.map = map; })).toBe("broken");
        });

        it("should open with buildings right at the edge", () => {
            const map = makeMap((edited) => {
                edited.putZone(1, 1, 244, 3);
                edited.putZone(118, 98, 244, 3);
                edited.putZone(117, 50, 750, 4);
                edited.putZone(50, 95, 716, 6);
            });
            expect(open(modules.writeCityFile({...grown, map})).map).toEqual(map);
        });

        it("should lose whatever else is in there", () => {
            const file = JSON.parse(text);
            file.city.extra = {much: "more"};
            file.city.screen.html = "<b>";
            const changed = JSON.stringify(file).replace('"city":{', '"city":{"__proto__":{"width":5},"constructor":1,');
            const data = open(changed);
            expect(data.width).toBe(120);
            const {isSavedGame, version, ...city} = data;
            expect(city).toEqual(grown);
        });
    });

    // Anything that is let in has to be something that the simulation can go on with
    it("should be safe to play, whatever the map looks like", () => {
        const warn = jest.spyOn(console, "warn");
        const MIDDLES = [244, 265, 400, 409, 418, 427, 436, 607, 616, 625, 634, 688, 698, 716, 750, 765, 774, 784, 800, 816, 874, 1005, 1028,
                         1037, 1055, 1082];
        for (let seed = 1; seed <= 6; seed++) {
            seedRandom(seed);
            const pick = (n: number) => Math.floor(Math.random() * n);
            const map: any[] = [];
            for (let i = 0; i < 12000; i++) {
                const isNearEdge = i % 120 < 1 || i % 120 > 113 || i < 120 || i > 12000 - 7 * 120;
                const isMiddle = !isNearEdge && pick(4) === 0;
                const tile = isMiddle ? MIDDLES[pick(MIDDLES.length)] : pick(isNearEdge ? 240 : 1088);
                const flags = pick(32) * 2 * modules.ZONEBIT | (isMiddle && pick(4) > 0 ? modules.ZONEBIT : 0);
                map.push({value: modules.packValue(tile) | flags});
            }
            const city = resume(open(modules.writeCityFile({...grown, map})));
            run(city, 300);
            modules.DISASTERS.forEach((disaster: string) => city.startDisaster(disaster));
            run(city, 300);
            // Nothing in it has become impossible, either
            open(modules.writeCityFile(city.describe(VIEW)));
        }
        expect(warn).not.toHaveBeenCalled();
    });

    describe("their names", () => {
        const date = {month: 2, year: 1905};
        it("should come from that of the city", () => {
            expect(modules.makeFileName("みなと町", date)).toBe("みなと町-1905-03.oldcity.json");
            expect(modules.makeFileName("A", {month: 11, year: 1999})).toBe("A-1999-12.oldcity.json");
        });

        it("should leave out what files can't be called", () => {
            expect(modules.makeFileName("a/b\\c:d*e?f\"g<h", date)).toBe("a_b_c_d_e_f_g_h-1905-03.oldcity.json");
            expect(modules.makeFileName("../../etc", date)).toBe("_.._etc-1905-03.oldcity.json");
            expect(modules.makeFileName("a\nb\u202eb", date)).toBe("abb-1905-03.oldcity.json");
            expect(modules.makeFileName(" . ", date)).toBe("city-1905-03.oldcity.json");
            expect(modules.makeFileName("", date)).toBe("city-1905-03.oldcity.json");
            expect(modules.makeFileName("町\ud83c\udfd9", date)).toBe("町\ud83c\udfd9-1905-03.oldcity.json");
            expect(modules.makeFileName("町\ud83c", date)).toBe("町_-1905-03.oldcity.json");
        });

        it("should be cleaned and cut when a city comes in", () => {
            const nameOf = (name: string) => open(modules.writeCityFile({...grown, name})).name;
            expect(nameOf("みなと町")).toBe("みなと町");
            expect(nameOf("  a\nb\u202ec  ")).toBe("abc");
            expect(nameOf("あいうえおかきくけこさしすせそたちつてと")).toBe("あいうえおかきくけこさしすせそ");
            expect(nameOf("\u200b")).toBe("");
        });
    });

    it("should not be read if they are too large", () => {
        const onRead = jest.fn();
        modules.readChosenFile({size: modules.MAX_FILE_SIZE + 1}, onRead);
        expect(onRead).toHaveBeenCalledWith({data: null, fault: "tooLarge"});
    });
});
