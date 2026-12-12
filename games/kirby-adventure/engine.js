// =========================================================
// Kirby Warp Star Adventure — Core 2D Canvas Engine
// Pure ES Module | 800x450 Logical | Zero external dependencies
// =========================================================

const LOGICAL_W = 800;
const LOGICAL_H = 450;
const MAX_DPR = 2;

const KIRBY_RADIUS = 18;
const GRAVITY = 1450;
const FLOAT_GRAVITY = 260;
const MAX_FALL_SPEED = 660;
const FLOAT_MAX_FALL = 115;
const JUMP_VY = -560;
const FLOAT_FLAP_VY = -235;
const BASE_MOVE_SPEED = 250;
const BOOST_MOVE_SPEED = 335;

export class KirbyArcadeEngine {
  constructor(canvas, levelData, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    this.level = this._cloneLevel(levelData || {});
    this.options = options || {};
    this.skinId = this.options.skinId || 'classic';
    this.sfx = this.options.sfx || {};
    this.onHudUpdate = typeof this.options.onHudUpdate === 'function' ? this.options.onHudUpdate : null;
    this.onFinish = typeof this.options.onFinish === 'function' ? this.options.onFinish : null;

    this.running = false;
    this.paused = false;
    this.finished = false;
    this.cleared = false;
    this.destroyed = false;
    this._rafId = null;
    this._lastTime = 0;

    this.time = 0;
    this.elapsedSec = 0;
    this._hudSyncTimer = 0;
    this._lastHudSignature = '';

    // Player state
    this.maxHp = 6;
    this.hp = 6;
    this.score = 0;
    this.coinsCollected = 0;
    this.enemiesDefeated = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.bossDefeated = false;

    const spawn = this.level.spawn || { x: 76, y: 360 };
    this.kirby = {
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: false,
      floating: false,
      inhaling: false,
      mouthful: false,
      mouthfulType: null,
      ability: null,
      abilityTimer: 0,
      abilityShield: 0,
      abilityCooldown: 0,
      fireDashTimer: 0,
      fireDashDir: 1,
      swordSlashTimer: 0,
      invulnTimer: 0,
      boostTimer: 0,
      flapAnim: 0,
      walkPhase: 0,
      squishX: 1,
      squishY: 1,
      standingPlatform: null
    };
    this.lastSafePos = { x: spawn.x, y: spawn.y };

    // Input state
    this.input = { left: false, right: false, jump: false, inhale: false, copy: false };
    this.justPressed = { jump: false, inhale: false, copy: false };
    this._inhaleSfxCooldown = 0;

    // Camera & juice
    this.cameraX = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;

    // Entities
    this.platforms = (this.level.platforms || []).map((p, idx) => ({
      ...p,
      _idx: idx,
      baseX: p.x,
      phase: idx * 0.7,
      dx: 0
    }));

    this.collectibles = (this.level.collectibles || []).map((c, idx) => ({
      ...c,
      collected: false,
      bobPhase: idx * 0.55
    }));

    this.enemies = (this.level.enemies || []).map((e, idx) => ({
      ...e,
      baseY: e.y,
      dir: idx % 2 === 0 ? 1 : -1,
      alive: true,
      beingInhaled: false,
      stunTimer: 0,
      hitFlash: 0,
      animPhase: idx * 0.9
    }));

    if (this.level.boss) {
      const b = this.level.boss;
      this.boss = {
        id: b.id || 'boss_boba_king',
        name: b.name || '巨無霸宵夜珍奶王',
        x: b.x,
        y: b.y,
        baseY: b.y,
        vx: 0,
        vy: 0,
        dir: -1,
        hp: b.hp,
        maxHp: b.maxHp,
        arenaMinX: b.arenaMinX,
        arenaMaxX: b.arenaMaxX,
        active: false,
        defeated: false,
        invulnTimer: 0,
        hitFlash: 0,
        jumpTimer: 1.8,
        summonTimer: 0.7,
        onGround: true,
        animPhase: 0,
        radius: 36
      };
    } else {
      this.boss = null;
    }

    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this._bgStars = this._generateStars(52);

    this._boundLoop = this._loop.bind(this);
  }

  _cloneLevel(lvl) {
    let boss = null;
    if (lvl.boss && typeof lvl.boss === 'object') {
      const maxHp = Math.max(1, Number(lvl.boss.maxHp ?? lvl.boss.hp) || 3);
      const hp = Math.max(1, Math.min(maxHp, Number(lvl.boss.hp) || maxHp));
      boss = {
        id: lvl.boss.id || 'boss_boba_king',
        name: lvl.boss.name || '巨無霸宵夜珍奶王',
        x: Number(lvl.boss.x) || (Number(lvl.width) || 2800) - 340,
        y: Number(lvl.boss.y) || 332,
        hp,
        maxHp,
        arenaMinX: Number(lvl.boss.arenaMinX) || 2220,
        arenaMaxX: Number(lvl.boss.arenaMaxX) || 2920
      };
    }
    const thresholds =
      Array.isArray(lvl.starThresholds) && lvl.starThresholds.length >= 3
        ? lvl.starThresholds.slice(0, 3).map((n) => Number(n) || 0)
        : [350, 750, 1150];

    return {
      id: lvl.id || 'cwb_rush',
      name: lvl.name || '銅鑼灣返工大冒險',
      theme: lvl.theme || 'cwb_neon',
      width: Number(lvl.width) || 2800,
      height: Number(lvl.height) || LOGICAL_H,
      isCustom: Boolean(lvl.isCustom),
      starThresholds: thresholds,
      spawn: lvl.spawn ? { ...lvl.spawn } : { x: 76, y: 360 },
      goal: lvl.goal ? { ...lvl.goal } : { x: 2680, y: 332 },
      boss,
      platforms: Array.isArray(lvl.platforms) ? lvl.platforms.map((p) => ({ ...p })) : [],
      collectibles: Array.isArray(lvl.collectibles) ? lvl.collectibles.map((c) => ({ ...c })) : [],
      enemies: Array.isArray(lvl.enemies) ? lvl.enemies.map((e) => ({ ...e })) : []
    };
  }

  _generateStars(count) {
    const stars = [];
    for (let i = 0; i < count; i += 1) {
      // Deterministic pseudo-random distribution so backgrounds stay crisp
      const seed = (i + 1) * 9301 + 49297;
      const rx = ((seed * 17) % 1000) / 1000;
      const ry = ((seed * 31) % 1000) / 1000;
      const size = 1 + (i % 3) * 0.85;
      stars.push({
        x: rx * LOGICAL_W * 1.4,
        y: 18 + ry * 210,
        size,
        phase: i * 0.65,
        parallax: 0.12 + (i % 4) * 0.04
      });
    }
    return stars;
  }

  _playSfx(name, ...args) {
    const fn = this.sfx && this.sfx[name];
    if (typeof fn === 'function') {
      try {
        fn(...args);
      } catch (_err) {
        // Ignore audio errors safely
      }
    }
  }

  _syncCanvasSize() {
    if (!this.canvas || !this.ctx) return 1;
    const dpr = Math.min(typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1, MAX_DPR);
    const targetW = Math.round(LOGICAL_W * dpr);
    const targetH = Math.round(LOGICAL_H * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    return dpr;
  }

  start() {
    if (this.destroyed) return;
    if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this.running = true;
    this.paused = false;
    this._syncCanvasSize();
    this._updateCamera(1);
    this._emitHud(true);
    this.render();
    this._lastTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(this._boundLoop);
    }
  }

  pause() {
    if (!this.running || this.finished || this.paused) return;
    this.paused = true;
    this._clearTransientInputs();
    this._emitHud(true);
    this.render();
  }

  resume() {
    if (!this.running || this.finished || !this.paused) return;
    this.paused = false;
    this._lastTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._emitHud(true);
  }

  destroy() {
    this.destroyed = true;
    this.running = false;
    if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._clearTransientInputs();
  }

  _clearTransientInputs() {
    this.input.left = false;
    this.input.right = false;
    this.input.jump = false;
    this.input.inhale = false;
    this.input.copy = false;
    this.justPressed.jump = false;
    this.justPressed.inhale = false;
    this.justPressed.copy = false;
    this.kirby.inhaling = false;
  }

  setInput(action, active) {
    if (!(action in this.input)) return;
    const next = Boolean(active);
    const prev = this.input[action];
    if (next && !prev && (action === 'jump' || action === 'inhale' || action === 'copy')) {
      this.justPressed[action] = true;
    }
    this.input[action] = next;
  }

  _calcProgress() {
    const spawnX = (this.level.spawn && this.level.spawn.x) || 76;
    const goalX = (this.level.goal && this.level.goal.x) || this.level.width - 100;
    const denom = Math.max(1, goalX - spawnX);
    const rawProg = this.cleared ? 1 : (this.kirby.x - spawnX) / denom;
    return Math.max(0, Math.min(100, Math.round(rawProg * 100)));
  }

  _calcStars() {
    if (!this.cleared) return 0;
    const thresholds =
      Array.isArray(this.level.starThresholds) && this.level.starThresholds.length >= 3
        ? this.level.starThresholds
        : [350, 750, 1150];
    if (this.score >= thresholds[2]) return 3;
    if (this.score >= thresholds[1]) return 2;
    if (this.score >= thresholds[0]) return 1;
    return 1;
  }

  _getBossHud() {
    if (!this.boss) return null;
    return {
      name: this.boss.name,
      hp: this.boss.hp,
      maxHp: this.boss.maxHp,
      active: this.boss.active,
      defeated: this.boss.defeated
    };
  }

  getSnapshot() {
    return {
      running: this.running,
      paused: this.paused,
      finished: this.finished,
      cleared: this.cleared,
      hp: this.hp,
      maxHp: this.maxHp,
      score: this.score,
      coinsCollected: this.coinsCollected,
      enemiesDefeated: this.enemiesDefeated,
      combo: this.combo,
      maxCombo: this.maxCombo,
      boss: this._getBossHud(),
      mouthful: this.kirby.mouthful,
      mouthfulType: this.kirby.mouthfulType || null,
      ability: this.kirby.ability || null,
      abilityTimer: Number((this.kirby.abilityTimer || 0).toFixed(1)),
      abilityShield: this.kirby.abilityShield || 0,
      progress: this._calcProgress(),
      durationSec: Math.max(0, Math.round(this.elapsedSec)),
      kirbyX: Math.round(this.kirby.x * 10) / 10,
      kirbyY: Math.round(this.kirby.y * 10) / 10,
      levelId: this.level.id
    };
  }

  _loop(now) {
    if (!this.running || this.destroyed) return;
    const rawDt = (now - this._lastTime) / 1000;
    this._lastTime = now;
    const dt = rawDt > 0 ? Math.min(rawDt, 0.05) : 0;

    if (!this.paused) {
      if (!this.finished) {
        this.update(dt);
      } else {
        // Keep post-finish celebration particles animated gently
        this.time += dt;
        this._updateParticles(dt);
        this._updateFloatingTexts(dt);
      }
    }

    this.render();

    if (this.running && !this.destroyed && typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(this._boundLoop);
    }
  }

