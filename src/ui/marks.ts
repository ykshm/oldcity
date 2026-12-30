/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { Place } from './construction';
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
const FONT = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP", sans-serif';

const FLASH_TIME = 450; // ms
const SPENT_TIME = 1400;
const SPENT_RISE = 26;  // px
const MARK_RADIUS = 13; // px. Of the marks at the ends of a road

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class Marks {
  inspected: Place | null = null;

  private built: Built | null = null;
  private builtAt = 0;

  constructor(private placement: Placement) {}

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
    const {isBuildable, isLine, plan, start, end} = this.placement;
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

    // Far away, only the colours fit
    const isLarge = frame.tileSize >= 8 * ratio;
    const isAffordable = plan.verdict !== 'noMoney';
    for (const cell of plan.cells) {
      const box = getBox(frame, cell, cell);
      if (box.x > context.canvas.width || box.y > context.canvas.height || box.x + box.width < 0 ||
          box.y + box.height < 0) {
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

    const colour = isBuildable || plan.verdict === 'nothing' ? BLUE : RED;
    if (end !== null) {
      paintEnd(context, getBox(frame, end, end), strings.lineEnd, colour, ratio);
    }
    paintEnd(context, getBox(frame, start, start), strings.lineStart, colour, ratio);
  }

  private paintBuilt(context: CanvasRenderingContext2D, frame: Frame, built: Built, elapsed: number) {
    const ratio = frame.pixelRatio;
    const cells = built.cells.filter((cell) => cell.state === 'build');

    if (elapsed < FLASH_TIME) {
      context.globalAlpha = 0.85 * (1 - elapsed / FLASH_TIME);
      cells.forEach((cell) => fill(context, getBox(frame, cell, cell), WHITE));
    }

    // What it cost floats up from the last tile of a road, or the middle of a building
    const last = cells[cells.length - 1];
    const box = this.isLine(built) ? getBox(frame, last, last) : getBox(frame, cells[0], last);
    const share = Math.min(elapsed / SPENT_TIME, 1);
    const x = box.x + box.width / 2;
    const y = box.y + (this.isLine(built) ? 0 : box.height / 2) - SPENT_RISE * share * ratio;
    context.globalAlpha = Math.min(1, (1 - share) * 3);
    context.font = `700 ${18 * ratio}px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    context.lineWidth = 5 * ratio;
    context.strokeStyle = '#14181e';
    context.strokeText(strings.spent(built.cost), x, y);
    context.fillStyle = WHITE;
    context.fillText(strings.spent(built.cost), x, y);
    context.globalAlpha = 1;
  }

  private isLine(built: Built): boolean {
    return built.tool === 'road' || built.tool === 'rail' || built.tool === 'wire';
  }
}


// The box on the canvas from one tile to another, with whole numbers as the map itself is painted
function getBox({tileSize, originX, originY}: Frame, first: Place, last: Place): Box {
  const x = Math.round(first.x * tileSize) - originX;
  const y = Math.round(first.y * tileSize) - originY;
  return {x, y, width: Math.round((last.x + 1) * tileSize) - originX - x,
          height: Math.round((last.y + 1) * tileSize) - originY - y};
}


function fill(context: CanvasRenderingContext2D, box: Box, colour: string) {
  context.fillStyle = colour;
  context.fillRect(box.x, box.y, box.width, box.height);
}


// A line of the given width along the inside of the box, or outside if the inset is negative
function strokeInside(context: CanvasRenderingContext2D, box: Box, colour: string, width: number, inset: number) {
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
  context.font = `700 ${14 * ratio}px ${FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, x, y + ratio / 2);
}
