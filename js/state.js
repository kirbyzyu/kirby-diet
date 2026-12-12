// =========================================================
// Kirby Soft-Neon App State Store (Phase 1.5: Dual-Env + Behavior Logs + Cloud Hydration)
// =========================================================

import {
  STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  getEnvStorageKey,
  SHIELD_REFILL_COST,
  MAX_SHIELDS,
  NUTRITION_TARGETS,
  WAIST_TARGETS,
  REWARDS,
  SHOP_SKINS,
  SHOP_THEMES,
  DECOR_ITEMS,
  GACHA_COST,
  GACHA_BONUS_QUOTES,
  STARDUST_BLIND_BOX_QUOTES,
  BOYFRIEND_COUPONS,
  MILESTONE_COUPONS,
  getTodayDateStr,
  getStarterCheerMessages,
  getStarterWaistLogs
} from './config.js';
import {
  fetchBootstrap,
  fetchBehaviorLogsRemote,
  postUpsertDailyLog,
  postAddWaistLog,
  postSaveGameState,
  postToggleBlacklist,
  postToggleFavorite,
  postMarkCheerRead,
  postRedeemCoupon,
  postLogBehavior,
  postSyncBundle,
  postPhase2AiSummary,
  postAiLookupRestaurant,
  postAiEstimateMealPhoto,
  postAddRestaurant
} from './api.js';
import { OFFICIAL_ARCADE_LEVEL_IDS } from '../games/kirby-adventure/levels.js';

const FALLBACK_OFFICIAL_ARCADE_IDS = ['cwb_rush', 'wfh_kitchen', 'midnight_boss', 'harbour_run'];
function getOfficialArcadeLevelIds() {
  return Array.isArray(OFFICIAL_ARCADE_LEVEL_IDS) && OFFICIAL_ARCADE_LEVEL_IDS.length > 0
    ? OFFICIAL_ARCADE_LEVEL_IDS
    : FALLBACK_OFFICIAL_ARCADE_IDS;
}
const getOfficialArcadeIds = getOfficialArcadeLevelIds;

const MAX_BEHAVIOR_LOGS = 200;
const MAX_PENDING_SYNC_QUEUE = 100;

export const ARCADE_PLAY_COST = 30;
export const ARCADE_MAX_REWARD_COINS = 50;

const listeners = new Set();
let toastHandler = null;
let state = null;
let manifestData = null;
let restaurantsData = null;
let activeArcadeSession = null;

export function registerToastHandler(fn) {
  toastHandler = fn;
}

export function showToast(msg) {
  if (toastHandler) toastHandler(msg);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch (err) {
      console.error('State subscriber error:', err);
    }
  });
}

export function getManifest() {
  return manifestData;
}

export function setManifest(m) {
  manifestData = m;
}

export function getRestaurantsPayload() {
  return restaurantsData;
}

export function setRestaurantsPayload(payload) {
  restaurantsData = payload;
}

function isSafeGoogleMapsUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return (
      u.protocol === 'https:' &&
      u.hostname === 'www.google.com' &&
      (u.pathname === '/maps' || u.pathname.startsWith('/maps/'))
    );
  } catch {
    return false;
  }
}

