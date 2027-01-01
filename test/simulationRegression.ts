/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Guards the rules of the simulation. A fixed scenario is played with a seeded random number generator and a fake
// clock, and the outcome is compared with recorded values. A failure means that the simulation no longer behaves as it
// did: do not update the recorded values unless the rules were meant to change. See docs/stage1-foundation.md, and
// docs/simulation-fixes.md for the times they were updated.

// Some settings, such as auto-bulldoze, are shared by everything created from the same modules. Every city in this file
// therefore gets a fresh copy of the modules. They are untyped Javascript, hence the "any"
function loadModules(): any {
    jest.resetModules();
    return {
        ...require("../src/baseTool.js"),
        ...require("../src/gameTools.js"),
        ...require("../src/mapGenerator.js"),
        ...require("../src/simulation.js"),
        Messages: require("../src/messages"),
    };
}

const PHASES_PER_CITY_TIME = 16;
const CITY_TIME_PER_YEAR = 48;
const TICKS_PER_YEAR = PHASES_PER_CITY_TIME * CITY_TIME_PER_YEAR;
const MS_PER_TICK = 100;

function mulberry32(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function seedRandom(seed: number) {
    jest.spyOn(Math, "random").mockImplementation(mulberry32(seed));
}

// 32-bit FNV-1a
function hash(value: any): string {
    const text = JSON.stringify(value);
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8);
}

const isPlain = (v: any) => v === null || ["number", "string", "boolean"].indexOf(typeof v) !== -1;

// The plain values held directly by an object, in a stable order
function plainState(object: any): any[] {
    return Object.keys(object).sort()
        .filter((k) => isPlain(object[k]) || (Array.isArray(object[k]) && object[k].every(isPlain)))
        .map((k) => [k, object[k]]);
}

function hashTiles(map: any): string {
    const tiles: number[] = [];
    for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
            tiles.push(map.getTile(x, y).getRawValue());
        }
    }
    return hash(tiles);
}

function totalTraffic(simulation: any): number {
    return simulation.blockMaps.trafficDensityMap.data.reduce((total: number, density: number) => total + density, 0);
}

function summarise(simulation: any, messages: string[]): string {
    const {month, year} = simulation.getDate();
    const blockMaps = Object.keys(simulation.blockMaps).sort().map((k) => [k, simulation.blockMaps[k].data]);
    const sprites = simulation.spriteManager.spriteList.map(plainState);
    const internals = [
        plainState(simulation._map), plainState(simulation.budget), plainState(simulation._census),
        plainState(simulation._valves), plainState(simulation.evaluation), blockMaps, sprites, messages,
    ];

    return [
        `${year}/${month + 1}`,
        `funds ${simulation.budget.totalFunds}`,
        `pop ${simulation.evaluation.cityPop}`,
        `score ${simulation.evaluation.cityScore}`,
        `traffic ${totalTraffic(simulation)}`,
        `tiles ${hashTiles(simulation._map)}`,
        `state ${hash(internals)}`,
    ].join(", ");
}

function run(simulation: any, ticks: number) {
    for (let i = 0; i < ticks; i++) {
        jest.advanceTimersByTime(MS_PER_TICK);
        simulation.simTick();
        // The game moves sprites once per frame. Here it is done once per tick
        simulation.spriteManager.moveObjects(simulation._constructSimData());
    }
}

function recordMessages(simulation: any, Messages: any): string[] {
    const messages: string[] = [];
    simulation.addEventListener(Messages.FRONT_END_MESSAGE, (m: any) => messages.push(m.subject));
    return messages;
}

