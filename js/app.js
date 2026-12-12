// =========================================================
// Kirby Soft-Neon Mobile-First App Entry & Router (Phase 1.5)
// =========================================================

import { SHOP_SKINS, getTodayDateStr } from './config.js';
import {
  initState,
  getState,
  subscribe,
  setManifest,
  setRestaurantsPayload,
  registerToastHandler,
  showToast,
  setActiveTab,
  toggleNightMode,
  isNightModeActive,
  getLevelProgress,
  getEligibleCheerMessages,
  isWeeklySummaryReminderActive,
  setGasUrl,
  syncBundleToGas,
  bootstrapFromGas,
  switchEnvironment,
  clearLocalCacheOnly,
  resetEnvLocalData,
  applyAdminLocalAdjust,
  addLocalCheerMessage,
  resolveKirbyState,
  resolveKirbySprite,
  getPendingSyncCount,
  flushPendingSyncQueue
} from './state.js';
import { getMuted, toggleMuted, playPop, playChime, playFanfare } from './audio.js';
import {
  fetchHealth,
  postAdminVerify,
  postAdminAdjust,
  postAdminSendCheer,
  postAdminResetEnv
} from './api.js';
import { renderKirbyRoom } from './views/kirbyRoom.js';
import { renderMealPicker, cancelInhalePicker } from './views/mealPicker.js';
import { renderTrackerCore } from './views/trackerCore.js';
import { renderProgressAi } from './views/progressAi.js';

let adminSessionPin = '';
let adminDetailsOpen = false;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initNightStarfield() {
  const field = document.getElementById('night-starfield');
  if (!field || field.childElementCount > 0) return;
  for (let i = 0; i < 28; i += 1) {
    const star = document.createElement('span');
    star.className = 'night-star';
    const size = 2 + (i % 3);
    star.style.width = `${size}px`;
    star.style.height = `${size}px`;
    star.style.top = `${(i * 19 + 7) % 92}%`;
    star.style.left = `${(i * 31 + 11) % 96}%`;
    star.style.setProperty('--dur', `${2.2 + (i % 5) * 0.55}s`);
    star.style.setProperty('--delay', `${(i % 4) * 0.6}s`);
    field.appendChild(star);
  }
}

