// =========================================================
// Tab 2: 🍽️ 食咩好 (Explore Menu + Dedicated 📌 我的清單＆紀錄 Review Panel)
// =========================================================

import {
  getState,
  getManifest,
  getRestaurantsPayload,
  getAllRestaurants,
  setWorkMode,
  logMeal,
  toggleFavoriteRestaurant,
  toggleBlacklistRestaurant,
  searchExistingRestaurants,
  lookupRestaurantWithAi,
  estimateMealPhotoWithAi,
  addRestaurantToDatabase,
  recordBehavior,
  showToast
} from '../state.js';
import { playPop, playChime, playInhale, playFanfare } from '../audio.js';
import { emitConfetti } from '../particles.js';

const uiFilter = {
  panelMode: 'explore', // 'explore' | 'review'
  reviewSubTab: 'favorites', // 'favorites' | 'blacklisted' | 'history'
  mealType: 'all',
  cuisine: 'all',
  area: 'all',
  search: '',
  onlyFavorites: false,
  showBlacklisted: false
};

let inhaleTimeoutId = null;
let inhaleSessionId = 0;
let latestMealCtx = null;

export function cancelInhalePicker() {
  inhaleSessionId += 1;
  if (inhaleTimeoutId) {
    clearTimeout(inhaleTimeoutId);
    inhaleTimeoutId = null;
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function getAbilityPath(abilityKey) {
  const m = getManifest();
  const map = (m && m.abilities) || {};
  return map[abilityKey] || './assets/kirby/pixel/idle.gif';
}

function isItemBlacklisted(r, state) {
  return state.blacklisted_ids.includes(r.id) || String(r.is_blacklisted).toUpperCase() === 'TRUE';
}

function getFilteredRestaurants() {
  const state = getState();
  const all = getAllRestaurants();
  const workMode = state.today.work_mode || 'office';
  const q = uiFilter.search.trim().toLowerCase();

  return all.filter((r) => {
    if (r.work_mode !== workMode) return false;

    const blacklisted = isItemBlacklisted(r, state);
    if (!uiFilter.showBlacklisted && blacklisted) return false;

    if (uiFilter.onlyFavorites && !state.favorite_ids.includes(r.id)) return false;
    if (uiFilter.mealType !== 'all' && r.meal_type !== uiFilter.mealType) return false;
    if (uiFilter.cuisine !== 'all' && r.cuisine_type !== uiFilter.cuisine) return false;
    if (workMode === 'office' && uiFilter.area !== 'all' && r.area_zone !== uiFilter.area) return false;

    if (q) {
      const hay = `${r.name} ${r.recommended_dish} ${r.cuisine_type} ${r.area_zone} ${r.order_tip} ${r.address}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function getBehaviorIcon(eventType) {
  const map = {
    meal_logged: '🍽️',
    meal_photo_logged: '📸',
    meal_removed: '🗑️',
    water_added: '💧',
    water_milestone: '💦',
    nutrition_goal: '🥗',
    core_workout: '🔥',
    pet_reward: '💗',
    favorite_add: '⭐',
    favorite_remove: '☆',
    blacklist_add: '🚫',
    blacklist_remove: '♻️',
    restaurant_added: '🆕',
    shop_buy_skin: '👗',
    equip_skin: '👗',
    shop_buy_theme: '🌌',
    equip_theme: '🌌',
    shop_buy_decor: '🪑',
    shop_buy_shield: '🛡️',
    shield_used: '🛡️',
    gacha_pull: '🎰',
    gacha_stardust: '✨',
    coupon_buy: '🎟️',
    coupon_use: '✅',
    cheer_claim: '💌',
    waist_logged: '📏',
    daily_checkin: '🌞',
    weekly_streak: '🏆',
    arcade_play: '🎮',
    arcade_finish: '⭐',
    arcade_trophy_unlock: '🏆',
    admin_adjust: '🛠️'
  };
  return map[eventType] || '✨';
}

function formatBehaviorTime(timestampStr) {
  if (!timestampStr) return '';
  const dt = new Date(timestampStr);
  if (Number.isNaN(dt.getTime())) return String(timestampStr).slice(0, 16);
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${min}`;
}

function resolveReplayMealFromLog(log) {
  if (!log) return null;
  if (log.meta && typeof log.meta === 'object') {
    return {
      restaurant_id: log.meta.restaurant_id || '',
      title: log.meta.title || log.target_name || '已記錄餐點',
      cuisine: log.meta.cuisine || '自訂',
      kcal: Number(log.meta.kcal || 0),
      protein: Number(log.meta.protein || 0),
      is_heavy: Boolean(log.meta.is_heavy)
    };
  }
  const rest = getAllRestaurants().find((r) => r.id === log.target_id || r.name === log.target_name);
  if (rest) {
    return {
      restaurant_id: rest.id,
      title: rest.name,
      cuisine: rest.cuisine_type,
      kcal: rest.est_kcal,
      protein: rest.est_protein_g,
      is_heavy: Number(rest.est_kcal) > 650
    };
  }
  const detailStr = String(log.detail || '');
  const kcalMatch = detailStr.match(/(\d+)\s*kcal/i);
  const protMatch = detailStr.match(/(\d+)\s*g/i);
  const kcal = kcalMatch ? Number(kcalMatch[1]) : 500;
  const protein = protMatch ? Number(protMatch[1]) : 30;
  return {
    restaurant_id: '',
    title: log.target_name || '已記錄餐點',
    cuisine: '自訂',
    kcal,
    protein,
    is_heavy: kcal > 650 || detailStr.includes('豐盛')
  };
}

export function renderMealPicker(container, ctx) {
  latestMealCtx = { container, ...ctx };
  const state = getState();
  const favCount = (state.favorite_ids || []).length;
  const blackCount = (state.blacklisted_ids || []).length;

  const switcherHtml = `
    <section class="glass-card tab2-segment-bar" role="tablist" aria-label="Tab 2 模式切換">
      <button id="btn-tab2-explore" class="tab2-segment-btn tactile-btn ${uiFilter.panelMode === 'explore' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${uiFilter.panelMode === 'explore'}">
        🍽️ 探索餐單
      </button>
      <button id="btn-tab2-review" class="tab2-segment-btn tactile-btn ${uiFilter.panelMode === 'review' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${uiFilter.panelMode === 'review'}">
        📌 我的清單＆紀錄
        <span class="tab2-count-badge">⭐ ${favCount} · 🚫 ${blackCount}</span>
      </button>
    </section>
  `;

  if (uiFilter.panelMode === 'review') {
    renderReviewPanel(container, switcherHtml, ctx);
    return;
  }

  renderExplorePanel(container, switcherHtml, ctx);
}

function renderEmptyOrNotFoundCard(queryText) {
  const q = String(queryText || '').trim();
  if (q) {
    const { matches } = searchExistingRestaurants(q);
    if (matches.length > 0) {
      const previewItems = matches.slice(0, 5).map((r) => {
        const modeLabel = r.work_mode === 'wfh' ? '🏠 WFH' : '🏢 銅鑼灣';
        return `
          <div class="ai-rest-match-pill">
            <strong>${escapeHtml(r.name)}</strong>
            <span>${modeLabel} · ${escapeHtml(r.area_zone)} · ${escapeHtml(r.recommended_dish)}</span>
          </div>
        `;
      }).join('');
      return `
        <div class="glass-card section-card ai-rest-notfound">
          <div style="font-size:0.88rem;font-weight:900;">💡 資料庫搵到 ${matches.length} 間相關餐廳（受目前篩選或工作模式隱藏）</div>
          <div class="ai-rest-match-list">${previewItems}</div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px;">
            <button id="btn-reset-meal-filters" class="btn btn-primary btn-block tactile-btn" type="button">
              🔓 重設篩選即刻睇
            </button>
            <button id="btn-open-ai-from-empty" class="btn btn-soft btn-sm tactile-btn" type="button">
              ✨ 唔係呢間？用 AI 查「${escapeHtml(q)}」
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="glass-card section-card ai-rest-notfound">
        <img src="./assets/kirby/hd/question.gif" alt="搵唔到" style="width:70px;height:60px;object-fit:contain;margin:0 auto 2px;" />
        <div style="font-size:0.9rem;font-weight:900;">🔍 資料庫暫時搵唔到「${escapeHtml(q)}」</div>
        <div style="font-size:0.75rem;color:var(--text-sub);line-height:1.5;font-weight:700;">
          想唔想叫卡比 AI 幫你查下呢間餐廳嘅健康減脂推薦菜式，仲可以一鍵加入資料庫同步到 Google Sheet！
        </div>
        <input id="inline-ai-rest-hint" class="text-input" type="text" placeholder="選填：菜式或分店提示（例：米線／希慎）" />
        <div style="display:flex;flex-direction:column;gap:7px;">
          <button id="btn-inline-ai-lookup" class="btn btn-primary btn-block tactile-btn" type="button">
            ✨ 用卡比 AI 查健康減脂攻略
          </button>
          <button id="btn-reset-meal-filters" class="btn btn-soft btn-sm tactile-btn" type="button">
            重設篩選
          </button>
        </div>
      </div>
    `;
  }

  return `
    <div class="glass-card section-card" style="text-align:center;padding:24px 16px;">
      <img src="./assets/kirby/hd/question.gif" alt="搵唔到" style="width:76px;height:66px;object-fit:contain;margin:0 auto 8px;" />
      <div style="font-size:0.86rem;font-weight:900;">呢個條件暫時冇合適餐廳～</div>
      <div style="font-size:0.74rem;color:var(--text-sub);margin:4px 0 10px;">試下轉返「全菜式」或「全銅鑼灣」，或者用 AI 查新餐廳加入總庫！</div>
      <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
        <button id="btn-reset-meal-filters" class="btn btn-soft btn-sm tactile-btn" type="button">重設篩選條件</button>
        <button id="btn-open-ai-from-empty" class="btn btn-cyan btn-sm tactile-btn" type="button">✨ AI 查新餐廳</button>
      </div>
    </div>
  `;
}

function bindEmptyStateButtons(root, container, ctx) {
  const { openModal, closeModal } = ctx;
  root.querySelector('#btn-reset-meal-filters')?.addEventListener('click', () => {
    playPop();
    const q = uiFilter.search.trim();
    if (q) {
      const { matches } = searchExistingRestaurants(q);
      if (matches.length > 0) {
        uiFilter.mealType = 'all';
        uiFilter.cuisine = 'all';
        uiFilter.area = 'all';
        uiFilter.onlyFavorites = false;
        const st = getState();
        const currentMode = st.today.work_mode || 'office';
        if (matches.every((m) => isItemBlacklisted(m, st))) {
          uiFilter.showBlacklisted = true;
        }
        if (!matches.some((m) => m.work_mode === currentMode)) {
          setWorkMode(matches[0].work_mode === 'wfh' ? 'wfh' : 'office');
          return;
        }
        renderMealPicker(container, ctx);
        return;
      }
    }
    uiFilter.mealType = 'all';
    uiFilter.cuisine = 'all';
    uiFilter.area = 'all';
    uiFilter.search = '';
    uiFilter.onlyFavorites = false;
    uiFilter.showBlacklisted = false;
    renderMealPicker(container, ctx);
  });

  root.querySelector('#btn-inline-ai-lookup')?.addEventListener('click', () => {
    playPop();
    const q = uiFilter.search.trim();
    const hint = root.querySelector('#inline-ai-rest-hint')?.value.trim() || '';
    openAiRestaurantLookupModal(openModal, closeModal, q, hint, true);
  });

  root.querySelector('#btn-open-ai-from-empty')?.addEventListener('click', () => {
    playPop();
    openAiRestaurantLookupModal(openModal, closeModal, uiFilter.search.trim(), '', false);
  });
}

function renderExplorePanel(container, switcherHtml, { openModal, closeModal, openFlashcard, closeFlashcard }) {
  const state = getState();
  const payload = getRestaurantsPayload() || {};
  const workMode = state.today.work_mode || 'office';
  const list = getFilteredRestaurants();
  const snacks = Array.isArray(payload.afternoon_snacks) ? payload.afternoon_snacks : [];
  const rawPlateRule = (payload.daily_targets && payload.daily_targets.plate_rule) || '';
  const plateRule = /[^\x00-\x7F]/.test(rawPlateRule)
    ? rawPlateRule
    : '每餐 2 份蔬菜（拳頭大×2）＋ 1 份瘦蛋白（手掌大）＋ 1 份低 GI 澱粉（晚餐減半）';

  const cuisines = ['all', '日式', '沙律/Poke', '茶記/燒味', '越式', '快手輕食', '屋企快煮'];
  const areas = ['all', 'Sogo', '希慎', '時代廣場', '利園', '銅鑼灣'];

  container.innerHTML = `
    ${switcherHtml}

    <!-- Phase 4: AI Photo Calorie Estimation CTA -->
    <section class="glass-card section-card" style="padding:12px 14px;background:linear-gradient(135deg, rgba(255, 92, 161, 0.14), rgba(38, 215, 232, 0.14));border:1.5px solid var(--glass-border-strong);box-shadow:var(--neon-glow-pink);">
      <button id="btn-open-photo-calorie" class="btn btn-primary btn-block tactile-btn" type="button" style="font-size:0.9rem;padding:11px 14px;">
        📸 AI 影相估卡路里
      </button>
      <div style="font-size:0.71rem;color:var(--text-sub);font-weight:700;text-align:center;margin-top:6px;">
        影低今餐相片即用 Gemini Vision 估算熱量＆蛋白質，微調後一鍵記低！
      </div>
    </section>

    <!-- Work Mode Switcher -->
    <section class="glass-card section-card">
      <div class="section-head">
        <h2 class="section-title">📍 今日模式與餐單篩選</h2>
        <span class="tag-badge">已載入 ${getAllRestaurants().length} 個選項</span>
      </div>
      <div class="work-mode-grid">
        <button id="btn-mode-office" class="work-mode-btn tactile-btn ${workMode === 'office' ? 'is-active' : ''}" type="button">
          <span style="font-size:1.45rem;">🏢</span>
          <div>
            <div style="font-size:0.8rem;font-weight:900;">返銅鑼灣 Office</div>
            <div style="font-size:0.68rem;color:var(--text-sub);">Sogo / 希慎 / 時代 / 利園</div>
          </div>
        </button>
        <button id="btn-mode-wfh" class="work-mode-btn tactile-btn ${workMode === 'wfh' ? 'is-active' : ''}" type="button">
          <span style="font-size:1.45rem;">🏠</span>
          <div>
            <div style="font-size:0.8rem;font-weight:900;">WFH 屋企快煮</div>
            <div style="font-size:0.68rem;color:var(--text-sub);">15 分鐘少油高蛋白</div>
          </div>
        </button>
      </div>
    </section>

    <!-- Meal Type + Inhale + Quick Custom Log + AI Lookup -->
    <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:9px;">
      <div class="chip-row">
        ${[
          ['all', '🍽️ 全部'],
          ['breakfast', '🌅 早餐'],
          ['lunch', '☀️ 午餐'],
          ['dinner', '🌙 晚餐']
        ].map(([val, label]) => `
          <button class="chip tactile-btn ${uiFilter.mealType === val ? 'is-active' : ''}" data-meal-type="${val}" type="button">${label}</button>
        `).join('')}
      </div>

      <div class="chip-row">
        ${cuisines.map((c) => `
          <button class="chip tactile-btn ${uiFilter.cuisine === c ? 'is-active' : ''}" data-cuisine="${escapeHtml(c)}" type="button">
            ${c === 'all' ? '全菜式' : escapeHtml(c)}
          </button>
        `).join('')}
      </div>

      ${workMode === 'office' ? `
        <div class="chip-row">
          ${areas.map((a) => `
            <button class="chip tactile-btn ${uiFilter.area === a ? 'is-active' : ''}" data-area="${escapeHtml(a)}" type="button">
              ${a === 'all' ? '📍 全銅鑼灣' : escapeHtml(a)}
            </button>
          `).join('')}
        </div>
      ` : ''}

      <div class="search-row">
        <input id="meal-search-input" class="text-input" type="search" placeholder="搜尋餐廳、菜式或點餐口訣…" value="${escapeHtml(uiFilter.search)}" />
        <button id="btn-filter-fav" class="chip tactile-btn ${uiFilter.onlyFavorites ? 'is-active' : ''}" type="button">⭐ 收藏</button>
        <button id="btn-filter-blacklist" class="chip tactile-btn ${uiFilter.showBlacklisted ? 'is-active' : ''}" type="button">🚫</button>
      </div>

      <div style="display:grid;grid-template-columns:1.25fr 1fr;gap:8px;">
        <button id="btn-inhale-pick" class="btn btn-primary tactile-btn" type="button">
          🌀 卡比吸入抽餐！
        </button>
        <button id="btn-custom-meal" class="btn btn-soft tactile-btn" type="button">
          ➕ 自訂記餐 / 聚餐
        </button>
      </div>

      <button id="btn-ai-lookup-open" class="btn btn-cyan btn-block tactile-btn" type="button">
        ✨ AI 查新餐廳（自動查菜單 · 計卡路里 · 同步總庫）
      </button>
    </section>

    <!-- Filtered Restaurant Cards -->
    <section id="restaurants-list" style="display:flex;flex-direction:column;gap:10px;">
      ${list.length === 0
        ? renderEmptyOrNotFoundCard(uiFilter.search)
        : list.map((r) => renderRestaurantCard(r, state)).join('')}
    </section>

    <!-- Afternoon Snacks & 211 Plate Guide -->
    <section class="glass-card section-card">
      <div class="section-head" style="margin-bottom:6px;">
        <h3 class="section-title" style="font-size:0.86rem;">🍎 下午茶救星（100–150 kcal）</h3>
        <span class="tag-badge mint">防晚餐暴食</span>
      </div>
      <div class="chip-row">
        ${snacks.map((sn) => `<span class="tag-badge" style="font-weight:700;">${escapeHtml(sn)}</span>`).join('')}
      </div>
      <div style="margin-top:10px;padding-top:9px;border-top:1px dashed var(--glass-border);font-size:0.74rem;color:var(--text-sub);font-weight:700;">
        🍽️ <strong>211 餐盤法則：</strong>${escapeHtml(plateRule)}
      </div>
    </section>
  `;

  const ctx = { openModal, closeModal, openFlashcard, closeFlashcard };
  bindSwitcherButtons(container, ctx);

  // Work mode events
  container.querySelector('#btn-mode-office')?.addEventListener('click', () => {
    playPop();
    uiFilter.area = 'all';
    setWorkMode('office');
  });
  container.querySelector('#btn-mode-wfh')?.addEventListener('click', () => {
    playPop();
    uiFilter.area = 'all';
    setWorkMode('wfh');
  });

  // Filters
  container.querySelectorAll('[data-meal-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      uiFilter.mealType = btn.getAttribute('data-meal-type');
      renderMealPicker(container, ctx);
    });
  });

  container.querySelectorAll('[data-cuisine]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      uiFilter.cuisine = btn.getAttribute('data-cuisine');
      renderMealPicker(container, ctx);
    });
  });

  container.querySelectorAll('[data-area]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      uiFilter.area = btn.getAttribute('data-area');
      renderMealPicker(container, ctx);
    });
  });

  const searchInput = container.querySelector('#meal-search-input');
  searchInput?.addEventListener('input', (e) => {
    uiFilter.search = e.target.value;
    const listWrap = container.querySelector('#restaurants-list');
    if (listWrap) {
      const filtered = getFilteredRestaurants();
      listWrap.innerHTML = filtered.length === 0
        ? renderEmptyOrNotFoundCard(uiFilter.search)
        : filtered.map((r) => renderRestaurantCard(r, getState())).join('');
      bindCardButtons(listWrap, { openFlashcard, closeFlashcard });
      bindEmptyStateButtons(listWrap, container, ctx);
    }
  });

  container.querySelector('#btn-filter-fav')?.addEventListener('click', () => {
    playPop();
    uiFilter.onlyFavorites = !uiFilter.onlyFavorites;
    renderMealPicker(container, ctx);
  });

  container.querySelector('#btn-filter-blacklist')?.addEventListener('click', () => {
    playPop();
    uiFilter.showBlacklisted = !uiFilter.showBlacklisted;
    renderMealPicker(container, ctx);
  });

  container.querySelector('#btn-inhale-pick')?.addEventListener('click', () => {
    openInhalePickerModal(openModal, closeModal, openFlashcard, closeFlashcard);
  });

  container.querySelector('#btn-custom-meal')?.addEventListener('click', () => {
    playPop();
    openCustomMealModal(openModal, closeModal);
  });

  container.querySelector('#btn-ai-lookup-open')?.addEventListener('click', () => {
    playPop();
    openAiRestaurantLookupModal(openModal, closeModal, uiFilter.search.trim(), '', false);
  });

  container.querySelector('#btn-open-photo-calorie')?.addEventListener('click', () => {
    playPop();
    openPhotoCalorieModal(openModal, closeModal, () => {
      renderMealPicker(container, ctx);
    });
  });

  bindEmptyStateButtons(container, container, ctx);
  bindCardButtons(container, { openFlashcard, closeFlashcard });
}

