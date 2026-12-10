(() => {
  'use strict';

  const splash = document.getElementById('splash');
  const rtsView = document.getElementById('rts-view');
  const dosView = document.getElementById('dos-view');
  const dosFrame = document.getElementById('dos-frame');
  const btnModeRts = document.getElementById('btn-mode-rts');
  const btnModeDos = document.getElementById('btn-mode-dos');
  const modalEnd = document.getElementById('modal-end');

  let mode = null;
  let started = false;

  function openMode(m) {
    splash.classList.add('hidden');
    mode = m;
    if (m === 'rts') {
      dosView.classList.remove('active');
      rtsView.classList.add('active');
      btnModeRts.classList.add('active');
      btnModeDos.classList.remove('active');
      resize();
      if (!started) {
        started = true;
        initGame();
        requestAnimationFrame(loop);
      }
    } else {
      rtsView.classList.remove('active');
      dosView.classList.add('active');
      btnModeDos.classList.add('active');
      btnModeRts.classList.remove('active');
      if (dosFrame.src === 'about:blank') dosFrame.src = dosFrame.getAttribute('data-src');
    }
  }

  document.getElementById('start-rts').addEventListener('click', () => openMode('rts'));
  document.getElementById('start-dos').addEventListener('click', () => openMode('dos'));
  btnModeRts.addEventListener('click', () => openMode('rts'));
  btnModeDos.addEventListener('click', () => openMode('dos'));
  document.getElementById('btn-back-rts').addEventListener('click', () => openMode('rts'));
  document.getElementById('btn-fullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  // =========================================================
  // Audio (Musket crack, Cannon boom, Sabre clash)
  // =========================================================
  let soundOn = true;
  let audioCtx = null;
  document.getElementById('btn-sound').addEventListener('click', (e) => {
    soundOn = !soundOn;
    e.target.textContent = soundOn ? '🔊' : '🔇';
  });

  function noise(dur, freq, vol = 0.1) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const len = Math.floor(audioCtx.sampleRate * dur);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const flt = audioCtx.createBiquadFilter();
      flt.type = 'lowpass'; flt.frequency.value = freq;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      src.connect(flt); flt.connect(g); g.connect(audioCtx.destination);
      src.start();
    } catch (_) {}
  }

  function tone(f1, f2, dur, type = 'triangle', vol = 0.06) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f1, audioCtx.currentTime);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, f2), audioCtx.currentTime + dur);
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (_) {}
  }

  const sfx = {
    select: () => tone(520, 680, 0.06, 'sine', 0.045),
    order: () => tone(360, 490, 0.07, 'triangle', 0.05),
    build: () => { tone(190, 110, 0.09, 'square', 0.05); setTimeout(() => tone(270, 150, 0.08, 'square', 0.05), 80); },
    musket: () => noise(0.11, 1800, 0.09),
    cannon: () => noise(0.32, 360, 0.18),
    sabre: () => tone(380 + Math.random() * 140, 150, 0.07, 'sawtooth', 0.045),
    horn: () => { tone(230, 240, 0.25, 'sawtooth', 0.065); setTimeout(() => tone(310, 300, 0.35, 'sawtooth', 0.065), 210); },
    century: () => [261, 329, 392, 523].forEach((f, i) => setTimeout(() => tone(f, f * 1.03, 0.24, 'triangle', 0.075), i * 100)),
    err: () => tone(150, 110, 0.12, 'sawtooth', 0.05),
  };

  // =========================================================
  // Definitions (Authentic Cossacks 6-Resource System)
  // =========================================================
  const WORLD_W = 1900;
  const WORLD_H = 1250;

  const BUILDINGS = {
    sich:     { name: 'Січ (Центр)',    icon: '🏰', w: 92, h: 78, hp: 1200, pop: 16, cost: { wood: 300, stone: 150 } },
    house:    { name: 'Хата',           icon: '🏠', w: 46, h: 42, hp: 260,  pop: 8,  cost: { wood: 40 } },
    mill:     { name: 'Млин (+Їжа)',    icon: '🌾', w: 58, h: 58, hp: 320,  pop: 0,  cost: { wood: 90, stone: 40 } },
    mine:     { name: 'Шахта (+Руди)',  icon: '⛏️', w: 62, h: 54, hp: 380,  pop: 0,  cost: { wood: 110, stone: 60 } },
    barracks: { name: 'Казарма',        icon: '⚔️', w: 72, h: 62, hp: 520,  pop: 0,  cost: { wood: 130, stone: 50 } },
    stable:   { name: 'Стайня',         icon: '🐎', w: 74, h: 62, hp: 520,  pop: 0,  cost: { wood: 150, gold: 40 } },
    depot:    { name: 'Арт-депо',       icon: '💣', w: 76, h: 64, hp: 560,  pop: 0,  cost: { wood: 160, stone: 90, iron: 60 } },
  };

  const UNITS = {
    peasant:  { name: 'Селянин',         icon: '👷', r: 10, hp: 45,  speed: 86,  dmg: 4,  range: 22,  cd: 1.0,  cost: { food: 40 } },
    pikeman:  { name: 'Списник',         icon: '🔱', r: 11, hp: 95,  speed: 92,  dmg: 13, range: 28,  cd: 0.85, cost: { food: 45, wood: 25, iron: 10 } },
    serdiuk:  { name: 'Сердюк (Мушкет)', icon: '🔫', r: 11, hp: 72,  speed: 94,  dmg: 22, range: 195, cd: 1.35, cost: { food: 50, gold: 25, iron: 15, coal: 15 }, musket: true },
    cossack:  { name: 'Реєстровий кінь', icon: '🐴', r: 14, hp: 155, speed: 142, dmg: 21, range: 30,  cd: 0.85, cost: { food: 70, gold: 55, iron: 20 } },
    cannon:   { name: 'Гармата',         icon: '💣', r: 16, hp: 140, speed: 54,  dmg: 52, range: 310, cd: 2.8,  cost: { wood: 120, iron: 90, coal: 70, gold: 60 }, cannon: true, splash: 65 },
  };

  const RES_INFO = {
    wood:  { icon: '🌲', color: '#265c28' },
    food:  { icon: '🌾', color: '#d4a72c' },
    stone: { icon: '🪨', color: '#8f96a3' },
    gold:  { icon: '🪙', color: '#f0c44d' },
  };

  const canvas = document.getElementById('cossacks-canvas');
  const ctx = canvas.getContext('2d');
  const mini = document.getElementById('cossacks-mini');
  const mctx = mini.getContext('2d');
  const wrap = document.getElementById('c-wrap');
  const cmdGrid = document.getElementById('cmd-grid');
  const toastEl = document.getElementById('c-toast');

  let st = null, nid = 1, lastTs = 0, toastTm = null;
  const cam = { x: 0, y: 0, w: 800, h: 500 };
  const keys = {};
  let dragBox = null, panDrag = null, placing = null, touchMode = 'auto';
  let mouseW = { x: 400, y: 400 };

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTm);
    toastTm = setTimeout(() => toastEl.classList.remove('show'), 3000);
  }

  function resize() {
    const r = wrap.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    canvas.width = r.width; canvas.height = r.height;
    cam.w = r.width; cam.h = r.height;
    clampCam();
  }
  window.addEventListener('resize', resize);

  function clampCam() {
    cam.x = Math.max(0, Math.min(Math.max(0, WORLD_W - cam.w), cam.x));
    cam.y = Math.max(0, Math.min(Math.max(0, WORLD_H - cam.h), cam.y));
  }

  function mkB(team, type, x, y) {
    const d = BUILDINGS[type];
    return { id: nid++, kind: 'building', team, type, x, y, w: d.w, h: d.h, hp: d.hp, maxHp: d.hp };
  }

  function mkU(team, type, x, y) {
    const d = UNITS[type];
    const cBonus = st && st[team].century === 18 && type !== 'peasant' ? 28 : 0;
    return {
      id: nid++, kind: 'unit', team, type, x, y, r: d.r,
      hp: d.hp + cBonus, maxHp: d.hp + cBonus,
      order: 'idle', tx: x, ty: y, targetId: null,
      carryType: null, carryAmt: 0, gTimer: 0, atkCd: 0,
    };
  }

  function addRes(type, cx, cy, count, spread, amt) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = 16 + Math.random() * spread;
      st.resources.push({
        id: nid++, kind: 'resource', type,
        x: Math.max(40, Math.min(WORLD_W - 40, cx + Math.cos(a) * dist)),
        y: Math.max(40, Math.min(WORLD_H - 40, cy + Math.sin(a) * dist)),
        r: type === 'wood' ? 18 : 16, amount: amt,
      });
    }
  }

  function initGame() {
    nid = 1; placing = null; modalEnd.classList.remove('open');
    st = {
      time: 0, over: false, ecoTick: 0,
      player: { wood: 320, food: 320, stone: 200, gold: 180, iron: 160, coal: 160, century: 17 },
      enemy:  { wood: 320, food: 320, stone: 200, gold: 180, iron: 160, coal: 160, century: 17, aiCd: 2.5, waveCd: 40, wave: 1 },
      buildings: [], units: [], resources: [], projectiles: [], fx: [], selected: new Set(),
    };

    // Player Sich (bottom-left)
    const pSich = mkB('player', 'sich', 250, WORLD_H - 230);
    st.buildings.push(pSich, mkB('player', 'mill', 120, WORLD_H - 130));
    for (let i = 0; i < 4; i++) st.units.push(mkU('player', 'peasant', 210 + i * 28, WORLD_H - 140));
    st.units.push(mkU('player', 'serdiuk', 350, WORLD_H - 190));
    st.units.push(mkU('player', 'serdiuk', 375, WORLD_H - 165));

    // Enemy Empire (top-right)
    const eSich = mkB('enemy', 'sich', WORLD_W - 260, 220);
    st.buildings.push(eSich, mkB('enemy', 'barracks', WORLD_W - 370, 310), mkB('enemy', 'mill', WORLD_W - 140, 140), mkB('enemy', 'mine', WORLD_W - 150, 300));
    for (let i = 0; i < 4; i++) st.units.push(mkU('enemy', 'peasant', WORLD_W - 300 + i * 26, 135));
    st.units.push(mkU('enemy', 'pikeman', WORLD_W - 380, 370), mkU('enemy', 'serdiuk', WORLD_W - 340, 380));

    // Resources
    addRes('wood', 110, WORLD_H - 360, 10, 58, 180);
    addRes('stone', 430, WORLD_H - 120, 5, 34, 220);
    addRes('gold', 450, WORLD_H - 340, 5, 36, 260);
    addRes('wood', WORLD_W - 120, 410, 10, 58, 180);
    addRes('stone', WORLD_W - 440, 130, 5, 34, 220);
    addRes('gold', WORLD_W * 0.5, WORLD_H * 0.5, 6, 48, 340);
    addRes('wood', WORLD_W * 0.6, WORLD_H * 0.68, 9, 60, 200);
    addRes('stone', WORLD_W * 0.38, WORLD_H * 0.36, 5, 42, 240);

    cam.x = 0; cam.y = Math.max(0, WORLD_H - cam.h); clampCam();
    st.selected.add(pSich.id);
    updateHUD(); renderCmds();
    toast('🇺🇦 За Січ! Збудуйте Шахту, Казарму, Арт-депо та розгроміть ворога!');
  }

  function getPop(team) {
    const used = st.units.filter(u => u.team === team).length;
    const max = Math.min(80, st.buildings.filter(b => b.team === team).reduce((a, b) => a + (BUILDINGS[b.type].pop || 0), 0));
    return { used, max };
  }

  function canAfford(team, c) {
    const b = st[team];
    return (!c.wood || b.wood >= c.wood) && (!c.food || b.food >= c.food) && (!c.stone || b.stone >= c.stone)
      && (!c.gold || b.gold >= c.gold) && (!c.iron || b.iron >= c.iron) && (!c.coal || b.coal >= c.coal);
  }
  function spend(team, c) {
    const b = st[team];
    for (const k of ['wood', 'food', 'stone', 'gold', 'iron', 'coal']) if (c[k]) b[k] -= c[k];
  }
  function costTxt(c) {
    const map = { wood: '🪵', food: '🌾', stone: '🪨', gold: '🪙', iron: '⛓️', coal: '⚫' };
    return Object.entries(c).map(([k, v]) => `${map[k]}${v}`).join(' ');
  }

  function byId(id) {
    return st.units.find(u => u.id === id) || st.buildings.find(b => b.id === id) || st.resources.find(r => r.id === id) || null;
  }
  function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
  function addFx(obj) { st.fx.push(obj); }

  function train(b, utype) {
    const d = UNITS[utype];
    const pop = getPop(b.team);
    if (pop.used >= pop.max) { if (b.team === 'player') { sfx.err(); toast('🏠 Збудуйте більше Хат для козаків!'); } return false; }
    if (!canAfford(b.team, d.cost)) { if (b.team === 'player') { sfx.err(); toast(`Потрібно: ${costTxt(d.cost)}`); } return false; }
    spend(b.team, d.cost);
    const ang = Math.random() * Math.PI * 2;
    const sx = Math.max(30, Math.min(WORLD_W - 30, b.x + Math.cos(ang) * (b.w * 0.65 + 18)));
    const sy = Math.max(30, Math.min(WORLD_H - 30, b.y + Math.sin(ang) * (b.h * 0.65 + 18)));
    st.units.push(mkU(b.team, utype, sx, sy));
    if (b.team === 'player') {
      sfx.order();
      addFx({ kind: 'text', x: sx, y: sy - 14, text: `+1 ${d.name}`, color: '#ffe899', life: 1.0, maxLife: 1.0 });
      updateHUD(); renderCmds();
    }
    return true;
  }

  function upgradeCentury(team) {
    if (st[team].century >= 18) return;
    const cost = { food: 450, gold: 300, iron: 200 };
    if (!canAfford(team, cost)) { if (team === 'player') { sfx.err(); toast(`Для XVIII ст. потрібно: ${costTxt(cost)}`); } return; }
    spend(team, cost);
    st[team].century = 18;
    st.units.forEach(u => { if (u.team === team && u.type !== 'peasant') { u.maxHp += 28; u.hp += 28; } });
    if (team === 'player') {
      sfx.century();
      toast('🏛️ Настало XVIII століття! Усі козаки й гармати отримали бойовий бонус!');
      updateHUD(); renderCmds();
    }
  }

  function updateHUD() {
    if (!st) return;
    const p = st.player;
    document.getElementById('r-wood').textContent = Math.floor(p.wood);
    document.getElementById('r-food').textContent = Math.floor(p.food);
    document.getElementById('r-stone').textContent = Math.floor(p.stone);
    document.getElementById('r-gold').textContent = Math.floor(p.gold);
    document.getElementById('r-iron').textContent = Math.floor(p.iron);
    document.getElementById('r-coal').textContent = Math.floor(p.coal);
    const pop = getPop('player');
    document.getElementById('r-pop').textContent = `${pop.used}/${pop.max}`;
    document.getElementById('century-lbl').textContent = st.player.century === 18 ? 'XVIII століття' : 'XVII століття';
  }

  function getSel() {
    return [...st.selected].map(byId).filter(e => e && e.team === 'player');
  }

  function renderCmds() {
    if (!st) return;
    const sel = getSel();
    const title = document.getElementById('sel-title');
    const desc = document.getElementById('sel-desc');
    cmdGrid.innerHTML = '';

    const add = (t, s, fn, dis = false, act = false) => {
      const btn = document.createElement('button');
      btn.className = 'cmd-btn' + (act ? ' placing' : '');
      btn.disabled = dis;
      btn.innerHTML = `<strong>${t}</strong><small>${s}</small>`;
      btn.addEventListener('click', fn);
      cmdGrid.appendChild(btn);
    };

    if (sel.length === 0) {
      title.textContent = 'Запорозька Січ';
      desc.textContent = 'Оберіть селянина, козака чи будівлю.';
      add('🏰 До Січі', 'Головний штаб', selectSich);
      add('👷 Селянин', 'Знайти робітника', selectIdle);
      add('⚔️ Усе військо', 'Зібрати козаків', selectArmy);
      return;
    }

    if (sel.length === 1 && sel[0].kind === 'building') {
      const b = sel[0], d = BUILDINGS[b.type];
      title.textContent = `${d.icon} ${d.name}`;
      desc.textContent = `HP: ${Math.ceil(b.hp)}/${b.maxHp}` + (b.type === 'mill' ? ' • +12🌾/сек' : b.type === 'mine' ? ' • +7🪙+6⛓️+6⚫/сек' : '');
      if (b.type === 'sich') {
        add('👷 Селянин', costTxt(UNITS.peasant.cost), () => train(b, 'peasant'), !canAfford('player', UNITS.peasant.cost));
        if (st.player.century < 18) {
          add('⬆️ XVIII століття', '🌾450 🪙300 ⛓️200', () => upgradeCentury('player'), !canAfford('player', { food: 450, gold: 300, iron: 200 }));
        } else {
          add('👑 XVIII століття', 'Досягнуто!', () => {}, true);
        }
      } else if (b.type === 'barracks') {
        add('🔱 Списник', costTxt(UNITS.pikeman.cost), () => train(b, 'pikeman'), !canAfford('player', UNITS.pikeman.cost));
        add('🔫 Сердюк', costTxt(UNITS.serdiuk.cost), () => train(b, 'serdiuk'), !canAfford('player', UNITS.serdiuk.cost));
      } else if (b.type === 'stable') {
        add('🐴 Реєстровий', costTxt(UNITS.cossack.cost), () => train(b, 'cossack'), !canAfford('player', UNITS.cossack.cost));
      } else if (b.type === 'depot') {
        add('💣 Гармата', costTxt(UNITS.cannon.cost), () => train(b, 'cannon'), !canAfford('player', UNITS.cannon.cost));
      }
      return;
    }

    const hasPeasant = sel.some(e => e.type === 'peasant');
    title.textContent = sel.length === 1 ? `${UNITS[sel[0].type].icon} ${UNITS[sel[0].type].name}` : `Загін (${sel.length} козаків)`;
    desc.textContent = hasPeasant ? 'Оберіть будівлю або ПКМ по лісу/каменю/золоту.' : 'ПКМ по землі — марш, по ворогу — залп і атака!';

    if (hasPeasant) {
      ['house', 'mill', 'mine', 'barracks', 'stable', 'depot'].forEach(bt => {
        const bd = BUILDINGS[bt];
        add(`${bd.icon} ${bd.name}`, costTxt(bd.cost), () => {
          if (!canAfford('player', bd.cost)) { sfx.err(); toast(`Потрібно: ${costTxt(bd.cost)}`); return; }
          placing = placing === bt ? null : bt;
          if (placing) toast(`Клікніть по вільній землі, щоб звести: ${bd.name}`);
          renderCmds();
        }, !canAfford('player', bd.cost), placing === bt);
      });
    } else {
      add('⚔️ В наступ на ворога!', 'Штурм ворожої бази', () => {
        const eSich = st.buildings.find(b => b.team === 'enemy' && b.type === 'sich');
        if (eSich) issueOrder(eSich.x, eSich.y, eSich);
      });
      add('🛡️ Захист Січі', 'Повернутися до табору', () => {
        const pSich = st.buildings.find(b => b.team === 'player' && b.type === 'sich');
        if (pSich) issueOrder(pSich.x + 110, pSich.y - 70, null);
      });
    }
  }

  function selectSich() {
    const b = st.buildings.find(x => x.team === 'player' && x.type === 'sich');
    if (!b) return;
    st.selected = new Set([b.id]); cam.x = b.x - cam.w / 2; cam.y = b.y - cam.h / 2; clampCam(); sfx.select(); renderCmds();
  }
  function selectIdle() {
    const v = st.units.find(u => u.team === 'player' && u.type === 'peasant' && u.order === 'idle') || st.units.find(u => u.team === 'player' && u.type === 'peasant');
    if (!v) return toast('Найміть селян у Січі!');
    st.selected = new Set([v.id]); cam.x = v.x - cam.w / 2; cam.y = v.y - cam.h / 2; clampCam(); sfx.select(); renderCmds();
  }
  function selectArmy() {
    const a = st.units.filter(u => u.team === 'player' && u.type !== 'peasant');
    if (!a.length) return toast('Збудуйте Казарму й найміть Сердюків!');
    st.selected = new Set(a.map(u => u.id)); sfx.select(); renderCmds(); toast(`⚔️ Обрано ${a.length} козаків!`);
  }

  document.getElementById('q-sich').addEventListener('click', selectSich);
  document.getElementById('q-idle').addEventListener('click', selectIdle);
  document.getElementById('q-army').addEventListener('click', selectArmy);
  document.getElementById('btn-restart').addEventListener('click', initGame);
  document.getElementById('btn-again').addEventListener('click', initGame);
  document.getElementById('btn-touch-mode').addEventListener('click', (e) => {
    touchMode = touchMode === 'auto' ? 'pan' : 'auto';
    e.target.textContent = touchMode === 'auto' ? '👆 Режим: Авто' : '✋ Режим: Камера';
    e.target.classList.toggle('active', touchMode === 'pan');
  });

  // =========================================================
  // Input Handling
  // =========================================================
  function s2w(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return { x: cx - r.left + cam.x, y: cy - r.top + cam.y };
  }
  function hit(wx, wy) {
    for (let i = st.units.length - 1; i >= 0; i--) if (dist(wx, wy, st.units[i].x, st.units[i].y) <= st.units[i].r + 7) return st.units[i];
    for (let i = st.buildings.length - 1; i >= 0; i--) {
      const b = st.buildings[i];
      if (Math.abs(wx - b.x) <= b.w / 2 + 4 && Math.abs(wy - b.y) <= b.h / 2 + 4) return b;
    }
    for (let i = st.resources.length - 1; i >= 0; i--) if (dist(wx, wy, st.resources[i].x, st.resources[i].y) <= st.resources[i].r + 6) return st.resources[i];
    return null;
  }

  function placeBuilding(wx, wy) {
    const d = BUILDINGS[placing];
    if (!canAfford('player', d.cost)) { sfx.err(); placing = null; renderCmds(); return; }
    for (const b of st.buildings) {
      if (Math.abs(wx - b.x) < (d.w + b.w) * 0.52 && Math.abs(wy - b.y) < (d.h + b.h) * 0.52) {
        sfx.err(); toast('Місце зайняте!'); return;
      }
    }
    spend('player', d.cost);
    const nb = mkB('player', placing, Math.max(50, Math.min(WORLD_W - 50, wx)), Math.max(50, Math.min(WORLD_H - 50, wy)));
    st.buildings.push(nb);
    sfx.build();
    addFx({ kind: 'text', x: nb.x, y: nb.y - 26, text: `${d.icon} Зведено!`, color: '#7df799', life: 1.0, maxLife: 1.0 });
    placing = null; st.selected = new Set([nb.id]);
    updateHUD(); renderCmds();
  }

  function issueOrder(wx, wy, tgt) {
    const units = getSel().filter(e => e.kind === 'unit');
    if (!units.length) return;
    sfx.order();
    if (tgt && tgt.team === 'enemy') {
      addFx({ kind: 'ring', x: tgt.x, y: tgt.y, color: '#ff5252', life: 0.45, maxLife: 0.45 });
      units.forEach(u => { u.order = 'attack'; u.targetId = tgt.id; });
    } else if (tgt && tgt.kind === 'resource') {
      addFx({ kind: 'ring', x: tgt.x, y: tgt.y, color: '#f0c44d', life: 0.45, maxLife: 0.45 });
      units.forEach((u, i) => {
        if (u.type === 'peasant') { u.order = 'gather'; u.targetId = tgt.id; }
        else { u.order = 'move'; u.tx = wx + ((i % 4) - 1.5) * 24; u.ty = wy + Math.floor(i / 4) * 24; }
      });
    } else {
      addFx({ kind: 'ring', x: wx, y: wy, color: '#6df08a', life: 0.45, maxLife: 0.45 });
      const cols = Math.ceil(Math.sqrt(units.length));
      units.forEach((u, i) => {
        u.order = 'move'; u.targetId = null;
        u.tx = Math.max(25, Math.min(WORLD_W - 25, wx + ((i % cols) - (cols - 1) / 2) * 28));
        u.ty = Math.max(25, Math.min(WORLD_H - 25, wy + (Math.floor(i / cols) - (cols - 1) / 2) * 28));
      });
    }
    renderCmds();
  }

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    const w = s2w(e.clientX, e.clientY); mouseW = w;
    if (placing && e.button === 0) return placeBuilding(w.x, w.y);
    if (placing && e.button === 2) { placing = null; renderCmds(); return; }
    if (e.button === 2) return issueOrder(w.x, w.y, hit(w.x, w.y));
    if (e.button === 1 || (e.pointerType === 'touch' && touchMode === 'pan')) {
      panDrag = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y }; return;
    }
    if (e.pointerType === 'touch') { panDrag = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false }; return; }
    dragBox = { x1: w.x, y1: w.y, x2: w.x, y2: w.y, sx: e.clientX, sy: e.clientY };
  });

  canvas.addEventListener('pointermove', (e) => {
    const w = s2w(e.clientX, e.clientY); mouseW = w;
    if (panDrag) {
      const dx = e.clientX - panDrag.sx, dy = e.clientY - panDrag.sy;
      if (Math.hypot(dx, dy) > 8) panDrag.moved = true;
      if (panDrag.moved || touchMode === 'pan') { cam.x = panDrag.cx - dx; cam.y = panDrag.cy - dy; clampCam(); }
      return;
    }
    if (dragBox) { dragBox.x2 = w.x; dragBox.y2 = w.y; }
  });

  canvas.addEventListener('pointerup', (e) => {
    const w = s2w(e.clientX, e.clientY);
    if (panDrag) {
      const tap = !panDrag.moved && touchMode === 'auto';
      panDrag = null;
      if (tap) {
        const h = hit(w.x, w.y);
        if (h && h.team === 'player') { st.selected = new Set([h.id]); sfx.select(); renderCmds(); }
        else if (getSel().some(x => x.kind === 'unit')) issueOrder(w.x, w.y, h);
        else { st.selected.clear(); renderCmds(); }
      }
      return;
    }
    if (dragBox) {
      const moved = Math.hypot(e.clientX - dragBox.sx, e.clientY - dragBox.sy) > 8;
      if (moved) {
        const x1 = Math.min(dragBox.x1, dragBox.x2), x2 = Math.max(dragBox.x1, dragBox.x2);
        const y1 = Math.min(dragBox.y1, dragBox.y2), y2 = Math.max(dragBox.y1, dragBox.y2);
        const picked = st.units.filter(u => u.team === 'player' && u.x >= x1 && u.x <= x2 && u.y >= y1 && u.y <= y2);
        st.selected = new Set(picked.map(u => u.id));
        if (picked.length) sfx.select();
      } else {
        const h = hit(w.x, w.y);
        if (h && h.team === 'player') { st.selected = new Set([h.id]); sfx.select(); }
        else st.selected.clear();
      }
      dragBox = null; renderCmds();
    }
  });

  window.addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Escape' && placing) { placing = null; renderCmds(); } });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  let mDown = false;
  function jumpMini(e) {
    const r = mini.getBoundingClientRect();
    cam.x = ((e.clientX - r.left) / r.width) * WORLD_W - cam.w / 2;
    cam.y = ((e.clientY - r.top) / r.height) * WORLD_H - cam.h / 2;
    clampCam();
  }
  mini.addEventListener('pointerdown', (e) => { mDown = true; jumpMini(e); });
  mini.addEventListener('pointermove', (e) => { if (mDown) jumpMini(e); });
  window.addEventListener('pointerup', () => { mDown = false; });

  // =========================================================
  // Simulation (Economy, Musket Volleys, Cannon Splash, AI)
  // =========================================================
  function moveTo(u, tx, ty, dt, stop = 6) {
    const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
    if (d <= stop) return true;
    const step = Math.min(d, UNITS[u.type].speed * dt);
    u.x += (dx / d) * step; u.y += (dy / d) * step;
    return false;
  }

  function nearestFoe(team, x, y, maxR) {
    const foe = team === 'player' ? 'enemy' : 'player';
    let best = null, bd = maxR;
    for (const u of st.units) if (u.team === foe) { const d = dist(x, y, u.x, u.y); if (d < bd) { bd = d; best = u; } }
    if (best) return best;
    for (const b of st.buildings) if (b.team === foe) { const d = dist(x, y, b.x, b.y) - b.w * 0.4; if (d < bd) { bd = d; best = b; } }
    return best;
  }

  function dealDmg(tgt, dmg) {
    tgt.hp -= dmg;
    if (tgt.hp <= 0) {
      if (tgt.kind === 'unit') st.units = st.units.filter(u => u.id !== tgt.id);
      else {
        st.buildings = st.buildings.filter(b => b.id !== tgt.id);
        addFx({ kind: 'blast', x: tgt.x, y: tgt.y, r: 44, life: 0.45, maxLife: 0.45 });
        if (tgt.type === 'sich') checkEnd();
      }
      st.selected.delete(tgt.id);
      updateHUD(); renderCmds();
    }
  }

  function checkEnd() {
    const pOk = st.buildings.some(b => b.team === 'player' && b.type === 'sich');
    const eOk = st.buildings.some(b => b.team === 'enemy' && b.type === 'sich');
    if (!eOk && !st.over) {
      st.over = true; sfx.century();
      document.getElementById('end-title').textContent = '🏆 СЛАВА ЗАПОРОЗЬКІЙ СІЧІ!';
      document.getElementById('end-text').textContent = `Ворожий штаб зруйновано за ${Math.floor(st.time)} сек! Козацьке військо здобуло перемогу!`;
      modalEnd.classList.add('open');
    } else if (!pOk && !st.over) {
      st.over = true; sfx.horn();
      document.getElementById('end-title').textContent = '💀 СІЧ ВПАЛА';
      document.getElementById('end-text').textContent = 'Ворог прорвав оборону. Зведіть більше Сердюків і Гармат у наступній битві!';
      modalEnd.classList.add('open');
    }
  }

  function update(dt) {
    if (!st || st.over) return;
    st.time += dt;

    const pSpd = 560 * dt;
    if (keys['KeyW'] || keys['ArrowUp']) cam.y -= pSpd;
    if (keys['KeyS'] || keys['ArrowDown']) cam.y += pSpd;
    if (keys['KeyA'] || keys['ArrowLeft']) cam.x -= pSpd;
    if (keys['KeyD'] || keys['ArrowRight']) cam.x += pSpd;
    clampCam();

    // Mill & Mine passive resource ticks (authentic Cossacks!)
    st.ecoTick += dt;
    if (st.ecoTick >= 1.0) {
      st.ecoTick -= 1.0;
      for (const b of st.buildings) {
        if (b.type === 'mill') st[b.team].food += 12;
        if (b.type === 'mine') { st[b.team].gold += 7; st[b.team].iron += 6; st[b.team].coal += 6; }
      }
      updateHUD();
    }

    // Units update
    for (const u of [...st.units]) {
      if (u.atkCd > 0) u.atkCd -= dt;
      const d = UNITS[u.type];

      if (u.order === 'move') {
        if (moveTo(u, u.tx, u.ty, dt, 6)) u.order = 'idle';
      } else if (u.order === 'gather' && u.type === 'peasant') {
        let r = st.resources.find(x => x.id === u.targetId);
        if (!r) {
          let best = null, bd = 280;
          for (const x of st.resources) { const dd = dist(u.x, u.y, x.x, x.y); if (dd < bd) { bd = dd; best = x; } }
          r = best; u.targetId = best ? best.id : null;
        }
        if (!r) { u.order = 'idle'; continue; }
        if (moveTo(u, r.x, r.y, dt, r.r + u.r + 6)) {
          u.gTimer += dt;
          if (u.gTimer >= 1.0) {
            u.gTimer = 0;
            const take = Math.min(12, r.amount);
            r.amount -= take; u.carryType = r.type; u.carryAmt += take;
            if (r.amount <= 0) st.resources = st.resources.filter(x => x.id !== r.id);
            if (u.carryAmt >= 12 || r.amount <= 0) u.order = 'return';
          }
        }
      } else if (u.order === 'return' && u.type === 'peasant') {
        const sich = st.buildings.find(b => b.team === u.team && b.type === 'sich');
        if (!sich) { u.order = 'idle'; continue; }
        if (moveTo(u, sich.x, sich.y, dt, sich.w * 0.55 + u.r + 6)) {
          if (u.carryType && u.carryAmt > 0) {
            st[u.team][u.carryType] += u.carryAmt;
            if (u.team === 'player') {
              addFx({ kind: 'text', x: sich.x, y: sich.y - 36, text: `+${u.carryAmt} ${RES_INFO[u.carryType].icon}`, color: '#ffe899', life: 1.0, maxLife: 1.0 });
              updateHUD();
            }
            u.carryAmt = 0;
          }
          u.order = 'gather';
        }
      } else if (u.order === 'attack') {
        let tgt = byId(u.targetId);
        if (!tgt) { tgt = nearestFoe(u.team, u.x, u.y, 280); u.targetId = tgt ? tgt.id : null; }
        if (!tgt) { u.order = 'idle'; continue; }
        const exR = tgt.kind === 'building' ? tgt.w * 0.45 : tgt.r;
        if (dist(u.x, u.y, tgt.x, tgt.y) > d.range + exR) {
          moveTo(u, tgt.x, tgt.y, dt, d.range + exR - 6);
        } else if (u.atkCd <= 0) {
          u.atkCd = d.cd;
          const mult = st[u.team].century === 18 ? 1.25 : 1.0;
          const dmg = Math.round(d.dmg * mult);
          if (d.cannon) {
            if (st[u.team].coal >= 4 && st[u.team].iron >= 2) {
              st[u.team].coal -= 4; st[u.team].iron -= 2;
              sfx.cannon();
              addFx({ kind: 'smoke', x: u.x, y: u.y, r: 16, life: 0.45, maxLife: 0.45 });
              st.projectiles.push({ x: u.x, y: u.y, tx: tgt.x, ty: tgt.y, targetId: tgt.id, dmg, team: u.team, speed: 340, cannon: true, splash: d.splash });
            }
          } else if (d.musket) {
            if (st[u.team].coal >= 1) {
              st[u.team].coal -= 1;
              sfx.musket();
              addFx({ kind: 'smoke', x: u.x, y: u.y, r: 9, life: 0.28, maxLife: 0.28 });
              st.projectiles.push({ x: u.x, y: u.y, tx: tgt.x, ty: tgt.y, targetId: tgt.id, dmg, team: u.team, speed: 560, cannon: false });
            }
          } else {
            sfx.sabre();
            dealDmg(tgt, dmg);
          }
        }
      } else if (u.order === 'idle' && u.type !== 'peasant') {
        const foe = nearestFoe(u.team, u.x, u.y, u.type === 'cannon' ? 320 : 210);
        if (foe) { u.order = 'attack'; u.targetId = foe.id; }
      }
    }

    // Unit separation
    for (let i = 0; i < st.units.length; i++) {
      for (let j = i + 1; j < st.units.length; j++) {
        const a = st.units[i], b = st.units[j];
        const dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy), md = a.r + b.r;
        if (dd > 0.01 && dd < md) {
          const p = (md - dd) * 0.35;
          a.x -= (dx / dd) * p; a.y -= (dy / dd) * p;
          b.x += (dx / dd) * p; b.y += (dy / dd) * p;
        }
      }
    }

    // Projectiles
    for (let i = st.projectiles.length - 1; i >= 0; i--) {
      const p = st.projectiles[i];
      const tgt = byId(p.targetId);
      if (tgt && !p.cannon) { p.tx = tgt.x; p.ty = tgt.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy);
      if (dd <= p.speed * dt + 6) {
        if (p.cannon) {
          addFx({ kind: 'blast', x: p.tx, y: p.ty, r: p.splash, life: 0.38, maxLife: 0.38 });
          const foe = p.team === 'player' ? 'enemy' : 'player';
          for (const u of [...st.units]) if (u.team === foe && dist(p.tx, p.ty, u.x, u.y) <= p.splash) dealDmg(u, p.dmg);
          for (const b of [...st.buildings]) if (b.team === foe && dist(p.tx, p.ty, b.x, b.y) <= p.splash + b.w * 0.4) dealDmg(b, Math.round(p.dmg * 1.4));
        } else if (tgt) {
          dealDmg(tgt, p.dmg);
        }
        st.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dd) * p.speed * dt;
        p.y += (dy / dd) * p.speed * dt;
      }
    }

    // FX
    for (let i = st.fx.length - 1; i >= 0; i--) {
      st.fx[i].life -= dt;
      if (st.fx[i].kind === 'text') st.fx[i].y -= 26 * dt;
      if (st.fx[i].life <= 0) st.fx.splice(i, 1);
    }

    // Enemy AI
    const ai = st.enemy;
    ai.wood += 6 * dt; ai.stone += 3 * dt;
    ai.aiCd -= dt;
    if (ai.aiCd <= 0) {
      ai.aiCd = 3.0;
      const eSich = st.buildings.find(b => b.team === 'enemy' && b.type === 'sich');
      if (eSich) {
        for (const v of st.units) if (v.team === 'enemy' && v.type === 'peasant' && v.order === 'idle') {
          let best = null, bd = Infinity;
          for (const r of st.resources) { const dd = dist(v.x, v.y, r.x, r.y); if (dd < bd) { bd = dd; best = r; } }
          if (best) { v.order = 'gather'; v.targetId = best.id; }
        }
        const pop = getPop('enemy');
        if (pop.used >= pop.max - 2 && canAfford('enemy', BUILDINGS.house.cost)) {
          spend('enemy', BUILDINGS.house.cost);
          st.buildings.push(mkB('enemy', 'house', eSich.x + (Math.random() - 0.5) * 260, eSich.y + 90 + Math.random() * 140));
        }
        if (!st.buildings.some(b => b.team === 'enemy' && b.type === 'stable') && st.time > 35 && canAfford('enemy', BUILDINGS.stable.cost)) {
          spend('enemy', BUILDINGS.stable.cost);
          st.buildings.push(mkB('enemy', 'stable', eSich.x - 160, eSich.y + 160));
        }
        if (!st.buildings.some(b => b.team === 'enemy' && b.type === 'depot') && st.time > 80 && canAfford('enemy', BUILDINGS.depot.cost)) {
          spend('enemy', BUILDINGS.depot.cost);
          st.buildings.push(mkB('enemy', 'depot', eSich.x - 60, eSich.y + 210));
        }
        const bar = st.buildings.find(b => b.team === 'enemy' && b.type === 'barracks');
        const stb = st.buildings.find(b => b.team === 'enemy' && b.type === 'stable');
        const dep = st.buildings.find(b => b.team === 'enemy' && b.type === 'depot');
        const r = Math.random();
        if (dep && r < 0.22) train(dep, 'cannon');
        else if (stb && r < 0.48) train(stb, 'cossack');
        else if (bar && r < 0.78) train(bar, 'serdiuk');
        else if (bar) train(bar, 'pikeman');
        if (st.time > 120 && ai.century < 18) upgradeCentury('enemy');
      }
    }

    ai.waveCd -= dt;
    if (ai.waveCd <= 0) {
      ai.waveCd = Math.max(28, 48 - ai.wave * 2);
      const fighters = st.units.filter(u => u.team === 'enemy' && u.type !== 'peasant');
      const pSich = st.buildings.find(b => b.team === 'player' && b.type === 'sich');
      if (fighters.length >= 4 && pSich) {
        sfx.horn();
        toast(`⚠️ Ворожий полк (хвиля #${ai.wave}) суне на Запорозьку Січ!`);
        ai.wave++;
        fighters.forEach(u => { u.order = 'attack'; u.targetId = pSich.id; });
      }
    }
  }

  // =========================================================
  // Render
  // =========================================================
  function hpBar(x, y, w, hp, maxHp) {
    if (hp >= maxHp) return;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(x - w / 2, y, w, 5);
    ctx.fillStyle = hp / maxHp > 0.5 ? '#57e36b' : hp / maxHp > 0.25 ? '#f0c44d' : '#ff4d4d';
    ctx.fillRect(x - w / 2 + 1, y + 1, (w - 2) * Math.max(0, hp / maxHp), 3);
  }

  function render() {
    if (!st) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // Steppe terrain
    const g = ctx.createLinearGradient(0, 0, WORLD_W, WORLD_H);
    g.addColorStop(0, '#3a5226'); g.addColorStop(0.5, '#475e2b'); g.addColorStop(1, '#314720');
    ctx.fillStyle = g; ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Steppe road
    ctx.strokeStyle = 'rgba(166, 134, 82, 0.35)'; ctx.lineWidth = 46; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(250, WORLD_H - 230); ctx.quadraticCurveTo(WORLD_W * 0.5, WORLD_H * 0.52, WORLD_W - 260, 220); ctx.stroke();

    // Resources
    for (const r of st.resources) {
      if (r.type === 'wood') {
        ctx.fillStyle = '#4a3018'; ctx.fillRect(r.x - 3, r.y + 2, 6, 12);
        ctx.fillStyle = '#1e5224'; ctx.beginPath(); ctx.arc(r.x, r.y - 2, r.r, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = RES_INFO[r.type].color;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Buildings
    for (const b of st.buildings) {
      const x = b.x - b.w / 2, y = b.y - b.h / 2;
      if (st.selected.has(b.id)) { ctx.strokeStyle = '#6df08a'; ctx.lineWidth = 2.5; ctx.strokeRect(x - 4, y - 4, b.w + 8, b.h + 8); }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 6, y + 8, b.w, b.h);
      ctx.fillStyle = '#998b73'; ctx.fillRect(x, y, b.w, b.h);
      ctx.strokeStyle = '#2b2217'; ctx.lineWidth = 2; ctx.strokeRect(x, y, b.w, b.h);
      // Roof (Ukrainian blue + gold stripe for player, crimson for enemy)
      ctx.fillStyle = b.team === 'player' ? '#1e56b8' : '#a82020';
      ctx.beginPath(); ctx.moveTo(x - 4, y + b.h * 0.36); ctx.lineTo(b.x, y - 10); ctx.lineTo(x + b.w + 4, y + b.h * 0.36); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (b.team === 'player') {
        ctx.fillStyle = '#f0c44d'; ctx.fillRect(b.x - 10, y - 2, 20, 4);
      }
      ctx.font = '20px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(BUILDINGS[b.type].icon, b.x, b.y + 9);
      hpBar(b.x, y - 16, b.w, b.hp, b.maxHp);
    }

    // Units
    for (const u of st.units) {
      if (st.selected.has(u.id)) {
        ctx.strokeStyle = '#6df08a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(u.x, u.y + 5, u.r + 4, (u.r + 4) * 0.65, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = u.team === 'player' ? '#1e56b8' : '#b82323';
      ctx.strokeStyle = u.team === 'player' ? '#f0c44d' : '#ffaaaa';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(u.x, u.y, u.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = `${u.type === 'cannon' || u.type === 'cossack' ? 15 : 12}px serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(UNITS[u.type].icon, u.x, u.y);
      hpBar(u.x, u.y - u.r - 8, u.r * 2.2, u.hp, u.maxHp);
    }

    // Projectiles (Musket bullets & Cannonballs)
    for (const p of st.projectiles) {
      ctx.fillStyle = p.cannon ? '#1c1c1c' : '#fff2a8';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.cannon ? 5 : 2.5, 0, Math.PI * 2); ctx.fill();
      if (p.cannon) { ctx.strokeStyle = '#ff9d2e'; ctx.lineWidth = 1.5; ctx.stroke(); }
    }

    // Ghost placement
    if (placing) {
      const d = BUILDINGS[placing];
      ctx.fillStyle = 'rgba(109, 240, 138, 0.28)'; ctx.strokeStyle = '#6df08a'; ctx.lineWidth = 2;
      ctx.fillRect(mouseW.x - d.w / 2, mouseW.y - d.h / 2, d.w, d.h);
      ctx.strokeRect(mouseW.x - d.w / 2, mouseW.y - d.h / 2, d.w, d.h);
    }

    // FX (smoke, explosions, rings, floating text)
    for (const f of st.fx) {
      const a = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = a;
      if (f.kind === 'smoke') {
        ctx.fillStyle = '#d8d8d8'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1.4 - a * 0.5), 0, Math.PI * 2); ctx.fill();
      } else if (f.kind === 'blast') {
        ctx.fillStyle = '#ff7b1c'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1.1 - a * 0.6), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffe899'; ctx.lineWidth = 3; ctx.stroke();
      } else if (f.kind === 'ring') {
        ctx.strokeStyle = f.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, 6 + (1 - a) * 24, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.font = 'bold 12px Cinzel, serif'; ctx.fillStyle = f.color; ctx.textAlign = 'center'; ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
    }

    if (dragBox) {
      ctx.fillStyle = 'rgba(109, 240, 138, 0.14)'; ctx.strokeStyle = '#6df08a'; ctx.lineWidth = 1.5;
      ctx.fillRect(Math.min(dragBox.x1, dragBox.x2), Math.min(dragBox.y1, dragBox.y2), Math.abs(dragBox.x2 - dragBox.x1), Math.abs(dragBox.y2 - dragBox.y1));
      ctx.strokeRect(Math.min(dragBox.x1, dragBox.x2), Math.min(dragBox.y1, dragBox.y2), Math.abs(dragBox.x2 - dragBox.x1), Math.abs(dragBox.y2 - dragBox.y1));
    }

    ctx.restore();

    // Minimap
    const mw = mini.width, mh = mini.height, sx = mw / WORLD_W, sy = mh / WORLD_H;
    mctx.fillStyle = '#23361a'; mctx.fillRect(0, 0, mw, mh);
    for (const r of st.resources) { mctx.fillStyle = RES_INFO[r.type].color; mctx.fillRect(r.x * sx - 1, r.y * sy - 1, 2.5, 2.5); }
    for (const b of st.buildings) { mctx.fillStyle = b.team === 'player' ? '#4d94ff' : '#ff4d4d'; mctx.fillRect(b.x * sx - 3, b.y * sy - 3, 6, 6); }
    for (const u of st.units) { mctx.fillStyle = u.team === 'player' ? '#ffe899' : '#ff9999'; mctx.fillRect(u.x * sx - 1, u.y * sy - 1, 2.5, 2.5); }
    mctx.strokeStyle = '#fff2a8'; mctx.lineWidth = 1.2; mctx.strokeRect(cam.x * sx, cam.y * sy, cam.w * sx, cam.h * sy);
  }

  function loop(ts) {
    const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    if (mode === 'rts') { update(dt); render(); }
    requestAnimationFrame(loop);
  }
})();
