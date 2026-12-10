(() => {
  'use strict';

  // =========================================================
  // Mode Switching, Modals & Fullscreen UI
  // =========================================================
  const splash = document.getElementById('splash-screen');
  const rtsContainer = document.getElementById('rts-container');
  const wasmContainer = document.getElementById('wasm-container');
  const wasmIframe = document.getElementById('wasm-iframe');
  const btnModeRts = document.getElementById('btn-mode-rts');
  const btnModeWasm = document.getElementById('btn-mode-wasm');
  const btnGuide = document.getElementById('btn-guide');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const modalGuide = document.getElementById('modal-guide');
  const modalResult = document.getElementById('modal-result');

  let rtsStarted = false;
  let currentMode = null;

  function openMode(mode) {
    splash.classList.add('hidden');
    currentMode = mode;
    if (mode === 'rts') {
      wasmContainer.classList.remove('active');
      rtsContainer.classList.add('active');
      btnModeRts.classList.add('active');
      btnModeWasm.classList.remove('active');
      resizeCanvas();
      if (!rtsStarted) {
        rtsStarted = true;
        initGame();
        requestAnimationFrame(loop);
      }
    } else {
      rtsContainer.classList.remove('active');
      wasmContainer.classList.add('active');
      btnModeWasm.classList.add('active');
      btnModeRts.classList.remove('active');
      if (wasmIframe.src === 'about:blank') {
        wasmIframe.src = wasmIframe.getAttribute('data-src');
      }
    }
  }

  document.getElementById('start-rts-btn').addEventListener('click', () => openMode('rts'));
  document.getElementById('start-wasm-btn').addEventListener('click', () => openMode('wasm'));
  btnModeRts.addEventListener('click', () => openMode('rts'));
  btnModeWasm.addEventListener('click', () => openMode('wasm'));
  document.getElementById('btn-back-to-rts').addEventListener('click', () => openMode('rts'));

  btnGuide.addEventListener('click', () => modalGuide.classList.add('open'));
  document.querySelectorAll('.modal-close').forEach(b => {
    b.addEventListener('click', () => {
      const el = document.getElementById(b.dataset.close);
      if (el) el.classList.remove('open');
    });
  });
  document.querySelectorAll('.modal-overlay').forEach(m => {
    m.addEventListener('click', (e) => {
      if (e.target === m && m.id !== 'modal-result') m.classList.remove('open');
    });
  });

  btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  // =========================================================
  // Procedural Web Audio (AoE2 Medieval SFX)
  // =========================================================
  let soundEnabled = true;
  let audioCtx = null;

  function playTone(freq, duration, type = 'triangle', gainVal = 0.08, endFreq = null) {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, audioCtx.currentTime + duration);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {}
  }

  const sfx = {
    select: () => playTone(520, 0.06, 'sine', 0.05, 680),
    order: () => playTone(360, 0.08, 'triangle', 0.06, 480),
    build: () => { playTone(180, 0.09, 'square', 0.06, 110); setTimeout(() => playTone(260, 0.08, 'square', 0.05, 160), 90); },
    sword: () => playTone(320 + Math.random() * 140, 0.07, 'sawtooth', 0.04, 140),
    arrow: () => playTone(650, 0.08, 'triangle', 0.035, 280),
    horn: () => { playTone(220, 0.28, 'sawtooth', 0.07, 225); setTimeout(() => playTone(293, 0.35, 'sawtooth', 0.07, 290), 220); },
    ageUp: () => {
      [261, 329, 392, 523].forEach((f, i) => setTimeout(() => playTone(f, 0.25, 'triangle', 0.08), i * 110));
    },
    error: () => playTone(160, 0.14, 'sawtooth', 0.06, 120),
  };

  document.getElementById('btn-sound').addEventListener('click', (e) => {
    soundEnabled = !soundEnabled;
    e.target.textContent = soundEnabled ? '🔊' : '🔇';
  });

  // =========================================================
  // RTS Constants & Definitions
  // =========================================================
  const WORLD_W = 1800;
  const WORLD_H = 1200;

  const AGES = [
    { name: 'I. Темна епоха', dmgBonus: 0, hpBonus: 0, nextCost: { food: 250, gold: 100 } },
    { name: 'II. Феодальна епоха', dmgBonus: 3, hpBonus: 18, nextCost: { food: 400, gold: 220 } },
    { name: 'III. Замкова епоха', dmgBonus: 7, hpBonus: 40, nextCost: { food: 600, gold: 380 } },
    { name: 'IV. Імперська епоха', dmgBonus: 12, hpBonus: 70, nextCost: null },
  ];

  const BUILDING_DEFS = {
    tc:       { name: 'Ратуша',       icon: '🏛️', w: 86, h: 74, hp: 900, pop: 10, cost: { wood: 250, stone: 100 } },
    house:    { name: 'Будинок',      icon: '🏠', w: 48, h: 44, hp: 260, pop: 5,  cost: { wood: 30 } },
    barracks: { name: 'Казарми',      icon: '⚔️', w: 68, h: 60, hp: 460, pop: 0,  cost: { wood: 110 } },
    archery:  { name: 'Стрільбище',   icon: '🏹', w: 68, h: 60, hp: 420, pop: 0,  cost: { wood: 120, gold: 30 } },
    stable:   { name: 'Стайня',       icon: '🐎', w: 72, h: 60, hp: 480, pop: 0,  cost: { wood: 140, gold: 40 } },
    tower:    { name: 'Вежа',         icon: '🗼', w: 42, h: 52, hp: 560, pop: 0,  cost: { wood: 60, stone: 90 }, range: 235, dmg: 14, cd: 1.05 },
  };

  const UNIT_DEFS = {
    villager:  { name: 'Селянин',  icon: '👷', r: 11, hp: 45,  speed: 88,  dmg: 4,  range: 24,  cd: 1.0,  cost: { food: 50 } },
    swordsman: { name: 'Мечник',   icon: '🗡️', r: 12, hp: 85,  speed: 96,  dmg: 12, range: 26,  cd: 0.85, cost: { food: 50, wood: 20 } },
    archer:    { name: 'Лучник',   icon: '🏹', r: 11, hp: 55,  speed: 94,  dmg: 10, range: 175, cd: 1.05, cost: { wood: 35, gold: 40 }, ranged: true },
    knight:    { name: 'Лицар',    icon: '🐴', r: 15, hp: 150, speed: 132, dmg: 19, range: 30,  cd: 0.9,  cost: { food: 60, gold: 70 } },
  };

  const RES_META = {
    wood:  { icon: '🌲', color: '#265c29', label: 'Ліс' },
    food:  { icon: '🫐', color: '#8f2e4e', label: 'Ягоди' },
    gold:  { icon: '🪙', color: '#e2b53b', label: 'Золото' },
    stone: { icon: '🪨', color: '#9ca3af', label: 'Камінь' },
  };

  // =========================================================
  // Game State
  // =========================================================
  const canvas = document.getElementById('rts-canvas');
  const ctx = canvas.getContext('2d');
  const miniCanvas = document.getElementById('minimap-canvas');
  const miniCtx = miniCanvas.getContext('2d');
  const canvasWrap = document.getElementById('canvas-wrap');
  const cmdGrid = document.getElementById('cmd-grid');
  const toastEl = document.getElementById('event-toast');

  let state = null;
  let nextId = 1;
  let lastTime = 0;
  let toastTimer = null;

  const cam = { x: 0, y: 0, w: 800, h: 500 };
  const keys = {};
  let dragBox = null;
  let panDrag = null;
  let placingType = null;
  let mouseWorld = { x: 400, y: 400 };
  let touchMode = 'auto'; // 'auto' | 'pan'

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
  }

  function resizeCanvas() {
    const rect = canvasWrap.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    canvas.width = rect.width;
    canvas.height = rect.height;
    cam.w = rect.width;
    cam.h = rect.height;
    clampCam();
  }

  window.addEventListener('resize', resizeCanvas);

  function clampCam() {
    cam.x = Math.max(0, Math.min(Math.max(0, WORLD_W - cam.w), cam.x));
    cam.y = Math.max(0, Math.min(Math.max(0, WORLD_H - cam.h), cam.y));
  }

  function createBuilding(team, type, x, y) {
    const def = BUILDING_DEFS[type];
    return {
      id: nextId++,
      kind: 'building',
      team,
      type,
      x, y,
      w: def.w, h: def.h,
      hp: def.hp, maxHp: def.hp,
      atkTimer: 0,
    };
  }

  function createUnit(team, type, x, y) {
    const def = UNIT_DEFS[type];
    const ageIdx = team === 'player' ? (state ? state.player.age : 0) : (state ? state.enemy.age : 0);
    const bonusHp = type === 'villager' ? 0 : AGES[ageIdx].hpBonus;
    return {
      id: nextId++,
      kind: 'unit',
      team,
      type,
      x, y,
      r: def.r,
      hp: def.hp + bonusHp,
      maxHp: def.hp + bonusHp,
      vx: 0, vy: 0,
      order: 'idle', // idle | move | gather | return | attack
      tx: x, ty: y,
      targetId: null,
      carryType: null,
      carryAmt: 0,
      gatherTimer: 0,
      atkTimer: 0,
    };
  }

  function addResourceCluster(list, type, cx, cy, count, spread, amountEach) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.6;
      const dist = 16 + Math.random() * spread;
      list.push({
        id: nextId++,
        kind: 'resource',
        type,
        x: Math.max(40, Math.min(WORLD_W - 40, cx + Math.cos(ang) * dist)),
        y: Math.max(40, Math.min(WORLD_H - 40, cy + Math.sin(ang) * dist)),
        r: type === 'wood' ? 18 : 16,
        amount: amountEach,
        maxAmount: amountEach,
      });
    }
  }

  function initGame() {
    nextId = 1;
    placingType = null;
    modalResult.classList.remove('open');

    state = {
      time: 0,
      over: false,
      player: { wood: 220, food: 220, gold: 120, stone: 110, age: 0 },
      enemy:  { wood: 240, food: 240, gold: 140, stone: 100, age: 0, aiTimer: 2, waveTimer: 38, waveNum: 1 },
      buildings: [],
      units: [],
      resources: [],
      projectiles: [],
      fx: [], // floating texts & click rings
      selectedIds: new Set(),
      decor: [],
    };

    // Decorative grass tufts
    for (let i = 0; i < 140; i++) {
      state.decor.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        s: 3 + Math.random() * 6,
        c: Math.random() > 0.5 ? 'rgba(42,74,30,0.45)' : 'rgba(92,126,56,0.22)',
      });
    }

    // Player base (bottom-left)
    const pTC = createBuilding('player', 'tc', 240, WORLD_H - 220);
    state.buildings.push(pTC);
    for (let i = 0; i < 4; i++) {
      state.units.push(createUnit('player', 'villager', 200 + i * 32, WORLD_H - 135));
    }
    state.units.push(createUnit('player', 'swordsman', 320, WORLD_H - 170));

    // Enemy base (top-right)
    const eTC = createBuilding('enemy', 'tc', WORLD_W - 250, 210);
    state.buildings.push(eTC);
    state.buildings.push(createBuilding('enemy', 'barracks', WORLD_W - 360, 290));
    state.buildings.push(createBuilding('enemy', 'house', WORLD_W - 140, 260));
    for (let i = 0; i < 4; i++) {
      state.units.push(createUnit('enemy', 'villager', WORLD_W - 290 + i * 28, 130));
    }
    state.units.push(createUnit('enemy', 'swordsman', WORLD_W - 370, 355));
    state.units.push(createUnit('enemy', 'archer', WORLD_W - 330, 365));

    // Player starting resources
    addResourceCluster(state.resources, 'wood', 110, WORLD_H - 340, 9, 55, 140);
    addResourceCluster(state.resources, 'food', 400, WORLD_H - 120, 6, 36, 150);
    addResourceCluster(state.resources, 'gold', 430, WORLD_H - 320, 5, 34, 220);
    addResourceCluster(state.resources, 'stone', 110, WORLD_H - 90, 4, 30, 180);

    // Enemy starting resources
    addResourceCluster(state.resources, 'wood', WORLD_W - 120, 380, 9, 55, 140);
    addResourceCluster(state.resources, 'food', WORLD_W - 430, 120, 6, 36, 150);
    addResourceCluster(state.resources, 'gold', WORLD_W - 450, 320, 5, 34, 220);
    addResourceCluster(state.resources, 'stone', WORLD_W - 120, 100, 4, 30, 180);

    // Rich contested center resources
    addResourceCluster(state.resources, 'gold', WORLD_W * 0.5, WORLD_H * 0.5, 6, 48, 320);
    addResourceCluster(state.resources, 'stone', WORLD_W * 0.38, WORLD_H * 0.34, 5, 42, 240);
    addResourceCluster(state.resources, 'wood', WORLD_W * 0.62, WORLD_H * 0.68, 10, 65, 180);
    addResourceCluster(state.resources, 'food', WORLD_W * 0.34, WORLD_H * 0.56, 5, 38, 180);

    // Center camera on player base
    cam.x = 0;
    cam.y = Math.max(0, WORLD_H - cam.h);
    clampCam();

    state.selectedIds.add(pTC.id);
    updateHUD();
    renderCommands();
    showToast('⚔️ Збирайте ресурси, будуйте армію та знищіть червону Ратушу!');
  }

  // =========================================================
  // Economy, Population & Helpers
  // =========================================================
  function getPop(team) {
    const used = state.units.filter(u => u.team === team).length;
    const max = state.buildings
      .filter(b => b.team === team)
      .reduce((acc, b) => acc + (BUILDING_DEFS[b.type].pop || 0), 0);
    return { used, max: Math.min(60, max) };
  }

  function canAfford(team, cost) {
    const bag = state[team];
    return (!cost.wood || bag.wood >= cost.wood)
      && (!cost.food || bag.food >= cost.food)
      && (!cost.gold || bag.gold >= cost.gold)
      && (!cost.stone || bag.stone >= cost.stone);
  }

  function spend(team, cost) {
    const bag = state[team];
    if (cost.wood) bag.wood -= cost.wood;
    if (cost.food) bag.food -= cost.food;
    if (cost.gold) bag.gold -= cost.gold;
    if (cost.stone) bag.stone -= cost.stone;
  }

  function costString(cost) {
    const parts = [];
    if (cost.wood) parts.push(`🪵${cost.wood}`);
    if (cost.food) parts.push(`🍖${cost.food}`);
    if (cost.gold) parts.push(`🪙${cost.gold}`);
    if (cost.stone) parts.push(`🪨${cost.stone}`);
    return parts.join(' ');
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function findById(id) {
    return state.units.find(u => u.id === id)
      || state.buildings.find(b => b.id === id)
      || state.resources.find(r => r.id === id)
      || null;
  }

  function findNearestTC(team, x, y) {
    let best = null, bestD = Infinity;
    for (const b of state.buildings) {
      if (b.team === team && b.type === 'tc') {
        const d = dist(x, y, b.x, b.y);
        if (d < bestD) { bestD = d; best = b; }
      }
    }
    return best;
  }

  function addFloat(x, y, text, color = '#fff2a8') {
    state.fx.push({ kind: 'text', x, y, text, color, life: 1.1, maxLife: 1.1 });
  }

  function addRing(x, y, color = '#6df08a') {
    state.fx.push({ kind: 'ring', x, y, color, life: 0.45, maxLife: 0.45 });
  }

  function trainUnit(building, unitType) {
    const def = UNIT_DEFS[unitType];
    const pop = getPop(building.team);
    if (pop.used >= pop.max) {
      if (building.team === 'player') { sfx.error(); showToast('🏠 Потрібно більше Будинків для населення!'); }
      return false;
    }
    if (!canAfford(building.team, def.cost)) {
      if (building.team === 'player') { sfx.error(); showToast(`Недостатньо ресурсів (${costString(def.cost)})`); }
      return false;
    }
    spend(building.team, def.cost);
    const angle = Math.random() * Math.PI * 2;
    const sx = Math.max(30, Math.min(WORLD_W - 30, building.x + Math.cos(angle) * (building.w * 0.65 + 18)));
    const sy = Math.max(30, Math.min(WORLD_H - 30, building.y + Math.sin(angle) * (building.h * 0.65 + 18)));
    const u = createUnit(building.team, unitType, sx, sy);
    state.units.push(u);
    if (building.team === 'player') {
      sfx.order();
      addFloat(sx, sy - 14, `+1 ${def.name}`, '#9be3ff');
      updateHUD();
      renderCommands();
    }
    return true;
  }

  function advanceAge(team) {
    const bag = state[team];
    const cur = AGES[bag.age];
    if (!cur.nextCost) return;
    if (!canAfford(team, cur.nextCost)) {
      if (team === 'player') { sfx.error(); showToast(`Для наступної епохи потрібно: ${costString(cur.nextCost)}`); }
      return;
    }
    spend(team, cur.nextCost);
    bag.age++;
    // Upgrade existing combat units
    for (const u of state.units) {
      if (u.team === team && u.type !== 'villager') {
        const gain = AGES[bag.age].hpBonus - AGES[bag.age - 1].hpBonus;
        u.maxHp += gain;
        u.hp += gain;
      }
    }
    if (team === 'player') {
      sfx.ageUp();
      showToast(`🏛️ Нова епоха: ${AGES[bag.age].name}! Усі воїни стали сильнішими!`);
      updateHUD();
      renderCommands();
    }
  }

  // =========================================================
  // HUD & Command Deck Rendering
  // =========================================================
  function updateHUD() {
    if (!state) return;
    document.getElementById('res-wood').textContent = Math.floor(state.player.wood);
    document.getElementById('res-food').textContent = Math.floor(state.player.food);
    document.getElementById('res-gold').textContent = Math.floor(state.player.gold);
    document.getElementById('res-stone').textContent = Math.floor(state.player.stone);
    const pop = getPop('player');
    document.getElementById('res-pop').textContent = `${pop.used}/${pop.max}`;
    document.getElementById('age-label').textContent = AGES[state.player.age].name;
  }

  function getSelectedEntities() {
    const list = [];
    for (const id of state.selectedIds) {
      const e = findById(id);
      if (e && e.team === 'player') list.push(e);
    }
    return list;
  }

  function renderCommands() {
    if (!state) return;
    const sel = getSelectedEntities();
    const titleEl = document.getElementById('sel-title');
    const statsEl = document.getElementById('sel-stats');
    cmdGrid.innerHTML = '';

    const addBtn = (title, sub, onClick, disabled = false, active = false) => {
      const b = document.createElement('button');
      b.className = 'cmd-btn' + (active ? ' placing' : '');
      b.disabled = disabled;
      b.innerHTML = `<strong>${title}</strong><small>${sub}</small>`;
      b.addEventListener('click', onClick);
      cmdGrid.appendChild(b);
    };

    if (sel.length === 0) {
      titleEl.textContent = 'Нічого не обрано';
      statsEl.textContent = 'Клікніть по юніту чи будівлі або оберіть швидкі кнопки нижче.';
      addBtn('🏛️ До Ратуші', 'Вибрати базу', () => selectTownCenter());
      addBtn('👷 Вільний селянин', 'Знайти робітника', () => selectIdleVillager());
      addBtn('⚔️ Уся армія', 'Зібрати воїнів', () => selectAllArmy());
      return;
    }

    if (sel.length === 1 && sel[0].kind === 'building') {
      const b = sel[0];
      const def = BUILDING_DEFS[b.type];
      titleEl.textContent = `${def.icon} ${def.name}`;
      statsEl.textContent = `HP: ${Math.ceil(b.hp)}/${b.maxHp}` + (def.pop ? ` • Населення +${def.pop}` : '');

      if (b.type === 'tc') {
        addBtn('👷 Селянин', costString(UNIT_DEFS.villager.cost), () => trainUnit(b, 'villager'), !canAfford('player', UNIT_DEFS.villager.cost));
        const ageObj = AGES[state.player.age];
        if (ageObj.nextCost) {
          addBtn(`⬆️ ${AGES[state.player.age + 1].name.split(' ')[1]}`, costString(ageObj.nextCost), () => advanceAge('player'), !canAfford('player', ageObj.nextCost));
        } else {
          addBtn('👑 Макс. епоха', 'Імперська досягнута', () => {}, true);
        }
      } else if (b.type === 'barracks') {
        addBtn('🗡️ Мечник', costString(UNIT_DEFS.swordsman.cost), () => trainUnit(b, 'swordsman'), !canAfford('player', UNIT_DEFS.swordsman.cost));
      } else if (b.type === 'archery') {
        addBtn('🏹 Лучник', costString(UNIT_DEFS.archer.cost), () => trainUnit(b, 'archer'), !canAfford('player', UNIT_DEFS.archer.cost));
      } else if (b.type === 'stable') {
        addBtn('🐴 Лицар', costString(UNIT_DEFS.knight.cost), () => trainUnit(b, 'knight'), !canAfford('player', UNIT_DEFS.knight.cost));
      } else if (b.type === 'tower') {
        addBtn('🏹 Авто-оборона', `Шкода ${def.dmg} • Дальн. ${def.range}`, () => {}, true);
      }
      return;
    }

    // Units selected
    const hasVillager = sel.some(e => e.type === 'villager');
    if (sel.length === 1) {
      const u = sel[0];
      const def = UNIT_DEFS[u.type];
      const dmg = def.dmg + (u.type === 'villager' ? 0 : AGES[state.player.age].dmgBonus);
      titleEl.textContent = `${def.icon} ${def.name}`;
      statsEl.textContent = `HP: ${Math.ceil(u.hp)}/${u.maxHp} • Атака: ${dmg} • Стан: ${u.order}`;
    } else {
      titleEl.textContent = `Загін (${sel.length} юнітів)`;
      statsEl.textContent = 'ПКМ (або тап на сенсорі) — рух, збір ресурсів чи атака.';
    }

    if (hasVillager) {
      ['house', 'barracks', 'archery', 'stable', 'tower'].forEach(bt => {
        const bd = BUILDING_DEFS[bt];
        addBtn(
          `${bd.icon} ${bd.name}`,
          costString(bd.cost),
          () => {
            if (!canAfford('player', bd.cost)) { sfx.error(); showToast(`Потрібно: ${costString(bd.cost)}`); return; }
            placingType = (placingType === bt) ? null : bt;
            if (placingType) showToast(`Клікніть по вільній землі, щоб збудувати: ${bd.name}`);
            renderCommands();
          },
          !canAfford('player', bd.cost),
          placingType === bt
        );
      });
    } else {
      addBtn('⚔️ Атакувати базу', 'Похід на червоних', () => {
        const eTC = findNearestTC('enemy', sel[0].x, sel[0].y);
        if (eTC) issueOrder(eTC.x, eTC.y, eTC);
      });
      addBtn('🛡️ Захист бази', 'Повернутись до Ратуші', () => {
        const pTC = findNearestTC('player', sel[0].x, sel[0].y);
        if (pTC) issueOrder(pTC.x + 80, pTC.y - 60, null);
      });
    }
  }

  function selectTownCenter() {
    const tc = state.buildings.find(b => b.team === 'player' && b.type === 'tc');
    if (!tc) return;
    state.selectedIds = new Set([tc.id]);
    cam.x = tc.x - cam.w / 2;
    cam.y = tc.y - cam.h / 2;
    clampCam();
    sfx.select();
    renderCommands();
  }

  function selectIdleVillager() {
    const v = state.units.find(u => u.team === 'player' && u.type === 'villager' && u.order === 'idle')
      || state.units.find(u => u.team === 'player' && u.type === 'villager');
    if (!v) { showToast('У вас немає селян — найміть їх у Ратуші!'); return; }
    state.selectedIds = new Set([v.id]);
    cam.x = v.x - cam.w / 2;
    cam.y = v.y - cam.h / 2;
    clampCam();
    sfx.select();
    renderCommands();
  }

  function selectAllArmy() {
    const army = state.units.filter(u => u.team === 'player' && u.type !== 'villager');
    if (army.length === 0) { showToast('Поки немає воїнів — збудуйте Казарми!'); return; }
    state.selectedIds = new Set(army.map(u => u.id));
    sfx.select();
    renderCommands();
    showToast(`⚔️ Обрано ${army.length} воїнів!`);
  }

  document.getElementById('q-tc').addEventListener('click', selectTownCenter);
  document.getElementById('q-idle').addEventListener('click', selectIdleVillager);
  document.getElementById('q-army').addEventListener('click', selectAllArmy);
  document.getElementById('btn-restart').addEventListener('click', initGame);
  document.getElementById('btn-play-again').addEventListener('click', initGame);

  document.getElementById('btn-touch-mode').addEventListener('click', (e) => {
    touchMode = touchMode === 'auto' ? 'pan' : 'auto';
    e.target.textContent = touchMode === 'auto' ? '👆 Режим: Авто' : '✋ Режим: Камера';
    e.target.classList.toggle('active', touchMode === 'pan');
  });

  // =========================================================
  // Input Handling (Mouse + Touch + Keyboard + Minimap)
  // =========================================================
  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left + cam.x,
      y: clientY - rect.top + cam.y,
    };
  }

  function hitTest(wx, wy) {
    for (let i = state.units.length - 1; i >= 0; i--) {
      const u = state.units[i];
      if (dist(wx, wy, u.x, u.y) <= u.r + 7) return u;
    }
    for (let i = state.buildings.length - 1; i >= 0; i--) {
      const b = state.buildings[i];
      if (Math.abs(wx - b.x) <= b.w / 2 + 4 && Math.abs(wy - b.y) <= b.h / 2 + 4) return b;
    }
    for (let i = state.resources.length - 1; i >= 0; i--) {
      const r = state.resources[i];
      if (dist(wx, wy, r.x, r.y) <= r.r + 6) return r;
    }
    return null;
  }

  function tryPlaceBuilding(wx, wy) {
    const def = BUILDING_DEFS[placingType];
    if (!canAfford('player', def.cost)) {
      sfx.error();
      placingType = null;
      renderCommands();
      return;
    }
    if (wx < 50 || wx > WORLD_W - 50 || wy < 50 || wy > WORLD_H - 50) {
      sfx.error();
      showToast('Занадто близько до краю карти!');
      return;
    }
    // Prevent overlapping existing buildings
    for (const b of state.buildings) {
      if (Math.abs(wx - b.x) < (def.w + b.w) * 0.52 && Math.abs(wy - b.y) < (def.h + b.h) * 0.52) {
        sfx.error();
        showToast('Місце зайняте іншою будівлею!');
        return;
      }
    }
    spend('player', def.cost);
    const nb = createBuilding('player', placingType, wx, wy);
    state.buildings.push(nb);
    sfx.build();
    addFloat(wx, wy - 24, `${def.icon} Збудовано!`, '#7df799');
    placingType = null;
    state.selectedIds = new Set([nb.id]);
    updateHUD();
    renderCommands();
  }

  function issueOrder(wx, wy, target) {
    const units = getSelectedEntities().filter(e => e.kind === 'unit');
    if (units.length === 0) return;

    sfx.order();
    if (target && target.team === 'enemy') {
      addRing(target.x, target.y, '#ff5959');
      units.forEach(u => { u.order = 'attack'; u.targetId = target.id; });
    } else if (target && target.kind === 'resource') {
      addRing(target.x, target.y, '#f5d45e');
      units.forEach((u, i) => {
        if (u.type === 'villager') {
          u.order = 'gather';
          u.targetId = target.id;
        } else {
          u.order = 'move';
          u.tx = wx + ((i % 4) - 1.5) * 24;
          u.ty = wy + Math.floor(i / 4) * 24;
        }
      });
    } else {
      addRing(wx, wy, '#6df08a');
      const cols = Math.ceil(Math.sqrt(units.length));
      units.forEach((u, i) => {
        u.order = 'move';
        u.targetId = null;
        u.tx = Math.max(20, Math.min(WORLD_W - 20, wx + ((i % cols) - (cols - 1) / 2) * 28));
        u.ty = Math.max(20, Math.min(WORLD_H - 20, wy + (Math.floor(i / cols) - (cols - 1) / 2) * 28));
      });
    }
    renderCommands();
  }

  canvas.addEventListener('contextmenu', e => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    const w = screenToWorld(e.clientX, e.clientY);
    mouseWorld = w;

    if (placingType && e.button === 0) {
      tryPlaceBuilding(w.x, w.y);
      return;
    }
    if (placingType && e.button === 2) {
      placingType = null;
      renderCommands();
      return;
    }

    // Right click on desktop -> immediate order
    if (e.button === 2) {
      const hit = hitTest(w.x, w.y);
      issueOrder(w.x, w.y, hit);
      return;
    }

    // Middle click or Touch Pan mode -> pan camera
    if (e.button === 1 || (e.pointerType === 'touch' && touchMode === 'pan')) {
      panDrag = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y };
      return;
    }

    // Touch smart tap vs drag pan
    if (e.pointerType === 'touch') {
      panDrag = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false, w };
      return;
    }

    // Left click mouse -> start selection box
    dragBox = { x1: w.x, y1: w.y, x2: w.x, y2: w.y, sx: e.clientX, sy: e.clientY };
  });

  canvas.addEventListener('pointermove', (e) => {
    const w = screenToWorld(e.clientX, e.clientY);
    mouseWorld = w;

    if (panDrag) {
      const dx = e.clientX - panDrag.sx;
      const dy = e.clientY - panDrag.sy;
      if (Math.hypot(dx, dy) > 8) panDrag.moved = true;
      if (panDrag.moved || touchMode === 'pan') {
        cam.x = panDrag.cx - dx;
        cam.y = panDrag.cy - dy;
        clampCam();
      }
      return;
    }
    if (dragBox) {
      dragBox.x2 = w.x;
      dragBox.y2 = w.y;
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    const w = screenToWorld(e.clientX, e.clientY);

    if (panDrag) {
      const wasTap = !panDrag.moved && touchMode === 'auto';
      panDrag = null;
      if (wasTap) {
        const hit = hitTest(w.x, w.y);
        const selUnits = getSelectedEntities().filter(en => en.kind === 'unit');
        if (hit && hit.team === 'player') {
          state.selectedIds = new Set([hit.id]);
          sfx.select();
          renderCommands();
        } else if (selUnits.length > 0) {
          issueOrder(w.x, w.y, hit);
        } else {
          state.selectedIds.clear();
          renderCommands();
        }
      }
      return;
    }

    if (dragBox) {
      const moved = Math.hypot(e.clientX - dragBox.sx, e.clientY - dragBox.sy) > 8;
      if (moved) {
        const minX = Math.min(dragBox.x1, dragBox.x2);
        const maxX = Math.max(dragBox.x1, dragBox.x2);
        const minY = Math.min(dragBox.y1, dragBox.y2);
        const maxY = Math.max(dragBox.y1, dragBox.y2);
        const picked = state.units.filter(u => u.team === 'player' && u.x >= minX && u.x <= maxX && u.y >= minY && u.y <= maxY);
        if (picked.length > 0) {
          state.selectedIds = new Set(picked.map(u => u.id));
          sfx.select();
        } else {
          state.selectedIds.clear();
        }
      } else {
        const hit = hitTest(w.x, w.y);
        if (hit && hit.team === 'player') {
          state.selectedIds = new Set([hit.id]);
          sfx.select();
        } else {
          state.selectedIds.clear();
        }
      }
      dragBox = null;
      renderCommands();
    }
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Escape' && placingType) {
      placingType = null;
      renderCommands();
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  // Minimap click / drag camera jump
  let miniDown = false;
  function moveCamFromMini(e) {
    const rect = miniCanvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    cam.x = nx * WORLD_W - cam.w / 2;
    cam.y = ny * WORLD_H - cam.h / 2;
    clampCam();
  }
  miniCanvas.addEventListener('pointerdown', (e) => { miniDown = true; moveCamFromMini(e); });
  miniCanvas.addEventListener('pointermove', (e) => { if (miniDown) moveCamFromMini(e); });
  window.addEventListener('pointerup', () => { miniDown = false; });

  // =========================================================
  // Simulation Loop (Units, Combat, Towers, AI)
  // =========================================================
  function moveTowards(u, tx, ty, dt, stopDist = 6) {
    const dx = tx - u.x;
    const dy = ty - u.y;
    const d = Math.hypot(dx, dy);
    if (d <= stopDist) return true;
    const spd = UNIT_DEFS[u.type].speed;
    const step = Math.min(d, spd * dt);
    u.x += (dx / d) * step;
    u.y += (dy / d) * step;
    return false;
  }

  function findNearestEnemy(team, x, y, maxRange) {
    const foe = team === 'player' ? 'enemy' : 'player';
    let best = null, bestD = maxRange;
    for (const u of state.units) {
      if (u.team === foe) {
        const d = dist(x, y, u.x, u.y);
        if (d < bestD) { bestD = d; best = u; }
      }
    }
    if (best) return best;
    for (const b of state.buildings) {
      if (b.team === foe) {
        const d = dist(x, y, b.x, b.y) - b.w * 0.4;
        if (d < bestD) { bestD = d; best = b; }
      }
    }
    return best;
  }

  function damageTarget(target, dmg, attackerTeam) {
    target.hp -= dmg;
    if (target.hp <= 0) {
      if (target.kind === 'unit') {
        state.units = state.units.filter(u => u.id !== target.id);
      } else if (target.kind === 'building') {
        state.buildings = state.buildings.filter(b => b.id !== target.id);
        addFloat(target.x, target.y, '💥 Зруйновано!', '#ff8080');
        if (target.type === 'tc') {
          checkVictory();
        }
      }
      state.selectedIds.delete(target.id);
      updateHUD();
      renderCommands();
    }
  }

  function checkVictory() {
    const pTC = state.buildings.some(b => b.team === 'player' && b.type === 'tc');
    const eTC = state.buildings.some(b => b.team === 'enemy' && b.type === 'tc');
    if (!eTC && !state.over) {
      state.over = true;
      sfx.ageUp();
      document.getElementById('result-title').textContent = '🏆 ПЕРЕМОГА!';
      document.getElementById('result-text').textContent = `Ви зруйнували ворожу Ратушу за ${Math.floor(state.time)} сек. Ваша імперія перемогла!`;
      modalResult.classList.add('open');
    } else if (!pTC && !state.over) {
      state.over = true;
      sfx.horn();
      document.getElementById('result-title').textContent = '💀 ПОРАЗКА';
      document.getElementById('result-text').textContent = 'Ворог зруйнував вашу Ратушу. Спробуйте іншу стратегію та збудуйте Вежі!';
      modalResult.classList.add('open');
    }
  }

  function updateAI(dt) {
    const ai = state.enemy;
    // Passive trickle so AI remains competitive even if villager gets blocked
    ai.wood += 4.5 * dt;
    ai.food += 5.0 * dt;
    ai.gold += 3.0 * dt;

    ai.aiTimer -= dt;
    if (ai.aiTimer <= 0) {
      ai.aiTimer = 3.2;
      const eTC = state.buildings.find(b => b.team === 'enemy' && b.type === 'tc');
      if (!eTC) return;

      // Assign idle AI villagers to nearest resource
      for (const v of state.units) {
        if (v.team === 'enemy' && v.type === 'villager' && v.order === 'idle') {
          let bestR = null, bestD = Infinity;
          for (const r of state.resources) {
            const d = dist(v.x, v.y, r.x, r.y);
            if (d < bestD) { bestD = d; bestR = r; }
          }
          if (bestR) { v.order = 'gather'; v.targetId = bestR.id; }
        }
      }

      const pop = getPop('enemy');
      if (pop.used >= pop.max - 1 && canAfford('enemy', BUILDING_DEFS.house.cost)) {
        spend('enemy', BUILDING_DEFS.house.cost);
        state.buildings.push(createBuilding('enemy', 'house', eTC.x + (Math.random() - 0.5) * 260, eTC.y + 80 + Math.random() * 140));
      }

      const vCount = state.units.filter(u => u.team === 'enemy' && u.type === 'villager').length;
      if (vCount < 6 && canAfford('enemy', UNIT_DEFS.villager.cost)) {
        trainUnit(eTC, 'villager');
      }

      const hasArchery = state.buildings.some(b => b.team === 'enemy' && b.type === 'archery');
      if (!hasArchery && state.time > 25 && canAfford('enemy', BUILDING_DEFS.archery.cost)) {
        spend('enemy', BUILDING_DEFS.archery.cost);
        state.buildings.push(createBuilding('enemy', 'archery', eTC.x - 160, eTC.y + 150));
      }

      const hasStable = state.buildings.some(b => b.team === 'enemy' && b.type === 'stable');
      if (!hasStable && state.time > 65 && canAfford('enemy', BUILDING_DEFS.stable.cost)) {
        spend('enemy', BUILDING_DEFS.stable.cost);
        state.buildings.push(createBuilding('enemy', 'stable', eTC.x - 80, eTC.y + 200));
      }

      // Train military
      const bar = state.buildings.find(b => b.team === 'enemy' && b.type === 'barracks');
      const arc = state.buildings.find(b => b.team === 'enemy' && b.type === 'archery');
      const stb = state.buildings.find(b => b.team === 'enemy' && b.type === 'stable');
      const roll = Math.random();
      if (stb && roll < 0.35) trainUnit(stb, 'knight');
      else if (arc && roll < 0.68) trainUnit(arc, 'archer');
      else if (bar) trainUnit(bar, 'swordsman');

      if (state.time > 90 && ai.age < 1) advanceAge('enemy');
      if (state.time > 180 && ai.age < 2) advanceAge('enemy');
    }

    // Periodic raid waves
    ai.waveTimer -= dt;
    if (ai.waveTimer <= 0) {
      ai.waveTimer = Math.max(26, 46 - ai.waveNum * 2);
      const fighters = state.units.filter(u => u.team === 'enemy' && u.type !== 'villager');
      const pTC = findNearestTC('player', WORLD_W / 2, WORLD_H / 2);
      if (fighters.length >= 3 && pTC) {
        sfx.horn();
        showToast(`⚠️ Ворог (хвиля #${ai.waveNum}) йде в атаку на ваше королівство!`);
        ai.waveNum++;
        fighters.forEach(u => {
          u.order = 'attack';
          u.targetId = pTC.id;
        });
      }
    }
  }

  function update(dt) {
    if (!state || state.over) return;
    state.time += dt;

    // Keyboard camera pan
    const panSpd = 560 * dt;
    if (keys['KeyW'] || keys['ArrowUp']) cam.y -= panSpd;
    if (keys['KeyS'] || keys['ArrowDown']) cam.y += panSpd;
    if (keys['KeyA'] || keys['ArrowLeft']) cam.x -= panSpd;
    if (keys['KeyD'] || keys['ArrowRight']) cam.x += panSpd;
    clampCam();

    // Update units
    for (const u of [...state.units]) {
      if (u.atkTimer > 0) u.atkTimer -= dt;
      const def = UNIT_DEFS[u.type];

      if (u.order === 'move') {
        if (moveTowards(u, u.tx, u.ty, dt, 6)) u.order = 'idle';
      } else if (u.order === 'gather' && u.type === 'villager') {
        let res = state.resources.find(r => r.id === u.targetId);
        if (!res) {
          // Find nearby resource of same type
          let best = null, bestD = 260;
          for (const r of state.resources) {
            if (!u.carryType || r.type === u.carryType) {
              const d = dist(u.x, u.y, r.x, r.y);
              if (d < bestD) { bestD = d; best = r; }
            }
          }
          res = best;
          u.targetId = best ? best.id : null;
        }
        if (!res) { u.order = 'idle'; continue; }
        if (moveTowards(u, res.x, res.y, dt, res.r + u.r + 6)) {
          u.gatherTimer += dt;
          if (u.gatherTimer >= 1.1) {
            u.gatherTimer = 0;
            const take = Math.min(10, res.amount);
            res.amount -= take;
            u.carryType = res.type;
            u.carryAmt += take;
            if (res.amount <= 0) {
              state.resources = state.resources.filter(r => r.id !== res.id);
            }
            if (u.carryAmt >= 10 || res.amount <= 0) {
              u.order = 'return';
            }
          }
        }
      } else if (u.order === 'return' && u.type === 'villager') {
        const tc = findNearestTC(u.team, u.x, u.y);
        if (!tc) { u.order = 'idle'; continue; }
        if (moveTowards(u, tc.x, tc.y, dt, tc.w * 0.5 + u.r + 6)) {
          if (u.carryType && u.carryAmt > 0) {
            state[u.team][u.carryType] += u.carryAmt;
            if (u.team === 'player') {
              addFloat(tc.x, tc.y - 36, `+${u.carryAmt} ${RES_META[u.carryType].icon}`, '#fff2a8');
              updateHUD();
            }
            u.carryAmt = 0;
          }
          u.order = 'gather';
        }
      } else if (u.order === 'attack') {
        let tgt = findById(u.targetId);
        if (!tgt) {
          tgt = findNearestEnemy(u.team, u.x, u.y, 260);
          u.targetId = tgt ? tgt.id : null;
        }
        if (!tgt) { u.order = 'idle'; continue; }
        const extraR = tgt.kind === 'building' ? tgt.w * 0.45 : tgt.r;
        const d = dist(u.x, u.y, tgt.x, tgt.y);
        if (d > def.range + extraR) {
          moveTowards(u, tgt.x, tgt.y, dt, def.range + extraR - 4);
        } else if (u.atkTimer <= 0) {
          u.atkTimer = def.cd;
          const ageBonus = u.type === 'villager' ? 0 : AGES[state[u.team].age].dmgBonus;
          const dmg = def.dmg + ageBonus;
          if (def.ranged) {
            sfx.arrow();
            state.projectiles.push({ x: u.x, y: u.y, tx: tgt.x, ty: tgt.y, targetId: tgt.id, dmg, team: u.team, speed: 460 });
          } else {
            sfx.sword();
            damageTarget(tgt, dmg, u.team);
          }
        }
      } else if (u.order === 'idle' && u.type !== 'villager') {
        // Auto-engage enemies within aggro radius
        const foe = findNearestEnemy(u.team, u.x, u.y, 200);
        if (foe) { u.order = 'attack'; u.targetId = foe.id; }
      }
    }

    // Soft separation between units
    for (let i = 0; i < state.units.length; i++) {
      for (let j = i + 1; j < state.units.length; j++) {
        const a = state.units[i], b = state.units[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = a.r + b.r;
        if (d > 0.01 && d < minD) {
          const push = (minD - d) * 0.35;
          const nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }

    // Defensive Towers auto-fire
    for (const b of state.buildings) {
      if (b.type !== 'tower') continue;
      if (b.atkTimer > 0) b.atkTimer -= dt;
      if (b.atkTimer <= 0) {
        const def = BUILDING_DEFS.tower;
        const foe = findNearestEnemy(b.team, b.x, b.y, def.range);
        if (foe) {
          b.atkTimer = def.cd;
          sfx.arrow();
          state.projectiles.push({ x: b.x, y: b.y - 18, tx: foe.x, ty: foe.y, targetId: foe.id, dmg: def.dmg, team: b.team, speed: 520 });
        }
      }
    }

    // Projectiles
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      const tgt = findById(p.targetId);
      if (tgt) { p.tx = tgt.x; p.ty = tgt.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const d = Math.hypot(dx, dy);
      if (d <= p.speed * dt + 6) {
        if (tgt) damageTarget(tgt, p.dmg, p.team);
        state.projectiles.splice(i, 1);
      } else {
        p.x += (dx / d) * p.speed * dt;
        p.y += (dy / d) * p.speed * dt;
      }
    }

    // Floating FX
    for (let i = state.fx.length - 1; i >= 0; i--) {
      state.fx[i].life -= dt;
      if (state.fx[i].kind === 'text') state.fx[i].y -= 26 * dt;
      if (state.fx[i].life <= 0) state.fx.splice(i, 1);
    }

    updateAI(dt);
  }

  // =========================================================
  // Canvas Rendering
  // =========================================================
  function drawHPBar(x, y, w, hp, maxHp) {
    if (hp >= maxHp) return;
    const ratio = Math.max(0, hp / maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(x - w / 2, y, w, 5);
    ctx.fillStyle = ratio > 0.5 ? '#57e36b' : ratio > 0.25 ? '#f2c14e' : '#ff4d4d';
    ctx.fillRect(x - w / 2 + 1, y + 1, (w - 2) * ratio, 3);
  }

  function render() {
    if (!state) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // 1. Grass Battlefield Ground
    const bgGrad = ctx.createLinearGradient(0, 0, WORLD_W, WORLD_H);
    bgGrad.addColorStop(0, '#364d27');
    bgGrad.addColorStop(0.5, '#3e582b');
    bgGrad.addColorStop(1, '#2f4522');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Subtle dirt road connecting bases
    ctx.strokeStyle = 'rgba(138, 111, 72, 0.35)';
    ctx.lineWidth = 42;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(240, WORLD_H - 220);
    ctx.quadraticCurveTo(WORLD_W * 0.48, WORLD_H * 0.52, WORLD_W - 250, 210);
    ctx.stroke();

    // Grass tufts
    for (const d of state.decor) {
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.s, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Resources
    for (const r of state.resources) {
      if (r.type === 'wood') {
        ctx.fillStyle = '#4a3018';
        ctx.fillRect(r.x - 3, r.y + 2, 6, 12);
        ctx.fillStyle = '#1f5425';
        ctx.beginPath(); ctx.arc(r.x, r.y - 2, r.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2d7534';
        ctx.beginPath(); ctx.arc(r.x - 4, r.y - 6, r.r * 0.65, 0, Math.PI * 2); ctx.fill();
      } else if (r.type === 'gold') {
        ctx.fillStyle = '#916e1a';
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f5ca47';
        ctx.beginPath(); ctx.arc(r.x - 3, r.y - 3, r.r * 0.65, 0, Math.PI * 2); ctx.fill();
      } else if (r.type === 'stone') {
        ctx.fillStyle = '#6b7280';
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#adb5bd';
        ctx.beginPath(); ctx.arc(r.x - 3, r.y - 3, r.r * 0.6, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#265c29';
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d6336c';
        [-5, 4, -2, 6].forEach((ox, i) => {
          ctx.beginPath(); ctx.arc(r.x + ox, r.y + (i % 2 ? 4 : -4), 3.2, 0, Math.PI * 2); ctx.fill();
        });
      }
    }

    // 3. Buildings
    for (const b of state.buildings) {
      const isPlayer = b.team === 'player';
      const selected = state.selectedIds.has(b.id);
      const x = b.x - b.w / 2, y = b.y - b.h / 2;

      if (selected) {
        ctx.strokeStyle = '#6df08a';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x - 4, y - 4, b.w + 8, b.h + 8);
      }

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x + 6, y + 8, b.w, b.h);

      // Stone base
      ctx.fillStyle = '#8d816f';
      ctx.fillRect(x, y, b.w, b.h);
      ctx.strokeStyle = '#2c241b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, b.w, b.h);

      // Roof in team color
      ctx.fillStyle = isPlayer ? '#2356b5' : '#a82323';
      ctx.beginPath();
      ctx.moveTo(x - 4, y + b.h * 0.36);
      ctx.lineTo(b.x, y - 10);
      ctx.lineTo(x + b.w + 4, y + b.h * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Icon & label
      ctx.font = '20px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(BUILDING_DEFS[b.type].icon, b.x, b.y + 8);

      drawHPBar(b.x, y - 16, b.w, b.hp, b.maxHp);
    }

    // 4. Units
    for (const u of state.units) {
      const isPlayer = u.team === 'player';
      const selected = state.selectedIds.has(u.id);

      if (selected) {
        ctx.strokeStyle = '#6df08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(u.x, u.y + 5, u.r + 4, (u.r + 4) * 0.65, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + u.r * 0.7, u.r * 0.9, u.r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      // Body circle
      ctx.fillStyle = isPlayer ? '#2b67d6' : '#c92a2a';
      ctx.strokeStyle = '#f5deb3';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(u.x, u.y, u.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Unit glyph
      ctx.font = `${u.type === 'knight' ? 15 : 13}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(UNIT_DEFS[u.type].icon, u.x, u.y);

      drawHPBar(u.x, u.y - u.r - 8, u.r * 2.2, u.hp, u.maxHp);
    }

    // 5. Projectiles (Arrows)
    ctx.strokeStyle = '#fff1a8';
    ctx.lineWidth = 2;
    for (const p of state.projectiles) {
      const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - Math.cos(ang) * 12, p.y - Math.sin(ang) * 12);
      ctx.stroke();
    }

    // 6. Placement Ghost
    if (placingType) {
      const def = BUILDING_DEFS[placingType];
      ctx.fillStyle = 'rgba(109, 240, 138, 0.28)';
      ctx.strokeStyle = '#6df08a';
      ctx.lineWidth = 2;
      ctx.fillRect(mouseWorld.x - def.w / 2, mouseWorld.y - def.h / 2, def.w, def.h);
      ctx.strokeRect(mouseWorld.x - def.w / 2, mouseWorld.y - def.h / 2, def.w, def.h);
      ctx.font = '20px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.icon, mouseWorld.x, mouseWorld.y);
    }

    // 7. Click Rings & Floating Text
    for (const f of state.fx) {
      const alpha = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = alpha;
      if (f.kind === 'ring') {
        const rad = 6 + (1 - alpha) * 24;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.font = 'bold 12px Cinzel, serif';
        ctx.fillStyle = f.color;
        ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
    }

    // 8. Selection Box
    if (dragBox) {
      const x = Math.min(dragBox.x1, dragBox.x2);
      const y = Math.min(dragBox.y1, dragBox.y2);
      const w = Math.abs(dragBox.x2 - dragBox.x1);
      const h = Math.abs(dragBox.y2 - dragBox.y1);
      ctx.fillStyle = 'rgba(109, 240, 138, 0.14)';
      ctx.strokeStyle = '#6df08a';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    }

    ctx.restore();

    // 9. Minimap
    const mw = miniCanvas.width, mh = miniCanvas.height;
    const sx = mw / WORLD_W, sy = mh / WORLD_H;
    miniCtx.fillStyle = '#24381c';
    miniCtx.fillRect(0, 0, mw, mh);

    for (const r of state.resources) {
      miniCtx.fillStyle = RES_META[r.type].color;
      miniCtx.fillRect(r.x * sx - 1, r.y * sy - 1, 2.5, 2.5);
    }
    for (const b of state.buildings) {
      miniCtx.fillStyle = b.team === 'player' ? '#4d94ff' : '#ff4d4d';
      miniCtx.fillRect(b.x * sx - 3, b.y * sy - 3, 6, 6);
    }
    for (const u of state.units) {
      miniCtx.fillStyle = u.team === 'player' ? '#9be3ff' : '#ff9999';
      miniCtx.fillRect(u.x * sx - 1, u.y * sy - 1, 2.5, 2.5);
    }
    miniCtx.strokeStyle = '#fff2a8';
    miniCtx.lineWidth = 1.2;
    miniCtx.strokeRect(cam.x * sx, cam.y * sy, cam.w * sx, cam.h * sy);
  }

  function loop(ts) {
    const dt = Math.min(0.05, lastTime ? (ts - lastTime) / 1000 : 0.016);
    lastTime = ts;
    if (currentMode === 'rts') {
      update(dt);
      render();
    }
    requestAnimationFrame(loop);
  }
})();
