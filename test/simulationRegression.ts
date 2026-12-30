/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Guards the rules of the simulation. A fixed scenario is played with a seeded random number generator and a fake
// clock, and the outcome is compared with recorded values. A failure means that the simulation no longer behaves as it
// did: do not update the recorded values unless the rules were meant to change. See docs/stage1-foundation.md, and
// docs/simulation-fixes.md for the one time they were updated.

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

function playScenario(): string[] {
    const {BaseTool, GameTools, MapGenerator, Messages, Simulation} = loadModules();
    const results: string[] = [];
    seedRandom(1989);
    jest.setSystemTime(new Date(2000, 0, 1));
    BaseTool.setAutoBulldoze(true);

    const map = MapGenerator(120, 100);
    const simulation = new Simulation(map, Simulation.LEVEL_EASY, Simulation.SPEED_MED, null);
    const messages = recordMessages(simulation, Messages);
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
        for (let x = 0; x < 3 * COLUMNS; x++) {
            build(row % 3 === 2 ? "rail" : "road", ORIGIN_X + x, top + 3);
        }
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
    const loadedMessages = recordMessages(loaded, fresh.Messages);
    run(loaded, 2 * TICKS_PER_YEAR);
    results.push(`loaded copy: ${summarise(loaded, loadedMessages)}`);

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

    results.push(`built: ${JSON.stringify(built)}`);
    results.push(`messages: ${messages.filter((m, i) => messages.indexOf(m) === i).sort().join("; ")}`);
    return results;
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

const EXPECTED_SCENARIO: string[] = [
    "new map: 1900/1, funds 20000, pop 0, score 500, traffic 0, tiles 7c473cd0, state ac1d2b80",
    "zones built: 1900/1, funds 216702, pop 0, score 500, traffic 0, tiles da124024, state 07eadfe2",
    "3 years on: 1903/1, funds 215918, pop 10340, score 283, traffic 872, tiles 8463c213, state 435405d4",
    "services, year 1: 1904/1, funds 196319, pop 15980, score 416, traffic 2284, tiles d4871b42, state 65cac2be",
    "services, year 2: 1905/1, funds 196199, pop 17140, score 208, traffic 3810, tiles 1e78e9e9, state 0947bbbb",
    "services, year 3: 1906/1, funds 196338, pop 25640, score 346, traffic 3708, tiles f09266a5, state 9610e974",
    "services, year 4: 1907/1, funds 196606, pop 31900, score 404, traffic 5168, tiles 9651eb6d, state 5d38459c",
    "services, year 5: 1908/1, funds 196857, pop 30140, score 202, traffic 5450, tiles f18b475a, state fdeb0db2",
    "services, year 6: 1909/1, funds 197069, pop 28380, score 287, traffic 5482, tiles 798331a4, state 0506df96",
    "manual budget: 1912/1, funds 201225, pop 25980, score 77, traffic 4318, tiles eff415bd, state 499bfe06",
    "loaded copy: 1914/1, funds 202180, pop 36360, score 344, traffic 2442, tiles cf7eef34, state 468cdd45",
    "monster: 1912/7, funds 201225, pop 28360, score 77, traffic 1262, tiles dd0b6f08, state cdc89b7d",
    "tornado: 1913/1, funds 201680, pop 30540, score 159, traffic 1332, tiles 58ed2817, state 8f3d3ada",
    "fire: 1913/7, funds 201680, pop 32520, score 159, traffic 1672, tiles 66398d56, state b39661b3",
    "flood: 1914/1, funds 202249, pop 35380, score 251, traffic 1398, tiles 1a39abe7, state 956175d9",
    "crash: 1914/7, funds 202249, pop 38240, score 251, traffic 1290, tiles 90e96705, state 0f09ca82",
    "meltdown: 1915/1, funds 202770, pop 39640, score 156, traffic 1190, tiles 3f4f8882, state 8d7e7b25",
    "random disasters 1: 1920/1, funds 205816, pop 44540, score 212, traffic 306, tiles f75a8ab6, state 712a1159",
    "random disasters 2: 1925/1, funds 209861, pop 47520, score 40, traffic 348, tiles f5438ced, state 8a6db568",
    "random disasters 3: 1930/1, funds 214276, pop 46580, score 84, traffic 376, tiles cad6bf35, state 3895c407",
    'built: {"coal":1,"nuclear":3,"road":342,"residential":98,"commercial":36,"industrial":56,"rail":144,' +
    '"wire":98,"police":1,"fire":1,"stadium":1,"port":1,"airport":1,"park":20,"bulldozer":2}',
    'messages: Blackouts reported; Fire station needed; Fire station needs funding; Fire!;' +
    ' Flooding reported; High crime; High pollution; Monster sighted; More railways needed;' +
    ' More roads needed; Now a city; Now a town; Nuclear Meltdown; Plane crashed; Police need funding;' +
    ' Police station needed; Roads need funding; Tax too high; Tornado sighted; Train crashed',
];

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
        expect(playScenario()).toEqual(EXPECTED_SCENARIO);
    });

    it("should give the same result when the scenario is played again", () => {
        expect(playScenario()).toEqual(EXPECTED_SCENARIO);
    });
});
