// =========================================================
// Tab 1: ⭐ 卡比小屋 (Bio-Mirroring, Tap/Rub Petting, 3-Layer Stage, Shop/Gacha/Mail)
// =========================================================

import {
  REWARDS,
  SHOP_SKINS,
  SHOP_THEMES,
  DECOR_ITEMS,
  GACHA_COST,
  SHIELD_REFILL_COST,
  MAX_SHIELDS,
  BOYFRIEND_COUPONS,
  NUTRITION_TARGETS
} from '../config.js';
import {
  getState,
  resolveKirbyState,
  resolveKirbySprite,
  recordPetInteraction,
  releasePetHold,
  setActiveTab,
  isHealthSafetyLocked,
  getEligibleCheerMessages,
  claimCheerMessage,
  buyOrEquipSkin,
  buyOrEquipTheme,
  buyOrToggleDecor,
  buyShieldRefill,
  isUnlocked,
  getGachaCatalog,
  pullGacha,
  buyBoyfriendCoupon,
  redeemCouponRecord,
  getArcadeStatus,
  startArcadeSession,
  showToast
} from '../state.js';
import { playPop, playPet, playChime, playFanfare } from '../audio.js';
import { emitHearts, emitConfetti } from '../particles.js';
import { ARCADE_LEVELS } from '../../games/kirby-adventure/levels.js';
import { openArcadeOverlay } from '../../games/kirby-adventure/overlay.js';
import { parseTiledMapJson, buildSampleTiledJson } from '../../games/kirby-adventure/tiledAdapter.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderBgDecorations(themeId, isNightSleep) {
  if (isNightSleep || themeId === 'starlight') {
    return `
      <div class="night-star" style="top:16%;left:18%;width:4px;height:4px;--dur:2.4s"></div>
      <div class="night-star" style="top:24%;left:78%;width:5px;height:5px;--dur:3.1s;--delay:.5s"></div>
      <div class="night-star" style="top:12%;left:52%;width:3px;height:3px;--dur:2.8s;--delay:1s"></div>
      <div class="night-star" style="top:34%;left:32%;width:4px;height:4px;--dur:3.6s;--delay:.3s"></div>
      <div class="stage-floor-glow"></div>
    `;
  }
  if (themeId === 'mint_soda') {
    return `
      <div class="soda-bubble" style="left:14%;width:12px;height:12px;--dur:4.2s;--delay:0s"></div>
      <div class="soda-bubble" style="left:30%;width:8px;height:8px;--dur:5.1s;--delay:1.1s"></div>
      <div class="soda-bubble" style="left:66%;width:14px;height:14px;--dur:4.7s;--delay:0.5s"></div>
      <div class="soda-bubble" style="left:82%;width:9px;height:9px;--dur:3.9s;--delay:1.9s"></div>
      <div class="soda-bubble" style="left:48%;width:7px;height:7px;--dur:5.4s;--delay:2.3s"></div>
      <div class="stage-floor-glow"></div>
    `;
  }
  if (themeId === 'sakura') {
    return `
      <div class="sakura-petal" style="left:12%;--dur:4.8s;--delay:0s"></div>
      <div class="sakura-petal" style="left:34%;--dur:5.6s;--delay:1.2s"></div>
      <div class="sakura-petal" style="left:58%;--dur:4.4s;--delay:0.6s"></div>
      <div class="sakura-petal" style="left:82%;--dur:5.2s;--delay:1.8s"></div>
      <div class="stage-floor-glow"></div>
    `;
  }
  if (themeId === 'sunset_harbor') {
    return `
      <div class="sunset-sun"></div>
      <div class="sunset-wave"></div>
      <div class="fountain-sparkle" style="top:22%;left:22%;--dur:3.1s">✨</div>
      <div class="fountain-sparkle" style="top:28%;left:78%;--dur:2.6s;--delay:.7s">✨</div>
      <div class="stage-floor-glow"></div>
    `;
  }
  if (themeId === 'cafe') {
    return `
      <div class="cafe-bunting"></div>
      <div class="stage-floor-glow"></div>
    `;
  }
  if (themeId === 'cwb_night') {
    return `
      <div class="cwb-skyline">
        <div class="cwb-building" style="height:44px"></div>
        <div class="cwb-building" style="height:68px"></div>
        <div class="cwb-building" style="height:52px"></div>
        <div class="cwb-building" style="height:74px"></div>
        <div class="cwb-building" style="height:46px"></div>
        <div class="cwb-building" style="height:62px"></div>
      </div>
      <div class="stage-floor-glow"></div>
    `;
  }
  if (themeId === 'dream_fountain') {
    return `
      <div class="fountain-rainbow"></div>
      <div class="fountain-sparkle" style="top:14%;left:18%;--dur:2.5s">✨</div>
      <div class="fountain-sparkle" style="top:18%;left:80%;--dur:3.0s;--delay:.4s">💫</div>
      <div class="fountain-sparkle" style="top:34%;left:28%;--dur:2.7s;--delay:.9s">🌟</div>
      <div class="fountain-sparkle" style="top:32%;left:70%;--dur:3.3s;--delay:1.2s">✨</div>
      <div class="stage-floor-glow"></div>
    `;
  }
  return `<div class="stage-floor-glow"></div>`;
}

function renderDecorSlot(decorId) {
  if (!decorId) return '';
  const item = DECOR_ITEMS.find((d) => d.id === decorId);
  if (!item) return '';
  if (item.type === 'sprite') {
    const pixelCls = item.pixelated ? 'pixel-sprite' : '';
    const medalCls = item.id === 'medal' ? 'is-medal' : '';
    return `
      <div class="decor-item-card">
        <img src="${item.path}" alt="${escapeHtml(item.name_zh)}" draggable="false" class="decor-sprite ${pixelCls} ${medalCls}" />
        <span class="decor-label">${escapeHtml(item.name_zh)}</span>
      </div>
    `;
  }
  return `
    <div class="decor-item-card">
      <div class="decor-custom-icon">${item.icon}</div>
      <span class="decor-label">${escapeHtml(item.name_zh)}</span>
    </div>
  `;
}

