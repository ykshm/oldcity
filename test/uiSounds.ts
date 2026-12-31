/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as fs from "fs";
import * as path from "path";
import { GIFTS } from "../src/giftTable";
import { ToolName } from "../src/ui/construction";
import { SoundLimiter, Sounds } from "../src/ui/sounds";
import { getSpeedCue, getToolCue, INSPECT_CUE, SoundName, SOUNDS } from "../src/ui/soundTable";

const NAMES = Object.keys(SOUNDS) as SoundName[];

describe("the table of sounds", () => {

    it("should give each tool the voice and speed of the original game", () => {
        const expected: Array<[ToolName, SoundName, number]> = [
            ["residential", "o", 1.4], ["commercial", "a", 1.4], ["industrial", "e", 1.4], ["fire", "o", 1.3],
            ["police", "e", 1.3], ["park", "a", 1.3], ["wire", "o", 1.2], ["rail", "o", 1], ["road", "e", 1],
            ["stadium", "o", 0.9], ["port", "e", 0.9], ["coal", "o", 0.75], ["nuclear", "e", 0.75],
            ["airport", "a", 0.5], ["bulldozer", "rumble", 1],
        ];
        expected.forEach(([tool, sound, speed]) => expect(getToolCue(tool)).toEqual({sound, speed}));
        expect(INSPECT_CUE).toEqual({sound: "e", speed: 2});
    });

    it("should have one for gifts", () => {
        GIFTS.forEach(({id}) => expect(getToolCue(id)).toEqual({sound: "a", speed: 1.3}));
        expect(getToolCue("landfill")).toEqual({sound: "a", speed: 1.3});
    });

    it("should tell how fast time goes by the pitch", () => {
        expect([0, 1, 2, 3].map(getSpeedCue).map(({speed}) => speed)).toEqual([0.9, 1.1, 1.2, 1.3]);
        expect(getSpeedCue(0).sound).toBe("boing");
    });

    it("should name files that exist, and all of them", () => {
        const files = fs.readdirSync(path.join(__dirname, "../sounds")).filter((file) => !/\.txt$/.test(file));
        expect(NAMES.map((name) => SOUNDS[name].file).sort()).toEqual(files.sort());
    });
});


describe("the limits on sounds", () => {

    it("should keep the same sound from being repeated too soon", () => {
        const limiter = new SoundLimiter();
        expect(limiter.admit("o", 10, 0.1)).toBe(true);
        expect(limiter.admit("o", 10.07, 0.1)).toBe(false);
        expect(limiter.admit("e", 10.07, 0.1)).toBe(true);
        // Counted from the one that was played
        expect(limiter.admit("o", 10.081, 0.1)).toBe(true);
    });

    it("should allow eight at once", () => {
        const limiter = new SoundLimiter();
        for (let i = 0; i < 8; i++) {
            expect(limiter.admit(NAMES[i % 2], i, i === 0 ? 9 : 100)).toBe(true);
        }
        expect(limiter.admit("oop", 8.9, 1)).toBe(false);
        expect(limiter.admit("oop", 9, 1)).toBe(true);
        expect(limiter.admit("uhuh", 9.1, 1)).toBe(false);
    });
});


