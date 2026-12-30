/* Dragon Run — Main Game Engine */
(function () {
  'use strict';

  // Polyfill roundRect for older browsers
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rr = Math.min(typeof r === 'number' ? r : 4, w / 2, h / 2);
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
      return this;
    };
  }

  const AW = window.Art.W;
  const AH = window.Art.H;
  const GY = window.Art.GROUND_Y;
  const DRAGON_X = 105;
  const GRAVITY = 2650;
  const JUMP_V = -880;
  const DOUBLE_JUMP_V = -800;
  const MUSHROOM_V = -1190;
  const BURN_TIME = 0.20;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pad5(n) { return String(Math.max(0, Math.floor(n))).padStart(5, '0'); }
  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  const OBSTACLE_INFO = {
    barricade: { burnable: true, score: 40, label: 'ROASTED!' },
    imp: { burnable: true, score: 50, label: 'CRISPY IMP!' },
    wyvern: { burnable: true, score: 70, label: 'BURNT WINGS!' },
    crystal: { burnable: true, score: 80, label: 'SHATTER!' },
    knight: { burnable: false },
    boulder: { burnable: false },
    mushroom: { burnable: false },
    geyser: { burnable: false },
    meteor: { burnable: false },
    stormcloud: { burnable: false }
  };

  class DragonGame {
    get state() { return this._state; }
    set state(value) {
      this._state = value;
      document.getElementById('stageCard').dataset.state = value;
      document.getElementById('pauseKey').lastChild.textContent = value === 'paused' ? 'Resume' : 'Pause';
    }

    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sound = new window.SoundEngine();

      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.resizeCanvas();
      window.addEventListener('resize', () => this.resizeCanvas());

      // Storage
      this.best = 0;
      try { this.best = parseInt(localStorage.getItem('dragonrun_best') || '0', 10) || 0; } catch (e) {}
      document.getElementById('menuBest').textContent = pad5(this.best);

      // State
      this.state = 'menu'; // menu, playing, paused, dying, gameover
      this.time = 0;       // global visual clock
      this.worldX = 0;
      this.menuTime = 0;
      this.poster = document.getElementById('poster');
      this.guide = document.getElementById('guideSection');

      this.input = {
        jumpHeld: false,
        duckKey: false,
        duckTouch: false,
        fireKey: false,
        fireTouch: false,
        fireMouse: false
      };

      this.particles = [];
      this.texts = [];
      this.drumsticks = [];
      this.rings = [];
      this.shake = 0;
      this.redFlash = 0;
      this.lightningFlash = 0;
      this.goldFlash = 0;
      this.timeScale = 1;
      this.deathTimer = 0;
      this.gameOverLockUntil = 0;
      this.mutedAll = false;

      this.resetRunState();
      this.bindUI();
      this.bindInputs();
      this.renderGuideIcons();
      this.syncSoundButtons();

      this.lastFrame = performance.now();
      requestAnimationFrame((t) => this.loop(t));
    }

    resizeCanvas() {
      this.compact = this.canvas.parentElement.clientWidth < 560;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = AW * this.dpr;
      this.canvas.height = AH * this.dpr;
    }

    resetRunState() {
      this.speed = 430;
      this.distanceMeters = 0;
      this.bonusScore = 0;
      this.score = 0;
      this.nextMilestone = 250;
      this.beatBestThisRun = false;
      this.hearts = 3;
      this.maxHearts = 3;
      this.fireMeter = 100;
      this.fireRegenDelay = 0;
      this.fireExhausted = false;
      this.burnCount = 0;
      this.combo = 0;
      this.multiplier = 1;
      this.maxMultiplier = 1;
      this.comboTimer = 0;
      this.heartCooldown = 14;
      this.featherCooldown = 28;
      this.spawnTimer = 0.55;
      this.obstacles = [];
      this.pickups = [];
      this.particles = [];
      this.texts = [];
      this.drumsticks = [];
      this.rings = [];
      this.shake = 0;
      this.redFlash = 0;
      this.lightningFlash = 0;
      this.goldFlash = 0;
      this.timeScale = 1;
      this.deathTimer = 0;
      this.banner = null;
      this.hinted = {};

      this.lastBiomeIdx = 0;
      this.biomeInfo = window.Art.getBiomeInfo(0);

      this.dragon = {
        x: DRAGON_X, y: GY, vy: 0,
        onGround: true, jumps: 0,
        ducking: false, diving: false,
        invuln: 0, golden: 0,
        wingPhase: 0, mouthOpen: 0, firing: false,
        dead: false, deadRot: 0, deadVy: 0,
        jumpCutApplied: false, runDustTimer: 0
      };
    }

    /* ---------------- UI & INPUT ---------------- */
    bindUI() {
      const $ = (id) => document.getElementById(id);

      $('btnStart').addEventListener('click', () => { this.sound.init(); this.startGame(true); });
      $('btnRestart').addEventListener('click', () => { this.sound.init(); this.startGame(true); });
      $('btnRestartPause').addEventListener('click', () => { this.sound.init(); this.startGame(true); });
      $('btnResume').addEventListener('click', () => this.resumeGame());
      $('btnMenu').addEventListener('click', () => this.goToMenu());

      $('pauseMenu').onclick = () => this.goToMenu();
      $('pauseKey').onclick = () => $('btnPause').click();
      const entries = [
        ['barricade','Spike barricade','Jump over the stakes or burn the wood.'],
        ['imp','Fire imp','Burn it or jump over its highest hop.'],
        ['wyvern','Wyvern','Duck under low flyers or burn them.'],
        ['crystal','Rune crystal','Stay grounded or shatter it for 80 points.'],
        ['knight','Shield knight','Jump. The shield blocks your fire.'],
        ['boulder','Magma boulder','Jump early. This rock rolls faster than you run.'],
        ['geyser','Geyser','Sparks warn of a blast. Double jump to clear it.'],
        ['meteor','Meteor','Watch the target, then jump over the lava.'],
        ['stormcloud','Storm cloud','Stay on the ground to avoid lightning.'],
        ['mushroom','Bounce shroom','Step on it to launch, then flap for extra height.']
      ];
      $('entries').innerHTML = entries.map(([type,title,tip]) =>
        '<article><canvas class="guide-icon" width="120" height="96" data-type="'+type+'"></canvas><div><strong>'+title+'</strong><p>'+tip+'</p></div></article>'
      ).join('');
      $('btnGuideToggle').onclick = () => {
        if (this.state === 'playing') this.pauseGame();
        this.guide.showModal();
        this.guide.scrollTop = 0;
      };
      this.guide.onclick = e => {
        const r=this.guide.getBoundingClientRect();
        if(e.target === this.guide && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) this.guide.close();
      };

      $('btnPause').addEventListener('click', () => {
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
      });

      $('btnSound').addEventListener('click', () => {
        this.sound.init();
        this.mutedAll = false;
        this.sound.setSoundEnabled(!this.sound.soundEnabled);
        this.syncSoundButtons();
      });

      $('btnMusic').addEventListener('click', () => {
        this.sound.init();
        this.mutedAll = false;
        this.sound.setMusicEnabled(!this.sound.musicEnabled);
        if (this.sound.musicEnabled && this.state === 'playing') this.sound.startMusic();
        this.syncSoundButtons();
      });

      $('btnFullscreen').addEventListener('click', () => {
        const card = $('stageCard');
        if (!document.fullscreenElement) {
          if (card.requestFullscreen) card.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      });

      // Touch / mouse hold buttons
      this.bindHoldButton('ctrlJump', {
        down: () => { if (this.state === 'playing') this.doJump(); else this.handlePrimaryAction(true); },
        up: () => { this.jumpReleased(); }
      });
      this.bindHoldButton('ctrlFire', {
        down: () => { this.input.fireTouch = true; },
        up: () => { this.input.fireTouch = false; }
      });
      this.bindHoldButton('ctrlDuck', {
        down: () => { this.input.duckTouch = true; },
        up: () => { this.input.duckTouch = false; }
      });
    }

    bindHoldButton(id, handlers) {
      const el = document.getElementById(id);
      const activePointers = new Set();
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.sound.init();
        if (this.state === 'paused') this.resumeGame();
        if (this.state === 'menu' && id !== 'ctrlJump') this.startGame(false);
        activePointers.add(e.pointerId);
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
        el.classList.add('pressed');
        if (activePointers.size === 1) handlers.down();
      });
      const release = (e) => {
        if (!activePointers.has(e.pointerId)) return;
        activePointers.delete(e.pointerId);
        if (activePointers.size === 0) {
          el.classList.remove('pressed');
          handlers.up();
        }
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
    }

    bindInputs() {
      const jumpCodes = ['Space', 'ArrowUp', 'KeyW'];
      const duckCodes = ['ArrowDown', 'KeyS'];
      const fireCodes = ['KeyX', 'KeyF', 'KeyJ', 'KeyK', 'ShiftLeft', 'ShiftRight'];

      window.addEventListener('keydown', (e) => {
        if (this.guide.open || (e.code === 'Enter' && e.target.closest?.('button'))) return;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
        }
        if (e.repeat) return;
        this.sound.init();

        if (jumpCodes.includes(e.code)) {
          this.input.jumpHeld = true;
          this.handlePrimaryAction();
          return;
        }
        if (duckCodes.includes(e.code)) {
          this.input.duckKey = true;
          return;
        }
        if (fireCodes.includes(e.code)) {
          this.input.fireKey = true;
          return;
        }
        if (e.code === 'KeyP' || e.code === 'Escape') {
          if (this.state === 'playing') this.pauseGame();
          else if (this.state === 'paused') this.resumeGame();
        } else if (e.code === 'KeyR') {
          if (this.state === 'playing' || this.state === 'paused' || this.state === 'gameover') {
            this.startGame(true);
          }
        } else if (e.code === 'Enter') {
          if (this.state === 'menu' || this.state === 'gameover' || this.state === 'paused') {
            this.handlePrimaryAction(true);
          }
        } else if (e.code === 'KeyM') {
          this.toggleMuteAll();
        }
      });

      window.addEventListener('keyup', (e) => {
        const jumpCodes = ['Space', 'ArrowUp', 'KeyW'];
        const duckCodes = ['ArrowDown', 'KeyS'];
        const fireCodes = ['KeyX', 'KeyF', 'KeyJ', 'KeyK', 'ShiftLeft', 'ShiftRight'];
        if (jumpCodes.includes(e.code)) {
          this.input.jumpHeld = false;
          this.jumpReleased();
        }
        if (duckCodes.includes(e.code)) this.input.duckKey = false;
        if (fireCodes.includes(e.code)) this.input.fireKey = false;
      });

      // Canvas mouse controls: left click jump, right click hold fire
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      this.canvas.addEventListener('pointerdown', (e) => {
        this.canvas.setPointerCapture(e.pointerId);
        this.sound.init();
        if (e.button === 2) {
          this.input.fireMouse = true;
        } else if (e.button === 0) {
          this.input.jumpHeld = true;
          this.handlePrimaryAction();
        }
      });
      window.addEventListener('pointerup', (e) => {
        if (e.button === 2) this.input.fireMouse = false;
        if (e.button === 0 && this.input.jumpHeld && e.target === this.canvas) {
          this.input.jumpHeld = false;
          this.jumpReleased();
        }
      });
      window.addEventListener('blur', () => {
        this.input.fireKey = false;
        this.input.fireTouch = false;
        this.input.fireMouse = false;
        this.input.duckKey = false;
        this.input.duckTouch = false;
        this.input.jumpHeld = false;
        if (this.state === 'playing') this.pauseGame();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.state === 'playing') this.pauseGame();
      });
    }

    toggleMuteAll() {
      this.sound.init();
      this.mutedAll = !this.mutedAll;
      this.sound.setSoundEnabled(!this.mutedAll);
      this.sound.setMusicEnabled(!this.mutedAll);
      if (this.sound.musicEnabled && this.state === 'playing') this.sound.startMusic();
      this.syncSoundButtons();
    }

    syncSoundButtons() {
      document.getElementById('btnSound').classList.toggle('active', this.sound.soundEnabled);
      document.getElementById('btnMusic').classList.toggle('active', this.sound.musicEnabled);
      document.getElementById('btnSound').setAttribute('aria-pressed', this.sound.soundEnabled);
      document.getElementById('btnMusic').setAttribute('aria-pressed', this.sound.musicEnabled);
    }

    handlePrimaryAction(isStartKey) {
      if (this.state === 'menu') {
        this.startGame(true);
      } else if (this.state === 'gameover') {
        if (performance.now() > this.gameOverLockUntil) this.startGame(true);
      } else if (this.state === 'paused' && isStartKey) {
        this.resumeGame();
      } else if (this.state === 'playing') {
        this.doJump();
      }
    }

    startGame(withJump) {
      this.resetRunState();
      this.state = 'playing';
      document.getElementById('startOverlay').classList.add('hidden');
      document.getElementById('pauseOverlay').classList.add('hidden');
      document.getElementById('gameoverOverlay').classList.add('hidden');
      this.sound.init();
      if (this.sound.musicEnabled) {
        this.sound.setTempo(112);
        this.sound.startMusic();
      }
      this.showBanner('Hold jump for height', '', '#fff', 2.4);
      if (withJump) this.doJump();
    }

    pauseGame() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.dragon.firing = false;
      this.sound.setFire(false);
      this.sound.stopMusic();
      document.getElementById('pauseOverlay').classList.remove('hidden');
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      document.getElementById('pauseOverlay').classList.add('hidden');
      if (this.sound.musicEnabled) this.sound.startMusic();
      this.lastFrame = performance.now();
    }

    goToMenu() {
      this.state = 'menu';
      this.dragon.firing = false;
      this.sound.setFire(false);
      this.sound.stopMusic();
      document.getElementById('gameoverOverlay').classList.add('hidden');
      document.getElementById('pauseOverlay').classList.add('hidden');
      document.getElementById('startOverlay').classList.remove('hidden');
      document.getElementById('menuBest').textContent = pad5(this.best);
      this.menuTime = 0;
    }

    /* ---------------- DRAGON ACTIONS ---------------- */
    doJump() {
      const d = this.dragon;
      if (this.state !== 'playing' || d.dead) return;
      d.ducking = false;
      d.diving = false;
      d.jumpCutApplied = false;

      if (d.onGround || d.jumps === 0) {
        d.vy = JUMP_V;
        d.onGround = false;
        d.jumps = 1;
        this.sound.jump(false);
        this.spawnDust(d.x + 34, GY, 10);
      } else if (d.jumps === 1) {
        d.vy = DOUBLE_JUMP_V;
        d.jumps = 2;
        d.wingPhase = 0;
        this.sound.jump(true);
        this.spawnRing(d.x + 34, d.y - 20, '#ffd166', 42);
        this.spawnBurst(d.x + 30, d.y - 20, 14, ['#ffd166', '#ff9f1c', '#fff3b0'], 180);
      }
    }

    jumpReleased() {
      const d = this.dragon;
      if (this.state !== 'playing') return;
      if (!d.onGround && d.vy < -340 && !d.jumpCutApplied) {
        d.vy *= 0.56;
        d.jumpCutApplied = true;
      }
    }

    getDragonHitbox(d) {
      if (d.ducking && d.onGround) {
        return { x: d.x + 14, y: d.y - 36, w: 54, h: 34 };
      }
      return { x: d.x + 18, y: d.y - 52, w: 42, h: 50 };
    }

    getMouth() {
      const d = this.dragon;
      const my = (d.ducking && d.onGround) ? d.y - 20 : d.y - 38;
      return { x: d.x + 82, y: my };
    }

    /* ---------------- OBSTACLE HITBOXES ---------------- */
    getObstacleHitboxes(o) {
      switch (o.type) {
        case 'barricade':
          return [{ x: o.x + 6, y: o.y + 12, w: o.w - 12, h: o.h - 12 }];
        case 'imp': {
          const oy = o.y + (o.hopOffset || 0);
          return [{ x: o.x + 6, y: oy + 6, w: o.w - 12, h: o.h - 6 }];
        }
        case 'wyvern':
          return [{ x: o.x + 4, y: o.y + 4, w: o.w - 12, h: 26 }];
        case 'crystal':
          return [{ x: o.x + 7, y: o.y + 6, w: o.w - 14, h: o.h - 12 }];
        case 'knight':
          return [{ x: o.x + 2, y: o.y + 4, w: o.w - 8, h: o.h - 4 }];
        case 'boulder':
          return [{ x: o.x + 8, y: o.y + 8, w: o.w - 16, h: o.h - 16 }];
        case 'geyser':
          if (o.phase === 'erupt') {
            return [{ x: o.x + 10, y: GY - 158, w: o.w - 20, h: 158 }];
          }
          return [];
        case 'meteor':
          if (o.meteorState === 'pool') {
            return [{ x: o.px + 8, y: GY - 9, w: o.pw - 16, h: 11 }];
          }
          return [];
        case 'stormcloud': {
          const boxes = [{ x: o.x + 12, y: o.y + 12, w: o.w - 24, h: 34 }];
          if (o.phase === 'strike') {
            const cx = o.x + o.w / 2;
            boxes.push({ x: cx - 12, y: o.y + o.h - 6, w: 24, h: (GY - 68) - (o.y + o.h - 6) });
          }
          return boxes;
        }
        case 'mushroom':
        default:
          return [];
      }
    }

    isInFlameCone(box, mouth) {
      const maxRange = 272;
      const dxLeft = box.x - mouth.x;
      const dxRight = box.x + box.w - mouth.x;
      if (dxRight < -4 || dxLeft > maxRange) return false;
      const farDist = clamp(dxRight, 0, maxRange);
      const halfH = 20 + farDist * 0.36;
      return box.y < mouth.y + halfH && box.y + box.h > mouth.y - halfH;
    }

    /* ---------------- SPAWNING ---------------- */
    spawnObstacle(type, xOverride, extra) {
      const x = xOverride !== undefined ? xOverride : AW + rand(60, 150);
      let o = { type, x, w: 44, h: 50, y: GY - 50, burnProgress: 0, destroyed: false, minGap: 999, counted: false };

      switch (type) {
        case 'barricade':
          o.w = 44; o.h = 50; o.y = GY - o.h;
          break;
        case 'imp':
          o.w = 36; o.h = 38; o.y = GY - o.h;
          o.hopPhase = rand(0, 6);
          o.hopOffset = 0;
          break;
        case 'wyvern': {
          const alt = extra?.alt || ['low','low','mid','high'][Math.floor(Math.random()*4)];
          o.w = 58; o.h = 32;
          o.y = alt === 'low' ? GY - 78 : (alt === 'high' ? GY - 188 : GY - 114);
          o.alt = alt;
          o.wingPhase = rand(0, 6);
          o.bobOffset = 0;
          break;
        }
        case 'crystal':
          o.w = 42; o.h = 54; o.y = GY - 130;
          break;
        case 'knight':
          o.w = 44; o.h = 72; o.y = GY - o.h;
          o.shieldFlash = 0;
          o.hintShown = false;
          break;
        case 'boulder':
          o.w = 50; o.h = 50; o.y = GY - o.h;
          o.rot = 0;
          break;
        case 'mushroom':
          o.w = 46; o.h = 38; o.y = GY - o.h;
          o.squash = 0;
          o.bounceCooldown = 0;
          break;
        case 'geyser':
          o.w = 46; o.h = 12; o.y = GY - 10;
          o.phase = 'idle';
          o.phaseTimer = rand(0.5, 1.4);
          break;
        case 'meteor':
          o.targetX = x + 50;
          o.meteorState = 'warning';
          o.fallProgress = 0;
          o.fallDur = Math.min(1.15, Math.max(0.62, 850 / this.speed - 0.25));
          o.pw = 100;
          o.px = o.targetX - o.pw / 2;
          o.poolLife = 4.5;
          o.mx = o.targetX + 180;
          o.my = -90;
          if (x < AW - 20) this.sound.meteorWhistle();
          break;
        case 'stormcloud':
          o.w = 86; o.h = 56; o.y = GY - 162;
          o.phase = (extra && extra.phase) || 'calm';
          o.phaseTimer = rand(1.2, 2.2);
          break;
      }

      if (extra) Object.assign(o, extra);
      this.obstacles.push(o);
      this.maybeShowObstacleHint(type);
      return o;
    }

    spawnEmberArc(centerX, peakHeight, count) {
      const span = 210;
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        const x = centerX - span / 2 + t * span;
        const parab = 1 - Math.pow((t - 0.5) * 2, 2);
        const y = GY - 38 - parab * peakHeight;
        this.pickups.push({ type: 'ember', x, y, phase: i * 0.5, collected: false });
      }
    }

    runSpawner(dt) {
      // Timed powerups cooldowns
      this.heartCooldown -= dt;
      this.featherCooldown -= dt;

      this.spawnTimer -= dt;
      if (this.spawnTimer > 0) return;

      const m = this.distanceMeters;
      const sp = this.speed;

      // Build weighted pool of unlocked obstacle types
      const pool = [['barricade', 26]];
      if (m >= 80) pool.push(['imp', 18]);
      if (m >= 200) pool.push(['wyvern', 22]);
      if (m >= 350) pool.push(['crystal', 18]);
      if (m >= 560) pool.push(['mushroom', 10]);
      if (m >= 700) pool.push(['knight', 18]);
      if (m >= 950) pool.push(['boulder', 16]);
      if (m >= 1250) pool.push(['geyser', 16]);
      if (m >= 1600) pool.push(['meteor', 13]);
      if (m >= 2000) pool.push(['stormcloud', 15]);

      let total = pool.reduce((s, p) => s + p[1], 0);
      let pick = Math.random() * total;
      let chosen = 'barricade';
      for (const [t, w] of pool) {
        pick -= w;
        if (pick <= 0) { chosen = t; break; }
      }

      const baseX = AW + rand(70, 140);
      let clusterWidth = 60;

      // Special patterns
      const patternRoll = Math.random();
      if (m >= 300 && patternRoll < 0.2 && chosen !== 'meteor' && chosen !== 'stormcloud' && chosen !== 'geyser') {
        if (chosen === 'barricade' || chosen === 'knight') {
          // Pair of ground obstacles -> double jump or burn
          this.spawnObstacle('barricade', baseX);
          this.spawnObstacle('barricade', baseX + 64);
          clusterWidth = 110;
        } else if (chosen === 'wyvern') {
          const alt = Math.random() < 0.5 ? 'low' : 'mid';
          const n = m > 1200 ? 3 : 2;
          for (let i = 0; i < n; i++) {
            this.spawnObstacle('wyvern', baseX + i * 100, { alt });
          }
          clusterWidth = (n - 1) * 100 + 60;
        } else {
          const o = this.spawnObstacle(chosen, baseX);
          clusterWidth = o.w;
        }
      } else {
        const o = this.spawnObstacle(chosen, baseX);
        clusterWidth = o.w;

        // Ember arcs over jumpable ground obstacles
        if (['barricade', 'knight', 'boulder', 'imp'].includes(chosen) && Math.random() < 0.42) {
          this.spawnEmberArc(baseX + 22, 105, 5);
        }
        // High trail of embers over bouncy mushroom
        if (chosen === 'mushroom') {
          this.spawnEmberArc(baseX + 23, 215, 6);
        }
        // Sky crystals above barricades sometimes (tempting fire combo)
        if (chosen === 'barricade' && m > 500 && Math.random() < 0.25) {
          this.spawnObstacle('crystal', baseX + 190);
          clusterWidth = 240;
        }
        // Bonus storm cloud companion pair
        if (chosen === 'stormcloud' && Math.random() < 0.35) {
          this.spawnObstacle('stormcloud', baseX + 250, { phase: 'calm' });
          clusterWidth = 336;
        }
      }

      // Heart & Phoenix Feather special pickups (not right on top of hazards)
      const lastX = baseX + clusterWidth;
      if (this.hearts < this.maxHearts && this.heartCooldown <= 0 && Math.random() < 0.35) {
        this.pickups.push({ type: 'heart', x: lastX + 210, y: GY - 55, phase: 0, collected: false });
        this.heartCooldown = 24;
      } else if (this.featherCooldown <= 0 && m > 200 && Math.random() < 0.25) {
        this.pickups.push({ type: 'feather', x: lastX + 220, y: GY - 130, phase: 0, collected: false });
        this.featherCooldown = 42;
      }

      // Minimum safe horizontal gap scales with speed (always clearable!)
      const minGap = Math.max(275, sp * 0.78) + Math.random() * sp * 0.5;
      this.spawnTimer = (clusterWidth + minGap) / sp;
    }

    maybeShowObstacleHint(type) {
      if (this.hinted[type]) return;
      this.hinted[type] = true;
      // Don't override intro banner in the first 1.2s
      if (this.distanceMeters < 5 && this.banner && this.banner.timer > 2.5) return;

      const hints = {
        imp:'Jump or burn the imp', wyvern:'Duck under low wyverns', crystal:'Burn crystals for 80 points',
        mushroom:'Step on the mushroom to bounce', knight:'Jump over the shield', boulder:'Jump early over boulders',
        geyser:'Double jump over the eruption', meteor:'Jump over the lava', stormcloud:'Stay low under lightning'
      };
      if(hints[type]) this.showBanner(hints[type], '', '#fff0bc', 2);
    }

    /* ---------------- COMBO, SCORE, DAMAGE ---------------- */
    addCombo(n) {
      this.combo += n;
      this.comboTimer = 3.6;
      this.multiplier = Math.min(5, 1 + Math.floor(this.combo / 10));
      if (this.multiplier > this.maxMultiplier) this.maxMultiplier = this.multiplier;
    }

    addBonus(base, x, y, label, color) {
      const pts = base * this.multiplier;
      this.bonusScore += pts;
      if (x !== undefined) {
        this.addText(x, y, label || `+${pts}`, color || '#ffd166', 17);
      }
      return pts;
    }

    destroyObstacle(o, byTouch) {
      if (o.destroyed) return;
      o.destroyed = true;
      this.burnCount++;
      this.addCombo(2);

      const info = OBSTACLE_INFO[o.type] || { score: 60, label: 'SMASH!' };
      const pts = byTouch ? 100 : info.score;

      let cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      if (o.type === 'meteor' && o.meteorState === 'pool') {
        cx = o.px + o.pw / 2; cy = GY - 6;
      }
      if (o.type === 'stormcloud') cy = o.y + 20;

      const isCrystal = o.type === 'crystal';
      this.addBonus(pts, cx, cy - 14, (info.label || 'SMASH!') + ` +${pts * this.multiplier}`, isCrystal ? '#f0abfc' : '#ffae34');

      if (isCrystal) {
        this.sound.shatter();
        this.spawnBurst(cx, cy, 26, ['#f0abfc', '#c084fc', '#67e8f9', '#ffffff'], 290);
      } else {
        this.sound.burn();
        this.spawnBurst(cx, cy, 24, ['#ff3d00', '#ff9500', '#ffe066', '#5a4a52'], 260);
      }
      this.spawnRing(cx, cy, isCrystal ? '#e879f9' : '#ff8c00', 56);

      // Roast imps & wyverns into drumsticks!
      if (o.type === 'imp' || o.type === 'wyvern' || byTouch) {
        this.drumsticks.push({ x: cx, y: cy, vx: -70, vy: -330, rot: 0, vrot: 6, life: 2.2, bounced: false });
      }
    }

    hitPlayer(source) {
      const d = this.dragon;
      if (d.invuln > 0 || d.golden > 0 || d.dead || this.state !== 'playing') return;

      this.hearts--;
      this.combo = 0;
      this.multiplier = 1;
      this.comboTimer = 0;
      this.shake = 15;
      this.redFlash = 0.65;
      d.invuln = 1.85;
      this.spawnBurst(d.x + 40, d.y - 26, 26, ['#ff3b3b', '#ff9f1c', '#ffffff'], 280);
      this.sound.hit();

      if (this.hearts <= 0) {
        this.hearts = 0;
        this.lastTip = ({
          knight:'Jump over knights. Their shields block fire.',
          meteor:'Wait for the impact, then jump the pool.',
          wyvern:'Duck under low flyers or hold fire.',
          stormcloud:'Stay on the ground under lightning.',
          geyser:'Hold jump, then flap above the eruption.',
          boulder:'Jump early. Boulders roll faster than you run.',
          crystal:'Run under crystals or burn them for points.'
        })[source] || 'Start breathing fire while the obstacle is still ahead.';
        this.startDeath();
      } else {
        this.addText(d.x + 36, d.y - 70, '-1 ❤', '#ff4d6d', 22);
        if (d.onGround) {
          d.vy = -420;
          d.onGround = false;
          d.jumps = 1;
        }
      }
    }

    startDeath() {
      const d = this.dragon;
      d.dead = true;
      d.firing = false;
      d.vy = -640;
      d.deadRot = 0;
      this.state = 'dying';
      this.sound.setFire(false);
      this.deathTimer = 0;
      this.timeScale = 0.35;
      this.sound.gameOver();
      this.sound.stopMusic();
      this.shake = 20;
    }

    finishGameOver() {
      this.state = 'gameover';
      this.gameOverLockUntil = performance.now() + 650;
      const isRecord = this.score > this.best;
      if (isRecord) {
        this.best = this.score;
        try { localStorage.setItem('dragonrun_best', String(this.best)); } catch (e) {}
        this.sound.newRecord();
      }

      document.getElementById('menuBest').textContent = pad5(this.best);
      document.getElementById('gameoverQuip').textContent = this.lastTip || '';
      document.getElementById('finalScore').textContent = pad5(this.score);
      document.getElementById('finalBest').textContent = pad5(this.best);
      document.getElementById('newRecordBadge').classList.toggle('hidden', !isRecord);
      document.getElementById('statDist').textContent = `${Math.floor(this.distanceMeters)} m`;
      document.getElementById('statBurns').textContent = String(this.burnCount);
      document.getElementById('statCombo').textContent = `x${this.maxMultiplier}`;

      document.getElementById('gameoverOverlay').classList.remove('hidden');
    }

    showBanner(title, sub, color, duration) {
      this.banner = { title, sub, color, timer: duration, duration };
    }

    addText(x, y, text, color, size) {
      if (this.texts.length > 40) this.texts.shift();
      this.texts.push({ x, y, text, color: color || '#fff', size: size || 16, life: 1.15, maxLife: 1.15 });
    }

    /* ---------------- PARTICLES ---------------- */
    spawnBurst(x, y, count, colors, speed) {
      for (let i = 0; i < count; i++) {
        if (this.particles.length > 460) break;
        const a = Math.random() * Math.PI * 2;
        const s = rand(speed * 0.25, speed);
        const life = rand(0.35, 0.85);
        this.particles.push({
          x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
          life, maxLife: life, size: rand(2.5, 6.5),
          color: colors[Math.floor(Math.random() * colors.length)],
          grav: 520, type: 'circle'
        });
      }
    }

    spawnDust(x, y, count) {
      for (let i = 0; i < count; i++) {
        if (this.particles.length > 460) break;
        const life = rand(0.3, 0.6);
        this.particles.push({
          x: x + rand(-10, 10), y: y - rand(0, 5),
          vx: rand(-130, 40), vy: rand(-90, -20),
          life, maxLife: life, size: rand(4, 9),
          color: this.biomeInfo.idx === 0 ? '#ffad63' : this.biomeInfo.pal.groundTop,
          grav: -40, type: 'smoke'
        });
      }
    }

    spawnRing(x, y, color, radius) {
      this.rings.push({ x, y, r: 8, maxR: radius, life: 0.45, maxLife: 0.45, color });
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.vy += (p.grav || 0) * dt;
        p.vx *= (1 - 1.6 * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0) { this.rings.splice(i, 1); continue; }
        r.r += (r.maxR - r.r) * Math.min(1, dt * 14);
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.life -= dt;
        t.y -= 48 * dt;
        if (t.life <= 0) this.texts.splice(i, 1);
      }
      for (let i = this.drumsticks.length - 1; i >= 0; i--) {
        const s = this.drumsticks[i];
        s.life -= dt;
        s.vy += 1200 * dt;
        s.x += (s.vx - this.speed * 0.55) * dt;
        s.y += s.vy * dt;
        s.rot += s.vrot * dt;
        if (s.y > GY - 8) {
          s.y = GY - 8;
          s.vy = -Math.abs(s.vy) * 0.48;
          s.vrot *= 0.6;
          s.bounced = true;
        }
        if (s.life <= 0) this.drumsticks.splice(i, 1);
      }
    }

    /* ---------------- UPDATE ---------------- */
    loop(now) {
      // Always schedule next frame first so the loop can never permanently stop
      requestAnimationFrame((t) => this.loop(t));
      try {
        const rawDt = Math.min(0.04, Math.max(0, (now - this.lastFrame) / 1000));
        this.lastFrame = now;
        if(this.state !== 'paused' && this.state !== 'gameover') this.time += rawDt;

        if (this.state === 'menu') {
          this.updateMenu(rawDt);
        } else if (this.state === 'playing') {
          this.updatePlaying(rawDt);
        } else if (this.state === 'dying') {
          this.updateDying(rawDt);
        }

        if(this.state !== 'menu') this.render();
      } catch (err) {
        console.error('Frame error (recovered):', err);
      }
    }

    updateMenu(dt) {
      this.menuTime += dt;
      window.Scene.paint(this.poster,this.menuTime);
    }

    updatePlaying(rawDt) {
      const dt = rawDt;
      const d = this.dragon;
      const prevMeters = this.distanceMeters;

      // Speed ramps up smoothly with distance
      this.speed = Math.min(960, 430 + this.distanceMeters * 0.095);

      const scrollSpeed = this.speed;
      this.worldX += scrollSpeed * dt;
      this.distanceMeters += scrollSpeed * dt * 0.055;
      this.score = Math.floor(this.distanceMeters * 1.2) + this.bonusScore;

      // Music tempo adapts to speed
      this.sound.setTempo(108 + (this.speed - 430) * 0.05);

      // Biome info & entry banner
      this.biomeInfo = window.Art.getBiomeInfo(this.distanceMeters);
      if (this.biomeInfo.idx !== this.lastBiomeIdx) {
        this.lastBiomeIdx = this.biomeInfo.idx;
        const b = this.biomeInfo.biome;
        this.showBanner('New region', '', b.accent, 2);
        this.sound.biomeChange();
      }

      // Score milestones (Chrome dino double-ding homage)
      if (this.score >= this.nextMilestone) {
        this.sound.milestone();
        this.addText(AW - 75, 72, `★ ${this.nextMilestone}!`, '#ffe066', 22);
        this.spawnBurst(AW - 60, 36, 16, ['#ffe066', '#ffd166', '#ffffff'], 160);
        this.nextMilestone += 250;
      }

      // Live new high score celebration
      if (!this.beatBestThisRun && this.best > 0 && this.score > this.best) {
        this.beatBestThisRun = true;
        this.showBanner('New record', '', '#ffd700', 2.8);
        this.sound.powerup();
      }

      // Timers
      if (d.invuln > 0) d.invuln -= dt;
      if (d.golden > 0) {
        d.golden -= dt;
        if (Math.random() < 0.8) {
          this.particles.push({
            x: d.x + rand(0, 50), y: d.y - rand(4, 46),
            vx: -scrollSpeed * 0.7 + rand(-40, 40), vy: rand(-60, 30),
            life: 0.5, maxLife: 0.5, size: rand(3, 7),
            color: Math.random() < 0.5 ? '#ffd700' : '#fff3b0', grav: 0, type: 'circle'
          });
        }
      }

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 0;
          this.multiplier = 1;
          this.comboTimer = 0;
        }
      }

      if (this.banner) {
        this.banner.timer -= dt;
        if (this.banner.timer <= 0) this.banner = null;
      }

      // Duck / Dive input
      const wantDuck = this.input.duckKey || this.input.duckTouch;
      if (wantDuck) {
        if (d.onGround) {
          d.ducking = true;
        } else if (!d.diving) {
          d.diving = true;
          d.vy = Math.max(d.vy, 960);
          this.spawnBurst(d.x + 34, d.y - 30, 6, ['#ffffff', '#bae6fd'], 90);
        }
      } else {
        d.ducking = false;
        if (d.diving && !d.onGround && d.vy > 400) d.diving = false;
      }

      // Physics
      if (!d.onGround) {
        d.vy += GRAVITY * dt;
        d.y += d.vy * dt;
        // Wing flap animation phase advances fast when rising
        d.wingPhase += dt * (d.vy < 0 ? 34 : 18);
        if (d.diving && Math.random() < 0.5) {
          this.particles.push({
            x: d.x + rand(10, 50), y: d.y - rand(10, 40),
            vx: 40, vy: -120, life: 0.25, maxLife: 0.25, size: 2.5,
            color: 'rgba(255,255,255,0.7)', grav: 0, type: 'circle'
          });
        }
        if (d.y >= GY) {
          const hardLanding = d.diving || d.vy > 900;
          d.y = GY;
          d.vy = 0;
          d.onGround = true;
          d.jumps = 0;
          d.diving = false;
          if (wantDuck) d.ducking = true;
          if (hardLanding) {
            this.sound.diveLand();
            this.spawnDust(d.x + 34, GY, 16);
            this.spawnRing(d.x + 34, GY - 4, '#ffffff', 48);
            this.shake = Math.max(this.shake, 4);
          } else {
            this.spawnDust(d.x + 34, GY, 5);
          }
        }
        if (d.y < 111) {
          d.y = 111;
          if (d.vy < 0) d.vy = 0;
        }
      } else {
        d.runDustTimer -= dt;
        if (d.runDustTimer <= 0) {
          d.runDustTimer = 0.09;
          this.spawnDust(d.x + 14, GY, 1);
        }
      }

      // Fire breath control
      const wantFire = (this.input.fireKey || this.input.fireTouch || this.input.fireMouse);
      let firing = false;
      if (wantFire && !this.fireExhausted) {
        if (this.fireMeter > 0) {
          firing = true;
          this.fireMeter = Math.max(0, this.fireMeter - 44 * dt);
          this.fireRegenDelay = 0.28;
          if (this.fireMeter <= 0) this.fireExhausted = true;
        } else {
          this.fireExhausted = true;
        }
      } else {
        this.fireRegenDelay -= dt;
        if (this.fireRegenDelay <= 0) {
          this.fireMeter = Math.min(100, this.fireMeter + 24 * dt);
        }
        if (this.fireExhausted && this.fireMeter >= 22) this.fireExhausted = false;
      }
      d.firing = firing;
      this.sound.setFire(firing);
      d.mouthOpen += ((firing ? 1 : 0) - d.mouthOpen) * Math.min(1, dt * 18);

      // Flame cone effects & exhaust particles
      const mouth = this.getMouth();
      if (firing) {
        if (Math.random() < 0.85) {
          this.particles.push({
            x: mouth.x + rand(120, 250), y: mouth.y + rand(-38, 38),
            vx: rand(60, 180), vy: rand(-90, -20),
            life: rand(0.3, 0.65), maxLife: 0.65, size: rand(5, 12),
            color: Math.random() < 0.5 ? 'rgba(120,100,110,0.55)' : 'rgba(255,150,30,0.7)',
            grav: -120, type: 'smoke'
          });
        }
      }

      // Spawner
      this.runSpawner(dt);

      // Update obstacles
      this.updateObstacles(dt, scrollSpeed, mouth, firing);

      // Update pickups
      this.updatePickups(dt, scrollSpeed);

      // Update particles & effects
      this.updateParticles(dt);
      this.shake = Math.max(0, this.shake - dt * 42);
      this.redFlash = Math.max(0, this.redFlash - dt * 1.6);
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.5);
    }

    updateObstacles(dt, scrollSpeed, mouth, firing) {
      const d = this.dragon;
      const dBox = this.getDragonHitbox(d);
      let clangSparkTimer = 0;

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const o = this.obstacles[i];
        if (o.destroyed) { this.obstacles.splice(i, 1); continue; }

        // Horizontal movement
        let ownSpeed = 0;
        if (o.type === 'boulder') ownSpeed = 165;
        else if (o.type === 'imp') ownSpeed = 28;
        else if (o.type === 'wyvern') ownSpeed = 55;
        else if (o.type === 'stormcloud') ownSpeed = -scrollSpeed * 0.07; // drifts slightly slower

        o.x -= (scrollSpeed + ownSpeed) * dt;

        // Type-specific behavior
        if (o.type === 'imp') {
          o.hopPhase += dt * 8.5;
          o.hopOffset = -Math.max(0, Math.sin(o.hopPhase)) * 24;
        } else if (o.type === 'wyvern') {
          o.bobOffset = Math.sin(this.time * 5.5 + o.wingPhase) * 2.5;
        } else if (o.type === 'boulder') {
          o.rot += ((scrollSpeed + 165) * dt) / 24;
        } else if (o.type === 'mushroom') {
          if (o.squash > 0) o.squash = Math.max(0, o.squash - dt * 3.5);
          if (o.bounceCooldown > 0) o.bounceCooldown -= dt;
          // Friendly bounce check
          if (o.bounceCooldown <= 0 && !d.dead) {
            const capBox = { x: o.x - 2, y: GY - 42, w: o.w + 4, h: 42 };
            if (aabb(dBox, capBox) && d.vy > -150) {
              d.vy = MUSHROOM_V;
              d.onGround = false;
              d.jumps = 1; // bonus air flap!
              d.ducking = false;
              d.diving = false;
              o.squash = 1;
              o.bounceCooldown = 0.35;
              this.sound.bounce();
              this.addCombo(2);
              this.addBonus(30, o.x + 20, GY - 70, 'BOING! +30', '#86efac');
              this.spawnRing(o.x + 23, GY - 12, '#4ade80', 70);
              this.spawnBurst(o.x + 23, GY - 20, 14, ['#4ade80', '#ff4d6d', '#fff3d6'], 200);
            }
          }
        } else if (o.type === 'geyser') {
          o.phaseTimer -= dt;
          if (o.phaseTimer <= 0) {
            if (o.phase === 'idle') { o.phase = 'warn'; o.phaseTimer = 0.85; }
            else if (o.phase === 'warn') {
              o.phase = 'erupt'; o.phaseTimer = 1.05;
              if (o.x > -40 && o.x < AW + 60) this.sound.geyser();
            } else { o.phase = 'idle'; o.phaseTimer = 1.15; }
          }
          if (o.phase === 'erupt' && o.x > -20 && o.x < AW + 20 && Math.random() < 0.5) {
            this.particles.push({
              x: o.x + o.w / 2 + rand(-16, 16), y: GY - rand(80, 170),
              vx: rand(-50, 50) - scrollSpeed * 0.3, vy: rand(-160, -60),
              life: 0.4, maxLife: 0.4, size: rand(3, 6),
              color: Math.random() < 0.5 ? '#ffe066' : '#ff6b00', grav: 120, type: 'circle'
            });
          }
        } else if (o.type === 'meteor') {
          if (o.meteorState === 'warning') {
            o.fallProgress += dt / o.fallDur;
            const p = Math.min(1, o.fallProgress);
            o.mx = o.targetX + (1 - p) * 185;
            o.my = -100 + p * (GY + 90);
            if (o.fallProgress >= 1) {
              o.meteorState = 'pool';
              o.poolLife = 4.5;
              // Impact!
              if (o.px + o.pw > -40 && o.px < AW + 60) {
                this.sound.explosion();
                this.shake = Math.max(this.shake, 11);
                this.spawnBurst(o.targetX, GY - 8, 40, ['#ff3d00', '#ff9500', '#ffe066', '#4a3430'], 360);
                this.spawnRing(o.targetX, GY - 4, '#ff9500', 110);
              }
            }
          } else if (o.meteorState === 'pool') {
            o.px -= scrollSpeed * dt;
            o.poolLife -= dt;
          }
        } else if (o.type === 'stormcloud') {
          o.phaseTimer -= dt;
          if (o.phaseTimer <= 0) {
            if (o.phase === 'calm') {
              o.phase = 'charge'; o.phaseTimer = 0.95;
              if (o.x > 0 && o.x < AW) this.sound.zapWarn();
            } else if (o.phase === 'charge') {
              o.phase = 'strike'; o.phaseTimer = 0.32;
              if (o.x > -60 && o.x < AW + 40) {
                this.sound.thunder();
                this.lightningFlash = Math.max(this.lightningFlash, 0.2);
              }
            } else {
              o.phase = 'calm'; o.phaseTimer = 1.75;
            }
          }
        }

        // Remove offscreen obstacles
        const rightEdge = o.type === 'meteor' && o.meteorState === 'pool' ? o.px + o.pw : o.x + o.w + 30;
        if (rightEdge < -120) {
          this.obstacles.splice(i, 1);
          continue;
        }

        // Flame cone interaction
        const canBurn = OBSTACLE_INFO[o.type] && OBSTACLE_INFO[o.type].burnable;
        if (firing) {
          if (canBurn) {
            const burnBox = o.type === 'imp'
              ? { x: o.x, y: o.y + (o.hopOffset || 0), w: o.w, h: o.h }
              : { x: o.x, y: o.y, w: o.w, h: o.h };
            if (this.isInFlameCone(burnBox, mouth)) {
              o.burnProgress += dt;
              if (Math.random() < 0.45) {
                this.particles.push({
                  x: o.x + rand(0, o.w), y: o.y + rand(0, o.h * 0.6),
                  vx: rand(-20, 60), vy: rand(-140, -60),
                  life: 0.4, maxLife: 0.4, size: rand(3, 6),
                  color: Math.random() < 0.5 ? '#ff9500' : '#ffe066', grav: -100, type: 'circle'
                });
              }
              if (o.burnProgress >= BURN_TIME) {
                this.destroyObstacle(o, false);
                continue;
              }
            } else {
              o.burnProgress = Math.max(0, (o.burnProgress || 0) - dt * 1.5);
            }
          } else if (o.type === 'knight' || o.type === 'boulder') {
            const blockBox = o.type === 'knight'
              ? { x: o.x - 16, y: o.y, w: o.w + 16, h: o.h }
              : { x: o.x, y: o.y, w: o.w, h: o.h };
            if (this.isInFlameCone(blockBox, mouth)) {
              if (o.type === 'knight') {
                o.shieldFlash = 1;
                this.sound.clang();
                if (!o.hintShown) {
                  o.hintShown = true;
                  this.addText(o.x - 10, o.y - 14, 'SHIELD BLOCKS FIRE!', '#7dd3fc', 15);
                }
              }
              if (Math.random() < 0.5) {
                this.particles.push({
                  x: blockBox.x + 4, y: mouth.y + rand(-22, 22),
                  vx: rand(-260, -80), vy: rand(-180, 60),
                  life: 0.28, maxLife: 0.28, size: 3,
                  color: '#e0f2fe', grav: 500, type: 'circle'
                });
              }
            }
          }
        }
        if (o.shieldFlash) o.shieldFlash = Math.max(0, o.shieldFlash - dt * 6);

        // Compute active damage hitboxes once per obstacle
        const boxes = this.getObstacleHitboxes(o);

        // Collision with dragon
        if (!d.dead && d.invuln <= 0) {
          for (const b of boxes) {
            if (aabb(dBox, b)) {
              if (d.golden > 0) {
                // Phoenix rampage smashes straight through!
                if (o.type === 'meteor' || o.type === 'geyser' || o.type === 'stormcloud') {
                  // Smash & clear permanently (disable its hitboxes)
                  o.x = -9999;
                  if (o.type === 'meteor') { o.px = -9999; o.poolLife = 0; }
                  this.addBonus(100, dBox.x + 40, dBox.y - 20, 'PHOENIX SMASH! +100', '#fde047');
                  this.sound.burn();
                  this.spawnBurst(dBox.x + 50, dBox.y, 24, ['#ffd700', '#ff9500', '#ffffff'], 280);
                } else {
                  this.destroyObstacle(o, true);
                  this.sound.powerup();
                }
              } else {
                o.hitPlayerFlag = true;
                this.hitPlayer(o.type);
              }
              break;
            }
          }
        }

        // Near-miss tracking (only while vulnerable & alive)
        if (!d.dead && d.invuln <= 0 && d.golden <= 0 && !o.hitPlayerFlag) {
          for (const b of boxes) {
            const hOverlap = dBox.x < b.x + b.w && dBox.x + dBox.w > b.x;
            if (hOverlap) {
              const vGap = Math.max(b.y - (dBox.y + dBox.h), dBox.y - (b.y + b.h));
              if (vGap >= 0) o.minGap = Math.min(o.minGap, vGap);
            }
          }
        }

        // Award close-call bonus once obstacle passes behind dragon
        if (!o.counted && !o.destroyed) {
          const passedX = o.type === 'meteor' && o.meteorState === 'pool' ? o.px + o.pw : o.x + o.w;
          if (passedX < dBox.x) {
            o.counted = true;
            if (o.minGap < 24 && !o.hitPlayerFlag && !d.dead && d.golden <= 0 && o.type !== 'mushroom') {
              if (o.type !== 'meteor' || o.meteorState === 'pool') {
                this.addCombo(3);
                this.addBonus(25, dBox.x + 30, dBox.y - 50, 'CLOSE CALL! +25', '#67e8f9');
              }
            }
          }
        }
      }
    }

    updatePickups(dt, scrollSpeed) {
      const dBox = this.getDragonHitbox(this.dragon);
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const p = this.pickups[i];
        p.x -= scrollSpeed * dt;
        if (p.x < -30 || p.collected) { this.pickups.splice(i, 1); continue; }

        const box = { x: p.x - 13, y: p.y - 13, w: 26, h: 26 };
        // Generous pickup magnet radius
        const magnet = { x: box.x - 10, y: box.y - 10, w: box.w + 20, h: box.h + 20 };
        if (aabb(dBox, magnet)) {
          p.collected = true;
          this.pickups.splice(i, 1);

          if (p.type === 'ember') {
            this.fireMeter = Math.min(100, this.fireMeter + 15);
            if (this.fireMeter >= 22) this.fireExhausted = false;
            this.addCombo(1);
            this.addBonus(15, p.x, p.y - 14, `+${15 * this.multiplier}`, '#ffe066');
            this.sound.pickup(this.combo);
            this.spawnBurst(p.x, p.y, 7, ['#ffe066', '#ff9500'], 130);
          } else if (p.type === 'heart') {
            this.hearts = Math.min(this.maxHearts, this.hearts + 1);
            this.sound.heal();
            this.addText(p.x, p.y - 20, '+1 HEART! ❤', '#fb7185', 20);
            this.spawnBurst(p.x, p.y, 18, ['#fb7185', '#fda4af', '#ffffff'], 190);
          } else if (p.type === 'feather') {
            this.dragon.golden = 8.0;
            this.sound.powerup();
            this.showBanner('Invincible for 8 seconds', '', '#fde047', 3.2);
            this.spawnRing(p.x, p.y, '#ffd700', 120);
            this.spawnBurst(p.x, p.y, 32, ['#ffd700', '#fff3b0', '#fb5607'], 300);
          }
        }
      }
    }

    updateDying(rawDt) {
      this.deathTimer += rawDt;
      // Slow-mo easing back to real time after 0.55s
      this.timeScale = this.deathTimer < 0.55 ? 0.32 : 1.0;
      const dt = rawDt * this.timeScale;

      const d = this.dragon;
      // World decelerates to a halt
      const worldSlow = Math.max(0, 1 - this.deathTimer * 1.8);
      this.worldX += this.speed * dt * worldSlow * 0.3;

      d.vy += GRAVITY * dt;
      d.y += d.vy * dt;
      d.deadRot += dt * 7;
      if (d.y >= GY) {
        d.y = GY;
        if (Math.abs(d.vy) > 120) {
          d.vy = -d.vy * 0.35;
          this.spawnDust(d.x + 34, GY, 10);
          this.shake = Math.max(this.shake, 6);
        } else {
          d.vy = 0;
        }
      }

      // Idle obstacles continue slight animation but don't hit
      if (this.banner) this.banner.timer -= dt;
      this.updateParticles(dt);
      this.shake = Math.max(0, this.shake - rawDt * 38);
      this.redFlash = Math.max(0, this.redFlash - rawDt * 1.2);

      if (this.deathTimer > 1.55) {
        this.finishGameOver();
      }
    }

    /* ---------------- RENDER ---------------- */
    render() {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      const palInfo = this.biomeInfo || window.Art.getBiomeInfo(0);
      const time = this.time;

      // World (with screen shake)
      ctx.save();
      if (this.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * this.shake * 2, (Math.random() - 0.5) * this.shake * 2);
      }

      const sunset=palInfo.weights[0];
      if(sunset<1){
        window.Art.drawBackground(ctx, time, this.worldX, palInfo);
        window.Art.drawGround(ctx, this.worldX, palInfo);
      }
      if(sunset>0)window.Scene.landscape(ctx,this.worldX,sunset);

      // Draw pickups behind/around dragon
      for (const p of this.pickups) window.Art.drawPickup(ctx, p, time);

      // Draw obstacles
      for (const o of this.obstacles) {
        if (o.type === 'meteor') {
          // Draw lava pool / meteor properly with scrolling pool position
          if (o.meteorState === 'pool') {
            window.Art.drawObstacle(ctx, {
              type: 'meteor', meteorState: 'pool', px: o.px, pw: o.pw, poolLife: o.poolLife
            }, time);
          } else {
            window.Art.drawObstacle(ctx, {
              type: 'meteor', meteorState: 'warning', targetX: o.targetX, mx: o.mx, my: o.my, fallProgress: o.fallProgress
            }, time);
          }
        } else {
          window.Art.drawObstacle(ctx, o, time);
        }
      }

      // Dragon & flame breath
      if (this.dragon) {
        if(this.dragon.golden>0)window.Art.drawDragon(ctx, this.dragon, time);
        else window.Scene.runner(ctx,this.dragon,time);
        if (this.dragon.firing && this.state === 'playing') {
          const m = this.getMouth();
          window.Art.drawFlameBreath(ctx, m.x, m.y, time);
        }
      }

      // Speed lines at high speed
      if (this.state === 'playing' && this.speed > 640) {
        const intensity = clamp((this.speed - 640) / 320, 0, 1);
        ctx.strokeStyle = `rgba(255,255,255,${0.12 * intensity})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 12; i++) {
          const sx = ((i * 211 - time * 1400) % (AW + 200) + (AW + 200)) % (AW + 200) - 100;
          const sy = 40 + ((i * 53) % (GY - 80));
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 60 * intensity, sy); ctx.stroke();
        }
      }

      this.drawParticles(ctx);
      ctx.restore(); // end shake

      // Fullscreen flash effects
      if (this.lightningFlash > 0.01) {
        ctx.fillStyle = `rgba(220, 242, 255, ${this.lightningFlash})`;
        ctx.fillRect(0, 0, AW, AH);
      }
      if (this.redFlash > 0.01) {
        const g = ctx.createRadialGradient(AW / 2, AH / 2, AH * 0.3, AW / 2, AH / 2, AW * 0.6);
        g.addColorStop(0, 'rgba(255,0,0,0)');
        g.addColorStop(1, `rgba(255, 20, 20, ${this.redFlash * 0.65})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, AW, AH);
      }

      // Floating texts & rings already? draw texts above world
      for (const t of this.texts) {
        const alpha = clamp(t.life / t.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${t.size}px 'Segoe UI', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20,12,26,0.85)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
      }

      if (this.state === 'playing' || this.state === 'paused' || this.state === 'dying') {
        this.drawHUD(ctx);
      }
    }

    drawParticles(ctx) {
      for (const r of this.rings) {
        const a = r.life / r.maxLife;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 3.5 * a + 1;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      for (const p of this.particles) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = p.type === 'smoke' ? a * 0.6 : a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.type === 'smoke' ? (1.4 - a * 0.4) : a), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (const s of this.drumsticks) {
        window.Art.drawDrumstick(ctx, s.x, s.y, s.rot, clamp(s.life, 0, 1));
      }
    }

    drawHUD(ctx) {
      ctx.save();
      const label = (text,x,y,color='#fff4d7',size=16,align='left',maxWidth=AW) => {
        ctx.fillStyle = color;
        ctx.font = (this.compact ? Math.max(size,24) : size)+'px Arcade, monospace';
        ctx.textAlign=align;
        ctx.fillText(text,x,y,maxWidth);
      };
      ctx.fillStyle='#151128e8';
      ctx.fillRect(0,0,AW,44);
      ctx.fillRect(0,AH-38,AW,38);
      for(let i=0;i<3;i++){
        const x=17+i*28;
        const heart=['0110110','1111111','1111111','0111110','0011100','0001000'];
        heart.forEach((row,j)=>[...row].forEach((v,k)=>{
          if(v==='0')return;
          ctx.fillStyle=i>=this.hearts?'#584366':(j===1&&k===1?'#fff6d6':'#ff5361');
          ctx.fillRect(x+3*k,14+3*j,3,3);
        }));
      }
      label('Fire',113,29,'#ffd37a',16,'left',58);
      for(let i=0;i<12;i++){
        ctx.fillStyle=i>=this.fireMeter*.12?'#4a3c5c':this.fireExhausted?'#96869e':i<5?'#ff7536':'#ffc348';
        ctx.fillRect(176+10*i,15,8,14);
      }
      label(Math.floor(this.distanceMeters)+' m',480,29,'#ffda79',20,'center');
      label('Score',820,28,'#c6b4d8',16,'right');
      label(pad5(this.score),940,29,'#fff5de',22,'right');
      if(!this.compact || !this.banner)label(this.biomeInfo.biome.name,18,AH-11,'#d7c4e7',14);
      if(this.dragon.golden>0)label('Phoenix '+Math.ceil(this.dragon.golden)+'s',938,AH-13,'#ffcf4d',16,'right');
      else if(this.multiplier>1)label('Combo x'+this.multiplier,938,AH-13,'#ffcf4d',16,'right');
      if(this.banner?.timer>0){
        ctx.globalAlpha=Math.min(1,this.banner.timer*4);
        label(this.banner.title,this.compact?18:480,AH-11,'#ffe69e',15,this.compact?'left':'center',this.compact?710:495);
      }
      ctx.restore();
    }

    /* ---------------- GUIDE ICONS ---------------- */
    renderGuideIcons() {
      const canvases = document.querySelectorAll('.guide-icon');
      canvases.forEach((cv) => {
        const type = cv.getAttribute('data-type');
        const ctx = cv.getContext('2d');
        ctx.clearRect(0, 0, cv.width, cv.height);

        ctx.save();
        // Ground line & shadow
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); ctx.ellipse(60, 83, 34, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(8, 84); ctx.lineTo(cv.width - 8, 84); ctx.stroke();

        if (type === 'geyser') {
          ctx.translate(60, 85);
          ctx.scale(0.45, 0.45);
          ctx.translate(-23, -GY);
          window.Art.drawObstacle(ctx, { type: 'geyser', x: 0, w: 46, h: 12, y: GY - 10, phase: 'erupt' }, 1.3);
        } else if (type === 'meteor') {
          ctx.translate(60, 83);
          ctx.scale(0.62, 0.62);
          ctx.translate(0, -GY);
          window.Art.drawObstacle(ctx, { type: 'meteor', meteorState: 'pool', px: -50, pw: 100, poolLife: 5 }, 1.2);
          ctx.translate(-26, -116);
          ctx.fillStyle = '#4a3228';
          ctx.strokeStyle = '#221326'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#ffae00'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(0, 0, 14, 0.3, 2.6); ctx.stroke();
        } else if (type === 'stormcloud') {
          ctx.translate(60, 86);
          ctx.scale(0.54, 0.54);
          ctx.translate(-43, -(GY - 68));
          window.Art.drawObstacle(ctx, { type: 'stormcloud', x: 0, y: GY - 162, w: 86, h: 56, phase: 'strike' }, 1.35);
        } else if (type === 'mushroom') {
          ctx.translate(60, 83 - GY);
          window.Art.drawObstacle(ctx, { type: 'mushroom', x: -23, w: 46, h: 38, y: GY - 38, squash: 0 }, 1.25);
        } else {
          const mocks = {
            barricade: { type: 'barricade', x: 0, y: 0, w: 44, h: 50 },
            imp: { type: 'imp', x: 0, y: 0, w: 36, h: 38, hopOffset: 0 },
            wyvern: { type: 'wyvern', x: 0, y: 0, w: 58, h: 32, wingPhase: 0.8, bobOffset: 0 },
            crystal: { type: 'crystal', x: 0, y: 0, w: 42, h: 54 },
            knight: { type: 'knight', x: 0, y: 0, w: 44, h: 72 },
            boulder: { type: 'boulder', x: 0, y: 0, w: 50, h: 50, rot: 0.4 }
          };
          const m = mocks[type] || mocks.barricade;
          ctx.translate(60 - m.w / 2, 80 - m.h);
          window.Art.drawObstacle(ctx, m, 1.25);
        }
        ctx.restore();
      });
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.dragonGame = new DragonGame();
  });
})();
