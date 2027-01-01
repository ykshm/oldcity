/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as fs from "fs";
import * as path from "path";
import { CONTROLS } from "../src/ui/controlsPage";
import { getKeyAction } from "../src/ui/keyControls";

describe("the list of what the mouse and the keys do", () => {

    const controls = CONTROLS.reduce((all, group) => all.concat(group.controls), [] as typeof CONTROLS[0]["controls"]);
    const listed = controls.reduce((all, {codes = []}) => all.concat(codes), [] as string[]);

    it("should have texts for everything", () => {
        controls.forEach(({effect, input}) => {
            expect(input.length).toBeGreaterThan(0);
            expect(effect.length).toBeGreaterThan(0);
        });
        expect(new Set(controls.map(({input}) => input)).size).toBe(controls.length);
    });

    it("should have all of the keys that do something, and no others", () => {
        const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => "Key" + letter);
        const numbers = Array.from({length: 13}, (_, i) => i);
        const codes = letters.concat(numbers.map((i) => "F" + i), numbers.map((i) => "Digit" + i), [
            "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowUp", "Backspace", "Comma", "Delete", "End", "Enter", "Equal", "Escape",
            "Home", "Minus", "PageDown", "PageUp", "Period", "ShiftLeft", "Slash", "Space", "Tab"]);
        expect(listed.slice().sort()).toEqual(codes.filter((code) => getKeyAction(code) !== null).sort());
    });

    it("should name the keys in the text", () => {
        controls.forEach(({codes = [], input}) => codes.filter((code) => /^Key/.test(code)).forEach((code) =>
            expect(input).toContain(code.slice(3))));
    });

    it("should be the same as in the documentation", () => {
        const text = fs.readFileSync(path.join(__dirname, "..", "docs", "ui-desktop.md"), "utf8");
        const table = text.split("<!-- controls -->")[1];
        const rows = table.trim().split("\n").slice(2).map((row) => row.split("|").slice(1, 4).map((cell) => cell.trim()));
        const expected = CONTROLS.reduce((all, {controls: some, title}) =>
            all.concat(some.map(({effect, input}) => [title, input, effect])), [] as string[][]);
        expect(rows).toEqual(expected);
    });
});
