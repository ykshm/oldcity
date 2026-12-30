/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { findGiftByTile, getGift, getGiftCentre, Gift, GiftId, GIFTS } from "../src/giftTable";
import { findGiftsOnMap, Gifts } from "../src/gifts";
import * as F from "../src/tileFlags";
import * as T from "../src/tileValues";
import { describeEffects } from "../src/ui/giftSheet";
import { strings } from "../src/ui/strings";

// The simulation is untyped Javascript, hence the "any"
const { BaseTool } = require("../src/baseTool.js");
const { BlockMapUtils } = require("../src/blockMapUtils.js");
const { GameMap } = require("../src/gameMap.js");
const { GameTools } = require("../src/gameTools.js");
const { MapGenerator } = require("../src/mapGenerator.js");
const { MiscTiles } = require("../src/miscTiles.js");
const { Simulation } = require("../src/simulation.js");
const { SpriteUtils } = require("../src/spriteUtils.js");
const { ZoneUtils } = require("../src/zoneUtils.js");
const Messages = require("../src/messages");
const drawn = require("../scripts/art/gifts.json");

const X = 41; // With this place in the middle, a building lies within one of the 4 by 4 blocks that measure the terrain
const Y = 41;

const giftOf = (id: GiftId) => getGift(id) as Gift;

const makeMap = () => {
    const map = new GameMap(120, 100);
    for (let x = 0; x < 120; x++) {
        for (let y = 0; y < 100; y++) {
            map.setTile(x, y, T.DIRT, 0);
        }
    }
    return map;
};

const simulate = (map: any, saved: any = null) =>
    new Simulation(map, Simulation.LEVEL_MED, Simulation.SPEED_MED, saved);

const place = (map: any, id: GiftId, x: number = X, y: number = Y) => map.putZone(x, y, getGiftCentre(giftOf(id)), 3);

const setPower = (simulation: any, x: number, y: number, isOn: boolean) =>
    simulation._powerManager.powerGridMap.worldSet(x, y, isOn ? 1 : 0);

const scan = (simulation: any) => {
    simulation._clearCensus();
    simulation._mapScanner.mapScan(0, 120, simulation._constructSimData());
    simulation.gifts.endScan(simulation._census);
};

// A month is 4 rounds of 16 steps
const run = (simulation: any, months: number) => {
    for (let i = 0; i < months * 64; i++) {
        simulation._simulate(simulation._constructSimData());
    }
};

const censusOf = (counts: any) => ({airportPop: 0, comPop: 0, fireStationPop: 0, indPop: 0, policeStationPop: 0, resPop: 0,
                                    roadTotal: 0, seaportPop: 0, stadiumPop: 0, ...counts});
const people = (population: number) => ({resPop: population / 20});

describe("the table of gifts", () => {
    it("should agree with the one that the scripts for the pictures use", () => {
        expect(drawn.gifts.map(({id, firstTile}: any) => ({id, firstTile})))
            .toEqual(GIFTS.map(({id, firstTile}) => ({id, firstTile})));
        expect(drawn.columns).toBe(3);
        expect(drawn.gifts.map(({name}: any) => name)).toEqual(GIFTS.map(({id}) => strings.gifts.names[id]));
    });

    it("should be described with its own numbers", () => {
        const describe = (id: GiftId) => {
            const gift = giftOf(id);
            return gift.requirements.map(({isMore = false, measure, needed}) =>
                strings.gifts.requirement(measure, needed, isMore, 1234)).concat(describeEffects(gift));
        };
        expect(describe("mayor-house")).toEqual(["人口 1,234 / 2,000超", "地価が上がる(大)"]);
        expect(describe("zoo")).toEqual(["スタジアム 1,234 / 1", "人口 1,234 / 5,000", "地価が上がる(中)",
                                         "収入 年 $100"]);
        expect(describe("police-hq")).toEqual(["警察署 1,234 / 3", "防犯(警察署の1.5倍)"]);
        expect(describe("fire-hq")).toEqual(["消防署 1,234 / 3", "防火(消防署の1.5倍)"]);
        expect(describe("monument")).toEqual(["人口 1,234 / 50,000超", "地価が上がる(特大)", "得点 +30"]);
        expect(describe("clock-tower")[0]).toBe("1950年になる(今は1234年)");
    });

    it("should give each tile to one building only, none of them in use otherwise", () => {
        const tiles = GIFTS.map(({firstTile}) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => firstTile + i))
            .reduce((all, some) => all.concat(some), []);
        expect(new Set(tiles).size).toBe(81);
        expect(Math.max(...tiles)).toBeLessThan(T.TILE_COUNT);

        const named = Object.keys(T).map((name) => (T as any)[name]);
        expect(tiles.filter((tile) => named.indexOf(tile) !== -1)).toEqual([]);

        const {AnimationManager} = require("../src/animationManager.js");
        const next: number[] = new AnimationManager(makeMap())._data;
        expect(next.filter((tile, i) => tile !== i && (findGiftByTile(i) !== null || findGiftByTile(tile) !== null)))
            .toEqual([]);
    });

    it("should have tiles that no new map contains", () => {
        const map = MapGenerator(120, 100);
        for (let x = 0; x < 120; x++) {
            for (let y = 0; y < 100; y++) {
                expect(findGiftByTile(map.getTileValue(x, y))).toBeNull();
            }
        }
    });
});