export function normalizeRestaurantName(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

export function buildSafeGoogleMapsUrl(name, areaZone = '', workMode = 'office') {
  if (workMode === 'wfh') return '';
  const queryText = `${String(name || '').trim()} ${areaZone && areaZone !== 'WFH' ? String(areaZone).trim() : ''} 香港`.trim();
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(queryText);
}

function resolveAbilityKey(rawKey, cuisineType, workMode) {
  const valid = new Set(['japanese', 'salad', 'homecook', 'quick', 'local']);
  const k = String(rawKey || '').trim().toLowerCase();
  if (valid.has(k)) return k;
  if (workMode === 'wfh' || cuisineType === '屋企快煮') return 'homecook';
  if (cuisineType === '日式') return 'japanese';
  if (cuisineType === '沙律/Poke') return 'salad';
  if (cuisineType === '快手輕食') return 'quick';
  return 'local';
}

function clampNumber(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function normalizeRestaurantRecord(item, { forceNewId = false } = {}) {
  if (!item || typeof item !== 'object') return null;
  const name = String(item.name || '').trim();
  const recommended_dish = String(item.recommended_dish || '').trim();
  if (!name) return null;

  const work_mode = item.work_mode === 'wfh' ? 'wfh' : 'office';
  const meal_type = ['breakfast', 'lunch', 'dinner'].includes(item.meal_type) ? item.meal_type : 'lunch';
  const cuisine_type = String(item.cuisine_type || (work_mode === 'wfh' ? '屋企快煮' : '快手輕食')).trim() || (work_mode === 'wfh' ? '屋企快煮' : '快手輕食');
  const area_zone = work_mode === 'wfh' ? 'WFH' : (String(item.area_zone || '銅鑼灣').trim() || '銅鑼灣');
  const address = String(item.address || (work_mode === 'wfh' ? '在家快煮（15 分鐘內完成）' : `${area_zone}一帶`)).trim();
  const map_url = work_mode === 'wfh'
    ? ''
    : (isSafeGoogleMapsUrl(item.map_url) ? item.map_url.trim() : buildSafeGoogleMapsUrl(name, area_zone, work_mode));
  const est_kcal = clampNumber(item.est_kcal, 100, 2000, 500);
  const est_protein_g = clampNumber(item.est_protein_g, 0, 150, 32);
  const diet_score = clampNumber(item.diet_score, 1, 5, 4);
  const order_tip = String(item.order_tip || '醬汁另上或走汁｜多菜少飯｜配無糖飲品').trim();
  const ability_key = resolveAbilityKey(item.ability_key, cuisine_type, work_mode);
  const rawId = String(item.id || '').trim();
  const id = forceNewId || !rawId
    ? `${work_mode === 'wfh' ? 'wfh_ai_' : 'cwb_ai_'}${Date.now()}`
    : rawId;
  const is_blacklisted = item.is_blacklisted === true || String(item.is_blacklisted).toUpperCase() === 'TRUE';
  const updated_at = String(item.updated_at || getTodayDateStr()).trim() || getTodayDateStr();

  return {
    id,
    name,
    work_mode,
    meal_type,
    cuisine_type,
    area_zone,
    address,
    map_url,
    recommended_dish,
    est_kcal,
    est_protein_g,
    diet_score,
    order_tip,
    ability_key,
    is_blacklisted,
    updated_at
  };
}

export function getAllRestaurants() {
  const base = (restaurantsData && Array.isArray(restaurantsData.restaurants)) ? restaurantsData.restaurants : [];
  const custom = (state && Array.isArray(state.custom_restaurants)) ? state.custom_restaurants : [];
  if (custom.length === 0) return base;
  const seen = new Set();
  const merged = [];
  custom.forEach((r) => {
    if (r && r.id && !seen.has(String(r.id))) {
      seen.add(String(r.id));
      merged.push(r);
    }
  });
  base.forEach((r) => {
    if (r && r.id && !seen.has(String(r.id))) {
      seen.add(String(r.id));
      merged.push(r);
    }
  });
  return merged;
}

function createEmptyDailyLog(dateStr, workMode = 'office') {
  return {
    date: dateStr,
    work_mode: workMode,
    water_ml: 0,
    total_kcal: 0,
    total_protein_g: 0,
    logged_items: [],
    last_meal_time: '',
    core_workout_done: false,
    is_swelling_day: false,
    used_shield: false,
    pet_seconds: 0,
    rewards_claimed: {
      checkin: false,
      meal_count: 0,
      water_1000: false,
      water_2200: false,
      nutrition_goal: false,
      core_workout: false,
      pet_5s: false
    }
  };
}

function createDefaultState(settingsOverride = {}) {
  const todayStr = getTodayDateStr();
  const starterWaist = getStarterWaistLogs();
  const activeEnv = settingsOverride.active_env === 'test' ? 'test' : 'prod';
  const gasUrl = String(settingsOverride.gas_url || '');
  return {
    today: createEmptyDailyLog(todayStr, 'office'),
    daily_history: {},
    waist_logs: starterWaist,
    best_avg_waist_cm: (WAIST_TARGETS.baselineUpperCm + WAIST_TARGETS.baselineLowerCm) / 2,
    last_waist_reward_date: starterWaist[0].date,
    weekly_bonus_claimed: {},
    user_game_state: {
      star_coins: 120,
      exp: 0,
      level: 1,
      equipped_skin: 'classic',
      equipped_theme: 'pink_neon',
      equipped_decor: [],
      unlocked_items: ['skin:classic', 'theme:pink_neon'],
      shield_count: 1,
      last_pet_reward_date: '',
      coupons_log: [],
      game_high_score: 0
    },
    arcade: {
      last_free_play_date: '',
      cleared_stages: [],
      stage_best_scores: {},
      stage_stars: {},
      total_plays: 0
    },
    cheer_messages: getStarterCheerMessages(),
    blacklisted_ids: [],
    favorite_ids: [],
    custom_restaurants: [],
    behavior_logs: [],
    ai_summaries: [],
    pending_sync_queue: [],
    settings: {
      gas_url: gasUrl,
      active_env: activeEnv,
      last_synced_at: String(settingsOverride.last_synced_at || ''),
      sync_status: gasUrl ? (settingsOverride.sync_status || 'online') : 'offline',
      gemini_configured: null,
      gemini_model: ''
    },
    ui: {
      activeTab: 'room',
      nightModeOverride: null, // null = auto 23:00-05:59, true = night, false = day
      aiSummaryRedDotPreview: false,
      isPetting: false,
      petDialogueOverride: ''
    }
  };
}

function calcLevelFromExp(exp) {
  const lv = Math.floor(Math.sqrt(Math.max(0, exp) / 45)) + 1;
  return Math.min(30, Math.max(1, lv));
}

export function getLevelProgress(exp) {
  const level = calcLevelFromExp(exp);
  const currFloor = Math.pow(level - 1, 2) * 45;
  const nextFloor = Math.pow(level, 2) * 45;
  const pct = level >= 30 ? 100 : Math.min(100, Math.max(0, ((exp - currFloor) / Math.max(1, nextFloor - currFloor)) * 100));
  return { level, pct };
}

function getIsoWeekKey(dateStr) {
  const parts = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function daysBetween(dateA, dateB) {
  if (!dateA || !dateB) return 999;
  const a = new Date(`${dateA}T00:00:00`);
  const b = new Date(`${dateB}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

// =========================================================
// Global Settings & Dual-Env Storage Migration
// =========================================================
function readGlobalSettings() {
  let settings = { gas_url: '', active_env: 'prod', last_synced_at: '' };
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        settings = {
          gas_url: String(parsed.gas_url || ''),
          active_env: parsed.active_env === 'test' ? 'test' : 'prod',
          last_synced_at: String(parsed.last_synced_at || '')
        };
      }
    }
  } catch {
    // ignore parse errors
  }

  // Migrate legacy kirby_diet_app_v1 -> kirby_diet_app_v1_prod + kirby_diet_settings_v1
  try {
    const legacyRaw = localStorage.getItem(STORAGE_KEY);
    if (legacyRaw) {
      const prodKey = getEnvStorageKey('prod');
      if (!localStorage.getItem(prodKey)) {
        localStorage.setItem(prodKey, legacyRaw);
      }
      if (!settings.gas_url) {
        const legacyParsed = JSON.parse(legacyRaw);
        if (legacyParsed && legacyParsed.settings && legacyParsed.settings.gas_url) {
          settings.gas_url = String(legacyParsed.settings.gas_url).trim();
          settings.last_synced_at = String(legacyParsed.settings.last_synced_at || settings.last_synced_at || '');
        }
      }
    }
  } catch {
    // ignore migration parse errors
  }

  saveGlobalSettings(settings);
  return settings;
}

function saveGlobalSettings(settingsObj) {
  try {
    const clean = {
      gas_url: String(settingsObj.gas_url || ''),
      active_env: settingsObj.active_env === 'test' ? 'test' : 'prod',
      last_synced_at: String(settingsObj.last_synced_at || '')
    };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
  } catch (err) {
    console.warn('Global settings save failed:', err);
  }
}

function saveToStorage() {
  if (!state) return;
  const activeEnv = state.settings && state.settings.active_env === 'test' ? 'test' : 'prod';
  saveGlobalSettings({
    gas_url: state.settings.gas_url || '',
    active_env: activeEnv,
    last_synced_at: state.settings.last_synced_at || ''
  });
  try {
    const toSave = { ...state, ui: { ...state.ui, isPetting: false, petDialogueOverride: '' } };
    localStorage.setItem(getEnvStorageKey(activeEnv), JSON.stringify(toSave));
  } catch (err) {
    console.warn('localStorage save failed:', err);
  }
}

function loadEnvState(env, globalSettings) {
  const targetEnv = env === 'test' ? 'test' : 'prod';
  const envKey = getEnvStorageKey(targetEnv);
  let loaded = null;
  try {
    const raw = localStorage.getItem(envKey);
    if (raw) loaded = JSON.parse(raw);
  } catch {
    loaded = null;
  }

  const defaults = createDefaultState({
    gas_url: globalSettings.gas_url,
    active_env: targetEnv,
    last_synced_at: globalSettings.last_synced_at
  });

  if (loaded && typeof loaded === 'object') {
    const rawArcade = loaded.arcade && typeof loaded.arcade === 'object' ? loaded.arcade : {};
    const mergedStageBestScores = {};
    if (
      rawArcade.stage_best_scores &&
      typeof rawArcade.stage_best_scores === 'object' &&
      !Array.isArray(rawArcade.stage_best_scores)
    ) {
      Object.entries(rawArcade.stage_best_scores).forEach(([k, v]) => {
        const key = String(k || '').trim();
        if (key) {
          mergedStageBestScores[key] = Math.max(0, Math.round(Number(v) || 0));
        }
      });
    }

    const mergedStageStars = {};
    if (
      rawArcade.stage_stars &&
      typeof rawArcade.stage_stars === 'object' &&
      !Array.isArray(rawArcade.stage_stars)
    ) {
      Object.entries(rawArcade.stage_stars).forEach(([k, v]) => {
        const key = String(k || '').trim();
        if (key) {
          mergedStageStars[key] = Math.max(0, Math.min(3, Math.round(Number(v) || 0)));
        }
      });
    }

    const merged = {
      ...defaults,
      ...loaded,
      user_game_state: { ...defaults.user_game_state, ...(loaded.user_game_state || {}) },
      arcade: {
        last_free_play_date: String(rawArcade.last_free_play_date || ''),
        cleared_stages: Array.isArray(rawArcade.cleared_stages)
          ? Array.from(new Set(rawArcade.cleared_stages.map((s) => String(s || '').trim()).filter(Boolean)))
          : [],
        stage_best_scores: mergedStageBestScores,
        stage_stars: mergedStageStars,
        total_plays: Math.max(0, Math.round(Number(rawArcade.total_plays) || 0))
      },
      settings: {
        ...defaults.settings,
        ...(loaded.settings || {}),
        gas_url: globalSettings.gas_url || (loaded.settings && loaded.settings.gas_url) || '',
        active_env: targetEnv,
        last_synced_at: globalSettings.last_synced_at || (loaded.settings && loaded.settings.last_synced_at) || ''
      },
      ui: { ...defaults.ui, ...(loaded.ui || {}), isPetting: false, petDialogueOverride: '' }
    };
    merged.settings.sync_status = merged.settings.gas_url ? (merged.settings.sync_status || 'online') : 'offline';
    if (!Array.isArray(merged.cheer_messages) || merged.cheer_messages.length === 0) {
      merged.cheer_messages = getStarterCheerMessages();
    }
    if (!Array.isArray(merged.waist_logs) || merged.waist_logs.length === 0) {
      merged.waist_logs = getStarterWaistLogs();
    }
    if (!Array.isArray(merged.behavior_logs)) {
      merged.behavior_logs = [];
    }
    if (!Array.isArray(merged.favorite_ids)) {
      merged.favorite_ids = [];
    }
    if (!Array.isArray(merged.blacklisted_ids)) {
      merged.blacklisted_ids = [];
    }
    merged.custom_restaurants = Array.isArray(merged.custom_restaurants)
      ? merged.custom_restaurants.map((item) => normalizeRestaurantRecord(item)).filter(Boolean)
      : [];
    merged.ai_summaries = Array.isArray(merged.ai_summaries)
      ? merged.ai_summaries
          .map(normalizeAiSummary)
          .filter(Boolean)
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      : [];
    merged.pending_sync_queue = Array.isArray(merged.pending_sync_queue)
      ? merged.pending_sync_queue
          .filter((item) => item && typeof item === 'object' && item.op_type)
          .slice(-MAX_PENDING_SYNC_QUEUE)
      : [];
    merged.settings.gemini_configured =
      typeof merged.settings.gemini_configured === 'boolean' ? merged.settings.gemini_configured : null;
    merged.settings.gemini_model = String(merged.settings.gemini_model || '');
    return merged;
  }
  return defaults;
}

function normalizeAiSummary(item) {
  if (!item || typeof item !== 'object') return null;
  const periodKey = String(item.period_key || '').trim();
  if (!periodKey && !item.summary_markdown) return null;
  return {
    period_key: periodKey,
    period_type: item.period_type === 'weekly' ? 'weekly' : 'daily',
    summary_markdown: String(item.summary_markdown || ''),
    avg_kcal: Number(item.avg_kcal || 0),
    avg_protein_g: Number(item.avg_protein_g || 0),
    created_at: String(item.created_at || ''),
    is_simulated: Boolean(item.is_simulated)
  };
}

// =========================================================
// Behavior Logging
// =========================================================
export function recordBehavior(event_type, target_id = '', target_name = '', delta_coins = 0, detail = '', options = {}) {
  if (!state) return null;
  if (!Array.isArray(state.behavior_logs)) state.behavior_logs = [];

  const now = new Date();
  const detailStr = typeof detail === 'string' ? detail : JSON.stringify(detail || '');
  const entry = {
    event_id: `beh_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: now.toISOString(),
    date: getTodayDateStr(now),
    event_type: String(event_type || 'action'),
    target_id: String(target_id || ''),
    target_name: String(target_name || ''),
    delta_coins: Number(delta_coins || 0),
    detail: detailStr
  };

  if (options && options.meta) {
    entry.meta = options.meta;
  }

  state.behavior_logs.unshift(entry);
  if (state.behavior_logs.length > MAX_BEHAVIOR_LOGS) {
    state.behavior_logs.length = MAX_BEHAVIOR_LOGS;
  }

  if (state.settings && state.settings.gas_url && !(options && options.skipCloudLog)) {
    const cloudEvent = {
      event_id: entry.event_id,
      timestamp: entry.timestamp,
      date: entry.date,
      event_type: entry.event_type,
      target_id: entry.target_id,
      target_name: entry.target_name,
      delta_coins: entry.delta_coins,
      detail: entry.detail
    };
    postLogBehavior(state.settings.gas_url, [cloudEvent], state.settings.active_env).catch(() => {
      enqueuePendingSync('log_behavior', { events: [cloudEvent] });
    });
  }

  if (options && options.persist) {
    saveToStorage();
    notify();
  }
  return entry;
}

function awardCoinsAndExp(coins, exp, reasonText = '') {
  if (coins > 0) {
    state.user_game_state.star_coins += coins;
  }
  if (exp > 0) {
    state.user_game_state.exp += exp;
    const prevLv = state.user_game_state.level;
    const nextLv = calcLevelFromExp(state.user_game_state.exp);
    state.user_game_state.level = nextLv;
    if (nextLv > prevLv) {
      showToast(`🎉 升級啦！卡比升到 Lv.${nextLv}！`);
    }
  }
  if (reasonText && coins > 0) {
    showToast(`${reasonText}（+${coins} ⭐ 星星幣）`);
  }
}

function ensureDateRollover() {
  const todayStr = getTodayDateStr();
  if (!state.today || state.today.date !== todayStr) {
    if (state.today && state.today.date) {
      state.daily_history[state.today.date] = state.today;
    }
    const prevMode = state.today ? state.today.work_mode : 'office';
    state.today = createEmptyDailyLog(todayStr, prevMode);
  }
  if (!state.today.rewards_claimed) {
    state.today.rewards_claimed = {
      checkin: false,
      meal_count: 0,
      water_1000: false,
      water_2200: false,
      nutrition_goal: false,
      core_workout: false,
      pet_5s: false
    };
  }
  if (!state.today.rewards_claimed.checkin) {
    state.today.rewards_claimed.checkin = true;
    awardCoinsAndExp(REWARDS.dailyCheckinCoins, 15, '🌞 每日簽到成功');
    recordBehavior('daily_checkin', todayStr, '每日簽到', REWARDS.dailyCheckinCoins, '啟動卡比小屋');
  }
}

function evaluateWeeklyStreak() {
  const weekKey = getIsoWeekKey(state.today.date);
  if (state.weekly_bonus_claimed[weekKey]) return;

  const allDays = { ...state.daily_history, [state.today.date]: state.today };
  let activeCount = 0;
  Object.values(allDays).forEach((log) => {
    if (!log || !log.date) return;
    if (getIsoWeekKey(log.date) !== weekKey) return;
    const hasActivity = (log.water_ml || 0) > 0 || (log.logged_items && log.logged_items.length > 0) || Boolean(log.core_workout_done);
    if (hasActivity) activeCount += 1;
  });

  if (activeCount >= REWARDS.weeklyStreakDays) {
    state.weekly_bonus_claimed[weekKey] = true;
    state.user_game_state.shield_count = Math.min(MAX_SHIELDS, (state.user_game_state.shield_count || 0) + REWARDS.weeklyShieldBonus);
    awardCoinsAndExp(REWARDS.weeklyCoins, 80, `🏆 本週打卡滿 ${REWARDS.weeklyStreakDays} 日！送保護盾 +1`);
    recordBehavior('weekly_streak', weekKey, `本週打卡滿 ${REWARDS.weeklyStreakDays} 日`, REWARDS.weeklyCoins, '送保護盾 +1');
  }
}

function evaluateNutritionAndWaterRewards() {
  const t = state.today;
  const rc = t.rewards_claimed;

  if (!rc.water_1000 && t.water_ml >= NUTRITION_TARGETS.waterTier1) {
    rc.water_1000 = true;
    awardCoinsAndExp(REWARDS.water1000Coins, 15, '💧 飲水突破 1,000ml');
    recordBehavior('water_milestone', 'water_1000', '飲水突破 1,000ml', REWARDS.water1000Coins, `達成 ${t.water_ml} ml`);
  }
  if (!rc.water_2200 && t.water_ml >= NUTRITION_TARGETS.waterMin) {
    rc.water_2200 = true;
    awardCoinsAndExp(REWARDS.water2200Coins, 30, '💦 飲水達標 2,200ml！去水腫成功');
    recordBehavior('water_milestone', 'water_2200', '飲水達標 2,200ml', REWARDS.water2200Coins, `達成 ${t.water_ml} ml`);
  }

  const safetyLocked = t.total_kcal < NUTRITION_TARGETS.safetyLockMinKcal;
  const kcalInRange = t.total_kcal >= NUTRITION_TARGETS.kcalBonusMin && t.total_kcal <= NUTRITION_TARGETS.kcalBonusMax;
  const proteinMet = t.total_protein_g >= NUTRITION_TARGETS.proteinMin;

  if (!rc.nutrition_goal && !safetyLocked && (kcalInRange || proteinMet)) {
    rc.nutrition_goal = true;
    awardCoinsAndExp(REWARDS.nutritionGoalCoins, 35, '🥗 熱量/蛋白質達標');
    recordBehavior('nutrition_goal', t.date, '熱量/蛋白質達標', REWARDS.nutritionGoalCoins, `${t.total_kcal} kcal · ${t.total_protein_g}g 蛋白`);
  }

  evaluateWeeklyStreak();
}

export function initState() {
  const globalSettings = readGlobalSettings();
  state = loadEnvState(globalSettings.active_env, globalSettings);
  ensureDateRollover();
  saveToStorage();
  return state;
}

export function getState() {
  return state;
}

export function isNightModeActive(s = state, now = new Date()) {
  if (!s) return false;
  if (s.ui.nightModeOverride === true) return true;
  if (s.ui.nightModeOverride === false) return false;
  const hr = now.getHours();
  return hr >= 23 || hr < 6;
}

export function toggleNightMode() {
  const currentlyNight = isNightModeActive(state);
  state.ui.nightModeOverride = !currentlyNight;
  saveToStorage();
  notify();
  return state.ui.nightModeOverride;
}

export function setActiveTab(tab) {
  state.ui.activeTab = tab;
  saveToStorage();
  notify();
}

export function toggleAiSummaryRedDotPreview() {
  state.ui.aiSummaryRedDotPreview = !state.ui.aiSummaryRedDotPreview;
  saveToStorage();
  notify();
}

export function isWeeklySummaryReminderActive(now = new Date()) {
  if (state && state.ui.aiSummaryRedDotPreview) return true;
  return now.getDay() === 0 && now.getHours() >= 20;
}

export function isHealthSafetyLocked(s = state) {
  const kcal = s.today.total_kcal || 0;
  return kcal > 0 && kcal < NUTRITION_TARGETS.safetyLockMinKcal;
}

// =========================================================
// Exact 6-Tier Bio-Mirroring Priority Resolver
// =========================================================
export function resolveKirbyState(s = state, now = new Date()) {
  const t = s.today;
  const hour = now.getHours();
  const minutes = hour * 60 + now.getMinutes();

  if (isNightModeActive(s, now)) {
    return {
      key: 'night_sleep',
      badge: '🌙 深夜防宵夜模式',
      speech: 'ZZZ… 夠鐘瞓覺消脂啦，唔准偷開雪櫃呀！',
      actionTab: null,
      spriteKey: 'night_sleep'
    };
  }

  const nowMs = now.getTime();
  const hasHeavySingle = (t.logged_items || []).some((item) => Number(item.kcal) > NUTRITION_TARGETS.bloatedSingleMealKcal);
  const hasRecentHeavy = (t.logged_items || []).some((item) => {
    if (!item.is_heavy) return false;
    if (item.timestampMs) {
      return nowMs - item.timestampMs <= NUTRITION_TARGETS.bloatedHeavyWindowMs;
    }
    if (item.time && /^\d{2}:\d{2}$/.test(item.time)) {
      const [hh, mm] = item.time.split(':').map(Number);
      const dt = new Date(now);
      dt.setHours(hh, mm, 0, 0);
      return nowMs - dt.getTime() >= 0 && nowMs - dt.getTime() <= NUTRITION_TARGETS.bloatedHeavyWindowMs;
    }
    return true;
  });

  if (hasHeavySingle || t.total_kcal > NUTRITION_TARGETS.bloatedDailyKcal || hasRecentHeavy) {
    return {
      key: 'bloated',
      badge: '🫧 飽飽消滯中',
      speech: '好飽呀唔郁得… 飲杯暖水行下路消下滯先～',
      actionTab: 'tracker',
      spriteKey: 'bloated'
    };
  }

  const inDayWindow = minutes >= 8 * 60 + 30 && minutes <= 21 * 60;
  let lastMealOver5h = false;
  if (t.last_meal_time && /^\d{2}:\d{2}$/.test(t.last_meal_time)) {
    const [hh, mm] = t.last_meal_time.split(':').map(Number);
    const mealDt = new Date(now);
    mealDt.setHours(hh, mm, 0, 0);
    if (nowMs - mealDt.getTime() > NUTRITION_TARGETS.hungryGapMs) {
      lastMealOver5h = true;
    }
  }
  const afternoonNoMeals = hour >= 14 && (!t.logged_items || t.logged_items.length === 0);

  if (inDayWindow && (lastMealOver5h || afternoonNoMeals)) {
    return {
      key: 'hungry',
      badge: '🍴 肚仔餓咕嚕嚕',
      speech: '咕嚕嚕… 好肚餓呀！撳我睇下午茶救星！',
      actionTab: 'meals',
      spriteKey: 'hungry'
    };
  }

  if (hour >= 15 && t.water_ml < NUTRITION_TARGETS.waterTier1) {
    return {
      key: 'thirsty',
      badge: '💧 缺水乾巴巴',
      speech: '好口渴呀… 長按我餵我飲啖水啦！',
      actionTab: 'tracker',
      spriteKey: 'thirsty'
    };
  }

  if ((t.total_protein_g >= NUTRITION_TARGETS.proteinMin && t.water_ml >= NUTRITION_TARGETS.waterMin) || t.core_workout_done) {
    return {
      key: 'energy_burst',
      badge: '⚡ 能量大爆發',
      speech: '能量爆燈！今日減脂節奏超完美✨',
      actionTab: null,
      spriteKey: 'energy_burst'
    };
  }

  const skin = SHOP_SKINS.find((sk) => sk.id === s.user_game_state.equipped_skin) || SHOP_SKINS[0];
  let speech = '今日一齊輕鬆實踐 211 餐盤同飲夠 2,200ml 水啦～ 摸摸我會送星星幣！';
  if (isHealthSafetyLocked(s)) {
    speech = '唔好節食過度呀！食夠 1,100 kcal 以上先解鎖達標獎金～';
  } else if (t.used_shield) {
    speech = '🛡️ 星星保護盾開啟中！今日開心享受聚餐，聽日再繼續節奏～';
  }
  return {
    key: 'idle',
    badge: `🎀 ${skin.name_zh}`,
    speech,
    actionTab: null,
    spriteKey: 'idle'
  };
}

export function resolveKirbySprite(kirbyState) {
  const m = manifestData;
  if (state.ui.isPetting && kirbyState.key !== 'night_sleep') {
    return {
      path: (m && m.states && m.states.petting) || './assets/kirby/hd/headpats.gif',
      pixelated: false
    };
  }
  if (kirbyState.key === 'idle') {
    const skinId = state.user_game_state.equipped_skin || 'classic';
    const configSkin = SHOP_SKINS.find((sk) => sk.id === skinId) || SHOP_SKINS[0];
    const manifestSkin = m && m.skins && m.skins[skinId];
    return {
      path: (manifestSkin && manifestSkin.path) || configSkin.path,
      pixelated: manifestSkin ? Boolean(manifestSkin.pixelated) : Boolean(configSkin.pixelated)
    };
  }
  const path = (m && m.states && m.states[kirbyState.spriteKey]) || './assets/kirby/hd/idle.gif';
  return { path, pixelated: false };
}

// =========================================================
// Actions: Daily Logs, Water, Meals, Core, Shield
// =========================================================
export function setWorkMode(mode) {
  ensureDateRollover();
  state.today.work_mode = mode === 'wfh' ? 'wfh' : 'office';
  saveToStorage();
  notify();
  syncDailyLogSilent();
}

export function addWater(deltaMl) {
  ensureDateRollover();
  const next = Math.max(0, Math.round((state.today.water_ml || 0) + deltaMl));
  state.today.water_ml = next;
  recordBehavior(
    'water_added',
    'water',
    deltaMl >= 0 ? `飲水 +${Math.round(deltaMl)}ml` : `調整飲水 ${Math.round(deltaMl)}ml`,
    0,
    `累計 ${next} ml`
  );
  evaluateNutritionAndWaterRewards();
  saveToStorage();
  notify();
  syncDailyLogSilent();
  return next;
}

export function logMeal(meal) {
  ensureDateRollover();
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const kcal = Math.max(0, Math.round(Number(meal.kcal || meal.est_kcal || 0)));
  const protein = Math.max(0, Math.round(Number(meal.protein || meal.est_protein_g || 0)));

  const entry = {
    id: `meal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    restaurant_id: meal.restaurant_id ? String(meal.restaurant_id) : '',
    title: String(meal.title || meal.name || '已記錄餐點'),
    cuisine: String(meal.cuisine || meal.cuisine_type || '自訂'),
    kcal,
    protein,
    time: timeStr,
    timestampMs: now.getTime(),
    is_heavy: Boolean(meal.is_heavy)
  };

  state.today.logged_items.push(entry);
  state.today.total_kcal += kcal;
  state.today.total_protein_g += protein;
  state.today.last_meal_time = timeStr;

  let earnedMealCoins = 0;
  if (state.today.rewards_claimed.meal_count < REWARDS.maxMealRewardsPerDay) {
    state.today.rewards_claimed.meal_count += 1;
    earnedMealCoins = REWARDS.mealCoins;
    awardCoinsAndExp(REWARDS.mealCoins, 20, `🍽️ 記低「${entry.title}」`);
  } else {
    showToast(`🍽️ 已記錄「${entry.title}」（今日 3 次記餐獎金已領滿）`);
  }

  recordBehavior(
    'meal_logged',
    entry.restaurant_id || entry.id,
    entry.title,
    earnedMealCoins,
    `${entry.kcal} kcal · ${entry.protein}g 蛋白 · ${entry.cuisine}${entry.is_heavy ? ' · 豐盛' : ''}`,
    {
      meta: {
        title: entry.title,
        cuisine: entry.cuisine,
        kcal: entry.kcal,
        protein: entry.protein,
        is_heavy: entry.is_heavy,
        restaurant_id: entry.restaurant_id
      }
    }
  );

  evaluateNutritionAndWaterRewards();
  saveToStorage();
  notify();
  syncDailyLogSilent();
  return entry;
}

export function removeLoggedMeal(mealId) {
  ensureDateRollover();
  const idx = state.today.logged_items.findIndex((x) => x.id === mealId);
  if (idx === -1) return;
  const [removed] = state.today.logged_items.splice(idx, 1);
  state.today.total_kcal = Math.max(0, state.today.total_kcal - (removed.kcal || 0));
  state.today.total_protein_g = Math.max(0, state.today.total_protein_g - (removed.protein || 0));
  if (state.today.logged_items.length > 0) {
    state.today.last_meal_time = state.today.logged_items[state.today.logged_items.length - 1].time;
  } else {
    state.today.last_meal_time = '';
  }
  recordBehavior(
    'meal_removed',
    removed.restaurant_id || removed.id,
    removed.title,
    0,
    `移除紀錄（${removed.kcal || 0} kcal · ${removed.protein || 0}g 蛋白）`
  );
  saveToStorage();
  notify();
  syncDailyLogSilent();
}

export function completeCoreWorkout() {
  ensureDateRollover();
  state.today.core_workout_done = true;
  let earned = 0;
  if (!state.today.rewards_claimed.core_workout) {
    state.today.rewards_claimed.core_workout = true;
    earned = REWARDS.coreWorkoutCoins;
    awardCoinsAndExp(REWARDS.coreWorkoutCoins, 35, '💪 完成核心訓練');
  } else {
    showToast('💪 今日又完成多一組核心訓練，腰線更緊緻！');
  }
  recordBehavior('core_workout', state.today.date, '完成核心訓練', earned, earned > 0 ? '今日首次打卡' : '額外加練一組');
  evaluateWeeklyStreak();
  saveToStorage();
  notify();
  syncDailyLogSilent();
}

export function toggleSwellingDay() {
  ensureDateRollover();
  state.today.is_swelling_day = !state.today.is_swelling_day;
  saveToStorage();
  notify();
  syncDailyLogSilent();
  return state.today.is_swelling_day;
}

export function activateStarShield() {
  ensureDateRollover();
  if (state.today.used_shield) {
    showToast('🛡️ 今日已經開啟咗星星保護盾啦！');
    return false;
  }
  if (state.user_game_state.shield_count <= 0) {
    showToast('🛡️ 保護盾用晒喇～ 可到商店補購或每週打卡滿 5 日免費送 1 張！');
    return false;
  }
  state.user_game_state.shield_count -= 1;
  state.today.used_shield = true;
  recordBehavior('shield_used', state.today.date, '開啟星星保護盾', 0, `剩餘 ${state.user_game_state.shield_count} 張`);
  saveToStorage();
  notify();
  syncDailyLogSilent();
  syncGameStateSilent();
  showToast('🛡️ 星星保護盾已啟動！今日免罪享受聚餐，零內疚感～');
  return true;
}

export function buyShieldRefill() {
  ensureDateRollover();
  const current = state.user_game_state.shield_count || 0;
  if (current >= MAX_SHIELDS) {
    showToast(`🛡️ 星星保護盾已達上限（最多 ${MAX_SHIELDS} 張）！`);
    return { ok: false, maxReached: true };
  }
  if (state.user_game_state.star_coins < SHIELD_REFILL_COST) {
    showToast(`星星幣唔夠呀（補購保護盾需要 ${SHIELD_REFILL_COST} ⭐）`);
    return { ok: false, insufficient: true };
  }
  state.user_game_state.star_coins -= SHIELD_REFILL_COST;
  state.user_game_state.shield_count = current + 1;
  recordBehavior(
    'shop_buy_shield',
    'shield_refill',
    '補購星星保護盾',
    -SHIELD_REFILL_COST,
    `保護盾 +1（現有 ${state.user_game_state.shield_count}/${MAX_SHIELDS}）`
  );
  saveToStorage();
  notify();
  syncGameStateSilent();
  showToast(`🛡️ 成功補購 1 張星星保護盾！（現有 ${state.user_game_state.shield_count}/${MAX_SHIELDS}）`);
  return { ok: true, shield_count: state.user_game_state.shield_count };
}

// =========================================================
// Petting Interaction (Tap + Rub 0 -> 5s)
// =========================================================
let pettingResetTimer = null;
let petPointerHeld = false;

function schedulePetReset() {
  if (pettingResetTimer) clearTimeout(pettingResetTimer);
  pettingResetTimer = setTimeout(() => {
    if (petPointerHeld) return;
    state.ui.isPetting = false;
    state.ui.petDialogueOverride = '';
    notify();
  }, 1150);
}

export function releasePetHold() {
  petPointerHeld = false;
  schedulePetReset();
}

export function recordPetInteraction(deltaSeconds = 0.45, { keepHeld = false } = {}) {
  ensureDateRollover();
  if (keepHeld) {
    petPointerHeld = true;
  }
  const kirbyState = resolveKirbyState(state);
  const prevSec = state.today.pet_seconds || 0;
  const nextSec = Math.min(REWARDS.petTargetSeconds, Number((prevSec + deltaSeconds).toFixed(2)));
  state.today.pet_seconds = nextSec;
  state.ui.isPetting = true;

  if (kirbyState.key === 'bloated') {
    const funnyLines = [
      '哎呀唔好篤我個圓滾滾肚腩啦～好飽好軟淋淋呀！',
      '咕嚕… 摸肚仔幫緊我消化呀，多謝主人～💗',
      '肚皮彈下彈下好似麻糬咁～食太飽先咁可愛啫！'
    ];
    state.ui.petDialogueOverride = funnyLines[Math.floor(Math.random() * funnyLines.length)];
  } else {
    state.ui.petDialogueOverride = '';
  }

  let justUnlockedReward = false;
  if (
    nextSec >= REWARDS.petTargetSeconds &&
    !state.today.rewards_claimed.pet_5s &&
    state.user_game_state.last_pet_reward_date !== state.today.date
  ) {
    state.today.rewards_claimed.pet_5s = true;
    state.user_game_state.last_pet_reward_date = state.today.date;
    awardCoinsAndExp(REWARDS.dailyPetCoins, 20, '💗 摸摸卡比滿 5 秒');
    recordBehavior('pet_reward', state.today.date, '摸摸卡比滿 5 秒', REWARDS.dailyPetCoins, '每日互動解壓獎賞');
    justUnlockedReward = true;
    syncGameStateSilent();
  }

  if (pettingResetTimer) {
    clearTimeout(pettingResetTimer);
    pettingResetTimer = null;
  }
  if (!petPointerHeld) {
    schedulePetReset();
  }

  saveToStorage();
  notify();
  return { petSeconds: nextSec, justUnlockedReward, kirbyState };
}

// =========================================================
// Restaurants: Favorites & Blacklist
// =========================================================
export function toggleFavoriteRestaurant(id) {
  const rest = getAllRestaurants().find((r) => r.id === id);
  const restName = rest ? rest.name : id;
  const idx = state.favorite_ids.indexOf(id);
  const nowFav = idx === -1;
  if (nowFav) {
    state.favorite_ids.push(id);
    showToast('⭐ 已加入收藏愛店！');
  } else {
    state.favorite_ids.splice(idx, 1);
    showToast('已取消收藏');
  }
  recordBehavior(
    nowFav ? 'favorite_add' : 'favorite_remove',
    id,
    restName,
    0,
    nowFav ? '收藏愛店' : '取消收藏',
    { skipCloudLog: Boolean(state.settings.gas_url) }
  );
  saveToStorage();
  notify();
  if (state.settings.gas_url) {
    postToggleFavorite(state.settings.gas_url, id, nowFav, restName, state.settings.active_env).catch(() => {
      enqueuePendingSync('toggle_favorite', { id, is_favorite: nowFav, name: restName });
    });
  }
}

export function toggleBlacklistRestaurant(id) {
  const rest = getAllRestaurants().find((r) => r.id === id);
  const restName = rest ? rest.name : id;
  const idx = state.blacklisted_ids.indexOf(id);
  const nowBlacklisted = idx === -1;
  if (nowBlacklisted) {
    state.blacklisted_ids.push(id);
    showToast('🚫 已加入避雷名單，抽餐唔會再抽中佢');
  } else {
    state.blacklisted_ids.splice(idx, 1);
    showToast('✅ 已從避雷名單移除');
  }
  recordBehavior(
    nowBlacklisted ? 'blacklist_add' : 'blacklist_remove',
    id,
    restName,
    0,
    nowBlacklisted ? '加入避雷名單' : '移出避雷名單',
    { skipCloudLog: Boolean(state.settings.gas_url) }
  );
  saveToStorage();
  notify();
  if (state.settings.gas_url) {
    postToggleBlacklist(state.settings.gas_url, id, nowBlacklisted, restName, state.settings.active_env).catch(() => {
      enqueuePendingSync('toggle_blacklist', { id, is_blacklisted: nowBlacklisted, name: restName });
    });
  }
}

// =========================================================
// Phase 2.5: AI Restaurant Lookup & Custom Restaurant Addition
// =========================================================
export function searchExistingRestaurants(query) {
  const raw = String(query || '').trim();
  const normQuery = normalizeRestaurantName(raw);
  const lowerQuery = raw.toLowerCase();
  if (!raw) {
    return { exactMatch: null, matches: [] };
  }
  const all = getAllRestaurants();
  let exactMatch = null;
  const matches = [];
  all.forEach((r) => {
    if (!r) return;
    const rNorm = normalizeRestaurantName(r.name);
    if (!exactMatch && normQuery && rNorm === normQuery) {
      exactMatch = r;
    }
    const hay = `${r.name || ''} ${r.recommended_dish || ''} ${r.cuisine_type || ''} ${r.address || ''}`.toLowerCase();
    const normHay = normalizeRestaurantName(`${r.name || ''} ${r.recommended_dish || ''}`);
    if (hay.includes(lowerQuery) || (normQuery && normHay.includes(normQuery))) {
      matches.push(r);
    }
  });
  if (exactMatch && !matches.some((m) => m.id === exactMatch.id)) {
    matches.unshift(exactMatch);
  }
  return { exactMatch, matches };
}

export function generateLocalFallbackRestaurantDraft(restaurantName, hint = '', workMode = 'office') {
  const mode = workMode === 'wfh' ? 'wfh' : 'office';
  const cleanName = String(restaurantName || '').trim() || (mode === 'wfh' ? '屋企健康快煮餐' : '銅鑼灣精選餐廳');
  const cleanHint = String(hint || '').trim();
  const areaZone = mode === 'wfh' ? 'WFH' : '銅鑼灣';
  const cuisineType = mode === 'wfh' ? '屋企快煮' : '快手輕食';
  const abilityKey = mode === 'wfh' ? 'homecook' : 'quick';
  const recommendedDish = cleanHint
    ? `${cleanHint}（走醬汁／少油少飯・配高蛋白及蔬菜）`
    : (mode === 'wfh' ? '少油煎雞胸／海鮮配時蔬半碗飯' : '高蛋白主菜（走皮走汁）＋ 大份蔬菜＋半份飯');

  return {
    id: `${mode === 'wfh' ? 'wfh_ai_' : 'cwb_ai_'}${Date.now()}`,
    name: cleanName,
    work_mode: mode,
    meal_type: 'lunch',
    cuisine_type: cuisineType,
    area_zone: areaZone,
    address: mode === 'wfh' ? '在家快煮（15 分鐘內完成）' : (cleanHint ? `銅鑼灣（${cleanHint}）` : '銅鑼灣區'),
    map_url: buildSafeGoogleMapsUrl(cleanName, areaZone, mode),
    recommended_dish: recommendedDish,
    est_kcal: 500,
    est_protein_g: 32,
    diet_score: 4,
    order_tip: mode === 'wfh'
      ? '少油快煮｜優先食菜同蛋白質｜澱粉減半'
      : '醬汁另上或走汁｜去皮走肥｜多菜少飯配無糖茶',
    ability_key: abilityKey,
    is_blacklisted: false,
    updated_at: getTodayDateStr()
  };
}

export async function lookupRestaurantWithAi({
  restaurant_name,
  hint = '',
  work_mode = 'office',
  area_hint = '銅鑼灣'
} = {}) {
  const cleanName = String(restaurant_name || '').trim();
  const cleanHint = String(hint || '').trim();
  const mode = work_mode === 'wfh' ? 'wfh' : 'office';

  if (!cleanName) {
    return { ok: false, error: '請先輸入餐廳名稱' };
  }

  const { exactMatch, matches } = searchExistingRestaurants(cleanName);
  if (exactMatch) {
    return {
      ok: true,
      status: 'found_in_db',
      found_in_db: true,
      existing: exactMatch,
      matches
    };
  }

  if (!state || !state.settings || !state.settings.gas_url) {
    return {
      ok: true,
      status: 'offline_draft',
      found_in_db: false,
      offline: true,
      restaurant: generateLocalFallbackRestaurantDraft(cleanName, cleanHint, mode),
      alt_dishes: [],
      confidence: 'low',
      analysis_note: '目前為純本機離線模式，已為你準備可編輯範本，你可以手動調整菜式同熱量再加入清單！'
    };
  }

  try {
    const res = await postAiLookupRestaurant(
      state.settings.gas_url,
      {
        restaurant_name: cleanName,
        hint: cleanHint,
        work_mode: mode,
        area_hint: String(area_hint || '銅鑼灣').trim()
      },
      state.settings.active_env
    );

    if (res && res.status === 'found_in_db' && res.existing) {
      const hydrated = normalizeRestaurantRecord(res.existing) || res.existing;
      if (hydrated && hydrated.id && !getAllRestaurants().some((r) => String(r.id) === String(hydrated.id))) {
        if (!Array.isArray(state.custom_restaurants)) state.custom_restaurants = [];
        state.custom_restaurants.unshift(hydrated);
        saveToStorage();
        notify();
      }
      return {
        ok: true,
        status: 'found_in_db',
        found_in_db: true,
        existing: hydrated
      };
    }

    if (res && res.status === 'api_key_missing') {
      state.settings.gemini_configured = false;
      saveToStorage();
      notify();
      return {
        ok: true,
        status: 'api_key_missing',
        found_in_db: false,
        message: res.message || '',
        restaurant: generateLocalFallbackRestaurantDraft(cleanName, cleanHint, mode),
        alt_dishes: [],
        confidence: 'low',
        analysis_note: '後端尚未設定 Gemini API Key，已先準備可編輯草稿；設定 Key 後可自動分析菜單。'
      };
    }

    if (res && res.restaurant) {
      const normalized = normalizeRestaurantRecord(res.restaurant) || generateLocalFallbackRestaurantDraft(cleanName, cleanHint, mode);
      state.settings.gemini_configured = true;
      if (res.model) {
        state.settings.gemini_model = String(res.model);
      }
      state.settings.sync_status = 'online';
      saveToStorage();
      notify();
      return {
        ok: true,
        status: 'analyzed',
        found_in_db: false,
        grounding_used: Boolean(res.grounding_used),
        model: res.model || '',
        restaurant: normalized,
        alt_dishes: Array.isArray(res.alt_dishes) ? res.alt_dishes : [],
        confidence: res.confidence || 'medium',
        analysis_note: String(res.analysis_note || '')
      };
    }

    return {
      ok: false,
      error: (res && (res.error || res.message)) || 'AI 查詢失敗',
      fallbackDraft: generateLocalFallbackRestaurantDraft(cleanName, cleanHint, mode)
    };
  } catch (err) {
    return {
      ok: false,
      error: (err && err.message) || 'AI 查詢失敗',
      fallbackDraft: generateLocalFallbackRestaurantDraft(cleanName, cleanHint, mode)
    };
  }
}

const PHOTO_ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PHOTO_ALLOWED_CUISINES = new Set([
  '日式',
  '沙律/Poke',
  '茶記/燒味',
  '越式',
  '快手輕食',
  '屋企快煮',
  '外食自拍'
]);

function clampZeroSafeNumber(val, min, max, fallback) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return fallback;
  }
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function buildOfflineFallbackPhotoEstimate(cleanNote = '', mode = 'office') {
  return {
    meal_name: cleanNote || '自拍餐點紀錄',
    cuisine: mode === 'wfh' ? '屋企快煮' : '外食自拍',
    confidence: 'low',
    est_kcal: 520,
    est_protein_g: 30,
    est_carbs_g: 52,
    est_fat_g: 16,
    diet_score: 4,
    is_heavy: false,
    portion_note: '離線預估參考值，請按實際份量微調後一鍵記低今餐',
    kirby_tip: '食外賣記得少醬多菜配無糖飲品，食完飲啖暖水消下滯～',
    items_breakdown: []
  };
}

function sanitizeClientPhotoEstimate(raw, cleanNote = '', mode = 'office') {
  const src = raw && typeof raw === 'object' ? raw : {};
  const est_kcal = clampZeroSafeNumber(src.est_kcal, 50, 2500, 520);
  const est_protein_g = clampZeroSafeNumber(src.est_protein_g, 0, 180, 30);
  const est_carbs_g = clampZeroSafeNumber(src.est_carbs_g, 0, 300, 52);
  const est_fat_g = clampZeroSafeNumber(src.est_fat_g, 0, 150, 16);
  const diet_score = clampZeroSafeNumber(src.diet_score, 1, 5, 4);
  const is_heavy = src.is_heavy !== undefined ? Boolean(src.is_heavy) : est_kcal > 650;

  const rawConf = String(src.confidence || 'medium').trim().toLowerCase();
  const confidence = rawConf === 'high' || rawConf === 'medium' || rawConf === 'low' ? rawConf : 'medium';

  const rawCuisine = String(src.cuisine || '').trim();
  const cuisine = PHOTO_ALLOWED_CUISINES.has(rawCuisine)
    ? rawCuisine
    : (mode === 'wfh' ? '屋企快煮' : '外食自拍');

  const meal_name = String(src.meal_name || cleanNote || '自拍餐點紀錄').trim().slice(0, 80) || '自拍餐點紀錄';
  const portion_note = String(src.portion_note || '').trim().slice(0, 180) ||
    'AI 已依相片估算份量，請按實際食量微調後一鍵記低今餐';
  const kirby_tip = String(src.kirby_tip || '').trim().slice(0, 200) ||
    '食外賣記得少醬多菜配無糖飲品，食完飲啖暖水消下滯～';

  const rawItems = Array.isArray(src.items_breakdown) ? src.items_breakdown : [];
  const items_breakdown = [];
  for (let i = 0; i < rawItems.length && items_breakdown.length < 6; i += 1) {
    const it = rawItems[i];
    if (!it || typeof it !== 'object') continue;
    const itemName = String(it.name || '').trim().slice(0, 60);
    if (!itemName) continue;
    items_breakdown.push({
      name: itemName,
      est_grams: clampZeroSafeNumber(it.est_grams, 0, 2000, 0),
      est_kcal: clampZeroSafeNumber(it.est_kcal, 0, 2500, 0),
      est_protein_g: clampZeroSafeNumber(it.est_protein_g, 0, 180, 0)
    });
  }

  return {
    meal_name,
    cuisine,
    confidence,
    est_kcal,
    est_protein_g,
    est_carbs_g,
    est_fat_g,
    diet_score,
    is_heavy,
    portion_note,
    kirby_tip,
    items_breakdown
  };
}

export async function estimateMealPhotoWithAi({
  image_base64,
  mime_type = 'image/jpeg',
  note = '',
  work_mode = 'office'
} = {}) {
  const cleanMime = String(mime_type || '').trim().toLowerCase();
  if (!PHOTO_ALLOWED_MIME_TYPES.has(cleanMime)) {
    return {
      ok: false,
      error_code: 'invalid_mime_type',
      error: '不支援的相片格式，請選擇 JPG、PNG 或 WebP 圖片。'
    };
  }

  const cleanBase64 = String(image_base64 || '')
    .replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '')
    .replace(/\s+/g, '');

  if (!cleanBase64) {
    return {
      ok: false,
      error_code: 'missing_image',
      error: '請先選擇或拍攝食物相片。'
    };
  }

  const cleanNote = String(note || '').trim().slice(0, 160);
  const mode = work_mode === 'wfh' ? 'wfh' : 'office';

  if (!state || !state.settings || !state.settings.gas_url) {
    return {
      ok: true,
      mode: 'offline_fallback',
      fallback_used: false,
      error_code: 'NO_GAS_URL',
      notice: '目前為純本機離線模式（未設定 GAS 網址），已提供可微調模板，請按實際份量修改後一鍵記低今餐。',
      estimate: buildOfflineFallbackPhotoEstimate(cleanNote, mode)
    };
  }

  try {
    const res = await postAiEstimateMealPhoto(
      state.settings.gas_url,
      {
        image_base64: cleanBase64,
        mime_type: cleanMime,
        note: cleanNote,
        work_mode: mode
      },
      state.settings.active_env
    );

    if (res && res.offline) {
      return {
        ok: true,
        mode: 'offline_fallback',
        fallback_used: false,
        error_code: 'OFFLINE',
        notice: '目前為本機離線狀態，已提供可微調模板，請按實際份量微調後一鍵記低今餐。',
        estimate: buildOfflineFallbackPhotoEstimate(cleanNote, mode)
      };
    }

    if (res && res.error_code === 'missing_api_key') {
      state.settings.gemini_configured = false;
      saveToStorage();
      notify();
      return {
        ok: true,
        mode: 'offline_fallback',
        fallback_used: false,
        error_code: 'missing_api_key',
        notice: '後端尚未設定 GEMINI_API_KEY（請於 Google Sheet 選單設定），已先提供可微調模板。',
        estimate: buildOfflineFallbackPhotoEstimate(cleanNote, mode)
      };
    }

    if (res && res.ok && res.estimate) {
      const resolvedModel = String(res.model_used || res.model || '');
      state.settings.gemini_configured = true;
      if (resolvedModel) {
        state.settings.gemini_model = resolvedModel;
      }
      state.settings.sync_status = 'online';
      saveToStorage();
      notify();
      const sanitizedEstimate = sanitizeClientPhotoEstimate(
        {
          ...res.estimate,
          confidence: res.estimate.confidence || res.confidence
        },
        cleanNote,
        mode
      );
      return {
        ok: true,
        mode: 'ai',
        model_used: resolvedModel,
        fallback_used: Boolean(res.fallback_used),
        confidence: sanitizedEstimate.confidence,
        estimate: sanitizedEstimate
      };
    }

    const errCode = String((res && (res.error_code || res.code)) || 'UPSTREAM_ERROR');
    const reason = (res && (res.error || res.message)) || 'AI 睇圖回應異常';
    return {
      ok: true,
      mode: 'offline_fallback',
      fallback_used: Boolean(res && res.fallback_used),
      error_code: errCode,
      notice: `暫時未能完成 AI 睇圖（${reason}），已提供可微調模板供手動調整。`,
      estimate: buildOfflineFallbackPhotoEstimate(cleanNote, mode)
    };
  } catch (err) {
    const errMsg = String((err && err.message) || '連線失敗');
    const errCode = String(
      (err && err.error_code) ||
        (/AbortError|timeout/i.test(`${err && err.name ? err.name : ''} ${errMsg}`) ? 'TIMEOUT' : 'NETWORK_ERROR')
    );
    let notice = '';

    if (errCode === 'missing_api_key' || /missing_api_key|GEMINI_API_KEY/i.test(errMsg)) {
      state.settings.gemini_configured = false;
      saveToStorage();
      notify();
      notice = '後端尚未設定 GEMINI_API_KEY（請於 Google Sheet 選單設定），已提供可微調模板。';
    } else if (errCode === 'UPSTREAM_BUSY') {
      notice = 'Gemini 伺服器目前比較忙碌（已自動重試並嘗試備援模型），請稍候再按重新辨識，或先手動微調記餐。';
    } else if (errCode === 'RATE_LIMITED') {
      notice = 'Gemini 免費額度暫時達上限（429），請稍候約 1 分鐘再按重新辨識，或先手動微調記餐。';
    } else if (errCode === 'AUTH_ERROR') {
      notice = 'Gemini API Key 無效或未授權，請於 Google Sheet 檢查設定，或先手動微調記餐。';
    } else if (/Unknown action|Unsupported POST action/i.test(errMsg)) {
      notice = '偵測到舊版 GAS 後端，需將 GAS 升級至 v2.3.0 以啟用真 AI 睇圖，現已提供可微調模板。';
    } else {
      notice = `目前處於離線或未能連線至 Gemini Vision（${errMsg}），已提供可微調模板。`;
    }

    return {
      ok: true,
      mode: 'offline_fallback',
      fallback_used: false,
      error_code: errCode,
      notice,
      estimate: buildOfflineFallbackPhotoEstimate(cleanNote, mode)
    };
  }
}

export async function addRestaurantToDatabase(input) {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: '請填寫餐廳資料' };
  }
  const cleanName = String(input.name || '').trim();
  const cleanDish = String(input.recommended_dish || '').trim();
  if (!cleanName || !cleanDish) {
    return { ok: false, error: '請填寫餐廳名稱及推薦減脂菜式' };
  }

  const { exactMatch } = searchExistingRestaurants(cleanName);
  if (exactMatch) {
    return {
      ok: false,
      duplicate: true,
      existing: exactMatch,
      error: '呢間餐廳已經喺資料庫入面啦！'
    };
  }

  const record = normalizeRestaurantRecord(
    {
      ...input,
      name: cleanName,
      recommended_dish: cleanDish,
      is_blacklisted: false,
      updated_at: getTodayDateStr()
    },
    { forceNewId: true }
  );
  if (!record) {
    return { ok: false, error: '餐廳資料格式無效' };
  }
  record.is_blacklisted = false;
  record.updated_at = getTodayDateStr();
  record.map_url = record.work_mode === 'wfh'
    ? ''
    : buildSafeGoogleMapsUrl(record.name, record.area_zone, record.work_mode);

  if (!Array.isArray(state.custom_restaurants)) {
    state.custom_restaurants = [];
  }
  state.custom_restaurants.unshift(record);

  const hasGas = Boolean(state.settings && state.settings.gas_url);
  recordBehavior(
    'restaurant_added',
    record.id,
    record.name,
    0,
    `${record.recommended_dish} · ${record.est_kcal} kcal · ${record.est_protein_g}g 蛋白`,
    { skipCloudLog: hasGas }
  );

  saveToStorage();
  notify();

  let cloudSynced = false;
  let finalRecord = record;

  if (hasGas) {
    try {
      const res = await postAddRestaurant(state.settings.gas_url, record, state.settings.active_env);
      cloudSynced = true;
      if (res && res.restaurant && typeof res.restaurant === 'object') {
        const canonical = normalizeRestaurantRecord(res.restaurant);
        if (canonical) {
          const idx = state.custom_restaurants.findIndex((item) => item && item.id === record.id);
          if (idx >= 0) {
            state.custom_restaurants[idx] = canonical;
          }
          finalRecord = canonical;
        }
      }
      state.settings.sync_status = 'online';
      saveToStorage();
      notify();
    } catch {
      enqueuePendingSync('add_restaurant', { restaurant: record });
    }
  }

  return { ok: true, restaurant: finalRecord, cloudSynced };
}

// =========================================================
// Shop, Skins, Themes, Decor, Gacha & Boyfriend Coupons
// =========================================================
export function isUnlocked(token) {
  return state.user_game_state.unlocked_items.includes(token);
}

export function buyOrEquipSkin(skinId) {
  const skin = SHOP_SKINS.find((s) => s.id === skinId);
  if (!skin) return { ok: false };
  const token = `skin:${skinId}`;

  if (!isUnlocked(token)) {
    if (state.user_game_state.star_coins < skin.cost) {
      showToast(`星星幣唔夠呀（需要 ${skin.cost} ⭐）`);
      return { ok: false };
    }
    state.user_game_state.star_coins -= skin.cost;
    state.user_game_state.unlocked_items.push(token);
    recordBehavior('shop_buy_skin', skinId, skin.name_zh, -skin.cost, '解鎖新造型');
    showToast(`🎀 解鎖並換上「${skin.name_zh}」！`);
  } else {
    recordBehavior('equip_skin', skinId, skin.name_zh, 0, '換上造型');
    showToast(`👗 已換上「${skin.name_zh}」！`);
  }

  state.user_game_state.equipped_skin = skinId;
  saveToStorage();
  notify();
  syncGameStateSilent();
  return { ok: true };
}

export function buyOrEquipTheme(themeId) {
  const theme = SHOP_THEMES.find((t) => t.id === themeId);
  if (!theme) return { ok: false };
  const token = `theme:${themeId}`;

  if (!isUnlocked(token)) {
    if (state.user_game_state.star_coins < theme.cost) {
      showToast(`星星幣唔夠呀（需要 ${theme.cost} ⭐）`);
      return { ok: false };
    }
    state.user_game_state.star_coins -= theme.cost;
    state.user_game_state.unlocked_items.push(token);
    recordBehavior('shop_buy_theme', themeId, theme.name_zh, -theme.cost, '解鎖小屋主題');
    showToast(`🌌 解鎖並套用「${theme.name_zh}」！`);
  } else {
    recordBehavior('equip_theme', themeId, theme.name_zh, 0, '切換小屋背景');
    showToast(`🏡 小屋背景切換為「${theme.name_zh}」！`);
  }

  state.user_game_state.equipped_theme = themeId;
  saveToStorage();
  notify();
  syncGameStateSilent();
  return { ok: true };
}

export function buyOrToggleDecor(decorId) {
  const decor = DECOR_ITEMS.find((d) => d.id === decorId);
  if (!decor) return { ok: false };
  const token = `decor:${decorId}`;

  if (!isUnlocked(token)) {
    if (decor.arcadeExclusive) {
      showToast(`🏆 全通關傳送之星 ${getOfficialArcadeIds().length} 大關卡即可免費解鎖！`);
      return { ok: false };
    }
    if (state.user_game_state.star_coins < decor.cost) {
      showToast(`星星幣唔夠呀（需要 ${decor.cost} ⭐）`);
      return { ok: false };
    }
    state.user_game_state.star_coins -= decor.cost;
    state.user_game_state.unlocked_items.push(token);
    recordBehavior('shop_buy_decor', decorId, decor.name_zh, -decor.cost, '解鎖小屋擺設');
    showToast(`🪑 解鎖小屋擺設「${decor.name_zh}」！`);
  }

  const equipped = [...(state.user_game_state.equipped_decor || [])];
  const idx = equipped.indexOf(decorId);
  if (idx >= 0) {
    equipped.splice(idx, 1);
  } else {
    if (equipped.length >= 2) {
      equipped.shift();
    }
    equipped.push(decorId);
  }
  state.user_game_state.equipped_decor = equipped;
  saveToStorage();
  notify();
  syncGameStateSilent();
  return { ok: true };
}

export function getGachaCatalog() {
  const stickers = (manifestData && Array.isArray(manifestData.gacha_stickers) ? manifestData.gacha_stickers : []).map((st) => ({
    token: `sticker:${st.id}`,
    kind: 'sticker',
    id: st.id,
    name_zh: st.name_zh,
    path: st.path,
    pixelated: Boolean(st.pixelated),
    rarity: '動態貼圖'
  }));
  const decors = DECOR_ITEMS.filter((d) => !d.arcadeExclusive).map((d) => ({
    token: `decor:${d.id}`,
    kind: 'decor',
    id: d.id,
    name_zh: d.name_zh,
    path: d.path || '',
    icon: d.icon || '',
    pixelated: Boolean(d.pixelated),
    rarity: '小屋擺設'
  }));
  const quotes = GACHA_BONUS_QUOTES.map((q) => ({
    token: `quote:${q.id}`,
    kind: 'quote',
    id: q.id,
    name_zh: q.name_zh,
    quote: q.quote,
    rarity: q.rarity
  }));
  return [...stickers, ...decors, ...quotes];
}

export function pullGacha() {
  const catalog = getGachaCatalog();
  const unowned = catalog.filter((item) => !isUnlocked(item.token));

  if (state.user_game_state.star_coins < GACHA_COST) {
    showToast(`星星幣唔夠呀（每抽 ${GACHA_COST} ⭐）`);
    return { ok: false, insufficient: true };
  }

  // All collectibles unlocked -> 「✨ 幸運星塵盲盒」 with 30-70⭐ cashback!
  if (unowned.length === 0) {
    state.user_game_state.star_coins -= GACHA_COST;
    const cashback = 30 + Math.floor(Math.random() * 41); // 30..70 inclusive
    state.user_game_state.star_coins += cashback;
    awardCoinsAndExp(0, 20);
    const quote = STARDUST_BLIND_BOX_QUOTES[Math.floor(Math.random() * STARDUST_BLIND_BOX_QUOTES.length)];
    const netDelta = cashback - GACHA_COST;
    recordBehavior(
      'gacha_stardust',
      'stardust_blindbox',
      '✨ 幸運星塵盲盒',
      netDelta,
      `投入 ${GACHA_COST}⭐ · 星塵回贈 +${cashback}⭐`
    );
    saveToStorage();
    notify();
    syncGameStateSilent();
    showToast(`✨ 幸運星塵盲盒送你 +${cashback} ⭐ 回贈！`);
    return {
      ok: true,
      isStardust: true,
      cashback,
      item: {
        kind: 'stardust',
        id: 'stardust_blindbox',
        name_zh: '✨ 幸運星塵盲盒',
        rarity: `星塵祝福 · 回贈 +${cashback} ⭐`,
        quote,
        icon: '✨',
        cashback
      },
      remainingCount: 0
    };
  }

  state.user_game_state.star_coins -= GACHA_COST;
  const picked = unowned[Math.floor(Math.random() * unowned.length)];
  state.user_game_state.unlocked_items.push(picked.token);

  if (picked.kind === 'decor' && state.user_game_state.equipped_decor.length < 2) {
    state.user_game_state.equipped_decor.push(picked.id);
  }
  awardCoinsAndExp(0, 25);
  recordBehavior('gacha_pull', picked.id, picked.name_zh, -GACHA_COST, picked.rarity);

  saveToStorage();
  notify();
  syncGameStateSilent();
  return { ok: true, item: picked, remainingCount: unowned.length - 1 };
}

export function buyBoyfriendCoupon(couponId) {
  const tpl = BOYFRIEND_COUPONS.find((c) => c.id === couponId);
  if (!tpl) return { ok: false };
  if (state.user_game_state.star_coins < tpl.cost) {
    showToast(`星星幣唔夠呀（需要 ${tpl.cost} ⭐）`);
    return { ok: false };
  }
  state.user_game_state.star_coins -= tpl.cost;
  const redeemedAtIso = new Date().toISOString();
  const record = {
    uid: `cpn_${Date.now()}`,
    id: tpl.id,
    coupon_id: tpl.id,
    name_zh: tpl.name_zh,
    title: tpl.name_zh,
    cost: tpl.cost,
    purchased_at: getTodayDateStr(),
    redeemed_at: redeemedAtIso,
    used: false,
    used_at: '',
    whatsappText: tpl.whatsappText
  };
  state.user_game_state.coupons_log.unshift(record);
  recordBehavior('coupon_buy', tpl.id, tpl.name_zh, -tpl.cost, '兌換男朋友現實券');
  saveToStorage();
  notify();
  if (state.settings.gas_url) {
    const couponPayload = {
      id: record.uid,
      coupon_id: record.coupon_id,
      title: record.title,
      cost: record.cost,
      redeemed_at: record.redeemed_at,
      used: false,
      whatsappText: record.whatsappText
    };
    postRedeemCoupon(state.settings.gas_url, couponPayload, state.settings.active_env).catch(() => {
      enqueuePendingSync('redeem_coupon', couponPayload);
    });
  }
  showToast(`🎟️ 成功兌換「${tpl.name_zh}」！`);
  return { ok: true, record };
}

export function redeemCouponRecord(uid) {
  const record = state.user_game_state.coupons_log.find((c) => c.uid === uid || c.id === uid);
  if (!record) return null;
  if (!record.used) {
    record.used = true;
    record.used_at = new Date().toISOString();
    recordBehavior('coupon_use', record.id, record.name_zh, 0, '核銷男朋友兌換券');
    saveToStorage();
    notify();
    syncGameStateSilent();
  }
  return record;
}

// =========================================================
// Waist Logs & -6cm Expedition Milestones
// =========================================================
export function getLatestWaistProgress() {
  const sorted = [...(state.waist_logs || [])].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1] || {
    date: getTodayDateStr(),
    upper_waist_cm: WAIST_TARGETS.baselineUpperCm,
    lower_waist_cm: WAIST_TARGETS.baselineLowerCm
  };
  const upperDrop = Math.max(0, WAIST_TARGETS.baselineUpperCm - Number(latest.upper_waist_cm));
  const lowerDrop = Math.max(0, WAIST_TARGETS.baselineLowerCm - Number(latest.lower_waist_cm));
  const avgDrop = Number(((upperDrop + lowerDrop) / 2).toFixed(2));
  const starsLit = Math.min(6, Math.max(0, Math.floor(avgDrop + 0.0001)));
  return { sorted, latest, upperDrop, lowerDrop, avgDrop, starsLit };
}

export function addWaistLog({ date, upper_waist_cm, lower_waist_cm, is_swelling_day, notes }) {
  const upper = Number(upper_waist_cm);
  const lower = Number(lower_waist_cm);
  if (!date || Number.isNaN(upper) || Number.isNaN(lower)) {
    return { ok: false, error: '請輸入有效日期及腰圍數字' };
  }

  const entry = {
    date,
    upper_waist_cm: Number(upper.toFixed(1)),
    lower_waist_cm: Number(lower.toFixed(1)),
    is_swelling_day: Boolean(is_swelling_day),
    notes: String(notes || '').trim()
  };

  const existingIdx = state.waist_logs.findIndex((w) => w.date === date);
  if (existingIdx >= 0) {
    state.waist_logs[existingIdx] = entry;
  } else {
    state.waist_logs.push(entry);
  }
  state.waist_logs.sort((a, b) => a.date.localeCompare(b.date));

  let coinsEarned = 0;
  const gapDays = daysBetween(state.last_waist_reward_date, date);
  if (gapDays >= REWARDS.biweeklyIntervalDays || !state.last_waist_reward_date) {
    state.last_waist_reward_date = date;
    coinsEarned += REWARDS.biweeklyWaistCoins;
    awardCoinsAndExp(REWARDS.biweeklyWaistCoins, 45);
  }

  const avg = (entry.upper_waist_cm + entry.lower_waist_cm) / 2;
  const prevBest = state.best_avg_waist_cm || ((WAIST_TARGETS.baselineUpperCm + WAIST_TARGETS.baselineLowerCm) / 2);
  if (avg < prevBest) {
    const dropCm = prevBest - avg;
    const steps = Math.floor((dropCm + 1e-6) / REWARDS.waistRecordStepCm);
    if (steps >= 1) {
      const bonus = steps * REWARDS.waistRecordStepCoins;
      state.best_avg_waist_cm = prevBest - steps * REWARDS.waistRecordStepCm;
      coinsEarned += bonus;
      awardCoinsAndExp(bonus, steps * 60);
    }
  }

  const { avgDrop } = getLatestWaistProgress();
  MILESTONE_COUPONS.forEach((m) => {
    const token = `milestone:${m.id}`;
    if (avgDrop >= m.cmTarget && !isUnlocked(token)) {
      state.user_game_state.unlocked_items.push(token);
      state.user_game_state.coupons_log.unshift({
        uid: `cpn_${m.id}_${Date.now()}`,
        id: m.id,
        name_zh: m.name_zh,
        cost: 0,
        purchased_at: date,
        used: false,
        used_at: '',
        whatsappText: m.whatsappText
      });
      showToast(`🪐 點亮第 ${m.cmTarget} 粒星！免費解鎖「${m.name_zh}」！`);
    }
  });

  if (coinsEarned > 0) {
    showToast(`📏 已紀錄腰圍！（共獲 +${coinsEarned} ⭐ 星星幣）`);
  } else {
    showToast('📏 已更新雙週腰圍紀錄！');
  }

  recordBehavior(
    'waist_logged',
    date,
    `腰圍 ${entry.upper_waist_cm}/${entry.lower_waist_cm} cm`,
    coinsEarned,
    entry.is_swelling_day ? '易水腫日' : (entry.notes || '雙週紀錄')
  );

  saveToStorage();
  notify();
  if (state.settings.gas_url) {
    postAddWaistLog(state.settings.gas_url, entry, state.settings.active_env).catch(() => {
      enqueuePendingSync('add_waist_log', entry);
    });
    syncGameStateSilent();
  }
  return { ok: true, entry, coinsEarned };
}

// =========================================================
// Postman Waddle Dee Cheer Messages
// =========================================================
export function getEligibleCheerMessages(now = new Date()) {
  const todayStr = getTodayDateStr(now);
  const kirbyState = resolveKirbyState(state, now);

  const pastDates = Object.keys(state.daily_history || {}).sort();
  const lastActiveDate = pastDates.length ? pastDates[pastDates.length - 1] : todayStr;
  const missedDays = daysBetween(lastActiveDate, todayStr);

  return (state.cheer_messages || []).filter((msg) => {
    if (msg.is_read) return false;
    if (msg.trigger_type === 'instant') return true;
    if (msg.trigger_type === 'date') return !msg.trigger_value || msg.trigger_value <= todayStr;
    if (msg.trigger_type === 'event') {
      if (msg.trigger_value === 'bloated') return kirbyState.key === 'bloated';
      if (msg.trigger_value === 'swelling') return Boolean(state.today.is_swelling_day);
      if (msg.trigger_value === 'missed_3_days') return missedDays >= 3;
      return true;
    }
    return true;
  });
}

export function claimCheerMessage(msgId) {
  const msg = (state.cheer_messages || []).find((m) => m.msg_id === msgId);
  if (!msg) return null;
  if (!msg.is_read) {
    msg.is_read = true;
    msg.read_at = new Date().toISOString();
    const coins = Number(msg.bonus_coins || 0);
    if (coins > 0) {
      awardCoinsAndExp(coins, 30, '💌 收到男朋友應援利是');
    } else {
      showToast('💌 信件已收藏到「回憶信箱」');
    }
    recordBehavior('cheer_claim', msg.msg_id, msg.title, coins, '拆開男朋友應援信');
    saveToStorage();
    notify();
    syncGameStateSilent();
    if (state.settings.gas_url) {
      postMarkCheerRead(state.settings.gas_url, msg.msg_id, msg.read_at, state.settings.active_env).catch(() => {
        enqueuePendingSync('mark_cheer_read', { msg_id: msg.msg_id, read_at: msg.read_at });
      });
    }
  }
  return msg;
}

// =========================================================
// Local Stats & Phase 2 Gemini AI Nutrition Summaries + Safe Simulation
// =========================================================
export function getCurrentPeriodKey(periodType = 'daily', now = new Date()) {
  const todayStr = getTodayDateStr(now);
  return periodType === 'weekly' ? getIsoWeekKey(todayStr) : todayStr;
}

function upsertAiSummaryLocal(summaryObj) {
  const norm = normalizeAiSummary(summaryObj);
  if (!norm) return null;
  if (!Array.isArray(state.ai_summaries)) state.ai_summaries = [];
  const idx = state.ai_summaries.findIndex(
    (item) => item.period_type === norm.period_type && item.period_key === norm.period_key
  );
  if (idx >= 0) {
    state.ai_summaries[idx] = norm;
  } else {
    state.ai_summaries.unshift(norm);
  }
  state.ai_summaries.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return norm;
}

export function getCachedAiSummary(periodType = 'daily', periodKey = null) {
  if (!state || !Array.isArray(state.ai_summaries)) return null;
  const type = periodType === 'weekly' ? 'weekly' : 'daily';
  const key = periodKey || getCurrentPeriodKey(type);
  return state.ai_summaries.find((x) => x.period_type === type && x.period_key === key) || null;
}

export function listCachedAiSummaries(periodType = null) {
  if (!state || !Array.isArray(state.ai_summaries)) return [];
  const filtered = periodType
    ? state.ai_summaries.filter((x) => x.period_type === (periodType === 'weekly' ? 'weekly' : 'daily'))
    : [...state.ai_summaries];
  return filtered.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export function getLocalNutritionSummaryStats() {
  const all = { ...state.daily_history, [state.today.date]: state.today };
  const dates = Object.keys(all).sort().slice(-7);
  let activeDays = 0;
  let sumKcal = 0;
  let sumProtein = 0;
  let sumWater = 0;
  let coreCount = 0;

  dates.forEach((d) => {
    const log = all[d];
    if (!log) return;
    if ((log.total_kcal || 0) > 0 || (log.water_ml || 0) > 0 || log.core_workout_done) {
      activeDays += 1;
      sumKcal += log.total_kcal || 0;
      sumProtein += log.total_protein_g || 0;
      sumWater += log.water_ml || 0;
      if (log.core_workout_done) coreCount += 1;
    }
  });

  const denom = Math.max(1, activeDays);
  const { latest, upperDrop, lowerDrop } = getLatestWaistProgress();
  return {
    daysTracked: activeDays,
    avgKcal: Math.round(sumKcal / denom),
    avgProtein: Math.round(sumProtein / denom),
    avgWater: Math.round(sumWater / denom),
    coreCount,
    todayKcal: state.today.total_kcal,
    todayProtein: state.today.total_protein_g,
    todayWater: state.today.water_ml,
    latestWaist: latest,
    upperDrop,
    lowerDrop
  };
}

export function generateLocalSimulatedAiSummary(periodType = 'daily', periodKey = null) {
  const type = periodType === 'weekly' ? 'weekly' : 'daily';
  const key = periodKey || getCurrentPeriodKey(type);
  const all = { ...state.daily_history, [state.today.date]: state.today };
  const { latest, upperDrop, lowerDrop, avgDrop } = getLatestWaistProgress();

  if (type === 'daily') {
    const log = (key === state.today.date ? state.today : all[key]) || state.today;
    const kcal = Math.round(Number(log.total_kcal || 0));
    const protein = Math.round(Number(log.total_protein_g || 0));
    const water = Math.round(Number(log.water_ml || 0));
    const mealsCount = Array.isArray(log.logged_items) ? log.logged_items.length : 0;
    const coreDone = Boolean(log.core_workout_done);
    const isSwelling = Boolean(log.is_swelling_day);
    const usedShield = Boolean(log.used_shield);
    const modeLabel = log.work_mode === 'wfh' ? '🏠 WFH 在家工作' : '🏢 銅鑼灣返工';

    let kcalNote = '';
    if (kcal === 0) {
      kcalNote = `暫時未有記錄餐點，記得按時食飯！每日保持 **${NUTRITION_TARGETS.kcalMin}–${NUTRITION_TARGETS.kcalMax} kcal** 最舒服又唔會跌代謝～`;
    } else if (kcal < NUTRITION_TARGETS.safetyLockMinKcal) {
      kcalNote = `目前記錄 **${kcal} kcal**（低於 ${NUTRITION_TARGETS.safetyLockMinKcal} kcal 安全線），唔好捱餓呀！下餐加份優質蛋白同蔬菜會更穩陣。`;
    } else if (kcal <= NUTRITION_TARGETS.kcalBonusMax) {
      kcalNote = `今日攝取 **${kcal} kcal**（共 ${mealsCount} 餐），正正落喺黃金減脂區間，節奏好靚！`;
    } else {
      kcalNote = `今日攝取 **${kcal} kcal**（共 ${mealsCount} 餐），食飽滿足好正常～完全唔使自責，飲杯暖水慢慢消滯就得！`;
    }

    const proteinNote =
      protein >= NUTRITION_TARGETS.proteinMin
        ? `蛋白質高達 **${protein}g**（達標 ≥ ${NUTRITION_TARGETS.proteinMin}g），肌肉同飽足感都顧得好好！`
        : `蛋白質暫為 **${protein}g**（目標 ${NUTRITION_TARGETS.proteinMin}–${NUTRITION_TARGETS.proteinMax}g），可加隻溫泉蛋、無糖豆漿或雞胸肉補夠。`;

    const waterNote =
      water >= NUTRITION_TARGETS.waterMin
        ? `飲水量達到 **${water} ml**（達標 ${NUTRITION_TARGETS.waterMin}ml+），幫身體排鈉去水腫滿分！`
        : `飲水暫為 **${water} ml**（目標 ${NUTRITION_TARGETS.waterMin} ml），記得起身斟杯暖水或無糖玄米茶慢慢飲。`;

    const coreNote = coreDone
      ? '今日已經完成核心訓練，深層腹肌越來越緊實！'
      : '未做核心唔緊要，今晚臨瞓前抽出 3–5 分鐘做簡單平板支撐／死蟲式已經好足夠。';

    const statusNotes = [];
    if (isSwelling) statusNotes.push('🌊 今日標記為**易水腫／生理期日**：體重或腰圍微浮純屬水份停留，記得飲夠水＋食清淡啲！');
    if (usedShield) statusNotes.push('🛡️ 今日已開啟**星星保護盾**：安心享受聚餐美食，聽日再輕鬆返 211 節奏就得！');
    if (!statusNotes.length) statusNotes.push('🌸 無論今日係邊種工作日（' + modeLabel + '），保持零罪惡感、慢慢嚟先係減腰圍 -6cm 秘訣！');

    const nextAction =
      water < NUTRITION_TARGETS.waterMin
        ? '先去飲多 300ml 暖水，再揀一份高蛋白輕食或完成今日核心 5 分鐘。'
        : (protein < NUTRITION_TARGETS.proteinMin
          ? '下一餐優先揀魚生、蒸水蛋、豆腐或走皮雞扒，輕鬆補齊蛋白質！'
          : '今日節奏已經好完美，記得早啲休息瞓飽覺，等身體夜晚默默燃脂～');

    const md = [
      `### 🌸 卡比今日營養暖心總結（${key}）`,
      `- **🔥 熱量節奏**：${kcalNote}`,
      `- **🥩 蛋白質攝取**：${proteinNote}`,
      `- **💧 飲水去水腫**：${waterNote}`,
      `- **💪 核心訓練**：${coreNote}`,
      `- **📏 腰圍進度**：最新上腰 **${latest.upper_waist_cm}cm**（-${upperDrop.toFixed(1)}cm）／下腰 **${latest.lower_waist_cm}cm**（-${lowerDrop.toFixed(1)}cm），平均已減 **-${avgDrop.toFixed(1)}cm**！`,
      `- **🧸 水腫與保護盾貼士**：${statusNotes.join(' ')}`,
      `> 💡 **卡比下一步小建議**：${nextAction}`
    ].join('\n');

    return {
      period_key: key,
      period_type: 'daily',
      summary_markdown: md,
      avg_kcal: kcal,
      avg_protein_g: protein,
      created_at: new Date().toISOString(),
      is_simulated: true,
      stats: {
        daysTracked: mealsCount > 0 || water > 0 || coreDone ? 1 : 0,
        avgKcal: kcal,
        avgProtein: protein,
        avgWater: water,
        coreCount: coreDone ? 1 : 0,
        latestWaist: latest
      }
    };
  }

  // Weekly simulation
  const allDates = Object.keys(all).sort();
  const weekLogs = allDates
    .filter((d) => getIsoWeekKey(d) === key)
    .map((d) => all[d])
    .filter((log) => log && ((log.total_kcal || 0) > 0 || (log.water_ml || 0) > 0 || log.core_workout_done));

  const recentFallback = weekLogs.length > 0
    ? weekLogs
    : allDates
        .slice(-7)
        .map((d) => all[d])
        .filter((log) => log && ((log.total_kcal || 0) > 0 || (log.water_ml || 0) > 0 || log.core_workout_done));

  const activeDays = recentFallback.length;
  const denom = Math.max(1, activeDays);
  let sumKcal = 0;
  let sumProtein = 0;
  let sumWater = 0;
  let coreCount = 0;
  let swellingDays = 0;
  let shieldDays = 0;

  recentFallback.forEach((log) => {
    sumKcal += Number(log.total_kcal || 0);
    sumProtein += Number(log.total_protein_g || 0);
    sumWater += Number(log.water_ml || 0);
    if (log.core_workout_done) coreCount += 1;
    if (log.is_swelling_day) swellingDays += 1;
    if (log.used_shield) shieldDays += 1;
  });

  const avgKcal = activeDays > 0 ? Math.round(sumKcal / denom) : 0;
  const avgProtein = activeDays > 0 ? Math.round(sumProtein / denom) : 0;
  const avgWater = activeDays > 0 ? Math.round(sumWater / denom) : 0;

  const md = [
    `### 🌟 卡比本週減脂進度總結（${key}）`,
    `- **📅 本週活躍打卡**：共有 **${activeDays} 日** 紀錄（目標 ≥ ${REWARDS.weeklyStreakDays} 日即送週連勝獎勵＋保護盾），就算忙或放假兩日都完全容許！`,
    `- **🔥 平均熱量**：日均 **${avgKcal} kcal**（建議區間 ${NUTRITION_TARGETS.kcalMin}–${NUTRITION_TARGETS.kcalMax} kcal），${avgKcal === 0 ? '快啲試下記低第一餐，等卡比幫你計數！' : avgKcal <= NUTRITION_TARGETS.kcalBonusMax ? '控制得非常穩陣又唔會餓親自己！' : '間中食多咗少少唔使擔心，下週繼續配合 211 餐盤就夠！'}`,
    `- **🥩 平均蛋白質**：日均 **${avgProtein}g**（目標 ${NUTRITION_TARGETS.proteinMin}–${NUTRITION_TARGETS.proteinMax}g），${avgProtein >= NUTRITION_TARGETS.proteinMin ? '蛋白質非常充足，幫助收緊腰線！' : '下週可喺銅鑼灣午飯／WFH 加多份魚、蛋或無糖豆漿。'}`,
    `- **💧 平均飲水**：日均 **${avgWater} ml**（目標 ${NUTRITION_TARGETS.waterMin} ml），${avgWater >= NUTRITION_TARGETS.waterMin ? '去水腫飲水量達標！' : '下週可以多用「長按倒水」功能，每日慢慢飲多 1–2 杯水。'}`,
    `- **💪 核心訓練與腰圍**：本週完成 **${coreCount} 次** 核心訓練；最新腰圍 **${latest.upper_waist_cm} / ${latest.lower_waist_cm} cm**（平均已減 **-${avgDrop.toFixed(1)} cm**）。`,
    `- **🌊 水腫／🛡️ 保護盾紀錄**：本週共標記 **${swellingDays} 日** 易水腫日、使用 **${shieldDays} 次** 保護盾。減脂係開心長跑，照顧好心情最緊要！`,
    `> 💡 **下週行動建議**：${avgWater < NUTRITION_TARGETS.waterMin ? '下週第一目標係每日飲夠 2,200ml 水，配合 2–3 次 5 分鐘核心訓練，腰圍一定會再創新低！' : '繼續維持 211 餐盤＋每日 5 分鐘核心節奏，週末記得用保護盾同男朋友食餐好嘢獎勵自己！'}`
  ].join('\n');

  return {
    period_key: key,
    period_type: 'weekly',
    summary_markdown: md,
    avg_kcal: avgKcal,
    avg_protein_g: avgProtein,
    created_at: new Date().toISOString(),
    is_simulated: true,
    stats: {
      daysTracked: activeDays,
      avgKcal,
      avgProtein,
      avgWater,
      coreCount,
      swellingDays,
      shieldDays,
      latestWaist: latest
    }
  };
}

export async function requestAiNutritionSummary({
  period_type = 'daily',
  force_refresh = false,
  use_simulation = false
} = {}) {
  const type = period_type === 'weekly' ? 'weekly' : 'daily';
  const period_key = getCurrentPeriodKey(type);

  if (use_simulation || !state.settings.gas_url) {
    const sim = generateLocalSimulatedAiSummary(type, period_key);
    return {
      ok: true,
      status: 'simulated',
      is_simulated: true,
      offline: !state.settings.gas_url,
      summary: sim
    };
  }

  try {
    // Best-effort sync of today's log so Gemini sees latest meals/water
    try {
      await postUpsertDailyLog(state.settings.gas_url, buildGasDailyLogPayload(), state.settings.active_env);
    } catch {
      // ignore pre-sync failure
    }

    const res = await postPhase2AiSummary(
      state.settings.gas_url,
      { period_type: type, period_key, force_refresh: Boolean(force_refresh) },
      state.settings.active_env
    );

    if (res && (res.status === 'api_key_missing' || res.status === 'coming_soon')) {
      state.settings.gemini_configured = false;
      const cachedArr = Array.isArray(res.ai_summaries)
        ? res.ai_summaries
        : (Array.isArray(res.cached_summaries) ? res.cached_summaries : null);
      if (cachedArr) {
        cachedArr.forEach((item) => upsertAiSummaryLocal(item));
      }
      saveToStorage();
      notify();
      return {
        ok: true,
        status: 'api_key_missing',
        message: res.message || '',
        summary: generateLocalSimulatedAiSummary(type, period_key),
        is_simulated: true
      };
    }

    if (res && res.summary) {
      state.settings.gemini_configured = true;
      state.settings.gemini_model = String(res.model || '');
      if (Array.isArray(res.ai_summaries)) {
        state.ai_summaries = res.ai_summaries
          .map(normalizeAiSummary)
          .filter(Boolean)
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      }
      const savedSummary = upsertAiSummaryLocal(res.summary);
      if (!res.from_cache) {
        recordBehavior(
          'ai_summary_generated',
          period_key,
          type === 'weekly' ? '生成本週 AI 營養總結' : '生成今日 AI 營養總結',
          0,
          res.model || 'Gemini'
        );
      }
      state.settings.sync_status = 'online';
      saveToStorage();
      notify();
      return {
        ok: true,
        status: res.status || 'generated',
        from_cache: Boolean(res.from_cache),
        model: res.model || '',
        is_simulated: false,
        summary: savedSummary || normalizeAiSummary(res.summary)
      };
    }

    return {
      ok: false,
      error: (res && (res.error || res.message)) || 'AI 分析回應異常',
      fallbackSimulation: generateLocalSimulatedAiSummary(type, period_key)
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || '連線逾時或失敗',
      fallbackSimulation: generateLocalSimulatedAiSummary(type, period_key)
    };
  }
}

// =========================================================
// GAS Sync, Offline Retry Outbox, Env Switch & Cloud Hydration
// =========================================================
function buildGasDailyLogPayload() {
  const t = state.today;
  return {
    date: t.date,
    work_mode: t.work_mode,
    water_ml: t.water_ml,
    total_kcal: t.total_kcal,
    total_protein_g: t.total_protein_g,
    logged_items_json: JSON.stringify(t.logged_items || []),
    last_meal_time: t.last_meal_time || '',
    core_workout_done: Boolean(t.core_workout_done),
    is_swelling_day: Boolean(t.is_swelling_day),
    used_shield: Boolean(t.used_shield)
  };
}

function buildGasGameStatePayload() {
  const g = state.user_game_state;
  return {
    star_coins: g.star_coins,
    exp: g.exp,
    level: g.level,
    equipped_skin: g.equipped_skin,
    equipped_theme: g.equipped_theme,
    equipped_decor_json: JSON.stringify(g.equipped_decor || []),
    unlocked_items_json: JSON.stringify(g.unlocked_items || []),
    shield_count: g.shield_count,
    last_pet_reward_date: g.last_pet_reward_date || '',
    coupons_log_json: JSON.stringify(g.coupons_log || []),
    game_high_score: g.game_high_score || 0,
    favorite_ids_json: JSON.stringify(state.favorite_ids || []),
    blacklisted_ids_json: JSON.stringify(state.blacklisted_ids || [])
  };
}

export function getPendingSyncCount() {
  if (!state || !Array.isArray(state.pending_sync_queue)) return 0;
  return state.pending_sync_queue.length;
}

export function enqueuePendingSync(opType, payload) {
  if (!state || !opType) return;
  if (!Array.isArray(state.pending_sync_queue)) {
    state.pending_sync_queue = [];
  }

  const item = {
    id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    op_type: String(opType),
    payload,
    queued_at: new Date().toISOString()
  };

  if (item.op_type === 'upsert_daily_log' && payload && payload.date) {
    state.pending_sync_queue = state.pending_sync_queue.filter(
      (q) => !(q.op_type === 'upsert_daily_log' && q.payload && q.payload.date === payload.date)
    );
  } else if (item.op_type === 'save_game_state') {
    state.pending_sync_queue = state.pending_sync_queue.filter(
      (q) => q.op_type !== 'save_game_state'
    );
  }

  state.pending_sync_queue.push(item);
  if (state.pending_sync_queue.length > MAX_PENDING_SYNC_QUEUE) {
    state.pending_sync_queue = state.pending_sync_queue.slice(-MAX_PENDING_SYNC_QUEUE);
  }

  if (state.settings) {
    state.settings.sync_status = 'offline';
  }
  saveToStorage();
  notify();
}

let isFlushingQueue = false;

function isPermanentSyncError(err) {
  const msg = String((err && err.message) || err || '');
  if (/setupSheets\(\)/i.test(msg)) return false;
  return /not found|insufficient|invalid|missing|unsupported|密碼錯誤/i.test(msg);
}

function removeQueuedItemById(itemId) {
  const idx = state.pending_sync_queue.findIndex((q) => q.id === itemId);
  if (idx >= 0) {
    state.pending_sync_queue.splice(idx, 1);
  } else {
    state.pending_sync_queue.shift();
  }
}

export async function flushPendingSyncQueue({ silent = false } = {}) {
  if (!state || !state.settings || !state.settings.gas_url) {
    return { flushed: 0, dropped: 0, remaining: getPendingSyncCount(), ok: false, offline: true };
  }
  if (!Array.isArray(state.pending_sync_queue) || state.pending_sync_queue.length === 0) {
    return { flushed: 0, dropped: 0, remaining: 0, ok: true };
  }
  if (isFlushingQueue) {
    return { flushed: 0, dropped: 0, remaining: state.pending_sync_queue.length, ok: true, busy: true };
  }

  isFlushingQueue = true;
  const targetEnv = state.settings.active_env === 'test' ? 'test' : 'prod';
  const url = state.settings.gas_url;
  let flushed = 0;
  let dropped = 0;

  try {
    while (state.pending_sync_queue.length > 0) {
      if (!state.settings || state.settings.active_env !== targetEnv || state.settings.gas_url !== url) {
        break;
      }
      const current = state.pending_sync_queue[0];
      const p = current.payload || {};
      try {
        switch (current.op_type) {
          case 'upsert_daily_log':
            await postUpsertDailyLog(url, p, targetEnv);
            break;
          case 'save_game_state':
            await postSaveGameState(url, p, targetEnv);
            break;
          case 'add_waist_log':
            await postAddWaistLog(url, p, targetEnv);
            break;
          case 'toggle_favorite':
            await postToggleFavorite(url, p.id, p.is_favorite, p.name || '', targetEnv);
            break;
          case 'toggle_blacklist':
            await postToggleBlacklist(url, p.id, p.is_blacklisted, p.name || '', targetEnv);
            break;
          case 'redeem_coupon':
            await postRedeemCoupon(url, p, targetEnv);
            break;
          case 'mark_cheer_read':
            await postMarkCheerRead(url, p.msg_id, p.read_at, targetEnv);
            break;
          case 'log_behavior':
            await postLogBehavior(url, p.events || p, targetEnv);
            break;
          case 'add_restaurant':
            await postAddRestaurant(url, p.restaurant || p, targetEnv);
            break;
          default:
            break;
        }
        removeQueuedItemById(current.id);
        flushed += 1;
        saveToStorage();
      } catch (err) {
        if (isPermanentSyncError(err)) {
          console.warn(
            '[flushPendingSyncQueue] Dropping permanent-error queued item:',
            current.op_type,
            current.id,
            err && err.message ? err.message : err
          );
          removeQueuedItemById(current.id);
          dropped += 1;
          saveToStorage();
          continue;
        }
        state.settings.sync_status = 'offline';
        saveToStorage();
        notify();
        return {
          flushed,
          dropped,
          remaining: state.pending_sync_queue.length,
          ok: false,
          error: err.message || '離線補送失敗'
        };
      }
    }

    if (flushed > 0 || dropped > 0) {
      state.settings.sync_status = 'online';
      if (flushed > 0) {
        state.settings.last_synced_at = new Date().toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' });
      }
      saveToStorage();
      notify();
      if (flushed > 0 && !silent) {
        showToast(`☁️ 已自動補送 ${flushed} 筆離線寫入！`);
      }
    }
    return { flushed, dropped, remaining: state.pending_sync_queue.length, ok: true };
  } finally {
    isFlushingQueue = false;
  }
}

function syncDailyLogSilent() {
  if (!state.settings.gas_url) return;
  const payload = buildGasDailyLogPayload();
  postUpsertDailyLog(state.settings.gas_url, payload, state.settings.active_env).catch(() => {
    enqueuePendingSync('upsert_daily_log', payload);
  });
}

function syncGameStateSilent() {
  if (!state.settings.gas_url) return;
  const payload = buildGasGameStatePayload();
  postSaveGameState(state.settings.gas_url, payload, state.settings.active_env).catch(() => {
    enqueuePendingSync('save_game_state', payload);
  });
}

export function setGasUrl(url) {
  state.settings.gas_url = String(url || '').trim();
  state.settings.sync_status = state.settings.gas_url ? 'online' : 'offline';
  saveToStorage();
  notify();
}

export async function syncBundleToGas() {
  const url = state.settings.gas_url;
  const env = state.settings.active_env || 'prod';
  if (!url) {
    showToast('請先輸入 Google Apps Script Web App URL');
    return { ok: false, offline: true };
  }
  state.settings.sync_status = 'syncing';
  notify();

  if (getPendingSyncCount() > 0) {
    await flushPendingSyncQueue();
  }

  try {
    const res = await postSyncBundle(
      url,
      {
        daily_log: buildGasDailyLogPayload(),
        waist_logs: state.waist_logs,
        user_game_state: buildGasGameStatePayload(),
        blacklisted_ids: state.blacklisted_ids,
        favorite_ids: state.favorite_ids,
        behavior_logs: state.behavior_logs,
        behavior_events: state.behavior_logs.slice(0, 30)
      },
      env
    );
    if (Array.isArray(state.pending_sync_queue) && state.pending_sync_queue.length > 0) {
      const todayDate = state.today.date;
      state.pending_sync_queue = state.pending_sync_queue.filter(
        (q) => q.op_type !== 'save_game_state' && !(q.op_type === 'upsert_daily_log' && q.payload && q.payload.date === todayDate)
      );
    }
    state.settings.sync_status = 'online';
    state.settings.last_synced_at = new Date().toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' });
    saveToStorage();
    notify();
    showToast(`☁️ 已成功同步至 Google Sheets（${env}）！`);
    return { ok: true, res };
  } catch (err) {
    state.settings.sync_status = 'offline';
    saveToStorage();
    notify();
    showToast(`同步失敗：${err.message}`);
    return { ok: false, error: err.message };
  }
}

function safeParseJsonArray(val, fallback = []) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function normalizeUnlockedToken(token) {
  const str = String(token || '').trim();
  if (!str) return '';
  if (str.includes(':')) return str;
  if (SHOP_SKINS.some((s) => s.id === str)) return `skin:${str}`;
  if (SHOP_THEMES.some((t) => t.id === str)) return `theme:${str}`;
  if (DECOR_ITEMS.some((d) => d.id === str)) return `decor:${str}`;
  return str;
}

function normalizeBehaviorLog(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const tsStr = String(entry.timestamp || entry.created_at || new Date().toISOString());
  let derivedDate = String(entry.date || '');
  if (!derivedDate) {
    const parsedTs = new Date(tsStr);
    derivedDate = Number.isNaN(parsedTs.getTime())
      ? getTodayDateStr()
      : getTodayDateStr(parsedTs);
  }
  const rawDetail = entry.detail !== undefined && entry.detail !== null && entry.detail !== ''
    ? entry.detail
    : (entry.detail_json !== undefined && entry.detail_json !== null ? entry.detail_json : '');
  return {
    event_id: String(entry.event_id || entry.id || `beh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    timestamp: tsStr,
    date: derivedDate,
    event_type: String(entry.event_type || 'action'),
    target_id: String(entry.target_id || ''),
    target_name: String(entry.target_name || ''),
    delta_coins: Number(entry.delta_coins || 0),
    detail: String(rawDetail || ''),
    ...(entry.meta ? { meta: entry.meta } : {})
  };
}

export async function bootstrapFromGas({ replaceLocalOnEmpty = false } = {}) {
  const url = state.settings.gas_url;
  const env = state.settings.active_env || 'prod';
  if (!url) return { ok: false, offline: true };

  state.settings.sync_status = 'syncing';
  notify();

  try {
    const todayStr = getTodayDateStr();
    const res = await fetchBootstrap(url, todayStr, env);

    if (res && res.ok) {
      let remoteGame = null;
      // 1. Hydrate user_game_state
      if (res.user_game_state && typeof res.user_game_state === 'object') {
        remoteGame = res.user_game_state;
        const equippedDecor = safeParseJsonArray(
          remoteGame.equipped_decor_json !== undefined ? remoteGame.equipped_decor_json : remoteGame.equipped_decor,
          state.user_game_state.equipped_decor
        );
        const rawUnlocked = safeParseJsonArray(
          remoteGame.unlocked_items_json !== undefined ? remoteGame.unlocked_items_json : remoteGame.unlocked_items,
          state.user_game_state.unlocked_items
        );
        const unlockedSet = new Set(
          ['skin:classic', 'theme:pink_neon', ...rawUnlocked.map(normalizeUnlockedToken).filter(Boolean)]
        );
        const rawCoupons = safeParseJsonArray(
          remoteGame.coupons_log_json !== undefined ? remoteGame.coupons_log_json : remoteGame.coupons_log,
          state.user_game_state.coupons_log
        );
        const normalizedCoupons = rawCoupons.map((c) => {
          const tpl = BOYFRIEND_COUPONS.find((b) => b.id === (c.coupon_id || c.id));
          return {
            ...c,
            uid: c.uid || c.id || `cpn_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            id: c.coupon_id || c.id,
            name_zh: c.name_zh || c.title || (tpl ? tpl.name_zh : '男朋友兌換券'),
            purchased_at: c.purchased_at || (c.redeemed_at ? String(c.redeemed_at).slice(0, 10) : todayStr),
            used: Boolean(c.used),
            whatsappText: c.whatsappText || (tpl ? tpl.whatsappText : '')
          };
        });

        const remoteExp = remoteGame.exp !== undefined ? Number(remoteGame.exp) : state.user_game_state.exp;
        state.user_game_state = {
          ...state.user_game_state,
          star_coins: remoteGame.star_coins !== undefined ? Number(remoteGame.star_coins) : state.user_game_state.star_coins,
          exp: remoteExp,
          level: remoteGame.level !== undefined ? Number(remoteGame.level) : calcLevelFromExp(remoteExp),
          equipped_skin: remoteGame.equipped_skin || state.user_game_state.equipped_skin,
          equipped_theme: remoteGame.equipped_theme || state.user_game_state.equipped_theme,
          equipped_decor: equippedDecor,
          unlocked_items: Array.from(unlockedSet),
          shield_count: remoteGame.shield_count !== undefined ? Number(remoteGame.shield_count) : state.user_game_state.shield_count,
          last_pet_reward_date: remoteGame.last_pet_reward_date !== undefined
            ? String(remoteGame.last_pet_reward_date || '')
            : state.user_game_state.last_pet_reward_date,
          coupons_log: normalizedCoupons,
          game_high_score: remoteGame.game_high_score !== undefined ? Number(remoteGame.game_high_score) : state.user_game_state.game_high_score
        };
      }

      // 2. Hydrate daily_logs (past history + today)
      if (Array.isArray(res.daily_logs)) {
        if (replaceLocalOnEmpty) {
          state.daily_history = {};
        }
        res.daily_logs.forEach((d) => {
          if (d && d.date && d.date !== todayStr) {
            state.daily_history[d.date] = {
              ...createEmptyDailyLog(d.date, d.work_mode || 'office'),
              water_ml: Number(d.water_ml || 0),
              total_kcal: Number(d.total_kcal || 0),
              total_protein_g: Number(d.total_protein_g || 0),
              logged_items: safeParseJsonArray(d.logged_items_json !== undefined ? d.logged_items_json : d.logged_items, []),
              last_meal_time: String(d.last_meal_time || ''),
              core_workout_done: Boolean(d.core_workout_done),
              is_swelling_day: Boolean(d.is_swelling_day),
              used_shield: Boolean(d.used_shield)
            };
          }
        });
      }

      const remoteDaily = res.daily_log || (Array.isArray(res.daily_logs) ? res.daily_logs.find((d) => d && d.date === todayStr) : null);
      if (remoteDaily && remoteDaily.date === todayStr) {
        const loggedItems = safeParseJsonArray(
          remoteDaily.logged_items_json !== undefined ? remoteDaily.logged_items_json : remoteDaily.logged_items,
          state.today.logged_items
        );
        state.today = {
          ...state.today,
          work_mode: remoteDaily.work_mode === 'wfh' ? 'wfh' : (remoteDaily.work_mode || state.today.work_mode),
          water_ml: remoteDaily.water_ml !== undefined ? Number(remoteDaily.water_ml) : state.today.water_ml,
          total_kcal: remoteDaily.total_kcal !== undefined ? Number(remoteDaily.total_kcal) : state.today.total_kcal,
          total_protein_g: remoteDaily.total_protein_g !== undefined ? Number(remoteDaily.total_protein_g) : state.today.total_protein_g,
          logged_items: loggedItems,
          last_meal_time: remoteDaily.last_meal_time !== undefined ? String(remoteDaily.last_meal_time || '') : state.today.last_meal_time,
          core_workout_done: remoteDaily.core_workout_done !== undefined ? Boolean(remoteDaily.core_workout_done) : state.today.core_workout_done,
          is_swelling_day: remoteDaily.is_swelling_day !== undefined ? Boolean(remoteDaily.is_swelling_day) : state.today.is_swelling_day,
          used_shield: remoteDaily.used_shield !== undefined ? Boolean(remoteDaily.used_shield) : state.today.used_shield
        };
      } else if (replaceLocalOnEmpty) {
        state.today = createEmptyDailyLog(todayStr, 'office');
      }

      // 3. Hydrate waist_logs
      if (Array.isArray(res.waist_logs) && res.waist_logs.length > 0) {
        state.waist_logs = res.waist_logs
          .filter((w) => w && w.date)
          .map((w) => ({
            date: String(w.date),
            upper_waist_cm: Number(w.upper_waist_cm),
            lower_waist_cm: Number(w.lower_waist_cm),
            is_swelling_day: Boolean(w.is_swelling_day),
            notes: String(w.notes || '')
          }))
          .sort((a, b) => a.date.localeCompare(b.date));
      } else if (replaceLocalOnEmpty) {
        state.waist_logs = getStarterWaistLogs();
      }

      // 4. Hydrate blacklisted_ids & favorite_ids cleanly
      let nextBlacklisted = null;
      if (Array.isArray(res.blacklisted_ids)) {
        nextBlacklisted = res.blacklisted_ids.map(String);
      } else if (Array.isArray(res.restaurants) && res.restaurants.length > 0) {
        nextBlacklisted = res.restaurants
          .filter((r) => r && r.id && (r.is_blacklisted === true || String(r.is_blacklisted).toUpperCase() === 'TRUE'))
          .map((r) => String(r.id));
      } else if (remoteGame && (remoteGame.blacklisted_ids_json !== undefined || remoteGame.blacklisted_ids !== undefined)) {
        nextBlacklisted = safeParseJsonArray(
          remoteGame.blacklisted_ids_json !== undefined ? remoteGame.blacklisted_ids_json : remoteGame.blacklisted_ids,
          []
        ).map(String);
      }
      if (nextBlacklisted !== null) {
        state.blacklisted_ids = Array.from(new Set(nextBlacklisted));
      }

      let nextFavorites = null;
      if (Array.isArray(res.favorite_ids)) {
        nextFavorites = res.favorite_ids.map(String);
      } else if (remoteGame && (remoteGame.favorite_ids_json !== undefined || remoteGame.favorite_ids !== undefined)) {
        nextFavorites = safeParseJsonArray(
          remoteGame.favorite_ids_json !== undefined ? remoteGame.favorite_ids_json : remoteGame.favorite_ids,
          []
        ).map(String);
      } else if (Array.isArray(res.restaurants) && res.restaurants.some((r) => r && r.is_favorite !== undefined)) {
        nextFavorites = res.restaurants
          .filter((r) => r && r.id && (r.is_favorite === true || String(r.is_favorite).toUpperCase() === 'TRUE'))
          .map((r) => String(r.id));
      }
      if (nextFavorites !== null) {
        state.favorite_ids = Array.from(new Set(nextFavorites));
      }

      // 4b. Hydrate custom_restaurants from res.restaurants (rows not in static base list)
      const baseList = (restaurantsData && Array.isArray(restaurantsData.restaurants)) ? restaurantsData.restaurants : [];
      const baseIdSet = new Set(baseList.map((r) => String(r.id)));
      if (Array.isArray(res.restaurants) && res.restaurants.length > 0) {
        const remoteExtras = res.restaurants
          .filter((r) => r && r.id && !baseIdSet.has(String(r.id)))
          .map((r) => normalizeRestaurantRecord(r))
          .filter(Boolean);
        if (replaceLocalOnEmpty) {
          state.custom_restaurants = remoteExtras;
        } else {
          const mergedCustom = new Map();
          remoteExtras.forEach((r) => mergedCustom.set(String(r.id), r));
          (state.custom_restaurants || []).forEach((r) => {
            if (r && r.id && !mergedCustom.has(String(r.id)) && !baseIdSet.has(String(r.id))) {
              const norm = normalizeRestaurantRecord(r);
              if (norm) mergedCustom.set(String(norm.id), norm);
            }
          });
          state.custom_restaurants = Array.from(mergedCustom.values());
        }
      } else if (replaceLocalOnEmpty) {
        state.custom_restaurants = [];
      }

      // 5. Hydrate cheer_messages
      if (Array.isArray(res.cheer_messages) && res.cheer_messages.length > 0) {
        const localMap = new Map((state.cheer_messages || []).map((m) => [m.msg_id, m]));
        res.cheer_messages.forEach((m) => {
          if (m && m.msg_id) {
            localMap.set(m.msg_id, {
              ...localMap.get(m.msg_id),
              ...m,
              is_read: Boolean(m.is_read)
            });
          }
        });
        state.cheer_messages = Array.from(localMap.values());
      } else if (replaceLocalOnEmpty) {
        state.cheer_messages = getStarterCheerMessages();
      }

      // 6. Hydrate behavior_logs (from bootstrap or dedicated GET endpoint)
      let remoteBehaviors = Array.isArray(res.behavior_logs) ? res.behavior_logs : null;
      if (!remoteBehaviors) {
        try {
          const behRes = await fetchBehaviorLogsRemote(url, env);
          if (behRes && behRes.ok && Array.isArray(behRes.behavior_logs)) {
            remoteBehaviors = behRes.behavior_logs;
          }
        } catch {
          // ignore if endpoint not present yet
        }
      }
      if (Array.isArray(remoteBehaviors)) {
        const mergedMap = new Map();
        if (!replaceLocalOnEmpty) {
          (state.behavior_logs || []).forEach((item) => {
            const norm = normalizeBehaviorLog(item);
            if (norm) mergedMap.set(norm.event_id, norm);
          });
        }
        remoteBehaviors.forEach((item) => {
          const norm = normalizeBehaviorLog(item);
          if (norm) {
            const prev = mergedMap.get(norm.event_id);
            mergedMap.set(norm.event_id, prev && prev.meta ? { ...norm, meta: prev.meta } : norm);
          }
        });
        state.behavior_logs = Array.from(mergedMap.values())
          .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))
          .slice(0, MAX_BEHAVIOR_LOGS);
      }

      // 6b. Hydrate arcade state from behavior_logs (keeps GAS v2.1.0 schema untouched)
      ensureArcadeState();
      const officialIdsSet = new Set(getOfficialArcadeLevelIds());
      (state.behavior_logs || []).forEach((log) => {
        if (!log || typeof log !== 'object') return;
        const detailStr = String(log.detail || '');
        if (
          log.event_type === 'arcade_play' &&
          log.date === todayStr &&
          /(^|\|)free(\||$)/i.test(detailStr)
        ) {
          state.arcade.last_free_play_date = todayStr;
        }
        if (log.event_type === 'arcade_finish' && log.target_id) {
          const stageId = String(log.target_id).trim();
          if (stageId && officialIdsSet.has(stageId)) {
            if (/(^|\|)cleared(\||$)/i.test(detailStr) && !state.arcade.cleared_stages.includes(stageId)) {
              state.arcade.cleared_stages.push(stageId);
            }
            const starMatch = detailStr.match(/(?:^|\|)([0-3])星(?:\||$)/);
            if (starMatch) {
              const parsedStars = Math.max(0, Math.min(3, Number(starMatch[1]) || 0));
              const prevStars = Math.max(0, Math.min(3, Math.round(Number(state.arcade.stage_stars[stageId]) || 0)));
              state.arcade.stage_stars[stageId] = Math.max(prevStars, parsedStars);
            }
          }
        }
      });

      // 7. Hydrate ai_summaries & Gemini status (strictly per-env)
      if (Array.isArray(res.ai_summaries)) {
        const aiMap = new Map();
        if (!replaceLocalOnEmpty) {
          (state.ai_summaries || []).forEach((item) => {
            const norm = normalizeAiSummary(item);
            if (norm) aiMap.set(`${norm.period_type}::${norm.period_key}`, norm);
          });
        }
        res.ai_summaries.forEach((item) => {
          const norm = normalizeAiSummary(item);
          if (norm) {
            aiMap.set(`${norm.period_type}::${norm.period_key}`, norm);
          }
        });
        state.ai_summaries = Array.from(aiMap.values()).sort((a, b) =>
          String(b.created_at).localeCompare(String(a.created_at))
        );
      } else if (replaceLocalOnEmpty) {
        state.ai_summaries = [];
      }

      if (res.gemini_configured !== undefined) {
        state.settings.gemini_configured = Boolean(res.gemini_configured);
      }
      if (res.gemini_model !== undefined) {
        state.settings.gemini_model = String(res.gemini_model || '');
      }
    }

    state.settings.sync_status = 'online';
    state.settings.last_synced_at = new Date().toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' });
    saveToStorage();
    notify();
    return { ok: true, res };
  } catch (err) {
    state.settings.sync_status = 'offline';
    notify();
    return { ok: false, error: err.message };
  }
}

