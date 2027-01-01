/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { City } from './city';
import { isLineTool, ToolName } from './construction';
import { DESKTOP_TOOLS, DesktopTool, isDragged } from './desktopTools';
import { byId, create, setText } from './dom';
import { strings } from './strings';
import { paintIcon } from './tileIcons';

/*
 * The tools at the left of the screen for computers: all of them with a picture, name and price, and above them the one in
 * use.
 */

const PICTURE_SIZE = 48; // px

// Not built from tiles. As on the screen for phones
const BULLDOZER = '<svg viewBox="0 0 32 32" aria-hidden="true">' +
  '<path d="M4 11v13M4 18h5M9 14h15v6H9zM13 14V7h7v7M11 25h12a2.5 2.5 0 0 0 0-5H11a2.5 2.5 0 0 0 0 5z"/></svg>';

const KEYS: {[tool: string]: string} = {bulldozer: 'B', rail: 'T', road: 'R', wire: 'P'};

export const getToolName = (tool: DesktopTool): string => tool === 'query' ? strings.desktop.query : strings.toolNames[tool];

function getHint(tool: DesktopTool): string {
  const {toolHint} = strings.desktop;
  const hint = tool === 'query' ? toolHint.query : tool === 'bulldozer' ? toolHint.bulldozer :
    isLineTool(tool) || tool === 'park' ? toolHint.straight : isDragged(tool) ? toolHint.many : toolHint.one;
  return tool in KEYS ? `${hint}\n${toolHint.key(KEYS[tool])}` : hint;
}

export class ToolPalette {
  private buttons: {[tool: string]: HTMLButtonElement} = {};
  private tool: DesktopTool = 'query';

  constructor(private city: City, tileImage: HTMLImageElement, onSelect: (tool: DesktopTool) => void) {
    const list = byId('paletteTools');
    DESKTOP_TOOLS.forEach((tool) => {
      const button = create('button', 'tool');
      button.type = 'button';
      button.setAttribute('data-build', tool);
      button.appendChild(makePicture(tool, tileImage));
      button.appendChild(create('span', 'toolName', getToolName(tool)));
      button.appendChild(create('span', 'toolPrice', this.describePrice(tool)));
      button.title = `${getToolName(tool)} ${this.describePrice(tool)}\n${getHint(tool)}`;
      button.addEventListener('click', () => onSelect(tool));
      this.buttons[tool] = button;
      list.appendChild(button);
    });
  }

  select(tool: DesktopTool) {
    this.tool = tool;
    DESKTOP_TOOLS.forEach((other) => this.buttons[other].setAttribute('aria-pressed', String(other === tool)));
    // With too little height, they scroll
    if (tool in this.buttons) {
      this.buttons[tool].scrollIntoView({block: 'nearest'});
    }

    setText(byId('chosenName'), getToolName(tool));
    setText(byId('chosenNote'), tool === 'query' ? strings.desktop.free :
      `${this.describePrice(tool)} ${strings.desktop.size(this.city.construction.getSize(tool))}`);
    this.updateFunds();
  }

  // Marks the tools that the city can't afford
  updateFunds() {
    const isTooExpensive = (tool: DesktopTool) =>
      tool !== 'query' && this.city.construction.getPrice(tool) > this.city.funds;
    DESKTOP_TOOLS.forEach((tool) => this.buttons[tool].classList.toggle('tooExpensive', isTooExpensive(tool)));
    byId('chosenTool').classList.toggle('tooExpensive', isTooExpensive(this.tool));
  }

  private describePrice(tool: DesktopTool): string {
    return tool === 'query' ? strings.desktop.free : strings.funds(this.city.construction.getPrice(tool));
  }
}


function makePicture(tool: DesktopTool, tileImage: HTMLImageElement): HTMLElement {
  const frame = create('span', 'picture ' + tool);
  if (tool === 'query') {
    frame.textContent = '?';
    frame.setAttribute('aria-hidden', 'true');
  } else if (tool === 'bulldozer') {
    frame.innerHTML = BULLDOZER;
  } else {
    frame.appendChild(cutPicture(tool, tileImage));
  }
  return frame;
}

// Tiles are shown at their size, or a single one at three times that. Of anything larger, the middle has to do
function cutPicture(tool: ToolName, tileImage: HTMLImageElement): HTMLCanvasElement {
  const whole = create('canvas');
  paintIcon(whole, tileImage, tool);
  const canvas = create('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = canvas.height = PICTURE_SIZE;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  context.imageSmoothingEnabled = false;
  const size = whole.width < PICTURE_SIZE ? PICTURE_SIZE : whole.width;
  const offset = (PICTURE_SIZE - size) / 2;
  context.drawImage(whole, offset, offset, size, size);
  return canvas;
}
