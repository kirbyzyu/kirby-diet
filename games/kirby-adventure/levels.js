// =========================================================
// Kirby Warp Star Adventure — Level Definitions (JSON Data)
// Logical Viewport: 800 x 450 | Zero external dependencies
// =========================================================

export const OFFICIAL_ARCADE_LEVEL_IDS = ['cwb_rush', 'wfh_kitchen', 'midnight_boss', 'harbour_run'];

export const ARCADE_LEVELS = [
  {
    id: 'cwb_rush',
    name: '銅鑼灣返工大冒險',
    subtitle: '避開珍奶炸雞，衝向 Sogo 傳送之星！',
    difficulty: '★ 輕鬆',
    theme: 'cwb_neon',
    width: 2800,
    height: 450,
    starThresholds: [350, 750, 1150],
    spawn: { x: 76, y: 360 },
    goal: { x: 2690, y: 332 },
    platforms: [
      // Ground segments (gaps <= 100px so regular jumps clear easily)
      { x: 0, y: 380, w: 620, h: 70, kind: 'ground' },
      { x: 710, y: 380, w: 540, h: 70, kind: 'ground' },
      { x: 1350, y: 380, w: 480, h: 70, kind: 'ground' },
      { x: 1930, y: 380, w: 410, h: 70, kind: 'ground' },
      { x: 2430, y: 380, w: 370, h: 70, kind: 'ground' },

      // Floating neon awnings & bonus routes
      { x: 230, y: 300, w: 140, h: 20, kind: 'float' },
      { x: 430, y: 245, w: 120, h: 20, kind: 'float' },

      { x: 770, y: 300, w: 140, h: 20, kind: 'float' },
      { x: 970, y: 230, w: 150, h: 20, kind: 'float' },

      // Hovering neon tram platform bridging mid-level
      { x: 1215, y: 270, w: 120, h: 20, kind: 'moving', moveRange: 95, moveSpeed: 55 },

      { x: 1510, y: 298, w: 135, h: 20, kind: 'float' },
      { x: 1700, y: 228, w: 145, h: 20, kind: 'float' },

      { x: 2030, y: 298, w: 155, h: 20, kind: 'float' },
      { x: 2270, y: 255, w: 120, h: 20, kind: 'moving', moveRange: 80, moveSpeed: 50 },

      { x: 2490, y: 295, w: 130, h: 20, kind: 'float' }
    ],
    collectibles: [
      // Intro arc
      { id: 'cwb_c1', x: 165, y: 342, type: 'coin' },
      { id: 'cwb_c2', x: 205, y: 342, type: 'coin' },
      { id: 'cwb_c3', x: 265, y: 264, type: 'coin' },
      { id: 'cwb_c4', x: 305, y: 264, type: 'coin' },
      { id: 'cwb_w1', x: 345, y: 262, type: 'water' },
      { id: 'cwb_b1', x: 490, y: 208, type: 'broccoli' },
      { id: 'cwb_c5', x: 665, y: 315, type: 'coin' },

      // Zone 2: Neon signs & high bonus
      { id: 'cwb_c6', x: 810, y: 264, type: 'coin' },
      { id: 'cwb_c7', x: 855, y: 264, type: 'coin' },
      { id: 'cwb_c8', x: 1010, y: 194, type: 'coin' },
      { id: 'cwb_s1', x: 1055, y: 192, type: 'salmon' },
      { id: 'cwb_c9', x: 1100, y: 194, type: 'coin' },
      { id: 'cwb_c10', x: 1165, y: 342, type: 'coin' },

      // Zone 3: Hover tram & upper walkway
      { id: 'cwb_c11', x: 1300, y: 230, type: 'coin' },
      { id: 'cwb_c12', x: 1410, y: 342, type: 'coin' },
      { id: 'cwb_w2', x: 1575, y: 260, type: 'water' },
      { id: 'cwb_c13', x: 1735, y: 192, type: 'coin' },
      { id: 'cwb_b2', x: 1778, y: 190, type: 'broccoli' },
      { id: 'cwb_c14', x: 1815, y: 192, type: 'coin' },
      { id: 'cwb_c15', x: 1880, y: 315, type: 'coin' },

      // Zone 4: Evening rush toward Sogo
      { id: 'cwb_c16', x: 2065, y: 262, type: 'coin' },
      { id: 'cwb_c17', x: 2108, y: 262, type: 'coin' },
      { id: 'cwb_c18', x: 2150, y: 262, type: 'coin' },
      { id: 'cwb_w3', x: 2310, y: 215, type: 'water' },
      { id: 'cwb_c19', x: 2385, y: 315, type: 'coin' },

      // Final Sogo plaza stretch
      { id: 'cwb_s2', x: 2555, y: 256, type: 'salmon' },
      { id: 'cwb_c20', x: 2520, y: 342, type: 'coin' },
      { id: 'cwb_c21', x: 2595, y: 342, type: 'coin' }
    ],
    enemies: [
      { id: 'cwb_e1', x: 430, y: 362, type: 'boba', patrolMinX: 330, patrolMaxX: 575, speed: 54 },
      { id: 'cwb_e2', x: 870, y: 362, type: 'chicken', patrolMinX: 745, patrolMaxX: 1005, speed: 68 },
      { id: 'cwb_e3', x: 1120, y: 362, type: 'boba', patrolMinX: 1020, patrolMaxX: 1215, speed: 60 },
      { id: 'cwb_e4', x: 1500, y: 362, type: 'ramen', patrolMinX: 1380, patrolMaxX: 1625, speed: 52 },
      { id: 'cwb_e5', x: 1720, y: 362, type: 'chicken', patrolMinX: 1640, patrolMaxX: 1795, speed: 74 },
      { id: 'cwb_e6', x: 2050, y: 362, type: 'boba', patrolMinX: 1960, patrolMaxX: 2165, speed: 64 },
      { id: 'cwb_e7', x: 2245, y: 362, type: 'ramen', patrolMinX: 2175, patrolMaxX: 2310, speed: 56 },
      { id: 'cwb_e8', x: 2545, y: 362, type: 'chicken', patrolMinX: 2460, patrolMaxX: 2625, speed: 70 }
    ]
  },
  {
    id: 'wfh_kitchen',
    name: 'WFH 廚房大作戰',
    subtitle: '飛越流理台與宵夜拉麵怪，儲滿健康能量！',
    difficulty: '★★ 進階',
    theme: 'wfh_kitchen',
    width: 3200,
    height: 450,
    starThresholds: [450, 900, 1400],
    spawn: { x: 76, y: 360 },
    goal: { x: 3090, y: 332 },
    platforms: [
      // Kitchen floor / main countertop zones
      { x: 0, y: 380, w: 500, h: 70, kind: 'ground' },
      { x: 600, y: 380, w: 460, h: 70, kind: 'ground' },
      { x: 1300, y: 380, w: 540, h: 70, kind: 'ground' },
      { x: 2100, y: 380, w: 500, h: 70, kind: 'ground' },
      { x: 2710, y: 380, w: 490, h: 70, kind: 'ground' },

      // Shelves & spice racks
      { x: 210, y: 300, w: 145, h: 20, kind: 'float' },
      { x: 405, y: 230, w: 135, h: 20, kind: 'float' },

      { x: 665, y: 298, w: 140, h: 20, kind: 'float' },
      { x: 865, y: 228, w: 145, h: 20, kind: 'float' },

      // Moving tray bridge over sink gap (1060..1300)
      { x: 1090, y: 330, w: 125, h: 20, kind: 'moving', moveRange: 80, moveSpeed: 64 },
      { x: 1115, y: 200, w: 130, h: 20, kind: 'float' },

      { x: 1405, y: 296, w: 155, h: 20, kind: 'float' },
      { x: 1620, y: 224, w: 150, h: 20, kind: 'float' },

      // Moving kitchen island over gap (1840..2100)
      { x: 1865, y: 340, w: 125, h: 20, kind: 'moving', moveRange: 85, moveSpeed: 70 },
      { x: 1895, y: 212, w: 130, h: 20, kind: 'float' },

      { x: 2170, y: 296, w: 145, h: 20, kind: 'float' },
      { x: 2365, y: 224, w: 145, h: 20, kind: 'float' },

      { x: 2560, y: 295, w: 125, h: 20, kind: 'moving', moveRange: 65, moveSpeed: 60 },
      { x: 2800, y: 290, w: 140, h: 20, kind: 'float' }
    ],
    collectibles: [
      // Kitchen start
      { id: 'wfh_c1', x: 160, y: 342, type: 'coin' },
      { id: 'wfh_c2', x: 245, y: 264, type: 'coin' },
      { id: 'wfh_c3', x: 285, y: 264, type: 'coin' },
      { id: 'wfh_w1', x: 325, y: 262, type: 'water' },
      { id: 'wfh_b1', x: 472, y: 192, type: 'broccoli' },
      { id: 'wfh_c4', x: 550, y: 315, type: 'coin' },

      // Counter 2
      { id: 'wfh_c5', x: 705, y: 262, type: 'coin' },
      { id: 'wfh_c6', x: 755, y: 262, type: 'coin' },
      { id: 'wfh_c7', x: 905, y: 192, type: 'coin' },
      { id: 'wfh_s1', x: 945, y: 190, type: 'salmon' },
      { id: 'wfh_c8', x: 985, y: 192, type: 'coin' },

      // Sink bridge & high shelf
      { id: 'wfh_c9', x: 1140, y: 292, type: 'coin' },
      { id: 'wfh_c10', x: 1190, y: 292, type: 'coin' },
      { id: 'wfh_s2', x: 1180, y: 162, type: 'salmon' },
      { id: 'wfh_w2', x: 1245, y: 340, type: 'water' },

      // Counter 3
      { id: 'wfh_c11', x: 1370, y: 342, type: 'coin' },
      { id: 'wfh_c12', x: 1455, y: 260, type: 'coin' },
      { id: 'wfh_b2', x: 1510, y: 258, type: 'broccoli' },
      { id: 'wfh_c13', x: 1660, y: 188, type: 'coin' },
      { id: 'wfh_c14', x: 1700, y: 188, type: 'coin' },
      { id: 'wfh_w3', x: 1740, y: 186, type: 'water' },

      // Kitchen island crossing
      { id: 'wfh_c15', x: 1935, y: 302, type: 'coin' },
      { id: 'wfh_b3', x: 1960, y: 174, type: 'broccoli' },
      { id: 'wfh_c16', x: 2010, y: 302, type: 'coin' },

      // Counter 4
      { id: 'wfh_c17', x: 2210, y: 260, type: 'coin' },
      { id: 'wfh_c18', x: 2265, y: 260, type: 'coin' },
      { id: 'wfh_c19', x: 2410, y: 188, type: 'coin' },
      { id: 'wfh_s3', x: 2465, y: 186, type: 'salmon' },
      { id: 'wfh_w4', x: 2635, y: 255, type: 'water' },

      // Final stretch
      { id: 'wfh_c20', x: 2840, y: 254, type: 'coin' },
      { id: 'wfh_c21', x: 2890, y: 254, type: 'coin' },
      { id: 'wfh_c22', x: 2945, y: 342, type: 'coin' }
    ],
    enemies: [
      { id: 'wfh_e1', x: 340, y: 362, type: 'ramen', patrolMinX: 230, patrolMaxX: 465, speed: 60 },
      { id: 'wfh_e2', x: 720, y: 362, type: 'chicken', patrolMinX: 625, patrolMaxX: 835, speed: 78 },
      { id: 'wfh_e3', x: 945, y: 362, type: 'boba', patrolMinX: 850, patrolMaxX: 1030, speed: 68 },
      { id: 'wfh_e4', x: 1450, y: 362, type: 'ramen', patrolMinX: 1330, patrolMaxX: 1580, speed: 64 },
      { id: 'wfh_e5', x: 1480, y: 278, type: 'boba', patrolMinX: 1418, patrolMaxX: 1545, speed: 48 },
      { id: 'wfh_e6', x: 1705, y: 362, type: 'chicken', patrolMinX: 1595, patrolMaxX: 1810, speed: 82 },
      { id: 'wfh_e7', x: 2230, y: 362, type: 'ramen', patrolMinX: 2125, patrolMaxX: 2355, speed: 68 },
      { id: 'wfh_e8', x: 2460, y: 362, type: 'chicken', patrolMinX: 2375, patrolMaxX: 2575, speed: 84 },
      { id: 'wfh_e9', x: 2435, y: 206, type: 'boba', patrolMinX: 2378, patrolMaxX: 2495, speed: 50 },
      { id: 'wfh_e10', x: 2860, y: 362, type: 'ramen', patrolMinX: 2740, patrolMaxX: 2985, speed: 74 }
    ]
  },
  {
    id: 'midnight_boss',
    name: '深夜防宵夜大決戰',
    subtitle: '守護夢之泉！吸入小怪吐星星擊敗巨無霸宵夜珍奶王！',
    difficulty: '★★★ Boss',
    theme: 'midnight_neon',
    width: 3000,
    height: 450,
    starThresholds: [600, 1100, 1650],
    spawn: { x: 76, y: 360 },
    goal: { x: 2860, y: 318 },
    boss: {
      id: 'boss_boba_king',
      name: '巨無霸宵夜珍奶王',
      x: 2660,
      y: 332,
      hp: 3,
      maxHp: 3,
      arenaMinX: 2220,
      arenaMaxX: 2920
    },
    platforms: [
      // First half: Midnight neon rooftops
      { x: 0, y: 380, w: 480, h: 70, kind: 'ground' },
      { x: 570, y: 380, w: 470, h: 70, kind: 'ground' },
      { x: 1240, y: 380, w: 460, h: 70, kind: 'ground' },
      { x: 1900, y: 380, w: 200, h: 70, kind: 'ground' },

      // Rooftop floating awnings
      { x: 200, y: 300, w: 130, h: 20, kind: 'float' },
      { x: 370, y: 235, w: 125, h: 20, kind: 'float' },

      { x: 640, y: 298, w: 140, h: 20, kind: 'float' },
      { x: 840, y: 228, w: 140, h: 20, kind: 'float' },

      // Moving neon bridge over gap 1040..1240
      { x: 1055, y: 330, w: 115, h: 20, kind: 'moving', moveRange: 75, moveSpeed: 65 },
      { x: 1085, y: 210, w: 120, h: 20, kind: 'float' },

      { x: 1320, y: 298, w: 145, h: 20, kind: 'float' },
      { x: 1515, y: 230, w: 140, h: 20, kind: 'float' },

      // Moving neon bridge over gap 1700..1900
      { x: 1715, y: 335, w: 115, h: 20, kind: 'moving', moveRange: 75, moveSpeed: 70 },

      // Pre-boss supply ledge
      { x: 1940, y: 292, w: 120, h: 20, kind: 'float' },

      // Boss Arena: Spacious continuous ground (x: 2180..3000) + Left & Right dodging platforms
      { x: 2180, y: 380, w: 820, h: 70, kind: 'ground' },
      { x: 2250, y: 278, w: 145, h: 20, kind: 'float' },
      { x: 2710, y: 278, w: 145, h: 20, kind: 'float' }
    ],
    collectibles: [
      // Rooftop 1
      { id: 'mb_c1', x: 155, y: 342, type: 'coin' },
      { id: 'mb_c2', x: 238, y: 264, type: 'coin' },
      { id: 'mb_c3', x: 288, y: 264, type: 'coin' },
      { id: 'mb_b1', x: 432, y: 198, type: 'broccoli' },
      { id: 'mb_c4', x: 525, y: 315, type: 'coin' },

      // Rooftop 2
      { id: 'mb_c5', x: 685, y: 262, type: 'coin' },
      { id: 'mb_w1', x: 735, y: 260, type: 'water' },
      { id: 'mb_c6', x: 880, y: 192, type: 'coin' },
      { id: 'mb_s1', x: 925, y: 190, type: 'salmon' },

      // Mid crossing
      { id: 'mb_c7', x: 1110, y: 292, type: 'coin' },
      { id: 'mb_c8', x: 1165, y: 292, type: 'coin' },
      { id: 'mb_b2', x: 1145, y: 172, type: 'broccoli' },

      // Rooftop 3
      { id: 'mb_c9', x: 1365, y: 262, type: 'coin' },
      { id: 'mb_c10', x: 1420, y: 262, type: 'coin' },
      { id: 'mb_w2', x: 1585, y: 192, type: 'water' },
      { id: 'mb_c11', x: 1775, y: 296, type: 'coin' },

      // Pre-boss supply
      { id: 'mb_w3', x: 1978, y: 254, type: 'water' },
      { id: 'mb_s2', x: 2022, y: 254, type: 'salmon' },
      { id: 'mb_c12', x: 2140, y: 315, type: 'coin' },

      // Boss Arena sustain on left & right floating platforms
      { id: 'mb_w4', x: 2322, y: 240, type: 'water' },
      { id: 'mb_c13', x: 2282, y: 240, type: 'coin' },
      { id: 'mb_c14', x: 2362, y: 240, type: 'coin' },
      { id: 'mb_w5', x: 2782, y: 240, type: 'water' }
    ],
    enemies: [
      { id: 'mb_e1', x: 320, y: 362, type: 'boba', patrolMinX: 210, patrolMaxX: 450, speed: 64 },
      { id: 'mb_e2', x: 740, y: 362, type: 'chicken', patrolMinX: 605, patrolMaxX: 830, speed: 78 },
      { id: 'mb_e3', x: 920, y: 362, type: 'ramen', patrolMinX: 840, patrolMaxX: 1010, speed: 68 },
      { id: 'mb_e4', x: 1390, y: 362, type: 'boba', patrolMinX: 1270, patrolMaxX: 1490, speed: 70 },
      { id: 'mb_e5', x: 1580, y: 362, type: 'chicken', patrolMinX: 1500, patrolMaxX: 1675, speed: 84 },
      { id: 'mb_e6', x: 1580, y: 212, type: 'boba', patrolMinX: 1525, patrolMaxX: 1640, speed: 52 },
      { id: 'mb_e7', x: 2000, y: 362, type: 'ramen', patrolMinX: 1920, patrolMaxX: 2075, speed: 66 }
    ]
  },
  {
    id: 'harbour_run',
    name: '維港黃昏慢跑特訓',
    subtitle: '維港日落海風！吸入怪物按「✨變身」發動複製能力橫掃全場！',
    difficulty: '★★ 能力特訓',
    theme: 'harbour_sunset',
    width: 3300,
    height: 450,
    starThresholds: [550, 1100, 1650],
    spawn: { x: 76, y: 360 },
    goal: { x: 3190, y: 332 },
    platforms: [
      // Waterfront promenade ground segments
      { x: 0, y: 380, w: 560, h: 70, kind: 'ground' },
      { x: 660, y: 380, w: 500, h: 70, kind: 'ground' },
      { x: 1430, y: 380, w: 520, h: 70, kind: 'ground' },
      { x: 2220, y: 380, w: 460, h: 70, kind: 'ground' },
      { x: 2780, y: 380, w: 520, h: 70, kind: 'ground' },

      // Sunset viewing decks & boardwalk piers
      { x: 200, y: 298, w: 140, h: 20, kind: 'float' },
      { x: 390, y: 228, w: 135, h: 20, kind: 'float' },

      { x: 735, y: 296, w: 145, h: 20, kind: 'float' },
      { x: 945, y: 224, w: 145, h: 20, kind: 'float' },

      // Cross-harbour moving ferry 1 (bridging 1160..1430)
      { x: 1185, y: 335, w: 130, h: 20, kind: 'moving', moveRange: 105, moveSpeed: 64 },
      { x: 1215, y: 212, w: 130, h: 20, kind: 'float' },

      { x: 1505, y: 296, w: 155, h: 20, kind: 'float' },
      { x: 1720, y: 224, w: 150, h: 20, kind: 'float' },

      // Cross-harbour moving ferry 2 (bridging 1950..2220)
      { x: 1975, y: 330, w: 130, h: 20, kind: 'moving', moveRange: 105, moveSpeed: 70 },
      { x: 2005, y: 208, w: 130, h: 20, kind: 'float' },

      { x: 2290, y: 296, w: 145, h: 20, kind: 'float' },
      { x: 2490, y: 224, w: 145, h: 20, kind: 'float' },

      { x: 2870, y: 292, w: 150, h: 20, kind: 'float' }
    ],
    collectibles: [
      // Promenade 1
      { id: 'hr_c1', x: 160, y: 342, type: 'coin' },
      { id: 'hr_c2', x: 240, y: 262, type: 'coin' },
      { id: 'hr_c3', x: 290, y: 262, type: 'coin' },
      { id: 'hr_w1', x: 425, y: 190, type: 'water' },
      { id: 'hr_b1', x: 470, y: 190, type: 'broccoli' },
      { id: 'hr_c4', x: 610, y: 315, type: 'coin' },

      // Promenade 2
      { id: 'hr_c5', x: 775, y: 260, type: 'coin' },
      { id: 'hr_c6', x: 825, y: 260, type: 'coin' },
      { id: 'hr_s1', x: 985, y: 186, type: 'salmon' },
      { id: 'hr_c7', x: 1045, y: 188, type: 'coin' },

      // Ferry crossing 1
      { id: 'hr_c8', x: 1255, y: 295, type: 'coin' },
      { id: 'hr_c9', x: 1315, y: 295, type: 'coin' },
      { id: 'hr_w2', x: 1280, y: 174, type: 'water' },

      // Promenade 3
      { id: 'hr_c10', x: 1550, y: 260, type: 'coin' },
      { id: 'hr_c11', x: 1605, y: 260, type: 'coin' },
      { id: 'hr_b2', x: 1765, y: 186, type: 'broccoli' },
      { id: 'hr_c12', x: 1825, y: 188, type: 'coin' },

      // Ferry crossing 2
      { id: 'hr_c13', x: 2045, y: 290, type: 'coin' },
      { id: 'hr_c14', x: 2105, y: 290, type: 'coin' },
      { id: 'hr_s2', x: 2070, y: 170, type: 'salmon' },

      // Promenade 4
      { id: 'hr_c15', x: 2335, y: 260, type: 'coin' },
      { id: 'hr_w3', x: 2390, y: 258, type: 'water' },
      { id: 'hr_c16', x: 2535, y: 188, type: 'coin' },
      { id: 'hr_b3', x: 2585, y: 186, type: 'broccoli' },
      { id: 'hr_c17', x: 2730, y: 315, type: 'coin' },

      // Final sunset sprint
      { id: 'hr_c18', x: 2915, y: 256, type: 'coin' },
      { id: 'hr_s3', x: 2970, y: 254, type: 'salmon' },
      { id: 'hr_w4', x: 3060, y: 340, type: 'water' },
      { id: 'hr_c19', x: 3120, y: 342, type: 'coin' }
    ],
    enemies: [
      { id: 'hr_e1', x: 310, y: 362, type: 'boba', patrolMinX: 200, patrolMaxX: 430, speed: 56 },
      { id: 'hr_e2', x: 495, y: 362, type: 'chicken', patrolMinX: 440, patrolMaxX: 540, speed: 64 },
      { id: 'hr_e3', x: 775, y: 362, type: 'ramen', patrolMinX: 685, patrolMaxX: 900, speed: 60 },
      { id: 'hr_e4', x: 1015, y: 362, type: 'chicken', patrolMinX: 920, patrolMaxX: 1135, speed: 74 },
      { id: 'hr_e5', x: 1015, y: 206, type: 'boba', patrolMinX: 960, patrolMaxX: 1075, speed: 46 },
      { id: 'hr_e6', x: 1560, y: 362, type: 'boba', patrolMinX: 1460, patrolMaxX: 1690, speed: 62 },
      { id: 'hr_e7', x: 1810, y: 362, type: 'ramen', patrolMinX: 1710, patrolMaxX: 1925, speed: 66 },
      { id: 'hr_e8', x: 1580, y: 278, type: 'chicken', patrolMinX: 1520, patrolMaxX: 1645, speed: 52 },
      { id: 'hr_e9', x: 2340, y: 362, type: 'chicken', patrolMinX: 2245, patrolMaxX: 2475, speed: 78 },
      { id: 'hr_e10', x: 2565, y: 362, type: 'boba', patrolMinX: 2485, patrolMaxX: 2655, speed: 66 },
      { id: 'hr_e11', x: 2890, y: 362, type: 'ramen', patrolMinX: 2805, patrolMaxX: 2995, speed: 68 },
      { id: 'hr_e12', x: 3060, y: 362, type: 'chicken', patrolMinX: 3005, patrolMaxX: 3125, speed: 76 }
    ]
  }
];

function cloneLevel(level) {
  const cloned = {
    ...level,
    starThresholds: Array.isArray(level.starThresholds) ? [...level.starThresholds] : [350, 750, 1150],
    spawn: { ...level.spawn },
    goal: { ...level.goal },
    platforms: level.platforms.map((p) => ({ ...p })),
    collectibles: level.collectibles.map((c) => ({ ...c })),
    enemies: level.enemies.map((e) => ({ ...e }))
  };
  if (level.boss) {
    cloned.boss = { ...level.boss };
  }
  return cloned;
}

export function getArcadeLevel(id) {
  const found = ARCADE_LEVELS.find((lvl) => lvl.id === id);
  return cloneLevel(found || ARCADE_LEVELS[0]);
}
