/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { BlockMap } from "../src/blockMap";
import { CONDBIT, packValue, POWERBIT } from "../src/tileFlags";
import { Camera } from "../src/ui/camera";
import { findListPlace, FrameDrag, getFrame, getViewedArea, toPlace } from "../src/ui/overviewFrame";
import { filterTile, getGrowthLevel, getLevel, getLevelColours, getPowerLevel, LAYER_KINDS, makeLevelFinder, NO_LEVEL,
         OVERVIEW_KINDS, PLAIN_KINDS } from "../src/ui/overviewKinds";
import { strings } from "../src/ui/strings";

const makeCamera = (x: number, y: number, tileSize: number = 32) => {
    const camera = new Camera(120, 100, 16);
    camera.setViewport({bottom: 728, height: 728, left: 0, right: 1104, top: 0, width: 1104});
    camera.tileSize = tileSize;
    camera.centreOn(x, y);
    return camera;
};

describe("the list of what the map of the whole city can show", () => {
    const room = {height: 800, width: 1280};
    const list = {height: 370, width: 116};
    const panel = {height: 268, width: 246};

    it("should be at its left, with the lower edges level", () => {
        expect(findListPlace({...panel, x: 1034, y: 504}, list, room)).toEqual({x: 918, y: 402});
    });

    it("should be at its right if there is no room", () => {
        expect(findListPlace({...panel, x: 115, y: 504}, list, room)).toEqual({x: 361, y: 402});
        expect(findListPlace({...panel, x: 116, y: 504}, list, room)).toEqual({x: 0, y: 402});
    });

    it("should stay on the screen", () => {
        expect(findListPlace({...panel, x: 1034, y: 0}, list, room)).toEqual({x: 918, y: 0});
    });
});

describe("the frame on the map of the whole city", () => {
    it("should be around what is on the screen", () => {
        const camera = makeCamera(60, 50);
        expect(getViewedArea(camera)).toEqual({bottom: 61.375, left: 42.75, right: 77.25, top: 38.625});
        expect(getFrame(camera, 2)).toEqual({height: 46, width: 69, x: 86, y: 77});
        expect(getFrame(camera, 1.5)).toEqual({height: 34, width: 52, x: 64, y: 58});
    });

    it("should stay on the map, also where the screen shows what is beyond", () => {
        const corner = getFrame(makeCamera(0, 0), 2);
        expect([corner.x, corner.y]).toEqual([0, 0]);
        const other = getFrame(makeCamera(120, 100), 2);
        expect([other.x + other.width, other.y + other.height]).toEqual([240, 200]);
        const camera = makeCamera(60, 50, 7);
        expect(getFrame(camera, 2)).toEqual({height: 200, width: 240, x: 0, y: 0});
    });

    it("should find the place at a point", () => {
        const camera = makeCamera(60, 50);
        expect(toPlace({x: 100, y: 30}, 2, camera)).toEqual({x: 50, y: 15});
        expect(toPlace({x: 90, y: 30}, 1.5, camera)).toEqual({x: 60, y: 20});
        expect(toPlace({x: -5, y: 900}, 2, camera)).toEqual({x: 0, y: 100});
    });

    it("should come to where the mouse is pressed, and follow it from there", () => {
        const drag = new FrameDrag({x: 40, y: 40}, 2, makeCamera(60, 50));
        expect(drag.begin()).toEqual({x: 20, y: 20});
        expect(drag.move({x: 50, y: 60})).toEqual({x: 25, y: 30});
        expect(drag.end()).toBeNull();
    });

    it("should not jump when taken hold of", () => {
        const drag = new FrameDrag({x: 130, y: 110}, 2, makeCamera(60, 50));
        expect(drag.begin()).toBeNull();
        expect(drag.move({x: 131, y: 110})).toBeNull();
        expect(drag.move({x: 150, y: 90})).toEqual({x: 70, y: 40});
        expect(drag.move({x: 130, y: 110})).toEqual({x: 60, y: 50});
        expect(drag.end()).toBeNull();
    });

    it("should go to a place inside of it that is pressed without moving", () => {
        const drag = new FrameDrag({x: 130, y: 110}, 2, makeCamera(60, 50));
        expect(drag.end()).toEqual({x: 65, y: 55});
    });
});

