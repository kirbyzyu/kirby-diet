// =========================================================
// Kirby Soft-Neon Diet Assistant — Central Configuration
// =========================================================

export const STORAGE_KEY = 'kirby_diet_app_v1';
export const SETTINGS_STORAGE_KEY = 'kirby_diet_settings_v1';
export const MUTE_STORAGE_KEY = 'kirby_diet_muted_v1';

export function getEnvStorageKey(env = 'prod') {
  return env === 'test' ? `${STORAGE_KEY}_test` : `${STORAGE_KEY}_prod`;
}

export const SHIELD_REFILL_COST = 250;
export const MAX_SHIELDS = 5;

export const NUTRITION_TARGETS = {
  kcalMin: 1500,
  kcalMax: 1650,
  kcalBonusMin: 1450,
  kcalBonusMax: 1700,
  safetyLockMinKcal: 1100,
  proteinMin: 95,
  proteinMax: 110,
  waterTier1: 1000,
  waterMin: 2200,
  waterMax: 2500,
  bloatedSingleMealKcal: 650,
  bloatedDailyKcal: 1800,
  bloatedHeavyWindowMs: 2 * 60 * 60 * 1000,
  hungryGapMs: 5 * 60 * 60 * 1000
};

export const WAIST_TARGETS = {
  baselineUpperCm: 83.0,
  baselineLowerCm: 87.0,
  targetUpperCm: 77.0,
  targetLowerCm: 81.0,
  goalReductionCm: 6.0
};

export const REWARDS = {
  dailyCheckinCoins: 10,
  mealCoins: 15,
  maxMealRewardsPerDay: 3,
  water1000Coins: 10,
  water2200Coins: 20,
  nutritionGoalCoins: 25,
  coreWorkoutCoins: 25,
  dailyPetCoins: 15,
  petTargetSeconds: 5.0,
  weeklyStreakDays: 5,
  weeklyCoins: 150,
  weeklyShieldBonus: 1,
  biweeklyWaistCoins: 120,
  biweeklyIntervalDays: 14,
  waistRecordStepCm: 0.5,
  waistRecordStepCoins: 200
};

export const SHOP_SKINS = [
  { id: 'classic', name_zh: '經典卡比', cost: 0, desc: '軟萌粉紅元祖姿態', path: './assets/kirby/hd/idle.gif', pixelated: false },
  { id: 'parasol', name_zh: '陽傘卡比', cost: 150, desc: '撐住小傘行銅鑼灣避太陽', path: './assets/kirby/pixel/parasol.gif', pixelated: true },
  { id: 'cook', name_zh: '廚師卡比', cost: 160, desc: 'WFH 少油快煮料理王', path: './assets/kirby/pixel/cook.gif', pixelated: true },
  { id: 'jet', name_zh: '噴射卡比', cost: 170, desc: '高速噴射衝破減脂平台期', path: './assets/kirby/pixel/jet.gif', pixelated: true },
  { id: 'stone', name_zh: '石頭卡比', cost: 170, desc: '穩如泰山頂住邪惡零食誘惑', path: './assets/kirby/pixel/stone.gif', pixelated: true },
  { id: 'sword', name_zh: '劍士卡比', cost: 180, desc: '一劍斬走多餘澱粉與醬汁', path: './assets/kirby/pixel/sword.gif', pixelated: true },
  { id: 'wheel', name_zh: '車輪卡比', cost: 190, desc: '極速滾動消脂每日 211 達標', path: './assets/kirby/pixel/wheel.gif', pixelated: true },
  { id: 'painter', name_zh: '畫家卡比', cost: 200, desc: '繪出 211 彩虹健康餐盤', path: './assets/kirby/pixel/painter.png', pixelated: true },
  { id: 'ninja', name_zh: '忍者卡比', cost: 220, desc: '隱身避開高卡邪惡宵夜', path: './assets/kirby/pixel/ninja.gif', pixelated: true },
  { id: 'party_dance', name_zh: '派對舞王卡比', cost: 260, desc: '閃耀勝利舞步慶祝每週連勝', path: './assets/kirby/pixel/dance.gif', pixelated: true }
];

