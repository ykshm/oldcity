/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * The arithmetic of the budget screen: what the city would earn and spend with given settings.
 *
 * Budget (src/budget.js) decides what really happens. The formulas here repeat it, as it can't be asked without having
 * it done. test/uiBudget.ts holds the two together.
 */

export type Service = 'road' | 'police' | 'fire';

export const SERVICES: Service[] = ['road', 'police', 'fire'];
// When there isn't enough money, those first in line get theirs
const PRIORITIES: Service[] = ['road', 'fire', 'police'];

export const MAX_TAX_RATE = 20;
export const MAX_FUNDING = 100;

export type Amounts = {[service in Service]: number};

export interface BudgetSettings {
  taxRate: number;  // 0 to 20
  funding: Amounts; // Each from 0 to 100
}

// How many there are to look after
export interface Upkeep {
  roads: number;
  rails: number;
  policeStations: number;
  fireStations: number;
}

export interface BudgetSituation {
  // The year is over, and the bill has to be paid now. Otherwise the figures are an estimate for next January
  isDue: boolean;
  // Only when due: automatic budgeting was on, but there wasn't enough money
  isShort: boolean;
  year: number;
  funds: number;
  // Without residents there is neither income nor expenditure
  isInhabited: boolean;
  // When due, taxes have been collected already, at the old rate
  getIncome(taxRate: number): number;
  needs: Amounts;
  settings: BudgetSettings;
}

export interface BudgetResult {
  income: number;
  allocated: Amounts;
  spending: number;
  balance: number;
  fundsAfter: number;
  // There isn't enough money for what was asked
  isShort: boolean;
}

// What the levels of difficulty do to the cost of roads and the income from taxes
const ROAD_FACTORS = [0.7, 0.9, 1.2];
const TAX_FACTORS = [1.4, 1.2, 0.8];

const LEAST_SPENDING = 3;

export function estimateIncome(population: number, landValue: number, taxRate: number, level: number): number {
  return Math.floor(Math.floor(population * landValue / 120) * taxRate * TAX_FACTORS[level]);
}


export function estimateNeeds({roads, rails, policeStations, fireStations}: Upkeep, level: number): Amounts {
  return {fire: fireStations * 100, police: policeStations * 100,
          road: Math.floor((roads + rails * 2) * ROAD_FACTORS[level])};
}


export function calculateBudget(situation: BudgetSituation, {taxRate, funding}: BudgetSettings): BudgetResult {
  const {funds, isInhabited, needs} = situation;
  const income = isInhabited ? situation.getIncome(taxRate) : 0;
  const allocated: Amounts = {fire: 0, police: 0, road: 0};
  let remaining = funds + income;
  let isShort = false;

  if (isInhabited) {
    PRIORITIES.forEach((service) => {
      const wanted = Math.round(needs[service] * (funding[service] / 100));
      allocated[service] = Math.min(wanted, remaining);
      remaining -= allocated[service];
      isShort = isShort || allocated[service] < wanted;
    });
  }

  let spending = allocated.road + allocated.police + allocated.fire;
  if (isInhabited && SERVICES.every((service) => Math.round(needs[service] * (funding[service] / 100)) === 0)) {
    // With nothing to pay for, the simulation takes this much all the same
    spending = LEAST_SPENDING;
    remaining = Math.max(0, remaining - spending);
  }
  return {allocated, balance: income - spending, fundsAfter: remaining, income, isShort, spending};
}
