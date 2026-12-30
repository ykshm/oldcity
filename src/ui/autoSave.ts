/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * Decides when the city is saved while the game goes on. Saving takes long enough to make a moving map stutter, so it
 * waits until the map stands still, but not forever: a page that crashes loses whatever has not been saved.
 */

const INTERVAL = 30 * 1000;
const RETRY = 1000; // If the map is moving just when it's time to save
const LONGEST_DELAY = 10 * 1000; // After this the map may stutter
const AFTER_BUILDING = 3000; // Without building anything else

export class AutoSave {
  private timer: ReturnType<typeof setTimeout> | undefined = undefined;
  // When the save that is being waited for was first due. Null if there is none
  private due: number | null = null;
  // Is it only waiting for the player to stop building?
  private isAfterBuilding = false;
  private nextLook = 0;

  constructor(private readonly isMapMoving: () => boolean, private readonly save: () => void) {}

  // To save after the given time, instead of whenever it would have happened
  schedule(delay: number = INTERVAL) {
    this.isAfterBuilding = false;
    this.wait(delay);
  }

  // Something was built. Building one thing after another results in a single save
  scheduleAfterBuilding() {
    const isSooner = this.due !== null && this.nextLook <= performance.now() + AFTER_BUILDING;
    if (isSooner && !this.isAfterBuilding) {
      return;
    }
    this.isAfterBuilding = true;
    this.wait(AFTER_BUILDING);
  }

  cancel() {
    clearTimeout(this.timer);
    this.due = null;
    this.isAfterBuilding = false;
  }

  // Being asked again doesn't move the time after which nothing delays the save any more
  private wait(delay: number) {
    const now = performance.now();
    this.due = this.due === null ? now + delay : Math.min(this.due, now + delay);
    this.lookAt(Math.min(now + delay, this.due + LONGEST_DELAY));
  }

  private lookAt(time: number) {
    clearTimeout(this.timer);
    this.nextLook = time;
    this.timer = setTimeout(this.look, Math.max(0, time - performance.now()));
  }

  private look = () => {
    const now = performance.now();
    const latest = this.due as number + LONGEST_DELAY;
    if (now < latest && this.isMapMoving()) {
      // From here on it is saved as soon as possible, whatever else is built
      this.isAfterBuilding = false;
      this.lookAt(Math.min(now + RETRY, latest));
      return;
    }

    this.cancel();
    this.save();
    this.schedule();
  }
}
