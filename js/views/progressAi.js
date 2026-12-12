// =========================================================
// Tab 4: 📊 進度＆AI (-6cm Expedition, Bi-Weekly Waist + SVG Chart, Weekly Streak, Phase 2 AI)
// =========================================================

import { WAIST_TARGETS, MILESTONE_COUPONS, REWARDS, getTodayDateStr } from '../config.js';
import {
  getState,
  getLatestWaistProgress,
  addWaistLog,
  isUnlocked,
  isWeeklySummaryReminderActive,
  toggleAiSummaryRedDotPreview,
  getCurrentPeriodKey,
  getCachedAiSummary,
  listCachedAiSummaries,
  requestAiNutritionSummary
} from '../state.js';
import { playPop, playChime, playFanfare } from '../audio.js';
import { emitConfetti } from '../particles.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineSafe(escapedLine) {
  return escapedLine.replace(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g, (token) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return `<code class="ai-md-code">${token.slice(1, -1)}</code>`;
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return `<strong>${token.slice(2, -2)}</strong>`;
    }
    return token;
  });
}

export function renderSafeMarkdown(rawText) {
  const normalized = escapeHtml(rawText).replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return '<p>暫無分析內容</p>';
  }

  const lines = normalized.split('\n');
  const blocks = [];
  let listType = null;
  let listItems = [];
  let paraLines = [];
  let quoteLines = [];

  const flushPara = () => {
    if (paraLines.length > 0) {
      blocks.push(`<p>${paraLines.map(formatInlineSafe).join('<br>')}</p>`);
      paraLines = [];
    }
  };

  const flushList = () => {
    if (listType && listItems.length > 0) {
      const itemsHtml = listItems.map((item) => `<li>${formatInlineSafe(item)}</li>`).join('');
      blocks.push(`<${listType} class="ai-md-list">${itemsHtml}</${listType}>`);
    }
    listType = null;
    listItems = [];
  };

  const flushQuote = () => {
    if (quoteLines.length > 0) {
      blocks.push(`<blockquote class="ai-md-quote">${quoteLines.map(formatInlineSafe).join('<br>')}</blockquote>`);
      quoteLines = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushPara();
      flushList();
      flushQuote();
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      flushList();
      flushQuote();
      blocks.push(`<h4 class="ai-md-h">${formatInlineSafe(headingMatch[1])}</h4>`);
      continue;
    }

    const ulMatch = trimmed.match(/^(?:-|\*|•)\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      flushQuote();
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
      }
      listItems.push(ulMatch[1]);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushPara();
      flushQuote();
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
      }
      listItems.push(olMatch[1]);
      continue;
    }

    const quoteMatch = trimmed.match(/^&gt;\s*(.+)$/);
    if (quoteMatch) {
      flushPara();
      flushList();
      quoteLines.push(quoteMatch[1]);
      continue;
    }

    flushList();
    flushQuote();
    paraLines.push(trimmed);
  }

  flushPara();
  flushList();
  flushQuote();

  return blocks.join('');
}

let selectedAiPeriod = 'daily';
let activeAiReportState = null; // { env, report, sourceType, model }
let isGeneratingAi = false;
let aiErrorMsg = '';