export async function switchEnvironment(targetEnv) {
  const nextEnv = targetEnv === 'test' ? 'test' : 'prod';
  activeArcadeSession = null;
  if (state) {
    saveToStorage();
  }
  const globalSettings = readGlobalSettings();
  globalSettings.active_env = nextEnv;
  saveGlobalSettings(globalSettings);

  state = loadEnvState(nextEnv, globalSettings);
  ensureDateRollover();
  saveToStorage();
  notify();

  if (state.settings.gas_url) {
    await bootstrapFromGas({ replaceLocalOnEmpty: true });
  }
  showToast(nextEnv === 'test' ? '🧪 已切換至測試沙盒區 (test)' : '🚀 已切換回正式區 (prod)');
  return state;
}

export async function clearLocalCacheOnly() {
  activeArcadeSession = null;
  const env = (state && state.settings && state.settings.active_env) || 'prod';
  const gasUrl = (state && state.settings && state.settings.gas_url) || '';
  try {
    localStorage.removeItem(getEnvStorageKey(env));
  } catch {
    // ignore
  }
  state = createDefaultState({ gas_url: gasUrl, active_env: env });
  ensureDateRollover();
  saveToStorage();
  notify();

  if (gasUrl) {
    await bootstrapFromGas({ replaceLocalOnEmpty: true });
    showToast('🔄 本機快取已清除並從雲端重新載入！');
  } else {
    showToast('🔄 已清除本機快取');
  }
  return state;
}

