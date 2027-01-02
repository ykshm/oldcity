/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { getDottedSize } from "../src/ui/fonts";
import { Preferences } from "../src/ui/preferences";

describe("preferences", () => {

    const KEY = "oldcityPreferences";
    let stored: {[key: string]: string};
    let isFull: boolean;

    beforeEach(() => {
        stored = {};
        isFull = false;
        (global as any).window = {localStorage: {
            getItem: (key: string) => key in stored ? stored[key] : null,
            setItem: (key: string, value: string) => {
                if (isFull) {
                    throw new Error("Full");
                }
                stored[key] = value;
            },
        }};
    });
    afterEach(() => { delete (global as any).window; });

    it("should have the font made of dots, and the grid, at first", () => {
        const preferences = new Preferences();
        expect(preferences.font).toBe("pixel");
        expect(preferences.hasGrid).toBe(true);
    });

    it("should have gifts unless they were turned off", () => {
        expect(new Preferences().hasGifts).toBe(true);
        // What earlier versions stored for somebody who never touched the setting, and nonsense
        ['{"font":"smooth","hasGrid":false}', '{"hasGifts":1}', '{"hasGifts":null}'].forEach((text) => {
            stored[KEY] = text;
            expect(new Preferences().hasGifts).toBe(true);
        });
        // ... and for somebody who did. That is kept, whatever else changes
        [false, true].forEach((value) => {
            stored[KEY] = `{"hasGrid":false,"hasGifts":${value}}`;
            expect(new Preferences().hasGifts).toBe(value);
            new Preferences().font = "smooth";
            expect(new Preferences().hasGifts).toBe(value);
        });
        new Preferences().hasGifts = false;
        expect(new Preferences().hasGifts).toBe(false);
        new Preferences().hasGifts = true;
        expect(new Preferences().hasGifts).toBe(true);
    });

    it("should not note down the gifts while the player has not chosen", () => {
        const preferences = new Preferences();
        expect(preferences.hasGifts).toBe(true);
        preferences.font = "smooth";
        expect(JSON.parse(stored[KEY])).toEqual({font: "smooth"});
    });

    it("should have sounds unless they were turned off", () => {
        expect(new Preferences().hasSounds).toBe(true);
        stored[KEY] = '{"hasGrid":false}';
        const preferences = new Preferences();
        expect(preferences.hasSounds).toBe(true);
        preferences.hasSounds = false;
        expect(new Preferences().hasSounds).toBe(false);
        expect(JSON.parse(stored[KEY])).toEqual({hasGrid: false, hasSounds: false});
        new Preferences().hasSounds = true;
        expect(new Preferences().hasSounds).toBe(true);
    });

    it("should remember the map of the whole city", () => {
        expect(new Preferences().overview).toEqual({isOpen: true, kind: "all"});
        new Preferences().overview = {isOpen: false, kind: "crime"};
        expect(new Preferences().overview).toEqual({isOpen: false, kind: "crime"});
        stored[KEY] = '{"overview":{"isOpen":1,"kind":"weather"}}';
        expect(new Preferences().overview).toEqual({isOpen: true, kind: "all"});
        stored[KEY] = '{"overview":null}';
        expect(new Preferences().overview).toEqual({isOpen: true, kind: "all"});
    });

    it("should remember what the graphs show", () => {
        expect(new Preferences().graph).toEqual({hidden: [], range: 10});
        new Preferences().graph = {hidden: ["crime", "money"], range: 120};
        expect(new Preferences().graph).toEqual({hidden: ["crime", "money"], range: 120});
        stored[KEY] = '{"graph":{"hidden":["weather",3,"crime"],"range":50}}';
        expect(new Preferences().graph).toEqual({hidden: ["crime"], range: 10});
        ['{"graph":null}', '{"graph":{"hidden":"crime","range":"120"}}'].forEach((text) => {
            stored[KEY] = text;
            expect(new Preferences().graph).toEqual({hidden: [], range: 10});
        });
    });

    it("should remember where the windows are, each by itself", () => {
        expect(new Preferences().getWindowPlace("graph")).toBeUndefined();
        new Preferences().setWindowPlace("graph", {x: 10, y: 20});
        new Preferences().setWindowPlace("status", {x: 30, y: 40});
        expect(new Preferences().getWindowPlace("graph")).toEqual({x: 10, y: 20});
        expect(new Preferences().getWindowPlace("status")).toEqual({x: 30, y: 40});
        stored[KEY] = '{"windowPlaces":{"graph":{"x":null,"y":5},"status":7}}';
        expect(new Preferences().getWindowPlace("graph")).toBeUndefined();
        expect(new Preferences().getWindowPlace("status")).toBeUndefined();
    });

    it("should forget where one window was, and keep the others", () => {
        const preferences = new Preferences();
        preferences.forgetWindowPlace("overview");
        expect(preferences.getWindowPlace("overview")).toBeUndefined();
        preferences.setWindowPlace("overview", {x: 10, y: 20});
        preferences.setWindowPlace("graph", {x: 30, y: 40});
        preferences.forgetWindowPlace("overview");
        expect(preferences.getWindowPlace("overview")).toBeUndefined();
        expect(new Preferences().getWindowPlace("overview")).toBeUndefined();
        expect(new Preferences().getWindowPlace("graph")).toEqual({x: 30, y: 40});
    });

    it("should be remembered, without losing one another", () => {
        // As an earlier version stored it
        stored[KEY] = '{"hasGrid":false}';
        const preferences = new Preferences();
        expect(preferences.font).toBe("pixel");
        preferences.font = "smooth";
        expect(new Preferences().hasGrid).toBe(false);
        expect(new Preferences().font).toBe("smooth");
        new Preferences().hasGrid = true;
        expect(JSON.parse(stored[KEY])).toEqual({font: "smooth", hasGrid: true});
    });

    it("should leave alone what they don't know, and what another tab has stored", () => {
        const preferences = new Preferences();
        stored[KEY] = '{"hasGrid":false,"other":1}';
        preferences.font = "smooth";
        expect(JSON.parse(stored[KEY])).toEqual({font: "smooth", hasGrid: false, other: 1});
    });

    it("should survive nonsense, and a lack of room", () => {
        ["nonsense", "null", "3", '{"font":"other","hasGrid":3}'].forEach((text) => {
            stored[KEY] = text;
            expect(new Preferences().font).toBe("pixel");
            expect(new Preferences().hasGrid).toBe(true);
        });
        isFull = true;
        const preferences = new Preferences();
        preferences.font = "smooth";
        preferences.hasGrid = false;
        expect(preferences.font).toBe("smooth");
        expect(preferences.hasGrid).toBe(false);
    });

    it("should not mind the speed of the tiles that an earlier version let the player choose", () => {
        ["2", "10", "1000", '"8"', "null"].forEach((text) => {
            stored[KEY] = `{"tileRate":${text},"hasGrid":false,"font":"smooth"}`;
            const preferences = new Preferences();
            expect(preferences.hasGrid).toBe(false);
            expect(preferences.font).toBe("smooth");
            preferences.hasGrid = true;
            expect(new Preferences().hasGrid).toBe(true);
            expect(new Preferences().font).toBe("smooth");
        });
    });

    it("should use sizes on the canvas at which the dots are sharp", () => {
        // The same as in the stylesheet: 12px, and 18px or 16px
        expect([14, 18].map((size) => getDottedSize(size * 2) / 2)).toEqual([12, 18]);
        expect([14, 18].map((size) => getDottedSize(size * 3) / 3)).toEqual([12, 16]);
        expect(getDottedSize(3)).toBe(12);
    });
});
