// =========================================================
// Phase 3: Warp Star Arcade Full-Screen Multi-Touch Overlay
// =========================================================

import { ARCADE_LEVELS, getArcadeLevel } from './levels.js';
import { KirbyArcadeEngine } from './engine.js';
import {
  ARCADE_PLAY_COST,
  ARCADE_MAX_REWARD_COINS,
  getState,
  getArcadeStatus,
  startArcadeSession,
  finishArcadeSession,
  cancelArcadeSession,
  showToast
} from '../../js/state.js';
import {
  getMuted,
  toggleMuted,
  getBgmEnabled,
  toggleBgmEnabled,
  startArcadeBgm,
  stopArcadeBgm,
  playPop,
  playChime,
  playFanfare,
  playInhale,
  playJump,
  playFloat,
  playSpit,
  playCollect,
  playHit,
  playBossHit,
  playCombo,
  playCopyTransform,
  playBubbleShot,
  playFireDash,
  playSwordSlash,
  playGameOver
} from '../../js/audio.js';
import { emitConfetti } from '../../js/particles.js';

let overlayEl = null;
let engine = null;
let activeSessionToken = null;
let activeLevelId = '';
let activeLevelData = null;
let activeCustomLevelData = null;
let onExitCallback = null;
let isFinished = false;
let isPaused = false;
let orientationDismissed = false;
let keyDownHandler = null;
let keyUpHandler = null;
let blurHandler = null;
let fullscreenChangeHandler = null;
let visibilityChangeHandler = null;
let latestHud = {
  hp: 6,
  maxHp: 6,
  score: 0,
  coinsCollected: 0,
  enemiesDefeated: 0,
  progress: 0,
  mouthful: false,
  mouthfulType: null,
  ability: null,
  abilityTimer: 0,
  abilityShield: 0,
  boostTimer: 0,
  paused: false,
  combo: 0,
  boss: null
};