export function resetEnvLocalData(targetEnv = null) {
  activeArcadeSession = null;
  const env = targetEnv === 'test' ? 'test' : (targetEnv === 'prod' ? 'prod' : ((state && state.settings && state.settings.active_env) || 'prod'));
  const gasUrl = (state && state.settings && state.settings.gas_url) || '';
  try {
    localStorage.removeItem(getEnvStorageKey(env));
  } catch {
    // ignore
  }
  if (state && state.settings && state.settings.active_env === env) {
    state = createDefaultState({ gas_url: gasUrl, active_env: env });
    ensureDateRollover();
    saveToStorage();
    notify();
  }
  return state;
}

export function resetLocalData() {
  return resetEnvLocalData();
}

export function applyAdminLocalAdjust(deltaCoins = 0, deltaShields = 0, reason = '管理員調整') {
  if (!state) return;
  const dc = Number(deltaCoins || 0);
  const ds = Number(deltaShields || 0);
  state.user_game_state.star_coins = Math.max(0, (state.user_game_state.star_coins || 0) + dc);
  state.user_game_state.shield_count = Math.max(0, Math.min(MAX_SHIELDS, (state.user_game_state.shield_count || 0) + ds));
  recordBehavior(
    'admin_adjust',
    state.settings.active_env || 'prod',
    reason || '管理員調整',
    dc,
    `星星幣 ${dc >= 0 ? '+' : ''}${dc} · 保護盾 ${ds >= 0 ? '+' : ''}${ds}`
  );
  saveToStorage();
  notify();
}

