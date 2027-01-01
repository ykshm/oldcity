/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as fs from "fs";
import * as path from "path";
import { GIFT_BUILDINGS } from "../src/giftTable";
import * as Messages from "../src/messages";
import { Random } from "../src/random";
import { Camera } from "../src/ui/camera";
import { Construction, ToolName } from "../src/ui/construction";
import { getEventCue, getNoticeCues } from "../src/ui/eventSounds";
import { Notices } from "../src/ui/notices";
import { SoundLimiter, Sounds } from "../src/ui/sounds";
import { Cue, getSpeedCue, getToolCue, INSPECT_CUE, SoundName, SOUNDS } from "../src/ui/soundTable";
const { GameMap } = require("../src/gameMap.js");
const { SpriteManager } = require("../src/spriteManager.js");
const SpriteConstants = require("../src/spriteConstants");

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
        GIFT_BUILDINGS.forEach(({id}) => expect(getToolCue(id)).toEqual({sound: "a", speed: 1.3}));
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

    it("should treat different sounds of the same moment as such, and the same one as one", () => {
        const limiter = new SoundLimiter();
        const names: SoundName[] = ["explosion-high", "explosion-high", "explosion-low", "siren", "explosion-high"];
        expect(names.map((name) => limiter.admit(name, 5, 2))).toEqual([true, false, true, true, false]);
    });

    it("should have the agreed gaps", () => {
        const gaps: {[name: string]: number} = {
            "explosion-high": 0.15, "heavytraffic": 20, "honkhonk-high": 20, "honkhonk-low": 20, "honkhonk-med": 20,
            "monster": 3, "siren": 10,
        };
        Object.keys(gaps).forEach((name) => {
            const limiter = new SoundLimiter();
            expect(limiter.admit(name as SoundName, 100, 0.1)).toBe(true);
            expect(limiter.admit(name as SoundName, 100 + gaps[name] - 0.01, 0.1)).toBe(false);
            expect(limiter.admit(name as SoundName, 100 + gaps[name] + 0.01, 0.1)).toBe(true);
        });
        // The length of the original, in seconds
        expect(SOUNDS["explosion-low"].gap).toBeGreaterThan(5.14);
    });

    it("should make room for what matters more", () => {
        const limiter = new SoundLimiter();
        const stopped: string[] = [];
        const admit = (name: SoundName, now: number) => limiter.admit(name, now, 100, () => stopped.push(name));
        expect([admit("siren", 0), admit("honkhonk-med", 1), admit("honkhonk-high", 2), admit("explosion-low", 3)])
            .toEqual([true, true, true, true]);
        for (let i = 0; i < 4; i++) {
            expect(admit("rumble", 4 + i)).toBe(true);
        }

        // It is full. Vehicles don't replace each other
        expect(admit("heavytraffic", 10)).toBe(false);
        expect(stopped).toEqual([]);
        // They go first, then the news
        expect(admit("monster", 10)).toBe(true);
        expect(stopped).toEqual(["honkhonk-med"]);
        expect(admit("explosion-high", 10)).toBe(true);
        expect(admit("explosion-high", 11)).toBe(true);
        expect(admit("o", 12)).toBe(true);
        expect(stopped).toEqual(["honkhonk-med", "honkhonk-high", "siren", "monster"]);
        // Nothing but explosions and what the player does
        expect(admit("explosion-high", 13)).toBe(false);
        expect(admit("siren", 13)).toBe(false);
        expect(stopped.length).toBe(4);
    });
});