export const SHOP_THEMES = [
  { id: 'pink_neon', name_zh: '粉紅草莓夢幻', cost: 0, desc: '柔和草莓奶昔霓虹小屋', badge: '🌸 預設' },
  { id: 'mint_soda', name_zh: '薄荷氣泡水房', cost: 210, desc: '清爽薄荷氣泡緩緩上升', badge: '🫧 氣泡' },
  { id: 'sakura', name_zh: '櫻花霓虹微風', cost: 220, desc: '粉櫻花瓣飄落小屋舞台', badge: '🌸 花見' },
  { id: 'sunset_harbor', name_zh: '日落海傍散步', cost: 230, desc: '橙粉維港黃昏微風海景', badge: '🌅 海傍' },
  { id: 'starlight', name_zh: '夢幻霓虹星空', cost: 240, desc: '深紫極光配閃耀星光', badge: '🌌 星空' },
  { id: 'cafe', name_zh: 'Kirby Café 咖啡廳', cost: 250, desc: '暖黃燈飾與手沖咖啡香', badge: '☕ 咖啡廳' },
  { id: 'cwb_night', name_zh: '銅鑼灣夜景窗台', cost: 250, desc: '霓虹城市天際線陪伴夜晚', badge: '🌃 銅鑼灣' },
  { id: 'dream_fountain', name_zh: '夢之泉彩虹殿', cost: 300, desc: '七彩極光夢幻星塵神殿', badge: '🌈 夢之泉' }
];

export const DECOR_ITEMS = [
  { id: 'waddle_dee', name_zh: '瓦豆魯迪應援', cost: 110, type: 'sprite', path: './assets/kirby/hd/waddle_dee.gif', pixelated: false, desc: '日日幫你拍手打氣' },
  { id: 'star_lamp', name_zh: '星星夜燈', cost: 100, type: 'icon', icon: '🌟', desc: '發光小夜燈守護唔偷食' },
  { id: 'tomato_plant', name_zh: '車厘茄盆栽', cost: 100, type: 'icon', icon: '🍅', desc: '下午茶纖維好拍檔' },
  { id: 'medal', name_zh: '減脂通關勳章', cost: 130, type: 'sprite', path: './assets/kirby/pixel/medal.gif', pixelated: true, desc: '閃亮亮自律成就徽章' },
  { id: 'waddle_doo', name_zh: '瓦豆魯篤', cost: 140, type: 'sprite', path: './assets/kirby/hd/waddle_doo.gif', pixelated: false, desc: '用死光盯實邪惡炸物' },
  { id: 'meta_knight', name_zh: '魅塔騎士護法', cost: 160, type: 'sprite', path: './assets/kirby/hd/meta_knight.gif', pixelated: false, desc: '高冷守護你嘅減脂紀律' },
  { id: 'coffee_cup', name_zh: '手沖黑咖啡角', cost: 110, type: 'icon', icon: '☕', desc: '走甜齋啡消水腫提神必備' },
  { id: 'yoga_mat', name_zh: '粉紅核心瑜伽墊', cost: 120, type: 'icon', icon: '🧘‍♀️', desc: '鋪好粉紅墊隨時做核心訓練' },
  { id: 'green_tea', name_zh: '去水腫玄米茶', cost: 100, type: 'icon', icon: '🍵', desc: '飯後暖胃消滯去水腫神器' },
  { id: 'pink_sofa', name_zh: '夢幻草莓小梳化', cost: 150, type: 'icon', icon: '🛋️', desc: '卡比最愛軟綿綿休息小角落' },
  { id: 'arcade_trophy', name_zh: '傳送之星冠軍獎盃', cost: 0, type: 'icon', icon: '🏆', arcadeExclusive: true, desc: '全通關傳送之星 4 大關卡限定成就獎盃！' }
];

export const GACHA_COST = 100;

export const GACHA_BONUS_QUOTES = [
  { id: 'quote_01', name_zh: '隱藏語錄卡 #1', quote: '「今日已經做得好好喇，唔使同磅數過唔去，飲杯暖水早啲休息！」', rarity: 'SR 情侶語錄' },
  { id: 'quote_02', name_zh: '隱藏語錄卡 #2', quote: '「去銅鑼灣返工辛苦啦～想食咩同我講，週末陪你去食好嘢！」', rarity: 'SR 情侶語錄' },
  { id: 'quote_03', name_zh: '隱藏語錄卡 #3', quote: '「就算今日食多咗都冇問題，卡比同我都會繼續撐你～」', rarity: 'SSR 情侶語錄' },
  { id: 'quote_04', name_zh: '隱藏語錄卡 #4', quote: '「腰圍 -6cm 之後去 Staycation 慶祝，我已經睇緊酒店喇！」', rarity: 'SSR 情侶語錄' },
  { id: 'quote_05', name_zh: '隱藏語錄卡 #5', quote: '「返工忙完記得起身飲啖水，照顧好自己身體先係最重要㗎！」', rarity: 'SR 情侶語錄' },
  { id: 'quote_06', name_zh: '隱藏語錄卡 #6', quote: '「慢慢嚟最長久，你每日努力緊嘅樣子已經好閃閃發光✨」', rarity: 'SR 情侶語錄' },
  { id: 'quote_07', name_zh: '隱藏語錄卡 #7', quote: '「水腫日唔好自責，飲杯暖茶早啲休息，我永遠企喺你呢邊！」', rarity: 'SSR 情侶語錄' },
  { id: 'quote_08', name_zh: '隱藏語錄卡 #8', quote: '「無論係 83cm 定 77cm，你都係我心目中最可愛嘅星星✨」', rarity: 'SSR 情侶語錄' },
  { id: 'quote_09', name_zh: '隱藏語錄卡 #9', quote: '「今日行路定做核心都係 100 分，返嚟我幫你斟杯暖水按摩膊頭～」', rarity: 'SR 情侶語錄' },
  { id: 'quote_10', name_zh: '隱藏語錄卡 #10', quote: '「你食飽開心嘅樣先係最可愛，211 餐盤只係幫我哋健康啲一齊行更遠！」', rarity: 'SR 情侶語錄' },
  { id: 'quote_11', name_zh: '隱藏語錄卡 #11', quote: '「唔使同人比較進度，你已經比上個月輕盈又精神好多，我日日都睇到✨」', rarity: 'SSR 情侶語錄' },
  { id: 'quote_12', name_zh: '隱藏語錄卡 #12', quote: '「記住你有無限次保護盾同一個無條件撐你嘅男朋友，一齊輕鬆達標！」', rarity: 'SSR 情侶語錄' }
];

