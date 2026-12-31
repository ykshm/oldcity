/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { BudgetSettings, BudgetSituation, calculateBudget, estimateIncome, estimateNeeds } from "../src/ui/budgetPlan";
import { Gifts } from "../src/gifts";
const { Budget } = require("../src/budget.js");

// A year's budget, as the simulation has it
function setUp(level: number, funds: number, census: any, taxRate: number = 7, gifts: Gifts = new Gifts()) {
    const budget = new Budget();
    budget.autoBudget = false;
    budget.totalFunds = funds;
    budget.cityTax = taxRate;
    budget.collectTax(level, census, 0, (left: number) => gifts.repay(left));
    return budget;
}

const makeCensus = (roads: number, rails: number, policeStations: number, fireStations: number, totalPop: number = 900) =>
    ({fireStationPop: fireStations, landValueAverage: 85, policeStationPop: policeStations, railTotal: rails,
      roadTotal: roads, totalPop});

const makeSituation = (budget: any): BudgetSituation => ({
    debt: null,
    funds: budget.totalFunds,
    getRepayment: () => 0,
    getIncome: () => budget.taxFund,
    giftIncome: 0,
    isDue: true,
    isInhabited: true,
    isShort: false,
    needs: {fire: budget.fireMaintenanceBudget, police: budget.policeMaintenanceBudget, road: budget.roadMaintenanceBudget},
    settings: {funding: {fire: 100, police: 100, road: 100}, taxRate: budget.cityTax},
    year: 1900,
});

const settle = (budget: any, {funding}: BudgetSettings) => {
    budget.roadPercent = funding.road / 100;
    budget.policePercent = funding.police / 100;
    budget.firePercent = funding.fire / 100;
    budget.doBudgetWindow();
};

