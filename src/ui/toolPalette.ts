/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { isGiftTool } from '../giftTable';
import { City } from './city';
import { isLineTool } from './construction';
import { DesktopTool, isDragged, NARROW_TOOLS } from './desktopTools';
import { byId, create, setText, setVisible } from './dom';
import { strings } from './strings';
import { makePicture, PALETTE_TOOLS, PaletteTool } from './toolPictures';

/*
 * The tools at the left of the screen for computers: all of them with a picture, name and price, and above them the one in
 * use.
 */

const KEYS: {[tool: string]: string} = {bulldozer: 'B', rail: 'T', road: 'R', wire: 'P'};

// From the one that takes the most room to the one that takes the least. See css/desktop.css
const ROOMS = ['roomy', 'normal', 'tight', 'noPrices', 'small'];

export const getToolName = (tool: DesktopTool): string => tool === 'query' ? strings.desktop.query : strings.toolNames[tool];

// Everything that the city was given is behind one button, except for the landfill
export const findButton = (tool: DesktopTool): PaletteTool => tool !== 'landfill' && isGiftTool(tool) ? 'gifts' : tool;

function getHint(tool: PaletteTool): string {
  const {toolHint} = strings.desktop;
  const hint = tool === 'gifts' ? toolHint.gifts : tool === 'landfill' ? toolHint.landfill : tool === 'query' ? toolHint.query :
    tool === 'bulldozer' ? toolHint.bulldozer : isLineTool(tool) || tool === 'park' ? toolHint.straight :
    isDragged(tool) ? toolHint.many : toolHint.one;
  return tool in KEYS ? `${hint}\n${toolHint.key(KEYS[tool])}` : hint;
}

// How many buildings the city was given that aren't on the map
export const countGifts = (gifts: Array<{given: number, buildings: Array<{placed: number}>}>): number =>
  gifts.reduce((sum, {buildings, given}) =>
    sum + Math.max(0, given - buildings.reduce((placed, building) => placed + building.placed, 0)), 0);

export class ToolPalette {
  private palette = byId('palette');
  private list = byId('paletteTools');
  private buttons = {} as {[tool in PaletteTool]: HTMLButtonElement};
  private prices = {} as {[tool in PaletteTool]: HTMLElement};
  private tool: DesktopTool = 'query';

  constructor(private city: City, onSelect: (tool: PaletteTool) => void) {
    PALETTE_TOOLS.forEach((tool) => {
      const button = create('button', 'tool');
      const isOfferedByTheCity = tool === 'gifts' || tool === 'landfill';
      const name = tool === 'gifts' ? strings.gifts.title : getToolName(tool);
      button.type = 'button';
      button.setAttribute('data-build', tool);
      button.classList.toggle('isNarrow', NARROW_TOOLS.indexOf(tool as DesktopTool) !== -1);
      button.appendChild(makePicture(tool));
      button.appendChild(create('span', 'toolName', name));
      const price = this.prices[tool] = create('span', 'toolPrice', isOfferedByTheCity ? '' : this.describePrice(tool));
      button.appendChild(price);
      if (isOfferedByTheCity) {
        // Where there is no room for the line with the price
        button.appendChild(create('span', 'toolBadge'));
      }
      button.title = `${name}${isOfferedByTheCity ? '' : ' ' + this.describePrice(tool)}\n${getHint(tool)}`;
      button.addEventListener('click', () => onSelect(tool));
      this.buttons[tool] = button;
      this.list.appendChild(button);
    });
    this.updateGifts();
  }

  // Also for something that the city was given
  select(tool: DesktopTool) {
    this.tool = tool;
    const chosen = findButton(tool);
    PALETTE_TOOLS.forEach((other) => this.buttons[other].setAttribute('aria-pressed', String(other === chosen)));
    // With too little height, they scroll
    this.buttons[chosen].scrollIntoView({block: 'nearest'});

    const {areaNote, free, landfillLeft, size} = strings.desktop;
    setText(byId('chosenName'), getToolName(tool));
    setText(byId('chosenNote'), tool === 'query' ? free : tool === 'bulldozer' ? `${this.describePrice(tool)} ${areaNote}` :
      (tool === 'landfill' ? landfillLeft(this.city.getLandfill().left) : isGiftTool(tool) ? strings.gifts.title :
       this.describePrice(tool)) + ' ' + size(this.city.construction.getSize(tool)));
    this.palette.classList.toggle('hasLongName', getToolName(tool).length > 6);
    this.updateFunds();
  }

  // Marks the tools that the city can't afford
  updateFunds() {
    const isTooExpensive = (tool: PaletteTool) => tool !== 'query' && tool !== 'gifts' && !isGiftTool(tool) &&
      this.city.construction.getPrice(tool) > this.city.funds;
    PALETTE_TOOLS.forEach((tool) => this.buttons[tool].classList.toggle('tooExpensive', isTooExpensive(tool)));
    byId('chosenTool').classList.toggle('tooExpensive', isTooExpensive(this.tool));
  }

  // Shows what there is to place, if cities are given anything at all
  updateGifts() {
    const {city} = this;
    const {giftsLeft, landfillLeft} = strings.desktop;
    const show = (tool: PaletteTool, count: number, text: string) => {
      const button = this.buttons[tool];
      setText(this.prices[tool], text);
      const badge = button.querySelector('.toolBadge') as HTMLElement;
      setText(badge, String(count));
      setVisible(badge, count > 0);
      button.classList.toggle('isEmpty', count === 0);
    };

    if (city.hasGifts) {
      const gifts = countGifts(city.getGifts());
      const {left} = city.getLandfill();
      show('gifts', gifts, giftsLeft(gifts));
      show('landfill', left, landfillLeft(left));
      if (this.tool === 'landfill') {
        this.select(this.tool);
      }
    }
    if (this.buttons.gifts.hidden === city.hasGifts) {
      setVisible(this.buttons.gifts, city.hasGifts);
      setVisible(this.buttons.landfill, city.hasGifts);
      this.fit();
    }
  }

  // Makes the most of the height there is. With less, first the prices go, of which the one of the tool in use is still at
  // the top
  fit() {
    const {list, palette} = this;
    for (const room of ROOMS) {
      palette.setAttribute('data-room', room);
      if (list.scrollHeight <= list.clientHeight) {
        return;
      }
    }
  }

  private describePrice(tool: DesktopTool): string {
    return tool === 'query' ? strings.desktop.free : strings.funds(this.city.construction.getPrice(tool));
  }
}