function renderReviewPanel(container, switcherHtml, ctx) {
  const { openFlashcard, closeFlashcard } = ctx;
  const state = getState();
  const all = getAllRestaurants();

  const favoriteItems = all.filter((r) => state.favorite_ids.includes(r.id));
  const blacklistedItems = all.filter((r) => isItemBlacklisted(r, state));
  const logs = [...(state.behavior_logs || [])].sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));

  let subContentHtml = '';
  if (uiFilter.reviewSubTab === 'favorites') {
    subContentHtml = favoriteItems.length === 0
      ? `
        <div class="glass-card section-card" style="text-align:center;padding:24px 16px;">
          <div style="font-size:2rem;margin-bottom:6px;">⭐</div>
          <div style="font-size:0.86rem;font-weight:900;">暫時未有收藏愛店</div>
          <div style="font-size:0.74rem;color:var(--text-sub);margin-top:4px;">喺「探索餐單」撳一下餐廳卡右上角嘅 ☆，就可以快速收藏銅鑼灣／WFH 心水食店！</div>
        </div>
      `
      : favoriteItems.map((r) => {
          const hasMap = isSafeHttpUrl(r.map_url);
          const modeLabel = r.work_mode === 'wfh' ? '🏠 WFH' : '🏢 銅鑼灣';
          return `
            <article class="glass-card meal-card" data-fav-id="${escapeHtml(r.id)}">
              <div class="meal-card-top">
                <div class="ability-sprite-box">
                  <img src="${getAbilityPath(r.ability_key)}" alt="${escapeHtml(r.cuisine_type)}" class="pixel-sprite" />
                </div>
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                    <h3 class="meal-card-title">${escapeHtml(r.name)}</h3>
                    <span class="tag-badge cyan" style="flex-shrink:0;">${modeLabel}</span>
                  </div>
                  <div class="meal-meta-row">
                    <span class="tag-badge">${escapeHtml(r.cuisine_type)}</span>
                    <span class="tag-badge gold">${r.est_kcal} kcal · ${r.est_protein_g}g 蛋白</span>
                  </div>
                </div>
              </div>
              <p class="meal-dish-text">🍱 ${escapeHtml(r.recommended_dish)}</p>
              <div class="meal-tip-box">💡 點餐口訣：${escapeHtml(r.order_tip)}</div>
              <div class="review-fav-actions">
                <button class="btn btn-primary btn-sm tactile-btn" data-action="log-meal" data-id="${escapeHtml(r.id)}" type="button">
                  ✅ 記低呢餐
                </button>
                <button class="btn btn-soft btn-sm tactile-btn" data-action="flashcard" data-id="${escapeHtml(r.id)}" type="button">
                  🗣️ 準備落單
                </button>
                ${hasMap ? `
                  <a href="${escapeHtml(r.map_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-cyan btn-sm tactile-btn">
                    📍 地圖
                  </a>
                ` : `
                  <span class="btn btn-soft btn-sm" style="opacity:0.65;cursor:default;">📍 ${escapeHtml(r.area_zone || '屋企快煮')}</span>
                `}
                <button class="btn btn-danger btn-sm tactile-btn" data-action="fav" data-id="${escapeHtml(r.id)}" type="button">
                  取消收藏
                </button>
              </div>
            </article>
          `;
        }).join('');
  } else if (uiFilter.reviewSubTab === 'blacklisted') {
    subContentHtml = blacklistedItems.length === 0
      ? `
        <div class="glass-card section-card" style="text-align:center;padding:24px 16px;">
          <div style="font-size:2rem;margin-bottom:6px;">🚫</div>
          <div style="font-size:0.86rem;font-weight:900;">避雷名單暫時係空的</div>
          <div style="font-size:0.74rem;color:var(--text-sub);margin-top:4px;">遇到伏店或者唔想再抽中嘅餐廳，可以撳 🚫 加入避雷名單！</div>
        </div>
      `
      : blacklistedItems.map((r) => {
          const modeLabel = r.work_mode === 'wfh' ? '🏠 WFH' : '🏢 銅鑼灣';
          return `
            <article class="glass-card meal-card" data-black-id="${escapeHtml(r.id)}">
              <div class="meal-card-top">
                <div class="ability-sprite-box">
                  <img src="${getAbilityPath(r.ability_key)}" alt="${escapeHtml(r.cuisine_type)}" class="pixel-sprite" />
                </div>
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                    <h3 class="meal-card-title">${escapeHtml(r.name)}</h3>
                    <span class="tag-badge" style="flex-shrink:0;">${modeLabel}</span>
                  </div>
                  <div class="meal-meta-row">
                    <span class="tag-badge">${escapeHtml(r.cuisine_type)}</span>
                    <span class="tag-badge cyan">📍 ${escapeHtml(r.area_zone)}</span>
                    <span class="tag-badge gold">${r.est_kcal} kcal</span>
                  </div>
                </div>
              </div>
              <button class="btn btn-cyan btn-sm btn-block tactile-btn" data-action="blacklist" data-id="${escapeHtml(r.id)}" type="button">
                ♻️ 移出避雷名單
              </button>
            </article>
          `;
        }).join('');
  } else {
    subContentHtml = logs.length === 0
      ? `
        <div class="glass-card section-card" style="text-align:center;padding:24px 16px;">
          <div style="font-size:2rem;margin-bottom:6px;">🧾</div>
          <div style="font-size:0.86rem;font-weight:900;">暫時未有飲食＆操作紀錄</div>
          <div style="font-size:0.74rem;color:var(--text-sub);margin-top:4px;">記低餐點、飲水、摸摸卡比或換造型都會自動記喺度～</div>
        </div>
      `
      : logs.map((log, idx) => {
          const icon = getBehaviorIcon(log.event_type);
          const timeStr = formatBehaviorTime(log.timestamp);
          const delta = Number(log.delta_coins || 0);
          const deltaBadge = delta > 0
            ? `<span class="history-delta pos">+${delta}⭐</span>`
            : (delta < 0 ? `<span class="history-delta neg">${delta}⭐</span>` : '');
          const isMealLogged = log.event_type === 'meal_logged';
          return `
            <div class="glass-card history-log-card">
              <div class="history-log-top">
                <div class="history-log-left">
                  <span class="history-log-icon">${icon}</span>
                  <div style="min-width:0;flex:1;">
                    <div style="font-size:0.8rem;font-weight:900;word-break:break-word;">${escapeHtml(log.target_name || log.event_type)}</div>
                    <div style="font-size:0.68rem;color:var(--text-sub);margin-top:2px;">
                      ${escapeHtml(timeStr)}${log.detail ? ` · ${escapeHtml(log.detail)}` : ''}
                    </div>
                  </div>
                </div>
                ${deltaBadge}
              </div>
              ${isMealLogged ? `
                <button class="btn btn-soft btn-sm tactile-btn" data-replay-log-idx="${idx}" type="button" style="align-self:flex-end;">
                  🔁 再食一次
                </button>
              ` : ''}
            </div>
          `;
        }).join('');
  }

  container.innerHTML = `
    ${switcherHtml}

    <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
      <div class="section-head" style="margin-bottom:0;">
        <h2 class="section-title">📌 我的清單＆操作紀錄</h2>
        <span class="tag-badge gold">跨 Office / WFH</span>
      </div>
      <div class="review-subtabs" role="tablist">
        <button class="review-subtab-btn tactile-btn ${uiFilter.reviewSubTab === 'favorites' ? 'is-active' : ''}" data-review-subtab="favorites" type="button">
          ⭐ 已收藏愛店 (${favoriteItems.length})
        </button>
        <button class="review-subtab-btn tactile-btn ${uiFilter.reviewSubTab === 'blacklisted' ? 'is-active' : ''}" data-review-subtab="blacklisted" type="button">
          🚫 避雷名單 (${blacklistedItems.length})
        </button>
        <button class="review-subtab-btn tactile-btn ${uiFilter.reviewSubTab === 'history' ? 'is-active' : ''}" data-review-subtab="history" type="button">
          🧾 飲食＆操作紀錄 (${logs.length})
        </button>
      </div>
    </section>

    <section id="review-panel-list" style="display:flex;flex-direction:column;gap:10px;">
      ${subContentHtml}
    </section>
  `;

  bindSwitcherButtons(container, ctx);

  container.querySelectorAll('[data-review-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      uiFilter.reviewSubTab = btn.getAttribute('data-review-subtab');
      renderMealPicker(container, ctx);
    });
  });

  bindCardButtons(container, { openFlashcard, closeFlashcard });

  container.querySelectorAll('[data-replay-log-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-replay-log-idx'));
      const logEntry = logs[idx];
      const meal = resolveReplayMealFromLog(logEntry);
      if (!meal) return;
      logMeal(meal);
      playChime();
      emitConfetti(14);
    });
  });
}