function formatAiTimestamp(isoStr) {
  if (!isoStr) return '剛才';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return String(isoStr).slice(0, 16);
  return dt.toLocaleString('zh-HK', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function renderWaistTrendSvg(logs) {
  const w = 360;
  const h = 195;
  const padL = 34;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const allVals = [
    WAIST_TARGETS.targetUpperCm,
    WAIST_TARGETS.targetLowerCm,
    WAIST_TARGETS.baselineUpperCm,
    WAIST_TARGETS.baselineLowerCm,
    ...sorted.map((x) => Number(x.upper_waist_cm)),
    ...sorted.map((x) => Number(x.lower_waist_cm))
  ].filter((v) => !Number.isNaN(v));

  const minY = Math.floor(Math.min(...allVals) - 1);
  const maxY = Math.ceil(Math.max(...allVals) + 1);
  const yRange = Math.max(2, maxY - minY);

  const toY = (val) => padT + ((maxY - val) / yRange) * plotH;
  const toX = (idx) => {
    if (sorted.length <= 1) return padL + plotW / 2;
    return padL + (idx / (sorted.length - 1)) * plotW;
  };

  const upperPoints = sorted.map((d, i) => `${toX(i).toFixed(1)},${toY(d.upper_waist_cm).toFixed(1)}`).join(' ');
  const lowerPoints = sorted.map((d, i) => `${toX(i).toFixed(1)},${toY(d.lower_waist_cm).toFixed(1)}`).join(' ');

  const targetUpperY = toY(WAIST_TARGETS.targetUpperCm).toFixed(1);
  const targetLowerY = toY(WAIST_TARGETS.targetLowerCm).toFixed(1);

  return `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block;" aria-label="雙週腰圍趨勢圖">
      <!-- Target Reference Dashed Lines -->
      <line x1="${padL}" y1="${targetUpperY}" x2="${w - padR}" y2="${targetUpperY}" stroke="#FF5CA1" stroke-dasharray="4 4" stroke-width="1.2" opacity="0.7" />
      <text x="${padL + 2}" y="${Number(targetUpperY) - 4}" font-size="9" font-weight="800" fill="#D9387C">目標上腰 77cm</text>

      <line x1="${padL}" y1="${targetLowerY}" x2="${w - padR}" y2="${targetLowerY}" stroke="#26D7E8" stroke-dasharray="4 4" stroke-width="1.2" opacity="0.7" />
      <text x="${w - padR - 72}" y="${Number(targetLowerY) - 4}" font-size="9" font-weight="800" fill="#087A88">目標下腰 81cm</text>

      <!-- Y Axis Min/Max Labels -->
      <text x="4" y="${padT + 8}" font-size="9" font-weight="800" fill="currentColor" opacity="0.65">${maxY}</text>
      <text x="4" y="${padT + plotH}" font-size="9" font-weight="800" fill="currentColor" opacity="0.65">${minY}</text>

      <!-- Trend Polylines -->
      ${sorted.length > 1 ? `
        <polyline fill="none" stroke="#FF5CA1" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${upperPoints}" />
        <polyline fill="none" stroke="#26D7E8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${lowerPoints}" />
      ` : ''}

      <!-- Data Points & Swelling Highlights -->
      ${sorted.map((d, i) => {
        const cx = toX(i);
        const uy = toY(d.upper_waist_cm);
        const ly = toY(d.lower_waist_cm);
        const shortDate = d.date.slice(5);
        return `
          ${d.is_swelling_day ? `
            <circle cx="${cx}" cy="${uy}" r="7.5" fill="rgba(38,215,232,0.24)" stroke="#26D7E8" stroke-width="1.2" />
            <circle cx="${cx}" cy="${ly}" r="7.5" fill="rgba(38,215,232,0.24)" stroke="#26D7E8" stroke-width="1.2" />
            <text x="${cx}" y="${Math.min(uy, ly) - 10}" text-anchor="middle" font-size="10">🌊</text>
          ` : ''}
          <circle cx="${cx}" cy="${uy}" r="4.2" fill="#FF5CA1" stroke="#fff" stroke-width="1.5" />
          <circle cx="${cx}" cy="${ly}" r="4.2" fill="#26D7E8" stroke="#fff" stroke-width="1.5" />
          <text x="${cx}" y="${h - 8}" text-anchor="middle" font-size="8.5" font-weight="800" fill="currentColor" opacity="0.7">${escapeHtml(shortDate)}</text>
        `;
      }).join('')}
    </svg>
  `;
}

function getCurrentWeekActiveDays(state) {
  const todayStr = state.today.date;
  const parts = todayStr.split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const dayNum = dt.getUTCDay() || 7;
  const mondayMs = dt.getTime() - (dayNum - 1) * 86400000;

  const all = { ...state.daily_history, [todayStr]: state.today };
  let active = 0;
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(mondayMs + i * 86400000);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    const log = all[key];
    if (log && ((log.water_ml || 0) > 0 || (log.logged_items && log.logged_items.length > 0) || log.core_workout_done)) {
      active += 1;
    }
  }
  return active;
}

export function renderProgressAi(container, ctx) {
  const state = getState();
  const activeEnv = state.settings.active_env === 'test' ? 'test' : 'prod';
  const { sorted, latest, upperDrop, lowerDrop, avgDrop, starsLit } = getLatestWaistProgress();
  const weekActive = getCurrentWeekActiveDays(state);
  const weeklyDone = weekActive >= REWARDS.weeklyStreakDays;
  const reminderRedDot = isWeeklySummaryReminderActive();

  const hasGasUrl = Boolean(state.settings && state.settings.gas_url);
  const geminiCfg = state.settings ? state.settings.gemini_configured : null;

  let statusPillHtml = '';
  if (!hasGasUrl) {
    statusPillHtml = '<span class="tag-badge gold">📱 離線安全模擬</span>';
  } else if (geminiCfg === false) {
    statusPillHtml = '<span class="tag-badge gold">🔑 後台未設 Key</span>';
  } else if (geminiCfg === true) {
    statusPillHtml = '<span class="tag-badge mint">☁️ Gemini 已連線</span>';
  } else {
    statusPillHtml = '<span class="tag-badge cyan">☁️ 雲端已連線</span>';
  }

  if (activeAiReportState && activeAiReportState.env !== activeEnv) {
    activeAiReportState = null;
  }

  const currentPeriodKey = getCurrentPeriodKey(selectedAiPeriod);
  const cachedForCurrent = getCachedAiSummary(selectedAiPeriod, currentPeriodKey);
  const displayEntry =
    activeAiReportState && activeAiReportState.report
      ? activeAiReportState
      : (cachedForCurrent
        ? { env: activeEnv, report: cachedForCurrent, sourceType: 'cache', model: state.settings.gemini_model || '' }
        : null);

  const cachedHistory = listCachedAiSummaries();
  const showSetupGuide = !hasGasUrl || geminiCfg === false || (displayEntry && displayEntry.sourceType === 'api_key_missing');

  const sourceBadgeForReport = (entry) => {
    if (!entry || !entry.report) return '';
    if (entry.report.is_simulated || entry.sourceType === 'simulated' || entry.sourceType === 'api_key_missing') {
      return '<span class="tag-badge gold">🧪 安全模擬預覽</span>';
    }
    if (entry.sourceType === 'cache') {
      return '<span class="tag-badge cyan">⚡ 雲端快取</span>';
    }
    return '<span class="tag-badge mint">🤖 Gemini 真實分析</span>';
  };

  container.innerHTML = `
    <!-- -6cm Star Expedition Map -->
    <section class="glass-card section-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">🪐 -6cm 星空遠征圖</h2>
          <p class="section-sub">起始 83 / 87 cm ➔ 目標 77 / 81 cm（平均已減 -${avgDrop.toFixed(1)} cm）</p>
        </div>
        <span class="tag-badge gold">✨ ${starsLit} / 6 粒星</span>
      </div>

      <div class="expedition-track">
        ${[1, 2, 3, 4, 5, 6].map((n) => {
          const lit = starsLit >= n;
          const isPrize = n === 3 || n === 6;
          return `
            <div class="star-node ${lit ? 'is-lit' : ''}">
              <div style="font-size:1.15rem;">${lit ? (n === 6 ? '👑' : '⭐') : (isPrize ? '🎁' : '☆')}</div>
              <div style="margin-top:2px;">-${n}cm</div>
            </div>
          `;
        }).join('')}
      </div>

      <div style="display:flex;flex-direction:column;gap:7px;margin-top:11px;">
        ${MILESTONE_COUPONS.map((m) => {
          const unlocked = isUnlocked(`milestone:${m.id}`) || avgDrop >= m.cmTarget;
          const waHref = `https://wa.me/?text=${encodeURIComponent(m.whatsappText)}`;
          return `
            <div style="padding:9px 11px;border-radius:14px;background:var(--chip-bg);border:1px solid var(--glass-border);display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div style="min-width:0;">
                <div style="font-size:0.78rem;font-weight:900;">${escapeHtml(m.name_zh)}</div>
                <div style="font-size:0.68rem;color:var(--text-sub);">${escapeHtml(m.desc)}</div>
              </div>
              ${unlocked
                ? `<a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn btn-gold btn-sm tactile-btn" style="flex-shrink:0;">📲 兌換</a>`
                : `<span class="tag-badge" style="flex-shrink:0;">-${m.cmTarget}cm 解鎖</span>`
              }
            </div>
          `;
        }).join('')}
      </div>
    </section>

    <!-- Weekly Streak Card -->
    <section class="glass-card section-card">
      <div class="section-head" style="margin-bottom:6px;">
        <div>
          <h2 class="section-title">🔥 本週打卡連勝進度</h2>
          <p class="section-sub">每週打卡 ≥ ${REWARDS.weeklyStreakDays} 日（容許 2 日放假）即送 +${REWARDS.weeklyCoins}⭐ ＋ 1 張保護盾</p>
        </div>
        <span class="tag-badge ${weeklyDone ? 'mint' : 'gold'}">${weekActive} / ${REWARDS.weeklyStreakDays} 日</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${Math.min(100, Math.round((weekActive / REWARDS.weeklyStreakDays) * 100))}%"></div>
      </div>
    </section>

    <!-- Bi-Weekly Waist Log + Dual-Line SVG Chart -->
    <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
      <div class="section-head" style="margin-bottom:0;">
        <div>
          <h2 class="section-title">📏 雙週腰圍紀錄＆趨勢圖</h2>
          <p class="section-sub">每兩週量度 +120⭐ ｜ 每創新低 -0.5cm 再送 +200⭐</p>
        </div>
        <span class="tag-badge cyan">最新 ${latest.upper_waist_cm} / ${latest.lower_waist_cm}</span>
      </div>

      <div style="display:flex;gap:12px;font-size:0.72rem;font-weight:800;">
        <span style="color:#D9387C;">● 上腰圍（已減 ${upperDrop.toFixed(1)}cm）</span>
        <span style="color:#087A88;">● 下腰圍（已減 ${lowerDrop.toFixed(1)}cm）</span>
        <span style="color:var(--text-sub);">🌊 易水腫日</span>
      </div>

      <div class="waist-svg-wrap">
        ${renderWaistTrendSvg(sorted)}
      </div>

      <form id="form-waist-log" style="display:flex;flex-direction:column;gap:8px;padding-top:4px;border-top:1px dashed var(--glass-border);">
        <div class="waist-form-grid">
          <div>
            <label class="form-label" for="waist-date">量度日期</label>
            <input id="waist-date" class="text-input" type="date" required value="${getTodayDateStr()}" />
          </div>
          <div>
            <label class="form-label" for="waist-notes">備註</label>
            <input id="waist-notes" class="text-input" type="text" placeholder="朝早空腹量度" />
          </div>
        </div>
        <div class="waist-form-grid">
          <div>
            <label class="form-label" for="waist-upper">上腰圍 (cm, 目標 77)</label>
            <input id="waist-upper" class="text-input" type="number" step="0.1" min="50" max="140" required value="${latest.upper_waist_cm}" />
          </div>
          <div>
            <label class="form-label" for="waist-lower">下腰圍 (cm, 目標 81)</label>
            <input id="waist-lower" class="text-input" type="number" step="0.1" min="50" max="140" required value="${latest.lower_waist_cm}" />
          </div>
        </div>
        <label class="checkbox-row">
          <input id="waist-swelling" type="checkbox" ${state.today.is_swelling_day ? 'checked' : ''} />
          <span>量度當日屬於易水腫／生理期日（圖表標示 🌊）</span>
        </label>
        <button id="btn-save-waist" class="btn btn-primary btn-block tactile-btn" type="submit">
          📏 儲存腰圍紀錄（領取獎勵 ⭐）
        </button>
      </form>
    </section>

    <!-- Phase 2 Gemini AI Nutrition Summary -->
    <section class="glass-card section-card" style="display:flex;flex-direction:column;gap:10px;">
      <div class="section-head" style="margin-bottom:0;">
        <div>
          <h2 class="section-title">🤖 卡比 AI 營養總結</h2>
          <p class="section-sub">逢星期日晚 20:00 自動亮起紅點提醒生成每週營養報告</p>
        </div>
        <button id="btn-toggle-ai-reddot" class="chip tactile-btn ${reminderRedDot ? 'is-active' : ''}" type="button" title="預覽星期日 20:00 紅點提示">
          🔴 紅點預覽
        </button>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <div class="chip-row">
          <button class="chip tactile-btn ${selectedAiPeriod === 'daily' ? 'is-active' : ''}" data-ai-period="daily" type="button">📅 今日總結</button>
          <button class="chip tactile-btn ${selectedAiPeriod === 'weekly' ? 'is-active' : ''}" data-ai-period="weekly" type="button">📆 今週總結</button>
        </div>
        ${statusPillHtml}
      </div>

      <button id="btn-phase2-ai-summary" class="btn btn-cyan btn-block tactile-btn" type="button" ${isGeneratingAi ? 'disabled' : ''}>
        ${isGeneratingAi
          ? '⏳ 卡比分析緊今日營養數據…'
          : (selectedAiPeriod === 'weekly' ? '✨ 查看／生成今週總結' : '✨ 查看／生成今日總結')}
        ${reminderRedDot && !isGeneratingAi ? '<span class="tag-badge" style="background:#FF3366;color:#fff;margin-left:4px;">週報時間到！</span>' : ''}
      </button>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="btn-phase2-ai-refresh" class="btn btn-soft btn-sm tactile-btn" type="button" ${isGeneratingAi ? 'disabled' : ''}>
          🔄 重新生成
        </button>
        <button id="btn-phase2-ai-sim" class="btn btn-soft btn-sm tactile-btn" type="button" ${isGeneratingAi ? 'disabled' : ''}>
          🧪 安全模擬預覽
        </button>
      </div>

      ${isGeneratingAi ? `
        <div class="ai-loading-row">
          <img src="./assets/kirby/hd/hmm.gif" alt="思考中卡比" style="width:44px;height:38px;object-fit:contain;" />
          <div>
            <div style="font-size:0.8rem;font-weight:900;">卡比同 Gemini 整理緊你嘅飲食節奏…</div>
            <div style="font-size:0.7rem;color:var(--text-sub);">大約需要 3–10 秒，請稍候片刻～</div>
          </div>
        </div>
      ` : ''}

      ${aiErrorMsg ? `
        <div class="safety-banner" style="font-size:0.74rem;">
          <span>⚠️</span>
          <span>雲端 AI 暫時未能回應（${escapeHtml(aiErrorMsg)}），已可按「🧪 安全模擬預覽」查看本機計算報告！</span>
        </div>
      ` : ''}

      ${displayEntry && displayEntry.report ? `
        <div class="ai-report-card">
          <div class="ai-summary-meta">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="tag-badge">${displayEntry.report.period_type === 'weekly' ? '📆 週報' : '📅 日報'} · ${escapeHtml(displayEntry.report.period_key)}</span>
              ${sourceBadgeForReport(displayEntry)}
            </div>
            <span style="font-size:0.68rem;color:var(--text-sub);font-weight:700;">
              ${escapeHtml(formatAiTimestamp(displayEntry.report.created_at))}
            </span>
          </div>

          <div class="ai-stat-strip">
            <div class="shop-item-card" style="padding:8px;">
              <div style="font-size:0.69rem;color:var(--text-sub);font-weight:800;">期間日均熱量</div>
              <div style="font-size:0.96rem;font-weight:900;color:var(--pink-deep);">${Math.round(Number(displayEntry.report.avg_kcal || 0))} kcal</div>
            </div>
            <div class="shop-item-card" style="padding:8px;">
              <div style="font-size:0.69rem;color:var(--text-sub);font-weight:800;">期間日均蛋白質</div>
              <div style="font-size:0.96rem;font-weight:900;color:#087A88;">${Math.round(Number(displayEntry.report.avg_protein_g || 0))} g</div>
            </div>
          </div>

          <div class="ai-md-box">
            ${renderSafeMarkdown(displayEntry.report.summary_markdown)}
          </div>
        </div>
      ` : `
        <div style="background:var(--chip-bg);padding:12px;border-radius:14px;font-size:0.75rem;font-weight:700;color:var(--text-sub);line-height:1.5;text-align:center;">
          未有 ${escapeHtml(currentPeriodKey)} 嘅分析報告～ 撳上面「✨ 查看／生成」即可睇卡比暖心營養總結！
        </div>
      `}

      ${showSetupGuide ? `
        <div class="ai-guide-box">
          <div style="font-size:0.78rem;font-weight:900;color:var(--pink-deep);margin-bottom:4px;">
            🔑 免費個人版 Gemini API Key 啟用指南（唔需要 Google Workspace！）
          </div>
          <div style="font-size:0.72rem;line-height:1.55;color:var(--text-sub);font-weight:700;">
            1. 用普通個人 Google 帳號去 Google AI Studio 免費領取 Gemini API Key。<br />
            2. 打開你嘅 Google Sheet 後台，點擊頂部選單 <code>🌸 卡比後台管理 &gt; 🤖 設定 / 更改 Gemini API Key</code> 貼上儲存。<br />
            3. Key 會安全加密放喺 Google Apps Script <code>PropertiesService</code>，前端完全唔會存放任何密碼！
          </div>
        </div>
      ` : ''}

      <details class="ai-history-details">
        <summary style="cursor:pointer;font-size:0.78rem;font-weight:900;color:var(--text-main);">
          📚 雲端歷史報告快取 (${cachedHistory.length})
        </summary>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
          ${cachedHistory.length === 0 ? `
            <div style="font-size:0.72rem;color:var(--text-sub);padding:6px 0;">暫時未有雲端快取報告，生成後即可於離線狀態隨時重溫！</div>
          ` : cachedHistory.map((item) => `
            <button
              class="btn btn-soft btn-sm tactile-btn"
              data-ai-history-type="${escapeHtml(item.period_type)}"
              data-ai-history-key="${escapeHtml(item.period_key)}"
              type="button"
              style="justify-content:space-between;text-align:left;"
            >
              <span>${item.period_type === 'weekly' ? '📆' : '📅'} ${escapeHtml(item.period_key)}</span>
              <span style="font-size:0.68rem;color:var(--text-sub);">${Math.round(item.avg_kcal)} kcal · ${Math.round(item.avg_protein_g)}g 蛋白</span>
            </button>
          `).join('')}
        </div>
      </details>
    </section>
  `;

  // Bind Waist Log Submit
  container.querySelector('#form-waist-log')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('waist-date').value;
    const upper_waist_cm = document.getElementById('waist-upper').value;
    const lower_waist_cm = document.getElementById('waist-lower').value;
    const is_swelling_day = document.getElementById('waist-swelling').checked;
    const notes = document.getElementById('waist-notes').value;

    const res = addWaistLog({ date, upper_waist_cm, lower_waist_cm, is_swelling_day, notes });
    if (res.ok) {
      if (res.coinsEarned > 0) {
        playFanfare();
        emitConfetti(28);
      } else {
        playPop();
      }
    }
  });

  // Bind Red-Dot Preview Toggle
  container.querySelector('#btn-toggle-ai-reddot')?.addEventListener('click', () => {
    playPop();
    toggleAiSummaryRedDotPreview();
  });

  // Bind AI Period Switcher
  container.querySelectorAll('[data-ai-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      const nextPeriod = btn.getAttribute('data-ai-period') === 'weekly' ? 'weekly' : 'daily';
      selectedAiPeriod = nextPeriod;
      activeAiReportState = null;
      aiErrorMsg = '';
      renderProgressAi(container, ctx);
    });
  });

  // Shared AI generation runner
  const runAiSummaryRequest = async ({ forceRefresh = false, useSimulation = false } = {}) => {
    if (isGeneratingAi) return;
    playPop();
    aiErrorMsg = '';
    isGeneratingAi = true;
    renderProgressAi(container, ctx);

    const res = await requestAiNutritionSummary({
      period_type: selectedAiPeriod,
      force_refresh: forceRefresh,
      use_simulation: useSimulation
    });

    isGeneratingAi = false;
    const currentEnv = getState().settings.active_env === 'test' ? 'test' : 'prod';

    if (res && res.ok && res.summary) {
      let sourceType = 'generated';
      if (res.status === 'api_key_missing') {
        sourceType = 'api_key_missing';
      } else if (res.is_simulated || res.status === 'simulated') {
        sourceType = 'simulated';
      } else if (res.from_cache) {
        sourceType = 'cache';
      }
      activeAiReportState = {
        env: currentEnv,
        report: res.summary,
        sourceType,
        model: res.model || ''
      };
      if (sourceType === 'generated') {
        playFanfare();
        emitConfetti(20);
      } else {
        playChime();
      }
    } else {
      aiErrorMsg = (res && res.error) || '連線失敗';
      if (res && res.fallbackSimulation) {
        activeAiReportState = {
          env: currentEnv,
          report: res.fallbackSimulation,
          sourceType: 'simulated',
          model: ''
        };
      }
    }

    renderProgressAi(container, ctx);
  };

  container.querySelector('#btn-phase2-ai-summary')?.addEventListener('click', () => {
    runAiSummaryRequest({ forceRefresh: false, useSimulation: false });
  });

  container.querySelector('#btn-phase2-ai-refresh')?.addEventListener('click', () => {
    const hasUrl = Boolean(getState().settings && getState().settings.gas_url);
    runAiSummaryRequest({ forceRefresh: true, useSimulation: !hasUrl });
  });

  container.querySelector('#btn-phase2-ai-sim')?.addEventListener('click', () => {
    runAiSummaryRequest({ forceRefresh: false, useSimulation: true });
  });

  // Bind Cached History Selection
  container.querySelectorAll('[data-ai-history-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playPop();
      const type = btn.getAttribute('data-ai-history-type') === 'weekly' ? 'weekly' : 'daily';
      const key = btn.getAttribute('data-ai-history-key') || '';
      const found = getCachedAiSummary(type, key);
      if (found) {
        selectedAiPeriod = type;
        activeAiReportState = {
          env: getState().settings.active_env === 'test' ? 'test' : 'prod',
          report: found,
          sourceType: 'cache',
          model: getState().settings.gemini_model || ''
        };
        aiErrorMsg = '';
        renderProgressAi(container, ctx);
      }
    });
  });
}
