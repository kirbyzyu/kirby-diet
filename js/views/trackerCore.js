// =========================================================
// Tab 3: 💧 打卡＆核心 (Hold-to-Pour Water, Nutrition Bars, Core Timer, Shield & Swelling)
// =========================================================

import { NUTRITION_TARGETS } from '../config.js';
import {
  getState,
  addWater,
  removeLoggedMeal,
  completeCoreWorkout,
  toggleSwellingDay,
  activateStarShield,
  isHealthSafetyLocked,
  setActiveTab
} from '../state.js';
import {
  playPop,
  playChime,
  playFanfare,
  startPourSound,
  stopPourSound
} from '../audio.js';
import { emitWaterSplash, emitConfetti } from '../particles.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Persistent Core Timer State across re-renders
const coreTimer = {
  exercise: 'plank', // 'plank' | 'deadbug'
  presetSec: 45,
  remainingSec: 45,
  running: false,
  intervalId: null
};

function getCoreDialogue() {
  if (coreTimer.remainingSec === 0) {
    return '完成核心訓練！！你嘅腰線又靚咗一截呀✨（+25 ⭐）';
  }
  if (!coreTimer.running) {
    return coreTimer.exercise === 'plank'
      ? '準備好平板支撐未？收緊核心、唔好塌腰，卡比同你一齊數！'
      : '死蟲式啟動！下背貼實瑜珈墊、慢慢呼吸最有效收下腹～';
  }
  if (coreTimer.remainingSec <= 10) {
    return `最後 ${coreTimer.remainingSec} 秒！！撐住呀～就快見到腹肌線條喇！🔥`;
  }
  if (coreTimer.remainingSec <= coreTimer.presetSec / 2) {
    return '過半喇過半喇！保持均勻呼吸，卡比喺隔離拍手撐你～👏';
  }
  return '節奏超好！專注腹部發力，每 1 秒都係變靚嘅投資✨';
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function stopCoreInterval() {
  if (coreTimer.intervalId) {
    clearInterval(coreTimer.intervalId);
    coreTimer.intervalId = null;
  }
  coreTimer.running = false;
}

export function renderTrackerCore(container) {
  const state = getState();
  const t = state.today;
  const waterPct = Math.min(100, Math.round((t.water_ml / NUTRITION_TARGETS.waterMax) * 100));
  const kcalPct = Math.min(100, Math.round((t.total_kcal / NUTRITION_TARGETS.kcalMax) * 100));
  const proteinPct = Math.min(100, Math.round((t.total_protein_g / NUTRITION_TARGETS.proteinMax) * 100));
  const safetyLocked = isHealthSafetyLocked(state);

  const waterKirbySrc = t.water_ml >= NUTRITION_TARGETS.waterMin
    ? './assets/kirby/hd/party.gif'
    : (t.water_ml >= NUTRITION_TARGETS.waterTier1 ? './assets/kirby/hd/ok.gif' : './assets/kirby/hd/splat.gif');

  const coreKirbySrc = t.core_workout_done && !coreTimer.running
    ? './assets/kirby/hd/party.gif'
    : './assets/kirby/hd/lets_do_this.gif';

  container.innerHTML = `
    <!-- Hold-to-Pour Water Card -->
    <section class="glass-card section-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">💧 長按注水（水球卡比）</h2>
          <p class="section-sub">目標 ${NUTRITION_TARGETS.waterMin}–${NUTRITION_TARGETS.waterMax} ml ｜ 1,000ml +10⭐ / 2,200ml +20⭐</p>
        </div>
        <span class="tag-badge cyan" id="water-badge-readout">${t.water_ml} ml</span>
      </div>

      <div class="water-stage-grid">
        <div class="water-tank" id="water-tank-box">
          <div class="water-tank-readout" id="water-tank-pct">${waterPct}%</div>
          <div class="water-fill" id="water-tank-fill" style="height:${waterPct}%">
            <svg class="water-wave-svg water-wave-anim" viewBox="0 0 240 24" preserveAspectRatio="none">
              <path d="M0,12 C30,2 60,22 90,12 C120,2 150,22 180,12 C210,2 225,18 240,12 L240,24 L0,24 Z" fill="rgba(165, 250, 255, 0.72)"></path>
            </svg>
          </div>
          <img src="${waterKirbySrc}" alt="飲水卡比" class="water-tank-kirby" />
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          <button id="btn-hold-pour" class="hold-pour-btn tactile-btn" type="button">
            💧 長按注水<br />
            <span style="font-size:0.7rem;font-weight:800;opacity:0.85;">1.5秒 ≈ 250ml ｜ 3秒 ≈ 500ml</span>
          </button>
          <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:6px;">
            <button id="btn-water-250" class="btn btn-soft btn-sm tactile-btn" type="button">+250ml</button>
            <button id="btn-water-500" class="btn btn-soft btn-sm tactile-btn" type="button">+500ml</button>
            <button id="btn-water-minus" class="btn btn-soft btn-sm tactile-btn" type="button" title="扣減 250ml">-250</button>
          </div>
          <div id="water-live-hint" style="font-size:0.72rem;color:var(--text-sub);font-weight:700;min-height:18px;">
            ${t.water_ml >= NUTRITION_TARGETS.waterMin ? '✅ 今日已飲夠水，水腫走晒！' : `仲差 ${Math.max(0, NUTRITION_TARGETS.waterMin - t.water_ml)} ml 到達 2,200ml 目標`}
          </div>
        </div>
      </div>
    </section>

    <!-- Calorie & Protein Progress -->
    <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
      <div class="section-head" style="margin-bottom:0;">
        <h2 class="section-title">🥗 今日熱量＆蛋白質紀錄</h2>
        <button id="btn-go-add-meal" class="btn btn-soft btn-sm tactile-btn" type="button">➕ 去記餐</button>
      </div>

      ${safetyLocked ? `
        <div class="safety-banner" id="tracker-safety-banner">
          <span>⚠️</span>
          <span>唔好節食過度呀！今日暫錄 ${t.total_kcal} kcal（&lt; 1,100 kcal），食夠 1,100 kcal 以上先解鎖達標獎金 +25⭐～</span>
        </div>
      ` : ''}

      <div>
        <div style="display:flex;justify-content:space-between;font-size:0.77rem;font-weight:800;margin-bottom:4px;">
          <span>🔥 熱量攝取（目標 ${NUTRITION_TARGETS.kcalMin}–${NUTRITION_TARGETS.kcalMax} kcal）</span>
          <span style="color:${t.total_kcal > 1800 ? '#D9234B' : 'var(--pink-deep)'}">${t.total_kcal} kcal</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${t.total_kcal > 1800 ? 'warn' : ''}" style="width:${kcalPct}%"></div>
        </div>
      </div>

      <div>
        <div style="display:flex;justify-content:space-between;font-size:0.77rem;font-weight:800;margin-bottom:4px;">
          <span>💪 蛋白質（目標 ${NUTRITION_TARGETS.proteinMin}–${NUTRITION_TARGETS.proteinMax} g）</span>
          <span style="color:var(--pink-deep)">${t.total_protein_g} g</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill mint" style="width:${proteinPct}%"></div>
        </div>
      </div>

      <div style="font-size:0.76rem;font-weight:900;margin-top:2px;">🍽️ 今日已記餐點（${t.logged_items.length}）</div>
      ${t.logged_items.length === 0 ? `
        <div style="font-size:0.74rem;color:var(--text-sub);background:var(--chip-bg);padding:10px;border-radius:12px;">
          今日未有記餐～ 去「🍽️ 食咩好」撳「記低呢餐」即賺 +15⭐！
        </div>
      ` : `
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${t.logged_items.map((item) => `
            <div class="logged-meal-item">
              <div style="min-width:0;">
                <div style="font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${item.is_heavy ? '🫧 ' : ''}${escapeHtml(item.title)}
                </div>
                <div style="font-size:0.68rem;color:var(--text-sub);">
                  ${escapeHtml(item.time)} · ${item.kcal} kcal · ${item.protein}g 蛋白
                </div>
              </div>
              <button class="icon-btn tactile-btn" data-remove-meal="${escapeHtml(item.id)}" type="button" aria-label="刪除餐點" style="width:28px;height:28px;font-size:0.75rem;">✕</button>
            </div>
          `).join('')}
        </div>
      `}
    </section>

    <!-- Kirby Core Workout Timer -->
    <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
      <div class="section-head" style="margin-bottom:0;">
        <div>
          <h2 class="section-title">🔥 卡比核心陪練計時器</h2>
          <p class="section-sub">每日 5–10 分鐘收緊腰腹線條（完成送 +25⭐）</p>
        </div>
        <span class="tag-badge ${t.core_workout_done ? 'mint' : 'gold'}">${t.core_workout_done ? '✅ 今日已完成' : '未完成'}</span>
      </div>

      <div class="chip-row">
        <button id="btn-ex-plank" class="chip tactile-btn ${coreTimer.exercise === 'plank' ? 'is-active' : ''}" type="button">🪵 平板支撐 Plank</button>
        <button id="btn-ex-deadbug" class="chip tactile-btn ${coreTimer.exercise === 'deadbug' ? 'is-active' : ''}" type="button">🐞 死蟲式 Dead Bug</button>
      </div>

      <div class="chip-row">
        <button id="btn-preset-45" class="chip tactile-btn ${coreTimer.presetSec === 45 ? 'is-active' : ''}" type="button">⏱️ 45 秒</button>
        <button id="btn-preset-60" class="chip tactile-btn ${coreTimer.presetSec === 60 ? 'is-active' : ''}" type="button">⏱️ 60 秒</button>
      </div>

      <div class="core-timer-box">
        <img id="core-kirby-img" src="${coreKirbySrc}" alt="陪練卡比" class="core-kirby-img" />
        <div style="flex:1;min-width:0;">
          <div id="core-clock-display" class="core-clock">${formatClock(coreTimer.remainingSec)}</div>
          <div id="core-kirby-dialogue" style="font-size:0.75rem;font-weight:700;color:var(--text-sub);margin-top:5px;line-height:1.4;">
            ${escapeHtml(getCoreDialogue())}
          </div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:8px;">
        <button id="btn-core-start" class="btn btn-primary tactile-btn" type="button">
          ${coreTimer.running ? '⏸️ 暫停倒數' : '▶️ 開始核心倒數'}
        </button>
        <button id="btn-core-reset" class="btn btn-soft tactile-btn" type="button">🔄 重設時間</button>
      </div>
      <button id="btn-core-quick-done" class="btn btn-outline btn-sm tactile-btn" type="button">
        ✅ 我已經做完今日核心訓練（直接打卡 +25⭐）
      </button>
    </section>

    <!-- Swelling Day & Star Shield -->
    <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:9px;">
      <h2 class="section-title">🌊 水腫日標記 ＆ 🛡️ 星星保護盾</h2>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="btn-toggle-swelling" class="btn tactile-btn ${t.is_swelling_day ? 'btn-cyan' : 'btn-soft'}" type="button" style="flex-direction:column;gap:2px;padding:10px;">
          <span>${t.is_swelling_day ? '🌊 易水腫日：ON' : '🌊 標記易水腫日'}</span>
          <span style="font-size:0.66rem;opacity:0.85;">生理期／高鈉後溫柔提示</span>
        </button>
        <button id="btn-use-shield" class="btn tactile-btn ${t.used_shield ? 'btn-gold' : 'btn-soft'}" type="button" style="flex-direction:column;gap:2px;padding:10px;">
          <span>${t.used_shield ? '🛡️ 今日保護盾生效中' : `🛡️ 使用星星保護盾 (${state.user_game_state.shield_count})`}</span>
          <span style="font-size:0.66rem;opacity:0.85;">免罪聚餐／大餐專用</span>
        </button>
      </div>
    </section>
  `;

  // Hold-to-Pour Pointer Physics (~167ml/sec -> 1.5s = 250ml, 3.0s = 500ml)
  const holdBtn = container.querySelector('#btn-hold-pour');
  if (holdBtn) {
    let pouring = false;
    let activePointerId = null;
    let pourStartMs = 0;
    let rafOrTimer = null;
    let pouredMl = 0;
    const baseWater = t.water_ml || 0;

    const updatePourVisuals = () => {
      if (!pouring) return;
      const elapsedSec = (Date.now() - pourStartMs) / 1000;
      pouredMl = Math.round(elapsedSec * 167);
      const previewTotal = baseWater + pouredMl;
      const previewPct = Math.min(100, Math.round((previewTotal / NUTRITION_TARGETS.waterMax) * 100));

      const fillEl = container.querySelector('#water-tank-fill');
      const pctEl = container.querySelector('#water-tank-pct');
      const badgeEl = container.querySelector('#water-badge-readout');
      const hintEl = container.querySelector('#water-live-hint');
      if (fillEl) fillEl.style.height = `${previewPct}%`;
      if (pctEl) pctEl.textContent = `${previewPct}%`;
      if (badgeEl) badgeEl.textContent = `${previewTotal} ml`;
      if (hintEl) hintEl.textContent = `💦 注水中… +${pouredMl} ml`;

      rafOrTimer = setTimeout(updatePourVisuals, 50);
    };

    const finishPour = (ev) => {
      if (!pouring) return;
      pouring = false;
      if (rafOrTimer) {
        clearTimeout(rafOrTimer);
        rafOrTimer = null;
      }
      if (activePointerId !== null) {
        try {
          holdBtn.releasePointerCapture?.(activePointerId);
        } catch {
          // ignore
        }
        activePointerId = null;
      }
      holdBtn.classList.remove('is-pouring');
      stopPourSound();

      // Compute coordinates BEFORE addWater() triggers DOM re-render
      const rect = holdBtn.getBoundingClientRect();
      const px = ev && typeof ev.clientX === 'number' && ev.clientX > 0 ? ev.clientX : rect.left + rect.width / 2;
      const py = ev && typeof ev.clientY === 'number' && ev.clientY > 0 ? ev.clientY : rect.top + rect.height / 2;

      const elapsedSec = (Date.now() - pourStartMs) / 1000;
      const finalAdd = Math.max(40, Math.round(elapsedSec * 167));
      const before = getState().today.water_ml || 0;
      const after = addWater(finalAdd);

      if ((before < 1000 && after >= 1000) || (before < 2200 && after >= 2200)) {
        playChime();
        emitWaterSplash(px, py, 14);
        emitConfetti(18);
      } else {
        playPop();
        emitWaterSplash(px, py, 7);
      }
    };

    holdBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pouring) return;
      pouring = true;
      activePointerId = e.pointerId;
      try {
        holdBtn.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore synthetic pointer capture errors
      }
      pourStartMs = Date.now();
      pouredMl = 0;
      holdBtn.classList.add('is-pouring');
      startPourSound();
      updatePourVisuals();
    });

    holdBtn.addEventListener('pointerup', finishPour);
    holdBtn.addEventListener('pointercancel', finishPour);
  }

  // Quick water buttons
  const handleQuickWater = (delta, btnEl) => {
    // Compute coordinates BEFORE addWater() detaches btnEl during re-render
    const rect = btnEl.getBoundingClientRect();
    const splashX = rect.left + rect.width / 2;
    const splashY = rect.top + rect.height / 2;

    const before = getState().today.water_ml || 0;
    const after = addWater(delta);
    if (delta > 0 && ((before < 1000 && after >= 1000) || (before < 2200 && after >= 2200))) {
      playChime();
      emitWaterSplash(splashX, splashY, 14);
      emitConfetti(16);
    } else {
      playPop();
      if (delta > 0) emitWaterSplash(splashX, splashY, 6);
    }
  };

  container.querySelector('#btn-water-250')?.addEventListener('click', (e) => handleQuickWater(250, e.currentTarget));
  container.querySelector('#btn-water-500')?.addEventListener('click', (e) => handleQuickWater(500, e.currentTarget));
  container.querySelector('#btn-water-minus')?.addEventListener('click', (e) => handleQuickWater(-250, e.currentTarget));

  container.querySelector('#btn-go-add-meal')?.addEventListener('click', () => {
    playPop();
    setActiveTab('meals');
  });

  container.querySelectorAll('[data-remove-meal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      removeLoggedMeal(btn.getAttribute('data-remove-meal'));
    });
  });

  // Core timer controls
  container.querySelector('#btn-ex-plank')?.addEventListener('click', () => {
    playPop();
    coreTimer.exercise = 'plank';
    renderTrackerCore(container);
  });
  container.querySelector('#btn-ex-deadbug')?.addEventListener('click', () => {
    playPop();
    coreTimer.exercise = 'deadbug';
    renderTrackerCore(container);
  });

  const setPreset = (sec) => {
    playPop();
    stopCoreInterval();
    coreTimer.presetSec = sec;
    coreTimer.remainingSec = sec;
    renderTrackerCore(container);
  };
  container.querySelector('#btn-preset-45')?.addEventListener('click', () => setPreset(45));
  container.querySelector('#btn-preset-60')?.addEventListener('click', () => setPreset(60));

  container.querySelector('#btn-core-reset')?.addEventListener('click', () => {
    playPop();
    stopCoreInterval();
    coreTimer.remainingSec = coreTimer.presetSec;
    renderTrackerCore(container);
  });

  container.querySelector('#btn-core-start')?.addEventListener('click', () => {
    playPop();
    if (coreTimer.running) {
      stopCoreInterval();
      renderTrackerCore(container);
      return;
    }
    if (coreTimer.remainingSec <= 0) {
      coreTimer.remainingSec = coreTimer.presetSec;
    }
    coreTimer.running = true;
    const btnStart = container.querySelector('#btn-core-start');
    if (btnStart) btnStart.textContent = '⏸️ 暫停倒數';

    coreTimer.intervalId = setInterval(() => {
      coreTimer.remainingSec -= 1;
      const clockEl = document.getElementById('core-clock-display');
      const dlgEl = document.getElementById('core-kirby-dialogue');
      if (clockEl) clockEl.textContent = formatClock(coreTimer.remainingSec);
      if (dlgEl) dlgEl.textContent = getCoreDialogue();

      if (coreTimer.remainingSec <= 0) {
        stopCoreInterval();
        completeCoreWorkout();
        playFanfare();
        emitConfetti(28);
      }
    }, 1000);
  });

  container.querySelector('#btn-core-quick-done')?.addEventListener('click', () => {
    stopCoreInterval();
    coreTimer.remainingSec = 0;
    completeCoreWorkout();
    playFanfare();
    emitConfetti(24);
  });

  // Swelling & Shield
  container.querySelector('#btn-toggle-swelling')?.addEventListener('click', () => {
    playPop();
    toggleSwellingDay();
  });

  container.querySelector('#btn-use-shield')?.addEventListener('click', () => {
    const ok = activateStarShield();
    if (ok) {
      playChime();
      emitConfetti(20);
    } else {
      playPop();
    }
  });
}
