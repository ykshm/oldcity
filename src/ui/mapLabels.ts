/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Area, Camera } from './camera';
import { LARGEST_AREA, Place } from './construction';
import { byId, setText, setVisible } from './dom';
import { Inspection } from './inspection';
import { overlaps, placeLabel, Size } from './labelLayout';
import { Placement } from './placement';
import { getGiftBuilding, GiftBuilding } from '../giftTable';
import { describeEffects, describeLack } from './giftSheet';
import { strings } from './strings';

/*
 * The labels that go with what is marked on the map: the name and cost of what would be built, and what is known about
 * a place.
 */

// The strip below the top bar where announcements appear. Kept free all the time, as labels that jump away whenever
// there is news would be hard to read
export const NOTICE_HEIGHT = 52;

const toArea = (first: Place, last: Place): Area =>
  ({bottom: last.y + 1, left: first.x, right: last.x + 1, top: first.y});

export class MapLabels {
  private planLabel = byId('planLabel');
  private planTitle = byId('planTitle');
  private planNote = byId('planNote');
  private planSize: Size | null = null;
  private planPosition = {left: 0, top: 0};

  private card = byId('inspection');
  private cardSize: Size | null = null;
  private inspected: Place | null = null;

  // On a phone, announcements take the strip at the top, the pause button is in the way, and the label says what to do next
  constructor(private placement: Placement, private camera: Camera, private isOnPhone: boolean = true) {}

  // The card lets touches through, so that the map can be moved with a finger on it. That leaves presses to the caller
  isOnCard(x: number, y: number): boolean {
    if (this.inspected === null) {
      return false;
    }
    const box = this.card.getBoundingClientRect();
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  }

  updatePlan() {
    const {plan, tool, isArea, isBuildable, isLine, start, end} = this.placement;
    setVisible(this.planLabel, plan !== null);
    this.planSize = null;
    if (plan === null || tool === null || start === null) {
      return;
    }

    const name = strings.toolNames[tool];
    const isBlocked = plan.verdict !== 'ok' && plan.verdict !== 'noMoney';
    setText(this.planTitle, isBlocked ? name : isLine ? strings.linePlanTitle(name, plan.buildCount, plan.cost) :
            strings.planTitle(name, plan.cost));

    const notes: string[] = [];
    if (plan.verdict === 'noMoney') {
      notes.push(strings.noMoney);
    } else if (plan.verdict === 'needsClearing') {
      notes.push(strings.needsClearing);
    } else if (plan.verdict === 'nothing') {
      // Roads mostly start at another one. That is no reason to complain before there is an end
      if (end !== null) {
        notes.push(isArea ? strings.nothingToClear : strings.alreadyThere);
      }
    } else if (plan.verdict === 'tooLarge') {
      notes.push(strings.areaTooLarge(LARGEST_AREA));
      if (!this.isOnPhone && end !== null) {
        notes.push(strings.desktop.areaSize((Math.abs(end.x - start.x) + 1) * (Math.abs(end.y - start.y) + 1)));
      }
    } else if (plan.verdict === 'notWater') {
      notes.push(strings.gifts.landfill.waterOnly);
    } else if (plan.verdict === 'nearChannel') {
      notes.push(strings.gifts.landfill.nearChannel);
    } else if (plan.verdict === 'blocked') {
      notes.push(strings.cannotBuild);
    } else if (plan.blockedCount > 0) {
      notes.push(strings.someBlocked(plan.blockedCount));
    }
    if (plan.buildings.length > 0) {
      notes.push(strings.includesBuildings(plan.buildings.length));
    }
    if (isLine && end === null && this.isOnPhone) {
      notes.push(isArea ? strings.chooseCorner : strings.chooseEnd);
    }
    if (isArea && isBuildable && !this.isOnPhone) {
      notes.push(strings.desktop.areaHint);
    }

    setText(this.planNote, notes.join('\n'));
    setVisible(this.planNote, notes.length > 0);
    this.planLabel.classList.toggle('blocked', !isBuildable && plan.verdict !== 'nothing');
    this.planLabel.classList.toggle('nothing', plan.verdict === 'nothing');
  }

