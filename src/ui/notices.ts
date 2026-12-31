/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as Messages from '../messages';
import { Text as UntypedText } from '../text';

/*
 * Decides which of the simulation's announcements are shown, and for how long.
 *
 * The simulation repeats itself: as long as the city needs homes, it says so every minute or so. What is known already is
 * left out for a long while. Something that happened is different: it is news every time. Disasters also take
 * precedence, and stay longer.
 *
 * Everything but the repetitions is kept in the history, whether it was shown or not.
 */

const Text = UntypedText as any;

// Each gift is a subject of its own, as there is no other way to say which one it is
const GIFT_PREFIX = Messages.GIFT_EARNED + ': ';
export const getGiftSubject = (id: string) => GIFT_PREFIX + id;
const isGiftSubject = (subject: string) => subject.indexOf(GIFT_PREFIX) === 0;

export type NoticeKind = 'good' | 'neutral' | 'bad' | 'disaster';

export interface Announcement {
  subject: string;
  data?: {x?: number, y?: number, sprite?: {worldX: number, worldY: number}};
}

export interface Notice {
  subject: string;
  kind: NoticeKind;
  place: {x: number, y: number} | null;
  // What is reported moves: a monster, or a tornado
  sprite: {worldX: number, worldY: number} | null;
}

export interface HistoryEntry extends Notice {
  date: {year: number, month: number};
  count: number;
}

const SHOW_TIME = 5000;
const SHOW_TIME_DISASTER = 12000;
const SHORTEST_TIME = 2500;        // Time to read one before the next replaces it
// How long it takes before a lasting condition is worth mentioning again. Both must have passed since it was shown
const REPEAT_TIME = 60 * 1000;
const REPEAT_MONTHS = 12;
const DISASTER_SILENCE = 20 * 1000; // As in the original: no good or neutral news this soon after a disaster
const HISTORY_LENGTH = 100;

// What happened, as opposed to what is the case. Disasters and accidents belong here too
const EVENTS = [Messages.REACHED_CAPITAL, Messages.REACHED_CITY, Messages.REACHED_MEGALOPOLIS, Messages.REACHED_METROPOLIS,
                Messages.REACHED_TOWN, Messages.WELCOME];

const PRIORITIES: {[kind: string]: number} = {good: 1, neutral: 0, bad: 2, disaster: 3};

export function getNoticeKind(subject: string): NoticeKind | null {
  if (Messages.DISASTER_MESSAGES.indexOf(subject) !== -1 || Messages.CRASHES.indexOf(subject) !== -1) {
    return 'disaster';
  }
  return Text.goodMessages[subject] || isGiftSubject(subject) ? 'good' : Text.badMessages[subject] ? 'bad' :
         Text.neutralMessages[subject] ? 'neutral' : null;
}

// Does it report something that lasts, and is therefore repeated until the player does something about it?
export function isCondition(subject: string): boolean {
  return getNoticeKind(subject) !== 'disaster' && EVENTS.indexOf(subject) === -1 && !isGiftSubject(subject);
}

export class Notices {
  // Most recent first
  readonly history: HistoryEntry[] = [];
  current: Notice | null = null;
  // Called when one appears. Not when what it says is repeated while it is there
  onShown: (subject: string) => void = () => undefined;

  private next: Notice | null = null;
  private shownAt = 0;
  private endsAt = 0;
  private lastDisaster = -Infinity;
  private lastSeen: {[subject: string]: {month: number, time: number}} = {};
  private month = 0;

  constructor(private isOnMap: (x: number, y: number) => boolean) {}

  // Returns true if what is shown has changed
  announce({subject, data}: Announcement, date: {year: number, month: number}, now: number): boolean {
    const kind = getNoticeKind(subject);
    if (kind === null) {
      return false;
    }

    const hasPlace = data !== undefined && typeof data.x === 'number' && typeof data.y === 'number' &&
                     this.isOnMap(data.x, data.y);
    const place = hasPlace ? {x: (data as any).x, y: (data as any).y} : null;
    const notice: Notice = {kind, place, sprite: data && data.sprite || null, subject};
    this.month = date.year * 12 + date.month;
    const {current} = this;
    const isShown = current !== null && current.subject === subject;
    if (isCondition(subject) && this.wasSeenRecently(subject, now)) {
      if (isShown) {
        // It now refers to the latest place
        this.current = notice;
      }
      return isShown;
    }
    this.record(notice, date);

    if (kind === 'disaster') {
      this.lastDisaster = now;
    } else if (kind !== 'bad' && now - this.lastDisaster < DISASTER_SILENCE) {
      return false;
    }

    if (isShown) {
      // It happened again. It stays longer, and refers to the latest place
      this.current = notice;
      this.endsAt = Math.max(this.endsAt, now + getShowTime(kind));
      return true;
    }

    if (current === null || kind === 'disaster' ||
        (current.kind !== 'disaster' && now - this.shownAt >= SHORTEST_TIME)) {
      this.show(notice, now);
      return true;
    }

    if (this.next === null || PRIORITIES[kind] >= PRIORITIES[this.next.kind]) {
      this.next = notice;
    }
    return false;
  }

  // Is there, or was there just now, a disaster in the news?
  isDisasterRecent(now: number): boolean {
    return now - this.lastDisaster < DISASTER_SILENCE;
  }

  // Where to look now for what was reported: a monster moves about, as long as it is there
  locate({place, sprite}: Notice, sprites: any[]): {x: number, y: number} | null {
    return sprite !== null && sprites.indexOf(sprite) !== -1 ? {x: sprite.worldX, y: sprite.worldY} : place;
  }

  // Call regularly. Returns true if what is shown has changed
  advance(now: number): boolean {
    if (this.current === null) {
      return false;
    }

    const isOver = now >= this.endsAt;
    const mayBeReplaced = this.next !== null && this.current.kind !== 'disaster' && now - this.shownAt >= SHORTEST_TIME;
    if (!isOver && !mayBeReplaced) {
      return false;
    }

    this.dismiss(now);
    return true;
  }

  // Ends the current one, for example because the player pressed it
  dismiss(now: number) {
    this.current = null;

    if (this.next !== null) {
      this.show(this.next, now);
    }
  }

  private show(notice: Notice, now: number) {
    this.current = notice;
    this.next = null;
    this.shownAt = now;
    this.endsAt = now + getShowTime(notice.kind);
    this.lastSeen[notice.subject] = {month: this.month, time: now};
    this.onShown(notice.subject);
  }

  private wasSeenRecently(subject: string, now: number): boolean {
    const last = this.lastSeen[subject];
    return last !== undefined && (now - last.time < REPEAT_TIME || this.month - last.month < REPEAT_MONTHS);
  }

  private record(notice: Notice, date: {year: number, month: number}) {
    // The city's wishes come back all the time. One entry each will do. Disasters are listed one by one, except for
    // several reports in a row
    let count = 1;
    for (let i = 0; i < this.history.length; i++) {
      if (this.history[i].subject === notice.subject && (i === 0 || notice.kind !== 'disaster')) {
        count += this.history[i].count;
        this.history.splice(i, 1);
        break;
      }
    }

    this.history.unshift({...notice, count, date});
    this.history.length = Math.min(this.history.length, HISTORY_LENGTH);
  }
}


function getShowTime(kind: NoticeKind): number {
  return kind === 'disaster' ? SHOW_TIME_DISASTER : SHOW_TIME;
}
