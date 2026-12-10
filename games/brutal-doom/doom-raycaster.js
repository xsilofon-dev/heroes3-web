(() => {
  'use strict';

  const splash = document.getElementById('splash');
  const wasmView = document.getElementById('wasm-view');
  const fpsView = document.getElementById('fps-view');
  const wasmFrame = document.getElementById('wasm-frame');
  const btnModeWasm = document.getElementById('btn-mode-wasm');
  const btnModeFps = document.getElementById('btn-mode-fps');
  const touchFps = document.getElementById('touch-fps');
  const lockHint = document.getElementById('lock-hint');
  const fpsGameOver = document.getElementById('fps-gameover');

  const canvas = document.getElementById('doom-canvas');
  const ctx = canvas.getContext('2d');
  const RW = 480;
  const RH = 270;
  canvas.width = RW;
  canvas.height = RH;

  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    touchFps.classList.add('visible');
  }
  document.getElementById('btn-touch-toggle').addEventListener('click', () => {
    touchFps.classList.toggle('visible');
  });
  document.getElementById('btn-fullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  let activeMode = null;
  let fpsLoopStarted = false;

  function setMode(mode) {
    splash.classList.add('hidden');
    activeMode = mode;
    if (mode === 'wasm') {
      fpsView.classList.remove('active');
      wasmView.classList.add('active');
      btnModeWasm.classList.add('active');
      btnModeFps.classList.remove('active');
      if (wasmFrame.src === 'about:blank') {
        wasmFrame.src = wasmFrame.getAttribute('data-src');
      }
    } else {
      wasmView.classList.remove('active');
      fpsView.classList.add('active');
      btnModeFps.classList.add('active');
      btnModeWasm.classList.remove('active');
      if (!fpsLoopStarted) {
        fpsLoopStarted = true;
        initFPS();
        requestAnimationFrame(loop);
      }
    }
  }

  document.getElementById('start-wasm').addEventListener('click', () => setMode('wasm'));
  document.getElementById('start-fps').addEventListener('click', () => setMode('fps'));
  btnModeWasm.addEventListener('click', () => setMode('wasm'));
  btnModeFps.addEventListener('click', () => setMode('fps'));

  // =========================================================
  // Procedural DOOM SFX
  // =========================================================
  let audioCtx = null;
  function playNoise(dur, lowFreq, vol = 0.14) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const bufSize = Math.floor(audioCtx.sampleRate * dur);
      const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowFreq;
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      src.start();
    } catch (_) {}
  }

  function playTone(f1, f2, dur, type = 'sawtooth', vol = 0.08) {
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
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (_) {}
  }

  // =========================================================
  // 16x16 UAC Hellbase Map (1=Steel, 2=Hellstone, 3=TechGate)
  // =========================================================
  const MAP = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,0,0,0,0,0,3,0,0,0,2,0,0,0,0,1],
    [1,0,0,0,0,0,3,0,0,0,2,0,0,0,0,1],
    [1,0,0,1,1,0,0,0,0,0,0,0,2,2,0,1],
    [1,0,0,1,0,0,0,0,0,0,0,0,0,2,0,1],
    [1,0,0,0,0,0,2,0,0,2,0,0,0,0,0,1],
    [1,3,0,0,0,0,0,0,0,0,0,0,0,0,3,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,3,0,0,0,0,2,0,0,2,0,0,0,0,3,1],
    [1,0,0,1,0,0,0,0,0,0,0,0,0,2,0,1],
    [1,0,0,1,1,0,0,0,0,0,0,0,2,2,0,1],
    [1,0,0,0,0,0,3,0,0,0,2,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  ];

  const WEAPONS = [
    { name: 'Супер-Дробовик', dmg: 65, cd: 0.62, ammo: 2, spread: 0.14, color: '#ff9d2e' },
    { name: 'Кулемет',        dmg: 22, cd: 0.11, ammo: 1, spread: 0.06, color: '#ffe066' },
    { name: 'Плазма',         dmg: 44, cd: 0.22, ammo: 2, spread: 0.04, color: '#38f2ff' },
  ];

  let st = null;
  const keys = {};
  const touchIn = { fwd: false, back: false, left: false, right: false, fire: false };
  let lastTs = 0;

  function isWall(x, y) {
    const mx = Math.floor(x), my = Math.floor(y);
    if (my < 0 || my >= MAP.length || mx < 0 || mx >= MAP[0].length) return true;
    return MAP[my][mx] > 0;
  }

  function findOpenSpot(minDistFromPlayer = 4) {
    for (let tries = 0; tries < 60; tries++) {
      const x = 1.5 + Math.random() * 13;
      const y = 1.5 + Math.random() * 13;
      if (!isWall(x, y) && (!st || Math.hypot(x - st.px, y - st.py) >= minDistFromPlayer)) {
        return { x, y };
      }
    }
    return { x: 13.5, y: 13.5 };
  }

  function spawnWave(wave) {
    const count = 4 + wave * 2;
    for (let i = 0; i < count; i++) {
      const pos = findOpenSpot(4.5);
      const roll = Math.random();
      const type = (wave >= 2 && roll < 0.25) ? 'baron' : roll < 0.6 ? 'pinky' : 'imp';
      const hp = type === 'baron' ? 160 + wave * 20 : type === 'pinky' ? 90 + wave * 12 : 60 + wave * 8;
      st.enemies.push({
        type, x: pos.x, y: pos.y, hp, maxHp: hp,
        speed: type === 'pinky' ? 2.3 : type === 'baron' ? 1.35 : 1.75,
        atkCd: 0.8 + Math.random(), hurt: 0,
      });
    }
    // Spawn medkit + ammo crate
    const mPos = findOpenSpot(2.5);
    const aPos = findOpenSpot(2.5);
    st.pickups.push({ kind: 'hp', x: mPos.x, y: mPos.y });
    st.pickups.push({ kind: 'ammo', x: aPos.x, y: aPos.y });
  }

  function initFPS() {
    st = {
      px: 2.5, py: 2.5, pa: 0.4,
      hp: 100, ammo: 48, kills: 0, wave: 1,
      weapon: 0, fireCd: 0, muzzle: 0, recoil: 0, hurtFlash: 0, bob: 0,
      dead: false,
      enemies: [],
      pickups: [],
      sparks: [],
    };
    fpsGameOver.classList.remove('open');
    spawnWave(1);
    updateWeaponButtons();
    updateHUD();
  }

  function updateHUD() {
    if (!st) return;
    document.getElementById('d-hp').textContent = `${Math.max(0, Math.ceil(st.hp))}%`;
    document.getElementById('d-ammo').textContent = st.ammo;
    document.getElementById('d-kills').textContent = st.kills;
    document.getElementById('d-wave').textContent = st.wave;
  }

  function updateWeaponButtons() {
    document.querySelectorAll('.w-btn').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.w) === st.weapon);
    });
  }

  document.querySelectorAll('.w-btn').forEach(b => {
    b.addEventListener('click', () => {
      if (!st) return;
      st.weapon = Number(b.dataset.w);
      updateWeaponButtons();
    });
  });

  function shoot() {
    if (!st || st.dead || st.fireCd > 0) return;
    const w = WEAPONS[st.weapon];
    if (st.ammo < w.ammo) {
      playTone(150, 90, 0.08, 'square', 0.05);
      return;
    }
    st.ammo -= w.ammo;
    st.fireCd = w.cd;
    st.muzzle = 0.09;
    st.recoil = st.weapon === 0 ? 18 : 8;

    if (st.weapon === 0) playNoise(0.24, 900, 0.18);
    else if (st.weapon === 1) playNoise(0.08, 1600, 0.11);
    else playTone(920, 220, 0.14, 'sawtooth', 0.1);

    // Hitscan check against enemies near center crosshair
    let best = null, bestDist = 14;
    for (const e of st.enemies) {
      const dx = e.x - st.px, dy = e.y - st.py;
      const dist = Math.hypot(dx, dy);
      if (dist > bestDist) continue;
      let ang = Math.atan2(dy, dx) - st.pa;
      while (ang > Math.PI) ang -= Math.PI * 2;
      while (ang < -Math.PI) ang += Math.PI * 2;
      if (Math.abs(ang) < w.spread + 0.35 / Math.max(1, dist)) {
        // Check line of sight
        let blocked = false;
        const steps = Math.ceil(dist * 8);
        for (let s = 1; s < steps; s++) {
          if (isWall(st.px + (dx * s) / steps, st.py + (dy * s) / steps)) { blocked = true; break; }
        }
        if (!blocked) { best = e; bestDist = dist; }
      }
    }

    if (best) {
      const falloff = st.weapon === 0 ? Math.max(0.45, 1.35 - bestDist * 0.11) : 1.0;
      const dmg = Math.round(w.dmg * falloff);
      best.hp -= dmg;
      best.hurt = 0.15;
      playTone(160, 60, 0.08, 'sawtooth', 0.08);
      for (let i = 0; i < 12; i++) {
        st.sparks.push({
          x: RW / 2 + (Math.random() - 0.5) * 40,
          y: RH / 2 + (Math.random() - 0.5) * 30,
          vx: (Math.random() - 0.5) * 220,
          vy: (Math.random() - 0.5) * 200,
          c: st.weapon === 2 ? '#38f2ff' : '#d91c24',
          life: 0.3,
        });
      }
      if (best.hp <= 0) {
        st.enemies = st.enemies.filter(x => x !== best);
        st.kills++;
        if (Math.random() < 0.45) {
          st.pickups.push({ kind: Math.random() < 0.4 ? 'hp' : 'ammo', x: best.x, y: best.y });
        }
        if (st.enemies.length === 0) {
          st.wave++;
          spawnWave(st.wave);
        }
      }
    }
    updateHUD();
  }

  // Controls
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (activeMode !== 'fps' || !st) return;
    if (e.code === 'Digit1') { st.weapon = 0; updateWeaponButtons(); }
    if (e.code === 'Digit2') { st.weapon = 1; updateWeaponButtons(); }
    if (e.code === 'Digit3') { st.weapon = 2; updateWeaponButtons(); }
    if (e.code === 'Space') { e.preventDefault(); shoot(); }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('click', () => {
    if (activeMode !== 'fps') return;
    if (document.pointerLockElement !== canvas) {
      canvas.requestPointerLock?.();
    } else {
      shoot();
    }
  });
  document.addEventListener('pointerlockchange', () => {
    lockHint.style.display = document.pointerLockElement === canvas ? 'none' : 'block';
  });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas && st && !st.dead) {
      st.pa += e.movementX * 0.0028;
    }
  });
  canvas.addEventListener('mousedown', (e) => {
    if (activeMode === 'fps' && e.button === 0 && document.pointerLockElement === canvas) {
      touchIn.fire = true;
    }
  });
  window.addEventListener('mouseup', () => { touchIn.fire = false; });

  function bindTouch(id, prop) {
    const el = document.getElementById(id);
    const on = (e) => { e.preventDefault(); touchIn[prop] = true; };
    const off = (e) => { e.preventDefault(); touchIn[prop] = false; };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  }
  bindTouch('tf-fwd', 'fwd');
  bindTouch('tf-back', 'back');
  bindTouch('tf-left', 'left');
  bindTouch('tf-right', 'right');
  bindTouch('tf-fire', 'fire');
  document.getElementById('btn-fps-retry').addEventListener('click', initFPS);

  // =========================================================
  // Update & Raycast Render
  // =========================================================
  function updateFPS(dt) {
    if (!st || st.dead) return;
    if (st.fireCd > 0) st.fireCd -= dt;
    if (st.muzzle > 0) st.muzzle -= dt;
    if (st.recoil > 0) st.recoil = Math.max(0, st.recoil - 60 * dt);
    if (st.hurtFlash > 0) st.hurtFlash = Math.max(0, st.hurtFlash - 2.5 * dt);

    if (touchIn.fire || keys['Space']) shoot();

    const rotSpd = 2.4 * dt;
    if (keys['ArrowLeft'] || touchIn.left) st.pa -= rotSpd;
    if (keys['ArrowRight'] || touchIn.right) st.pa += rotSpd;

    const moveSpd = 3.5 * dt;
    let mx = 0, my = 0;
    if (keys['KeyW'] || keys['ArrowUp'] || touchIn.fwd) { mx += Math.cos(st.pa) * moveSpd; my += Math.sin(st.pa) * moveSpd; }
    if (keys['KeyS'] || keys['ArrowDown'] || touchIn.back) { mx -= Math.cos(st.pa) * moveSpd; my -= Math.sin(st.pa) * moveSpd; }
    if (keys['KeyA']) { mx += Math.cos(st.pa - Math.PI / 2) * moveSpd; my += Math.sin(st.pa - Math.PI / 2) * moveSpd; }
    if (keys['KeyD']) { mx += Math.cos(st.pa + Math.PI / 2) * moveSpd; my += Math.sin(st.pa + Math.PI / 2) * moveSpd; }

    if (mx !== 0 || my !== 0) st.bob += dt * 10;
    const pad = 0.25;
    if (!isWall(st.px + mx + Math.sign(mx) * pad, st.py)) st.px += mx;
    if (!isWall(st.px, st.py + my + Math.sign(my) * pad)) st.py += my;

    // Pickups
    for (let i = st.pickups.length - 1; i >= 0; i--) {
      const pk = st.pickups[i];
      if (Math.hypot(pk.x - st.px, pk.y - st.py) < 0.7) {
        if (pk.kind === 'hp') { st.hp = Math.min(100, st.hp + 30); playTone(440, 880, 0.12, 'sine', 0.08); }
        else { st.ammo += 20; playTone(320, 620, 0.1, 'triangle', 0.08); }
        st.pickups.splice(i, 1);
        updateHUD();
      }
    }

    // Enemies AI
    for (const e of st.enemies) {
      if (e.hurt > 0) e.hurt -= dt;
      if (e.atkCd > 0) e.atkCd -= dt;
      const dx = st.px - e.x, dy = st.py - e.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 0.85) {
        const nx = e.x + (dx / d) * e.speed * dt;
        const ny = e.y + (dy / d) * e.speed * dt;
        if (!isWall(nx, e.y)) e.x = nx;
        if (!isWall(e.x, ny)) e.y = ny;
      } else if (e.atkCd <= 0) {
        e.atkCd = 0.95;
        const dmg = e.type === 'baron' ? 18 : e.type === 'pinky' ? 12 : 9;
        st.hp -= dmg;
        st.hurtFlash = 0.65;
        playTone(120, 45, 0.16, 'sawtooth', 0.12);
        updateHUD();
        if (st.hp <= 0) {
          st.dead = true;
          document.exitPointerLock?.();
          document.getElementById('fps-stats').textContent = `Хвиля ${st.wave} • Знищено демонів: ${st.kills}`;
          fpsGameOver.classList.add('open');
        }
      }
    }

    for (let i = st.sparks.length - 1; i >= 0; i--) {
      const sp = st.sparks[i];
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt;
      if (sp.life <= 0) st.sparks.splice(i, 1);
    }
  }

  function renderFPS() {
    if (!st) return;

    // Ceiling & Hell Floor
    const ceilGrad = ctx.createLinearGradient(0, 0, 0, RH / 2);
    ceilGrad.addColorStop(0, '#140608');
    ceilGrad.addColorStop(1, '#260c0e');
    ctx.fillStyle = ceilGrad;
    ctx.fillRect(0, 0, RW, RH / 2);

    const floorGrad = ctx.createLinearGradient(0, RH / 2, 0, RH);
    floorGrad.addColorStop(0, '#1a1210');
    floorGrad.addColorStop(1, '#332520');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, RH / 2, RW, RH / 2);

    // Raycast Walls + Z-Buffer
    const FOV = Math.PI / 3;
    const zbuf = new Float32Array(RW);
    for (let x = 0; x < RW; x++) {
      const rayA = st.pa - FOV / 2 + (x / RW) * FOV;
      const cos = Math.cos(rayA), sin = Math.sin(rayA);
      let d = 0.05;
      let hitType = 1;
      let hx = st.px, hy = st.py;
      while (d < 18) {
        hx = st.px + cos * d;
        hy = st.py + sin * d;
        const mx = Math.floor(hx), my = Math.floor(hy);
        if (my < 0 || my >= MAP.length || mx < 0 || mx >= MAP[0].length || MAP[my][mx] > 0) {
          hitType = (my >= 0 && my < MAP.length && mx >= 0 && mx < MAP[0].length) ? MAP[my][mx] : 1;
          break;
        }
        d += 0.04;
      }
      const corrD = Math.max(0.1, d * Math.cos(rayA - st.pa));
      zbuf[x] = corrD;
      const lineH = Math.min(RH * 1.8, RH / corrD);
      const top = (RH - lineH) / 2;
      const shade = Math.max(0.18, 1 - corrD / 13);
      const tex = Math.floor((hx + hy) * 8) % 2 === 0 ? 1 : 0.86;
      const k = shade * tex;

      if (hitType === 2) ctx.fillStyle = `rgb(${Math.floor(145*k)},${Math.floor(42*k)},${Math.floor(38*k)})`;
      else if (hitType === 3) ctx.fillStyle = `rgb(${Math.floor(155*k)},${Math.floor(110*k)},${Math.floor(45*k)})`;
      else ctx.fillStyle = `rgb(${Math.floor(95*k)},${Math.floor(98*k)},${Math.floor(108*k)})`;
      ctx.fillRect(x, top, 1, lineH);
    }

    // Billboard Sprites (Enemies + Pickups)
    const sprites = [
      ...st.enemies.map(e => ({ kind: 'enemy', obj: e, x: e.x, y: e.y })),
      ...st.pickups.map(p => ({ kind: 'pickup', obj: p, x: p.x, y: p.y })),
    ].map(s => {
      const dx = s.x - st.px, dy = s.y - st.py;
      return { ...s, dist: Math.hypot(dx, dy), ang: Math.atan2(dy, dx) };
    }).sort((a, b) => b.dist - a.dist);

    for (const s of sprites) {
      let relA = s.ang - st.pa;
      while (relA > Math.PI) relA -= Math.PI * 2;
      while (relA < -Math.PI) relA += Math.PI * 2;
      if (Math.abs(relA) > FOV * 0.75 || s.dist < 0.35) continue;

      const sx = (0.5 + relA / FOV) * RW;
      const size = Math.min(RH * 1.1, (RH / s.dist) * (s.kind === 'pickup' ? 0.35 : (s.obj.type === 'baron' ? 0.92 : 0.72)));
      const cx = Math.floor(sx);
      if (cx >= 0 && cx < RW && s.dist > zbuf[cx] + 0.15) continue;

      const sy = RH / 2 + (s.kind === 'pickup' ? size * 0.7 : 0);
      if (s.kind === 'pickup') {
        ctx.fillStyle = s.obj.kind === 'hp' ? '#2ee59d' : '#f5ca47';
        ctx.fillRect(sx - size / 2, sy - size / 2, size, size);
        ctx.fillStyle = '#000';
        ctx.font = `bold ${Math.max(8, Math.floor(size * 0.7))}px Orbitron, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.obj.kind === 'hp' ? '+' : 'A', sx, sy);
      } else {
        const e = s.obj;
        const bodyColor = e.hurt > 0 ? '#ffffff' : (e.type === 'baron' ? '#a61c3c' : e.type === 'pinky' ? '#d94862' : '#9c3616');
        ctx.fillStyle = bodyColor;
        ctx.fillRect(sx - size * 0.35, sy - size * 0.45, size * 0.7, size * 0.9);
        // Horns / glowing eyes
        ctx.fillStyle = '#ffeb3b';
        ctx.fillRect(sx - size * 0.18, sy - size * 0.25, size * 0.12, size * 0.1);
        ctx.fillRect(sx + size * 0.06, sy - size * 0.25, size * 0.12, size * 0.1);
        // Enemy HP bar
        if (e.hp < e.maxHp) {
          ctx.fillStyle = '#000';
          ctx.fillRect(sx - size * 0.3, sy - size * 0.56, size * 0.6, 4);
          ctx.fillStyle = '#ff3b3b';
          ctx.fillRect(sx - size * 0.3, sy - size * 0.56, size * 0.6 * (e.hp / e.maxHp), 4);
        }
      }
    }

    // Sparks
    for (const sp of st.sparks) {
      ctx.fillStyle = sp.c;
      ctx.fillRect(sp.x, sp.y, 3, 3);
    }

    // First-Person Weapon Model
    const bobX = Math.sin(st.bob) * 5;
    const bobY = Math.abs(Math.cos(st.bob)) * 5 + st.recoil;
    const wx = RW / 2 + bobX;
    const wy = RH - 12 + bobY;

    if (st.muzzle > 0) {
      ctx.fillStyle = WEAPONS[st.weapon].color;
      ctx.beginPath();
      ctx.arc(wx, wy - 64, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2d2d34';
    ctx.fillRect(wx - 20, wy - 56, 40, 62);
    ctx.fillStyle = st.weapon === 2 ? '#38f2ff' : '#555562';
    ctx.fillRect(wx - 12, wy - 68, 24, 24);

    // Crosshair
    ctx.strokeStyle = 'rgba(255, 230, 120, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(RW / 2 - 7, RH / 2); ctx.lineTo(RW / 2 + 7, RH / 2);
    ctx.moveTo(RW / 2, RH / 2 - 7); ctx.lineTo(RW / 2, RH / 2 + 7);
    ctx.stroke();

    // Red Hurt Vignette
    if (st.hurtFlash > 0) {
      ctx.fillStyle = `rgba(217, 28, 36, ${st.hurtFlash * 0.5})`;
      ctx.fillRect(0, 0, RW, RH);
    }

    // Tactical Minimap (top-left)
    const ms = 4.5;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(6, 6, 16 * ms + 4, 16 * ms + 4);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (MAP[y][x] > 0) {
          ctx.fillStyle = MAP[y][x] === 2 ? '#8c2828' : '#5e6470';
          ctx.fillRect(8 + x * ms, 8 + y * ms, ms - 0.5, ms - 0.5);
        }
      }
    }
    for (const e of st.enemies) {
      ctx.fillStyle = '#ff3b3b';
      ctx.fillRect(8 + e.x * ms - 1.5, 8 + e.y * ms - 1.5, 3, 3);
    }
    ctx.fillStyle = '#2ee59d';
    ctx.fillRect(8 + st.px * ms - 2, 8 + st.py * ms - 2, 4, 4);
  }

  function loop(ts) {
    const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    if (activeMode === 'fps') {
      updateFPS(dt);
      renderFPS();
    }
    requestAnimationFrame(loop);
  }
})();
