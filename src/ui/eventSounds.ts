/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as Messages from '../messages';
import { Camera, TILE_PIXELS } from './camera';
import { Sprite } from './mapView';
import { Cue, SoundName } from './soundTable';

/*
 * What is heard when something happens in the city by itself. The original game's choices, see docs/sound-survey.md
 *
 * Chance plays a part in some. That must be Math.random: the numbers of Random belong to the simulation.
 */

const asRecorded = (sound: SoundName): Cue => ({sound, speed: 1});

const EXPLOSION_HIGH = asRecorded('explosion-high');
const EXPLOSION_LOW = asRecorded('explosion-low');
const SIREN = asRecorded('siren');

const getMonsterCue = (): Cue => ({sound: 'monster', speed: 0.7 + 0.4 * Math.random()});

// Each has a chance of one in six if those before had no luck. More often than not, there is nothing to hear
function getJamCues(): Cue[] {
  const horns: SoundName[] = ['honkhonk-med', 'honkhonk-low', 'honkhonk-high'];
  for (const horn of horns) {
    if (Math.random() < 1 / 6) {
      return [asRecorded(horn)];
    }
  }
  return [];
}


// For one of the messages that ask for a sound
export function getEventCue(message: string, sprite: Sprite | null, camera: Camera): Cue | null {
  switch (message) {
    case Messages.SOUND_EXPLOSIONHIGH: return EXPLOSION_HIGH;
    case Messages.SOUND_EXPLOSIONLOW: return EXPLOSION_LOW;
    case Messages.SOUND_MONSTER: return getMonsterCue();
    // Those would be a riddle to who can't see the ship or helicopter
    case Messages.SOUND_HONKHONK: return isInView(sprite, camera) ? asRecorded('honkhonk-low') : null;
    case Messages.SOUND_HEAVY_TRAFFIC: return isInView(sprite, camera) ? asRecorded('heavytraffic') : null;
    default: return null;
  }
}

function isInView(sprite: Sprite | null, camera: Camera): boolean {
  if (sprite === null) {
    return false;
  }
  const left = (sprite.x + sprite.xOffset) / TILE_PIXELS;
  const top = (sprite.y + sprite.yOffset) / TILE_PIXELS;
  const size = sprite.width / TILE_PIXELS;
  return camera.isInView({bottom: top + size, left, right: left + size, top});
}


// For an announcement that appears on the screen
export function getNoticeCues(subject: string): Cue[] {
  switch (subject) {
    case Messages.TRAFFIC_JAMS:
      return getJamCues();
    case Messages.FIRE_REPORTED:
    case Messages.HELICOPTER_CRASHED:
    case Messages.HIGH_CRIME:
    case Messages.PLANE_CRASHED:
    case Messages.SHIP_CRASHED:
    case Messages.TORNADO_SIGHTED:
    case Messages.TRAIN_CRASHED:
      return [SIREN];
    case Messages.EARTHQUAKE:
      return [EXPLOSION_LOW, SIREN];
    case Messages.MONSTER_SIGHTED:
      return [getMonsterCue()];
    case Messages.NUCLEAR_MELTDOWN:
      return [EXPLOSION_HIGH, EXPLOSION_LOW, SIREN];
    default:
      return [];
  }
}