const ACTIONS = ['left', 'right', 'jump', 'inhale', 'copy'];
const touchPointers = {
  left: new Set(),
  right: new Set(),
  jump: new Set(),
  inhale: new Set(),
  copy: new Set()
};
const keyboardHeld = new Set();
const sentInputState = {
  left: false,
  right: false,
  jump: false,
  inhale: false,
  copy: false
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveLevelData(levelId, customLevelData = null) {
  if (customLevelData && typeof customLevelData === 'object') {
    return {
      ...customLevelData,
      id: String(customLevelData.id || levelId || 'custom_tiled'),
      name: String(customLevelData.name || '自訂 Tiled 關卡'),
      subtitle: String(customLevelData.subtitle || ''),
      theme: String(customLevelData.theme || 'cwb_neon'),
      isCustom: true
    };
  }
  if (typeof getArcadeLevel === 'function') {
    const found = getArcadeLevel(levelId);
    if (found) return found;
  }
  if (Array.isArray(ARCADE_LEVELS) && ARCADE_LEVELS.length > 0) {
    return ARCADE_LEVELS.find((lv) => lv && lv.id === levelId) || ARCADE_LEVELS[0];
  }
  return { id: String(levelId || 'cwb_rush'), name: '傳送之星冒險', subtitle: '', difficulty: 1, theme: 'cwb_neon' };
}

function isFullscreenActive() {
  try {
    return Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
  } catch {
    return false;
  }
}

async function enterArcadeFullscreenAndLandscape(targetEl) {
  const el = targetEl || overlayEl || document.documentElement;
  try {
    if (!isFullscreenActive() && el) {
      const reqFn =
        el.requestFullscreen ||
        el.webkitRequestFullscreen ||
        el.mozRequestFullScreen ||
        el.msRequestFullscreen;
      if (typeof reqFn === 'function') {
        const res = reqFn.call(el);
        if (res && typeof res.catch === 'function') {
          await res.catch(() => {});
        }
      }
    }
  } catch {
    // ignore fullscreen errors (e.g. iOS Safari)
  }

  try {
    const orientation = window.screen && window.screen.orientation;
    if (orientation && typeof orientation.lock === 'function') {
      const lockRes = orientation.lock('landscape');
      if (lockRes && typeof lockRes.catch === 'function') {
        await lockRes.catch(() => {});
      }
    }
  } catch {
    // ignore orientation lock errors
  }
  updateFullscreenButtonVisual();
}

async function exitArcadeFullscreenAndUnlock() {
  try {
    const orientation = window.screen && window.screen.orientation;
    if (orientation && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // ignore orientation unlock errors
  }

  try {
    if (isFullscreenActive()) {
      const exitFn =
        document.exitFullscreen ||
        document.webkitExitFullscreen ||
        document.mozCancelFullScreen ||
        document.msExitFullscreen;
      if (typeof exitFn === 'function') {
        const res = exitFn.call(document);
        if (res && typeof res.catch === 'function') {
          await res.catch(() => {});
        }
      }
    }
  } catch {
    // ignore exitFullscreen errors
  }
  updateFullscreenButtonVisual();
}

function getButtonForAction(action) {
  if (!overlayEl) return null;
  const idMap = {
    left: '#arcade-btn-left',
    right: '#arcade-btn-right',
    jump: '#arcade-btn-jump',
    inhale: '#arcade-btn-inhale',
    copy: '#arcade-btn-copy'
  };
  return idMap[action] ? overlayEl.querySelector(idMap[action]) : null;
}

function syncActionInput(action) {
  if (!ACTIONS.includes(action)) return;
  const active = !isPaused && !isFinished && (touchPointers[action].size > 0 || keyboardHeld.has(action));
  const btn = getButtonForAction(action);
  if (btn) {
    btn.classList.toggle('is-pressed', active);
  }
  if (sentInputState[action] !== active) {
    sentInputState[action] = active;
    if (engine && typeof engine.setInput === 'function') {
      engine.setInput(action, active);
    }
  }
}

function releaseAllInputs() {
  ACTIONS.forEach((action) => {
    touchPointers[action].clear();
    keyboardHeld.delete(action);
    const btn = getButtonForAction(action);
    if (btn) btn.classList.remove('is-pressed');
    if (sentInputState[action]) {
      sentInputState[action] = false;
      if (engine && typeof engine.setInput === 'function') {
        engine.setInput(action, false);
      }
    }
  });
}

function renderHeartsText(hp, maxHp) {
  const max = Math.max(1, Math.min(8, Math.round(Number(maxHp) || 3)));
  const cur = Math.max(0, Math.min(max, Math.round(Number(hp) || 0)));
  return '❤️'.repeat(cur) + '🤍'.repeat(max - cur);
}

function updateHudDisplay(hud) {
  if (!overlayEl || !hud) return;
  latestHud = { ...latestHud, ...hud };

  const hpEl = overlayEl.querySelector('#arcade-hud-hp');
  const scoreEl = overlayEl.querySelector('#arcade-hud-score');
  const progEl = overlayEl.querySelector('#arcade-hud-progress');
  const boostEl = overlayEl.querySelector('#arcade-hud-boost');
  const abilityEl = overlayEl.querySelector('#arcade-ability-badge');
  const comboEl = overlayEl.querySelector('#arcade-combo-badge');
  const bossBarEl = overlayEl.querySelector('#arcade-boss-bar');
  const bossNameEl = overlayEl.querySelector('#arcade-boss-name');
  const bossHpTextEl = overlayEl.querySelector('#arcade-boss-hp-text');
  const bossFillEl = overlayEl.querySelector('#arcade-boss-fill');
  const inhaleBtn = overlayEl.querySelector('#arcade-btn-inhale');
  const copyBtn = overlayEl.querySelector('#arcade-btn-copy');
  const pauseBtn = overlayEl.querySelector('#arcade-btn-pause');

  if (hpEl) {
    hpEl.textContent = renderHeartsText(latestHud.hp, latestHud.maxHp);
  }
  if (scoreEl) {
    scoreEl.textContent = `${Math.max(0, Math.round(Number(latestHud.score) || 0))} 分`;
  }
  if (progEl) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(latestHud.progress) || 0)));
    progEl.textContent = `${pct}%`;
  }
  if (boostEl) {
    const hasBoost = Number(latestHud.boostTimer || 0) > 0;
    boostEl.classList.toggle('is-hidden', !hasBoost);
    if (hasBoost) {
      boostEl.textContent = `⚡ ${Number(latestHud.boostTimer).toFixed(1)}s`;
    }
  }
  if (abilityEl) {
    const ab = latestHud.ability;
    const sec = Math.max(0, Math.ceil(Number(latestHud.abilityTimer) || 0));
    const hasAbility = Boolean(ab && sec > 0);
    abilityEl.classList.toggle('is-hidden', !hasAbility);
    abilityEl.classList.toggle('is-bubble', ab === 'bubble');
    abilityEl.classList.toggle('is-fire', ab === 'fire');
    abilityEl.classList.toggle('is-sword', ab === 'sword');
    if (hasAbility) {
      if (ab === 'bubble') {
        abilityEl.textContent = Number(latestHud.abilityShield || 0) > 0
          ? `🫧 氣泡盾 ${sec}s`
          : `🫧 氣泡 ${sec}s`;
      } else if (ab === 'fire') {
        abilityEl.textContent = `🔥 烈焰 ${sec}s`;
      } else if (ab === 'sword') {
        abilityEl.textContent = `⚔️ 劍士 ${sec}s`;
      }
    }
  }
  if (comboEl) {
    const comboVal = Math.max(0, Math.round(Number(latestHud.combo) || 0));
    const showCombo = comboVal >= 2;
    comboEl.classList.toggle('is-hidden', !showCombo);
    if (showCombo) {
      comboEl.textContent = `🔥 ${comboVal}x 連擊`;
    }
  }
  if (bossBarEl) {
    const boss = latestHud.boss;
    const showBoss = Boolean(boss && boss.active && !boss.defeated);
    bossBarEl.classList.toggle('is-hidden', !showBoss);
    if (showBoss) {
      const bMax = Math.max(1, Math.round(Number(boss.maxHp) || 1));
      const bHp = Math.max(0, Math.min(bMax, Math.round(Number(boss.hp) || 0)));
      const pct = Math.round((bHp / bMax) * 100);
      if (bossNameEl) bossNameEl.textContent = `🧋 ${boss.name || '巨無霸宵夜珍奶王'}`;
      if (bossHpTextEl) bossHpTextEl.textContent = `${bHp} / ${bMax}`;
      if (bossFillEl) bossFillEl.style.width = `${pct}%`;
    }
  }

  const mouthful = Boolean(latestHud.mouthful);
  if (copyBtn) {
    copyBtn.classList.toggle('is-hidden', !mouthful);
  }
  if (inhaleBtn) {
    inhaleBtn.classList.toggle('is-mouthful', mouthful);
    const labelEl = inhaleBtn.querySelector('.arcade-btn-label');
    if (labelEl) {
      if (mouthful) {
        labelEl.textContent = '⭐ 吐星星！';
      } else if (latestHud.ability === 'bubble') {
        labelEl.textContent = '🫧 氣泡彈';
      } else if (latestHud.ability === 'fire') {
        labelEl.textContent = '🔥 烈焰衝';
      } else if (latestHud.ability === 'sword') {
        labelEl.textContent = '⚔️ 劍士斬';
      } else {
        labelEl.textContent = '💨 吸 / 吐';
      }
    }
  }
  if (pauseBtn && typeof hud.paused === 'boolean') {
    isPaused = hud.paused;
    pauseBtn.textContent = isPaused ? '▶' : '⏸';
  }
}

