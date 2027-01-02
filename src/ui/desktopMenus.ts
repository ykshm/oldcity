/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { City, DISASTERS } from './city';
import { GameSheets } from './gameSheets';
import { Menu, MenuItem } from './menuBar';
import { strings } from './strings';
import { countGifts } from './toolPalette';

/*
 * The menus of the screen for computers, and what is in them. The phone has all of this in one sheet.
 */

export interface MenuListener {
  onNewCity(): void;
  onCities(): void;
  onExport(): void;
  onStatus(): void;
  onControls(): void;
  onGraph(): void;
  // The map of the whole city
  isOverviewOpen(): boolean;
  onOverview(isOpen: boolean): void;
  // Has it been moved away from its corner?
  isOverviewMoved(): boolean;
  onOverviewBack(): void;
  isSaved(): boolean;
}

export function makeMenus(city: City, sheets: GameSheets, listener: MenuListener): Menu[] {
  const {menuItems, desktop} = strings;
  const {menus} = desktop;
  return [
    {
      getItems: () => [
        {name: 'controls', onPress: () => listener.onControls(), text: menus.controls, type: 'action'},
        {type: 'line'},
        {name: 'about', text: strings.about, type: 'link', url: 'about.html'},
      ],
      hint: menus.hint,
      name: 'game',
      title: strings.gameTitle,
    },
    {
      getItems: () => [
        {name: 'newCity', onPress: () => listener.onNewCity(), text: menus.newCity, type: 'action'},
        {hint: menus.citiesHint, name: 'cities', onPress: () => listener.onCities(), text: menuItems.cities, type: 'action'},
        {name: 'export', onPress: () => listener.onExport(), text: menuItems.exportCity, type: 'action'},
        {type: 'line'},
        {text: listener.isSaved() ? menus.saved : strings.saveFailed, type: 'note'},
      ],
      name: 'city',
      title: menus.city,
    },
    {
      getItems: () => [
        ...sheets.getSettings().map(({isOn, name, set, texts}): MenuItem =>
          ({hint: texts.note, isOn, name, onChanged: set, text: texts.title, type: 'switch'})),
        {type: 'line'},
        {name: 'settings', onPress: () => sheets.openSettings(), text: menus.allSettings, type: 'action'},
      ],
      name: 'settings',
      title: menuItems.settings,
    },
    {
      getItems: () => DISASTERS.map((disaster): MenuItem => {
        const isDisabled = disaster === 'meltdown' && !city.hasNuclearPlant;
        return {
          hint: isDisabled ? strings.disasters.noPlant : strings.disasters.notes[disaster],
          isDisabled,
          name: disaster,
          onPress: () => sheets.askForDisaster(disaster),
          text: strings.disasters.names[disaster],
          type: 'action',
        };
      }),
      name: 'disasters',
      title: menuItems.disasters,
    },
    {
      getItems: () => {
        const gifts: MenuItem[] = city.hasGifts ? [{
          name: 'gifts', onPress: () => sheets.openGifts(),
          text: menuItems.gifts(countGifts(city.getGifts()) + city.getLandfill().left), type: 'action',
        }] : [];
        return [
          {name: 'budget', onPress: () => sheets.openBudget(), text: menuItems.budget, type: 'action'},
          {name: 'status', onPress: () => listener.onStatus(), text: menuItems.status, type: 'action'},
          {name: 'graph', onPress: () => listener.onGraph(), text: desktop.graph.title, type: 'action'},
          ...gifts,
          {name: 'history', onPress: () => sheets.openHistory(), text: menuItems.history, type: 'action'},
          {type: 'line'},
          {isOn: listener.isOverviewOpen(), name: 'overview', onChanged: (isOn) => listener.onOverview(isOn),
           text: desktop.overview.title, type: 'switch'},
          {isDisabled: !listener.isOverviewMoved(), name: 'overviewBack', onPress: () => listener.onOverviewBack(),
           text: desktop.overview.moveBack, type: 'action'},
        ];
      },
      name: 'windows',
      title: menus.windows,
    },
  ];
}
