// =========================================================
// Kirby Warp Star Adventure — Safe Tiled JSON Map Adapter
// Supports Standard Tiled Editor JSON & Simplified Engine JSON
// Zero external dependencies | Strict Prototype Pollution Defense
// =========================================================

const LOGICAL_H = 450;
const MAX_INPUT_BYTES = 500 * 1024;
const MAX_PLATFORMS = 250;
const MAX_COLLECTIBLES = 180;
const MAX_ENEMIES = 60;
const MIN_WIDTH = 900;
const MAX_WIDTH = 6000;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_THEMES = new Set(['cwb_neon', 'wfh_kitchen', 'midnight_neon', 'harbour_sunset']);
const VALID_PLATFORM_KINDS = new Set(['ground', 'float', 'moving']);
const VALID_COLLECTIBLE_TYPES = new Set(['coin', 'water', 'broccoli', 'salmon']);
const VALID_ENEMY_TYPES = new Set(['boba', 'chicken', 'ramen']);

const WHITELIST_PROP_KEYS = new Set([
  'name',
  'subtitle',
  'theme',
  'kind',
  'moveRange',
  'moveSpeed',
  'patrolMinX',
  'patrolMaxX',
  'speed',
  'hp',
  'maxHp',
  'arenaMinX',
  'arenaMaxX'
]);

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function safeGet(obj, key) {
  if (!isPlainObject(obj) || typeof key !== 'string' || FORBIDDEN_KEYS.has(key)) {
    return undefined;
  }
  return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function toFiniteNumber(val, fallback = null) {
  if (typeof val === 'boolean' || val === null || val === undefined || val === '') {
    return fallback;
  }
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function toSafeString(val, maxLen = 80, fallback = '') {
  if (typeof val !== 'string') return fallback;
  const cleaned = val.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function getUtf8ByteLength(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') {
    return Buffer.byteLength(str, 'utf8');
  }
  return str.length * 3;
}

function extractPropertiesMap(rawProps) {
  const map = new Map();
  if (Array.isArray(rawProps)) {
    const limit = Math.min(rawProps.length, 40);
    for (let i = 0; i < limit; i += 1) {
      const item = rawProps[i];
      if (!isPlainObject(item)) continue;
      const pName = toSafeString(safeGet(item, 'name'), 32, '');
      if (!pName || FORBIDDEN_KEYS.has(pName) || !WHITELIST_PROP_KEYS.has(pName)) continue;
      const pVal = safeGet(item, 'value');
      if (typeof pVal === 'string' || typeof pVal === 'number') {
        map.set(pName, pVal);
      }
    }
  } else if (isPlainObject(rawProps)) {
    for (const key of WHITELIST_PROP_KEYS) {
      const pVal = safeGet(rawProps, key);
      if (typeof pVal === 'string' || typeof pVal === 'number') {
        map.set(key, pVal);
      }
    }
  }
  return map;
}

function resolveObjectRole(rawType, rawClass, rawName) {
  const candidates = [rawType, rawClass, rawName];
  for (const tokenRaw of candidates) {
    const token = String(tokenRaw || '').trim().toLowerCase();
    if (!token) continue;
    if (token === 'spawn' || token === 'player' || token === 'start') return 'spawn';
    if (token === 'goal' || token === 'warp_star' || token === 'warpstar' || token === 'exit' || token === 'finish') {
      return 'goal';
    }
    if (token === 'moving' || token === 'moving_platform') return 'moving';
    if (token === 'platform' || token === 'ground' || token === 'float') return 'platform';
    if (token === 'coin' || token === 'star_coin') return 'coin';
    if (token === 'water' || token === 'heal') return 'water';
    if (token === 'broccoli') return 'broccoli';
    if (token === 'salmon') return 'salmon';
    if (token === 'boss' || token === 'boss_boba_king' || token === 'boba_king') return 'boss';
    if (token === 'boba') return 'boba';
    if (token === 'chicken') return 'chicken';
    if (token === 'ramen') return 'ramen';
  }
  return null;
}

function mergeTileLayerRuns(layer, defaultCols, defaultRows, tileW, tileH, scale) {
  const data = safeGet(layer, 'data');
  if (!Array.isArray(data)) return [];

  const cols = Math.round(clamp(toFiniteNumber(safeGet(layer, 'width'), defaultCols), 1, 1000));
  const rows = Math.round(clamp(toFiniteNumber(safeGet(layer, 'height'), defaultRows), 1, 200));
  const layerName = toSafeString(safeGet(layer, 'name'), 40, '').toLowerCase();
  const layerProps = extractPropertiesMap(safeGet(layer, 'properties'));
  const propKind = toSafeString(layerProps.get('kind'), 16, '').toLowerCase();

  const rowRuns = [];
  for (let r = 0; r < rows; r += 1) {
    let startCol = -1;
    for (let c = 0; c <= cols; c += 1) {
      const idx = r * cols + c;
      const rawGid = c < cols && idx < data.length ? Number(data[idx]) : 0;
      const gid = Number.isFinite(rawGid) ? ((rawGid >>> 0) & 0x1fffffff) : 0;

      if (gid > 0 && startCol === -1) {
        startCol = c;
      } else if (gid === 0 && startCol !== -1) {
        const endCol = c - 1;
        const px = Math.round(startCol * tileW * scale);
        const py = Math.round(r * tileH * scale);
        const pw = Math.max(16, Math.round((endCol - startCol + 1) * tileW * scale));
        const ph = Math.max(12, Math.round(tileH * scale));
        const kind =
          propKind === 'ground' || propKind === 'float'
            ? propKind
            : layerName.includes('ground') || py >= 350 || r >= rows - 2
              ? 'ground'
              : 'float';
        rowRuns.push({ x: px, y: py, w: pw, h: ph, kind });
        startCol = -1;
      }
    }
  }

  // Merge vertically adjacent runs with matching x, w, and kind (e.g. thick bottom ground)
  const merged = [];
  for (const run of rowRuns) {
    const prev = merged.find(
      (m) => m.x === run.x && m.w === run.w && m.kind === run.kind && Math.abs(m.y + m.h - run.y) <= 2
    );
    if (prev) {
      prev.h = run.y + run.h - prev.y;
    } else {
      merged.push(run);
    }
  }
  return merged;
}

function parseStandardTiledMap(parsed) {
  const layers = safeGet(parsed, 'layers');
  if (!Array.isArray(layers)) return null;

  const mapProps = extractPropertiesMap(safeGet(parsed, 'properties'));
  const tileW = clamp(toFiniteNumber(safeGet(parsed, 'tilewidth'), 32), 8, 256);
  const tileH = clamp(toFiniteNumber(safeGet(parsed, 'tileheight'), 32), 8, 256);
  const cols = clamp(toFiniteNumber(safeGet(parsed, 'width'), 80), 1, 1000);
  const rows = clamp(toFiniteNumber(safeGet(parsed, 'height'), 15), 1, 200);

  const mapPxW = cols * tileW;
  const mapPxH = rows * tileH;
  const scale = mapPxH > 0 ? LOGICAL_H / mapPxH : 1;
  const levelWidth = Math.round(clamp(mapPxW * scale, MIN_WIDTH, MAX_WIDTH));

  const rawTheme = toSafeString(mapProps.get('theme') ?? safeGet(parsed, 'theme'), 32, 'cwb_neon');
  const theme = VALID_THEMES.has(rawTheme) ? rawTheme : 'cwb_neon';
  const name = toSafeString(mapProps.get('name') ?? safeGet(parsed, 'name'), 60, '自訂冒險關卡');
  const subtitle = toSafeString(
    mapProps.get('subtitle') ?? safeGet(parsed, 'subtitle'),
    100,
    'Tiled 自訂關卡冒險，衝向傳送之星！'
  );

  const platforms = [];
  const collectibles = [];
  const enemies = [];
  let spawn = null;
  let goal = null;
  let boss = null;

  const maxLayers = Math.min(layers.length, 40);
  for (let li = 0; li < maxLayers; li += 1) {
    const layer = layers[li];
    if (!isPlainObject(layer)) continue;
    const layerType = toSafeString(safeGet(layer, 'type'), 24, '').toLowerCase();

    if (layerType === 'tilelayer') {
      const tilePlatforms = mergeTileLayerRuns(layer, cols, rows, tileW, tileH, scale);
      for (const p of tilePlatforms) {
        if (platforms.length > MAX_PLATFORMS) break;
        platforms.push(p);
      }
      if (platforms.length > MAX_PLATFORMS) {
        return { ok: false, error: `平台數量超過上限（最多 ${MAX_PLATFORMS} 個）` };
      }
    } else if (layerType === 'objectgroup') {
      const objects = safeGet(layer, 'objects');
      if (!Array.isArray(objects)) continue;

      for (let oi = 0; oi < objects.length; oi += 1) {
        const obj = objects[oi];
        if (!isPlainObject(obj)) continue;

        const rawType = toSafeString(safeGet(obj, 'type'), 40, '');
        const rawClass = toSafeString(safeGet(obj, 'class'), 40, '');
        const rawName = toSafeString(safeGet(obj, 'name'), 40, '');
        const role = resolveObjectRole(rawType, rawClass, rawName);
        if (!role) continue;

        const ox = toFiniteNumber(safeGet(obj, 'x'), null);
        const oy = toFiniteNumber(safeGet(obj, 'y'), null);
        if (ox === null || oy === null) continue;

        const ow = Math.max(0, toFiniteNumber(safeGet(obj, 'width'), 0) ?? 0);
        const oh = Math.max(0, toFiniteNumber(safeGet(obj, 'height'), 0) ?? 0);
        const props = extractPropertiesMap(safeGet(obj, 'properties'));

        const sx = Math.round(ox * scale);
        const sy = Math.round(oy * scale);
        const sw = Math.round(ow * scale);
        const sh = Math.round(oh * scale);
        const cx = Math.round((ox + ow / 2) * scale);
        const cy = Math.round((oy + oh / 2) * scale);

        if (role === 'spawn') {
          spawn = {
            x: clamp(cx, 20, levelWidth - 20),
            y: clamp(cy, 20, LOGICAL_H - 20)
          };
        } else if (role === 'goal') {
          goal = {
            x: clamp(cx, 20, levelWidth - 20),
            y: clamp(cy, 20, LOGICAL_H - 20)
          };
        } else if (role === 'platform' || role === 'moving') {
          if (platforms.length >= MAX_PLATFORMS) {
            return { ok: false, error: `平台數量超過上限（最多 ${MAX_PLATFORMS} 個）` };
          }
          const propKind = toSafeString(props.get('kind'), 16, '').toLowerCase();
          const tokenKind = (rawType || rawClass || rawName).toLowerCase();
          const kind =
            role === 'moving'
              ? 'moving'
              : VALID_PLATFORM_KINDS.has(propKind)
                ? propKind
                : tokenKind === 'ground' || sy >= 350
                  ? 'ground'
                  : 'float';
          const plat = {
            x: clamp(sx, 0, levelWidth - 16),
            y: clamp(sy, 0, LOGICAL_H - 12),
            w: clamp(Math.round(sw || 120), 24, levelWidth),
            h: clamp(Math.round(sh || 20), 12, 220),
            kind
          };
          if (kind === 'moving') {
            plat.moveRange = clamp(toFiniteNumber(props.get('moveRange'), 90), 20, 600);
            plat.moveSpeed = clamp(toFiniteNumber(props.get('moveSpeed'), 60), 15, 240);
          }
          platforms.push(plat);
        } else if (VALID_COLLECTIBLE_TYPES.has(role)) {
          if (collectibles.length >= MAX_COLLECTIBLES) {
            return { ok: false, error: `收集品數量超過上限（最多 ${MAX_COLLECTIBLES} 個）` };
          }
          collectibles.push({
            id: `tc_${collectibles.length + 1}`,
            x: clamp(cx, 16, levelWidth - 16),
            y: clamp(cy, 16, LOGICAL_H - 16),
            type: role
          });
        } else if (VALID_ENEMY_TYPES.has(role)) {
          if (enemies.length >= MAX_ENEMIES) {
            return { ok: false, error: `敵人數量超過上限（最多 ${MAX_ENEMIES} 隻）` };
          }
          const defaultMin = sw > 30 ? clamp(sx, 16, levelWidth - 36) : clamp(cx - 90, 16, levelWidth - 36);
          const defaultMax =
            sw > 30
              ? clamp(sx + sw, defaultMin + 24, levelWidth - 16)
              : clamp(cx + 90, defaultMin + 24, levelWidth - 16);
          const patrolMinX = clamp(toFiniteNumber(props.get('patrolMinX'), defaultMin), 16, levelWidth - 28);
          const patrolMaxX = clamp(toFiniteNumber(props.get('patrolMaxX'), defaultMax), patrolMinX + 20, levelWidth - 16);
          const speed = clamp(toFiniteNumber(props.get('speed'), 64), 20, 220);
          enemies.push({
            id: `te_${enemies.length + 1}`,
            x: clamp(cx, patrolMinX, patrolMaxX),
            y: clamp(cy, 20, LOGICAL_H - 20),
            type: role,
            patrolMinX,
            patrolMaxX,
            speed
          });
        } else if (role === 'boss') {
          const bName = toSafeString(props.get('name') || rawName, 40, '') || '巨無霸宵夜珍奶王';
          const maxHp = Math.round(clamp(toFiniteNumber(props.get('maxHp') ?? props.get('hp'), 3), 1, 12));
          const hp = Math.round(clamp(toFiniteNumber(props.get('hp'), maxHp), 1, maxHp));
          const arenaMinX = clamp(
            toFiniteNumber(props.get('arenaMinX'), Math.max(80, cx - 440)),
            40,
            Math.max(80, levelWidth - 160)
          );
          const arenaMaxX = clamp(
            toFiniteNumber(props.get('arenaMaxX'), Math.min(levelWidth - 40, cx + 260)),
            arenaMinX + 120,
            levelWidth - 20
          );
          boss = {
            id: 'boss_boba_king',
            name: bName,
            x: clamp(cx, arenaMinX, arenaMaxX),
            y: clamp(cy, 40, LOGICAL_H - 30),
            hp,
            maxHp,
            arenaMinX,
            arenaMaxX
          };
        }
      }
    }
  }

  return {
    ok: true,
    raw: { name, subtitle, theme, width: levelWidth, spawn, goal, platforms, collectibles, enemies, boss }
  };
}

function parseSimplifiedEngineMap(parsed) {
  const rawPlatforms = safeGet(parsed, 'platforms');
  if (!Array.isArray(rawPlatforms)) return null;

  const rawWidth = toFiniteNumber(safeGet(parsed, 'width'), 2400);
  const levelWidth = Math.round(clamp(rawWidth, MIN_WIDTH, MAX_WIDTH));
  const rawHeight = toFiniteNumber(safeGet(parsed, 'height'), LOGICAL_H);
  const scale = rawHeight > 0 && rawHeight !== LOGICAL_H ? LOGICAL_H / rawHeight : 1;

  const rawTheme = toSafeString(safeGet(parsed, 'theme'), 32, 'cwb_neon');
  const theme = VALID_THEMES.has(rawTheme) ? rawTheme : 'cwb_neon';
  const name = toSafeString(safeGet(parsed, 'name'), 60, '自訂冒險關卡');
  const subtitle = toSafeString(safeGet(parsed, 'subtitle'), 100, '自訂關卡冒險，衝向傳送之星！');

  if (rawPlatforms.length > MAX_PLATFORMS) {
    return { ok: false, error: `平台數量超過上限（最多 ${MAX_PLATFORMS} 個）` };
  }

  const platforms = [];
  for (let i = 0; i < rawPlatforms.length; i += 1) {
    const p = rawPlatforms[i];
    if (!isPlainObject(p)) continue;
    const x = toFiniteNumber(safeGet(p, 'x'), null);
    const y = toFiniteNumber(safeGet(p, 'y'), null);
    const w = toFiniteNumber(safeGet(p, 'w'), null);
    const h = toFiniteNumber(safeGet(p, 'h'), 20);
    if (x === null || y === null || w === null || w <= 0 || h <= 0) continue;

    const rawKind = toSafeString(safeGet(p, 'kind'), 16, 'float').toLowerCase();
    const kind = VALID_PLATFORM_KINDS.has(rawKind) ? rawKind : 'float';
    const item = {
      x: clamp(Math.round(x), 0, levelWidth - 16),
      y: clamp(Math.round(y * scale), 0, LOGICAL_H - 12),
      w: clamp(Math.round(w), 24, levelWidth),
      h: clamp(Math.round(h * scale), 12, 220),
      kind
    };
    if (kind === 'moving') {
      item.moveRange = clamp(toFiniteNumber(safeGet(p, 'moveRange'), 80), 16, 600);
      item.moveSpeed = clamp(toFiniteNumber(safeGet(p, 'moveSpeed'), 55), 15, 240);
    }
    platforms.push(item);
  }

  const rawCollectibles = safeGet(parsed, 'collectibles');
  const collectibles = [];
  if (Array.isArray(rawCollectibles)) {
    if (rawCollectibles.length > MAX_COLLECTIBLES) {
      return { ok: false, error: `收集品數量超過上限（最多 ${MAX_COLLECTIBLES} 個）` };
    }
    for (let i = 0; i < rawCollectibles.length; i += 1) {
      const c = rawCollectibles[i];
      if (!isPlainObject(c)) continue;
      const x = toFiniteNumber(safeGet(c, 'x'), null);
      const y = toFiniteNumber(safeGet(c, 'y'), null);
      const rawType = toSafeString(safeGet(c, 'type'), 20, 'coin').toLowerCase();
      if (x === null || y === null || !VALID_COLLECTIBLE_TYPES.has(rawType)) continue;
      collectibles.push({
        id: toSafeString(safeGet(c, 'id'), 32, '') || `sc_${i + 1}`,
        x: clamp(Math.round(x), 16, levelWidth - 16),
        y: clamp(Math.round(y * scale), 16, LOGICAL_H - 16),
        type: rawType
      });
    }
  }

  const rawEnemies = safeGet(parsed, 'enemies');
  const enemies = [];
  if (Array.isArray(rawEnemies)) {
    if (rawEnemies.length > MAX_ENEMIES) {
      return { ok: false, error: `敵人數量超過上限（最多 ${MAX_ENEMIES} 隻）` };
    }
    for (let i = 0; i < rawEnemies.length; i += 1) {
      const e = rawEnemies[i];
      if (!isPlainObject(e)) continue;
      const x = toFiniteNumber(safeGet(e, 'x'), null);
      const y = toFiniteNumber(safeGet(e, 'y'), null);
      const rawType = toSafeString(safeGet(e, 'type'), 20, 'boba').toLowerCase();
      if (x === null || y === null || !VALID_ENEMY_TYPES.has(rawType)) continue;
      const pMin = clamp(toFiniteNumber(safeGet(e, 'patrolMinX'), x - 80), 16, levelWidth - 28);
      const pMax = clamp(toFiniteNumber(safeGet(e, 'patrolMaxX'), x + 80), pMin + 20, levelWidth - 16);
      enemies.push({
        id: toSafeString(safeGet(e, 'id'), 32, '') || `se_${i + 1}`,
        x: clamp(Math.round(x), pMin, pMax),
        y: clamp(Math.round(y * scale), 20, LOGICAL_H - 20),
        type: rawType,
        patrolMinX: pMin,
        patrolMaxX: pMax,
        speed: clamp(toFiniteNumber(safeGet(e, 'speed'), 62), 20, 220)
      });
    }
  }

  const rawSpawn = safeGet(parsed, 'spawn');
  let spawn = null;
  if (isPlainObject(rawSpawn)) {
    const sx = toFiniteNumber(safeGet(rawSpawn, 'x'), null);
    const sy = toFiniteNumber(safeGet(rawSpawn, 'y'), null);
    if (sx !== null && sy !== null) {
      spawn = {
        x: clamp(Math.round(sx), 20, levelWidth - 20),
        y: clamp(Math.round(sy * scale), 20, LOGICAL_H - 20)
      };
    }
  }

  const rawGoal = safeGet(parsed, 'goal');
  let goal = null;
  if (isPlainObject(rawGoal)) {
    const gx = toFiniteNumber(safeGet(rawGoal, 'x'), null);
    const gy = toFiniteNumber(safeGet(rawGoal, 'y'), null);
    if (gx !== null && gy !== null) {
      goal = {
        x: clamp(Math.round(gx), 20, levelWidth - 20),
        y: clamp(Math.round(gy * scale), 20, LOGICAL_H - 20)
      };
    }
  }

  let boss = null;
  const rawBoss = safeGet(parsed, 'boss');
  if (isPlainObject(rawBoss)) {
    const bx = toFiniteNumber(safeGet(rawBoss, 'x'), null);
    const by = toFiniteNumber(safeGet(rawBoss, 'y'), null);
    if (bx !== null && by !== null) {
      const maxHp = Math.round(clamp(toFiniteNumber(safeGet(rawBoss, 'maxHp') ?? safeGet(rawBoss, 'hp'), 3), 1, 12));
      const hp = Math.round(clamp(toFiniteNumber(safeGet(rawBoss, 'hp'), maxHp), 1, maxHp));
      const arenaMinX = clamp(
        toFiniteNumber(safeGet(rawBoss, 'arenaMinX'), Math.max(80, bx - 440)),
        40,
        Math.max(80, levelWidth - 160)
      );
      const arenaMaxX = clamp(
        toFiniteNumber(safeGet(rawBoss, 'arenaMaxX'), Math.min(levelWidth - 40, bx + 260)),
        arenaMinX + 120,
        levelWidth - 20
      );
      boss = {
        id: 'boss_boba_king',
        name: toSafeString(safeGet(rawBoss, 'name'), 40, '巨無霸宵夜珍奶王'),
        x: clamp(Math.round(bx), arenaMinX, arenaMaxX),
        y: clamp(Math.round(by * scale), 40, LOGICAL_H - 30),
        hp,
        maxHp,
        arenaMinX,
        arenaMaxX
      };
    }
  }

  return {
    ok: true,
    raw: { name, subtitle, theme, width: levelWidth, spawn, goal, platforms, collectibles, enemies, boss }
  };
}

export function parseTiledMapJson(rawInput) {
  let parsed = null;
  if (typeof rawInput === 'string') {
    if (rawInput.length > MAX_INPUT_BYTES || getUtf8ByteLength(rawInput) > MAX_INPUT_BYTES) {
      return { ok: false, error: '地圖 JSON 檔案超過 500 KB 上限' };
    }
    try {
      parsed = JSON.parse(rawInput);
    } catch (_err) {
      return { ok: false, error: 'JSON 語法無效，請檢查 Tiled 匯出格式' };
    }
  } else if (isPlainObject(rawInput)) {
    parsed = rawInput;
  } else {
    return { ok: false, error: '無效的地圖資料型態' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: '地圖根節點必須為 JSON 物件' };
  }

  const parsedResult = Array.isArray(safeGet(parsed, 'layers'))
    ? parseStandardTiledMap(parsed)
    : Array.isArray(safeGet(parsed, 'platforms'))
      ? parseSimplifiedEngineMap(parsed)
      : null;

  if (!parsedResult) {
    return { ok: false, error: '無法識別的地圖格式，需包含標準 Tiled layers 或 platforms 陣列' };
  }
  if (!parsedResult.ok) {
    return parsedResult;
  }

  const { name, subtitle, theme, width, spawn, goal, platforms, collectibles, enemies, boss } = parsedResult.raw;

  if (platforms.length < 1) {
    return { ok: false, error: '地圖至少需要 1 個有效平台' };
  }
  if (platforms.length > MAX_PLATFORMS) {
    return { ok: false, error: `平台數量超過上限（最多 ${MAX_PLATFORMS} 個）` };
  }
  if (collectibles.length > MAX_COLLECTIBLES) {
    return { ok: false, error: `收集品數量超過上限（最多 ${MAX_COLLECTIBLES} 個）` };
  }
  if (enemies.length > MAX_ENEMIES) {
    return { ok: false, error: `敵人數量超過上限（最多 ${MAX_ENEMIES} 隻）` };
  }
  if (!spawn || !Number.isFinite(spawn.x) || !Number.isFinite(spawn.y)) {
    return { ok: false, error: '地圖缺少有效的起點 (spawn)' };
  }
  if (!goal || !Number.isFinite(goal.x) || !Number.isFinite(goal.y)) {
    return { ok: false, error: '地圖缺少有效的終點 (goal)' };
  }

  const clampedPlatforms = platforms.map((p) => ({
    ...p,
    w: clamp(Math.round(p.w), 24, width),
    h: clamp(Math.round(p.h), 12, 220)
  }));

  const level = {
    id: `custom_${Date.now()}`,
    name,
    subtitle,
    difficulty: '✨ 自訂',
    theme,
    width,
    height: LOGICAL_H,
    isCustom: true,
    starThresholds: [300, 650, 1000],
    spawn,
    goal,
    platforms: clampedPlatforms,
    collectibles,
    enemies
  };
  if (boss) {
    level.boss = boss;
  }

  return { ok: true, level };
}

export function buildSampleTiledJson() {
  const cols = 64;
  const rows = 15;
  const data = new Array(cols * rows).fill(0);

  const fillTiles = (row, startCol, endCol, gid = 1) => {
    for (let c = startCol; c <= endCol; c += 1) {
      data[row * cols + c] = gid;
    }
  };

  // Ground segments (rows 13..14 => y=390..450)
  for (const r of [13, 14]) {
    fillTiles(r, 0, 17, 1);
    fillTiles(r, 21, 37, 1);
    fillTiles(r, 43, 63, 1);
  }

  // Floating neon platforms
  fillTiles(10, 7, 11, 2);
  fillTiles(8, 13, 16, 2);
  fillTiles(10, 24, 28, 2);
  fillTiles(8, 31, 35, 2);
  fillTiles(10, 47, 51, 2);
  fillTiles(8, 54, 57, 2);

  return {
    compressionlevel: -1,
    height: rows,
    infinite: false,
    orientation: 'orthogonal',
    renderorder: 'right-down',
    tiledversion: '1.10.2',
    tileheight: 30,
    tilewidth: 30,
    type: 'map',
    version: '1.10',
    width: cols,
    properties: [
      { name: 'name', type: 'string', value: '銅鑼灣自訂試玩關' },
      { name: 'subtitle', type: 'string', value: 'Tiled 標準地圖範例｜收集西蘭花三文魚衝向傳送之星！' },
      { name: 'theme', type: 'string', value: 'cwb_neon' }
    ],
    tilesets: [
      {
        columns: 2,
        firstgid: 1,
        name: 'kirby_neon_tiles',
        tilecount: 4,
        tileheight: 30,
        tilewidth: 30
      }
    ],
    layers: [
      {
        id: 1,
        name: 'ground_platforms',
        type: 'tilelayer',
        visible: true,
        opacity: 1,
        width: cols,
        height: rows,
        x: 0,
        y: 0,
        data
      },
      {
        id: 2,
        name: 'entities',
        type: 'objectgroup',
        visible: true,
        opacity: 1,
        x: 0,
        y: 0,
        objects: [
          { id: 1, name: 'spawn', type: 'spawn', x: 76, y: 368, width: 0, height: 0 },
          { id: 2, name: 'goal', type: 'goal', x: 1815, y: 342, width: 0, height: 0 },
          {
            id: 3,
            name: 'moving_tram',
            type: 'moving',
            x: 1150,
            y: 330,
            width: 110,
            height: 20,
            properties: [
              { name: 'moveRange', type: 'int', value: 75 },
              { name: 'moveSpeed', type: 'int', value: 60 }
            ]
          },
          { id: 4, name: 'coin_1', type: 'coin', x: 180, y: 350, width: 0, height: 0 },
          { id: 5, name: 'coin_2', type: 'coin', x: 265, y: 264, width: 0, height: 0 },
          { id: 6, name: 'coin_3', type: 'coin', x: 305, y: 264, width: 0, height: 0 },
          { id: 7, name: 'broccoli_1', type: 'broccoli', x: 450, y: 204, width: 0, height: 0 },
          { id: 8, name: 'water_1', type: 'water', x: 785, y: 264, width: 0, height: 0 },
          { id: 9, name: 'salmon_1', type: 'salmon', x: 1005, y: 204, width: 0, height: 0 },
          { id: 10, name: 'coin_4', type: 'coin', x: 1205, y: 292, width: 0, height: 0 },
          { id: 11, name: 'water_2', type: 'water', x: 1470, y: 264, width: 0, height: 0 },
          { id: 12, name: 'coin_5', type: 'coin', x: 1665, y: 204, width: 0, height: 0 },
          {
            id: 13,
            name: 'boba_1',
            type: 'boba',
            x: 390,
            y: 372,
            width: 0,
            height: 0,
            properties: [
              { name: 'patrolMinX', type: 'int', value: 260 },
              { name: 'patrolMaxX', type: 'int', value: 495 },
              { name: 'speed', type: 'int', value: 58 }
            ]
          },
          {
            id: 14,
            name: 'chicken_1',
            type: 'chicken',
            x: 890,
            y: 372,
            width: 0,
            height: 0,
            properties: [
              { name: 'patrolMinX', type: 'int', value: 700 },
              { name: 'patrolMaxX', type: 'int', value: 1080 },
              { name: 'speed', type: 'int', value: 72 }
            ]
          },
          {
            id: 15,
            name: 'ramen_1',
            type: 'ramen',
            x: 1550,
            y: 372,
            width: 0,
            height: 0,
            properties: [
              { name: 'patrolMinX', type: 'int', value: 1350 },
              { name: 'patrolMaxX', type: 'int', value: 1710 },
              { name: 'speed', type: 'int', value: 64 }
            ]
          }
        ]
      }
    ]
  };
}