function updateMuteButtonVisual() {
  const muted = getMuted();
  const btn = overlayEl?.querySelector('#arcade-btn-mute');
  if (btn) {
    btn.textContent = muted ? '🔇' : '🔊';
    btn.setAttribute('aria-label', muted ? '開啟音效' : '靜音');
  }
  const headerMuteBtn = document.getElementById('btn-toggle-mute');
  if (headerMuteBtn) {
    headerMuteBtn.textContent = muted ? '🔇' : '🔊';
  }
  updateBgmButtonVisual();
}

function updateBgmButtonVisual() {
  const active = getBgmEnabled() && !getMuted();
  const btn = overlayEl?.querySelector('#arcade-btn-bgm');
  if (btn) {
    btn.textContent = '🎵';
    btn.classList.toggle('is-off', !active);
    btn.setAttribute('aria-label', active ? '關閉背景音樂' : '開啟背景音樂');
    btn.setAttribute('title', active ? '關閉背景音樂' : '開啟背景音樂');
  }
}

function updateFullscreenButtonVisual() {
  const fs = isFullscreenActive();
  const btn = overlayEl?.querySelector('#arcade-btn-fullscreen');
  if (btn) {
    btn.textContent = '⛶';
    btn.classList.toggle('is-active', fs);
    btn.setAttribute('aria-label', fs ? '退出全螢幕' : '全螢幕橫向');
    btn.setAttribute('title', fs ? '退出全螢幕' : '全螢幕橫向');
  }
}

function showPauseModal() {
  if (!overlayEl || isFinished) return;
  isPaused = true;
  releaseAllInputs();
  stopArcadeBgm();
  if (engine && typeof engine.pause === 'function') {
    engine.pause();
  }

  const pauseBtn = overlayEl.querySelector('#arcade-btn-pause');
  if (pauseBtn) pauseBtn.textContent = '▶';

  const snap = engine && typeof engine.getSnapshot === 'function' ? engine.getSnapshot() : latestHud;
  const curScore = Math.max(0, Math.round(Number((snap && snap.score) ?? latestHud.score) || 0));
  const curProg = Math.max(0, Math.min(100, Math.round(Number((snap && snap.progress) ?? latestHud.progress) || 0)));

  const pauseScoreEl = overlayEl.querySelector('#arcade-pause-score');
  const pauseProgEl = overlayEl.querySelector('#arcade-pause-progress');
  if (pauseScoreEl) pauseScoreEl.textContent = `${curScore} 分`;
  if (pauseProgEl) pauseProgEl.textContent = `${curProg}%`;

  overlayEl.querySelector('#arcade-pause-modal')?.classList.remove('is-hidden');
}

