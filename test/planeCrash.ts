/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// The rules are those of the original game, see docs/simulation-fixes.md

describe("a plane crash started by the player", () => {

    const WIDTH = 120;
    const HEIGHT = 100;

    // The modules are untyped Javascript, hence the "any"
    let modules: any;
    let T: any;
    let S: any;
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
        S = require("../src/spriteConstants");
        map = new modules.GameMap(WIDTH, HEIGHT);
        clear();
        simulation = new modules.Simulation(map, modules.Simulation.LEVEL_EASY, modules.Simulation.SPEED_MED, null);
        news = [];
        simulation.addEventListener(modules.Messages.FRONT_END_MESSAGE, (message: any) => news.push(message));
    });

    afterEach(() => jest.restoreAllMocks());

    const clear = () => {
        for (let y = 0; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
                map.setTile(x, y, T.DIRT, 0);
            }
        }
    };

    const getFires = () => {
        const fires: string[] = [];
        for (let y = 0; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
                const value = map.getTileValue(x, y);
                if (value >= T.FIRE && value <= T.LASTFIRE) {
                    fires.push(`${x},${y}`);
                }
            }
        }
        return fires;
    };

    // Returns the limits of the random numbers that are asked for, in order
    const playDice = (...rolls: number[]) => {
        const limits: number[] = [];
        jest.spyOn(modules.Random, "getRandom").mockImplementation(((max: number) => {
            limits.push(max);
            return rolls.shift();
        }) as any);
        return limits;
    };

    const seedRandom = (seed: number) => {
        let state = seed;
        jest.spyOn(Math, "random").mockImplementation(() => {
            state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
            return state / 0x80000000;
        });
    };

    const crash = () => {
        news.length = 0;
        simulation.disasterManager.makeCrash();
        return news[0].data;
    };

    const clearSky = () => simulation.spriteManager.spriteList = [];

    const moveSprites = (steps: number) => {
        for (let i = 0; i < steps; i++) {
            simulation.spriteManager.moveObjects(simulation._constructSimData());
        }
    };

    it("should come down where it does in the original, for every roll of the dice", () => {
        const columns: number[] = [];
        const rows: number[] = [];
        for (let column = 0; column <= WIDTH - 20; column++) {
            for (let row = 0; row <= HEIGHT - 10; row++) {
                clearSky();
                const limits = playDice(column, row);
                const {x, y} = crash();
                expect(limits).toEqual([100, 90]);
                // In the original, tiles 10 to 97 put the plane 6 tiles to the east, and 98 to 110 put it 4 to the west
                const tile = column + 10;
                if (x !== (tile <= 97 ? tile + 6 : tile - 4) || y !== row + 5 + 1) {
                    throw new Error(`${column}, ${row}: ${x}, ${y}`);
                }
                columns.push(x);
                rows.push(y);
                jest.restoreAllMocks();
            }
        }

        expect([Math.min(...columns), Math.max(...columns)]).toEqual([16, 106]);
        expect([Math.min(...rows), Math.max(...rows)]).toEqual([6, 96]);
    });

    it.each([[40, 40, 50 * 16 + 96, 45 * 16 + 28], [87, 0, 97 * 16 + 96, 5 * 16 + 28],
             [88, 0, 98 * 16 - 52, 5 * 16 + 28], [100, 90, 110 * 16 - 52, 95 * 16 + 28]])(
        "should leave one explosion at the exact place: %d, %d", (column, row, x, y) => {
            playDice(column, row);
            crash();

            const sprites = simulation.spriteManager.getSpriteList().filter((sprite: any) => sprite.frame !== 0);
            expect(sprites.map((sprite: any) => [sprite.type, sprite.x, sprite.y])).toEqual([[S.SPRITE_EXPLOSION, x, y]]);
        });

    it("should be announced once, with the place", () => {
        playDice(40, 40);
        crash();

        expect(news).toEqual([{subject: modules.Messages.PLANE_CRASHED, data: {showable: true, x: 56, y: 46}}]);
    });

    it("should start fires around the place, whether or not random disasters are on", () => {
        [true, false].forEach((enabled) => {
            simulation.disasterManager.disastersEnabled = enabled;
            clear();
            clearSky();
            playDice(40, 40);
            crash();
            jest.restoreAllMocks();
            expect(getFires()).toEqual([]);

            moveSprites(12);

            expect(getFires()).toEqual(["55,45", "57,45", "56,46", "55,47", "57,47"]);
            expect(simulation.spriteManager.getSpriteList()).toEqual([]);
        });
    });

    it("should take the plane that is in the air, where it is", () => {
        simulation.spriteManager.generatePlane(50, 50);
        moveSprites(20);
        const plane = simulation.spriteManager.getSprite(S.SPRITE_AIRPLANE);
        const place = {x: plane.worldX, y: plane.worldY};
        expect(place.x).toBeGreaterThan(50);
        const limits = playDice();

        expect(crash()).toEqual({showable: true, ...place});
        expect(limits).toEqual([]);
        expect(simulation.spriteManager.getSprite(S.SPRITE_AIRPLANE)).toBeNull();
    });

    it("should be the same again with the same random numbers", () => {
        const play = (seed: number) => {
            clear();
            clearSky();
            seedRandom(seed);
            const place = crash();
            moveSprites(12);
            return {fires: getFires(), place};
        };
        const first = play(1);

        expect(first.fires.length).toBe(5);
        expect(play(1)).toEqual(first);
        expect(play(2)).not.toEqual(first);
    });
});
