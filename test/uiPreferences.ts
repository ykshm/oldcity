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

    it("should have gifts only if asked for", () => {
        expect(new Preferences().hasGifts).toBe(false);
        stored[KEY] = '{"hasGifts":1}';
        expect(new Preferences().hasGifts).toBe(false);
        new Preferences().hasGifts = true;
        expect(new Preferences().hasGifts).toBe(true);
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

    it("should only take speeds of the tiles that can be chosen", () => {
        const preferences = new Preferences();
        expect(preferences.tileRate).toBe(5);
        preferences.tileRate = 8;
        expect(new Preferences().tileRate).toBe(8);
        ["7", '"8"', "null", "1000"].forEach((text) => {
            stored[KEY] = `{"tileRate":${text}}`;
            expect(new Preferences().tileRate).toBe(5);
        });
    });

    it("should use sizes on the canvas at which the dots are sharp", () => {
        // The same as in the stylesheet: 12px, and 18px or 16px
        expect([14, 18].map((size) => getDottedSize(size * 2) / 2)).toEqual([12, 18]);
        expect([14, 18].map((size) => getDottedSize(size * 3) / 3)).toEqual([12, 16]);
        expect(getDottedSize(3)).toBe(12);
    });
});