// Both scenarios play the first twelve years in the same way. With gifts, the city is given buildings, but none are built.
// That must not make a difference. The gifts are added to the list
function playScenario(withDisasters: boolean, gifts: string[] | null = null): string[] {
    const {BaseTool, GameTools, MapGenerator, Messages, Simulation} = loadModules();
    const results: string[] = [];
    seedRandom(1989);
    jest.setSystemTime(new Date(2000, 0, 1));
    BaseTool.setAutoBulldoze(true);

    const map = MapGenerator(120, 100);
    const simulation = new Simulation(map, Simulation.LEVEL_EASY, Simulation.SPEED_MED, null);
    const messages = recordMessages(simulation, Messages);
    if (gifts !== null) {
        simulation.gifts.enabled = true;
        simulation.addEventListener(Messages.GIFT_EARNED, (id: string) => {
            const {month, year} = simulation.getDate();
            gifts.push(`${year}/${month + 1} ${id}`);
        });
    }
    const tools = GameTools(map);
    const built: {[tool: string]: number} = {};

    const build = (name: string, x: number, y: number) => {
        const tool = tools[name];
        tool.doTool(x, y, simulation.blockMaps);
        if (tool.modifyIfEnoughFunding(simulation.budget)) {
            built[name] = (built[name] || 0) + 1;
        }
    };
    const checkpoint = (label: string) => results.push(`${label}: ${summarise(simulation, messages)}`);

    const buildTransport = (row: number) => {
        for (let x = 0; x < 3 * COLUMNS; x++) {
            build(row % 3 === 2 ? "rail" : "road", ORIGIN_X + x, ORIGIN_Y + 8 * row + 3);
        }
    };

    checkpoint("new map");

    // With the initial funds only: one coal plant, and more than can be paid for
    build("coal", ORIGIN_X - 4, ORIGIN_Y + 1);
    for (let i = 0; i < 5; i++) {
        build("nuclear", ORIGIN_X - 4, ORIGIN_Y + 7 + 5 * i);
    }
    simulation.budget.setFunds(250000);

    // Rows of zones on both sides of a road (or a railway in every third row), with wires joining the rows
    const zones = ["residential", "residential", "commercial", "industrial", "residential", "industrial"];
    for (let row = 0; row < ROWS; row++) {
        const top = ORIGIN_Y + 8 * row;
        buildTransport(row);
        for (let column = 0; column < COLUMNS; column++) {
            build(zones[(row + column) % zones.length], ORIGIN_X + 3 * column + 1, top + 1);
            build(zones[(row + 2 * column) % zones.length], ORIGIN_X + 3 * column + 1, top + 5);
        }
    }
    for (let y = 0; y < 8 * ROWS; y++) {
        build("wire", ORIGIN_X - 1, ORIGIN_Y + y);
        build("road", ORIGIN_X + 3 * COLUMNS, ORIGIN_Y + y);
    }
    checkpoint("zones built");
    run(simulation, 3 * TICKS_PER_YEAR);
    checkpoint("3 years on");

    // Services and large buildings
    const right = ORIGIN_X + 3 * COLUMNS + 2;
    build("police", right + 1, ORIGIN_Y + 1);
    build("fire", right + 1, ORIGIN_Y + 5);
    build("stadium", right + 1, ORIGIN_Y + 9);
    build("port", right + 1, ORIGIN_Y + 14);
    build("airport", right + 1, ORIGIN_Y + 19);
    for (let y = 0; y < 26; y++) {
        build("wire", right - 1, ORIGIN_Y + y);
        build("park", right + 7, ORIGIN_Y + y);
    }
    build("bulldozer", ORIGIN_X + 1, ORIGIN_Y + 1);
    build("bulldozer", ORIGIN_X + 7, ORIGIN_Y + 3);
    for (let year = 1; year <= 6; year++) {
        run(simulation, TICKS_PER_YEAR);
        checkpoint(`services, year ${year}`);
    }

    // Manual budgets, as when the player answers the yearly budget window
    simulation.addEventListener(Messages.BUDGET_NEEDED, () => {
        simulation.budget.roadPercent = 0.6;
        simulation.budget.firePercent = 0.5;
        simulation.budget.policePercent = 0.4;
        simulation.budget.setTax(14);
        simulation.budget.doBudgetWindow();
    });
    simulation.budget.setAutoBudget(false);
    run(simulation, 3 * TICKS_PER_YEAR);
    checkpoint("manual budget");
    simulation.budget.setAutoBudget(true);
    simulation.budget.setTax(5);

    // Save, load and carry on. Disasters are still off
    const saved: any = {};
    simulation.save(saved);
    const fresh = loadModules();
    const loaded = new fresh.Simulation(fresh.MapGenerator(120, 100), fresh.Simulation.LEVEL_EASY,
                                        fresh.Simulation.SPEED_MED, JSON.parse(JSON.stringify(saved)));
    loaded.gifts.enabled = gifts !== null;
    const loadedMessages = recordMessages(loaded, fresh.Messages);
    run(loaded, 2 * TICKS_PER_YEAR);
    results.push(`loaded copy: ${summarise(loaded, loadedMessages)}`);

    const finish = () => {
        results.push(`built: ${JSON.stringify(built)}`);
        results.push(`messages: ${messages.filter((m, i) => messages.indexOf(m) === i).sort().join("; ")}`);
        return results;
    };

    if (!withDisasters) {
        // Repair the roads that the low budgets have ruined, and keep them that way, so that there is traffic
        simulation.budget.roadPercent = simulation.budget.firePercent = simulation.budget.policePercent = 1;
        for (let row = 0; row < ROWS; row++) {
            buildTransport(row);
        }
        for (let i = 1; i <= 6; i++) {
            run(simulation, 3 * TICKS_PER_YEAR);
            checkpoint(`peace ${i}`);
        }
        return finish();
    }

    // Every disaster the player can ask for, then the random ones
    const disasters: Array<[string, () => void]> = [
        ["monster", () => simulation.spriteManager.makeMonster()],
        ["tornado", () => simulation.spriteManager.makeTornado()],
        ["fire", () => simulation.disasterManager.makeFire()],
        ["flood", () => simulation.disasterManager.makeFlood()],
        ["crash", () => simulation.disasterManager.makeCrash()],
        ["meltdown", () => simulation.disasterManager.makeMeltdown()],
    ];
    disasters.forEach(([name, start]) => {
        start();
        run(simulation, TICKS_PER_YEAR / 2);
        checkpoint(name);
    });
    simulation.disasterManager.disastersEnabled = true;
    for (let i = 1; i <= 3; i++) {
        run(simulation, 5 * TICKS_PER_YEAR);
        checkpoint(`random disasters ${i}`);
    }

    return finish();
}