export function renderKirbyRoom(container, { openModal, closeModal }) {
  const state = getState();
  const kirbyState = resolveKirbyState(state);
  const sprite = resolveKirbySprite(kirbyState);
  const themeId = state.user_game_state.equipped_theme || 'pink_neon';
  const themeObj = SHOP_THEMES.find((t) => t.id === themeId) || SHOP_THEMES[0];
  const equippedDecor = state.user_game_state.equipped_decor || [];
  const eligibleLetters = getEligibleCheerMessages();
  const petSec = state.today.pet_seconds || 0;
  const petPct = Math.min(100, Math.round((petSec / REWARDS.petTargetSeconds) * 100));
  const petDone = Boolean(state.today.rewards_claimed && state.today.rewards_claimed.pet_5s);

  const speechText = state.ui.petDialogueOverride || kirbyState.speech;
  const safetyLocked = isHealthSafetyLocked(state);
  const arcadeStatus = getArcadeStatus();

  container.innerHTML = `
    <div class="kirby-room-header-bar">
      <span class="tag-badge">🏡 每日摸摸＆換裝小屋</span>
      <button id="btn-warp-star" class="warp-star-btn tactile-btn glow-pulse" type="button">
        <span>⭐ 傳送之星遊樂角</span>
        ${arcadeStatus.freePlayAvailable ? '<span class="warp-free-pill">FREE</span>' : ''}
      </button>
    </div>

    <section class="kirby-stage ${kirbyState.key === 'night_sleep' ? 'is-night-sleep' : ''}" id="kirby-stage">
      <!-- Layer 0: Background Theme -->
      <div class="stage-bg-layer theme-${escapeHtml(themeId)}">
        ${renderBgDecorations(themeId, kirbyState.key === 'night_sleep')}
      </div>

      <!-- Top Stage HUD -->
      <div class="stage-top-hud">
        <span class="stage-status-chip" id="kirby-state-badge">${escapeHtml(kirbyState.badge)}</span>
        <span class="stage-theme-chip">${escapeHtml(themeObj.name_zh)}</span>
      </div>

      <!-- Flying Postman Waddle Dee -->
      ${eligibleLetters.length > 0 ? `
        <button id="btn-postman-banner" class="postman-banner tactile-btn postman-fly" type="button">
          <img src="./assets/kirby/hd/waddle_dee.gif" alt="郵差瓦豆魯迪" draggable="false" class="postman-avatar" />
          <div class="postman-copy">
            <div class="postman-title">📮 郵差瓦豆魯迪飛過嚟！有 ${eligibleLetters.length} 封未讀應援信</div>
            <div class="postman-sub">${escapeHtml(eligibleLetters[0].title)}</div>
          </div>
          <span class="tag-badge gold">拆信 💌</span>
        </button>
      ` : ''}

      <!-- Layer 1 (Left & Right Decor) + Layer 2 (Center Kirby) -->
      <div class="stage-arena">
        <div class="stage-decor-slot" id="stage-decor-left">
          ${renderDecorSlot(equippedDecor[0])}
        </div>

        <div class="stage-kirby-layer" id="kirby-touch-zone" role="button" tabindex="0" aria-label="摸摸卡比互動區">
          <img
            id="kirby-stage-sprite"
            src="${sprite.path}"
            alt="星之卡比"
            draggable="false"
            class="kirby-main-sprite ${sprite.pixelated ? 'pixel-sprite' : ''} ${state.ui.isPetting ? 'kirby-squish' : 'kirby-float'}"
          />
        </div>

        <div class="stage-decor-slot" id="stage-decor-right">
          ${renderDecorSlot(equippedDecor[1])}
        </div>
      </div>

      <!-- Bio-Mirroring Speech Bubble -->
      <div id="kirby-speech-bubble" class="kirby-speech-bubble ${kirbyState.actionTab ? 'is-clickable' : ''}">
        ${escapeHtml(speechText)}
        ${kirbyState.actionTab ? `<div style="font-size:0.68rem;color:var(--pink-deep);margin-top:3px;">👆 撳呢度即刻前往處理</div>` : ''}
      </div>
    </section>

    ${safetyLocked ? `
      <div class="safety-banner" id="room-safety-banner">
        <span>🛡️</span>
        <span>健康安全鎖提醒：今日暫錄 ${state.today.total_kcal} kcal（低於 1,100 kcal），系統已暫停發放達標獎金，記得食夠營養呀～</span>
      </div>
    ` : ''}

    <!-- Petting Meter -->
    <section class="glass-card pet-meter-card">
      <div class="pet-meter-row">
        <span>💗 摸摸卡比解壓（輕篤或左右掃動）</span>
        <span id="pet-meter-label" style="color:var(--pink-deep)">
          ${petDone ? '✅ 今日已領 +15 ⭐' : `${petSec.toFixed(1)} / 5.0 秒（+15 ⭐）`}
        </span>
      </div>
      <div class="progress-track">
        <div id="pet-meter-bar" class="progress-fill" style="width:${petPct}%"></div>
      </div>
    </section>

    <!-- 4 Quick Access Actions (2x2 Grid) -->
    <section class="quick-action-grid">
      <button id="btn-open-wardrobe" class="quick-action-tile tactile-btn" type="button">
        <span class="quick-tile-icon">👗</span>
        <span class="quick-tile-title">換裝＆佈置</span>
        <span class="quick-tile-sub">造型 / 主題 / 擺設</span>
      </button>
      <button id="btn-open-shop" class="quick-action-tile tactile-btn" type="button">
        <span class="quick-tile-icon">🎰</span>
        <span class="quick-tile-title">扭蛋＆商店</span>
        <span class="quick-tile-sub">100幣抽 / 情侶券</span>
      </button>
      <button id="btn-open-inbox" class="quick-action-tile tactile-btn" type="button">
        <span class="quick-tile-icon">💌</span>
        <span class="quick-tile-title">回憶信箱</span>
        <span class="quick-tile-sub">${eligibleLetters.length > 0 ? `${eligibleLetters.length} 封未拆` : '重溫男友應援'}</span>
      </button>
      <button id="btn-quick-arcade" class="quick-action-tile is-arcade tactile-btn" type="button">
        ${arcadeStatus.freePlayAvailable ? '<span class="warp-free-pill quick-tile-free-pill">FREE</span>' : ''}
        <span class="quick-tile-icon">🎮</span>
        <span class="quick-tile-title">傳送之星冒險</span>
        <span class="quick-tile-sub">${arcadeStatus.freePlayAvailable ? '免費 1 局！賺 ⭐' : `${arcadeStatus.officialStageCount} 大關卡 · 賺 ⭐`}</span>
      </button>
    </section>

    <!-- Today Summary Snapshot -->
    <section class="glass-card section-card">
      <div class="section-head">
        <h2 class="section-title">✨ 今日減脂節奏速覽</h2>
        <span class="tag-badge cyan">${state.today.work_mode === 'wfh' ? '🏠 WFH' : '🏢 銅鑼灣'}</span>
      </div>
      <div class="chip-row" style="justify-content:space-between;">
        <button id="btn-quick-to-meals" class="btn btn-soft btn-sm tactile-btn" type="button" style="flex:1">
          🍽️ ${state.today.total_kcal} / ${NUTRITION_TARGETS.kcalMax} kcal
        </button>
        <button id="btn-quick-to-water" class="btn btn-soft btn-sm tactile-btn" type="button" style="flex:1">
          💧 ${state.today.water_ml} / ${NUTRITION_TARGETS.waterMin} ml
        </button>
        <button id="btn-quick-to-core" class="btn btn-soft btn-sm tactile-btn" type="button" style="flex:1">
          🔥 核心 ${state.today.core_workout_done ? '✅' : '未做'}
        </button>
      </div>
    </section>
  `;

  // Bind Warp Star Phase 3 Arcade Lobby Modal
  container.querySelector('#btn-warp-star')?.addEventListener('click', () => {
    playPop();
    openArcadeLobbyModal(openModal, closeModal);
  });

  container.querySelector('#btn-quick-arcade')?.addEventListener('click', () => {
    playPop();
    openArcadeLobbyModal(openModal, closeModal);
  });

  // Bind Speech Bubble Quick Jump
  const speechBubble = container.querySelector('#kirby-speech-bubble');
  if (speechBubble && kirbyState.actionTab) {
    speechBubble.addEventListener('click', () => {
      playPop();
      setActiveTab(kirbyState.actionTab);
    });
  }

  // Bind Quick Snapshot Jumps
  container.querySelector('#btn-quick-to-meals')?.addEventListener('click', () => {
    playPop();
    setActiveTab('meals');
  });
  container.querySelector('#btn-quick-to-water')?.addEventListener('click', () => {
    playPop();
    setActiveTab('tracker');
  });
  container.querySelector('#btn-quick-to-core')?.addEventListener('click', () => {
    playPop();
    setActiveTab('tracker');
  });

  // Bind Tap & Rub Petting Interaction
  const touchZone = container.querySelector('#kirby-touch-zone');
  if (touchZone) {
    let isRubbing = false;
    let activePointerId = null;
    let lastX = 0;
    let accumMove = 0;
    let lastMoveStamp = 0;

    const triggerPetBurst = (clientX, clientY, deltaSec, keepHeld) => {
      const spriteEl = container.querySelector('#kirby-stage-sprite');
      if (spriteEl) {
        spriteEl.classList.remove('kirby-squish');
        void spriteEl.offsetWidth;
        spriteEl.classList.add('kirby-squish');
      }
      playPet();
      emitHearts(clientX, clientY, 5);
      const res = recordPetInteraction(deltaSec, { keepHeld });
      if (res.justUnlockedReward) {
        playChime();
        emitConfetti(22);
      }
    };

    touchZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      isRubbing = true;
      activePointerId = e.pointerId;
      try {
        touchZone.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore synthetic pointer capture errors
      }
      lastX = e.clientX;
      accumMove = 0;
      lastMoveStamp = Date.now();
      triggerPetBurst(e.clientX, e.clientY, 0.85, true);
    });

    touchZone.addEventListener('pointermove', (e) => {
      if (!isRubbing) return;
      const dx = Math.abs(e.clientX - lastX);
      lastX = e.clientX;
      accumMove += dx;
      const nowMs = Date.now();
      if (accumMove >= 20 && nowMs - lastMoveStamp >= 160) {
        accumMove = 0;
        lastMoveStamp = nowMs;
        triggerPetBurst(e.clientX, e.clientY, 0.55, true);
      }
    });

    const stopRub = (e) => {
      if (!isRubbing) return;
      isRubbing = false;
      if (activePointerId !== null) {
        try {
          touchZone.releasePointerCapture?.(activePointerId);
        } catch {
          // ignore
        }
        activePointerId = null;
      } else if (e && e.pointerId !== undefined) {
        try {
          touchZone.releasePointerCapture?.(e.pointerId);
        } catch {
          // ignore
        }
      }
      releasePetHold();
    };
    touchZone.addEventListener('pointerup', stopRub);
    touchZone.addEventListener('pointercancel', stopRub);
  }

  // Bind Postman Banner
  container.querySelector('#btn-postman-banner')?.addEventListener('click', () => {
    playPop();
    openCheerLetterModal(eligibleLetters[0], openModal, closeModal);
  });

  // Bind Quick Action Modals
  container.querySelector('#btn-open-wardrobe')?.addEventListener('click', () => {
    playPop();
    openWardrobeModal(openModal, 'skins');
  });

  container.querySelector('#btn-open-shop')?.addEventListener('click', () => {
    playPop();
    openShopModal(openModal, 'gacha');
  });

  container.querySelector('#btn-open-inbox')?.addEventListener('click', () => {
    playPop();
    openInboxModal(openModal, closeModal);
  });
}