function bindSwitcherButtons(container, ctx) {
  container.querySelector('#btn-tab2-explore')?.addEventListener('click', () => {
    if (uiFilter.panelMode === 'explore') return;
    playPop();
    uiFilter.panelMode = 'explore';
    renderMealPicker(container, ctx);
  });
  container.querySelector('#btn-tab2-review')?.addEventListener('click', () => {
    if (uiFilter.panelMode === 'review') return;
    playPop();
    uiFilter.panelMode = 'review';
    renderMealPicker(container, ctx);
  });
}

function renderRestaurantCard(r, state) {
  const isFav = state.favorite_ids.includes(r.id);
  const isBlack = state.blacklisted_ids.includes(r.id);
  const stars = '⭐'.repeat(Math.min(5, Math.max(1, Number(r.diet_score || 4))));
  const spritePath = getAbilityPath(r.ability_key);

  return `
    <article class="glass-card meal-card" data-restaurant-id="${escapeHtml(r.id)}">
      <div class="meal-card-top">
        <div class="ability-sprite-box">
          <img src="${spritePath}" alt="${escapeHtml(r.cuisine_type)}" class="pixel-sprite" />
        </div>
        <div style="flex:1;min-width:0;">
          <h3 class="meal-card-title">${escapeHtml(r.name)}</h3>
          <div class="meal-meta-row">
            <span class="tag-badge">${escapeHtml(r.cuisine_type)}</span>
            <span class="tag-badge cyan">📍 ${escapeHtml(r.area_zone)}</span>
            <span class="tag-badge gold">${r.est_kcal} kcal · ${r.est_protein_g}g 蛋白</span>
          </div>
          <div style="font-size:0.69rem;color:var(--text-sub);margin-top:4px;">減脂友善：${stars}</div>
        </div>
      </div>

      <p class="meal-dish-text">🍱 ${escapeHtml(r.recommended_dish)}</p>
      <div class="meal-tip-box">💡 點餐口訣：${escapeHtml(r.order_tip)}</div>

      <div class="meal-actions-row">
        <button class="btn btn-primary btn-sm tactile-btn" data-action="log-meal" data-id="${escapeHtml(r.id)}" type="button">
          ✅ 記低呢餐 (+15⭐)
        </button>
        <button class="btn btn-soft btn-sm tactile-btn" data-action="flashcard" data-id="${escapeHtml(r.id)}" type="button">
          🗣️ 準備落單
        </button>
        <button class="icon-btn tactile-btn" data-action="fav" data-id="${escapeHtml(r.id)}" type="button" aria-label="收藏" title="收藏愛店">
          ${isFav ? '⭐' : '☆'}
        </button>
        <button class="icon-btn tactile-btn" data-action="blacklist" data-id="${escapeHtml(r.id)}" type="button" aria-label="避雷" title="避雷">
          ${isBlack ? '♻️' : '🚫'}
        </button>
      </div>
    </article>
  `;
}

