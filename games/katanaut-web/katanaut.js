(() => {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');

  const splashOverlay = document.getElementById('splash-overlay');
  const upgradeOverlay = document.getElementById('upgrade-overlay');
  const gameoverOverlay = document.getElementById('gameover-overlay');
  const upgradeGrid = document.getElementById('upgrade-grid');
  const bossWrap = document.getElementById('boss-wrap');
  const bossBar = document.getElementById('boss-bar');
  const bossName = document.getElementById('boss-name');
  const touchControls = document.getElementById('touch-controls');

  // Auto-show touch pad on touch devices
  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    touchControls.classList.add('visible');
  }
  document.getElementById('btn-touch-toggle').addEventListener('click', () => {
    touchControls.classList.toggle('visible');
  });

  document.getElementById('btn-fullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  // =========================================================
  // Procedural Cyberpunk Web Audio
  // =========================================================
  let soundOn = true;
  let audioCtx = null;
  document.getElementById('btn-sound').addEventListener('click', (e) => {
    soundOn = !soundOn;
    e.target.textContent = soundOn ? '🔊' : '🔇';
  });

  function beep(f1, f2, dur, type = 'sawtooth', vol = 0.07) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f1, audioCtx.currentTime);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), audioCtx.currentTime + dur);
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + dur);
    } catch (_) {}
  }

  const sfx = {
    slash: (combo) => beep(480 + combo * 110, 140, 0.1, 'sawtooth', 0.065),
    hit: () => beep(190, 65, 0.09, 'square', 0.07),
    parry: () => { beep(920, 1650, 0.12, 'triangle', 0.09); beep(1400, 720, 0.15, 'sine', 0.07); },
    dash: () => beep(320, 90, 0.14, 'triangle', 0.07),
    jump: () => beep(240, 520, 0.09, 'sine', 0.05),
    wave: () => beep(640, 180, 0.24, 'sawtooth', 0.09),
    hurt: () => beep(150, 55, 0.18, 'sawtooth', 0.09),
    laser: () => beep(760, 260, 0.1, 'square', 0.045),
    sectorClear: () => [330, 440, 554, 659].forEach((f, i) => setTimeout(() => beep(f, f * 1.05, 0.18, 'triangle', 0.07), i * 85)),
  };

  // =========================================================
  // Arena & Resize (Virtual 1100 x 620 coordinate system)
  // =========================================================
  const W = 1100;
  const H = 620;
  const FLOOR_Y = H - 70;

  const PLATFORMS = [
    { x: 140, y: FLOOR_Y - 125, w: 210, h: 14 },
    { x: 445, y: FLOOR_Y - 220, w: 210, h: 14 },
    { x: 750, y: FLOOR_Y - 125, w: 210, h: 14 },
  ];

  const STARS = Array.from({ length: 90 }, () => ({
    x: Math.random() * W,
    y: Math.random() * (FLOOR_Y - 60),
    r: 0.8 + Math.random() * 1.8,
    a: 0.25 + Math.random() * 0.75,
  }));

  function resize() {
    const rect = stage.getBoundingClientRect();
    canvas.width = Math.max(320, rect.width);
    canvas.height = Math.max(240, rect.height);
  }
  window.addEventListener('resize', resize);
  resize();

  // =========================================================
  // Game State
  // =========================================================
  let bestScore = Number(localStorage.getItem('katanaut_best_score') || 0);
  let state = null;
  let running = false;
  let paused = false;
  let lastTs = 0;

  const keys = {};
  const input = { left: false, right: false };

  const UPGRADE_POOL = [
    { id: 'dmg', name: '⚔️ Мономолекулярне лезо', desc: '+25% шкоди катаною та ширший радіус удару.', apply: (p) => { p.dmg = Math.round(p.dmg * 1.25); p.slashRange += 10; } },
    { id: 'vamp', name: '🩸 Вампірський нейрочіп', desc: 'Кожне вбивство відновлює +8 HP (та +20 HP зараз).', apply: (p) => { p.lifesteal += 8; p.hp = Math.min(p.maxHp, p.hp + 20); } },
    { id: 'dash', name: '💨 Прискорювач фази', desc: 'Кулдаун ривка -30%, швидкість руху +12%.', apply: (p) => { p.dashCdMax *= 0.7; p.speed *= 1.12; } },
    { id: 'hp', name: '🛡️ Титановий екзоскелет', desc: '+40 до макс. HP та повне лікування.', apply: (p) => { p.maxHp += 40; p.hp = p.maxHp; } },
    { id: 'wave', name: '⚡ Плазмовий резонатор', desc: 'Хвиля клинка [E] завдає +40% шкоди і дешевша на 10 енергії.', apply: (p) => { p.waveDmg = Math.round(p.waveDmg * 1.4); p.waveCost = Math.max(20, p.waveCost - 10); } },
    { id: 'energy', name: '🔋 Реактор комбо', desc: 'Удари генерують +80% більше енергії та +20% швидкість атаки.', apply: (p) => { p.energyGain += 9; p.slashCdMax *= 0.82; } },
  ];

  function resetGame() {
    state = {
      sector: 1,
      score: 0,
      kills: 0,
      shake: 0,
      hitstop: 0,
      spawnQueue: [],
      spawnTimer: 0.6,
      player: {
        x: W / 2,
        y: FLOOR_Y - 46,
        w: 28,
        h: 46,
        vx: 0,
        vy: 0,
        facing: 1,
        grounded: false,
        jumpsLeft: 2,
        hp: 100,
        maxHp: 100,
        energy: 50,
        maxEnergy: 100,
        dmg: 28,
        slashRange: 76,
        slashCd: 0,
        slashCdMax: 0.24,
        slashAnim: 0,
        combo: 0,
        comboTimer: 0,
        dashCd: 0,
        dashCdMax: 0.85,
        dashTimer: 0,
        invuln: 0,
        speed: 340,
        lifesteal: 0,
        waveDmg: 58,
        waveCost: 40,
        energyGain: 12,
      },
      enemies: [],
      bullets: [],
      waves: [],
      particles: [],
      afterimages: [],
      floats: [],
    };
    paused = false;
    running = true;
    splashOverlay.classList.remove('open');
    upgradeOverlay.classList.remove('open');
    gameoverOverlay.classList.remove('open');
    startSector(1);
    updateHUD();
  }

  function startSector(num) {
    state.sector = num;
    state.spawnQueue = [];
    const isBoss = num % 4 === 0;
    const total = isBoss ? 3 + Math.floor(num / 2) : 5 + num * 2;
    for (let i = 0; i < total; i++) {
      const r = Math.random();
      if (num >= 2 && r < 0.24) state.spawnQueue.push('brute');
      else if (r < 0.6) state.spawnQueue.push('drone');
      else state.spawnQueue.push('stalker');
    }
    if (isBoss) state.spawnQueue.push('boss');
    state.spawnTimer = 0.5;
    addFloat(W / 2, 140, isBoss ? `⚠️ СЕКТОР ${num}: ЗАГРОЗА БОСА` : `СЕКТОР ${num}`, isBoss ? '#ff3b4e' : '#38f2ff');
    updateHUD();
  }

  function spawnEnemy(type) {
    const left = Math.random() < 0.5;
    const x = left ? 40 : W - 40;
    const scale = 1 + (state.sector - 1) * 0.14;

    if (type === 'drone') {
      state.enemies.push({
        type, x, y: 120 + Math.random() * 190, w: 30, h: 28, vx: 0, vy: 0,
        hp: Math.round(48 * scale), maxHp: Math.round(48 * scale),
        shootCd: 1.1 + Math.random() * 0.9, flash: 0, score: 120,
      });
    } else if (type === 'brute') {
      state.enemies.push({
        type, x, y: FLOOR_Y - 58, w: 42, h: 58, vx: 0, vy: 0,
        hp: Math.round(135 * scale), maxHp: Math.round(135 * scale),
        atkCd: 0.8, flash: 0, score: 220,
      });
    } else if (type === 'boss') {
      state.enemies.push({
        type, x: W - 120, y: FLOOR_Y - 82, w: 62, h: 82, vx: 0, vy: 0,
        hp: Math.round(420 * scale), maxHp: Math.round(420 * scale),
        atkCd: 1.5, phaseCd: 3.0, dashing: 0, flash: 0, score: 900,
      });
    } else {
      state.enemies.push({
        type: 'stalker', x, y: FLOOR_Y - 42, w: 28, h: 42, vx: 0, vy: 0,
        hp: Math.round(62 * scale), maxHp: Math.round(62 * scale),
        atkCd: 0.6, flash: 0, score: 100,
      });
    }
  }

  function addParticles(x, y, color, count = 10, spd = 220) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 40 + Math.random() * spd;
      state.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
        color, r: 2 + Math.random() * 3, life: 0.25 + Math.random() * 0.3, maxLife: 0.55,
      });
    }
  }

  function addFloat(x, y, text, color = '#fff') {
    state.floats.push({ x, y, text, color, life: 1.0, maxLife: 1.0 });
  }

  // =========================================================
  // Player Actions
  // =========================================================
  function doJump() {
    if (!running || paused) return;
    const p = state.player;
    if (p.jumpsLeft > 0) {
      p.vy = -560;
      p.grounded = false;
      p.jumpsLeft--;
      sfx.jump();
      addParticles(p.x, p.y + p.h / 2, '#38f2ff', 6, 110);
    }
  }

  function doDash() {
    if (!running || paused) return;
    const p = state.player;
    if (p.dashCd > 0) return;
    p.dashCd = p.dashCdMax;
    p.dashTimer = 0.16;
    p.invuln = Math.max(p.invuln, 0.24);
    p.vx = p.facing * 880;
    p.vy = 0;
    sfx.dash();
    addParticles(p.x, p.y, '#38f2ff', 10, 180);
  }

  function doSlash() {
    if (!running || paused) return;
    const p = state.player;
    if (p.slashCd > 0) return;
    p.slashCd = p.slashCdMax;
    p.slashAnim = 0.17;
    p.combo = (p.comboTimer > 0) ? ((p.combo + 1) % 3) : 0;
    p.comboTimer = 0.65;
    sfx.slash(p.combo);

    const cx = p.x + p.facing * (p.slashRange * 0.55);
    const cy = p.y;
    const rad = p.slashRange * 0.72;
    const dmg = Math.round(p.dmg * (p.combo === 2 ? 1.45 : 1.0));

    // 1. Deflect enemy bullets!
    for (const b of state.bullets) {
      if (!b.friendly && Math.hypot(b.x - cx, b.y - cy) <= rad + 18) {
        b.friendly = true;
        b.vx = -b.vx * 2.2;
        b.vy = -b.vy * 2.2;
        b.dmg = Math.round(p.dmg * 1.8);
        sfx.parry();
        state.hitstop = 0.04;
        state.shake = 7;
        p.energy = Math.min(p.maxEnergy, p.energy + 18);
        addParticles(b.x, b.y, '#38f2ff', 14, 280);
        addFloat(b.x, b.y - 16, 'ВІДБИТТЯ!', '#38f2ff');
      }
    }

    // 2. Hit enemies
    let landed = false;
    for (const e of [...state.enemies]) {
      const ex = e.x, ey = e.y;
      if (Math.hypot(ex - cx, ey - cy) <= rad + Math.max(e.w, e.h) * 0.45) {
        damageEnemy(e, dmg, p.facing * 240);
        landed = true;
      }
    }
    if (landed) {
      sfx.hit();
      state.hitstop = 0.032;
      state.shake = p.combo === 2 ? 9 : 5;
      p.energy = Math.min(p.maxEnergy, p.energy + p.energyGain);
      updateHUD();
    }
  }

  function doWave() {
    if (!running || paused) return;
    const p = state.player;
    if (p.energy < p.waveCost) {
      addFloat(p.x, p.y - 34, 'МАЛО ЕНЕРГІЇ', '#ff8596');
      return;
    }
    p.energy -= p.waveCost;
    sfx.wave();
    state.shake = 8;
    state.waves.push({
      x: p.x + p.facing * 26,
      y: p.y,
      vx: p.facing * 720,
      dmg: p.waveDmg,
      life: 0.75,
      hitIds: new Set(),
    });
    addParticles(p.x + p.facing * 20, p.y, '#38f2ff', 14, 220);
    updateHUD();
  }

  function damageEnemy(e, dmg, knockX = 0) {
    e.hp -= dmg;
    e.flash = 0.12;
    e.vx += knockX;
    addParticles(e.x, e.y, '#ff2e88', 9, 240);
    addFloat(e.x, e.y - e.h / 2 - 8, `-${dmg}`, '#ff94c2');
    if (e.hp <= 0) {
      state.enemies = state.enemies.filter(x => x !== e);
      state.score += e.score;
      state.kills++;
      if (state.score > bestScore) {
        bestScore = state.score;
        localStorage.setItem('katanaut_best_score', String(bestScore));
      }
      if (state.player.lifesteal > 0) {
        state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.player.lifesteal);
      }
      addParticles(e.x, e.y, '#ff3b4e', 22, 320);
      addFloat(e.x, e.y - 20, `+${e.score}`, '#f5ca47');
      updateHUD();
    }
  }

  function damagePlayer(dmg) {
    const p = state.player;
    if (p.invuln > 0 || !running) return;
    p.hp -= dmg;
    p.invuln = 0.75;
    state.shake = 12;
    sfx.hurt();
    addParticles(p.x, p.y, '#ff3b4e', 16, 260);
    addFloat(p.x, p.y - 30, `-${dmg}`, '#ff3b4e');
    updateHUD();
    if (p.hp <= 0) {
      p.hp = 0;
      running = false;
      updateHUD();
      document.getElementById('gameover-stats').textContent =
        `Ви дійшли до Сектору ${state.sector} • Знищено ворогів: ${state.kills} • Очки: ${state.score} (Рекорд: ${bestScore})`;
      gameoverOverlay.classList.add('open');
    }
  }

  function openUpgrades() {
    paused = true;
    sfx.sectorClear();
    const shuffled = [...UPGRADE_POOL].sort(() => Math.random() - 0.5).slice(0, 3);
    upgradeGrid.innerHTML = '';
    shuffled.forEach(u => {
      const card = document.createElement('button');
      card.className = 'upg-card';
      card.innerHTML = `<h3>${u.name}</h3><p>${u.desc}</p>`;
      card.addEventListener('click', () => {
        u.apply(state.player);
        upgradeOverlay.classList.remove('open');
        paused = false;
        startSector(state.sector + 1);
      });
      upgradeGrid.appendChild(card);
    });
    upgradeOverlay.classList.add('open');
  }

  function updateHUD() {
    if (!state) return;
    const p = state.player;
    document.getElementById('hp-txt').textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
    document.getElementById('hp-bar').style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
    document.getElementById('en-txt').textContent = `${Math.floor(p.energy)}/${p.maxEnergy}`;
    document.getElementById('en-bar').style.width = `${Math.max(0, (p.energy / p.maxEnergy) * 100)}%`;
    document.getElementById('wave-txt').textContent = `СЕКТОР ${state.sector}`;
    document.getElementById('score-txt').textContent = `Очки: ${state.score} • Рекорд: ${bestScore}`;

    const boss = state.enemies.find(e => e.type === 'boss');
    if (boss) {
      bossWrap.classList.add('active');
      bossName.textContent = `⚠️ БОС СЕКТОРУ ${state.sector}: OMEGA-9`;
      bossBar.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else {
      bossWrap.classList.remove('active');
    }
  }

  // =========================================================
  // Controls (Keyboard, Mouse, Touch)
  // =========================================================
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyW' || e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); doJump(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK') doDash();
    if (e.code === 'KeyJ') doSlash();
    if (e.code === 'KeyE' || e.code === 'KeyQ') doWave();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => {
    if (!running || paused) return;
    if (e.button === 0) {
      const rect = canvas.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * W;
      state.player.facing = mx >= state.player.x ? 1 : -1;
      doSlash();
    } else if (e.button === 2) {
      doDash();
    }
  });

  function bindHold(id, prop) {
    const el = document.getElementById(id);
    const on = (e) => { e.preventDefault(); input[prop] = true; };
    const off = (e) => { e.preventDefault(); input[prop] = false; };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  }
  bindHold('t-left', 'left');
  bindHold('t-right', 'right');
  document.getElementById('t-jump').addEventListener('pointerdown', (e) => { e.preventDefault(); doJump(); });
  document.getElementById('t-slash').addEventListener('pointerdown', (e) => { e.preventDefault(); doSlash(); });
  document.getElementById('t-dash').addEventListener('pointerdown', (e) => { e.preventDefault(); doDash(); });
  document.getElementById('t-wave').addEventListener('pointerdown', (e) => { e.preventDefault(); doWave(); });

  document.getElementById('btn-start').addEventListener('click', resetGame);
  document.getElementById('btn-retry').addEventListener('click', resetGame);

  // =========================================================
  // Simulation Step
  // =========================================================
  function update(dt) {
    if (!running || paused || !state) return;
    if (state.hitstop > 0) { state.hitstop -= dt; return; }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 38 * dt);

    const p = state.player;
    if (p.slashCd > 0) p.slashCd -= dt;
    if (p.slashAnim > 0) p.slashAnim -= dt;
    if (p.comboTimer > 0) p.comboTimer -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.invuln > 0) p.invuln -= dt;

    // Horizontal movement
    const moveL = keys['KeyA'] || keys['ArrowLeft'] || input.left;
    const moveR = keys['KeyD'] || keys['ArrowRight'] || input.right;
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      state.afterimages.push({ x: p.x, y: p.y, w: p.w, h: p.h, facing: p.facing, life: 0.22 });
    } else {
      let dir = 0;
      if (moveL) dir -= 1;
      if (moveR) dir += 1;
      if (dir !== 0) p.facing = dir;
      p.vx = dir * p.speed;
      p.vy += 1350 * dt;
    }

    const prevBottom = p.y + p.h / 2;
    p.x = Math.max(24, Math.min(W - 24, p.x + p.vx * dt));
    p.y += p.vy * dt;
    p.grounded = false;

    // Platform collisions (one-way from above)
    if (p.vy >= 0 && !(keys['KeyS'] || keys['ArrowDown'])) {
      for (const pl of PLATFORMS) {
        if (p.x + p.w / 2 > pl.x && p.x - p.w / 2 < pl.x + pl.w) {
          if (prevBottom <= pl.y + 6 && p.y + p.h / 2 >= pl.y) {
            p.y = pl.y - p.h / 2;
            p.vy = 0;
            p.grounded = true;
            p.jumpsLeft = 2;
          }
        }
      }
    }

    // Floor collision
    if (p.y + p.h / 2 >= FLOOR_Y) {
      p.y = FLOOR_Y - p.h / 2;
      p.vy = 0;
      p.grounded = true;
      p.jumpsLeft = 2;
    }

    // Spawning
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && state.enemies.length < 7) {
        spawnEnemy(state.spawnQueue.shift());
        state.spawnTimer = Math.max(0.55, 1.5 - state.sector * 0.08);
      }
    } else if (state.enemies.length === 0) {
      openUpgrades();
      return;
    }

    // Enemies AI
    for (const e of [...state.enemies]) {
      if (e.flash > 0) e.flash -= dt;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;

      if (e.type === 'drone') {
        const desiredX = p.x + (dx > 0 ? -240 : 240);
        const desiredY = Math.min(FLOOR_Y - 140, Math.max(95, p.y - 90));
        e.vx += ((desiredX - e.x) * 2.2 - e.vx) * Math.min(1, dt * 4);
        e.vy += ((desiredY - e.y) * 2.2 - e.vy) * Math.min(1, dt * 4);
        e.x = Math.max(30, Math.min(W - 30, e.x + e.vx * dt));
        e.y = Math.max(70, Math.min(FLOOR_Y - 70, e.y + e.vy * dt));
        e.shootCd -= dt;
        if (e.shootCd <= 0) {
          e.shootCd = Math.max(1.2, 2.2 - state.sector * 0.08);
          sfx.laser();
          state.bullets.push({
            x: e.x, y: e.y, vx: (dx / d) * 320, vy: (dy / d) * 320,
            r: 6, dmg: 14, friendly: false, life: 4,
          });
        }
      } else if (e.type === 'boss') {
        e.atkCd -= dt;
        e.phaseCd -= dt;
        if (e.dashing > 0) {
          e.dashing -= dt;
        } else {
          e.vx += (Math.sign(dx) * 145 - e.vx) * Math.min(1, dt * 5);
        }
        e.x = Math.max(40, Math.min(W - 40, e.x + e.vx * dt));
        e.y = FLOOR_Y - e.h / 2;

        if (e.phaseCd <= 0) {
          e.phaseCd = 3.2;
          if (Math.random() < 0.5) {
            // Plasma fan burst (deflectable!)
            sfx.laser();
            for (let k = -2; k <= 2; k++) {
              const ang = Math.atan2(dy, dx) + k * 0.22;
              state.bullets.push({
                x: e.x, y: e.y - 10, vx: Math.cos(ang) * 300, vy: Math.sin(ang) * 300,
                r: 7, dmg: 18, friendly: false, life: 4,
              });
            }
          } else {
            // Boss dash charge
            e.dashing = 0.45;
            e.vx = Math.sign(dx) * 540;
            addFloat(e.x, e.y - 54, '⚠️ РИВОК!', '#ff3b4e');
          }
        }
        if (Math.abs(dx) < (e.w + p.w) * 0.5 && Math.abs(dy) < (e.h + p.h) * 0.5) {
          damagePlayer(22);
        }
      } else {
        // stalker or brute
        const spd = e.type === 'brute' ? 110 : 205;
        e.vx += (Math.sign(dx) * spd - e.vx) * Math.min(1, dt * 6);
        e.x = Math.max(25, Math.min(W - 25, e.x + e.vx * dt));
        e.y = FLOOR_Y - e.h / 2;
        if (Math.abs(dx) < (e.w + p.w) * 0.52 && Math.abs(dy) < (e.h + p.h) * 0.52) {
          damagePlayer(e.type === 'brute' ? 20 : 12);
        }
      }
    }

    // Blade Waves
    for (let i = state.waves.length - 1; i >= 0; i--) {
      const w = state.waves[i];
      w.x += w.vx * dt;
      w.life -= dt;
      for (const e of [...state.enemies]) {
        if (!w.hitIds.has(e) && Math.abs(w.x - e.x) < e.w * 0.7 + 22 && Math.abs(w.y - e.y) < e.h * 0.7 + 30) {
          w.hitIds.add(e);
          damageEnemy(e, w.dmg, Math.sign(w.vx) * 260);
        }
      }
      if (w.life <= 0 || w.x < -40 || w.x > W + 40) state.waves.splice(i, 1);
    }

    // Bullets
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let remove = b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30;
      if (!remove && !b.friendly) {
        if (Math.abs(b.x - p.x) < p.w * 0.5 + b.r && Math.abs(b.y - p.y) < p.h * 0.5 + b.r) {
          damagePlayer(b.dmg);
          remove = true;
        }
      } else if (!remove && b.friendly) {
        for (const e of [...state.enemies]) {
          if (Math.abs(b.x - e.x) < e.w * 0.55 + b.r && Math.abs(b.y - e.y) < e.h * 0.55 + b.r) {
            damageEnemy(e, b.dmg, Math.sign(b.vx) * 180);
            remove = true;
            break;
          }
        }
      }
      if (remove) state.bullets.splice(i, 1);
    }

    // Particles, afterimages, floats
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 420 * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.afterimages.length - 1; i >= 0; i--) {
      state.afterimages[i].life -= dt;
      if (state.afterimages[i].life <= 0) state.afterimages.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i--) {
      state.floats[i].y -= 36 * dt;
      state.floats[i].life -= dt;
      if (state.floats[i].life <= 0) state.floats.splice(i, 1);
    }

    updateHUD();
  }

  // =========================================================
  // Rendering
  // =========================================================
  function render() {
    ctx.save();
    ctx.fillStyle = '#05070e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Letterbox/scale virtual 1100x620 cleanly
    const scale = Math.min(canvas.width / W, canvas.height / H);
    const ox = (canvas.width - W * scale) / 2;
    const oy = (canvas.height - H * scale) / 2;
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    if (state && state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    // Space Station Background
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#070b1a');
    grad.addColorStop(0.65, '#11162c');
    grad.addColorStop(1, '#1a1024');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Stars through giant viewport
    for (const s of STARS) {
      ctx.fillStyle = `rgba(210, 235, 255, ${s.a})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }

    // Station bulkhead pillars
    ctx.fillStyle = 'rgba(20, 28, 52, 0.72)';
    for (let x = 90; x < W; x += 260) {
      ctx.fillRect(x, 0, 34, FLOOR_Y);
      ctx.fillStyle = 'rgba(56, 242, 255, 0.22)';
      ctx.fillRect(x + 15, 20, 4, FLOOR_Y - 40);
      ctx.fillStyle = 'rgba(20, 28, 52, 0.72)';
    }

    // Neon Catwalk Platforms
    for (const pl of PLATFORMS) {
      ctx.fillStyle = '#19223d';
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
      ctx.fillStyle = '#38f2ff';
      ctx.fillRect(pl.x, pl.y, pl.w, 3);
    }

    // Metallic Deck Floor
    ctx.fillStyle = '#12182b';
    ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    ctx.fillStyle = '#ff2e88';
    ctx.fillRect(0, FLOOR_Y, W, 3);

    if (!state) { ctx.restore(); return; }

    // Afterimages
    for (const a of state.afterimages) {
      ctx.fillStyle = `rgba(56, 242, 255, ${a.life * 2.2})`;
      ctx.fillRect(a.x - a.w / 2, a.y - a.h / 2, a.w, a.h);
    }

    // Enemies
    for (const e of state.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : (
        e.type === 'boss' ? '#9e0b2e' : e.type === 'brute' ? '#8f2538' : e.type === 'drone' ? '#5e239d' : '#c9184a'
      );
      ctx.fillRect(-e.w / 2, -e.h / 2, e.w, e.h);
      ctx.strokeStyle = e.type === 'boss' ? '#f5ca47' : '#ff6b9d';
      ctx.lineWidth = 2;
      ctx.strokeRect(-e.w / 2, -e.h / 2, e.w, e.h);

      // Glowing visor/eye
      ctx.fillStyle = '#ffec8b';
      ctx.fillRect(-e.w * 0.25, -e.h * 0.22, e.w * 0.5, 6);

      // HP bar
      if (e.type !== 'boss' && e.hp < e.maxHp) {
        const bw = e.w + 8;
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(-bw / 2, -e.h / 2 - 10, bw, 5);
        ctx.fillStyle = '#ff3b4e';
        ctx.fillRect(-bw / 2 + 1, -e.h / 2 - 9, (bw - 2) * (e.hp / e.maxHp), 3);
      }
      ctx.restore();
    }

    // Player (Katanaut)
    const p = state.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.invuln > 0 && Math.floor(p.invuln * 24) % 2 === 0) ctx.globalAlpha = 0.5;
    // Suit body
    ctx.fillStyle = '#182b4d';
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.strokeStyle = '#38f2ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
    // Helmet visor
    ctx.fillStyle = '#38f2ff';
    ctx.fillRect(p.facing > 0 ? 0 : -11, -p.h / 2 + 7, 11, 6);
    // Scarf glow
    ctx.fillStyle = '#ff2e88';
    ctx.fillRect(p.facing > 0 ? -16 : 6, -p.h / 2 + 14, 10, 5);

    // Katana Slash Crescent
    if (p.slashAnim > 0) {
      const a = p.slashAnim / 0.17;
      ctx.strokeStyle = p.combo === 2 ? `rgba(255, 46, 136, ${a})` : `rgba(56, 242, 255, ${a})`;
      ctx.lineWidth = p.combo === 2 ? 12 : 8;
      ctx.beginPath();
      const startA = p.facing > 0 ? -1.2 : Math.PI - 1.2;
      const endA = p.facing > 0 ? 1.2 : Math.PI + 1.2;
      ctx.arc(p.facing * 12, 0, p.slashRange * 0.8, startA, endA);
      ctx.stroke();
    }
    ctx.restore();

    // Blade Waves
    for (const w of state.waves) {
      ctx.strokeStyle = '#38f2ff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(w.x, w.y, 28, w.vx > 0 ? -1.1 : Math.PI - 1.1, w.vx > 0 ? 1.1 : Math.PI + 1.1);
      ctx.stroke();
    }

    // Bullets
    for (const b of state.bullets) {
      ctx.fillStyle = b.friendly ? '#38f2ff' : '#ff477e';
      ctx.shadowColor = b.friendly ? '#38f2ff' : '#ff2e88';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Particles
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.r / 2, pt.y - pt.r / 2, pt.r, pt.r);
    }
    ctx.globalAlpha = 1;

    // Floating combat texts
    ctx.font = 'bold 14px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floats) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  function loop(ts) {
    const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