describe("the sounds of events", () => {
    const {SOUND_EXPLOSIONHIGH, SOUND_EXPLOSIONLOW, SOUND_HEAVY_TRAFFIC, SOUND_HONKHONK, SOUND_MONSTER} = Messages;
    const describeCues = (cues: Cue[]) => cues.map(({sound, speed}) => `${sound} ${speed}`).join();
    const DATE = {month: 0, year: 1900};

    const makeCamera = () => {
        const camera = new Camera(120, 100);
        camera.setViewport({bottom: 600, height: 667, left: 0, right: 375, top: 50, width: 375});
        camera.tileSize = 16;
        camera.centreOn(60, 50);
        return camera;
    };
    const makeSprite = (x: number, y: number) =>
        ({frame: 1, type: 4, width: 48, x: x * 16, xOffset: -24, y: y * 16, yOffset: -24}) as any;

    afterEach(() => jest.restoreAllMocks());

    it("should be asked for in messages that differ from all others", () => {
        const values = Object.keys(Messages).map((name) => (Messages as any)[name]).filter((v) => typeof v === "string");
        [SOUND_EXPLOSIONHIGH, SOUND_EXPLOSIONLOW, SOUND_HEAVY_TRAFFIC, SOUND_HONKHONK, SOUND_MONSTER].forEach((message) =>
            expect(values.filter((value) => value === message).length).toBe(1));
    });

    it("should be those of the original game", () => {
        jest.spyOn(Math, "random").mockReturnValue(0);
        const expected: {[subject: string]: string} = {
            [Messages.EARTHQUAKE]: "explosion-low 1,siren 1",
            [Messages.FIRE_REPORTED]: "siren 1",
            [Messages.HELICOPTER_CRASHED]: "siren 1",
            [Messages.HIGH_CRIME]: "siren 1",
            [Messages.MONSTER_SIGHTED]: "monster 0.7",
            [Messages.NUCLEAR_MELTDOWN]: "explosion-high 1,explosion-low 1,siren 1",
            [Messages.PLANE_CRASHED]: "siren 1",
            [Messages.SHIP_CRASHED]: "siren 1",
            [Messages.TORNADO_SIGHTED]: "siren 1",
            [Messages.TRAFFIC_JAMS]: "honkhonk-med 1",
            [Messages.TRAIN_CRASHED]: "siren 1",
        };
        // Floods, explosions and heavy traffic seen from the helicopter among them have none
        Object.keys(Messages).map((name) => (Messages as any)[name]).filter((m) => typeof m === "string")
            .forEach((subject) => expect([subject, describeCues(getNoticeCues(subject))])
                .toEqual([subject, expected[subject] || ""]));
    });

    it("should vary the horns of a jam, and the monster, without the numbers of the simulation", () => {
        const random = jest.spyOn(Math, "random");
        const forSimulation = Object.keys(Random).map((name) => jest.spyOn(Random as any, name));
        const getJam = (...numbers: number[]) => {
            numbers.forEach((n) => random.mockReturnValueOnce(n));
            return describeCues(getNoticeCues(Messages.TRAFFIC_JAMS));
        };
        expect(getJam(0.16)).toBe("honkhonk-med 1");
        expect(getJam(0.17, 0.16)).toBe("honkhonk-low 1");
        expect(getJam(0.17, 0.17, 0.16)).toBe("honkhonk-high 1");
        expect(getJam(0.17, 0.17, 0.17)).toBe("");

        [[0, 0.7], [0.5, 0.9], [1, 1.1]].forEach(([n, speed]) => {
            random.mockReturnValueOnce(n).mockReturnValueOnce(n);
            expect((getEventCue(SOUND_MONSTER, null, makeCamera()) as Cue).speed).toBeCloseTo(speed);
            expect(getNoticeCues(Messages.MONSTER_SIGHTED)[0].speed).toBeCloseTo(speed);
        });
        expect(forSimulation.length).toBeGreaterThan(0);
        forSimulation.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    });

    it("should come from ships and helicopters only while they are in view", () => {
        const camera = makeCamera();
        const {bottom, left, right, top} = camera.getClearArea();
        const first = camera.screenToMap(left, top);
        const last = camera.screenToMap(right, bottom);
        const sounds: Array<[string, string]> = [[SOUND_HONKHONK, "honkhonk-low"], [SOUND_HEAVY_TRAFFIC, "heavytraffic"]];
        sounds.forEach(([message, sound]) => {
            const hear = (x: number, y: number) => getEventCue(message, makeSprite(x, y), camera);
            expect(hear(60, 50)).toEqual({sound, speed: 1});
            // Half of it reaches one and a half tiles further
            expect(hear(first.x - 1.4, 50)).not.toBeNull();
            expect(hear(first.x - 1.6, 50)).toBeNull();
            expect(hear(last.x + 1.6, 50)).toBeNull();
            expect(hear(60, first.y - 1.6)).toBeNull();
            expect(hear(60, last.y + 1.4)).not.toBeNull();
            expect(hear(60, last.y + 1.6)).toBeNull();
            // Behind the tools
            camera.bottomInset = 100;
            expect(hear(60, last.y + 1.4)).toBeNull();
            camera.bottomInset = 0;
        });
        // The others are heard from anywhere
        expect(getEventCue(SOUND_EXPLOSIONHIGH, makeSprite(1, 1), camera)).toEqual({sound: "explosion-high", speed: 1});
        expect(getEventCue(SOUND_EXPLOSIONLOW, null, camera)).toEqual({sound: "explosion-low", speed: 1});
        expect((getEventCue(SOUND_MONSTER, makeSprite(1, 1), camera) as Cue).sound).toBe("monster");
        expect(getEventCue(Messages.FUNDS_CHANGED, makeSprite(60, 50), camera)).toBeNull();
    });

    it("should be passed on for every sprite, and tell which one it was", () => {
        const manager = new SpriteManager(new GameMap(120, 100));
        const heard: any[] = [];
        Messages.SPRITE_SOUNDS.forEach((message) =>
            manager.addEventListener(message, (value: any) => heard.push([message, value.sprite])));
        const ship = manager.makeSprite(SpriteConstants.SPRITE_SHIP, 100, 100);
        const monster = manager.makeSprite(SpriteConstants.SPRITE_MONSTER, 100, 100);
        const copter = manager.makeSprite(SpriteConstants.SPRITE_HELICOPTER, 100, 100);
        ship._emitEvent(SOUND_HONKHONK);
        monster._emitEvent(SOUND_MONSTER);
        copter._emitEvent(SOUND_HEAVY_TRAFFIC);
        expect(heard).toEqual([[SOUND_HONKHONK, ship], [SOUND_MONSTER, monster], [SOUND_HEAVY_TRAFFIC, copter]]);

        manager.spriteList = [];
        manager.makeExplosion(50, 50);
        const [explosion] = manager.spriteList;
        manager.moveObjects({});
        manager.moveObjects({});
        expect(heard.slice(3)).toEqual([[SOUND_EXPLOSIONHIGH, explosion]]);
    });

    it("should tell the explosions of buildings apart by size", () => {
        const map = new GameMap(120, 100);
        const budget = {spend: (amount: number) => { budget.totalFunds -= amount; }, totalFunds: 100000};
        const construction = new Construction(map, budget);
        const heard: string[] = [];
        construction.onSound = (message) => heard.push(message);
        const blowUp = (tool: ToolName, x: number, y: number, funds = 100000): string[] => {
            construction.build(tool, [{x, y}]);
            expect(construction.preview("bulldozer", [{x, y}]).buildCount).toBeGreaterThan(0);
            // Neither building nor a mere preview is heard
            expect(heard).toEqual([]);
            budget.totalFunds = funds;
            construction.build("bulldozer", [{x, y}]);
            budget.totalFunds = 100000;
            return heard.splice(0);
        };

        expect(blowUp("residential", 10, 10)).toEqual([SOUND_EXPLOSIONHIGH]);
        expect(blowUp("stadium", 20, 10)).toEqual([SOUND_EXPLOSIONLOW]);
        expect(blowUp("airport", 30, 10)).toEqual([SOUND_EXPLOSIONHIGH, SOUND_EXPLOSIONLOW]);
        expect(blowUp("road", 40, 10)).toEqual([]);
        // There is no money to blow it up
        expect(blowUp("commercial", 50, 10, 0)).toEqual([]);
    });

    it("should only accompany announcements that appear", () => {
        const notices = new Notices(() => true);
        const shown: string[] = [];
        notices.onShown = (subject) => shown.push(subject);
        const announce = (subject: string, now: number) => notices.announce({subject}, DATE, now);

        announce(Messages.HIGH_CRIME, 0);
        expect(shown).toEqual([Messages.HIGH_CRIME]);
        // It is there already
        expect(announce(Messages.HIGH_CRIME, 100)).toBe(true);
        expect(shown.length).toBe(1);
        // Has to wait for its turn
        announce(Messages.TRAFFIC_JAMS, 200);
        expect(shown.length).toBe(1);
        notices.advance(2500);
        expect(shown.slice(1)).toEqual([Messages.TRAFFIC_JAMS]);
        notices.advance(10000);
        // Known already
        announce(Messages.HIGH_CRIME, 11000);
        expect(notices.current).toBeNull();
        expect(shown.length).toBe(2);

        announce(Messages.FIRE_REPORTED, 20000);
        // One after another, as long as it is shown: once is enough
        announce(Messages.FIRE_REPORTED, 25000);
        // A disaster comes first
        announce(Messages.TRAFFIC_JAMS, 26000);
        expect(shown.slice(2)).toEqual([Messages.FIRE_REPORTED]);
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
                            stop: () => stopped.push(source.buffer.name),
                            start: () => played.push([source.buffer.name, source.playbackRate.value])};
            return source;
        }

        createGain() {
            return {connect: () => undefined, disconnect: () => undefined, gain: {value: 1}};
        }
    }

    let contexts: FakeContext[];
    let played: Array<[string, number]>;
    let stopped: string[];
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
        stopped = [];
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

    it("should end the horn of a ship for an explosion", async () => {
        const {sounds} = await open();
        const at = (now: number) => jest.spyOn(performance, "now").mockReturnValue(now);
        at(1000);
        (["honkhonk-low", "a", "e", "o", "oop", "rumble", "sorry", "uhuh"] as SoundName[])
            .forEach((sound) => sounds.play({sound, speed: 1}));
        expect(stopped).toEqual([]);
        sounds.play({sound: "siren", speed: 1});
        expect(stopped).toEqual(["sounds/honkhonk-low.mp3"]);
        sounds.play({sound: "explosion-high", speed: 1});
        expect(stopped).toEqual(["sounds/honkhonk-low.mp3", "sounds/siren.mp3"]);
        expect(played[played.length - 1]).toEqual(["sounds/explosion-high.mp3", 1]);
        sounds.play({sound: "monster", speed: 1});
        expect(played.length).toBe(10);
        jest.restoreAllMocks();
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