describe("earning gifts", () => {
    const makeGifts = () => {
        const gifts = new Gifts();
        gifts.enabled = true;
        return gifts;
    };

    // For each building: what is just not enough, and what is
    const cases: Array<[GiftId, any, number, any, number]> = [
        ["mayor-house", people(2000), 1900, people(2020), 1900],
        ["library", people(4980), 1900, people(5000), 1900],
        ["zoo", {...people(4980), stadiumPop: 1}, 1900, {...people(5000), stadiumPop: 1}, 1900],
        ["zoo", people(8000), 1900, {...people(8000), stadiumPop: 1}, 1900],
        ["police-hq", {policeStationPop: 2}, 1900, {policeStationPop: 3}, 1900],
        ["fire-hq", {fireStationPop: 2}, 1900, {fireStationPop: 3}, 1900],
        ["amusement-park", {...people(10000), roadTotal: 300}, 1900, {...people(10020), roadTotal: 300}, 1900],
        ["amusement-park", {...people(10020), roadTotal: 299}, 1900, {...people(10020), roadTotal: 300}, 1900],
        ["expo", {...people(10000), airportPop: 1, seaportPop: 1}, 1900,
                 {...people(10020), airportPop: 1, seaportPop: 1}, 1900],
        ["expo", {...people(10020), airportPop: 1}, 1900, {...people(10020), airportPop: 1, seaportPop: 1}, 1900],
        ["expo", {...people(10020), seaportPop: 1}, 1900, {...people(10020), airportPop: 1, seaportPop: 1}, 1900],
        ["monument", people(50000), 1900, people(50020), 1900],
        ["clock-tower", {}, 1949, {}, 1950],
    ];

    it.each(cases)("should give the %s only when its requirements are met", (id, before, yearBefore, after, year) => {
        const all = (counts: any, inYear: number) => {
            const gifts = makeGifts();
            gifts.endScan(censusOf(counts));
            const given: Array<GiftId | null> = [];
            for (let i = 0; i < 10; i++) {
                given.push(gifts.judge(inYear));
            }
            return given;
        };
        expect(all(before, yearBefore)).not.toContain(id);
        expect(all(after, year)).toContain(id);
    });

    it("should count shops and industry as the figure on the screen does", () => {
        const simulation = simulate(makeMap());
        const census = censusOf({comPop: 3, indPop: 4, resPop: 10});
        simulation.gifts.endScan(census);
        const {current} = simulation.gifts.getProgress(giftOf("library"), 1900)[0];
        expect(current).toBe(simulation.evaluation.getPopulation(census));
    });

    it("should give one a month, those that were earned first before the others", () => {
        const gifts = makeGifts();
        gifts.endScan(censusOf({fireStationPop: 3, policeStationPop: 3}));
        expect(gifts.judge(1900)).toBe("police-hq");
        // Higher in the table, but later. The stations are gone by now, which doesn't matter
        gifts.endScan(censusOf(people(2500)));
        expect(gifts.judge(1900)).toBe("fire-hq");
        expect(gifts.judge(1900)).toBe("mayor-house");
        expect(gifts.judge(1900)).toBeNull();
    });

    it("should not take them back, nor give them twice", () => {
        const gifts = makeGifts();
        gifts.endScan(censusOf(people(2500)));
        expect(gifts.judge(1900)).toBe("mayor-house");
        gifts.endScan(censusOf(people(100)));
        expect(gifts.judge(1900)).toBeNull();
        expect(gifts.isEarned("mayor-house")).toBe(true);
        gifts.endScan(censusOf(people(2500)));
        expect(gifts.judge(1900)).toBeNull();
    });

    it("should give nothing unless enabled", () => {
        const gifts = new Gifts();
        gifts.endScan(censusOf({...people(100000), policeStationPop: 9}));
        expect(gifts.judge(1999)).toBeNull();
        expect(GIFTS.some(({id}) => gifts.isEarned(id))).toBe(false);
        gifts.enabled = true;
        expect(gifts.judge(1999)).toBe("mayor-house");
    });

    it("should happen in a city, once a month, and be announced", () => {
        const map = makeMap();
        const simulation = simulate(map);
        [10, 14, 18].forEach((x) => {
            map.putZone(x, 10, T.POLICESTATION, 3);
            map.putZone(x, 20, T.FIRESTATION, 3);
        });
        const news: any[] = [];
        const other: any[] = [];
        simulation.addEventListener(Messages.GIFT_EARNED, (id: any) => news.push([simulation.getDate().month, id]));
        simulation.addEventListener(Messages.FRONT_END_MESSAGE, (message: any) => other.push(message));
        run(simulation, 2);
        expect(news).toEqual([]);

        simulation.gifts.enabled = true;
        run(simulation, 1);
        expect(news.map(([, id]) => id)).toEqual(["police-hq"]);
        run(simulation, 3);
        expect(news.map(([, id]) => id)).toEqual(["police-hq", "fire-hq"]);
        expect(news[1][0]).toBe(news[0][0] + 1);
        expect(JSON.stringify(other)).not.toContain("hq");
    });
});