describe("the figures of the budget screen", () => {

    it("should estimate what the simulation will ask for and collect", () => {
        for (const level of [0, 1, 2]) {
            for (const taxRate of [0, 1, 7, 13, 20]) {
                const census = makeCensus(333, 71, 3, 2);
                const budget = setUp(level, 5000, census, taxRate);
                expect(estimateIncome(900, 85, taxRate, level)).toBe(budget.taxFund);
                expect(estimateNeeds({fireStations: 2, policeStations: 3, rails: 71, roads: 333}, level)).toEqual(
                    {fire: budget.fireMaintenanceBudget, police: budget.policeMaintenanceBudget,
                     road: budget.roadMaintenanceBudget});
            }
        }
    });

    it("should be what happens to the funds", () => {
        const census = makeCensus(737, 41, 7, 3);
        for (const funds of [0, 150, 1000, 20000]) {
            for (const taxRate of [0, 3, 20]) {
                for (const [road, police, fire] of [[100, 100, 100], [57, 29, 83], [1, 99, 50], [100, 0, 0], [0, 0, 0]]) {
                    const settings = {funding: {fire, police, road}, taxRate};
                    const budget = setUp(1, funds, census, taxRate);
                    const result = calculateBudget(makeSituation(budget), settings);
                    settle(budget, settings);
                    expect(budget.totalFunds).toBe(result.fundsAfter);
                    expect(result.fundsAfter).toBe(Math.max(0, funds + result.balance));
                }
            }
        }
    });

    describe("with a loan", () => {
        const makeDebtor = (remaining: number) => {
            const gifts = new Gifts();
            (gifts as any).loan = {remaining};
            return gifts;
        };

        // As City.prototype.getBudget does, before and after the year is over
        const estimate = (level: number, funds: number, census: any, taxRate: number, gifts: Gifts): BudgetSituation => ({
            ...makeSituation(new Budget()),
            debt: gifts.debt,
            funds,
            getIncome: (rate) => estimateIncome(census.totalPop, census.landValueAverage, rate, level),
            getRepayment: (available) => gifts.getRepayment(available),
            isDue: false,
            needs: estimateNeeds({fireStations: census.fireStationPop, policeStations: census.policeStationPop,
                                  rails: census.railTotal, roads: census.roadTotal}, level),
            settings: {funding: {fire: 100, police: 100, road: 100}, taxRate},
        });
        const due = (budget: any, gifts: Gifts): BudgetSituation => ({
            ...makeSituation(budget),
            debt: gifts.debt as number + gifts.lastRepayment,
            getIncome: () => budget.taxFund + gifts.lastRepayment,
            getRepayment: () => gifts.lastRepayment,
        });

        it("should be what happens to the funds, both as an estimate and when the year is over", () => {
            const census = makeCensus(737, 41, 7, 3);
            const repayments: number[] = [];
            for (const remaining of [10500, 499, 0]) {
                // Maintenance is 1737. Around that, and that and the full payment, without any taxes
                for (const funds of [0, 1000, 1736, 1737, 1738, 1900, 2236, 2237, 2238, 20000]) {
                    for (const taxRate of [0, 3, 20]) {
                        for (const [road, police, fire] of [[100, 100, 100], [57, 29, 83], [0, 0, 0]]) {
                            const settings = {funding: {fire, police, road}, taxRate};
                            const gifts = makeDebtor(remaining);
                            const before = calculateBudget(estimate(1, funds, census, taxRate, gifts), settings);
                            expect(gifts.debt).toBe(remaining); // Nothing is paid by looking
                            const budget = setUp(1, funds, census, taxRate, gifts);
                            const after = calculateBudget(due(budget, gifts), settings);
                            settle(budget, settings);
                            expect(after).toEqual(before);
                            expect(budget.totalFunds).toBe(before.fundsAfter);
                            expect(before.fundsAfter).toBe(Math.max(0, funds + before.balance));
                            expect(gifts.debt).toBe(remaining - before.repayment);
                            repayments.push(before.repayment);
                        }
                    }
                }
            }
            expect(repayments.filter((amount, i) => repayments.indexOf(amount) === i).sort((a, b) => a - b))
                .toEqual([0, 162, 498, 499, 500]);
        });

        it("should count the payment as spending", () => {
            const census = makeCensus(100, 0, 1, 1);
            const gifts = makeDebtor(10500);
            const settings = {funding: {fire: 100, police: 100, road: 100}, taxRate: 7};
            const without = calculateBudget(estimate(1, 5000, census, 7, new Gifts()), settings);
            expect(calculateBudget(estimate(1, 5000, census, 7, gifts), settings)).toEqual(
                {...without, balance: without.balance - 500, fundsAfter: without.fundsAfter - 500, repayment: 500,
                 spending: without.spending + 500});
        });

        it("should not take anything without residents", () => {
            const situation = {...estimate(1, 5000, makeCensus(100, 0, 1, 1), 7, makeDebtor(10500)), isInhabited: false};
            expect(calculateBudget(situation, situation.settings)).toMatchObject({fundsAfter: 5000, repayment: 0});
        });
    });

    it("should pay for roads first, then fire departments, then the police", () => {
        const budget = setUp(1, 100, makeCensus(1000, 0, 5, 5), 0);
        const situation = makeSituation(budget);
        const settings = {funding: {fire: 100, police: 100, road: 10}, taxRate: 0};
        expect(calculateBudget({...situation, funds: 690}, settings)).toMatchObject(
            {allocated: {fire: 500, police: 100, road: 90}, fundsAfter: 0, isShort: true, spending: 690});
        expect(calculateBudget({...situation, funds: 1090}, settings)).toMatchObject(
            {allocated: {fire: 500, police: 500, road: 90}, fundsAfter: 0, isShort: false});
    });

    it("should have nothing to pay without residents", () => {
        const budget = setUp(0, 1000, makeCensus(100, 0, 1, 1, 0));
        expect(calculateBudget({...makeSituation(budget), isInhabited: false}, makeSituation(budget).settings)).toMatchObject(
            {balance: 0, fundsAfter: 1000, income: 0, spending: 0});
        expect(budget.totalFunds).toBe(1000);
    });

});
