(function () {
  if (window.RS25D_FACE && window.RS25D_FACE._v1) return;

  function paintTaperedBrow(g, x0, y0, cx1, cy1, x1, y1, thickIn, thickOut, ink) {
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(x0, y0 - thickIn * 0.55);
    g.quadraticCurveTo(cx1, cy1 - (thickIn + thickOut) * 0.34, x1, y1 - thickOut * 0.45);
    g.lineTo(x1, y1 + thickOut * 0.45);
    g.quadraticCurveTo(cx1, cy1 + (thickIn + thickOut) * 0.24, x0, y0 + thickIn * 0.45);
    g.closePath();
    g.fill();
  }

  function paintWhiteOutlineEye(g, ex, ey, sx, eyeStyle, ink) {
    const wh = '#f8f5ee', sh = 'rgba(34, 28, 48, 0.20)';
    g.strokeStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
    const fillShadedWhite = (drawPath, shY) => {
      g.save(); drawPath(); g.fillStyle = wh; g.fill(); g.clip();
      g.fillStyle = sh; g.fillRect(ex - 54, ey - 54, 108, (shY || 18) + 54 - (ey - (ey - 44)));
      g.restore();
      drawPath(); g.strokeStyle = ink; g.stroke();
    };
    if (eyeStyle === 'W1') {
      g.lineWidth = 6.4;
      fillShadedWhite(() => { g.beginPath(); g.ellipse(ex, ey + 2, 27, 34, 0, 0, Math.PI * 2); }, -6);
      paintTaperedBrow(g, ex - sx * 26, ey - 42, ex, ey - 49, ex + sx * 26, ey - 39, 6.2, 3.0, ink);
    } else if (eyeStyle === 'W2') {
      g.lineWidth = 6.4;
      fillShadedWhite(() => {
        g.beginPath();
        g.moveTo(ex - sx * 36, ey + 5); g.quadraticCurveTo(ex + sx * 2, ey - 18, ex + sx * 42, ey - 20);
        g.quadraticCurveTo(ex + sx * 34, ey + 14, ex + sx * 12, ey + 22);
        g.quadraticCurveTo(ex - sx * 16, ey + 26, ex - sx * 36, ey + 5); g.closePath();
      }, -4);
      paintTaperedBrow(g, ex - sx * 34, ey - 10, ex + sx * 4, ey - 26, ex + sx * 42, ey - 36, 7.6, 4.0, ink);
    } else if (eyeStyle === 'W3') {
      g.lineWidth = 6.4;
      fillShadedWhite(() => {
        g.beginPath();
        g.moveTo(ex - sx * 36, ey - 8); g.quadraticCurveTo(ex, ey - 13, ex + sx * 38, ey - 8);
        g.bezierCurveTo(ex + sx * 34, ey + 34, ex - sx * 32, ey + 34, ex - sx * 36, ey - 8); g.closePath();
      }, 2);
      g.fillStyle = ink; g.beginPath(); g.roundRect(ex - 40, ey - 15, 80, 10, 4); g.fill();
      paintTaperedBrow(g, ex - sx * 32, ey - 28, ex, ey - 33, ex + sx * 34, ey - 29, 6.4, 3.2, ink);
    } else if (eyeStyle === 'W4') {
      g.lineWidth = 6.4;
      fillShadedWhite(() => { g.beginPath(); g.arc(ex, ey + 2, 29, 0, Math.PI * 2); }, -8);
      g.fillStyle = ink; g.beginPath(); g.arc(ex, ey + 3, 5.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex - 2, ey + 1, 2.0, 0, Math.PI * 2); g.fill();
      paintTaperedBrow(g, ex - sx * 28, ey - 37, ex, ey - 42, ex + sx * 28, ey - 39, 5.8, 3.0, ink);
    } else if (eyeStyle === 'W5') {
      g.lineWidth = 6.4;
      fillShadedWhite(() => {
        g.beginPath();
        g.moveTo(ex - sx * 38, ey + 2); g.quadraticCurveTo(ex, ey - 18, ex + sx * 40, ey - 5);
        g.quadraticCurveTo(ex, ey + 22, ex - sx * 38, ey + 2); g.closePath();
      }, -2);
      paintTaperedBrow(g, ex - sx * 30, ey - 18, ex + sx * 2, ey - 26, ex + sx * 36, ey - 27, 6.8, 3.4, ink);
    } else if (eyeStyle === 'W6') {
      g.lineWidth = 6.2;
      fillShadedWhite(() => { g.beginPath(); g.roundRect(ex - 21, ey - 24, 42, 52, 20); }, -6);
      paintTaperedBrow(g, ex - sx * 24, ey - 36, ex, ey - 38, ex + sx * 24, ey - 35, 7.6, 5.4, ink);
    } else if (eyeStyle === 'W7') {
      g.lineWidth = 6.2;
      fillShadedWhite(() => {
        g.beginPath();
        g.moveTo(ex - sx * 36, ey + 12); g.quadraticCurveTo(ex + sx * 4, ey - 34, ex + sx * 44, ey - 14);
        g.quadraticCurveTo(ex + sx * 12, ey + 22, ex - sx * 36, ey + 12); g.closePath();
      }, -4);
    } else if (eyeStyle === 'W9') {
      g.lineWidth = 6.2;
      fillShadedWhite(() => {
        g.beginPath();
        g.moveTo(ex - sx * 38, ey + 8); g.quadraticCurveTo(ex, ey - 18, ex + sx * 42, ey - 14);
        g.quadraticCurveTo(ex + sx * 6, ey + 19, ex - sx * 38, ey + 8); g.closePath();
      }, -2);
      paintTaperedBrow(g, ex - sx * 36, ey - 13, ex + sx * 4, ey - 26, ex + sx * 42, ey - 35, 7.6, 4.0, ink);
    } else {
      g.lineWidth = 6.2;
      fillShadedWhite(() => {
        g.beginPath();
        g.moveTo(ex - sx * 36, ey + 2); g.quadraticCurveTo(ex + sx * 2, ey - 26, ex + sx * 40, ey - 2);
        g.quadraticCurveTo(ex + sx * 2, ey + 28, ex - sx * 36, ey + 2); g.closePath();
      }, -4);
      paintTaperedBrow(g, ex - sx * 28, ey - 25, ex + sx * 2, ey - 34, ex + sx * 32, ey - 35, 6.2, 3.2, ink);
    }
  }

function makeChibiFaceTextures(r, isFem, hasBeard, eyeStyleOpt, eyeColorOpt) {
  if (!r) return { mapTex: null, emitTex: null };
  r = {
    skin: r.skin || '#e8c4a4', skinDk: r.skinDk || r.skin || '#c89878', blush: r.blush || '#d97e68',
    hairMid: r.hairMid || '#3d2c1e', hairRoot: r.hairRoot || '#1c140e',
    eyeGlow: r.eyeGlow || '#b8f5ff', eyeMid: r.eyeMid || '#44ccff', eyeTop: r.eyeTop || '#0d4e78',
    snout: Boolean(r.snout), scar: Boolean(r.scar), slit: Boolean(r.slit)
  };
  const eyeStyle = String(eyeStyleOpt || (typeof state !== 'undefined' && state?.identity?.eyeStyle) || 'B3');
  let eyeGlow = r.eyeGlow, eyeMid = r.eyeMid, eyeTop = r.eyeTop;
  const eCol = eyeColorOpt || (typeof state !== 'undefined' && state?.identity?.eyeColor) || 'race';
  if (eCol && eCol !== 'race') {
    try {
      const baseC = new THREE.Color(eCol);
      eyeMid = '#' + baseC.getHexString();
      eyeGlow = '#' + baseC.clone().lerp(new THREE.Color(0xffffff), 0.48).getHexString();
      eyeTop = '#' + baseC.clone().multiplyScalar(0.36).getHexString();
    } catch (e) {}
  }

  const fCache = makeChibiFaceTextures._cache || (makeChibiFaceTextures._cache = new Map());
  const fKey = [r.skin, r.skinDk, r.blush, r.hairMid, r.hairRoot, r.snout ? 1 : 0, r.scar ? 1 : 0, r.slit ? 1 : 0, isFem ? 1 : 0, hasBeard ? 1 : 0, eyeStyle, eyeGlow, eyeMid, eyeTop].join('|');
  if (fCache.has(fKey)) {
    const hit = fCache.get(fKey);
    fCache.delete(fKey);
    fCache.set(fKey, hit);
    return hit;
  }
  const W = 1024, H = 512, cx = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const ec = document.createElement('canvas'); ec.width = W; ec.height = H; const eg = ec.getContext('2d');
  if (!g || !eg) return { mapTex: null, emitTex: null };
  eg.fillStyle = '#000000'; eg.fillRect(0, 0, W, H);
  const bg = g.createLinearGradient(0, 60, 0, 470);
  bg.addColorStop(0, r.skin); bg.addColorStop(0.68, r.skin); bg.addColorStop(1, r.skinDk);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  if (r.snout) {
    g.strokeStyle = 'rgba(10,24,18,0.48)'; g.lineWidth = 3.0;
    [-1, 1].forEach(sx => { for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
      g.beginPath(); g.arc(cx + sx * (134 + col * 24 + (row & 1) * 11), 226 + row * 22, 11, 0.22 * Math.PI, 0.78 * Math.PI); g.stroke();
    }});
  }
  if (hasBeard) {
    g.save();
    const bGrad = g.createLinearGradient(0, 358, 0, 475);
    bGrad.addColorStop(0.0, 'rgba(0,0,0,0)'); bGrad.addColorStop(0.32, r.hairMid); bGrad.addColorStop(1.0, r.hairRoot);
    g.globalAlpha = 0.78; g.fillStyle = bGrad;
    g.beginPath(); g.moveTo(cx - 210, 324); g.quadraticCurveTo(cx - 125, 386, cx, 386);
    g.quadraticCurveTo(cx + 125, 386, cx + 210, 324); g.lineTo(cx + 235, 512); g.lineTo(cx - 235, 512); g.closePath(); g.fill();
    g.restore();
  }
  const ey = 288, eyeSep = 78, ink = '#09070d';
  [-1, 1].forEach(sx => {
    const bx = cx + sx * (eyeSep + 28), by = ey + 36;
    const bl = g.createRadialGradient(bx, by, 3, bx, by, 28);
    bl.addColorStop(0, r.blush); bl.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.globalAlpha = isFem ? 0.44 : 0.20; g.fillStyle = bl;
    g.beginPath(); g.ellipse(bx, by, 28, 14, 0, 0, Math.PI * 2); g.fill(); g.restore();
    // Subtle Borderlands comic cheekbone & jaw ink ticks
    g.strokeStyle = 'rgba(12, 8, 18, 0.42)'; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + sx * 124, ey + 44); g.quadraticCurveTo(cx + sx * 112, ey + 60, cx + sx * 96, ey + 68); g.stroke();
  });
  if (r.scar && !isFem) {
    g.lineCap = 'round';
    g.strokeStyle = ink; g.lineWidth = 3.8; g.beginPath(); g.moveTo(cx + 76, ey + 24); g.lineTo(cx + 100, ey + 38); g.stroke();
    g.strokeStyle = '#992d34'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(cx + 76, ey + 24); g.lineTo(cx + 100, ey + 38); g.stroke();
  }
  const paintScleraShadow = (ex0, yTop, hBand) => {
    g.fillStyle = 'rgba(30, 24, 46, 0.19)';
    g.fillRect(ex0 - 56, yTop, 112, hBand || 22);
  };
  const paintLidCrease = (x0, y0, cx1, cy1, x1, y1) => {
    g.strokeStyle = 'rgba(18, 12, 22, 0.42)';
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx1, cy1, x1, y1); g.stroke();
  };
  const paintColoredIris = (ix, iy, irX, irY, styleTag) => {
    // Crisp dark comic limbal ring
    g.fillStyle = '#09070d'; g.beginPath(); g.ellipse(ix, iy, irX + 3.8, irY + 3.8, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.ellipse(ix, iy, irX, irY, 0, 0, Math.PI * 2); g.clip();
    // Rich 3-step comic iris gradient (deep upper crescent -> vibrant midtone -> luminous lower bounce)
    const irGrad = g.createLinearGradient(ix, iy - irY, ix, iy + irY);
    irGrad.addColorStop(0.00, eyeTop);
    irGrad.addColorStop(0.36, eyeTop);
    irGrad.addColorStop(0.42, eyeMid);
    irGrad.addColorStop(0.84, eyeMid);
    irGrad.addColorStop(1.00, eyeGlow);
    g.fillStyle = irGrad; g.fillRect(ix - irX - 2, iy - irY - 2, irX * 2 + 4, irY * 2 + 4);
    // Subtle upper-lid cast shadow arc across top of iris (keeps midtone vivid instead of muddy)
    g.fillStyle = 'rgba(8, 6, 18, 0.34)';
    g.beginPath(); g.ellipse(ix, iy - irY * 0.72, irX * 1.25, irY * 0.62, 0, 0, Math.PI * 2); g.fill();
    // Bright lower crescent bounce light
    g.fillStyle = eyeGlow;
    g.beginPath(); g.ellipse(ix, iy + irY * (styleTag === 'sparkle' ? 0.42 : 0.54), irX * (styleTag === 'sparkle' ? 0.82 : 0.68), irY * (styleTag === 'sparkle' ? 0.44 : 0.34), 0, 0, Math.PI * 2); g.fill();
    // Crisp dark pupil (or racial vertical slit)
    g.fillStyle = '#07050b';
    if (r.slit) { g.beginPath(); g.ellipse(ix, iy + 1, 4.4, irY * 0.72, 0, 0, Math.PI * 2); g.fill(); }
    else { g.beginPath(); g.ellipse(ix, iy + 1, irX * 0.37, irY * 0.40, 0, 0, Math.PI * 2); g.fill(); }
    // Layered comic catchlights (upper-left key glint + lower-right rim dot)
    g.fillStyle = '#ffffff';
    if (styleTag === 'sparkle') {
      g.beginPath(); g.ellipse(ix - irX * 0.34, iy - irY * 0.32, 9.2, 7.6, -0.24, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ix + irX * 0.34, iy + irY * 0.32, 4.6, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ix + irX * 0.24, iy - irY * 0.44, 2.8, 0, Math.PI * 2); g.fill();
    } else if (styleTag === 'droopy') {
      g.beginPath(); g.ellipse(ix - irX * 0.30, iy - irY * 0.26, 6.2, 5.0, -0.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ix + irX * 0.30, iy + irY * 0.34, 2.8, 0, Math.PI * 2); g.fill();
    } else {
      g.beginPath(); g.ellipse(ix - irX * 0.34, iy - irY * 0.32, 7.2, 5.8, -0.25, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ix + irX * 0.32, iy + irY * 0.34, 3.2, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // Subtle emissive bounce in lower iris
    const egGrad = eg.createRadialGradient(ix, iy + 6, 2, ix, iy + 2, irY);
    egGrad.addColorStop(0, eyeGlow); egGrad.addColorStop(0.55, eyeMid); egGrad.addColorStop(1, '#000000');
    eg.fillStyle = egGrad; eg.beginPath(); eg.ellipse(ix, iy, irX, irY, 0, 0, Math.PI * 2); eg.fill();
  };
  [-1, 1].forEach(sx => {
    const ex = cx + sx * eyeSep;
    g.save(); g.translate(ex, ey); g.scale(1.04, 1.10); g.translate(-ex, -ey);
    eg.save(); eg.translate(ex, ey); eg.scale(1.04, 1.10); eg.translate(-ex, -ey);
    if (eyeStyle.charAt(0) === 'W') { paintWhiteOutlineEye(g, ex, ey, sx, eyeStyle, ink); }
    else if (eyeStyle === 'B1') {
      g.fillStyle = ink; g.beginPath(); g.ellipse(ex, ey + 2, 33, 37, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.ellipse(ex, ey + 19, 19, 9.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex - 11, ey - 11, 8.2, 10.0, -0.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 11, ey + 13, 4.0, 0, Math.PI * 2); g.fill();
      paintLidCrease(ex - sx * 28, ey - 36, ex, ey - 43, ex + sx * 28, ey - 35);
      paintTaperedBrow(g, ex - sx * 30, ey - 46, ex, ey - 54, ex + sx * 30, ey - 44, 7.2, 3.4, ink);
    } else if (eyeStyle === 'B2') {
      g.fillStyle = ink; g.beginPath(); g.ellipse(ex, ey + 5, 29, 36, sx * -0.06, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(ex - sx * 36, ey - 8); g.quadraticCurveTo(ex, ey - 47, ex + sx * 48, ey - 16);
      g.quadraticCurveTo(ex + sx * 36, ey - 2, ex + sx * 25, ey - 2); g.quadraticCurveTo(ex, ey - 29, ex - sx * 29, ey - 4); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.ellipse(ex, ey + 20, 16, 8.0, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex - 10, ey - 10, 8.0, 9.6, -0.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 10, ey + 13, 3.8, 0, Math.PI * 2); g.fill();
      paintTaperedBrow(g, ex - sx * 28, ey - 49, ex, ey - 56, ex + sx * 28, ey - 47, 6.6, 3.2, ink);
    } else if (eyeStyle === 'B3') {
      // Heroic pure-ink black comic eye (zero white sclera around black option)
      g.fillStyle = ink; g.beginPath();
      g.moveTo(ex - sx * 36, ey - 9); g.quadraticCurveTo(ex, ey - 24, ex + sx * 44, ey - 15);
      g.bezierCurveTo(ex + sx * 35, ey + 35, ex - sx * 30, ey + 35, ex - sx * 36, ey - 9);
      g.closePath(); g.fill();
      g.fillStyle = ink; g.beginPath();
      g.moveTo(ex - sx * 40, ey - 10); g.quadraticCurveTo(ex, ey - 28, ex + sx * 50, ey - 19);
      g.lineTo(ex + sx * 42, ey - 6); g.quadraticCurveTo(ex, ey - 15, ex - sx * 34, ey - 4); g.closePath(); g.fill();
      g.fillStyle = 'rgba(180,200,230,0.20)'; g.beginPath(); g.ellipse(ex, ey + 19, 17, 7.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex - 10, ey - 6, 7.6, 6.6, -0.22, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 10, ey + 12, 3.6, 0, Math.PI * 2); g.fill();
      paintLidCrease(ex - sx * 29, ey - 26, ex, ey - 33, ex + sx * 32, ey - 28);
      paintTaperedBrow(g, ex - sx * 32, ey - 36, ex + sx * 2, ey - 43, ex + sx * 36, ey - 40, 8.0, 3.8, ink);
    } else if (eyeStyle === 'B4') {
      g.fillStyle = ink; g.beginPath();
      g.moveTo(ex - sx * 40, ey - 4); g.quadraticCurveTo(ex + sx * 4, ey - 20, ex + sx * 46, ey - 24);
      g.quadraticCurveTo(ex + sx * 36, ey + 18, ex + sx * 6, ey + 26);
      g.quadraticCurveTo(ex - sx * 24, ey + 28, ex - sx * 40, ey - 4); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.ellipse(ex + sx * 2, ey + 14, 16, 6.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex - 8, ey - 2, 6.4, 5.2, -0.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 10, ey + 10, 2.8, 0, Math.PI * 2); g.fill();
      paintTaperedBrow(g, ex - sx * 34, ey - 18, ex + sx * 4, ey - 31, ex + sx * 40, ey - 39, 8.2, 4.0, ink);
    } else if (eyeStyle === 'B5') {
      g.strokeStyle = ink; g.lineWidth = 8.4; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(ex + sx * 34, ey - 16); g.quadraticCurveTo(ex - sx * 6, ey - 2, ex - sx * 26, ey + 2);
      g.quadraticCurveTo(ex - sx * 4, ey + 8, ex + sx * 34, ey + 18); g.stroke();
      paintTaperedBrow(g, ex - sx * 20, ey - 35, ex, ey - 43, ex + sx * 22, ey - 34, 5.4, 2.8, ink);
    } else if (eyeStyle === 'B6') {
      g.fillStyle = ink; g.beginPath();
      g.moveTo(ex - sx * 38, ey + 6); g.quadraticCurveTo(ex + sx * 4, ey - 16, ex + sx * 46, ey - 22);
      g.quadraticCurveTo(ex + sx * 36, ey + 12, ex + sx * 8, ey + 20);
      g.quadraticCurveTo(ex - sx * 20, ey + 22, ex - sx * 38, ey + 6); g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex - sx * 4, ey + 1, 7.6, 4.6, sx * -0.22, 0, Math.PI * 2); g.fill();
      paintTaperedBrow(g, ex - sx * 34, ey - 12, ex + sx * 4, ey - 28, ex + sx * 42, ey - 39, 8.2, 4.0, ink);
    } else if (eyeStyle === 'B8') {
      g.fillStyle = ink; g.beginPath();
      g.moveTo(ex - sx * 38, ey - 5); g.quadraticCurveTo(ex, ey - 13, ex + sx * 42, ey - 9);
      g.bezierCurveTo(ex + sx * 34, ey + 23, ex - sx * 30, ey + 23, ex - sx * 38, ey - 5); g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex + sx * 6, ey + 3, 5.4, 4.6, 0, 0, Math.PI * 2); g.fill();
      paintTaperedBrow(g, ex - sx * 28, ey - 22, ex + sx * 6, ey - 32, ex + sx * 34, ey - 21, 6.8, 3.4, ink);
    } else if (eyeStyle === 'C1') {
      g.save(); g.beginPath(); g.moveTo(ex - sx * 42, ey + 2); g.bezierCurveTo(ex - sx * 28, ey - 42, ex + sx * 26, ey - 34, ex + sx * 44, ey + 16);
      g.quadraticCurveTo(ex + sx * 16, ey + 34, ex - sx * 38, ey + 22); g.closePath(); g.fillStyle = '#f8f5ee'; g.fill(); g.clip();
      paintScleraShadow(ex, ey - 42, 24); paintColoredIris(ex - sx * 4, ey + 4, 24, 30, 'droopy'); g.restore();
      g.strokeStyle = ink; g.lineWidth = 8.0; g.lineCap = 'round';
      g.beginPath(); g.moveTo(ex - sx * 42, ey + 2); g.bezierCurveTo(ex - sx * 26, ey - 42, ex + sx * 26, ey - 34, ex + sx * 44, ey + 16); g.stroke();
      paintLidCrease(ex - sx * 28, ey - 28, ex, ey - 40, ex + sx * 32, ey - 14);
      paintTaperedBrow(g, ex - sx * 30, ey - 40, ex, ey - 49, ex + sx * 32, ey - 33, 5.8, 2.8, ink);
    } else if (eyeStyle === 'C2') {
      g.save(); g.beginPath(); g.ellipse(ex, ey + 2, 40, 42, 0, 0, Math.PI * 2); g.fillStyle = '#f8f5ee'; g.fill(); g.clip();
      paintScleraShadow(ex, ey - 44, 24); paintColoredIris(ex, ey + 2, 29, 34, 'sparkle'); g.restore();
      g.fillStyle = ink; g.beginPath(); g.moveTo(ex - sx * 42, ey + 4); g.bezierCurveTo(ex - sx * 30, ey - 50, ex + sx * 30, ey - 50, ex + sx * 46, ey + 2);
      g.quadraticCurveTo(ex + sx * 36, ey + 8, ex + sx * 32, ey + 4); g.bezierCurveTo(ex + sx * 24, ey - 36, ex - sx * 24, ey - 36, ex - sx * 34, ey + 4); g.closePath(); g.fill();
      g.strokeStyle = ink; g.lineWidth = 3.2; g.beginPath(); g.arc(ex, ey + 2, 40, 0.16 * Math.PI, 0.84 * Math.PI); g.stroke();
      paintLidCrease(ex - sx * 28, ey - 38, ex, ey - 48, ex + sx * 28, ey - 38);
      paintTaperedBrow(g, ex - sx * 26, ey - 50, ex, ey - 56, ex + sx * 28, ey - 48, 5.4, 2.6, ink);
    } else if (eyeStyle === 'C3') {
      g.save(); g.beginPath(); g.moveTo(ex - sx * 40, ey - 8); g.quadraticCurveTo(ex + sx * 2, ey - 22, ex + sx * 44, ey - 18); g.quadraticCurveTo(ex + sx * 38, ey + 24, ex + sx * 12, ey + 30); g.quadraticCurveTo(ex - sx * 18, ey + 34, ex - sx * 40, ey - 8); g.closePath();
      g.fillStyle = '#f8f5ee'; g.fill(); g.clip(); paintScleraShadow(ex, ey - 26, 22); paintColoredIris(ex, ey + 3, 25, 29, 'sharp'); g.restore();
      g.fillStyle = ink; g.beginPath(); g.moveTo(ex - sx * 44, ey - 8); g.quadraticCurveTo(ex + sx * 2, ey - 25, ex + sx * 52, ey - 22); g.lineTo(ex + sx * 42, ey - 4); g.quadraticCurveTo(ex, ey - 12, ex - sx * 36, ey + 2); g.closePath(); g.fill();
      g.strokeStyle = ink; g.lineWidth = 3.0; g.beginPath(); g.moveTo(ex - sx * 24, ey + 24); g.quadraticCurveTo(ex, ey + 32, ex + sx * 26, ey + 24); g.stroke();
      paintLidCrease(ex - sx * 30, ey - 22, ex + sx * 2, ey - 32, ex + sx * 34, ey - 28);
      paintTaperedBrow(g, ex - sx * 32, ey - 32, ex + sx * 2, ey - 40, ex + sx * 36, ey - 39, 7.6, 3.6, ink);
    } else if (eyeStyle === 'C4') {
      g.save(); g.beginPath(); g.moveTo(ex - sx * 38, ey + 8); g.bezierCurveTo(ex - sx * 18, ey - 40, ex + sx * 24, ey - 38, ex + sx * 44, ey - 14);
      g.quadraticCurveTo(ex + sx * 26, ey + 36, ex - sx * 36, ey + 18); g.closePath(); g.fillStyle = '#f8f5ee'; g.fill(); g.clip();
      paintScleraShadow(ex, ey - 40, 22); paintColoredIris(ex, ey + 2, 26, 30, 'sharp'); g.restore();
      g.fillStyle = ink; g.beginPath(); g.moveTo(ex - sx * 42, ey + 8); g.bezierCurveTo(ex - sx * 20, ey - 46, ex + sx * 28, ey - 44, ex + sx * 64, ey - 24);
      g.quadraticCurveTo(ex + sx * 46, ey - 2, ex + sx * 36, ey - 4); g.bezierCurveTo(ex + sx * 20, ey - 30, ex - sx * 18, ey - 30, ex - sx * 34, ey + 8); g.closePath(); g.fill();
      paintLidCrease(ex - sx * 26, ey - 28, ex + sx * 4, ey - 42, ex + sx * 34, ey - 32);
      paintTaperedBrow(g, ex - sx * 28, ey - 40, ex + sx * 4, ey - 50, ex + sx * 36, ey - 42, 5.6, 2.6, ink);
    } else if (eyeStyle === 'C5') {
      g.save(); g.beginPath(); g.moveTo(ex - sx * 42, ey + 4); g.quadraticCurveTo(ex + sx * 2, ey - 20, ex + sx * 46, ey - 24); g.quadraticCurveTo(ex + sx * 38, ey + 20, ex + sx * 10, ey + 28);
      g.quadraticCurveTo(ex - sx * 20, ey + 32, ex - sx * 42, ey + 4); g.closePath(); g.fillStyle = '#f8f5ee'; g.fill(); g.clip();
      paintScleraShadow(ex, ey - 28, 22); paintColoredIris(ex, ey + 2, 25, 28, 'sharp'); g.restore();
      g.fillStyle = ink; g.beginPath(); g.moveTo(ex - sx * 46, ey + 4); g.quadraticCurveTo(ex + sx * 2, ey - 24, ex + sx * 54, ey - 29); g.lineTo(ex + sx * 42, ey - 8); g.quadraticCurveTo(ex, ey - 10, ex - sx * 36, ey + 11); g.closePath(); g.fill();
      paintTaperedBrow(g, ex - sx * 38, ey - 15, ex + sx * 4, ey - 32, ex + sx * 44, ey - 43, 8.2, 4.0, ink);
    } else if (eyeStyle === 'C6') {
      g.save(); g.beginPath(); g.ellipse(ex, ey + 2, 38, 38, 0, 0, Math.PI * 2); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex, ey + 2, 28, 31, 'sparkle'); g.restore();
      g.strokeStyle = ink; g.lineWidth = 9.0; g.beginPath(); g.arc(ex, ey + 2, 37, -2.75, -0.35); g.stroke();
      g.fillStyle = ink; g.beginPath(); g.moveTo(ex - 9, ey - 34); g.lineTo(ex, ey - 54); g.lineTo(ex + 9, ey - 34); g.closePath(); g.fill();
    } else if (eyeStyle === 'C7') {
      g.save(); g.beginPath(); g.ellipse(ex, ey + 6, 40, 22, 0, 0, Math.PI * 2); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex, ey - 2, 22, 20, 'sharp'); g.fillStyle = r.skin; g.fillRect(ex - 46, ey - 34, 92, 26); g.restore();
      g.strokeStyle = ink; g.lineWidth = 8.0; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - sx * 42, ey - 8); g.lineTo(ex + sx * 44, ey - 8); g.stroke();
    } else if (eyeStyle === 'C8') {
      g.save(); g.beginPath(); g.rect(ex - 36, ey - 16, 72, 36); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex, ey + 2, 24, 24, 'sharp'); g.restore();
      g.fillStyle = ink; g.fillRect(ex - 40, ey - 23, 80, 12); g.fillRect(ex - 36, ey + 17, 72, 7);
    } else if (eyeStyle === 'C9') {
      // Cat / Mystic Slit Colored Eye + Winged Liner
      g.save(); g.beginPath(); g.moveTo(ex - sx * 42, ey + 6); g.quadraticCurveTo(ex, ey - 34, ex + sx * 46, ey - 16);
      g.quadraticCurveTo(ex + sx * 12, ey + 30, ex - sx * 42, ey + 6); g.closePath(); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex, ey + 2, 23, 27, 'sharp');
      g.fillStyle = '#07050a'; g.beginPath(); g.ellipse(ex, ey + 2, 4.2, 22, 0, 0, Math.PI * 2); g.fill(); g.restore();
      g.fillStyle = ink; g.beginPath(); g.moveTo(ex - sx * 44, ey + 6); g.quadraticCurveTo(ex, ey - 40, ex + sx * 58, ey - 24);
      g.lineTo(ex + sx * 42, ey - 8); g.quadraticCurveTo(ex, ey - 26, ex - sx * 36, ey + 8); g.closePath(); g.fill();
    } else if (eyeStyle === 'C10') {
      // Half-Lidded Stoic Warrior Colored Eye
      g.save(); g.beginPath(); g.moveTo(ex - sx * 40, ey - 4); g.lineTo(ex + sx * 42, ey - 6);
      g.bezierCurveTo(ex + sx * 34, ey + 32, ex - sx * 32, ey + 32, ex - sx * 40, ey - 4); g.closePath(); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex, ey + 4, 24, 24, 'droopy'); g.restore();
      g.fillStyle = ink; g.fillRect(ex - 42, ey - 11, 84, 11);
      g.strokeStyle = ink; g.lineWidth = 5.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - sx * 32, ey - 24); g.lineTo(ex + sx * 36, ey - 28); g.stroke();
    } else if (eyeStyle === 'C11') {
      // Starry Heroic Glow Colored Eye
      g.save(); g.beginPath(); g.ellipse(ex, ey + 2, 38, 40, 0, 0, Math.PI * 2); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex, ey + 2, 28, 33, 'sparkle');
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(ex, ey - 10); g.lineTo(ex + 4, ey - 2); g.lineTo(ex + 12, ey + 2); g.lineTo(ex + 4, ey + 6); g.lineTo(ex, ey + 14); g.lineTo(ex - 4, ey + 6); g.lineTo(ex - 12, ey + 2); g.lineTo(ex - 4, ey - 2); g.closePath(); g.fill(); g.restore();
      g.strokeStyle = ink; g.lineWidth = 8.4; g.lineCap = 'round'; g.beginPath(); g.arc(ex, ey + 2, 38, -2.85, -0.28); g.stroke();
    } else if (eyeStyle === 'C12') {
      // Refined Smooth Winged Hawk Colored Eye
      g.save(); g.beginPath(); g.moveTo(ex - sx * 40, ey + 6); g.quadraticCurveTo(ex - sx * 4, ey - 28, ex + sx * 44, ey - 16);
      g.quadraticCurveTo(ex + sx * 32, ey + 20, ex + sx * 6, ey + 26); g.quadraticCurveTo(ex - sx * 22, ey + 28, ex - sx * 40, ey + 6);
      g.closePath(); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintScleraShadow(ex, ey - 30, 20); paintColoredIris(ex + sx * 1, ey + 3, 24, 26, 'sharp'); g.restore();
      g.fillStyle = ink; g.beginPath(); g.moveTo(ex - sx * 44, ey + 6); g.quadraticCurveTo(ex - sx * 2, ey - 34, ex + sx * 52, ey - 22);
      g.quadraticCurveTo(ex + sx * 40, ey - 6, ex + sx * 34, ey - 8); g.quadraticCurveTo(ex - sx * 2, ey - 20, ex - sx * 36, ey + 10); g.closePath(); g.fill();
      paintTaperedBrow(g, ex - sx * 34, ey - 14, ex + sx * 4, ey - 31, ex + sx * 42, ey - 40, 7.2, 3.4, ink);
    } else if (eyeStyle === 'F1') {
      // Funny Cross-Eyed Goober
      g.save(); g.beginPath(); g.ellipse(ex, ey + 2, 36, 36, 0, 0, Math.PI * 2); g.fillStyle = '#f8f5ee'; g.fill(); g.clip();
      paintScleraShadow(ex, ey - 38, 18); paintColoredIris(ex - sx * 16, ey + 6, 17, 19, 'sharp'); g.restore();
      g.strokeStyle = ink; g.lineWidth = 6.6; g.beginPath(); g.ellipse(ex, ey + 2, 36, 36, 0, 0, Math.PI * 2); g.stroke();
      paintTaperedBrow(g, ex - sx * 24, ey - 38, ex, ey - 48, ex + sx * 24, ey - 36, 5.2, 2.8, ink);
    } else if (eyeStyle === 'F2') {
      // Funny Dizzy Spiral
      g.save(); g.beginPath(); g.ellipse(ex, ey + 2, 35, 35, 0, 0, Math.PI * 2); g.fillStyle = '#f8f5ee'; g.fill(); g.clip();
      g.strokeStyle = ink; g.lineWidth = 5.4; g.lineCap = 'round'; g.beginPath();
      for (let t = 0; t <= 4.6 * Math.PI; t += 0.22) {
        const rr = 2.6 + t * 2.1, px = ex + Math.cos(t * sx) * rr, py = ey + 2 + Math.sin(t * sx) * rr;
        if (t === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke(); g.restore();
      g.strokeStyle = ink; g.lineWidth = 6.4; g.beginPath(); g.ellipse(ex, ey + 2, 35, 35, 0, 0, Math.PI * 2); g.stroke();
      paintTaperedBrow(g, ex - sx * 24, ey - 40, ex, ey - 46, ex + sx * 26, ey - 34, 5.0, 2.6, ink);
    } else if (eyeStyle === 'F3') {
      // Funny Shocked Saucer Eyes
      g.save(); g.beginPath(); g.arc(ex, ey + 1, 38, 0, Math.PI * 2); g.fillStyle = '#fbfaf4'; g.fill(); g.clip();
      g.fillStyle = ink; g.beginPath(); g.arc(ex, ey + 2, 7.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex - 2.5, ey - 0.5, 2.5, 0, Math.PI * 2); g.fill(); g.restore();
      g.strokeStyle = ink; g.lineWidth = 6.6; g.beginPath(); g.arc(ex, ey + 1, 38, 0, Math.PI * 2); g.stroke();
      paintTaperedBrow(g, ex - sx * 26, ey - 50, ex, ey - 60, ex + sx * 26, ey - 48, 5.2, 2.6, ink);
    } else if (eyeStyle === 'F4') {
      // Funny Asymmetric Side-Eye / Skeptical Squint
      if (sx < 0) {
        g.save(); g.beginPath(); g.roundRect(ex - 36, ey - 6, 72, 24, 10); g.fillStyle = '#f8f5ee'; g.fill(); g.clip();
        paintColoredIris(ex + 12, ey + 6, 15, 16, 'droopy'); g.restore();
        g.strokeStyle = ink; g.lineWidth = 6.6; g.beginPath(); g.roundRect(ex - 36, ey - 6, 72, 24, 10); g.stroke();
        paintTaperedBrow(g, ex + 30, ey - 16, ex, ey - 18, ex - 30, ey - 14, 7.4, 4.0, ink);
      } else {
        g.save(); g.beginPath(); g.ellipse(ex, ey + 1, 34, 34, 0, 0, Math.PI * 2); g.fillStyle = '#f8f5ee'; g.fill(); g.clip();
        paintColoredIris(ex + 10, ey + 3, 19, 21, 'sharp'); g.restore();
        g.strokeStyle = ink; g.lineWidth = 6.4; g.beginPath(); g.ellipse(ex, ey + 1, 34, 34, 0, 0, Math.PI * 2); g.stroke();
        paintTaperedBrow(g, ex - 26, ey - 48, ex, ey - 60, ex + 26, ey - 44, 6.2, 3.0, ink);
      }
    } else if (eyeStyle === 'U1') {
      // Cute Heart-Pupil Eyes
      g.save(); g.beginPath(); g.ellipse(ex, ey + 3, 38, 38, 0, 0, Math.PI * 2); g.fillStyle = '#fff6f8'; g.fill(); g.clip();
      g.fillStyle = (eCol && eCol !== 'race') ? eyeMid : '#f45b84';
      g.beginPath(); g.moveTo(ex, ey + 24);
      g.bezierCurveTo(ex - 30, ey + 6, ex - 30, ey - 20, ex, ey - 4);
      g.bezierCurveTo(ex + 30, ey - 20, ex + 30, ey + 6, ex, ey + 24); g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex - 11, ey - 5, 6.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 9, ey + 7, 3.2, 0, Math.PI * 2); g.fill(); g.restore();
      g.strokeStyle = ink; g.lineWidth = 7.4; g.beginPath(); g.arc(ex, ey + 3, 38, -2.85, -0.28); g.stroke();
      g.lineWidth = 3.2; g.beginPath(); g.arc(ex, ey + 3, 38, 0.22 * Math.PI, 0.78 * Math.PI); g.stroke();
      paintTaperedBrow(g, ex - sx * 24, ey - 44, ex, ey - 50, ex + sx * 24, ey - 42, 4.8, 2.4, ink);
    } else if (eyeStyle === 'U2') {
      // Cute Happy Smiling Crescent Eyes (Uwu)
      g.strokeStyle = ink; g.lineWidth = 9.0; g.lineCap = 'round';
      g.beginPath(); g.moveTo(ex - sx * 30, ey + 10); g.quadraticCurveTo(ex, ey - 24, ex + sx * 30, ey + 10); g.stroke();
      g.fillStyle = r.blush; g.save(); g.globalAlpha = 0.55;
      g.beginPath(); g.ellipse(ex + sx * 10, ey + 26, 20, 9, 0, 0, Math.PI * 2); g.fill(); g.restore();
      paintTaperedBrow(g, ex - sx * 20, ey - 32, ex, ey - 40, ex + sx * 22, ey - 30, 4.8, 2.4, ink);
    } else if (eyeStyle === 'U3') {
      // Cute Giant Glossy Puppy-Dog Eyes
      g.save(); g.beginPath(); g.ellipse(ex, ey + 3, 40, 42, 0, 0, Math.PI * 2); g.fillStyle = '#fffaf6'; g.fill(); g.clip();
      paintColoredIris(ex - sx * 2, ey + 4, 31, 35, 'sparkle');
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex - 14, ey - 12, 11, 9.5, -0.25, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 13, ey + 15, 6.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 12, ey - 15, 3.8, 0, Math.PI * 2); g.fill(); g.restore();
      g.strokeStyle = ink; g.lineWidth = 7.6; g.beginPath(); g.arc(ex, ey + 3, 40, -2.85, -0.28); g.stroke();
      paintTaperedBrow(g, ex - sx * 26, ey - 45, ex - sx * 2, ey - 50, ex + sx * 28, ey - 38, 4.8, 2.4, ink);
    } else if (eyeStyle === 'C13') {
      // Gentle Doe Colored Eye
      g.save(); g.beginPath(); g.ellipse(ex, ey + 4, 37, 36, sx * 0.08, 0, Math.PI * 2); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex, ey + 4, 27, 30, 'sparkle'); g.restore();
      g.strokeStyle = ink; g.lineWidth = 7.4; g.lineCap = 'round'; g.beginPath(); g.arc(ex, ey + 4, 37, -2.75, -0.35); g.stroke();
      g.lineWidth = 3.8; g.beginPath(); g.moveTo(ex - sx * 26, ey - 42); g.quadraticCurveTo(ex, ey - 50, ex + sx * 28, ey - 38); g.stroke();
    } else if (eyeStyle === 'C14') {
      // Arcane Ringed Colored Eye
      g.save(); g.beginPath(); g.ellipse(ex, ey + 2, 37, 37, 0, 0, Math.PI * 2); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex, ey + 2, 28, 28, 'sharp');
      g.strokeStyle = eyeGlow; g.lineWidth = 3.6; g.beginPath(); g.arc(ex, ey + 2, 18, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = ink; g.lineWidth = 2.4; g.beginPath(); g.arc(ex, ey + 2, 12, 0, Math.PI * 2); g.stroke(); g.restore();
      g.strokeStyle = ink; g.lineWidth = 7.2; g.beginPath(); g.ellipse(ex, ey + 2, 37, 37, 0, 0, Math.PI * 2); g.stroke();
    } else if (eyeStyle === 'C15') {
      // Smug Side-Glance Colored Eye
      g.save(); g.beginPath(); g.moveTo(ex - sx * 40, ey - 2); g.quadraticCurveTo(ex, ey - 16, ex + sx * 42, ey - 8);
      g.quadraticCurveTo(ex + sx * 12, ey + 28, ex - sx * 38, ey + 14); g.closePath(); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex + sx * 8, ey + 4, 21, 22, 'sharp'); g.restore();
      g.strokeStyle = ink; g.lineWidth = 8.0; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - sx * 42, ey - 2); g.quadraticCurveTo(ex, ey - 16, ex + sx * 44, ey - 10); g.stroke();
      g.lineWidth = 5.0; g.beginPath(); g.moveTo(ex - sx * 28, ey - 26); g.quadraticCurveTo(ex + sx * 6, ey - 38, ex + sx * 34, ey - 24); g.stroke();
    } else {
      // C16: Battle-Intense Double-Ring Colored Eye
      g.save(); g.beginPath(); g.moveTo(ex - sx * 40, ey - 8); g.lineTo(ex + sx * 44, ey - 16); g.lineTo(ex + sx * 36, ey + 24);
      g.quadraticCurveTo(ex, ey + 32, ex - sx * 36, ey + 20); g.closePath(); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      paintColoredIris(ex, ey + 2, 24, 26, 'sharp');
      g.strokeStyle = '#ffffff'; g.lineWidth = 2.6; g.beginPath(); g.arc(ex, ey + 2, 16, 0, Math.PI * 2); g.stroke(); g.restore();
      g.fillStyle = ink; g.beginPath(); g.moveTo(ex - sx * 44, ey - 10); g.lineTo(ex + sx * 48, ey - 20); g.lineTo(ex + sx * 42, ey - 2); g.lineTo(ex - sx * 38, ey + 4); g.closePath(); g.fill();
    }
    g.restore(); eg.restore();
  });
  const ny = ey + 38;
  g.strokeStyle = ink; g.lineWidth = 3.2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - 4.5, ny + 1); g.quadraticCurveTo(cx, ny + 4.2, cx + 4.5, ny + 1); g.stroke();
  if (!hasBeard) {
    const my = ey + 58;
    g.strokeStyle = ink; g.lineWidth = isFem ? 3.8 : 4.4; g.beginPath();
    if (eyeStyle === 'C7' || eyeStyle === 'C10' || eyeStyle === 'B5') { g.moveTo(cx - 14, my); g.quadraticCurveTo(cx - 7, my + 7, cx, my + 1); g.quadraticCurveTo(cx + 7, my + 7, cx + 14, my); }
    else if (eyeStyle === 'C6') { g.moveTo(cx - 12, my); g.lineTo(cx + 12, my); g.moveTo(cx + 2, my); g.lineTo(cx + 6, my + 7); g.lineTo(cx + 10, my); }
    else if (isFem) { g.moveTo(cx - 12, my); g.quadraticCurveTo(cx, my + 5.5, cx + 12, my - 1); }
    else { g.moveTo(cx - 16, my + 1.5); g.quadraticCurveTo(cx, my - 3.0, cx + 16, my + 1.5); }
    g.stroke();
    g.strokeStyle = 'rgba(12, 8, 18, 0.45)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(cx - 6, my + 9); g.quadraticCurveTo(cx, my + 11.5, cx + 6, my + 9); g.stroke();
  }
  const mapTex = new THREE.CanvasTexture(c); mapTex.encoding = THREE.sRGBEncoding; mapTex.wrapS = THREE.RepeatWrapping; mapTex.wrapT = THREE.ClampToEdgeWrapping; mapTex.anisotropy = 4;
  mapTex._rsShared = true; mapTex.userData._rsShared = true;
  const emitTex = new THREE.CanvasTexture(ec); emitTex.encoding = THREE.sRGBEncoding; emitTex.wrapS = THREE.RepeatWrapping; emitTex.wrapT = THREE.ClampToEdgeWrapping;
  emitTex._rsShared = true; emitTex.userData._rsShared = true;
  const pair = { mapTex, emitTex };
  if (fCache.size >= 48) {
    const oldK = fCache.keys().next().value;
    const oldV = fCache.get(oldK);
    fCache.delete(oldK);
    if (oldV) {
      [oldV.mapTex, oldV.emitTex].forEach(tx => {
        if (!tx) return;
        try { if (tx.image && typeof tx.image.width === 'number') { tx.image.width = 0; tx.image.height = 0; } } catch (e) {}
        try { tx.dispose(); } catch (e) {}
      });
    }
  }
  fCache.set(fKey, pair);
  return pair;
}

  window.RS25D_FACE = { _v1: true, paintWhiteOutlineEye, makeChibiFaceTextures };
})();