function showToastMessage(msg) {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.textContent = msg;
  stack.appendChild(el);
  while (stack.childElementCount > 3) {
    stack.firstElementChild.remove();
  }
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

// Modal & Flashcard Controllers
const modalRoot = document.getElementById('modal-root');
const modalTitle = document.getElementById('modal-title-heading');
const modalBody = document.getElementById('modal-body');
const flashcardOverlay = document.getElementById('flashcard-overlay');
const flashcardContent = document.getElementById('flashcard-content');

function openModal(title, bodyHtml) {
  if (!modalRoot || !modalTitle || !modalBody) return;
  modalTitle.textContent = title;
  modalBody.innerHTML = bodyHtml;
  modalRoot.classList.remove('is-hidden');
}

function closeModal() {
  cancelInhalePicker();
  if (!modalRoot) return;
  modalRoot.classList.add('is-hidden');
}

function openFlashcard(html) {
  if (!flashcardOverlay || !flashcardContent) return;
  flashcardContent.innerHTML = html;
  flashcardOverlay.classList.remove('is-hidden');
}

function closeFlashcard() {
  if (!flashcardOverlay) return;
  flashcardOverlay.classList.add('is-hidden');
}

function renderAdminToolboxHtml(state) {
  const activeEnv = state.settings.active_env === 'test' ? 'test' : 'prod';
  const isUnlocked = Boolean(adminSessionPin);

  if (!isUnlocked) {
    return `
      <details id="admin-toolbox-details" class="admin-details" ${adminDetailsOpen ? 'open' : ''}>
        <summary class="admin-summary">
          <span>🛠️ 管理員測試與維護工具箱 (Admin)</span>
          <span class="tag-badge">🔒 已鎖定</span>
        </summary>
        <div class="admin-box">
          <div style="font-size:0.72rem;color:var(--text-sub);font-weight:700;line-height:1.45;">
            輸入管理員 PIN 密碼解鎖環境切換（<code>prod</code> ↔ <code>test</code>）、測試補發星星幣／保護盾、派發應援信及安全重置工具。
          </div>
          <div class="search-row">
            <input id="input-admin-pin" class="text-input" type="password" placeholder="輸入管理員密碼" autocomplete="off" />
            <button id="btn-unlock-admin" class="btn btn-primary btn-sm tactile-btn" type="button" style="flex-shrink:0;">🔓 解鎖</button>
          </div>
          <div id="admin-unlock-status" style="font-size:0.72rem;font-weight:800;color:var(--text-sub);"></div>
        </div>
      </details>
    `;
  }

  return `
    <details id="admin-toolbox-details" class="admin-details" open>
      <summary class="admin-summary">
        <span>🛠️ 管理員測試與維護工具箱 (Admin)</span>
        <span class="tag-badge mint">🔓 已解鎖</span>
      </summary>
      <div class="admin-box">
        <div>
          <div class="form-label">1. 雙環境隔離切換（目前：${activeEnv === 'test' ? '🧪 test 測試區' : '🚀 prod 正式區'}）</div>
          <div class="env-switch-grid">
            <button id="btn-env-prod" class="btn btn-sm tactile-btn ${activeEnv === 'prod' ? 'btn-primary' : 'btn-soft'}" type="button">
              🚀 正式區 (prod)
            </button>
            <button id="btn-env-test" class="btn btn-sm tactile-btn ${activeEnv === 'test' ? 'btn-gold' : 'btn-soft'}" type="button">
              🧪 測試區 (test)
            </button>
          </div>
        </div>

        <div style="border-top:1px dashed var(--glass-border);padding-top:8px;">
          <div class="form-label">2. 手動補發 / 測試調整（目標：${escapeHtml(activeEnv)}）</div>
          <input id="admin-adjust-reason" class="text-input" type="text" placeholder="備註原因（例：測試補償 / 特別獎勵）" style="margin-bottom:6px;" />
          <div class="admin-adjust-grid">
            <button class="btn btn-gold btn-sm tactile-btn" data-admin-adjust="coins:100" type="button">+100 ⭐</button>
            <button class="btn btn-gold btn-sm tactile-btn" data-admin-adjust="coins:500" type="button">+500 ⭐</button>
            <button class="btn btn-soft btn-sm tactile-btn" data-admin-adjust="coins:-100" type="button">-100 ⭐</button>
            <button class="btn btn-cyan btn-sm tactile-btn" data-admin-adjust="shields:1" type="button">+1 🛡️</button>
          </div>
        </div>

        <div style="border-top:1px dashed var(--glass-border);padding-top:8px;display:flex;flex-direction:column;gap:6px;">
          <div class="form-label" style="margin-bottom:0;">3. 快速寄出男朋友應援信（目標：${escapeHtml(activeEnv)}）</div>
          <input id="admin-cheer-title" class="text-input" type="text" placeholder="標題（例：💌 男友突擊送你飲杯啡）" />
          <textarea id="admin-cheer-body" class="text-input" rows="2" placeholder="輸入暖心應援信內容…"></textarea>
          <div class="search-row">
            <input id="admin-cheer-coins" class="text-input" type="number" min="0" max="2000" value="50" style="max-width:110px;" />
            <button id="btn-admin-send-cheer" class="btn btn-primary btn-sm tactile-btn" type="button" style="flex:1;">
              📮 寄出應援信（附 ⭐）
            </button>
          </div>
        </div>

        <div style="border-top:1px dashed var(--glass-border);padding-top:8px;display:flex;flex-direction:column;gap:6px;">
          <div class="form-label" style="margin-bottom:0;">4. 安全重置機制</div>
          ${activeEnv === 'test' ? `
            <button id="btn-admin-reset-test" class="btn btn-danger btn-sm btn-block tactile-btn" type="button">
              🧪 清空並重置【測試區 test】雲端＋本機
            </button>
          ` : `
            <div style="font-size:0.7rem;color:#D9234B;font-weight:800;">
              ⚠️ 正式區歸零前會先自動備份。請輸入 <code>RESET-PROD</code> 確認：
            </div>
            <input id="input-prod-reset-confirm" class="text-input" type="text" placeholder="輸入 RESET-PROD" autocomplete="off" />
            <button id="btn-admin-reset-prod" class="btn btn-danger btn-sm btn-block tactile-btn" type="button">
              📦 備份並歸零【正式區 prod】
            </button>
            <div style="font-size:0.68rem;color:var(--text-sub);line-height:1.45;">
              💡 提示：所有 <code>admin_backups</code> 快照亦可隨時於 Google Sheet 選單 <code>🌸 卡比後台管理 &gt; ♻️ 從備份還原正式區 (prod)</code> 一鍵還原。
            </div>
          `}
        </div>
      </div>
    </details>
  `;
}

function openSettingsModal() {
  const state = getState();
  const gasUrl = state.settings.gas_url || '';
  const activeEnv = state.settings.active_env === 'test' ? 'test' : 'prod';
  const lastSynced = state.settings.last_synced_at || '未同步';
  const pendingCount = getPendingSyncCount();

  openModal('⚙️ 系統設定 ＆ 雙環境雲端同步', `
    <div style="display:flex;flex-direction:column;gap:12px;">
      <div style="background:var(--chip-bg);padding:11px;border-radius:14px;font-size:0.75rem;line-height:1.5;color:var(--text-sub);font-weight:700;">
        💡 目前環境：<strong style="color:var(--pink-deep);">${activeEnv === 'test' ? '🧪 測試沙盒 (test)' : '🚀 正式區 (prod)'}</strong>。設定 Google Apps Script Web App URL 後，即可雙向同步餐單收藏、避雷、行為紀錄、腰圍與應援信箱！
      </div>

      <div>
        <label class="form-label" for="input-gas-url">GAS Web App Endpoint URL</label>
        <input id="input-gas-url" class="text-input" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(gasUrl)}" />
      </div>

      <div style="display:grid;grid-template-columns:1.25fr 0.85fr;gap:8px;">
        <button id="btn-save-gas-url" class="btn btn-primary btn-sm tactile-btn" type="button">💾 儲存並從雲端載入</button>
        <button id="btn-test-gas-url" class="btn btn-soft btn-sm tactile-btn" type="button">🔌 測試連線</button>
      </div>

      ${pendingCount > 0 ? `
        <div id="pending-sync-badge" class="tag-badge gold" style="align-self:flex-start;">
          ⏳ 待補送 ${pendingCount} 筆離線寫入
        </div>
      ` : ''}

      <div id="gas-test-result" style="font-size:0.74rem;font-weight:800;color:var(--text-sub);">
        上次同步：${escapeHtml(lastSynced)}（${escapeHtml(activeEnv)}）
      </div>

      <button id="btn-sync-now" class="btn btn-cyan btn-block tactile-btn" type="button">
        ☁️ ${pendingCount > 0 ? `補送離線寫入 (${pendingCount}) 並同步至雲端` : '推送同步至雲端'}
      </button>

      <button id="btn-clear-local-cache" class="btn btn-soft btn-sm btn-block tactile-btn" type="button">
        🔄 僅清除本機快取（唔影響雲端）
      </button>

      ${renderAdminToolboxHtml(state)}
    </div>
  `);

  document.getElementById('admin-toolbox-details')?.addEventListener('toggle', (e) => {
    adminDetailsOpen = Boolean(e.currentTarget.open);
  });

  document.getElementById('btn-save-gas-url')?.addEventListener('click', async () => {
    playPop();
    const val = document.getElementById('input-gas-url').value.trim();
    setGasUrl(val);
    const out = document.getElementById('gas-test-result');
    if (!val) {
      showToast('已切換為純本機離線模式');
      if (out) out.textContent = '目前為本機離線模式';
      return;
    }
    if (out) out.textContent = '⏳ 正在從雲端載入資料…';
    const res = await bootstrapFromGas({ replaceLocalOnEmpty: false });
    if (res && res.ok) {
      if (navigator.onLine !== false && getPendingSyncCount() > 0) {
        await flushPendingSyncQueue();
      }
      playChime();
      showToast('💾 已儲存 URL 並從雲端同步！');
      if (out) out.textContent = `✅ 已從雲端載入（${getState().settings.last_synced_at || '剛才'}）`;
    } else {
      showToast('💾 已儲存 URL，但雲端載入失敗');
      if (out) out.textContent = `⚠️ 雲端載入失敗：${(res && res.error) || '請檢查 URL'}`;
    }
  });

  document.getElementById('btn-test-gas-url')?.addEventListener('click', async () => {
    playPop();
    const val = document.getElementById('input-gas-url').value.trim();
    setGasUrl(val);
    const envNow = getState().settings.active_env || 'prod';
    const out = document.getElementById('gas-test-result');
    if (!val) {
      if (out) out.textContent = '⚠️ 請先輸入 Web App URL';
      return;
    }
    if (out) out.textContent = '⏳ 測試連線中…';
    try {
      const res = await fetchHealth(val, envNow);
      playChime();
      if (out) out.textContent = `✅ 連線成功！${res.service || 'Kirby Diet GAS API'} (${envNow})`;
      await bootstrapFromGas();
    } catch (err) {
      if (out) out.textContent = `❌ 連線失敗：${err.message}`;
    }
  });

  document.getElementById('btn-sync-now')?.addEventListener('click', async () => {
    playPop();
    const val = document.getElementById('input-gas-url').value.trim();
    setGasUrl(val);
    await flushPendingSyncQueue();
    await syncBundleToGas();
    const st = getState();
    const rem = getPendingSyncCount();
    const badgeEl = document.getElementById('pending-sync-badge');
    if (badgeEl) {
      if (rem > 0) {
        badgeEl.textContent = `⏳ 待補送 ${rem} 筆離線寫入`;
      } else {
        badgeEl.remove();
      }
    }
    const syncBtn = document.getElementById('btn-sync-now');
    if (syncBtn) {
      syncBtn.textContent = rem > 0 ? `☁️ 補送離線寫入 (${rem}) 並同步至雲端` : '☁️ 推送同步至雲端';
    }
    const out = document.getElementById('gas-test-result');
    if (out) {
      out.textContent = `上次同步：${st.settings.last_synced_at || '剛才'}（${st.settings.active_env}）`;
    }
  });

  document.getElementById('btn-clear-local-cache')?.addEventListener('click', async () => {
    playPop();
    await clearLocalCacheOnly();
    closeModal();
  });

  // Admin Unlock (Cloud-only verification via PropertiesService)
  document.getElementById('btn-unlock-admin')?.addEventListener('click', async () => {
    playPop();
    const pin = (document.getElementById('input-admin-pin')?.value || '').trim();
    const statusEl = document.getElementById('admin-unlock-status');
    const currentUrl = (document.getElementById('input-gas-url')?.value || getState().settings.gas_url || '').trim();

    if (!pin) {
      if (statusEl) statusEl.textContent = '⚠️ 請輸入管理員密碼';
      return;
    }

    if (!currentUrl) {
      if (statusEl) {
        statusEl.textContent = '⚠️ 為保障安全，管理員驗證只支援雲端後端驗證（PropertiesService）。請先填寫並儲存 GAS Web App URL。';
      }
      return;
    }

    if (statusEl) statusEl.textContent = '⏳ 驗證管理員密碼中…';
    try {
      const res = await postAdminVerify(currentUrl, pin);
      if (res && res.ok !== false && res.valid === true) {
        adminSessionPin = pin;
        adminDetailsOpen = true;
        playChime();
        showToast('🔓 管理員工具箱已解鎖');
        openSettingsModal();
      } else {
        if (statusEl) statusEl.textContent = '❌ 管理員密碼不正確';
      }
    } catch (err) {
      if (statusEl) statusEl.textContent = `❌ 驗證失敗：${err.message}`;
    }
  });

  // Admin: Environment Switcher
  document.getElementById('btn-env-prod')?.addEventListener('click', async () => {
    playPop();
    await switchEnvironment('prod');
    openSettingsModal();
  });

  document.getElementById('btn-env-test')?.addEventListener('click', async () => {
    playPop();
    await switchEnvironment('test');
    openSettingsModal();
  });

  // Admin: Manual Adjustments
  document.querySelectorAll('[data-admin-adjust]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      playPop();
      const spec = btn.getAttribute('data-admin-adjust') || '';
      const [kind, rawAmt] = spec.split(':');
      const amt = Number(rawAmt || 0);
      const deltaCoins = kind === 'coins' ? amt : 0;
      const deltaShields = kind === 'shields' ? amt : 0;
      const reason = (document.getElementById('admin-adjust-reason')?.value || '').trim() || '管理員測試調整';
      const st = getState();
      const env = st.settings.active_env || 'prod';
      const url = st.settings.gas_url || '';

      if (url) {
        try {
          await postAdminAdjust(url, adminSessionPin, env, deltaCoins, deltaShields, reason);
        } catch (err) {
          showToast(`⚠️ 雲端調整失敗：${err.message}`);
          return;
        }
      }
      applyAdminLocalAdjust(deltaCoins, deltaShields, reason);
      playChime();
      showToast(`🛠️ 已執行調整（${deltaCoins ? `${deltaCoins > 0 ? '+' : ''}${deltaCoins}⭐` : `+${deltaShields}🛡️`}）`);
    });
  });

  // Admin: Quick Send Cheer Letter
  document.getElementById('btn-admin-send-cheer')?.addEventListener('click', async () => {
    playPop();
    const title = (document.getElementById('admin-cheer-title')?.value || '').trim();
    const content = (document.getElementById('admin-cheer-body')?.value || '').trim();
    const bonusCoins = Math.max(0, Math.round(Number(document.getElementById('admin-cheer-coins')?.value || 0)));
    if (!title || !content) {
      showToast('⚠️ 請輸入應援信標題同內容');
      return;
    }

    const st = getState();
    const env = st.settings.active_env || 'prod';
    const url = st.settings.gas_url || '';
    const payload = {
      msg_id: `msg_admin_${Date.now()}`,
      trigger_type: 'instant',
      trigger_value: getTodayDateStr(),
      title,
      content,
      bonus_coins: bonusCoins,
      is_read: false,
      read_at: ''
    };

    if (url) {
      try {
        const res = await postAdminSendCheer(url, adminSessionPin, env, payload);
        addLocalCheerMessage((res && res.cheer_message) || payload);
      } catch (err) {
        showToast(`❌ 寄出失敗：${err.message}`);
        return;
      }
    } else {
      addLocalCheerMessage(payload);
    }

    playFanfare();
    showToast('📮 郵差瓦豆魯迪已出發送出新應援信！');
    openSettingsModal();
  });

  // Admin: Reset Test Env
  document.getElementById('btn-admin-reset-test')?.addEventListener('click', async () => {
    playPop();
    const st = getState();
    const url = st.settings.gas_url || '';
    if (url) {
      try {
        await postAdminResetEnv(url, adminSessionPin, 'test', 'RESET-TEST');
      } catch (err) {
        showToast(`❌ 雲端重置失敗：${err.message}`);
        return;
      }
    }
    resetEnvLocalData('test');
    if (url) {
      await bootstrapFromGas({ replaceLocalOnEmpty: true });
    }
    playChime();
    showToast('🧪 測試區 (test) 已清空並重置！');
    openSettingsModal();
  });

  // Admin: Reset Prod Env (with RESET-PROD guard)
  document.getElementById('btn-admin-reset-prod')?.addEventListener('click', async () => {
    playPop();
    const phrase = (document.getElementById('input-prod-reset-confirm')?.value || '').trim();
    if (phrase !== 'RESET-PROD') {
      showToast('⚠️ 請先輸入 RESET-PROD 先可以歸零正式區！');
      return;
    }
    const st = getState();
    const url = st.settings.gas_url || '';
    if (url) {
      try {
        await postAdminResetEnv(url, adminSessionPin, 'prod', 'RESET-PROD');
      } catch (err) {
        showToast(`❌ 雲端歸零失敗：${err.message}`);
        return;
      }
    }
    resetEnvLocalData('prod');
    if (url) {
      await bootstrapFromGas({ replaceLocalOnEmpty: true });
    }
    playChime();
    showToast('📦 正式區 (prod) 已備份並歸零！');
    openSettingsModal();
  });
}