describe("the buildings", () => {
    beforeEach(() => BaseTool.setAutoBulldoze(true));
    afterEach(() => jest.restoreAllMocks());

    it.each(GIFTS.map(({id}) => id))("should be built like a police station: %s", (id) => {
        const map = makeMap();
        const budget = {spend: jest.fn(), totalFunds: 0};
        const tools = GameTools(map);
        tools[id].doTool(X, Y);
        expect(tools[id].modifyIfEnoughFunding(budget)).toBe(true);
        expect(budget.spend).toHaveBeenCalledWith(0);
        tools.police.doTool(X + 10, Y);
        tools.police.modifyIfEnoughFunding({spend: () => undefined, totalFunds: 500});

        for (let i = 0; i < 9; i++) {
            const [x, y] = [X - 1 + i % 3, Y - 1 + Math.floor(i / 3)];
            const value = map.getTile(x, y).getRawValue();
            expect(value & F.BIT_MASK).toBe(giftOf(id).firstTile + i);
            expect(value & ~F.BIT_MASK).toBe(map.getTile(x + 10, y).getRawValue() & ~F.BIT_MASK);
        }
        expect(findGiftsOnMap(map)).toEqual([{id, isPowered: false, x: X, y: Y}]);

        // Pulling it down
        expect(ZoneUtils.checkZoneSize(getGiftCentre(giftOf(id)))).toBe(3);
        tools.bulldozer.doTool(X, Y);
        tools.bulldozer.modifyIfEnoughFunding({spend: () => undefined, totalFunds: 500});
        for (let i = 0; i < 9; i++) {
            const value = map.getTileValue(X - 1 + i % 3, Y - 1 + Math.floor(i / 3));
            expect(value >= T.TINYEXP && value <= T.LASTTINYEXP).toBe(true);
        }
        expect(findGiftsOnMap(map)).toEqual([]);
    });

    it("should pay for clearing the ground only", () => {
        const map = makeMap();
        map.setTile(X, Y, 37, F.BULLBIT | F.BURNBIT);
        map.setTile(X + 1, Y, 37, F.BULLBIT | F.BURNBIT);
        const {library} = GameTools(map);
        const spend = jest.fn();
        library.doTool(X, Y);
        expect(library.modifyIfEnoughFunding({spend, totalFunds: 2})).toBe(true);
        expect(spend).toHaveBeenCalledWith(2);
    });

    it.each(GIFTS.map(({id}) => id))("should be destroyed like a police station: %s", (id) => {
        const outcomes = [T.POLICESTATION, getGiftCentre(giftOf(id))].map((centre) => {
            const map = makeMap();
            const simulation = simulate(map);
            for (let x = X - 3; x <= X + 3; x++) {
                for (let y = Y - 3; y <= Y + 3; y++) {
                    map.setTile(x, y, T.ROADS, F.BULLBIT | F.BURNBIT);
                }
            }
            map.putZone(X, Y, centre, 3);
            const explosions = jest.spyOn(simulation.spriteManager, "makeExplosionAt").mockImplementation(() => undefined);

            // Fire to the left of the middle
            jest.spyOn(Math, "random").mockReturnValue(0);
            map.setTile(X - 1, Y, T.FIRE, F.ANIMBIT);
            const actions: any[] = [];
            MiscTiles.registerHandlers({addAction: (_: any, action: any) => actions.push(action)});
            actions[0](map, X - 1, Y, simulation._constructSimData());
            const burnt = map.getTileValue(X, Y);
            // The fourth row and column belong to the neighbours
            const marked = [[X + 1, Y + 1], [X + 1, Y]].map(([x, y]) => map.getTile(x, y).isBulldozable());
            const byFire = explosions.mock.calls.length;

            // A monster steps on a corner, and on the middle of another one
            SpriteUtils.destroyMapTile(simulation.spriteManager, map, simulation.blockMaps, (X + 1) * 16, (Y + 1) * 16);
            map.putZone(X + 10, Y, centre, 3);
            SpriteUtils.destroyMapTile(simulation.spriteManager, map, simulation.blockMaps, (X + 10) * 16, Y * 16);
            return [burnt, marked, byFire, map.getTileValue(X + 1, Y + 1), map.getTileValue(X + 10, Y),
                    explosions.mock.calls.length];
        });
        expect(outcomes[1]).toEqual(outcomes[0]);
        expect(outcomes[0][2]).toBe(1);
    });

    it("should leave the neighbours of a burning one alone", () => {
        const map = makeMap();
        const simulation = simulate(map);
        place(map, "library");
        map.setTile(X + 2, Y, T.ROADS, F.BURNBIT);
        ZoneUtils.fireZone(map, X, Y, simulation.blockMaps);
        expect(map.getTile(X + 1, Y).isBulldozable()).toBe(true);
        expect(map.getTile(X + 2, Y).isBulldozable()).toBe(false);
    });

    it("should not count as homes, shops or industry", () => {
        const map = makeMap();
        const simulation = simulate(map);
        GIFTS.forEach(({id}, i) => place(map, id, 10 + 4 * i, 10));
        scan(simulation);
        const {comPop, comZonePop, indPop, indZonePop, resPop, resZonePop, unpoweredZoneCount} = simulation._census;
        expect([comPop, comZonePop, indPop, indZonePop, resPop, resZonePop]).toEqual([0, 0, 0, 0, 0, 0]);
        expect(unpoweredZoneCount).toBe(9);
        BlockMapUtils.populationDensityScan(map, simulation.blockMaps);
        expect(simulation.blockMaps.populationDensityMap.data.every((n: number) => n === 0)).toBe(true);
        BlockMapUtils.pollutionTerrainLandValueScan(map, simulation._census, simulation.blockMaps);
        expect(simulation._census.pollutionAverage).toBe(0);
    });
});