const ORIGIN_X = 20;
const ORIGIN_Y = 10;
const ROWS = 9;
const COLUMNS = 16;

// Recorded on 2026-12-30, after the porting errors listed in docs/simulation-fixes.md were corrected
const EXPECTED_MAPS: {[seed: number]: string} = {
    1: "3c8541d4",
    2: "5cb0e770",
    3: "d37c94b0",
    4: "07bd228c",
    5: "50a6e510",
    6: "83efcde9",
    7: "d0ddf38d",
    8: "f1658490",
    9: "763fd619",
    10: "95f3e41f",
    11: "833ade30",
    12: "b2f88f3e",
};

// All but the first two lines were recorded again on 2027-01-01, twice: trains only come to cities twice as large as
// before, and then the church of the original, shown as a school, was added. Everything after the first church, in October
// 1902, gets other random numbers
const EXPECTED_SCENARIO: string[] = [
    "new map: 1900/1, funds 20000, pop 0, score 500, traffic 0, tiles 7c473cd0, state ac1d2b80",
    "zones built: 1900/1, funds 216702, pop 0, score 500, traffic 0, tiles da124024, state 07eadfe2",
    "3 years on: 1903/1, funds 216198, pop 11280, score 476, traffic 722, tiles 5fc9d1ef, state 47cfe816",
    "services, year 1: 1904/1, funds 196790, pop 18660, score 506, traffic 2582, tiles 3f5859ba, state fea0e66e",
    "services, year 2: 1905/1, funds 196772, pop 22500, score 470, traffic 4064, tiles 27e7c9f7, state c51b0297",
    "services, year 3: 1906/1, funds 196884, pop 24000, score 457, traffic 4018, tiles 3d0ab0e1, state aca7eb15",
    "services, year 4: 1907/1, funds 197216, pop 31420, score 467, traffic 4808, tiles 2b2b174b, state e9d8af7c",
    "services, year 5: 1908/1, funds 197547, pop 31080, score 387, traffic 4644, tiles e933e836, state 3d3b8f66",
    "services, year 6: 1909/1, funds 197818, pop 28480, score 377, traffic 5596, tiles 8de4f28a, state 053d5150",
    "manual budget: 1912/1, funds 201055, pop 17420, score 224, traffic 584, tiles fe5af1d5, state d14be63d",
    "loaded copy: 1914/1, funds 201527, pop 24040, score 396, traffic 876, tiles 71c0b1e8, state d42770ed",
    "monster: 1912/7, funds 201055, pop 18440, score 224, traffic 476, tiles e5944706, state 114dad28",
    "tornado: 1913/1, funds 201248, pop 20860, score 340, traffic 882, tiles bb551f16, state e6a0fee4",
    "fire: 1913/7, funds 201248, pop 20320, score 340, traffic 266, tiles 2263a850, state f2627901",
    "flood: 1914/1, funds 201366, pop 18280, score 246, traffic 108, tiles 1e049438, state 1bf35271",
    "crash: 1914/7, funds 201366, pop 16580, score 246, traffic 0, tiles 3ba544c9, state 78eb2b9e",
    "meltdown: 1915/1, funds 201296, pop 12840, score 125, traffic 92, tiles f9d5d870, state 597b283a",
    "random disasters 1: 1920/1, funds 200475, pop 3540, score 8, traffic 0, tiles 43eb878e, state b7fb5a27",
    "random disasters 2: 1925/1, funds 199334, pop 2120, score 32, traffic 0, tiles c39ea15e, state aa0862e3",
    "random disasters 3: 1930/1, funds 198221, pop 2080, score 40, traffic 0, tiles 4bb62f6f, state a0084a8a",
    'built: {"coal":1,"nuclear":3,"road":342,"residential":98,"commercial":36,"industrial":56,"rail":144,' +
    '"wire":98,"police":1,"fire":1,"stadium":1,"port":1,"airport":1,"park":20,"bulldozer":2}',
    'messages: Blackouts reported; Fire station needed; Fire station needs funding; Fire!;' +
    ' Flooding reported; High crime; High pollution; Monster sighted; More railways needed; Now a city;' +
    ' Now a town; Nuclear Meltdown; Plane crashed; Police need funding; Police station needed;' +
    ' Roads need funding; Tax too high; Tornado sighted',
];