function updateHeaderAndNav(state) {
  const isNight = isNightModeActive(state);
  document.body.classList.toggle('night-mode', isNight);

  const btnNight = document.getElementById('btn-toggle-night');
  if (btnNight) {
    btnNight.textContent = isNight ? '☀️' : '🌙';
  }

  const btnMute = document.getElementById('btn-toggle-mute');
  if (btnMute) {
    btnMute.textContent = getMuted() ? '🔇' : '🔊';
  }

  const headerIcon = document.getElementById('header-kirby-icon');
  if (headerIcon) {
    const kState = resolveKirbyState(state);
    const sprite = resolveKirbySprite(kState);
    headerIcon.src = sprite.path;
    headerIcon.classList.toggle('pixel-sprite', Boolean(sprite.pixelated));
  }

  const { level, pct } = getLevelProgress(state.user_game_state.exp || 0);
  const lvEl = document.getElementById('header-level-text');
  const expEl = document.getElementById('header-exp-fill');
  const coinsEl = document.getElementById('header-coins-text');
  const shieldEl = document.getElementById('header-shields-text');
  const syncDot = document.getElementById('header-sync-dot');
  const syncText = document.getElementById('header-sync-text');

  if (lvEl) lvEl.textContent = `Lv.${level}`;
  if (expEl) expEl.style.width = `${pct.toFixed(0)}%`;
  if (coinsEl) coinsEl.textContent = String(state.user_game_state.star_coins || 0);
  if (shieldEl) shieldEl.textContent = String(state.user_game_state.shield_count || 0);

  const activeEnv = state.settings.active_env === 'test' ? 'test' : 'prod';
  const testBanner = document.getElementById('env-test-banner');
  if (testBanner) {
    testBanner.classList.toggle('is-hidden', activeEnv !== 'test');
  }

  if (syncDot && syncText) {
    const status = state.settings.gas_url ? state.settings.sync_status || 'online' : 'offline';
    syncDot.className = `sync-dot ${status}`;
    if (status === 'online') {
      syncText.textContent = activeEnv === 'test' ? '測試雲' : '雲端';
    } else if (status === 'syncing') {
      syncText.textContent = '同步中';
    } else {
      syncText.textContent = activeEnv === 'test' ? '測試本機' : '本機';
    }
  }

  // Bottom Nav active & badges
  const activeTab = state.ui.activeTab || 'room';
  document.querySelectorAll('#bottom-nav .nav-tab').forEach((tabBtn) => {
    tabBtn.classList.toggle('is-active', tabBtn.getAttribute('data-tab') === activeTab);
  });

  const unreadLetters = getEligibleCheerMessages().length;
  const badgeRoom = document.getElementById('nav-badge-room');
  if (badgeRoom) {
    badgeRoom.textContent = String(unreadLetters);
    badgeRoom.classList.toggle('is-hidden', unreadLetters === 0);
  }

  const badgeProgress = document.getElementById('nav-badge-progress');
  if (badgeProgress) {
    badgeProgress.classList.toggle('is-hidden', !isWeeklySummaryReminderActive());
  }
}

