/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

/*
 * Every text the player sees, other than those that never change and are written in index.html's noscript section.
 */

const groupDigits = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, ',');

export const strings = {
  gameTitle: 'Old City',
  defaultCityName: 'マイタウン',

  loading: '読み込み中',
  loadingFailed: '画像を読み込めませんでした。通信の状態を確かめて、もう一度開いてください。',
  retry: 'もう一度開く',

  continueGame: '続きから',
  newCity: '新しい都市',
  about: 'このゲームについて',
  saveUnreadable: '保存された都市を読み込めませんでした。',
  cannotStore: 'このブラウザの設定では、都市を保存できません。',

  overwriteTitle: '新しい都市を始めますか',
  overwriteText: '保存されている都市は消えます。元に戻せません。',
  overwriteConfirm: '消して始める',
  cancel: 'やめる',

  funds: (amount: number) => '$' + groupDigits(amount),
  date: (year: number, month: number) => `${year}年${month + 1}月`,
  population: (count: number) => `人口 ${groupDigits(count)}`,
  paused: '停止中',

  demandLabels: ['住', '商', '工'],
  demandSummary: (levels: string[]) => `需要 住宅${levels[0]} 商業${levels[1]} 工業${levels[2]}`,
  demandHigh: '不足',
  demandNone: 'なし',
  demandLow: '過剰',

  menu: 'メニュー',
  pause: '一時停止',
  resume: '再開',

  toolbar: '道具',
  tools: {
    view: '見る',
    bulldoze: '撤去',
    transport: '交通',
    zones: '区画',
    power: '電力',
    facilities: '施設',
  },

  menuNotReady: 'メニューは準備中です',
  saveFailed: '都市を保存できませんでした',
};
