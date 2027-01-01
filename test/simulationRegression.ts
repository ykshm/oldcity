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
        simulation.addEventListener(Messages.GIFT_EARNED, (id: string) => gifts.push(id));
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

// All but the first two lines were recorded again on 2027-01-01: trains only come to cities twice as large as before, so
// that everything after the first one gets other random numbers. Those from the monster on had changed before that, as
// sprites now move in the order of the original
const EXPECTED_SCENARIO: string[] = [
    "new map: 1900/1, funds 20000, pop 0, score 500, traffic 0, tiles 7c473cd0, state ac1d2b80",
    "zones built: 1900/1, funds 216702, pop 0, score 500, traffic 0, tiles da124024, state 07eadfe2",
    "3 years on: 1903/1, funds 216203, pop 11900, score 489, traffic 772, tiles 9bbffdff, state da5a5c96",
    "services, year 1: 1904/1, funds 196776, pop 18260, score 475, traffic 2716, tiles 228504d3, state a1140aa9",
    "services, year 2: 1905/1, funds 196805, pop 23360, score 473, traffic 4578, tiles 60e2676b, state 9240ca9d",
    "services, year 3: 1906/1, funds 196945, pop 25300, score 459, traffic 4818, tiles 45b71eb0, state 0c227025",
    "services, year 4: 1907/1, funds 197291, pop 32220, score 459, traffic 6158, tiles 1a9a040a, state f2a0b564",
    "services, year 5: 1908/1, funds 197647, pop 32620, score 442, traffic 5754, tiles 421dbd55, state 7467a4bc",
    "services, year 6: 1909/1, funds 197885, pop 27700, score 390, traffic 5284, tiles 82196c6e, state c33edf6e",
    "manual budget: 1912/1, funds 201361, pop 19220, score 246, traffic 676, tiles c16737bf, state 751205aa",
    "loaded copy: 1914/1, funds 201859, pop 23400, score 392, traffic 478, tiles bda5932c, state 55b7e489",
    "monster: 1912/7, funds 201361, pop 19240, score 246, traffic 1212, tiles 91da493a, state 76890cc1",
    "tornado: 1913/1, funds 201608, pop 22240, score 345, traffic 994, tiles 9a33296d, state d3b3acba",
    "fire: 1913/7, funds 201608, pop 24620, score 345, traffic 1620, tiles 37171e26, state 6f804f86",
    "flood: 1914/1, funds 201944, pop 25140, score 370, traffic 1070, tiles c6b651c2, state b68cf8dc",
    "crash: 1914/7, funds 201944, pop 24240, score 370, traffic 684, tiles 26f97298, state 79587cf6",
    "meltdown: 1915/1, funds 202260, pop 26220, score 208, traffic 592, tiles a1348d0d, state 17b79d06",
    "random disasters 1: 1920/1, funds 204280, pop 31460, score 114, traffic 262, tiles 571eea58, state 5dde90ea",
    "random disasters 2: 1925/1, funds 206373, pop 26820, score 262, traffic 378, tiles 673d10f7, state cb3d7aa7",
    "random disasters 3: 1930/1, funds 208253, pop 25600, score 282, traffic 240, tiles 25e7ebb7, state ea84aa96",
    'built: {"coal":1,"nuclear":3,"road":342,"residential":98,"commercial":36,"industrial":56,"rail":144,' +
    '"wire":98,"police":1,"fire":1,"stadium":1,"port":1,"airport":1,"park":20,"bulldozer":2}',
    'messages: Blackouts reported; Fire station needed; Fire station needs funding; Fire!;' +
    ' Flooding reported; High crime; High pollution; Monster sighted; More railways needed; Now a city;' +
    ' Now a town; Nuclear Meltdown; Plane crashed; Police need funding; Police station needed;' +
    ' Roads need funding; Tax too high; Tornado sighted',
];

// The same city without the disasters above, for thirty years
// The checkpoints before these are the same as above. Recorded again on 2027-01-01, for the same reason: fewer trains
const EXPECTED_WITHOUT_DISASTERS: string[] = [
    "loaded copy: 1914/1, funds 201859, pop 23400, score 392, traffic 478, tiles bda5932c, state 55b7e489",
    "peace 1: 1915/1, funds 200131, pop 28600, score 460, traffic 5556, tiles b183f201, state 79c919b5",
    "peace 2: 1918/1, funds 200068, pop 29360, score 470, traffic 5486, tiles dbadde10, state 68d435d9",
    "peace 3: 1921/1, funds 200319, pop 37900, score 483, traffic 5894, tiles 6aabe2fa, state 5102f0f0",
    "peace 4: 1924/1, funds 200306, pop 32820, score 435, traffic 6806, tiles 61266450, state 1ef1eaca",
    "peace 5: 1927/1, funds 200330, pop 29720, score 423, traffic 5834, tiles eeab85ab, state b8acb690",
    "peace 6: 1930/1, funds 200358, pop 30880, score 387, traffic 6356, tiles 5296b82e, state a0af5fab",
    'built: {"coal":1,"nuclear":3,"road":363,"residential":98,"commercial":36,"industrial":56,"rail":157,' +
    '"wire":98,"police":1,"fire":1,"stadium":1,"port":1,"airport":1,"park":20,"bulldozer":2}',
    'messages: Fire station needed; Fire station needs funding; High crime;' +
    ' High pollution; More railways needed; Now a city; Now a town; Police need funding;' +
    ' Police station needed; Roads need funding; Tax too high',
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
        expect(playScenario(true)).toEqual(EXPECTED_SCENARIO);
    });

    it("should give the same result when the scenario is played again", () => {
        expect(playScenario(true)).toEqual(EXPECTED_SCENARIO);
    });

    it("should not be affected by being given buildings that aren't built", () => {
        const gifts: string[] = [];
        expect(playScenario(true, gifts)).toEqual(EXPECTED_SCENARIO);
        expect(gifts).toEqual(["mayor-house", "library", "amusement-park", "zoo", "expo"]);
    });

    it("should play the scenario without disasters to the recorded result", () => {
        const results = playScenario(false);

        expect(results.slice(results.findIndex((line) => line.startsWith("loaded copy"))))
            .toEqual(EXPECTED_WITHOUT_DISASTERS);

        const gifts: string[] = [];
        expect(playScenario(false, gifts)).toEqual(results);
        expect(gifts.length).toBeGreaterThan(3);
    });
});