let renderedTab = null;

function renderActiveView(state) {
  const mainEl = document.getElementById('main-view');
  if (!mainEl) return;

  const tab = state.ui.activeTab || 'room';
  const ctx = { openModal, closeModal, openFlashcard, closeFlashcard };

  // Avoid tearing down #kirby-touch-zone mid-petting rub on Tab 1
  if (tab === 'room' && renderedTab === 'room' && state.ui.isPetting) {
    const spriteEl = document.getElementById('kirby-stage-sprite');
    const meterLabel = document.getElementById('pet-meter-label');
    const meterBar = document.getElementById('pet-meter-bar');
    const speechBubble = document.getElementById('kirby-speech-bubble');
    const kState = resolveKirbyState(state);
    const sprite = resolveKirbySprite(kState);

    if (spriteEl) {
      if (!spriteEl.getAttribute('src')?.endsWith(sprite.path.replace('./', ''))) {
        spriteEl.src = sprite.path;
      }
      spriteEl.classList.toggle('pixel-sprite', Boolean(sprite.pixelated));
    }
    if (meterBar) {
      const petPct = Math.min(100, Math.round(((state.today.pet_seconds || 0) / 5) * 100));
      meterBar.style.width = `${petPct}%`;
    }
    if (meterLabel) {
      const petDone = Boolean(state.today.rewards_claimed && state.today.rewards_claimed.pet_5s);
      meterLabel.textContent = petDone
        ? '✅ 今日已領 +15 ⭐'
        : `${(state.today.pet_seconds || 0).toFixed(1)} / 5.0 秒（+15 ⭐）`;
    }
    if (speechBubble && state.ui.petDialogueOverride) {
      speechBubble.textContent = state.ui.petDialogueOverride;
    }
    return;
  }

  renderedTab = tab;
  if (tab === 'room') {
    renderKirbyRoom(mainEl, ctx);
  } else if (tab === 'meals') {
    renderMealPicker(mainEl, ctx);
  } else if (tab === 'tracker') {
    renderTrackerCore(mainEl, ctx);
  } else if (tab === 'progress') {
    renderProgressAi(mainEl, ctx);
  }
}

