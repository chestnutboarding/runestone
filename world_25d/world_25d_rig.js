(function () {
  if (window.RS25D_RIG && window.RS25D_RIG._v1) return;

  const rig = {
    _v1: true,
    ready: false,
    hero: null,
    _lastSig: '',
    _lastPx: 0,
    _lastPz: 0,
    _yaw: 0,
    _walkPhase: 0,
    _smoothSpd: 0,
    _hairHook: null,
    _traitHook: null
  };

function makeInkMat(opts) {
  const o = opts || {}, api = window.RS25D, isInk = !api || api.curLook === 'ink';
  const colVal = o.color ?? 0xffffff;
  const baseCfg = {
    color: colVal,
    map: o.map || null,
    alphaMap: o.alphaMap || null,
    emissive: o.emit ? new THREE.Color(o.emit) : new THREE.Color(0x000000),
    emissiveIntensity: o.emitI ?? 0,
    side: o.side || THREE.FrontSide,
    transparent: !!o.transparent,
    opacity: o.opacity ?? 1.0,
    alphaTest: o.alphaTest || 0,
    polygonOffset: !!o.polygonOffset,
    polygonOffsetFactor: o.polygonOffsetFactor || 0,
    polygonOffsetUnits: o.polygonOffsetUnits || 0
  };
  let m;
  if (isInk) {
    m = new THREE.MeshLambertMaterial(baseCfg);
  } else {
    let bump = o.bumpMap || null;
    if (!bump && o.grain && api && Array.isArray(api.stoneTexList) && api.stoneTexList.length) {
      bump = api.stoneTexList[Math.abs(Number(o.grain) || 0) % api.stoneTexList.length] || null;
    }
    m = new THREE.MeshStandardMaterial(Object.assign(baseCfg, {
      bumpMap: bump,
      bumpScale: bump ? (o.bumpScale ?? 0.03) : 0,
      roughness: Math.max(0.94, o.rough ?? 0.95),
      metalness: 0.0
    }));
  }
  return api ? api.applyBorderlandsShader(m, o) : m;
}

function makeInkedPlateTex(baseHex, darkHex, trimHex) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  // 3-step Borderlands comic-ink armor plate with beveled panel seams & corner pen ticks
  const bg = g.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0.00, baseHex); bg.addColorStop(0.64, baseHex); bg.addColorStop(0.68, darkHex); bg.addColorStop(1.00, darkHex);
  g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
  // Crisp comic cel highlight band across upper bevel
  g.fillStyle = 'rgba(255,250,238,0.22)'; g.fillRect(22, 24, 212, 42);
  // Center vertical keel crease + upper pectoral seam
  g.strokeStyle = '#09070d'; g.lineWidth = 4.2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(128, 24); g.lineTo(128, 232); g.moveTo(24, 92); g.lineTo(232, 92); g.stroke();
  g.strokeStyle = 'rgba(255,250,238,0.32)'; g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(133, 28); g.lineTo(133, 226); g.moveTo(28, 87); g.lineTo(228, 87); g.stroke();
  // Borderlands corner ink shadow ticks (lower shadow band only)
  g.strokeStyle = '#09070d'; g.lineWidth = 2.8;
  for (let i = 0; i < 4; i++) {
    const o = i * 11;
    g.beginPath(); g.moveTo(28 + o, 224); g.lineTo(44 + o, 198); g.moveTo(228 - o, 224); g.lineTo(212 - o, 198); g.stroke();
  }
  // Bold inked outer border + trim bevel + inner crease
  g.strokeStyle = '#09070d'; g.lineWidth = 10; g.strokeRect(6, 6, 244, 244);
  g.strokeStyle = trimHex; g.lineWidth = 7; g.strokeRect(14, 14, 228, 228);
  g.strokeStyle = '#09070d'; g.lineWidth = 3.6; g.strokeRect(21, 21, 214, 214);
  for (let x = 48; x <= 208; x += 80) [38, 218].forEach(y => {
    g.fillStyle = '#09070d'; g.beginPath(); g.arc(x, y, 6.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = trimHex; g.beginPath(); g.arc(x - 1, y - 1, 3.8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff9eb'; g.beginPath(); g.arc(x - 2.2, y - 2.2, 1.3, 0, Math.PI * 2); g.fill();
  });
  const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding; return tx;
}

  function makeChibiFaceTextures(r, isFem, hasBeard) {
    const W = 1024, H = 512, cx = 512, ey = 318, eyeSep = 85, ink = '#0d0a12';
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const ec = document.createElement('canvas'); ec.width = W; ec.height = H; const eg = ec.getContext('2d');
    eg.fillStyle = '#000000'; eg.fillRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 60, 0, 470);
    bg.addColorStop(0, r.skin); bg.addColorStop(0.68, r.skin); bg.addColorStop(1, r.skinDk);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (hasBeard) {
      g.save();
      const bGrad = g.createLinearGradient(0, 358, 0, 475);
      bGrad.addColorStop(0.0, 'rgba(0,0,0,0)'); bGrad.addColorStop(0.32, r.hairMid); bGrad.addColorStop(1.0, r.hairRoot);
      g.globalAlpha = 0.78; g.fillStyle = bGrad;
      g.beginPath(); g.moveTo(cx - 210, 324); g.quadraticCurveTo(cx - 125, 386, cx, 386);
      g.quadraticCurveTo(cx + 125, 386, cx + 210, 324); g.lineTo(cx + 235, 512); g.lineTo(cx - 235, 512); g.closePath(); g.fill();
      g.restore();
    }
    [-1, 1].forEach(sx => {
      const bx = cx + sx * (eyeSep + 30), by = ey + 40;
      const bl = g.createRadialGradient(bx, by, 4, bx, by, 34);
      bl.addColorStop(0, r.blush); bl.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.globalAlpha = isFem ? 0.52 : 0.28; g.fillStyle = bl;
      g.beginPath(); g.ellipse(bx, by, 34, 17, 0, 0, Math.PI * 2); g.fill(); g.restore();
    });
    if (r.scar && !isFem) {
      g.lineCap = 'round';
      g.strokeStyle = ink; g.lineWidth = 3.8; g.beginPath(); g.moveTo(cx + 108, ey + 32); g.lineTo(cx + 138, ey + 48); g.stroke();
      g.strokeStyle = '#992d34'; g.lineWidth = 1.9; g.beginPath(); g.moveTo(cx + 108, ey + 32); g.lineTo(cx + 138, ey + 48); g.stroke();
    }
    [-1, 1].forEach(sx => {
      const ex = cx + sx * eyeSep;
      g.save(); g.beginPath(); g.ellipse(ex, ey + 2, 34, 36, 0, 0, Math.PI * 2); g.fillStyle = '#f6f3ec'; g.fill(); g.clip();
      g.fillStyle = r.eyeMid; g.beginPath(); g.ellipse(ex, ey + 2, 24, 28, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = r.eyeTop; g.beginPath(); g.ellipse(ex, ey - 8, 28, 20, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = r.eyeGlow; g.beginPath(); g.ellipse(ex, ey + 14, 18, 12, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#07050a';
      if (r.slit) { g.beginPath(); g.ellipse(ex, ey + 2, 4.5, 22, 0, 0, Math.PI * 2); g.fill(); }
      else { g.beginPath(); g.ellipse(ex, ey + 2, 9.5, 10.5, 0, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex - 9, ey - 9, 6.8, 5.6, -0.2, 0, Math.PI * 2); g.fill();
      g.restore();
      g.strokeStyle = ink; g.lineWidth = 7.5; g.lineCap = 'round';
      g.beginPath(); g.arc(ex, ey + 2, 34, -2.75, -0.35); g.stroke();
      g.lineWidth = 3.8; g.beginPath(); g.moveTo(ex - sx * 24, ey - 44); g.quadraticCurveTo(ex, ey - 52, ex + sx * 24, ey - 44); g.stroke();
      const egGrad = eg.createRadialGradient(ex, ey + 6, 2, ex, ey + 2, 28);
      egGrad.addColorStop(0, r.eyeGlow); egGrad.addColorStop(0.58, r.eyeMid); egGrad.addColorStop(1, '#000000');
      eg.fillStyle = egGrad; eg.beginPath(); eg.ellipse(ex, ey + 2, 24, 28, 0, 0, Math.PI * 2); eg.fill();
    });
    g.strokeStyle = ink; g.lineWidth = 4.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - 16, ey + 72); g.quadraticCurveTo(cx, ey + (isFem ? 82 : 76), cx + 16, ey + 72); g.stroke();
    const mapTex = new THREE.CanvasTexture(c); mapTex.encoding = THREE.sRGBEncoding; mapTex.wrapS = THREE.RepeatWrapping; mapTex.wrapT = THREE.ClampToEdgeWrapping;
    const emitTex = new THREE.CanvasTexture(ec); emitTex.encoding = THREE.sRGBEncoding; emitTex.wrapS = THREE.RepeatWrapping; emitTex.wrapT = THREE.ClampToEdgeWrapping;
    return { mapTex, emitTex };
  }

  function makeLoftCage(rings, slices = 8) {
    const verts = [], faces = [], creases = [];
    for (let ri = 0; ri < rings.length; ri++) {
      const rg = rings[ri], sq = rg.sq || 2.0, zOff = rg.zOff || 0, xOff = rg.xOff || 0;
      for (let s = 0; s < slices; s++) {
        const a = (s / slices) * Math.PI * 2, ux = Math.sin(a), uz = Math.cos(a);
        const den = Math.pow(Math.pow(Math.abs(ux), sq) + Math.pow(Math.abs(uz), sq), 1 / sq) || 1;
        let sx = ux / den, sz = uz / den;
        if (rg.flatFront && sz > 0) sz *= (1 - rg.flatFront * sz * sz);
        if (rg.snout && sz > 0.30) sz += rg.snout * Math.pow((sz - 0.30) / 0.70, 1.4);
        const yLift = (rg.frontY && sz > 0) ? (rg.frontY * Math.pow(sz, 1.15)) : 0;
        const yBack = (rg.backY && sz < 0) ? (rg.backY * Math.pow(-sz, 1.15)) : 0;
        verts.push([xOff + sx * rg.rx, rg.y + yLift + yBack, zOff + sz * rg.rz]);
      }
      if (rg.crease) { const base = ri * slices; for (let s = 0; s < slices; s++) creases.push([base + s, base + ((s + 1) % slices), rg.crease]); }
    }
    for (let ri = 0; ri < rings.length - 1; ri++) {
      const b0 = ri * slices, b1 = (ri + 1) * slices;
      for (let s = 0; s < slices; s++) { const sn = (s + 1) % slices; faces.push([b0 + s, b0 + sn, b1 + sn, b1 + s]); }
    }
    const bot = [], top = [], lastB = (rings.length - 1) * slices;
    for (let s = 0; s < slices; s++) { bot.push(s === 0 ? 0 : (slices - s)); top.push(lastB + s); }
    faces.push(bot, top); return { verts, faces, creases };
  }

  function makePlateCage(wTop, wBot, h, arcR, dome, thick, drop = 0, colTop = '#435268', colBot = '#1f2836') {
    const segU = 4, segV = 2, su = segU + 1, sv = segV + 1, fN = su * sv;
    const verts = [], vCols = [], faces = [], creases = [];
    const cT = new THREE.Color(colTop).convertSRGBToLinear(), cB = new THREE.Color(colBot).convertSRGBToLinear();
    const evalP = (u, v) => {
      const w = wBot + (wTop - wBot) * (v * 0.5 + 0.5), xA = u * w * 0.5, ang = arcR > 0.01 ? xA / arcR : 0;
      return [arcR > 0.01 ? Math.sin(ang) * arcR : xA, v * h * 0.5 - (v < 0 ? (1 - Math.abs(u)) * drop * (-v) : 0), (arcR > 0.01 ? (Math.cos(ang) - 1) * arcR : 0) + dome * (1 - u * u * 0.6) * (1 - v * v * 0.6)];
    };
    for (let side = 0; side < 2; side++) {
      const zO = side === 0 ? thick * 0.5 : -thick * 0.5;
      for (let iv = 0; iv < sv; iv++) {
        const v = (iv / segV) * 2 - 1, tv = iv / segV;
        for (let iu = 0; iu < su; iu++) {
          const u = (iu / segU) * 2 - 1, p = evalP(u, v);
          verts.push([p[0], p[1], p[2] + zO]);
          const mult = side === 0 ? (Math.max(Math.abs(u), Math.abs(v)) > 0.9 ? 1.18 : 1.0) : 0.55;
          vCols.push([Math.min(1, (cB.r+(cT.r-cB.r)*tv)*mult), Math.min(1, (cB.g+(cT.g-cB.g)*tv)*mult), Math.min(1, (cB.b+(cT.b-cB.b)*tv)*mult)]);
        }
      }
    }
    for (let iv = 0; iv < segV; iv++) for (let iu = 0; iu < segU; iu++) {
      const a = iv * su + iu, b = a + 1, c = a + su + 1, d = a + su;
      faces.push([a, b, c, d], [fN + a, fN + d, fN + c, fN + b]);
    }
    const st = (i0, i1) => { faces.push([i0, i1, fN + i1, fN + i0]); creases.push([i0, i1, 1.4]); };
    for (let iu = 0; iu < segU; iu++) { st(iu + 1, iu); st(segV * su + iu, segV * su + iu + 1); }
    for (let iv = 0; iv < segV; iv++) { st(iv * su, (iv + 1) * su); st((iv + 1) * su + segU, iv * su + segU); }
    return { verts, vCols, faces, creases };
  }

  function mirrorGeoX(srcGeo) {
    const g = srcGeo.clone(), p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) { const tmp = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp; }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.index.needsUpdate = true; return g;
  }

  function addG(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, outW = 0.012) {
    const api = window.RS25D;
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
    const sh = !(api && api.curLook === 'ink'); m.castShadow = m.receiveShadow = sh;
    if (api && api.curLook === 'ink' && outW > 0) m.add(api.makeSmoothOutlineMesh(geo, outW));
    parent.add(m); return m;
  }

function buildHeroRig(raceId, gender, style, tier, wepSpec) {
  const api = window.RS25D, hc = window.RS25D_HERO; if (!api || !api.isReady() || !hc || !api.heroGroup) return;
  while (api.heroGroup.children.length) {
    const oldChild = api.heroGroup.children[0];
    api.heroGroup.remove(oldChild);
    oldChild.traverse((nd) => {
      if (!nd.isMesh) return;
      if (nd.geometry && !nd.geometry.userData?._rsShared && typeof nd.geometry.dispose === 'function') nd.geometry.dispose();
      const mats = Array.isArray(nd.material) ? nd.material : (nd.material ? [nd.material] : []);
      for (let mi = 0; mi < mats.length; mi++) {
        const mt = mats[mi];
        if (!mt || mt === api.outlineMat || mt._rsShared) continue;
        if (mt.map && mt.map.isCanvasTexture && !mt.map.userData?._rsShared) mt.map.dispose();
        if (mt.emissiveMap && mt.emissiveMap.isCanvasTexture && !mt.emissiveMap.userData?._rsShared) mt.emissiveMap.dispose();
        if (typeof mt.dispose === 'function') mt.dispose();
      }
    });
  }

  const curRace = typeof normalizeRaceId === 'function' ? normalizeRaceId(raceId) : (raceId || 'nord');
  const rawT = Number(tier); const curTier = Number.isFinite(rawT) ? Math.max(0, Math.min(7, Math.floor(rawT))) : 0;
  const isUnarmored = curTier === 0, effTier = Math.max(1, curTier), curStyle = style || 'melee', curLook = api.curLook || 'ink';
  const specParts = String(wepSpec || '').split(':'); const wepKind = specParts[0] || (curStyle === 'ranged' ? 'bow' : (curStyle === 'magic' ? 'staff' : 'sword'));
  const offKind = specParts[1] || (curStyle === 'melee' ? (wepKind === 'dagger' ? 'dagger' : (wepKind === 'greatsword' || wepKind === 'spear' || wepKind === 'axe' || wepKind === 'hammer' ? 'none' : 'parry')) : 'default');
  const wepTier = Math.max(1, Math.min(7, parseInt(specParts[2], 10) || effTier));
  const offTier = Math.max(1, Math.min(7, parseInt(specParts[3], 10) || wepTier));
  const r = hc.getRaceSpec(curRace), t = hc.getTierColors(effTier), isFem = gender === 'female', hasBeard = !isFem && !!r.beard; const bk = r.bulk * (isFem ? 0.90 : 1.0), sculptSdfMesh = hc.sculptSdfMesh, makeSmoothOutlineMesh = api.makeSmoothOutlineMesh;

  const RACE_OUTFIT = {
    nord: ['#3c5470','#223042','#e0c27a'], corsair: ['#782838','#40141e','#e4c472'], highelf: ['#e6dec8','#9e9278','#e8c568'], woodelf: ['#335e3c','#1b3622','#cfa96e'],
    darkelf: ['#3c3254','#201a30','#c4a2e0'], snowelf: ['#c8dcf0','#7a94b0','#a4d0ec'], orc: ['#5e3c28','#321e14','#d49254'], saurian: ['#2a6258','#163832','#d8b666'],
    malkin: ['#8a6240','#4a321e','#e2c276'], beastren: ['#804426','#442212','#e0b464'], drakekin: ['#742a2a','#3c1414','#de9252'], kynari: ['#4a5a70','#26303e','#dcc072'],
    omenborn: ['#782632','#3e1218','#e0ba6c'], redcap: ['#6c2a2a','#381414','#bec6d2'], satyr: ['#465e36','#24321c','#d4ac6a'], pix: ['#3c5c8e','#203250','#a4d0f0'],
    puck: ['#5a387c','#2e1c44','#cfa0e0'], boggart: ['#3f5244','#202c24','#b096ce'], dryad: ['#366a40','#1c3a22','#aed4a4'], naiad: ['#2a6e84','#163c4a','#9cd6e8'],
    oread: ['#645e56','#36322c','#dcc478'], dwarven: ['#70402c','#3a2016','#e2c270'], gnome: ['#385e86','#1c324a','#94c8e8'], gremlin: ['#4e5c38','#28301c','#b8c87a'],
    leprechaun: ['#287044','#143c24','#e2c268'], tarnished: ['#48627e','#243444','#a2cae4'], firbolg: ['#3f5c46','#213226','#d2b682'], cherufe: ['#582828','#2e1414','#dc9458']
  };
  const rOut = RACE_OUTFIT[curRace] || [t.arm, t.armDk, t.trim];
  const ARMOR_PALETTES = {
    melee:  [['#b87344','#5c3318','#e6c278'], ['#7a828c','#363b42','#d2dae3'], ['#9aa6b5','#424b57','#f0d484'], ['#4668a8','#1d2d52','#c8def7'], ['#3c7d5c','#183b2a','#e6cc7c'], ['#3996b8','#144459','#d6f2fa'], ['#b52b34','#4d0e14','#f2cf74']],
    ranged: [['#9c6b42','#4a2f1a','#e0c07a'], ['#7c4c2b','#381f0f','#e6c999'], ['#357a48','#153820','#e3c678'], ['#35699e','#142f4d','#cbe0f5'], ['#99352e','#451411','#ebc175'], ['#4b3d66','#1e172e','#d6c4f2'], ['#2d4a61','#111f2b','#f2ce6e']],
    magic:  [['#3b62a6','#172a4f','#ebd082'], ['#7d3c68','#38162e','#f0c8a0'], ['#9c333d','#451218','#f0be75'], ['#2e7d82','#12383b','#ebe08a'], ['#6844a3','#2b184a','#d8c7f5'], ['#452e73','#1a1030','#e3bdf5'], ['#2b7899','#0f3345','#9ef0e6']]
  };
  const aPal = (ARMOR_PALETTES[curStyle] || ARMOR_PALETTES.melee)[effTier - 1];
  const armTop = aPal[0], armBot = aPal[1], trimHex = aPal[2];

  const cTmpR = new THREE.Color(), cTmpM = new THREE.Color(), cTmpT = new THREE.Color(); const makeClumpCage = (pts, widths, thicks, upRef, colRoot, colMid, colTip, opts = {}) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))); const segs = opts.segs || 5, isDirRef = !!upRef[3], refV = new THREE.Vector3(upRef[0], upRef[1], upRef[2]), ridgeCrease = opts.ridgeCrease ?? 0.45;
    const prof = [[1.00,-0.06,0.88],[0.50,0.70,1.02],[0.00,1.05,1.12],[-0.50,0.70,1.02],[-1.00,-0.06,0.88],[0.00,-0.52,0.72]], S = prof.length;
    cTmpR.set(colRoot).convertSRGBToLinear(); cTmpM.set(colMid).convertSRGBToLinear(); cTmpT.set(colTip).convertSRGBToLinear();
    const sA = (arr, u) => { const f = u * (arr.length - 1), i0 = Math.floor(f), i1 = Math.min(arr.length - 1, i0 + 1); return arr[i0] + (arr[i1] - arr[i0]) * (f - i0); };
    const verts = [], vCols = [], faces = [], creases = [], P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), R = new THREE.Vector3(); for (let i = 0; i <= segs; i++) {
      const u = i / segs; curve.getPointAt(u, P); curve.getTangentAt(u, T).normalize(); if (isDirRef) N.copy(refV); else N.copy(P).sub(refV);
      N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-6) N.set(0, 1, 0).addScaledVector(T, -T.y); N.normalize(); R.crossVectors(N, T).normalize();
      const w = sA(widths, u), th = sA(thicks, u), k = u < 0.5 ? u * 2 : (u - 0.5) * 2, cA = u < 0.5 ? cTmpR : cTmpM, cB = u < 0.5 ? cTmpM : cTmpT; const br = cA.r + (cB.r - cA.r) * k, bg = cA.g + (cB.g - cA.g) * k, bb = cA.b + (cB.b - cA.b) * k;
      for (let j = 0; j < S; j++) { const pr = prof[j]; verts.push([P.x+R.x*pr[0]*w+N.x*pr[1]*th, P.y+R.y*pr[0]*w+N.y*pr[1]*th, P.z+R.z*pr[0]*w+N.z*pr[1]*th]); vCols.push([Math.min(1, br*pr[2]), Math.min(1, bg*pr[2]), Math.min(1, bb*pr[2])]); }
    } for (let i = 0; i < segs; i++) { const b0 = i * S, b1 = (i + 1) * S; for (let j = 0; j < S; j++) { const jn = (j + 1) % S; faces.push([b0 + j, b0 + jn, b1 + jn, b1 + j]); } if (ridgeCrease > 0) creases.push([b0 + 2, b1 + 2, ridgeCrease]); }
    const rootCap = [], tipCap = [], lastB = segs * S; for (let j = 0; j < S; j++) { rootCap.push(j === 0 ? 0 : (S - j)); tipCap.push(lastB + j); } faces.push(rootCap, tipCap); return { verts, vCols, faces, creases };
  }; const addClump = (parent, pts, w, th, upRef, cR, cM, cT, mO, o) => { const m = sculptSdfMesh(makeClumpCage(pts, w, th, upRef, cR, cM, cT, o), 1, mO); parent.add(m); return m; };
  const addSymClump = (parent, pts, w, th, upRef, cR, cM, cT, mO, o) => {
    const mR = sculptSdfMesh(makeClumpCage(pts, w, th, upRef, cR, cM, cT, o), 1, mO), mLG = mirrorGeoX(mR.geometry), mL = new THREE.Mesh(mLG, mR.material);
    mL.castShadow = mL.receiveShadow = true; const ow = mO.outline ?? 0.011; if (curLook === 'ink' && ow > 0) mL.add(makeSmoothOutlineMesh(mLG, ow)); parent.add(mR, mL);
  }; rig.addClump = addClump; rig.addSymClump = addSymClump;

  const plateTex = makeInkedPlateTex(armTop, armBot, trimHex); const mSteel = makeInkMat({ color: effTier >= 6 ? 0xb8c6d8 : 0x9eaab8, rough: 0.98, metal: 0.0, crease: 0.62 });
  const mTrim  = makeInkMat({ color: trimHex, rough: 0.98, metal: 0.0, crease: 0.62 }); const mLeath = makeInkMat({ color: 0x523624, rough: 0.98, metal: 0.0, crease: 0.60 });
  const mWood  = makeInkMat({ color: effTier >= 5 ? 0x5e3820 : 0x825530, rough: 0.98, metal: 0.0, crease: 0.60 }); const mDark  = makeInkMat({ color: 0x1d1822, rough: 0.98, metal: 0.0, crease: 0.60 });
  const mGem   = makeInkMat({ color: t.aura, emit: t.aura, emitI: 1.55, rough: 0.90, metal: 0.0, crease: 0.58 }); rig.mTrim = mTrim;

  const hero = { root: new THREE.Group(), pelvis: new THREE.Group(), legL: null, legR: null, torso: null, cloak: null, tail: null, head: null, armR: null, armL: null, wepSock: null, shdSock: null, wepKind, offKind, armorTier: curTier, combatWepGrp: null, offWepGrp: null, skillTools: {} };
  hero.root.scale.setScalar(1.56 * (r.scale || 1.0)); hero.root.add(hero.pelvis); api.heroGroup.add(hero.root);
  if (!rig._shadowGeo) { rig._shadowGeo = new THREE.CircleGeometry(0.42, 16); rig._shadowGeo.userData._rsShared = true; }
  if (!rig._shadowMat) { rig._shadowMat = new THREE.MeshBasicMaterial({ color: 0x07050a, transparent: true, opacity: 0.38, depthWrite: false }); rig._shadowMat._rsShared = true; }
  const gShad = new THREE.Mesh(rig._shadowGeo, rig._shadowMat); gShad.rotation.x = -Math.PI * 0.5; gShad.position.set(0, 0.015, 0.01); gShad.scale.set(1.06, 0.78, 1); gShad.renderOrder = 1; hero.root.add(gShad);

  const bSc = isFem ? 0.94 : 1.00, legSep = (isFem ? 0.116 : 0.124) * bk;
  const bootR = sculptSdfMesh(makeLoftCage([{ y: -0.195, rx: 0.096*bk*bSc, rz: 0.116*bSc, zOff: 0.022, sq: 2.9, crease: 2.2 }, { y: -0.128, rx: 0.100*bk*bSc, rz: 0.120*bSc, zOff: 0.024, sq: 2.8 }, { y: -0.064, rx: 0.086*bk*bSc, rz: 0.090*bSc, zOff: 0.005, sq: 2.6 }, { y: 0.018, rx: 0.084*bk*bSc, rz: 0.086*bSc, zOff: 0, sq: 2.5 }], 8), 1, { colTop: isUnarmored ? r.skin : t.boot, colBot: isUnarmored ? r.skinDk : '#18131c', rough: 0.98, metal: 0.0, crease: isUnarmored ? 0.42 : 0.62, outline: 0.014 });
  const mArmBase = makeInkMat({ color: armTop, rough: 0.98, metal: 0.0, crease: 0.62 });
  const mArmDk   = makeInkMat({ color: armBot, rough: 0.98, metal: 0.0, crease: 0.62 });
  const cuffGeo = new THREE.TorusGeometry(0.084*bk*bSc, 0.014, 7, 14);
  const greaveGeo = new THREE.BoxGeometry(0.112*bk*bSc, 0.088, 0.030);
  const kneeGeo = new THREE.OctahedronGeometry(0.036*bk*bSc, 0);
  const wrapGeo = new THREE.TorusGeometry(0.086*bk*bSc, 0.012, 6, 12);
  const decorateArmoredLeg = (legGrp) => {
    addG(legGrp, cuffGeo, mTrim, 0, -0.046, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.009);
    if (curStyle === 'melee') {
      addG(legGrp, greaveGeo, mArmBase, 0, -0.084, 0.094, 0.08, 0, 0, 1, 1, 1, 0.009);
      if (curTier >= 3) addG(legGrp, kneeGeo, mTrim, 0, -0.040, 0.104, 0, 0, 0, 1.05, 1.0, 0.68, 0.007);
    } else if (curStyle === 'ranged') {
      addG(legGrp, wrapGeo, mLeath, 0, -0.102, 0.006, Math.PI * 0.5, 0, 0, 1.04, 1.12, 1, 0.007);
    } else if (curTier >= 4) {
      addG(legGrp, kneeGeo, mGem, 0, -0.046, 0.096, 0, 0, 0, 0.65, 0.82, 0.55, 0.006);
    }
  };
  hero.legR = new THREE.Group(); hero.legR.position.set(-legSep, 0.195, 0); hero.legR.scale.set(1.0, 1.0, 1.0); hero.legR.add(bootR);
  if (!isUnarmored) decorateArmoredLeg(hero.legR);
  hero.legL = new THREE.Group(); hero.legL.position.set(legSep, 0.195, 0); hero.legL.scale.set(1.0, 1.0, 1.0); const bootLG = mirrorGeoX(bootR.geometry), bootL = new THREE.Mesh(bootLG, bootR.material); bootL.castShadow = bootL.receiveShadow = true;
  if (curLook === 'ink') bootL.add(makeSmoothOutlineMesh(bootLG, 0.014)); hero.legL.add(bootL);
  if (!isUnarmored) decorateArmoredLeg(hero.legL);
  hero.pelvis.add(hero.legR, hero.legL);
  hero.torso = new THREE.Group(); hero.torso.position.set(0, 0.180, 0); hero.torso.scale.set(1.0, 1.0, 1.0); hero.pelvis.add(hero.torso);
  const torsoRings = isFem ? [{ y: -0.010, rx: 0.236*bk, rz: 0.184, sq: 3.25, crease: 1.8 }, { y: 0.120, rx: 0.222*bk, rz: 0.176, sq: 3.15 }, { y: 0.258, rx: 0.210*bk, rz: 0.168, sq: 3.05 }, { y: 0.332, rx: 0.146*bk, rz: 0.130, sq: 2.50, crease: 1.1 }, { y: 0.362, rx: 0.108*bk, rz: 0.104, sq: 2.20 }] : [{ y: 0.00, rx: 0.246*bk, rz: 0.190, sq: 3.30, crease: 1.8 }, { y: 0.125, rx: 0.236*bk, rz: 0.184, sq: 3.20 }, { y: 0.264, rx: 0.226*bk, rz: 0.176, sq: 3.10 }, { y: 0.336, rx: 0.154*bk, rz: 0.136, sq: 2.55, crease: 1.1 }, { y: 0.366, rx: 0.114*bk, rz: 0.108, sq: 2.25 }];
  const torsoTopC = isUnarmored ? r.skin : (curStyle === 'magic' ? armTop : rOut[0]);
  const torsoBotC = isUnarmored ? r.skinDk : (curStyle === 'magic' ? armBot : rOut[1]);
  hero.torso.add(sculptSdfMesh(makeLoftCage(torsoRings, 8), 2, { colTop: torsoTopC, colBot: torsoBotC, rough: 0.98, metal: 0.0, crease: isUnarmored ? 0.44 : 0.60, outline: 0.014 }));
  if (isUnarmored) {
    // Shared Borderlands-inked base underwear: male loincloth, female chest wrap + thong
    const mCloth = makeInkMat({ color: 0x9c8770, rough: 0.99, metal: 0.0, crease: 0.62 });
    const mClothDk = makeInkMat({ color: 0x4a392c, rough: 0.99, metal: 0.0, crease: 0.62 });
    if (isFem) {
      // Female chest wrap (fitted 360 wrap + cross-fold + back knot)
      addG(hero.torso, new THREE.CylinderGeometry(0.220*bk, 0.228*bk, 0.112, 12, 1, true), mCloth, 0, 0.206, 0, 0, 0, 0, 1.03, 1.0, 0.85, 0.010);
      addG(hero.torso, new THREE.TorusGeometry(0.214*bk, 0.012, 6, 16), mClothDk, 0, 0.258, 0, Math.PI * 0.5, 0, 0, 1.04, 0.84, 1, 0.006);
      addG(hero.torso, new THREE.TorusGeometry(0.222*bk, 0.012, 6, 16), mClothDk, 0, 0.152, 0, Math.PI * 0.5, 0, 0, 1.04, 0.84, 1, 0.006);
      addG(hero.torso, new THREE.BoxGeometry(0.26*bk, 0.036, 0.024), mCloth, 0, 0.208, 0.172, 0, 0, 0.16, 1, 1, 1, 0.007);
      addG(hero.torso, new THREE.SphereGeometry(0.030, 7, 6), mClothDk, 0, 0.206, -0.184, 0, 0, 0, 1.2, 0.9, 0.8, 0.006);
      // Female thong (fitted hip cord + V-front cloth panel + narrow back strap)
      addG(hero.torso, new THREE.TorusGeometry(0.232*bk, 0.015, 7, 16), mClothDk, 0, 0.044, 0, Math.PI * 0.5, 0, 0, 1.04, 0.83, 1, 0.008);
      const vFront = sculptSdfMesh(makePlateCage(0.148*bk, 0.052*bk, 0.118, 0.22*bk, 0.014, 0.014, 0.022, '#9c8770', '#5e4d3c'), 1, { rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.010 });
      vFront.position.set(0, -0.006, 0.176); vFront.rotation.x = -0.14; hero.torso.add(vFront);
      addG(hero.torso, new THREE.BoxGeometry(0.040*bk, 0.118, 0.022), mCloth, 0, -0.006, -0.176, 0.12, 0, 0, 1, 1, 1, 0.008);
      addG(hero.torso, new THREE.BoxGeometry(0.044*bk, 0.024, 0.22), mClothDk, 0, -0.052, 0, 0, 0, 0, 1, 1, 1, 0.006);
    } else {
      // Male loincloth (waist cord + draped front & back flaps + stitched hem)
      addG(hero.torso, new THREE.TorusGeometry(0.242*bk, 0.020, 7, 16), mClothDk, 0, 0.048, 0, Math.PI * 0.5, 0, 0, 1.04, 0.83, 1, 0.009);
      addG(hero.torso, new THREE.BoxGeometry(0.068*bk, 0.044, 0.032), mClothDk, 0, 0.048, 0.188, 0, 0, 0, 1, 1, 1, 0.007);
      const lFront = sculptSdfMesh(makePlateCage(0.156*bk, 0.118*bk, 0.176, 0.24*bk, 0.016, 0.016, 0.028, '#9c8770', '#5e4d3c'), 1, { rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.011 });
      lFront.position.set(0, -0.024, 0.180); lFront.rotation.x = -0.10; hero.torso.add(lFront);
      const lBack = new THREE.Mesh(lFront.geometry, lFront.material); lBack.position.set(0, -0.024, -0.176); lBack.rotation.set(-0.08, Math.PI, 0);
      if (curLook === 'ink') lBack.add(makeSmoothOutlineMesh(lFront.geometry, 0.011)); hero.torso.add(lBack);
      addG(hero.torso, new THREE.BoxGeometry(0.112*bk, 0.020, 0.020), mClothDk, 0, -0.104, 0.194, -0.10, 0, 0, 1, 1, 1, 0.006);
      addG(hero.torso, new THREE.BoxGeometry(0.112*bk, 0.020, 0.020), mClothDk, 0, -0.104, -0.188, 0.08, 0, 0, 1, 1, 1, 0.006);
    }
  } else if (curStyle === 'magic') {
    // Layered Borderlands arcane robe stole, rune sash, flared hem & sculpted collar (zero cape)
    addG(hero.torso, new THREE.BoxGeometry(0.122*bk, 0.245, 0.032), mTrim, 0, 0.176, 0.174, -0.05, 0, 0, 1, 1, 1, 0.010);
    addG(hero.torso, new THREE.BoxGeometry(0.078*bk, 0.225, 0.038), mArmDk, 0, 0.176, 0.180, -0.05, 0, 0, 1, 1, 1, 0.006);
    addG(hero.torso, new THREE.BoxGeometry(0.112*bk, 0.235, 0.028), mArmDk, 0, 0.176, -0.170, 0.04, 0, 0, 1, 1, 1, 0.009);
    addG(hero.torso, new THREE.CylinderGeometry(0.214*bk, 0.258*bk, 0.165, 10, 1, true), mArmBase, 0, -0.036, 0, 0, 0, 0, 1.02, 1, 0.86, 0.011);
    addG(hero.torso, new THREE.TorusGeometry(0.248*bk, 0.013, 6, 16), mTrim, 0, -0.114, 0, Math.PI * 0.5, 0, 0, 1.03, 0.86, 1, 0.007);
    addG(hero.torso, new THREE.TorusGeometry((isFem ? 0.224 : 0.234)*bk, 0.021, 7, 16), mTrim, 0, 0.068, 0, Math.PI * 0.5, 0, 0, 1.04, 0.85, 1, 0.009);
    const mSash = sculptSdfMesh(makePlateCage(0.112*bk, 0.088*bk, 0.148, 0.22*bk, 0.014, 0.014, 0.022, armBot, '#140f1c'), 1, { rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.010 });
    mSash.position.set(0, -0.022, 0.186); mSash.rotation.x = -0.14; hero.torso.add(mSash);
    if (curTier >= 2) addG(hero.torso, new THREE.TorusGeometry(0.172*bk, 0.020, 7, 14), mTrim, 0, 0.292, 0.008, Math.PI * 0.52, 0, 0, 1.06, 0.90, 1, 0.008);
    if (curTier >= 3) addG(hero.torso, new THREE.CylinderGeometry(0.184*bk, 0.150*bk, 0.118, 10, 1, true, Math.PI * 0.24, Math.PI * 1.52), mArmDk, 0, 0.296, -0.018, 0, Math.PI, 0, 1.05, 1, 0.92, 0.010);
    if (curTier >= 5) [-0.048, 0.048].forEach((rx) => addG(hero.torso, new THREE.OctahedronGeometry(0.015, 0), mGem, rx * bk, 0.118, 0.194, 0, 0, 0, 0.8, 1.35, 0.6, 0.005));
    if (curTier >= 7) addG(hero.torso, new THREE.TorusGeometry(0.22*bk, 0.015, 7, 18), mGem, 0, 0.280, -0.186, 0.15, 0, 0, 1, 1, 1, 0.007);
  } else if (curStyle === 'ranged') {
    // Fitted Borderlands inked leather/dragonhide cuirass, bandolier, belt pouches & hip faulds
    const jerkM = sculptSdfMesh(makePlateCage((isFem?0.200:0.214)*bk, (isFem?0.192:0.206)*bk, 0.192, 0.20*bk, 0.022, 0.016, 0.024, '#ffffff', '#c8c2ba'), 1, { map: plateTex, rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.012 });
    jerkM.position.set(0, 0.184, 0.158); jerkM.rotation.x = -0.06; hero.torso.add(jerkM);
    const jBack = new THREE.Mesh(jerkM.geometry, jerkM.material); jBack.position.set(0, 0.184, -0.152); jBack.rotation.set(-0.04, Math.PI, 0);
    if (curLook === 'ink') jBack.add(makeSmoothOutlineMesh(jerkM.geometry, 0.011)); hero.torso.add(jBack);
    addG(hero.torso, new THREE.TorusGeometry((isFem ? 0.224 : 0.234)*bk, 0.020, 7, 16), mLeath, 0, 0.068, 0, Math.PI * 0.5, 0, 0, 1.04, 0.85, 1, 0.009);
    addClump(hero.torso, [[-0.145*bk,0.278,0.125],[0,0.182,0.196],[0.145*bk,0.078,0.145]], [0.024,0.026,0.024], [0.012,0.014,0.012], [0,0.18,0], '#2e1d14', '#5c3c28', '#2e1d14', { rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.009 }, { segs: 4 });
    [-0.072, 0, 0.072].forEach((sx, idx) => addG(hero.torso, new THREE.SphereGeometry(0.014, 6, 6), mTrim, sx * bk, 0.228 - idx * 0.048, 0.196 + (idx === 1 ? 0.008 : -0.012), 0, 0, 0, 1, 1, 0.65, 0.005));
    [-1, 1].forEach((s) => {
      addG(hero.torso, new THREE.BoxGeometry(0.068, 0.074, 0.050), mLeath, s * 0.196 * bk, 0.054, 0.104, 0, s * 0.52, 0, 1, 1, 1, 0.008);
      addG(hero.torso, new THREE.BoxGeometry(0.032, 0.016, 0.014), mTrim, s * 0.204 * bk, 0.072, 0.124, 0, s * 0.52, 0, 1, 1, 1, 0.004);
    });
    if (curTier >= 3) [-1, 1].forEach((s) => addG(hero.torso, new THREE.BoxGeometry(0.092*bk, 0.106, 0.026), mArmBase, s * 0.206 * bk, -0.002, 0.086, -0.10, s * 0.68, -s * 0.16, 1, 1, 1, 0.009));
    if (curTier >= 5) addG(hero.torso, new THREE.TorusGeometry(0.162*bk, 0.022, 7, 14), mArmDk, 0, 0.292, 0.010, Math.PI * 0.52, 0, 0, 1.06, 0.92, 1, 0.009);
  } else {
    // Sculpted Borderlands plate cuirass, gorget, layered side/front tassets & chevron crest
    const chestM = sculptSdfMesh(makePlateCage((isFem?0.208:0.222)*bk, (isFem?0.198:0.212)*bk, 0.198, 0.20*bk, 0.026, 0.018, 0.026, '#ffffff', '#c8c2ba'), 1, { map: plateTex, rough: 0.98, metal: 0.0, crease: 0.64, outline: 0.012 });
    chestM.position.set(0, 0.186, 0.160); chestM.rotation.x = -0.06; hero.torso.add(chestM);
    const backM = new THREE.Mesh(chestM.geometry, chestM.material); backM.position.set(0, 0.186, -0.154); backM.rotation.set(-0.04, Math.PI, 0);
    if (curLook === 'ink') backM.add(makeSmoothOutlineMesh(chestM.geometry, 0.012)); hero.torso.add(backM);
    addG(hero.torso, new THREE.TorusGeometry((isFem ? 0.226 : 0.236)*bk, 0.021, 7, 16), mArmDk, 0, 0.068, 0, Math.PI * 0.5, 0, 0, 1.04, 0.85, 1, 0.009);
    if (curTier >= 2) addG(hero.torso, new THREE.TorusGeometry(0.156*bk, 0.023, 7, 14), mTrim, 0, 0.290, 0.012, Math.PI * 0.52, 0, 0, 1.08, 0.92, 1, 0.009);
    if (curTier >= 3) [-1, 1].forEach((s) => {
      addG(hero.torso, new THREE.BoxGeometry(0.104*bk, 0.108, 0.028), mArmBase, s * 0.214 * bk, 0.002, 0.064, 0, s * 0.84, -s * 0.20, 1, 1, 1, 0.009);
      addG(hero.torso, new THREE.BoxGeometry(0.106*bk, 0.022, 0.032), mTrim, s * 0.222 * bk, -0.042, 0.064, 0, s * 0.84, -s * 0.20, 1, 1, 1, 0.006);
    });
    if (curTier >= 5) addG(hero.torso, new THREE.ConeGeometry(0.056*bk, 0.112, 4), mTrim, 0, 0.198, 0.198, Math.PI, 0, 0, 1.15, 1, 0.42, 0.008);
    const fTas = sculptSdfMesh(makePlateCage((isFem?0.122:0.142)*bk, (isFem?0.088:0.104)*bk, 0.112, 0.20*bk, 0.016, 0.014, 0.022, '#ffffff', '#c8c2ba'), 1, { map: plateTex, rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.010 });
    fTas.position.set(0, -0.004, 0.184); fTas.rotation.x = -0.18; hero.torso.add(fTas);
  }
  if (!isUnarmored) {
    addG(hero.torso, new THREE.TorusGeometry(0.030, 0.009, 7, 14), mTrim, 0, 0.184, 0.198, 0, 0, 0, 1, 1, 1, 0.008);
    addG(hero.torso, new THREE.OctahedronGeometry(0.020, 0), curTier >= 4 ? mGem : mTrim, 0, 0.184, 0.204, 0, 0, 0, 1, 1, 1, 0.006);
    addG(hero.torso, new THREE.BoxGeometry(0.082, 0.058, 0.030), mTrim, 0, 0.068, 0.196, 0, 0, 0, 1, 1, 1, 0.008);
  }
  if (r.fur && !isUnarmored) {
    const puff = sculptSdfMesh(makeLoftCage([{ y:-0.028, rx:0.040*bk, rz:0.036, sq:2.1 }, { y:0.004, rx:0.052*bk, rz:0.046, sq:2.2 }, { y:0.030, rx:0.038*bk, rz:0.034, sq:2.1 }], 8), 1, { colTop: r.furTop, colBot: r.furBot, rough: 0.98, metal: 0.0, crease: 0.58, outline: 0.011 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8, pm = i === 0 ? puff : new THREE.Mesh(puff.geometry, puff.material); pm.position.set(Math.sin(a)*0.158*bk, 0.304, Math.cos(a)*0.138); pm.rotation.set(Math.cos(a)*0.26, a, -Math.sin(a)*0.18); if (i > 0 && curLook === 'ink') pm.add(makeSmoothOutlineMesh(puff.geometry, 0.011)); hero.torso.add(pm); }
  } if (r.snout) {
    hero.tail = new THREE.Group(); hero.tail.position.set(0, 0.04, -0.13);
    hero.tail.add(sculptSdfMesh(makeLoftCage([{ y: 0.00, rx: 0.064, rz: 0.064, zOff: -0.01, sq: 2.1 }, { y: -0.03, rx: 0.048, rz: 0.048, zOff: -0.12, sq: 2.0 }, { y: -0.02, rx: 0.032, rz: 0.032, zOff: -0.22, sq: 2.0 }, { y: 0.01, rx: 0.014, rz: 0.014, zOff: -0.29, sq: 2.0 }], 8), 2, { colTop: r.skin, colBot: r.skinDk, rough: 0.98, metal: 0.0, crease: 0.58, outline: 0.012 }));
    [[-0.06,0.03,0.024],[-0.15,0.015,0.020],[-0.23,0.02,0.014]].forEach(([fz, fy, fw]) => addClump(hero.tail, [[0,fy-0.02,fz+0.02],[0,fy+0.032,fz-0.022],[0,fy+0.050,fz-0.072]], [fw,fw*0.75,0.005], [fw*0.85,fw*0.6,0.004], [0,1,0,true], r.hairRoot, r.hairMid, r.hairTop, { rough: 0.98, metal: 0.0, crease: 0.60, outline: 0.010 }, { segs: 4 }));
    hero.torso.add(hero.tail);
  }

  hero.head = new THREE.Group(); hero.head.position.set(0, 0.345, 0.014); const headSc = (r.scale > 1.08 || r.bulk > 1.08) ? 0.96 : 1.00; hero.head.scale.setScalar(headSc); hero.head.rotation.x = -0.18; hero.torso.add(hero.head); const wH = (r.bulk > 1.06 ? 1.03 : (r.bulk < 0.97 ? 0.98 : 1.00)) * (isFem ? 0.98 : 1.0);
  const { mapTex, emitTex } = (window.RS25D_FACE && window.RS25D_FACE.makeChibiFaceTextures) ? window.RS25D_FACE.makeChibiFaceTextures(r, isFem, hasBeard) : makeChibiFaceTextures(r, isFem, hasBeard);
  hero.head.add(sculptSdfMesh(makeLoftCage([{ y: 0.00, rx: 0.172*wH, rz: 0.162, zOff: 0.010, sq: 3.1 }, { y: 0.075, rx: 0.304*wH, rz: 0.282, zOff: 0.018, sq: 3.55, flatFront: 0.20, snout: r.snout ? 0.082 : 0 }, { y: 0.255, rx: 0.308*wH, rz: 0.286, zOff: 0.010, sq: 3.50, flatFront: 0.20, snout: r.snout ? 0.024 : 0 }, { y: 0.425, rx: 0.290*wH, rz: 0.274, zOff: -0.004, sq: 3.30 }, { y: 0.515, rx: 0.222*wH, rz: 0.212, zOff: -0.008, sq: 2.85 }, { y: 0.550, rx: 0.114*wH, rz: 0.110, zOff: -0.008, sq: 2.40 }], 8), 2, { map: mapTex, emissiveMap: emitTex, emissiveIntensity: 0.38, rough: 0.98, metal: 0.0, uvMode: 'head', forceInk: true, noHatch: true, crease: 0.22, outline: 0.012, wrap: 0.14 }));
  if (r.ears === 'round') {
    const earM = sculptSdfMesh(makeLoftCage([{ y:-0.048, rx:0.036, rz:0.040, sq:2.1 }, { y:0, rx:0.052, rz:0.056, sq:2.1 }, { y:0.048, rx:0.036, rz:0.040, sq:2.1 }], 8), 2, { colTop: r.skin, colBot: r.skinDk, rough: 0.94, metal: 0.0, outline: 0.011 });
    earM.position.set(-0.304*wH, 0.21, -0.01); hero.head.add(earM);
    const earR = new THREE.Mesh(earM.geometry, earM.material); earR.position.set(0.304*wH, 0.21, -0.01); if (curLook === 'ink') earR.add(makeSmoothOutlineMesh(earM.geometry, 0.011)); hero.head.add(earR);
  } else if (r.ears === 'elf' || r.ears === 'orc') {
    const eLen = r.ears === 'elf' ? 0.34 : 0.18;
    const earL = sculptSdfMesh(makeLoftCage([{ y:0, rx:0.054, rz:0.044, sq:2.1 }, { y:eLen*0.55, rx:0.038, rz:0.028, sq:2.1 }, { y:eLen, rx:0.011, rz:0.010, sq:2.0 }], 8), 2, { colTop: r.skin, colBot: r.skinDk, rough: 0.94, metal: 0.0, outline: 0.011 });
    earL.position.set(0.288*wH, 0.21, -0.01); earL.rotation.set(-0.20, 0, -1.24); hero.head.add(earL);
    const earR = new THREE.Mesh(earL.geometry, earL.material); earR.position.set(-0.288*wH, 0.21, -0.01); earR.rotation.set(-0.20, 0, 1.24); if (curLook === 'ink') earR.add(makeSmoothOutlineMesh(earL.geometry, 0.011)); hero.head.add(earR);
  }
  if (curRace === 'orc') addSymClump(hero.head, [[0.068,0.118,0.272],[0.088,0.155,0.324],[0.076,0.215,0.328]], [0.026,0.020,0.005], [0.022,0.018,0.005], [0,0,1,true], '#cfc3a7', '#f0e8d5', '#fffdf7', { rough: 0.94, metal: 0.0, outline: 0.008 }, { segs:4 });

  const sleeveProto = sculptSdfMesh(makeLoftCage([{ y:0.032, rx:0.058*bk, rz:0.058*bk, sq:2.7 }, { y:0.000, rx:0.068*bk, rz:0.066*bk, sq:2.8 }, { y:-0.082, rx:0.064*bk, rz:0.062*bk, sq:2.7 }, { y:-0.118, rx:0.068*bk, rz:0.066*bk, sq:2.8, crease:1.4 }, { y:-0.134, rx:0.056*bk, rz:0.056*bk, sq:2.5 }], 8), 1, { colTop: isUnarmored ? r.skin : armTop, colBot: isUnarmored ? r.skinDk : armBot, rough: 0.98, metal: 0.0, crease: isUnarmored ? 0.42 : 0.62, outline: 0.014 });
  const mittenProto = sculptSdfMesh(makeLoftCage([{ y:-0.056, rx:0.056*bk, rz:0.058*bk, sq:2.6 }, { y:0.000, rx:0.076*bk, rz:0.076*bk, sq:2.7 }, { y:0.052, rx:0.056*bk, rz:0.056*bk, sq:2.6 }], 8), 1, { colTop: r.skin, colBot: r.skinDk, rough: 0.98, metal: 0.0, crease: 0.42, outline: 0.014 });
  const thumbGeo = new THREE.SphereGeometry(0.026*bk, 10, 8), bracerTrimGeo = new THREE.TorusGeometry(0.066*bk, 0.012, 6, 12);
  const vambraceGeo = new THREE.CylinderGeometry(0.070*bk, 0.068*bk, 0.062, 8);
  const pauldronDomeGeo = new THREE.SphereGeometry(0.088*bk, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const pauldronRimGeo = new THREE.TorusGeometry(0.084*bk, 0.013, 6, 12);
  const makeArm = (sx) => {
    const g = new THREE.Group(); g.position.set(sx * 0.252 * bk, 0.264, 0.014); const sl = sx < 0 ? sleeveProto : new THREE.Mesh(sleeveProto.geometry, sleeveProto.material); sl.castShadow = sl.receiveShadow = true;
    if (sx > 0 && curLook === 'ink') sl.add(makeSmoothOutlineMesh(sleeveProto.geometry, 0.014)); g.add(sl);
    if (!isUnarmored) {
      addG(g, vambraceGeo, curStyle === 'ranged' ? mLeath : mArmDk, 0, -0.088, 0, 0, 0, 0, 1, 1, 1, 0.008);
      addG(g, bracerTrimGeo, mTrim, 0, -0.116, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.009);
      if (curStyle === 'melee') {
        addG(g, pauldronDomeGeo, mArmBase, sx * 0.014 * bk, 0.006, 0, 0, 0, -sx * 0.34, 1.06, 1.0, 1.04, 0.011);
        addG(g, pauldronRimGeo, mTrim, sx * 0.016 * bk, 0.000, 0, Math.PI * 0.5, sx * 0.34, 0, 1.06, 1.04, 1, 0.008);
        if (curTier >= 4) addG(g, new THREE.BoxGeometry(0.096*bk, 0.024, 0.098*bk), mTrim, sx * 0.036 * bk, 0.048, 0, 0, 0, -sx * 0.42, 1, 1, 1, 0.008);
        if (curTier >= 6) addG(g, new THREE.ConeGeometry(0.022*bk, 0.076, 4), mTrim, sx * 0.068 * bk, 0.076, 0, 0, 0, -sx * 0.58, 1, 1, 1, 0.007);
      } else if (curStyle === 'ranged') {
        if (sx > 0) {
          addG(g, pauldronDomeGeo, mArmBase, 0.012 * bk, 0.008, 0, 0, 0, -0.32, 0.96, 0.92, 0.98, 0.010);
          addG(g, pauldronRimGeo, mTrim, 0.014 * bk, 0.002, 0, Math.PI * 0.5, 0.32, 0, 0.96, 0.96, 1, 0.007);
        } else {
          addG(g, pauldronDomeGeo, mLeath, -0.008 * bk, 0.008, 0, 0, 0, 0.26, 0.84, 0.80, 0.86, 0.009);
        }
      } else {
        addG(g, pauldronDomeGeo, mArmDk, sx * 0.010 * bk, 0.008, 0, 0, 0, -sx * 0.28, 0.92, 0.85, 0.94, 0.010);
        addG(g, pauldronRimGeo, mTrim, sx * 0.012 * bk, 0.004, 0, Math.PI * 0.5, sx * 0.28, 0, 0.94, 0.94, 1, 0.008);
        if (curTier >= 5) addG(g, new THREE.OctahedronGeometry(0.022, 0), mGem, sx * 0.036 * bk, 0.088, 0, 0, 0, 0, 0.85, 1.25, 0.85, 0.006);
      }
    }
    const mt = sx < 0 ? mittenProto : new THREE.Mesh(mittenProto.geometry, mittenProto.material); mt.position.set(0, -0.168, 0.014);
    if (sx > 0 && curLook === 'ink') mt.add(makeSmoothOutlineMesh(mittenProto.geometry, 0.014)); g.add(mt);
    if (!isUnarmored && curStyle === 'melee' && curTier >= 4) addG(g, new THREE.BoxGeometry(0.072*bk, 0.026, 0.032), mTrim, 0, -0.156, 0.064, 0, 0, 0, 1, 1, 1, 0.006);
    const th = new THREE.Mesh(thumbGeo, mittenProto.material); th.position.set(-sx * 0.046 * bk, -0.156, 0.040); g.add(th); const sock = new THREE.Group(); sock.position.set(0, -0.172, 0.058); g.add(sock); hero.torso.add(g); return { g, sock };
  }; const rA = makeArm(-1), lA = makeArm(1); hero.armR = rA.g; hero.wepSock = rA.sock; hero.armL = lA.g; hero.shdSock = lA.sock;

  const TIER_BLADE_HEX = [0xc48a58, 0x9aa4b0, 0xc8d2de, 0x627db5, 0x52886a, 0x52a2b8, 0xb83842];
  const TIER_WTRIM_HEX = [0x825632, 0x5e6670, 0x8e99a6, 0x9bb2de, 0x94c2a6, 0xb0dfea, 0xe4be62];
  const TIER_BOW_HEX   = [0x996d44, 0x7c5434, 0x5a764c, 0x965038, 0x5c362c, 0x3f8ca0, 0xc69e54];
  const TIER_ORB_HEX   = [0xd8e8f2, 0x58b8e6, 0x7eb864, 0xe0823c, 0xb288e0, 0xc94248, 0x52c8b8];
  const tIdx = wepTier - 1, oIdx = offTier - 1;
  const mWepBlade = makeInkMat({ color: TIER_BLADE_HEX[tIdx], rough: 0.98, metal: 0.0, crease: 0.64 });
  const mWepTrim  = makeInkMat({ color: TIER_WTRIM_HEX[tIdx], rough: 0.98, metal: 0.0, crease: 0.62 });
  const mBowWood  = makeInkMat({ color: TIER_BOW_HEX[tIdx], rough: 0.98, metal: 0.0, crease: 0.62 });
  const mWepOrb   = makeInkMat({ color: TIER_ORB_HEX[tIdx], emit: TIER_ORB_HEX[tIdx], emitI: 1.25, rough: 0.94, metal: 0.0, crease: 0.58 });
  const mOffBlade = offTier === wepTier ? mWepBlade : makeInkMat({ color: TIER_BLADE_HEX[oIdx], rough: 0.98, metal: 0.0, crease: 0.64 });
  const mOffTrim  = offTier === wepTier ? mWepTrim  : makeInkMat({ color: TIER_WTRIM_HEX[oIdx], rough: 0.98, metal: 0.0, crease: 0.62 });
  const mOffOrb   = offTier === wepTier ? mWepOrb   : makeInkMat({ color: TIER_ORB_HEX[oIdx], emit: TIER_ORB_HEX[oIdx], emitI: 1.25, rough: 0.94, metal: 0.0, crease: 0.58 });

  const cWep = new THREE.Group(), oWep = new THREE.Group(); cWep.scale.setScalar(1.16); oWep.scale.setScalar(1.12); hero.combatWepGrp = cWep; hero.offWepGrp = oWep; hero.wepSock.add(cWep); hero.shdSock.add(oWep);
  const addBlade = (grp, wB, lenB, rotArr, bt = wepTier) => {
    const bMat = bt === wepTier ? mWepBlade : mOffBlade, tMat = bt === wepTier ? mWepTrim : mOffTrim, oMat = bt === wepTier ? mWepOrb : mOffOrb;
    const sw = new THREE.Group(); sw.rotation.order = 'ZXY'; sw.rotation.set(rotArr[0], rotArr[1], rotArr[2]);
    const gripL = lenB > 0.50 ? 0.13 : 0.10, pomY = lenB > 0.50 ? -0.095 : -0.075;
    addG(sw, new THREE.CylinderGeometry(0.012, 0.014, gripL, 8), mLeath, 0, -0.018, 0, 0, 0, 0, 1, 1, 1, 0.006);
    [-0.036, 0.006].forEach((gy) => addG(sw, new THREE.TorusGeometry(0.0145, 0.0038, 6, 10), tMat, 0, gy, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.003));
    if (bt === 1) addG(sw, new THREE.SphereGeometry(0.019, 8, 7), tMat, 0, pomY, 0, 0, 0, 0, 1, 0.9, 1, 0.006);
    else if (bt === 7) addG(sw, new THREE.ConeGeometry(0.022, 0.048, 5), tMat, 0, pomY - 0.008, 0, Math.PI, 0, 0, 1, 1, 1, 0.006);
    else addG(sw, new THREE.OctahedronGeometry(0.021, 0), tMat, 0, pomY, 0, 0, 0, 0, 1, 1, 1, 0.006);
    const guardW = wB * (bt >= 6 ? 3.1 : 2.8);
    addG(sw, new THREE.BoxGeometry(guardW, bt >= 5 ? 0.024 : 0.020, 0.024), tMat, 0, 0.048, 0, 0, 0, 0, 1, 1, 1, 0.007);
    [-1, 1].forEach((s) => addG(sw, new THREE.SphereGeometry(0.013, 7, 6), tMat, s * guardW * 0.52, 0.048, 0, 0, 0, 0, 1.15, 0.85, 0.9, 0.004));
    addG(sw, new THREE.BoxGeometry(wB * 1.45, 0.026, 0.022), mDark, 0, 0.068, 0, 0, 0, 0, 1, 1, 1, 0.004);
    if (bt === 3 || bt === 4) [-1, 1].forEach((s) => addG(sw, new THREE.BoxGeometry(wB * 0.90, 0.018, 0.018), tMat, s * wB * 1.45, 0.066, 0, 0, 0, s * 0.48, 1, 1, 1, 0.005));
    else if (bt === 5) [-1, 1].forEach((s) => addG(sw, new THREE.ConeGeometry(0.016, 0.056, 4), tMat, s * wB * 1.40, 0.064, 0, 0, 0, -s * 0.72, 1, 1, 1, 0.005));
    else if (bt >= 6) {
      [-1, 1].forEach((s) => addG(sw, new THREE.ConeGeometry(0.018, 0.072, 5), tMat, s * wB * 1.50, 0.074, 0, 0, 0, -s * 0.48, 1, 1, 0.85, 0.006));
      addG(sw, new THREE.OctahedronGeometry(0.018, 0), bt === 7 ? oMat : mGem, 0, 0.052, 0.014, 0, 0, 0, 1, 1.15, 0.7, 0.005);
    }
    const blSh = new THREE.Shape();
    if (bt === 1) {
      blSh.moveTo(-wB * 0.78, 0); blSh.lineTo(wB * 0.78, 0); blSh.lineTo(wB * 0.98, lenB * 0.46); blSh.lineTo(wB * 0.76, lenB * 0.78); blSh.lineTo(0, lenB); blSh.lineTo(-wB * 0.76, lenB * 0.78); blSh.lineTo(-wB * 0.98, lenB * 0.46);
    } else if (bt === 5) {
      blSh.moveTo(-wB * 0.92, 0); blSh.lineTo(wB * 0.92, 0); blSh.lineTo(wB * 1.00, lenB * 0.56); blSh.lineTo(wB * 0.68, lenB * 0.64); blSh.lineTo(wB * 0.88, lenB * 0.80); blSh.lineTo(0, lenB); blSh.lineTo(-wB * 0.80, lenB * 0.76);
    } else if (bt === 7) {
      blSh.moveTo(-wB * 0.92, 0); blSh.lineTo(wB * 0.92, 0); blSh.lineTo(wB * 1.08, lenB * 0.26); blSh.lineTo(wB * 0.74, lenB * 0.48); blSh.lineTo(wB * 1.02, lenB * 0.70); blSh.lineTo(wB * 0.68, lenB * 0.85); blSh.lineTo(0, lenB * 1.02); blSh.lineTo(-wB * 0.68, lenB * 0.85); blSh.lineTo(-wB * 1.02, lenB * 0.70); blSh.lineTo(-wB * 0.74, lenB * 0.48); blSh.lineTo(-wB * 1.08, lenB * 0.26);
    } else {
      const tipW = bt === 2 ? 0.84 : (bt === 6 ? 0.78 : 0.68);
      blSh.moveTo(-wB, 0); blSh.lineTo(wB, 0); blSh.lineTo(wB * tipW, lenB * 0.78); blSh.lineTo(0, lenB); blSh.lineTo(-wB * tipW, lenB * 0.78);
    }
    blSh.closePath();
    addG(sw, new THREE.ExtrudeGeometry(blSh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.0045, bevelSegments: 2 }), bMat, 0, 0.058, -0.006, 0, 0, 0, 1, 1, 1, 0.010);
    addG(sw, new THREE.BoxGeometry(0.008, lenB * 0.56, 0.025), bt >= 6 ? oMat : (bt >= 4 ? tMat : mDark), 0, 0.058 + lenB * 0.35, 0, 0, 0, 0, 1, 1, 1, 0.003);
    grp.add(sw);
  };
  if (wepKind === 'greatsword') addBlade(cWep, 0.028, 0.38, [0.56, -1.32, 0.28]);
  else if (wepKind === 'dagger') { addBlade(cWep, 0.017, 0.18, [0.68, -1.36, 0.34]); addBlade(oWep, 0.017, 0.18, [0.58, -1.36, -0.32]); }
  else if (wepKind === 'axe') {
    const ax = new THREE.Group(); ax.rotation.order = 'ZXY'; ax.rotation.set(0.58, -1.34, 0.30);
    addG(ax, new THREE.CylinderGeometry(0.011, 0.014, 0.32, 8), mBowWood, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.008);
    addG(ax, new THREE.CylinderGeometry(0.0145, 0.0155, 0.085, 8), mLeath, 0, 0.02, 0, 0, 0, 0, 1, 1, 1, 0.006);
    addG(ax, new THREE.SphereGeometry(0.018, 7, 6), mWepTrim, 0, -0.052, 0, 0, 0, 0, 1, 0.85, 1, 0.007);
    addG(ax, new THREE.CylinderGeometry(0.018, 0.018, 0.066, 8), mWepTrim, 0, 0.22, 0, 0, 0, 0, 1, 1, 1, 0.007);
    const aSh = new THREE.Shape(); aSh.moveTo(0, 0.024); aSh.quadraticCurveTo(0.076, 0.052, 0.098, 0.076); aSh.quadraticCurveTo(0.106, -0.012, 0.086, -0.070); aSh.quadraticCurveTo(0.036, -0.026, 0, -0.020); aSh.closePath();
    const aGeo = new THREE.ExtrudeGeometry(aSh, { depth: 0.009, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
    addG(ax, aGeo, mWepBlade, 0.006, 0.22, -0.0045, 0, 0, 0, 1, 1, 1, 0.010);
    if (wepTier >= 6) addG(ax, aGeo, mWepBlade, -0.006, 0.22, 0.0045, 0, Math.PI, 0, 0.82, 0.82, 1, 0.009);
    else addG(ax, new THREE.ConeGeometry(0.014, 0.054, 5), mWepTrim, -0.032, 0.22, 0, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.008);
    if (wepTier >= 5) addG(ax, new THREE.OctahedronGeometry(0.015, 0), mWepOrb, 0, 0.28, 0, 0, 0, 0, 0.85, 1.22, 0.85, 0.006);
    cWep.add(ax);
  } else if (wepKind === 'hammer') {
    const hm = new THREE.Group(); hm.rotation.order = 'ZXY'; hm.rotation.set(0.58, -1.34, 0.30);
    addG(hm, new THREE.CylinderGeometry(0.011, 0.014, 0.32, 8), mBowWood, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.008);
    addG(hm, new THREE.CylinderGeometry(0.0145, 0.0155, 0.085, 8), mLeath, 0, 0.02, 0, 0, 0, 0, 1, 1, 1, 0.006);
    addG(hm, new THREE.CylinderGeometry(0.018, 0.016, 0.044, 8), mWepTrim, 0, 0.18, 0, 0, 0, 0, 1, 1, 1, 0.007);
    addG(hm, new THREE.BoxGeometry(0.102 + wepTier * 0.003, 0.064, 0.064), mWepBlade, 0, 0.23, 0, 0, 0, 0, 1, 1, 1, 0.010);
    [-0.064, 0.064].forEach((hx) => addG(hm, new THREE.CylinderGeometry(0.030, 0.036, 0.022, 8), mWepTrim, hx, 0.23, 0, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.008));
    if (wepTier >= 4) addG(hm, new THREE.ConeGeometry(0.017, 0.044, 4), mWepTrim, 0, 0.29, 0, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.007);
    addG(hm, new THREE.OctahedronGeometry(0.015, 0), wepTier >= 5 ? mWepOrb : mWepTrim, 0, 0.23, 0.040, 0, 0, 0, 1, 1, 1, 0.006); cWep.add(hm);
  } else if (wepKind === 'spear') {
    const sp = new THREE.Group(); sp.rotation.set(0.28, 0, 0.14);
    addG(sp, new THREE.CylinderGeometry(0.010, 0.012, 0.48, 8), mBowWood, 0, 0.16, 0, 0, 0, 0, 1, 1, 1, 0.008);
    addG(sp, new THREE.BoxGeometry(wepTier >= 4 ? 0.084 : 0.066, 0.015, 0.015), mWepTrim, 0, 0.36, 0, 0, 0, 0, 1, 1, 1, 0.007);
    addG(sp, new THREE.ConeGeometry(0.021, 0.125, 4), mWepBlade, 0, 0.43, 0, 0, Math.PI * 0.25, 0, 1, 1, 0.55, 0.009);
    if (wepTier >= 6) addG(sp, new THREE.BoxGeometry(0.058, 0.070, 0.010), mWepBlade, 0.028, 0.40, 0, 0, 0, -0.22, 1, 1, 1, 0.007);
    cWep.add(sp);
  } else if (wepKind === 'bow') {
    const bow = new THREE.Group(); bow.position.set(0.012, 0.016, 0.042); bow.rotation.set(Math.PI * 0.34, 0.08, 0.04);
    addG(bow, new THREE.CylinderGeometry(0.011, 0.011, 0.062, 8), mLeath, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0.006);
    const recurveZ = wepTier >= 3 ? -0.038 : -0.062;
    [-1, 1].forEach((dir) => {
      const crv = new THREE.CatmullRomCurve3([new THREE.Vector3(0, dir * 0.022, 0), new THREE.Vector3(0, dir * 0.084, wepTier >= 4 ? 0.026 : 0.013), new THREE.Vector3(0, dir * 0.148, -0.022), new THREE.Vector3(0, dir * 0.188, -0.062), new THREE.Vector3(0, dir * 0.208, recurveZ)]);
      addG(bow, new THREE.TubeGeometry(crv, 14, 0.009 + wepTier * 0.0004, 7, false), mBowWood, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0.008);
      addG(bow, new THREE.ConeGeometry(0.010, 0.032, 6), mWepTrim, 0, dir * 0.208, recurveZ, dir > 0 ? 0.55 : Math.PI - 0.55, 0, 0, 1, 1, 1, 0.006);
      if (wepTier >= 5) addG(bow, new THREE.TorusGeometry(0.011, 0.004, 6, 10), mWepTrim, 0, dir * 0.096, 0.020, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.005);
    });
    addG(bow, new THREE.CylinderGeometry(0.0035, 0.0035, 0.40, 5), wepTier >= 6 ? mWepOrb : makeInkMat({ color: 0xf4ecd8, rough: 0.96, metal: 0 }), 0, 0, -0.048, 0, 0, 0, 1, 1, 1, 0.003);
    const nArr = new THREE.Group(); nArr.position.set(0.010, 0.008, 0.014); nArr.rotation.set(Math.PI * 0.5, 0, 0);
    addG(nArr, new THREE.CylinderGeometry(0.005, 0.005, 0.22, 6), mBowWood, 0, 0.044, 0, 0, 0, 0, 1, 1, 1, 0.005);
    addG(nArr, new THREE.ConeGeometry(0.011, 0.040, 4), wepTier >= 6 ? mWepOrb : mWepBlade, 0, 0.168, 0, 0, 0, 0, 1, 1, 0.7, 0.006);
    addG(nArr, new THREE.BoxGeometry(0.022, 0.036, 0.006), mWepTrim, 0, -0.052, 0, 0, 0, 0, 1, 1, 1, 0.005);
    bow.add(nArr); oWep.add(bow);
    addG(hero.torso, new THREE.CylinderGeometry(0.038, 0.028, 0.18, 8), mLeath, -0.088*bk, 0.20, -0.205, 0, 0, -0.30, 1, 1, 1, 0.009);
    [-0.010, 0.010].forEach((fx) => addG(hero.torso, new THREE.BoxGeometry(0.020, 0.040, 0.007), mWepTrim, -0.118*bk + fx, 0.29, -0.205, 0, 0.4, -0.30, 1, 1, 1, 0.006));
  } else if (wepKind === 'crossbow') {
    const xb = new THREE.Group(); xb.position.set(0, 0.012, 0.052);
    addG(xb, new THREE.BoxGeometry(0.028, 0.034, 0.21), mBowWood, 0, 0, 0.04, 0, 0, 0, 1, 1, 1, 0.005);
    addG(xb, new THREE.BoxGeometry(0.22, 0.014, 0.024), mWepBlade, 0, 0.008, 0.13, 0, 0, 0, 1, 1, 1, 0.005);
    addG(xb, new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), wepTier >= 5 ? mWepOrb : mWepTrim, 0, 0.022, 0.10, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.004); cWep.add(xb);
  } else if (wepKind === 'thrown') {
    const ch = new THREE.Group(); ch.rotation.set(0.25, 0, Math.PI * 0.5);
    addG(ch, new THREE.TorusGeometry(0.066, 0.011, 7, 16), mWepBlade, 0, 0.030, 0, 0, 0, 0, 1, 1, 1, 0.005);
    addG(ch, new THREE.BoxGeometry(0.016, 0.13, 0.010), mWepTrim, 0, 0.030, 0, 0, 0, 0, 1, 1, 1, 0.004); cWep.add(ch);
  } else if (wepKind === 'wand') {
    const wd = new THREE.Group(); wd.rotation.set(0.32, 0, 0.15);
    addG(wd, new THREE.CylinderGeometry(0.009, 0.012, 0.22, 8), mBowWood, 0, 0.075, 0, 0, 0, 0, 1, 1, 1, 0.004);
    addG(wd, new THREE.OctahedronGeometry(0.029, 0), mWepOrb, 0, 0.195, 0, 0, 0, 0, 0.9, 1.22, 0.9, 0.004); cWep.add(wd);
    addG(oWep, new THREE.OctahedronGeometry(0.031, 0), mWepOrb, 0.018, 0.030, 0.044, 0, 0, 0, 1, 1.10, 1, 0.004);
  } else if (wepKind === 'sunstone') {
    const sn = new THREE.Group(); sn.rotation.set(0.24, 0, 0.16);
    addG(sn, new THREE.CylinderGeometry(0.010, 0.013, 0.44, 8), mWepTrim, 0, 0.145, 0, 0, 0, 0, 1, 1, 1, 0.005);
    addG(sn, new THREE.TorusGeometry(0.058, 0.010, 7, 16), mWepTrim, 0, 0.375, 0, 0, 0, 0, 1, 1, 1, 0.005);
    addG(sn, new THREE.OctahedronGeometry(0.037, 0), mWepOrb, 0, 0.375, 0, 0, 0, 0, 1, 1.18, 1, 0.005); cWep.add(sn);
  } else if (wepKind === 'staff' || curStyle === 'magic') {
    const stf = new THREE.Group(); stf.position.set(-0.016, 0.012, 0.032); stf.rotation.set(0.14, 0, 0.20);
    addG(stf, new THREE.CylinderGeometry(0.011, 0.013, 0.44, 8), mBowWood, 0, 0.135, 0, 0, 0, 0, 1, 1, 1, 0.008);
    addG(stf, new THREE.CylinderGeometry(0.016, 0.014, 0.048, 8), mWepTrim, 0, 0.335, 0, 0, 0, 0, 1, 1, 1, 0.007);
    if (wepTier === 1) addG(stf, new THREE.TorusGeometry(0.045, 0.008, 6, 14, Math.PI * 1.45), mWepTrim, 0, 0.385, 0, 0, 0, 0.78, 1, 1, 1, 0.007);
    else if (wepTier === 2) addG(stf, new THREE.TorusGeometry(0.042, 0.008, 6, 14), mWepTrim, 0, 0.385, 0, 0, 0, 0, 0.85, 1.22, 1, 0.007);
    else if (wepTier === 3) addG(stf, new THREE.BoxGeometry(0.058, 0.076, 0.038), mWepTrim, 0, 0.385, 0, 0, 0.4, 0, 1, 1, 1, 0.007);
    else if (wepTier === 4) [-1, 1].forEach((s) => addG(stf, new THREE.ConeGeometry(0.013, 0.072, 4), mWepTrim, s * 0.036, 0.385, 0, 0, 0, -s * 0.35, 1, 1, 1, 0.007));
    else if (wepTier === 5) { addG(stf, new THREE.TorusGeometry(0.050, 0.008, 6, 14), mWepTrim, 0, 0.385, 0, 0.5, 0.4, 0, 1, 1, 1, 0.007); addG(stf, new THREE.TorusGeometry(0.050, 0.008, 6, 14), mWepTrim, 0, 0.385, 0, -0.5, -0.4, 0, 1, 1, 1, 0.007); }
    else if (wepTier === 6) [-1, 1].forEach((s) => addG(stf, new THREE.ConeGeometry(0.013, 0.084, 5), mWepTrim, s * 0.039, 0.392, 0, 0, 0, s * 0.42, 1, 1, 1, 0.007));
    else { addG(stf, new THREE.TorusGeometry(0.056, 0.008, 7, 16), mWepTrim, 0, 0.392, 0, 0, 0, 0, 1, 1, 1, 0.007); addG(stf, new THREE.TorusGeometry(0.039, 0.007, 6, 14), mWepOrb, 0, 0.392, 0, Math.PI * 0.38, 0.3, 0, 1, 1, 1, 0.007); }
    addG(stf, new THREE.OctahedronGeometry(0.035, 0), mWepOrb, 0, 0.385, 0, 0, 0, 0, 0.85, 1.22, 0.85, 0.007); cWep.add(stf);
    const tome = new THREE.Group(); tome.position.set(0.022, 0.016, 0.052); tome.rotation.set(0.36, -0.22, -0.36);
    const mCov = mOffBlade, mPage = makeInkMat({ color: 0xf0e6d0, rough: 0.96, metal: 0.0 });
    [-1, 1].forEach((sx) => { addG(tome, new THREE.BoxGeometry(0.050, 0.009, 0.084), mCov, sx * 0.028, 0.004, 0, 0, 0, sx * 0.26, 1, 1, 1, 0.007); addG(tome, new THREE.BoxGeometry(0.044, 0.009, 0.074), mPage, sx * 0.026, 0.010, 0, 0, 0, sx * 0.26, 1, 1, 1, 0); });
    addG(tome, new THREE.OctahedronGeometry(0.012, 0), mOffOrb, 0, 0.017, 0.021, 0, 0, 0, 1, 0.6, 1, 0.006); oWep.add(tome);
  } else {
    addBlade(cWep, 0.022, 0.29, [0.62, -1.36, 0.34], wepTier);
    if (offKind === 'shield') {
      const sh = new THREE.Group(); sh.position.set(0.028, 0.016, 0.044); sh.rotation.set(0.12, 0.42, 0);
      addG(sh, new THREE.CylinderGeometry(0.092, offTier >= 4 ? 0.068 : 0.080, 0.018, offTier >= 5 ? 6 : 7), mOffBlade, 0, 0, 0, Math.PI * 0.5, 0, 0, 0.95, 1, 1.18, 0.010);
      addG(sh, new THREE.OctahedronGeometry(0.023, 0), mOffTrim, 0, 0, 0.015, 0, 0, 0, 1, 1, 0.72, 0.007);
      if (offTier >= 6) addG(sh, new THREE.OctahedronGeometry(0.016, 0), mOffOrb, 0, 0, 0.024, 0, 0, 0, 1, 1, 0.7, 0.006);
      oWep.add(sh);
    } else if (offKind === 'parry') addBlade(oWep, 0.017, 0.18, [0.58, -1.36, -0.32], offTier);
  }

  const mkTool = (key) => { const g = new THREE.Group(); g.visible = false; hero.wepSock.add(g); hero.skillTools[key] = g; return g; }; const tPick = mkTool('mining'); tPick.rotation.set(1.15, 0, 0);
  addG(tPick, new THREE.CylinderGeometry(0.015, 0.018, 0.48, 7), mWood, 0, 0.17, 0, 0, 0, 0, 1, 1, 1, 0.006); addG(tPick, new THREE.TorusGeometry(0.15, 0.019, 6, 10, Math.PI * 0.65), mSteel, 0, 0.26, 0, 0, Math.PI * 0.5, 0.55, 1, 1, 1, 0.008);
  const tAxe = mkTool('woodcutting'); tAxe.rotation.set(1.05, 0, 0); addG(tAxe, new THREE.CylinderGeometry(0.015, 0.018, 0.48, 7), mWood, 0, 0.17, 0, 0, 0, 0, 1, 1, 1, 0.006);
  addG(tAxe, new THREE.BoxGeometry(0.022, 0.13, 0.15), mSteel, 0, 0.36, 0.065, 0, 0, 0, 1, 1, 1, 0.008); const tRod = mkTool('fishing'); tRod.rotation.set(1.18, 0, 0);
  addG(tRod, new THREE.CylinderGeometry(0.006, 0.016, 0.96, 6), mWood, 0, 0.44, 0, 0, 0, 0, 1, 1, 1, 0.006); addG(tRod, new THREE.CylinderGeometry(0.0025, 0.0025, 0.68, 4), mSteel, 0, 0.62, 0.26, 0.68, 0, 0, 1, 1, 1, 0);
  addG(tRod, new THREE.SphereGeometry(0.028, 7, 6), makeInkMat({ color: 0xef4444, rough: 0.94, metal: 0.0 }), 0, 0.36, 0.48, 0, 0, 0, 1, 1.2, 1, 0.006); const tSiph = mkTool('siphoning'); tSiph.rotation.set(0.85, 0, 0);
  addG(tSiph, new THREE.CylinderGeometry(0.014, 0.017, 0.42, 7), mTrim, 0, 0.15, 0, 0, 0, 0, 1, 1, 1, 0.006); addG(tSiph, new THREE.TorusGeometry(0.074, 0.014, 6, 12, Math.PI * 1.3), mTrim, 0, 0.38, 0, 0, 0, -0.45, 1, 1, 1, 0.006);
  addG(tSiph, new THREE.OctahedronGeometry(0.044, 0), mGem, 0, 0.38, 0, 0, 0, 0, 0.9, 1.28, 0.9, 0.006);

  if (typeof rig._hairHook === 'function') rig._hairHook(hero, r, t, wH, isFem, hasBeard);
  if (typeof rig._traitHook === 'function') rig._traitHook(hero, r, t, wH, isFem);
  const batchFn = window.batchRS25DStaticGroup || window._rsBatchStaticRef || (typeof batchStaticGroup25D === 'function' ? batchStaticGroup25D : null); if (typeof batchFn === 'function') { [hero.torso, hero.legR, hero.legL, hero.head, hero.armR, hero.armL, hero.tail, hero.cloak, hero.wepSock, hero.shdSock].forEach((n) => { if (n) n.userData._noBatch = true; }); [hero.pelvis, hero.legR, hero.legL, hero.torso, hero.head, hero.armR, hero.armL, hero.combatWepGrp, hero.offWepGrp, hero.tail, hero.cloak].forEach((g) => { if (g) batchFn(g); }); hero._rsLimbsBatched = true; }
  rig.hero = hero; rig.ready = true;
}

  function resolvePlayerGear(st) {
    const race = st?.identity?.race || 'nord';
    const gender = st?.identity?.gender || 'male';
    const style = st?.loadout?.style || st?.loadout?.activeStyle || st?.combatStyle || 'melee';
    const sLoad = st?.loadout?.styleLoadouts?.[style] || st?.loadout || {};
    const clampT = (v, fb) => { const n = Number(v); return Number.isFinite(n) ? Math.max(1, Math.min(7, Math.floor(n))) : fb; };
    const rawArm = sLoad.armor?.tier || st?.loadout?.armor?.tier || st?.loadout?.armorTier;
    const armorTier = rawArm ? clampT(rawArm, 1) : 0;
    const weaponTier = clampT(sLoad.weapon?.tier || st?.loadout?.weapon?.tier || st?.loadout?.weaponTier, Math.max(1, armorTier));
    const offhandTier = clampT(sLoad.offhand?.tier || sLoad.shield?.tier || st?.loadout?.offhand?.tier, weaponTier);
    return { race, gender, style, tier: armorTier, armorTier, weaponTier, offhandTier };
  }

function updateHeroFrame(st, now, pwx, pwz) {
  const api = window.RS25D, id = st?.identity || {}, cfg = resolvePlayerGear(st); if (api) { api.curLook = id.artLook || api.curLook || 'ink'; api.stopMotion = id.stopMotion !== false; }
  const wpObj = typeof window.getActiveWeaponProfile === 'function' ? window.getActiveWeaponProfile() : null;
  const sLoad = st?.loadout?.styleLoadouts?.[cfg.style] || st?.loadout || {}, wIt = sLoad.weapon || st?.loadout?.weapon || {}, oIt = sLoad.offhand || sLoad.shield || st?.loadout?.offhand || {};
  const wepCacheKey = cfg.style + '|' + (wpObj?.countsAsTriStyleDamage ? 1 : 0) + '|' + (wpObj?.vocationId || wIt?.vocationId || '') + '|' + (wpObj?.stanceId || st?.loadout?.weaponStance || '') + '|' + (wpObj?.archetype || wpObj?.subClass || wpObj?.weaponType || wpObj?.displayName || wpObj?.id || wpObj?.name || wIt?.subClass || wIt?.id || wIt?.name || '') + '|' + (oIt?.subClass || oIt?.id || oIt?.name || '');
  let wepKind = rig._wepKind, offKind = rig._offKind;
  if (wepCacheKey !== rig._wepCacheKey || !wepKind || !offKind) {
    const vocId = String(wpObj?.vocationId || wIt?.vocationId || '').toLowerCase(), stId = String(wpObj?.stanceId || st?.loadout?.weaponStance || '').toLowerCase();
    const rawWep = String(wpObj?.archetype || wpObj?.subClass || wpObj?.weaponType || wpObj?.displayName || wpObj?.id || wpObj?.name || wIt?.subClass || wIt?.id || wIt?.name || '').toLowerCase();
    const rawOff = String(oIt?.subClass || oIt?.id || oIt?.name || '').toLowerCase();
    wepKind = cfg.style === 'ranged' ? 'bow' : (cfg.style === 'magic' ? 'staff' : 'sword');
    if (wpObj?.countsAsTriStyleDamage || vocId === 'warfarer' || vocId === 'sovereign' || /sun.?stone|sovereign|tri.?style/.test(rawWep)) wepKind = 'sunstone';
    else if (vocId === 'assassin' || vocId === 'strider') wepKind = stId === 'ranged' ? 'thrown' : 'dagger';
    else if (vocId === 'ordnance' || /crossbow|arbalest|ballista|cannon|rifle|pistol|mortar/.test(rawWep)) wepKind = 'crossbow';
    else if (vocId === 'witch_king' || /wand|scepter|rod|chime|catalyst/.test(rawWep)) wepKind = 'wand';
    else if (vocId === 'dreadnought') wepKind = /axe|cleav/.test(rawWep) ? 'axe' : 'hammer';
    else if (vocId === 'magick_knight' || vocId === 'oathblade') wepKind = 'greatsword';
    else if (/dagger|dirk|kris|claw|shiv|knife/.test(rawWep) && cfg.style === 'melee') wepKind = 'dagger';
    else if (/spear|halberd|lance|pike|glaive|trident/.test(rawWep)) wepKind = 'spear';
    else if (/axe|hatchet|cleaver|bardiche/.test(rawWep)) wepKind = 'axe';
    else if (/hammer|maul|mace|flail|club|bludgeon/.test(rawWep)) wepKind = 'hammer';
    else if (/greatsword|claymore|zweihander|scythe|odachi|2h/.test(rawWep)) wepKind = 'greatsword';
    else if (/chakram|dart|javelin|throwing|shuriken/.test(rawWep)) wepKind = 'thrown';
    offKind = (vocId === 'vanguard' || /shield|buckler|aegis|bulwark|targe/.test(rawOff)) ? 'shield' : (wepKind === 'dagger' ? 'dagger' : ((wepKind === 'greatsword' || wepKind === 'spear' || wepKind === 'axe' || wepKind === 'hammer') ? 'none' : 'parry'));
    rig._wepCacheKey = wepCacheKey; rig._wepKind = wepKind; rig._offKind = offKind;
  }
  const wepSpec = wepKind + ':' + offKind + ':' + cfg.weaponTier + ':' + cfg.offhandTier;
  const hasVoidCos = Boolean(sLoad.armorCosmetic || sLoad.weaponCosmetic || st?.loadout?.armorCosmetic || st?.loadout?.weaponCosmetic);
  const sig = cfg.race + '|' + cfg.gender + '|' + cfg.style + '|' + cfg.tier + '|' + wepSpec + '|' + (hasVoidCos ? 'V1' : 'V0') + '|' + (id.hairStyle ?? '') + '|' + (id.hornStyle ?? '') + '|' + (id.eyeStyle || 'B3') + '|' + (id.eyeColor || 'race') + '|' + (id.hairColor || 'race') + '|' + (api?.curLook || 'ink') + '|' + (window.RS25D_HAIR ? 'H' : '0');
  if (sig !== rig._lastSig || !rig.hero) {
    if (rig.hero && rig.hero.auraRing) {
      try { if (rig.hero.auraRing.geometry) rig.hero.auraRing.geometry.dispose(); } catch (e) {}
      try { if (rig.hero.auraRing.material) rig.hero.auraRing.material.dispose(); } catch (e) {}
    }
    rig._lastSig = sig; buildHeroRig(cfg.race, cfg.gender, cfg.style, cfg.tier, wepSpec); const h0 = rig.hero, hc = window.RS25D_HERO; if (h0 && h0.pelvis && hc) {
      const t = hc.getTierColors(cfg.tier); h0.auraRing = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.50, 24), new THREE.MeshBasicMaterial({ color: hasVoidCos ? 0xc084fc : t.aura, side: THREE.DoubleSide, transparent: true, opacity: hasVoidCos ? 0.88 : 0.78 }));
      h0.auraRing.rotation.x = -Math.PI * 0.5; h0.auraRing.position.y = 0.03; h0.auraRing.visible = Boolean(id.showAura || hasVoidCos); h0.pelvis.add(h0.auraRing);
    }
  } const h = rig.hero; if (!h || !h.root) return; h.wepKind = wepKind; const qNow = (api && api.stopMotion) ? Math.floor(now / 83.3) * 83.3 : now;
  h.root.rotation.x = 0; h.root.rotation.z = 0; if (h.torso) h.torso.rotation.set(0, 0, 0); if (h.armR) h.armR.rotation.set(0, 0, 0); if (h.armL) h.armL.rotation.set(0, 0, 0);
  if (h.legR) h.legR.rotation.x = 0; if (h.legL) h.legL.rotation.x = 0;
  const fNodeId = st?.stage?.mode === 'home' ? (st?.stage?.focusedNodeId || '') : ''; const fNode = (fNodeId && Array.isArray(window.HOME_NODES)) ? window.HOME_NODES.find((n) => n && n.id === fNodeId) : null;
  const rawAct = fNode ? String(fNode.act || st?.stage?.homeActivity || '') : ''; const toolKey = rawAct === 'runecrafting' ? 'siphoning' : rawAct;
  const hasTool = Boolean(fNode && h.skillTools && h.skillTools[toolKey]); if (h.combatWepGrp) h.combatWepGrp.visible = !hasTool; if (h.offWepGrp) h.offWepGrp.visible = !hasTool;
  if (h.skillTools) { for (const k in h.skillTools) h.skillTools[k].visible = hasTool && k === toolKey; }
  const aa = st?.stage?._agiAnim; if (aa && !aa.done && now < aa.endMs) {
    const u = Math.max(0, Math.min(1, (now - aa.startMs) / Math.max(120, aa.durMs || 900))), kind = aa.obsType || 'leap', arc = Math.sin(u * Math.PI); const dxW = (aa.toGx - aa.fromGx) * 2.0, dzW = (aa.toGy - aa.fromGy) * 3.5901;
    if (Math.hypot(dxW, dzW) > 0.05) rig._yaw = Math.atan2(dxW, dzW);
    h.root.rotation.y = rig._yaw; h.pelvis.position.y = 0; if (kind === 'swing' || kind === 'chain') {
      h.root.rotation.x = Math.cos(u * Math.PI) * 0.48; h.pelvis.position.y = arc * 0.32; if (h.armR) { h.armR.rotation.x = -2.82; h.armR.rotation.z = -0.16; }
      if (h.armL) { h.armL.rotation.x = -2.82; h.armL.rotation.z = 0.16; } if (h.legR) h.legR.rotation.x = 0.65; if (h.legL) h.legL.rotation.x = 0.48;
    } else if (kind === 'tightrope' || kind === 'beam') {
      const wob = Math.sin(u * Math.PI * 6); if (h.torso) h.torso.rotation.z = wob * 0.18; if (h.armR) { h.armR.rotation.x = -0.15; h.armR.rotation.z = -1.28 + wob * 0.18; }
      if (h.armL) { h.armL.rotation.x = -0.15; h.armL.rotation.z = 1.28 + wob * 0.18; } if (h.legR) h.legR.rotation.x = wob * 0.48; if (h.legL) h.legL.rotation.x = -wob * 0.48;
    } else if (kind === 'climb') {
      const cl = Math.sin(u * Math.PI * 6); if (h.torso) h.torso.rotation.x = 0.30; if (h.armR) h.armR.rotation.x = -2.20 + cl * 0.65; if (h.armL) h.armL.rotation.x = -2.20 - cl * 0.65;
      if (h.legR) h.legR.rotation.x = -0.58 - cl * 0.54; if (h.legL) h.legL.rotation.x = -0.58 + cl * 0.54;
    } else {
      h.pelvis.position.y = arc * 0.42; h.root.rotation.x = u * Math.PI * 2.0; if (h.armR) { h.armR.rotation.x = -1.65 * arc; h.armR.rotation.z = -0.35 * arc; }
      if (h.armL) { h.armL.rotation.x = -1.65 * arc; h.armL.rotation.z = 0.35 * arc; } if (h.legR) h.legR.rotation.x = -0.95 * arc; if (h.legL) h.legL.rotation.x = -0.75 * arc;
    } if (Number.isFinite(pwx)) rig._lastPx = pwx; if (Number.isFinite(pwz)) rig._lastPz = pwz; if (h.auraRing) { h.auraRing.visible = Boolean(id.showAura || hasVoidCos); h.auraRing.rotation.z += 0.025; } return;
  }
  const sPx = Number.isFinite(pwx) ? pwx : (Number.isFinite(rig._lastPx) ? rig._lastPx : 0), sPz = Number.isFinite(pwz) ? pwz : (Number.isFinite(rig._lastPz) ? rig._lastPz : 0);
  if (!Number.isFinite(rig._smoothSpd)) rig._smoothSpd = 0; if (!Number.isFinite(rig._yaw)) rig._yaw = 0; if (!Number.isFinite(rig._walkPhase)) rig._walkPhase = 0;
  const dx = sPx - (Number.isFinite(rig._lastPx) ? rig._lastPx : sPx), dz = sPz - (Number.isFinite(rig._lastPz) ? rig._lastPz : sPz); rig._lastPx = sPx; rig._lastPz = sPz;
  const rawSpd = Math.hypot(dx, dz), spd = rawSpd > 6.0 ? 0 : rawSpd;
  rig._smoothSpd += (Math.min(1, spd * 10) - rig._smoothSpd) * 0.25;
  if (spd > 0.002) {
    let dY = Math.atan2(dx, dz) - rig._yaw; while (dY > Math.PI) dY -= Math.PI * 2; while (dY < -Math.PI) dY += Math.PI * 2; rig._yaw += dY * 0.28;
  } else if (fNode && st?.stage?.playerTile) {
    const ndx = (fNode.gx - st.stage.playerTile.x) * 2.0, ndz = (fNode.gy - st.stage.playerTile.y) * 3.5901; if (Math.hypot(ndx, ndz) > 0.08) rig._yaw = Math.atan2(ndx, ndz);
  } h.root.rotation.y = rig._yaw;
  const nearNode = Boolean(fNode && (st?.autoActionMode || 0) > 0 && st?.stage?.playerTile && Math.hypot(fNode.gx - st.stage.playerTile.x, fNode.gy - st.stage.playerTile.y) <= 2.65); if (nearNode && spd < 0.018) {
    const cyc = (qNow * 0.001) % 1.15, ph = cyc / 1.15;
    const canToolVfx = (now - (rig._lastToolVfxMs || 0)) >= 420 && typeof window._rsSpawn25DVfx === 'function';
    if (toolKey === 'mining') {
      const strike = ph < 0.55 ? -(ph / 0.55) : (ph < 0.72 ? -1 + ((ph - 0.55) / 0.17) * 1.85 : 0.85 * (1 - (ph - 0.72) / 0.28));
      if (h.torso) h.torso.rotation.x = strike * 0.34; if (h.armR) { h.armR.rotation.x = -1.35 + strike * 1.12; h.armR.rotation.z = 0.18; }
      if (h.armL) { h.armL.rotation.x = -1.20 + strike * 0.95; h.armL.rotation.z = -0.24; }
      if (ph >= 0.70 && ph <= 0.77 && canToolVfx) { rig._lastToolVfxMs = now; window._rsSpawn25DVfx('mining', fNode.gx, fNode.gy); }
    } else if (toolKey === 'woodcutting') {
      const chop = ph < 0.52 ? -(ph / 0.52) : (ph < 0.70 ? -1 + ((ph - 0.52) / 0.18) * 2.0 : 1.0 - (ph - 0.70) / 0.30); if (h.torso) { h.torso.rotation.y = -chop * 0.56; h.torso.rotation.x = Math.max(0, chop) * 0.18; }
      if (h.armR) { h.armR.rotation.x = -1.28 + chop * 0.35; h.armR.rotation.z = 0.42 - chop * 0.65; } if (h.armL) { h.armL.rotation.x = -1.18 + chop * 0.30; h.armL.rotation.z = -0.32 - chop * 0.48; }
      if (ph >= 0.68 && ph <= 0.75 && canToolVfx) { rig._lastToolVfxMs = now; window._rsSpawn25DVfx('woodcutting', fNode.gx, fNode.gy); }
    } else if (toolKey === 'fishing') {
      const fCyc = (qNow * 0.001) % 2.6, tug = fCyc > 2.05 ? Math.sin(((fCyc - 2.05) / 0.55) * Math.PI) : 0, bob = Math.sin(qNow * 0.004) * 0.08;
      if (h.torso) h.torso.rotation.x = -0.10 - tug * 0.28; if (h.armR) { h.armR.rotation.x = -1.12 - tug * 0.68 + bob; h.armR.rotation.z = 0.12; }
      if (h.armL) { h.armL.rotation.x = -0.95 - tug * 0.48 + bob; h.armL.rotation.z = -0.22; }
      if (tug > 0.85 && canToolVfx) { rig._lastToolVfxMs = now; window._rsSpawn25DVfx('fishing', fNode.gx, fNode.gy); }
    } else if (toolKey === 'siphoning') {
      const pulse = Math.sin(qNow * 0.006); if (h.pelvis) h.pelvis.position.y = 0.16 + pulse * 0.06; if (h.torso) h.torso.rotation.x = -0.12 + pulse * 0.06;
      if (h.armR) { h.armR.rotation.x = -1.42 + pulse * 0.22; h.armR.rotation.z = -0.28 - pulse * 0.14; } if (h.armL) { h.armL.rotation.x = -1.42 - pulse * 0.22; h.armL.rotation.z = 0.28 + pulse * 0.14; }
      if (h.auraRing) { h.auraRing.visible = true; h.auraRing.rotation.z += 0.065; }
      if (pulse > 0.92 && canToolVfx) { rig._lastToolVfxMs = now; window._rsSpawn25DVfx('siphoning', fNode.gx, fNode.gy); }
    } else {
      const snk = Math.sin(qNow * 0.009); if (h.torso) h.torso.rotation.x = 0.26; if (h.armR) h.armR.rotation.x = -0.95 + snk * 0.45; if (h.armL) h.armL.rotation.x = -0.95 - snk * 0.45;
    } if (h.tail) h.tail.rotation.y = Math.sin(qNow * 0.005) * 0.22; return;
  }
  const walkDt = Math.max(0.45, Math.min(2.4, (now - (rig._lastWalkMs || (now - 16.67))) / 16.667)); rig._lastWalkMs = now;
  rig._walkPhase = (rig._walkPhase + rig._smoothSpd * 0.26 * walkDt) % (Math.PI * 200); const wp = (api && api.stopMotion) ? Math.floor(rig._walkPhase * 4) * 0.25 : rig._walkPhase, sw = Math.sin(wp) * rig._smoothSpd;
  if (h.pelvis) h.pelvis.position.y = Math.abs(Math.cos(wp)) * 0.045 * rig._smoothSpd + Math.sin(qNow * 0.0032) * 0.012;
  if (h.legR) h.legR.rotation.x = sw * 0.65; if (h.legL) h.legL.rotation.x = -sw * 0.65;
  if (wepKind === 'bow' && !hasTool) {
    if (h.armL) { h.armL.rotation.x = -0.46 + sw * 0.16; h.armL.rotation.z = 0.08; }
    if (h.armR) { h.armR.rotation.x = -0.34 - sw * 0.22; h.armR.rotation.z = -0.14; }
  } else {
    if (h.armR) h.armR.rotation.x = -sw * 0.55; if (h.armL) h.armL.rotation.x = sw * 0.55;
  }
  if (st?.stage?.onRooftop && st?.stage?.rooftopObsType === 'tightrope' && spd < 0.01) {
    const bal = Math.sin(qNow * 0.008) * 0.14; if (h.torso) h.torso.rotation.z = bal; if (h.armR) h.armR.rotation.z = -1.10 + bal; if (h.armL) h.armL.rotation.z = 1.10 + bal;
  } if (h.tail) h.tail.rotation.y = Math.sin(qNow * 0.005) * 0.22; if (h.auraRing) { h.auraRing.visible = Boolean(id.showAura || hasVoidCos); h.auraRing.rotation.z += 0.025; }
}

  function initRig() {
    const api = window.RS25D;
    if (!api || !api.isReady()) return;
    if (!api._onRenderHooks.includes(updateHeroFrame)) api._onRenderHooks.push(updateHeroFrame);
  }

  rig.makeInkMat = makeInkMat; rig.makeLoftCage = makeLoftCage; rig.makePlateCage = makePlateCage;
  rig.mirrorGeoX = mirrorGeoX; rig.addG = addG; rig.buildHeroRig = buildHeroRig; rig.init = initRig;
  window.RS25D_RIG = rig;
  if (window.RS25D && window.RS25D.isReady()) initRig();
})();
