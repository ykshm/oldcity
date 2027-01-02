/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { findGiftByTile, getGift, getGiftBuilding, getGiftCentre, getStages, Gift, GIFT_BUILDINGS, GiftBuilding, GiftBuildingId, GiftId,
         GIFTS, PresentId } from "../src/giftTable";
import { countFreeLand, countOnMap, findGiftsOnMap, Gifts } from "../src/gifts";
import * as F from "../src/tileFlags";
import * as T from "../src/tileValues";
import { Construction } from "../src/ui/construction";
import { describeEffects, describeLack, describeRequirements, describeState } from "../src/ui/giftSheet";
import { GiftCondition, inspect } from "../src/ui/inspection";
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
const buildingOf = (id: GiftBuildingId) => getGiftBuilding(id) as GiftBuilding;

const makeMap = () => {
    const map = new GameMap(120, 100);
    for (let x = 0; x < 120; x++) {
        for (let y = 0; y < 100; y++) {
            map.setTile(x, y, T.DIRT, 0);
        }
    }
    return map;
};

// As long as the city has more than the bank asks for, and plenty of land
const EMPTY_MAP = makeMap();

// With as many of them as wanted, next to each other
const mapWith = (count: number, tile: number) => {
    const map = makeMap();
    for (let i = 0; i < count; i++) {
        map.setTile(i % 120, Math.floor(i / 120), tile, F.BULLBIT | F.BURNBIT);
    }
    return map;
};
const judge = (gifts: Gifts, year: number, funds: number = 20000, map: any = EMPTY_MAP) => gifts.judge(year, funds, map);

const simulate = (map: any, saved: any = null) =>
    new Simulation(map, Simulation.LEVEL_MED, Simulation.SPEED_MED, saved);

const place = (map: any, id: GiftBuildingId, x: number = X, y: number = Y) => map.putZone(x, y, getGiftCentre(buildingOf(id)), 3);

const setPower = (simulation: any, x: number, y: number, isOn: boolean) =>
    simulation._powerManager.powerGridMap.worldSet(x, y, isOn ? 1 : 0);

const scan = (simulation: any) => {
    simulation._clearCensus();
    simulation._mapScanner.mapScan(0, 120, simulation._constructSimData());
    simulation.gifts.endScan(simulation._census, simulation._map);
};

// A month is 4 rounds of 16 steps
const run = (simulation: any, months: number) => {
    for (let i = 0; i < months * 64; i++) {
        simulation._simulate(simulation._constructSimData());
    }
};

const censusOf = (counts: any) => ({airportPop: 0, churchPop: 0, comPop: 0, fireStationPop: 0, indPop: 0,
                                    policeStationPop: 0, railTotal: 0, resPop: 0, roadTotal: 0, seaportPop: 0, stadiumPop: 0, ...counts});
const people = (population: number) => ({resPop: population / 20});

