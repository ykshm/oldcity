/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { DESKTOP_TOOLS, NARROW_TOOLS } from "../src/ui/desktopTools";
import { findWhatToLeave, getKeyAction, Leavable } from "../src/ui/keyControls";
import { findItem, getMenuStep, MenuState } from "../src/ui/menuKeys";
import { strings } from "../src/ui/strings";
import { countGifts, findButton } from "../src/ui/toolPalette";
import { findPicture, PALETTE_TOOLS } from "../src/ui/toolPictures";
import { findFirstPlace, keepInside } from "../src/ui/windowFrame";

describe("where a window can be", () => {
    const room = {height: 800, width: 1280};
    const size = {height: 400, width: 440};
    const map = {height: 728, width: 1104, x: 176, y: 44};

    it("should stay within the screen", () => {
        expect(keepInside({x: 100, y: 50}, size, room)).toEqual({x: 100, y: 50});
        expect(keepInside({x: -30, y: -1}, size, room)).toEqual({x: 0, y: 0});
        expect(keepInside({x: 2000, y: 790}, size, room)).toEqual({x: 840, y: 400});
    });

    it("should keep the title in view if the screen is too small", () => {
        expect(keepInside({x: 50, y: 300}, size, {height: 300, width: 400})).toEqual({x: 0, y: 0});
    });

    it("should be on whole pixels, or the letters would blur", () => {
        expect(keepInside({x: 10.4, y: 10.6}, size, room)).toEqual({x: 10, y: 11});
    });

    it("should appear over the middle of the map, or at its right", () => {
        const {x, y} = findFirstPlace(size, map, room, null);
        expect(x + size.width / 2).toBe(map.x + map.width / 2);
        expect(y).toBeGreaterThan(map.y);
        expect(y + size.height / 2).toBeLessThan(map.y + map.height / 2);
        expect(findFirstPlace(size, map, room, "right")).toEqual({x: 1280 - 16 - 440, y: 60});
    });
});

describe("the keys in the menus", () => {
    const closed: MenuState = {isOpen: false, item: null, menu: 1};
    const open: MenuState = {isOpen: true, item: 0, menu: 1};
    const usable = [true, false, true];
    const go = (key: string, state: MenuState) => {
        const step = getMenuStep(key, state, 3, usable);
        return step !== null && step.type === "go" ? step.state : step;
    };

    it("should open and close them", () => {
        expect(go("Enter", closed)).toEqual({isOpen: true, item: 0, menu: 1});
        expect(go(" ", closed)).toEqual({isOpen: true, item: 0, menu: 1});
        expect(go("ArrowDown", closed)).toEqual({isOpen: true, item: 0, menu: 1});
        expect(go("ArrowUp", closed)).toEqual({isOpen: true, item: 2, menu: 1});
        expect(go("Escape", open)).toEqual(closed);
        expect(go("Escape", closed)).toEqual({type: "leave"});
        expect(go("F10", open)).toEqual({type: "leave"});
    });

    it("should go from one menu to the next, and around", () => {
        expect(go("ArrowRight", open)).toEqual({isOpen: true, item: null, menu: 2});
        expect(go("ArrowRight", {...closed, menu: 2})).toEqual({isOpen: false, item: null, menu: 0});
        expect(go("ArrowLeft", {...closed, menu: 0})).toEqual({isOpen: false, item: null, menu: 2});
    });

    it("should leave out the items that can't be used", () => {
        expect(go("ArrowDown", open)).toMatchObject({item: 2});
        expect(go("ArrowDown", {...open, item: 2})).toMatchObject({item: 0});
        expect(go("ArrowUp", open)).toMatchObject({item: 2});
        expect(go("End", open)).toMatchObject({item: 2});
        expect(findItem(null, 1, [false, false])).toBe(null);
        expect(findItem(null, 1, [])).toBe(null);
    });

    it("should press an item, and ignore other keys", () => {
        expect(go("Enter", open)).toEqual({type: "press"});
        expect(go("b", open)).toBe(null);
    });

    it("should begin with F10", () => {
        expect(getKeyAction("F10")).toEqual({type: "menu"});
    });
});

describe("the Esc key", () => {
    const nothing: {[name in Leavable]: boolean} = {
        area: false, aside: false, gift: false, inspection: false, menu: false, question: false, tool: false, window: false,
    };

    it("should leave one thing after another, beginning with what is in front", () => {
        const present = {...nothing};
        const all = Object.keys(nothing) as Leavable[];
        all.forEach((name) => { present[name] = true; });
        const left: Leavable[] = [];
        for (let name = findWhatToLeave(present, false); name !== null; name = findWhatToLeave(present, false)) {
            left.push(name);
            present[name] = false;
        }
        expect(left).toEqual(["question", "menu", "window", "gift", "area", "aside", "inspection", "tool"]);
    });

    it("should close the window that may stay open first if it is the one in use", () => {
        expect(findWhatToLeave({...nothing, aside: true, gift: true}, true)).toBe("aside");
        expect(findWhatToLeave({...nothing, aside: true, gift: true}, false)).toBe("gift");
        expect(findWhatToLeave({...nothing, aside: true, window: true}, true)).toBe("window");
        expect(findWhatToLeave({...nothing, gift: true}, true)).toBe("gift");
    });
});

describe("the palette", () => {

    it("should count what there is to place", () => {
        const gift = (given: number, ...placed: number[]) => ({buildings: placed.map((n) => ({placed: n})), given});
        expect(countGifts([])).toBe(0);
        expect(countGifts([gift(0, 0), gift(1, 0), gift(1, 1)])).toBe(1);
        // One right, with two buildings to choose from
        expect(countGifts([gift(3, 1, 1)])).toBe(1);
        expect(countGifts([gift(1, 0), gift(2, 0, 0)])).toBe(3);
        expect(countGifts([gift(1, 2)])).toBe(0);
    });

    it("should have one button for all of the buildings that the city was given", () => {
        expect(findButton("casino")).toBe("gifts");
        expect(findButton("mayor-house")).toBe("gifts");
        expect(findButton("landfill")).toBe("landfill");
        expect(findButton("road")).toBe("road");
        expect(findButton("query")).toBe("query");
    });

    it("should have a picture of its own for each tool", () => {
        expect(PALETTE_TOOLS.length).toBe(18);
        const places = PALETTE_TOOLS.map((tool) => findPicture(tool).x);
        expect(new Set(places).size).toBe(18);
        expect(Math.min(...places)).toBe(0);
        expect(Math.max(...places)).toBe(17 * 60);
        PALETTE_TOOLS.forEach((tool) => {
            const {height, width} = findPicture(tool);
            expect(Math.max(height, width)).toBeLessThanOrEqual(60);
        });
    });

    it("should put three in a row only if that fills the row, and their names are short", () => {
        let filled = 0;
        DESKTOP_TOOLS.forEach((tool) => {
            const isNarrow = NARROW_TOOLS.indexOf(tool) !== -1;
            filled += isNarrow ? 2 : 3;
            expect(filled % 6 === 0 || filled % 6 <= (isNarrow ? 4 : 3)).toBe(true);
            if (isNarrow && tool !== "query") {
                expect(strings.toolNames[tool].length).toBeLessThanOrEqual(3);
            }
        });
        expect(filled % 6).toBe(0);
    });
});