function hidePauseModal() {
  if (!overlayEl || isFinished) return;
  overlayEl.querySelector('#arcade-pause-modal')?.classList.add('is-hidden');
  isPaused = false;
  if (engine && typeof engine.resume === 'function') {
    engine.resume();
  }
  startArcadeBgm((activeLevelData && activeLevelData.theme) || 'cwb_neon');
  updateBgmButtonVisual();
  const pauseBtn = overlayEl.querySelector('#arcade-btn-pause');
  if (pauseBtn) pauseBtn.textContent = '⏸';
}

function handleFinish(result = {}) {
  if (isFinished) return;
  isFinished = true;
  isPaused = true;
  releaseAllInputs();
  stopArcadeBgm();

  overlayEl?.querySelector('#arcade-pause-modal')?.classList.add('is-hidden');
  if (engine && typeof engine.pause === 'function') {
    try {
      engine.pause();
    } catch {
      // ignore
    }
  }

  const tokenToSettle = activeSessionToken;
  activeSessionToken = null;

  const levelId = String(result.levelId || activeLevelId || (activeLevelData && activeLevelData.id) || '');
  const levelName = String(result.levelName || (activeLevelData && activeLevelData.name) || levelId);
  const cleared = Boolean(result.cleared);
  const score = Math.max(0, Math.round(Number(result.score) || 0));
  const stars = Math.max(0, Math.min(3, Math.round(Number(result.stars) || 0)));
  const maxCombo = Math.max(0, Math.round(Number(result.maxCombo) || 0));
  const bossDefeated = Boolean(result.bossDefeated);
  const isCustom = Boolean(result.isCustom || activeCustomLevelData || (activeLevelData && activeLevelData.isCustom));
  const coinsCollected = Math.max(0, Math.round(Number(result.coinsCollected) || 0));
  const enemiesDefeated = Math.max(0, Math.round(Number(result.enemiesDefeated) || 0));
  const durationSec = Math.max(0, Math.round(Number(result.durationSec) || 0));
  const replayCustomLevelData = activeCustomLevelData;

  const settled = finishArcadeSession({
    sessionToken: tokenToSettle,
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
    isCustom
  });

  if (cleared || (settled.ok && settled.trophyJustUnlocked)) {
    emitConfetti(settled.ok && settled.trophyJustUnlocked ? 42 : 28);
  }

  renderResultModal({
    cleared,
    levelId,
    levelName,
    score: settled.ok ? settled.score : score,
    stars: settled.ok ? settled.stars : stars,
    maxCombo: settled.ok ? settled.maxCombo : maxCombo,
    bossDefeated: settled.ok ? settled.bossDefeated : bossDefeated,
    isCustom,
    trophyJustUnlocked: Boolean(settled.ok && settled.trophyJustUnlocked),
    customLevelData: replayCustomLevelData,
    coinsCollected,
    enemiesDefeated,
    durationSec,
    rewardCoins: settled.ok ? settled.rewardCoins : 0,
    isNewHighScore: settled.ok ? settled.isNewHighScore : false,
    highScore: settled.ok ? settled.highScore : (getState()?.user_game_state?.game_high_score || 0),
    totalCoins: settled.ok ? settled.totalCoins : (getState()?.user_game_state?.star_coins || 0)
  });
}

function renderStarsHtml(starsCount) {
  const safe = Math.max(0, Math.min(3, Math.round(Number(starsCount) || 0)));
  return [1, 2, 3]
    .map((idx) => `<span class="arcade-star-icon ${idx <= safe ? 'is-lit' : 'is-dim'}">${idx <= safe ? '⭐' : '☆'}</span>`)
    .join('');
}

