/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { City, SPEEDS } from './city';
import { ScreenHud } from './cityScreen';
import { byId, create, setText, setVisible } from './dom';
import { describeDemand, getDemandBars } from './hud';
import { HistoryEntry, Notice } from './notices';
import { strings } from './strings';

/*
 * The bar with the figures at the top of the screen for computers, and the line with the news at the bottom.
 *
 * Other than on a phone, the last announcement stays until there is another one.
 */

const DEMAND_BAR_HEIGHT = 12; // px either side of the letters
const ANSWER_TIME = 4000;     // ms

const PAUSED = 0; // Not one of SPEEDS
const SPEED_ICONS = ['M5 3h3v12H5zM10 3h3v12h-3z', 'M6 3l7 6-7 6z', 'M3 3l6 6-6 6zM9 3l6 6-6 6z',
                     'M1 3l5 6-5 6zM6 3l5 6-5 6zM11 3l5 6-5 6z'];

export interface DesktopHudListener {
  onBudget(): void;
  onStatus(): void;
  onGraph(): void;
  onHistory(): void;
  // 0 to pause
  onSpeed(speed: number): void;
  onShowPlace(notice: Notice): void;
  // 1 to make the map larger, -1 to make it smaller
  onZoom(step: number): void;
}

interface DatedNotice {
  notice: Notice;
  date: {year: number, month: number};
}

export class DesktopHud implements ScreenHud {
  private speeds: HTMLButtonElement[];
  private demandBars = Array.prototype.slice.call(document.querySelectorAll('#demandGauge .gaugeBar')) as HTMLElement[];
  private news = byId('newsText');
  private newsBar = byId('newsBar');
  private placeButton = byId('newsPlace');
  private timer = 0;
  // An answer to something the player did. For a moment, it hides the announcement
  private answer: string | null = null;
  private last: DatedNotice | null = null;
  private isCurrent = false;

  constructor(private city: City, private listener: DesktopHudListener) {
    setText(byId('cityLabel'), city.name);
    ['funds', 'openBudget'].forEach((id) => byId(id).addEventListener('click', () => listener.onBudget()));
    ['demandGauge', 'openStatus'].forEach((id) => byId(id).addEventListener('click', () => listener.onStatus()));
    byId('openGraph').addEventListener('click', () => listener.onGraph());
    byId('openHistory').addEventListener('click', () => listener.onHistory());
    byId('zoomIn').addEventListener('click', () => listener.onZoom(1));
    byId('zoomOut').addEventListener('click', () => listener.onZoom(-1));
    this.placeButton.addEventListener('click', () => {
      if (this.last !== null) {
        this.listener.onShowPlace(this.last.notice);
      }
    });

    this.speeds = [PAUSED].concat(SPEEDS).map((speed, i) => {
      const button = create('button');
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-label', strings.desktop.speed(strings.speeds[i]));
      button.title = strings.desktop.speed(strings.speeds[i]);
      button.innerHTML = `<svg viewBox="0 0 18 18" aria-hidden="true"><path d="${SPEED_ICONS[i]}"/></svg>`;
      button.addEventListener('click', () => listener.onSpeed(speed));
      byId('speedButtons').appendChild(button);
      return button;
    });
    byId('funds').title = strings.desktop.openBudget;
    this.update();
  }

  update() {
    const {city} = this;
    setText(byId('funds'), strings.funds(city.funds));
    setText(byId('date'), strings.date(city.date.year, city.date.month));
    setText(byId('population'), strings.population(city.population));
    setVisible(byId('paused'), city.isPaused);

    const chosen = city.isPaused ? PAUSED : city.speedSetting;
    this.speeds.forEach((button, i) =>
      button.setAttribute('aria-checked', String(chosen === (i === 0 ? PAUSED : SPEEDS[i - 1]))));

    const heights = getDemandBars(city.demand, DEMAND_BAR_HEIGHT);
    heights.forEach((height, i) => {
      const bar = this.demandBars[i];
      bar.style.height = Math.abs(height) + 'px';
      bar.classList.toggle('isLow', height < 0);
      bar.hidden = height === 0;
    });
    const gauge = byId('demandGauge');
    const text = strings.desktop.openStatus(describeDemand(heights));
    if (gauge.title !== text) {
      gauge.title = text;
      gauge.setAttribute('aria-label', text);
    }
  }

  setZoom(text: string, canGrow: boolean, canShrink: boolean) {
    setText(byId('zoomSize'), text);
    byId<HTMLButtonElement>('zoomIn').disabled = !canGrow;
    byId<HTMLButtonElement>('zoomOut').disabled = !canShrink;
  }

  dispose() {
    window.clearTimeout(this.timer);
  }

  showNotice(text: string, duration: number = ANSWER_TIME) {
    window.clearTimeout(this.timer);
    this.answer = text;
    this.timer = window.setTimeout(() => {
      this.answer = null;
      this.updateNews();
    }, duration);
    this.updateNews();
  }

  // The player has moved on, so the answer no longer applies
  clearNotice() {
    if (this.answer !== null) {
      window.clearTimeout(this.timer);
      this.answer = null;
      this.updateNews();
    }
  }

  showAnnouncement(notice: Notice | null) {
    this.isCurrent = notice !== null;
    if (notice !== null && notice.kind === 'disaster') {
      // More important than any answer
      this.clearNotice();
    }
    if (notice !== null && (this.last === null || this.last.notice !== notice)) {
      this.last = {date: this.city.date, notice};
    }
    this.updateNews();
  }

  // What was in the news before this screen took over
  showPast(entry: HistoryEntry) {
    this.last = {date: entry.date, notice: entry};
    this.updateNews();
  }

  private updateNews() {
    const {answer, isCurrent, last, news, newsBar, placeButton} = this;
    const kind = answer !== null ? 'answer' : isCurrent && last !== null ? last.notice.kind : 'past';
    newsBar.setAttribute('data-kind', kind);
    const date = last === null ? '' : strings.date(last.date.year, last.date.month) + ' ';
    setText(news, answer !== null ? answer : last === null ? '' : date + strings.announcements[last.notice.subject]);
    setVisible(placeButton, answer === null && last !== null && last.notice.place !== null);
  }
}
