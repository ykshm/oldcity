/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The rules are those of the original game, see docs/simulation-fixes.md

const WIDTH = 120;
const HEIGHT = 100;

describe("an earthquake", () => {

    // The modules are untyped Javascript, hence the "any"
    let modules: any;
    let T: any;
    let F: any;
    let map: any;
    let simulation: any;
    let news: any[];

    beforeEach(() => {
        jest.resetModules();
        modules = {
            ...require("../src/gameMap.js"),
            ...require("../src/simulation.js"),
            Messages: require("../src/messages"),
            ...require("../src/random"),
        };
        T = require("../src/tileValues");
        F = require("../src/tileFlags");
        map = new modules.GameMap(WIDTH, HEIGHT);
        fill(T.DIRT, 0);
        simulation = new modules.Simulation(map, modules.Simulation.LEVEL_EASY, modules.Simulation.SPEED_MED, null);
        news = [];
        simulation.addEventListener(modules.Messages.FRONT_END_MESSAGE, (message: any) => news.push(message));
    });

    afterEach(() => jest.restoreAllMocks());

    const quake = () => simulation.disasterManager.makeEarthquake();

    const fill = (value: number, flags: number) => forEachTile((x, y) => map.setTile(x, y, value, flags));

    const forEachTile = (action: (x: number, y: number) => void) => {
        for (let y = 0; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
                action(x, y);
            }
        }
    };

    const getTiles = (): number[] => {
        const tiles: number[] = [];
        forEachTile((x, y) => tiles.push(map.getTile(x, y).getRawValue()));
        return tiles;
    };

    const seedRandom = (seed: number) => {
        let state = seed;
        jest.spyOn(Math, "random").mockImplementation(() => {
            state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
            return state / 0x80000000;
        });
    };

    // Answers one request for a random number after another. The rest go through every place on the map in turn, so that
    // none is struck twice. Every fire and every pile of rubble gets the given picture
    const playDice = (first: number[], picture: number) => {
        let place = 0;
        let isColumn = true;
        const limits: number[] = [];
        jest.spyOn(modules.Random, "getRandom").mockImplementation(((max: number) => {
            limits.push(max);
            if (first.length > 0) {
                return first.shift();
            }
            isColumn = !isColumn;
            return isColumn ? Math.floor(place++ / WIDTH) : place % WIDTH;
        }) as any);
        jest.spyOn(modules.Random, "getRandom16").mockReturnValue(picture as any);
        return limits;
    };

    it.each([[0, 300], [700, 1000]])("should strike 300 to 1000 places: a roll of %s", (roll, strength) => {
        fill(T.HOUSE, F.BLBNCNBIT);
        const limits = playDice([roll], 0);
        quake();

        // The strength, then a column and a row for each
        expect(limits.length).toBe(1 + 2 * strength);
        expect(limits.slice(0, 3)).toEqual([700, WIDTH - 1, HEIGHT - 1]);
        const struck = getTiles().filter((raw) => F.unpackValue(raw) !== T.HOUSE);
        expect(struck.length).toBe(strength);
    });

    it("should start a fire in one of four places, and leave rubble in the others", () => {
        fill(T.HOUSE, F.BLBNCNBIT);
        playDice([100], 0);
        quake();

        const tiles = getTiles();
        for (let i = 0; i < 400; i++) {
            const tile = map.getTile(i % WIDTH, Math.floor(i / WIDTH));
            expect(tile.getValue()).toBe(i % 4 === 0 ? T.FIRE : T.RUBBLE);
            expect(tile.isAnimated()).toBe(i % 4 === 0);
            expect(tile.isBulldozable()).toBe(i % 4 !== 0);
            expect(tile.isCombustible()).toBe(false);
        }
        expect(F.unpackValue(tiles[400])).toBe(T.HOUSE);
    });

    it.each([[0xfff8, 0, 0], [0xffff, 7, 3]])("should use every picture of fire and rubble: %s", (roll, fire, rubble) => {
        fill(T.HOUSE, F.BLBNCNBIT);
        playDice([0], roll);
        quake();

        expect(map.getTileValue(0, 0)).toBe(T.FIRE + fire);
        expect(map.getTileValue(1, 0)).toBe(T.RUBBLE + rubble);
        expect(T.FIRE + 7).toBe(T.LASTFIRE);
        expect(T.RUBBLE + 3).toBe(T.LASTRUBBLE);
    });

    it("should only destroy buildings, and not the middle of a zone", () => {
        const {findGiftByTile} = require("../src/giftTable");
        const isStruck = (value: number, flags: number) => {
            map.setTile(0, 0, value, flags);
            playDice([0, 0, 0], 0);
            quake();
            const changed = map.getTile(0, 0).getRawValue() !== F.packValue(value) + flags;
            jest.restoreAllMocks();
            return changed;
        };

        // Woods, water, roads, wires and railways are left alone
        for (let value = 0; value < T.RESBASE; value += 1) {
            expect(isStruck(value, 0)).toBe(false);
        }
        [T.RESBASE, T.HOUSE, T.COMBASE, T.INDBASE, T.POWERPLANT + 1, T.LASTZONE].forEach((value) => {
            expect(isStruck(value, 0)).toBe(true);
            expect(isStruck(value, F.ZONEBIT)).toBe(false);
        });
        // The pictures of smoke, bridges etc. behind them, except for the buildings that this version adds
        for (let value = T.LASTZONE + 1; value < T.TILE_COUNT; value++) {
            expect(isStruck(value, 0)).toBe(findGiftByTile(value) !== null);
            expect(isStruck(value, F.ZONEBIT)).toBe(false);
        }
    });

    it("should be announced once, in the middle of the city", () => {
        map.cityCentreX = 31;
        map.cityCentreY = 47;
        fill(T.HOUSE, F.BLBNCNBIT);
        quake();

        expect(news.length).toBe(1);
        expect(news[0].subject).toBe(modules.Messages.EARTHQUAKE);
        expect(news[0].data).toMatchObject({x: 31, y: 47});
    });

    it("should be the same again with the same random numbers", () => {
        const play = (seed: number) => {
            fill(T.HOUSE, F.BLBNCNBIT);
            seedRandom(seed);
            quake();
            return getTiles();
        };
        const first = play(1);

        expect(play(1)).toEqual(first);
        expect(play(2)).not.toEqual(first);
        // Some places are struck twice, but what is left of them can't be destroyed again
        const count = (from: number, to: number) => first.map(F.unpackValue).filter((v: any) => v >= from && v <= to).length;
        const fires = count(T.FIRE, T.LASTFIRE);
        const rubble = count(T.RUBBLE, T.LASTRUBBLE);
        expect(fires + rubble).toBeGreaterThan(250);
        expect(fires + rubble).toBeLessThanOrEqual(1000);
        expect(fires / (fires + rubble)).toBeGreaterThan(0.18);
        expect(fires / (fires + rubble)).toBeLessThan(0.32);
    });

    it.each([0, 1, 2])("should be one of nine random disasters, at level %s", (level) => {
        const {disasterManager, spriteManager} = simulation;
        disasterManager.setLevel(level);
        disasterManager.disastersEnabled = true;
        const makeEarthquake = jest.spyOn(disasterManager, "makeEarthquake").mockReturnValue(undefined);
        ["setFire", "makeFlood"].forEach((name) => jest.spyOn(disasterManager, name as any).mockReturnValue(undefined));
        ["makeTornado", "makeMonster"].forEach((name) => jest.spyOn(spriteManager, name as any).mockReturnValue(undefined));

        const quakes = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((kind) => {
            makeEarthquake.mockClear();
            const limits = playDice([0, kind], 0);
            disasterManager.doDisasters(simulation._census);
            expect(limits).toEqual([[479, 239, 59][level], 8]);
            return makeEarthquake.mock.calls.length === 1;
        });
        expect(quakes).toEqual([6]);

        // Nothing at all happens most of the time, or when they are off
        makeEarthquake.mockClear();
        playDice([1, 6], 0);
        disasterManager.doDisasters(simulation._census);
        disasterManager.disastersEnabled = false;
        playDice([0, 6], 0);
        disasterManager.doDisasters(simulation._census);
        expect(makeEarthquake).not.toHaveBeenCalled();
    });

    it("should leave nothing to save but the map", () => {
        const save = () => {
            const data: any = {};
            simulation.save(data);
            delete data.map;
            return JSON.stringify(data);
        };
        fill(T.HOUSE, F.BLBNCNBIT);
        const before = save();
        quake();

        expect(save()).toBe(before);
    });
});
