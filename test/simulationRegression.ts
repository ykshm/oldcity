/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Guards the rules of the simulation. A fixed scenario is played with a seeded random number generator and a fake
// clock, and the outcome is compared with values recorded before the user interface was reworked. A failure means that
// the simulation no longer behaves as it did: do not update the recorded values unless the rules were meant to change.
// See docs/stage1-foundation.md.

// Event listeners are shared by all instances of a class (see eventEmitter.js), so simulations created from the same
// modules influence each other. Every city in this file therefore gets a fresh copy of the modules. They are untyped
// Javascript, hence the "any"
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

// The history of the city's cash flow. It is always NaN, as simulation.js reads it from the wrong object (see
// beforeEach), and nothing uses it. Left out so that correcting this will not look like a change of rules
const IGNORED = ["moneyHist10", "moneyHist120"];

// The plain values held directly by an object, in a stable order
function plainState(object: any): any[] {
    return Object.keys(object).sort()
        .filter((k) => IGNORED.indexOf(k) === -1)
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

// Recorded on 2026-12-30, before the simulation or its saving and loading were touched
const EXPECTED_MAPS: {[seed: number]: string} = {
    1: "25cc190f",
    2: "ffef83a7",
    3: "55e8fc60",
    4: "07bd228c",
    5: "89c04246",
    6: "ab2a839b",
    7: "d0ddf38d",
    8: "ca93e445",
    9: "da404b24",
    10: "72c1726a",
    11: "235ed10a",
    12: "b2f88f3e",
};

const EXPECTED_SCENARIO: string[] = [
    "new map: 1900/1, funds 20000, pop 0, score 500, tiles a4846690, state 3ff15d4c",
    "zones built: 1900/1, funds 216486, pop 0, score 500, tiles 5c1974ca, state 9598a05f",
    "3 years on: 1903/1, funds 216265, pop 14240, score 334, tiles d4e47eb5, state bcadc567",
    "services, year 1: 1904/1, funds 197002, pop 21120, score 167, tiles e218cabf, state 02b877c1",
    "services, year 2: 1905/1, funds 197165, pop 25680, score 304, tiles 206ebb13, state de9cca38",
    "services, year 3: 1906/1, funds 197548, pop 28300, score 402, tiles 98c306f5, state c40b9d9c",
    "services, year 4: 1907/1, funds 198109, pop 34180, score 494, tiles be2da8b5, state 8fe659ae",
    "services, year 5: 1908/1, funds 198813, pop 40060, score 564, tiles 5b5338b3, state fce64e31",
    "services, year 6: 1909/1, funds 199546, pop 38600, score 282, tiles ec6c4870, state 2ff80822",
    "manual budget: 1912/1, funds 204946, pop 27680, score 36, tiles 8459e0f6, state df558801",
    "loaded copy: 1914/1, funds 206290, pop 41320, score 478, tiles 68a01c5b, state 31a7084d",
    "monster: 1912/7, funds 204946, pop 29440, score 36, tiles 8ddc6012, state 85f4e5af",
    "tornado: 1913/1, funds 205516, pop 33440, score 265, tiles 3e95e2bb, state dd48141c",
    "fire: 1913/7, funds 205516, pop 37800, score 265, tiles 6986b80f, state 6d337d32",
    "flood: 1914/1, funds 206289, pop 41380, score 458, tiles 2352d0b8, state 97c9549e",
    "crash: 1914/7, funds 206289, pop 44720, score 458, tiles 2c500c5a, state eb54dad1",
    "meltdown: 1915/1, funds 207020, pop 45940, score 229, tiles 3b0d335d, state f41d413e",
    "random disasters 1: 1920/1, funds 211423, pop 56060, score 562, tiles 424ff62c, state 9a6d5cd6",
    "random disasters 2: 1925/1, funds 216865, pop 60620, score 584, tiles f8b29bee, state 84bb3312",
    "random disasters 3: 1930/1, funds 222264, pop 57920, score 388, tiles 4ada581c, state 7f7604a0",
    'built: {"coal":1,"nuclear":3,"road":342,"residential":101,"commercial":37,"industrial":61,' +
    '"rail":144,"wire":98,"police":1,"fire":1,"stadium":1,"port":1,"airport":1,"park":13,' +
    '"bulldozer":2}',
    'messages: Fire station needed; Fire!; Flooding reported; High pollution; Monster sighted;' +
    ' More railways needed; More roads needed; Now a capital; Now a city; Now a town;' +
    ' Nuclear Meltdown; Plane crashed; Police station needed; Roads need funding; Tax too high;' +
    ' Tornado sighted',
];

describe("the simulation", () => {

    beforeEach(() => {
        jest.useFakeTimers();

        // Simulation._simulate passes an undeclared variable called "budget" to the census. In the browser that is
        // window.budget: the element in index.html with the id "budget". The simulation throws without it
        (globalThis as any).budget = {};
    });

    afterEach(() => {
        delete (globalThis as any).budget;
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