  update(dt) {
    if (this.finished || this.paused) return;

    this.time += dt;
    this.elapsedSec += dt;

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this._inhaleSfxCooldown > 0) this._inhaleSfxCooldown = Math.max(0, this._inhaleSfxCooldown - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0 && this.combo !== 0) {
        this.combo = 0;
      }
    }

    this._updatePlatforms(dt);
    this._updateKirby(dt);
    this._updateEnemies(dt);
    this._updateBoss(dt);
    this._updateProjectiles(dt);
    this._updateCollectibles(dt);
    this._updateParticles(dt);
    this._updateFloatingTexts(dt);
    this._checkGoal();
    this._updateCamera(dt);

    // Consume edge-triggered input flags after step
    this.justPressed.jump = false;
    this.justPressed.inhale = false;
    this.justPressed.copy = false;

    this._hudSyncTimer += dt;
    this._emitHud(false);
  }

  _updatePlatforms(dt) {
    for (const p of this.platforms) {
      if (p.kind === 'moving' && p.moveRange > 0) {
        const prevX = p.x;
        const speed = p.moveSpeed || 55;
        const angularSpeed = speed / Math.max(p.moveRange, 24);
        p.phase += angularSpeed * dt * Math.PI * 0.55;
        const ratio = 0.5 - 0.5 * Math.cos(p.phase);
        p.x = p.baseX + ratio * p.moveRange;
        p.dx = p.x - prevX;
      } else {
        p.dx = 0;
      }
    }
  }

  _updateKirby(dt) {
    const k = this.kirby;

    if (k.invulnTimer > 0) k.invulnTimer = Math.max(0, k.invulnTimer - dt);
    if (k.abilityCooldown > 0) k.abilityCooldown = Math.max(0, k.abilityCooldown - dt);
    if (k.swordSlashTimer > 0) k.swordSlashTimer = Math.max(0, k.swordSlashTimer - dt);

    if (k.ability) {
      k.abilityTimer = Math.max(0, k.abilityTimer - dt);
      if (k.abilityTimer <= 0) {
        k.ability = null;
        k.abilityTimer = 0;
        k.abilityShield = 0;
        k.fireDashTimer = 0;
        k.swordSlashTimer = 0;
        this._spawnBurst(k.x, k.y, 10, '#ffd1f3', 120, 'circle');
        this._addFloatingText(k.x, k.y - 24, '能力結束', '#ffd1f3');
        this._emitHud(true);
      }
    }

    if (k.boostTimer > 0) {
      k.boostTimer = Math.max(0, k.boostTimer - dt);
      if (Math.random() < 0.45) {
        this._spawnParticle(
          k.x - k.facing * 12,
          k.y + (Math.random() - 0.5) * 18,
          -k.facing * (40 + Math.random() * 40),
          (Math.random() - 0.5) * 30,
          0.35,
          3.5,
          '#ffe066',
          'star'
        );
      }
    }
    if (k.flapAnim > 0) k.flapAnim = Math.max(0, k.flapAnim - dt);

    // Relax squish back to 1
    k.squishX += (1 - k.squishX) * Math.min(1, dt * 14);
    k.squishY += (1 - k.squishY) * Math.min(1, dt * 14);

    // Carry Kirby with moving platform when standing on one
    if (k.onGround && k.standingPlatform && k.standingPlatform.dx && k.fireDashTimer <= 0) {
      k.x += k.standingPlatform.dx;
    }

    // Copy Ability transformation when mouthful & copy pressed
    if (k.mouthful && this.justPressed.copy) {
      this._activateCopyAbility();
    }

    // Inhale / Spit / Copy Ability attack handling
    if (k.mouthful && this.justPressed.inhale) {
      this._spitStarProjectile();
    } else if (!k.mouthful && k.ability && (this.justPressed.inhale || (this.input.inhale && k.abilityCooldown <= 0))) {
      if (k.ability === 'bubble' && k.abilityCooldown <= 0) {
        k.floating = false;
        this._fireBubbleShot();
      } else if (k.ability === 'fire' && k.abilityCooldown <= 0 && k.fireDashTimer <= 0) {
        k.floating = false;
        this._startFireDash();
      } else if (k.ability === 'sword' && k.abilityCooldown <= 0) {
        k.floating = false;
        this._performSwordSlash();
      }
    } else if (!k.mouthful && !k.ability && k.floating && this.justPressed.inhale) {
      // Cancel float and spit air puff
      k.floating = false;
      k.squishX = 1.18;
      k.squishY = 0.84;
      this._spitAirPuff();
    }

    const canInhale = !k.mouthful && !k.floating && !k.ability && k.fireDashTimer <= 0 && this.input.inhale;
    k.inhaling = canInhale;

    if (k.inhaling) {
      if (this._inhaleSfxCooldown <= 0) {
        this._playSfx('inhale');
        this._inhaleSfxCooldown = 0.36;
      }
      // Spawn suction wind particles pulled toward mouth
      if (Math.random() < 0.72) {
        const dist = 65 + Math.random() * 90;
        const spreadY = (Math.random() - 0.5) * 58;
        const px = k.x + k.facing * dist;
        const py = k.y + spreadY;
        this._spawnParticle(
          px,
          py,
          -k.facing * 260,
          -spreadY * 3.2,
          0.28,
          3 + Math.random() * 2,
          Math.random() < 0.5 ? '#8be9fd' : '#ffd1f3',
          'wind'
        );
      }
    }

    if (k.fireDashTimer > 0) {
      k.fireDashTimer = Math.max(0, k.fireDashTimer - dt);
      k.facing = k.fireDashDir;
      k.vx = k.fireDashDir * 520;
      k.vy = 0;
      k.squishX = 1.24;
      k.squishY = 0.82;
      if (Math.random() < 0.85) {
        this._spawnParticle(
          k.x - k.fireDashDir * 14,
          k.y + (Math.random() - 0.5) * 20,
          -k.fireDashDir * (80 + Math.random() * 90),
          (Math.random() - 0.5) * 70,
          0.26,
          4 + Math.random() * 2.5,
          Math.random() < 0.5 ? '#ff6b35' : '#ffe066',
          'star'
        );
      }
    } else {
      // Horizontal movement
      const dir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      if (dir !== 0 && !k.inhaling) {
        k.facing = dir;
      } else if (dir !== 0 && k.inhaling && Math.abs(k.vx) < 10) {
        // Allow gently turning while inhaling only if idle
        k.facing = dir;
      }

      const maxSpeed = (k.boostTimer > 0 ? BOOST_MOVE_SPEED : BASE_MOVE_SPEED) * (k.inhaling ? 0.28 : 1);
      const targetVx = dir * maxSpeed;
      const accel = k.onGround ? 1950 : 1350;
      if (k.vx < targetVx) {
        k.vx = Math.min(targetVx, k.vx + accel * dt);
      } else if (k.vx > targetVx) {
        k.vx = Math.max(targetVx, k.vx - accel * dt);
      }

      if (k.onGround && Math.abs(k.vx) > 25) {
        k.walkPhase += dt * (Math.abs(k.vx) * 0.055);
      }

      // Jump / Float
      if (this.justPressed.jump && !k.inhaling) {
        if (k.onGround) {
          k.vy = JUMP_VY;
          k.onGround = false;
          k.floating = false;
          k.standingPlatform = null;
          k.squishX = 0.82;
          k.squishY = 1.22;
          this._playSfx('jump');
          this._spawnBurst(k.x, k.y + KIRBY_RADIUS, 6, '#ffe6f7', 90, 'circle');
        } else if (!k.mouthful) {
          k.floating = true;
          k.vy = FLOAT_FLAP_VY;
          k.flapAnim = 0.24;
          k.squishX = 1.15;
          k.squishY = 0.88;
          this._playSfx('float');
          this._spawnBurst(k.x, k.y + 8, 4, '#fff4fc', 70, 'circle');
        }
      }

      // Gravity
      const g = k.floating ? FLOAT_GRAVITY : GRAVITY;
      const maxFall = k.floating ? FLOAT_MAX_FALL : MAX_FALL_SPEED;
      k.vy = Math.min(maxFall, k.vy + g * dt);
    }

    // Move X & resolve solid wall collisions with ground blocks
    k.x += k.vx * dt;
    k.x = Math.max(KIRBY_RADIUS, Math.min(this.level.width - KIRBY_RADIUS, k.x));

    for (const p of this.platforms) {
      if (p.kind !== 'ground') continue;
      if (
        k.y + KIRBY_RADIUS - 6 > p.y &&
        k.y - KIRBY_RADIUS + 4 < p.y + p.h &&
        k.x + KIRBY_RADIUS > p.x &&
        k.x - KIRBY_RADIUS < p.x + p.w
      ) {
        if (k.vx > 0) {
          k.x = p.x - KIRBY_RADIUS;
          k.vx = 0;
        } else if (k.vx < 0) {
          k.x = p.x + p.w + KIRBY_RADIUS;
          k.vx = 0;
        }
      }
    }

    // Move Y & resolve platform landing
    const prevBottom = k.y + KIRBY_RADIUS;
    k.y += k.vy * dt;
    k.onGround = false;
    k.standingPlatform = null;

    if (k.vy >= 0) {
      const nextBottom = k.y + KIRBY_RADIUS;
      for (const p of this.platforms) {
        const withinX = k.x + KIRBY_RADIUS * 0.72 > p.x && k.x - KIRBY_RADIUS * 0.72 < p.x + p.w;
        if (!withinX) continue;

        if (prevBottom <= p.y + 10 && nextBottom >= p.y) {
          k.y = p.y - KIRBY_RADIUS;
          if (k.vy > 180) {
            k.squishX = 1.2;
            k.squishY = 0.82;
            this._spawnBurst(k.x, p.y, 4, '#ffd9f0', 65, 'circle');
          }
          k.vy = 0;
          k.onGround = true;
          k.floating = false;
          k.standingPlatform = p;
          break;
        }
      }
    } else {
      // Ceiling collision only against ground blocks
      for (const p of this.platforms) {
        if (p.kind !== 'ground') continue;
        if (
          k.x + KIRBY_RADIUS * 0.72 > p.x &&
          k.x - KIRBY_RADIUS * 0.72 < p.x + p.w &&
          k.y - KIRBY_RADIUS < p.y + p.h &&
          k.y + KIRBY_RADIUS > p.y + p.h
        ) {
          k.y = p.y + p.h + KIRBY_RADIUS;
          k.vy = 0;
        }
      }
    }

    // Track safe platform respawn spot
    if (k.onGround && k.standingPlatform && k.standingPlatform.kind !== 'moving') {
      const sp = k.standingPlatform;
      if (k.x >= sp.x + 20 && k.x <= sp.x + sp.w - 20) {
        this.lastSafePos = { x: k.x, y: sp.y - KIRBY_RADIUS };
      }
    }

    // Pit fall handling
    if (k.y - KIRBY_RADIUS > this.level.height + 24) {
      this._handlePitFall();
    }
  }

  _activateCopyAbility() {
    const k = this.kirby;
    const enemyType = k.mouthfulType || 'boba';
    let nextAbility = 'bubble';
    let label = '🫧 氣泡護盾！';
    let burstColor = '#7df9ff';

    if (enemyType === 'chicken') {
      nextAbility = 'fire';
      label = '🔥 烈焰衝刺！';
      burstColor = '#ff7b3b';
    } else if (enemyType === 'ramen') {
      nextAbility = 'sword';
      label = '⚔️ 劍士斬擊！';
      burstColor = '#4ef59b';
    }

    k.mouthful = false;
    k.mouthfulType = null;
    k.ability = nextAbility;
    k.abilityTimer = 15.0;
    k.abilityShield = nextAbility === 'bubble' ? 1 : 0;
    k.abilityCooldown = 0;
    k.fireDashTimer = 0;
    k.swordSlashTimer = 0;
    k.invulnTimer = Math.max(k.invulnTimer, 0.4);
    k.squishX = 1.28;
    k.squishY = 0.78;

    this._playSfx('copy', nextAbility);
    this._spawnBurst(k.x, k.y, 16, burstColor, 220, 'star');
    this._spawnBurst(k.x, k.y, 10, '#ffe066', 170, 'circle');
    this._addFloatingText(k.x, k.y - 30, label, burstColor);
    this._emitHud(true);
  }

  _fireBubbleShot() {
    const k = this.kirby;
    k.abilityCooldown = 0.26;
    k.squishX = 1.18;
    k.squishY = 0.84;
    this._playSfx('bubble');
    this.projectiles.push({
      kind: 'bubble',
      x: k.x + k.facing * 22,
      y: k.y,
      vx: k.facing * 520,
      vy: 0,
      radius: 14,
      life: 1.0,
      rot: 0
    });
    this._spawnBurst(k.x + k.facing * 20, k.y, 6, '#7df9ff', 130, 'circle');
  }

  _startFireDash() {
    const k = this.kirby;
    k.fireDashTimer = 0.36;
    k.fireDashDir = k.facing || 1;
    k.abilityCooldown = 0.45;
    k.invulnTimer = Math.max(k.invulnTimer, 0.36);
    k.vy = 0;
    this._playSfx('fire');
    this._spawnBurst(k.x, k.y, 12, '#ff6b35', 200, 'star');
  }

  _performSwordSlash() {
    const k = this.kirby;
    k.abilityCooldown = 0.28;
    k.swordSlashTimer = 0.22;
    k.squishX = 1.2;
    k.squishY = 0.86;
    this._playSfx('sword');

    // Immediate wide close-range slash check
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - k.x;
      const dy = e.y - k.y;
      const forward = dx * k.facing;
      if (forward >= -14 && forward <= 74 && Math.abs(dy) <= 44) {
        this._defeatEnemy(e, '#4ef59b');
      }
    }

    if (this.boss && this.boss.active && !this.boss.defeated) {
      const b = this.boss;
      const dx = b.x - k.x;
      const dy = b.y - k.y;
      const forward = dx * k.facing;
      if (forward >= -14 && forward <= 90 && Math.abs(dy) <= 62) {
        this._damageBoss(1, '⚔️ SWORD SLASH! +300');
      }
    }

    // Short-range crescent sword wave projectile
    this.projectiles.push({
      kind: 'sword_wave',
      x: k.x + k.facing * 26,
      y: k.y,
      vx: k.facing * 490,
      vy: 0,
      radius: 22,
      life: 0.4,
      rot: 0,
      dir: k.facing
    });
    this._spawnBurst(k.x + k.facing * 26, k.y, 8, '#4ef59b', 170, 'star');
  }

  _defeatEnemy(e, highlightColor = '#ffe066') {
    if (!e || !e.alive) return;
    e.alive = false;
    this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
    this.comboTimer = 2.5;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }
    const pts = 150 * Math.min(this.combo, 4);
    this.score += pts;
    this.enemiesDefeated += 1;
    this._playSfx('defeat');
    if (this.combo >= 2) {
      this._playSfx('combo', this.combo);
    }
    this._spawnBurst(e.x, e.y, 16, highlightColor, 230, 'star');
    this._spawnBurst(e.x, e.y, 8, '#ff7ad9', 180, 'star');
    const label = this.combo >= 2 ? `${this.combo}x COMBO! +${pts}` : `+${pts} ★`;
    const textColor = this.combo >= 2 ? '#7df9ff' : highlightColor;
    this._addFloatingText(e.x, e.y - 26, label, textColor);
    this.shakeTimer = Math.max(this.shakeTimer, 0.14);
    this.shakeIntensity = Math.max(this.shakeIntensity, 4);
    this._emitHud(true);
  }

  _damageBoss(dmg = 1, label = '⭐ BOSS HIT! +300') {
    const b = this.boss;
    if (!b || !b.active || b.defeated || b.invulnTimer > 0) return false;
    b.hp = Math.max(0, b.hp - dmg);
    b.invulnTimer = 0.8;
    b.hitFlash = 0.8;
    this.score += 300;
    this.shakeTimer = 0.22;
    this.shakeIntensity = 6;
    this._playSfx('bossHit');
    this._spawnBurst(b.x, b.y, 20, '#ffe066', 260, 'star');
    this._spawnBurst(b.x, b.y, 14, '#ff7ad9', 200, 'star');
    this._addFloatingText(b.x, b.y - 56, label, '#ffe066');

    if (b.hp <= 0) {
      b.defeated = true;
      b.active = false;
      this.bossDefeated = true;
      this.score += 600;
      this._playSfx('defeat');
      this._spawnFireworks(b.x, b.y - 24);
      this._addFloatingText(b.x, b.y - 80, '💥 BOSS DEFEATED! +600', '#7df9ff');
      for (const minion of this.enemies) {
        if (minion.alive && minion.fromBoss) {
          minion.alive = false;
          this._spawnBurst(minion.x, minion.y, 10, '#ffd1f3', 140, 'star');
        }
      }
    }
    this._emitHud(true);
    return true;
  }

  _getBossGroundY(x, fallbackRefY = 332) {
    let bestY = null;
    let bestDiff = Infinity;
    for (const p of this.platforms) {
      if (x >= p.x && x <= p.x + p.w && p.y >= fallbackRefY - 6) {
        const diff = p.y - fallbackRefY;
        if (diff < bestDiff) {
          bestDiff = diff;
          bestY = p.y;
        }
      }
    }
    return bestY !== null ? bestY : 380;
  }

  _spitStarProjectile() {
    const k = this.kirby;
    k.mouthful = false;
    k.mouthfulType = null;
    k.squishX = 1.22;
    k.squishY = 0.82;
    this._playSfx('spit');
    this.projectiles.push({
      kind: 'star',
      x: k.x + k.facing * 22,
      y: k.y,
      vx: k.facing * 560,
      vy: 0,
      radius: 15,
      life: 1.4,
      rot: 0
    });
    this._spawnBurst(k.x + k.facing * 22, k.y, 10, '#ffe066', 170, 'star');
  }

  _spitAirPuff() {
    const k = this.kirby;
    this._playSfx('spit');
    this.projectiles.push({
      kind: 'air_puff',
      x: k.x + k.facing * 20,
      y: k.y,
      vx: k.facing * 360,
      vy: 0,
      radius: 13,
      life: 0.42,
      rot: 0
    });
    this._spawnBurst(k.x + k.facing * 18, k.y, 6, '#e6faff', 110, 'circle');
  }

  _updateEnemies(dt) {
    const k = this.kirby;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.animPhase += dt * 4.5;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      // Fire dash slams through enemies immediately
      if (k.fireDashTimer > 0) {
        const dashDist = Math.hypot(k.x - e.x, k.y - e.y);
        if (dashDist < KIRBY_RADIUS + 24) {
          this._defeatEnemy(e, '#ff7b3b');
          continue;
        }
      }

      // Check suction pull if Kirby is inhaling
      let pulled = false;
      if (k.inhaling && !k.mouthful) {
        const dx = e.x - k.x;
        const dy = e.y - k.y;
        const forwardDist = dx * k.facing;
        if (forwardDist >= -16 && forwardDist <= 160 && Math.abs(dy) <= 56) {
          pulled = true;
          e.beingInhaled = true;
          const dist = Math.hypot(dx, dy) || 1;
          const pullSpeed = 350;
          e.x -= (dx / dist) * pullSpeed * dt;
          e.y -= (dy / dist) * pullSpeed * dt;

          if (dist < 26) {
            e.alive = false;
            e.beingInhaled = false;
            k.mouthful = true;
            k.mouthfulType = e.type || 'boba';
            k.inhaling = false;
            k.invulnTimer = Math.max(k.invulnTimer, 0.25);
            k.squishX = 1.24;
            k.squishY = 0.85;
            this.score += 30;
            this.enemiesDefeated += 1;
            this._playSfx('collect');
            this._spawnBurst(k.x + k.facing * 12, k.y, 10, '#ffd1f3', 150, 'star');
            this._addFloatingText(k.x, k.y - 26, 'GOTCHA! +30', '#ffe066');
            this._emitHud(true);
            continue;
          }
        }
      }

      if (!pulled) {
        e.beingInhaled = false;
        // Smoothly settle Y back to patrol baseY if partially pulled
        e.y += (e.baseY - e.y) * Math.min(1, dt * 8);

        if (e.stunTimer > 0) {
          e.stunTimer = Math.max(0, e.stunTimer - dt);
        } else {
          const speed = e.speed || 60;
          e.x += e.dir * speed * dt;
          if (e.x <= e.patrolMinX) {
            e.x = e.patrolMinX;
            e.dir = 1;
          } else if (e.x >= e.patrolMaxX) {
            e.x = e.patrolMaxX;
            e.dir = -1;
          }
        }
      }

      // Collision with Kirby (skip if currently being sucked in, dashing, or Kirby invulnerable)
      if (!e.beingInhaled && k.fireDashTimer <= 0 && k.invulnTimer <= 0) {
        const hitDist = Math.hypot(k.x - e.x, k.y - e.y);
        if (hitDist < KIRBY_RADIUS + 15) {
          this._damageKirby(e.x < k.x ? 1 : -1);
        }
      }
    }
  }

  _updateBoss(dt) {
    const b = this.boss;
    if (!b || b.defeated) return;

    const k = this.kirby;
    if (!b.active) {
      if (k.x >= b.arenaMinX - 180) {
        b.active = true;
        b.summonTimer = 0.45;
        this.shakeTimer = 0.25;
        this.shakeIntensity = 5;
        this._addFloatingText(b.x, b.y - 68, `${b.name} 登場！`, '#ff7ad9');
        this._emitHud(true);
      } else {
        return;
      }
    }

    b.animPhase += dt * 3.6;
    if (b.invulnTimer > 0) b.invulnTimer = Math.max(0, b.invulnTimer - dt);
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);

    // Patrol & jump around arena
    const rageBonus = (b.maxHp - b.hp) * 18;
    const speed = 78 + rageBonus;
    b.x += b.dir * speed * dt;
    const minBound = b.arenaMinX + 36;
    const maxBound = b.arenaMaxX - 36;
    if (b.x <= minBound) {
      b.x = minBound;
      b.dir = 1;
    } else if (b.x >= maxBound) {
      b.x = maxBound;
      b.dir = -1;
    }

    b.jumpTimer -= dt;
    if (b.jumpTimer <= 0 && b.onGround) {
      b.vy = -445;
      b.onGround = false;
      b.dir = k.x < b.x ? -1 : 1;
      b.jumpTimer = 1.9 + Math.random() * 1.1;
      this._spawnBurst(b.x, b.baseY + 26, 8, '#d48cff', 110, 'circle');
    }

    if (!b.onGround) {
      b.vy += GRAVITY * 0.85 * dt;
      b.y += b.vy * dt;
      if (b.y >= b.baseY) {
        b.y = b.baseY;
        b.vy = 0;
        b.onGround = true;
        this.shakeTimer = Math.max(this.shakeTimer, 0.12);
        this.shakeIntensity = Math.max(this.shakeIntensity, 3.5);
        this._spawnBurst(b.x, b.baseY + 28, 10, '#ff85dd', 130, 'star');
      }
    }

    // Periodically summon mini boba minions (max 2 active) aligned to Boss platform top
    b.summonTimer -= dt;
    if (b.summonTimer <= 0) {
      const activeMinions = this.enemies.filter((e) => e.alive && e.fromBoss).length;
      if (activeMinions < 2) {
        const offsetDir = k.x < b.x ? -1 : 1;
        const spawnX = Math.max(b.arenaMinX + 28, Math.min(b.arenaMaxX - 28, b.x + offsetDir * 56));
        const bossGroundY = this._getBossGroundY(spawnX, b.baseY);
        const spawnY = bossGroundY - 18;
        this.enemies.push({
          id: `boss_minion_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          x: spawnX,
          y: spawnY,
          baseY: spawnY,
          type: 'boba',
          patrolMinX: b.arenaMinX + 16,
          patrolMaxX: b.arenaMaxX - 16,
          speed: 64,
          dir: offsetDir,
          alive: true,
          beingInhaled: false,
          stunTimer: 0,
          hitFlash: 0.25,
          animPhase: 0,
          fromBoss: true
        });
        this._spawnBurst(spawnX, spawnY, 10, '#ff9fd6', 140, 'star');
        b.summonTimer = activeMinions === 0 ? 1.8 : 2.8;
      } else {
        b.summonTimer = 1.0;
      }
    }

    // Contact collision with Kirby (Fire Dash damages Boss instead!)
    const dist = Math.hypot(k.x - b.x, k.y - b.y);
    if (k.fireDashTimer > 0 && dist < KIRBY_RADIUS + b.radius + 6) {
      this._damageBoss(1, '🔥 FIRE DASH! +300');
      k.fireDashTimer = 0;
      k.vx = (k.x < b.x ? -1 : 1) * 190;
      k.vy = -180;
      k.invulnTimer = Math.max(k.invulnTimer, 0.5);
    } else if (k.invulnTimer <= 0 && dist < KIRBY_RADIUS + b.radius - 4) {
      this._damageKirby(b.x < k.x ? 1 : -1);
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.rot += dt * 12;

      if (pr.kind === 'star' && Math.random() < 0.7) {
        this._spawnParticle(
          pr.x,
          pr.y + (Math.random() - 0.5) * 10,
          -pr.vx * 0.12,
          (Math.random() - 0.5) * 35,
          0.3,
          3.2,
          Math.random() < 0.5 ? '#ffe066' : '#ff8ae2',
          'star'
        );
      } else if (pr.kind === 'bubble' && Math.random() < 0.45) {
        this._spawnParticle(
          pr.x,
          pr.y + (Math.random() - 0.5) * 8,
          -pr.vx * 0.1,
          (Math.random() - 0.5) * 30,
          0.24,
          2.8,
          Math.random() < 0.5 ? '#7df9ff' : '#ff9fd6',
          'circle'
        );
      }

      let removed = pr.life <= 0 || pr.x < -50 || pr.x > this.level.width + 50;

      if (!removed) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const dist = Math.hypot(pr.x - e.x, pr.y - e.y);
          if (dist < pr.radius + 19) {
            if (pr.kind === 'star') {
              this._defeatEnemy(e, '#ffe066');
              // Star projectiles pierce normal enemies for multi-hit combos
            } else if (pr.kind === 'bubble') {
              const pushDir = pr.vx >= 0 ? 1 : -1;
              e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, e.x + pushDir * 24));
              this._defeatEnemy(e, '#7df9ff');
              this._spawnBurst(pr.x, pr.y, 10, '#7df9ff', 160, 'circle');
              removed = true;
              break;
            } else if (pr.kind === 'sword_wave') {
              this._defeatEnemy(e, '#4ef59b');
              // Crescent sword wave pierces enemies cleanly
            } else if (pr.kind === 'air_puff') {
              // Gentle knockback & brief stun
              const pushDir = pr.vx >= 0 ? 1 : -1;
              e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, e.x + pushDir * 36));
              e.stunTimer = 0.65;
              e.hitFlash = 0.25;
              this._spawnBurst(e.x, e.y, 8, '#d6f8ff', 120, 'circle');
              removed = true;
              break;
            }
          }
        }
      }

      // Check Boss collision
      if (!removed && this.boss && this.boss.active && !this.boss.defeated) {
        const b = this.boss;
        const distBoss = Math.hypot(pr.x - b.x, pr.y - b.y);
        if (distBoss < pr.radius + b.radius) {
          if (pr.kind === 'star') {
            removed = true;
            this._damageBoss(1, '⭐ BOSS HIT! +300');
          } else if (pr.kind === 'bubble') {
            removed = true;
            this._damageBoss(1, '🫧 BUBBLE HIT! +300');
          } else if (pr.kind === 'sword_wave') {
            removed = true;
            this._damageBoss(1, '⚔️ SWORD WAVE! +300');
          } else if (pr.kind === 'air_puff') {
            this._spawnBurst(pr.x, pr.y, 6, '#d6f8ff', 100, 'circle');
            removed = true;
          }
        }
      }

      if (removed) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  _updateCollectibles(dt) {
    const k = this.kirby;
    for (const c of this.collectibles) {
      if (c.collected) continue;
      c.bobPhase += dt * 3.4;
      const cy = c.y + Math.sin(c.bobPhase) * 4;
      const dist = Math.hypot(k.x - c.x, k.y - cy);
      if (dist < KIRBY_RADIUS + 15) {
        c.collected = true;
        if (c.type === 'coin') {
          this.score += 40;
          this.coinsCollected += 1;
          this._playSfx('collect');
          this._spawnBurst(c.x, cy, 8, '#ffe066', 130, 'star');
          this._addFloatingText(c.x, cy - 18, '+40', '#ffe066');
        } else if (c.type === 'water') {
          this.hp = Math.min(this.maxHp, this.hp + 1);
          this.score += 50;
          this._playSfx('heal');
          this._spawnBurst(c.x, cy, 12, '#66e3ff', 150, 'circle');
          this._addFloatingText(c.x, cy - 18, '+1 HP 💧', '#7df9ff');
        } else if (c.type === 'broccoli') {
          this.score += 100;
          k.boostTimer = Math.max(k.boostTimer, 3.0);
          this._playSfx('collect');
          this._spawnBurst(c.x, cy, 12, '#4ce88d', 160, 'star');
          this._addFloatingText(c.x, cy - 18, '+100 BOOST!', '#6effa8');
        } else if (c.type === 'salmon') {
          this.score += 150;
          k.boostTimer = Math.max(k.boostTimer, 4.0);
          this._playSfx('collect');
          this._spawnBurst(c.x, cy, 14, '#ff9a76', 180, 'star');
          this._addFloatingText(c.x, cy - 18, '+150 STAR!', '#ffb38a');
        }
        this._emitHud(true);
      }
    }
  }

  _damageKirby(knockDir) {
    const k = this.kirby;
    if (k.abilityShield > 0) {
      k.abilityShield = 0;
      k.invulnTimer = 0.8;
      k.floating = false;
      k.inhaling = false;
      k.vx = knockDir * 165;
      k.vy = -190;
      k.squishX = 1.2;
      k.squishY = 0.84;
      this.shakeTimer = 0.14;
      this.shakeIntensity = 4;
      this._playSfx('bubble');
      this._spawnBurst(k.x, k.y, 14, '#7df9ff', 190, 'circle');
      this._spawnBurst(k.x, k.y, 8, '#ff94e0', 150, 'star');
      this._addFloatingText(k.x, k.y - 26, '🫧 護盾彈破！', '#7df9ff');
      this._emitHud(true);
      return;
    }

    this.hp = Math.max(0, this.hp - 1);
    k.invulnTimer = 1.2;
    k.floating = false;
    k.inhaling = false;
    k.vx = knockDir * 210;
    k.vy = -270;
    k.squishX = 1.25;
    k.squishY = 0.78;
    this.shakeTimer = 0.22;
    this.shakeIntensity = 6;
    this._playSfx('hit');
    this._spawnBurst(k.x, k.y, 12, '#ff6b9d', 180, 'star');
    this._addFloatingText(k.x, k.y - 24, '-1 HP', '#ff7aa8');
    this._emitHud(true);

    if (this.hp <= 0) {
      this._finish(false);
    }
  }

  _handlePitFall() {
    const k = this.kirby;
    this.hp = Math.max(0, this.hp - 1);
    this._playSfx('hit');
    this.shakeTimer = 0.22;
    this.shakeIntensity = 5;
    this._emitHud(true);

    if (this.hp <= 0) {
      this._finish(false);
      return;
    }

    k.x = this.lastSafePos.x;
    k.y = this.lastSafePos.y - 6;
    k.vx = 0;
    k.vy = 0;
    k.floating = false;
    k.inhaling = false;
    k.invulnTimer = 1.2;
    this._spawnBurst(k.x, k.y, 10, '#ffb6d9', 140, 'star');
    this._addFloatingText(k.x, k.y - 26, 'SAFE RETURN!', '#ffd1f3');
  }

  _checkGoal() {
    const g = this.level.goal;
    if (!g) return;
    if (this.boss && !this.boss.defeated) return;
    const dist = Math.hypot(this.kirby.x - g.x, this.kirby.y - g.y);
    if (dist < 42) {
      this.cleared = true;
      const clearBonus = 500 + this.hp * 80;
      this.score += clearBonus;
      this._playSfx('clear');
      this._spawnFireworks(g.x, g.y - 20);
      this._addFloatingText(g.x, g.y - 45, `CLEAR! +${clearBonus}`, '#ffe066');
      this._finish(true);
    }
  }

  _finish(cleared) {
    if (this.finished) return;
    this.finished = true;
    this.cleared = Boolean(cleared);
    this._clearTransientInputs();
    this._emitHud(true);

    if (this.onFinish) {
      this.onFinish({
        levelId: this.level.id,
        levelName: this.level.name,
        score: this.score,
        cleared: this.cleared,
        stars: this._calcStars(),
        coinsCollected: this.coinsCollected,
        enemiesDefeated: this.enemiesDefeated,
        maxCombo: this.maxCombo,
        bossDefeated: this.bossDefeated,
        isCustom: Boolean(this.level.isCustom),
        durationSec: Math.max(0.1, Number(this.elapsedSec.toFixed(1))),
        hpRemaining: this.hp
      });
    }
  }

  _updateCamera(dt) {
    const targetX = this.kirby.x - LOGICAL_W * 0.36;
    const maxCam = Math.max(0, this.level.width - LOGICAL_W);
    const clamped = Math.max(0, Math.min(maxCam, targetX));
    this.cameraX += (clamped - this.cameraX) * Math.min(1, dt * 8.5);
  }

  _spawnParticle(x, y, vx, vy, life, size, color, shape = 'circle') {
    this.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, shape });
  }

  _spawnBurst(x, y, count, color, speed, shape = 'circle') {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.65);
      this._spawnParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        0.35 + Math.random() * 0.28,
        3 + Math.random() * 3,
        color,
        shape
      );
    }
  }

  _spawnFireworks(x, y) {
    const palette = ['#ffe066', '#ff7ad9', '#66e3ff', '#9dffb0', '#ffffff'];
    for (let b = 0; b < 4; b += 1) {
      const bx = x + (b - 1.5) * 45;
      const by = y - (b % 2) * 35;
      const col = palette[b % palette.length];
      this._spawnBurst(bx, by, 16, col, 240, 'star');
    }
  }

  _addFloatingText(x, y, text, color) {
    this.floatingTexts.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.shape !== 'wind') {
        p.vy += 120 * dt;
      }
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  _updateFloatingTexts(dt) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 34 * dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  _emitHud(force = false) {
    if (!this.onHudUpdate) return;
    const progress = this._calcProgress();
    const bossHud = this._getBossHud();
    const bossSig = bossHud ? `${bossHud.hp}/${bossHud.maxHp}/${bossHud.active}/${bossHud.defeated}` : 'none';
    const abilitySig = `${this.kirby.mouthfulType || ''}|${this.kirby.ability || ''}|${Math.ceil((this.kirby.abilityTimer || 0) * 2)}|${this.kirby.abilityShield || 0}`;

    const sig = `${this.hp}|${this.score}|${this.coinsCollected}|${this.enemiesDefeated}|${this.kirby.mouthful}|${this.paused}|${this.cleared}|${this.combo}|${bossSig}|${abilitySig}`;
    if (!force && sig === this._lastHudSignature && this._hudSyncTimer < 0.12) {
      return;
    }
    this._hudSyncTimer = 0;
    this._lastHudSignature = sig;

    this.onHudUpdate({
      hp: this.hp,
      maxHp: this.maxHp,
      score: this.score,
      coinsCollected: this.coinsCollected,
      enemiesDefeated: this.enemiesDefeated,
      combo: this.combo,
      boss: bossHud,
      progress,
      mouthful: this.kirby.mouthful,
      mouthfulType: this.kirby.mouthfulType || null,
      ability: this.kirby.ability || null,
      abilityTimer: Number((this.kirby.abilityTimer || 0).toFixed(1)),
      abilityShield: this.kirby.abilityShield || 0,
      boostTimer: Number(this.kirby.boostTimer.toFixed(2)),
      paused: this.paused
    });
  }

  // =========================================================
  // Rendering (Soft-Neon Kirby Dreamy Art)
  // =========================================================
  render() {
    const ctx = this.ctx;
    if (!ctx) return;

    const dpr = this._syncCanvasSize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background & Parallax
    this._drawBackground(ctx);

    // Camera transform with subtle screen shake
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    ctx.save();
    ctx.translate(-this.cameraX + shakeX, shakeY);

    this._drawPlatforms(ctx);
    this._drawGoal(ctx);
    this._drawCollectibles(ctx);
    this._drawEnemies(ctx);
    this._drawBoss(ctx);
    this._drawInhaleVortex(ctx);
    this._drawKirby(ctx);
    this._drawProjectiles(ctx);
    this._drawParticles(ctx);
    this._drawFloatingTexts(ctx);

    ctx.restore();
  }

  _drawBackground(ctx) {
    const theme = this.level.theme;
    const isKitchen = theme === 'wfh_kitchen';
    const isMidnight = theme === 'midnight_neon';
    const isHarbour = theme === 'harbour_sunset';
    const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    if (isKitchen) {
      sky.addColorStop(0, '#2a1a3a');
      sky.addColorStop(0.45, '#59325d');
      sky.addColorStop(0.82, '#9e587d');
      sky.addColorStop(1, '#f4b5c9');
    } else if (isMidnight) {
      sky.addColorStop(0, '#0a061d');
      sky.addColorStop(0.42, '#1f1045');
      sky.addColorStop(0.78, '#481b70');
      sky.addColorStop(1, '#9d3689');
    } else if (isHarbour) {
      sky.addColorStop(0, '#36174f');
      sky.addColorStop(0.32, '#862b6b');
      sky.addColorStop(0.62, '#e4687b');
      sky.addColorStop(0.84, '#ffab76');
      sky.addColorStop(1, '#ffe09e');
    } else {
      sky.addColorStop(0, '#17133a');
      sky.addColorStop(0.45, '#34215f');
      sky.addColorStop(0.8, '#6f3a7b');
      sky.addColorStop(1, '#e58eb2');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Twinkling stars
    for (const st of this._bgStars) {
      if (isHarbour && st.y > 165) continue;
      const sx = ((st.x - this.cameraX * st.parallax) % (LOGICAL_W * 1.4) + LOGICAL_W * 1.4) % (LOGICAL_W * 1.4) - 60;
      const baseAlpha = isHarbour ? 0.28 : isMidnight ? 0.55 : 0.45;
      const alpha = baseAlpha + 0.35 * Math.sin(this.time * 2.5 + st.phase);
      ctx.fillStyle = isMidnight
        ? `rgba(210, 235, 255, ${alpha.toFixed(2)})`
        : `rgba(255, 245, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, st.y, isMidnight ? st.size * 1.15 : st.size, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isKitchen) {
      this._drawKitchenParallax(ctx);
    } else if (isMidnight) {
      this._drawMidnightNeonParallax(ctx);
    } else if (isHarbour) {
      this._drawHarbourSunsetParallax(ctx);
    } else {
      this._drawCwbNeonParallax(ctx);
    }
  }

  _drawHarbourSunsetParallax(ctx) {
    // Glowing golden setting sun over Victoria Harbour
    const sunX = 560 - (this.cameraX * 0.03) % 160;
    const sunY = 232;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 130);
    sunHalo.addColorStop(0, 'rgba(255, 246, 178, 0.92)');
    sunHalo.addColorStop(0.35, 'rgba(255, 170, 102, 0.48)');
    sunHalo.addColorStop(0.75, 'rgba(255, 108, 152, 0.16)');
    sunHalo.addColorStop(1, 'rgba(255, 108, 152, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
    ctx.fill();

    const sunCore = ctx.createLinearGradient(sunX, sunY - 40, sunX, sunY + 40);
    sunCore.addColorStop(0, '#fff7be');
    sunCore.addColorStop(1, '#ff9d6c');
    ctx.fillStyle = sunCore;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 40, 0, Math.PI * 2);
    ctx.fill();

    // Soft pink-purple dusk clouds
    const cloudSpan = 1040;
    const offsetCloud = -(this.cameraX * 0.14) % cloudSpan;
    ctx.fillStyle = 'rgba(255, 168, 214, 0.22)';
    for (let rep = -1; rep <= 1; rep += 1) {
      const bx = offsetCloud + rep * cloudSpan;
      this._drawCloud(ctx, bx + 110, 95, 1.08);
      this._drawCloud(ctx, bx + 440, 72, 0.88);
      this._drawCloud(ctx, bx + 780, 114, 1.2);
    }

    // Opposite-shore Victoria Harbour skyscraper silhouettes
    const farSpan = 980;
    const farOffset = -(this.cameraX * 0.24) % farSpan;
    const skyline = [
      { x: 18, w: 66, h: 120 },
      { x: 96, w: 54, h: 168, spire: true },
      { x: 164, w: 88, h: 108 },
      { x: 266, w: 72, h: 192, spire: true },
      { x: 352, w: 94, h: 135 },
      { x: 460, w: 60, h: 158 },
      { x: 534, w: 82, h: 118 },
      { x: 630, w: 74, h: 180, spire: true },
      { x: 720, w: 104, h: 128 },
      { x: 840, w: 68, h: 150 },
      { x: 920, w: 48, h: 112 }
    ];
    const horizonY = 296;

    for (let rep = -1; rep <= 2; rep += 1) {
      const ox = farOffset + rep * farSpan;
      for (const b of skyline) {
        const bx = ox + b.x;
        const by = horizonY - b.h;
        ctx.fillStyle = '#33184c';
        ctx.fillRect(bx, by, b.w, b.h + 4);
        if (b.spire) {
          ctx.fillRect(bx + b.w * 0.46, by - 22, 4, 22);
        }
        // Dusk skyline rim glow
        ctx.fillStyle = 'rgba(255, 168, 138, 0.35)';
        ctx.fillRect(bx, by, b.w, 2.5);
        // Warm evening office windows
        ctx.fillStyle = 'rgba(255, 222, 146, 0.28)';
        for (let wy = by + 12; wy < horizonY - 12; wy += 16) {
          for (let wx = bx + 10; wx < bx + b.w - 12; wx += 14) {
            if (((wx + wy) % 3) !== 0) {
              ctx.fillRect(wx, wy, 5, 7);
            }
          }
        }
      }
    }

    // Victoria Harbour twilight water surface & golden sunset ripples
    const seaGrad = ctx.createLinearGradient(0, horizonY, 0, LOGICAL_H);
    seaGrad.addColorStop(0, '#5a2d6e');
    seaGrad.addColorStop(0.35, '#3b2b68');
    seaGrad.addColorStop(1, '#1d1b4a');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, horizonY, LOGICAL_W, LOGICAL_H - horizonY);

    // Sun reflection column on sea
    const reflGrad = ctx.createLinearGradient(0, horizonY, 0, LOGICAL_H);
    reflGrad.addColorStop(0, 'rgba(255, 224, 130, 0.45)');
    reflGrad.addColorStop(1, 'rgba(255, 130, 168, 0.05)');
    ctx.fillStyle = reflGrad;
    ctx.beginPath();
    ctx.moveTo(sunX - 36, horizonY);
    ctx.lineTo(sunX + 36, horizonY);
    ctx.lineTo(sunX + 95, LOGICAL_H);
    ctx.lineTo(sunX - 95, LOGICAL_H);
    ctx.closePath();
    ctx.fill();

    // Animated golden sunset wave ripples
    const waveSpan = 160;
    const waveOff = -(this.cameraX * 0.36) % waveSpan;
    for (let row = 0; row < 5; row += 1) {
      const wy = horizonY + 12 + row * 24;
      const wobble = Math.sin(this.time * 2.4 + row * 1.1) * 8;
      ctx.strokeStyle = row < 2 ? 'rgba(255, 224, 145, 0.45)' : 'rgba(255, 160, 204, 0.28)';
      ctx.lineWidth = row < 2 ? 2.2 : 1.6;
      for (let x = waveOff - waveSpan; x < LOGICAL_W + waveSpan; x += 68) {
        const rx = x + wobble + row * 19;
        ctx.beginPath();
        ctx.moveTo(rx, wy);
        ctx.lineTo(rx + 28 - row * 2, wy);
        ctx.stroke();
      }
    }
  }

  _drawMidnightNeonParallax(ctx) {
    // Glowing crescent moon in upper sky
    const moonX = 650 - (this.cameraX * 0.04) % 180;
    const moonY = 78;
    const moonAura = ctx.createRadialGradient(moonX, moonY, 16, moonX, moonY, 82);
    moonAura.addColorStop(0, 'rgba(255, 234, 150, 0.42)');
    moonAura.addColorStop(0.5, 'rgba(185, 131, 255, 0.16)');
    moonAura.addColorStop(1, 'rgba(185, 131, 255, 0)');
    ctx.fillStyle = moonAura;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 82, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff0a8';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#120a2c';
    ctx.beginPath();
    ctx.arc(moonX + 11, moonY - 6, 24, 0, Math.PI * 2);
    ctx.fill();

    // Soft neon nebula wisps
    const cloudSpan = 1050;
    const offsetCloud = -(this.cameraX * 0.14) % cloudSpan;
    ctx.fillStyle = 'rgba(185, 110, 255, 0.13)';
    for (let rep = -1; rep <= 1; rep += 1) {
      const bx = offsetCloud + rep * cloudSpan;
      this._drawCloud(ctx, bx + 160, 108, 1.1);
      this._drawCloud(ctx, bx + 540, 82, 0.9);
      this._drawCloud(ctx, bx + 860, 118, 1.2);
    }

    // Far midnight city skyline silhouettes
    const farSpan = 960;
    const farOffset = -(this.cameraX * 0.26) % farSpan;
    const towers = [
      { x: 15, w: 86, h: 205 },
      { x: 112, w: 68, h: 255 },
      { x: 192, w: 108, h: 175 },
      { x: 315, w: 82, h: 278 },
      { x: 412, w: 116, h: 215 },
      { x: 545, w: 74, h: 245 },
      { x: 632, w: 102, h: 192 },
      { x: 750, w: 94, h: 268 },
      { x: 860, w: 80, h: 185 }
    ];

    for (let rep = -1; rep <= 2; rep += 1) {
      const ox = farOffset + rep * farSpan;
      for (const b of towers) {
        const bx = ox + b.x;
        const by = LOGICAL_H - b.h - 40;
        ctx.fillStyle = '#120b2c';
        ctx.fillRect(bx, by, b.w, b.h + 40);
        // Neon rooftop trim
        ctx.fillStyle = b.h > 240 ? 'rgba(255, 92, 214, 0.45)' : 'rgba(92, 225, 255, 0.35)';
        ctx.fillRect(bx, by, b.w, 3);
        // Midnight glowing windows
        ctx.fillStyle = 'rgba(139, 233, 253, 0.2)';
        for (let wy = by + 16; wy < LOGICAL_H - 68; wy += 20) {
          for (let wx = bx + 12; wx < bx + b.w - 16; wx += 18) {
            if (((wx + wy) % 4) !== 0) {
              ctx.fillRect(wx, wy, 6, 9);
            }
          }
        }
      }
    }

    // Midground midnight neon signs
    const midSpan = 860;
    const midOffset = -(this.cameraX * 0.44) % midSpan;
    const neonPanels = [
      { x: 70, y: 205, w: 78, h: 38, col: '#ff5cd6' },
      { x: 280, y: 175, w: 54, h: 72, col: '#5ce1ff' },
      { x: 495, y: 198, w: 90, h: 34, col: '#c77dff' },
      { x: 710, y: 170, w: 60, h: 64, col: '#ffe066' }
    ];
    for (let rep = -1; rep <= 2; rep += 1) {
      const ox = midOffset + rep * midSpan;
      for (const s of neonPanels) {
        const sx = ox + s.x;
        ctx.fillStyle = 'rgba(16, 10, 38, 0.78)';
        ctx.fillRect(sx, s.y, s.w, s.h);
        ctx.strokeStyle = s.col;
        ctx.lineWidth = 2;
        ctx.strokeRect(sx, s.y, s.w, s.h);
        ctx.fillStyle = s.col;
        ctx.globalAlpha = 0.42;
        ctx.fillRect(sx + 8, s.y + 10, s.w - 16, 4);
        ctx.fillRect(sx + 8, s.y + 20, (s.w - 16) * 0.6, 4);
        ctx.globalAlpha = 1;
      }
    }
  }

  _drawCwbNeonParallax(ctx) {
    // Soft pastel neon clouds
    const cloudSpan = 1100;
    const offsetCloud = -(this.cameraX * 0.16) % cloudSpan;
    ctx.fillStyle = 'rgba(255, 198, 232, 0.16)';
    for (let rep = -1; rep <= 1; rep += 1) {
      const bx = offsetCloud + rep * cloudSpan;
      this._drawCloud(ctx, bx + 120, 92, 1.0);
      this._drawCloud(ctx, bx + 480, 68, 0.82);
      this._drawCloud(ctx, bx + 840, 108, 1.15);
    }

    // Far skyline silhouettes
    const farSpan = 960;
    const farOffset = -(this.cameraX * 0.28) % farSpan;
    const farBuildings = [
      { x: 20, w: 90, h: 190 },
      { x: 120, w: 72, h: 240 },
      { x: 205, w: 110, h: 170 },
      { x: 330, w: 85, h: 265 },
      { x: 430, w: 120, h: 210 },
      { x: 565, w: 75, h: 230 },
      { x: 655, w: 105, h: 185 },
      { x: 775, w: 92, h: 255 },
      { x: 880, w: 70, h: 175 }
    ];

    for (let rep = -1; rep <= 2; rep += 1) {
      const ox = farOffset + rep * farSpan;
      for (const b of farBuildings) {
        const bx = ox + b.x;
        const by = LOGICAL_H - b.h - 45;
        ctx.fillStyle = '#231947';
        ctx.fillRect(bx, by, b.w, b.h + 45);
        // Subtle neon roof accent
        ctx.fillStyle = 'rgba(139, 233, 253, 0.3)';
        ctx.fillRect(bx, by, b.w, 3);
        // Tiny glowing windows
        ctx.fillStyle = 'rgba(255, 224, 150, 0.25)';
        for (let wy = by + 16; wy < LOGICAL_H - 70; wy += 22) {
          for (let wx = bx + 12; wx < bx + b.w - 16; wx += 18) {
            if (((wx + wy) % 3) !== 0) {
              ctx.fillRect(wx, wy, 7, 10);
            }
          }
        }
      }
    }

    // Midground CWB neon signs & Sogo-inspired glowing frames
    const midSpan = 880;
    const midOffset = -(this.cameraX * 0.48) % midSpan;
    const signs = [
      { x: 80, y: 215, w: 86, h: 36, col: '#ff7ad9' },
      { x: 290, y: 185, w: 56, h: 74, col: '#66e3ff' },
      { x: 510, y: 205, w: 94, h: 34, col: '#ffe066' },
      { x: 730, y: 178, w: 62, h: 66, col: '#ff94c8' }
    ];

    for (let rep = -1; rep <= 2; rep += 1) {
      const ox = midOffset + rep * midSpan;
      for (const s of signs) {
        const sx = ox + s.x;
        ctx.fillStyle = 'rgba(27, 20, 56, 0.72)';
        ctx.fillRect(sx, s.y, s.w, s.h);
        ctx.strokeStyle = s.col;
        ctx.lineWidth = 2;
        ctx.strokeRect(sx, s.y, s.w, s.h);
        ctx.fillStyle = s.col;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(sx + 8, s.y + 10, s.w - 16, 4);
        ctx.fillRect(sx + 8, s.y + 20, (s.w - 16) * 0.65, 4);
        ctx.globalAlpha = 1;
      }
    }
  }

  _drawCloud(ctx, x, y, scale) {
    ctx.beginPath();
    ctx.arc(x, y, 24 * scale, 0, Math.PI * 2);
    ctx.arc(x + 22 * scale, y - 8 * scale, 28 * scale, 0, Math.PI * 2);
    ctx.arc(x + 48 * scale, y, 22 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawKitchenParallax(ctx) {
    // Cozy pastel kitchen wall tiles & starry night windows
    const tileSize = 48;
    const tileOff = -(this.cameraX * 0.25) % tileSize;
    ctx.strokeStyle = 'rgba(255, 220, 238, 0.1)';
    ctx.lineWidth = 1;
    for (let x = tileOff - tileSize; x < LOGICAL_W + tileSize; x += tileSize) {
      ctx.beginPath();
      ctx.moveTo(x, 120);
      ctx.lineTo(x, LOGICAL_H);
      ctx.stroke();
    }
    for (let y = 120; y < LOGICAL_H; y += tileSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_W, y);
      ctx.stroke();
    }

    // Starry kitchen windows & silhouettes
    const span = 640;
    const off = -(this.cameraX * 0.32) % span;
    for (let rep = -1; rep <= 2; rep += 1) {
      const ox = off + rep * span;
      // Window frame
      const wx = ox + 110;
      const wy = 92;
      ctx.fillStyle = 'rgba(28, 19, 54, 0.72)';
      ctx.fillRect(wx, wy, 128, 108);
      ctx.strokeStyle = 'rgba(255, 214, 234, 0.55)';
      ctx.lineWidth = 4;
      ctx.strokeRect(wx, wy, 128, 108);
      ctx.beginPath();
      ctx.moveTo(wx + 64, wy);
      ctx.lineTo(wx + 64, wy + 108);
      ctx.moveTo(wx, wy + 54);
      ctx.lineTo(wx + 128, wy + 54);
      ctx.stroke();
      // Crescent moon inside window
      ctx.fillStyle = '#ffe999';
      ctx.beginPath();
      ctx.arc(wx + 32, wy + 28, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(28, 19, 54, 0.85)';
      ctx.beginPath();
      ctx.arc(wx + 37, wy + 25, 10, 0, Math.PI * 2);
      ctx.fill();

      // Distant kitchen shelf & kettle silhouette
      const kx = ox + 390;
      ctx.fillStyle = 'rgba(72, 39, 68, 0.65)';
      ctx.fillRect(kx, 185, 160, 12);
      // Cute pot & jar silhouettes
      ctx.fillStyle = 'rgba(255, 175, 212, 0.25)';
      ctx.fillRect(kx + 22, 152, 34, 33);
      ctx.fillRect(kx + 74, 160, 26, 25);
      ctx.beginPath();
      ctx.arc(kx + 128, 172, 15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fairy string lights along top
    const lightSpan = 320;
    const lightOff = -(this.cameraX * 0.42) % lightSpan;
    for (let rep = -1; rep <= 3; rep += 1) {
      const lx = lightOff + rep * lightSpan;
      ctx.strokeStyle = 'rgba(255, 215, 235, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, 20);
      ctx.quadraticCurveTo(lx + 160, 58, lx + 320, 20);
      ctx.stroke();
      for (let i = 1; i <= 5; i += 1) {
        const t = i / 6;
        const bx = lx + t * 320;
        const by = 20 + 4 * t * (1 - t) * 38;
        const glow = 0.55 + 0.45 * Math.sin(this.time * 3 + i);
        ctx.fillStyle = i % 2 === 0 ? `rgba(255, 224, 102, ${glow})` : `rgba(255, 148, 214, ${glow})`;
        ctx.beginPath();
        ctx.arc(bx, by + 3, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawPlatforms(ctx) {
    const theme = this.level.theme;
    const isKitchen = theme === 'wfh_kitchen';
    const isMidnight = theme === 'midnight_neon';
    const isHarbour = theme === 'harbour_sunset';
    for (const p of this.platforms) {
      if (p.x + p.w < this.cameraX - 40 || p.x > this.cameraX + LOGICAL_W + 40) continue;

      if (p.kind === 'ground') {
        const bodyGrad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        if (isKitchen) {
          bodyGrad.addColorStop(0, '#5a385f');
          bodyGrad.addColorStop(1, '#361f3d');
        } else if (isMidnight) {
          bodyGrad.addColorStop(0, '#26184f');
          bodyGrad.addColorStop(1, '#100926');
        } else if (isHarbour) {
          bodyGrad.addColorStop(0, '#7d443c');
          bodyGrad.addColorStop(1, '#3e1e2c');
        } else {
          bodyGrad.addColorStop(0, '#362963');
          bodyGrad.addColorStop(1, '#1d163c');
        }
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Top glossy trim / boardwalk planks
        ctx.fillStyle = isKitchen ? '#ffd8e8' : isMidnight ? '#ff5cd6' : isHarbour ? '#ffb870' : '#ff85dd';
        ctx.fillRect(p.x, p.y, p.w, 6);
        ctx.fillStyle = isKitchen ? '#ff9ac6' : isMidnight ? '#5ce1ff' : isHarbour ? '#ff7c9c' : '#66e3ff';
        ctx.fillRect(p.x, p.y + 6, p.w, 3);

        if (isHarbour) {
          // Wooden boardwalk vertical plank lines
          ctx.fillStyle = 'rgba(42, 16, 24, 0.35)';
          for (let dx = p.x + 24; dx < p.x + p.w - 8; dx += 28) {
            ctx.fillRect(dx, p.y + 9, 2, p.h - 9);
          }
        } else {
          // Subtle pattern dots
          ctx.fillStyle = isMidnight ? 'rgba(139, 233, 253, 0.1)' : 'rgba(255, 255, 255, 0.08)';
          for (let dx = p.x + 18; dx < p.x + p.w - 14; dx += 36) {
            ctx.fillRect(dx, p.y + 20, 14, 6);
          }
        }
      } else if (p.kind === 'moving') {
        // Hovering neon tray / tram / harbour ferry platform
        ctx.fillStyle = isKitchen ? '#8e4d7a' : isMidnight ? '#2f2061' : isHarbour ? '#1e6b5e' : '#40347a';
        this._roundRect(ctx, p.x, p.y, p.w, p.h, 8);
        ctx.fill();
        ctx.strokeStyle = isMidnight ? '#5ce1ff' : isHarbour ? '#ffe08a' : '#66e3ff';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Thruster / ferry wake glow underneath
        const pulse = 0.5 + 0.4 * Math.sin(this.time * 8);
        ctx.fillStyle = isHarbour
          ? `rgba(255, 224, 130, ${pulse.toFixed(2)})`
          : `rgba(102, 227, 255, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(p.x + 22, p.y + p.h + 4, 10, 3.5, 0, 0, Math.PI * 2);
        ctx.ellipse(p.x + p.w - 22, p.y + p.h + 4, 10, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Floating platform / sunset pier deck
        ctx.fillStyle = isKitchen ? '#7c4870' : isMidnight ? '#312063' : isHarbour ? '#6f3a4e' : '#433177';
        this._roundRect(ctx, p.x, p.y, p.w, p.h, 8);
        ctx.fill();
        ctx.strokeStyle = isKitchen ? '#ffd4a3' : isMidnight ? '#c77dff' : isHarbour ? '#ffba7a' : '#ff94e0';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(p.x + 10, p.y + 3, p.w - 20, 3);
      }
    }
  }

  _drawGoal(ctx) {
    const g = this.level.goal;
    if (!g) return;
    if (g.x < this.cameraX - 100 || g.x > this.cameraX + LOGICAL_W + 100) return;

    const locked = Boolean(this.boss && !this.boss.defeated);
    const pulse = 1 + 0.08 * Math.sin(this.time * 4);
    ctx.save();
    ctx.translate(g.x, g.y);

    if (locked) {
      ctx.globalAlpha = 0.45;
    }

    // Outer dreamy portal halo
    const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 48 * pulse);
    aura.addColorStop(0, locked ? 'rgba(180, 140, 255, 0.55)' : 'rgba(255, 232, 122, 0.85)');
    aura.addColorStop(0.5, locked ? 'rgba(102, 227, 255, 0.25)' : 'rgba(255, 128, 213, 0.35)');
    aura.addColorStop(1, 'rgba(255, 128, 213, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 48 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting ring
    ctx.strokeStyle = locked ? 'rgba(199, 125, 255, 0.65)' : 'rgba(125, 249, 255, 0.75)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 14, this.time * (locked ? 0.6 : 1.4), 0, Math.PI * 2);
    ctx.stroke();

    // Rotating Warp Star
    ctx.save();
    ctx.rotate(this.time * (locked ? 0.6 : 1.8));
    this._drawStarShape(
      ctx,
      0,
      0,
      5,
      24 * pulse,
      11 * pulse,
      locked ? '#b9a3d6' : '#ffe066',
      locked ? '#7c65a6' : '#ff85c8'
    );
    ctx.restore();

    if (locked) {
      ctx.globalAlpha = 0.85;
      // Translucent seal dome around locked Warp Star
      ctx.fillStyle = 'rgba(170, 110, 255, 0.2)';
      ctx.strokeStyle = 'rgba(255, 122, 217, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Seal lock badge
      ctx.fillStyle = '#241442';
      ctx.strokeStyle = '#ff85dd';
      ctx.lineWidth = 1.8;
      this._roundRect(ctx, -9, -4, 18, 14, 3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -5, 5.5, Math.PI, 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawCollectibles(ctx) {
    for (const c of this.collectibles) {
      if (c.collected) continue;
      if (c.x < this.cameraX - 40 || c.x > this.cameraX + LOGICAL_W + 40) continue;

      const cy = c.y + Math.sin(c.bobPhase) * 4;
      ctx.save();
      ctx.translate(c.x, cy);

      if (c.type === 'coin') {
        const spin = Math.cos(this.time * 4 + c.bobPhase);
        const rx = Math.max(4, Math.abs(spin) * 13);
        ctx.fillStyle = 'rgba(255, 224, 102, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffd54f';
        ctx.strokeStyle = '#ff9800';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (rx > 7) {
          this._drawStarShape(ctx, 0, 0, 5, 6 * (rx / 13), 2.8 * (rx / 13), '#fff8d6');
        }
      } else if (c.type === 'water') {
        ctx.fillStyle = 'rgba(102, 227, 255, 0.26)';
        ctx.beginPath();
        ctx.arc(0, 2, 17, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#5cd6ff';
        ctx.strokeStyle = '#e0fbff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.bezierCurveTo(13, 0, 12, 13, 0, 13);
        ctx.bezierCurveTo(-12, 13, -13, 0, 0, -14);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-3.5, 2, 2.2, 4.2, -0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.type === 'broccoli') {
        ctx.fillStyle = 'rgba(76, 232, 141, 0.24)';
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();

        // Stem
        ctx.fillStyle = '#7be495';
        this._roundRect(ctx, -4, 1, 8, 12, 3);
        ctx.fill();
        // Florets
        ctx.fillStyle = '#24b467';
        ctx.beginPath();
        ctx.arc(-6, -2, 7.5, 0, Math.PI * 2);
        ctx.arc(6, -2, 7.5, 0, Math.PI * 2);
        ctx.arc(0, -7, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4be38e';
        ctx.beginPath();
        ctx.arc(-2, -8, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.type === 'salmon') {
        ctx.fillStyle = 'rgba(255, 154, 118, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, 19, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(-0.22);
        ctx.fillStyle = '#ff7f5c';
        ctx.strokeStyle = '#ffd5c2';
        ctx.lineWidth = 2;
        this._roundRect(ctx, -14, -9, 28, 18, 8);
        ctx.fill();
        ctx.stroke();

        // White marbling stripes
        ctx.strokeStyle = 'rgba(255, 245, 240, 0.85)';
        ctx.lineWidth = 2;
        for (let sx = -7; sx <= 7; sx += 7) {
          ctx.beginPath();
          ctx.moveTo(sx, -6);
          ctx.lineTo(sx + 2, 6);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  _drawEnemies(ctx) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.x < this.cameraX - 60 || e.x > this.cameraX + LOGICAL_W + 60) continue;

      const hop = e.beingInhaled
        ? 0
        : e.type === 'chicken'
          ? Math.abs(Math.sin(e.animPhase * 1.4)) * 9
          : e.type === 'boba'
            ? Math.abs(Math.sin(e.animPhase)) * 5
            : Math.abs(Math.sin(e.animPhase * 0.7)) * 2;

      ctx.save();
      ctx.translate(e.x, e.y - hop);
      if (e.hitFlash > 0) {
        ctx.globalAlpha = 0.6;
      }

      if (e.type === 'boba') {
        // Straw
        ctx.strokeStyle = '#ff7ad9';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(3, -12);
        ctx.lineTo(8, -26);
        ctx.stroke();

        // Cup body
        ctx.fillStyle = 'rgba(246, 214, 179, 0.92)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-13, -12);
        ctx.lineTo(13, -12);
        ctx.lineTo(10, 16);
        ctx.lineTo(-10, 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Lid
        ctx.fillStyle = '#ff9fd6';
        this._roundRect(ctx, -15, -16, 30, 6, 3);
        ctx.fill();

        // Dark tapioca pearls
        ctx.fillStyle = '#2d1c2b';
        for (const [px, py] of [[-5, 11], [0, 12], [5, 11], [-3, 7], [4, 7]]) {
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Eyes
        this._drawEnemyFace(ctx, e.dir * 2, -2);
      } else if (e.type === 'chicken') {
        // Bone handle
        ctx.fillStyle = '#fff5e4';
        this._roundRect(ctx, e.dir * -16, 2, 12, 6, 3);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(e.dir * -16, 2, 4, 0, Math.PI * 2);
        ctx.arc(e.dir * -16, 8, 4, 0, Math.PI * 2);
        ctx.fill();

        // Crispy drumstick body
        ctx.fillStyle = '#e89331';
        ctx.strokeStyle = '#ffd178';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(e.dir * 2, 0, 15, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crunchy spots
        ctx.fillStyle = '#c46a14';
        ctx.beginPath();
        ctx.arc(-4, -5, 2.5, 0, Math.PI * 2);
        ctx.arc(6, 5, 2.5, 0, Math.PI * 2);
        ctx.fill();

        this._drawEnemyFace(ctx, e.dir * 4, -2);
      } else {
        // High-sodium ramen monster
        // Animated steam wisps
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 2;
        for (const sx of [-7, 0, 7]) {
          const sway = Math.sin(this.time * 5 + sx) * 2.5;
          ctx.beginPath();
          ctx.moveTo(sx, -14);
          ctx.quadraticCurveTo(sx + sway, -21, sx - sway, -27);
          ctx.stroke();
        }

        // Noodles dome
        ctx.fillStyle = '#ffe082';
        ctx.beginPath();
        ctx.ellipse(0, -5, 15, 9, 0, Math.PI, 0);
        ctx.fill();

        // Pink narutomaki
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(7, -8, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff6b9d';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(7, -8, 2.5, 0, Math.PI * 1.5);
        ctx.stroke();

        // Red ramen bowl
        ctx.fillStyle = '#e53955';
        ctx.strokeStyle = '#ffd1dc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-16, -4);
        ctx.lineTo(16, -4);
        ctx.quadraticCurveTo(14, 16, 0, 16);
        ctx.quadraticCurveTo(-14, 16, -16, -4);
        ctx.fill();
        ctx.stroke();

        this._drawEnemyFace(ctx, e.dir * 2, 4);
      }

      ctx.restore();
    }
  }

  _drawEnemyFace(ctx, ox, oy) {
    ctx.fillStyle = '#1f122b';
    ctx.beginPath();
    ctx.arc(ox - 4, oy, 2.2, 0, Math.PI * 2);
    ctx.arc(ox + 4, oy, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Cute determined eyebrows
    ctx.strokeStyle = '#1f122b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ox - 7, oy - 4);
    ctx.lineTo(ox - 2, oy - 2.5);
    ctx.moveTo(ox + 7, oy - 4);
    ctx.lineTo(ox + 2, oy - 2.5);
    ctx.stroke();
  }

  _drawBoss(ctx) {
    const b = this.boss;
    if (!b || b.defeated) return;
    if (b.x < this.cameraX - 120 || b.x > this.cameraX + LOGICAL_W + 120) return;

    const bob = b.onGround ? Math.sin(b.animPhase * 1.4) * 3 : 0;
    const ripplePhase = (this.time * 1.6) % 1;

    ctx.save();
    ctx.translate(b.x, b.y + bob);

    // Menacing shockwave ripples under Boss
    if (b.onGround) {
      ctx.strokeStyle = `rgba(255, 92, 214, ${(1 - ripplePhase) * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 44 - bob, 32 + ripplePhase * 34, 8 + ripplePhase * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer neon aura
    const auraR = 60 + Math.sin(this.time * 5) * 4;
    const aura = ctx.createRadialGradient(0, 0, 14, 0, 0, auraR);
    aura.addColorStop(0, 'rgba(255, 92, 214, 0.42)');
    aura.addColorStop(0.6, 'rgba(139, 92, 246, 0.2)');
    aura.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Blink during invulnerability frames
    if (b.invulnTimer > 0 && Math.floor(b.invulnTimer * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    // Giant striped boba straw
    ctx.strokeStyle = '#ff5cd6';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(10, -28);
    ctx.lineTo(22, -62);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(13, -38);
    ctx.lineTo(18, -50);
    ctx.stroke();

    // Giant cup body
    const cupGrad = ctx.createLinearGradient(0, -30, 0, 44);
    cupGrad.addColorStop(0, '#ffe1b5');
    cupGrad.addColorStop(0.55, '#e8a87c');
    cupGrad.addColorStop(1, '#a95c7a');
    ctx.fillStyle = cupGrad;
    ctx.strokeStyle = '#ff85dd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-32, -30);
    ctx.lineTo(32, -30);
    ctx.lineTo(24, 44);
    ctx.lineTo(-24, 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Neon cream cap & lid
    ctx.fillStyle = '#ff7ad9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    this._roundRect(ctx, -36, -38, 72, 12, 6);
    ctx.fill();
    ctx.stroke();

    // Golden Boss Crown perched on lid
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#ff9800';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-20, -38);
    ctx.lineTo(-22, -58);
    ctx.lineTo(-9, -47);
    ctx.lineTo(0, -64);
    ctx.lineTo(9, -47);
    ctx.lineTo(22, -58);
    ctx.lineTo(20, -38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crown center jewel
    ctx.fillStyle = '#ff4d94';
    ctx.beginPath();
    ctx.arc(0, -46, 4, 0, Math.PI * 2);
    ctx.fill();

    // Giant tapioca pearls inside bottom of cup
    ctx.fillStyle = '#211026';
    for (const [px, py] of [[-14, 34], [-4, 36], [6, 35], [15, 33], [-9, 25], [2, 26], [12, 24]]) {
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 190, 235, 0.35)';
      ctx.beginPath();
      ctx.arc(px - 1.5, py - 1.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#211026';
    }

    // Angry Boss eyes & menacing grin
    const fx = b.dir * 5;
    for (const ex of [fx - 10, fx + 10]) {
      ctx.fillStyle = '#1d0d2b';
      ctx.beginPath();
      ctx.ellipse(ex, -6, 4.8, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff4d8d';
      ctx.beginPath();
      ctx.arc(ex + b.dir * 1, -6, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Angry slanted brows
    ctx.strokeStyle = '#1d0d2b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(fx - 17, -16);
    ctx.lineTo(fx - 4, -10);
    ctx.moveTo(fx + 17, -16);
    ctx.lineTo(fx + 4, -10);
    ctx.stroke();

    // Zigzag mouth
    ctx.strokeStyle = '#2b0f30';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(fx - 10, 6);
    ctx.lineTo(fx - 4, 10);
    ctx.lineTo(fx, 6);
    ctx.lineTo(fx + 4, 10);
    ctx.lineTo(fx + 10, 6);
    ctx.stroke();

    // Overhead Boss HP bar
    ctx.globalAlpha = 1;
    const barW = 72;
    const barH = 8;
    const barY = -78;
    ctx.fillStyle = 'rgba(18, 10, 38, 0.85)';
    this._roundRect(ctx, -barW / 2, barY, barW, barH, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 133, 221, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const hpRatio = Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));
    if (hpRatio > 0) {
      ctx.fillStyle = hpRatio > 0.5 ? '#ff5cd6' : '#ffe066';
      this._roundRect(ctx, -barW / 2 + 1.5, barY + 1.5, (barW - 3) * hpRatio, barH - 3, 3);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawInhaleVortex(ctx) {
    const k = this.kirby;
    if (!k.inhaling) return;
    ctx.save();
    ctx.translate(k.x + k.facing * 20, k.y);
    ctx.scale(k.facing, 1);

    for (let i = 0; i < 3; i += 1) {
      const phase = ((this.time * 3.5 + i * 0.33) % 1);
      const dist = (1 - phase) * 125;
      const spread = (1 - phase) * 32 + 6;
      ctx.strokeStyle = `rgba(139, 233, 253, ${(phase * 0.65).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(dist, -spread);
      ctx.quadraticCurveTo(dist * 0.45, -spread * 0.25, 4, 0);
      ctx.moveTo(dist, spread);
      ctx.quadraticCurveTo(dist * 0.45, spread * 0.25, 4, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawKirby(ctx) {
    const k = this.kirby;
    // Blink during invulnerability
    if (k.invulnTimer > 0 && Math.floor(k.invulnTimer * 16) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      this._drawKirbyBody(ctx, k);
      ctx.restore();
      return;
    }
    this._drawKirbyBody(ctx, k);
  }

  _drawKirbyBody(ctx, k) {
    ctx.save();
    ctx.translate(k.x, k.y);

    // Speed boost starlight aura
    if (k.boostTimer > 0) {
      const auraR = 26 + Math.sin(this.time * 12) * 3;
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, auraR);
      g.addColorStop(0, 'rgba(255, 224, 102, 0.45)');
      g.addColorStop(1, 'rgba(255, 122, 217, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mouthful golden-pink glow
    if (k.mouthful) {
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 23 + Math.sin(this.time * 10) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    const puffScale = k.floating ? 1.18 : k.mouthful ? 1.12 : 1.0;
    const bounceY = k.onGround && Math.abs(k.vx) > 25 ? -Math.abs(Math.sin(k.walkPhase)) * 3 : 0;
    ctx.translate(0, bounceY);
    ctx.scale(k.squishX * puffScale, k.squishY * puffScale);

    // Feet
    const footSwing = k.onGround && Math.abs(k.vx) > 25 ? Math.sin(k.walkPhase) * 6 : 0;
    ctx.fillStyle = '#e83878';
    ctx.beginPath();
    ctx.ellipse(-7 + footSwing, 15, 7, 4.5, -0.15, 0, Math.PI * 2);
    ctx.ellipse(7 - footSwing, 15, 7, 4.5, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Little arms
    const armFlap = k.floating ? Math.sin(this.time * 20) * 6 - 4 : 0;
    ctx.fillStyle = '#ff96c8';
    ctx.beginPath();
    ctx.ellipse(-16, 1 + armFlap, 6, 4.5, -0.4, 0, Math.PI * 2);
    ctx.ellipse(16, 1 + armFlap, 6, 4.5, 0.4, 0, Math.PI * 2);
    ctx.fill();

    // Round pink body
    const bodyGrad = ctx.createRadialGradient(-5, -6, 3, 0, 0, 20);
    bodyGrad.addColorStop(0, '#ffd4e9');
    bodyGrad.addColorStop(0.6, '#ff99cc');
    bodyGrad.addColorStop(1, '#ff6fb5');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#ff5ca8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, KIRBY_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Face oriented by facing direction
    const fx = k.facing * 4;
    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 77, 141, 0.6)';
    ctx.beginPath();
    ctx.ellipse(fx - 7.5, 3, 3.6, 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(fx + 7.5, 3, 3.6, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shiny Kirby eyes
    for (const ex of [fx - 4.2, fx + 4.2]) {
      ctx.fillStyle = '#1f1638';
      ctx.beginPath();
      ctx.ellipse(ex, -3, 2.2, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 0.4, -5.2, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#53b8ff';
      ctx.beginPath();
      ctx.arc(ex, -0.6, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mouth
    if (k.inhaling) {
      ctx.fillStyle = '#731845';
      ctx.beginPath();
      ctx.ellipse(fx + k.facing * 2, 5, 5.5, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff70a6';
      ctx.beginPath();
      ctx.arc(fx + k.facing * 2, 8.2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (k.mouthful) {
      ctx.strokeStyle = '#731845';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(fx - 3, 6);
      ctx.quadraticCurveTo(fx, 4, fx + 3, 6);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#b82560';
      ctx.beginPath();
      ctx.arc(fx, 4.2, 2.4, 0, Math.PI);
      ctx.fill();
    }

    // Copy Ability headwear / weapon or equipped Skin hat
    if (k.ability) {
      this._drawKirbyAbilityVisuals(ctx, k);
    } else {
      this._drawKirbySkinHat(ctx, k.facing);
    }

    // Glowing Bubble Shield orb around Kirby when Bubble Shield is active
    if (k.ability === 'bubble' && k.abilityShield > 0) {
      const shieldR = 25 + Math.sin(this.time * 6) * 1.4;
      const shGrad = ctx.createRadialGradient(-6, -6, 6, 0, 0, shieldR);
      shGrad.addColorStop(0, 'rgba(139, 233, 253, 0.06)');
      shGrad.addColorStop(0.75, 'rgba(102, 240, 255, 0.22)');
      shGrad.addColorStop(1, 'rgba(255, 133, 221, 0.48)');
      ctx.fillStyle = shGrad;
      ctx.strokeStyle = 'rgba(142, 249, 255, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, shieldR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Specular highlight arc on bubble shield
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-6, -6, shieldR * 0.56, Math.PI * 1.05, Math.PI * 1.5);
      ctx.stroke();
    }

    // Fireball Dash blazing aura surround
    if (k.fireDashTimer > 0) {
      const auraR = 29 + Math.sin(this.time * 28) * 3;
      const fGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, auraR);
      fGrad.addColorStop(0, 'rgba(255, 240, 120, 0.55)');
      fGrad.addColorStop(0.55, 'rgba(255, 110, 48, 0.48)');
      fGrad.addColorStop(1, 'rgba(255, 70, 20, 0)');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawKirbyAbilityVisuals(ctx, k) {
    const facing = k.facing || 1;
    if (k.ability === 'bubble') {
      // Glowing cyan-pink bubble gem crown
      ctx.fillStyle = '#66e3ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -19, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff94e0';
      ctx.beginPath();
      ctx.arc(-8, -16, 4.2, 0, Math.PI * 2);
      ctx.arc(8, -16, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(-2, -21, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (k.ability === 'fire') {
      // Blazing Fire Crown
      const flicker = Math.sin(this.time * 18) * 2.5;
      ctx.fillStyle = '#ff9f1c';
      this._roundRect(ctx, -14, -16, 28, 5, 2);
      ctx.fill();
      ctx.fillStyle = '#ff4d29';
      ctx.beginPath();
      ctx.moveTo(-12, -14);
      ctx.lineTo(-9, -28 + flicker * 0.4);
      ctx.lineTo(-3, -19);
      ctx.lineTo(0, -33 - flicker * 0.6);
      ctx.lineTo(4, -19);
      ctx.lineTo(10, -27 + flicker * 0.5);
      ctx.lineTo(12, -14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.moveTo(-5, -14);
      ctx.lineTo(0, -25 - flicker * 0.4);
      ctx.lineTo(5, -14);
      ctx.closePath();
      ctx.fill();
    } else if (k.ability === 'sword') {
      // Classic Emerald Sword Cap + Gold Trim
      ctx.fillStyle = '#26b872';
      ctx.beginPath();
      ctx.moveTo(-14, -12);
      ctx.quadraticCurveTo(0, -29, -facing * 22, -20);
      ctx.lineTo(13, -12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      this._roundRect(ctx, -14, -14, 28, 4, 2);
      ctx.fill();

      // Held glowing sword
      ctx.save();
      ctx.translate(facing * 14, 2);
      const swingAngle = k.swordSlashTimer > 0 ? facing * 1.15 : facing * -0.45;
      ctx.rotate(swingAngle);
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(-3, -2, 6, 4);
      ctx.fillStyle = '#b6ffdf';
      ctx.strokeStyle = '#28e08e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-2, -2);
      ctx.lineTo(0, -22);
      ctx.lineTo(2, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Wide luminous crescent slash arc during attack
      if (k.swordSlashTimer > 0) {
        const prog = k.swordSlashTimer / 0.22;
        ctx.save();
        ctx.globalAlpha = Math.min(1, prog * 1.2);
        ctx.strokeStyle = '#5effb8';
        ctx.lineWidth = 6;
        ctx.beginPath();
        if (facing >= 0) {
          ctx.arc(10, 0, 36, -Math.PI * 0.42, Math.PI * 0.42);
        } else {
          ctx.arc(-10, 0, 36, Math.PI * 0.58, Math.PI * 1.42);
        }
        ctx.stroke();
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (facing >= 0) {
          ctx.arc(12, 0, 32, -Math.PI * 0.36, Math.PI * 0.36);
        } else {
          ctx.arc(-12, 0, 32, Math.PI * 0.64, Math.PI * 1.36);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  _drawKirbySkinHat(ctx, facing) {
    const skin = this.skinId || 'classic';
    if (skin === 'cook') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffd1e8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-5, -21, 7, 0, Math.PI * 2);
      ctx.arc(5, -21, 7, 0, Math.PI * 2);
      ctx.arc(0, -24, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-9, -20, 18, 7);
      ctx.fillStyle = '#ff6fb5';
      ctx.fillRect(-9, -15, 18, 3);
    } else if (skin === 'ninja') {
      // Headband + trailing ribbon
      ctx.fillStyle = '#2d2554';
      this._roundRect(ctx, -16, -15, 32, 6, 2);
      ctx.fill();
      ctx.fillStyle = '#d7e3fc';
      ctx.fillRect(facing * 4 - 4, -14, 8, 4);
      ctx.strokeStyle = '#ff5c9e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-facing * 14, -12);
      ctx.quadraticCurveTo(-facing * 24, -15 + Math.sin(this.time * 10) * 3, -facing * 29, -8);
      ctx.stroke();
    } else if (skin === 'parasol') {
      // Cute mini umbrella perched above
      ctx.strokeStyle = '#ffd580';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, -27);
      ctx.stroke();
      ctx.fillStyle = '#ff5e8e';
      ctx.beginPath();
      ctx.arc(0, -26, 15, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -26, 7, Math.PI, 0);
      ctx.fill();
    } else if (skin === 'sword') {
      // Emerald cap with gold trim
      ctx.fillStyle = '#26b872';
      ctx.beginPath();
      ctx.moveTo(-14, -12);
      ctx.quadraticCurveTo(0, -28, -facing * 20, -20);
      ctx.lineTo(13, -12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      this._roundRect(ctx, -14, -14, 28, 4, 2);
      ctx.fill();
    } else if (skin === 'jet') {
      // Pastel cyan visor
      ctx.fillStyle = '#66e3ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      this._roundRect(ctx, -12, -16, 24, 7, 3);
      ctx.fill();
      ctx.stroke();
    } else if (skin === 'painter') {
      ctx.fillStyle = '#e04f88';
      ctx.beginPath();
      ctx.ellipse(-2, -18, 13, 6, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd1e8';
      ctx.fillRect(-2, -25, 3, 4);
    } else if (skin === 'stone') {
      ctx.fillStyle = '#9aa5b8';
      ctx.beginPath();
      ctx.moveTo(-13, -13);
      ctx.lineTo(-8, -22);
      ctx.lineTo(0, -17);
      ctx.lineTo(8, -22);
      ctx.lineTo(13, -13);
      ctx.closePath();
      ctx.fill();
    } else if (skin === 'wheel') {
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath();
      ctx.arc(0, -7, 16, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(-3, -23, 6, 9);
    } else if (skin === 'party_dance') {
      ctx.fillStyle = '#ff7ad9';
      ctx.beginPath();
      ctx.moveTo(-9, -14);
      ctx.lineTo(0, -30);
      ctx.lineTo(9, -14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(0, -31, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawProjectiles(ctx) {
    for (const pr of this.projectiles) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      if (pr.kind === 'star') {
        ctx.rotate(pr.rot);
        ctx.fillStyle = 'rgba(255, 224, 102, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();
        this._drawStarShape(ctx, 0, 0, 5, 15, 7, '#ffe066', '#ff85c8');
      } else if (pr.kind === 'bubble') {
        const bGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, pr.radius);
        bGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        bGrad.addColorStop(0.55, 'rgba(102, 240, 255, 0.65)');
        bGrad.addColorStop(1, 'rgba(255, 133, 221, 0.85)');
        ctx.fillStyle = bGrad;
        ctx.strokeStyle = '#9cf6ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(-4, -4, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'sword_wave') {
        const dir = pr.dir || (pr.vx >= 0 ? 1 : -1);
        ctx.scale(dir, 1);
        ctx.globalAlpha = Math.max(0.25, Math.min(1, pr.life / 0.4));
        ctx.fillStyle = '#5effb8';
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(-6, 0, 24, -Math.PI * 0.44, Math.PI * 0.44);
        ctx.quadraticCurveTo(4, 0, -6 + Math.cos(-Math.PI * 0.44) * 24, Math.sin(-Math.PI * 0.44) * 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.globalAlpha = Math.max(0.2, pr.life / 0.42);
        ctx.fillStyle = '#e6faff';
        ctx.strokeStyle = '#8be9fd';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawParticles(ctx) {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      if (p.shape === 'star') {
        this._drawStarShape(ctx, 0, 0, 4, p.size * 1.4, p.size * 0.6, p.color);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawFloatingTexts(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      const isHighlight = ft.text.includes('COMBO') || ft.text.includes('BOSS');
      ctx.globalAlpha = alpha;
      ctx.font = isHighlight
        ? '900 17px system-ui, -apple-system, sans-serif'
        : '800 14px system-ui, -apple-system, sans-serif';
      ctx.shadowColor = ft.color || '#ffe066';
      ctx.shadowBlur = isHighlight ? 10 : 5;
      ctx.lineWidth = isHighlight ? 4 : 3;
      ctx.strokeStyle = 'rgba(18, 10, 36, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  _drawStarShape(ctx, cx, cy, spikes, outerR, innerR, fill, stroke = null) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i += 1) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  _roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}