// The same city without the disasters above, for thirty years
// The checkpoints before these are the same as above. Recorded again on 2027-01-01, for the same reasons
const EXPECTED_WITHOUT_DISASTERS: string[] = [
    "loaded copy: 1914/1, funds 201527, pop 24040, score 396, traffic 876, tiles 71c0b1e8, state d42770ed",
    "peace 1: 1915/1, funds 199860, pop 25840, score 461, traffic 1830, tiles d433c7e7, state 4e6e2997",
    "peace 2: 1918/1, funds 199823, pop 26960, score 421, traffic 3584, tiles d0851a35, state 2289a4be",
    "peace 3: 1921/1, funds 199925, pop 29520, score 423, traffic 3096, tiles 8fa6dd42, state 97fba665",
    "peace 4: 1924/1, funds 200061, pop 37000, score 466, traffic 5302, tiles 0bf17270, state 264202ec",
    "peace 5: 1927/1, funds 200255, pop 32980, score 436, traffic 3972, tiles 4afa9b03, state 401beda3",
    "peace 6: 1930/1, funds 200540, pop 30580, score 449, traffic 4142, tiles 506598a1, state 69026a13",
    'built: {"coal":1,"nuclear":3,"road":366,"residential":98,"commercial":36,"industrial":56,"rail":153,' +
    '"wire":98,"police":1,"fire":1,"stadium":1,"port":1,"airport":1,"park":20,"bulldozer":2}',
    'messages: Fire station needed; Fire station needs funding; High crime;' +
    ' High pollution; More railways needed; Now a city; Now a town; Police need funding;' +
    ' Police station needed; Roads need funding; Tax too high',
];

// The gifts, in both scenarios. Recorded again on 2027-01-01, when their requirements were brought in line with the version
// for consoles. There are 342 tiles of road from the start. Nothing else comes: see docs/gifts-implementation.md
const EXPECTED_GIFTS: string[] = ["1900/1 leisure", "1900/2 leisure", "1900/3 leisure", "1900/6 mayor-house", "1903/1 zoo", "1903/2 expo"];

describe("the simulation", () => {

    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it("should generate the recorded maps", () => {
        const {MapGenerator} = loadModules();
        const maps: {[seed: number]: string} = {};
        for (let seed = 1; seed <= 12; seed++) {
            seedRandom(seed);
            maps[seed] = hashTiles(MapGenerator(120, 100));
        }

        expect(maps).toEqual(EXPECTED_MAPS);
    });

    it("should play the scenario to the recorded result", () => {
        expect(playScenario(true)).toEqual(EXPECTED_SCENARIO);
    });

    it("should give the same result when the scenario is played again", () => {
        expect(playScenario(true)).toEqual(EXPECTED_SCENARIO);
    });

    it("should not be affected by being given buildings that aren't built", () => {
        const gifts: string[] = [];
        expect(playScenario(true, gifts)).toEqual(EXPECTED_SCENARIO);
        expect(gifts).toEqual(EXPECTED_GIFTS);
    });

    it("should play the scenario without disasters to the recorded result", () => {
        const results = playScenario(false);

        expect(results.slice(results.findIndex((line) => line.startsWith("loaded copy"))))
            .toEqual(EXPECTED_WITHOUT_DISASTERS);

        const gifts: string[] = [];
        expect(playScenario(false, gifts)).toEqual(results);
        expect(gifts).toEqual(EXPECTED_GIFTS);
    });
});
