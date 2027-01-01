/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Area } from './camera';
import { City, Demand } from './city';
import { byId, setText, setVisible } from './dom';
import { Notice, NoticeKind } from './notices';
import { strings } from './strings';

/*
 * The bar with the figures at the top, the line below it in which announcements appear, and the pause button.
 */

// The largest demand the simulation reports (see valves.js)
const DEMAND_RANGES = [2000, 1500, 1500];
const DEMAND_BAR_HEIGHT = 12; // px either side of the axis
const NOTICE_TIME = 3000;
// The button to go to a place may appear just where the player was about to press the map
const GUARD_TIME = 400; // ms

export interface HudListener {
  onPause(): void;
  onMenu(): void;
  // The figures at the top were pressed
  onFigures(): void;
  // The button in the announcement was pressed
  onNotice(): void;
}

// The heights of the three bars, up to the given one. Negative if there is too much already
export function getDemandBars({residential, commercial, industrial}: Demand, largest: number): number[] {
  return [residential, commercial, industrial].map((value, i) => Math.round(value / DEMAND_RANGES[i] * largest));
}

export const describeDemand = (heights: number[]): string => strings.demandSummary(heights.map((height) =>
  height > 0 ? strings.demandHigh : height < 0 ? strings.demandLow : strings.demandNone));

export class Hud {
  private funds = byId('funds');
  private date = byId('date');
  private population = byId('population');
  private paused = byId('paused');
  private demand = byId('demand');
  private demandBars = Array.prototype.slice.call(document.querySelectorAll('#demand .bar')) as HTMLElement[];
  private pauseButton = byId('pauseButton');
  private notice = byId('notice');
  private noticeText = byId('noticeText');
  private noticeTimer = 0;
  private noticeArea: Area | null = null;
  private offeredAt = 0;
  // An answer to something the player did. For a moment, it hides the simulation's announcement
  private answer: string | null = null;
  private announcement: Notice | null = null;

  constructor(private city: City, listener: HudListener) {
    this.pauseButton.addEventListener('click', () => listener.onPause());
    byId('menuButton').addEventListener('click', () => listener.onMenu());
    byId('figures').addEventListener('click', () => listener.onFigures());

    byId('noticeAction').addEventListener('click', () => {
      if (performance.now() - this.offeredAt >= GUARD_TIME) {
        listener.onNotice();
      }
    });

    this.update();
  }

  update() {
    const {city} = this;
    const date = city.date;

    setText(this.funds, strings.funds(city.funds));
    // Seven digits and more need a smaller font, to leave room for the rest
    this.funds.classList.toggle('long', city.funds >= 1000000);
    setText(this.date, strings.date(date.year, date.month));
    setText(this.population, strings.population(city.population));
    setVisible(this.paused, city.isPaused);

    this.pauseButton.classList.toggle('isPaused', city.isPaused);
    this.pauseButton.setAttribute('aria-label', city.isPaused ? strings.resume : strings.pause);

    this.updateDemand();
  }

  dispose() {
    window.clearTimeout(this.noticeTimer);
  }

  // Answers something the player did
  showNotice(text: string, duration: number = NOTICE_TIME) {
    window.clearTimeout(this.noticeTimer);
    this.answer = text;
    this.noticeTimer = window.setTimeout(() => {
      this.answer = null;
      this.updateNotice();
    }, duration);
    this.updateNotice();
  }

  // Shows what the simulation has to say. Null if nothing
  showAnnouncement(notice: Notice | null) {
    this.announcement = notice;
    this.updateNotice();
  }

  // Where on the screen the announcement is, or null if there is none. An answer to the player doesn't count: it is
  // about what the player is doing
  getAnnouncementArea(): Area | null {
    if (this.answer !== null || this.announcement === null) {
      return null;
    }
    if (this.noticeArea === null) {
      const {bottom, left, right, top} = this.notice.getBoundingClientRect();
      this.noticeArea = {bottom, left, right, top};
    }
    return this.noticeArea;
  }

  // The size of the screen has changed
  forgetLayout() {
    this.noticeArea = null;
  }

  // Hides the announcement for as long as it covers something more important
  setInTheWay(isInTheWay: boolean) {
    this.notice.classList.toggle('isInTheWay', isInTheWay);
  }

  private updateNotice() {
    const {announcement, answer, notice} = this;
    const isShown = answer !== null || announcement !== null;
    const wasShown = notice.classList.contains('isShown');
    notice.classList.toggle('isShown', isShown);
    this.noticeArea = null;
    if (!isShown) {
      // The text stays while it fades
      return;
    }

    const kind: NoticeKind = answer === null && announcement !== null ? announcement.kind : 'neutral';
    const hasPlace = answer === null && announcement !== null && announcement.place !== null;
    if (hasPlace && !(notice.classList.contains('hasPlace') && wasShown)) {
      this.offeredAt = performance.now();
    }
    setText(this.noticeText, answer !== null ? answer : strings.announcements[(announcement as Notice).subject]);
    ['good', 'neutral', 'bad', 'disaster'].forEach((name) => notice.classList.toggle(name, name === kind));
    notice.classList.toggle('hasPlace', hasPlace);
  }

  private updateDemand() {
    const heights = getDemandBars(this.city.demand, DEMAND_BAR_HEIGHT);
    heights.forEach((height, i) => {
      const bar = this.demandBars[i];
      bar.style.height = Math.abs(height) + 'px';
      bar.style.transform = height > 0 ? 'translateY(-100%)' : 'translateY(1px)';
    });

    const summary = describeDemand(heights);
    if (this.demand.getAttribute('aria-label') !== summary) {
      this.demand.setAttribute('aria-label', summary);
    }
  }
}

