/* Old City, a modified version of micropolisJS.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

import { GiftLoan, GiftMeasure, GiftRequirement, GIFTS, GiftToolId, PresentId } from '../giftTable';
import * as Messages from '../messages';
import { getGiftSubject } from './notices';
import { ScreenInfo } from './screenInfo';

/*
 * Every text the player sees, other than those that never change and are written in index.html's noscript section.
 */

const groupDigits = (n: number) => Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+$)/g, ',');
const MINUS = '−';
const signOf = (n: number) => Math.round(n) < 0 ? MINUS : Math.round(n) > 0 ? '+' : '';

// scripts/art/gifts.json has these too, except for the landfill
const GIFT_TOOL_NAMES: {[id in GiftToolId]: string} = {
  'amusement-park': '遊園地',
  'bank': '銀行',
  'casino': 'カジノ',
  'clock-tower': '時計塔',
  'crab-statue': 'カニの像',
  'expo': '博覧会場',
  'fire-hq': '消防本部',
  'landfill': '埋立地',
  'large-park': '大きな公園',
  'library': '図書館',
  'mayor-house': '市長公邸',
  'monument': '記念塔',
  'police-hq': '警察本部',
  'station': '駅',
  'windmill': '風車',
  'zoo': '動物園',
};
const GIFT_NAMES: {[id in PresentId | GiftToolId]: string} = {
  ...GIFT_TOOL_NAMES,
  leisure: `${GIFT_TOOL_NAMES['amusement-park']}か${GIFT_TOOL_NAMES.casino}`,
};
const MEASURE_NAMES: {[name in GiftMeasure]: string} = {
  airports: '空港', fireStations: '消防署', funds: '資金', parks: '公園のマス', policeStations: '警察署', population: '人口',
  ports: '港', rails: '線路のマス', roads: '道路のマス', schools: '学校', stadiums: 'スタジアム', year: '年',
  zones: '開発した区画',
};
const giftEarned = (name: string) => `${name}をもらいました`;
const giftAnnouncements: {[subject: string]: string} = {};
GIFTS.map(({id}): PresentId => id).concat('landfill').forEach((id) => {
  giftAnnouncements[getGiftSubject(id)] = giftEarned(GIFT_NAMES[id]);
});