function openCheerLetterModal(msg, openModal, closeModal) {
  if (!msg) return;
  openModal('📮 郵差瓦豆魯迪專遞', `
    <div style="display:flex;flex-direction:column;gap:12px;">
      <div style="display:flex;align-items:center;gap:10px;background:var(--gold-soft);padding:10px;border-radius:14px;border:1px solid rgba(255,184,46,0.45);">
        <img src="./assets/kirby/hd/waddle_dee.gif" alt="瓦豆魯迪" style="width:52px;height:42px;object-fit:contain;" />
        <div>
          <div style="font-size:0.86rem;font-weight:900;">${escapeHtml(msg.title)}</div>
          <div style="font-size:0.74rem;font-weight:800;color:var(--pink-deep);">附送私房星星幣利是：+${msg.bonus_coins || 0} ⭐</div>
        </div>
      </div>
      <div style="background:var(--chip-bg);padding:14px;border-radius:16px;border:1.5px solid var(--glass-border);font-size:0.86rem;line-height:1.65;font-weight:700;">
        ${escapeHtml(msg.content)}
      </div>
      ${!msg.is_read ? `
        <button id="btn-claim-cheer" class="btn btn-gold btn-block tactile-btn" type="button">
          💌 拆信領取 +${msg.bonus_coins || 0} ⭐ 並收藏
        </button>
      ` : `
        <button id="btn-close-claimed-cheer" class="btn btn-soft btn-block tactile-btn" type="button">
          已收藏於回憶信箱 ✨
        </button>
      `}
    </div>
  `);

  document.getElementById('btn-claim-cheer')?.addEventListener('click', () => {
    claimCheerMessage(msg.msg_id);
    playFanfare();
    emitConfetti(30);
    closeModal();
  });
  document.getElementById('btn-close-claimed-cheer')?.addEventListener('click', () => {
    playPop();
    closeModal();
  });
}