describe("the table of gifts", () => {
    it("should agree with the one that the scripts for the pictures use", () => {
        expect(drawn.gifts.map(({id, firstTile}: any) => ({id, firstTile})))
            .toEqual(GIFT_BUILDINGS.map(({id, firstTile}) => ({id, firstTile})));
        expect(drawn.columns).toBe(3);
        expect(drawn.gifts.map(({name}: any) => name)).toEqual(GIFT_BUILDINGS.map(({id}) => strings.gifts.names[id]));
    });

    it("should be described with its own numbers", () => {
        const describe = (id: GiftId) => {
            const gift = giftOf(id);
            return gift.requirements.map((requirement) => strings.gifts.requirement(requirement, 1234))
                .concat(...gift.buildings.map((building) => describeEffects(building, null)));
        };
        expect(describe("mayor-house")).toEqual(["人口 1,234 / 2,000超", "地価が上がる(大)"]);
        expect(describe("library")).toEqual(["学校 1,234 / 3", "地価が上がる(中)", "収入 年 $100(電力が要る)"]);
        expect(describe("zoo")).toEqual(["スタジアム 1,234 / 1", "人口 1,234 / 2,000", "地価が上がる(中)",
                                         "収入 年 $100(電力が要る)"]);
        expect(describe("police-hq")).toEqual(["警察署 1,234 / 6", "防犯(警察署の1.5倍)", "電力か道路が無いと弱くなる"]);
        expect(describe("fire-hq")).toEqual(["消防署 1,234 / 6", "防火(消防署の1.5倍)", "電力か道路が無いと弱くなる"]);
        expect(describe("monument")).toEqual(["人口 1,234 / 50,000超", "地価が上がる(特大)"]);
        expect(describe("expo")).toEqual(["港 1,234 / 1", "空港 1,234 / 1", "人口 1,234 / 10,000", "収入 年 $100(電力が要る)"]);
        expect(describe("leisure")).toEqual(["道路のマス 1,234 / 300", "収入 年 $200(電力が要る)", "収入 年 $300(電力が要る)", "周りの犯罪が増える"]);
        expect(describe("crab-statue")).toEqual(["人口 1,234 / 500,000超", "地価が上がる(特大)"]);
        expect(describe("bank")).toEqual(["人口 1,234 / 10,000", "資金 $1,234 / $2,000未満", "地価が上がる(中)",
                                          "置くと $10,000 を借りる", "借りられるのは1回だけ", "毎年 $500、合計 $10,500 を返す",
                                          "撤去しても、返済は続く"]);
        expect(describeEffects(buildingOf("bank"), 9500)).toEqual(["地価が上がる(中)", "返済の残り $9,500(毎年 $500)"]);
        expect(describeEffects(buildingOf("bank"), 0)).toEqual(["地価が上がる(中)", "返済は終わりました"]);
        expect(describe("large-park")).toEqual(["公園のマス 1,234 / 300", "地価が上がる(大)"]);
        expect(describe("windmill")).toEqual(["開発した区画 1,234 / 150", "地価が上がる(中)", "収入 年 $100(電力が要る)"]);
        expect(describe("station")).toEqual(["線路のマス 1,234 / 500", "収入 年 $100(電力が要る)"]);
        expect(describe("clock-tower")[0]).toBe("1950年になる(今は1234年)");
    });

    it("should tell how many there can be, and what the next one takes", () => {
        const towards = (gift: GiftId, given: number, current: number | null) =>
            describeRequirements(giftOf(gift), given, current === null ? null : [{current}]);
        expect(towards("library", 0, 2)).toEqual(["3つまでもらえる", "1つ目 学校 2 / 3", "2つ目 学校 6", "3つ目 学校 9"]);
        expect(towards("library", 1, 4)).toEqual(["3つまでもらえる", "1つ目 学校 3(済み)", "2つ目 学校 4 / 6", "3つ目 学校 9"]);
        expect(towards("library", 3, 4)).toEqual(["3つまでもらえる", "1つ目 学校 3(済み)", "2つ目 学校 6(済み)",
                                                 "3つ目 学校 9(済み)", "今の数 学校 4"]);
        expect(describeRequirements(giftOf("zoo"), 2, [{current: 3}, {current: 12345}])[3]).toBe("今の数 スタジアム 3、人口 12,345");
        expect(towards("library", 2, null)).toEqual(["3つまでもらえる", "1つ目 学校 3(済み)", "2つ目 学校 6(済み)", "3つ目 学校 9"]);
        expect(towards("police-hq", 1, 7)).toEqual(["3つまでもらえる", "1つ目 警察署 6(済み)", "2つ目 警察署 7 / 12", "3つ目 警察署 18"]);
        expect(describeRequirements(giftOf("zoo"), 1, [{current: 2}, {current: 3000}])).toEqual(
            ["2つまでもらえる", "1つ目 スタジアム 1、人口 2,000(済み)", "2つ目 スタジアム 2 / 3、人口 3,000 / 2,000"]);
        expect([towards("monument", 0, 1), towards("monument", 1, 1)]).toEqual([["人口 1 / 50,000超"], ["人口 50,000超"]]);
        const several = GIFTS.map((gift): [GiftId, number] => [gift.id, getStages(gift).length]).filter(([, count]) => count !== 1);
        expect(several).toEqual([["zoo", 2], ["police-hq", 3], ["fire-hq", 3], ["leisure", 3], ["library", 3], ["large-park", 3], ["windmill", 2],
                                 ["station", 2]]);
    });

    it("should say what each of them does", () => {
        GIFT_BUILDINGS.forEach((building) => {
            const {effects} = building;
            const texts = describeEffects(building, null).join();
            expect(texts).not.toBe("");
            expect(Object.keys(effects).every((effect) => texts.indexOf({crime: "犯罪が増える", fire: "防火", income: "収入 年",
                landValue: "地価", loan: "借りる", police: "防犯"}[effect] as string) !== -1)).toBe(true);
        });
        expect(strings.gifts.landfill.effects.length).toBeGreaterThan(0);
    });

    it("should say what one on the map lacks, wherever it is asked about", () => {
        const look = (id: GiftBuildingId, hasPower: boolean, hasRoad: boolean, change: (map: any) => void = () => undefined) => {
            const map = makeMap();
            const {blockMaps} = simulate(map);
            place(map, id);
            if (hasPower) {
                map.addTileFlags(X, Y, F.POWERBIT);
            }
            if (hasRoad) {
                map.setTile(X - 1, Y - 2, T.ROADS, F.BURNBIT);
            }
            change(map);
            const answers = [[-1, -1], [1, -1], [0, 1], [1, 1]].map(([dx, dy]) => {
                const {condition, gift} = inspect(map, X + dx, Y + dy, blockMaps);
                expect(gift).toBe(id);
                return describeLack(buildingOf(id), condition as GiftCondition).join("/");
            });
            expect(new Set(answers).size).toBe(1);
            return answers[0];
        };
        GIFT_BUILDINGS.forEach(({id}) => expect([id, look(id, true, true)]).toEqual([id, ""]));
        expect([look("zoo", false, true), look("zoo", true, false)]).toEqual(["電力が無く、収入は入らない", ""]);
        expect([look("police-hq", false, true), look("fire-hq", true, false), look("police-hq", false, false)]).toEqual(
            ["電力が無く、効果は半分", "隣に道路が無く、効果は半分", "電力も道路も無く、効果は4分の1"]);
        expect(look("casino", false, false)).toBe("電力が無く、収入は入らない/電力が無く、犯罪も増えない");
        expect(look("casino", true, false)).toBe("隣に道路が無く、犯罪の増加は半分");
        // Nothing but the value of land, which takes neither
        ["mayor-house", "large-park", "monument", "bank"].forEach((id) => expect(look(id as GiftBuildingId, false, false)).toBe(""));
        const breakIt = (map: any) => map.setTile(X, Y, T.RUBBLE, 0);
        expect([look("zoo", true, true, breakIt), look("large-park", true, true, breakIt)]).toEqual(
            ["壊れていて、地価のほかの効果は無い", ""]);
        // Everything else has none of this, schools included
        const other = makeMap();
        other.putZone(X, Y, T.CHURCH, 3);
        expect(inspect(other, X, Y, simulate(other).blockMaps)).toMatchObject({condition: null, gift: null, zone: "school"});
    });

    it("should tell how many there are of each, if the player can choose", () => {
        const state = (given: number, parks: number, casinos: number, hasNoPower: boolean = false) => describeState({
            buildings: [{id: "amusement-park", placed: parks}, {id: "casino", placed: casinos}], given, hasNoPower, id: "leisure",
            placed: parks + casinos, progress: [], state: given > parks + casinos ? "earned" : given > 0 ? "placed" : "locked"});
        expect(strings.gifts.names.leisure).toBe("遊園地かカジノ");
        expect([state(0, 0, 0), state(1, 0, 0), state(3, 1, 1), state(3, 0, 3, true)]).toEqual(
            ["まだ", "もらった数 1 / 置いた数 0(遊園地 0、カジノ 0)", "もらった数 3 / 置いた数 2(遊園地 1、カジノ 1)",
             "もらった数 3 / 置いた数 3(遊園地 0、カジノ 3)(停電あり)"]);
        expect(GIFTS.filter(({buildings}) => buildings.length > 1).map(({id}) => id)).toEqual(["leisure"]);
        expect(describeRequirements(giftOf("leisure"), 1, [{current: 342}])).toEqual(
            ["3つまでもらえる", "1つ目 道路のマス 300(済み)", "2つ目 道路のマス 342 / 400", "3つ目 道路のマス 500"]);
    });

    // The library moved behind the exposition on 2027-01-01, when it began to take three schools
    it("should keep its order, which is the one in which several are handed over", () => {
        expect(GIFTS.map(({id}) => id)).toEqual(["mayor-house", "zoo", "police-hq", "fire-hq", "leisure", "expo",
                                                 "library", "monument", "clock-tower", "crab-statue", "bank", "large-park",
                                                 "windmill", "station"]);
    });

    it("should give each tile to one building only, none of them in use otherwise", () => {
        const tiles = GIFT_BUILDINGS.map(({firstTile}) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => firstTile + i))
            .reduce((all, some) => all.concat(some), []);
        expect(new Set(tiles).size).toBe(135);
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
        ["library", {...people(100000), churchPop: 2}, 1900, {churchPop: 3}, 1900],
        ["zoo", {...people(1980), stadiumPop: 1}, 1900, {...people(2000), stadiumPop: 1}, 1900],
        ["zoo", people(8000), 1900, {...people(8000), stadiumPop: 1}, 1900],
        ["police-hq", {policeStationPop: 5}, 1900, {policeStationPop: 6}, 1900],
        ["fire-hq", {fireStationPop: 5}, 1900, {fireStationPop: 6}, 1900],
        ["leisure", {...people(90000), policeStationPop: 9, roadTotal: 299}, 1900, {roadTotal: 300}, 1900],
        ["expo", {...people(9980), airportPop: 1, seaportPop: 1}, 1900,
                 {...people(10000), airportPop: 1, seaportPop: 1}, 1900],
        ["expo", {...people(10020), airportPop: 1}, 1900, {...people(10020), airportPop: 1, seaportPop: 1}, 1900],
        ["expo", {...people(10020), seaportPop: 1}, 1900, {...people(10020), airportPop: 1, seaportPop: 1}, 1900],
        ["monument", people(50000), 1900, people(50020), 1900],
        ["clock-tower", {}, 1949, {}, 1950],
        ["crab-statue", people(500000), 1900, people(500020), 1900],
    ];

    it.each(cases)("should give the %s only when its requirements are met", (id, before, yearBefore, after, year) => {
        const all = (counts: any, inYear: number) => {
            const gifts = makeGifts();
            gifts.endScan(censusOf(counts), EMPTY_MAP);
            const given: Array<PresentId | null> = [];
            for (let i = 0; i < GIFTS.length + 1; i++) {
                given.push(judge(gifts, inYear));
            }
            return given;
        };
        expect(all(before, yearBefore)).not.toContain(id);
        expect(all(after, year)).toContain(id);
    });

    it("should give the bank to a city of some size that has less than what it asks for", () => {
        const isGiven = (population: number, funds: number) => {
            const gifts = makeGifts();
            gifts.endScan(censusOf(people(population)), EMPTY_MAP);
            const given: Array<PresentId | null> = [];
            for (let i = 0; i < GIFTS.length + 1; i++) {
                given.push(judge(gifts, 1900, funds));
            }
            return given.indexOf("bank") !== -1;
        };
        expect([isGiven(10000, 1999), isGiven(10000, 0)]).toEqual([true, true]);
        expect([isGiven(10000, 2000), isGiven(10000, 2001), isGiven(9980, 1999)]).toEqual([false, false, false]);
        const {current, isMet} = makeGifts().getProgress(giftOf("bank"), 1900, 1500)[1];
        expect([current, isMet]).toEqual([1500, true]);
    });

    it("should count shops and industry as the figure on the screen does", () => {
        const simulation = simulate(makeMap());
        const census = censusOf({comPop: 3, indPop: 4, resPop: 10});
        simulation.gifts.endScan(census, EMPTY_MAP);
        const {current} = simulation.gifts.getProgress(giftOf("mayor-house"), 1900, 0)[0];
        expect(current).toBe(simulation.evaluation.getPopulation(census));
    });

    it("should give one a month, those that were earned first before the others", () => {
        const gifts = makeGifts();
        gifts.endScan(censusOf({fireStationPop: 6, policeStationPop: 6}), EMPTY_MAP);
        expect(judge(gifts, 1900)).toBe("police-hq");
        // Higher in the table, but later. The stations are gone by now, which doesn't matter
        gifts.endScan(censusOf(people(2500)), EMPTY_MAP);
        expect(judge(gifts, 1900)).toBe("fire-hq");
        expect(judge(gifts, 1900)).toBe("mayor-house");
        expect(judge(gifts, 1900)).toBeNull();
    });

    it("should not take them back, nor give them twice", () => {
        const gifts = makeGifts();
        gifts.endScan(censusOf(people(2500)), EMPTY_MAP);
        expect(judge(gifts, 1900)).toBe("mayor-house");
        gifts.endScan(censusOf(people(100)), EMPTY_MAP);
        expect(judge(gifts, 1900)).toBeNull();
        expect(gifts.isEarned("mayor-house")).toBe(true);
        gifts.endScan(censusOf(people(2500)), EMPTY_MAP);
        expect(judge(gifts, 1900)).toBeNull();
    });

    it("should give nothing unless enabled", () => {
        const gifts = new Gifts();
        gifts.endScan(censusOf({...people(100000), policeStationPop: 9}), EMPTY_MAP);
        expect(judge(gifts, 1999)).toBeNull();
        expect(GIFTS.some(({id}) => gifts.isEarned(id))).toBe(false);
        gifts.enabled = true;
        expect(judge(gifts, 1999)).toBe("mayor-house");
    });

    it("should give another library for every three schools, up to three of them, and take none back", () => {
        const gifts = makeGifts();
        const given: Array<[number, PresentId | null, number]> = [];
        for (const churchPop of [2, 3, 5, 0, 5, 6, 6, 8, 9, 2, 12, 50]) {
            gifts.endScan(censusOf({churchPop}), EMPTY_MAP);
            given.push([churchPop, judge(gifts, 1900), gifts.getGiven("library")]);
        }
        expect(given).toEqual([[2, null, 0], [3, "library", 1], [5, null, 1], [0, null, 1], [5, null, 1], [6, "library", 2],
                               [6, null, 2], [8, null, 2], [9, "library", 3], [2, null, 3], [12, null, 3], [50, null, 3]]);
    });

    it.each([["police-hq", "policeStationPop"], ["fire-hq", "fireStationPop"]] as Array<[GiftId, string]>)(
            "should give up to three of them, for 6, 12 and 18 stations: %s", (id, measure) => {
        const gifts = makeGifts();
        const given = [5, 6, 11, 12, 17, 0, 18, 30].map((count) => {
            gifts.endScan(censusOf({[measure]: count}), EMPTY_MAP);
            return [judge(gifts, 1900), gifts.getGiven(id)];
        });
        expect(given).toEqual([[null, 0], [id, 1], [null, 1], [id, 2], [null, 2], [null, 2], [id, 3], [null, 3]]);
    });

    it("should give the right to a park or a casino for 300, 400 and 500 tiles of road", () => {
        const gifts = makeGifts();
        const given = [299, 300, 399, 400, 499, 100, 500, 900].map((roadTotal) => {
            gifts.endScan(censusOf({roadTotal}), EMPTY_MAP);
            return [judge(gifts, 1900), gifts.getGiven("leisure")];
        });
        expect(given).toEqual([[null, 0], ["leisure", 1], [null, 1], ["leisure", 2], [null, 2], [null, 2], ["leisure", 3], [null, 3]]);
    });

    it("should give a large park for 300, 600 and 900 tiles of park", () => {
        const gifts = makeGifts();
        const given = [299, 300, 599, 600, 0, 899, 900, 2000].map((count, i) => {
            gifts.endScan(censusOf({}), mapWith(count, i % 2 === 0 ? T.WOODS2 : T.FOUNTAIN));
            return [judge(gifts, 1900), gifts.getGiven("large-park")];
        });
        expect(given).toEqual([[null, 0], ["large-park", 1], [null, 1], ["large-park", 2], [null, 2], [null, 2], ["large-park", 3],
                               [null, 3]]);
    });

    it("should give a windmill for 150 and 500 zones that are developed", () => {
        const gifts = makeGifts();
        const given = [149, 150, 499, 500, 900].map((count) => {
            const map = makeMap();
            for (let i = 0; i < count; i++) {
                map.putZone(3 * (i % 40) + 1, 3 * Math.floor(i / 40) + 1, [T.RZB, T.CZB, T.IZB][i % 3], 3);
            }
            gifts.endScan(censusOf({}), map);
            return [judge(gifts, 1900), gifts.getGiven("windmill")];
        });
        expect(given).toEqual([[null, 0], ["windmill", 1], [null, 1], ["windmill", 2], [null, 2]]);
    });

    it("should give a station for 500 and 2,000 tiles of railway", () => {
        const gifts = makeGifts();
        const given = [499, 500, 1999, 2000, 5000].map((railTotal) => {
            gifts.endScan(censusOf({railTotal}), EMPTY_MAP);
            return [judge(gifts, 1900), gifts.getGiven("station")];
        });
        expect(given).toEqual([[null, 0], ["station", 1], [null, 1], ["station", 2], [null, 2]]);
    });

    describe("counting what the census leaves out", () => {
        afterEach(() => jest.restoreAllMocks());

        it("should count the tiles that the tool for parks makes, and no others", () => {
            const counted = Array.from({length: T.TILE_COUNT}, (_, tile) => tile).filter((tile) =>
                countOnMap(mapWith(1, tile)).parks === 1);
            expect(counted).toEqual([40, 41, 42, 43, 840]);

            const map = makeMap();
            const tools = GameTools(map);
            for (let i = 0; i < 60; i++) {
                tools.park.doTool(i, 5);
                tools.park.modifyIfEnoughFunding({spend: () => undefined, totalFunds: 500});
            }
            expect(countOnMap(map)).toEqual({parks: 60, zones: 0});
            // Nature makes none
            expect(countOnMap(MapGenerator(120, 100))).toEqual({parks: 0, zones: 0});
        });

        it("should count homes, shops and industry with people in them, but no hospitals and schools", () => {
            const zonesWith = (change: (map: any) => void) => {
                const map = makeMap();
                change(map);
                return countOnMap(map).zones;
            };
            [T.FREEZ, T.COMCLR, T.INDCLR, T.HOSPITAL, T.CHURCH, T.POLICESTATION, T.PORT, T.POWERPLANT].forEach((centre) =>
                expect([centre, zonesWith((map) => map.putZone(X, Y, centre, 3))]).toEqual([centre, 0]));
            [T.RZB, T.RZB + 9 * 15, T.CZB, T.CZB + 9 * 19, T.IZB, T.IZB + 9 * 7].forEach((centre) =>
                expect([centre, zonesWith((map) => map.putZone(X, Y, centre, 3))]).toEqual([centre, 1]));
            // A single house will do
            expect(zonesWith((map) => {
                map.putZone(X, Y, T.FREEZ, 3);
                map.setTile(X + 1, Y, T.LHTHR, F.BULLBIT);
            })).toBe(1);
            // What is left of one without its middle is no zone
            expect(zonesWith((map) => {
                map.putZone(X, Y, T.CZB, 3);
                map.setTile(X, Y, T.RUBBLE, 0);
            })).toBe(0);
        });

        it("should not draw any random numbers, nor leave a trace in the census", () => {
            const map = mapWith(400, T.WOODS2);
            map.putZone(X, Y, T.RZB, 3);
            const simulation = simulate(map);
            const random = jest.spyOn(Math, "random");
            const before = JSON.stringify(simulation._census);
            simulation.gifts.endScan(simulation._census, map);
            expect(random).not.toHaveBeenCalled();
            expect(JSON.stringify(simulation._census)).toBe(before);
            expect(simulation.gifts.getProgress(giftOf("large-park"), 1900, 0)[0].current).toBe(400);
            expect(simulation.gifts.getProgress(giftOf("windmill"), 1900, 0)[0].current).toBe(1);
        });

        it("should happen in a city, along with its railway", () => {
            const map = mapWith(400, T.WOODS2);
            for (let i = 0; i < 510; i++) {
                map.setTile(i % 120, 10 + 2 * Math.floor(i / 120), T.LHRAIL, F.BULLBIT | F.BURNBIT);
            }
            const simulation = simulate(map);
            simulation.gifts.enabled = true;
            const news: any[] = [];
            simulation.addEventListener(Messages.GIFT_EARNED, (id: any) => news.push(id));
            run(simulation, 3);
            expect(news).toEqual(["large-park", "station"]);
            const data = saveOf(simulation);
            expect(data.gifts.counts).toMatchObject({parks: 400, rails: 510, zones: 0});
            // Right at once, even in a game that is from before they were counted
            delete data.gifts.counts.parks;
            const loaded = simulate(new GameMap(120, 100), data);
            loaded.load(data); // As the game does, see City
            expect(loaded.gifts.getProgress(giftOf("large-park"), 1900, 0)[0].current).toBe(400);
        });
    });

    it("should give a second zoo for three stadiums, to a city of some size", () => {
        const gifts = makeGifts();
        const month = (stadiumPop: number, population: number) => {
            // The house comes for more than that
            gifts.endScan(censusOf({...people(population), stadiumPop}), EMPTY_MAP);
            return judge(gifts, 1900);
        };
        expect([month(3, 1980), month(1, 2000), month(2, 2000), month(3, 1980), month(3, 2000), month(9, 2000)])
            .toEqual([null, "zoo", null, null, "zoo", null]);
        expect(gifts.getGiven("zoo")).toBe(2);
    });

    it("should hand them over one a month if the schools are there already", () => {
        const gifts = makeGifts();
        gifts.endScan(censusOf({churchPop: 9}), EMPTY_MAP);
        expect(judge(gifts, 1900)).toBe("library");
        gifts.endScan(censusOf({}), EMPTY_MAP);
        const data: any = {};
        gifts.save(data);
        expect(data.gifts).toMatchObject({earned: ["library"], waiting: ["library", "library"]});
        const loaded = makeGifts();
        loaded.load(data, makeMap(), censusOf({}));
        for (const some of [gifts, loaded]) {
            expect([judge(some, 1900), judge(some, 1900), judge(some, 1900)]).toEqual(["library", "library", null]);
            expect(some.getGiven("library")).toBe(3);
        }
    });

    it("should give the library to a city with three schools on its map, and leave it when they are gone", () => {
        const map = makeMap();
        const simulation = simulate(map);
        simulation.gifts.enabled = true;
        // There are too many of them for a city without residents, so they might go at any time
        jest.spyOn(Math, "random").mockReturnValue(0.99);
        [10, 14].forEach((x) => map.putZone(x, 10, T.CHURCH, 3));
        run(simulation, 2);
        expect(simulation.gifts.getProgress(giftOf("library"), 1900, 0)).toEqual(
            [{current: 2, isMet: false, measure: "schools", needed: 3}]);
        expect(simulation.gifts.isEarned("library")).toBe(false);

        map.putZone(18, 10, T.CHURCH, 3);
        run(simulation, 1);
        expect(simulation.gifts.isEarned("library")).toBe(true);
        map.setTile(18, 10, T.DIRT, 0);
        run(simulation, 2);
        expect(simulation.gifts.isEarned("library")).toBe(true);
    });

    it("should happen in a city, once a month, and be announced", () => {
        const map = makeMap();
        const simulation = simulate(map);
        [10, 14, 18, 22, 26, 30].forEach((x) => {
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

// As when gifts were off until asked for, up to 2027-01-02, and then are on
describe("a city that has grown without gifts", () => {
    const { Storage } = require("../src/storage.js");
    afterEach(() => jest.restoreAllMocks());

    // Each of them as often as there can be one
    const ALL: PresentId[] = GIFTS.reduce((ids, gift) => ids.concat(getStages(gift).map(() => gift.id)), [] as PresentId[])
        .concat("landfill", "landfill", "landfill");

    // They lose people at each scan, as nobody has power. 500,000 of them live here after the first
    const crowd = (simulation: any) => {
        for (let i = 0; i < 640; i++) {
            simulation._map.putZone(i % 40 * 3 + 1, Math.floor(i / 40) * 3 + 1, T.RZB + 15 * 9, 3);
        }
        simulation._cityTime = 48 * 60 + 1; // Early in 1960, one scan before the gifts of the month
    };

    // Has more than enough of everything. The land that is left is a park
    const grow = (hasSchools: boolean = true) => {
        const map = makeMap();
        let [column, row] = [0, 48]; // Below the homes
        const put = (count: number, centre: number, size: number) => {
            for (; count > 0; count--) {
                if (column + size > 120) {
                    [column, row] = [0, row + size];
                }
                map.putZone(column + 1, row + 1, centre, size);
                column += size;
            }
            [column, row] = [0, row + size];
        };
        put(20, T.POLICESTATION, 3);
        put(20, T.FIRESTATION, 3);
        put(14, hasSchools ? T.CHURCH : T.FREEZ, 3);
        put(4, T.STADIUM, 4);
        put(1, T.PORT, 4);
        put(1, T.AIRPORT, 6);
        for (const [tiles, tile] of [[600, T.ROADS], [2100, T.LHRAIL]]) {
            for (let i = 0; i < tiles; i++) {
                map.setTile(i % 120, row + Math.floor(i / 120), tile, F.BULLBIT | F.BURNBIT);
            }
            row += Math.ceil(tiles / 120);
        }
        for (let i = 0; i < 12000; i++) {
            if (map.getTileValue(i % 120, Math.floor(i / 120)) === T.DIRT) {
                map.setTile(i % 120, Math.floor(i / 120), T.WOODS2, F.BULLBIT | F.BURNBIT);
            }
        }
        const simulation = simulate(map);
        simulation.disasterManager.disastersEnabled = false;
        simulation.budget.setFunds(1500);
        crowd(simulation);
        return simulation;
    };

    // As earlier versions of the program stored it
    const write = (saveData: any, version: number): string => {
        if (version === 9) {
            return JSON.stringify(Storage.writeGame(saveData));
        }
        const {gifts, ...old} = saveData;
        const {landfill, loan, ...oldGifts} = gifts;
        return JSON.stringify({...old, ...(version > 5 ? {gifts} : version === 5 ? {gifts: oldGifts} : {}), version});
    };

    const open = (text: string) => {
        const data = Storage.readGame(JSON.parse(text));
        const simulation = simulate(new GameMap(120, 100), data);
        simulation.load(data); // As the game does, see City
        simulation.disasterManager.disastersEnabled = false;
        return simulation;
    };

    it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])("should be given everything one a month when gifts are on, if saved as version %s", (version) => {
        jest.spyOn(Math, "random").mockReturnValue(0.99); // Schools stay
        // Up to version 6, no city had any schools. They come up later
        const hasSchools = version > 6;
        const before = grow(hasSchools);
        run(before, 1);
        crowd(before);
        // Nothing was noted down for later
        expect(saveOf(before).gifts).toMatchObject({earned: [], landfill: {left: 0, stages: 0}, loan: null, waiting: []});

        const city = open(write(saveOf(before), version));
        city.gifts.enabled = true;
        expect(city.getDate().year).toBe(1960);
        for (let x = 1; !hasSchools && x < 42; x += 3) {
            city._map.putZone(x, 55, T.CHURCH, 3);
        }
        const given: PresentId[] = [];
        const months: number[] = [];
        const monthOf = () => city.getDate().year * 12 + city.getDate().month;
        const first = monthOf();
        city.addEventListener(Messages.GIFT_EARNED, (id: PresentId) => {
            given.push(id);
            months.push(monthOf());
        });
        // The others wait, whatever becomes of the city
        run(city, 1);
        expect(given).toEqual(["mayor-house"]);
        expect(saveOf(city).gifts.waiting).toEqual(ALL.slice(1));
        run(city, 32);
        expect(given).toEqual(ALL);
        expect(months).toEqual(ALL.map((_, i) => months[0] + i));
        expect(months[0]).toBe(first);
        expect(saveOf(city).gifts.waiting).toEqual([]);
        // None is built, no money is lent, and no land is filled before the player says so
        expect(findGiftsOnMap(city._map)).toEqual([]);
        expect([city.gifts.debt, city.gifts.income, city.gifts.landfillLeft]).toEqual([null, 0, 9]);
    });

    it("should keep those that wait when it is closed, or when gifts are off for a while", () => {
        jest.spyOn(Math, "random").mockReturnValue(0.99); // Schools stay
        const before = grow();
        before.gifts.enabled = true;
        run(before, 2);
        const city = open(write(saveOf(before), 9));
        const waiting = ALL.slice(2);
        expect(saveOf(city).gifts.waiting).toEqual(waiting);
        run(city, 3); // Off, as far as this copy of the city knows
        expect(saveOf(city).gifts.waiting).toEqual(waiting);
        city.gifts.enabled = true;
        run(city, 1);
        expect(saveOf(city).gifts).toMatchObject({earned: ALL.slice(0, 3), waiting: waiting.slice(1)});
    });

    it.each([1, 4, 8, 9])("should go on as it would without gifts while none is built, if saved as version %s", (version) => {
        const play = (enabled: boolean) => {
            jest.restoreAllMocks();
            let state = 1;
            jest.spyOn(Math, "random").mockImplementation(() => (state = state * 48271 % 2147483647) / 2147483647);
            const before = grow();
            run(before, 1);
            const city = open(write(saveOf(before), version));
            city.gifts.enabled = enabled;
            run(city, 14);
            const {gifts, ...rest} = saveOf(city);
            return {earned: gifts.earned.length, rest};
        };
        const [without, withGifts] = [play(false), play(true)];
        expect([without.earned, withGifts.earned]).toEqual([0, 14]);
        expect(withGifts.rest).toEqual(without.rest);
    });
});

describe("the buildings", () => {
    beforeEach(() => BaseTool.setAutoBulldoze(true));
    afterEach(() => jest.restoreAllMocks());

    it.each(GIFT_BUILDINGS.map(({id}) => id))("should be built like a police station: %s", (id) => {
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
            expect(map.getTileValue(x, y)).toBe(buildingOf(id).firstTile + i);
            expect(map.getTileFlags(x, y)).toBe(map.getTileFlags(x + 10, y));
        }
        expect(findGiftsOnMap(map)).toEqual([{id, isPowered: false, x: X, y: Y}]);

        // Pulling it down
        expect(ZoneUtils.checkZoneSize(getGiftCentre(buildingOf(id)))).toBe(3);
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

    it.each(GIFT_BUILDINGS.map(({id}) => id))("should be destroyed like a police station: %s", (id) => {
        const outcomes = [T.POLICESTATION, getGiftCentre(buildingOf(id))].map((centre) => {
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
        GIFT_BUILDINGS.forEach(({id}, i) => place(map, id, 10 + 4 * i, 10));
        scan(simulation);
        const {comPop, comZonePop, indPop, indZonePop, resPop, resZonePop, unpoweredZoneCount} = simulation._census;
        expect([comPop, comZonePop, indPop, indZonePop, resPop, resZonePop]).toEqual([0, 0, 0, 0, 0, 0]);
        expect(unpoweredZoneCount).toBe(GIFT_BUILDINGS.length);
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

    it.each(GIFT_BUILDINGS.map((gift): [GiftBuildingId, GiftBuilding] => [gift.id, gift]))("should be right for the value of land: %s", (_, gift) => {
        const [near, next] = landValueWith(T.POLICESTATION, false);
        const strength = gift.effects.landValue || 0;
        expect({mayor: 25, library: 15, zoo: 15, police: 0, fire: 0, amusement: 0, expo: 0, monument: 40, clock: 15,
                casino: 0, crab: 40, bank: 15, large: 25, windmill: 15, station: 0})
            .toHaveProperty(gift.id.split("-")[0], strength);
        for (const isPowered of [false, true]) {
            expect(landValueWith(getGiftCentre(gift), isPowered))
                .toEqual([near + Math.floor(9 * strength / 2), next + Math.floor(Math.floor(9 * strength / 4) / 2)]);
        }
    });

    it.each([["police-hq", "policeStationMap", T.POLICESTATION], ["fire-hq", "fireStationMap", T.FIRESTATION]] as
            Array<[GiftBuildingId, string, number]>)("should protect one and a half times as well as a station: %s", (id, blockMap, station) => {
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
        const centre = getGiftCentre(buildingOf(id));
        expect(measure(station, true, true)).toEqual({cost: 100, count: 1, cover: 1000});
        expect(measure(centre, true, true)).toEqual({cost: 0, count: 0, cover: 1500});
        expect(measure(centre, false, true).cover).toBe(750);
        expect(measure(centre, true, false).cover).toBe(750);
        expect(measure(centre, false, false).cover).toBe(375);
    });

    it("should lower crime, and put out fires", () => {
        const measure = (ids: GiftBuildingId[]) => {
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

    describe("the casino", () => {
        // The blocks for the police are 8 by 8 tiles. This is in the middle of one
        const [x, y] = [44, 44];

        const measure = (options: {hasCasino?: boolean, isPowered?: boolean, hasRoad?: boolean, hasStation?: boolean}) => {
            const {hasCasino = true, hasRoad = true, hasStation = false, isPowered = true} = options;
            const map = makeMap();
            const simulation = simulate(map);
            if (hasCasino) {
                place(map, "casino", x, y);
            }
            if (hasRoad) {
                map.setTile(x - 1, y - 2, T.ROADS, F.BURNBIT);
            }
            if (hasStation) {
                map.putZone(x + 8, y, T.POLICESTATION, 3);
                map.setTile(x + 7, y - 2, T.ROADS, F.BURNBIT);
                setPower(simulation, x + 8, y, true);
            }
            setPower(simulation, x, y, isPowered);
            scan(simulation);
            const {blockMaps, _census} = simulation;
            const cover = blockMaps.policeStationMap.worldGet(x, y);
            // Land that is neither good nor bad, so that crime isn't at one of its limits
            for (let i = 0; i < 120; i += 2) {
                for (let j = 0; j < 100; j += 2) {
                    blockMaps.landValueMap.worldSet(i, j, 78);
                }
            }
            BlockMapUtils.crimeScan(_census, blockMaps);
            const crime = [[0, 0], [8, 0], [0, 8], [8, 8], [40, 0]].map(([dx, dy]) =>
                blockMaps.crimeRateMap.worldGet(x + dx, y + dy) - 50);
            return {cover, crime, stations: _census.policeStationPop};
        };

        it("should bring crime to its surroundings, half as much as a police station would prevent", () => {
            expect(measure({hasCasino: false})).toEqual({cover: 0, crime: [0, 0, 0, 0, 0], stations: 0});
            const {cover, crime, stations} = measure({});
            expect([cover, stations]).toEqual([-500, 0]);
            // Each step of the calculation rounds down
            [157, 63, 63, 16, 0].forEach((expected, i) => expect(Math.abs(crime[i] - expected)).toBeLessThanOrEqual(2));
        });

        it("should not do so without power, and less so without a road", () => {
            expect(measure({isPowered: false})).toEqual(measure({hasCasino: false}));
            expect(measure({hasRoad: false}).cover).toBe(-250);
        });

        it("should be made up for by a police station nearby", () => {
            const {crime} = measure({hasStation: true});
            expect(crime[0]).toBeLessThan(measure({}).crime[0] - 100);
            expect(crime[1]).toBeLessThanOrEqual(0);
        });

        it("should leave no trace when it is gone", () => {
            const map = makeMap();
            const simulation = simulate(map);
            place(map, "casino", x, y);
            setPower(simulation, x, y, true);
            scan(simulation);
            expect(simulation.blockMaps.policeStationMap.worldGet(x, y)).toBeLessThan(0);
            map.setTile(x, y, T.RUBBLE, F.BULLBIT);
            scan(simulation);
            expect(simulation.blockMaps.policeStationMap.worldGet(x, y)).toBe(0);
        });
    });

    const withGifts = (ids: GiftBuildingId[], isPowered: boolean) => {
        const map = makeMap();
        const simulation = simulate(map);
        ids.forEach((id, i) => {
            place(map, id, 10 + 4 * i, 10);
            setPower(simulation, 10 + 4 * i, 10, isPowered);
        });
        scan(simulation);
        return simulation;
    };

    // Several of them used to add to it, until 2027-01-01. Now there is nothing of that left in the evaluation
    it("should not make a difference to the score, other than by what it is made of", () => {
        const evaluate = (ids: GiftBuildingId[], isPowered: boolean) => {
            const simulation = withGifts(ids, isPowered);
            // As if everybody was content, except for some things. How many places have power counts too
            const census = {...simulation._census, crimeAverage: 90, landValueAverage: 100, poweredZoneCount: 1, totalPop: 9,
                            unpoweredZoneCount: 0};
            simulation.evaluation.cityScore = 0;
            simulation.evaluation.doProblems(census, simulation.budget, simulation.blockMaps);
            simulation.evaluation.getScore({...simulation._constructSimData(), census});
            return simulation.evaluation.cityScore;
        };
        const without = evaluate([], true);
        expect(without).toBeGreaterThan(0);
        GIFT_BUILDINGS.forEach(({id}) => expect([id, evaluate([id], true), evaluate([id], false)]).toEqual([id, without, without]));
    });

    it("should bring in money each year, if it has power and there are residents", () => {
        const collect = (ids: GiftBuildingId[], isPowered: boolean, totalPop: number) => {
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
        expect(collect(["casino"], true, 50)).toBe(taxes + 300);
        expect(collect(["casino"], false, 50)).toBe(taxes);
        expect(collect(["crab-statue"], true, 50)).toBe(taxes);
        expect(collect(["bank"], true, 50)).toBe(taxes); // Nothing has been borrowed
        expect(collect(["zoo", "amusement-park", "clock-tower"], true, 50)).toBe(taxes + 400);
        expect(collect(["monument", "mayor-house"], true, 50)).toBe(taxes);
        expect(collect(["expo"], true, 50)).toBe(taxes + 100);
        expect(collect(["large-park"], true, 50)).toBe(taxes);
        expect(collect(["windmill", "windmill"], true, 50)).toBe(taxes + 200);
        expect(collect(["station", "station"], true, 50)).toBe(taxes + 200);
        expect(collect(["windmill", "station"], false, 50)).toBe(taxes);
        expect(collect(["library"], true, 50)).toBe(taxes + 100);
        expect(collect(["library"], false, 50)).toBe(taxes);
        expect(collect(["library", "library", "library"], true, 50)).toBe(taxes + 300);
        expect(collect(["zoo", "amusement-park", "clock-tower"], false, 50)).toBe(taxes);
        expect(collect(["zoo"], true, 0)).toBe(0);
    });

    it("should come and go with the building, whether gifts are enabled or not", () => {
        const simulation = withGifts(["zoo", "expo"], true);
        expect(simulation.gifts.enabled).toBe(false);
        expect(simulation.gifts.income).toBe(200);
        expect(simulation.gifts.isPowered("zoo")).toBe(true);
        simulation._map.setTile(10, 10, T.RUBBLE, F.BULLBIT);
        scan(simulation);
        expect(simulation.gifts.income).toBe(100);
        expect(simulation.gifts.isPowered("zoo")).toBeNull();
    });
});

const saveOf = (simulation: any) => {
    const data: any = {};
    simulation.save(data);
    return JSON.parse(JSON.stringify(data));
};

describe("the loan of the bank", () => {
    const borrow = () => {
        const gifts = new Gifts();
        expect(gifts.debt).toBeNull();
        expect(gifts.notePlaced("bank")).toBe(10000);
        return gifts;
    };

    // The year ends with this much before maintenance, taxes included. Taxes are 1470 here, and maintenance is 200
    const CENSUS = censusOf({landValueAverage: 84, policeStationPop: 2, railTotal: 0, totalPop: 250});
    const TAXES = 1470;
    const endYear = (simulation: any, funds: number, census: any = CENSUS) => {
        const {budget, gifts} = simulation;
        budget.setFunds(funds);
        budget.collectTax(1, census, 0, gifts.repay.bind(gifts));
        return budget;
    };
    const cityThatOwes = (remaining: number) => {
        const simulation = simulate(makeMap());
        simulation.gifts.loan = {remaining};
        return simulation;
    };

    it("should be given once, for the first bank only", () => {
        const gifts = new Gifts();
        expect(GIFT_BUILDINGS.filter(({id}) => id !== "bank").map(({id}) => gifts.notePlaced(id)).some((amount) => amount !== 0)).toBe(false);
        expect(gifts.debt).toBeNull();
        expect(gifts.notePlaced("bank")).toBe(10000);
        expect(gifts.debt).toBe(10500);
        expect(gifts.notePlaced("bank")).toBe(0);
        expect(gifts.debt).toBe(10500);
        while (gifts.debt !== 0) {
            gifts.repay(9999);
        }
        expect(gifts.notePlaced("bank")).toBe(0);
        expect(gifts.debt).toBe(0);
    });

    it("should be paid back in 21 years by a city that can", () => {
        const gifts = borrow();
        for (let year = 1; year <= 21; year++) {
            expect(gifts.debt).toBe(10500 - 500 * (year - 1));
            expect(gifts.repay(501)).toBe(500);
        }
        expect([gifts.debt, gifts.repay(501), gifts.lastRepayment]).toEqual([0, 0, 0]);
    });

    it("should take what is left, except for one dollar, and leave the rest for later years", () => {
        const gifts = borrow();
        expect([501, 500, 300, 2, 1, 0, -400].map((left) => gifts.getRepayment(left))).toEqual([500, 499, 299, 1, 0, 0, 0]);
        expect(gifts.debt).toBe(10500);
        expect(gifts.repay(300)).toBe(299);
        expect(gifts.repay(-50)).toBe(0);
        expect(gifts.debt).toBe(10201);
        (gifts as any).loan = {remaining: 120};
        expect([gifts.repay(100), gifts.debt, gifts.repay(5000), gifts.debt]).toEqual([99, 21, 21, 0]);
    });

    it("should be paid after everything else, without a hand in the budget", () => {
        const cases: Array<[number, number]> = [[5000, 500], [0, 500]];
        cases.forEach(([funds, paid]) => {
            const simulation = cityThatOwes(10500);
            const budget = endYear(simulation, funds);
            expect(budget.totalFunds).toBe(funds + TAXES - 200 - paid);
            expect([budget.autoBudget, budget.policePercent, simulation.gifts.debt]).toEqual([true, 1, 10500 - paid]);
        });

        // A city that has nothing but the taxes, and more and more police
        const results = [9, 10, 14, 15].map((stations) => {
            const simulation = cityThatOwes(10500);
            const budget = endYear(simulation, 0, {...CENSUS, policeStationPop: stations});
            return [simulation.gifts.lastRepayment, budget.totalFunds, budget.autoBudget];
        });
        expect(results).toEqual([[500, 70, true], [469, 1, true], [69, 1, true], [0, 0, false]]);
    });

    it("should be settled when the year ends, even if the budget waits for the player", () => {
        const simulation = cityThatOwes(10500);
        simulation.budget.autoBudget = false;
        const budget = endYear(simulation, 1000);
        expect([budget.awaitingValues, budget.totalFunds, budget.taxFund]).toEqual([true, 1000, TAXES - 500]);
        budget.doBudgetWindow();
        expect([budget.totalFunds, simulation.gifts.debt]).toEqual([1000 + TAXES - 500 - 200, 10000]);
    });

    it("should rest while there are no residents", () => {
        const simulation = cityThatOwes(10500);
        expect(endYear(simulation, 5000, {...CENSUS, totalPop: 0}).totalFunds).toBe(5000);
        expect(simulation.gifts.debt).toBe(10500);
    });

    it("should not make a difference to a city that owes nothing", () => {
        const {Budget} = require("../src/budget.js");
        const settle = (funds: number, stations: number, autoBudget: boolean, repayLoan?: any) => {
            const budget = new Budget();
            const events: any[] = [];
            [Messages.BUDGET_NEEDED, Messages.FUNDS_CHANGED, Messages.NO_MONEY, Messages.AUTOBUDGET_CHANGED].forEach((message) =>
                budget.addEventListener(message, (data: any) => events.push([message, data])));
            budget.autoBudget = autoBudget;
            budget.totalFunds = funds;
            budget.collectTax(1, {...CENSUS, policeStationPop: stations}, 100, repayLoan);
            return JSON.stringify([budget, events]);
        };
        const paidBack = new Gifts();
        (paidBack as any).loan = {remaining: 0};
        for (const gifts of [new Gifts(), paidBack]) {
            for (const funds of [0, 700, 20000]) {
                for (const stations of [0, 3, 40]) {
                    for (const isAuto of [true, false]) {
                        expect(settle(funds, stations, isAuto, (left: number) => gifts.repay(left)))
                            .toBe(settle(funds, stations, isAuto));
                    }
                }
            }
        }
    });

    it("should be paid once a year in a city, with the bank there or not, and gifts enabled or not", () => {
        const map = makeMap();
        const simulation = simulate(map);
        // They would leave, as there is no power
        const runWithResidents = (months: number) => {
            for (let i = 0; i < months; i++) {
                for (let x = 10; x < 40; x += 3) {
                    map.putZone(x, 13, T.RZB + 9 * 15, 3);
                }
                run(simulation, 1);
            }
        };
        simulation.budget.setFunds(20000);
        place(map, "bank");
        simulation.gifts.notePlaced("bank");
        runWithResidents(12);
        expect(simulation.gifts.debt).toBe(10000);
        map.setTile(X, Y, T.RUBBLE, F.BULLBIT);
        runWithResidents(12);
        expect(simulation.gifts.enabled).toBe(false);
        expect(simulation.gifts.debt).toBe(9500);
    });

    it("should be saved", () => {
        const simulation = cityThatOwes(9123);
        const data = saveOf(simulation);
        expect(data.gifts.loan).toEqual({remaining: 9123});
        const loaded = simulate(new GameMap(120, 100), data);
        loaded.load(data); // As the game does, see City
        expect(loaded.gifts.debt).toBe(9123);
        expect(loaded.gifts.notePlaced("bank")).toBe(0);
        expect(loaded.gifts.repay(5000)).toBe(500);
        // Not in what was read
        expect(data.gifts.loan).toEqual({remaining: 9123});
    });
});

describe("the landfill", () => {
    beforeEach(() => BaseTool.setAutoBulldoze(true));
    afterEach(() => jest.restoreAllMocks());

    const fill = (map: any, left: number, top: number, right: number, bottom: number, tile: number, flags: number = 0) => {
        for (let x = left; x <= right; x++) {
            for (let y = top; y <= bottom; y++) {
                map.setTile(x, y, tile, flags);
            }
        }
    };
    // A map of nothing but water, except for this much land
    const makeSea = (land: number) => {
        const map = makeMap();
        for (let i = land; i < 12000; i++) {
            map.setTile(i % 120, Math.floor(i / 120), T.RIVER, 0);
        }
        return map;
    };
    const makeGifts = () => {
        const gifts = new Gifts();
        gifts.enabled = true;
        return gifts;
    };
    const stateOf = (gifts: Gifts) => [gifts.landfillStages, gifts.landfillLeft];

    it("should count land that is bare, or has trees or rubble, but no parks", () => {
        const map = makeSea(0);
        expect(countFreeLand(map)).toBe(0);
        for (let tile = 0; tile < T.TILE_COUNT; tile++) {
            map.setTile(tile % 120, Math.floor(tile / 120), tile, tile === 30 ? F.BULLBIT | F.BURNBIT : 0);
        }
        expect(countFreeLand(map)).toBe(1 + 19 + 4);
        const counted = Array.from({length: T.TILE_COUNT}, (_, tile) => tile).filter((tile) => {
            const single = makeSea(0);
            single.setTile(5, 5, tile, 0);
            return countFreeLand(single) === 1;
        });
        expect(counted).toEqual([0, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 44, 45, 46, 47]);
    });

    it("should not draw any random numbers", () => {
        const random = jest.spyOn(Math, "random");
        const gifts = makeGifts();
        judge(gifts, 1900, 20000, makeSea(400));
        expect(random).not.toHaveBeenCalled();
    });

    it("should come each time that the free land falls below the next stage, three places at a time", () => {
        const gifts = makeGifts();
        const month = (land: number) => judge(gifts, 1900, 20000, makeSea(land));
        expect([month(1501), month(1500)]).toEqual([null, null]);
        expect(month(1499)).toBe("landfill");
        expect(stateOf(gifts)).toEqual([1, 3]);
        expect([month(1499), month(1000)]).toEqual([null, null]);
        // More land doesn't take it back, and coming down again doesn't bring it again
        expect([month(5000), month(1200)]).toEqual([null, null]);
        expect(month(999)).toBe("landfill");
        expect(month(500)).toBeNull();
        expect(month(499)).toBe("landfill");
        expect(stateOf(gifts)).toEqual([3, 9]);
        expect([month(5000), month(1499), month(0)]).toEqual([null, null, null]);
        expect(stateOf(gifts)).toEqual([3, 9]);
        expect(gifts.isEarned("landfill" as any)).toBe(false);
    });

    it("should come one a month if there are several stages at once, and after the buildings", () => {
        const gifts = makeGifts();
        gifts.endScan(censusOf({policeStationPop: 6}), EMPTY_MAP);
        const small = makeSea(499);
        expect(judge(gifts, 1900, 20000, small)).toBe("police-hq");
        // They were due then, whatever the land is now
        expect([1, 2, 3, 4].map(() => judge(gifts, 1900))).toEqual(["landfill", "landfill", "landfill", null]);
        expect(stateOf(gifts)).toEqual([3, 9]);
    });

    it("should only come if enabled", () => {
        const gifts = new Gifts();
        expect(judge(gifts, 1900, 20000, makeSea(0))).toBeNull();
        gifts.enabled = true;
        expect(judge(gifts, 1900, 20000, makeSea(0))).toBe("landfill");
    });

    it("should happen in a city", () => {
        const simulation = simulate(makeSea(1100));
        const news: any[] = [];
        simulation.addEventListener(Messages.GIFT_EARNED, (id: any) => news.push(id));
        run(simulation, 2);
        simulation.gifts.enabled = true;
        run(simulation, 2);
        expect(news).toEqual(["landfill"]);
    });

    it("should have one less for each that is placed", () => {
        const gifts = makeGifts();
        judge(gifts, 1900, 20000, makeSea(1400));
        expect([gifts.notePlaced("landfill"), gifts.landfillLeft]).toEqual([0, 2]);
        gifts.notePlaced("landfill");
        gifts.notePlaced("landfill");
        gifts.notePlaced("landfill");
        expect(stateOf(gifts)).toEqual([1, 0]);
    });

    // Tries it in the middle of the water
    const tryOn = (change: (map: any) => void, place: {x: number, y: number} = {x: X, y: Y}) => {
        const map = makeSea(0);
        change(map);
        const read = () => Array.from({length: 12000}, (_, i) => map.getTile(i % 120, Math.floor(i / 120)).getRawValue());
        const before = read();
        const budget = {spend: jest.fn(), totalFunds: 0};
        const construction = new Construction(map, budget);
        const plan = construction.preview("landfill", [place]);
        expect(read()).toEqual(before);
        construction.build("landfill", [place]);
        const changed: string[] = [];
        read().forEach((tile, i) => {
            if (tile !== before[i]) {
                changed.push([i % 120 - place.x, Math.floor(i / 120) - place.y, tile].join());
            }
        });
        return {changed, cost: plan.cost, spent: budget.spend.mock.calls.length > 0 ? budget.spend.mock.calls[0][0] : null,
                verdict: plan.verdict};
    };
    const NINE = ["-1,-1,0", "0,-1,0", "1,-1,0", "-1,0,0", "0,0,0", "1,0,0", "-1,1,0", "0,1,0", "1,1,0"];
    const DONE = {changed: NINE, cost: 0, spent: 0, verdict: "ok"};
    const REFUSED = {changed: [], cost: 0, spent: null, verdict: "notWater"};

    it("should turn water and its banks into land for free, and leave everything around alone", () => {
        expect(tryOn(() => undefined)).toEqual(DONE);
        for (let bank = T.FIRSTRIVEDGE; bank <= T.LASTRIVEDGE; bank++) {
            expect(tryOn((map) => map.setTile(X, Y, bank, F.BULLBIT))).toEqual(DONE);
        }
        // Next to a road, which must not try to connect, and banks
        expect(tryOn((map) => {
            fill(map, X - 2, Y - 2, X - 2, Y + 2, T.ROADS + 1, F.BULLBIT | F.BURNBIT);
            fill(map, X - 1, Y - 2, X + 2, Y - 2, 13, F.BULLBIT);
        })).toEqual(DONE);
        // Whether the bulldozer works by itself doesn't matter
        BaseTool.setAutoBulldoze(false);
        expect(tryOn((map) => map.setTile(X, Y, 9, F.BULLBIT))).toEqual(DONE);
    });

    it.each([["land", T.DIRT], ["trees", 37], ["rubble", T.RUBBLE], ["a bridge", T.HBRIDGE],
             ["another bridge", T.VBRIDGE], ["an open bridge", T.BRWV], ["a railway", T.HRAIL], ["another railway", T.VRAIL],
             ["a wire", T.HPOWER], ["another wire", T.VPOWER], ["a road", T.ROADS], ["a flood", T.FLOOD],
             ["a building", 1028]] as Array<[string, number]>)("should not work with %s among it", (_, tile) => {
        for (const [dx, dy] of [[0, 0], [-1, -1], [1, 1], [1, -1]]) {
            expect(tryOn((map) => map.setTile(X + dx, Y + dy, tile, tile > 47 ? F.BULLBIT | F.BURNBIT : 0))).toEqual(REFUSED);
        }
        // Next to it, it is no obstacle
        expect(tryOn((map) => map.setTile(X + 2, Y, tile, 0))).toEqual(DONE);
    });

    it("should keep away from the channel, by one tile on all sides", () => {
        for (let dx = -4; dx <= 4; dx++) {
            for (let dy = -4; dy <= 4; dy++) {
                const isNear = Math.max(Math.abs(dx), Math.abs(dy)) <= 2;
                expect([dx, dy, tryOn((map) => map.setTile(X + dx, Y + dy, T.CHANNEL, 0))])
                    .toEqual([dx, dy, isNear ? {...REFUSED, verdict: "nearChannel"} : DONE]);
            }
        }
        // Land is the better reason, as moving away from the channel isn't enough
        expect(tryOn((map) => {
            map.setTile(X + 2, Y, T.CHANNEL, 0);
            map.setTile(X - 1, Y, T.DIRT, 0);
        })).toEqual(REFUSED);
        // At the edge of the map
        expect(tryOn((map) => map.setTile(3, 3, T.CHANNEL, 0), {x: 1, y: 1}).verdict).toBe("nearChannel");
        expect(tryOn((map) => map.setTile(4, 4, T.CHANNEL, 0), {x: 1, y: 1})).toEqual(DONE);
    });

    it("should not reach beyond the map", () => {
        for (const [x, y] of [[0, 5], [119, 5], [5, 0], [5, 99]]) {
            const map = makeSea(0);
            const tool = GameTools(map).landfill;
            tool.doTool(x, y);
            expect(tool.modifyIfEnoughFunding({spend: () => undefined, totalFunds: 0})).toBe(false);
        }
        expect(tryOn(() => undefined, {x: 118, y: 98})).toEqual(DONE);
    });

    it("should not make a difference to ships on a channel that leads from one end of the map to another", () => {
        const sail = (hasLandfill: boolean) => {
            const map = makeSea(0);
            // A channel with some turns, from one end of the map to another
            fill(map, 0, 20, 60, 20, T.CHANNEL);
            fill(map, 60, 20, 60, 70, T.CHANNEL);
            fill(map, 60, 70, 119, 70, T.CHANNEL);
            if (hasLandfill) {
                const {landfill} = GameTools(map);
                for (const [x, y] of [[20, 17], [23, 23], [40, 17], [57, 40], [63, 43], [80, 67], [90, 73]]) {
                    landfill.doTool(x, y);
                    expect(landfill.modifyIfEnoughFunding({spend: () => undefined, totalFunds: 0})).toBe(true);
                }
            }
            const simulation = simulate(map);
            const {spriteManager} = simulation;
            let seed = 5;
            jest.spyOn(Math, "random").mockImplementation(() => {
                seed = seed * 16807 % 2147483647;
                return seed / 2147483647;
            });
            // It doesn't come every time
            while (spriteManager.spriteList.length === 0) {
                spriteManager.generateShip();
            }
            const log: string[] = [];
            for (let i = 0; i < 1500; i++) {
                spriteManager.moveObjects(simulation._constructSimData());
                log.push(spriteManager.spriteList.map((sprite: any) => [sprite.type, sprite.x, sprite.y, sprite.frame].join()).join(";"));
            }
            jest.restoreAllMocks();
            return log;
        };
        const log = sail(false);
        expect(new Set(log).size).toBeGreaterThan(500);
        expect(sail(true)).toEqual(log);
    });

    it("should be saved", () => {
        const map = makeSea(400);
        const simulation = simulate(map);
        simulation.gifts.enabled = true;
        expect(judge(simulation.gifts, 1900, 20000, map)).toBe("landfill");
        simulation.gifts.notePlaced("landfill");
        const data = saveOf(simulation);
        expect(data.gifts).toMatchObject({landfill: {left: 2, stages: 1}, waiting: ["landfill", "landfill"]});

        const loaded = simulate(new GameMap(120, 100), data);
        loaded.load(data); // As the game does, see City
        expect(saveOf(loaded).gifts).toEqual(data.gifts);
        loaded.gifts.enabled = true;
        expect([1, 2, 3].map(() => judge(loaded.gifts, 1900, 20000, map))).toEqual(["landfill", "landfill", null]);
        expect(stateOf(loaded.gifts)).toEqual([3, 8]);

        // More than there are
        data.gifts.waiting = ["landfill", "expo", "landfill", "landfill", "expo"];
        const {gifts} = simulate(new GameMap(120, 100), data);
        const saved: any = {};
        gifts.save(saved);
        expect(saved.gifts.waiting).toEqual(["landfill", "expo", "landfill"]);
    });
});

describe("saving gifts", () => {

    it("should restore what was given, what is waiting, and what is on the map", () => {
        const map = makeMap();
        const simulation = simulate(map);
        place(map, "zoo", 10, 10);
        setPower(simulation, 10, 10, true);
        scan(simulation);
        simulation.gifts.endScan(censusOf({fireStationPop: 6, policeStationPop: 6, roadTotal: 77}), EMPTY_MAP);
        simulation.gifts.enabled = true;
        expect(judge(simulation.gifts, 1900)).toBe("police-hq");

        const data = saveOf(simulation);
        const loaded = simulate(new GameMap(120, 100), data);
        // As the game does, see City
        loaded.load(data);
        expect(loaded.gifts.enabled).toBe(false);
        expect(loaded.gifts.isEarned("police-hq")).toBe(true);
        expect(loaded.gifts.isEarned("fire-hq")).toBe(false);
        expect(loaded.gifts.getProgress(giftOf("leisure"), 1900, 0)[0].current).toBe(77);
        expect(findGiftsOnMap(loaded._map)).toEqual([{id: "zoo", isPowered: true, x: 10, y: 10}]);
        expect(loaded.gifts.income).toBe(100);
        expect(saveOf(loaded).gifts).toEqual(data.gifts);
        loaded.gifts.enabled = true;
        expect(judge(loaded.gifts, 1900)).toBe("fire-hq");
    });

    it("should restore buildings whose tiles don't fit below the flags", () => {
        const map = makeMap();
        const simulation = simulate(map);
        place(map, "casino", 10, 10);
        place(map, "crab-statue", 20, 10);
        setPower(simulation, 10, 10, true);
        setPower(simulation, 20, 10, true);
        scan(simulation);

        const data = saveOf(simulation);
        const loaded = simulate(new GameMap(120, 100), data);
        loaded.load(data); // As the game does, see City
        expect(findGiftsOnMap(loaded._map)).toEqual([{id: "casino", isPowered: true, x: 10, y: 10},
                                                    {id: "crab-statue", isPowered: true, x: 20, y: 10}]);
        for (let i = 0; i < 9; i++) {
            const [x, y] = [9 + i % 3, 9 + Math.floor(i / 3)];
            expect([loaded._map.getTileValue(x, y), loaded._map.getTileValue(x + 10, y)]).toEqual([1033 + i, 1042 + i]);
        }
        expect(loaded.gifts.income).toBe(300);
    });

    it("should count the power of each library", () => {
        const map = makeMap();
        const simulation = simulate(map);
        [10, 20, 30].forEach((x) => place(map, "library", x, 10));
        [10, 30].forEach((x) => setPower(simulation, x, 10, true));
        const look = ({gifts}: any) => [gifts.income, gifts.isPowered("library"), findGiftsOnMap(map).length];
        scan(simulation);
        expect(look(simulation)).toEqual([200, false, 3]);
        const data = saveOf(simulation);
        const loaded = simulate(new GameMap(120, 100), data);
        loaded.load(data); // As the game does, see City
        expect(look(loaded)).toEqual([200, false, 3]);

        setPower(simulation, 20, 10, true);
        scan(simulation);
        expect(look(simulation)).toEqual([300, true, 3]);
        map.setTile(10, 10, T.RUBBLE, F.BULLBIT);
        scan(simulation);
        expect(look(simulation)).toEqual([200, true, 2]);
    });

    it("should leave the library to a city that was given it for its population", () => {
        const map = makeMap();
        const simulation = simulate(map);
        place(map, "library", 10, 10);
        setPower(simulation, 10, 10, true);
        scan(simulation);
        const data = saveOf(simulation);
        delete data.gifts.counts.schools;
        data.gifts.earned = ["library"];
        const loaded = simulate(new GameMap(120, 100), data);
        loaded.gifts.enabled = true;
        loaded.load(data); // As the game does, see City
        expect(loaded.gifts.isEarned("library")).toBe(true);
        expect(loaded.gifts.getProgress(giftOf("library"), 1900, 0)[0].current).toBe(0);
        expect(loaded.gifts.income).toBe(100);
        // It counts as the first of the three
        loaded.gifts.endScan(censusOf({churchPop: 5}), EMPTY_MAP);
        expect([loaded.gifts.getGiven("library"), judge(loaded.gifts, 1900)]).toEqual([1, null]);
        loaded.gifts.endScan(censusOf({churchPop: 6}), EMPTY_MAP);
        expect([judge(loaded.gifts, 1900), loaded.gifts.getGiven("library")]).toEqual(["library", 2]);
    });

    it("should cope with a record that is missing or damaged", () => {
        const data = saveOf(simulate(makeMap()));
        delete data.gifts;
        expect(simulate(new GameMap(120, 100), data).gifts.isEarned("zoo")).toBe(false);
        data.gifts = {earned: ["monument", "monument", "harbour"], waiting: ["monument", "library"]};
        const {gifts} = simulate(new GameMap(120, 100), data);
        const saved: any = {};
        gifts.save(saved);
        expect(saved.gifts).toMatchObject({earned: ["monument"], waiting: ["library"]});
        data.gifts = {earned: ["library", "library"], waiting: ["library", "library", "library", "harbour"]};
        simulate(new GameMap(120, 100), data).gifts.save(saved);
        expect(saved.gifts).toMatchObject({earned: ["library", "library"], waiting: ["library"]});
    });
});
