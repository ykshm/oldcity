/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { COALBASE, POLICESTBASE, RESBASE, ROADS } from './tileIcons';
import { City } from './city';
import { byId, setText, setVisible } from './dom';
import { TILE_PIXELS } from './camera';
import { drawTile } from './mapView';
import { strings } from './strings';

/*
 * The parts that lie over the map: the bar with the figures at the top, the tools at the bottom, the pause button, and
 * the line in which short notices appear.
 */

// The largest demand the simulation reports (see valves.js)
const DEMAND_RANGES = [2000, 1500, 1500];
const DEMAND_BAR_HEIGHT = 12; // px either side of the axis
const NOTICE_TIME = 3000;

export class Hud {
  private funds = byId('funds');
  private date = byId('date');
  private population = byId('population');
  private paused = byId('paused');
  private demand = byId('demand');
  private demandBars = Array.prototype.slice.call(document.querySelectorAll('#demand .bar')) as HTMLElement[];
  private pauseButton = byId('pauseButton');
  private notice = byId('notice');
  private noticeTimer = 0;

  constructor(private city: City, tileImage: HTMLImageElement, onPause: () => void) {
    this.pauseButton.addEventListener('click', onPause);
    byId('menuButton').addEventListener('click', () => this.showNotice(strings.menuNotReady));

    paintIcon('transport', tileImage, ROADS, 1);
    paintIcon('zones', tileImage, RESBASE, 3);
    paintIcon('power', tileImage, COALBASE, 4);
    paintIcon('facilities', tileImage, POLICESTBASE, 3);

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

  showNotice(text: string) {
    window.clearTimeout(this.noticeTimer);
    this.notice.textContent = text;
    this.notice.classList.add('isShown');
    this.noticeTimer = window.setTimeout(() => this.notice.classList.remove('isShown'), NOTICE_TIME);
  }

  private updateDemand() {
    const {residential, commercial, industrial} = this.city.demand;
    const levels = [residential, commercial, industrial].map((value, i) => {
      const height = Math.round(value / DEMAND_RANGES[i] * DEMAND_BAR_HEIGHT);
      const bar = this.demandBars[i];
      bar.style.height = Math.abs(height) + 'px';
      bar.style.transform = height > 0 ? 'translateY(-100%)' : 'translateY(1px)';
      return height > 0 ? strings.demandHigh : height < 0 ? strings.demandLow : strings.demandNone;
    });

    const summary = strings.demandSummary(levels);
    if (this.demand.getAttribute('aria-label') !== summary) {
      this.demand.setAttribute('aria-label', summary);
    }
  }
}


function paintIcon(tool: string, tileImage: HTMLImageElement, firstTile: number, size: number) {
  const canvas = document.querySelector(`#toolbar [data-tool="${tool}"] canvas`) as HTMLCanvasElement;
  canvas.width = canvas.height = size * TILE_PIXELS;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;

  for (let i = 0; i < size * size; i++) {
    drawTile(context, tileImage, firstTile + i, i % size * TILE_PIXELS, Math.floor(i / size) * TILE_PIXELS);
  }
}
