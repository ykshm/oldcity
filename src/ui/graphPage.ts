/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { create, createButton, setText } from './dom';
import { ALL_SERIES, findEntry, getValueTicks, getYearTicks, History, HISTORY_LENGTH, HistoryRange, MONEY_RANGE, Series, spread,
         toDate } from './history';
import { preferences } from './preferences';
import { createChoice, SheetPage } from './sheet';
import { strings } from './strings';

/*
 * The window with the graphs. It stays up to date while it is open.
 *
 * The original draws all six lines on top of each other, without any figures. As they don't have a unit in common, there are
 * three graphs here, one below the other, with the same time at the bottom.
 */

interface Graph {
  name: 'people' | 'troubles' | 'money';
  series: Series[];
  height: number;
  lowHeight: number;
  // How many lines there may be across
  ticks: number;
  // Even a small value must not look like a lot
  least: number;
}

const GRAPHS: Graph[] = [
  {height: 108, least: 400, lowHeight: 72, name: 'people', series: ['residential', 'commercial', 'industrial'], ticks: 5},
  {height: 64, least: 100, lowHeight: 42, name: 'troubles', series: ['crime', 'pollution'], ticks: 4},
  {height: 64, least: 100, lowHeight: 42, name: 'money', series: ['money'], ticks: 4},
];

// Two that are in the same graph differ by more than the colour
const DASHED: Series[] = ['industrial', 'pollution'];

const WIDTH = 472;       // As in desktop.css
const LEFT = 54;
const RIGHT = 20;
const PLOT_WIDTH = WIDTH - LEFT - RIGHT;
const MARGIN = 7;        // Room for the figures at the top and bottom of the scale
const YEARS_HEIGHT = 16;
const LABEL_SIZE = 15;
const LOW_WINDOW = 640;  // px. With less than this, the graphs are lower

const toX = (entry: number) => LEFT + Math.round(entry / (HISTORY_LENGTH - 1) * PLOT_WIDTH);

export class GraphPage {
  private range: HistoryRange = preferences.graph.range;
  private hidden: Series[] = preferences.graph.hidden;
  private history: History;
  // The one that the mouse points at. Null for the latest
  private chosen: number | null = null;
  private drawn = '';

  private element = create('div', 'graphs');
  private when = create('strong', 'graphDate');
  private note = create('p', 'note');
  private ranges: ReturnType<typeof createChoice>;
  private switches = create('div', 'graphSwitches');
  private values = {} as {[series in Series]: HTMLElement};

  constructor(private getHistory: (range: HistoryRange) => History) {
    const {graph} = strings.desktop;
    this.history = getHistory(this.range);
    this.ranges = createChoice<HistoryRange>(graph.range, ([10, 120] as HistoryRange[]).map((value) =>
      ({texts: [graph.ranges[value]], value})), (value) => {
        this.range = value;
        this.chosen = null;
        this.ranges.select(value);
        this.keepChoice();
        this.update();
      }) as ReturnType<typeof createChoice>;
    this.ranges.select(this.range);

    ALL_SERIES.forEach((series) => {
      const button = createButton('graphSwitch', '', () => {
        const isHidden = this.hidden.indexOf(series) !== -1;
        this.hidden = isHidden ? this.hidden.filter((other) => other !== series) : this.hidden.concat(series);
        button.setAttribute('aria-checked', String(isHidden));
        this.keepChoice();
        this.update();
      });
      button.setAttribute('role', 'checkbox');
      button.setAttribute('aria-checked', String(this.hidden.indexOf(series) === -1));
      button.setAttribute('data-series', series);
      button.title = graph.switchHint;
      button.appendChild(create('span', 'graphBox'));
      const key = make('svg', {'aria-hidden': 'true', 'class': 'graphKey', 'height': 10, 'width': 18});
      key.appendChild(make('path', {'class': getLineClass(series), 'd': 'M0 5H18'}));
      button.appendChild(key);
      button.appendChild(create('span', 'graphName', graph.names[series]));
      this.values[series] = button.appendChild(create('span', 'graphValue'));
      this.switches.appendChild(button);
    });

    const {element} = this;
    element.tabIndex = 0;
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', graph.label);
    element.addEventListener('pointermove', (e) => {
      const x = e.clientX - element.getBoundingClientRect().left - LEFT;
      this.choose(x < -4 || x > PLOT_WIDTH + 4 ? null : findEntry(x / PLOT_WIDTH, this.history));
    });
    element.addEventListener('pointerleave', () => this.choose(null));
    element.addEventListener('keydown', (e) => {
      const step = {ArrowLeft: -1, ArrowRight: 1}[e.key];
      if (step !== undefined) {
        const last = this.history.length - 1;
        this.choose(Math.min(Math.max((this.chosen === null ? last : this.chosen) + step, 0), last));
        // Not for the map
        e.stopPropagation();
        e.preventDefault();
      }
    });
    element.addEventListener('blur', () => this.choose(null));
  }

  getPage(): SheetPage {
    const top = create('div', 'graphTop');
    top.appendChild(this.ranges.element);
    top.appendChild(this.when);
    return {content: [top, this.switches, this.element, this.note], name: 'graph', title: strings.desktop.graph.title};
  }

  // Call when the simulation may have taken more notes, or the size of the window may have changed
  update() {
    this.history = this.getHistory(this.range);
    const isLow = window.innerHeight < LOW_WINDOW;
    const {length, times} = this.history;
    const state = JSON.stringify([this.range, this.hidden, isLow, length, times[length - 1]]);
    if (this.drawn !== state) {
      this.drawn = state;
      this.draw(isLow);
      this.showValues();
    }
  }

  // Also for the next time the game is played
  private keepChoice() {
    preferences.graph = {hidden: this.hidden, range: this.range};
  }