function openWardrobeModal(openModal, activeSubTab = 'skins') {
  const s = getState();
  const coins = s.user_game_state.star_coins;
  const equippedSkin = s.user_game_state.equipped_skin;
  const equippedTheme = s.user_game_state.equipped_theme;
  const equippedDecor = s.user_game_state.equipped_decor || [];

  let gridHtml = '';
  if (activeSubTab === 'skins') {
    gridHtml = `
      <div class="shop-grid">
        ${SHOP_SKINS.map((sk) => {
          const owned = isUnlocked(`skin:${sk.id}`);
          const equipped = equippedSkin === sk.id;
          return `
            <div class="shop-item-card ${equipped ? 'is-equipped' : ''}">
              <img src="${sk.path}" alt="${escapeHtml(sk.name_zh)}" class="shop-item-img ${sk.pixelated ? 'pixel-sprite' : ''}" />
              <div style="font-size:0.8rem;font-weight:900;">${escapeHtml(sk.name_zh)}</div>
              <div style="font-size:0.68rem;color:var(--text-sub);line-height:1.3;">${escapeHtml(sk.desc)}</div>
              <button class="btn btn-sm btn-block tactile-btn ${equipped ? 'btn-soft' : (owned ? 'btn-cyan' : 'btn-primary')}" data-buy-skin="${sk.id}" type="button">
                ${equipped ? '✅ 穿緊' : (owned ? '換上造型' : `解鎖 ${sk.cost} ⭐`)}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (activeSubTab === 'themes') {
    gridHtml = `
      <div class="shop-grid">
        ${SHOP_THEMES.map((th) => {
          const owned = isUnlocked(`theme:${th.id}`);
          const equipped = equippedTheme === th.id;
          return `
            <div class="shop-item-card ${equipped ? 'is-equipped' : ''}">
              <span class="tag-badge">${escapeHtml(th.badge)}</span>
              <div style="font-size:0.82rem;font-weight:900;">${escapeHtml(th.name_zh)}</div>
              <div style="font-size:0.68rem;color:var(--text-sub);line-height:1.3;">${escapeHtml(th.desc)}</div>
              <button class="btn btn-sm btn-block tactile-btn ${equipped ? 'btn-soft' : (owned ? 'btn-cyan' : 'btn-primary')}" data-buy-theme="${th.id}" type="button">
                ${equipped ? '✅ 套用中' : (owned ? '套用背景' : `解鎖 ${th.cost} ⭐`)}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else {
    const officialStageCount = getArcadeStatus().officialStageCount || 4;
    gridHtml = `
      <div style="font-size:0.74rem;color:var(--text-sub);font-weight:700;">
        左右固定安全位最多同時擺放 2 件擺設（目前：${equippedDecor.length}/2）。亦可經 100 幣扭蛋隨機抽中！
      </div>
      <div class="shop-grid">
        ${DECOR_ITEMS.map((dc) => {
          const owned = isUnlocked(`decor:${dc.id}`);
          const equipped = equippedDecor.includes(dc.id);
          const lockedExclusive = Boolean(dc.arcadeExclusive && !owned);
          const btnClass = equipped ? 'btn-soft' : (owned ? 'btn-cyan' : (lockedExclusive ? 'btn-soft' : 'btn-primary'));
          const btnText = equipped
            ? '收起擺設'
            : (owned ? '放上小屋' : (lockedExclusive ? `🔒 通關${officialStageCount}關解鎖` : `解鎖 ${dc.cost} ⭐`));
          return `
            <div class="shop-item-card ${equipped ? 'is-equipped' : ''}">
              ${dc.type === 'sprite'
                ? `<img src="${dc.path}" alt="${escapeHtml(dc.name_zh)}" class="shop-item-img ${dc.pixelated ? 'pixel-sprite' : ''}" />`
                : `<div style="font-size:2.2rem;line-height:56px;">${dc.icon}</div>`
              }
              <div style="font-size:0.8rem;font-weight:900;">${escapeHtml(dc.name_zh)}</div>
              <div style="font-size:0.68rem;color:var(--text-sub);line-height:1.3;">${escapeHtml(dc.desc)}</div>
              <button class="btn btn-sm btn-block tactile-btn ${btnClass}" data-buy-decor="${dc.id}" type="button">
                ${btnText}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  openModal('👗 卡比換裝＆小屋佈置', `
    <div style="display:flex;align-items:center;justify-content:space-between;">
      <span class="tag-badge gold">目前餘額：${coins} ⭐</span>
      <span style="font-size:0.72rem;color:var(--text-sub);font-weight:700;">三層防穿幫系統</span>
    </div>
    <div class="chip-row">
      <button class="chip tactile-btn ${activeSubTab === 'skins' ? 'is-active' : ''}" data-wardrobe-tab="skins" type="button">🎀 變身造型</button>
      <button class="chip tactile-btn ${activeSubTab === 'themes' ? 'is-active' : ''}" data-wardrobe-tab="themes" type="button">🌌 小屋背景</button>
      <button class="chip tactile-btn ${activeSubTab === 'decor' ? 'is-active' : ''}" data-wardrobe-tab="decor" type="button">🪑 左右擺設</button>
    </div>
    ${gridHtml}
  `);

  document.querySelectorAll('[data-wardrobe-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      openWardrobeModal(openModal, btn.getAttribute('data-wardrobe-tab'));
    });
  });

  document.querySelectorAll('[data-buy-skin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = buyOrEquipSkin(btn.getAttribute('data-buy-skin'));
      if (res.ok) {
        playChime();
        openWardrobeModal(openModal, 'skins');
      }
    });
  });

  document.querySelectorAll('[data-buy-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = buyOrEquipTheme(btn.getAttribute('data-buy-theme'));
      if (res.ok) {
        playChime();
        openWardrobeModal(openModal, 'themes');
      }
    });
  });

  document.querySelectorAll('[data-buy-decor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = buyOrToggleDecor(btn.getAttribute('data-buy-decor'));
      if (res.ok) {
        playChime();
        openWardrobeModal(openModal, 'decor');
      }
    });
  });
}

