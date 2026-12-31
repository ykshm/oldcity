/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { preferences } from './preferences';
import { Cue, SoundName, SOUNDS } from './soundTable';

/*
 * Plays the sounds. The game must be playable without them, so nothing that goes wrong here gets out.
 *
 * Browsers stay silent until the player has pressed something, and on iOS fall silent again whenever the page was out of
 * sight. navigator.audioSession is left alone on purpose: as it is, the phone's silent switch works, and music from other
 * apps plays on.
 */

const MOST_AT_ONCE = 8;
const CLOCK_WAIT = 1000; // ms after which the clock of the sounds must have moved
// For each time the page comes back, in case it is something else that keeps them from working
const MOST_REPLACEMENTS = 2;

const ignore = () => undefined;

interface Playing {
  end: number;
  priority: number;
  stop: () => void;
}

// Decides whether a sound may join in, and ends another for it if need be. Times are in seconds, from any moment on
export class SoundLimiter {
  private starts: {[name: string]: number} = {};
  private playing: Playing[] = [];

  admit(name: SoundName, now: number, duration: number, stop: () => void = ignore): boolean {
    const {gap, priority} = SOUNDS[name];
    if (now - this.starts[name] < gap) {
      return false;
    }

    this.playing = this.playing.filter(({end}) => end > now);
    if (this.playing.length >= MOST_AT_ONCE) {
      // The oldest of the least important
      const least = this.playing.reduce((a, b) => b.priority < a.priority ? b : a);
      if (least.priority >= priority) {
        return false;
      }
      this.playing.splice(this.playing.indexOf(least), 1);
      least.stop();
    }

    this.starts[name] = now;
    this.playing.push({end: now + duration, priority, stop});
    return true;
  }
}


type Files = {[name in SoundName]?: 'loading' | AudioBuffer};

const NAMES = Object.keys(SOUNDS) as SoundName[];

// Some of what is asked of the browser takes time. Older versions don't tell how it went
function attempt(run: () => Promise<unknown> | void) {
  try {
    const result = run();
    if (result) {
      result.then(ignore, ignore);
    }
  } catch (e) {
    // Then there is no sound
  }
}


export class Sounds {
  private context: AudioContext | null = null;
  private files: Files = {};
  private limiter = new SoundLimiter();
  private isWanted = false; // By now, there is a city to play them for
  private isAsleep = false;
  // It may claim to be running and yet be stuck, until its clock has been seen to move
  private isSuspect = false;
  private isWatching = false;
  private replacementsLeft = MOST_REPLACEMENTS;

  constructor(private settings: {hasSounds: boolean}) {}

  get isOn(): boolean {
    return this.settings.hasSounds;
  }

  // Must be called while the player presses something
  setOn(isOn: boolean) {
    this.settings.hasSounds = isOn;
    if (isOn) {
      this.unlock();
      this.load();
    } else {
      this.discard();
    }
  }

  // To be called whenever the player presses something: only then does the browser let sounds begin. The end of a touch may
  // be that of a mere movement, which isn't good enough to start from nothing
  unlock(canStart = true) {
    if (!this.isOn || this.isAsleep) {
      return;
    }

    if (this.context === null) {
      if (canStart) {
        this.start();
      }
    } else if (this.context.state !== 'running' || this.isSuspect) {
      this.resume();
      this.watch();
    }
  }

  // Fetches the sounds, or those that are still missing
  load() {
    this.isWanted = true;
    const {context} = this;
    if (!this.isOn || context === null) {
      return; // start() comes back to this
    }

    NAMES.filter((name) => this.files[name] === undefined).forEach((name) => {
      this.files[name] = 'loading';
      // Another attempt is made when the page comes back
      const fail = () => {
        if (this.files[name] === 'loading') {
          this.files[name] = undefined;
        }
      };
      try {
        window.fetch('sounds/' + SOUNDS[name].file).then((response) => {
          if (!response.ok) {
            throw new Error(String(response.status));
          }
          return response.arrayBuffer();
        }).then((data) => {
          // Older versions of Safari only know this way of passing on the result
          attempt(() => context.decodeAudioData(data, (buffer) => { this.files[name] = buffer; }, fail));
        }).catch(fail);
      } catch (e) {
        fail();
      }
    });
  }

  play({sound, speed}: Cue) {
    const {context} = this;
    const buffer = this.files[sound];
    let source: AudioBufferSourceNode | null = null;
    const stop = () => attempt(() => {
      if (source !== null) {
        source.stop();
      }
    });
    // While it isn't running, sounds would pile up and all be heard at once later
    if (!this.isOn || this.isAsleep || context === null || context.state !== 'running' || buffer === undefined ||
        buffer === 'loading' || !this.limiter.admit(sound, performance.now() / 1000, buffer.duration / speed, stop)) {
      return;
    }

    attempt(() => {
      source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = speed;
      gain.gain.value = SOUNDS[sound].volume;
      source.connect(gain);
      gain.connect(context.destination);
      source.onended = () => gain.disconnect();
      source.start();
    });
  }

  // The page is out of sight
  sleep() {
    this.isAsleep = true;
    const {context} = this;
    if (context !== null) {
      attempt(() => context.suspend());
    }
  }

  // It is back
  wake() {
    if (!this.isAsleep) {
      return;
    }
    this.isAsleep = false;
    this.replacementsLeft = MOST_REPLACEMENTS;
    if (this.context !== null) {
      this.isSuspect = true;
      this.resume();
    }
    if (this.isWanted) {
      this.load();
    }
  }

  private start() {
    try {
      const Context = (window as any).AudioContext || (window as any).webkitAudioContext;
      this.context = new Context() as AudioContext;
    } catch (e) {
      return;
    }
    this.resume();
    if (this.isWanted) {
      this.load();
    }
  }

  private resume() {
    const context = this.context as AudioContext;
    attempt(() => context.resume());
  }

  private discard() {
    const {context} = this;
    this.context = null;
    this.isSuspect = false;
    if (context !== null) {
      attempt(() => context.close());
    }
    // What is on its way was to be decoded by this one
    NAMES.filter((name) => this.files[name] === 'loading').forEach((name) => { this.files[name] = undefined; });
  }

  // Opened from the home screen, iOS has been reported to never let the sounds go on after the page was out of sight:
  // resume() does nothing, or it says "running" while time stands still for them (WebKit bugs 291892 and 263627).
  // Starting afresh may help
  private watch() {
    const {context} = this;
    if (this.isWatching || context === null) {
      return;
    }

    this.isWatching = true;
    const time = context.currentTime;
    window.setTimeout(() => {
      this.isWatching = false;
      if (this.context !== context || this.isAsleep) {
        return;
      }
      if (context.currentTime !== time) {
        this.isSuspect = false;
      } else if (this.replacementsLeft > 0) {
        this.replacementsLeft--;
        this.discard();
        this.start();
      }
    }, CLOCK_WAIT);
  }
}

export const sounds = new Sounds(preferences);


// Every press is an opportunity to get the sounds going. It comes before whatever the press is for
export function installSounds() {
  window.addEventListener('click', () => sounds.unlock(), true);
  // The map makes no clicks
  window.addEventListener('touchend', () => sounds.unlock(false), true);

  const update = () => document.visibilityState === 'hidden' ? sounds.sleep() : sounds.wake();
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', () => sounds.sleep());
  window.addEventListener('pageshow', update);
}