async function bootstrapApp() {
  registerToastHandler(showToastMessage);
  initNightStarfield();

  // Global Header & Modal Listeners
  document.getElementById('btn-modal-close')?.addEventListener('click', () => {
    playPop();
    closeModal();
  });
  document.getElementById('modal-backdrop')?.addEventListener('click', () => {
    playPop();
    closeModal();
  });
  document.getElementById('btn-toggle-night')?.addEventListener('click', () => {
    playPop();
    toggleNightMode();
  });
  document.getElementById('btn-toggle-mute')?.addEventListener('click', () => {
    const muted = toggleMuted();
    if (!muted) playPop();
    updateHeaderAndNav(getState());
  });
  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    playPop();
    openSettingsModal();
  });
  document.getElementById('btn-exit-test-env')?.addEventListener('click', async () => {
    playPop();
    await switchEnvironment('prod');
  });

  document.querySelectorAll('#bottom-nav .nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      cancelInhalePicker();
      const targetTab = btn.getAttribute('data-tab');
      setActiveTab(targetTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Load dynamic manifest + restaurants data
  try {
    const [manifestRes, restRes] = await Promise.all([
      fetch('./assets/kirby/manifest.json'),
      fetch('./data/restaurants_ready.json')
    ]);
    const preloadPaths = new Set(SHOP_SKINS.map((s) => s.path));
    if (manifestRes.ok) {
      const mData = await manifestRes.json();
      setManifest(mData);
      if (mData && mData.files) {
        Object.values(mData.files).forEach((entry) => {
          if (entry && entry.path) preloadPaths.add(entry.path);
        });
      }
      if (mData && mData.states) {
        Object.values(mData.states).forEach((src) => preloadPaths.add(src));
      }
    }
    preloadPaths.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
    if (restRes.ok) {
      setRestaurantsPayload(await restRes.json());
    }
  } catch (err) {
    console.error('Bootstrap fetch error:', err);
    showToastMessage('⚠️ 本地資料庫載入遇到問題，請重新整理');
  }

  const state = initState();
  subscribe((nextState) => {
    updateHeaderAndNav(nextState);
    renderActiveView(nextState);
  });

  updateHeaderAndNav(state);
  renderActiveView(state);
  registerServiceWorker();

  window.addEventListener('online', () => {
    flushPendingSyncQueue();
  });

  if (state.settings.gas_url) {
    if (navigator.onLine !== false && getPendingSyncCount() > 0) {
      await flushPendingSyncQueue({ silent: true });
    }
    await bootstrapFromGas();
  }
}

function registerServiceWorker() {
  try {
    if (window.__KIRBY_STANDALONE_MANIFEST__) return;
    if (!('serviceWorker' in navigator)) return;
    const { protocol, hostname } = window.location;
    const allowedOrigin =
      protocol === 'https:' ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1';
    if (!allowedOrigin) return;
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  } catch {
    // 靜默忽略不支援環境的註冊錯誤
  }
}

bootstrapApp();