function openShopModal(openModal, activeSubTab = 'gacha', lastGachaItem = null) {
  const s = getState();
  const coins = s.user_game_state.star_coins;
  const shieldCount = s.user_game_state.shield_count || 0;
  const catalog = getGachaCatalog();
  const stickersCount = catalog.filter((item) => item.kind === 'sticker').length;
  const decorCount = catalog.filter((item) => item.kind === 'decor').length;
  const quotesCount = catalog.filter((item) => item.kind === 'quote').length;
  const exclusiveCount = stickersCount + quotesCount;
  const ownedCount = catalog.filter((item) => isUnlocked(item.token)).length;
  const allCollected = catalog.length > 0 && ownedCount >= catalog.length;
  const couponsLog = s.user_game_state.coupons_log || [];

  let bodyHtml = '';
  if (activeSubTab === 'gacha') {
    bodyHtml = `
      <div style="text-align:center;background:var(--chip-bg);padding:14px;border-radius:18px;border:1.5px solid var(--glass-border);">
        ${lastGachaItem ? `
          <div style="margin-bottom:8px;">
            <span class="tag-badge gold">🎉 抽中！${escapeHtml(lastGachaItem.rarity)}</span>
            ${lastGachaItem.path ? `<img src="${lastGachaItem.path}" alt="${escapeHtml(lastGachaItem.name_zh)}" class="${lastGachaItem.pixelated ? 'pixel-sprite' : ''}" style="width:86px;height:86px;object-fit:contain;margin:8px auto;" />` : ''}
            ${lastGachaItem.icon ? `<div style="font-size:2.6rem;margin:6px 0;">${lastGachaItem.icon}</div>` : ''}
            <div style="font-size:0.94rem;font-weight:900;">${escapeHtml(lastGachaItem.name_zh)}</div>
            ${lastGachaItem.quote ? `<div style="font-size:0.8rem;margin-top:6px;font-weight:700;color:var(--pink-deep);">${escapeHtml(lastGachaItem.quote)}</div>` : ''}
          </div>
        ` : `
          <img src="./assets/kirby/hd/party.gif" alt="卡比扭蛋機" style="width:94px;height:80px;object-fit:contain;margin:0 auto 6px;" />
          <div style="font-size:0.86rem;font-weight:900;">
            ${allCollected ? '✨ 已集齊全圖鑑！開啟「幸運星塵盲盒」' : '神秘卡比扭蛋機（保證唔重複！）'}
          </div>
          <div style="font-size:0.74rem;color:var(--text-sub);margin-top:4px;">
            ${allCollected
              ? `全 ${catalog.length} 款藏品已解鎖！每次抽「✨ 幸運星塵盲盒」贈送暖心鼓勵語錄＋隨機 30–70 ⭐ 回贈！`
              : `包含 ${stickersCount} 款官方動態貼圖＋${decorCount} 款小屋擺設＋${quotesCount} 款隱藏版男朋友語錄卡（共 ${catalog.length} 款，含 ${exclusiveCount} 款扭蛋限定！）`}
          </div>
        `}
        <div style="font-size:0.74rem;font-weight:800;margin:8px 0;color:var(--text-sub);">
          圖鑑收集進度：${ownedCount} / ${catalog.length} ${allCollected ? '👑 ALL COLLECTED!' : ''}
        </div>
        <button id="btn-pull-gacha" class="btn btn-primary btn-block tactile-btn" type="button">
          ${allCollected
            ? `✨ 幸運星塵盲盒（${GACHA_COST} ⭐ · 回贈 30–70⭐）`
            : `🎰 轉一次扭蛋（${GACHA_COST} ⭐）`}
        </button>
      </div>

      <div style="font-size:0.8rem;font-weight:900;margin-top:4px;">📖 已解鎖扭蛋圖鑑</div>
      <div class="shop-grid">
        ${catalog.map((item) => {
          const unlocked = isUnlocked(item.token);
          return `
            <div class="shop-item-card" style="opacity:${unlocked ? '1' : '0.45'}">
              ${unlocked && item.path
                ? `<img src="${item.path}" alt="${escapeHtml(item.name_zh)}" class="shop-item-img ${item.pixelated ? 'pixel-sprite' : ''}" />`
                : `<div style="font-size:1.7rem;line-height:56px;">${unlocked ? (item.icon || '💌') : '❔'}</div>`
              }
              <div style="font-size:0.74rem;font-weight:900;">${unlocked ? escapeHtml(item.name_zh) : '未解鎖神秘圖鑑'}</div>
              <div style="font-size:0.65rem;color:var(--text-sub);">${escapeHtml(item.rarity)}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else {
    const shieldFull = shieldCount >= MAX_SHIELDS;
    bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div class="glass-card" style="padding:12px;border-radius:16px;border-color:rgba(38,215,232,0.55);background:var(--cyan-soft);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div style="font-size:0.86rem;font-weight:900;">🛡️ 星星保護盾補給</div>
            <span class="tag-badge cyan">持有 ${shieldCount} / ${MAX_SHIELDS}</span>
          </div>
          <p style="font-size:0.73rem;color:var(--text-sub);margin:5px 0 8px;line-height:1.45;">
            大餐／聚餐免罪專用！除咗每週打卡滿 5 日免費送 1 張，亦可以隨時補購（上限 ${MAX_SHIELDS} 張）。
          </p>
          <button id="btn-buy-shield-refill" class="btn btn-cyan btn-sm btn-block tactile-btn" type="button" ${shieldFull ? 'disabled' : ''}>
            ${shieldFull
              ? `✅ 星星保護盾已達上限（${shieldCount}/${MAX_SHIELDS}）`
              : `🛡️ 補購星星保護盾 · ${SHIELD_REFILL_COST} ⭐`}
          </button>
        </div>

        <div style="font-size:0.8rem;font-weight:900;margin-top:2px;">🎟️ 男朋友現實兌換券商店（${BOYFRIEND_COUPONS.length} 款）</div>
        ${BOYFRIEND_COUPONS.map((cp) => `
          <div class="glass-card" style="padding:12px;border-radius:16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div style="font-size:0.84rem;font-weight:900;">${escapeHtml(cp.name_zh)}</div>
              <span class="tag-badge gold">${cp.cost} ⭐</span>
            </div>
            <p style="font-size:0.74rem;color:var(--text-sub);margin:6px 0 8px;line-height:1.45;">${escapeHtml(cp.desc)}</p>
            <button class="btn btn-gold btn-sm btn-block tactile-btn" data-buy-coupon="${cp.id}" type="button">
              兌換呢張券（${cp.cost} ⭐）
            </button>
          </div>
        `).join('')}

        <div style="font-size:0.8rem;font-weight:900;margin-top:6px;">💼 我的兌換券銀包（${couponsLog.length}）</div>
        ${couponsLog.length === 0 ? `
          <div style="font-size:0.75rem;color:var(--text-sub);padding:10px;text-align:center;background:var(--chip-bg);border-radius:14px;">
            暫時未有兌換券～ 每日打卡 100–150 幣，好快換到第一張！
          </div>
        ` : couponsLog.map((rec) => {
          const waHref = `https://wa.me/?text=${encodeURIComponent(rec.whatsappText || `我使用咗兌換券：${rec.name_zh}`)}`;
          return `
            <div class="glass-card" style="padding:12px;border-radius:16px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-size:0.82rem;font-weight:900;">${escapeHtml(rec.name_zh)}</span>
                <span class="tag-badge ${rec.used ? 'mint' : 'gold'}">${rec.used ? '已核銷' : '可使用'}</span>
              </div>
              <div style="font-size:0.68rem;color:var(--text-sub);margin:4px 0 8px;">領取日期：${escapeHtml(rec.purchased_at)}</div>
              ${!rec.used ? `
                <button class="btn btn-primary btn-sm btn-block tactile-btn" data-use-coupon="${escapeHtml(rec.uid)}" type="button">
                  ✅ 使用兌換券並通知男朋友
                </button>
              ` : `
                <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn btn-cyan btn-sm btn-block tactile-btn">
                  📲 WhatsApp 搵男朋友找數！
                </a>
              `}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  openModal('🎰 卡比扭蛋＆情侶兌換商店', `
    <div style="display:flex;align-items:center;justify-content:space-between;">
      <span class="tag-badge gold">目前餘額：${coins} ⭐</span>
      <span style="font-size:0.72rem;color:var(--text-sub);font-weight:700;">🛡️ 保護盾 ${shieldCount}/${MAX_SHIELDS}</span>
    </div>
    <div class="chip-row">
      <button class="chip tactile-btn ${activeSubTab === 'gacha' ? 'is-active' : ''}" data-shop-tab="gacha" type="button">🎰 100 幣神秘扭蛋</button>
      <button class="chip tactile-btn ${activeSubTab === 'coupons' ? 'is-active' : ''}" data-shop-tab="coupons" type="button">🎟️ 保護盾＆兌換券 (${couponsLog.length})</button>
    </div>
    ${bodyHtml}
  `);

  document.querySelectorAll('[data-shop-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      openShopModal(openModal, btn.getAttribute('data-shop-tab'));
    });
  });

  document.getElementById('btn-pull-gacha')?.addEventListener('click', () => {
    const res = pullGacha();
    if (res.ok) {
      playFanfare();
      emitConfetti(28);
      openShopModal(openModal, 'gacha', res.item);
    }
  });

  document.getElementById('btn-buy-shield-refill')?.addEventListener('click', () => {
    const res = buyShieldRefill();
    if (res.ok) {
      playChime();
      emitConfetti(20);
      openShopModal(openModal, 'coupons');
    } else {
      playPop();
    }
  });

  document.querySelectorAll('[data-buy-coupon]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = buyBoyfriendCoupon(btn.getAttribute('data-buy-coupon'));
      if (res.ok) {
        playFanfare();
        emitConfetti(26);
        openShopModal(openModal, 'coupons');
      }
    });
  });

  document.querySelectorAll('[data-use-coupon]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = redeemCouponRecord(btn.getAttribute('data-use-coupon'));
      if (rec) {
        playChime();
        emitConfetti(20);
        openShopModal(openModal, 'coupons');
      }
    });
  });
}

function openInboxModal(openModal, closeModal) {
  const s = getState();
  const eligible = getEligibleCheerMessages();
  const claimed = (s.cheer_messages || []).filter((m) => m.is_read);
  const quotes = getGachaCatalog().filter((q) => q.kind === 'quote' && isUnlocked(q.token));

  openModal('💌 回憶信箱（男朋友秘密應援）', `
    <div style="font-size:0.78rem;font-weight:900;">📮 待拆信件（${eligible.length}）</div>
    ${eligible.length === 0 ? `
      <div style="font-size:0.74rem;color:var(--text-sub);background:var(--chip-bg);padding:10px;border-radius:12px;">
        暫時未有新信件～ 保持打卡，郵差瓦豆魯迪隨時再飛嚟！
      </div>
    ` : eligible.map((msg) => `
      <div class="glass-card" style="padding:11px;border-radius:14px;border-color:var(--gold-neon);">
        <div style="font-size:0.83rem;font-weight:900;">${escapeHtml(msg.title)}</div>
        <div style="font-size:0.72rem;color:var(--pink-deep);font-weight:800;margin:4px 0 8px;">利是：+${msg.bonus_coins || 0} ⭐</div>
        <button class="btn btn-gold btn-sm btn-block tactile-btn" data-open-letter="${escapeHtml(msg.msg_id)}" type="button">拆開信件 💌</button>
      </div>
    `).join('')}

    <div style="font-size:0.78rem;font-weight:900;margin-top:6px;">🗂️ 已收藏應援信（${claimed.length}）</div>
    ${claimed.map((msg) => `
      <div style="background:var(--chip-bg);padding:11px;border-radius:14px;border:1px solid var(--glass-border);">
        <div style="font-size:0.8rem;font-weight:900;">${escapeHtml(msg.title)}</div>
        <p style="font-size:0.75rem;margin:6px 0 0;line-height:1.5;color:var(--text-sub);">${escapeHtml(msg.content)}</p>
      </div>
    `).join('')}

    ${quotes.length > 0 ? `
      <div style="font-size:0.78rem;font-weight:900;margin-top:6px;">✨ 扭蛋隱藏版男朋友語錄（${quotes.length}）</div>
      ${quotes.map((q) => `
        <div style="background:var(--pink-soft);padding:10px;border-radius:14px;font-size:0.76rem;font-weight:800;color:var(--pink-deep);">
          ${escapeHtml(q.name_zh)}：${escapeHtml(q.quote)}
        </div>
      `).join('')}
    ` : ''}
  `);

  document.querySelectorAll('[data-open-letter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-open-letter');
      const msg = (s.cheer_messages || []).find((m) => m.msg_id === id);
      if (msg) {
        playPop();
        openCheerLetterModal(msg, openModal, closeModal);
      }
    });
  });
}

let importedTiledLevel = null;

function renderStageStarsText(stars) {
  const safe = Math.max(0, Math.min(3, Math.round(Number(stars) || 0)));
  return '⭐'.repeat(safe) + '☆'.repeat(3 - safe);
}

function renderCustomTiledPreviewHtml(level) {
  if (!level) return '';
  const platformsCount = Array.isArray(level.platforms) ? level.platforms.length : 0;
  const collectiblesCount = Array.isArray(level.collectibles) ? level.collectibles.length : 0;
  const enemiesCount = Array.isArray(level.enemies) ? level.enemies.length : 0;
  const hasBoss = Boolean(level.boss);
  return `
    <div class="arcade-tiled-preview">
      <div class="arcade-tiled-preview-title">✅ 已載入：${escapeHtml(level.name || '自訂 Tiled 關卡')}</div>
      <div class="arcade-tiled-preview-stats">
        <span>🧱 平台 ${platformsCount}</span>
        <span>🌟 物件 ${collectiblesCount}</span>
        <span>👾 敵人 ${enemiesCount}</span>
        <span>📏 闊度 ${Math.round(Number(level.width) || 0)}px</span>
        ${hasBoss ? '<span>👑 含 Boss 戰</span>' : ''}
      </div>
      <button id="btn-play-custom-tiled" class="btn btn-cyan btn-sm btn-block tactile-btn" type="button">
        🚀 試玩自訂關卡
      </button>
    </div>
  `;
}

function openArcadeLobbyModal(openModal, closeModal, selectedLevelId = null) {
  const status = getArcadeStatus();
  const levels = Array.isArray(ARCADE_LEVELS) ? ARCADE_LEVELS : [];
  let currentLevelId =
    selectedLevelId && levels.some((lv) => lv.id === selectedLevelId)
      ? selectedLevelId
      : (levels[0] ? levels[0].id : '');

  let eligibilityClass = 'is-paid';
  let eligibilityTitle = `✨ 今日免費遊玩已使用 · ${status.playCost} ⭐ / 局`;
  let eligibilityDesc = `每局通關或高分最高可獲 +${status.maxRewardCoins} ⭐ 真實星星幣回贈！`;

  if (status.freePlayAvailable) {
    eligibilityClass = 'is-free';
    eligibilityTitle = '🎁 今日免費遊玩 1 次已解鎖！';
    eligibilityDesc = '已完成今日減脂目標（飲水 ≥ 1,000ml / 記餐 / 核心任一），呢局免費出戰！';
  } else if (!status.hasDailyGoalMet) {
    eligibilityClass = 'is-hint';
    eligibilityTitle = `💡 達成減脂小目標即送每日免費 1 局！`;
    eligibilityDesc = `今日飲水滿 1,000ml、記低 1 餐或完成核心訓練即可免費玩 1 次；目前亦可用 ${status.playCost} ⭐ 加玩。`;
  }

  const canAfford = status.freePlayAvailable || status.starCoins >= status.playCost;
  const totalStageCount = status.officialStageCount || levels.length || 4;

  openModal('⭐ 傳送之星遊樂角', `
    <div class="arcade-lobby-wrap">
      <div class="arcade-lobby-stats">
        <div class="arcade-lobby-stat">
          <span class="arcade-lobby-stat-label">🏆 最高紀錄</span>
          <span class="arcade-lobby-stat-val">${status.highScore} 分</span>
        </div>
        <div class="arcade-lobby-stat">
          <span class="arcade-lobby-stat-label">⭐ 累積星數</span>
          <span class="arcade-lobby-stat-val">${status.totalStars} / ${status.maxOfficialStars} ⭐</span>
        </div>
        <div class="arcade-lobby-stat">
          <span class="arcade-lobby-stat-label">💰 星星幣</span>
          <span class="arcade-lobby-stat-val">${status.starCoins}</span>
        </div>
      </div>

      <div class="arcade-lobby-trophy-banner ${status.trophyUnlocked ? 'is-unlocked' : ''}">
        <span>${status.trophyUnlocked ? '🏆' : '🎯'}</span>
        <div class="arcade-lobby-trophy-copy">
          <strong>${status.trophyUnlocked ? '已解鎖「傳送之星冠軍獎盃」擺設！' : `官方通關進度：${status.clearedStages.length} / ${totalStageCount} 關`}</strong>
          <span>${status.trophyUnlocked ? '可於「換裝＆佈置 → 左右擺設」放到小屋展示 ✨' : `全通關 ${totalStageCount} 大官方關卡即可免費解鎖限定小屋🏆獎盃擺設！`}</span>
        </div>
      </div>

      <div class="arcade-lobby-eligibility ${eligibilityClass}">
        <div class="arcade-lobby-elig-title">${eligibilityTitle}</div>
        <div class="arcade-lobby-elig-desc">${eligibilityDesc}</div>
      </div>

      <div class="arcade-lobby-section-label">🎮 選擇官方冒險關卡（共 ${levels.length} 關）</div>
      <div class="arcade-lobby-levels">
        ${levels.map((lv) => {
          const isSelected = lv.id === currentLevelId;
          const isCleared = status.clearedStages.includes(lv.id);
          const stageBest = Number((status.stageBestScores && status.stageBestScores[lv.id]) || 0);
          const stageStars = Math.max(0, Math.min(3, Math.round(Number((status.stageStars && status.stageStars[lv.id]) || 0))));
          const diffLabel = typeof lv.difficulty === 'string' && lv.difficulty.trim()
            ? lv.difficulty.trim()
            : `難度 ${'★'.repeat(Math.max(1, Math.min(5, Number(lv.difficulty) || 1)))}`;
          return `
            <button
              type="button"
              class="arcade-lobby-level-card tactile-btn ${isSelected ? 'is-selected' : ''}"
              data-arcade-level="${escapeHtml(lv.id)}"
            >
              <div class="arcade-lobby-level-top">
                <span class="arcade-lobby-level-name">${escapeHtml(lv.name)}</span>
                <span class="tag-badge ${isCleared ? 'mint' : 'gold'}">${isCleared ? '✅ 已通關' : escapeHtml(diffLabel)}</span>
              </div>
              <div class="arcade-lobby-level-sub">${escapeHtml(lv.subtitle || '')}</div>
              <div class="arcade-lobby-level-meta">
                <span class="arcade-level-stars" aria-label="關卡星數 ${stageStars} 星">${renderStageStarsText(stageStars)}</span>
                <span>🎯 最佳 ${stageBest} 分 · ${isSelected ? '✨ 已選' : '選擇'}</span>
              </div>
            </button>
          `;
        }).join('')}
      </div>

      <div id="arcade-lobby-error" class="arcade-lobby-error ${canAfford ? 'is-hidden' : ''}">
        星星幣唔夠呀（目前 ${status.starCoins} ⭐，需要 ${status.playCost} ⭐）！先去飲水、記低一餐或摸摸卡比賺幣再嚟冒險～
      </div>

      <button
        id="btn-arcade-start"
        class="btn ${canAfford ? 'btn-primary' : 'btn-soft'} btn-block tactile-btn"
        type="button"
      >
        ${status.freePlayAvailable ? '🚀 開始冒險（今日免費！）' : `🚀 開始冒險（消耗 ${status.playCost} ⭐）`}
      </button>

      <details class="arcade-tiled-details" ${importedTiledLevel ? 'open' : ''}>
        <summary class="arcade-tiled-summary">
          <span>📂 匯入自訂 Tiled JSON 關卡（可擴充）</span>
          <span class="tag-badge cyan">JSON</span>
        </summary>
        <div class="arcade-tiled-body">
          <p class="arcade-tiled-desc">
            支援 Tiled Map Editor 匯出的 JSON 地圖（上限 500KB）。自訂關卡同樣可賺星星幣，但不計入官方 ${totalStageCount} 關獎盃成就。
          </p>
          <div class="arcade-tiled-actions">
            <label class="btn btn-soft btn-sm tactile-btn arcade-tiled-upload-label" for="input-tiled-json">
              📁 選擇本機 .json 地圖
            </label>
            <input id="input-tiled-json" type="file" accept=".json,application/json" class="is-hidden" />
            <button id="btn-download-tiled-sample" class="btn btn-soft btn-sm tactile-btn" type="button">
              ⬇️ 下載 Tiled JSON 範例
            </button>
          </div>
          <div id="arcade-tiled-error" class="arcade-lobby-error is-hidden"></div>
          <div id="arcade-tiled-preview-wrap">${renderCustomTiledPreviewHtml(importedTiledLevel)}</div>
        </div>
      </details>

      <div class="arcade-lobby-controls-note">
        📱 支援手機橫向全螢幕多點觸控手掣 · 💻 支援鍵盤方向鍵 / WASD + Space / Z · ↓ / S / ✨變身 複製能力
      </div>
    </div>
  `);

  const launchCustomTiled = (customLvl) => {
    if (!customLvl) return;
    const startRes = startArcadeSession(customLvl.id || 'custom_tiled', customLvl.name || '自訂 Tiled 關卡');
    if (!startRes.ok) {
      playPop();
      const errEl = document.getElementById('arcade-lobby-error');
      if (errEl) {
        errEl.textContent = `星星幣唔夠呀（目前 ${startRes.current} ⭐，需要 ${startRes.needed} ⭐）！先去打卡、飲水或摸摸卡比賺幣～`;
        errEl.classList.remove('is-hidden');
      }
      showToast(`星星幣不足（需要 ${startRes.needed} ⭐）`);
      return;
    }
    playChime();
    closeModal();
    openArcadeOverlay({
      levelId: customLvl.id || 'custom_tiled',
      customLevelData: customLvl,
      sessionToken: startRes.sessionToken
    });
  };

  const bindCustomPlayButton = () => {
    document.getElementById('btn-play-custom-tiled')?.addEventListener('click', () => {
      launchCustomTiled(importedTiledLevel);
    });
  };
  bindCustomPlayButton();

  document.querySelectorAll('[data-arcade-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextId = btn.getAttribute('data-arcade-level');
      if (!nextId || nextId === currentLevelId) return;
      playPop();
      openArcadeLobbyModal(openModal, closeModal, nextId);
    });
  });

  document.getElementById('btn-arcade-start')?.addEventListener('click', () => {
    const chosen = levels.find((lv) => lv.id === currentLevelId) || levels[0];
    if (!chosen) return;

    const startRes = startArcadeSession(chosen.id, chosen.name);
    if (!startRes.ok) {
      playPop();
      const errEl = document.getElementById('arcade-lobby-error');
      if (errEl) {
        errEl.textContent = `星星幣唔夠呀（目前 ${startRes.current} ⭐，需要 ${startRes.needed} ⭐）！先去打卡、飲水或摸摸卡比賺幣～`;
        errEl.classList.remove('is-hidden');
      }
      showToast(`星星幣不足（需要 ${startRes.needed} ⭐）`);
      return;
    }

    playChime();
    closeModal();
    openArcadeOverlay({
      levelId: chosen.id,
      sessionToken: startRes.sessionToken
    });
  });

  document.getElementById('input-tiled-json')?.addEventListener('change', (e) => {
    const file = e.target && e.target.files ? e.target.files[0] : null;
    const tiledErrEl = document.getElementById('arcade-tiled-error');
    const previewWrap = document.getElementById('arcade-tiled-preview-wrap');
    if (tiledErrEl) {
      tiledErrEl.textContent = '';
      tiledErrEl.classList.add('is-hidden');
    }
    if (!file) return;

    if (file.size > 500 * 1024) {
      importedTiledLevel = null;
      if (previewWrap) previewWrap.innerHTML = '';
      if (tiledErrEl) {
        tiledErrEl.textContent = '檔案體積超過 500KB 上限，請縮減地圖大小後再試。';
        tiledErrEl.classList.remove('is-hidden');
      }
      playPop();
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rawText = String(reader.result || '');
        const parsed = parseTiledMapJson(rawText);
        if (!parsed || !parsed.ok || !parsed.level) {
          importedTiledLevel = null;
          if (previewWrap) previewWrap.innerHTML = '';
          if (tiledErrEl) {
            tiledErrEl.textContent = (parsed && parsed.error) || 'Tiled JSON 格式驗證失敗，請確認圖層與物件欄位。';
            tiledErrEl.classList.remove('is-hidden');
          }
          playPop();
          return;
        }
        importedTiledLevel = parsed.level;
        if (previewWrap) {
          previewWrap.innerHTML = renderCustomTiledPreviewHtml(importedTiledLevel);
          bindCustomPlayButton();
        }
        playChime();
        showToast(`✅ 已成功匯入「${importedTiledLevel.name || '自訂關卡'}」！`);
      } catch (err) {
        importedTiledLevel = null;
        if (previewWrap) previewWrap.innerHTML = '';
        if (tiledErrEl) {
          tiledErrEl.textContent = (err && err.message) || '讀取 JSON 檔案失敗。';
          tiledErrEl.classList.remove('is-hidden');
        }
        playPop();
      }
    };
    reader.onerror = () => {
      if (tiledErrEl) {
        tiledErrEl.textContent = '本機檔案讀取失敗，請重新選擇檔案。';
        tiledErrEl.classList.remove('is-hidden');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-download-tiled-sample')?.addEventListener('click', () => {
    try {
      const sampleObj = buildSampleTiledJson();
      const jsonText = JSON.stringify(sampleObj, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'kirby_tiled_sample.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      playChime();
      showToast('⬇️ 已下載 Tiled JSON 範例地圖！');
    } catch {
      playPop();
      showToast('下載範例檔失敗，請稍後再試');
    }
  });
}

