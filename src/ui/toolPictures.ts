/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { DESKTOP_TOOLS, DesktopTool } from './desktopTools';
import { create } from './dom';

/*
 * The pictures of the tools on the screen for computers: those of the original game, and two in the same manner. Where they
 * come from is in docs/UPSTREAM.md, and how the file was made in scripts/tool-pictures/.
 */

// Tools as far as the palette is concerned. The first of these two stands for all the buildings that the city was given
export type PaletteTool = DesktopTool | 'gifts';

interface Size {
  width: number;
  height: number;
}

// Each has a square of this size in the file, and another below it for when the tool is in use. css/desktop.css has it too
const CELL = 60;
const ORDER: PaletteTool[] = ['bulldozer', 'query', 'wire', 'road', 'rail', 'residential', 'commercial', 'industrial', 'police',
                              'fire', 'park', 'stadium', 'coal', 'nuclear', 'port', 'airport', 'gifts', 'landfill'];

const SMALL: Size = {height: 34, width: 34};
const ZONE: Size = {height: 50, width: 34};
const LINE: Size = {height: 24, width: 56};
const LARGE: Size = {height: 42, width: 42};
const SIZES: {[tool: string]: Size} = {
  airport: {height: 58, width: 58}, coal: LARGE, commercial: ZONE, industrial: ZONE, nuclear: LARGE, port: LARGE, rail: LINE,
  residential: ZONE, road: LINE, stadium: LARGE,
};

export const PALETTE_TOOLS: PaletteTool[] = [...DESKTOP_TOOLS, 'gifts', 'landfill'];

export function findPicture(tool: PaletteTool): Size & {x: number} {
  return {...(SIZES[tool] || SMALL), x: ORDER.indexOf(tool) * CELL};
}

export function makePicture(tool: PaletteTool): HTMLElement {
  const {height, width, x} = findPicture(tool);
  const picture = create('span', 'picture');
  picture.setAttribute('aria-hidden', 'true');
  picture.style.width = width + 'px';
  picture.style.height = height + 'px';
  picture.style.backgroundPositionX = -x + 'px';
  return picture;
}
