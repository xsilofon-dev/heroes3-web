(() => {
  'use strict';

  // === Mode Switching (Splash / 1:1 F2CE WASM / Built-in Wasteland V.A.T.S.) ===
  const splash = document.getElementById('splash');
  const wasmView = document.getElementById('wasm-view');
  const rpgView = document.getElementById('rpg-view');
  const f2ceFrame = document.getElementById('f2ce-frame');
  const btnModeWasm = document.getElementById('btn-mode-wasm');
  const btnModeRpg = document.getElementById('btn-mode-rpg');

  let activeMode = null;

  function openWasmMode() {
    activeMode = 'wasm';
    splash.classList.add('hidden');
    rpgView.classList.remove('active');
    wasmView.classList.add('active');
    btnModeWasm.classList.add('active');
    btnModeRpg.classList.remove('active');
    if (f2ceFrame.src === 'about:blank' || f2ceFrame.src === '') {
      f2ceFrame.src = f2ceFrame.getAttribute('data-src');
    }
  }

  function openRpgMode() {
    activeMode = 'rpg';
    splash.classList.add('hidden');
    wasmView.classList.remove('active');
    rpgView.classList.add('active');
    btnModeRpg.classList.add('active');
    btnModeWasm.classList.remove('active');
    resizeCanvas();
    render();
  }

  document.getElementById('start-wasm').addEventListener('click', openWasmMode);
  document.getElementById('start-rpg').addEventListener('click', openRpgMode);
  btnModeWasm.addEventListener('click', openWasmMode);
  btnModeRpg.addEventListener('click', openRpgMode);

  document.getElementById('btn-fullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  // Guide Modal
  const modalGuide = document.getElementById('modal-guide');
  document.getElementById('btn-guide').addEventListener('click', () => modalGuide.classList.add('open'));
  document.getElementById('btn-close-guide').addEventListener('click', () => modalGuide.classList.remove('open'));
  modalGuide.addEventListener('click', (e) => { if (e.target === modalGuide) modalGuide.classList.remove('open'); });

  // === Built-in Isometric Turn-Based Fallout 2 Wasteland + V.A.T.S. + Save-by-Code ===
  const canvas = document.getElementById('f2-canvas');
  const wrap = document.getElementById('f2-wrap');
  const ctx = canvas.getContext('2d');
  const logEl = document.getElementById('f2-log');

  const GRID_W = 14;
  const GRID_H = 10;

  const WEAPONS = [
    { id: 'pistol', name: '10мм Пістолет', minDmg: 8, maxDmg: 14, range: 6, ap: 3, vatsAp: 4, ammoCost: 1 },
    { id: 'spear',  name: 'Спис Арройо',   minDmg: 7, maxDmg: 12, range: 1.5, ap: 2, vatsAp: 3, ammoCost: 0 },
    { id: 'plasma', name: 'Плазма-гвинтівка', minDmg: 18, maxDmg: 28, range: 8, ap: 4, vatsAp: 5, ammoCost: 2 },
  ];

  const SECTORS = [
    {
      name: 'Сектор 1: Храм Арройо',
      walls: [[3,2],[3,3],[3,4],[7,5],[7,6],[10,2],[10,3],[5,7]],
      crates: [{ x: 2, y: 7, opened: false, loot: { stim: 1, ammo: 8, caps: 25 } }, { x: 9, y: 1, opened: false, loot: { stim: 1, ammo: 10, caps: 30 } }],
      enemies: [
        { id: 'e1', name: 'Радскорпіон', icon: '🦂', x: 6, y: 3, hp: 24, maxHp: 24, dmg: [5, 9], range: 1.5, xp: 85, color: '#86efac' },
        { id: 'e2', name: 'Дикий Геккон', icon: '🦎', x: 10, y: 6, hp: 28, maxHp: 28, dmg: [6, 10], range: 1.5, xp: 95, color: '#facc15' },
      ],
      exit: { x: 13, y: 5 },
    },
    {
      name: 'Сектор 2: Руїни Кламата',
      walls: [[4,1],[4,2],[4,6],[4,7],[8,3],[8,4],[8,5],[11,7]],
      crates: [
        { x: 5, y: 2, opened: false, loot: { stim: 2, ammo: 12, caps: 45, unlockPlasma: true } },
        { x: 11, y: 2, opened: false, loot: { stim: 1, ammo: 10, caps: 35 } },
      ],
      enemies: [
        { id: 'e3', name: 'Рейдер-стрілець', icon: '💀', x: 7, y: 2, hp: 34, maxHp: 34, dmg: [7, 12], range: 5, xp: 130, color: '#f87171' },
        { id: 'e4', name: 'Рейдер-громила', icon: '🪓', x: 9, y: 7, hp: 40, maxHp: 40, dmg: [8, 13], range: 1.5, xp: 140, color: '#fb923c' },
        { id: 'e5', name: 'Радскорпіон', icon: '🦂', x: 12, y: 4, hp: 30, maxHp: 30, dmg: [6, 11], range: 1.5, xp: 110, color: '#86efac' },
      ],
      exit: { x: 13, y: 5 },
    },
    {
      name: 'Сектор 3: Форпост Бункера-13',
      walls: [[3,3],[3,6],[6,2],[6,7],[9,3],[9,6]],
      crates: [{ x: 2, y: 2, opened: false, loot: { stim: 3, ammo: 18, caps: 80 } }],
      enemies: [
        { id: 'e6', name: 'Охоронець Анклаву', icon: '🤖', x: 8, y: 2, hp: 48, maxHp: 48, dmg: [10, 15], range: 6, xp: 200, color: '#60a5fa' },
        { id: 'e7', name: 'Супермутант-Бос', icon: '👹', x: 11, y: 5, hp: 78, maxHp: 78, dmg: [13, 20], range: 4, xp: 450, color: '#ef4444' },
      ],
      exit: { x: 13, y: 5 },
    },
  ];

  let state = null;
  let logs = [];
  let fxList = [];
  let pendingVatsTarget = null;
  let busyEnemyTurn = false;

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function addLog(msg) {
    logs.push(msg);
    if (logs.length > 4) logs.shift();
    logEl.innerHTML = logs.map((l) => `<div>&gt; ${l}</div>`).join('');
  }

  function createNewState() {
    const s0 = clone(SECTORS[0]);
    return {
      v: 1,
      sectorIdx: 0,
      turn: 1,
      player: {
        x: 1, y: 5,
        hp: 45, maxHp: 45,
        ap: 8, maxAp: 8,
        stim: 3, ammo: 18, caps: 40,
        xp: 0, lvl: 1,
        weaponIdx: 0,
        hasPlasma: false,
      },
      walls: s0.walls,
      crates: s0.crates,
      enemies: s0.enemies,
      exit: s0.exit,
      victory: false,
      dead: false,
    };
  }

  function loadSector(idx) {
    const template = clone(SECTORS[idx]);
    state.sectorIdx = idx;
    state.player.x = 1;
    state.player.y = 5;
    state.player.ap = state.player.maxAp;
    state.walls = template.walls;
    state.crates = template.crates;
    state.enemies = template.enemies;
    state.exit = template.exit;
    addLog(`Перехід у ${template.name}!`);
    updateHud();
    render();
  }

  function encodeSaveCode(st) {
    const json = JSON.stringify(st);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `F2-${b64}`;
  }

  function decodeSaveCode(code) {
    const clean = String(code || '').trim().replace(/\s+/g, '');
    if (!clean.startsWith('F2-')) throw new Error('Код має починатися з F2-');
    let b64 = clean.slice(3).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || !parsed.player || !Array.isArray(parsed.enemies)) {
      throw new Error('Пошкоджений код сейву');
    }
    return parsed;
  }

  // Save-code modal wiring
  const modalCode = document.getElementById('modal-code');
  const codeInput = document.getElementById('save-code-input');
  const codeMsg = document.getElementById('save-code-msg');

  function openCodeModal() {
    if (!state) state = createNewState();
    codeInput.value = encodeSaveCode(state);
    codeMsg.textContent = 'Код автоматично сформовано для твого поточного ходу.';
    modalCode.classList.add('open');
  }

  document.getElementById('btn-save-code').addEventListener('click', openCodeModal);
  document.getElementById('act-code').addEventListener('click', openCodeModal);
  document.getElementById('btn-close-code').addEventListener('click', () => modalCode.classList.remove('open'));
  modalCode.addEventListener('click', (e) => { if (e.target === modalCode) modalCode.classList.remove('open'); });

  document.getElementById('btn-copy-code').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(codeInput.value.trim());
      codeMsg.textContent = '✅ Код скопійовано! Збережи його в нотатках або скинь на інший пристрій.';
    } catch {
      codeInput.select();
      codeMsg.textContent = 'Виділено! Натисни Ctrl+C, щоб скопіювати код.';
    }
  });

  document.getElementById('btn-load-code').addEventListener('click', () => {
    try {
      const loaded = decodeSaveCode(codeInput.value);
      state = loaded;
      modalCode.classList.remove('open');
      openRpgMode();
      addLog(`⚡ Завантажено сейв по коду (${SECTORS[state.sectorIdx]?.name || 'Пустка'}, Хід ${state.turn})!`);
      updateHud();
      render();
    } catch (err) {
      codeMsg.textContent = `❌ Помилка: ${err.message}`;
    }
  });

  // === Geometry (Isometric Projection) ===
  let tileW = 64, tileH = 34, originX = 400, originY = 80;

  function resizeCanvas() {
    const rect = wrap.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    canvas.width = w;
    canvas.height = h;
    const scale = Math.min(w / ((GRID_W + GRID_H) * 0.56), h / ((GRID_W + GRID_H) * 0.34));
    tileW = Math.max(38, Math.min(82, scale));
    tileH = tileW * 0.52;
    originX = w * 0.5 - ((GRID_W - GRID_H) * tileW * 0.25);
    originY = Math.max(46, (h - (GRID_W + GRID_H) * tileH * 0.5) * 0.5 + 14);
  }
  window.addEventListener('resize', () => { if (activeMode === 'rpg') { resizeCanvas(); render(); } });

  function gridToScreen(gx, gy) {
    return {
      x: originX + (gx - gy) * (tileW * 0.5),
      y: originY + (gx + gy) * (tileH * 0.5),
    };
  }

  function screenToGrid(sx, sy) {
    const dx = sx - originX;
    const dy = sy - originY;
    const gx = Math.floor((dx / (tileW * 0.5) + dy / (tileH * 0.5)) * 0.5);
    const gy = Math.floor((dy / (tileH * 0.5) - dx / (tileW * 0.5)) * 0.5);
    return { x: gx, y: gy };
  }

  function isWall(x, y) {
    return state.walls.some(([wx, wy]) => wx === x && wy === y);
  }
  function enemyAt(x, y) {
    return state.enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);
  }
  function crateAt(x, y) {
    return state.crates.find((c) => !c.opened && c.x === x && c.y === y);
  }
  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }
  function activeWeapon() {
    return WEAPONS[state.player.weaponIdx] || WEAPONS[0];
  }

  function updateHud() {
    if (!state) return;
    const p = state.player;
    const w = activeWeapon();
    document.getElementById('st-hp').textContent = `${p.hp}/${p.maxHp}`;
    document.getElementById('st-weapon').textContent = w.name;
    document.getElementById('st-ammo').textContent = w.ammoCost === 0 ? '∞' : p.ammo;
    document.getElementById('st-stim').textContent = p.stim;
    document.getElementById('st-caps').textContent = p.caps;
    document.getElementById('st-sector').textContent = SECTORS[state.sectorIdx]?.name || 'Пустка';
    document.getElementById('st-lvl').textContent = p.lvl;
    document.getElementById('st-xp').textContent = p.xp;

    const apDots = document.getElementById('ap-dots');
    apDots.innerHTML = '';
    for (let i = 0; i < p.maxAp; i++) {
      const d = document.createElement('span');
      d.className = `ap-dot${i >= p.ap ? ' spent' : ''}`;
      apDots.appendChild(d);
    }
    document.getElementById('act-stim').disabled = p.stim <= 0 || p.ap < 2 || p.hp >= p.maxHp || state.dead;
    document.getElementById('act-vats').disabled = p.ap < w.vatsAp || state.dead || !state.enemies.some((e) => e.hp > 0);
  }

  function addFx(x, y, text, color = '#39ff6a') {
    fxList.push({ x, y, text, color, life: 1.0 });
  }

  function grantXp(amount) {
    const p = state.player;
    p.xp += amount;
    const needed = p.lvl * 250;
    if (p.xp >= needed) {
      p.lvl++;
      p.maxHp += 12;
      p.hp = p.maxHp;
      p.maxAp = Math.min(10, p.maxAp + 1);
      addLog(`⭐ НОВИЙ РІВЕНЬ ${p.lvl}! Max HP: ${p.maxHp}, Max AP: ${p.maxAp}!`);
      addFx(p.x, p.y, `LEVEL ${p.lvl}!`, '#ffb000');
    }
  }

  function attackEnemy(enemy, partMod = null) {
    const p = state.player;
    const w = activeWeapon();
    const cost = partMod ? w.vatsAp : w.ap;
    if (p.ap < cost) { addLog(`Не вистачає AP (потрібно ${cost}).`); return; }
    if (w.ammoCost > 0 && p.ammo < w.ammoCost) {
      addLog('Немає патронів! Перемкни на Спис Арройо (🔄 Зброя).');
      return;
    }
    const d = dist(p.x, p.y, enemy.x, enemy.y);
    if (d > w.range + 0.4) { addLog(`Ціль задалеко (${d.toFixed(1)} > ${w.range}). Підійди ближче!`); return; }

    p.ap -= cost;
    p.ammo -= w.ammoCost;

    const baseHit = Math.max(25, Math.min(95, Math.round(92 - d * 6 + p.lvl * 3)));
    const hitChance = partMod ? Math.max(15, Math.min(95, baseHit + partMod.hitMod)) : baseHit;
    const roll = Math.random() * 100;

    if (roll <= hitChance) {
      let dmg = w.minDmg + Math.floor(Math.random() * (w.maxDmg - w.minDmg + 1));
      const critChance = partMod ? partMod.crit : 0.12;
      const isCrit = Math.random() < critChance;
      if (isCrit) dmg = Math.round(dmg * 1.75);
      if (partMod && partMod.dmgMult) dmg = Math.round(dmg * partMod.dmgMult);

      enemy.hp = Math.max(0, enemy.hp - dmg);
      const zone = partMod ? ` [${partMod.label}]` : '';
      addLog(`${isCrit ? '💥 КРИТ! ' : ''}Влучив по ${enemy.name}${zone}: -${dmg} HP!`);
      addFx(enemy.x, enemy.y, `${isCrit ? 'CRIT ' : ''}-${dmg}`, isCrit ? '#ffb000' : '#ff5c5c');

      if (enemy.hp <= 0) {
        addLog(`☠️ ${enemy.name} знищено! +${enemy.xp} XP, +15 кришок.`);
        p.caps += 15;
        grantXp(enemy.xp);
        checkSectorVictory();
      }
    } else {
      addLog(`Промах по ${enemy.name} (шанс був ${hitChance}%).`);
      addFx(enemy.x, enemy.y, 'ПРОМАХ', '#9ca3af');
    }
    updateHud();
    render();
  }

  function checkSectorVictory() {
    const alive = state.enemies.filter((e) => e.hp > 0);
    if (alive.length === 0) {
      if (state.sectorIdx === SECTORS.length - 1) {
        state.victory = true;
        addLog('🏆 ПЕРЕМОГА! ГЕКК знайдено, Пустка вільна! Можеш зберегти код або почати заново.');
      } else {
        addLog('✅ Сектор зачищено! Йди на зелений портал праворуч для наступного сектору.');
      }
    }
  }

  // V.A.T.S. modal
  const modalVats = document.getElementById('modal-vats');
  const vatsPartsEl = document.getElementById('vats-parts');
  document.getElementById('vats-cancel').addEventListener('click', () => { modalVats.classList.remove('open'); pendingVatsTarget = null; });

  function openVatsFor(enemy) {
    const p = state.player;
    const w = activeWeapon();
    if (p.ap < w.vatsAp) { addLog(`Для V.A.T.S. потрібно ${w.vatsAp} AP.`); return; }
    const d = dist(p.x, p.y, enemy.x, enemy.y);
    if (d > w.range + 0.4) { addLog('Ворог поза дальністю зброї для V.A.T.S.!'); return; }

    pendingVatsTarget = enemy;
    document.getElementById('vats-title').textContent = `🎯 V.A.T.S. — ${enemy.name} (${enemy.hp}/${enemy.maxHp} HP)`;
    const baseHit = Math.max(25, Math.min(95, Math.round(92 - d * 6 + p.lvl * 3)));
    const parts = [
      { label: 'Торс',  hitMod: 0,   crit: 0.14, dmgMult: 1.0,  note: 'Надійний постріл' },
      { label: 'Голова', hitMod: -22, crit: 0.40, dmgMult: 1.35, note: 'Високий шанс криту' },
      { label: 'Очі',   hitMod: -35, crit: 0.65, dmgMult: 1.55, note: 'Смертельний крит!' },
      { label: 'Ноги',  hitMod: -12, crit: 0.20, dmgMult: 0.9,  note: 'Збиває темп' },
    ];
    vatsPartsEl.innerHTML = '';
    parts.forEach((part) => {
      const ch = Math.max(15, Math.min(95, baseHit + part.hitMod));
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vats-part';
      b.innerHTML = `<strong>${part.label} — ${ch}%</strong><span>${part.note}</span>`;
      b.addEventListener('click', () => {
        modalVats.classList.remove('open');
        const tgt = pendingVatsTarget;
        pendingVatsTarget = null;
        if (tgt) attackEnemy(tgt, part);
      });
      vatsPartsEl.appendChild(b);
    });
    modalVats.classList.add('open');
  }

  document.getElementById('act-vats').addEventListener('click', () => {
    const alive = state.enemies.filter((e) => e.hp > 0);
    if (alive.length === 0) return;
    alive.sort((a, b) => dist(state.player.x, state.player.y, a.x, a.y) - dist(state.player.x, state.player.y, b.x, b.y));
    openVatsFor(alive[0]);
  });

  document.getElementById('act-stim').addEventListener('click', () => {
    const p = state.player;
    if (p.stim <= 0 || p.ap < 2 || p.hp >= p.maxHp || state.dead) return;
    p.stim--;
    p.ap -= 2;
    const heal = Math.min(p.maxHp - p.hp, 22);
    p.hp += heal;
    addLog(`💉 Стимулятор відновлено +${heal} HP.`);
    addFx(p.x, p.y, `+${heal} HP`, '#39ff6a');
    updateHud();
    render();
  });

  document.getElementById('act-weapon').addEventListener('click', () => {
    const p = state.player;
    if (p.ap < 1 || state.dead) return;
    const unlocked = p.hasPlasma ? [0, 1, 2] : [0, 1];
    const nextIdx = unlocked[(unlocked.indexOf(p.weaponIdx) + 1) % unlocked.length];
    p.weaponIdx = nextIdx;
    p.ap -= 1;
    addLog(`🔄 Активна зброя: ${activeWeapon().name}.`);
    updateHud();
    render();
  });

  async function endPlayerTurn() {
    if (busyEnemyTurn || state.dead) return;
    busyEnemyTurn = true;
    const p = state.player;

    for (const e of state.enemies) {
      if (e.hp <= 0 || state.dead) continue;
      // Move up to 3 steps toward player if out of range
      let steps = 3;
      while (steps > 0 && dist(e.x, e.y, p.x, p.y) > e.range) {
        const dx = Math.sign(p.x - e.x);
        const dy = Math.sign(p.y - e.y);
        const candidates = [
          [e.x + dx, e.y],
          [e.x, e.y + dy],
          [e.x + dx, e.y + dy],
        ].filter(([nx, ny]) =>
          nx >= 0 && nx < GRID_W && ny >= 0 && ny < GRID_H &&
          !isWall(nx, ny) && !enemyAt(nx, ny) && !(nx === p.x && ny === p.y)
        );
        if (candidates.length === 0) break;
        candidates.sort((a, b) => dist(a[0], a[1], p.x, p.y) - dist(b[0], b[1], p.x, p.y));
        e.x = candidates[0][0];
        e.y = candidates[0][1];
        steps--;
      }

      if (dist(e.x, e.y, p.x, p.y) <= e.range + 0.4) {
        const dmg = e.dmg[0] + Math.floor(Math.random() * (e.dmg[1] - e.dmg[0] + 1));
        p.hp = Math.max(0, p.hp - dmg);
        addLog(`🩸 ${e.name} атакує тебе: -${dmg} HP!`);
        addFx(p.x, p.y, `-${dmg}`, '#ff4d4d');
        if (p.hp <= 0) {
          state.dead = true;
          addLog('☠️ ТИ ЗАГИНУВ У ПУСТЦІ. Натисни «🔄 Заново» або завантаж код сейву!');
        }
      }
      render();
      await new Promise((r) => setTimeout(r, 140));
    }

    if (!state.dead) {
      state.turn++;
      p.ap = p.maxAp;
      addLog(`--- Хід ${state.turn}: твої ${p.ap} AP відновлено ---`);
    }
    busyEnemyTurn = false;
    updateHud();
    render();
  }

  document.getElementById('act-endturn').addEventListener('click', endPlayerTurn);
  document.getElementById('act-restart').addEventListener('click', () => {
    state = createNewState();
    logs = [];
    addLog('Нова подорож Пусткою розпочалась! Знищ ворогів у секторі або обшукай ящики.');
    updateHud();
    render();
  });

  window.addEventListener('keydown', (e) => {
    if (activeMode !== 'rpg' || modalCode.classList.contains('open') || modalVats.classList.contains('open')) return;
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); endPlayerTurn(); }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (activeMode !== 'rpg' || busyEnemyTurn || state.dead) return;
    const rect = canvas.getBoundingClientRect();
    const pt = screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
    if (pt.x < 0 || pt.x >= GRID_W || pt.y < 0 || pt.y >= GRID_H) return;

    const p = state.player;
    const tgt = enemyAt(pt.x, pt.y);
    if (tgt) {
      if (e.button === 2) openVatsFor(tgt);
      else attackEnemy(tgt, null);
      return;
    }

    const crate = crateAt(pt.x, pt.y);
    if (crate && dist(p.x, p.y, crate.x, crate.y) <= 1.8) {
      if (p.ap < 1) { addLog('Потрібен 1 AP, щоб відкрити ящик.'); return; }
      p.ap -= 1;
      crate.opened = true;
      p.stim += crate.loot.stim || 0;
      p.ammo += crate.loot.ammo || 0;
      p.caps += crate.loot.caps || 0;
      let extra = '';
      if (crate.loot.unlockPlasma && !p.hasPlasma) {
        p.hasPlasma = true;
        p.weaponIdx = 2;
        extra = ' + 🔫 ПЛАЗМА-ГВИНТІВКА!';
      }
      addLog(`📦 Знайдено: +${crate.loot.stim} стим, +${crate.loot.ammo} патр., +${crate.loot.caps} кришок${extra}`);
      addFx(crate.x, crate.y, 'ЛУТ!', '#ffb000');
      updateHud();
      render();
      return;
    }

    if (isWall(pt.x, pt.y)) return;

    // Move along Manhattan/diagonal steps costing 1 AP per tile
    const stepCost = Math.max(Math.abs(pt.x - p.x), Math.abs(pt.y - p.y));
    if (stepCost === 0) return;
    if (stepCost > p.ap) {
      addLog(`Задалеко (${stepCost} AP, а у тебе ${p.ap} AP).`);
      return;
    }
    p.x = pt.x;
    p.y = pt.y;
    p.ap -= stepCost;

    // Check exit portal to next sector
    if (p.x === state.exit.x && p.y === state.exit.y) {
      const alive = state.enemies.filter((en) => en.hp > 0);
      if (alive.length > 0) {
        addLog(`Портал зачинено: залишилось ворогів (${alive.length}).`);
      } else if (state.sectorIdx + 1 < SECTORS.length) {
        loadSector(state.sectorIdx + 1);
        return;
      }
    }

    updateHud();
    render();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function drawIsoTile(gx, gy, fill, stroke) {
    const p = gridToScreen(gx, gy);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + tileW * 0.5, p.y + tileH * 0.5);
    ctx.lineTo(p.x, p.y + tileH);
    ctx.lineTo(p.x - tileW * 0.5, p.y + tileH * 0.5);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function render() {
    if (!state) return;
    ctx.fillStyle = '#070b08';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const aliveCount = state.enemies.filter((e) => e.hp > 0).length;

    // Draw isometric floor + walls + entities in painter's order
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const checker = (x + y) % 2 === 0;
        let fill = checker ? '#1b1711' : '#16130e';
        let stroke = 'rgba(57, 255, 106, 0.14)';

        const dToPlayer = Math.max(Math.abs(x - state.player.x), Math.abs(y - state.player.y));
        if (!isWall(x, y) && dToPlayer > 0 && dToPlayer <= state.player.ap && !state.dead) {
          fill = checker ? '#1c2419' : '#172015';
        }
        if (x === state.exit.x && y === state.exit.y) {
          fill = aliveCount === 0 ? 'rgba(57, 255, 106, 0.35)' : 'rgba(255, 176, 0, 0.22)';
          stroke = aliveCount === 0 ? '#39ff6a' : '#ffb000';
        }
        drawIsoTile(x, y, fill, stroke);

        const pt = gridToScreen(x, y);
        const cx = pt.x;
        const cy = pt.y + tileH * 0.5;

        if (isWall(x, y)) {
          // 3D ruined concrete block
          const h = tileH * 0.9;
          ctx.fillStyle = '#3d3932';
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y - h);
          ctx.lineTo(pt.x + tileW * 0.5, pt.y + tileH * 0.5 - h);
          ctx.lineTo(pt.x, pt.y + tileH - h);
          ctx.lineTo(pt.x - tileW * 0.5, pt.y + tileH * 0.5 - h);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#292620';
          ctx.beginPath();
          ctx.moveTo(pt.x - tileW * 0.5, pt.y + tileH * 0.5 - h);
          ctx.lineTo(pt.x, pt.y + tileH - h);
          ctx.lineTo(pt.x, pt.y + tileH);
          ctx.lineTo(pt.x - tileW * 0.5, pt.y + tileH * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#1f1c17';
          ctx.beginPath();
          ctx.moveTo(pt.x + tileW * 0.5, pt.y + tileH * 0.5 - h);
          ctx.lineTo(pt.x, pt.y + tileH - h);
          ctx.lineTo(pt.x, pt.y + tileH);
          ctx.lineTo(pt.x + tileW * 0.5, pt.y + tileH * 0.5);
          ctx.closePath();
          ctx.fill();
        }

        const crate = crateAt(x, y);
        if (crate) {
          ctx.font = `${Math.round(tileW * 0.36)}px serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('📦', cx, cy - 4);
        }

        if (x === state.player.x && y === state.player.y) {
          ctx.beginPath();
          ctx.ellipse(cx, cy + 4, tileW * 0.22, tileH * 0.22, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(57, 255, 106, 0.38)';
          ctx.fill();
          ctx.font = `${Math.round(tileW * 0.46)}px serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(state.dead ? '🪦' : '🤠', cx, cy - 10);
        }

        const en = enemyAt(x, y);
        if (en) {
          ctx.beginPath();
          ctx.ellipse(cx, cy + 4, tileW * 0.22, tileH * 0.22, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 77, 77, 0.35)';
          ctx.fill();
          ctx.font = `${Math.round(tileW * 0.44)}px serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(en.icon, cx, cy - 10);

          // HP bar above enemy
          const bw = tileW * 0.55;
          const pct = en.hp / en.maxHp;
          ctx.fillStyle = '#1f0b0b';
          ctx.fillRect(cx - bw * 0.5, cy - 30, bw, 5);
          ctx.fillStyle = en.color || '#ff4d4d';
          ctx.fillRect(cx - bw * 0.5, cy - 30, bw * pct, 5);
        }
      }
    }

    // Floating combat damage texts
    for (let i = fxList.length - 1; i >= 0; i--) {
      const f = fxList[i];
      const pt = gridToScreen(f.x, f.y);
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.fillStyle = f.color;
      ctx.font = 'bold 14px "Share Tech Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, pt.x, pt.y - 18 - (1 - f.life) * 26);
      ctx.globalAlpha = 1;
      f.life -= 0.04;
      if (f.life <= 0) fxList.splice(i, 1);
    }
    if (fxList.length > 0) requestAnimationFrame(render);
  }

  // Init default game state
  state = createNewState();
  addLog('Вітаємо в Пустці! Обери 1:1 Fallout 2 CE або грай у V.A.T.S. режим одразу.');
  updateHud();
})();