export function addLocalCheerMessage(cheerObj) {
  if (!state || !cheerObj) return;
  const msg = {
    msg_id: String(cheerObj.msg_id || `msg_${Date.now()}`),
    trigger_type: String(cheerObj.trigger_type || 'instant'),
    trigger_value: String(cheerObj.trigger_value || getTodayDateStr()),
    title: String(cheerObj.title || '💌 男友應援小紙條'),
    content: String(cheerObj.content || ''),
    bonus_coins: Number(cheerObj.bonus_coins || 0),
    is_read: Boolean(cheerObj.is_read),
    read_at: String(cheerObj.read_at || '')
  };
  const idx = state.cheer_messages.findIndex((m) => m.msg_id === msg.msg_id);
  if (idx >= 0) {
    state.cheer_messages[idx] = msg;
  } else {
    state.cheer_messages.unshift(msg);
  }
  saveToStorage();
  notify();
}

// =========================================================
// Phase 3: Warp Star Arcade (Diet-to-Play & Anti-Cheat Settlement)
// =========================================================
function ensureArcadeState() {
  if (!state) return null;
  if (!state.arcade || typeof state.arcade !== 'object') {
    state.arcade = {
      last_free_play_date: '',
      cleared_stages: [],
      stage_best_scores: {},
      stage_stars: {},
      total_plays: 0
    };
  }
  if (!Array.isArray(state.arcade.cleared_stages)) {
    state.arcade.cleared_stages = [];
  }
  if (!state.arcade.stage_best_scores || typeof state.arcade.stage_best_scores !== 'object') {
    state.arcade.stage_best_scores = {};
  }
  if (!state.arcade.stage_stars || typeof state.arcade.stage_stars !== 'object' || Array.isArray(state.arcade.stage_stars)) {
    state.arcade.stage_stars = {};
  }
  state.arcade.last_free_play_date = String(state.arcade.last_free_play_date || '');
  state.arcade.total_plays = Math.max(0, Math.round(Number(state.arcade.total_plays) || 0));
  return state.arcade;
}

