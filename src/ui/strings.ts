/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import * as Messages from '../messages';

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

  // The names of the tools, also used for what they build
  toolNames: {
    airport: '空港',
    bulldozer: '撤去',
    coal: '石炭発電所',
    commercial: '商業地',
    fire: '消防署',
    industrial: '工業地',
    nuclear: '原子力発電所',
    park: '公園',
    police: '警察署',
    port: '港',
    rail: '線路',
    residential: '住宅地',
    road: '道路',
    stadium: 'スタジアム',
    wire: '送電線',
  } as {[tool: string]: string},
  toolList: '建てるもの',
  notAffordable: '資金不足',

  build: '建てる',
  buildFor: (cost: number) => `建てる $${groupDigits(cost)}`,
  bulldoze: '撤去する',
  bulldozeFor: (cost: number) => `撤去する $${groupDigits(cost)}`,
  turnCorner: '曲がり方',
  lineStart: '始',
  lineEnd: '終',
  chooseEnd: '終点を押してください',
  spent: (cost: number) => `−$${groupDigits(cost)}`,
  planTitle: (name: string, cost: number) => `${name} $${groupDigits(cost)}`,
  linePlanTitle: (name: string, count: number, cost: number) => `${name} ${count}マス $${groupDigits(cost)}`,
  cannotBuild: 'ここには建てられません',
  needsClearing: '先に撤去してください',
  noMoney: '資金が足りません',
  someBlocked: (count: number) => `${count}マスは建てられません`,
  alreadyThere: 'すでにあります',
  nothingToClear: '撤去できるものがありません',
  planChanged: '街の様子が変わりました。もう一度確かめてください',

  // What a place on the map is
  zones: {
    airport: '空港',
    bridge: '橋',
    church: '教会',
    clear: '空き地',
    coal: '石炭発電所',
    commercial: '商業地',
    fire: '火災',
    fireStation: '消防署',
    flood: '洪水',
    hospital: '病院',
    industrial: '工業地',
    nuclear: '原子力発電所',
    park: '公園',
    police: '警察署',
    port: '港',
    radiation: '放射能汚染',
    rail: '線路',
    residential: '住宅地',
    road: '道路',
    rubble: 'がれき',
    stadium: 'スタジアム',
    trees: '木',
    water: '水面',
    wire: '送電線',
  } as {[zone: string]: string},
  inspection: {
    density: {label: '人口密度', values: ['低い', '中くらい', '高い', '非常に高い']},
    landValue: {label: '地価', values: ['非常に低い', '低い', '中くらい', '高い']},
    crime: {label: '犯罪', values: ['少ない', 'やや多い', '多い', '危険']},
    pollution: {label: '公害', values: ['なし', '中くらい', 'ひどい', '非常にひどい']},
    growth: {label: '成長', values: ['減少', '変化なし', 'ゆっくり増加', '急速に増加']},
  },

  // What the simulation has to say. HEAVY_TRAFFIC has the same value as FUNDS_CHANGED, which is never announced
  announcements: {
    [Messages.WELCOME]: 'Old City へようこそ',

    [Messages.NEED_MORE_RESIDENTIAL]: '住宅地が足りません',
    [Messages.NEED_MORE_COMMERCIAL]: '商業地が足りません',
    [Messages.NEED_MORE_INDUSTRIAL]: '工業地が足りません',
    [Messages.NEED_MORE_ROADS]: '道路が足りません',
    [Messages.NEED_MORE_RAILS]: '線路が足りません',
    [Messages.NEED_ELECTRICITY]: '発電所が必要です',
    [Messages.NEED_STADIUM]: '住民がスタジアムを求めています',
    [Messages.NEED_SEAPORT]: '工業の発展に港が必要です',
    [Messages.NEED_AIRPORT]: '商業の発展に空港が必要です',
    [Messages.NEED_FIRE_STATION]: '住民が消防署を求めています',
    [Messages.NEED_POLICE_STATION]: '住民が警察署を求めています',
    [Messages.ROAD_NEEDS_FUNDING]: '資金不足で道路が傷んでいます',
    [Messages.FIRE_STATION_NEEDS_FUNDING]: '消防署の予算が足りません',
    [Messages.POLICE_NEEDS_FUNDING]: '警察署の予算が足りません',

    [Messages.BLACKOUTS_REPORTED]: '停電が起きています。発電所を増やしてください',
    [Messages.NOT_ENOUGH_POWER]: '電力が足りず、停電しています',
    [Messages.HIGH_CRIME]: '犯罪がとても多くなっています',
    [Messages.HIGH_POLLUTION]: '公害がとてもひどくなっています',
    [Messages.TAX_TOO_HIGH]: '税率が高すぎると住民が怒っています',
    [Messages.TRAFFIC_JAMS]: '渋滞が多発しています',
    [Messages.HEAVY_TRAFFIC]: '渋滞が発生しています',
    [Messages.NO_MONEY]: '市の資金がなくなりました',

    [Messages.EARTHQUAKE]: '大地震が発生しました',
    [Messages.EXPLOSION_REPORTED]: '爆発が起きました',
    [Messages.FIRE_REPORTED]: '火災が発生しました',
    [Messages.FLOODING_REPORTED]: '洪水が発生しました',
    [Messages.MONSTER_SIGHTED]: '怪獣が現れました',
    [Messages.NUCLEAR_MELTDOWN]: '原子力発電所で炉心溶融が起きました',
    [Messages.TORNADO_SIGHTED]: '竜巻が発生しました',
    [Messages.HELICOPTER_CRASHED]: 'ヘリコプターが墜落しました',
    [Messages.PLANE_CRASHED]: '飛行機が墜落しました',
    [Messages.SHIP_CRASHED]: '船が事故を起こしました',
    [Messages.TRAIN_CRASHED]: '列車が事故を起こしました',

    [Messages.REACHED_TOWN]: '人口が2,000人になり、町になりました',
    [Messages.REACHED_CITY]: '人口が10,000人になり、市になりました',
    [Messages.REACHED_CAPITAL]: '人口が50,000人になり、首都になりました',
    [Messages.REACHED_METROPOLIS]: '人口が100,000人になり、大都市になりました',
    [Messages.REACHED_MEGALOPOLIS]: '人口が500,000人になり、巨大都市になりました',
  } as {[subject: string]: string},
  showPlace: '場所を見る',

  menuNotReady: 'メニューは準備中です',
  saveFailed: '都市を保存できませんでした',
};
