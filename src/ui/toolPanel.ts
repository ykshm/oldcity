/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { City } from './city';
import { ToolName } from './construction';
import { byId, setText, setVisible } from './dom';
import { Placement } from './placement';
import { strings } from './strings';
import { paintIcon } from './tileIcons';

/*
 * Everything at the bottom: the categories, the row of tools of the chosen category, and above those the buttons that
 * decide about what is marked on the map.
 */

const CATEGORIES: {[category: string]: ToolName[]} = {
  bulldoze: ['bulldozer'],
  transport: ['road', 'rail', 'port', 'airport'],
  zones: ['residential', 'commercial', 'industrial'],
  power: ['wire', 'coal', 'nuclear'],
  facilities: ['park', 'police', 'fire', 'stadium'],
};

const CATEGORY_ICONS: {[category: string]: ToolName} =
  {transport: 'road', zones: 'residential', power: 'coal', facilities: 'police'};

export interface ToolPanelListener {
  onSelectTool(tool: ToolName | null): void;
  onBuild(): void;
  onCancel(): void;
  onTurnCorner(): void;
}

export class ToolPanel {
  private screen = byId('gameScreen');
  private row = byId('toolRow');
  private buildButton = byId<HTMLButtonElement>('buildButton');
  private turnButton = byId('turnButton');
  private categoryButtons: HTMLElement[];
  private toolButtons: {[tool: string]: HTMLElement} = {};

  // The one used last in each category
  private lastTools: {[category: string]: ToolName} = {};
  private category: string | null = null;

  constructor(private city: City, private placement: Placement, private tileImage: HTMLImageElement,
              private listener: ToolPanelListener) {
    this.categoryButtons = [].slice.call(document.querySelectorAll('#toolbar button')) as HTMLElement[];
    this.categoryButtons.forEach((button) => {
      const category = button.getAttribute('data-tool') as string;
      button.addEventListener('click', () => this.chooseCategory(category));
      if (category in CATEGORY_ICONS) {
        paintIcon(button.querySelector('canvas') as HTMLCanvasElement, tileImage, CATEGORY_ICONS[category]);
      }
    });

    this.buildButton.addEventListener('click', () => listener.onBuild());
    byId('cancelPlanButton').addEventListener('click', () => listener.onCancel());
    this.turnButton.addEventListener('click', () => listener.onTurnCorner());
  }

  // Brings everything in line with the placement
  update() {
    const {plan, hasCorner, isBuildable, tool} = this.placement;
    const isRowShown = this.category !== null && CATEGORIES[this.category].length > 1;

    setVisible(this.row, isRowShown);
    setVisible(byId('actionBar'), plan !== null);
    this.screen.classList.toggle('hasTool', tool !== null);
    this.screen.classList.toggle('hasRow', isRowShown);
    this.screen.classList.toggle('hasActions', plan !== null);

    this.categoryButtons.forEach((button) => {
      const isChosen = button.getAttribute('data-tool') ===
        (this.category || (tool === null ? 'view' : null));
      button.setAttribute('aria-pressed', String(isChosen));
    });

    for (const name of Object.keys(this.toolButtons)) {
      this.toolButtons[name].setAttribute('aria-pressed', String(name === tool));
    }
    this.updateFunds();

    if (plan !== null) {
      const isBulldozer = tool === 'bulldozer';
      // This one is always free
      const text = tool === 'landfill' ? strings.gifts.landfill.build : isBuildable ? (isBulldozer ? strings.bulldozeFor : strings.buildFor)(plan.cost) :
        isBulldozer ? strings.bulldoze : strings.build;
      setText(this.buildButton, text);
      this.buildButton.disabled = !isBuildable;
      setVisible(this.turnButton, hasCorner);
    }
  }

  // For a tool that isn't in any of the categories. Call update after selecting it
  leaveCategory() {
    this.category = null;
  }

  // Marks the tools that the city can't afford
  updateFunds() {
    for (const name of Object.keys(this.toolButtons)) {
      const isTooExpensive = this.city.construction.getPrice(name as ToolName) > this.city.funds;
      const button = this.toolButtons[name];
      button.classList.toggle('tooExpensive', isTooExpensive);
      button.setAttribute('aria-label', this.describe(name as ToolName, isTooExpensive));
    }
  }

  private chooseCategory(category: string) {
    if (category === 'view') {
      this.category = null;
      this.listener.onSelectTool(null);
      return;
    }

    if (category !== this.category) {
      this.category = category;
      this.row.setAttribute('data-category', category);
      this.fillRow(CATEGORIES[category]);
    }

    const tool = this.lastTools[category] || CATEGORIES[category][0];
    // Pressing the category again must not lose what is marked
    if (tool !== this.placement.tool) {
      this.listener.onSelectTool(tool);
    }
  }

  private fillRow(tools: ToolName[]) {
    this.row.textContent = '';
    this.toolButtons = {};
    if (tools.length < 2) {
      return;
    }

    tools.forEach((tool) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('data-build', tool);

      const icon = document.createElement('canvas');
      icon.className = 'icon ' + tool;
      paintIcon(icon, this.tileImage, tool);
      button.appendChild(icon);

      const texts = document.createElement('span');
      texts.className = 'texts';
      [['name', strings.toolNames[tool]], ['price', strings.funds(this.city.construction.getPrice(tool))]]
        .forEach(([className, text]) => {
          const span = document.createElement('span');
          span.className = className;
          span.textContent = text;
          texts.appendChild(span);
        });
      button.appendChild(texts);

      button.addEventListener('click', () => {
        this.lastTools[this.category as string] = tool;
        if (tool !== this.placement.tool) {
          this.listener.onSelectTool(tool);
        }
      });
      this.toolButtons[tool] = button;
      this.row.appendChild(button);
    });
  }

  private describe(tool: ToolName, isTooExpensive: boolean): string {
    const text = strings.planTitle(strings.toolNames[tool], this.city.construction.getPrice(tool));
    return isTooExpensive ? `${text} ${strings.notAffordable}` : text;
  }
}
