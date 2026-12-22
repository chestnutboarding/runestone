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
      '<div class="row" style="gap:4px;margin-bottom:5px;">',
      '  <button id="fgTabChar" type="button" class="green" style="flex:1;font-weight:800;">🧙 Character Creation</button>',
      '  <button id="fgTabMap" type="button" style="flex:1;font-weight:800;">🗺️ Map Building</button>',
      '</div>',
      '<div id="fgModeChar" style="display:flex;flex-direction:column;gap:4px;margin-bottom:5px;">',
      '  <details open style="border:1px solid #3d352a;border-radius:4px;padding:3px 5px;background:#14110c;">',
      '    <summary style="cursor:pointer;color:#fde68a;font-size:10px;font-weight:800;">💇 Hair (live on hero)</summary>',
      '    <div id="fgCharHairBtns" class="forge-targets" style="margin-top:4px;"></div>',
      '  </details>',
      '  <details style="border:1px solid #3d352a;border-radius:4px;padding:3px 5px;background:#14110c;">',
      '    <summary style="cursor:pointer;color:#fde68a;font-size:10px;font-weight:800;">🦌 Horns / Antlers / Crest</summary>',
      '    <div id="fgCharHornBtns" class="forge-targets" style="margin-top:4px;"></div>',
      '  </details>',
      '  <details style="border:1px solid #3d352a;border-radius:4px;padding:3px 5px;background:#14110c;">',
      '    <summary style="cursor:pointer;color:#fde68a;font-size:10px;font-weight:800;">👁️ Eyes & View</summary>',
      '    <div id="fgCharEyeBtns" class="forge-targets" style="margin-top:4px;"></div>',
      '  </details>',
      '  <details style="border:1px solid #3d352a;border-radius:4px;padding:3px 5px;background:#14110c;">',
      '    <summary style="cursor:pointer;color:#fde68a;font-size:10px;font-weight:800;">⚔️ Gear / Outfit / Tier Preview</summary>',
      '    <div id="fgCharGearBtns" class="forge-targets" style="margin-top:4px;"></div>',
      '  </details>',
      '</div>',
      '<div id="fgModeMap" style="display:none;flex-direction:column;gap:4px;margin-bottom:5px;">',
      '  <div class="row" style="gap:4px;">',
      '    <select id="fgMapSel" style="flex:1;background:#0f0c09;color:#f7e7c4;border:1px solid #5b5040;border-radius:4px;padding:4px;font-size:10px;"></select>',
      '    <button id="fgMapPopout" type="button" class="green" title="Open collapsible Map Builder overlay over the left side of the RuneStone tab without shrinking it">◀ Pop Out Map</button>',
      '  </div>',
      '  <div class="row" style="justify-content:space-between;font-size:9.5px;color:#cbd5e1;">',
      '    <span id="fgMapPickLabel">Selected: (click inside popped-out map)</span>',
      '    <button id="fgPickGame" type="button" title="Click any element in the live RuneStone tab">🎯 Pick</button>',
      '  </div>',
      '</div>',
      '<textarea id="fgPrompt" placeholder="Describe the edit you want for the selected character piece or map feature...">' + state.prompt + '</textarea>',
      '<div class="row" style="margin-top:3px;">',
      '  <button id="fgAskHans" style="flex:2;color:#fde68a;border-color:#f59e0b;font-weight:800;" title="Auto-collapse map pop-out and send this request to Gemini Ultra">🤖 Request Edit (Gemini)</button>',
      '  <button id="fgAiGen" style="flex:1;color:#e879f9;border-color:#c084fc;" title="Generate 2.5D layer PNG via Gemini">✨ AI Art</button>',
      '</div>',
      '<div id="fgStatus" style="color:#86efac;font-size:9.5px;margin:3px 0;">Pick a piece in Character Creation (previews live on hero) or open Map Building pop-out.</div>',
      '<details style="border:1px solid #2e281f;border-radius:4px;padding:3px 5px;background:#100d0a;margin-top:4px;">',
      '  <summary style="cursor:pointer;color:#94a3b8;font-size:9.5px;font-weight:700;">🧰 Legacy / Layer Art Tools</summary>',
      '  <div id="fgTargets" class="forge-targets" style="margin-top:4px;"></div>',
      '  <div class="row" style="margin-top:3px;">',
      '    <button id="fgReroll" class="green" style="flex:1">📐 2D Mockups</button>',
      '    <button id="fgMutate" style="flex:1;color:#38bdf8;border-color:#38bdf8;">🧬 Mutate</button>',
      '  </div>',
      '  <div class="forge-sliders">',
      '    <label>Ink <input id="fgInk" type="range" min="1.5" max="6" step="0.3" value="3.4" /></label>',
      '    <label>Size <input id="fgScale" type="range" min="0.7" max="1.3" step="0.05" value="1.0" /></label>',
      '    <label>Bands <input id="fgBands" type="range" min="2" max="3" step="1" value="3" /></label>',
      '  </div>',
      '  <div id="fgGrid" class="forge-grid"></div>',
      '  <div class="forge-stage-row">',
      '    <canvas id="fgStage" width="124" height="104"></canvas>',
      '    <div class="forge-meta">',
      '      <div class="row" style="justify-content:space-between">',
      '        <span id="fgSelInfo" style="color:#fef08a;font-weight:800;">#1</span>',
      '        <button id="fgTogglePd">🎭 2.5D Art</button>',
      '      </div>',
      '      <div class="row" style="margin-top:4px">',
      '        <button id="fgBake" class="green" style="flex:1">✅ Apply</button>',
      '        <button id="fgLockStyle" style="color:#f0abfc;border-color:#c084fc;">🎨 Lock</button>',
      '        <button id="fgRevert" class="danger">↩ Revert</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</details>'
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
        $f('fgTogglePd').textContent = state.manifest && state.manifest.paperDollEnabled ? '🎭 2.5D Art: ON' : '🎭 2.5D Art: OFF';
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
        const tag = document.createElement('span'); tag.className = 'forge-idx';
        tag.textContent = '#' + (idx + 1) + (g.aiCanvas ? ' AI' : ' 2D');
        if (g.aiCanvas) tag.style.color = '#e879f9';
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
        $f('fgSelInfo').textContent = '#' + (state.sel + 1) + (selG.aiCanvas ? ' [AI 2.5D]' : ' [2D Mockup]') + ' • ' + cm.label;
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
        if (res && (res.quotaExhausted || /\b429\b|quota|billing/i.test(String(res.error || '')))) {
          $f('fgStatus').textContent = '✨ API key has no image quota — sending request to Gemini Ultra web chat instead...';
          const askBtn = $f('fgAskHans');
          if (askBtn && typeof askBtn.click === 'function') {
            askBtn.click();
            return { ok: true, routedToGeminiChat: true, cat: aiCat, prompt: state.prompt };
          }
          throw new Error('API key has no image quota (HTTP 429). Click 🤖 Ask Hans to generate via Gemini Ultra web chat.');
        }
        if (!res || !res.ok || !Array.isArray(res.images) || !res.images.length) throw new Error((res && res.error) || 'No images returned');
        const loaded = await Promise.all(res.images.map((b64, idx) => new Promise((resolve) => {
          const im = new Image();
          im.onload = () => resolve({ seed: Date.now() + idx, cat: state.cat, prompt: state.prompt, aiImg: im, isFloor: isFl, aiCat, aiCanvas: autoCutoutAndInkCanvas(im, 256, isFl, state.ink, aiCat, state.scale) });
          im.onerror = () => resolve(null);
          im.src = 'data:image/png;base64,' + b64;
        })));
        const okItems = loaded.filter(Boolean);
        if (!okItems.length) throw new Error('Could not decode AI PNGs');
        state.items = okItems;
        state.sel = 0; drawAll();
        $f('fgStatus').textContent = '✅ Generated ' + okItems.length + ' real AI 2.5D assets (' + (res.model || 'ai') + (res.usedStyleRef ? ' • 🎨 Style-Locked' : '') + '). Click ✅ Apply to Game to mount in 3D.';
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
    const MAP_LIST = [
      ['calderon', 'Calderon (Capital)'],
      ['whitecrag', 'Whitecrag'],
      ['frosthold', 'Frosthold'],
      ['seerwood', 'Seerwood'],
      ['mariners_port', "Mariner's Port"],
      ['riftway', 'Riftway'],
      ['wilds', 'The Wilds'],
      ['tpl_cabin', 'Personal Cabin'],
      ['tpl_guild', 'Guild Hall'],
      ['tpl_arena', 'Duel Arena'],
      ['tpl_sewers', 'Under-Sewers'],
      ['tpl_dungeon_crypt', 'Crypt Dungeon'],
      ['tpl_dungeon_cavern', 'Cavern Dungeon'],
      ['tpl_dungeon_frost', 'Frost Dungeon'],
      ['tpl_dungeon_abyss', 'Abyss Dungeon']
    ];
    state.forgeMode = state.forgeMode || 'char';
    state.selectedMap = state.selectedMap || 'calderon';
    state.charPieceLabel = state.charPieceLabel || 'Hair';

    const getGameTab = async () => {
      if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) return null;
      const tabs = await chrome.tabs.query({}).catch(() => []);
      return tabs.find(t => t && t.id && /runestone/i.test(String(t.url || '') + ' ' + String(t.title || '')) && !/gemini\.google\.com/i.test(t.url || '')) || null;
    };

    const setMapOverlayOnGameTab = async (open, mapId) => {
      const tab = await getGameTab();
      if (!tab || !chrome.scripting || !chrome.scripting.executeScript) return { ok: false, error: 'RuneStone tab not open' };
      const res = await new Promise((resolve) => {
        let done = false;
        const finish = (v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
        const t = setTimeout(() => finish([{ result: { ok: false, error: 'Map overlay timed out.' } }]), 3500);
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          world: 'MAIN',
          args: [Boolean(open), String(mapId || state.selectedMap || 'calderon')],
          func: (shouldOpen, mId) => {
            const OVID = 'hansForgeMapPopout';
            const old = document.getElementById(OVID);
            if (!shouldOpen) {
              const body = document.getElementById(OVID + '_body');
              if (body) body.style.display = 'none';
              const tgl = document.getElementById(OVID + '_tgl');
              if (tgl) tgl.textContent = '◀ Map';
              return { ok: true, collapsed: true };
            }
            if (old) old.remove();
            const wrap = document.createElement('div');
            wrap.id = OVID;
            wrap.style.cssText = 'position:fixed;top:8px;right:6px;bottom:8px;width:420px;max-width:62vw;z-index:2147483640;display:flex;flex-direction:row;align-items:stretch;pointer-events:none;font-family:monospace;';
            const tgl = document.createElement('button');
            tgl.id = OVID + '_tgl';
            tgl.type = 'button';
            tgl.textContent = '▶ Hide';
            tgl.style.cssText = 'pointer-events:auto;align-self:flex-start;margin-top:44px;background:#17130e;color:#fde68a;border:2px solid #e5b94c;border-right:none;border-radius:6px 0 0 6px;padding:8px 5px;font-weight:800;font-size:10px;cursor:pointer;writing-mode:vertical-rl;text-orientation:mixed;';
            const body = document.createElement('div');
            body.id = OVID + '_body';
            body.style.cssText = 'pointer-events:auto;flex:1;background:rgba(16,13,10,0.96);border:2px solid #e5b94c;border-radius:6px;display:flex;flex-direction:column;gap:6px;padding:8px;color:#f7e7c4;box-shadow:-6px 0 24px rgba(0,0,0,0.75);';
            const hdr = document.createElement('div');
            hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #3d352a;padding-bottom:4px;font-size:11px;font-weight:800;color:#fde68a;';
            hdr.textContent = '🗺️ Map Builder: ' + mId;
            const info = document.createElement('div');
            info.id = OVID + '_info';
            info.style.cssText = 'font-size:10px;color:#86efac;';
            info.textContent = 'Click anywhere on the layout below to pick a tile/structure to edit.';
            const bar = document.createElement('div');
            bar.style.cssText = 'display:flex;gap:4px;align-items:center;font-size:10px;';
            const xrayBtn = document.createElement('button');
            xrayBtn.type = 'button';
            xrayBtn.textContent = 'X-Ray: ON';
            xrayBtn.style.cssText = 'background:#2b2010;color:#fde68a;border:1px solid #e5b94c;border-radius:3px;padding:2px 6px;font-size:10px;font-weight:700;cursor:pointer;';
            const nextBtn = document.createElement('button');
            nextBtn.type = 'button';
            nextBtn.textContent = 'Next Flag';
            nextBtn.style.cssText = 'background:#23182a;color:#f9a8d4;border:1px solid #f472b6;border-radius:3px;padding:2px 6px;font-size:10px;font-weight:700;cursor:pointer;';
            const diffBtn = document.createElement('button');
            diffBtn.type = 'button';
            diffBtn.textContent = 'Diff';
            diffBtn.style.cssText = 'background:#142620;color:#86efac;border:1px solid #22c55e;border-radius:3px;padding:2px 6px;font-size:10px;font-weight:700;cursor:pointer;';
            const auditBtn = document.createElement('button');
            auditBtn.type = 'button';
            auditBtn.textContent = 'Audit 7';
            auditBtn.style.cssText = 'background:#172536;color:#93c5fd;border:1px solid #3b82f6;border-radius:3px;padding:2px 6px;font-size:10px;font-weight:700;cursor:pointer;';
            const statsEl = document.createElement('span');
            statsEl.style.cssText = 'color:#94a3b8;margin-left:auto;';
            bar.appendChild(xrayBtn); bar.appendChild(nextBtn); bar.appendChild(diffBtn); bar.appendChild(auditBtn); bar.appendChild(statsEl);
            const cv = document.createElement('canvas');
            cv.width = 360; cv.height = 360;
            cv.style.cssText = 'width:100%;flex:1;background:#0a080d;border:1px solid #3d352a;border-radius:4px;cursor:crosshair;';
            const ctx = cv.getContext('2d');
            const tm = window.RS_THREE_LAYER_MAP_ENGINE;
            const liveMap = (tm && tm.maps && tm.maps[mId]) || null;
            const cal = (mId === 'calderon' && window.CALDERON_CAPITAL_LAYOUT) || null;
            const W = Math.max(16, Number((liveMap && liveMap.cols) || (cal && cal.cols) || 36));
            const H = Math.max(14, Number((liveMap && liveMap.rows) || (cal && cal.rows) || 20));
            let showXray = true;
            const scanParts = () => {
              const grp = window.RS25D_MAP && window.RS25D_MAP.setDressGroup;
              const parts = (grp && grp.userData && Array.isArray(grp.userData._rsParts)) ? grp.userData._rsParts : [];
              const hits = [];
              const isEx = (r) => /floor|ground|path|rug|carpet|water|roof|trim|arch|lintel|beam|window|sky|glow|decal|portcullis|banner|parapet/i.test(r || '');
              for (let i = 0; i < parts.length; i++) {
                const p = parts[i];
                if (!p || !Number.isFinite(p.minY) || !Number.isFinite(p.gx) || !Number.isFinite(p.gy)) continue;
                const flat = p.sy < 0.08 && p.minY <= 0.15 && p.minY >= -0.25;
                if (flat || isEx(p.role)) continue;
                if (p.maxY < -0.05 || (p.minY < -0.85 && p.sy < 1.2)) {
                  hits.push({ kind: 'SUNK', color: '#22d3ee', p, idx: i });
                } else if (p.minY > 0.22) {
                  hits.push({ kind: 'FLOAT', color: '#f472b6', p, idx: i });
                }
              }
              return { partsCount: parts.length, hits: hits.slice(0, 200) };
            };
            let lastScan = scanParts();
            const drawGrid = (selX, selY) => {
              if (!ctx) return;
              ctx.fillStyle = '#0c0a12'; ctx.fillRect(0, 0, cv.width, cv.height);
              const cw = cv.width / W, ch = cv.height / H;
              const zone = (window.state && window.state.map && window.state.map.zones && window.state.map.zones[mId]) || null;
              const colMap = (liveMap && liveMap.collision) || null;
              const step = (W > 64 || H > 64) ? 2 : 1;
              for (let y = 0; y < H; y += step) {
                for (let x = 0; x < W; x += step) {
                  let col = '#1f1b26';
                  if (colMap && colMap[x + ',' + y]) col = '#524961';
                  else if (zone && Array.isArray(zone.grid) && zone.grid[y] && zone.grid[y][x]) {
                    const t = String(zone.grid[y][x]);
                    if (/wall|rock|cliff/i.test(t)) col = '#6b627a';
                    else if (/water|sea|river/i.test(t)) col = '#1e4a73';
                    else if (/road|path/i.test(t)) col = '#463f54';
                    else if (/prop|shop|shrine|gate|house|lodge|arena/i.test(t)) col = '#9c7838';
                  } else if (x === 0 || y === 0 || x >= W - step || y >= H - step) col = '#6b627a';
                  ctx.fillStyle = col;
                  ctx.fillRect(x * cw, y * ch, Math.max(1, cw * step - 0.5), Math.max(1, ch * step - 0.5));
                }
              }
              if (cal && Array.isArray(cal.landmarks)) {
                cal.landmarks.forEach((lm) => {
                  if (!lm || !Number.isFinite(lm.gx) || !Number.isFinite(lm.gy)) return;
                  ctx.fillStyle = lm.col || '#fde047';
                  ctx.fillRect(lm.gx * cw - 2, lm.gy * ch - 2, 4, 4);
                });
              }
              if (showXray && lastScan.hits.length > 0) {
                lastScan.hits.forEach((h) => {
                  ctx.fillStyle = h.color;
                  ctx.beginPath();
                  ctx.arc(h.p.gx * cw, h.p.gy * ch, 3, 0, Math.PI * 2);
                  ctx.fill();
                });
              }
              statsEl.textContent = W + 'x' + H + ' | parts:' + lastScan.partsCount + ' | flags:' + lastScan.hits.length;
              if (selX >= 0 && selY >= 0) {
                ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
                ctx.strokeRect(selX * cw - 2, selY * ch - 2, Math.max(4, cw + 4), Math.max(4, ch + 4));
              }
            };
            let flagIdx = -1;
            drawGrid(-1, -1);
            diffBtn.onclick = () => {
              if (typeof window.getOrMutateStudioTownSnapshot !== 'function') {
                info.textContent = 'Blueprint diff unavailable (engine snapshot helper missing).';
                return;
              }
              const res = window.getOrMutateStudioTownSnapshot('DIFF', mId);
              if (!res || !res.ok) {
                info.textContent = 'Diff failed for ' + mId + '.';
                return;
              }
              const dCount = Array.isArray(res.diffs) ? res.diffs.length : 0;
              const sample = dCount
                ? ' | e.g. ' + res.diffs.slice(0, 2).map((d) => d.key + (d.id ? '(' + d.id + ')' : '')).join(', ')
                : '';
              const staleTag = res.staleOverride
                ? ' | STALE(v' + (res.savedSchemaVersion || 0) + '->v' + (res.schemaVersion || 2) + ')'
                : '';
              const kits = 'builders:' + (res.buildersReady ? 'OK' : 'NO') + ' prefabs:' + (res.prefabsReady ? 'OK' : 'NO');
              info.textContent = 'Blueprint ' + mId + ' v' + (res.schemaVersion || 1) + ' | override:' + (res.hasSavedOverride ? 'YES' : 'NO') + staleTag + ' | diffs:' + dCount + sample + ' | ' + kits;
            };
            auditBtn.onclick = () => {
              if (typeof window.getOrMutateStudioTownSnapshot !== 'function') {
                info.textContent = '7-zone audit unavailable (engine snapshot helper missing).';
                return;
              }
              const res = window.getOrMutateStudioTownSnapshot('AUDIT_ALL');
              if (!res || !res.ok) {
                info.textContent = 'Audit 7 failed: ' + String((res && res.error) || 'unknown');
                return;
              }
              const rep = Array.isArray(res.report) ? res.report : [];
              const zCount = Number.isFinite(res.totalZones) ? res.totalZones : rep.length;
              const checkedTotal = rep.reduce((s, r) => s + (Number(r && r.checked) || 0), 0);
              const blockedFlat = [];
              rep.forEach((r) => {
                if (!r || !Array.isArray(r.blocked)) return;
                r.blocked.forEach((b) => blockedFlat.push({ zoneId: r.zoneId || '?', label: (b && (b.label || b.id)) || '?' }));
              });
              const bCount = Number.isFinite(res.totalBlocked) ? res.totalBlocked : blockedFlat.length;
              const unv = Number.isFinite(res.unverifiedZones) ? res.unverifiedZones : rep.filter((r) => r && !r.hasCollision).length;
              const unvTag = unv > 0 ? ' | unverified=' + unv : '';
              const sample = blockedFlat.length
                ? ' | e.g. ' + blockedFlat.slice(0, 2).map((b) => b.zoneId + ':' + b.label).join(', ')
                : '';
              info.textContent = 'Audit 7: zones=' + zCount + ' | checked=' + checkedTotal + ' | blocked=' + bCount + unvTag + sample;
            };
            xrayBtn.onclick = () => {
              showXray = !showXray;
              xrayBtn.textContent = showXray ? 'X-Ray: ON' : 'X-Ray: OFF';
              lastScan = scanParts();
              flagIdx = -1;
              drawGrid(-1, -1);
            };
            nextBtn.onclick = () => {
              const curGrp = window.RS25D_MAP && window.RS25D_MAP.setDressGroup;
              const curLen = (curGrp && curGrp.userData && Array.isArray(curGrp.userData._rsParts)) ? curGrp.userData._rsParts.length : 0;
              if (curLen !== lastScan.partsCount) { lastScan = scanParts(); flagIdx = -1; }
              if (!lastScan.hits.length) {
                info.textContent = '0 X-Ray flags in ' + mId + ' (' + lastScan.partsCount + ' parts scanned).';
                drawGrid(-1, -1);
                return;
              }
              showXray = true;
              xrayBtn.textContent = 'X-Ray: ON';
              flagIdx = (flagIdx + 1) % lastScan.hits.length;
              const h = lastScan.hits[flagIdx];
              const gx = Math.max(0, Math.min(W - 1, Math.round(h.p.gx)));
              const gy = Math.max(0, Math.min(H - 1, Math.round(h.p.gy)));
              drawGrid(gx, gy);
              let fixHint = '';
              if (h.kind === 'FLOATING' && Number(h.p.minY) > 0.05) {
                fixHint = 'seatOnY(0) dy=-' + Number(h.p.minY).toFixed(2);
              } else if (h.kind === 'Z_FIGHT') {
                fixHint = 'offset Y>=0.02 or tag trim_* if intentional';
              } else if (h.kind === 'CLIP_OVERLAP') {
                fixHint = 'separate footprint or tag trim_* if intentional';
              } else if (!h.p.role || h.p.role === 'solid' || h.kind === 'UNTAGGED') {
                fixHint = 'add RS25D_BLUEPRINT_BUILDERS.tagRole';
              } else {
                fixHint = 'inspect bounds (' + h.p.sx + 'x' + h.p.sy + 'x' + h.p.sz + ')';
              }
              const label = mId + ' @ (' + gx + ',' + gy + ') [' + h.kind + ' ' + h.p.role + ' y=' + h.p.minY + '..' + h.p.maxY + ' | fix: ' + fixHint + ']';
              window.__hansForgeMapSelection = { mapId: mId, x: gx, y: gy, label: label, defect: { kind: h.kind, role: h.p.role, minY: h.p.minY, maxY: h.p.maxY, sx: h.p.sx, sy: h.p.sy, sz: h.p.sz, fixHint: fixHint } };
              info.textContent = 'Flag ' + (flagIdx + 1) + '/' + lastScan.hits.length + ': ' + label;
            };
            cv.onclick = (ev) => {
              const r = cv.getBoundingClientRect();
              const gx = Math.max(0, Math.min(W - 1, Math.floor(((ev.clientX - r.left) / r.width) * W)));
              const gy = Math.max(0, Math.min(H - 1, Math.floor(((ev.clientY - r.top) / r.height) * H)));
              drawGrid(gx, gy);
              const near = showXray ? lastScan.hits.find((h) => Math.hypot(h.p.gx - gx, h.p.gy - gy) <= 2.5) : null;
              const label = mId + ' @ (' + gx + ',' + gy + ')' + (near ? (' [' + near.kind + ' ' + near.p.role + ' y=' + near.p.minY + '..' + near.p.maxY + ']') : '');
              window.__hansForgeMapSelection = { mapId: mId, x: gx, y: gy, label: label, defect: near ? { kind: near.kind, role: near.p.role, minY: near.p.minY, maxY: near.p.maxY, sx: near.p.sx, sy: near.p.sy, sz: near.p.sz } : null };
              info.textContent = 'Picked: ' + label + ' — return to Forge and click Request Edit.';
            };
            tgl.onclick = () => {
              const hidden = body.style.display === 'none';
              body.style.display = hidden ? 'flex' : 'none';
              tgl.textContent = hidden ? '▶ Hide' : '◀ Map';
            };
            body.appendChild(hdr); body.appendChild(bar); body.appendChild(cv); body.appendChild(info);
            wrap.appendChild(tgl); wrap.appendChild(body);
            document.body.appendChild(wrap);
            return { ok: true, opened: true };
          }
        }).then(finish, (e) => finish([{ result: { ok: false, error: String((e && e.message) || e) } }]));
      });
      return (res && res[0] && res[0].result) || { ok: false };
    };

    const applyHeroPieceLive = async (field, val, label) => {
      state.charPieceLabel = label || field;
      const tab = await getGameTab();
      if (!tab || !chrome.scripting || !chrome.scripting.executeScript) {
        $f('fgStatus').textContent = 'Open RuneStone tab to preview ' + state.charPieceLabel + ' live on your hero.';
        return;
      }
      await new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; clearTimeout(t); resolve(); } };
        const t = setTimeout(finish, 2500);
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          world: 'MAIN',
          args: [String(field), val],
          func: (f, v) => {
            if (typeof window.setRs25dCreatorStyle === 'function') window.setRs25dCreatorStyle(f, v);
            else if (window.state && window.state.identity) {
              window.state.identity[f] = v;
              if (window.RS25D_RIG) window.RS25D_RIG._lastSig = '';
            }
          }
        }).then(finish, finish);
      });
      $f('fgStatus').textContent = 'Applied live on character: ' + state.charPieceLabel;
    };

    const fillChipGroup = (elId, items, field) => {
      const hostEl = $f(elId);
      if (!hostEl) return;
      hostEl.innerHTML = '';
      items.forEach((pair) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'forge-chip'; b.textContent = pair[1];
        b.onclick = () => applyHeroPieceLive(field, pair[0], pair[1]);
        hostEl.appendChild(b);
      });
    };
    fillChipGroup('fgCharHairBtns', [[0,'Auto'],[1,'Hiro'],[2,'Ninja'],[3,'Pony'],[4,'Braid'],[5,'Twin'],[6,'Bun'],[7,'Bob'],[8,'None'],[9,'Mohawk'],[10,'Long'],[11,'Wolf'],[12,'Pomp'],[13,'Locs'],[14,'Afro'],[15,'Crown']], 'hairStyle');
    fillChipGroup('fgCharHornBtns', [[-1,'Auto'],[1,'Curved'],[2,'Oni'],[5,'Swept'],[6,'Crown'],[3,'Stag'],[7,'Sprout'],[8,'Thorn'],[9,'Elder'],[4,'Fin'],[10,'Ridge']], 'hornStyle');
    fillChipGroup('fgCharEyeBtns', [['B1','B1'],['B3','B3'],['B5','B5'],['B7','B7'],['W1','W1'],['W5','W5'],['C1','C1'],['C5','C5'],['C9','C9'],['C13','C13']], 'eyeStyle');
    fillChipGroup('fgCharGearBtns', [['melee','⚔️ Melee'],['ranged','🏹 Bow'],['magic','🔮 Magic']], 'previewStyle');

    const mapSel = $f('fgMapSel');
    if (mapSel) {
      mapSel.innerHTML = MAP_LIST.map((p) => '<option value="' + p[0] + '">' + p[1] + '</option>').join('');
      mapSel.value = state.selectedMap;
      mapSel.onchange = () => {
        state.selectedMap = mapSel.value;
        $f('fgMapPickLabel').textContent = 'Selected: ' + state.selectedMap;
        setMapOverlayOnGameTab(true, state.selectedMap);
      };
    }
    const setMode = (m) => {
      state.forgeMode = m;
      $f('fgModeChar').style.display = m === 'char' ? 'flex' : 'none';
      $f('fgModeMap').style.display = m === 'map' ? 'flex' : 'none';
      $f('fgTabChar').className = m === 'char' ? 'green' : '';
      $f('fgTabMap').className = m === 'map' ? 'green' : '';
    };
    $f('fgTabChar').onclick = () => setMode('char');
    $f('fgTabMap').onclick = () => setMode('map');
    $f('fgMapPopout').onclick = async () => {
      const r = await setMapOverlayOnGameTab(true, state.selectedMap);
      $f('fgStatus').textContent = r && r.ok ? '🗺️ Map Builder popped out over RuneStone tab (no shrink).' : ('⚠️ ' + String((r && r.error) || 'Could not inject overlay'));
    };
    $f('fgPickGame').onclick = () => {
      $f('fgStatus').textContent = '🎯 Click any element in the RuneStone game tab to target it...';
      if (ideCmd) ideCmd('toggle_game_pointer');
    };
    $f('fgAskHans').onclick = async () => {
      await setMapOverlayOnGameTab(false, state.selectedMap).catch(() => {});
      let pickedText = '';
      if (state.forgeMode === 'map') {
        const gTabRead = await getGameTab();
        if (gTabRead && chrome.scripting && chrome.scripting.executeScript) {
          const pr = await new Promise((resolve) => {
            let done = false;
            const finish = (v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
            const t = setTimeout(() => finish(null), 2500);
            chrome.scripting.executeScript({
              target: { tabId: gTabRead.id }, world: 'MAIN',
              func: () => (window.__hansForgeMapSelection ? window.__hansForgeMapSelection.label : '')
            }).then(finish, () => finish(null));
          });
          pickedText = (pr && pr[0] && pr[0].result) || '';
        }
      }
      const req = ($f('fgPrompt').value || '').trim() || 'Improve visual quality and layout';
      const targetDesc = state.forgeMode === 'map'
        ? ('Map Building | Map: ' + state.selectedMap + (pickedText ? (' | Picked: ' + pickedText) : ''))
        : ('Character Creation | Piece: ' + state.charPieceLabel);
      const promptMsg = '[Forge Edit Request | ' + targetDesc + '] ' + req;
      try {
        const gTabs = (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query)
          ? await chrome.tabs.query({ url: ['https://gemini.google.com/*'] }).catch(() => [])
          : [];
        const gTab = gTabs.find(t => t && t.id && /\/(?:u\/\d+\/)?agents?\b/i.test(t.url || ''))
          || gTabs.find(t => t && t.id && t.active)
          || gTabs[0];
        if (gTab && gTab.id) {
          $f('fgStatus').textContent = '✨ Collapsed map pop-out & sending edit to Gemini Ultra...';
          await chrome.tabs.update(gTab.id, { active: true }).catch(() => {});
          if (gTab.windowId && chrome.windows && chrome.windows.update) {
            await chrome.windows.update(gTab.windowId, { focused: true }).catch(() => {});
          }
          const sendRes = await chrome.runtime.sendMessage({
            type: 'HANS_CHAT_AUTOPILOT_CMD',
            payload: {
              action: 'resume_with_message',
              allowActivate: true,
              tab_id: gTab.id,
              target: { tabId: gTab.id, url: gTab.url || 'https://gemini.google.com/agent', title: gTab.title || 'Google Gemini', containerSelector: 'main' },
              message: promptMsg
            }
          }).catch(() => null);
          if (sendRes && sendRes.ok) {
            $f('fgStatus').textContent = '✅ Sent ' + targetDesc + ' to Gemini Ultra tab!';
            return;
          }
          $f('fgStatus').textContent = '⚠️ Gemini tab send failed: ' + String((sendRes && sendRes.error) || 'no response');
          return;
        }
      } catch (e) {
        $f('fgStatus').textContent = '⚠️ Gemini dispatch error: ' + String((e && e.message) || e);
        return;
      }
      const tabChat = document.getElementById('tabChat');
      if (tabChat) tabChat.click();
      if (ideCmd) await ideCmd('chat_send', { text: promptMsg, autoSnap: true });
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