  private draw(isLow: boolean) {
    const {element, hidden, history} = this;
    const graphs = GRAPHS.map((graph) => ({...graph, series: graph.series.filter((series) => hidden.indexOf(series) === -1)}))
      .filter(({series}) => series.length > 0);
    element.textContent = '';
    graphs.forEach((graph, i) => {
      element.appendChild(create('h3', '', strings.desktop.graph.titles[graph.name]));
      element.appendChild(drawGraph(graph, history, isLow ? graph.lowHeight : graph.height, i === graphs.length - 1));
    });
    setText(this.note, graphs.length === 0 ? strings.desktop.graph.nothing : strings.desktop.graph.notes[this.range]);
  }

  private choose(entry: number | null) {
    const chosen = this.history.length === 0 ? null : entry;
    if (chosen !== this.chosen) {
      this.chosen = chosen;
      this.showValues();
    }
  }

  // The figures of the latest entry, or of the one that is pointed at
  private showValues() {
    const {chosen, element, history: {length, times, values}} = this;
    const {graph} = strings.desktop;
    const entry = chosen === null ? length - 1 : Math.min(chosen, length - 1);
    ALL_SERIES.forEach((series) =>
      setText(this.values[series], entry < 0 ? '' : describe(series, values[series][entry])));
    const {month, year} = toDate(times[entry] || 0);
    setText(this.when, entry < 0 ? '' : graph.at(strings.date(year, month)));
    [].forEach.call(element.querySelectorAll('.graphCursor'), (line: SVGElement) => {
      line.setAttribute('visibility', chosen === null ? 'hidden' : 'visible');
      line.setAttribute('transform', `translate(${toX(Math.max(entry, 0))} 0)`);
    });
  }
}


function describe(series: Series, value: number): string {
  const {graph} = strings.desktop;
  if (series !== 'money') {
    return strings.count(value);
  }
  return value >= MONEY_RANGE.max ? graph.orMore(strings.funds(value)) :
    value <= MONEY_RANGE.min ? graph.orLess(strings.funds(value)) : strings.funds(value);
}

const getLineClass = (series: Series) => `graphLine ${series}${DASHED.indexOf(series) === -1 ? '' : ' isDashed'}`;

function make(tag: string, attributes: {[name: string]: string | number}, text: string = ''): SVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.keys(attributes).forEach((name) => element.setAttribute(name, String(attributes[name])));
  element.textContent = text;
  return element;
}

// All of it on whole pixels, so that the lines are as sharp as those of old programs
function drawGraph({least, name, series, ticks: most}: Graph, history: History, height: number, hasYears: boolean): SVGElement {
  const {length, range, values} = history;
  const {graph} = strings.desktop;
  const svg = make('svg', {'aria-hidden': 'true', 'class': 'graph', 'data-graph': name,
                           'height': height + 2 * MARGIN + (hasYears ? YEARS_HEIGHT : 0), 'width': WIDTH});
  const all = series.reduce((sum, one) => sum.concat(values[one]), [] as number[]);
  const ticks = getValueTicks(Math.min(0, ...all), Math.max(least, ...all), most);
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const toY = (value: number) => MARGIN + Math.round((high - value) / (high - low) * height);

  svg.appendChild(make('rect', {class: 'graphBack', height, width: PLOT_WIDTH, x: LEFT, y: MARGIN}));
  getYearTicks(history).forEach(({place, year}) => {
    const x = LEFT + Math.round(place * PLOT_WIDTH);
    svg.appendChild(make('path', {class: 'graphGrid', d: `M${x + 0.5} ${MARGIN}v${height}`}));
    // The next one is where this would end
    if (hasYears) {
      svg.appendChild(make('text', {'text-anchor': 'middle', 'x': Math.min(x, WIDTH - 14), 'y': MARGIN + height + 14}, String(year)));
    }
  });
  ticks.forEach((value) => {
    const y = toY(value);
    svg.appendChild(make('path', {class: value === 0 ? 'graphZero' : 'graphGrid', d: `M${LEFT} ${y + 0.5}h${PLOT_WIDTH}`}));
    svg.appendChild(make('text', {'text-anchor': 'end', 'x': LEFT - 5, 'y': y + 4}, strings.count(value)));
  });

  if (length === 0) {
    svg.appendChild(make('text', {'class': 'graphEmpty', 'text-anchor': 'middle', 'x': LEFT + PLOT_WIDTH / 2, 'y': MARGIN + height / 2 + 4},
                         graph.empty[range]));
    return svg;
  }

  // The first ones are in front
  series.slice().reverse().forEach((one) => {
    const points = values[one].map((value, i) => `${toX(i)} ${toY(value)}`);
    // A single entry still shows
    svg.appendChild(make('path', {'class': getLineClass(one), 'd': `M${points.join('L')}${length === 1 ? 'h3' : ''}`,
                                  'data-series': one}));
  });
  svg.appendChild(make('path', {class: 'graphCursor', d: `M0.5 ${MARGIN}v${height}`, visibility: 'hidden'}));

  if (series.length > 1) {
    const room = height + 2 * MARGIN;
    const tops = spread(series.map((one) => toY(values[one][length - 1]) - Math.floor(LABEL_SIZE / 2)), LABEL_SIZE, room);
    series.forEach((one, i) => {
      const x = Math.min(toX(length - 1) + 4, WIDTH - LABEL_SIZE - 1);
      svg.appendChild(make('rect', {class: `graphLabel ${one}`, height: LABEL_SIZE - 1, width: LABEL_SIZE - 1, x: x + 0.5, y: tops[i] + 0.5}));
      svg.appendChild(make('text', {'text-anchor': 'middle', 'x': x + 8, 'y': tops[i] + 12}, graph.letters[one]));
    });
  }
  return svg;
}
