/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Report } from './city';
import { create } from './dom';
import { createHeading, SheetPage } from './sheet';
import { strings } from './strings';

/*
 * How the city is doing, and what its citizens think.
 */

// Smaller demands than this, as a share of the largest possible, count as none
const NO_DEMAND = 0.05;
const STRONG_DEMAND = 0.5;

export function describeDemand(demand: number): string {
  const {much, some, none} = strings.demandWords;
  if (Math.abs(demand) < NO_DEMAND) {
    return none;
  }
  const index = demand > 0 ? 0 : 1;
  return Math.abs(demand) > STRONG_DEMAND ? much[index] : some[index];
}


export function makeStatusPage(cityName: string, report: Report): SheetPage {
  const {survey, demand} = report;
  const content: HTMLElement[] = [];

  content.push(createHeading(strings.status.approval));
  if (survey === null) {
    content.push(create('p', 'note', strings.status.noSurvey));
  } else {
    const bar = create('div', 'approvalBar');
    bar.appendChild(create('div')).style.width = survey.approval + '%';
    const legend = create('div', 'approvalLegend');
    [[strings.status.approve, survey.approval], [strings.status.disapprove, 100 - survey.approval]]
      .forEach(([label, share]) => {
        const part = create('span', '', label + ' ');
        part.appendChild(create('strong', '', strings.percent(share as number)));
        legend.appendChild(part);
      });
    content.push(bar, legend);

    content.push(createHeading(strings.status.problems));
    if (survey.problems.length === 0) {
      content.push(create('p', 'note', strings.status.noProblems));
    } else {
      const list = create('ol', 'problems');
      survey.problems.forEach((problem) => list.appendChild(create('li', '', strings.problems[problem])));
      content.push(list);
    }
  }

  content.push(createHeading(strings.status.demand));
  const demands = create('div', 'demands');
  (['residential', 'commercial', 'industrial'] as Array<keyof typeof demand>).forEach((kind) => {
    const row = create('div', 'demandRow');
    row.appendChild(create('span', '', strings.demandNames[kind]));
    const track = create('div', 'demandTrack');
    const bar = create('div', kind);
    const share = Math.min(Math.abs(demand[kind]), 1) * 50;
    bar.style.width = share + '%';
    bar.style.left = (demand[kind] < 0 ? 50 - share : 50) + '%';
    track.appendChild(bar);
    row.appendChild(track);
    row.appendChild(create('span', 'demandWord', describeDemand(demand[kind])));
    demands.appendChild(row);
  });
  content.push(demands);

  content.push(createHeading(strings.status.statistics));
  const statistics = create('dl', 'statistics');
  const addRow = (label: string, value: string, change: number | null = null) => {
    const row = create('div');
    row.appendChild(create('dt', '', label));
    const cell = create('dd', '', value);
    if (change !== null) {
      cell.appendChild(create('small', '', strings.status.sinceLastYear(change)));
    }
    row.appendChild(cell);
    statistics.appendChild(row);
  };
  addRow(strings.status.name, cityName);
  addRow(strings.status.population, strings.count(report.population), report.populationChange);
  addRow(strings.status.assessedValue, survey === null ? strings.status.unknown : strings.funds(survey.assessedValue));
  addRow(strings.status.cityClass, strings.cityClasses[report.cityClass]);
  addRow(strings.status.score, strings.count(report.score), survey === null ? null : report.score - survey.lastScore);
  addRow(strings.status.level, strings.levels[report.level]);
  content.push(statistics);

  return {content, name: 'status', title: strings.status.title};
}