describe("what the map of the whole city shows", () => {
    it("should have the limits of the original", () => {
        expect([0, 49, 50, 99, 100, 149, 150, 199, 200, 510].map(getLevel)).toEqual([NO_LEVEL, NO_LEVEL, 0, 0, 1, 1, 2, 2, 3, 3]);
        expect([-101, -100, -21, -20, 0, 20, 21, 100, 101].map(getGrowthLevel))
            .toEqual([0, 1, 1, NO_LEVEL, NO_LEVEL, NO_LEVEL, 2, 2, 3]);
    });

    it("should read the blocks that belong to a place", () => {
        const crimeRateMap = new BlockMap(120, 100, 2);
        const policeStationEffectMap = new BlockMap(120, 100, 8);
        const pollutionDensityMap = new BlockMap(120, 100, 2);
        crimeRateMap.worldSet(50, 40, 160);
        policeStationEffectMap.worldSet(50, 40, 1000);
        pollutionDensityMap.worldSet(50, 40, 40);
        const maps: any = {crimeRateMap, policeStationEffectMap, pollutionDensityMap};
        const crime = makeLevelFinder("crime", maps);
        expect([crime(50, 40, 0), crime(51, 41, 0), crime(52, 40, 0)]).toEqual([2, 2, NO_LEVEL]);
        const police = makeLevelFinder("police", maps);
        expect([police(48, 40, 0), police(55, 47, 0), police(56, 40, 0)]).toEqual([3, 3, NO_LEVEL]);
        // The original adds 10
        expect(makeLevelFinder("pollution", maps)(50, 40, 0)).toBe(0);
        expect(makeLevelFinder("all", maps)(50, 40, 0)).toBe(NO_LEVEL);
    });

    it("should tell where there is power", () => {
        expect(getPowerLevel(244 | CONDBIT | POWERBIT)).toBe(0);
        expect(getPowerLevel(244 | CONDBIT)).toBe(1);
        expect(getPowerLevel(packValue(1028) | CONDBIT | POWERBIT)).toBe(0);
        expect(getPowerLevel(208 | CONDBIT | POWERBIT)).toBe(2);
        expect(getPowerLevel(66)).toBe(NO_LEVEL);
        expect(getPowerLevel(2)).toBe(NO_LEVEL);
    });

    it("should leave out the other buildings", () => {
        const [home, shop, factory, road, wire, water, gift] = [265, 436, 625, 66, 208, 2, 1028];
        const all = [home, shop, factory, road, wire, water, gift];
        const shown = (kind: any) => all.filter((tile) => filterTile(kind, tile) === tile);
        expect(shown("all")).toEqual(all);
        expect(shown("crime")).toEqual(all);
        expect(shown("residential")).toEqual([home, road, wire, water]);
        expect(shown("commercial")).toEqual([shop, road, wire, water]);
        expect(shown("industrial")).toEqual([factory, road, wire, water]);
        expect(shown("transport")).toEqual([road, water]);
    });

    it("should have words for every kind, and for each of its colours", () => {
        const {kinds, levels, notes} = strings.desktop.overview;
        expect(OVERVIEW_KINDS.length).toBe(14);
        OVERVIEW_KINDS.forEach((kind) => expect(kinds[kind]).toBeTruthy());
        PLAIN_KINDS.forEach((kind) => expect([getLevelColours(kind).length, !notes[kind]]).toEqual([0, false]));
        LAYER_KINDS.forEach((kind) => {
            expect(levels[kind].length).toBe(getLevelColours(kind).length);
            expect(new Set(levels[kind]).size).toBe(levels[kind].length);
            expect(new Set(getLevelColours(kind)).size).toBe(levels[kind].length);
        });
    });
});
