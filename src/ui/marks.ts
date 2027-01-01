/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Cell, Place, Plan } from './construction';
import { prepareText } from './fonts';
import { Frame } from './mapView';
import { Built, Placement } from './placement';
import { strings } from './strings';

/*
 * Paints what the player has marked on the map: where something would be built, and which place is being inspected. Also
 * confirms with a flash that something was built.
 */

const BLUE = '#1f6bff';
const BLUE_FILL = 'rgba(47, 123, 246, 0.45)';
const RED = '#e02424';
const RED_FILL = 'rgba(224, 36, 36, 0.4)';
const PRESENT_FILL = 'rgba(255, 255, 255, 0.35)';
const WHITE = '#ffffff';
const DARK = 'rgba(0, 0, 0, 0.75)';

const FLASH_TIME = 450; // ms
const SPENT_TIME = 1400;
const SPENT_RISE = 26;  // px
const MARK_RADIUS = 13; // px. Of the marks at the ends of a road

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class Marks {
  inspected: Place | null = null;

  private built: Built | null = null;
  private builtAt = 0;

  // On a phone, the ends of what is marked are labelled, as they are chosen one after the other
  constructor(private placement: Placement, private areEndsLabelled: boolean = true) {}

  celebrate(built: Built, now: number) {
    this.built = built;
    this.builtAt = now;
  }

  // Does the picture change by itself?
  isMoving(now: number): boolean {
    if (this.built !== null && now - this.builtAt > SPENT_TIME) {
      this.built = null;
      return true; // One last time, without it
    }
    return this.built !== null;
  }

  paint = (context: CanvasRenderingContext2D, frame: Frame) => {
    context.save();
    if (this.placement.plan !== null) {
      this.paintPlan(context, frame);
    }
    if (this.inspected !== null) {
      const box = getBox(frame, this.inspected, this.inspected);
      strokeInside(context, box, DARK, 5 * frame.pixelRatio, -1.5 * frame.pixelRatio);
      strokeInside(context, box, WHITE, 3 * frame.pixelRatio, -0.5 * frame.pixelRatio);
    }
    if (this.built !== null) {
      this.paintBuilt(context, frame, this.built, performance.now() - this.builtAt);
    }
    context.restore();
  }

  private paintPlan(context: CanvasRenderingContext2D, frame: Frame) {
    const {isArea, isBuildable, isLine, plan, start, end} = this.placement;
    const ratio = frame.pixelRatio;
    if (plan === null || start === null) {
      return;
    }

    if (!isLine) {
      const box = getBox(frame, plan.cells[0], plan.cells[plan.cells.length - 1]);
      fill(context, box, isBuildable ? BLUE_FILL : RED_FILL);
      if (!isBuildable) {
        hatch(context, box, ratio);
      }
      strokeInside(context, box, WHITE, 1.5 * ratio, -1.5 * ratio);
      strokeInside(context, box, isBuildable ? BLUE : RED, 3 * ratio, 0);
      return;
    }

    if (isArea) {
      this.paintArea(context, frame, plan, start, end || start);
      this.paintEnds(context, frame, isBuildable || plan.verdict === 'nothing' ? BLUE : RED);
      return;
    }

    // Far away, only the colours fit
    const isLarge = frame.tileSize >= 8 * ratio;
    const isAffordable = plan.verdict !== 'noMoney';
    for (const cell of plan.cells) {
      const box = getBox(frame, cell, cell);
      if (!isOnCanvas(context, box)) {
        continue;
      }

      const isRed = cell.state === 'blocked' || (cell.state === 'build' && !isAffordable);
      fill(context, box, isRed ? RED_FILL : cell.state === 'build' ? BLUE_FILL : PRESENT_FILL);
      if (isRed && isLarge) {
        hatch(context, box, ratio);
      }
      if (isLarge) {
        strokeInside(context, box, WHITE, ratio, 0);
        strokeInside(context, box, isRed ? RED : cell.state === 'build' ? BLUE : DARK, 2 * ratio, ratio);
      }
    }

    this.paintEnds(context, frame, isBuildable || plan.verdict === 'nothing' ? BLUE : RED);
  }

  private paintEnds(context: CanvasRenderingContext2D, frame: Frame, colour: string) {
    const {start, end} = this.placement;
    if (!this.areEndsLabelled) {
      return;
    }
    if (end !== null) {
      paintEnd(context, getBox(frame, end, end), strings.lineEnd, colour, frame.pixelRatio);
    }
    if (start !== null) {
      paintEnd(context, getBox(frame, start, start), strings.lineStart, colour, frame.pixelRatio);
    }
  }

  // The rectangle, what gets cleared in it, and the outline of every building that comes down, parts of which may be
  // outside. There can be far too many tiles to outline each of them
  private paintArea(context: CanvasRenderingContext2D, frame: Frame, plan: Plan, start: Place, end: Place) {
    const ratio = frame.pixelRatio;
    const isRed = plan.verdict === 'noMoney' || plan.verdict === 'tooLarge';
    const colour = isRed ? RED : BLUE;
    const box = getBox(frame, {x: Math.min(start.x, end.x), y: Math.min(start.y, end.y)},
                       {x: Math.max(start.x, end.x), y: Math.max(start.y, end.y)});

    fillCells(context, frame, plan.cells, isRed ? RED_FILL : BLUE_FILL);
    if (isRed) {
      hatch(context, clip(context, box), ratio);
    }
    for (const {x, y, size} of plan.buildings) {
      const outline = getBox(frame, {x, y}, {x: x + size - 1, y: y + size - 1});
      if (isOnCanvas(context, outline)) {
        strokeInside(context, outline, WHITE, ratio, 0);
        strokeInside(context, outline, colour, 2 * ratio, ratio);
      }
    }
    strokeInside(context, box, WHITE, 1.5 * ratio, -1.5 * ratio);
    strokeInside(context, box, colour, 3 * ratio, 0);
  }

  private paintBuilt(context: CanvasRenderingContext2D, frame: Frame, built: Built, elapsed: number) {
    const ratio = frame.pixelRatio;
    const cells = built.cells.filter((cell) => cell.state === 'build');

    if (elapsed < FLASH_TIME) {
      context.globalAlpha = 0.85 * (1 - elapsed / FLASH_TIME);
      fillCells(context, frame, cells, WHITE);
    }

    if (built.cost === 0) {
      return;
    }

    // What it cost floats up from the last tile of a road, or the middle of a building or of what can be seen of an area
    const last = cells[cells.length - 1];
    const box = this.isLine(built) ? getBox(frame, last, last) :
      built.tool === 'bulldozer' ? clip(context, getOuterBox(frame, cells)) : getBox(frame, cells[0], last);
    const share = Math.min(elapsed / SPENT_TIME, 1);
    const x = box.x + box.width / 2;
    const y = box.y + (this.isLine(built) ? 0 : box.height / 2) - SPENT_RISE * share * ratio;
    context.globalAlpha = Math.min(1, (1 - share) * 3);
    const text = strings.spent(built.cost);
    const place = prepareText(context, text, x, y, 18 * ratio);
    context.lineJoin = 'round';
    context.lineWidth = 5 * ratio;
    context.strokeStyle = '#14181e';
    context.strokeText(text, place.x, place.y);
    context.fillStyle = WHITE;
    context.fillText(text, place.x, place.y);
    context.globalAlpha = 1;
  }

  private isLine(built: Built): boolean {
    return built.tool === 'road' || built.tool === 'rail' || built.tool === 'wire';
  }
}