export function getArcadeStatus() {
  const officialIds = getOfficialArcadeLevelIds();
  const officialStageCount = officialIds.length || 3;
  const maxOfficialStars = officialStageCount * 3;
  if (!state) {
    return {
      hasDailyGoalMet: false,
      freePlayAvailable: false,
      playCost: ARCADE_PLAY_COST,
      maxRewardCoins: ARCADE_MAX_REWARD_COINS,
      starCoins: 0,
      highScore: 0,
      clearedStages: [],
      stageBestScores: {},
      stageStars: {},
      totalStars: 0,
      maxOfficialStars,
      officialStageCount,
      trophyUnlocked: false,
      totalPlays: 0,
      activeEnv: 'prod'
    };
  }
  const arcade = ensureArcadeState();
  const t = state.today || {};
  const g = state.user_game_state || {};
  const hasDailyGoalMet =
    Number(t.water_ml || 0) >= NUTRITION_TARGETS.waterTier1 ||
    (Array.isArray(t.logged_items) && t.logged_items.length >= 1) ||
    Boolean(t.core_workout_done);
  const freePlayAvailable = hasDailyGoalMet && arcade.last_free_play_date !== t.date;

  const stageStars = { ...arcade.stage_stars };
  const totalStars = officialIds.reduce((sum, id) => {
    const val = Math.max(0, Math.min(3, Math.round(Number(stageStars[id]) || 0)));
    return sum + val;
  }, 0);

  return {
    hasDailyGoalMet,
    freePlayAvailable,
    playCost: ARCADE_PLAY_COST,
    maxRewardCoins: ARCADE_MAX_REWARD_COINS,
    starCoins: Number(g.star_coins || 0),
    highScore: Number(g.game_high_score || 0),
    clearedStages: [...arcade.cleared_stages],
    stageBestScores: { ...arcade.stage_best_scores },
    stageStars,
    totalStars,
    maxOfficialStars,
    officialStageCount,
    trophyUnlocked: isUnlocked('decor:arcade_trophy'),
    totalPlays: Number(arcade.total_plays || 0),
    activeEnv: state.settings && state.settings.active_env === 'test' ? 'test' : 'prod'
  };
}