describe("what the buildings do", () => {
    const landValueWith = (centre: number, isPowered: boolean) => {
        const map = makeMap();
        const simulation = simulate(map);
        // Far from the centre of the city, or land would have the highest value anyway
        map.cityCentreX = map.cityCentreY = 0;
        map.putZone(X, Y, centre, 3);
        if (isPowered) {
            map.addTileFlags(X, Y, F.POWERBIT);
        }
        map.setTile(X + 2, Y, T.ROADS, F.BURNBIT); // In the same block
        map.setTile(X + 4, Y, T.ROADS, F.BURNBIT); // In the next
        const random = jest.spyOn(Math, "random");
        // The terrain takes effect the second time
        for (let i = 0; i < 2; i++) {
            BlockMapUtils.pollutionTerrainLandValueScan(map, simulation._census, simulation.blockMaps);
        }
        expect(random).not.toHaveBeenCalled();
        random.mockRestore();
        const {landValueMap} = simulation.blockMaps;
        return [landValueMap.worldGet(X + 2, Y), landValueMap.worldGet(X + 4, Y)];
    };

    it.each(GIFTS.map((gift): [GiftId, Gift] => [gift.id, gift]))("should be right for the value of land: %s", (_, gift) => {
        const [near, next] = landValueWith(T.POLICESTATION, false);
        const strength = gift.effects.landValue || 0;
        expect({mayor: 25, library: 15, zoo: 15, police: 0, fire: 0, amusement: 0, expo: 25, monument: 40, clock: 15})
            .toHaveProperty(gift.id.split("-")[0], strength);
        for (const isPowered of [false, true]) {
            expect(landValueWith(getGiftCentre(gift), isPowered))
                .toEqual([near + Math.floor(9 * strength / 2), next + Math.floor(Math.floor(9 * strength / 4) / 2)]);
        }
    });

    it.each([["police-hq", "policeStationMap", T.POLICESTATION], ["fire-hq", "fireStationMap", T.FIRESTATION]] as
            Array<[GiftId, string, number]>)("should protect one and a half times as well as a station: %s", (id, blockMap, station) => {
        const measure = (centre: number, isPowered: boolean, hasRoad: boolean) => {
            const map = makeMap();
            const simulation = simulate(map);
            map.putZone(X, Y, centre, 3);
            setPower(simulation, X, Y, isPowered);
            if (hasRoad) {
                map.setTile(X - 1, Y - 2, T.ROADS, F.BURNBIT);
            }
            scan(simulation);
            const {budget, _census: census} = simulation;
            census.totalPop = 1;
            budget.collectTax(0, census, simulation.gifts.income);
            return {cost: budget.policeMaintenanceBudget + budget.fireMaintenanceBudget,
                    count: census.policeStationPop + census.fireStationPop,
                    cover: simulation.blockMaps[blockMap].worldGet(X, Y)};
        };
        const centre = getGiftCentre(giftOf(id));
        expect(measure(station, true, true)).toEqual({cost: 100, count: 1, cover: 1000});
        expect(measure(centre, true, true)).toEqual({cost: 0, count: 0, cover: 1500});
        expect(measure(centre, false, true).cover).toBe(750);
        expect(measure(centre, true, false).cover).toBe(750);
        expect(measure(centre, false, false).cover).toBe(375);
    });

    it("should lower crime, and put out fires", () => {
        const measure = (ids: GiftId[]) => {
            const map = makeMap();
            const simulation = simulate(map);
            ids.forEach((id, i) => {
                place(map, id, X + 4 * i, Y);
                setPower(simulation, X + 4 * i, Y, true);
            });
            scan(simulation);
            const {blockMaps, _census} = simulation;
            blockMaps.landValueMap.worldSet(X, Y + 4, 10);
            BlockMapUtils.crimeScan(_census, blockMaps);
            BlockMapUtils.fireAnalysis(blockMaps);
            return [blockMaps.crimeRateMap.worldGet(X, Y + 4), blockMaps.fireStationEffectMap.worldGet(X, Y + 4)];
        };
        const [crime, cover] = measure([]);
        const [crimeAfter, coverAfter] = measure(["police-hq", "fire-hq"]);
        expect(crimeAfter).toBeLessThan(crime);
        expect(cover).toBe(0);
        expect(coverAfter).toBeGreaterThan(100);
    });

    const withGifts = (ids: GiftId[], isPowered: boolean) => {
        const map = makeMap();
        const simulation = simulate(map);
        ids.forEach((id, i) => {
            place(map, id, 10 + 4 * i, 10);
            setPower(simulation, 10 + 4 * i, 10, isPowered);
        });
        scan(simulation);
        return simulation;
    };

    it.each([["library", 20], ["expo", 30], ["monument", 30], ["zoo", 0], ["mayor-house", 0]] as Array<[GiftId, number]>)(
            "should add to the score, if it has power: %s", (id, score) => {
        const evaluate = (isPowered: boolean, isThere: boolean) => {
            const simulation = withGifts([id], isPowered);
            // As if everybody was content, except for some things. How many places have power counts too
            const census = {...simulation._census, crimeAverage: 90, landValueAverage: 100, poweredZoneCount: 1, totalPop: 9,
                            unpoweredZoneCount: 0};
            const data = {...simulation._constructSimData(), census};
            simulation.evaluation.cityScore = 0;
            simulation.evaluation.doProblems(census, simulation.budget, simulation.blockMaps);
            simulation.evaluation.getScore(isThere ? data : {...data, gifts: undefined});
            return simulation.evaluation.cityScore;
        };
        // The new score is the average of this year's and last year's
        expect(evaluate(true, true) - evaluate(true, false)).toBe(score / 2);
        expect(evaluate(false, true) - evaluate(false, false)).toBe(0);
    });

    it("should bring in money each year, if it has power and there are residents", () => {
        const collect = (ids: GiftId[], isPowered: boolean, totalPop: number) => {
            const simulation = withGifts(ids, isPowered);
            const {budget} = simulation;
            const census = {...simulation._census, landValueAverage: 100, totalPop};
            const before = budget.totalFunds;
            budget.collectTax(1, census, simulation.gifts.income);
            return budget.totalFunds - before;
        };
        const taxes = collect([], true, 50);
        expect(taxes).toBeGreaterThan(0);
        expect(collect(["zoo"], true, 50)).toBe(taxes + 100);
        expect(collect(["amusement-park"], true, 50)).toBe(taxes + 200);
        expect(collect(["clock-tower"], true, 50)).toBe(taxes + 100);
        expect(collect(["zoo", "amusement-park", "clock-tower"], true, 50)).toBe(taxes + 400);
        expect(collect(["library", "expo"], true, 50)).toBe(taxes);
        expect(collect(["zoo", "amusement-park", "clock-tower"], false, 50)).toBe(taxes);
        expect(collect(["zoo"], true, 0)).toBe(0);
    });

    it("should come and go with the building, whether gifts are enabled or not", () => {
        const simulation = withGifts(["zoo", "expo"], true);
        expect(simulation.gifts.enabled).toBe(false);
        expect([simulation.gifts.income, simulation.gifts.score]).toEqual([100, 30]);
        expect(simulation.gifts.isPowered("zoo")).toBe(true);
        simulation._map.setTile(10, 10, T.RUBBLE, F.BULLBIT);
        scan(simulation);
        expect([simulation.gifts.income, simulation.gifts.score]).toEqual([0, 30]);
        expect(simulation.gifts.isPowered("zoo")).toBeNull();
    });
});