// The box on the canvas from one tile to another, with whole numbers as the map itself is painted
export function getBox({tileSize, originX, originY}: Frame, first: Place, last: Place): Box {
  const x = Math.round(first.x * tileSize) - originX;
  const y = Math.round(first.y * tileSize) - originY;
  return {x, y, width: Math.round((last.x + 1) * tileSize) - originX - x,
          height: Math.round((last.y + 1) * tileSize) - originY - y};
}


// The smallest box around all of the cells
function getOuterBox(frame: Frame, cells: Cell[]): Box {
  const xs = cells.map(({x}) => x);
  const ys = cells.map(({y}) => y);
  return getBox(frame, {x: Math.min(...xs), y: Math.min(...ys)}, {x: Math.max(...xs), y: Math.max(...ys)});
}


function isOnCanvas({canvas}: CanvasRenderingContext2D, box: Box): boolean {
  return box.x <= canvas.width && box.y <= canvas.height && box.x + box.width >= 0 && box.y + box.height >= 0;
}


// The part of the box on the canvas, or the box itself if it is elsewhere
function clip(context: CanvasRenderingContext2D, box: Box): Box {
  if (!isOnCanvas(context, box)) {
    return box;
  }
  const x = Math.max(box.x, 0);
  const y = Math.max(box.y, 0);
  return {x, y, width: Math.min(box.x + box.width, context.canvas.width) - x,
          height: Math.min(box.y + box.height, context.canvas.height) - y};
}


// All in one go, as there can be many
function fillCells(context: CanvasRenderingContext2D, frame: Frame, cells: Cell[], colour: string) {
  context.beginPath();
  for (const cell of cells) {
    const box = getBox(frame, cell, cell);
    if (isOnCanvas(context, box)) {
      context.rect(box.x, box.y, box.width, box.height);
    }
  }
  context.fillStyle = colour;
  context.fill();
}


function fill(context: CanvasRenderingContext2D, box: Box, colour: string) {
  context.fillStyle = colour;
  context.fillRect(box.x, box.y, box.width, box.height);
}


// A line of the given width along the inside of the box, or outside if the inset is negative
export function strokeInside(context: CanvasRenderingContext2D, box: Box, colour: string, width: number, inset: number) {
  const offset = inset + width / 2;
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.lineJoin = 'miter';
  context.strokeRect(box.x + offset, box.y + offset, box.width - 2 * offset, box.height - 2 * offset);
}


// Says no to those who can't tell red from blue
function hatch(context: CanvasRenderingContext2D, box: Box, ratio: number) {
  const spacing = 11 * ratio;
  context.save();
  context.beginPath();
  context.rect(box.x, box.y, box.width, box.height);
  context.clip();
  context.beginPath();
  // Lines through fixed places of the canvas would seem to run together from tile to tile, but also seem to move with
  // respect to the map
  for (let offset = spacing / 2; offset < box.width + box.height; offset += spacing) {
    context.moveTo(box.x + offset, box.y);
    context.lineTo(box.x + offset - box.height, box.y + box.height);
  }
  context.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  context.lineWidth = 2 * ratio;
  context.stroke();
  context.restore();
}


function paintEnd(context: CanvasRenderingContext2D, box: Box, text: string, colour: string, ratio: number) {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  context.beginPath();
  context.arc(x, y, MARK_RADIUS * ratio, 0, 2 * Math.PI);
  context.fillStyle = WHITE;
  context.fill();
  context.strokeStyle = colour;
  context.lineWidth = 2.5 * ratio;
  context.stroke();
  context.fillStyle = colour;
  const place = prepareText(context, text, x, y + ratio / 2, 14 * ratio);
  context.fillText(text, place.x, place.y);
}
