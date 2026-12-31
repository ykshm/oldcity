/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { BudgetSettings, BudgetSituation, calculateBudget, MAX_FUNDING, MAX_TAX_RATE, Service, SERVICES } from './budgetPlan';
import { create, createButton, setText, setVisible } from './dom';
import { createNote, SheetPage } from './sheet';
import { Slider } from './slider';
import { strings } from './strings';

/*
 * The budget: what comes in, what goes out, and the settings for it. Nothing changes until the player decides.
 */

interface Row {
  slider: Slider;
  element: HTMLElement;
  value: HTMLElement;
  detail: HTMLElement;
}

export interface BudgetPage {
  page: SheetPage;
  getSettings(): BudgetSettings;
}

export function makeBudgetPage(situation: BudgetSituation, onDecide: () => void): BudgetPage {
  const {isDue, settings: original} = situation;
  const settings: BudgetSettings = {funding: {...original.funding}, taxRate: original.taxRate};

  // The figures at the top
  const summary = create('dl', 'summary');
  const [income, spending, balance, after] =
    [strings.budget.income, strings.budget.spending, strings.budget.balance, strings.budget.after].map((label) => {
      const cell = create('div');
      cell.appendChild(create('dt', '', label));
      const value = create('dd');
      cell.appendChild(value);
      summary.appendChild(cell);
      return value;
    });
  const warning = create('p', 'warning');

  const makeRow = (label: string, max: number, value: number, onChanged: (value: number) => void): Row => {
    const element = create('div', 'budgetRow');
    const line = create('div', 'budgetLabel');
    const row: Row = {
      detail: create('span', 'budgetDetail'),
      element,
      slider: new Slider(label, max, '%', value, (next) => {
        onChanged(next);
        update();
      }),
      value: create('strong'),
    };
    line.appendChild(create('span', '', label));
    line.appendChild(row.value);
    line.appendChild(row.detail);
    element.appendChild(line);
    element.appendChild(row.slider.element);
    return row;
  };

  const taxRow = makeRow(strings.budget.taxRate, MAX_TAX_RATE, settings.taxRate, (value) => { settings.taxRate = value; });
  setText(taxRow.detail, isDue ? strings.budget.taxLater : strings.budget.taxRange);
  const rows = {} as {[service in Service]: Row};
  SERVICES.forEach((service) => {
    rows[service] = makeRow(strings.budget.services[service], MAX_FUNDING, settings.funding[service],
                            (value) => { settings.funding[service] = value; });
  });

  // What goes to the bank isn't up to the player
  const repaymentRow = create('div', 'budgetRow');
  repaymentRow.setAttribute('data-budget', 'repayment');
  const repaymentLine = create('div', 'budgetLabel');
  const repayment = create('strong');
  const debtAfter = create('span', 'budgetDetail');
  [create('span', '', strings.budget.repayment), repayment, debtAfter].forEach((part) => repaymentLine.appendChild(part));
  repaymentRow.appendChild(repaymentLine);

  const isUnchanged = () => settings.taxRate === original.taxRate &&
    SERVICES.every((service) => settings.funding[service] === original.funding[service]);
  const reset = createButton('', strings.budget.reset, () => {
    settings.taxRate = taxRow.slider.value = original.taxRate;
    SERVICES.forEach((service) => {
      settings.funding[service] = rows[service].slider.value = original.funding[service];
    });
    update();
  });

  function update() {
    const result = calculateBudget(situation, settings);
    setText(income, strings.funds(result.income));
    setText(spending, strings.funds(result.spending));
    setText(balance, strings.change(result.balance));
    balance.className = result.balance < 0 ? 'negative' : result.balance > 0 ? 'positive' : '';
    setText(after, strings.funds(result.fundsAfter));
    // Large figures must fit next to each other
    summary.classList.toggle('long', summary.textContent !== null && summary.textContent.length > 44);

    // With the font made of dots, shorter ones get columns of the same width
    summary.classList.toggle('even', [income, spending, balance, after]
      .every((value) => (value.textContent || '').length <= 8));

    setText(taxRow.value, strings.percent(settings.taxRate));
    SERVICES.forEach((service) => {
      setText(rows[service].value, strings.percent(settings.funding[service]));
      setText(rows[service].detail, strings.budget.share(situation.needs[service], result.allocated[service]));
    });

    if (situation.debt) {
      setText(repayment, strings.funds(result.repayment));
      setText(debtAfter, strings.budget.debt(situation.debt - result.repayment));
    }

    const message = situation.isShort ? strings.budget.autoStopped : result.isShort ? strings.budget.notEnough : '';
    setText(warning, message);
    setVisible(warning, message !== '');
    reset.disabled = isUnchanged();
  }
  update();

  const note = isDue ? strings.budget.dueNote : situation.isInhabited ? strings.budget.estimateNote :
    strings.budget.uninhabitedNote;
  const giftNote = situation.isInhabited && situation.giftIncome > 0 ?
    [createNote(strings.budget.giftIncome(situation.giftIncome))] : [];
  const rowGrid = create('div', 'budgetRows');
  [taxRow].concat(SERVICES.map((service) => rows[service])).forEach((row) => rowGrid.appendChild(row.element));

  if (situation.debt) {
    rowGrid.appendChild(repaymentRow);
  }

  return {
    getSettings: () => settings,
    page: {
      content: [summary, warning, createNote(note), ...giftNote, rowGrid],
      footer: [reset, createButton('primary', strings.budget.decide, onDecide)],
      name: 'budget',
      title: isDue ? strings.budget.dueTitle(situation.year) : strings.budget.title,
    },
  };
}