export const STARDUST_BLIND_BOX_QUOTES = [
  '「星塵祝福降臨！你已經集齊全圖鑑，今日每一步堅持都係滿分～」',
  '「宇宙閃耀星塵送你小回贈！飲啖水伸下懶腰，你做得超好！」',
  '「卡比喺夢之泉搵到閃亮星塵送返俾你～繼續保持開心輕鬆節奏！」',
  '「減脂唔係捱苦，係同自己好好相處！呢粒星塵幫你儲多啲幸福感💖」'
];

export const BOYFRIEND_COUPONS = [
  {
    id: 'coffee_treat',
    name_zh: '☕ 男友請飲／親手沖走甜靚啡券',
    cost: 200,
    tier: 'Tier 1',
    desc: '返工唔夠精神／WFH 想歎杯靚啡？男朋友即刻請你飲或親手沖杯走甜黑啡／鮮奶咖啡！',
    whatsappText: '親愛嘅～我啱啱喺卡比減脂助手用 200 星星幣兌換咗「☕ 男友請飲／親手沖走甜靚啡券」！今日幫我準備杯走甜靚啡好唔好？😘'
  },
  {
    id: 'no_dishes',
    name_zh: '🧺 免洗碗／免做家務一次券',
    cost: 300,
    tier: 'Tier 1',
    desc: '食完飯／練完核心好攰唔想郁？出示呢張券即刻全權交俾男朋友洗碗做家務！',
    whatsappText: '親愛嘅～我用 300 星星幣兌換咗「🧺 免洗碗／免做家務一次券」！今餐／今晚家務就交晒俾你大顯身手啦～✨'
  },
  {
    id: 'movie_boss',
    name_zh: '🎬 週末揀戲／煲劇話事權券',
    cost: 350,
    tier: 'Tier 1',
    desc: '週末電影夜你話事！你想睇浪漫愛情、動畫定韓國綜藝，男朋友全程陪睇零異議！',
    whatsappText: '親愛嘅～我用 350 星星幣解鎖咗「🎬 週末揀戲／煲劇話事權券」！今個週末睇咩我話事，記得準備定無糖茶同我一齊睇！🍿'
  },
  {
    id: 'foot_massage',
    name_zh: '🦶 15 分鐘去水腫按腳／拉筋陪練券',
    cost: 450,
    tier: 'Tier 1',
    desc: '行街返工隻腳腫腫地？專屬 15 分鐘小腿按摩＋溫柔拉筋陪練，幫你去水腫放鬆！',
    whatsappText: '親愛嘅～我儲夠 450 星星幣兌換咗「🦶 15 分鐘去水腫按腳／拉筋陪練券」！今晚幫我按按小腿去水腫好唔好？💗'
  },
  {
    id: 'massage_30m',
    name_zh: '💆‍♀️ 專屬 30 分鐘肩頸按摩券',
    cost: 600,
    tier: 'Tier 2',
    desc: '返工對電腦肩頸痠痛？隨時搵男朋友兌現 30 分鐘專屬按摩！',
    whatsappText: '親愛嘅～我啱啱喺卡比減脂助手用 600 星星幣兌換咗「💆‍♀️ 專屬 30 分鐘肩頸按摩券」！今晚／週末準備好幫我按未呀？😘'
  },
  {
    id: 'cwb_shopping',
    name_zh: '🛍️ 銅鑼灣行街拎袋＋請飲無糖茶券',
    cost: 750,
    tier: 'Tier 2',
    desc: '放工／週末去銅鑼灣行街，男朋友全程負責拎戰利品兼請你飲走甜手搖／冷泡茶！',
    whatsappText: '親愛嘅～我用 750 星星幣換咗「🛍️ 銅鑼灣行街拎袋＋請飲無糖茶券」！準備好陪我去銅鑼灣行街幫我拎袋未呀？🛍️✨'
  },
  {
    id: 'cheat_meal',
    name_zh: '🍽️ 週末免罪高質 Cheat Meal 任點券',
    cost: 1000,
    tier: 'Tier 2',
    desc: '男朋友請客！高質日本料理／牛扒／甜品任點一餐，零罪惡感享受！',
    whatsappText: '親愛嘅～我靠自律儲夠 1,000 星星幣解鎖咗「🍽️ 週末免罪高質 Cheat Meal 任點券」！呢個週末搵間高質餐廳請我食好西啦～✨'
  },
  {
    id: 'wishlist_fund',
    name_zh: '🎁 心水運動裝備／護膚品小願望基金',
    cost: 1500,
    tier: 'Tier 3',
    desc: '超級自律大獎！解鎖心水瑜珈服、運動裝備或護膚品禮物基金，獎勵努力變靚嘅自己！',
    whatsappText: 'YEAH!! 我儲到 1,500 星星幣解鎖咗「🎁 心水運動裝備／護膚品小願望基金」大獎呀！一齊去揀我份小禮物好唔好？💖🎉'
  }
];