export const strings = {
  gameTitle: 'Old City',
  defaultCityName: 'マイタウン',

  loading: '読み込み中',
  loadingFailed: '画像を読み込めませんでした。通信の状態を確かめて、もう一度開いてください。',
  retry: 'もう一度開く',

  continueGame: '続きから',
  newCity: '新しい都市',
  about: 'このゲームについて',
  cannotStore: 'このブラウザの設定では、都市を保存できません。',

  newCityMap: '新しい都市の地図',
  anotherMap: '別の地図にする',
  cityName: '都市の名前',
  levelLabel: '難易度と最初の資金',
  levels: ['やさしい', '普通', '難しい'],
  startCity: 'この地図で始める',
  back: '戻る',

  // The cities kept in the browser, and those in files
  cities: {
    title: '保存した都市',
    others: 'ほかの都市',
    count: (count: number, max: number) => `全部で${count}(${max}まで)`,
    more: 'その他',
    moreLabel: (name: string) => `「${name}」の書き出しと削除`,
    summary: (parts: string[]) => parts.join('、'),
    unreadable: '読み込めない都市',
    faults: {newer: '新しい版で保存されています', broken: 'データが壊れています'},
    faultNotes: {
      newer: 'このページを読み込み直すと、開けるようになることがあります。',
      broken: 'データが壊れていて、開けません。',
    },
    gone: 'この都市は、ほかのタブで消されたか、読み込めなくなっています。',

    export: 'ファイルに書き出す',
    exportFailed: '書き出せませんでした',
    exportFailedNote: '都市のデータに、あり得ない値があります。都市はそのまま残っています。',

    load: 'ファイルから読み込む',
    loaded: (name: string) => `「${name}」を読み込んで、一覧に足しました。「続きから」で遊べます。`,
    loadFailed: '読み込めませんでした',
    loadFaults: {
      broken: '都市のデータが壊れているか、あり得ない値が入っています。',
      newer: '新しい版のゲームで作ったファイルです。このページを読み込み直してから、もう一度試してください。',
      noRoom: 'ブラウザに保存する場所が足りません。',
      notCity: 'このゲームの都市のファイルではないか、途中で切れています。',
      tooLarge: 'ファイルが大きすぎます。このゲームの都市のファイルではありません。',
      unreadable: 'ファイルを開けませんでした。',
    },
    othersSafe: '今ある都市は、そのままです。',

    remove: 'この都市を消す',
    removeTitle: (name: string) => `「${name}」を消しますか`,
    removeText: (summary: string) => `${summary}。消すと、元に戻せません。`,
    removeConfirm: '消す',
    removeStale: 'ほかのタブで続きが遊ばれたので、消しませんでした。一覧を新しくしました。',

    full: (max: number) => `保存できる都市は${max}までです。新しく始めるか読み込むには、どれかを「その他」から消してください。` +
      '残したい都市は、先にファイルに書き出せます。',
    fullTitle: '都市がいっぱいです',
    fullInGame: (max: number) => `保存できる都市は${max}までです。新しく始めるには、一覧でどれかを消してください。今の都市は保存してあります。`,

    leaveTitle: '今の都市を保存できていません',
    leaveText: 'ここを離れると、最後に保存した後の分が消えます。残したいときは、やめて、先にファイルに書き出してください。',
    leaveConfirm: '保存せずに離れる',
    copied: 'ほかのタブでも遊んでいるので、別の都市として保存しました',
  },
  cancel: 'やめる',

  funds: (amount: number) => (amount < 0 ? MINUS : '') + '$' + groupDigits(amount),
  // How much more or less
  change: (amount: number) => `${signOf(amount)}$${groupDigits(amount)}`,
  count: (n: number) => (n < 0 ? MINUS : '') + groupDigits(n),
  percent: (n: number) => `${n}%`,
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
    ...GIFT_TOOL_NAMES,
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
  chooseCorner: '対角の角を押してください',
  spent: (cost: number) => `−$${groupDigits(cost)}`,
  planTitle: (name: string, cost: number) => `${name} $${groupDigits(cost)}`,
  linePlanTitle: (name: string, count: number, cost: number) => `${name} ${count}マス $${groupDigits(cost)}`,
  cannotBuild: 'ここには建てられません',
  needsClearing: '先に撤去してください',
  noMoney: '資金が足りません',
  someBlocked: (count: number) => `${count}マスは建てられません`,
  alreadyThere: 'すでにあります',
  nothingToClear: '撤去できるものがありません',
  includesBuildings: (count: number) => `建物${count}${count < 10 ? 'つ' : '個'}を含む`,
  areaTooLarge: (limit: number) => `範囲が広すぎます(${groupDigits(limit)}マスまで)`,
  planChanged: '街の様子が変わりました。もう一度確かめてください',

  // What a place on the map is
  zones: {
    airport: '空港',
    bridge: '橋',
    clear: '空き地',
    coal: '石炭発電所',
    commercial: '商業地',
    fire: '火災',
    fireStation: '消防署',
    flood: '洪水',
    gift: 'プレゼント',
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
    school: '学校',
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
    ...giftAnnouncements,
  } as {[subject: string]: string},
  showPlace: '場所を見る',
  showPlaceShort: '見る',

  close: '閉じる',
  on: 'オン',
  off: 'オフ',
  increase: (label: string) => `${label}を1上げる`,
  decrease: (label: string) => `${label}を1下げる`,

  menuItems: {
    budget: '予算',
    status: '都市の状況',
    speed: '速度',
    disasters: '災害',
    gifts: (count: number) => 'プレゼント' + (count > 0 ? `(置けるもの ${count})` : ''),
    history: 'お知らせの履歴',
    settings: '設定',
    newCity: '新しい都市',
    cities: '都市の一覧へ',
    exportCity: 'ファイルに書き出す',
  },
  speeds: ['停止', '遅い', '普通', '速い'],

  budget: {
    title: '予算',
    dueTitle: (year: number) => `${year}年の予算`,
    income: '収入(税)',
    spending: '支出',
    balance: '収支',
    after: '残高',
    taxRate: '税率',
    taxRange: '0〜20%',
    taxLater: '次の年の収入から変わります',
    services: {road: '道路・線路', police: '警察', fire: '消防'},
    share: (needed: number, allocated: number) => `$${groupDigits(needed)} のうち $${groupDigits(allocated)}`,
    giftIncome: (amount: number) => `収入のうち $${groupDigits(amount)} は、プレゼントの建物の収入です。`,
    repayment: '銀行への返済',
    debt: (amount: number) => `残り $${groupDigits(amount)}`,
    estimateNote: '次の1月に受け取り、支払う額の見込みです。',
    dueNote: '閉じると、変更せずに支払います。',
    uninhabitedNote: '住民がいないので、税の収入も支払いもまだありません。',
    notEnough: '資金が足りません。道路・線路、消防、警察の順に支払います。',
    autoStopped: '資金が足りないので、自動予算をオフにしました。配分か税率を見直してください。',
    reset: '元に戻す',
    decide: '決定',
  },

  status: {
    title: '都市の状況',
    approval: '市民の支持(毎年1月の調査)',
    approve: '支持する',
    disapprove: '支持しない',
    noSurvey: 'まだ調査していません。',
    problems: '困っていること',
    noProblems: '特にありません。',
    demand: '需要',
    statistics: '統計',
    name: '名前',
    population: '人口',
    assessedValue: '評価額',
    unknown: '未調査',
    cityClass: '都市の等級',
    score: '得点',
    level: '難易度',
    sinceLastYear: (change: number) => `前年比 ${change === 0 ? '±0' : signOf(change) + groupDigits(change)}`,
  },
  // In the order of the simulation's numbers for them (see evaluation.js)
  problems: ['犯罪', '公害', '住宅', '税金', '交通', '失業', '火災'],
  demandNames: {residential: '住宅', commercial: '商業', industrial: '工業'},
  demandWords: {
    much: ['足りない', '余っている'],
    some: ['やや足りない', 'やや余っている'],
    none: 'ちょうどよい',
  },
  cityClasses: {
    VILLAGE: '村',
    TOWN: '町',
    CITY: '市',
    CAPITAL: '首都',
    METROPOLIS: '大都市',
    MEGALOPOLIS: '巨大都市',
  } as {[cityClass: string]: string},

  disasters: {
    names: {monster: '怪獣', fire: '火災', flood: '洪水', crash: '飛行機の墜落', meltdown: '炉心溶融', tornado: '竜巻',
            earthquake: '地震'},
    notes: {
      monster: '公害のひどい場所へ向かって街を壊します',
      fire: '街や森のどこかから燃え広がります',
      flood: '水辺から水があふれます',
      crash: '飛行機が落ちて火災が起きます',
      meltdown: '原子力発電所が燃え、周りが汚染されます',
      tornado: '動き回って街を壊します',
      earthquake: 'あちこちの建物が壊れ、火災も起きます',
    },
    noPlant: '原子力発電所がありません',
    start: '起こす',
    question: (name: string) => `${name}を起こしますか`,
    confirmation: '街が壊れることがあります。元に戻せません。',
    failed: (name: string) => `${name}が起きる場所がありませんでした`,
  },

  settings: {
    autoBulldoze: {title: '自動で整地する', note: '木やがれきの上に、そのまま建てられます(1マス $1)'},
    autoBudget: {title: '自動予算', note: '毎年1月に予算の画面を開かず、今の配分で支払います'},
    disasters: {title: '災害が起きる', note: 'オフでもメニューから起こせます'},
    font: {title: '文字の形', names: {pixel: 'ドット', smooth: 'なめらか'}},
    gifts: {title: 'プレゼント(試作)', note: '条件を満たすと特別な建物をもらえます'},
    grid: {title: 'マス目を表示する', note: '道具を選んでいる間、地図に細い線を出します'},
    layout: {
      title: '画面',
      names: {auto: '自動', mobile: 'スマホ向け', desktop: 'PC向け'},
      note: '自動では、画面の広さとマウスの有無で選びます',
      tooSmall: 'PC向けは、幅960、高さ540以上の画面で選べます',
    },
    sounds: {title: '効果音', note: 'iPhone の消音が入っていると鳴りません'},
  },

  // The buildings that the city is given. The numbers come from giftTable.ts
  gifts: {
    title: 'プレゼント',
    names: GIFT_NAMES,
    intro: '条件を満たすと、月に1つずつもらえる建物です。もらった数だけ置けます。費用は平地にする分だけです。',
    powerNote: '収入は、電力があるときだけ入ります。防犯と防火は、電力か、隣の道路が無いと弱くなります。',
    states: {locked: 'まだ', earned: 'もらった(未設置)', placed: '設置済み'},
    noPower: '設置済み(停電中)',
    place: '置く',
    placeLabel: (name: string) => `${name}を置く`,
    later: '後で',
    earned: giftEarned,
    laterNote: '後で置くときは、メニューの「プレゼント」から選びます。',
    // How far the city has come, or null for the requirement alone
    amount: (measure: GiftMeasure, amount: number) => `${MEASURE_NAMES[measure]} ${groupDigits(amount)}`,
    requirement: ({isLess, isMore, measure, needed}: GiftRequirement, current: number | null) => {
      if (measure === 'year') {
        return `${needed}年になる` + (current === null ? '' : `(今は${current}年)`);
      }
      const format = (n: number) => (measure === 'funds' ? '$' : '') + groupDigits(n);
      return `${MEASURE_NAMES[measure]} ${current === null ? '' : `${format(current)} / `}${format(needed)}` +
             (isLess ? '未満' : isMore ? '超' : '');
    },
    // Those of which there can be more than one
    several: {
      atMost: (count: number) => `${count}つまでもらえる`,
      stage: (n: number, requirements: string, isGiven: boolean) => `${n}つ目 ${requirements}${isGiven ? '(済み)' : ''}`,
      state: (given: number, placed: number, hasNoPower: boolean) =>
        `もらった数 ${given} / 置いた数 ${placed}` + (hasNoPower ? '(停電あり)' : ''),
      effect: '効果は、置いた数だけ増える',
      // Once there is no next one to compare it with
      current: (amounts: string) => `今の数 ${amounts}`,
    },
    // Those for which the player chooses one of two buildings each time
    choice: {
      // Short enough for one line on the smallest screens
      title: (name: string) => `${name}を置けます`,
      // How many there are of each
      state: (given: number, placed: number, each: Array<{name: string, placed: number}>, hasNoPower: boolean) =>
        `もらった数 ${given} / 置いた数 ${placed}` +
        `(${each.map((building) => `${building.name} ${building.placed}`).join('、')})` + (hasNoPower ? '(停電あり)' : ''),
      effect: '置くたびに、どちらかを選ぶ',
    },
    requirementLabel: '条件',
    effectLabel: '効果',
    landValue: (tileValue: number) => `地価が上がる(${tileValue >= 40 ? '特大' : tileValue >= 25 ? '大' : '中'})`,
    income: (amount: number) => `収入 年 $${groupDigits(amount)}(電力が要る)`,
    police: (factor: number) => `防犯(警察署の${factor}倍)`,
    fire: (factor: number) => `防火(消防署の${factor}倍)`,
    coverNeeds: '電力か道路が無いと弱くなる',
    crime: '周りの犯罪が増える',
    // What one on the map lacks, and what that means
    lacking: {
      broken: '壊れていて、地価のほかの効果は無い',
      cover: (hasPower: boolean, hasRoad: boolean) => !hasPower && !hasRoad ? '電力も道路も無く、効果は4分の1' :
        `${hasPower ? '隣に道路' : '電力'}が無く、効果は半分`,
      crime: '電力が無く、犯罪も増えない',
      crimeRoad: '隣に道路が無く、犯罪の増加は半分',
      income: '電力が無く、収入は入らない',
    },
    loan: ({amount, payment, total}: GiftLoan) => [
      `置くと $${groupDigits(amount)} を借りる`,
      '借りられるのは1回だけ',
      `毎年 $${groupDigits(payment)}、合計 $${groupDigits(total)} を返す`,
      '撤去しても、返済は続く',
    ],
    debt: (remaining: number, payment: number) => remaining === 0 ? '返済は終わりました' :
      `返済の残り $${groupDigits(remaining)}(毎年 $${groupDigits(payment)})`,
    placeHint: '場所を選んで「建てる」を押してください',
    useBuildButton: (isLandfill: boolean) => isLandfill ? '「埋め立てる」ボタンで埋め立てます' :
      'プレゼントは「建てる」ボタンで建てます',
    landfill: {
      left: (count: number) => `残り ${count} 区画`,
      requirement: (stages: number[], places: number, freeLand: number | null) => [
        `空き地が${stages.map(groupDigits).join('、')}マスを下回るごとに、${places}区画`,
      ].concat(freeLand === null ? [] : `今の空き地 ${groupDigits(freeLand)}マス`),
      effects: ['水を3×3マスずつ平地にする', '船の通り道と、そのそばは埋められない'],
      build: '埋め立てる',
      placeHint: '水の上で場所を選んで「埋め立てる」を押してください',
      waterOnly: '水の上だけに置けます',
      nearChannel: '船の通り道のそばには置けません',
    },
  },

  // For finding out what is wrong with the display from a screenshot
  screenInfo: ({width, height, visibleHeight, screenHeight, insets, isFullScreen, pixelRatio, build}: ScreenInfo) =>
    `画面 ${width}×${height} / 見える高さ ${visibleHeight} / 端末の高さ ${screenHeight} / ` +
    `余白 上${insets.top} 右${insets.right} 下${insets.bottom} 左${insets.left} / ` +
    `${isFullScreen ? '全画面' : 'タブ'} / 倍率 ${pixelRatio} / 版 ${build}`,

  history: {
    empty: 'まだお知らせはありません。',
    repeated: (date: string, count: number) => `${date}(${count}回目)`,
  },

  milestones: {
    [Messages.REACHED_TOWN]: {rank: '町', population: '2,000'},
    [Messages.REACHED_CITY]: {rank: '市', population: '10,000'},
    [Messages.REACHED_CAPITAL]: {rank: '首都', population: '50,000'},
    [Messages.REACHED_METROPOLIS]: {rank: '大都市', population: '100,000'},
    [Messages.REACHED_MEGALOPOLIS]: {rank: '巨大都市', population: '500,000'},
  } as {[subject: string]: {rank: string, population: string}},
  congratulationsTitle: (rank: string) => `${rank}になりました`,
  congratulations: (name: string, rank: string, population: string) =>
    `おめでとうございます。${name}の人口が${population}人を超え、${rank}になりました。`,
  carryOn: '続ける',

  useBuildButton: '高い建物は「建てる」ボタンで建てます',
  // Only on the screen for computers
  desktop: {
    query: '調べる',
    free: '無料',
    size: (size: number) => `${size}×${size}マス`,
    speed: (name: string) => `速度: ${name}`,
    menus: {
      city: '都市',
      windows: '窓',
      newCity: '新しい都市…',
      citiesHint: '今の都市を保存して、最初の画面に戻ります。ほかの都市を開いたり、ファイルから読み込んだりできます',
      controls: '操作の説明…',
      allSettings: 'すべての設定…',
      saved: '自動で保存しています',
      hint: 'メニューは F10 キーでも開きます',
    },
    closeHint: '閉じる(Esc)',
    openBudget: '資金(押すと予算)',
    openStatus: (demand: string) => `${demand}(押すと都市の状況)`,
    history: '履歴',
    zoomIn: '地図を大きく',
    zoomOut: '地図を小さく',
    // null stands for the whole map
    zoomSize: (size: number | null) => size === null ? '全体' : size < 1 ? '半分' : `${size}倍`,
    toolHint: {
      gifts: 'もらった建物を選んで置きます',
      landfill: '水の上を3×3マスずつ埋め立てます',
      query: '押した場所のことを調べます。ほかの道具のときは右クリック',
      bulldozer: 'Shift を押しながら引くと、四角く囲んだ範囲を撤去',
      straight: '引くと続けて建ちます。Shift を押しながら引くと、まっすぐ',
      many: '引くと、空いた所に続けて建ちます',
      one: '押すと1つ建ちます',
      key: (letter: string) => `${letter} を押している間だけ使うこともできます`,
    },
    outOfMoney: '資金が足りないので、ここで止めました',
    soundNote: '鳴らないときは、パソコンとブラウザの音量を確かめてください',

    // See controlsPage.ts
    controls: {
      title: '操作の説明',
      mouse: 'マウス',
      keys: 'キー',
      inputs: {
        press: '左を押す',
        drag: '左で引く',
        special: 'Shift+左で引く',
        ask: '右を押す',
        dragMap: '右か中で引く',
        grab: 'スペース+左で引く',
        wheel: 'ホイール',
        move: '矢印、W A S D',
        hold: 'B、R、P、T',
        step: 'X、Z',
        menu: 'F10',
        leave: 'Esc',
      },
      effects: {
        press: '選んだ道具ですぐ建てる。「調べる」なら、その場所を調べる',
        drag: '道路、線路、送電線、公園、区画、撤去を続けて行う。端に近づくと地図が動く',
        special: '道路、線路、送電線、公園はまっすぐ。撤去は四角で囲み、離すと撤去',
        ask: 'どの道具のときも、その場所を調べる',
        dragMap: '地図を動かす',
        grab: '地図を動かす',
        wheel: '地図の拡大と縮小。右下の「−」「+」も同じ',
        move: '地図を動かす',
        hold: '押している間だけ、撤去、道路、送電線、線路を使う',
        step: '次の道具、前の道具を選ぶ',
        menu: 'メニューを開く。矢印で選び、Enter で決める',
        leave: '窓、選んだ範囲、道具などを、1つずつやめる',
      },
    },

    // The map of the whole city
    overview: {
      title: '全体の地図',
      choose: '表示を選ぶ',
      moveBack: '全体の地図を右下に戻す',
      fold: '畳む',
      unfold: '開く',
      mapLabel: (kind: string) => `全体の地図(${kind})`,
      groups: ['街', '重ねる情報'],
      kinds: {
        all: 'すべて', residential: '住宅', commercial: '商業', industrial: '工業', transport: '交通',
        density: '人口密度', growth: '成長', landValue: '地価', crime: '犯罪', pollution: '公害', traffic: '交通量',
        power: '電力', fire: '消防の範囲', police: '警察の範囲',
      } as {[kind: string]: string},
      // For those without colours of their own
      notes: {
        all: '建物と地形', residential: '建物は住宅だけ', commercial: '建物は商業だけ', industrial: '建物は工業だけ',
        transport: '道路と線路だけ',
      } as {[kind: string]: string},
      // From little to much. Short enough for one line
      levels: {
        density: ['低い', '中', '高い', '最高'],
        growth: ['急減', '減少', '増加', '急増'],
        landValue: ['低い', '中', '高い', '最高'],
        crime: ['少し', '中', '多い', '最多'],
        pollution: ['弱い', '中', '強い', '最大'],
        traffic: ['少し', '中', '多い', '最多'],
        power: ['電気あり', '停電', '送電線'],
        fire: ['弱い', '中', '強い', '最大'],
        police: ['弱い', '中', '強い', '最大'],
      } as {[kind: string]: string[]},
      legendHint: (kind: string) => `${kind}。色の無い所は、ほとんど無いか、変わらない所です。地図に重ねると、その場所の段階に枠が付きます`,
    },

    graph: {
      title: 'グラフ',
      label: 'グラフ。左右の矢印キーで、昔の値を見られます',
      range: '期間',
      ranges: {10: '10年', 120: '120年'} as {[range: number]: string},
      // The records of the second make up less than its name says. See docs/ui-desktop.md
      notes: {
        10: '毎月の記録を120回分(10年)まで出します。',
        120: '10か月ごとの記録を120回分(約100年)まで出します。',
      } as {[range: number]: string},
      names: {residential: '住宅', commercial: '商業', industrial: '工業', crime: '犯罪', pollution: '公害', money: '収支'},
      letters: {residential: '住', commercial: '商', industrial: '工', crime: '犯', pollution: '公', money: '収'},
      titles: {
        people: '人口(人。3つの合計が都市の人口)',
        troubles: '犯罪と公害(都市の平均。最大255)',
        money: '1年の収支($。毎年1月に変わる)',
      },
      switchHint: '押すと、線を出すかどうかが変わります',
      at: (date: string) => `${date}の値`,
      orMore: (amount: string) => `${amount}以上`,
      orLess: (amount: string) => `${amount}以下`,
      empty: {10: 'まだ記録がありません。毎月1つ増えます', 120: 'まだ記録がありません。10か月に1つ増えます'} as {[range: number]: string},
      nothing: '出す線が選ばれていません。',
    },

    // The buildings and the landfill that the city was given
    giftsLeft: (count: number) => count > 0 ? `${count}つ置ける` : '今は無い',
    landfillLeft: (count: number) => `残り ${count}`,
    nextLandfill: (left: number) => `残り ${left} 区画です。続けて場所を選べます。やめるときは Esc`,
    laterNote: (name: string) => `後で置くときは、左の「${name}」を押します。`,
    chooseGift: '置くものを選ぶ',
    eitherNote: (names: string[]) => `${names.map((name) => `「${name}」`).join('と')}は、どちらか1つを選びます。`,
    giftList: '一覧と条件を見る',

    // Bulldozing an area
    areaNote: 'Shift+引くで範囲',
    areaHint: '離すと撤去、Esc でやめる',
    areaSize: (count: number) => `今は ${groupDigits(count)}マス`,
    cleared: (count: number, cost: number) => `${groupDigits(count)}マスを撤去しました(${MINUS}$${groupDigits(cost)})`,
  },

  saveFailed: '保存できません。閉じると続きが消えます',
};