function renderResultModal(summary) {
  if (!overlayEl) return;
  const resultModal = overlayEl.querySelector('#arcade-result-modal');
  const resultCard = overlayEl.querySelector('#arcade-result-card');
  if (!resultModal || !resultCard) return;

  const status = getArcadeStatus();
  const canReplay = status.freePlayAvailable || status.starCoins >= ARCADE_PLAY_COST;
  const replayLabel = status.freePlayAvailable
    ? '🔁 再玩一次（今日免費！）'
    : `🔁 再玩一次（${ARCADE_PLAY_COST} ⭐）`;

  resultCard.innerHTML = `
    <div class="arcade-modal-badge ${summary.cleared ? 'is-clear' : 'is-end'}">
      ${summary.cleared ? '🎉 關卡大成功通關！' : '💫 傳送之星冒險結算'}
    </div>
    <h3 class="arcade-modal-heading">${escapeHtml(summary.levelName)}</h3>

    <div class="arcade-stars-row" aria-label="關卡星等評價 ${summary.stars} 星">
      ${renderStarsHtml(summary.stars)}
      <span class="arcade-stars-label">${summary.stars} / 3 星</span>
    </div>

    <div class="arcade-result-score-row">
      <div class="arcade-result-score-num">${summary.score} <span style="font-size:0.85rem;font-weight:800;">分</span></div>
      ${summary.isNewHighScore ? `<span class="tag-badge gold">🏆 新紀錄！</span>` : `<span class="tag-badge">最高 ${summary.highScore} 分</span>`}
    </div>

    ${(summary.maxCombo >= 1 || summary.bossDefeated) ? `
      <div class="arcade-result-highlights">
        ${summary.maxCombo >= 1 ? `<span class="tag-badge">🔥 最高連擊 ${summary.maxCombo}x</span>` : ''}
        ${summary.bossDefeated ? `<span class="tag-badge gold">👑 擊敗巨無霸宵夜珍奶王</span>` : ''}
      </div>
    ` : ''}

    ${summary.trophyJustUnlocked ? `
      <div class="arcade-trophy-banner">
        🏆 恭喜全通關 ${status.officialStageCount || 4} 大關卡！已解鎖限定小屋擺設『傳送之星冠軍獎盃』！
      </div>
    ` : ''}

    <div class="arcade-reward-pill">
      <span>獲得真實星星幣</span>
      <strong>+${summary.rewardCoins} ⭐（單局上限 ${ARCADE_MAX_REWARD_COINS}）</strong>
    </div>

    <div class="arcade-result-stats">
      <div class="arcade-stat-box">
        <span class="arcade-stat-label">收集星幣</span>
        <span class="arcade-stat-val">🌟 ${summary.coinsCollected}</span>
      </div>
      <div class="arcade-stat-box">
        <span class="arcade-stat-label">擊倒怪物</span>
        <span class="arcade-stat-val">💥 ${summary.enemiesDefeated}</span>
      </div>
      <div class="arcade-stat-box">
        <span class="arcade-stat-label">目前總幣數</span>
        <span class="arcade-stat-val">⭐ ${summary.totalCoins}</span>
      </div>
    </div>

    ${!canReplay ? `
      <div class="arcade-replay-hint">
        星星幣不足 ${ARCADE_PLAY_COST} ⭐，先返小屋飲水／記餐／摸摸卡比賺幣再嚟玩！
      </div>
    ` : ''}

    <div class="arcade-modal-actions">
      <button id="arcade-btn-replay" class="btn ${canReplay ? 'btn-primary' : 'btn-soft'} btn-block tactile-btn" type="button">
        ${replayLabel}
      </button>
      <button id="arcade-btn-result-exit" class="btn btn-soft btn-block tactile-btn" type="button">
        🏠 返回卡比小屋
      </button>
    </div>
  `;

  resultModal.classList.remove('is-hidden');

  resultCard.querySelector('#arcade-btn-replay')?.addEventListener('click', () => {
    const startRes = startArcadeSession(summary.levelId, summary.levelName);
    if (!startRes.ok) {
      playPop();
      showToast(`星星幣唔夠呀（需要 ${startRes.needed} ⭐，目前 ${startRes.current} ⭐）`);
      return;
    }
    playChime();
    const exitCb = onExitCallback;
    const customLevel = summary.customLevelData || null;
    teardownEngineAndListeners();
    openArcadeOverlay({
      levelId: summary.levelId,
      customLevelData: customLevel,
      sessionToken: startRes.sessionToken,
      onExit: exitCb
    });
  });

  resultCard.querySelector('#arcade-btn-result-exit')?.addEventListener('click', () => {
    playPop();
    closeArcadeOverlay();
  });
}

function mapKeyToAction(code) {
  switch (code) {
    case 'ArrowLeft':
    case 'KeyA':
      return 'left';
    case 'ArrowRight':
    case 'KeyD':
      return 'right';
    case 'ArrowUp':
    case 'KeyW':
    case 'Space':
      return 'jump';
    case 'ArrowDown':
    case 'KeyS':
    case 'KeyC':
      return 'copy';
    case 'KeyZ':
    case 'KeyX':
    case 'KeyJ':
    case 'KeyK':
      return 'inhale';
    default:
      return null;
  }
}

function attachKeyboardListeners() {
  keyDownHandler = (e) => {
    if (!overlayEl) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat && !isFinished) {
        e.preventDefault();
        playPop();
        if (isPaused) {
          hidePauseModal();
        } else {
          showPauseModal();
        }
      }
      return;
    }

    const action = mapKeyToAction(e.code);
    if (!action) return;
    e.preventDefault();
    if (!keyboardHeld.has(action)) {
      keyboardHeld.add(action);
      syncActionInput(action);
    }
  };

  keyUpHandler = (e) => {
    const action = mapKeyToAction(e.code);
    if (!action) return;
    e.preventDefault();
    if (keyboardHeld.has(action)) {
      keyboardHeld.delete(action);
      syncActionInput(action);
    }
  };

  blurHandler = () => {
    releaseAllInputs();
  };

  window.addEventListener('keydown', keyDownHandler, { passive: false });
  window.addEventListener('keyup', keyUpHandler, { passive: false });
  window.addEventListener('blur', blurHandler);
}