describe("saving gifts", () => {
    const saveOf = (simulation: any) => {
        const data: any = {};
        simulation.save(data);
        return JSON.parse(JSON.stringify(data));
    };

    it("should restore what was given, what is waiting, and what is on the map", () => {
        const map = makeMap();
        const simulation = simulate(map);
        place(map, "zoo", 10, 10);
        setPower(simulation, 10, 10, true);
        scan(simulation);
        simulation.gifts.endScan(censusOf({fireStationPop: 3, policeStationPop: 3, roadTotal: 77}));
        simulation.gifts.enabled = true;
        expect(simulation.gifts.judge(1900)).toBe("police-hq");

        const data = saveOf(simulation);
        const loaded = simulate(new GameMap(120, 100), data);
        // As the game does, see City
        loaded.load(data);
        expect(loaded.gifts.enabled).toBe(false);
        expect(loaded.gifts.isEarned("police-hq")).toBe(true);
        expect(loaded.gifts.isEarned("fire-hq")).toBe(false);
        expect(loaded.gifts.getProgress(giftOf("amusement-park"), 1900)[1].current).toBe(77);
        expect(findGiftsOnMap(loaded._map)).toEqual([{id: "zoo", isPowered: true, x: 10, y: 10}]);
        expect(loaded.gifts.income).toBe(100);
        expect(saveOf(loaded).gifts).toEqual(data.gifts);
        loaded.gifts.enabled = true;
        expect(loaded.gifts.judge(1900)).toBe("fire-hq");
    });

    it("should cope with a record that is missing or damaged", () => {
        const data = saveOf(simulate(makeMap()));
        delete data.gifts;
        expect(simulate(new GameMap(120, 100), data).gifts.isEarned("zoo")).toBe(false);
        data.gifts = {earned: ["zoo", "zoo", "casino"], waiting: ["zoo", "library"]};
        const {gifts} = simulate(new GameMap(120, 100), data);
        const saved: any = {};
        gifts.save(saved);
        expect(saved.gifts).toMatchObject({earned: ["zoo"], waiting: ["library"]});
    });
});
