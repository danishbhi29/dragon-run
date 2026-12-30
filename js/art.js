/* Dragon Run — Vector Art, Biomes & Animation Renderer */
(function () {
  'use strict';

  const W = 960;
  const H = 400;
  const GROUND_Y = 326;
  const OUTLINE = '#221326';

  // ---------- Color helpers ----------
  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function lerpColor(a, b, t) {
    const ca = hexToRgb(a), cb = hexToRgb(b);
    const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
    const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
    const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
    return `rgb(${r},${g},${bl})`;
  }

  function rgba(hex, alpha) {
    const c = hexToRgb(hex);
    return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  // ---------- Biomes ----------
  const BIOME_LEN = 1200;
  const TRANS_LEN = 190;

  const BIOMES = [
    {
      name: 'Emerald Highlands', icon: '🌲',
      skyTop: '#2d7dd2', skyMid: '#6cb8f0', skyBot: '#c9ecff',
      farMount: '#6a93b8', snow: '#eef7ff', midHill: '#4d9e6e', nearHill: '#357a52',
      groundTop: '#65c64d', groundBody: '#8a5a34', groundDark: '#5d3b21',
      cloud: '#ffffff', night: 0, celestial: 'sun',
      accent: '#4ade80'
    },
    {
      name: 'Amber Badlands', icon: '🌅',
      skyTop: '#4a226e', skyMid: '#e0634b', skyBot: '#ffd166',
      farMount: '#8d4b6b', snow: '#f2b880', midHill: '#b05d4d', nearHill: '#843d38',
      groundTop: '#f2b35c', groundBody: '#b56d3b', groundDark: '#7c4325',
      cloud: '#ffd6a5', night: 0.15, celestial: 'sunset',
      accent: '#fb923c'
    },
    {
      name: 'Volcanic Wastes', icon: '🌋',
      skyTop: '#160b1c', skyMid: '#5e1724', skyBot: '#c8431f',
      farMount: '#3b2233', snow: '#ff7b29', midHill: '#2d1b2b', nearHill: '#1f1320',
      groundTop: '#5b4753', groundBody: '#2f2530', groundDark: '#1a141d',
      cloud: '#5a3d45', night: 0.85, celestial: 'bloodmoon',
      accent: '#ff5a1f'
    },
    {
      name: 'Frostbite Peaks', icon: '🌌',
      skyTop: '#060d24', skyMid: '#12345c', skyBot: '#2b7a85',
      farMount: '#264b73', snow: '#e3f6ff', midHill: '#35688c', nearHill: '#224866',
      groundTop: '#e6f7ff', groundBody: '#8cc0de', groundDark: '#4f86ad',
      cloud: '#a9d6e5', night: 1, celestial: 'moon',
      accent: '#38bdf8'
    },
    {
      name: 'Astral Dragon Realm', icon: '🔮',
      skyTop: '#0b051d', skyMid: '#2a1052', skyBot: '#6b2391',
      farMount: '#3c1d6b', snow: '#c084fc', midHill: '#2e1654', nearHill: '#1e0e3b',
      groundTop: '#7c4dff', groundBody: '#382060', groundDark: '#1e1038',
      cloud: '#9d5cff', night: 1, celestial: 'planet',
      accent: '#c084fc'
    }
  ];

  const COLOR_KEYS = ['skyTop', 'skyMid', 'skyBot', 'farMount', 'snow', 'midHill', 'nearHill', 'groundTop', 'groundBody', 'groundDark', 'cloud', 'accent'];

  function getBiomeInfo(meters) {
    const cyclePos = ((meters % (BIOME_LEN * BIOMES.length)) + BIOME_LEN * BIOMES.length) % (BIOME_LEN * BIOMES.length);
    const idx = Math.floor(cyclePos / BIOME_LEN);
    const local = cyclePos - idx * BIOME_LEN;
    const nextIdx = (idx + 1) % BIOMES.length;

    let t = 0;
    if (local > BIOME_LEN - TRANS_LEN) {
      t = smoothstep((local - (BIOME_LEN - TRANS_LEN)) / TRANS_LEN);
    }
    const a = BIOMES[idx], b = BIOMES[nextIdx];
    const pal = {};
    for (const k of COLOR_KEYS) pal[k] = t === 0 ? a[k] : lerpColor(a[k], b[k], t);
    pal.night = a.night + (b.night - a.night) * t;

    const weights = [0, 0, 0, 0, 0];
    weights[idx] = 1 - t;
    weights[nextIdx] += t;

    return { idx, nextIdx, t, pal, weights, biome: t > 0.5 ? b : a };
  }

  // ---------- Precomputed deterministic field for stars & mountains ----------
  const STARS = [];
  for (let i = 0; i < 110; i++) {
    STARS.push({
      x: (i * 173.3 + 41) % W,
      y: (i * 97.7 + 13) % (GROUND_Y - 90),
      r: (i % 3 === 0) ? 1.8 : (i % 2 === 0 ? 1.3 : 0.9),
      p: i * 1.37
    });
  }

  function ridgeY(x, seed, amp) {
    return Math.sin(x * 0.0045 + seed) * amp * 0.55 +
           Math.sin(x * 0.011 + seed * 2.1) * amp * 0.28 +
           Math.sin(x * 0.023 + seed * 4.7) * amp * 0.17;
  }

  function drawStars(ctx, alpha, worldX, time) {
    if (alpha <= 0.02) return;
    ctx.save();
    for (const s of STARS) {
      const sx = ((s.x - worldX * 0.015) % W + W) % W;
      const tw = 0.55 + 0.45 * Math.sin(time * 2.4 + s.p);
      ctx.globalAlpha = alpha * tw;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Occasional shooting star
    const cycle = time % 6.5;
    if (cycle < 0.9) {
      const p = cycle / 0.9;
      const sx = 820 - p * 520;
      const sy = 30 + p * 140;
      const grad = ctx.createLinearGradient(sx, sy, sx + 110, sy - 30);
      grad.addColorStop(0, `rgba(255,255,255,${alpha * (1 - p)})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 110, sy - 30);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAurora(ctx, weight, time) {
    if (weight <= 0.02) return;
    ctx.save();
    const colors = ['rgba(52, 246, 178, ', 'rgba(80, 210, 255, ', 'rgba(170, 110, 255, '];
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      const baseY = 55 + band * 26;
      for (let x = 0; x <= W; x += 24) {
        const y = baseY + Math.sin(x * 0.009 + time * 0.55 + band * 1.8) * 20 +
                  Math.sin(x * 0.02 - time * 0.35 + band) * 9;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 24) {
        const y = baseY + 55 + Math.sin(x * 0.009 + time * 0.55 + band * 1.8 + 0.6) * 22;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, baseY - 20, 0, baseY + 85);
      const pulse = 0.16 + 0.08 * Math.sin(time * 0.9 + band);
      g.addColorStop(0, colors[band] + '0)');
      g.addColorStop(0.5, colors[band] + (pulse * weight) + ')');
      g.addColorStop(1, colors[band] + '0)');
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCelestial(ctx, type, alpha, time, colors) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (type === 'sun') {
      const x = 745, y = 92;
      const g = ctx.createRadialGradient(x, y, 10, x, y, 95);
      g.addColorStop(0, 'rgba(255,244,170,0.85)');
      g.addColorStop(1, 'rgba(255,244,170,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 95, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff4a8';
      ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x - 4, y - 4, 25, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'sunset') {
      const x = 710, y = 205;
      const g = ctx.createRadialGradient(x, y, 20, x, y, 150);
      g.addColorStop(0, 'rgba(255,170,60,0.65)');
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 150, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffcf5c';
      ctx.beginPath(); ctx.arc(x, y, 56, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,170,0.55)';
      ctx.fillRect(x - 56, y - 12, 112, 5);
      ctx.fillRect(x - 50, y + 12, 100, 4);
    } else if (type === 'bloodmoon') {
      const x = 750, y = 88;
      const g = ctx.createRadialGradient(x, y, 20, x, y, 110);
      g.addColorStop(0, 'rgba(255,70,30,0.55)');
      g.addColorStop(1, 'rgba(255,40,10,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 110, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e0482a';
      ctx.beginPath(); ctx.arc(x, y, 38, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1118';
      ctx.beginPath(); ctx.arc(x + 6, y - 5, 32, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'moon') {
      const x = 740, y = 85;
      ctx.fillStyle = 'rgba(220,240,255,0.12)';
      ctx.beginPath(); ctx.arc(x, y, 62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8f4ff';
      ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#12345c';
      ctx.beginPath(); ctx.arc(x + 12, y - 8, 26, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'planet') {
      const x = 735, y = 95;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.32);
      ctx.strokeStyle = 'rgba(232, 160, 255, 0.55)';
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.ellipse(0, 0, 68, 17, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      const g = ctx.createLinearGradient(x - 32, y - 32, x + 32, y + 32);
      g.addColorStop(0, '#f0abfc');
      g.addColorStop(0.5, '#a855f7');
      g.addColorStop(1, '#4c1d95');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 32, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.32);
      ctx.strokeStyle = 'rgba(250, 215, 255, 0.85)';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.ellipse(0, 0, 68, 17, 0, 0.08, Math.PI - 0.08); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCloudShape(ctx, x, y, s, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 22 * s, y - 10 * s, 26 * s, 0, Math.PI * 2);
    ctx.arc(x + 50 * s, y - 2 * s, 21 * s, 0, Math.PI * 2);
    ctx.arc(x + 26 * s, y + 8 * s, 22 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPine(ctx, x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - 42 * s);
    ctx.lineTo(x - 15 * s, y - 18 * s);
    ctx.lineTo(x - 9 * s, y - 18 * s);
    ctx.lineTo(x - 20 * s, y);
    ctx.lineTo(x + 20 * s, y);
    ctx.lineTo(x + 9 * s, y - 18 * s);
    ctx.lineTo(x + 15 * s, y - 18 * s);
    ctx.closePath();
    ctx.fill();
  }

  function drawLandmarks(ctx, worldX, weights, time, pal) {
    const spacing = 310;
    const offset = worldX * 0.35;
    const startIdx = Math.floor(offset / spacing) - 1;
    const baseY = GROUND_Y - 58;

    ctx.save();
    for (let i = startIdx; i < startIdx + 6; i++) {
      const x = i * spacing - offset + ((i * 73) % 70);
      const variant = Math.abs(i) % 3;
      const jitterY = ((i * 37) % 14);

      // Biome 0: castle towers & pine trees
      if (weights[0] > 0.02) {
        ctx.globalAlpha = weights[0];
        ctx.fillStyle = pal.midHill;
        if (variant === 0) {
          // distant castle
          ctx.fillStyle = '#3d6e8f';
          ctx.globalAlpha = weights[0] * 0.65;
          ctx.fillRect(x - 24, baseY - 34, 48, 34);
          ctx.fillRect(x - 34, baseY - 52, 16, 52);
          ctx.fillRect(x + 18, baseY - 52, 16, 52);
          ctx.beginPath();
          ctx.moveTo(x - 37, baseY - 52); ctx.lineTo(x - 26, baseY - 70); ctx.lineTo(x - 15, baseY - 52);
          ctx.moveTo(x + 15, baseY - 52); ctx.lineTo(x + 26, baseY - 70); ctx.lineTo(x + 37, baseY - 52);
          ctx.fill();
        } else {
          ctx.fillStyle = '#2c6e4b';
          drawPine(ctx, x, baseY + 12, 1.1, '#2c6e4b');
          drawPine(ctx, x + 28, baseY + 15, 0.85, '#2c6e4b');
          drawPine(ctx, x - 30, baseY + 16, 0.75, '#2c6e4b');
        }
      }

      // Biome 1: cacti & desert spires
      if (weights[1] > 0.02) {
        ctx.globalAlpha = weights[1];
        ctx.fillStyle = '#6e3b35';
        if (variant === 1) {
          // Saguaro cactus silhouette
          ctx.strokeStyle = '#5c4a34';
          ctx.lineWidth = 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x, baseY + 26); ctx.lineTo(x, baseY - 22);
          ctx.moveTo(x, baseY + 4); ctx.lineTo(x - 14, baseY + 4); ctx.lineTo(x - 14, baseY - 10);
          ctx.moveTo(x, baseY - 2); ctx.lineTo(x + 14, baseY - 2); ctx.lineTo(x + 14, baseY - 18);
          ctx.stroke();
          ctx.lineCap = 'butt';
        } else {
          ctx.fillStyle = '#9a5444';
          ctx.beginPath();
          ctx.moveTo(x - 34, baseY + 26); ctx.lineTo(x - 24, baseY - 12);
          ctx.lineTo(x + 20, baseY - 12); ctx.lineTo(x + 32, baseY + 26);
          ctx.closePath(); ctx.fill();
        }
      }

      // Biome 2: erupting volcanoes with lava
      if (weights[2] > 0.02) {
        ctx.globalAlpha = weights[2];
        const vx = x, vy = baseY + 34;
        ctx.fillStyle = '#251524';
        ctx.beginPath();
        ctx.moveTo(vx - 95, vy); ctx.lineTo(vx - 24, vy - 92);
        ctx.lineTo(vx + 24, vy - 92); ctx.lineTo(vx + 95, vy);
        ctx.closePath(); ctx.fill();
        // lava streams
        ctx.strokeStyle = '#ff6a1a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(vx - 16, vy - 90); ctx.lineTo(vx - 30, vy - 52); ctx.lineTo(vx - 44, vy - 22);
        ctx.moveTo(vx + 12, vy - 90); ctx.lineTo(vx + 26, vy - 48);
        ctx.stroke();
        // lava crater glow
        ctx.fillStyle = '#ffb703';
        ctx.beginPath(); ctx.ellipse(vx, vy - 92, 22, 5, 0, 0, Math.PI * 2); ctx.fill();
        // smoke puffs
        for (let s = 0; s < 4; s++) {
          const prog = ((time * 0.35 + s * 0.25) % 1);
          ctx.fillStyle = `rgba(90,60,70,${(1 - prog) * 0.55})`;
          ctx.beginPath();
          ctx.arc(vx + Math.sin(prog * 6 + s) * 16, vy - 98 - prog * 80, 10 + prog * 22, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Biome 3: snowy pines
      if (weights[3] > 0.02) {
        ctx.globalAlpha = weights[3];
        drawPine(ctx, x, baseY + 18, 1.25, '#1c3d5a');
        drawPine(ctx, x - 26, baseY + 22, 0.95, '#21496b');
        drawPine(ctx, x + 30, baseY + 20, 1.05, '#1c3d5a');
        ctx.fillStyle = 'rgba(230,247,255,0.75)';
        ctx.beginPath();
        ctx.moveTo(x, baseY + 18 - 52); ctx.lineTo(x - 9, baseY + 18 - 34); ctx.lineTo(x + 9, baseY + 18 - 34);
        ctx.closePath(); ctx.fill();
      }

      // Biome 4: floating crystal islands
      if (weights[4] > 0.02) {
        ctx.globalAlpha = weights[4];
        const fy = 150 + jitterY + Math.sin(time * 1.3 + i) * 8;
        ctx.fillStyle = '#3b1d6e';
        ctx.beginPath();
        ctx.moveTo(x - 46, fy); ctx.lineTo(x + 46, fy); ctx.lineTo(x + 12, fy + 34); ctx.lineTo(x - 16, fy + 28);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#6b35b8';
        ctx.fillRect(x - 46, fy - 6, 92, 8);
        // crystals on island
        ctx.fillStyle = '#d8b4fe';
        ctx.beginPath();
        ctx.moveTo(x - 8, fy - 6); ctx.lineTo(x - 2, fy - 42); ctx.lineTo(x + 8, fy - 6);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#c084fc';
        ctx.beginPath();
        ctx.moveTo(x + 10, fy - 6); ctx.lineTo(x + 22, fy - 28); ctx.lineTo(x + 28, fy - 6);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawBackground(ctx, time, worldX, biomeInfo) {
    const { pal, weights } = biomeInfo;

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(0.55, pal.skyMid);
    sky.addColorStop(1, pal.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    drawStars(ctx, pal.night, worldX, time);

    if (weights[3] > 0.02) drawAurora(ctx, weights[3], time);

    drawCelestial(ctx, 'sun', weights[0], time, pal);
    drawCelestial(ctx, 'sunset', weights[1], time, pal);
    drawCelestial(ctx, 'bloodmoon', weights[2], time, pal);
    drawCelestial(ctx, 'moon', weights[3], time, pal);
    drawCelestial(ctx, 'planet', weights[4], time, pal);

    // Clouds
    const cloudSpacing = 250;
    const cOff = worldX * 0.12;
    const cStart = Math.floor(cOff / cloudSpacing) - 1;
    const cloudAlpha = weights[2] > 0.5 ? 0.35 : 0.72;
    for (let i = cStart; i < cStart + 6; i++) {
      const cx = i * cloudSpacing - cOff + ((i * 53) % 60);
      const cy = 48 + ((Math.abs(i) * 41) % 85);
      const cs = 0.8 + (Math.abs(i) % 3) * 0.22;
      drawCloudShape(ctx, cx, cy, cs, pal.cloud, cloudAlpha);
    }

    // Far mountain ridge
    ctx.fillStyle = pal.farMount;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    const farScroll = worldX * 0.2;
    for (let x = 0; x <= W + 12; x += 12) {
      const y = GROUND_Y - 95 - ridgeY(x + farScroll, 1.7, 78);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Far snow / lava caps along ridge
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = pal.snow;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let started = false;
    for (let x = 0; x <= W + 12; x += 12) {
      const y = GROUND_Y - 95 - ridgeY(x + farScroll, 1.7, 78);
      if (y < GROUND_Y - 130) {
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      } else {
        started = false;
      }
    }
    ctx.stroke();
    ctx.restore();

    // Landmarks between far & mid
    drawLandmarks(ctx, worldX, weights, time, pal);

    // Mid rolling hills
    ctx.fillStyle = pal.midHill;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= W + 10; x += 10) {
      const y = GROUND_Y - 46 - Math.sin((x + worldX * 0.38) * 0.012) * 18 - Math.sin((x + worldX * 0.38) * 0.027) * 8;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Near hills
    ctx.fillStyle = pal.nearHill;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= W + 10; x += 10) {
      const y = GROUND_Y - 20 - Math.sin((x + worldX * 0.6) * 0.016 + 2) * 12 - Math.sin((x + worldX * 0.6) * 0.035) * 5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Ambient biome weather (deterministic, zero allocation)
    drawAmbientWeather(ctx, weights, time);
  }

  function drawAmbientWeather(ctx, weights, time) {
    ctx.save();
    // Snow (Frost)
    if (weights[3] > 0.02) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 48; i++) {
        const sx = ((i * 137 + time * (22 + (i % 5) * 8) + Math.sin(time + i) * 14) % W + W) % W;
        const sy = (i * 83 + time * (36 + (i % 4) * 12)) % GROUND_Y;
        ctx.globalAlpha = weights[3] * 0.8;
        ctx.beginPath(); ctx.arc(sx, sy, 1.5 + (i % 3) * 0.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Rising embers (Volcanic)
    if (weights[2] > 0.02) {
      for (let i = 0; i < 34; i++) {
        const sx = ((i * 163 - time * (25 + (i % 4) * 10)) % W + W) % W;
        const sy = ((GROUND_Y - (i * 71 + time * (40 + (i % 3) * 22)) % GROUND_Y) % GROUND_Y + GROUND_Y) % GROUND_Y;
        ctx.globalAlpha = weights[2] * (0.4 + 0.4 * Math.sin(time * 5 + i));
        ctx.fillStyle = i % 2 === 0 ? '#ff9f1c' : '#ff4d00';
        ctx.beginPath(); ctx.arc(sx, sy, 1.6 + (i % 2), 0, Math.PI * 2); ctx.fill();
      }
    }
    // Fireflies (Emerald)
    if (weights[0] > 0.02) {
      for (let i = 0; i < 16; i++) {
        const sx = ((i * 211 - time * 18) % W + W) % W;
        const sy = GROUND_Y - 30 - ((i * 43) % 110) + Math.sin(time * 2 + i) * 12;
        ctx.globalAlpha = weights[0] * (0.35 + 0.45 * Math.sin(time * 3.5 + i * 2));
        ctx.fillStyle = '#e9ff70';
        ctx.beginPath(); ctx.arc(sx, sy, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Wind leaves / sand streaks (Badlands)
    if (weights[1] > 0.02) {
      ctx.strokeStyle = 'rgba(255, 220, 150, 0.45)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const sx = ((i * 197 - time * 220) % W + W) % W;
        const sy = GROUND_Y - 20 - ((i * 47) % 180);
        ctx.globalAlpha = weights[1] * 0.6;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 18, sy - 2); ctx.stroke();
      }
    }
    // Cosmic sparkles
    if (weights[4] > 0.02) {
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 149 - time * 32) % W + W) % W;
        const sy = ((i * 67 + Math.sin(time + i) * 20) % GROUND_Y + GROUND_Y) % GROUND_Y;
        ctx.globalAlpha = weights[4] * (0.4 + 0.5 * Math.sin(time * 4 + i));
        ctx.fillStyle = i % 2 ? '#e9d5ff' : '#67e8f9';
        ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
      }
    }
    ctx.restore();
  }

  function drawGround(ctx, worldX, biomeInfo) {
    const { pal, weights } = biomeInfo;
    const g = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    g.addColorStop(0, pal.groundBody);
    g.addColorStop(1, pal.groundDark);
    ctx.fillStyle = g;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

    // Surface grass/snow/sand strip
    ctx.fillStyle = pal.groundTop;
    ctx.fillRect(0, GROUND_Y, W, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, GROUND_Y + 8, W, 2);

    // Scrolling pebbles, cracks, blades
    const seg = 48;
    const off = worldX % seg;
    for (let i = -1; i < W / seg + 2; i++) {
      const x = i * seg - off;
      const idx = Math.floor((x + worldX) / seg);
      const r1 = Math.abs(Math.sin(idx * 12.9898) * 43758.5453) % 1;

      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.ellipse(x + 14, GROUND_Y + 22 + r1 * 28, 5 + r1 * 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 26, GROUND_Y + 15 + r1 * 20, 6, 3);

      // Top strip details per biome
      if (weights[0] > 0.05 || weights[1] > 0.05) {
        ctx.strokeStyle = pal.groundTop;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 8, GROUND_Y + 2); ctx.lineTo(x + 5, GROUND_Y - 6);
        ctx.moveTo(x + 11, GROUND_Y + 2); ctx.lineTo(x + 12, GROUND_Y - 8);
        ctx.stroke();
      }
    }

    // Lava cracks in volcanic biome
    if (weights[2] > 0.03) {
      ctx.save();
      ctx.globalAlpha = weights[2];
      ctx.strokeStyle = '#ff6b00';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#ff6b00';
      ctx.shadowBlur = 8;
      const lOff = worldX % 160;
      for (let i = -1; i < W / 160 + 2; i++) {
        const x = i * 160 - lOff + 20;
        ctx.beginPath();
        ctx.moveTo(x, GROUND_Y + 11);
        ctx.lineTo(x + 14, GROUND_Y + 26);
        ctx.lineTo(x + 6, GROUND_Y + 40);
        ctx.lineTo(x + 24, GROUND_Y + 56);
        ctx.moveTo(x + 14, GROUND_Y + 26);
        ctx.lineTo(x + 32, GROUND_Y + 22);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Cosmic glowing runes
    if (weights[4] > 0.03) {
      ctx.save();
      ctx.globalAlpha = weights[4] * 0.8;
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 1.6;
      const rOff = worldX % 130;
      for (let i = -1; i < W / 130 + 2; i++) {
        const x = i * 130 - rOff + 40;
        ctx.strokeRect(x, GROUND_Y + 24, 10, 10);
        ctx.beginPath(); ctx.moveTo(x + 5, GROUND_Y + 18); ctx.lineTo(x + 5, GROUND_Y + 40); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // =====================================================
  // DRAGON
  // =====================================================
  function drawHeartPath(ctx, x, y, size) {
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.32);
    ctx.bezierCurveTo(x, y - size * 0.25, x - size * 0.55, y - size * 0.25, x - size * 0.55, y + size * 0.1);
    ctx.bezierCurveTo(x - size * 0.55, y + size * 0.45, x, y + size * 0.72, x, y + size);
    ctx.bezierCurveTo(x, y + size * 0.72, x + size * 0.55, y + size * 0.45, x + size * 0.55, y + size * 0.1);
    ctx.bezierCurveTo(x + size * 0.55, y - size * 0.25, x, y - size * 0.25, x, y + size * 0.32);
    ctx.closePath();
  }

  function drawLeg(ctx, hipX, hipY, phase, bodyCol, legShade) {
    const swing = Math.sin(phase);
    const lift = Math.max(0, Math.cos(phase)) * 11;
    const kneeX = hipX + swing * 12;
    const kneeY = hipY + 11 - lift * 0.4;
    const footX = hipX + swing * 17;
    const footY = hipY + 22 - lift;

    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();

    ctx.strokeStyle = legShade;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();

    // Claws
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.moveTo(footX + 2, footY - 3); ctx.lineTo(footX + 10, footY - 1); ctx.lineTo(footX + 2, footY + 2);
    ctx.fill();
  }

  function drawWing(ctx, shoulderX, shoulderY, angle, size, memCol1, memCol2, boneCol) {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(angle);
    ctx.scale(size, size);

    // Membrane
    const g = ctx.createLinearGradient(0, -44, 34, 8);
    g.addColorStop(0, memCol1);
    g.addColorStop(1, memCol2);
    ctx.fillStyle = g;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(8, -34, 30, -48); // leading edge to wing tip
    ctx.quadraticCurveTo(28, -28, 26, -22); // finger 1 scallop
    ctx.quadraticCurveTo(18, -18, 14, -12); // finger 2 scallop
    ctx.quadraticCurveTo(6, -6, -2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wing bones
    ctx.strokeStyle = boneCol;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(30, -48);
    ctx.moveTo(8, -14); ctx.lineTo(26, -22);
    ctx.moveTo(5, -8); ctx.lineTo(14, -12);
    ctx.stroke();

    ctx.restore();
  }

  function drawDragon(ctx, d, time) {
    ctx.save();

    // Invulnerability blink (smooth alpha oscillation)
    if (d.invuln > 0 && !d.golden) {
      ctx.globalAlpha = 0.5 + 0.45 * Math.sin(time * 34);
    }

    const golden = d.golden > 0;
    const bodyMain = golden ? '#ffd54a' : '#ef4444';
    const bodyHi = golden ? '#fef08a' : '#ff7a45';
    const bodyDark = golden ? '#d97706' : '#b91c1c';
    const bellyCol = golden ? '#fffbeb' : '#ffd88a';
    const mem1 = golden ? '#fde047' : '#ff9e3d';
    const mem2 = golden ? '#f59e0b' : '#d92626';

    if (golden) {
      const aura = ctx.createRadialGradient(d.x + 38, d.y - 28, 10, d.x + 38, d.y - 28, 78);
      aura.addColorStop(0, 'rgba(255, 220, 70, 0.42)');
      aura.addColorStop(1, 'rgba(255, 140, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(d.x + 38, d.y - 28, 78, 0, Math.PI * 2); ctx.fill();
    }

    const ducking = d.ducking && d.onGround && !d.dead;
    const airborne = !d.onGround && !d.dead;
    const fireOpen = Math.max(d.mouthOpen || 0, d.firing ? 1 : 0);

    // Local coordinate system: origin at (d.x, d.y) -> ground/feet point
    ctx.translate(d.x + 36, d.y);

    if (d.dead) {
      ctx.translate(0, -26);
      ctx.rotate(d.deadRot || 0);
      ctx.translate(0, 26);
    } else if (airborne) {
      ctx.translate(0, -24);
      const tilt = d.diving ? 0.48 : Math.max(-0.28, Math.min(0.22, d.vy * 0.00032));
      ctx.rotate(tilt);
      ctx.translate(0, 24);
    }

    // --- DUCKING POSE ---
    if (ducking) {
      const p = time * 26;
      // Tail low
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 13; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-22, -14); ctx.quadraticCurveTo(-44, -12, -54, -20 + Math.sin(p * 0.5) * 3); ctx.stroke();
      ctx.strokeStyle = bodyDark; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-22, -14); ctx.quadraticCurveTo(-44, -12, -54, -20 + Math.sin(p * 0.5) * 3); ctx.stroke();
      // Tail spade
      ctx.fillStyle = mem1;
      ctx.beginPath(); ctx.moveTo(-53, -25); ctx.lineTo(-64, -20); ctx.lineTo(-53, -13); ctx.closePath(); ctx.fill();

      // Far legs
      drawLeg(ctx, -12, -10, p + Math.PI, bodyDark, bodyDark);
      drawLeg(ctx, 12, -10, p, bodyDark, bodyDark);

      // Low long body
      ctx.fillStyle = bodyMain;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(-4, -17, 27, 13, -0.06, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      // Belly strip
      ctx.fillStyle = bellyCol;
      ctx.beginPath();
      ctx.ellipse(2, -11, 22, 6, -0.05, 0, Math.PI);
      ctx.fill();

      // Back spikes
      ctx.fillStyle = bellyCol;
      for (let i = 0; i < 4; i++) {
        const sx = -22 + i * 10;
        ctx.beginPath();
        ctx.moveTo(sx, -27); ctx.lineTo(sx + 4, -34); ctx.lineTo(sx + 8, -26);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      // Small folded wing tucked back along the body
      drawWing(ctx, -6, -24, -2.0 + Math.sin(time * 22) * 0.12, 0.75, mem1, mem2, bodyDark);

      // Head stretched forward low
      const hx = 28, hy = -22;
      ctx.fillStyle = bodyMain;
      ctx.beginPath();
      ctx.moveTo(hx - 12, hy - 9);
      ctx.lineTo(hx + 22, hy - 5 - fireOpen * 2);
      ctx.lineTo(hx + 24, hy + 4);
      ctx.lineTo(hx + 4, hy + 10);
      ctx.lineTo(hx - 12, hy + 8);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // Jaw open for fire
      ctx.save();
      ctx.translate(hx + 2, hy + 6);
      ctx.rotate(fireOpen * 0.38);
      ctx.fillStyle = bodyDark;
      ctx.beginPath();
      ctx.moveTo(-8, 0); ctx.lineTo(21, -1); ctx.lineTo(19, 6); ctx.lineTo(-4, 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();

      // Horns swept back
      ctx.fillStyle = '#fff1d0';
      ctx.beginPath();
      ctx.moveTo(hx - 6, hy - 9); ctx.lineTo(hx - 22, hy - 20); ctx.lineTo(hx - 2, hy - 11);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // Eye
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(hx + 8, hy - 3, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(hx + 8, hy - 6, 2, 6);

      // Near legs scurrying
      drawLeg(ctx, -10, -9, p + Math.PI * 0.5, bodyMain, bodyMain);
      drawLeg(ctx, 14, -9, p + Math.PI * 1.5, bodyMain, bodyMain);

      ctx.restore();
      return;
    }

    // --- STANDING / AIRBORNE POSE ---
    const runP = time * 19;
    const bob = airborne ? Math.sin(time * 8) * 2 : (d.onGround ? Math.abs(Math.sin(runP)) * -3.5 : 0);
    ctx.translate(0, bob);

    // Tail (S-curve with spade tip)
    const wag = Math.sin(time * (airborne ? 10 : 15)) * 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(-22, -24);
    ctx.quadraticCurveTo(-44, -28 + wag * 0.5, -58, -38 + wag);
    ctx.stroke();
    ctx.strokeStyle = bodyMain; ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(-22, -24);
    ctx.quadraticCurveTo(-44, -28 + wag * 0.5, -58, -38 + wag);
    ctx.stroke();
    // Tail spade
    ctx.fillStyle = mem1; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-57, -45 + wag); ctx.lineTo(-69, -37 + wag); ctx.lineTo(-55, -30 + wag);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Far wing (behind body)
    const flapBase = airborne ? Math.sin(d.wingPhase || time * 18) : Math.sin(time * 10) * 0.5;
    drawWing(ctx, -4, -40, -0.55 - flapBase * 0.65, 1.05, bodyDark, bodyDark, OUTLINE);

    // Far legs
    if (airborne) {
      drawLeg(ctx, -8, -18, 2.2, bodyDark, bodyDark);
      drawLeg(ctx, 12, -18, 2.6, bodyDark, bodyDark);
    } else {
      drawLeg(ctx, -12, -16, runP + Math.PI, bodyDark, bodyDark);
      drawLeg(ctx, 10, -16, runP, bodyDark, bodyDark);
    }

    // Body pear/oval
    ctx.fillStyle = bodyMain;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(-3, -26, 25, 19, -0.18, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // Belly scales
    ctx.fillStyle = bellyCol;
    ctx.beginPath();
    ctx.ellipse(6, -24, 15, 14, -0.25, -0.5, 1.5);
    ctx.quadraticCurveTo(-6, -16, -2, -32);
    ctx.closePath();
    ctx.fill();
    // Belly lines
    ctx.strokeStyle = 'rgba(140,80,20,0.35)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(1 + i, -30 + i * 6); ctx.quadraticCurveTo(11, -28 + i * 6, 18, -25 + i * 6);
      ctx.stroke();
    }

    // Back spikes along spine
    ctx.fillStyle = bellyCol;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) {
      const sx = -24 + i * 9;
      const sy = -35 - i * 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy + 4);
      ctx.lineTo(sx - 3, sy - 7);
      ctx.lineTo(sx + 7, sy + 1);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Neck + Head
    const hx = 22, hy = -44 - fireOpen * 2;
    // Neck bridge
    ctx.fillStyle = bodyMain;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(4, -34); ctx.lineTo(hx - 2, hy - 8); ctx.lineTo(hx + 12, hy - 4); ctx.lineTo(20, -22);
    ctx.closePath();
    ctx.fill();
    // cover inner seam
    ctx.fillStyle = bodyMain;
    ctx.beginPath(); ctx.ellipse(10, -33, 11, 13, 0.4, 0, Math.PI * 2); ctx.fill();

    // Mouth interior glow when breathing fire
    if (fireOpen > 0.1) {
      ctx.fillStyle = `rgba(255, 220, 80, ${fireOpen})`;
      ctx.beginPath(); ctx.arc(hx + 22, hy + 9, 9 * fireOpen, 0, Math.PI * 2); ctx.fill();
    }

    // Upper snout & head
    ctx.fillStyle = bodyMain;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx - 12, hy - 6);
    ctx.quadraticCurveTo(hx - 4, hy - 17, hx + 8, hy - 13);
    ctx.lineTo(hx + 28, hy - 6);
    ctx.quadraticCurveTo(hx + 33, hy - 2, hx + 27, hy + 3);
    ctx.lineTo(hx + 4, hy + 7);
    ctx.lineTo(hx - 12, hy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Nostril + snout highlight
    ctx.fillStyle = bodyHi;
    ctx.beginPath(); ctx.ellipse(hx + 16, hy - 6, 9, 3.2, 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(hx + 25, hy - 2, 1.7, 0, Math.PI * 2); ctx.fill();

    // Lower jaw (rotates open with fireOpen)
    ctx.save();
    ctx.translate(hx + 1, hy + 6);
    ctx.rotate(fireOpen * 0.45);
    ctx.fillStyle = bodyDark;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-6, 0); ctx.lineTo(24, -2); ctx.lineTo(22, 6); ctx.lineTo(-2, 7);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Teeth
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(12, -1); ctx.lineTo(15, 3); ctx.lineTo(18, -1);
    ctx.fill();
    ctx.restore();

    // Big cream horns swept back
    ctx.fillStyle = '#fff1d0';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - 12); ctx.quadraticCurveTo(hx - 20, hy - 26, hx - 27, hy - 25);
    ctx.quadraticCurveTo(hx - 17, hy - 16, hx + 1, hy - 8);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Eye
    if (d.dead) {
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(hx + 4, hy - 8); ctx.lineTo(hx + 12, hy);
      ctx.moveTo(hx + 12, hy - 8); ctx.lineTo(hx + 4, hy);
      ctx.stroke();
      // Tongue out
      ctx.fillStyle = '#fb7185';
      ctx.beginPath(); ctx.ellipse(hx + 20, hy + 10, 5, 3, 0.4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.ellipse(hx + 8, hy - 4, 5.2, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(hx + 7.5, hy - 8, 2.4, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(hx + 6, hy - 7, 2, 2);
      // Fierce brow
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(hx + 1, hy - 10); ctx.lineTo(hx + 14, hy - 8); ctx.stroke();
    }

    // Near legs
    if (airborne) {
      drawLeg(ctx, -6, -16, 1.6 + (d.diving ? -0.6 : 0), bodyMain, bodyMain);
      drawLeg(ctx, 14, -16, 2.0 + (d.diving ? -0.6 : 0), bodyMain, bodyMain);
    } else {
      drawLeg(ctx, -10, -14, runP, bodyMain, bodyMain);
      drawLeg(ctx, 12, -14, runP + Math.PI, bodyMain, bodyMain);
    }

    // Near wing (big expressive flap)
    const nearAngle = airborne ? (-0.15 - flapBase * 0.85) : (-0.7 + Math.sin(time * 11) * 0.28);
    const wingSize = airborne ? 1.3 : 0.95;
    drawWing(ctx, -2, -38, nearAngle, wingSize, mem1, mem2, bodyDark);

    ctx.restore();
  }

  // Flame breath cone — geometry matches game's flame cone collision (halfH = 14 + dist*0.30)
  function drawFlameBreath(ctx, mx, my, time) {
    ctx.save();
    const len = 262;
    const flick = Math.sin(time * 63) * 0.5 + Math.cos(time * 47) * 0.5;

    // Outer warm glow
    const g = ctx.createRadialGradient(mx + 40, my, 10, mx + 80, my, 200);
    g.addColorStop(0, 'rgba(255, 150, 30, 0.42)');
    g.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(mx + 70, my, 160, 0, Math.PI * 2); ctx.fill();

    // Draw 3 layered turbulent cones: red outer, orange mid, yellow-white core
    const layers = [
      { lenMul: 1.05, wMul: 1.06, c1: 'rgba(255,55,0,0.85)', c2: 'rgba(220,30,0,0)', phase: 0 },
      { lenMul: 0.9, wMul: 0.76, c1: '#ff8c00', c2: 'rgba(255,110,0,0)', phase: 2.1 },
      { lenMul: 0.68, wMul: 0.46, c1: '#fff3b0', c2: 'rgba(255,230,100,0)', phase: 4.2 }
    ];

    for (const L of layers) {
      const LEN = len * L.lenMul + flick * 18;
      const grad = ctx.createLinearGradient(mx, my, mx + LEN, my);
      grad.addColorStop(0, '#fffbe0');
      grad.addColorStop(0.25, L.c1);
      grad.addColorStop(1, L.c2);
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(mx - 2, my - 7);
      const steps = 10;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const dist = t * LEN;
        const hw = (20 + dist * 0.36) * L.wMul;
        const wave = Math.sin(time * 42 - t * 11 + L.phase) * hw * 0.24 * t;
        ctx.lineTo(mx + dist, my - hw + wave);
      }
      for (let i = steps; i >= 1; i--) {
        const t = i / steps;
        const dist = t * LEN;
        const hw = (20 + dist * 0.36) * L.wMul;
        const wave = Math.sin(time * 39 - t * 10 + L.phase + 1.5) * hw * 0.24 * t;
        ctx.lineTo(mx + dist, my + hw + wave);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Muzzle flash burst
    ctx.fillStyle = 'rgba(255,240,170,0.9)';
    ctx.beginPath();
    ctx.ellipse(mx + 8, my, 18 + flick * 3, 13 + flick * 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // =====================================================
  // OBSTACLES
  // =====================================================
  function applyBurnTint(ctx, progress, x, y, w, h) {
    if (!progress || progress <= 0) return;
    const p = Math.min(1, progress);
    ctx.save();
    // Char darkening overlay & little flames
    ctx.globalAlpha = p * 0.55;
    ctx.fillStyle = '#1f130d';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + h * 0.6, w * 0.45 * p + 6, h * 0.42 * p + 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBarricade(ctx, o, time) {
    const x = o.x, y = o.y, w = o.w, h = o.h;
    ctx.save();
    // Back cross stake
    ctx.lineCap = 'round';
    const drawLog = (x1, y1, x2, y2, col) => {
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };
    drawLog(x + 8, y + h - 3, x + w - 12, y + 8, '#7c4a21');
    drawLog(x + w - 10, y + h - 3, x + 10, y + 10, '#a16232');

    // Vertical spiked stakes (3)
    for (let i = 0; i < 3; i++) {
      const sx = x + 8 + i * 13;
      ctx.fillStyle = '#b77b42';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx - 5.5, y + h);
      ctx.lineTo(sx - 5.5, y + 12 + (i % 2) * 4);
      ctx.lineTo(sx, y + (i % 2) * 4);
      ctx.lineTo(sx + 5.5, y + 12 + (i % 2) * 4);
      ctx.lineTo(sx + 5.5, y + h);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // sharpened tip lighter
      ctx.fillStyle = '#f5d0a9';
      ctx.beginPath();
      ctx.moveTo(sx - 4, y + 12 + (i % 2) * 4);
      ctx.lineTo(sx, y + (i % 2) * 4 + 1);
      ctx.lineTo(sx + 4, y + 12 + (i % 2) * 4);
      ctx.closePath(); ctx.fill();
    }

    // Hay tuft & rope crossbar
    ctx.fillStyle = '#e9c46a';
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 2, y + h - 2);
    ctx.lineTo(x + 4, y + h - 15); ctx.lineTo(x + 10, y + h - 8); ctx.lineTo(x + 17, y + h - 17);
    ctx.lineTo(x + 25, y + h - 8); ctx.lineTo(x + 33, y + h - 16); ctx.lineTo(x + w + 2, y + h - 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#6b3418';
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    ctx.fillRect(x + 3, y + h - 26, w - 6, 7);
    ctx.strokeRect(x + 3, y + h - 26, w - 6, 7);

    applyBurnTint(ctx, o.burnProgress / 0.2, x, y, w, h);
    ctx.restore();
  }

  function drawImp(ctx, o, time) {
    const hop = o.hopOffset || 0;
    const x = o.x, y = o.y + hop, w = o.w, h = o.h;
    ctx.save();
    // Shadow on ground when hopping
    if (hop < -4) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, GROUND_Y + 2, w * 0.4 * (1 + hop / 120), 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little bat wings
    const flap = Math.sin(time * 24) * 7;
    ctx.fillStyle = '#7c1d4e';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 16); ctx.lineTo(x - 6, y + 6 - flap); ctx.lineTo(x - 3, y + 20); ctx.closePath();
    ctx.moveTo(x + w - 10, y + 16); ctx.lineTo(x + w + 6, y + 6 - flap); ctx.lineTo(x + w + 3, y + 20); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Tail with spade
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + w - 6, y + h - 8); ctx.quadraticCurveTo(x + w + 10, y + h - 6, x + w + 8, y + 12); ctx.stroke();
    ctx.strokeStyle = '#d92d5b'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(x + w - 6, y + h - 8); ctx.quadraticCurveTo(x + w + 10, y + h - 6, x + w + 8, y + 12); ctx.stroke();

    // Feet
    ctx.fillStyle = '#8f1d44'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x + 10, y + h - 3, 6, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + w - 10, y + h - 3, 6, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Round demon body/head
    const g = ctx.createRadialGradient(x + 14, y + 12, 3, x + w / 2, y + h / 2, 24);
    g.addColorStop(0, '#fb4d6d');
    g.addColorStop(1, '#a61e48');
    ctx.fillStyle = g;
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2 + 1, w * 0.46, h * 0.45, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Horns
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 10); ctx.lineTo(x + 1, y - 5); ctx.lineTo(x + 14, y + 5);
    ctx.moveTo(x + w - 6, y + 10); ctx.lineTo(x + w - 1, y - 5); ctx.lineTo(x + w - 14, y + 5);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Yellow glowing eyes (facing left toward dragon)
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.ellipse(x + 11, y + 17, 5, 5.5, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 23, y + 17, 5, 5.5, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(x + 10, y + 18, 2, 0, Math.PI * 2); ctx.arc(x + 22, y + 18, 2, 0, Math.PI * 2); ctx.fill();

    // Grin + fangs
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x + 16.5, y + 24, 7, 0.15, Math.PI - 0.15); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(x + 11, y + 28); ctx.lineTo(x + 13, y + 32); ctx.lineTo(x + 15, y + 29);
    ctx.moveTo(x + 19, y + 29); ctx.lineTo(x + 21, y + 32); ctx.lineTo(x + 23, y + 28);
    ctx.fill();

    applyBurnTint(ctx, o.burnProgress / 0.2, x, y, w, h);
    ctx.restore();
  }

  function drawWyvern(ctx, o, time) {
    const y = o.y + (o.bobOffset || 0);
    const x = o.x, w = o.w, h = o.h;
    ctx.save();
    const flap = Math.sin(time * 14 + (o.wingPhase || 0));

    // Tail
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + w - 12, y + h * 0.6); ctx.quadraticCurveTo(x + w + 16, y + h * 0.5, x + w + 26, y + h * 0.2 + flap * 5); ctx.stroke();
    ctx.strokeStyle = '#6d28d9'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + w - 12, y + h * 0.6); ctx.quadraticCurveTo(x + w + 16, y + h * 0.5, x + w + 26, y + h * 0.2 + flap * 5); ctx.stroke();

    // Far wing
    ctx.fillStyle = '#4c1d95'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2;
    ctx.save();
    ctx.translate(x + w * 0.5, y + 8);
    ctx.rotate(flap * 0.6);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(26, -28); ctx.lineTo(18, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // Body
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#8b5cf6');
    g.addColorStop(1, '#5b21b6');
    ctx.fillStyle = g;
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(x + w * 0.5, y + h * 0.58, w * 0.42, h * 0.36, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Head facing left
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath();
    ctx.moveTo(x + 14, y + 6); ctx.lineTo(x - 3, y + 12); ctx.lineTo(x - 4, y + 20); ctx.lineTo(x + 16, y + 23);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Horns crest
    ctx.fillStyle = '#ddd6fe';
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 7); ctx.lineTo(x + 18, y - 6); ctx.lineTo(x + 14, y + 8);
    ctx.fill(); ctx.stroke();

    // Eye
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(x + 7, y + 13, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = OUTLINE; ctx.fillRect(x + 5, y + 11.5, 2, 3);

    // Near big wing (purple-lavender membrane)
    ctx.save();
    ctx.translate(x + w * 0.55, y + 10);
    ctx.rotate(-0.25 - flap * 0.7);
    const wg = ctx.createLinearGradient(0, -40, 30, 0);
    wg.addColorStop(0, '#c4b5fd'); wg.addColorStop(1, '#7c3aed');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(8, -34, 32, -40);
    ctx.lineTo(24, -14); ctx.lineTo(10, -4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    applyBurnTint(ctx, o.burnProgress / 0.2, x, y, w, h);
    ctx.restore();
  }

  function drawCrystalPrism(ctx, cx, cy, w, h, tilt, cTop, cBot) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    const g = ctx.createLinearGradient(-w / 2, -h, w / 2, 0);
    g.addColorStop(0, cTop);
    g.addColorStop(1, cBot);
    ctx.fillStyle = g;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(w / 2, -h * 0.78);
    ctx.lineTo(w / 2, -h * 0.14);
    ctx.lineTo(0, 0);
    ctx.lineTo(-w / 2, -h * 0.14);
    ctx.lineTo(-w / 2, -h * 0.78);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Facet shine
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(0, -h); ctx.lineTo(-w * 0.12, -h * 0.8); ctx.lineTo(-w * 0.12, -h * 0.18); ctx.lineTo(0, 0);
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(0, 0); ctx.stroke();
    ctx.restore();
  }

  function drawCrystal(ctx, o, time) {
    const x = o.x, y = o.y, w = o.w, h = o.h;
    ctx.save();
    const cx = x + w / 2, cy = y + h * 0.55;
    const heat = Math.min(1, (o.burnProgress || 0) / 0.2);

    // Rotating arcane rune circle
    ctx.save();
    ctx.translate(cx, y + h / 2);
    ctx.rotate(time * 1.4);
    ctx.strokeStyle = `rgba(232, 121, 249, ${0.5 + heat * 0.5})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(0, 0, w * 0.72, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Glow halo
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, w);
    g.addColorStop(0, heat > 0.1 ? `rgba(255,180,80,${0.4 + heat * 0.5})` : 'rgba(217,70,239,0.4)');
    g.addColorStop(1, 'rgba(217,70,239,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, w, 0, Math.PI * 2); ctx.fill();

    const bob = Math.sin(time * 3.5) * 3;
    // Side prisms
    drawCrystalPrism(ctx, x + 8, y + h - 4 + bob, 15, 32, -0.38, '#f0abfc', '#9333ea');
    drawCrystalPrism(ctx, x + w - 8, y + h - 4 + bob, 15, 30, 0.4, '#f0abfc', '#9333ea');
    // Main big prism
    drawCrystalPrism(ctx, cx, y + h - 2 + bob, 26, h + 2, 0, '#fae8ff', '#a855f7');

    // Glowing rune glyph on main crystal
    ctx.strokeStyle = heat > 0.1 ? '#fff7ed' : '#67e8f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 4, y + h * 0.4 + bob); ctx.lineTo(cx + 4, y + h * 0.4 + bob);
    ctx.lineTo(cx, y + h * 0.62 + bob); ctx.closePath();
    ctx.stroke();

    // Cracks when heating
    if (heat > 0.05) {
      ctx.strokeStyle = `rgba(255,255,255,${heat})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 10, y + 14); ctx.lineTo(cx - 2, y + 24); ctx.lineTo(cx - 7, y + 33); ctx.lineTo(cx + 4, y + 42);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawKnight(ctx, o, time) {
    const x = o.x, y = o.y, w = o.w, h = o.h;
    ctx.save();
    const march = Math.sin(time * 15);
    const bob = Math.abs(march) * -2;
    ctx.translate(0, bob);

    // Legs marching
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 18, y + h - 22); ctx.lineTo(x + 16 - march * 8, y + h - 3 - bob);
    ctx.moveTo(x + 28, y + h - 22); ctx.lineTo(x + 30 + march * 8, y + h - 3 - bob);
    ctx.stroke();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x + 18, y + h - 22); ctx.lineTo(x + 16 - march * 8, y + h - 3 - bob);
    ctx.moveTo(x + 28, y + h - 22); ctx.lineTo(x + 30 + march * 8, y + h - 3 - bob);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // Red plume behind helmet
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 24, y + 4);
    ctx.quadraticCurveTo(x + 46, y - 4 + march * 3, x + 50, y + 14 + march * 2);
    ctx.quadraticCurveTo(x + 38, y + 12, x + 28, y + 14);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Body cuirass
    const ag = ctx.createLinearGradient(x, y + 24, x + w, y + 54);
    ag.addColorStop(0, '#e2e8f0'); ag.addColorStop(0.5, '#94a3b8'); ag.addColorStop(1, '#475569');
    ctx.fillStyle = ag;
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(x + 11, y + 24, 26, 28, 6);
    ctx.fill(); ctx.stroke();

    // Shoulder pauldron
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.ellipse(x + 28, y + 28, 10, 8, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Helmet (facing left)
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 26); ctx.lineTo(x + 10, y + 10);
    ctx.quadraticCurveTo(x + 20, y - 2, x + 32, y + 8);
    ctx.lineTo(x + 33, y + 24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Visor slit
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(x + 11, y + 13, 17, 4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x + 12, y + 14, 5, 2);

    // Upright lance on right side
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x + 35, y + h - 12); ctx.lineTo(x + 35, y - 2); ctx.stroke();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(x + 35, y + h - 12); ctx.lineTo(x + 35, y - 2); ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(x + 30, y + 2); ctx.lineTo(x + 35, y - 12); ctx.lineTo(x + 40, y + 2); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // BIG MAGIC SHIELD on LEFT side (facing dragon)
    const sx = x + 8, sy = y + 20;
    const sg = ctx.createLinearGradient(sx - 10, sy, sx + 10, sy + 40);
    sg.addColorStop(0, '#f8fafc'); sg.addColorStop(0.5, '#93c5fd'); sg.addColorStop(1, '#3b82f6');
    ctx.fillStyle = sg;
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(sx - 8, sy); ctx.lineTo(sx + 9, sy);
    ctx.lineTo(sx + 9, sy + 25); ctx.quadraticCurveTo(sx + 8, sy + 36, sx, sy + 41);
    ctx.quadraticCurveTo(sx - 8, sy + 36, sx - 8, sy + 25);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Gold emblem cross
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(sx - 1.5, sy + 6, 4, 24);
    ctx.fillRect(sx - 6, sy + 13, 13, 4);

    // Magic barrier shimmer arc in front of shield
    const flash = Math.min(1, o.shieldFlash || 0);
    ctx.strokeStyle = flash > 0.05 ? `rgba(125, 211, 252, ${0.5 + flash * 0.5})` : 'rgba(125, 211, 252, 0.28)';
    ctx.lineWidth = 3 + flash * 4;
    ctx.beginPath();
    ctx.arc(sx - 2, sy + 20, 30, Math.PI * 0.62, Math.PI * 1.38);
    ctx.stroke();

    ctx.restore();
  }

  function drawBoulder(ctx, o, time) {
    const x = o.x, y = o.y, r = o.w / 2;
    const cx = x + r, cy = y + o.h / 2;
    ctx.save();
    // Heat aura
    const g = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.6);
    g.addColorStop(0, 'rgba(255,100,0,0.38)');
    g.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r * 1.6, 0, Math.PI * 2); ctx.fill();

    ctx.translate(cx, cy);
    ctx.rotate(o.rot || 0);

    // Rocky uneven circle
    ctx.fillStyle = '#2d2530';
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rr = r * (i % 2 === 0 ? 1.0 : 0.92);
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Rock facets
    ctx.fillStyle = '#463947';
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r * 0.5); ctx.lineTo(0, -r * 0.8); ctx.lineTo(r * 0.2, -r * 0.2); ctx.closePath();
    ctx.moveTo(r * 0.3, r * 0.2); ctx.lineTo(r * 0.8, r * 0.3); ctx.lineTo(r * 0.4, r * 0.75); ctx.closePath();
    ctx.fill();

    // Glowing magma cracks
    ctx.strokeStyle = '#ff5500'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.2); ctx.lineTo(-r * 0.2, -r * 0.1); ctx.lineTo(r * 0.1, r * 0.35); ctx.lineTo(r * 0.7, r * 0.2);
    ctx.moveTo(-r * 0.2, -r * 0.1); ctx.lineTo(r * 0.05, -r * 0.75);
    ctx.moveTo(r * 0.1, r * 0.35); ctx.lineTo(-r * 0.25, r * 0.85);
    ctx.stroke();

    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.restore();
  }

  function drawGeyser(ctx, o, time) {
    const x = o.x, w = o.w;
    const baseY = GROUND_Y;
    ctx.save();

    if (o.phase === 'erupt') {
      const colH = 165 + Math.sin(time * 40) * 12;
      // Ground glow pool
      const gg = ctx.createRadialGradient(x + w / 2, baseY, 8, x + w / 2, baseY, 75);
      gg.addColorStop(0, 'rgba(255,140,0,0.6)');
      gg.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.ellipse(x + w / 2, baseY, 75, 18, 0, 0, Math.PI * 2); ctx.fill();

      // Column layers
      const layers = [
        { wm: 1.15, col: '#ff3d00', hm: 1.0 },
        { wm: 0.82, col: '#ff9500', hm: 0.94 },
        { wm: 0.48, col: '#fff3b0', hm: 0.86 }
      ];
      for (const L of layers) {
        ctx.fillStyle = L.col;
        ctx.beginPath();
        const halfW = (w / 2) * L.wm;
        ctx.moveTo(x + w / 2 - halfW, baseY);
        for (let i = 0; i <= 8; i++) {
          const t = i / 8;
          const yy = baseY - t * colH * L.hm;
          const sway = Math.sin(time * 32 + t * 8) * 10 * t;
          const wid = halfW * (1 - t * 0.35) + Math.sin(time * 50 + i) * 4;
          ctx.lineTo(x + w / 2 - wid + sway, yy);
        }
        ctx.quadraticCurveTo(x + w / 2, baseY - colH * L.hm - 22, x + w / 2 + halfW * 0.6, baseY - colH * L.hm);
        for (let i = 8; i >= 0; i--) {
          const t = i / 8;
          const yy = baseY - t * colH * L.hm;
          const sway = Math.sin(time * 32 + t * 8) * 10 * t;
          const wid = halfW * (1 - t * 0.35) + Math.cos(time * 45 + i) * 4;
          ctx.lineTo(x + w / 2 + wid + sway, yy);
        }
        ctx.closePath(); ctx.fill();
      }

      // Smoke cap
      for (let i = 0; i < 4; i++) {
        const p = ((time * 2.5 + i * 0.25) % 1);
        ctx.fillStyle = `rgba(80,60,65,${(1 - p) * 0.55})`;
        ctx.beginPath();
        ctx.arc(x + w / 2 + Math.sin(i * 3 + time * 8) * 20, baseY - colH - p * 40, 12 + p * 16, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Idle / warn smoke & glow
      const isWarn = o.phase === 'warn';
      const glowAlpha = isWarn ? (0.45 + 0.4 * Math.sin(time * 24)) : 0.2;
      const gg = ctx.createRadialGradient(x + w / 2, baseY - 4, 2, x + w / 2, baseY - 4, isWarn ? 52 : 32);
      gg.addColorStop(0, `rgba(255,120,0,${glowAlpha})`);
      gg.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(x + w / 2, baseY - 4, isWarn ? 52 : 32, 0, Math.PI * 2); ctx.fill();

      if (isWarn) {
        // Warning sparks & glowing cracks
        ctx.strokeStyle = '#ff9f1c';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x - 16, baseY + 1); ctx.lineTo(x - 6, baseY + 8); ctx.lineTo(x - 20, baseY + 14);
        ctx.moveTo(x + w + 16, baseY + 1); ctx.lineTo(x + w + 6, baseY + 8); ctx.lineTo(x + w + 20, baseY + 14);
        ctx.stroke();
        for (let i = 0; i < 7; i++) {
          const sy = baseY - ((time * 160 + i * 23) % 42);
          const sx = x + 8 + ((i * 17 + Math.sin(time * 30 + i) * 10) % (w - 16));
          ctx.fillStyle = i % 2 ? '#ffe066' : '#ff6b00';
          ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Rising smoke wisps
      for (let i = 0; i < 3; i++) {
        const p = ((time * (isWarn ? 1.8 : 0.8) + i * 0.33) % 1);
        ctx.fillStyle = isWarn ? `rgba(120,90,90,${(1 - p) * 0.5})` : `rgba(200,200,210,${(1 - p) * 0.35})`;
        ctx.beginPath();
        ctx.arc(x + w / 2 + Math.sin(p * 6 + i) * 8, baseY - 12 - p * 42, 4 + p * 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Rocky vent base
    ctx.fillStyle = '#3f2e3a';
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(x - 8, baseY + 2);
    ctx.lineTo(x - 2, baseY - 9); ctx.lineTo(x + 8, baseY - 12); ctx.lineTo(x + w - 8, baseY - 12); ctx.lineTo(x + w + 2, baseY - 9); ctx.lineTo(x + w + 8, baseY + 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Inner glowing hole
    ctx.fillStyle = o.phase === 'erupt' ? '#fff3b0' : (o.phase === 'warn' ? '#ff6b00' : '#7c2d12');
    ctx.beginPath(); ctx.ellipse(x + w / 2, baseY - 10, w * 0.32, 4, 0, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  function drawMeteor(ctx, o, time) {
    ctx.save();
    if (o.meteorState !== 'pool') {
      const tx = o.targetX;
      const pulse = 0.5 + 0.5 * Math.sin(time * 16);
      const danger = Math.min(1, (o.fallProgress || 0) * 1.2);

      // Ground target reticle
      ctx.fillStyle = `rgba(255, 40, 20, ${0.16 + pulse * 0.14 + danger * 0.2})`;
      ctx.beginPath(); ctx.ellipse(tx, GROUND_Y + 4, 60, 12, 0, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = `rgba(255, 70, 30, ${0.75 + pulse * 0.25})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(tx, GROUND_Y + 4, 52, 10, 0, 0, Math.PI * 2); ctx.stroke();

      ctx.save();
      ctx.translate(tx, GROUND_Y + 4);
      ctx.rotate(time * 4);
      ctx.strokeStyle = '#ffbe0b';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, 32, 6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      // Faint red warning column
      const wg = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      wg.addColorStop(0, 'rgba(255,60,20,0)');
      wg.addColorStop(1, `rgba(255,60,20,${0.08 + danger * 0.14})`);
      ctx.fillStyle = wg;
      ctx.fillRect(tx - 40, 0, 80, GROUND_Y);

      // Falling meteor rock + fire trail
      if (o.my !== undefined && o.my > -140) {
        const mx = o.mx, my = o.my;
        const tg = ctx.createLinearGradient(mx, my, mx + 170, my - 210);
        tg.addColorStop(0, 'rgba(255,220,80,0.95)');
        tg.addColorStop(0.35, 'rgba(255,90,0,0.8)');
        tg.addColorStop(1, 'rgba(255,40,0,0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.moveTo(mx - 20, my - 6);
        ctx.lineTo(mx + 175, my - 210);
        ctx.lineTo(mx + 12, my - 22);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle = '#4a3228';
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(mx, my, 21, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffae00'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(mx, my, 16, 0.3, 2.6); ctx.stroke();
      }
    } else {
      // Lava pool on ground
      const px = o.px, pw = o.pw;
      const lifeRatio = Math.min(1, (o.poolLife || 0) / 1.1);
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * lifeRatio;

      // Charred scorch ring
      ctx.fillStyle = '#1c1418';
      ctx.beginPath(); ctx.ellipse(px + pw / 2, GROUND_Y + 4, pw * 0.62, 13, 0, 0, Math.PI * 2); ctx.fill();

      // Outer heat glow
      const gg = ctx.createRadialGradient(px + pw / 2, GROUND_Y, 10, px + pw / 2, GROUND_Y, pw * 0.75);
      gg.addColorStop(0, 'rgba(255,110,0,0.45)');
      gg.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(px + pw / 2, GROUND_Y, pw * 0.75, 0, Math.PI * 2); ctx.fill();

      // Molten surface
      const lg = ctx.createLinearGradient(0, GROUND_Y - 11, 0, GROUND_Y + 5);
      lg.addColorStop(0, '#ffe066');
      lg.addColorStop(0.45, '#ff7b00');
      lg.addColorStop(1, '#d00000');
      ctx.fillStyle = lg;
      ctx.strokeStyle = '#3a1c12'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px, GROUND_Y + 2);
      for (let i = 0; i <= 8; i++) {
        const xx = px + (i / 8) * pw;
        const yy = GROUND_Y - 7 + Math.sin(time * 7 + i * 1.4) * 3;
        ctx.lineTo(xx, yy);
      }
      ctx.lineTo(px + pw, GROUND_Y + 4);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // Bubbles
      for (let i = 0; i < 4; i++) {
        const bp = (time * 1.6 + i * 0.27) % 1;
        ctx.fillStyle = `rgba(255,240,150,${1 - bp})`;
        ctx.beginPath();
        ctx.arc(px + 18 + i * 22, GROUND_Y - 5 - bp * 10, 2.5 + (1 - bp) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawJaggedBolt(ctx, x1, y1, x2, y2, seed, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const segs = 8;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const jitter = Math.sin(seed * 13.7 + i * 7.3) * 18;
      ctx.lineTo(x1 + (x2 - x1) * t + jitter, y1 + (y2 - y1) * t);
    }
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawStormCloud(ctx, o, time) {
    const x = o.x, y = o.y, w = o.w, h = o.h;
    const cx = x + w / 2, bottom = y + h - 6;
    const strikeBottom = GROUND_Y - 68;
    ctx.save();

    if (o.phase === 'charge') {
      // Faint preview column showing where lightning reaches
      ctx.fillStyle = `rgba(125, 211, 252, ${0.07 + 0.06 * Math.sin(time * 30)})`;
      ctx.fillRect(cx - 13, bottom, 26, strikeBottom - bottom);
      ctx.strokeStyle = `rgba(165, 243, 252, ${0.25 + 0.2 * Math.sin(time * 25)})`;
      ctx.setLineDash([5, 6]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 13, bottom, 26, strikeBottom - bottom);
      ctx.setLineDash([]);

      // Electric arcs around cloud
      const seed = Math.floor(time * 18);
      drawJaggedBolt(ctx, x + 8, y + 20, x - 10, y + 36, seed, 2, '#a5f3fc');
      drawJaggedBolt(ctx, x + w - 8, y + 16, x + w + 12, y + 34, seed + 3, 2, '#fef08a');

      // Harmless pre-sparks dripping from cloud
      for (let i = 0; i < 3; i++) {
        const p = (time * 4 + i * 0.33) % 1;
        drawJaggedBolt(ctx, cx + (i - 1) * 16, bottom, cx + (i - 1) * 16 + 4, bottom + p * 24, seed + i, 1.6, '#fef08a');
      }
    } else if (o.phase === 'strike') {
      const seed = Math.floor(time * 55);
      // Outer glow bolt
      drawJaggedBolt(ctx, cx, bottom - 4, cx, strikeBottom, seed, 22, 'rgba(56, 189, 248, 0.45)');
      drawJaggedBolt(ctx, cx, bottom - 4, cx, strikeBottom, seed, 12, '#38bdf8');
      drawJaggedBolt(ctx, cx, bottom - 4, cx, strikeBottom, seed, 5.5, '#ffffff');
      // Forks
      drawJaggedBolt(ctx, cx + 2, bottom + 16, cx + 22, bottom + 34, seed + 5, 2.5, '#bae6fd');
      drawJaggedBolt(ctx, cx - 2, bottom + 20, cx - 24, bottom + 30, seed + 9, 2.5, '#bae6fd');

      // Impact glow ring at bottom endpoint (shows safe ground below!)
      const rg = ctx.createRadialGradient(cx, strikeBottom, 2, cx, strikeBottom, 38);
      rg.addColorStop(0, 'rgba(224,242,254,0.95)');
      rg.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(cx, strikeBottom, 38, 0, Math.PI * 2); ctx.fill();
    }

    // Cloud body puffs
    const isCharge = o.phase === 'charge';
    const isStrike = o.phase === 'strike';
    const puffCol = isStrike ? '#e0f2fe' : (isCharge ? (Math.sin(time * 32) > 0 ? '#7dd3fc' : '#64748b') : '#475569');
    const puffDark = isStrike ? '#7dd3fc' : '#334155';

    ctx.fillStyle = puffDark;
    ctx.beginPath();
    ctx.ellipse(cx, y + h * 0.68, w * 0.45, h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = puffCol;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(x + 20, y + h * 0.58, 20, 0, Math.PI * 2);
    ctx.arc(x + 42, y + h * 0.36, 25, 0, Math.PI * 2);
    ctx.arc(x + w - 22, y + h * 0.55, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Unify bottom flat-ish base of cloud
    ctx.fillStyle = puffCol;
    ctx.beginPath();
    ctx.roundRect(x + 4, y + h * 0.45, w - 8, h * 0.38, 12);
    ctx.fill();

    // Angry glowing eyes on cloud
    ctx.fillStyle = isCharge || isStrike ? '#fef08a' : '#1e293b';
    ctx.beginPath();
    ctx.moveTo(cx - 20, y + h * 0.5); ctx.lineTo(cx - 8, y + h * 0.55); ctx.lineTo(cx - 18, y + h * 0.62); ctx.closePath();
    ctx.moveTo(cx + 20, y + h * 0.5); ctx.lineTo(cx + 8, y + h * 0.55); ctx.lineTo(cx + 18, y + h * 0.62); ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawMushroom(ctx, o, time) {
    const x = o.x, w = o.w, h = o.h;
    const sq = Math.max(0, o.squash || 0);
    const sx = 1 + sq * 0.35, sy = 1 - sq * 0.3;
    ctx.save();
    ctx.translate(x + w / 2, GROUND_Y);
    ctx.scale(sx, sy);

    // Friendly green bounce ring on ground
    ctx.strokeStyle = `rgba(74, 222, 128, ${0.45 + 0.3 * Math.sin(time * 6)})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 2, w * 0.65, 6, 0, 0, Math.PI * 2); ctx.stroke();

    // Stem
    ctx.fillStyle = '#fff3d6';
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-11, 0); ctx.quadraticCurveTo(-14, -18, -9, -h + 8);
    ctx.lineTo(9, -h + 8); ctx.quadraticCurveTo(14, -18, 11, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Cute smiley face on stem
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(-4, -12, 1.7, 0, Math.PI * 2); ctx.arc(4, -12, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, -10, 3, 0.2, Math.PI - 0.2); ctx.stroke();
    // Blush
    ctx.fillStyle = 'rgba(251,113,133,0.6)';
    ctx.beginPath(); ctx.arc(-7, -9, 2.5, 0, Math.PI * 2); ctx.arc(7, -9, 2.5, 0, Math.PI * 2); ctx.fill();

    // Big springy red cap
    const cg = ctx.createLinearGradient(0, -h - 16, 0, -h + 12);
    cg.addColorStop(0, '#ff758f');
    cg.addColorStop(0.5, '#ff2e55');
    cg.addColorStop(1, '#c9184a');
    ctx.fillStyle = cg;
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 3, -h + 10);
    ctx.quadraticCurveTo(-w / 2 - 4, -h - 18, 0, -h - 19);
    ctx.quadraticCurveTo(w / 2 + 4, -h - 18, w / 2 + 3, -h + 10);
    ctx.quadraticCurveTo(0, -h + 5, -w / 2 - 3, -h + 10);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // White polka dots
    ctx.fillStyle = '#fff8eb';
    ctx.beginPath();
    ctx.arc(-13, -h - 3, 4.2, 0, Math.PI * 2);
    ctx.arc(2, -h - 10, 4.8, 0, Math.PI * 2);
    ctx.arc(15, -h - 2, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawObstacle(ctx, o, time) {
    switch (o.type) {
      case 'barricade': drawBarricade(ctx, o, time); break;
      case 'imp': drawImp(ctx, o, time); break;
      case 'wyvern': drawWyvern(ctx, o, time); break;
      case 'crystal': drawCrystal(ctx, o, time); break;
      case 'knight': drawKnight(ctx, o, time); break;
      case 'boulder': drawBoulder(ctx, o, time); break;
      case 'geyser': drawGeyser(ctx, o, time); break;
      case 'meteor': drawMeteor(ctx, o, time); break;
      case 'stormcloud': drawStormCloud(ctx, o, time); break;
      case 'mushroom': drawMushroom(ctx, o, time); break;
    }
  }

  // =====================================================
  // PICKUPS & FUN EXTRAS
  // =====================================================
  function drawPickup(ctx, p, time) {
    const x = p.x, y = p.y + Math.sin(time * 4.5 + (p.phase || 0)) * 4;
    ctx.save();
    ctx.translate(x, y);

    if (p.type === 'ember') {
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
      g.addColorStop(0, 'rgba(255,230,120,0.85)');
      g.addColorStop(0.45, 'rgba(255,140,0,0.4)');
      g.addColorStop(1, 'rgba(255,120,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff8d6';
      ctx.beginPath(); ctx.arc(-1.5, -1.5, 4.8, 0, Math.PI * 2); ctx.fill();

      // Sparkle cross
      ctx.fillStyle = '#ffffff';
      ctx.save();
      ctx.rotate(time * 3);
      ctx.fillRect(-11, -1, 22, 2);
      ctx.fillRect(-1, -11, 2, 22);
      ctx.restore();
    } else if (p.type === 'heart') {
      const pulse = 1 + Math.sin(time * 7) * 0.08;
      ctx.scale(pulse, pulse);
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 26);
      g.addColorStop(0, 'rgba(255,80,110,0.45)');
      g.addColorStop(1, 'rgba(255,80,110,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();

      drawHeartPath(ctx, 0, -10, 22);
      ctx.fillStyle = '#fb3550';
      ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = OUTLINE; ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(-5, -3, 3, 4.5, -0.4, 0, Math.PI * 2); ctx.fill();
    } else if (p.type === 'feather') {
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 34);
      g.addColorStop(0, 'rgba(255,230,100,0.65)');
      g.addColorStop(1, 'rgba(255,180,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();

      ctx.rotate(Math.sin(time * 3) * 0.25 - 0.4);
      // Feather vane
      const fg = ctx.createLinearGradient(0, -20, 0, 18);
      fg.addColorStop(0, '#fff7ae');
      fg.addColorStop(0.5, '#ffbe0b');
      fg.addColorStop(1, '#fb5607');
      ctx.fillStyle = fg;
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 20);
      ctx.quadraticCurveTo(-14, 4, -8, -16);
      ctx.quadraticCurveTo(0, -25, 6, -16);
      ctx.quadraticCurveTo(13, 2, 0, 20);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Quill
      ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 24); ctx.lineTo(0, -18); ctx.stroke();
    }

    ctx.restore();
  }

  function drawDrumstick(ctx, x, y, rot, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    // Bone
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(4, 6); ctx.lineTo(20, 20); ctx.stroke();
    ctx.strokeStyle = '#fff8eb'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(4, 6); ctx.lineTo(20, 20); ctx.stroke();
    ctx.fillStyle = '#fff8eb';
    ctx.beginPath(); ctx.arc(19, 22, 4, 0, Math.PI * 2); ctx.arc(23, 18, 4, 0, Math.PI * 2); ctx.fill();
    // Roasted meat
    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(-3, -3, 14, 11, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d97706';
    ctx.beginPath(); ctx.ellipse(-5, -5, 8, 5, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  window.Art = {
    W, H, GROUND_Y, OUTLINE, BIOMES,
    getBiomeInfo, drawBackground, drawGround,
    drawDragon, drawFlameBreath, drawObstacle, drawPickup, drawDrumstick,
    drawHeartPath, rgba
  };
})();