function attachTouchListeners() {
  if (!overlayEl) return;
  const bindings = [
    ['left', '#arcade-btn-left'],
    ['right', '#arcade-btn-right'],
    ['copy', '#arcade-btn-copy'],
    ['inhale', '#arcade-btn-inhale'],
    ['jump', '#arcade-btn-jump']
  ];

  bindings.forEach(([action, selector]) => {
    const btn = overlayEl.querySelector(selector);
    if (!btn) return;

    btn.addEventListener('contextmenu', (e) => e.preventDefault());

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (isPaused || isFinished) return;
      try {
        btn.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore synthetic pointer capture errors
      }
      touchPointers[action].add(e.pointerId);
      syncActionInput(action);
    });

    const releasePointer = (e) => {
      e.preventDefault();
      touchPointers[action].delete(e.pointerId);
      syncActionInput(action);
    };

    btn.addEventListener('pointerup', releasePointer);
    btn.addEventListener('pointercancel', releasePointer);
    btn.addEventListener('lostpointercapture', releasePointer);

    if (action === 'copy') {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        if (isPaused || isFinished || !engine || typeof engine.setInput !== 'function') return;
        engine.setInput('copy', true);
        engine.setInput('copy', false);
      });
    }
  });
}

function teardownEngineAndListeners() {
  releaseAllInputs();
  stopArcadeBgm();

  if (keyDownHandler) {
    window.removeEventListener('keydown', keyDownHandler);
    keyDownHandler = null;
  }
  if (keyUpHandler) {
    window.removeEventListener('keyup', keyUpHandler);
    keyUpHandler = null;
  }
  if (blurHandler) {
    window.removeEventListener('blur', blurHandler);
    blurHandler = null;
  }
  if (fullscreenChangeHandler) {
    document.removeEventListener('fullscreenchange', fullscreenChangeHandler);
    document.removeEventListener('webkitfullscreenchange', fullscreenChangeHandler);
    fullscreenChangeHandler = null;
  }
  if (visibilityChangeHandler) {
    document.removeEventListener('visibilitychange', visibilityChangeHandler);
    visibilityChangeHandler = null;
  }

  if (engine && typeof engine.destroy === 'function') {
    try {
      engine.destroy();
    } catch {
      // ignore destroy errors
    }
  }
  engine = null;

  if (overlayEl) {
    overlayEl.remove();
    overlayEl = null;
  }
}

export function closeArcadeOverlay() {
  if (!isFinished && activeSessionToken) {
    cancelArcadeSession(activeSessionToken);
  }
  activeSessionToken = null;
  activeCustomLevelData = null;
  isPaused = false;
  isFinished = false;

  stopArcadeBgm();
  exitArcadeFullscreenAndUnlock();
  teardownEngineAndListeners();
  document.body.classList.remove('arcade-open');

  const cb = onExitCallback;
  onExitCallback = null;
  if (typeof cb === 'function') {
    cb();
  }
}