export const MILESTONE_COUPONS = [
  {
    id: 'milestone_3cm',
    cmTarget: 3,
    name_zh: '🪐 半程慶典：自選靚運動衫／心水小禮物',
    desc: '腰圍減幅達 -3cm 免費點亮第 3 粒星自動解鎖！',
    whatsappText: 'YEAH!! 我嘅減脂進度達到 -3cm 半程里程碑喇！點亮咗第 3 粒星「自選靚運動衫／心水小禮物」兌換券～準備好陪我去揀禮物未？💖'
  },
  {
    id: 'milestone_6cm',
    cmTarget: 6,
    name_zh: '👑 終極夢之泉：週末 Staycation／夢想大餐',
    desc: '腰圍減幅達 -6cm（77 / 81 cm）點亮第 6 粒星終極大獎！',
    whatsappText: '我成功達成腰圍 -6cm 終極夢之泉目標喇！！點亮晒 6 粒星解鎖咗「週末 Staycation／夢想大餐」終極兌換券！快啲 book 期慶祝啦～🎉✨'
  }
];

export function getTodayDateStr(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getOffsetDateStr(offsetDays, now = new Date()) {
  const dt = new Date(now.getTime() + offsetDays * 86400000);
  return getTodayDateStr(dt);
}

export function getStarterCheerMessages() {
  const today = getTodayDateStr();
  return [
    {
      msg_id: 'msg_001',
      trigger_type: 'instant',
      trigger_value: today,
      title: '💌 開張應援利是｜卡比小屋正式啟用！',
      content: '親愛的，專屬於你嘅星之卡比減脂小屋開張喇！每日唔使逼自己捱餓，跟住 211 餐盤、飲夠水、返工輕鬆揀餐就已經好叻。送你 50 星星幣做啟動基金，記得摸摸卡比頭仔呀！',
      bonus_coins: 50,
      is_read: false,
      read_at: ''
    },
    {
      msg_id: 'msg_002',
      trigger_type: 'event',
      trigger_value: 'bloated',
      title: '🤗 好飽唔緊要｜抱抱暖胃小紙條',
      content: '見你今餐食得比較飽，記住減脂係 3–6 個月嘅長跑，一餐食多咗完全唔會破壞進度！今晚飲杯暖水、做 5 分鐘伸展，卡比同我都唔會怪你～加碼送你 30 星星幣打打氣！',
      bonus_coins: 30,
      is_read: false,
      read_at: ''
    },
    {
      msg_id: 'msg_003',
      trigger_type: 'event',
      trigger_value: 'swelling',
      title: '🌊 水腫日溫柔提醒｜唔好同體重計較',
      content: '易水腫／生理期辛苦晒！呢幾日腰圍微升純粹係身體留住水份，唔係脂肪呀。記得飲夠水排鈉、早啲瞓，呢封信附送 40 星星幣幫你買件卡比新衫開心下！',
      bonus_coins: 40,
      is_read: false,
      read_at: ''
    }
  ];
}

export function getStarterWaistLogs() {
  return [
    {
      date: getOffsetDateStr(-14),
      upper_waist_cm: WAIST_TARGETS.baselineUpperCm,
      lower_waist_cm: WAIST_TARGETS.baselineLowerCm,
      is_swelling_day: false,
      notes: '起始基準線（目標：上腰 77cm / 下腰 81cm）'
    }
  ];
}
