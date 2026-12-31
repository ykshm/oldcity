/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { getGift, GiftId } from '../giftTable';
import { ToolName } from './construction';

/*
 * Which sounds there are, and what they are for. The original game's choices, see docs/sound-survey.md
 */

export type SoundName = 'a' | 'boing' | 'e' | 'o' | 'oop' | 'rumble' | 'sorry' | 'uhuh';

export interface Sound {
  file: string; // In sounds/
  // They were recorded at very different levels
  volume: number;
  // Seconds from one start to the next. Sooner than that, it isn't played again
  gap: number;
}

export interface Cue {
  sound: SoundName;
  // 2 plays it in half the time, and an octave higher
  speed: number;
}

const PRESS_GAP = 0.08;

export const SOUNDS: {[name in SoundName]: Sound} = {
  a: {file: 'a.wav', gap: PRESS_GAP, volume: 1.15},
  boing: {file: 'boing.wav', gap: PRESS_GAP, volume: 0.45},
  e: {file: 'e.wav', gap: PRESS_GAP, volume: 2},
  o: {file: 'o.wav', gap: PRESS_GAP, volume: 1.6},
  oop: {file: 'oop.wav', gap: PRESS_GAP, volume: 0.6},
  rumble: {file: 'rumble.wav', gap: PRESS_GAP, volume: 1.15},
  sorry: {file: 'sorry.wav', gap: PRESS_GAP, volume: 0.5},
  uhuh: {file: 'uhuh.wav', gap: PRESS_GAP, volume: 0.35},
};

const TOOL_CUES: {[tool in Exclude<ToolName, GiftId>]: Cue} = {
  airport: {sound: 'a', speed: 0.5},
  bulldozer: {sound: 'rumble', speed: 1},
  coal: {sound: 'o', speed: 0.75},
  commercial: {sound: 'a', speed: 1.4},
  fire: {sound: 'o', speed: 1.3},
  industrial: {sound: 'e', speed: 1.4},
  nuclear: {sound: 'e', speed: 0.75},
  park: {sound: 'a', speed: 1.3},
  police: {sound: 'e', speed: 1.3},
  port: {sound: 'e', speed: 0.9},
  rail: {sound: 'o', speed: 1},
  residential: {sound: 'o', speed: 1.4},
  road: {sound: 'e', speed: 1},
  stadium: {sound: 'o', speed: 0.9},
  wire: {sound: 'o', speed: 1.2},
};

// Not in the original game
const GIFT_CUE: Cue = {sound: 'a', speed: 1.3};

export const INSPECT_CUE: Cue = {sound: 'e', speed: 2};
export const CANCEL_CUE: Cue = {sound: 'oop', speed: 1};
export const CLEAR_FIRST_CUE: Cue = {sound: 'uhuh', speed: 1};
export const NO_MONEY_CUE: Cue = {sound: 'sorry', speed: 1};

// Something was built with this tool
export const getToolCue = (tool: ToolName): Cue =>
  getGift(tool) !== null ? GIFT_CUE : TOOL_CUES[tool as Exclude<ToolName, GiftId>];

// Time was stopped (0), or set going slowly (1) to fast (3)
export const getSpeedCue = (speed: number): Cue =>
  ({sound: 'boing', speed: speed === 0 ? 0.9 : (100 + 10 * speed) / 100});