export function openArcadeOverlay({ levelId, customLevelData = null, sessionToken, onExit } = {}) {
  teardownEngineAndListeners();

  const levelData = resolveLevelData(levelId, customLevelData);
  activeLevelId = levelData.id;
  activeLevelData = levelData;
  activeCustomLevelData = customLevelData || (levelData.isCustom ? levelData : null);
  activeSessionToken = sessionToken || null;
  onExitCallback = typeof onExit === 'function' ? onExit : null;
  isFinished = false;
  isPaused = false;
  latestHud = {
    hp: 6,
    maxHp: 6,
    score: 0,
    coinsCollected: 0,
    enemiesDefeated: 0,
    progress: 0,
    mouthful: false,
    mouthfulType: null,
    ability: null,
    abilityTimer: 0,
    abilityShield: 0,
    boostTimer: 0,
    paused: false,
    combo: 0,
    boss: null
  };

  overlayEl = document.createElement('div');
  overlayEl.id = 'arcade-overlay';
  overlayEl.className = 'arcade-overlay';
  overlayEl.setAttribute('role', 'dialog');
  overlayEl.setAttribute('aria-modal', 'true');
  overlayEl.setAttribute('aria-label', levelData.name || '傳送之星遊樂角');

  overlayEl.innerHTML = `
    <div class="arcade-hud-bar" id="arcade-hud-bar">
      <div class="arcade-hud-left">
        <span class="arcade-hud-pill arcade-hud-level" id="arcade-hud-level">${escapeHtml(levelData.name)}</span>
        <span class="arcade-hud-pill arcade-hud-hp" id="arcade-hud-hp">❤️❤️❤️</span>
        <span class="arcade-hud-pill arcade-hud-score" id="arcade-hud-score">0 分</span>
        <span class="arcade-hud-pill arcade-hud-progress" id="arcade-hud-progress">0%</span>
        <span class="arcade-hud-pill arcade-hud-boost is-hidden" id="arcade-hud-boost">⚡</span>
        <span class="arcade-hud-pill arcade-ability-badge is-hidden" id="arcade-ability-badge">⚔️ 劍士 15s</span>
        <span class="arcade-hud-pill arcade-combo-badge is-hidden" id="arcade-combo-badge">🔥 2x 連擊</span>
      </div>
      <div class="arcade-hud-actions">
        <button id="arcade-btn-fullscreen" class="arcade-hud-btn tactile-btn" type="button" aria-label="全螢幕橫向" title="全螢幕橫向">⛶</button>
        <button id="arcade-btn-bgm" class="arcade-hud-btn tactile-btn" type="button" aria-label="切換背景音樂" title="切換背景音樂">🎵</button>
        <button id="arcade-btn-mute" class="arcade-hud-btn tactile-btn" type="button" aria-label="切換音效">${getMuted() ? '🔇' : '🔊'}</button>
        <button id="arcade-btn-pause" class="arcade-hud-btn tactile-btn" type="button" aria-label="暫停遊戲">⏸</button>
        <button id="arcade-btn-exit" class="arcade-hud-btn arcade-hud-exit-btn tactile-btn" type="button">🏠 返回小屋</button>
      </div>
    </div>

    <div id="arcade-boss-bar" class="arcade-boss-bar is-hidden">
      <div class="arcade-boss-meta">
        <span id="arcade-boss-name" class="arcade-boss-name">🧋 巨無霸宵夜珍奶王</span>
        <span id="arcade-boss-hp-text" class="arcade-boss-hp-text">5 / 5</span>
      </div>
      <div class="arcade-boss-track">
        <div id="arcade-boss-fill" class="arcade-boss-fill" style="width:100%"></div>
      </div>
    </div>

    ${!orientationDismissed ? `
      <div id="arcade-rotate-hint" class="arcade-rotate-hint">
        <span>📱 橫轉手機遊玩視野更寬廣！</span>
        <button id="arcade-btn-dismiss-rotate" class="arcade-rotate-close" type="button" aria-label="關閉提示">✕</button>
      </div>
    ` : ''}

    <div class="arcade-stage-wrap">
      <canvas id="arcade-canvas" width="800" height="450"></canvas>

      <div id="arcade-touch-controls" class="arcade-touch-controls">
        <div class="arcade-touch-left">
          <button id="arcade-btn-left" class="arcade-touch-btn arcade-dpad-btn" type="button" aria-label="向左移動">
            <span class="arcade-btn-icon">◀</span>
          </button>
          <button id="arcade-btn-right" class="arcade-touch-btn arcade-dpad-btn" type="button" aria-label="向右移動">
            <span class="arcade-btn-icon">▶</span>
          </button>
        </div>
        <div class="arcade-touch-right">
          <button id="arcade-btn-copy" class="arcade-touch-btn arcade-action-btn arcade-touch-copy-btn is-hidden" type="button" aria-label="吞下怪物發動複製能力">
            <span class="arcade-btn-label">✨ 變身！</span>
          </button>
          <button id="arcade-btn-inhale" class="arcade-touch-btn arcade-action-btn is-inhale" type="button" aria-label="吸入、吐出星星或使用能力">
            <span class="arcade-btn-label">💨 吸 / 吐</span>
          </button>
          <button id="arcade-btn-jump" class="arcade-touch-btn arcade-action-btn is-jump" type="button" aria-label="跳躍或鼓氣浮空">
            <span class="arcade-btn-label">⬆️ 跳 / 浮空</span>
          </button>
        </div>
      </div>
    </div>

    <div id="arcade-pause-modal" class="arcade-modal-backdrop is-hidden">
      <div class="arcade-modal-card glass-card">
        <div class="arcade-modal-badge">⏸ 遊戲暫停中</div>
        <h3 class="arcade-modal-heading">${escapeHtml(levelData.name)}</h3>
        <div class="arcade-pause-snapshot">
          <span>目前分數：<strong id="arcade-pause-score">0 分</strong></span>
          <span>進度：<strong id="arcade-pause-progress">0%</strong></span>
        </div>
        <div class="arcade-modal-actions">
          <button id="arcade-btn-resume" class="btn btn-primary btn-block tactile-btn" type="button">▶ 繼續冒險</button>
          <button id="arcade-btn-settle-now" class="btn btn-gold btn-block tactile-btn" type="button">🏁 結束並結算目前分數</button>
          <button id="arcade-btn-pause-exit" class="btn btn-soft btn-block tactile-btn" type="button">🏠 返回卡比小屋（不結算）</button>
        </div>
      </div>
    </div>

    <div id="arcade-result-modal" class="arcade-modal-backdrop is-hidden">
      <div id="arcade-result-card" class="arcade-modal-card glass-card"></div>
    </div>
  `;

  document.body.appendChild(overlayEl);
  document.body.classList.add('arcade-open');
  updateMuteButtonVisual();
  updateFullscreenButtonVisual();

  fullscreenChangeHandler = () => {
    updateFullscreenButtonVisual();
  };
  document.addEventListener('fullscreenchange', fullscreenChangeHandler);
  document.addEventListener('webkitfullscreenchange', fullscreenChangeHandler);

  visibilityChangeHandler = () => {
    if (document.hidden && !isPaused && !isFinished) {
      showPauseModal();
    }
  };
  document.addEventListener('visibilitychange', visibilityChangeHandler);

  enterArcadeFullscreenAndLandscape(overlayEl);

  overlayEl.querySelector('#arcade-btn-dismiss-rotate')?.addEventListener('click', () => {
    orientationDismissed = true;
    overlayEl?.querySelector('#arcade-rotate-hint')?.remove();
  });

  overlayEl.querySelector('#arcade-btn-fullscreen')?.addEventListener('click', () => {
    playPop();
    if (isFullscreenActive()) {
      exitArcadeFullscreenAndUnlock();
    } else {
      enterArcadeFullscreenAndLandscape(overlayEl);
    }
  });

  overlayEl.querySelector('#arcade-btn-bgm')?.addEventListener('click', () => {
    const enabled = toggleBgmEnabled();
    playPop();
    if (enabled && !getMuted() && !isPaused && !isFinished) {
      startArcadeBgm((activeLevelData && activeLevelData.theme) || 'cwb_neon');
    } else {
      stopArcadeBgm();
    }
    updateBgmButtonVisual();
  });

  overlayEl.querySelector('#arcade-btn-mute')?.addEventListener('click', () => {
    const muted = toggleMuted();
    if (!muted) {
      playPop();
      if (getBgmEnabled() && !isPaused && !isFinished) {
        startArcadeBgm((activeLevelData && activeLevelData.theme) || 'cwb_neon');
      }
    }
    updateMuteButtonVisual();
  });

  overlayEl.querySelector('#arcade-btn-pause')?.addEventListener('click', () => {
    playPop();
    if (isPaused) {
      hidePauseModal();
    } else {
      showPauseModal();
    }
  });

  overlayEl.querySelector('#arcade-btn-exit')?.addEventListener('click', () => {
    playPop();
    closeArcadeOverlay();
  });

  overlayEl.querySelector('#arcade-btn-resume')?.addEventListener('click', () => {
    playPop();
    hidePauseModal();
  });

  overlayEl.querySelector('#arcade-btn-settle-now')?.addEventListener('click', () => {
    playPop();
    const snap = engine && typeof engine.getSnapshot === 'function' ? engine.getSnapshot() : {};
    handleFinish({
      levelId: activeLevelId,
      levelName: levelData.name,
      score: (snap && snap.score) ?? latestHud.score,
      cleared: false,
      stars: (snap && snap.stars) ?? 0,
      maxCombo: (snap && snap.maxCombo) ?? 0,
      bossDefeated: Boolean(snap && snap.bossDefeated),
      coinsCollected: (snap && snap.coinsCollected) ?? latestHud.coinsCollected,
      enemiesDefeated: (snap && snap.enemiesDefeated) ?? latestHud.enemiesDefeated,
      durationSec: (snap && snap.durationSec) || 0,
      hpRemaining: (snap && snap.hp) ?? latestHud.hp,
      isCustom: Boolean(activeCustomLevelData || levelData.isCustom)
    });
  });

  overlayEl.querySelector('#arcade-btn-pause-exit')?.addEventListener('click', () => {
    playPop();
    closeArcadeOverlay();
  });

  attachTouchListeners();
  attachKeyboardListeners();

  const canvas = overlayEl.querySelector('#arcade-canvas');
  const skinId = getState()?.user_game_state?.equipped_skin || 'classic';

  engine = new KirbyArcadeEngine(canvas, levelData, {
    skinId,
    sfx: {
      jump: () => playJump(),
      float: () => playFloat(),
      inhale: () => playInhale(),
      spit: () => playSpit(),
      collect: () => playCollect(),
      heal: () => playChime(),
      hit: () => playHit(),
      defeat: () => playGameOver(),
      clear: () => playFanfare(),
      bossHit: () => playBossHit(),
      combo: (comboCount) => playCombo(comboCount),
      copy: () => playCopyTransform(),
      bubble: () => playBubbleShot(),
      fire: () => playFireDash(),
      sword: () => playSwordSlash()
    },
    onHudUpdate: (hud) => {
      updateHudDisplay(hud);
    },
    onFinish: (result) => {
      handleFinish(result);
    }
  });

  window.__KIRBY_ARCADE_DEBUG__ = Object.freeze({
    getSnapshot: () => (engine && typeof engine.getSnapshot === 'function' ? engine.getSnapshot() : null)
  });

  engine.start();
  startArcadeBgm(levelData.theme || 'cwb_neon');
  updateBgmButtonVisual();
}
