(function () {
  if (window.HansForge && window.HansForge._v1) return;

  const CATS = [
    { id: 'hair', label: '💇 Hair Front', layer: 'hair_front', def: 'spiky dark undercut' },
    { id: 'hair_back', label: '🧣 Hair Back', layer: 'hair_back', def: 'long dark windswept back hair' },
    { id: 'eyes', label: '👁️ Eyes', layer: 'face_eyes', def: 'stoic glowing gold eyes' },
    { id: 'body', label: '🧍 Body Base', layer: 'body_base', def: 'chibi warrior base silhouette' },
    { id: 'clothing', label: '🧥 Outfit', layer: 'clothing', def: 'grimdark slate tunic trim' },
    { id: 'weapon', label: '⚔️ Weapon', layer: 'weapon_hand', def: 'jagged runic greatsword' },
    { id: 'floor_calderon', label: '🧱 Calderon', layer: 'stage_floor_calderon', def: 'weathered grimdark obsidian flagstone cobble', isFloor: true },
    { id: 'floor_riftway', label: '🧱 Riftway', layer: 'stage_floor_riftway', def: 'mossy twilight slate stone with tufted grass', isFloor: true },
    { id: 'floor_seerwood', label: '🌿 Seerwood', layer: 'stage_floor_seerwood', def: 'dark mossy forest turf with roots and autumn leaves', isFloor: true },
    { id: 'floor_frosthold', label: '❄️ Frosthold', layer: 'stage_floor_frosthold', def: 'cracked icy blue snowpack and frosted ashlar stone', isFloor: true },
    { id: 'prop', label: '🪨 Stage Prop', layer: 'stage_prop', def: 'weathered runic wayshrine monolith with glowing runes' },
    { id: 'monster', label: '👹 Monster', layer: 'stage_monster', def: 'grimdark armored skeleton brute with jagged cleaver' }
  ];

  const PALETTES = {
    crimson: ['#c8323c', '#7a1922', '#f0c068'],
    gold: ['#e8c468', '#967028', '#fff4cc'],
    slate: ['#68788c', '#303947', '#cbd5e1'],
    obsidian: ['#383442', '#17151c', '#94a3b8'],
    jade: ['#3d8a64', '#1d4732', '#b8f0d0'],
    frost: ['#7cb8dc', '#325a78', '#e0f4ff'],
    amber: ['#c97834', '#6b3814', '#f8d88a'],
    violet: ['#7c4da8', '#391d54', '#e4c8ff']
  };

  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h || 1;
  }
  function makeRng(seed) {
    let x = seed >>> 0;
    return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; };
  }
  function pickPalette(prompt, rng) {
    const p = String(prompt || '').toLowerCase();
    for (const k in PALETTES) if (p.includes(k)) return PALETTES[k];
    if (/blood|red|ruby|hell|demon/.test(p)) return PALETTES.crimson;
    if (/dark|black|shadow|void|night/.test(p)) return PALETTES.obsidian;
    if (/ice|snow|blue|arcane|frost/.test(p)) return PALETTES.frost;
    if (/moss|green|forest|elf|poison/.test(p)) return PALETTES.jade;
    if (/purple|abyss|rune|magic/.test(p)) return PALETTES.violet;
    if (/bronze|leather|wood|rust/.test(p)) return PALETTES.amber;
    const keys = Object.keys(PALETTES);
    return PALETTES[keys[Math.floor(rng() * keys.length)]];
  }

  function buildGenome(cat, prompt, seed, parent, controls) {
    const rng = makeRng(seed);
    const p = String(prompt || '').toLowerCase();
    const mut = (v, spread, lo, hi) => Math.max(lo, Math.min(hi, v + (rng() - 0.5) * spread));
    if (parent) {
      return {
        seed, cat, prompt,
        pal: rng() < 0.72 ? parent.pal.slice() : pickPalette(prompt, rng),
        spikes: Math.round(mut(parent.spikes, 3, 2, 10)),
        width: mut(parent.width, 0.18, 0.55, 1.35),
        height: mut(parent.height, 0.18, 0.60, 1.35),
        curve: mut(parent.curve, 0.30, -0.8, 0.8),
        detail: mut(parent.detail, 0.25, 0.1, 1.0),
        asym: mut(parent.asym, 0.20, -0.5, 0.5),
        ink: controls.ink, bands: controls.bands, scale: controls.scale
      };
    }
    return {
      seed, cat, prompt,
      pal: pickPalette(prompt, rng),
      spikes: /spik|jagged|wild|flame/.test(p) ? 5 + Math.floor(rng() * 5) : (/bob|smooth|hood|clean/.test(p) ? 2 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 5)),
      width: (/wide|heavy|broad|great/.test(p) ? 1.12 : (/slim|thin|dagger|narrow/.test(p) ? 0.72 : 0.92)) + (rng() - 0.5) * 0.28,
      height: (/long|tall|great|staff/.test(p) ? 1.15 : (/short|bob|compact/.test(p) ? 0.76 : 0.96)) + (rng() - 0.5) * 0.24,
      curve: (rng() - 0.5) * 1.1,
      detail: /runic|cracked|ornate|trim/.test(p) ? 0.65 + rng() * 0.35 : 0.25 + rng() * 0.6,
      asym: /side|undercut|swept/.test(p) ? (rng() < 0.5 ? -0.35 : 0.35) : (rng() - 0.5) * 0.3,
      ink: controls.ink, bands: controls.bands, scale: controls.scale
    };
  }

  function renderCandidate(ctx, W, H, g) {
    ctx.clearRect(0, 0, W, H);
    const rng = makeRng(g.seed ^ 0x9e3779b9);
    const [cMain, cDark, cTrim] = g.pal;
    const inkW = Math.max(1.5, g.ink * (W / 128));
    const ink = '#0b090f';
    const cx = W * 0.5, cy = H * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(g.scale, g.scale);
    ctx.translate(-cx, -cy);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const celFill = (drawPath, topC, botC) => {
      const grd = ctx.createLinearGradient(0, H * 0.14, 0, H * 0.88);
      if (g.bands <= 2) { grd.addColorStop(0, topC); grd.addColorStop(0.58, topC); grd.addColorStop(0.60, botC); grd.addColorStop(1, botC); }
      else { grd.addColorStop(0, cTrim); grd.addColorStop(0.18, topC); grd.addColorStop(0.62, topC); grd.addColorStop(0.64, botC); grd.addColorStop(1, botC); }
      drawPath(); ctx.fillStyle = grd; ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = inkW; ctx.stroke();
    };

    if (g.cat === 'hair' || g.cat === 'hair_back') {
      const rw = W * 0.31 * g.width, rh = H * 0.28 * g.height;
      celFill(() => {
        ctx.beginPath();
        ctx.moveTo(cx - rw, cy + rh * 0.45);
        ctx.quadraticCurveTo(cx - rw * 1.12, cy - rh * 0.78, cx + g.asym * 18, cy - rh * 0.96);
        ctx.quadraticCurveTo(cx + rw * 1.12, cy - rh * 0.78, cx + rw, cy + rh * 0.45);
        for (let i = g.spikes; i >= 0; i--) {
          const t = i / g.spikes, x = cx - rw + t * rw * 2;
          const dip = (i % 2 === 0 ? 0.25 : 0.72) * rh + Math.sin(t * 7 + g.curve) * 6;
          ctx.lineTo(x + g.asym * 10, cy - rh * 0.12 + dip * 0.55);
        }
        ctx.closePath();
      }, cMain, cDark);
      ctx.strokeStyle = 'rgba(255,250,235,0.34)'; ctx.lineWidth = Math.max(1.5, inkW * 0.65);
      ctx.beginPath(); ctx.arc(cx, cy - rh * 0.12, rw * 0.62, -2.5, -0.65); ctx.stroke();
    } else if (g.cat === 'eyes') {
      const sep = W * 0.18 * g.width, ey = cy + 2, erx = 14 * g.width, ery = 15 * g.height;
      [-1, 1].forEach((s) => {
        const ex = cx + s * sep;
        ctx.fillStyle = '#f6f2e8'; ctx.strokeStyle = ink; ctx.lineWidth = inkW;
        ctx.beginPath(); ctx.ellipse(ex, ey, erx, ery, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = cMain; ctx.beginPath(); ctx.ellipse(ex, ey + 1, erx * 0.66, ery * 0.74, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = cDark; ctx.beginPath(); ctx.ellipse(ex, ey - ery * 0.24, erx * 0.62, ery * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#09070d'; ctx.beginPath(); ctx.ellipse(ex, ey + 1, /slit|cat|fierce/.test(g.prompt.toLowerCase()) ? 2.4 : 4.6, ery * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex - 4, ey - 4, 3.1, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = ink; ctx.lineWidth = inkW * 1.25;
        ctx.beginPath(); ctx.moveTo(ex - s * (erx + 4), ey - ery * 0.9 - g.curve * 4); ctx.quadraticCurveTo(ex, ey - ery * 1.25, ex + s * (erx + 4), ey - ery * 0.85); ctx.stroke();
      });
    } else if (g.cat === 'weapon') {
      const p = g.prompt.toLowerCase(), isAxe = /axe|cleav/.test(p), isStaff = /staff|wand/.test(p), isBow = /bow/.test(p);
      const bw = 13 * g.width, bh = H * 0.34 * g.height;
      if (isStaff) {
        celFill(() => { ctx.beginPath(); ctx.rect(cx - 4.5, cy - bh * 0.7, 9, bh * 1.55); }, cDark, '#1f1914');
        celFill(() => { ctx.beginPath(); ctx.arc(cx, cy - bh * 0.75, 16 * g.width, 0, Math.PI * 2); }, cTrim, cMain);
      } else if (isBow) {
        ctx.strokeStyle = ink; ctx.lineWidth = inkW * 2.2;
        ctx.beginPath(); ctx.arc(cx + 8, cy, bh * 0.85, Math.PI * 0.62, Math.PI * 1.38); ctx.stroke();
        ctx.strokeStyle = cMain; ctx.lineWidth = inkW * 1.1; ctx.stroke();
        ctx.strokeStyle = '#efe6d0'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(cx - 6, cy - bh * 0.78); ctx.lineTo(cx - 6, cy + bh * 0.78); ctx.stroke();
      } else if (isAxe) {
        celFill(() => { ctx.beginPath(); ctx.rect(cx - 5, cy - bh * 0.7, 10, bh * 1.55); }, '#6e4a2e', '#382314');
        celFill(() => {
          ctx.beginPath(); ctx.moveTo(cx + 4, cy - bh * 0.55);
          ctx.quadraticCurveTo(cx + bw * 2.4, cy - bh * 0.82, cx + bw * 2.6, cy - bh * 0.12);
          ctx.quadraticCurveTo(cx + bw * 1.8, cy + bh * 0.15, cx + 4, cy - bh * 0.08); ctx.closePath();
        }, cMain, cDark);
      } else {
        celFill(() => {
          ctx.beginPath(); ctx.moveTo(cx - bw, cy + bh * 0.32);
          ctx.lineTo(cx - bw * (0.75 + g.asym * 0.2), cy - bh * 0.58);
          ctx.lineTo(cx, cy - bh * 0.96);
          ctx.lineTo(cx + bw * (0.75 - g.asym * 0.2), cy - bh * 0.58);
          ctx.lineTo(cx + bw, cy + bh * 0.32); ctx.closePath();
        }, cMain, cDark);
        celFill(() => { ctx.beginPath(); ctx.roundRect(cx - bw * 1.75, cy + bh * 0.28, bw * 3.5, 11, 3); }, cTrim, cDark);
        celFill(() => { ctx.beginPath(); ctx.rect(cx - 4.5, cy + bh * 0.36, 9, 22); }, '#5c3c24', '#2e1d11');
        if (g.detail > 0.45) {
          ctx.strokeStyle = cTrim; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(cx, cy - bh * 0.62); ctx.lineTo(cx, cy + bh * 0.18); ctx.stroke();
        }
      }
    } else if (g.cat === 'clothing' || g.cat === 'body') {
      const tw = W * 0.26 * g.width, th = H * 0.31 * g.height;
      celFill(() => {
        ctx.beginPath();
        ctx.moveTo(cx - tw * 0.72, cy - th * 0.75); ctx.lineTo(cx + tw * 0.72, cy - th * 0.75);
        ctx.lineTo(cx + tw * 1.08, cy + th * 0.82); ctx.lineTo(cx - tw * 1.08, cy + th * 0.82); ctx.closePath();
      }, cMain, cDark);
      celFill(() => { ctx.beginPath(); ctx.rect(cx - tw * 0.95, cy + th * 0.08, tw * 1.9, 10); }, cTrim, cDark);
      ctx.strokeStyle = cTrim; ctx.lineWidth = inkW * 0.9;
      ctx.beginPath(); ctx.moveTo(cx, cy - th * 0.72); ctx.lineTo(cx, cy + th * 0.78); ctx.stroke();
    } else {
      ctx.fillStyle = cDark; ctx.fillRect(6, 6, W - 12, H - 12);
      const rows = 3 + Math.floor(g.detail * 2);
      const rh = (H - 16) / rows;
      for (let r = 0; r < rows; r++) {
        const cols = 2 + (r % 2), cw = (W - 16) / cols;
        for (let c = 0; c < cols; c++) {
          const x = 8 + c * cw + 2, y = 8 + r * rh + 2;
          ctx.fillStyle = rng() > 0.35 ? cMain : cDark;
          ctx.strokeStyle = ink; ctx.lineWidth = inkW;
          ctx.fillRect(x, y, cw - 4, rh - 4); ctx.strokeRect(x, y, cw - 4, rh - 4);
          if (g.detail > 0.55 && rng() > 0.55) {
            ctx.strokeStyle = ink; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + cw * 0.45, y + rh * 0.55); ctx.stroke();
          }
        }
      }
      ctx.strokeStyle = cTrim; ctx.lineWidth = 1.5; ctx.strokeRect(9, 9, W - 18, H - 18);
    }
    ctx.restore();
  }

  const SLOT_ANCHORS = {
    hair: { fill: 0.80, ax: 0.50, ay: 0.44, mode: 'center' },
    hair_back: { fill: 0.86, ax: 0.50, ay: 0.50, mode: 'center' },
    eyes: { fill: 0.62, ax: 0.50, ay: 0.50, mode: 'center' },
    body: { fill: 0.88, ax: 0.50, ay: 0.94, mode: 'bottom' },
    clothing: { fill: 0.78, ax: 0.50, ay: 0.52, mode: 'center' },
    weapon: { fill: 0.84, ax: 0.50, ay: 0.90, mode: 'bottom' },
    prop: { fill: 0.86, ax: 0.50, ay: 0.94, mode: 'bottom' },
    monster: { fill: 0.86, ax: 0.50, ay: 0.94, mode: 'bottom' }
  };

  function buildSlotGuideBase64(cat) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const g = cv.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#cbd5e1'; g.lineWidth = 2; g.setLineDash([6, 5]);
    if (cat === 'hair' || cat === 'hair_back') {
      g.beginPath(); g.arc(128, 134, 58, 0, Math.PI * 2); g.stroke();
    } else if (cat === 'eyes') {
      g.strokeRect(56, 98, 144, 60);
    } else if (cat === 'weapon') {
      g.strokeRect(86, 20, 84, 212);
      g.setLineDash([]); g.strokeStyle = '#94a3b8';
      g.beginPath(); g.arc(128, 206, 7, 0, Math.PI * 2); g.stroke();
    } else if (cat === 'clothing') {
      g.strokeRect(60, 56, 136, 148);
    } else {
      g.strokeRect(44, 24, 168, 212);
      g.setLineDash([]); g.strokeStyle = '#94a3b8';
      g.beginPath(); g.moveTo(32, 236); g.lineTo(224, 236); g.stroke();
    }
    return (cv.toDataURL('image/png').split(',')[1]) || '';
  }

  function autoCutoutAndInkCanvas(srcImg, size, isFloor, inkPx, cat, scale) {
    const cv = document.createElement('canvas'); cv.width = size; cv.height = size;
    const ctx = cv.getContext('2d');
    if (isFloor) { ctx.drawImage(srcImg, 0, 0, size, size); return cv; }
    const iw = srcImg.naturalWidth || srcImg.width || size;
    const ih = srcImg.naturalHeight || srcImg.height || size;
    const fit = Math.min(size / Math.max(1, iw), size / Math.max(1, ih));
    const rw = Math.max(1, Math.round(iw * fit)), rh = Math.max(1, Math.round(ih * fit));
    const ox = Math.floor((size - rw) * 0.5), oy = Math.floor((size - rh) * 0.5);
    ctx.drawImage(srcImg, ox, oy, rw, rh);
    const imgD = ctx.getImageData(0, 0, size, size), d = imgD.data;
    const x0 = ox, y0 = oy, x1 = Math.min(size - 1, ox + rw - 1), y1 = Math.min(size - 1, oy + rh - 1);
    const corners = [(y0 * size + x0) * 4, (y0 * size + x1) * 4, (y1 * size + x0) * 4, (y1 * size + x1) * 4];
    let bgR = 0, bgG = 0, bgB = 0, opaqueCorners = 0;
    for (let c = 0; c < 4; c++) {
      const cp = corners[c];
      if (d[cp + 3] >= 24) { bgR += d[cp]; bgG += d[cp + 1]; bgB += d[cp + 2]; opaqueCorners++; }
    }
    const hasOpaqueBg = opaqueCorners > 0;
    if (hasOpaqueBg) {
      bgR = Math.round(bgR / opaqueCorners); bgG = Math.round(bgG / opaqueCorners); bgB = Math.round(bgB / opaqueCorners);
    }
    const bgLum = bgR + bgG + bgB;
    const matchBgColor = hasOpaqueBg && bgLum > 240;
    const total = size * size;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0, tail = 0;
    const isBg = (idx) => {
      const p = idx * 4;
      if (d[p + 3] < 24) return true;
      if (!matchBgColor) return false;
      const dist = Math.abs(d[p] - bgR) + Math.abs(d[p + 1] - bgG) + Math.abs(d[p + 2] - bgB);
      return dist <= 58 || (d[p] > 238 && d[p + 1] > 238 && d[p + 2] > 238);
    };
    const pushIfBg = (x, y) => {
      const idx = y * size + x;
      if (visited[idx] || !isBg(idx)) return;
      visited[idx] = 1; queue[tail++] = idx;
    };
    for (let x = 0; x < size; x++) { pushIfBg(x, 0); pushIfBg(x, size - 1); }
    for (let y = 1; y < size - 1; y++) { pushIfBg(0, y); pushIfBg(size - 1, y); }
    while (head < tail) {
      const idx = queue[head++];
      d[idx * 4 + 3] = 0;
      const x = idx % size, y = (idx - x) / size;
      if (x > 0) pushIfBg(x - 1, y);
      if (x + 1 < size) pushIfBg(x + 1, y);
      if (y > 0) pushIfBg(x, y - 1);
      if (y + 1 < size) pushIfBg(x, y + 1);
    }
    const stripWhiteFringe = matchBgColor && bgLum > 540;
    let minX = size, minY = size, maxX = -1, maxY = -1;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x, p = idx * 4;
        if (d[p + 3] < 24) continue;
        const adjBg = (x > 0 && visited[idx - 1]) || (x + 1 < size && visited[idx + 1]) || (y > 0 && visited[idx - size]) || (y + 1 < size && visited[idx + size]);
        if (stripWhiteFringe && adjBg && (d[p] + d[p + 1] + d[p + 2]) > 635) {
          d[p + 3] = 0;
          continue;
        }
        if (d[p + 3] >= 64) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    ctx.putImageData(imgD, 0, 0);
    const norm = document.createElement('canvas'); norm.width = size; norm.height = size;
    const ng = norm.getContext('2d');
    if (maxX >= minX && maxY >= minY) {
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      const anchor = SLOT_ANCHORS[cat] || { fill: 0.84, ax: 0.50, ay: 0.50, mode: 'center' };
      const padInk = inkPx > 0 ? Math.max(2, Math.round(inkPx * (size / 128))) * 2 : 0;
      const userScale = Math.max(0.7, Math.min(1.3, Number(scale) || 1.0));
      const maxSpan = Math.max(16, size - padInk);
      const budget = Math.max(16, Math.min(maxSpan, maxSpan * anchor.fill * userScale));
      const sc = Math.min(budget / bw, budget / bh);
      const dw = Math.max(1, Math.round(bw * sc)), dh = Math.max(1, Math.round(bh * sc));
      const dx = Math.round(size * anchor.ax - dw * 0.5);
      const dy = anchor.mode === 'bottom' ? Math.round(size * anchor.ay - dh) : Math.round(size * anchor.ay - dh * 0.5);
      ng.drawImage(cv, minX, minY, bw, bh, dx, dy, dw, dh);
    } else {
      ng.drawImage(cv, 0, 0);
    }
    if (inkPx > 0) {
      const out = document.createElement('canvas'); out.width = size; out.height = size;
      const og = out.getContext('2d');
      const r = Math.max(1, Math.round(inkPx * (size / 128)));
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        og.drawImage(norm, Math.round(Math.cos(ang) * r), Math.round(Math.sin(ang) * r));
      }
      og.globalCompositeOperation = 'source-in';
      og.fillStyle = '#0b090f'; og.fillRect(0, 0, size, size);
      og.globalCompositeOperation = 'source-over';
      og.drawImage(norm, 0, 0);
      return out;
    }
    return norm;
  }

  function renderStagePreview(canvas, g) {
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1a1720'); bg.addColorStop(0.62, '#2a241d'); bg.addColorStop(1, '#14110d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (g.cat === 'floor' || String(g.cat || '').startsWith('floor')) {
      renderCandidate(ctx, W, H, g);
      return;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.84, 34, 10, 0, 0, Math.PI * 2); ctx.fill();
    const tmp = document.createElement('canvas'); tmp.width = 128; tmp.height = 128;
    renderCandidate(tmp.getContext('2d'), 128, 128, g);
    if (g.cat === 'prop' || g.cat === 'monster') {
      ctx.drawImage(tmp, W * 0.5 - 42, H * 0.5 - 44, 84, 84);
      return;
    }
    const drawMannequin = () => {
      ctx.fillStyle = '#e2be9e'; ctx.strokeStyle = '#0b090f'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(W * 0.5 - 16, H * 0.52, 32, 28, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(W * 0.5 - 22, H * 0.22, 44, 36, 12); ctx.fill(); ctx.stroke();
    };
    const offY = (g.cat === 'hair' || g.cat === 'hair_back') ? -14 : (g.cat === 'eyes' ? -4 : ((g.cat === 'clothing' || g.cat === 'body') ? 24 : 12));
    const offX = g.cat === 'weapon' ? 26 : 0;
    if (g.cat === 'hair_back') {
      ctx.drawImage(tmp, W * 0.5 - 42 + offX, H * 0.5 - 44 + offY, 84, 84);
      drawMannequin();
    } else {
      drawMannequin();
      ctx.drawImage(tmp, W * 0.5 - 42 + offX, H * 0.5 - 44 + offY, 84, 84);
    }
  }

  let _inited = false, _api = null;
  function init(opts) {
    const host = document.getElementById('paneForge');
    if (!host) return;
    if (_inited) { if (_api && _api.syncManifest) _api.syncManifest(); return; }
    _inited = true;
    const ideCmd = opts && opts.ideCmd ? opts.ideCmd : null;
    let state = { cat: 'hair', prompt: CATS[0].def, seedBase: Date.now() & 0xffff, items: [], sel: 0, ink: 3.4, scale: 1.0, bands: 3, manifest: { version: 1, layers: {}, paperDollEnabled: false } };

    host.innerHTML = [
      '<div class="row" style="justify-content:space-between">',
      '  <span style="color:#fde68a;font-weight:800;font-size:10px;">1. Select Target to Edit</span>',
      '  <button id="fgPickGame" class="green" title="Click any element in the live RuneStone tab">🎯 Pick in Game</button>',
      '</div>',
      '<div id="fgTargets" class="forge-targets"></div>',
      '<textarea id="fgPrompt" placeholder="2. Tell Hans what you want for this target (style, shape, colors, details)...">' + state.prompt + '</textarea>',
      '<div class="row">',
      '  <button id="fgAiGen" style="flex:1;color:#e879f9;border-color:#c084fc;">✨ AI Generate</button>',
      '  <button id="fgReroll" class="green" style="flex:1">🎲 Drafts</button>',
      '  <button id="fgMutate" style="flex:1;color:#38bdf8;border-color:#38bdf8;">🧬 Mutate</button>',
      '  <button id="fgAskHans" style="flex:1;color:#fde68a;border-color:#f59e0b;" title="Send this target + prompt to Hans Chat / Gemini">🤖 Ask Hans</button>',
      '</div>',
      '<div class="forge-sliders">',
      '  <label>Ink <input id="fgInk" type="range" min="1.5" max="6" step="0.3" value="3.4" /></label>',
      '  <label>Size <input id="fgScale" type="range" min="0.7" max="1.3" step="0.05" value="1.0" /></label>',
      '  <label>Bands <input id="fgBands" type="range" min="2" max="3" step="1" value="3" /></label>',
      '</div>',
      '<div id="fgGrid" class="forge-grid"></div>',
      '<div class="forge-stage-row">',
      '  <canvas id="fgStage" width="124" height="104"></canvas>',
      '  <div class="forge-meta">',
      '    <div class="row" style="justify-content:space-between">',
      '      <span id="fgSelInfo" style="color:#fef08a;font-weight:800;">#1</span>',
      '      <button id="fgTogglePd" title="Toggle 2.5D Paper-Doll mode on live hero">🎭 Paper-Doll</button>',
      '    </div>',
      '    <div class="row" style="margin-top:4px">',
      '      <button id="fgBake" class="green" style="flex:1">✅ Apply to Game</button>',
      '      <button id="fgLockStyle" style="color:#f0abfc;border-color:#c084fc;" title="Lock selected candidate as Master Style Reference (assets/forge/style_ref.png)">🎨 Lock Style</button>',
      '      <button id="fgRevert" class="danger" title="Remove custom layer and restore default">↩ Revert</button>',
      '    </div>',
      '    <div id="fgStatus" style="color:#86efac;font-size:9.5px;margin-top:3px;">Pick a target, describe what you want, then Apply to Game or Ask Hans.</div>',
      '  </div>',
      '</div>'
    ].join('');

    const $f = (id) => document.getElementById(id);
    const getDCall = () => (typeof window.daemonCall === 'function' ? window.daemonCall : (window.HansIdeCore && window.HansIdeCore.daemonCall));
    const catMetaOf = (idOrLayer) => CATS.find(c => c.id === idOrLayer || c.layer === idOrLayer) || CATS[0];

    const renderTargets = () => {
      const wrap = $f('fgTargets');
      if (!wrap) return;
      const layers = (state.manifest && state.manifest.layers) || {};
      wrap.innerHTML = '';
      CATS.forEach((c) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'forge-chip' + (c.id === state.cat ? ' active' : '') + (layers[c.layer] ? ' baked' : '');
        b.textContent = c.label;
        b.title = 'Layer: ' + c.layer + (layers[c.layer] ? (' (Applied: ' + (layers[c.layer].prompt || 'custom') + ')') : ' (Default)');
        b.onclick = () => {
          state.cat = c.id;
          const savedPrompt = layers[c.layer] && layers[c.layer].prompt;
          $f('fgPrompt').value = savedPrompt || c.def;
          renderTargets();
          generate(false);
        };
        wrap.appendChild(b);
      });
      if ($f('fgTogglePd')) {
        $f('fgTogglePd').textContent = state.manifest && state.manifest.paperDollEnabled ? '🎭 Paper-Doll: ON' : '🎭 Paper-Doll: OFF';
      }
      if ($f('fgLockStyle')) {
        $f('fgLockStyle').textContent = state.manifest && state.manifest.styleRefLocked ? '🎨 Style Locked' : '🎨 Lock Style';
      }
    };

    const syncManifest = async () => {
      const dCall = getDCall();
      if (typeof dCall !== 'function') { renderTargets(); return state.manifest; }
      try {
        const cur = await dCall('/read_binary?path=' + encodeURIComponent('assets/forge/forge_manifest.json'), 'GET', null, 6000);
        if (cur && cur.ok && cur.base64) state.manifest = JSON.parse(atob(cur.base64));
      } catch (e) {}
      state.manifest = state.manifest || { version: 1, layers: {}, paperDollEnabled: false };
      state.manifest.layers = state.manifest.layers || {};
      renderTargets();
      return state.manifest;
    };

    const drawAll = () => {
      const grid = $f('fgGrid');
      grid.innerHTML = '';
      state.items.forEach((g, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'forge-tile' + (idx === state.sel ? ' sel' : '');
        const cv = document.createElement('canvas'); cv.width = 96; cv.height = 96;
        if (g.aiCanvas) { cv.getContext('2d').drawImage(g.aiCanvas, 0, 0, 96, 96); }
        else renderCandidate(cv.getContext('2d'), 96, 96, g);
        const tag = document.createElement('span'); tag.className = 'forge-idx'; tag.textContent = '#' + (idx + 1);
        card.appendChild(cv); card.appendChild(tag);
        card.onclick = () => { state.sel = idx; drawAll(); };
        grid.appendChild(card);
      });
      const selG = state.items[state.sel] || state.items[0];
      if (selG) {
        if (selG.aiCanvas) {
          const sg = $f('fgStage').getContext('2d');
          sg.clearRect(0, 0, 124, 104); sg.fillStyle = '#1b1712'; sg.fillRect(0, 0, 124, 104);
          sg.drawImage(selG.aiCanvas, 12, 2, 100, 100);
        } else renderStagePreview($f('fgStage'), selG);
        const cm = catMetaOf(selG.cat);
        $f('fgSelInfo').textContent = '#' + (state.sel + 1) + ' • ' + cm.label;
        $f('fgMutate').textContent = '🧬 Mutate #' + (state.sel + 1);
      }
    };

    const generate = (fromParent) => {
      state.prompt = $f('fgPrompt').value.trim() || state.cat;
      const controls = { ink: state.ink, scale: state.scale, bands: state.bands };
      const parent = fromParent ? state.items[state.sel] : null;
      const base = hashStr(state.cat + '|' + state.prompt + '|' + (++state.seedBase));
      state.items = Array.from({ length: 9 }, (_, i) => (i === 0 && parent)
        ? Object.assign({}, parent, controls)
        : buildGenome(state.cat, state.prompt, base + i * 7919, parent, controls));
      state.sel = 0;
      drawAll();
      return { ok: true, count: state.items.length, cat: state.cat, prompt: state.prompt };
    };

    const runAiGen = async () => {
      const dCall = getDCall();
      if (typeof dCall !== 'function') { const msg = 'Daemon offline — connect AGY for AI Generate.'; $f('fgStatus').textContent = '⚠️ ' + msg; return { ok: false, error: msg }; }
      state.prompt = $f('fgPrompt').value.trim() || state.cat;
      $f('fgStatus').textContent = '✨ Generating AI Ink candidates for ' + catMetaOf(state.cat).label + '...';
      try {
        const apCfg = (window.HansIdeAutopilot && typeof window.HansIdeAutopilot.getConfig === 'function') ? window.HansIdeAutopilot.getConfig() : null;
        const cfgKey = (apCfg && apCfg.apiKey) || (window.HansIdeCore && window.HansIdeCore.state && window.HansIdeCore.state.cfg && window.HansIdeCore.state.cfg.apiKey) || '';
        const apiKey = String(cfgKey || localStorage.getItem('rs_hans_api_key_v1') || localStorage.getItem('rs_gemini_api_key') || '').trim();
        const isFl = Boolean(catMetaOf(state.cat).isFloor || String(state.cat).startsWith('floor'));
        const aiCat = isFl ? 'floor' : state.cat;
        const guideBase64 = isFl ? '' : buildSlotGuideBase64(aiCat);
        const useStyleRef = !(state.manifest && state.manifest.styleRefLocked === false);
        const res = await dCall('/forge/generate', 'POST', { cat: aiCat, prompt: state.prompt, apiKey, count: 4, guideBase64, useStyleRef }, 60000);
        if (!res || !res.ok || !Array.isArray(res.images) || !res.images.length) throw new Error((res && res.error) || 'No images returned');
        const loaded = await Promise.all(res.images.map((b64, idx) => new Promise((resolve) => {
          const im = new Image();
          im.onload = () => resolve({ seed: Date.now() + idx, cat: state.cat, prompt: state.prompt, aiImg: im, isFloor: isFl, aiCat, aiCanvas: autoCutoutAndInkCanvas(im, 256, isFl, state.ink, aiCat, state.scale) });
          im.onerror = () => resolve(null);
          im.src = 'data:image/png;base64,' + b64;
        })));
        const okItems = loaded.filter(Boolean);
        if (!okItems.length) throw new Error('Could not decode AI PNGs');
        state.items = okItems.concat(state.items.slice(0, Math.max(0, 9 - okItems.length)));
        state.sel = 0; drawAll();
        $f('fgStatus').textContent = '✅ Generated ' + okItems.length + ' AI candidates (' + (res.model || 'ai') + (res.usedStyleRef ? ' • 🎨 Style-Locked' : '') + '). Click ✅ Apply to Game.';
        return { ok: true, count: okItems.length, model: res.model || 'ai' };
      } catch (err) {
        const em = err && err.message ? err.message : String(err);
        $f('fgStatus').textContent = '❌ ' + em;
        return { ok: false, error: em };
      }
    };

    const applySelected = async () => {
      const g = state.items[state.sel]; if (!g) return { ok: false, error: 'No candidate selected' };
      const catMeta = catMetaOf(g.cat);
      const hi = document.createElement('canvas'); hi.width = 256; hi.height = 256;
      if (g.aiCanvas) hi.getContext('2d').drawImage(g.aiCanvas, 0, 0, 256, 256);
      else renderCandidate(hi.getContext('2d'), 256, 256, g);
      const b64 = (hi.toDataURL('image/png').split(',')[1]) || '';
      const relPng = 'assets/forge/' + catMeta.layer + '.png';
      $f('fgStatus').textContent = '⏳ Applying ' + catMeta.label + ' to game...';
      try {
        const dCall = getDCall();
        if (typeof dCall !== 'function') throw new Error('Daemon offline — connect AGY to apply to disk.');
        const manifest = await syncManifest();
        manifest.layers = manifest.layers || {};
        const isHeroSlot = ['hair', 'hair_back', 'eyes', 'body', 'clothing', 'weapon'].includes(g.cat);
        if (isHeroSlot) manifest.paperDollEnabled = true;
        manifest.layers[catMeta.layer] = { path: relPng, cat: g.cat, prompt: g.prompt, seed: g.seed, updatedAt: Date.now() };
        const wr = await dCall('/write', 'POST', {
          files: { 'assets/forge/forge_manifest.json': JSON.stringify(manifest, null, 2) },
          binary_files: { [relPng]: b64 }
        }, 20000);
        if (!wr || !wr.ok) throw new Error((wr && wr.error) || 'Daemon write failed');
        state.manifest = manifest;
        renderTargets();
        $f('fgStatus').textContent = '✅ Applied ' + catMeta.label + ' (' + relPng + ') — reloading game...';
        if (ideCmd) ideCmd('reload_game');
        return { ok: true, layer: catMeta.layer, path: relPng };
      } catch (err) {
        const em = err && err.message ? err.message : String(err);
        $f('fgStatus').textContent = '❌ Apply error: ' + em;
        return { ok: false, error: em };
      }
    };

    const revertLayer = async () => {
      const catMeta = catMetaOf(state.cat);
      const dCall = getDCall();
      if (typeof dCall !== 'function') { $f('fgStatus').textContent = '⚠️ Connect AGY to revert layer.'; return { ok: false, error: 'AGY offline' }; }
      const manifest = await syncManifest();
      if (manifest.layers && manifest.layers[catMeta.layer]) delete manifest.layers[catMeta.layer];
      const wr = await dCall('/write', 'POST', { files: { 'assets/forge/forge_manifest.json': JSON.stringify(manifest, null, 2) } }, 12000);
      if (!wr || !wr.ok) { $f('fgStatus').textContent = '❌ Revert failed.'; return { ok: false, error: 'Write failed' }; }
      state.manifest = manifest;
      renderTargets();
      $f('fgStatus').textContent = '↩ Reverted ' + catMeta.label + ' to default — reloading game...';
      if (ideCmd) ideCmd('reload_game');
      return { ok: true, reverted: catMeta.layer };
    };

    const lockStyleRef = async () => {
      const g = state.items[state.sel]; if (!g) return { ok: false, error: 'No candidate selected' };
      const dCall = getDCall();
      if (typeof dCall !== 'function') { $f('fgStatus').textContent = '⚠️ Connect AGY to lock style reference.'; return { ok: false, error: 'AGY offline' }; }
      const hi = document.createElement('canvas'); hi.width = 256; hi.height = 256;
      const hCtx = hi.getContext('2d');
      hCtx.fillStyle = '#ffffff'; hCtx.fillRect(0, 0, 256, 256);
      if (g.aiCanvas) hCtx.drawImage(g.aiCanvas, 0, 0, 256, 256);
      else renderCandidate(hCtx, 256, 256, g);
      const b64 = (hi.toDataURL('image/png').split(',')[1]) || '';
      const manifest = await syncManifest();
      manifest.styleRefLocked = true;
      manifest.styleRefCat = g.cat;
      manifest.styleRefUpdatedAt = Date.now();
      const wr = await dCall('/write', 'POST', {
        files: { 'assets/forge/forge_manifest.json': JSON.stringify(manifest, null, 2) },
        binary_files: { 'assets/forge/style_ref.png': b64 }
      }, 20000);
      if (!wr || !wr.ok) { $f('fgStatus').textContent = '❌ Style lock write failed.'; return { ok: false, error: 'Write failed' }; }
      state.manifest = manifest;
      renderTargets();
      $f('fgStatus').textContent = '🎨 Master Style Reference locked (assets/forge/style_ref.png) — right-click 🎨 Style Locked to unlock.';
      return { ok: true, path: 'assets/forge/style_ref.png' };
    };

    const unlockStyleRef = async () => {
      const dCall = getDCall();
      if (typeof dCall !== 'function') { $f('fgStatus').textContent = '⚠️ Connect AGY to unlock style reference.'; return { ok: false, error: 'AGY offline' }; }
      const manifest = await syncManifest();
      manifest.styleRefLocked = false;
      const wr = await dCall('/write', 'POST', { files: { 'assets/forge/forge_manifest.json': JSON.stringify(manifest, null, 2) } }, 12000);
      if (!wr || !wr.ok) { $f('fgStatus').textContent = '❌ Style unlock write failed.'; return { ok: false, error: 'Write failed' }; }
      state.manifest = manifest;
      renderTargets();
      $f('fgStatus').textContent = '🔓 Master Style Reference unlocked — AI Gen will generate freely.';
      return { ok: true, styleRefLocked: false };
    };

    const togglePaperDoll = async (forceVal) => {
      const dCall = getDCall();
      if (typeof dCall !== 'function') { $f('fgStatus').textContent = '⚠️ Connect AGY to toggle Paper-Doll.'; return { ok: false, error: 'AGY offline' }; }
      const manifest = await syncManifest();
      manifest.paperDollEnabled = typeof forceVal === 'boolean' ? forceVal : !manifest.paperDollEnabled;
      const wr = await dCall('/write', 'POST', { files: { 'assets/forge/forge_manifest.json': JSON.stringify(manifest, null, 2) } }, 12000);
      if (wr && wr.ok) {
        state.manifest = manifest;
        renderTargets();
        $f('fgStatus').textContent = (manifest.paperDollEnabled ? '✅ Paper-Doll ON' : '✅ 3D Rig ON') + ' — reloading game...';
        if (ideCmd) ideCmd('reload_game');
        return { ok: true, paperDollEnabled: manifest.paperDollEnabled };
      }
      return { ok: false, error: 'Write failed' };
    };

    $f('fgPrompt').onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runAiGen(); } };
    $f('fgPickGame').onclick = () => {
      $f('fgStatus').textContent = '🎯 Click any element in the RuneStone game tab to target it...';
      if (ideCmd) ideCmd('toggle_game_pointer');
    };
    $f('fgAskHans').onclick = async () => {
      const cm = catMetaOf(state.cat);
      const req = ($f('fgPrompt').value || '').trim() || cm.def;
      const msg = '[Forge Edit Request | Target: ' + cm.label + ' (' + cm.layer + ')] ' + req;
      const tabChat = document.getElementById('tabChat');
      if (tabChat) tabChat.click();
      if (ideCmd) await ideCmd('chat_send', { text: msg, autoSnap: true });
    };
    $f('fgTogglePd').onclick = () => togglePaperDoll();
    $f('fgReroll').onclick = () => generate(false);
    $f('fgMutate').onclick = () => generate(true);
    $f('fgAiGen').onclick = () => runAiGen();
    $f('fgBake').onclick = () => applySelected();
    $f('fgLockStyle').onclick = () => lockStyleRef();
    $f('fgLockStyle').oncontextmenu = (e) => { e.preventDefault(); unlockStyleRef(); };
    $f('fgRevert').onclick = () => revertLayer();
    const onSlider = () => {
      state.ink = parseFloat($f('fgInk').value) || 3.4;
      state.scale = parseFloat($f('fgScale').value) || 1.0;
      state.bands = parseInt($f('fgBands').value, 10) || 3;
      state.items.forEach(it => {
        it.ink = state.ink; it.scale = state.scale; it.bands = state.bands;
        if (it.aiImg) it.aiCanvas = autoCutoutAndInkCanvas(it.aiImg, 256, it.isFloor, state.ink, it.aiCat, state.scale);
      });
      drawAll();
    };
    $f('fgInk').oninput = $f('fgScale').oninput = $f('fgBands').oninput = onSlider;

    _api = {
      syncManifest,
      getStateSummary: () => {
        const cm = catMetaOf(state.cat);
        const applied = Object.keys((state.manifest && state.manifest.layers) || {});
        return 'Forge Target: ' + cm.label + ' (' + cm.layer + ') | Prompt: "' + state.prompt + '" | Selected: #' + (state.sel + 1) + '/' + state.items.length + ' | PaperDoll: ' + (state.manifest && state.manifest.paperDollEnabled ? 'ON' : 'OFF') + ' | Applied Layers: [' + (applied.join(', ') || 'none') + ']';
      },
      runCommand: async (cmd) => {
        const c = cmd || {};
        if (c.target) {
          const cm = catMetaOf(String(c.target).toLowerCase());
          state.cat = cm.id;
          renderTargets();
        }
        if (typeof c.prompt === 'string' && c.prompt.trim()) {
          state.prompt = c.prompt.trim();
          $f('fgPrompt').value = state.prompt;
        }
        if (typeof c.candidate === 'number' && c.candidate >= 1 && c.candidate <= state.items.length) {
          state.sel = c.candidate - 1; drawAll();
        }
        const act = String(c.action || 'status').toLowerCase();
        if (act === 'draft' || act === 'reroll') return generate(false);
        if (act === 'mutate') return generate(true);
        if (act === 'ai_gen' || act === 'generate') return await runAiGen();
        if (act === 'apply' || act === 'bake') return await applySelected();
        if (act === 'revert' || act === 'clear') return await revertLayer();
        if (act === 'lock_style') return await lockStyleRef();
        if (act === 'unlock_style') return await unlockStyleRef();
        if (act === 'toggle_paperdoll') return await togglePaperDoll(typeof c.enabled === 'boolean' ? c.enabled : undefined);
        return { ok: true, summary: _api.getStateSummary() };
      }
    };
    renderTargets();
    generate(false);
    syncManifest();
  }

  window.HansForge = {
    _v1: true,
    init,
    getStateSummary: () => (_api && _api.getStateSummary ? _api.getStateSummary() : 'Forge not opened yet (targets: hair_front, hair_back, face_eyes, body_base, clothing, weapon_hand, stage_floor).'),
    runCommand: async (cmd) => {
      if (!_inited) init({});
      return _api && _api.runCommand ? await _api.runCommand(cmd) : { ok: false, error: 'Forge UI unavailable' };
    }
  };
})();