function bindCardButtons(root, { openFlashcard, closeFlashcard }) {
  const all = getAllRestaurants();
  root.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      const item = all.find((x) => x.id === id);
      if (!item) return;

      if (action === 'log-meal') {
        logMeal({
          restaurant_id: item.id,
          title: item.name,
          cuisine: item.cuisine_type,
          kcal: item.est_kcal,
          protein: item.est_protein_g,
          is_heavy: Number(item.est_kcal) > 650
        });
        playChime();
        emitConfetti(14);
      } else if (action === 'flashcard') {
        playPop();
        showOrderingFlashcard(item, openFlashcard, closeFlashcard);
      } else if (action === 'fav') {
        playPop();
        toggleFavoriteRestaurant(id);
      } else if (action === 'blacklist') {
        playPop();
        toggleBlacklistRestaurant(id);
      }
    });
  });
}

function showOrderingFlashcard(r, openFlashcard, closeFlashcard) {
  const hasMap = isSafeHttpUrl(r.map_url);
  openFlashcard(`
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
      <span class="tag-badge gold">🗣️ 排隊落單大字小抄卡</span>
      <button id="btn-close-flashcard" class="icon-btn tactile-btn" style="background:rgba(255,255,255,0.2);color:#fff;" type="button">✕</button>
    </div>
    <div>
      <h2 style="margin:0;font-size:1.28rem;font-weight:900;">${escapeHtml(r.name)}</h2>
      <div style="font-size:0.82rem;opacity:0.85;margin-top:4px;">${escapeHtml(r.address || r.area_zone)}</div>
    </div>
    <div style="font-size:0.9rem;font-weight:800;line-height:1.45;">
      推薦菜式：${escapeHtml(r.recommended_dish)}<br />
      <span style="color:#8CF5FF;">約 ${r.est_kcal} kcal ｜ 蛋白質 ${r.est_protein_g}g</span>
    </div>
    <div class="flashcard-tip-big">
      ${escapeHtml(r.order_tip)}
    </div>
    <div style="display:flex;gap:8px;">
      ${hasMap ? `
        <a href="${escapeHtml(r.map_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-cyan tactile-btn" style="flex:1;">
          📍 Google Maps 導航
        </a>
      ` : ''}
      <button id="btn-flashcard-log" class="btn btn-primary tactile-btn" style="flex:1;" type="button">
        ✅ 記低呢餐 (+15⭐)
      </button>
    </div>
  `);

  document.getElementById('btn-close-flashcard')?.addEventListener('click', () => {
    playPop();
    closeFlashcard();
  });
  document.getElementById('btn-flashcard-log')?.addEventListener('click', () => {
    logMeal({
      restaurant_id: r.id,
      title: r.name,
      cuisine: r.cuisine_type,
      kcal: r.est_kcal,
      protein: r.est_protein_g,
      is_heavy: Number(r.est_kcal) > 650
    });
    playChime();
    emitConfetti(16);
    closeFlashcard();
  });
}

function resolveInhalePool() {
  const filtered = getFilteredRestaurants();
  if (filtered.length > 0) return filtered;
  const stateNow = getState();
  const mode = stateNow.today.work_mode || 'office';
  return getAllRestaurants().filter((r) => {
    if (r.work_mode !== mode) return false;
    return !isItemBlacklisted(r, stateNow);
  });
}