export function startArcadeSession(levelId, levelName = '') {
  ensureDateRollover();
  ensureArcadeState();

  const cleanLevelId = String(levelId || '').trim();
  const cleanLevelName = String(levelName || cleanLevelId).trim();
  const status = getArcadeStatus();

  let entryMode = 'paid';
  let costPaid = 0;

  if (status.freePlayAvailable) {
    state.arcade.last_free_play_date = state.today.date;
    entryMode = 'free';
    costPaid = 0;
  } else if ((state.user_game_state.star_coins || 0) >= ARCADE_PLAY_COST) {
    state.user_game_state.star_coins -= ARCADE_PLAY_COST;
    entryMode = 'paid';
    costPaid = ARCADE_PLAY_COST;
  } else {
    return {
      ok: false,
      error: 'insufficient_coins',
      needed: ARCADE_PLAY_COST,
      current: Number(state.user_game_state.star_coins || 0)
    };
  }

  const token = `arc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  activeArcadeSession = {
    token,
    levelId: cleanLevelId,
    levelName: cleanLevelName,
    entryMode,
    costPaid,
    startedAt: Date.now()
  };

  state.arcade.total_plays = (state.arcade.total_plays || 0) + 1;
  recordBehavior(
    'arcade_play',
    cleanLevelId,
    cleanLevelName || cleanLevelId,
    -costPaid,
    entryMode === 'free' ? 'free|每日減脂目標免費遊玩' : 'paid|花費 30 星星幣加玩'
  );
  saveToStorage();
  syncGameStateSilent();
  notify();

  return {
    ok: true,
    sessionToken: token,
    entryMode,
    costPaid,
    levelId: cleanLevelId
  };
}

export function finishArcadeSession({
  sessionToken,
  levelId,
  levelName,
  score,
  cleared,
  stars,
  maxCombo,
  bossDefeated,
  coinsCollected,
  enemiesDefeated,
  durationSec,
  isCustom = false
} = {}) {
  ensureDateRollover();
  ensureArcadeState();

  if (!activeArcadeSession || !sessionToken || activeArcadeSession.token !== sessionToken) {
    return { ok: false, error: 'invalid_session' };
  }

  const sessionMeta = activeArcadeSession;
  activeArcadeSession = null;

  const resolvedLevelId = String(levelId || sessionMeta.levelId || '').trim();
  const resolvedLevelName = String(levelName || sessionMeta.levelName || resolvedLevelId).trim();
  const safeScore = Math.max(0, Math.min(99999, Math.round(Number(score) || 0)));
  const isCleared = Boolean(cleared);
  const safeStars = Math.max(0, Math.min(3, Math.round(Number(stars) || 0)));
  const safeMaxCombo = Math.max(0, Math.round(Number(maxCombo) || 0));
  const isBossDefeated = Boolean(bossDefeated);
  const customStage = Boolean(isCustom);
  const safeCoinsCollected = Math.max(0, Math.round(Number(coinsCollected) || 0));
  const safeEnemiesDefeated = Math.max(0, Math.round(Number(enemiesDefeated) || 0));
  const safeDurationSec = Math.max(0, Math.round(Number(durationSec) || 0));

  const rawCoins = (safeScore > 0 || isCleared) ? Math.floor(safeScore / 45) + (isCleared ? 15 : 0) : 0;
  const rewardCoins = Math.max(0, Math.min(ARCADE_MAX_REWARD_COINS, rawCoins));
  const expGain = Math.max(isCleared ? 15 : 0, Math.min(40, Math.round(rewardCoins * 0.8)));

  awardCoinsAndExp(rewardCoins, expGain);

  const prevHigh = Number(state.user_game_state.game_high_score || 0);
  const isNewHighScore = safeScore > prevHigh;
  state.user_game_state.game_high_score = Math.max(prevHigh, safeScore);

  const officialIds = getOfficialArcadeLevelIds();
  if (!customStage && resolvedLevelId) {
    const prevStageBest = Number(state.arcade.stage_best_scores[resolvedLevelId] || 0);
    state.arcade.stage_best_scores[resolvedLevelId] = Math.max(prevStageBest, safeScore);
    const prevStars = Math.max(0, Math.min(3, Math.round(Number(state.arcade.stage_stars[resolvedLevelId]) || 0)));
    state.arcade.stage_stars[resolvedLevelId] = Math.max(prevStars, safeStars);
    if (isCleared && !state.arcade.cleared_stages.includes(resolvedLevelId)) {
      state.arcade.cleared_stages.push(resolvedLevelId);
    }
  }

  recordBehavior(
    'arcade_finish',
    resolvedLevelId,
    resolvedLevelName || resolvedLevelId,
    rewardCoins,
    `${isCleared ? 'cleared' : 'ended'}|${customStage ? '自訂關卡|' : ''}${safeStars}星|分數 ${safeScore}|最高連擊 ${safeMaxCombo}|收集 ${safeCoinsCollected}幣|擊倒 ${safeEnemiesDefeated}怪${isBossDefeated ? '|擊敗Boss' : ''}|${safeDurationSec}秒`
  );

  let trophyJustUnlocked = false;
  const trophyToken = 'decor:arcade_trophy';
  if (
    !customStage &&
    officialIds.length > 0 &&
    officialIds.every((id) => state.arcade.cleared_stages.includes(id)) &&
    !isUnlocked(trophyToken)
  ) {
    state.user_game_state.unlocked_items.push(trophyToken);
    trophyJustUnlocked = true;
    recordBehavior(
      'arcade_trophy_unlock',
      'arcade_trophy',
      '傳送之星冠軍獎盃',
      0,
      `全通關 ${officialIds.length} 大關卡解鎖限定擺設`
    );
    showToast(`🏆 恭喜全通關 ${officialIds.length} 大關卡！已解鎖限定小屋擺設「傳送之星冠軍獎盃」！`);
  }

  saveToStorage();
  syncGameStateSilent();
  notify();

  return {
    ok: true,
    score: safeScore,
    stars: safeStars,
    maxCombo: safeMaxCombo,
    bossDefeated: isBossDefeated,
    isCustom: customStage,
    rewardCoins,
    isNewHighScore,
    highScore: Number(state.user_game_state.game_high_score || 0),
    cleared: isCleared,
    trophyJustUnlocked,
    totalCoins: Number(state.user_game_state.star_coins || 0)
  };
}

export function cancelArcadeSession(sessionToken) {
  if (!sessionToken || (activeArcadeSession && activeArcadeSession.token === sessionToken)) {
    activeArcadeSession = null;
  }
  return { ok: true };
}

