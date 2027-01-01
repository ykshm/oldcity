/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { chooseLayout, hasRoomForDesktop } from "../src/ui/layout";
import { Preferences } from "../src/ui/preferences";

describe("choosing the screen", () => {

    const traits = (width: number, height: number, hasMouse: boolean) => ({hasMouse, height, width});

    it.each([
        ["iPhone", 390, 664],
        ["the largest iPhone on its side", 956, 440],
        ["iPhone asking for pages for computers", 980, 1600],
        ["iPad", 1024, 1366],
        ["iPad on its side", 1366, 1024],
        ["an Android tablet", 1280, 800],
        ["a monitor that is touched", 1920, 1080],
    ])("should take the one for phones on %s without a mouse", (_, width, height) => {
        expect(chooseLayout("auto", traits(width, height, false), null)).toBe("mobile");
        expect(chooseLayout("auto", traits(width, height, false), "mobile")).toBe("mobile");
    });

    it.each([
        ["a laptop", 1280, 800],
        ["a laptop with a small window", 1280, 560],
        ["a monitor", 1920, 1080],
        ["an iPad with a trackpad that counts as a mouse", 1366, 1024],
        ["the smallest window", 960, 540],
    ])("should take the one for computers on %s", (_, width, height) => {
        expect(chooseLayout("auto", traits(width, height, true), null)).toBe("desktop");
    });

    it("should take the one for phones in a window that is too small, even with a mouse", () => {
        expect(chooseLayout("auto", traits(959, 800, true), null)).toBe("mobile");
        expect(chooseLayout("auto", traits(1280, 539, true), "desktop")).toBe("mobile");
        expect(chooseLayout("auto", traits(430, 930, true), "desktop")).toBe("mobile");
    });

    it("should not flip back and forth about the smallest size", () => {
        expect(chooseLayout("auto", traits(970, 800, true), "desktop")).toBe("desktop");
        expect(chooseLayout("auto", traits(970, 800, true), "mobile")).toBe("mobile");
        expect(chooseLayout("auto", traits(1280, 570, true), "mobile")).toBe("mobile");
        expect(chooseLayout("auto", traits(1000, 580, true), "mobile")).toBe("desktop");
    });

    it("should do as the player says", () => {
        expect(chooseLayout("mobile", traits(1920, 1080, true), "desktop")).toBe("mobile");
        expect(chooseLayout("desktop", traits(390, 664, false), "mobile")).toBe("desktop");
    });

    it("should know whether there is room", () => {
        expect(hasRoomForDesktop(traits(960, 540, false))).toBe(true);
        expect(hasRoomForDesktop(traits(956, 540, false))).toBe(false);
    });

    it("should remember what the player said", () => {
        const stored: {[key: string]: string} = {};
        (global as any).window = {localStorage: {
            getItem: (key: string) => key in stored ? stored[key] : null,
            setItem: (key: string, value: string) => { stored[key] = value; },
        }};
        expect(new Preferences().layout).toBe("auto");
        new Preferences().layout = "desktop";
        expect(new Preferences().layout).toBe("desktop");
        expect(new Preferences().font).toBe("pixel");
        stored.oldcityPreferences = '{"layout":"watch"}';
        expect(new Preferences().layout).toBe("auto");
        delete (global as any).window;
    });
});