function openInhalePickerModal(openModal, closeModal, openFlashcard, closeFlashcard) {
  const validPool = resolveInhalePool();
  if (validPool.length === 0) return;

  cancelInhalePicker();
  const sessionId = inhaleSessionId;

  playInhale();
  openModal('🌀 卡比吸入變身抽餐！', `
    <div style="text-align:center;padding:12px 6px;">
      <img src="./assets/kirby/hd/inhale.gif" alt="卡比吸入中" class="kirby-inhale-pulse" style="width:132px;height:106px;object-fit:contain;margin:0 auto;" />
      <div style="font-size:0.92rem;font-weight:900;margin-top:8px;color:var(--pink-deep);">呼嚕呼嚕——卡比幫你吸入緊今日最好食嘅減脂餐！</div>
    </div>
  `);

  inhaleTimeoutId = setTimeout(() => {
    inhaleTimeoutId = null;
    const modalRootEl = document.getElementById('modal-root');
    if (sessionId !== inhaleSessionId || !modalRootEl || modalRootEl.classList.contains('is-hidden')) {
      return;
    }

    const latestPool = resolveInhalePool();
    if (latestPool.length === 0) return;
    const chosen = latestPool[Math.floor(Math.random() * latestPool.length)];
    playChime();
    emitConfetti(18);
    openModal('✨ 卡比變身推薦結果！', `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <img src="${getAbilityPath(chosen.ability_key)}" alt="" class="pixel-sprite" style="width:52px;height:52px;object-fit:contain;" />
          <div>
            <div style="font-size:1rem;font-weight:900;">${escapeHtml(chosen.name)}</div>
            <div style="font-size:0.75rem;color:var(--pink-deep);font-weight:800;">${chosen.est_kcal} kcal ｜ 蛋白質 ${chosen.est_protein_g}g ｜ ${escapeHtml(chosen.area_zone)}</div>
          </div>
        </div>
        <div style="background:var(--chip-bg);padding:10px;border-radius:14px;font-size:0.8rem;font-weight:700;line-height:1.5;">
          🍱 ${escapeHtml(chosen.recommended_dish)}<br /><br />
          💡 ${escapeHtml(chosen.order_tip)}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button id="btn-inhale-again" class="btn btn-soft tactile-btn" type="button">🔄 再吸一次</button>
          <button id="btn-inhale-flashcard" class="btn btn-cyan tactile-btn" type="button">🗣️ 準備落單</button>
        </div>
        <button id="btn-inhale-confirm" class="btn btn-primary btn-block tactile-btn" type="button">
          ✅ 決定食呢間並記餐 (+15⭐)
        </button>
      </div>
    `);

    document.getElementById('btn-inhale-again')?.addEventListener('click', () => {
      openInhalePickerModal(openModal, closeModal, openFlashcard, closeFlashcard);
    });
    document.getElementById('btn-inhale-flashcard')?.addEventListener('click', () => {
      playPop();
      closeModal();
      showOrderingFlashcard(chosen, openFlashcard, closeFlashcard);
    });
    document.getElementById('btn-inhale-confirm')?.addEventListener('click', () => {
      logMeal({
        restaurant_id: chosen.id,
        title: chosen.name,
        cuisine: chosen.cuisine_type,
        kcal: chosen.est_kcal,
        protein: chosen.est_protein_g,
        is_heavy: Number(chosen.est_kcal) > 650
      });
      playChime();
      emitConfetti(18);
      closeModal();
    });
  }, 820);
}

function openCustomMealModal(openModal, closeModal) {
  openModal('➕ 自訂記餐 / 聚餐紀錄', `
    <form id="form-custom-meal" style="display:flex;flex-direction:column;gap:10px;">
      <div>
        <label class="form-label" for="custom-meal-title">餐點名稱</label>
        <input id="custom-meal-title" class="text-input" type="text" required placeholder="例如：朋友聚餐打邊爐 / 自備雞胸沙律" />
      </div>
      <div class="waist-form-grid">
        <div>
          <label class="form-label" for="custom-meal-kcal">估算熱量 (kcal)</label>
          <input id="custom-meal-kcal" class="text-input" type="number" min="0" max="3000" required value="520" />
        </div>
        <div>
          <label class="form-label" for="custom-meal-protein">蛋白質 (g)</label>
          <input id="custom-meal-protein" class="text-input" type="number" min="0" max="200" required value="32" />
        </div>
      </div>
      <label class="checkbox-row">
        <input id="custom-meal-heavy" type="checkbox" />
        <span>呢餐比較豐盛／好飽（觸發 2 小時內卡比消滯鏡像）</span>
      </label>
      <button class="btn btn-primary btn-block tactile-btn" type="submit">✅ 儲存記餐 (+15⭐)</button>
    </form>
  `);

  document.getElementById('form-custom-meal')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('custom-meal-title').value.trim();
    const kcal = Number(document.getElementById('custom-meal-kcal').value);
    const protein = Number(document.getElementById('custom-meal-protein').value);
    const is_heavy = document.getElementById('custom-meal-heavy').checked;
    if (!title) return;
    logMeal({ title, cuisine: '自訂', kcal, protein, is_heavy });
    playChime();
    emitConfetti(14);
    closeModal();
  });
}