  // Pass null to put the card away
  showInspection(place: Place | null, found: Inspection | null) {
    const isNew = this.inspected === null || place === null;
    this.inspected = place;
    if (isNew) {
      setVisible(this.card, place !== null);
    }
    if (found === null) {
      return;
    }

    const gift = found.gift === null ? null : getGiftBuilding(found.gift) as GiftBuilding;
    setText(byId('inspectedZone'), gift === null ? strings.zones[found.zone] : strings.gifts.names[gift.id]);
    const note = byId('inspectedNote');
    const effects = gift === null ? '' : describeEffects(gift, found.debt)
      .concat(found.condition === null ? [] : describeLack(gift, found.condition)).join('\n');
    if (note.textContent !== effects) {
      setText(note, effects);
      setVisible(note, effects !== '');
      this.cardSize = null;
    }
    const values = byId('inspectedValues');
    (['density', 'landValue', 'crime', 'pollution', 'growth'] as Array<keyof typeof strings.inspection>)
      .forEach((key, i) => {
        if (values.children.length <= i) {
          const row = document.createElement('div');
          row.appendChild(document.createElement('dt'));
          row.appendChild(document.createElement('dd'));
          values.appendChild(row);
        }
        const {label, values: texts} = strings.inspection[key];
        const [term, value] = [].slice.call(values.children[i].children) as HTMLElement[];
        setText(term, label);
        setText(value, texts[found[key]]);
      });
  }

  // Call when the texts may have changed their size
  forgetSizes() {
    this.planSize = this.cardSize = null;
  }

  // The size of the label for what would be built
  getPlanSize(): Size | null {
    if (this.planSize === null && this.placement.plan !== null) {
      this.planSize = measure(this.planLabel);
    }
    return this.planSize;
  }

  // The size of the card about the place being inspected, which must be in view
  getCardSize(): Size {
    return this.cardSize = this.cardSize || measure(this.card);
  }

  // What floats on top of the map
  getObstacles(): Area[] {
    if (!this.isOnPhone) {
      return [];
    }
    const {bottom, left, right, top} = byId('pauseButton').getBoundingClientRect();
    return [{bottom, left, right, top}];
  }

  // Does this part of the screen hide some of what would be built, or its label?
  isPlanBehind(area: Area): boolean {
    const {isArea, plan} = this.placement;
    const bounds = this.placement.getBounds();
    if (plan === null || bounds === null) {
      return false;
    }
    const {left, top} = this.planPosition;
    const {width, height} = this.getPlanSize() as Size;
    return overlaps({bottom: top + height, left, right: left + width, top}, area) ||
           (isArea ? overlaps(this.camera.mapToScreen(bounds), area) :
            plan.cells.some((cell) => overlaps(this.camera.mapToScreen(toArea(cell, cell)), area)));
  }

  // Call whenever the map may have moved
  position() {
    if (this.placement.plan === null && this.inspected === null) {
      return;
    }

    const clear = this.camera.getClearArea();
    const top = {...clear, top: clear.top + (this.isOnPhone ? NOTICE_HEIGHT : 0)};
    const obstacles = this.getObstacles();

    const {start, end} = this.placement;
    const all = this.placement.getBounds();
    if (all !== null && start !== null) {
      const size = this.getPlanSize() as Size;
      const last = end || start;
      const targets = this.placement.isLine ? [all, toArea(last, last)] : [all];
      this.planPosition = placeLabel(size, targets.map((t) => this.camera.mapToScreen(t)), top, obstacles);
      move(this.planLabel, this.planPosition);
    }

    if (this.inspected !== null) {
      const target = this.camera.mapToScreen(toArea(this.inspected, this.inspected));
      move(this.card, placeLabel(this.getCardSize(), [target], top, obstacles));
    }
  }
}


const measure = (element: HTMLElement): Size => ({height: element.offsetHeight, width: element.offsetWidth});

function move(element: HTMLElement, {left, top}: {left: number, top: number}) {
  element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}
