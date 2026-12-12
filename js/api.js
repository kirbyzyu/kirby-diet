// =========================================================
// Google Apps Script (gas/Code.gs) 1-to-1 API Client (Phase 1.5 Dual-Env)
// =========================================================

const TIMEOUT_MS = 14000;

function isConfigured(url) {
  return typeof url === 'string' && url.trim().startsWith('http');
}

function normalizeEnv(env) {
  return env === 'test' ? 'test' : 'prod';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('伺服器回傳格式非 JSON');
    }
    if (!res.ok || (json && json.ok === false)) {
      const err = new Error((json && (json.error || json.message)) || `HTTP ${res.status}`);
      if (json && (json.error_code || json.code)) err.error_code = json.error_code || json.code;
      throw err;
    }
    return json;
  } catch (err) {
    if (err && (err.name === 'AbortError' || /aborted/i.test(String(err.message || '')))) {
      const timeoutErr = new Error(`連線逾時（超過 ${Math.round(timeoutMs / 1000)} 秒），雲端 AI 回應較慢，請稍後再試`);
      timeoutErr.error_code = 'CLIENT_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function gasGet(webAppUrl, action, params = {}, env = 'prod', timeoutMs = TIMEOUT_MS) {
  if (!isConfigured(webAppUrl)) {
    return { ok: false, offline: true, reason: '未設定 GAS Web App URL' };
  }
  const u = new URL(webAppUrl.trim());
  u.searchParams.set('action', action);
  u.searchParams.set('env', normalizeEnv(env));
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      u.searchParams.set(key, String(val));
    }
  });
  return fetchWithTimeout(u.toString(), { method: 'GET' }, timeoutMs);
}

export async function gasPost(webAppUrl, action, payload = {}, env = 'prod', timeoutMs = TIMEOUT_MS) {
  if (!isConfigured(webAppUrl)) {
    return { ok: false, offline: true, reason: '未設定 GAS Web App URL' };
  }
  const targetEnv = normalizeEnv((payload && payload.env) || env);
  // MUST use text/plain;charset=utf-8 to avoid GAS CORS preflight
  return fetchWithTimeout(webAppUrl.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, env: targetEnv, ...payload })
  }, timeoutMs);
}

// Specific GET wrappers matching Code.gs actions
export const fetchHealth = (url, env = 'prod') => gasGet(url, 'health', {}, env);
export const fetchBootstrap = (url, date, env = 'prod') => gasGet(url, 'bootstrap', { date }, env);
export const fetchBehaviorLogsRemote = (url, env = 'prod') => gasGet(url, 'behavior_logs', {}, env);
export const fetchRestaurantsRemote = (url, env = 'prod') => gasGet(url, 'restaurants', {}, env);
export const fetchDailyLogsRemote = (url, date, env = 'prod') => gasGet(url, 'daily_logs', { date }, env);
export const fetchWaistLogsRemote = (url, env = 'prod') => gasGet(url, 'waist_logs', {}, env);
export const fetchGameStateRemote = (url, env = 'prod') => gasGet(url, 'user_game_state', {}, env);
export const fetchCheerMessagesRemote = (url, env = 'prod') => gasGet(url, 'cheer_messages', {}, env);
export const fetchAiSummariesRemote = (url, env = 'prod') => gasGet(url, 'ai_summaries', {}, env);

// Specific POST wrappers matching Code.gs actions
export const postUpsertDailyLog = (url, log, env = 'prod') =>
  gasPost(url, 'upsert_daily_log', { log }, env);

export const postAddWaistLog = (url, entry, env = 'prod') =>
  gasPost(url, 'add_waist_log', { entry }, env);

export const postSaveGameState = (url, state, env = 'prod') =>
  gasPost(url, 'save_game_state', { state }, env);

export const postToggleBlacklist = (url, id, is_blacklisted, name = '', env = 'prod') =>
  gasPost(url, 'toggle_blacklist', { id, is_blacklisted: Boolean(is_blacklisted), name: String(name || '') }, env);

export const postToggleFavorite = (url, id, is_favorite, name = '', env = 'prod') =>
  gasPost(url, 'toggle_favorite', { id, is_favorite: Boolean(is_favorite), name: String(name || '') }, env);

export const postMarkCheerRead = (url, msg_id, read_at, env = 'prod') =>
  gasPost(url, 'mark_cheer_read', { msg_id, read_at }, env);

export const postRedeemCoupon = (url, coupon, env = 'prod') =>
  gasPost(url, 'redeem_coupon', { coupon }, env);

export const postLogBehavior = (url, events, env = 'prod') =>
  gasPost(url, 'log_behavior', { events: Array.isArray(events) ? events : [events] }, env);

export const postSyncBundle = (url, bundle, env = 'prod') =>
  gasPost(url, 'sync_bundle', bundle, env);

export const postPhase2AiSummary = (
  url,
  { period_type = 'daily', period_key = '', force_refresh = false } = {},
  env = 'prod'
) =>
  gasPost(
    url,
    'phase2_ai_summary',
    {
      period_type: period_type === 'weekly' ? 'weekly' : 'daily',
      period_key: String(period_key || ''),
      force_refresh: Boolean(force_refresh)
    },
    env,
    55000
  );

export const postAiLookupRestaurant = (
  url,
  { restaurant_name, hint = '', work_mode = 'office', area_hint = '銅鑼灣' } = {},
  env = 'prod'
) =>
  gasPost(
    url,
    'ai_lookup_restaurant',
    {
      restaurant_name: String(restaurant_name || '').trim(),
      hint: String(hint || '').trim(),
      work_mode: work_mode === 'wfh' ? 'wfh' : 'office',
      area_hint: String(area_hint || '銅鑼灣').trim()
    },
    env,
    55000
  );

export const postAiEstimateMealPhoto = (
  url,
  { image_base64, mime_type = 'image/jpeg', note = '', work_mode = 'office' } = {},
  env = 'prod'
) =>
  gasPost(
    url,
    'ai_estimate_meal_photo',
    {
      image_base64: String(image_base64 || ''),
      mime_type: String(mime_type || 'image/jpeg').trim().toLowerCase(),
      note: String(note || '').trim().slice(0, 160),
      work_mode: work_mode === 'wfh' ? 'wfh' : 'office'
    },
    env,
    55000
  );

export const postAddRestaurant = (url, restaurant, env = 'prod') =>
  gasPost(url, 'add_restaurant', { restaurant }, env);

// Admin Endpoints
export const postAdminVerify = (url, admin_pin) =>
  gasPost(url, 'admin_verify', { admin_pin: String(admin_pin || '') }, 'prod');

export const postAdminAdjust = (url, admin_pin, env, delta_coins, delta_shields, reason = '') =>
  gasPost(
    url,
    'admin_adjust',
    {
      admin_pin: String(admin_pin || ''),
      env: normalizeEnv(env),
      delta_coins: Number(delta_coins || 0),
      delta_shields: Number(delta_shields || 0),
      reason: String(reason || '')
    },
    env
  );

export const postAdminSendCheer = (url, admin_pin, env, payload = {}) =>
  gasPost(
    url,
    'admin_send_cheer',
    {
      admin_pin: String(admin_pin || ''),
      env: normalizeEnv(env),
      ...payload
    },
    env
  );

export const postAdminResetEnv = (url, admin_pin, env, confirm_phrase = '') =>
  gasPost(
    url,
    'admin_reset_env',
    {
      admin_pin: String(admin_pin || ''),
      env: normalizeEnv(env),
      confirm_phrase: String(confirm_phrase || '')
    },
    env
  );
