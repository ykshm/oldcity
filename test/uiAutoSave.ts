/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { AutoSave } from "../src/ui/autoSave";

describe("automatic saving", () => {
    let isMoving: boolean;
    let saves: number[];
    let start: number;
    let autoSave: AutoSave;

    const wait = (seconds: number) => jest.advanceTimersByTime(1000 * seconds);
    const expectSaves = (...seconds: number[]) => {
        expect(saves.length).toBe(seconds.length);
        seconds.forEach((second, i) => expect(saves[i]).toBeCloseTo(second, 1));
    };

    beforeEach(() => {
        jest.useFakeTimers();
        isMoving = false;
        saves = [];
        start = performance.now();
        autoSave = new AutoSave(() => isMoving, () => saves.push((performance.now() - start) / 1000));
        autoSave.schedule();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("should happen every 30 seconds", () => {
        wait(95);
        expectSaves(30, 60, 90);
    });

    it("should wait until the map stands still", () => {
        wait(29);
        isMoving = true;
        wait(5.5);
        expectSaves();
        isMoving = false;
        wait(1);
        expectSaves(35);
        wait(30);
        expectSaves(35, 65);
    });

    it("should not wait for longer than 10 seconds", () => {
        isMoving = true;
        wait(39.9);
        expectSaves();
        wait(0.2);
        expectSaves(40);
        wait(40);
        expectSaves(40, 80);
    });

    it("should happen soon after a decision, or as soon as the map stands still", () => {
        wait(5);
        autoSave.schedule(400);
        wait(1);
        expectSaves(5.4);
        isMoving = true;
        autoSave.schedule(400);
        wait(3);
        expectSaves(5.4);
        isMoving = false;
        wait(1);
        expect(saves.length).toBe(2);
    });

    it("should keep to the first time it was due when asked again", () => {
        isMoving = true;
        wait(35);
        autoSave.schedule(400);
        wait(4.9);
        expectSaves();
        wait(0.2);
        expectSaves(40);
    });

    it("should happen 3 seconds after building", () => {
        wait(5);
        autoSave.scheduleAfterBuilding();
        wait(2.9);
        expectSaves();
        wait(0.2);
        expectSaves(8);
        wait(30);
        expectSaves(8, 38);
    });

    it("should happen once when building one thing after another", () => {
        for (let i = 0; i < 5; i++) {
            wait(1);
            autoSave.scheduleAfterBuilding();
        }
        wait(20);
        expectSaves(8);
    });

    it("should not be put off forever by building", () => {
        for (let i = 0; i < 13; i++) {
            wait(1);
            autoSave.scheduleAfterBuilding();
        }
        wait(1.1);
        // First due after 4 seconds
        expectSaves(14);
    });

    it("should wait after building too while the map is moving, for up to 10 seconds", () => {
        autoSave.scheduleAfterBuilding();
        isMoving = true;
        wait(12.9);
        expectSaves();
        wait(0.2);
        expectSaves(13);
    });

    it("should not be put off by building if it is about to happen", () => {
        wait(29);
        autoSave.scheduleAfterBuilding();
        wait(1.1);
        expectSaves(30);
        autoSave.schedule(400);
        autoSave.scheduleAfterBuilding();
        wait(0.5);
        expectSaves(30, 30.5);
    });

    it("should not be put off by building if it is overdue", () => {
        isMoving = true;
        autoSave.scheduleAfterBuilding();
        wait(3.5);
        autoSave.scheduleAfterBuilding();
        isMoving = false;
        wait(0.6);
        expectSaves(4);
    });

    it("should stop when told to", () => {
        autoSave.scheduleAfterBuilding();
        autoSave.cancel();
        wait(100);
        expectSaves();
        autoSave.schedule();
        wait(31);
        expectSaves(130);
    });
});
