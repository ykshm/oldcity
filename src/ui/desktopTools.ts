/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { ToolName } from './construction';

/*
 * The tools on the screen for computers, in the order in which they are shown.
 */

// The first stands for finding out about places
export type DesktopTool = 'query' | ToolName;

export const DESKTOP_TOOLS: DesktopTool[] = ['bulldozer', 'query', 'wire', 'road', 'rail', 'residential', 'commercial',
                                             'industrial', 'police', 'fire', 'park', 'stadium', 'coal', 'nuclear', 'port',
                                             'airport'];
// Those that come three in a row, as in the original game. Their names are short
export const NARROW_TOOLS: DesktopTool[] = ['bulldozer', 'query', 'wire', 'residential', 'commercial', 'industrial'];

// The colours around the place under the mouse, as in the original game or close to them
const COLOURS: {[tool: string]: string} = {
  bulldozer: '#e6a06e', commercial: '#6666e6', fire: '#ff3b3b', industrial: '#ffff00', park: '#00e600', police: '#3b6cff',
  rail: '#a0a000', residential: '#00e600', road: '#bfbfbf', wire: '#ffff00',
};
export const getToolColour = (tool: DesktopTool): string => COLOURS[tool] || '#ffffff';

const DRAGGED: DesktopTool[] = ['road', 'rail', 'wire', 'park', 'bulldozer', 'residential', 'commercial', 'industrial'];

// Does it go on building as the mouse is dragged? Not those that cost a lot: a slip of the hand would be expensive
export const isDragged = (tool: DesktopTool) => DRAGGED.indexOf(tool) !== -1;

// The one that comes after (1) or before (-1)
export function getNeighbour(tool: DesktopTool, step: number): DesktopTool {
  const {length} = DESKTOP_TOOLS;
  return DESKTOP_TOOLS[(DESKTOP_TOOLS.indexOf(tool) + step + length) % length];
}