describe("sounds", () => {

    class FakeContext {
        state = "suspended";
        currentTime = 0;
        destination = {};
        resume = jest.fn(() => {
            if (canResume) {
                this.state = "running";
            }
            return Promise.resolve();
        });
        suspend = jest.fn(() => {
            this.state = "suspended";
            return Promise.resolve();
        });
        close = jest.fn(() => {
            this.state = "closed";
            return Promise.resolve();
        });

        constructor() {
            contexts.push(this);
        }

        decodeAudioData(data: {name: string}, onDone: (buffer: any) => void, onFailed: () => void) {
            if (canDecode) {
                onDone({duration: 0.1, name: data.name});
            } else {
                onFailed();
            }
            return canDecode ? Promise.resolve() : Promise.reject(new Error("Undecodable"));
        }

        createBufferSource() {
            const source = {buffer: null as any, connect: () => undefined, playbackRate: {value: 1},
                            start: () => played.push([source.buffer.name, source.playbackRate.value])};
            return source;
        }

        createGain() {
            return {connect: () => undefined, disconnect: () => undefined, gain: {value: 1}};
        }
    }

    let contexts: FakeContext[];
    let played: Array<[string, number]>;
    let fetched: string[];
    let canResume: boolean;
    let canDecode: boolean;
    let status: number;

    const settle = async () => {
        for (let i = 0; i < 10; i++) {
            await Promise.resolve();
        }
    };
    // As when a city is opened
    const open = async (hasSounds = true) => {
        const settings = {hasSounds};
        const sounds = new Sounds(settings);
        sounds.unlock();
        sounds.load();
        await settle();
        return {settings, sounds};
    };

    beforeEach(() => {
        jest.useFakeTimers();
        contexts = [];
        played = [];
        fetched = [];
        canResume = canDecode = true;
        status = 200;
        (global as any).window = {
            AudioContext: FakeContext,
            fetch: (url: string) => {
                fetched.push(url);
                return status === 0 ? Promise.reject(new Error("Offline")) :
                    Promise.resolve({arrayBuffer: () => Promise.resolve({name: url}), ok: status === 200, status});
            },
            setTimeout,
        };
    });
    afterEach(() => {
        jest.useRealTimers();
        delete (global as any).window;
    });

    it("should be fetched once, and played", async () => {
        const {sounds} = await open();
        expect(contexts.length).toBe(1);
        expect(fetched.sort()).toEqual(NAMES.map((name) => `sounds/${SOUNDS[name].file}`).sort());
        sounds.load();
        sounds.unlock();
        expect(fetched.length).toBe(NAMES.length);
        expect(contexts.length).toBe(1);

        sounds.play({sound: "o", speed: 1.4});
        sounds.play({sound: "o", speed: 1.4});
        sounds.play({sound: "rumble", speed: 1});
        expect(played).toEqual([["sounds/o.wav", 1.4], ["sounds/rumble.wav", 1]]);
        jest.advanceTimersByTime(100);
        sounds.play({sound: "o", speed: 1});
        expect(played.length).toBe(3);
    });

    it("should wait for a press before starting", async () => {
        const sounds = new Sounds({hasSounds: true});
        sounds.load();
        sounds.unlock(false);
        sounds.play({sound: "o", speed: 1});
        expect(contexts.length).toBe(0);
        expect(fetched.length).toBe(0);
        sounds.unlock();
        await settle();
        sounds.play({sound: "o", speed: 1});
        expect(played.length).toBe(1);
    });

    it("should make and fetch nothing when turned off", async () => {
        const {settings, sounds} = await open(false);
        sounds.sleep();
        sounds.wake();
        sounds.unlock();
        sounds.play({sound: "o", speed: 1});
        jest.advanceTimersByTime(5000);
        await settle();
        expect(contexts.length).toBe(0);
        expect(fetched.length).toBe(0);

        sounds.setOn(true);
        expect(settings.hasSounds).toBe(true);
        await settle();
        sounds.play({sound: "o", speed: 1});
        expect(played.length).toBe(1);

        sounds.setOn(false);
        expect(settings.hasSounds).toBe(false);
        expect(contexts[0].close).toHaveBeenCalled();
        jest.advanceTimersByTime(1000);
        sounds.unlock();
        sounds.play({sound: "o", speed: 1});
        expect(contexts.length).toBe(1);
        expect(played.length).toBe(1);
    });

    it("should still arrive if turned off and on while being fetched", async () => {
        const sounds = new Sounds({hasSounds: true});
        sounds.unlock();
        sounds.load();
        sounds.setOn(false);
        sounds.setOn(true);
        await settle();
        sounds.play({sound: "o", speed: 1});
        expect(played.length).toBe(1);
    });

    it("should not be heard while not running, nor pile up", async () => {
        canResume = false;
        const {sounds} = await open();
        sounds.play({sound: "o", speed: 1});
        canResume = true;
        sounds.unlock(false);
        expect(played.length).toBe(0);
        sounds.play({sound: "o", speed: 1});
        expect(played.length).toBe(1);
    });

    it("should rest while the page is out of sight, and go on after", async () => {
        const {sounds} = await open();
        sounds.sleep();
        expect(contexts[0].state).toBe("suspended");
        sounds.unlock();
        sounds.play({sound: "o", speed: 1});
        expect(contexts[0].state).toBe("suspended");
        sounds.wake();
        expect(contexts[0].state).toBe("running");
        sounds.play({sound: "o", speed: 1});
        expect(played.length).toBe(1);

        // Its clock goes on, so it is fine
        sounds.unlock();
        contexts[0].currentTime = 0.5;
        jest.advanceTimersByTime(1000);
        sounds.unlock();
        jest.advanceTimersByTime(1000);
        expect(contexts.length).toBe(1);
    });

    it("should start afresh if stuck after coming back, but not forever", async () => {
        const {sounds} = await open();
        const press = () => {
            sounds.unlock(false);
            jest.advanceTimersByTime(1000);
        };
        sounds.sleep();
        sounds.wake();
        jest.advanceTimersByTime(5000);
        expect(contexts.length).toBe(1);
        // Said to be running, but the clock stands still
        press();
        expect(contexts.length).toBe(2);
        expect(contexts[0].state).toBe("closed");
        expect(fetched.length).toBe(NAMES.length);
        sounds.play({sound: "o", speed: 1});
        expect(played.length).toBe(1);

        // Doesn't even claim to be running
        canResume = false;
        sounds.sleep();
        sounds.wake();
        for (let i = 0; i < 6; i++) {
            press();
        }
        expect(contexts.length).toBe(4);
    });

    it("should do without files that can't be had, and try again later", async () => {
        for (const failure of [() => { status = 404; }, () => { status = 0; }, () => { canDecode = false; }]) {
            fetched = [];
            played = [];
            status = 200;
            canDecode = true;
            failure();
            const {sounds} = await open();
            sounds.play({sound: "o", speed: 1});
            expect(played.length).toBe(0);
            expect(fetched.length).toBe(NAMES.length);

            status = 200;
            canDecode = true;
            sounds.sleep();
            sounds.wake();
            await settle();
            sounds.play({sound: "o", speed: 1});
            expect(played.length).toBe(1);
        }
    });

    it("should do without a browser that can play them", async () => {
        const throwing = () => { throw new Error("Not allowed"); };
        for (const Context of [undefined, throwing]) {
            (global as any).window.AudioContext = Context;
            const {sounds} = await open();
            sounds.play({sound: "o", speed: 1});
            sounds.sleep();
            sounds.wake();
            sounds.setOn(false);
            sounds.setOn(true);
        }
        expect(fetched.length).toBe(0);

        // Everything about it fails
        (global as any).window.AudioContext = function(this: any) {
            this.state = "running";
            ["resume", "suspend", "close", "decodeAudioData", "createBufferSource"].forEach((name) => { this[name] = throwing; });
        };
        const broken = (await open()).sounds;
        broken.play({sound: "o", speed: 1});
        broken.sleep();
        broken.wake();
        broken.setOn(false);
        expect(played.length).toBe(0);
    });
});