function openAiRestaurantLookupModal(openModal, closeModal, initialName = '', initialHint = '', autoRun = false) {
  const stateNow = getState();
  const currentMode = stateNow.today.work_mode === 'wfh' ? 'wfh' : 'office';
  const flashCtx = latestMealCtx || {};

  openModal('✨ 卡比 AI 查新餐廳＆減脂攻略', `
    <div style="display:flex;flex-direction:column;gap:12px;">
      <form id="form-ai-lookup-rest" style="display:flex;flex-direction:column;gap:9px;">
        <div>
          <label class="form-label" for="ai-rest-name">餐廳名稱</label>
          <input id="ai-rest-name" class="text-input" type="text" required placeholder="例：譚仔三哥 / 壽司郎 / 屋企蒸魚餐" value="${escapeHtml(initialName)}" />
        </div>
        <div>
          <label class="form-label" for="ai-rest-hint">菜式／分店提示（選填）</label>
          <input id="ai-rest-hint" class="text-input" type="text" placeholder="選填：米線 / 希慎 / 少油高蛋白" value="${escapeHtml(initialHint)}" />
        </div>
        <div>
          <label class="form-label" for="ai-rest-work-mode">模式選擇</label>
          <select id="ai-rest-work-mode" class="text-input">
            <option value="office" ${currentMode === 'office' ? 'selected' : ''}>🏢 銅鑼灣／外食</option>
            <option value="wfh" ${currentMode === 'wfh' ? 'selected' : ''}>🏠 WFH 屋企快煮</option>
          </select>
        </div>
        <button id="btn-run-ai-lookup" class="btn btn-primary btn-block tactile-btn" type="submit">
          🔍 先查資料庫 → 無就問卡比 AI
        </button>
      </form>

      <div id="ai-rest-result-area"></div>
    </div>
  `);

  const formEl = document.getElementById('form-ai-lookup-rest');
  const nameInput = document.getElementById('ai-rest-name');
  const hintInput = document.getElementById('ai-rest-hint');
  const modeSelect = document.getElementById('ai-rest-work-mode');
  const submitBtn = document.getElementById('btn-run-ai-lookup');
  const resultArea = document.getElementById('ai-rest-result-area');

  let lookupSeq = 0;

  const renderFoundInDbResult = (existing) => {
    if (!resultArea || !existing) return;
    const stars = '⭐'.repeat(Math.min(5, Math.max(1, Number(existing.diet_score || 4))));
    const modeLabel = existing.work_mode === 'wfh' ? '🏠 WFH 屋企快煮' : '🏢 銅鑼灣／外食';
    const hasMap = isSafeHttpUrl(existing.map_url);

    resultArea.innerHTML = `
      <div class="ai-rest-result-card">
        <div class="ai-rest-badges">
          <span class="tag-badge mint">✅ 資料庫已經有呢間餐廳（免消耗 AI 額度）！</span>
          <span class="tag-badge cyan">${modeLabel}</span>
        </div>

        <div style="display:flex;align-items:flex-start;gap:10px;">
          <div class="ability-sprite-box">
            <img src="${getAbilityPath(existing.ability_key)}" alt="${escapeHtml(existing.cuisine_type)}" class="pixel-sprite" />
          </div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:0.95rem;font-weight:900;">${escapeHtml(existing.name)}</div>
            <div class="meal-meta-row">
              <span class="tag-badge">${escapeHtml(existing.cuisine_type)}</span>
              <span class="tag-badge cyan">📍 ${escapeHtml(existing.area_zone)}</span>
              <span class="tag-badge gold">${Number(existing.est_kcal || 0)} kcal · ${Number(existing.est_protein_g || 0)}g 蛋白</span>
            </div>
            <div style="font-size:0.7rem;color:var(--text-sub);margin-top:4px;">減脂友善：${stars}</div>
          </div>
        </div>

        <p class="meal-dish-text">🍱 ${escapeHtml(existing.recommended_dish)}</p>
        <div class="meal-tip-box">💡 點餐口訣：${escapeHtml(existing.order_tip)}</div>
        ${existing.address ? `<div style="font-size:0.71rem;color:var(--text-sub);font-weight:700;">📍 ${escapeHtml(existing.address)}</div>` : ''}

        <div class="ai-rest-actions">
          <button id="btn-ai-found-log" class="btn btn-primary btn-block tactile-btn" type="button">
            ✅ 記低呢餐 (+15⭐)
          </button>
          <div style="display:flex;gap:8px;">
            <button id="btn-ai-found-flashcard" class="btn btn-soft btn-sm tactile-btn" style="flex:1;" type="button">
              🗣️ 準備落單
            </button>
            ${hasMap ? `
              <a href="${escapeHtml(existing.map_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-cyan btn-sm tactile-btn" style="flex:1;">
                📍 地圖
              </a>
            ` : ''}
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-ai-found-log')?.addEventListener('click', () => {
      logMeal({
        restaurant_id: existing.id,
        title: existing.name,
        cuisine: existing.cuisine_type,
        kcal: existing.est_kcal,
        protein: existing.est_protein_g,
        is_heavy: Number(existing.est_kcal) > 650
      });
      playChime();
      emitConfetti(14);
      closeModal();
    });

    document.getElementById('btn-ai-found-flashcard')?.addEventListener('click', () => {
      playPop();
      closeModal();
      if (typeof flashCtx.openFlashcard === 'function') {
        showOrderingFlashcard(existing, flashCtx.openFlashcard, flashCtx.closeFlashcard);
      }
    });
  };

  const renderEditableDraftResult = (res) => {
    if (!resultArea) return;
    const r = res.restaurant || res.fallbackDraft;
    if (!r) return;

    let sourceBadgeHtml = '<span class="tag-badge">📱 離線可編輯草稿</span>';
    if (res.grounding_used === true) {
      sourceBadgeHtml = '<span class="tag-badge cyan">🌐 Google 即時搜尋確認</span>';
    } else if (res.status === 'analyzed') {
      sourceBadgeHtml = '<span class="tag-badge">🧠 Gemini AI 知識庫估算</span>';
    } else if (res.status === 'api_key_missing') {
      sourceBadgeHtml = '<span class="tag-badge gold">🔑 後台未設 Key（本機草稿）</span>';
    } else if (res.status === 'offline_draft') {
      sourceBadgeHtml = '<span class="tag-badge gold">📱 離線可編輯草稿</span>';
    }

    const conf = String(res.confidence || 'medium').toLowerCase();
    let confLabel = '中等估算';
    let confClass = 'gold';
    if (conf === 'high') {
      confLabel = '高可信度';
      confClass = 'mint';
    } else if (conf === 'low') {
      confLabel = '建議微調';
      confClass = '';
    }

    const altList = Array.isArray(res.alt_dishes)
      ? res.alt_dishes
          .map((d) => (typeof d === 'string' ? d : (d && (d.dish || d.name || d.recommended_dish || ''))))
          .map((s) => String(s || '').trim())
          .filter(Boolean)
      : [];

    const cuisineOptions = ['日式', '沙律/Poke', '茶記/燒味', '越式', '快手輕食', '屋企快煮'];
    const currentCuisine = String(r.cuisine_type || '').trim() || (r.work_mode === 'wfh' ? '屋企快煮' : '快手輕食');
    if (!cuisineOptions.includes(currentCuisine)) {
      cuisineOptions.unshift(currentCuisine);
    }

    const noteText = res.ok === false
      ? (res.error ? `⚠️ ${res.error}（已準備可編輯草稿供手動微調）` : '已準備可編輯草稿')
      : (res.analysis_note || '');

    resultArea.innerHTML = `
      <div class="ai-rest-result-card">
        <div class="ai-rest-badges">
          ${sourceBadgeHtml}
          <span class="tag-badge ${confClass}">${confLabel}</span>
          ${res.model ? `<span class="tag-badge">${escapeHtml(res.model)}</span>` : ''}
        </div>

        ${noteText ? `<div class="ai-rest-note">${escapeHtml(noteText)}</div>` : ''}

        ${altList.length > 0 ? `
          <div>
            <div class="form-label" style="margin-bottom:4px;">🍽️ 備選減脂菜式（點擊即刻套用）</div>
            <div class="ai-rest-alt-row">
              ${altList.map((dish, idx) => `
                <button class="chip tactile-btn" type="button" data-pick-alt-dish="${escapeHtml(dish)}" data-pick-alt-idx="${idx}">
                  ${escapeHtml(dish)}
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="ai-rest-edit-grid">
          <div class="ai-rest-field-full">
            <label class="form-label" for="ai-edit-name">餐廳名稱</label>
            <input id="ai-edit-name" class="text-input" type="text" required value="${escapeHtml(r.name)}" />
          </div>

          <div class="ai-rest-field-full">
            <label class="form-label" for="ai-edit-dish">推薦減脂菜式</label>
            <input id="ai-edit-dish" class="text-input" type="text" required value="${escapeHtml(r.recommended_dish)}" />
          </div>

          <div>
            <label class="form-label" for="ai-edit-kcal">熱量 (kcal)</label>
            <input id="ai-edit-kcal" class="text-input" type="number" min="100" max="2000" required value="${Number(r.est_kcal || 500)}" />
          </div>

          <div>
            <label class="form-label" for="ai-edit-protein">蛋白質 (g)</label>
            <input id="ai-edit-protein" class="text-input" type="number" min="0" max="150" required value="${Number(r.est_protein_g || 32)}" />
          </div>

          <div>
            <label class="form-label" for="ai-edit-score">減脂評分 (1–5)</label>
            <select id="ai-edit-score" class="text-input">
              ${[5, 4, 3, 2, 1].map((n) => `
                <option value="${n}" ${Number(r.diet_score || 4) === n ? 'selected' : ''}>${'⭐'.repeat(n)} (${n})</option>
              `).join('')}
            </select>
          </div>

          <div>
            <label class="form-label" for="ai-edit-cuisine">菜式分類</label>
            <select id="ai-edit-cuisine" class="text-input">
              ${cuisineOptions.map((c) => `
                <option value="${escapeHtml(c)}" ${currentCuisine === c ? 'selected' : ''}>${escapeHtml(c)}</option>
              `).join('')}
            </select>
          </div>

          <div>
            <label class="form-label" for="ai-edit-meal-type">餐次</label>
            <select id="ai-edit-meal-type" class="text-input">
              <option value="breakfast" ${r.meal_type === 'breakfast' ? 'selected' : ''}>🌅 早餐</option>
              <option value="lunch" ${(!r.meal_type || r.meal_type === 'lunch') ? 'selected' : ''}>☀️ 午餐</option>
              <option value="dinner" ${r.meal_type === 'dinner' ? 'selected' : ''}>🌙 晚餐</option>
            </select>
          </div>

          <div>
            <label class="form-label" for="ai-edit-area">地區</label>
            <input id="ai-edit-area" class="text-input" type="text" value="${escapeHtml(r.area_zone || (r.work_mode === 'wfh' ? 'WFH' : '銅鑼灣'))}" />
          </div>

          <div class="ai-rest-field-full">
            <label class="form-label" for="ai-edit-tip">點餐口訣</label>
            <input id="ai-edit-tip" class="text-input" type="text" value="${escapeHtml(r.order_tip || '')}" />
          </div>
        </div>

        <div class="ai-rest-actions">
          <button id="btn-ai-add-to-db" class="btn btn-primary btn-block tactile-btn" type="button">
            ➕ 加入餐廳總庫並同步 Google Sheet
          </button>
          <button id="btn-ai-log-meal-only" class="btn btn-soft btn-block tactile-btn" type="button">
            ✅ 淨係記低今餐 (+15⭐)
          </button>
        </div>
      </div>
    `;

    resultArea.querySelectorAll('[data-pick-alt-dish]').forEach((chip) => {
      chip.addEventListener('click', () => {
        playPop();
        const idx = Number(chip.getAttribute('data-pick-alt-idx'));
        const dishInput = document.getElementById('ai-edit-dish');
        if (dishInput && altList[idx]) {
          dishInput.value = altList[idx];
        }
      });
    });

    const addBtn = document.getElementById('btn-ai-add-to-db');
    addBtn?.addEventListener('click', async () => {
      const editName = document.getElementById('ai-edit-name')?.value.trim() || '';
      const editDish = document.getElementById('ai-edit-dish')?.value.trim() || '';
      const editKcal = Number(document.getElementById('ai-edit-kcal')?.value);
      const editProtein = Number(document.getElementById('ai-edit-protein')?.value);
      const editScore = Number(document.getElementById('ai-edit-score')?.value);
      const editCuisine = document.getElementById('ai-edit-cuisine')?.value.trim() || '快手輕食';
      const editMealType = document.getElementById('ai-edit-meal-type')?.value || 'lunch';
      const editArea = document.getElementById('ai-edit-area')?.value.trim() || '銅鑼灣';
      const editTip = document.getElementById('ai-edit-tip')?.value.trim() || '';
      const selectedMode = modeSelect ? (modeSelect.value === 'wfh' ? 'wfh' : 'office') : (r.work_mode === 'wfh' ? 'wfh' : 'office');

      if (!editName || !editDish) {
        showToast('請填寫餐廳名稱同推薦減脂菜式');
        return;
      }

      addBtn.disabled = true;
      addBtn.textContent = '⏳ 加入並同步中…';

      const saveRes = await addRestaurantToDatabase({
        ...r,
        name: editName,
        recommended_dish: editDish,
        est_kcal: editKcal,
        est_protein_g: editProtein,
        diet_score: editScore,
        cuisine_type: editCuisine,
        meal_type: editMealType,
        area_zone: selectedMode === 'wfh' ? 'WFH' : editArea,
        work_mode: selectedMode,
        order_tip: editTip
      });

      if (!saveRes || !saveRes.ok) {
        showToast((saveRes && saveRes.error) || '加入餐廳失敗');
        addBtn.disabled = false;
        addBtn.textContent = '➕ 加入餐廳總庫並同步 Google Sheet';
        return;
      }

      playFanfare();
      emitConfetti(22);

      uiFilter.panelMode = 'explore';
      uiFilter.mealType = 'all';
      uiFilter.cuisine = 'all';
      uiFilter.area = 'all';
      uiFilter.onlyFavorites = false;
      uiFilter.showBlacklisted = false;
      uiFilter.search = '';

      const latestState = getState();
      if (saveRes.restaurant && saveRes.restaurant.work_mode !== latestState.today.work_mode) {
        setWorkMode(saveRes.restaurant.work_mode);
      } else if (flashCtx.container) {
        renderMealPicker(flashCtx.container, flashCtx);
      }

      if (saveRes.cloudSynced) {
        showToast('✅ 已加入資料庫並同步至 Google Sheet！');
      } else if (latestState.settings && latestState.settings.gas_url) {
        showToast('📱 已先加入本機資料庫，連線恢復後將自動同步至 Google Sheet！');
      } else {
        showToast('✅ 已加入本機餐廳資料庫！');
      }

      closeModal();
    });

    document.getElementById('btn-ai-log-meal-only')?.addEventListener('click', () => {
      const editName = document.getElementById('ai-edit-name')?.value.trim() || '';
      const editCuisine = document.getElementById('ai-edit-cuisine')?.value.trim() || '自訂';
      const editKcal = Number(document.getElementById('ai-edit-kcal')?.value || 500);
      const editProtein = Number(document.getElementById('ai-edit-protein')?.value || 32);
      if (!editName) {
        showToast('請填寫餐廳名稱');
        return;
      }
      logMeal({
        title: editName,
        cuisine: editCuisine,
        kcal: editKcal,
        protein: editProtein,
        is_heavy: editKcal > 650
      });
      playChime();
      emitConfetti(14);
      closeModal();
    });
  };

  const runLookup = async () => {
    const restName = (nameInput?.value || '').trim();
    const hint = (hintInput?.value || '').trim();
    const workMode = modeSelect?.value === 'wfh' ? 'wfh' : 'office';
    if (!restName) {
      showToast('請先輸入餐廳名稱');
      return;
    }

    lookupSeq += 1;
    const seq = lookupSeq;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '🔍 查詢中…';
    }
    if (resultArea) {
      resultArea.innerHTML = `
        <div class="ai-loading-row">
          <img src="./assets/kirby/hd/hmm.gif" alt="卡比查詢中" style="width:48px;height:42px;object-fit:contain;flex-shrink:0;" />
          <div style="font-size:0.78rem;font-weight:800;color:var(--text-main);">
            卡比幫你查緊菜單同計蛋白質中…
          </div>
        </div>
      `;
    }

    const res = await lookupRestaurantWithAi({
      restaurant_name: restName,
      hint,
      work_mode: workMode,
      area_hint: workMode === 'wfh' ? 'WFH' : '銅鑼灣'
    });

    const latestArea = document.getElementById('ai-rest-result-area');
    if (seq !== lookupSeq || !latestArea) return;

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '🔍 先查資料庫 → 無就問卡比 AI';
    }

    if (res && res.found_in_db && res.existing) {
      playPop();
      renderFoundInDbResult(res.existing);
      return;
    }

    if (res && (res.restaurant || res.fallbackDraft)) {
      playChime();
      renderEditableDraftResult(res);
      return;
    }

    latestArea.innerHTML = `
      <div class="ai-rest-note" style="color:#D9234B;">
        ${escapeHtml((res && res.error) || '查詢失敗，請稍後再試')}
      </div>
    `;
  };

  formEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    playPop();
    runLookup();
  });

  if (autoRun && String(initialName || '').trim()) {
    runLookup();
  }
}

export async function compressMealPhotoFile(file) {
  const MAX_RAW_BYTES = 15 * 1024 * 1024;
  const MAX_LONG_EDGE = 1024;
  const MAX_BASE64_BYTES = 720 * 1024;

  if (!file) {
    throw new Error('請先選擇或拍攝食物相片');
  }
  const rawType = String(file.type || '').toLowerCase();
  if (!rawType.startsWith('image/')) {
    throw new Error('請選擇有效嘅圖片檔案（JPG / PNG / WebP）');
  }
  if (Number(file.size || 0) > MAX_RAW_BYTES) {
    throw new Error('相片原檔超過 15 MB 上限，請揀一張較細嘅相片');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('無法讀取相片內容，請換另一張相片試試'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width || MAX_LONG_EDGE;
    const srcH = img.naturalHeight || img.height || MAX_LONG_EDGE;
    const scale = Math.min(1, MAX_LONG_EDGE / Math.max(srcW, srcH));
    let dstW = Math.max(1, Math.round(srcW * scale));
    let dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('瀏覽器不支援 Canvas 圖片壓縮');
    }

    // Fill white background so transparent PNGs convert cleanly to JPEG and EXIF is stripped
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.drawImage(img, 0, 0, dstW, dstH);

    let quality = 0.86;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    let base64 = dataUrl.split(',')[1] || '';

    while (base64.length >= MAX_BASE64_BYTES && quality > 0.46) {
      quality = Number((quality - 0.08).toFixed(2));
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      base64 = dataUrl.split(',')[1] || '';
    }

    while (base64.length >= MAX_BASE64_BYTES && Math.max(dstW, dstH) > 360) {
      dstW = Math.max(1, Math.round(dstW * 0.8));
      dstH = Math.max(1, Math.round(dstH * 0.8));
      canvas.width = dstW;
      canvas.height = dstH;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, dstW, dstH);
      ctx.drawImage(img, 0, 0, dstW, dstH);
      dataUrl = canvas.toDataURL('image/jpeg', 0.76);
      base64 = dataUrl.split(',')[1] || '';
    }

    if (!base64 || base64.length >= MAX_BASE64_BYTES) {
      throw new Error('壓縮後相片仍然過大，請換另一張食物相片');
    }

    return {
      dataUrl,
      base64,
      mimeType: 'image/jpeg',
      width: dstW,
      height: dstH,
      sizeKb: Math.max(1, Math.round((base64.length * 3) / 4 / 1024))
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function openPhotoCalorieModal(openModal, closeModal, onAfterLog) {
  const stateNow = getState();
  const currentMode = stateNow.today.work_mode === 'wfh' ? 'wfh' : 'office';

  openModal('📸 AI 影相估卡路里', `
    <div style="display:flex;flex-direction:column;gap:11px;">
      <div style="font-size:0.75rem;color:var(--text-sub);font-weight:700;line-height:1.45;">
        影低今餐食物或者從相簿揀一張相，卡比會幫你睇圖估算熱量同蛋白質，微調後一鍵記餐賺 ⭐！
      </div>

      <div>
        <label for="input-meal-photo-file" class="btn btn-primary btn-block tactile-btn">📸 影相／揀食物相片</label>
        <input id="input-meal-photo-file" type="file" accept="image/*" capture="environment" class="is-hidden" />
      </div>

      <div id="photo-calorie-preview-box" class="photo-calorie-preview is-hidden">
        <img id="photo-calorie-preview-img" alt="已選餐點相片預覽" style="width:100%;max-height:210px;object-fit:cover;border-radius:14px;" />
        <div id="photo-calorie-preview-meta" style="font-size:0.7rem;color:var(--text-sub);font-weight:800;margin-top:5px;"></div>
      </div>

      <div>
        <label class="form-label" for="input-photo-meal-note">餐點備註（選填）</label>
        <input id="input-photo-meal-note" class="text-input" type="text" maxlength="160" placeholder="例：少飯走汁／淨係食咗一半／無糖凍檸茶" />
      </div>

      <button id="btn-run-photo-ai" class="btn btn-cyan btn-block tactile-btn" type="button">
        ✨ 開始 AI 估算熱量＆蛋白
      </button>

      <div id="photo-calorie-result-area"></div>
    </div>
  `);

  const fileInput = document.getElementById('input-meal-photo-file');
  const previewBox = document.getElementById('photo-calorie-preview-box');
  const previewImg = document.getElementById('photo-calorie-preview-img');
  const previewMeta = document.getElementById('photo-calorie-preview-meta');
  const noteInput = document.getElementById('input-photo-meal-note');
  const runBtn = document.getElementById('btn-run-photo-ai');
  const resultArea = document.getElementById('photo-calorie-result-area');

  let compressedPhoto = null;
  let estimateSeq = 0;

  const getConfidenceBadgeHtml = (rawConf) => {
    const conf = String(rawConf || 'medium').trim().toLowerCase();
    if (conf === 'high') {
      return '<span class="tag-badge mint">🎯 高信心</span>';
    }
    if (conf === 'low') {
      return '<span class="tag-badge">🔍 建議微調</span>';
    }
    return '<span class="tag-badge gold">⚖️ 中等信心</span>';
  };

  noteInput?.addEventListener('input', () => {
    const rerunNoteEl = document.getElementById('input-photo-rerun-note');
    if (rerunNoteEl && rerunNoteEl.value !== noteInput.value) {
      rerunNoteEl.value = noteInput.value;
    }
  });

  const renderPhotoResultCard = (res) => {
    const targetArea = document.getElementById('photo-calorie-result-area');
    if (!targetArea || !res || !res.estimate) return;
    const est = res.estimate;
    const isRealAi = res.mode === 'ai';
    const stars = '⭐'.repeat(Math.min(5, Math.max(1, Number(est.diet_score || 4))));
    const breakdown = Array.isArray(est.items_breakdown) ? est.items_breakdown : [];
    const currentNote = (noteInput?.value || '').trim().slice(0, 160);

    const cuisineOptions = ['外食自拍', '屋企快煮', '日式', '沙律/Poke', '茶記/燒味', '越式', '快手輕食'];
    const currentCuisine = String(est.cuisine || '').trim() || (currentMode === 'wfh' ? '屋企快煮' : '外食自拍');
    if (!cuisineOptions.includes(currentCuisine)) {
      cuisineOptions.unshift(currentCuisine);
    }

    const modelText = isRealAi && res.model_used
      ? `${res.model_used}${res.fallback_used ? '（備援模型）' : ''}`
      : '';

    targetArea.innerHTML = `
      <div class="photo-calorie-card ai-rest-result-card">
        <div class="ai-rest-badges">
          ${isRealAi
            ? '<span class="tag-badge cyan">✨ Gemini Vision 真實睇圖</span>'
            : '<span class="tag-badge gold">🧪 離線／手動微調預覽</span>'}
          ${isRealAi ? getConfidenceBadgeHtml(est.confidence || res.confidence) : ''}
          ${modelText ? `<span class="tag-badge">${escapeHtml(modelText)}</span>` : ''}
          <span class="tag-badge mint">減脂友善：${stars}</span>
        </div>

        ${!isRealAi && res.notice ? `<div class="ai-rest-note">${escapeHtml(res.notice)}</div>` : ''}

        <div style="display:flex;flex-wrap:wrap;gap:6px;font-size:0.72rem;font-weight:800;color:var(--text-sub);">
          <span class="tag-badge">🍚 碳水約 ${Math.max(0, Math.round(Number(est.est_carbs_g || 0)))}g</span>
          <span class="tag-badge">🥑 脂肪約 ${Math.max(0, Math.round(Number(est.est_fat_g || 0)))}g</span>
        </div>

        ${breakdown.length > 0 ? `
          <div>
            <div class="form-label" style="margin-bottom:4px;">🔍 細項拆解估算</div>
            <div class="photo-calorie-chips" style="display:flex;flex-wrap:wrap;gap:6px;">
              ${breakdown.map((it) => {
                const grams = Math.max(0, Math.round(Number(it.est_grams || 0)));
                const kcalVal = Math.max(0, Math.round(Number(it.est_kcal || 0)));
                const protVal = Math.max(0, Math.round(Number(it.est_protein_g || 0)));
                const gramsLabel = grams > 0 ? `約 ${grams}g · ` : '';
                return `<span class="tag-badge">${escapeHtml(it.name)}（${gramsLabel}${kcalVal} kcal / ${protVal}g）</span>`;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${est.portion_note ? `
          <div style="font-size:0.74rem;color:var(--text-sub);font-weight:700;line-height:1.45;">
            📏 ${escapeHtml(est.portion_note)}
          </div>
        ` : ''}

        ${est.kirby_tip ? `
          <div class="meal-tip-box">💗 卡比貼士：${escapeHtml(est.kirby_tip)}</div>
        ` : ''}

        <div class="ai-rest-edit-grid">
          <div class="ai-rest-field-full">
            <label class="form-label" for="photo-edit-name">餐點名稱</label>
            <input id="photo-edit-name" class="text-input" type="text" maxlength="80" required value="${escapeHtml(est.meal_name)}" />
          </div>

          <div>
            <label class="form-label" for="photo-edit-kcal">估算熱量 (kcal)</label>
            <input id="photo-edit-kcal" class="text-input" type="number" min="0" max="3000" required value="${Math.max(0, Math.round(Number(est.est_kcal ?? 520)))}" />
          </div>

          <div>
            <label class="form-label" for="photo-edit-protein">估算蛋白質 (g)</label>
            <input id="photo-edit-protein" class="text-input" type="number" min="0" max="250" required value="${Math.max(0, Math.round(Number(est.est_protein_g ?? 30)))}" />
          </div>

          <div class="ai-rest-field-full">
            <label class="form-label" for="photo-edit-cuisine">菜式分類</label>
            <select id="photo-edit-cuisine" class="text-input">
              ${cuisineOptions.map((c) => `
                <option value="${escapeHtml(c)}" ${currentCuisine === c ? 'selected' : ''}>${escapeHtml(c)}</option>
              `).join('')}
            </select>
          </div>
        </div>

        <label class="checkbox-row">
          <input id="photo-edit-heavy" type="checkbox" ${est.is_heavy ? 'checked' : ''} />
          <span>呢餐偏飽／較油膩（觸發 2 小時內卡比消滯鏡像）</span>
        </label>

        <div style="display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:12px;background:var(--chip-bg);border:1px dashed var(--glass-border);">
          <label class="form-label" for="input-photo-rerun-note" style="margin-bottom:0;">💬 唔夠準？補充說明後保留原相片重跑</label>
          <input id="input-photo-rerun-note" class="text-input" type="text" maxlength="160" placeholder="例：其實只食咗半碗飯／去皮走汁／係譚仔清湯" value="${escapeHtml(currentNote)}" />
          <button id="btn-rerun-photo-ai" class="btn btn-soft btn-sm btn-block tactile-btn" type="button">
            🔄 補充說明並重新辨識
          </button>
        </div>

        <button id="btn-confirm-photo-meal" class="btn btn-primary btn-block tactile-btn" type="button">
          ✅ 一鍵記低今餐（賺 ⭐）
        </button>
      </div>
    `;

    const rerunNoteInput = document.getElementById('input-photo-rerun-note');
    rerunNoteInput?.addEventListener('input', () => {
      if (noteInput && noteInput.value !== rerunNoteInput.value) {
        noteInput.value = rerunNoteInput.value;
      }
    });

    document.getElementById('btn-rerun-photo-ai')?.addEventListener('click', () => {
      if (rerunNoteInput && noteInput) {
        noteInput.value = rerunNoteInput.value;
      }
      runPhotoEstimate();
    });

    document.getElementById('btn-confirm-photo-meal')?.addEventListener('click', () => {
      const title = document.getElementById('photo-edit-name')?.value.trim() || '';
      const rawKcal = Number(document.getElementById('photo-edit-kcal')?.value);
      const rawProtein = Number(document.getElementById('photo-edit-protein')?.value);
      const cuisine = document.getElementById('photo-edit-cuisine')?.value.trim() || '外食自拍';
      const is_heavy = Boolean(document.getElementById('photo-edit-heavy')?.checked);

      if (!title) {
        showToast('請輸入餐點名稱');
        return;
      }

      const kcal = Number.isFinite(rawKcal) ? Math.min(3000, Math.max(0, Math.round(rawKcal))) : 520;
      const protein = Number.isFinite(rawProtein) ? Math.min(250, Math.max(0, Math.round(rawProtein))) : 30;

      const entry = logMeal({
        title,
        cuisine,
        kcal,
        protein,
        is_heavy
      });

      recordBehavior(
        'meal_photo_logged',
        (entry && entry.id) || `photo_${Date.now()}`,
        title,
        0,
        `${kcal} kcal · ${protein}g 蛋白 · ${cuisine}${isRealAi ? ' · AI睇圖' : ' · 離線微調'}`,
        { persist: true }
      );

      playChime();
      emitConfetti(16);
      closeModal();

      if (typeof onAfterLog === 'function') {
        onAfterLog(entry);
      } else if (latestMealCtx && latestMealCtx.container) {
        renderMealPicker(latestMealCtx.container, latestMealCtx);
      }
    });
  };

  async function runPhotoEstimate() {
    if (!compressedPhoto) {
      showToast('請先影相或揀一張食物相片～');
      return;
    }

    playPop();
    estimateSeq += 1;
    const seq = estimateSeq;
    const note = (noteInput?.value || '').trim().slice(0, 160);

    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = '🔍 卡比睇圖計緊卡路里…';
    }
    const activeRerunBtn = document.getElementById('btn-rerun-photo-ai');
    if (activeRerunBtn) {
      activeRerunBtn.disabled = true;
      activeRerunBtn.textContent = '⏳ 重新辨識中…';
    }
    if (resultArea) {
      resultArea.innerHTML = `
        <div class="ai-loading-row">
          <img src="./assets/kirby/hd/hmm.gif" alt="卡比睇圖中" style="width:48px;height:42px;object-fit:contain;flex-shrink:0;" />
          <div style="font-size:0.78rem;font-weight:800;color:var(--text-main);">
            卡比幫你分析緊相入面嘅食物份量、熱量同蛋白質…
          </div>
        </div>
      `;
    }

    const res = await estimateMealPhotoWithAi({
      image_base64: compressedPhoto.base64,
      mime_type: compressedPhoto.mimeType,
      note,
      work_mode: currentMode
    });

    const latestArea = document.getElementById('photo-calorie-result-area');
    if (seq !== estimateSeq || !latestArea) return;

    if (runBtn) {
      runBtn.disabled = false;
      runBtn.textContent = '✨ 開始 AI 估算熱量＆蛋白';
    }

    if (!res || !res.ok || !res.estimate) {
      latestArea.innerHTML = `
        <div class="ai-rest-note" style="color:#D9234B;">
          ${escapeHtml((res && res.error) || '估算失敗，請重新揀相片試試')}
        </div>
      `;
      return;
    }

    playChime();
    renderPhotoResultCard(res);
  }

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target && e.target.files && e.target.files[0];
    if (!file) return;

    playPop();
    estimateSeq += 1;
    if (previewBox) previewBox.classList.add('is-hidden');
    if (resultArea) resultArea.innerHTML = '';
    compressedPhoto = null;

    try {
      const compressed = await compressMealPhotoFile(file);
      compressedPhoto = compressed;
      if (previewImg) {
        previewImg.src = compressed.dataUrl;
      }
      if (previewMeta) {
        previewMeta.textContent = `已本機壓縮至 ${compressed.width}×${compressed.height} · JPEG 約 ${compressed.sizeKb} KB（已去除 EXIF）`;
      }
      if (previewBox) {
        previewBox.classList.remove('is-hidden');
      }
    } catch (err) {
      compressedPhoto = null;
      showToast((err && err.message) || '圖片處理失敗');
    }
  });

  runBtn?.addEventListener('click', runPhotoEstimate);
}

