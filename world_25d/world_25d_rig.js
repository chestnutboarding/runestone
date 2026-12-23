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
  const sideVal = o.side || THREE.FrontSide;
  const canCachePlainInk = isInk && !o.map && !o.alphaMap && !o.emit && !o.transparent && !(o.alphaTest > 0) && !o.polygonOffset;
  if (canCachePlainInk) {
    const mCache = makeInkMat._plainCache || (makeInkMat._plainCache = new Map());
    const mKey = String(colVal) + '|' + sideVal + '|' + (o.opacity ?? 1.0) + '|' + (o.rough ?? 0.98) + '|' + (o.crease ?? 0.60);
    if (mCache.has(mKey)) return mCache.get(mKey);
    const baseCfg = {
      color: colVal,
      map: null,
      alphaMap: null,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: o.emitI ?? 0,
      side: sideVal,
      transparent: false,
      opacity: o.opacity ?? 1.0,
      alphaTest: 0,
      polygonOffset: false,
      polygonOffsetFactor: 0,
      polygonOffsetUnits: 0
    };
    const m = api ? api.applyBorderlandsShader(new THREE.MeshLambertMaterial(baseCfg), o) : new THREE.MeshLambertMaterial(baseCfg);
    m._rsShared = true;
    if (mCache.size >= 256) {
      const oldK = mCache.keys().next().value;
      const oldM = mCache.get(oldK);
      mCache.delete(oldK);
      if (oldM && typeof oldM.dispose === 'function') { try { oldM.dispose(); } catch (e) {} }
    }
    mCache.set(mKey, m);
    return m;
  }
  const baseCfg = {
    color: colVal,
    map: o.map || null,
    alphaMap: o.alphaMap || null,
    emissive: o.emit ? new THREE.Color(o.emit) : new THREE.Color(0x000000),
    emissiveIntensity: o.emitI ?? 0,
    side: sideVal,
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
      roughness: Math.max(0.96, o.rough ?? 0.97),
      metalness: 0.0
    }));
  }
  return api ? api.applyBorderlandsShader(m, o) : m;
}

function makeInkedPlateTex(baseHex, darkHex, trimHex) {
  const pCache = makeInkedPlateTex._cache || (makeInkedPlateTex._cache = new Map());
  const pKey = baseHex + '|' + darkHex + '|' + trimHex;
  if (pCache.has(pKey)) return pCache.get(pKey);
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  if (!g) { const tx = new THREE.CanvasTexture(c); tx._rsShared = true; tx.userData._rsShared = true; return tx; }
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
  const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding; tx._rsShared = true; tx.userData._rsShared = true;
  if (pCache.size >= 32) {
    const oldK = pCache.keys().next().value;
    const oldTx = pCache.get(oldK);
    pCache.delete(oldK);
    if (oldTx && oldTx.dispose) { try { oldTx.dispose(); } catch (e) {} }
  }
  pCache.set(pKey, tx);
  return tx;
}

  function makeChibiFaceTextures(r, isFem, hasBeard) {
    const fCache = makeChibiFaceTextures._cache || (makeChibiFaceTextures._cache = new Map());
    const fKey = [r.skin, r.skinDk, r.hairMid, r.hairRoot, r.blush, r.scar ? 1 : 0, r.eyeMid, r.eyeTop, r.eyeGlow, r.slit ? 1 : 0, isFem ? 1 : 0, hasBeard ? 1 : 0].join('|');
    if (fCache.has(fKey)) return fCache.get(fKey);
    const W = 1024, H = 512, cx = 512, ey = 318, eyeSep = 85, ink = '#0d0a12';
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const ec = document.createElement('canvas'); ec.width = W; ec.height = H; const eg = ec.getContext('2d');
    if (!g || !eg) { return { mapTex: new THREE.CanvasTexture(c), emitTex: new THREE.CanvasTexture(ec) }; }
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
    const mapTex = new THREE.CanvasTexture(c); mapTex.encoding = THREE.sRGBEncoding; mapTex.wrapS = THREE.RepeatWrapping; mapTex.wrapT = THREE.ClampToEdgeWrapping; mapTex._rsShared = true; mapTex.userData._rsShared = true;
    const emitTex = new THREE.CanvasTexture(ec); emitTex.encoding = THREE.sRGBEncoding; emitTex.wrapS = THREE.RepeatWrapping; emitTex.wrapT = THREE.ClampToEdgeWrapping; emitTex._rsShared = true; emitTex.userData._rsShared = true;
    const entry = { mapTex, emitTex };
    if (fCache.size >= 24) {
      const oldK = fCache.keys().next().value;
      const oldV = fCache.get(oldK);
      fCache.delete(oldK);
      if (oldV) {
        try { if (oldV.mapTex && oldV.mapTex.dispose) oldV.mapTex.dispose(); } catch (e) {}
        try { if (oldV.emitTex && oldV.emitTex.dispose) oldV.emitTex.dispose(); } catch (e) {}
      }
    }
    fCache.set(fKey, entry);
    return entry;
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
    const g = srcGeo.clone(), p = g.attributes?.position, n = g.attributes?.normal;
    if (p) { for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i)); p.needsUpdate = true; }
    if (n) { for (let i = 0; i < n.count; i++) n.setX(i, -n.getX(i)); n.needsUpdate = true; }
    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i += 3) { const tmp = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp; }
      g.index.needsUpdate = true;
    }
    return g;
  }

  function addG(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, outW = 0.012) {
    const api = window.RS25D;
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
    const sh = !(api && api.curLook === 'ink'); m.castShadow = m.receiveShadow = sh;
    const inkW = outW > 0 ? Math.max(0.015, Math.min(0.032, outW * 1.42)) : 0;
    if (api && api.curLook === 'ink' && inkW > 0) m.add(api.makeSmoothOutlineMesh(geo, inkW));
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
        if (mt.map && mt.map.isCanvasTexture && !mt.map._rsShared && !mt.map.userData?._rsShared) mt.map.dispose();
        if (mt.emissiveMap && mt.emissiveMap.isCanvasTexture && !mt.emissiveMap._rsShared && !mt.emissiveMap.userData?._rsShared) mt.emissiveMap.dispose();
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

  const RACE_BASE_OUTFITS = {
    nord:       { top:'#3c5470', bot:'#223042', trim:'#e0c27a', boot:'#3a2c22', cut:'fur_tunic',      interact:'fur_overhang',    bareArms:false },
    corsair:    { top:'#782838', bot:'#3c121c', trim:'#e4c472', boot:'#2c1e1a', cut:'pirate_coat',    interact:'coat_split',      bareArms:false },
    highelf:    { top:'#e6dec8', bot:'#9e9278', trim:'#e8c568', boot:'#5c4c34', cut:'imperial_robe',  interact:'arcane_filigree', bareArms:false },
    woodelf:    { top:'#335e3c', bot:'#1b3622', trim:'#cfa96e', boot:'#382a1c', cut:'leaf_jerkin',    interact:'vine_graft',      bareArms:true  },
    darkelf:    { top:'#3c3254', bot:'#1e182e', trim:'#c4a2e0', boot:'#221c2e', cut:'ash_mantle',     interact:'arcane_filigree', bareArms:false },
    snowelf:    { top:'#c8dcf0', bot:'#7894b2', trim:'#a4d0ec', boot:'#485c70', cut:'frost_parka',    interact:'frost_mantle',    bareArms:false },
    orc:        { top:'#5e3c28', bot:'#321e14', trim:'#d49254', boot:'#2c1c12', cut:'war_harness',    interact:'war_straps',      bareArms:true, bareTorso:true },
    saurian:    { top:'#2a6258', bot:'#163832', trim:'#d8b666', boot:'#243a34', cut:'scale_sarong',   interact:'scale_weave',     bareArms:true, bareTorso:true },
    malkin:     { top:'#8a6240', bot:'#4a321e', trim:'#e2c276', boot:'#3d2a18', cut:'nomad_vest',     interact:'nomad_sash',      bareArms:false },
    beastren:   { top:'#804426', bot:'#442212', trim:'#e0b464', boot:'#382214', cut:'mane_kilt',      interact:'fur_overhang',    bareArms:true  },
    drakekin:   { top:'#742a2a', bot:'#3c1414', trim:'#de9252', boot:'#2e1818', cut:'drake_sash',     interact:'scale_weave',     bareArms:true  },
    kynari:     { top:'#4a5a70', bot:'#26303e', trim:'#dcc072', boot:'#2e3440', cut:'wing_tabard',    interact:'feather_crest',   bareArms:true  },
    omenborn:   { top:'#782632', bot:'#3e1218', trim:'#e0ba6c', boot:'#28181c', cut:'oni_haori',      interact:'oni_cord',        bareArms:false },
    redcap:     { top:'#6c2a2a', bot:'#381414', trim:'#bec6d2', boot:'#302a2e', cut:'tattered_smock', interact:'forge_rivets',    bareArms:false },
    satyr:      { top:'#465e36', bot:'#24321c', trim:'#d4ac6a', boot:'#36281c', cut:'faun_sash',      interact:'vine_graft',      bareArms:true, bareTorso:true },
    pix:        { top:'#3c5c8e', bot:'#203250', trim:'#a4d0f0', boot:'#2c3c58', cut:'petal_tunic',    interact:'arcane_filigree', bareArms:true  },
    puck:       { top:'#5a387c', bot:'#2e1c44', trim:'#cfa0e0', boot:'#2a1a3a', cut:'jester_doublet', interact:'arcane_filigree', bareArms:false },
    boggart:    { top:'#3f5244', bot:'#202c24', trim:'#b096ce', boot:'#262c24', cut:'bog_poncho',     interact:'forge_rivets',    bareArms:false },
    dryad:      { top:'#366a40', bot:'#1c3a22', trim:'#aed4a4', boot:'#3c3222', cut:'bark_corset',    interact:'vine_graft',      bareArms:true  },
    naiad:      { top:'#2a6e84', bot:'#163c4a', trim:'#9cd6e8', boot:'#204452', cut:'wave_drape',     interact:'tidal_drape',     bareArms:true  },
    oread:      { top:'#645e56', bot:'#36322c', trim:'#dcc478', boot:'#322e2a', cut:'stone_apron',    interact:'forge_rivets',    bareArms:true  },
    dwarven:    { top:'#70402c', bot:'#3a2016', trim:'#e2c270', boot:'#342218', cut:'forge_tunic',    interact:'forge_rivets',    bareArms:false },
    gnome:      { top:'#385e86', bot:'#1c324a', trim:'#94c8e8', boot:'#2c2824', cut:'tinker_vest',    interact:'forge_rivets',    bareArms:false },
    gremlin:    { top:'#4e5c38', bot:'#28301c', trim:'#b8c87a', boot:'#2c2a1c', cut:'scrap_rig',      interact:'forge_rivets',    bareArms:true  },
    leprechaun: { top:'#287044', bot:'#143c24', trim:'#e2c268', boot:'#241c14', cut:'clover_coat',    interact:'coat_split',      bareArms:false },
    tarnished:  { top:'#48627e', bot:'#243444', trim:'#a2cae4', boot:'#2c3642', cut:'jotun_pelts',    interact:'fur_overhang',    bareArms:false },
    firbolg:    { top:'#3f5c46', bot:'#213226', trim:'#d2b682', boot:'#322a20', cut:'grove_mantle',   interact:'vine_graft',      bareArms:false },
    cherufe:    { top:'#582828', bot:'#2e1414', trim:'#dc9458', boot:'#241616', cut:'magma_wraps',    interact:'scale_weave',     bareArms:true, bareTorso:true }
  };
  const rOut = RACE_BASE_OUTFITS[curRace] || { top: t.arm, bot: t.armDk, trim: t.trim, boot: t.boot, cut: 'fur_tunic', interact: 'fur_overhang', bareArms: false };
  const ARMOR_PALETTES = {
    melee:  [['#b87344','#5c3318','#e6c278'], ['#7a828c','#363b42','#d2dae3'], ['#9aa6b5','#424b57','#f0d484'], ['#4668a8','#1d2d52','#c8def7'], ['#3c7d5c','#183b2a','#e6cc7c'], ['#3996b8','#144459','#d6f2fa'], ['#b52b34','#4d0e14','#f2cf74']],
    ranged: [['#9c6b42','#4a2f1a','#e0c07a'], ['#7c4c2b','#381f0f','#e6c999'], ['#357a48','#153820','#e3c678'], ['#35699e','#142f4d','#cbe0f5'], ['#99352e','#451411','#ebc175'], ['#4b3d66','#1e172e','#d6c4f2'], ['#2d4a61','#111f2b','#f2ce6e']],
    magic:  [['#3b62a6','#172a4f','#ebd082'], ['#7d3c68','#38162e','#f0c8a0'], ['#9c333d','#451218','#f0be75'], ['#2e7d82','#12383b','#ebe08a'], ['#6844a3','#2b184a','#d8c7f5'], ['#452e73','#1a1030','#e3bdf5'], ['#2b7899','#0f3345','#9ef0e6']]
  };
  const aPal = (ARMOR_PALETTES[curStyle] || ARMOR_PALETTES.melee)[effTier - 1];
  const _repMod = (typeof hc.getReputationVisualMod === 'function') ? hc.getReputationVisualMod() : null;
  const armTop = aPal[0], armBot = aPal[1], trimHex = (_repMod && _repMod.trimTint) ? _repMod.trimTint : aPal[2];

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

  const plateTex = (!isUnarmored && curStyle !== 'magic') ? makeInkedPlateTex(armTop, armBot, trimHex) : null; const mSteel = makeInkMat({ color: effTier >= 6 ? 0xb8c6d8 : 0x9eaab8, rough: 0.98, metal: 0.0, crease: 0.62 });
  const mTrim  = makeInkMat({ color: trimHex, rough: 0.98, metal: 0.0, crease: 0.62 }); const mLeath = makeInkMat({ color: 0x523624, rough: 0.98, metal: 0.0, crease: 0.60 });
  const mWood  = makeInkMat({ color: effTier >= 5 ? 0x5e3820 : 0x825530, rough: 0.98, metal: 0.0, crease: 0.60 }); const mDark  = makeInkMat({ color: 0x1d1822, rough: 0.98, metal: 0.0, crease: 0.60 });
  const _gemCol = (_repMod && _repMod.auraHex) ? _repMod.auraHex : t.aura;
  const mGem   = makeInkMat({ color: _gemCol, emit: _gemCol, emitI: 1.55, rough: 0.96, metal: 0.0, crease: 0.58 }); rig.mTrim = mTrim;

  const hero = { root: new THREE.Group(), pelvis: new THREE.Group(), legL: null, legR: null, torso: null, cloak: null, tail: null, head: null, armR: null, armL: null, wepSock: null, shdSock: null, wepKind, offKind, armorTier: curTier, combatWepGrp: null, offWepGrp: null, skillTools: {} };
  hero.root.scale.setScalar(1.56 * (r.scale || 1.0)); hero.root.add(hero.pelvis); api.heroGroup.add(hero.root);
  if (!rig._shadowGeo) { rig._shadowGeo = new THREE.CircleGeometry(0.42, 16); rig._shadowGeo.userData._rsShared = true; }
  if (!rig._shadowMat) { rig._shadowMat = new THREE.MeshBasicMaterial({ color: 0x07050a, transparent: true, opacity: 0.38, depthWrite: false }); rig._shadowMat._rsShared = true; }
  const gShad = new THREE.Mesh(rig._shadowGeo, rig._shadowMat); gShad.rotation.x = -Math.PI * 0.5; gShad.position.set(0, 0.015, 0.01); gShad.scale.set(1.06, 0.78, 1); gShad.renderOrder = 1; hero.root.add(gShad);

  const bSc = isFem ? 0.94 : 1.00, legSep = (isFem ? 0.116 : 0.124) * bk;
  const mBaseTop  = makeInkMat({ color: rOut.top,  rough: 0.98, metal: 0.0, crease: 0.60 });
  const mBaseBot  = makeInkMat({ color: rOut.bot,  rough: 0.98, metal: 0.0, crease: 0.62 });
  const mBaseTrim = makeInkMat({ color: rOut.trim, rough: 0.98, metal: 0.0, crease: 0.60 });
  const mArmBase = makeInkMat({ color: armTop, rough: 0.98, metal: 0.0, crease: 0.62 });
  const mArmDk   = makeInkMat({ color: armBot, rough: 0.98, metal: 0.0, crease: 0.62 });
  const mRaceFur = (rOut.interact === 'fur_overhang' || rOut.interact === 'frost_mantle')
    ? makeInkMat({ color: rOut.interact === 'frost_mantle' ? '#d8ecfa' : (r.furTop || '#b8c1cf'), rough: 0.99, metal: 0.0, crease: 0.58 })
    : null;
  if (!rig._wBoxGeo) {
    rig._wBoxGeo = new THREE.BoxGeometry(1, 1, 1); rig._wBoxGeo.userData._rsShared = true;
    rig._wCylGeo = new THREE.CylinderGeometry(1, 1, 1, 7); rig._wCylGeo.userData._rsShared = true;
    rig._wPipGeo = new THREE.OctahedronGeometry(0.016, 0); rig._wPipGeo.userData._rsShared = true;
    rig._wHornGeo = new THREE.ConeGeometry(0.015, 0.056, 4); rig._wHornGeo.userData._rsShared = true;
    rig._wRingGeo = new THREE.TorusGeometry(0.046, 0.007, 4, 8); rig._wRingGeo.userData._rsShared = true;
    rig._wSphGeo = new THREE.SphereGeometry(1, 6, 5); rig._wSphGeo.userData._rsShared = true;
  }
  const wBoxGeo = rig._wBoxGeo, wCylGeo = rig._wCylGeo, wPipGeo = rig._wPipGeo, wHornGeo = rig._wHornGeo, wRingGeo = rig._wRingGeo, wSphGeo = rig._wSphGeo;
  const cachedGeo = (k, fn) => {
    const c = rig._geoCache || (rig._geoCache = new Map());
    let g = c.get(k);
    if (!g) {
      g = fn();
      if (c.size < 256) { g.userData._rsShared = true; c.set(k, g); }
    }
    return g;
  };
  const cachedSdfMesh = (k, cageFn, levels, matOpts) => {
    const c = rig._sdfGeoCache || (rig._sdfGeoCache = new Map());
    let geo = c.get(k);
    if (!geo) {
      const m0 = sculptSdfMesh(cageFn(), levels, matOpts);
      if (m0 && m0.geometry && c.size < 256) { m0.geometry.userData._rsShared = true; c.set(k, m0.geometry); }
      return m0;
    }
    const isInkMode = !api || api.curLook === 'ink';
    const matCfg = isInkMode ? { vertexColors: true } : { vertexColors: true, roughness: Math.max(0.94, matOpts.rough ?? 0.95), metalness: 0.0, envMapIntensity: 0.16 };
    if (matOpts.map) matCfg.map = matOpts.map;
    if (matOpts.emissiveMap) { matCfg.emissiveMap = matOpts.emissiveMap; matCfg.emissive = new THREE.Color(0xffffff); matCfg.emissiveIntensity = matOpts.emissiveIntensity ?? 0.85; }
    const baseMat = isInkMode ? new THREE.MeshLambertMaterial(matCfg) : new THREE.MeshStandardMaterial(matCfg);
    const mat = api ? api.applyBorderlandsShader(baseMat, matOpts) : baseMat;
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = !isInkMode;
    if (api && api.curLook === 'ink' && (matOpts.outline ?? 0.014) > 0) mesh.add(makeSmoothOutlineMesh(geo, matOpts.outline ?? 0.014));
    return mesh;
  };
  const bkK = Math.round(bk * 100) + '_' + Math.round(bSc * 100);
  const bootTopC = isUnarmored ? rOut.boot : t.boot;
  const bootR = cachedSdfMesh('bootR|' + bkK + '|' + bootTopC, () => makeLoftCage([{ y: -0.195, rx: 0.096*bk*bSc, rz: 0.116*bSc, zOff: 0.022, sq: 2.9, crease: 2.2 }, { y: -0.128, rx: 0.100*bk*bSc, rz: 0.120*bSc, zOff: 0.024, sq: 2.8 }, { y: -0.064, rx: 0.086*bk*bSc, rz: 0.090*bSc, zOff: 0.005, sq: 2.6 }, { y: 0.018, rx: 0.084*bk*bSc, rz: 0.086*bSc, zOff: 0, sq: 2.5 }], 8), 1, { colTop: bootTopC, colBot: '#18131c', rough: 0.98, metal: 0.0, crease: 0.60, outline: 0.014 });
  const cuffGeo = cachedGeo('cuff_' + bkK, () => new THREE.TorusGeometry(0.084*bk*bSc, 0.014, 6, 12));
  const greaveGeo = cachedGeo('grv_' + bkK, () => new THREE.BoxGeometry(0.112*bk*bSc, 0.088, 0.030));
  const kneeGeo = cachedGeo('knee_' + bkK, () => new THREE.OctahedronGeometry(0.036*bk*bSc, 0));
  const wrapGeo = cachedGeo('wrap_' + bkK, () => new THREE.TorusGeometry(0.086*bk*bSc, 0.012, 5, 10));
  const legFinGeo = cachedGeo('lfin_' + bkK, () => new THREE.ConeGeometry(0.022*bk*bSc, 0.072, 4));
  const decorateArmoredLeg = (legGrp, sideSign) => {
    const legIt = rOut.interact;
    if (curStyle === 'melee') {
      if (curTier >= 1) {
        addG(legGrp, cuffGeo, mTrim, 0, -0.046, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.008);
        addG(legGrp, wrapGeo, mArmDk, 0, -0.116, 0.006, Math.PI * 0.5, 0, 0, 1.02, 1.08, 1, 0);
      }
      if (curTier >= 2) addG(legGrp, greaveGeo, mArmBase, 0, -0.092, 0.094, 0.08, 0, 0, 1, 1, 1, 0.008);
      if (curTier >= 3) addG(legGrp, kneeGeo, mTrim, 0, -0.038, 0.104, 0, 0, 0, 1.08, 1.02, 0.68, 0.006);
      if (curTier >= 4) addG(legGrp, greaveGeo, mArmBase, sideSign * 0.078 * bk * bSc, -0.024, 0.020, 0, sideSign * 1.15, 0, 0.68, 0.72, 0.92, 0.007);
      if (curTier >= 5) addG(legGrp, greaveGeo, mTrim, 0, -0.092, 0.110, 0.08, 0, 0, 0.24, 1.06, 0.65, 0);
      if (curTier >= 6) addG(legGrp, greaveGeo, mTrim, 0, -0.156, 0.106, -0.25, 0, 0, 0.88, 0.36, 1.15, 0);
      if (curTier >= 7) addG(legGrp, kneeGeo, mGem, 0, -0.038, 0.118, 0, 0, 0, 0.62, 0.62, 0.55, 0);
    } else if (curStyle === 'ranged') {
      if (curTier >= 1) {
        addG(legGrp, wrapGeo, mLeath, 0, -0.106, 0.006, Math.PI * 0.5, 0, 0, 1.04, 1.12, 1, 0.006);
        addG(legGrp, cuffGeo, mTrim, 0, -0.048, 0, Math.PI * 0.5, 0, 0, 0.98, 0.98, 1, 0);
      }
      if (curTier >= 2) addG(legGrp, wrapGeo, mArmDk, 0, -0.074, 0.004, Math.PI * 0.5, 0, 0, 1.02, 1.06, 1, 0);
      if (curTier >= 3) addG(legGrp, greaveGeo, mArmBase, 0, -0.096, 0.090, 0.06, 0, 0, 0.72, 0.82, 0.75, 0.007);
      if (curTier >= 4) addG(legGrp, greaveGeo, mLeath, sideSign * 0.088 * bk * bSc, -0.046, 0.014, 0, sideSign * 1.42, 0, 0.52, 0.74, 1.28, 0.006);
      if (curTier >= 5) addG(legGrp, kneeGeo, mArmBase, 0, -0.042, 0.098, 0, 0, 0, 0.92, 0.78, 0.55, 0);
      if (curTier >= 6) addG(legGrp, legFinGeo, mTrim, sideSign * 0.072 * bk * bSc, -0.148, -0.056, -0.85, 0, sideSign * 0.35, 0.75, 0.85, 0.75, 0);
      if (curTier >= 7) addG(legGrp, kneeGeo, mGem, 0, -0.042, 0.110, 0, 0, 0, 0.52, 0.68, 0.45, 0);
    } else {
      if (curTier >= 1) addG(legGrp, cuffGeo, mTrim, 0, -0.052, 0, Math.PI * 0.5, 0, 0, 1.0, 1.0, 0.85, 0.007);
      if (curTier >= 2) addG(legGrp, wrapGeo, mArmDk, 0, -0.118, 0.006, Math.PI * 0.5, 0, 0, 1.06, 1.12, 1.15, 0);
      if (curTier >= 3) addG(legGrp, greaveGeo, mArmBase, 0, -0.096, 0.092, 0.06, 0, 0, 0.44, 0.96, 0.68, 0.006);
      if (curTier >= 4) addG(legGrp, kneeGeo, mGem, 0, -0.044, 0.100, 0, 0, 0, 0.66, 0.88, 0.56, 0);
      if (curTier >= 5) addG(legGrp, wrapGeo, mTrim, 0, -0.086, 0.004, Math.PI * 0.5, 0, 0, 1.12, 1.12, 0.75, 0);
      if (curTier >= 6) addG(legGrp, kneeGeo, mGem, sideSign * 0.088 * bk * bSc, -0.122, 0.014, 0, 0, 0, 0.52, 0.78, 0.52, 0);
      if (curTier >= 7) addG(legGrp, wrapGeo, mGem, 0, -0.058, 0.004, Math.PI * 0.5, 0.16, 0, 1.22, 1.22, 0.62, 0);
    }
    if (legIt === 'frost_mantle') {
      addG(legGrp, cuffGeo, mRaceFur, 0, -0.036, 0, Math.PI * 0.5, 0, 0, 1.08, 1.08, 1.15, 0);
      if (curTier >= 2) addG(legGrp, wPipGeo, curStyle === 'magic' ? mGem : mBaseTrim, sideSign * 0.078 * bk * bSc, -0.072, 0.032, 0, 0, -sideSign * 0.35, 0.95, 1.45, 0.72, 0);
    } else if (mRaceFur) addG(legGrp, cuffGeo, mRaceFur, 0, -0.036, 0, Math.PI * 0.5, 0, 0, 1.12, 1.12, 1.35, 0);
    else if (legIt === 'vine_graft') addG(legGrp, wrapGeo, mBaseTop, 0, -0.088, 0.006, Math.PI * 0.5, 0.24 * sideSign, 0, 1.08, 1.10, 1.0, 0);
    else if (legIt === 'tidal_drape' && curTier >= 2) addG(legGrp, wHornGeo, mBaseTop, sideSign * 0.078 * bk * bSc, -0.086, -0.042, -0.55, 0, -sideSign * 0.62, 0.95, 1.35, 0.42, 0);
    else if (legIt === 'nomad_sash' && curTier >= 2) addG(legGrp, wrapGeo, mBaseTop, 0, -0.092, 0.004, Math.PI * 0.5, -0.22 * sideSign, 0, 1.06, 1.08, 1.15, 0);
    else if (legIt === 'scale_weave' && curTier >= 2) addG(legGrp, legFinGeo, mBaseTrim, sideSign * 0.074 * bk * bSc, -0.088, -0.048, -0.65, 0, -sideSign * 0.52, 0.85, 0.95, 0.55, 0);
    else if (curTier >= 2) addG(legGrp, wrapGeo, mBaseTrim, 0, -0.062, 0.004, Math.PI * 0.5, 0, 0, 1.03, 1.05, 0.80, 0);
  };
  hero.legR = new THREE.Group(); hero.legR.position.set(-legSep, 0.195, 0); hero.legR.scale.set(1.0, 1.0, 1.0); hero.legR.add(bootR);
  if (!isUnarmored) decorateArmoredLeg(hero.legR, -1);
  hero.legL = new THREE.Group(); hero.legL.position.set(legSep, 0.195, 0); hero.legL.scale.set(1.0, 1.0, 1.0); const bootLG = cachedGeo('bootL|' + bkK + '|' + bootTopC, () => mirrorGeoX(bootR.geometry)), bootL = new THREE.Mesh(bootLG, bootR.material); bootL.castShadow = bootL.receiveShadow = true;
  if (curLook === 'ink') bootL.add(makeSmoothOutlineMesh(bootLG, 0.014)); hero.legL.add(bootL);
  if (!isUnarmored) decorateArmoredLeg(hero.legL, 1);
  hero.pelvis.add(hero.legR, hero.legL);
  hero.torso = new THREE.Group(); hero.torso.position.set(0, 0.180, 0); hero.torso.scale.set(1.0, 1.0, 1.0); hero.pelvis.add(hero.torso);
  const torsoRings = isFem ? [{ y: -0.010, rx: 0.236*bk, rz: 0.184, sq: 3.25, crease: 1.8 }, { y: 0.120, rx: 0.222*bk, rz: 0.176, sq: 3.15 }, { y: 0.258, rx: 0.210*bk, rz: 0.168, sq: 3.05 }, { y: 0.332, rx: 0.146*bk, rz: 0.130, sq: 2.50, crease: 1.1 }, { y: 0.362, rx: 0.108*bk, rz: 0.104, sq: 2.20 }] : [{ y: 0.00, rx: 0.246*bk, rz: 0.190, sq: 3.30, crease: 1.8 }, { y: 0.125, rx: 0.236*bk, rz: 0.184, sq: 3.20 }, { y: 0.264, rx: 0.226*bk, rz: 0.176, sq: 3.10 }, { y: 0.336, rx: 0.154*bk, rz: 0.136, sq: 2.55, crease: 1.1 }, { y: 0.366, rx: 0.114*bk, rz: 0.108, sq: 2.25 }];
  const torsoTopC = (isUnarmored && rOut.bareTorso) ? r.skin : rOut.top;
  const torsoBotC = (isUnarmored && rOut.bareTorso) ? r.skinDk : rOut.bot;
  hero.torso.add(cachedSdfMesh('torso|' + (isFem?1:0) + '|' + bkK + '|' + torsoTopC + '|' + torsoBotC, () => makeLoftCage(torsoRings, 8), 2, { colTop: torsoTopC, colBot: torsoBotC, rough: 0.98, metal: 0.0, crease: (isUnarmored && rOut.bareTorso) ? 0.44 : 0.60, outline: 0.014 }));
  const buildRaceBaseOutfit = () => {
    const cut = rOut.cut, wR = (isFem ? 0.228 : 0.238) * bk;
    // Universal racial waist belt/sash foundation + boot cuffs
    addG(hero.torso, cachedGeo('rbelt_' + bkK, () => new THREE.TorusGeometry(wR, 0.018, 7, 16)), mBaseBot, 0, 0.056, 0, Math.PI * 0.5, 0, 0, 1.04, 0.85, 1, 0.008);
    addG(hero.torso, wBoxGeo, mBaseTrim, 0, 0.056, 0.194, 0, 0, 0, 0.064, 0.044, 0.024, 0.006);
    [hero.legR, hero.legL].forEach((lg) => addG(lg, cuffGeo, mBaseTrim, 0, -0.052, 0, Math.PI * 0.5, 0, 0, 0.98, 0.98, 1, 0.007));
    if (cut === 'fur_tunic' || cut === 'jotun_pelts' || cut === 'frost_parka') {
      // Heavy northern tunic hem + fur mantle tufts + diagonal leather strap
      addG(hero.torso, cachedGeo('bo_fhem_' + bkK, () => new THREE.CylinderGeometry(0.224*bk, 0.252*bk, 0.122, 10, 1, true)), mBaseBot, 0, -0.024, 0, 0, 0, 0, 1.02, 1, 0.86, 0.010);
      addG(hero.torso, cachedGeo('bo_ftrim_' + bkK, () => new THREE.TorusGeometry(0.246*bk, 0.012, 6, 16)), mBaseTrim, 0, -0.082, 0, Math.PI * 0.5, 0, 0, 1.02, 0.86, 1, 0.006);
      const mFur = makeInkMat({ color: r.furTop || '#b8c1cf', rough: 0.99, metal: 0.0, crease: 0.58 });
      const furColG = cachedGeo('bo_fcol_' + bkK, () => new THREE.TorusGeometry(0.168 * bk, 0.042 * bk, 8, 16));
      addG(hero.torso, furColG, mFur, 0, 0.298, -0.010, Math.PI * 0.5, 0, 0, 1.12, 0.96, 0.78, 0.008);
      if (isUnarmored) addClump(hero.torso, [[-0.14*bk,0.28,0.13],[0,0.17,0.192],[0.14*bk,0.06,0.14]], [0.020,0.022,0.020], [0.010,0.012,0.010], [0,0.18,0], rOut.bot, rOut.trim, rOut.bot, { rough: 0.98, metal: 0.0, crease: 0.60, outline: 0.007 }, { segs: 4 });
    } else if (cut === 'pirate_coat' || cut === 'clover_coat') {
      // Split tailored frock-coat lapels, open front vest & flared coat tails
      [-1, 1].forEach((s) => {
        addG(hero.torso, wBoxGeo, mBaseTop, s * 0.118 * bk, 0.175, 0.170, -0.04, s * 0.22, -s * 0.08, 0.088*bk, 0.24, 0.028, 0.009);
        addG(hero.torso, wBoxGeo, mBaseTrim, s * 0.076 * bk, 0.175, 0.182, -0.04, s * 0.18, -s * 0.08, 0.022*bk, 0.23, 0.032, 0.005);
        addG(hero.torso, wBoxGeo, mBaseBot, s * 0.155 * bk, -0.028, 0.062, -0.10, s * 0.58, -s * 0.12, 0.115*bk, 0.142, 0.024, 0.009);
      });
      addG(hero.torso, wBoxGeo, mBaseTrim, 0, 0.176, 0.176, -0.04, 0, 0, 0.110*bk, 0.21, 0.018, 0.006);
      addG(hero.torso, wBoxGeo, mBaseTop, 0, -0.032, -0.168, 0.14, 0, 0, 0.23*bk, 0.155, 0.024, 0.009);
    } else if (cut === 'imperial_robe' || cut === 'ash_mantle' || cut === 'petal_tunic' || cut === 'jester_doublet') {
      // High-collar elven/fae tunic, central embroidered panel & split pleated hem
      addG(hero.torso, wBoxGeo, mBaseTrim, 0, 0.176, 0.178, -0.04, 0, 0, 0.096*bk, 0.24, 0.022, 0.007);
      addG(hero.torso, cachedGeo('bo_icol_' + bkK, () => new THREE.CylinderGeometry(0.168*bk, 0.148*bk, 0.078, 10, 1, true, Math.PI * 0.25, Math.PI * 1.5)), mBaseBot, 0, 0.304, -0.012, 0, Math.PI, 0, 1.04, 1, 0.92, 0.008);
      addG(hero.torso, cachedGeo('bo_ihem_' + bkK, () => new THREE.CylinderGeometry(0.216*bk, 0.256*bk, 0.148, 10, 1, true)), mBaseTop, 0, -0.030, 0, 0, 0, 0, 1.02, 1, 0.86, 0.010);
      addG(hero.torso, cachedGeo('bo_itrm_' + bkK, () => new THREE.TorusGeometry(0.248*bk, 0.012, 6, 16)), mBaseTrim, 0, -0.102, 0, Math.PI * 0.5, 0, 0, 1.02, 0.86, 1, 0.006);
    } else if (cut === 'leaf_jerkin' || cut === 'bark_corset' || cut === 'grove_mantle' || cut === 'faun_sash') {
      // Sylvan layered leaf-skirt, diagonal vine sash & shoulder leaf mantle
      if (isFem && rOut.bareTorso) addG(hero.torso, cachedGeo('bo_lbnd_' + bkK, () => new THREE.CylinderGeometry(0.218*bk, 0.226*bk, 0.102, 10, 1, true)), mBaseTop, 0, 0.208, 0, 0, 0, 0, 1.03, 1, 0.85, 0.009);
      if (isUnarmored) addClump(hero.torso, [[-0.14*bk,0.27,0.105],[0,0.17,0.156],[0.14*bk,0.07,0.112]], [0.016,0.017,0.015], [0.009,0.010,0.009], [0,0.18,0], rOut.bot, rOut.top, rOut.trim, { rough: 0.98, metal: 0.0, crease: 0.58, outline: 0.006 }, { segs: 4 });
      addG(hero.torso, cachedGeo('bo_lhem_' + bkK, () => new THREE.CylinderGeometry(0.218 * bk, 0.252 * bk, 0.118, 12, 1, true)), mBaseTop, 0, -0.024, 0, 0, 0, 0, 1.02, 1, 0.86, 0.009);
      addG(hero.torso, cachedGeo('bo_ltrim_' + bkK, () => new THREE.TorusGeometry(0.246 * bk, 0.010, 6, 16)), mBaseTrim, 0, -0.080, 0, Math.PI * 0.5, 0, 0, 1.02, 0.86, 1, 0.006);
      addG(hero.torso, cachedGeo('bo_lcol_' + bkK, () => new THREE.TorusGeometry(0.156 * bk, 0.022 * bk, 6, 16)), mBaseTrim, 0, 0.296, -0.008, Math.PI * 0.5, 0, 0, 1.06, 0.92, 0.78, 0.006);
    } else if (cut === 'war_harness' || cut === 'scale_sarong' || cut === 'magma_wraps') {
      // Bare-chested warrior X-harness / ceremonial torc + draped tribal loin-kilt
      if (isFem) addG(hero.torso, cachedGeo('bo_wbnd_' + bkK, () => new THREE.CylinderGeometry(0.220*bk, 0.228*bk, 0.104, 10, 1, true)), mBaseTop, 0, 0.208, 0, 0, 0, 0, 1.03, 1, 0.85, 0.009);
      [-1, 1].forEach((s) => addClump(hero.torso, [[s*-0.145*bk,0.285,0.125],[0,0.182,0.194],[s*0.145*bk,0.068,0.145]], [0.022,0.024,0.022], [0.010,0.012,0.010], [0,0.18,0], rOut.bot, rOut.top, rOut.trim, { rough: 0.98, metal: 0.0, crease: 0.60, outline: 0.008 }, { segs: 4 }));
      addG(hero.torso, cachedGeo('bo_wtorc_' + bkK, () => new THREE.TorusGeometry(0.156*bk, 0.018, 7, 14)), mBaseTrim, 0, 0.294, 0.010, Math.PI * 0.52, 0, 0, 1.06, 0.90, 1, 0.008);
      const kiltF = cachedSdfMesh('kilt|' + bkK + '|' + rOut.top + '|' + rOut.bot, () => makePlateCage(0.175*bk, 0.142*bk, 0.165, 0.22*bk, 0.016, 0.014, 0.024, rOut.top, rOut.bot), 1, { rough: 0.98, metal: 0.0, crease: 0.60, outline: 0.010 });
      kiltF.position.set(0, -0.024, 0.182); kiltF.rotation.x = -0.12; hero.torso.add(kiltF);
      const kiltB = new THREE.Mesh(kiltF.geometry, kiltF.material); kiltB.position.set(0, -0.024, -0.178); kiltB.rotation.set(-0.10, Math.PI, 0);
      if (curLook === 'ink') kiltB.add(makeSmoothOutlineMesh(kiltF.geometry, 0.010)); hero.torso.add(kiltB);
    } else if (cut === 'oni_haori' || cut === 'nomad_vest' || cut === 'mane_kilt' || cut === 'drake_sash' || cut === 'wing_tabard' || cut === 'wave_drape') {
      // Draped martial/nomad/coastal tabard, knotted sash cord & asymmetric shoulder wrap
      addG(hero.torso, cachedGeo('bo_osash_' + bkK, () => new THREE.TorusGeometry(wR * 1.03, 0.024, 7, 16)), mBaseTrim, 0, 0.062, 0, Math.PI * 0.5, 0, 0, 1.04, 0.86, 1, 0.009);
      addG(hero.torso, wSphGeo, mBaseTrim, 0, 0.062, -0.204, 0, 0, 0, 0.052, 0.033, 0.031, 0.008);
      const tabF = cachedSdfMesh('tab|' + bkK + '|' + rOut.top + '|' + rOut.bot, () => makePlateCage(0.156*bk, 0.118*bk, 0.172, 0.22*bk, 0.015, 0.014, 0.024, rOut.top, rOut.bot), 1, { rough: 0.98, metal: 0.0, crease: 0.60, outline: 0.010 });
      tabF.position.set(0, -0.026, 0.184); tabF.rotation.x = -0.12; hero.torso.add(tabF);
      addG(hero.torso, cachedGeo('bo_ocol_' + bkK, () => new THREE.TorusGeometry(0.168*bk, 0.018, 7, 14)), mBaseBot, 0, 0.292, 0.008, Math.PI * 0.52, 0, 0.16, 1.06, 0.90, 1, 0.008);
    } else {
      // Forge/tinker/mason/bog/scrap utilitarian tunic, apron/pouches & riveted collar
      const apr = cachedSdfMesh('apr|' + bkK + '|' + rOut.bot, () => makePlateCage(0.168*bk, 0.156*bk, 0.245, 0.22*bk, 0.016, 0.014, 0.020, rOut.bot, '#1a1614'), 1, { rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.010 });
      apr.position.set(0, 0.062, 0.182); apr.rotation.x = -0.06; hero.torso.add(apr);
      [-1, 1].forEach((s) => addG(hero.torso, wBoxGeo, mBaseBot, s * 0.194 * bk, 0.048, 0.098, 0, s * 0.52, 0, 0.062, 0.068, 0.044, 0.008));
      addG(hero.torso, cachedGeo('bo_ucol_' + bkK, () => new THREE.TorusGeometry(0.160*bk, 0.017, 7, 14)), mBaseTrim, 0, 0.290, 0.010, Math.PI * 0.52, 0, 0, 1.06, 0.90, 1, 0.008);
    }
    // Per-race unique base silhouette & prop accent (all 28 cuts distinct)
    if (cut === 'fur_tunic') {
      addG(hero.torso, wRingGeo, mBaseTrim, 0, 0.185, 0.198, 0, 0, 0, 0.65, 0.65, 0.8, 0);
      [-0.08, 0.08].forEach((tx) => addG(hero.torso, wBoxGeo, mBaseTrim, tx * bk, 0.012, 0.196, -0.08, 0, 0, 0.026, 0.072, 0.014, 0));
    } else if (cut === 'jotun_pelts') {
      [-1, 1].forEach((s) => addG(hero.torso, wHornGeo, mBaseTrim, s * 0.145 * bk, 0.312, 0.135, 0.35, 0, -s * 0.55, 1.05, 1.15, 0.85, 0));
    } else if (cut === 'frost_parka') {
      addG(hero.torso, wPipGeo, mBaseTrim, 0, 0.275, 0.165, 0, 0, 0, 1.45, 1.75, 0.85, 0);
      [-0.10, 0, 0.10].forEach((fx) => addG(hero.torso, wPipGeo, mBaseTrim, fx * bk, -0.076, 0.196, 0, 0, 0, 0.72, 0.92, 0.55, 0));
    } else if (cut === 'pirate_coat') {
      addG(hero.torso, wCylGeo, mDark, 0.178 * bk, 0.052, 0.118, 0.45, 0.35, 0.25, 0.016, 0.092, 0.016, 0);
      [-0.045, 0.045].forEach((bx) => [0.22, 0.14].forEach((by) => addG(hero.torso, wSphGeo, mBaseTrim, bx * bk, by, 0.190, 0, 0, 0, 0.011, 0.011, 0.008, 0)));
    } else if (cut === 'clover_coat') {
      [[-0.014, 0.236], [0.014, 0.236], [0, 0.254]].forEach(([cx, cy]) => addG(hero.torso, wSphGeo, mBaseTrim, cx, cy, 0.190, 0, 0, 0, 0.014, 0.014, 0.009, 0));
      addG(hero.torso, wBoxGeo, mBaseTrim, 0, 0.155, 0.188, 0, 0, 0, 0.018, 0.125, 0.010, 0);
    } else if (cut === 'imperial_robe') {
      [-0.48, 0, 0.48].forEach((rz) => addG(hero.torso, wHornGeo, mBaseTrim, Math.sin(rz) * 0.072 * bk, 0.278, 0.158, 0.22, 0, -rz, 0.85, 0.95, 0.45, 0));
    } else if (cut === 'ash_mantle') {
      addG(hero.torso, wBoxGeo, mBaseBot, -0.115 * bk, 0.165, -0.184, 0.16, 0.15, 0.18, 0.088 * bk, 0.245, 0.018, 0);
      addG(hero.torso, wPipGeo, mBaseTrim, -0.095 * bk, 0.272, 0.158, 0, 0, 0, 1.15, 1.35, 0.72, 0);
    } else if (cut === 'petal_tunic') {
      [-1, 1].forEach((s) => addG(hero.torso, wHornGeo, mBaseTrim, s * 0.168 * bk, 0.265, -0.152, -0.45, 0, -s * 0.72, 1.35, 1.55, 0.35, 0));
    } else if (cut === 'jester_doublet') {
      for (let i = 0; i < 5; i++) { const a = -1.1 + i * 0.55; addG(hero.torso, wSphGeo, mBaseTrim, Math.sin(a) * 0.165 * bk, 0.278, Math.cos(a) * 0.152, 0, 0, 0, 0.018, 0.018, 0.018, 0); }
    } else if (cut === 'leaf_jerkin') {
      addG(hero.torso, wRingGeo, mBaseBot, 0, 0.304, -0.028, Math.PI * 0.42, 0, 0, 3.65 * bk, 3.10, 1.55, 0);
    } else if (cut === 'bark_corset') {
      [-1, 1].forEach((s) => addG(hero.torso, wSphGeo, mBaseTrim, s * 0.132 * bk, 0.262, 0.148, 0, 0, 0, 0.026, 0.026, 0.020, 0));
      [-0.042, 0.042].forEach((rx) => addG(hero.torso, wBoxGeo, mBaseBot, rx * bk, 0.168, 0.188, -0.04, 0, 0, 0.014, 0.155, 0.014, 0));
    } else if (cut === 'grove_mantle') {
      addG(hero.torso, wPipGeo, mBaseTrim, 0, 0.178, 0.204, 0, 0, 0, 1.35, 1.65, 0.72, 0);
      [-0.12, 0.12].forEach((bx) => addG(hero.torso, wSphGeo, mBaseTrim, bx * bk, 0.056, 0.175, 0, 0, 0, 0.020, 0.020, 0.018, 0));
    } else if (cut === 'faun_sash') {
      [0, 1, 2].forEach((pi) => addG(hero.torso, wCylGeo, mBaseTrim, (0.172 + pi * 0.016) * bk, 0.048 - pi * 0.008, 0.105, 0, 0, -0.18, 0.007, 0.072 - pi * 0.012, 0.007, 0));
    } else if (cut === 'war_harness') {
      addG(hero.torso, wHornGeo, mBaseTrim, 0, 0.184, 0.204, Math.PI * 0.5, 0, 0, 1.15, 0.72, 1.15, 0);
      [-1, 1].forEach((s) => addG(hero.torso, wHornGeo, mBaseTrim, s * 0.115 * bk, 0.268, 0.162, 0.35, 0, -s * 0.35, 0.72, 0.78, 0.72, 0));
    } else if (cut === 'scale_sarong') {
      addG(hero.torso, wRingGeo, mBaseTrim, 0, 0.228, 0.188, 0, 0, 0, 0.92, 0.92, 0.92, 0);
      addG(hero.torso, wPipGeo, mBaseTrim, 0, 0.228, 0.194, 0, 0, 0, 1.15, 1.15, 0.65, 0);
    } else if (cut === 'magma_wraps') {
      addG(hero.torso, wPipGeo, mGem, 0, 0.196, 0.196, 0, 0, 0, 1.45, 1.65, 0.85, 0);
      [-1, 1].forEach((s) => addG(hero.torso, wHornGeo, mDark, s * 0.165 * bk, 0.295, 0.055, 0.15, 0, -s * 0.65, 0.92, 1.08, 0.72, 0));
    } else if (cut === 'oni_haori') {
      [-1, 1].forEach((s) => addG(hero.torso, wBoxGeo, mBaseTrim, s * 0.058 * bk, 0.032, -0.206, 0.22, 0, s * 0.32, 0.028, 0.112, 0.014, 0));
      addG(hero.torso, wRingGeo, mBaseTrim, 0, 0.222, 0.186, 0, 0, 0, 0.72, 0.55, 0.85, 0);
    } else if (cut === 'nomad_vest') {
      [-1, 1].forEach((s) => addG(hero.torso, wBoxGeo, mBaseTrim, s * 0.165 * bk, -0.015, 0.112, -0.10, s * 0.45, -s * 0.12, 0.030, 0.118, 0.012, 0));
      addG(hero.torso, wPipGeo, mBaseTrim, 0, 0.268, 0.164, 0, 0, 0, 1.12, 1.12, 0.65, 0);
    } else if (cut === 'mane_kilt') {
      const mMane = makeInkMat({ color: r.furTop || '#a65421', rough: 0.99, metal: 0.0, crease: 0.58 });
      addG(hero.torso, cachedGeo('bo_mcol_' + bkK, () => new THREE.TorusGeometry(0.168 * bk, 0.042 * bk, 8, 16)), mMane, 0, 0.298, -0.010, Math.PI * 0.5, 0, 0, 1.12, 0.96, 0.78, 0.007);
    } else if (cut === 'drake_sash') {
      [0.258, 0.192, 0.126].forEach((dy) => addG(hero.torso, wHornGeo, mBaseTrim, 0, dy, -0.182, -Math.PI * 0.42, 0, 0, 0.92, 1.05, 0.55, 0));
    } else if (cut === 'wing_tabard') {
      [-1, 1].forEach((s) => addG(hero.torso, wHornGeo, mBaseTrim, s * 0.168 * bk, 0.285, -0.135, -0.35, 0, -s * 0.68, 1.15, 1.65, 0.35, 0));
    } else if (cut === 'wave_drape') {
      [-0.08, -0.04, 0, 0.04, 0.08].forEach((px, pi) => addG(hero.torso, wSphGeo, mBaseTrim, px * bk, 0.278 - Math.abs(pi - 2) * 0.008, 0.162, 0, 0, 0, 0.015, 0.015, 0.012, 0));
      [-1, 1].forEach((s) => addG(hero.torso, wHornGeo, mBaseTop, s * 0.196 * bk, -0.012, 0.055, -0.12, 0, -s * 0.42, 1.10, 1.65, 0.38, 0));
    } else if (cut === 'forge_tunic') {
      addG(hero.torso, wBoxGeo, mBaseTrim, 0, 0.056, 0.204, 0, 0, 0, 0.076, 0.052, 0.022, 0);
      [-0.115, 0.115].forEach((sx) => addG(hero.torso, wBoxGeo, mBaseTrim, sx * bk, 0.228, 0.178, -0.05, 0, 0, 0.024, 0.135, 0.016, 0));
    } else if (cut === 'tinker_vest') {
      addG(hero.torso, wRingGeo, mBaseTrim, 0.078 * bk, 0.218, 0.192, 0, 0, 0, 0.68, 0.68, 0.85, 0);
      addG(hero.torso, wCylGeo, mGem, -0.175 * bk, 0.048, 0.118, 0, 0, 0.18, 0.016, 0.058, 0.016, 0);
    } else if (cut === 'scrap_rig') {
      addG(hero.torso, wBoxGeo, mBaseTrim, -0.162 * bk, 0.272, 0.045, 0, 0, 0.38, 0.088 * bk, 0.032, 0.112, 0);
      addG(hero.torso, wRingGeo, mBaseTrim, 0.165 * bk, 0.048, 0.112, 0, 0.52, 0, 0.58, 0.58, 0.72, 0);
    } else if (cut === 'stone_apron') {
      [-1, 1].forEach((s) => addG(hero.torso, wBoxGeo, mBaseTop, s * 0.165 * bk, 0.278, 0.022, 0, 0, -s * 0.24, 0.082 * bk, 0.034, 0.115, 0));
      addG(hero.torso, wPipGeo, mBaseTrim, 0, 0.125, 0.198, 0, 0, 0, 1.35, 1.35, 0.85, 0);
    } else if (cut === 'tattered_smock') {
      [-0.10, -0.03, 0.04, 0.11].forEach((rx) => addG(hero.torso, wHornGeo, mBaseTrim, rx * bk, 0.282, 0.155, 0.42, 0, 0, 0.52, 0.68, 0.52, 0));
    } else if (cut === 'bog_poncho') {
      addG(hero.torso, wPipGeo, mGem, 0.182 * bk, 0.035, 0.115, 0, 0, 0, 1.25, 1.55, 1.25, 0);
      addG(hero.torso, wRingGeo, mBaseBot, 0, 0.296, -0.022, Math.PI * 0.44, 0, 0, 3.60 * bk, 3.15, 1.65, 0);
    }
  };
  buildRaceBaseOutfit();
  if (!isUnarmored) {
    const wR = (isFem ? 0.228 : 0.238) * bk;
    const tBeltGeo = cachedGeo('tbelt_' + bkK, () => new THREE.TorusGeometry(wR * 1.01, 0.020, 6, 14));
    const tCollarGeo = cachedGeo('tcol_' + bkK, () => new THREE.TorusGeometry(0.162*bk, 0.021, 6, 12));
    const tPlateGeo = cachedGeo('tplt_' + bkK, () => new THREE.BoxGeometry(0.104*bk, 0.108, 0.028));
    const tNodeGeo = cachedGeo('tnod', () => new THREE.OctahedronGeometry(0.020, 0));
    const tFinGeo = cachedGeo('tfin_' + bkK, () => new THREE.ConeGeometry(0.034*bk, 0.165, 4));
    const tRingGeo = cachedGeo('trng_' + bkK, () => new THREE.TorusGeometry(0.046*bk, 0.009, 6, 12));
    const tPeltGeo = cachedGeo('tplt2_' + bkK, () => new THREE.SphereGeometry(0.044*bk, 6, 5));
    if (curStyle === 'melee') {
      if (curTier >= 1) {
        const chestM = cachedSdfMesh('chest|' + (isFem?1:0) + '|' + bkK, () => makePlateCage((isFem?0.204:0.218)*bk, (isFem?0.190:0.204)*bk, 0.186, 0.20*bk, 0.025, 0.018, 0.024, '#ffffff', '#c8c2ba'), 1, { map: plateTex, rough: 0.98, metal: 0.0, crease: 0.64, outline: 0.012 });
        chestM.position.set(0, 0.186, 0.196); chestM.rotation.x = -0.06; hero.torso.add(chestM);
        const backM = new THREE.Mesh(chestM.geometry, chestM.material); backM.position.set(0, 0.186, -0.186); backM.rotation.set(-0.04, Math.PI, 0);
        if (curLook === 'ink') backM.add(makeSmoothOutlineMesh(chestM.geometry, 0.012)); hero.torso.add(backM);
        addG(hero.torso, tBeltGeo, mArmDk, 0, 0.072, 0, Math.PI * 0.5, 0, 0, 1.04, 0.85, 1, 0.009);
      }
      if (curTier >= 2) {
        addG(hero.torso, tCollarGeo, mTrim, 0, 0.292, 0.012, Math.PI * 0.52, 0, 0, 1.06, 0.92, 1, 0.009);
        addG(hero.torso, tPlateGeo, mTrim, 0, 0.072, 0.200, 0, 0, 0, 0.80, 0.54, 1.12, 0.008);
      }
      if (curTier >= 3) [-1, 1].forEach((s) => {
        addG(hero.torso, tPlateGeo, mArmBase, s * 0.218 * bk, 0.002, 0.064, 0, s * 0.84, -s * 0.20, 1, 1, 1, 0.009);
        addG(hero.torso, tPlateGeo, mTrim, s * 0.226 * bk, -0.042, 0.064, 0, s * 0.84, -s * 0.20, 1.02, 0.22, 1.12, 0.006);
      });
      if (curTier >= 4) {
        addG(hero.torso, tNodeGeo, mGem, 0, 0.188, 0.236, 0, 0, 0, 1.15, 1.15, 0.9, 0.006);
        addG(hero.torso, tPlateGeo, mTrim, 0, 0.188, -0.212, 0, 0, 0, 0.42, 1.68, 0.95, 0.007);
      }
      if (curTier >= 5) {
        const fTas = cachedSdfMesh('ftas|' + (isFem?1:0) + '|' + bkK, () => makePlateCage((isFem?0.124:0.144)*bk, (isFem?0.090:0.106)*bk, 0.118, 0.20*bk, 0.016, 0.014, 0.022, '#ffffff', '#c8c2ba'), 1, { map: plateTex, rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.010 });
        fTas.position.set(0, -0.006, 0.190); fTas.rotation.x = -0.18; hero.torso.add(fTas);
        addG(hero.torso, tFinGeo, mTrim, 0, 0.200, 0.228, Math.PI, 0, 0, 1.65, 0.68, 0.42, 0.008);
      }
      if (curTier >= 6) {
        addG(hero.torso, cachedGeo('mcol6_' + bkK, () => new THREE.CylinderGeometry(0.182*bk, 0.156*bk, 0.082, 8, 1, true, Math.PI * 0.28, Math.PI * 1.44)), mArmBase, 0, 0.308, -0.016, 0, Math.PI, 0, 1.06, 1, 0.92, 0.009);
        [-1, 1].forEach((s) => addG(hero.torso, tPlateGeo, mTrim, s * 0.088 * bk, 0.226, 0.222, 0, s * 0.36, -s * 0.22, 0.68, 0.18, 0.85, 0.005));
      }
      if (curTier >= 7) {
        [-1, 1].forEach((s) => addG(hero.torso, tFinGeo, mTrim, s * 0.145 * bk, 0.292, -0.178, -0.35, 0, -s * 0.52, 1.05, 1.32, 0.42, 0.008));
        addG(hero.torso, tRingGeo, mGem, 0, 0.188, 0.212, 0, 0, 0, 1, 1, 1, 0.005);
      }
    } else if (curStyle === 'ranged') {
      if (curTier >= 1) {
        const jerkM = cachedSdfMesh('jerk|' + (isFem?1:0) + '|' + bkK, () => makePlateCage((isFem?0.196:0.210)*bk, (isFem?0.188:0.202)*bk, 0.184, 0.20*bk, 0.020, 0.015, 0.022, '#ffffff', '#c8c2ba'), 1, { map: plateTex, rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.012 });
        jerkM.position.set(0, 0.184, 0.194); jerkM.rotation.x = -0.06; hero.torso.add(jerkM);
        const jBack = new THREE.Mesh(jerkM.geometry, jerkM.material); jBack.position.set(0, 0.184, -0.184); jBack.rotation.set(-0.04, Math.PI, 0);
        if (curLook === 'ink') jBack.add(makeSmoothOutlineMesh(jerkM.geometry, 0.011)); hero.torso.add(jBack);
        addG(hero.torso, tBeltGeo, mLeath, 0, 0.070, 0, Math.PI * 0.5, 0, 0, 1.04, 0.85, 1, 0.009);
      }
      if (curTier >= 2) {
        addClump(hero.torso, [[-0.145*bk,0.278,0.146],[0,0.182,0.220],[0.145*bk,0.078,0.164]], [0.020,0.022,0.020], [0.010,0.012,0.010], [0,0.18,0], '#2e1d14', '#5c3c28', '#2e1d14', { rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.008 }, { segs: 4 });
        [-1, 1].forEach((s) => addG(hero.torso, tPlateGeo, mLeath, s * 0.198 * bk, 0.056, 0.106, 0, s * 0.52, 0, 0.65, 0.68, 1.65, 0.008));
      }
      if (curTier >= 3) {
        [-1, 1].forEach((s) => addG(hero.torso, tPlateGeo, mArmBase, s * 0.208 * bk, -0.004, 0.088, -0.10, s * 0.68, -s * 0.16, 0.90, 1.0, 0.92, 0.009));
        [-0.072, 0, 0.072].forEach((sx, idx) => addG(hero.torso, tNodeGeo, mTrim, sx * bk, 0.228 - idx * 0.048, 0.228 + (idx === 1 ? 0.008 : -0.010), 0, 0, 0, 0.72, 0.72, 0.50, 0.005));
      }
      if (curTier >= 4) {
        addG(hero.torso, tCollarGeo, mArmDk, 0, 0.292, 0.010, Math.PI * 0.52, 0, 0, 1.05, 0.92, 1, 0.009);
        addG(hero.torso, tNodeGeo, mGem, 0, 0.184, 0.234, 0, 0, 0, 1.0, 1.0, 0.85, 0.006);
      }
      if (curTier >= 5) {
        addG(hero.torso, cachedGeo('rcol5_' + bkK, () => new THREE.CylinderGeometry(0.182*bk, 0.158*bk, 0.086, 8, 1, true, Math.PI * 0.26, Math.PI * 1.48)), mArmBase, 0, 0.304, -0.014, 0, Math.PI, 0, 1.05, 1, 0.92, 0.009);
        [-0.072, 0.072].forEach((sx, idx) => addG(hero.torso, tNodeGeo, mGem, sx * bk, 0.228 - idx * 0.096, 0.232, 0, 0, 0, 0.72, 0.92, 0.60, 0.005));
      }
      if (curTier >= 6) [-1, 1].forEach((s) => addG(hero.torso, tPlateGeo, mTrim, s * 0.132 * bk, 0.256, -0.178, -0.18, s * 0.35, -s * 0.42, 0.40, 1.72, 0.72, 0.007));
      if (curTier >= 7) [-1, 1].forEach((s) => addG(hero.torso, tFinGeo, mGem, s * 0.168 * bk, 0.312, -0.182, -0.25, 0, -s * 0.62, 0.80, 1.08, 0.45, 0.006));
    } else {
      if (curTier >= 1) {
        addG(hero.torso, tPlateGeo, mTrim, 0, 0.176, 0.204, -0.05, 0, 0, 1.12, 2.20, 0.98, 0.009);
        addG(hero.torso, tPlateGeo, mArmDk, 0, 0.176, 0.210, -0.05, 0, 0, 0.70, 2.02, 1.12, 0.006);
        addG(hero.torso, tBeltGeo, mTrim, 0, 0.070, 0, Math.PI * 0.5, 0, 0, 1.04, 0.85, 1, 0.009);
      }
      if (curTier >= 2) {
        addG(hero.torso, tCollarGeo, mTrim, 0, 0.292, 0.008, Math.PI * 0.52, 0, 0, 1.06, 0.90, 1, 0.008);
        const mSash = cachedSdfMesh('msash|' + bkK + '|' + armBot, () => makePlateCage(0.112*bk, 0.088*bk, 0.152, 0.22*bk, 0.014, 0.014, 0.022, armBot, '#140f1c'), 1, { rough: 0.98, metal: 0.0, crease: 0.62, outline: 0.010 });
        mSash.position.set(0, -0.022, 0.214); mSash.rotation.x = -0.14; hero.torso.add(mSash);
      }
      if (curTier >= 3) {
        addG(hero.torso, cachedGeo('mgcol3_' + bkK, () => new THREE.CylinderGeometry(0.186*bk, 0.152*bk, 0.118, 8, 1, true, Math.PI * 0.24, Math.PI * 1.52)), mArmDk, 0, 0.298, -0.018, 0, Math.PI, 0, 1.05, 1, 0.92, 0.010);
        addG(hero.torso, tPlateGeo, mArmBase, 0, 0.174, -0.196, 0.04, 0, 0, 1.10, 2.22, 0.92, 0.009);
      }
      if (curTier >= 4) {
        addG(hero.torso, tNodeGeo, mGem, 0, 0.186, 0.234, 0, 0, 0, 1.12, 1.28, 0.85, 0.006);
        addG(hero.torso, tBeltGeo, mTrim, 0, -0.106, 0, Math.PI * 0.5, 0, 0, 1.10, 0.88, 0.72, 0.007);
      }
      if (curTier >= 5) [-0.056, 0.056].forEach((rx) => addG(hero.torso, tNodeGeo, mGem, rx * bk, 0.122, 0.224, 0, 0, 0, 0.72, 1.25, 0.60, 0.005));
      if (curTier >= 6) [-1, 1].forEach((s) => addG(hero.torso, tNodeGeo, mGem, s * 0.195 * bk, 0.312, -0.155, 0, 0, -s * 0.22, 0.95, 2.15, 0.95, 0.006));
      if (curTier >= 7) addG(hero.torso, cachedGeo('mghalo7_' + bkK, () => new THREE.TorusGeometry(0.225*bk, 0.015, 6, 16)), mGem, 0, 0.285, -0.192, 0.14, 0, 0, 1, 1, 1, 0.007);
    }
    // Unique Race x Style x Tier Armor Interaction layered onto each race's base outfit
    const torsoIt = rOut.interact, mAcc = curTier >= 5 ? mGem : mBaseTrim;
    if (torsoIt === 'frost_mantle') {
      const fMat = curTier >= 5 ? mGem : mBaseTrim;
      [-1, 0, 1].forEach((s) => addG(hero.torso, wPipGeo, fMat, s * 0.125 * bk, 0.304 - Math.abs(s) * 0.014, 0.158 - Math.abs(s) * 0.025, 0.22, 0, -s * 0.38, 1.15, 1.85, 0.72, 0));
      if (curTier >= 3) [-1, 1].forEach((s) => addG(hero.torso, wHornGeo, curStyle === 'ranged' ? mBaseTrim : fMat, s * 0.188 * bk, 0.315, -0.055, -0.22, 0, -s * 0.55, 0.95, 1.45, 0.72, 0));
      if (curTier >= 6 && curStyle === 'magic') addG(hero.torso, tCollarGeo, mGem, 0, 0.336, -0.02, Math.PI * 0.48, 0, 0, 1.14, 0.98, 0.62, 0);
    } else if (mRaceFur) {
      const fSc = 1 + Math.min(curTier, 7) * 0.025, fRad = curStyle === 'melee' ? 0.174 : 0.166;
      addG(hero.torso, cachedGeo('rfcol_' + bkK, () => new THREE.TorusGeometry(0.168 * bk, 0.036 * bk, 8, 16)), mRaceFur, 0, 0.306, -0.008, Math.PI * 0.5, 0, 0, (fRad / 0.168) * 1.10 * fSc, 0.96 * fSc, 0.78 * fSc, 0.007);
      if (curTier >= 3) [-1, 1].forEach((s) => addG(hero.torso, curStyle === 'melee' ? tFinGeo : tNodeGeo, curStyle === 'magic' ? mGem : mTrim, s * 0.135 * bk, 0.286, 0.168, curStyle === 'melee' ? 0.32 : 0, 0, -s * 0.35, curStyle === 'melee' ? 0.55 : 0.9, curStyle === 'melee' ? 0.34 : 1.0, 0.7, 0));
      if (curTier >= 6 && curStyle === 'magic') addG(hero.torso, tCollarGeo, mGem, 0, 0.332, -0.02, Math.PI * 0.48, 0, 0, 1.12, 0.98, 0.65, 0);
    } else if (torsoIt === 'coat_split') {
      [-1, 1].forEach((s) => {
        addG(hero.torso, tPlateGeo, mBaseTop, s * 0.148 * bk, 0.180, 0.184, -0.05, s * 0.34, -s * 0.10, curStyle === 'melee' ? 0.62 : 0.50, 2.02, 0.75, 0.007);
        addG(hero.torso, tPlateGeo, curStyle === 'magic' ? mAcc : mBaseTrim, s * 0.118 * bk, 0.180, 0.194, -0.05, s * 0.30, -s * 0.10, 0.16, 1.98, 0.65, 0);
        if (curTier >= 3) addG(hero.torso, curStyle === 'ranged' ? tRingGeo : tNodeGeo, mAcc, s * 0.124 * bk, 0.215, 0.204, 0, 0, 0, 0.72, 0.72, 0.55, 0);
      });
    } else if (torsoIt === 'vine_graft') {
      if (curTier <= 0) addClump(hero.torso, [[-0.16*bk,0.28,0.14],[0,0.16,0.212],[0.16*bk,0.04,0.15]], [0.018,0.022,0.018], [0.010,0.012,0.010], [0,0.18,0], rOut.bot, rOut.top, rOut.trim, { rough: 0.98, metal: 0.0, crease: 0.58, outline: 0.007 }, { segs: 4 });
      if (curTier >= 3) [-1, 1].forEach((s) => addG(hero.torso, tFinGeo, curStyle === 'magic' ? mAcc : (curStyle === 'melee' ? mArmBase : mBaseTop), s * 0.192 * bk, 0.305, 0.06, 0.2, 0, -s * 0.85, 1.15, 0.62, 0.38, 0.007));
      if (curTier >= 5) [-0.08, 0.08].forEach((sx) => addG(hero.torso, curStyle === 'melee' ? tFinGeo : tNodeGeo, curStyle === 'magic' ? mGem : mBaseTrim, sx * bk, 0.225, 0.210, curStyle === 'melee' ? 0.3 : 0, 0, 0, 0.72, curStyle === 'melee' ? 0.40 : 0.82, 0.65, 0));
    } else if (torsoIt === 'scale_weave') {
      const scCount = curTier >= 5 ? 4 : 3, scMat = curStyle === 'magic' ? mGem : (curStyle === 'melee' ? mTrim : mBaseTrim);
      for (let i = 0; i < scCount; i++) addG(hero.torso, tFinGeo, i === 0 && curTier >= 4 ? mAcc : scMat, 0, 0.268 - i * 0.056, -0.190, -Math.PI * (curStyle === 'ranged' ? 0.34 : 0.44), 0, 0, curStyle === 'melee' ? 0.92 : 0.72, 0.48, 0.55, 0.006);
      if (curTier >= 3) [-1, 1].forEach((s) => addG(hero.torso, tPlateGeo, mBaseTop, s * 0.138 * bk, 0.135, 0.186, -0.05, s * 0.48, -s * 0.18, 0.46, 0.42, 0.72, 0));
    } else if (torsoIt === 'war_straps') {
      [-1, 1].forEach((s) => addClump(hero.torso, [[s*-0.155*bk,0.285,0.135],[0,0.182,0.212],[s*0.155*bk,0.068,0.152]], [0.018,0.020,0.018], [0.009,0.011,0.009], [0,0.18,0], '#2a1c14', curStyle === 'magic' ? trimHex : rOut.trim, '#2a1c14', { rough: 0.98, metal: 0.0, crease: 0.60, outline: 0.007 }, { segs: 4 }));
      if (curTier >= 3) [-1, 1].forEach((s) => addG(hero.torso, curStyle === 'ranged' ? tPlateGeo : tFinGeo, curStyle === 'magic' ? mAcc : mBaseTrim, s * 0.118 * bk, 0.278, 0.178, curStyle === 'ranged' ? 0 : 0.35, 0, -s * 0.4, 0.52, curStyle === 'ranged' ? 0.56 : 0.38, 0.55, 0));
    } else if (torsoIt === 'feather_crest') {
      [-1, 1].forEach((s) => {
        addG(hero.torso, tFinGeo, curStyle === 'melee' ? mArmBase : mBaseTop, s * 0.188 * bk, 0.305, -0.06, -0.25, 0, -s * 0.78, 1.05, 0.82, 0.32, 0.007);
        if (curTier >= 3) addG(hero.torso, tFinGeo, curStyle === 'magic' ? mGem : mAcc, s * 0.205 * bk, 0.325, -0.11, -0.35, 0, -s * 0.62, 0.90, 0.95, 0.30, 0);
      });
    } else if (torsoIt === 'oni_cord') {
      addG(hero.torso, tBeltGeo, mBaseTrim, 0, 0.076, 0, Math.PI * 0.5, 0.08, 0, 1.06, 0.88, 1.15, 0.007);
      if (curTier >= 3) [-0.075, 0, 0.075].forEach((bx) => addG(hero.torso, tPeltGeo, curStyle === 'magic' ? mGem : (curStyle === 'melee' ? mTrim : mBaseTrim), bx * bk, 0.285, 0.170, 0, 0, 0, 0.46, 0.46, 0.46, 0));
      if (curTier >= 5) addG(hero.torso, tRingGeo, mAcc, 0, 0.076, -0.206, 0, 0, 0, 1.15, 1.15, 1, 0);
    } else if (torsoIt === 'nomad_sash') {
      addG(hero.torso, wBoxGeo, mBaseTop, 0, 0.168, 0.204, -0.05, 0, 0.58, 0.044 * bk, 0.245, 0.014, 0);
      if (curTier >= 3) [-1, 1].forEach((s) => addG(hero.torso, wRingGeo, curStyle === 'magic' ? mGem : mBaseTrim, s * 0.168 * bk, 0.046, 0.125, 0, s * 0.45, 0, 0.68, 0.68, 0.85, 0));
      if (curTier >= 5) addG(hero.torso, wPipGeo, mAcc, 0, 0.245, 0.206, 0, 0, 0, 1.05, 1.25, 0.65, 0);
    } else if (torsoIt === 'tidal_drape') {
      [-1, 1].forEach((s) => addG(hero.torso, wHornGeo, curStyle === 'magic' ? mAcc : mBaseTop, s * 0.178 * bk, 0.295, 0.04, 0.22, 0, -s * 0.78, 1.15, 1.55, 0.35, 0));
      if (curTier >= 3) [-0.055, 0, 0.055].forEach((px) => addG(hero.torso, wSphGeo, curStyle === 'melee' ? mTrim : mAcc, px * bk, 0.278, 0.182, 0, 0, 0, 0.016, 0.016, 0.014, 0));
      if (curTier >= 5) addG(hero.torso, wRingGeo, mGem, 0, 0.185, -0.194, 0.12, 0, 0, 1.35, 1.35, 0.85, 0);
    } else if (torsoIt === 'arcane_filigree') {
      [-1, 1].forEach((s) => addG(hero.torso, tRingGeo, curStyle === 'melee' ? mTrim : mAcc, s * 0.138 * bk, 0.298, 0.06, 0.15, s * 0.3, -s * 0.35, 1.18, 1.18, 1, 0));
      if (curTier >= 3 && curStyle === 'ranged') addG(hero.torso, tPlateGeo, mBaseTop, 0, -0.020, -0.188, 0.18, 0, 0, 1.18, 1.38, 0.62, 0.006);
      if (curTier >= 5) addG(hero.torso, tCollarGeo, mGem, 0, 0.335, -0.125, -0.25, 0, 0, 0.90, 0.90, 0.65, 0);
    } else {
      [-0.105, 0.105].forEach((rx) => addG(hero.torso, tNodeGeo, curStyle === 'magic' ? mAcc : mBaseTrim, rx * bk, 0.242, 0.196, 0, 0, 0, 0.78, 0.78, 0.55, 0));
      if (curTier >= 2 && curStyle === 'melee') addG(hero.torso, wBoxGeo, mBaseTrim, 0, 0.186, 0.205, -0.05, 0, 0, 0.185 * bk, 0.022, 0.016, 0);
      if (curTier >= 3) addG(hero.torso, curStyle === 'melee' ? tPlateGeo : tRingGeo, mAcc, 0, 0.074, 0.206, 0, 0, 0, curStyle === 'melee' ? 0.56 : 0.95, curStyle === 'melee' ? 0.44 : 0.95, 0.95, 0);
      if (curTier >= 6 && curStyle === 'magic') [-0.095, 0.095].forEach((rx) => addG(hero.torso, tRingGeo, mGem, rx * bk, 0.155, 0.198, 0, 0, 0, 0.58, 0.58, 0.8, 0));
    }
  }
  if (r.snout) {
    hero.tail = new THREE.Group(); hero.tail.position.set(0, 0.04, -0.13);
    hero.tail.add(cachedSdfMesh('tail|' + r.skin + '|' + r.skinDk, () => makeLoftCage([{ y: 0.00, rx: 0.064, rz: 0.064, zOff: -0.01, sq: 2.1 }, { y: -0.03, rx: 0.048, rz: 0.048, zOff: -0.12, sq: 2.0 }, { y: -0.02, rx: 0.032, rz: 0.032, zOff: -0.22, sq: 2.0 }, { y: 0.01, rx: 0.014, rz: 0.014, zOff: -0.29, sq: 2.0 }], 8), 2, { colTop: r.skin, colBot: r.skinDk, rough: 0.98, metal: 0.0, crease: 0.58, outline: 0.012 }));
    [[-0.06,0.03,0.024],[-0.15,0.015,0.020],[-0.23,0.02,0.014]].forEach(([fz, fy, fw]) => addClump(hero.tail, [[0,fy-0.02,fz+0.02],[0,fy+0.032,fz-0.022],[0,fy+0.050,fz-0.072]], [fw,fw*0.75,0.005], [fw*0.85,fw*0.6,0.004], [0,1,0,true], r.hairRoot, r.hairMid, r.hairTop, { rough: 0.98, metal: 0.0, crease: 0.60, outline: 0.010 }, { segs: 4 }));
    hero.torso.add(hero.tail);
  }

  hero.head = new THREE.Group(); hero.head.position.set(0, 0.345, 0.014); const headSc = (r.scale > 1.08 || r.bulk > 1.08) ? 0.96 : 1.00; hero.head.scale.setScalar(headSc); hero.head.rotation.x = -0.18; hero.torso.add(hero.head); const wH = (r.bulk > 1.06 ? 1.03 : (r.bulk < 0.97 ? 0.98 : 1.00)) * (isFem ? 0.98 : 1.0);
  const { mapTex, emitTex } = (window.RS25D_FACE && window.RS25D_FACE.makeChibiFaceTextures) ? window.RS25D_FACE.makeChibiFaceTextures(r, isFem, hasBeard) : makeChibiFaceTextures(r, isFem, hasBeard);
  hero.head.add(cachedSdfMesh('head|' + Math.round(wH*1000) + '|' + (r.snout ? 1 : 0) + '|' + (mapTex ? 1 : 0), () => makeLoftCage([{ y: 0.00, rx: 0.172*wH, rz: 0.162, zOff: 0.010, sq: 3.1 }, { y: 0.075, rx: 0.304*wH, rz: 0.282, zOff: 0.018, sq: 3.55, flatFront: 0.20, snout: r.snout ? 0.082 : 0 }, { y: 0.255, rx: 0.308*wH, rz: 0.286, zOff: 0.010, sq: 3.50, flatFront: 0.20, snout: r.snout ? 0.024 : 0 }, { y: 0.425, rx: 0.290*wH, rz: 0.274, zOff: -0.004, sq: 3.30 }, { y: 0.515, rx: 0.222*wH, rz: 0.212, zOff: -0.008, sq: 2.85 }, { y: 0.550, rx: 0.114*wH, rz: 0.110, zOff: -0.008, sq: 2.40 }], 8), 2, { map: mapTex, emissiveMap: emitTex, emissiveIntensity: 0.38, rough: 0.98, metal: 0.0, uvMode: 'head', forceInk: true, noHatch: true, crease: 0.22, outline: 0.012, wrap: 0.14 }));
  if (r.ears === 'round') {
    const earGeo = new THREE.SphereGeometry(0.054, 12, 10);
    const earMat = makeInkMat({ color: r.skinDk || r.skin, rough: 0.99, metal: 0.0, crease: 0.0, wrap: 0.0 });
    const earL = new THREE.Mesh(earGeo, earMat); earL.position.set(-0.296*wH, 0.205, -0.012); earL.scale.set(0.68, 1.0, 0.86); if (curLook === 'ink') earL.add(makeSmoothOutlineMesh(earGeo, 0.0055)); hero.head.add(earL);
    const earR = new THREE.Mesh(earGeo, earMat); earR.position.set(0.296*wH, 0.205, -0.012); earR.scale.set(0.68, 1.0, 0.86); if (curLook === 'ink') earR.add(makeSmoothOutlineMesh(earGeo, 0.0055)); hero.head.add(earR);
  } else if (r.ears === 'elf' || r.ears === 'orc') {
    const eLen = r.ears === 'elf' ? 0.34 : 0.18;
    const earL = cachedSdfMesh('earE|' + eLen + '|' + r.skinDk, () => makeLoftCage([{ y:0, rx:0.054, rz:0.044, sq:2.1 }, { y:eLen*0.55, rx:0.038, rz:0.028, sq:2.1 }, { y:eLen, rx:0.011, rz:0.010, sq:2.0 }], 8), 2, { colTop: r.skinDk, colBot: r.skinDk, rough: 0.99, metal: 0.0, crease: 0.0, outline: 0.011 });
    earL.position.set(0.288*wH, 0.21, -0.01); earL.rotation.set(-0.20, 0, -1.24); hero.head.add(earL);
    const earR = new THREE.Mesh(earL.geometry, earL.material); earR.position.set(-0.288*wH, 0.21, -0.01); earR.rotation.set(-0.20, 0, 1.24); if (curLook === 'ink') earR.add(makeSmoothOutlineMesh(earL.geometry, 0.011)); hero.head.add(earR);
  }
  if (curRace === 'orc') addSymClump(hero.head, [[0.068,0.118,0.272],[0.088,0.155,0.324],[0.076,0.215,0.328]], [0.026,0.020,0.005], [0.022,0.018,0.005], [0,0,1,true], '#cfc3a7', '#f0e8d5', '#fffdf7', { rough: 0.94, metal: 0.0, outline: 0.008 }, { segs:4 });

  const slTop = rOut.bareArms ? r.skin : rOut.top;
  const slBot = rOut.bareArms ? r.skinDk : rOut.bot;
  const sleeveProto = cachedSdfMesh('slv|' + bkK + '|' + slTop + '|' + slBot, () => makeLoftCage([{ y:0.032, rx:0.058*bk, rz:0.058*bk, sq:2.7 }, { y:0.000, rx:0.068*bk, rz:0.066*bk, sq:2.8 }, { y:-0.082, rx:0.064*bk, rz:0.062*bk, sq:2.7 }, { y:-0.118, rx:0.068*bk, rz:0.066*bk, sq:2.8, crease:1.4 }, { y:-0.134, rx:0.056*bk, rz:0.056*bk, sq:2.5 }], 8), 1, { colTop: slTop, colBot: slBot, rough: 0.98, metal: 0.0, crease: rOut.bareArms ? 0.42 : 0.60, outline: 0.014 });
  const mittenProto = cachedSdfMesh('mit|' + bkK + '|' + r.skin + '|' + r.skinDk, () => makeLoftCage([{ y:-0.056, rx:0.056*bk, rz:0.058*bk, sq:2.6 }, { y:0.000, rx:0.076*bk, rz:0.076*bk, sq:2.7 }, { y:0.052, rx:0.056*bk, rz:0.056*bk, sq:2.6 }], 8), 1, { colTop: r.skin, colBot: r.skinDk, rough: 0.98, metal: 0.0, crease: 0.42, outline: 0.014 });
  const thumbGeo = cachedGeo('thmb_' + bkK, () => new THREE.SphereGeometry(0.026*bk, 10, 8));
  const bracerTrimGeo = cachedGeo('btrm_' + bkK, () => new THREE.TorusGeometry(0.066*bk, 0.012, 6, 12));
  const vambraceGeo = cachedGeo('vmb_' + bkK, () => new THREE.CylinderGeometry(0.070*bk, 0.068*bk, 0.062, 8));
  const pauldronDomeGeo = cachedGeo('pdme_' + bkK, () => new THREE.SphereGeometry(0.088*bk, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62));
  const pauldronRimGeo = cachedGeo('prim_' + bkK, () => new THREE.TorusGeometry(0.084*bk, 0.013, 6, 12));
  const armPlateGeo = cachedGeo('aplt_' + bkK, () => new THREE.BoxGeometry(0.094*bk, 0.024, 0.096*bk));
  const armSpikeGeo = cachedGeo('aspk_' + bkK, () => new THREE.ConeGeometry(0.022*bk, 0.076, 4));
  const armGemGeo = cachedGeo('agem', () => new THREE.OctahedronGeometry(0.022, 0));
  const knuckleGeo = cachedGeo('knk_' + bkK, () => new THREE.BoxGeometry(0.072*bk, 0.026, 0.032));
  const makeArm = (sx) => {
    const g = new THREE.Group(); g.position.set(sx * 0.252 * bk, 0.264, 0.014); const sl = sx < 0 ? sleeveProto : new THREE.Mesh(sleeveProto.geometry, sleeveProto.material); sl.castShadow = sl.receiveShadow = true;
    if (sx > 0 && curLook === 'ink') sl.add(makeSmoothOutlineMesh(sleeveProto.geometry, 0.014)); g.add(sl);
    if (!isUnarmored) {
      const armIt = rOut.interact;
      if (curStyle === 'melee') {
        if (curTier >= 1) {
          addG(g, vambraceGeo, mArmDk, 0, -0.088, 0, 0, 0, 0, 1, 1, 1, 0.008);
          addG(g, bracerTrimGeo, mTrim, 0, -0.116, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0);
        }
        if (curTier >= 2) addG(g, pauldronDomeGeo, mArmBase, sx * 0.014 * bk, 0.006, 0, 0, 0, -sx * 0.34, 1.06, 1.0, 1.04, 0.010);
        if (curTier >= 3) {
          addG(g, pauldronRimGeo, mTrim, sx * 0.016 * bk, 0.000, 0, Math.PI * 0.5, sx * 0.34, 0, 1.06, 1.04, 1, 0);
          addG(g, vambraceGeo, mArmBase, 0, -0.042, 0, 0, 0, 0, 0.96, 0.65, 0.96, 0);
        }
        if (curTier >= 4) addG(g, armPlateGeo, mTrim, sx * 0.036 * bk, 0.048, 0, 0, 0, -sx * 0.42, 1, 1, 1, 0.007);
        if (curTier >= 5) addG(g, armGemGeo, mTrim, sx * 0.068 * bk, -0.068, 0, 0, 0, 0, 0.85, 1.10, 0.85, 0);
        if (curTier >= 6) addG(g, armSpikeGeo, mTrim, sx * 0.068 * bk, 0.076, 0, 0, 0, -sx * 0.58, 1, 1, 1, 0.006);
        if (curTier >= 7) addG(g, armGemGeo, mGem, sx * 0.046 * bk, 0.048, 0.046, 0, 0, 0, 0.82, 0.95, 0.72, 0);
      } else if (curStyle === 'ranged') {
        if (curTier >= 1) {
          addG(g, vambraceGeo, mLeath, 0, -0.090, 0, 0, 0, 0, 0.98, 0.96, 0.98, 0.008);
          addG(g, bracerTrimGeo, mTrim, 0, -0.116, 0, Math.PI * 0.5, 0, 0, 0.98, 0.98, 1, 0);
        }
        if (curTier >= 2) {
          if (sx > 0) addG(g, pauldronDomeGeo, mArmBase, 0.012 * bk, 0.008, 0, 0, 0, -0.32, 0.96, 0.92, 0.98, 0.009);
          else addG(g, pauldronDomeGeo, mLeath, -0.008 * bk, 0.008, 0, 0, 0, 0.26, 0.84, 0.80, 0.86, 0.008);
        }
        if (curTier >= 3 && sx > 0) addG(g, pauldronRimGeo, mTrim, 0.014 * bk, 0.002, 0, Math.PI * 0.5, 0.32, 0, 0.96, 0.96, 1, 0);
        if (curTier >= 4) addG(g, bracerTrimGeo, mArmBase, 0, -0.056, 0, Math.PI * 0.5, 0, 0, 1.02, 1.02, 1.15, 0);
        if (curTier >= 5 && sx > 0) addG(g, armPlateGeo, mArmBase, 0.032 * bk, 0.044, 0, 0, 0, -0.44, 0.88, 0.85, 0.88, 0.006);
        if (curTier >= 6 && sx > 0) addG(g, armSpikeGeo, mTrim, 0.062 * bk, 0.064, -0.014, -0.25, 0, -0.68, 0.78, 0.92, 0.48, 0);
        if (curTier >= 7) addG(g, armGemGeo, mGem, sx * 0.064 * bk, -0.088, 0.022, 0, 0, 0, 0.65, 0.88, 0.58, 0);
      } else {
        if (curTier >= 1) {
          addG(g, vambraceGeo, mArmDk, 0, -0.094, 0, 0, 0, 0, 1.02, 0.88, 1.02, 0.008);
          addG(g, bracerTrimGeo, mTrim, 0, -0.118, 0, Math.PI * 0.5, 0, 0, 1.04, 1.04, 1, 0);
        }
        if (curTier >= 2) addG(g, pauldronDomeGeo, mArmDk, sx * 0.010 * bk, 0.008, 0, 0, 0, -sx * 0.28, 0.92, 0.85, 0.94, 0.009);
        if (curTier >= 3) addG(g, pauldronRimGeo, mTrim, sx * 0.012 * bk, 0.004, 0, Math.PI * 0.5, sx * 0.28, 0, 0.94, 0.94, 1, 0);
        if (curTier >= 4) addG(g, armGemGeo, mGem, sx * 0.036 * bk, 0.086, 0, 0, 0, 0, 0.78, 1.15, 0.78, 0);
        if (curTier >= 5) addG(g, bracerTrimGeo, mGem, 0, -0.072, 0, Math.PI * 0.5, 0.18 * sx, 0, 1.12, 1.12, 0.65, 0);
        if (curTier >= 6) addG(g, armSpikeGeo, mGem, sx * 0.056 * bk, 0.072, -0.018, -0.20, 0, -sx * 0.42, 0.72, 0.88, 0.72, 0);
        if (curTier >= 7) addG(g, pauldronRimGeo, mGem, sx * 0.026 * bk, 0.076, 0, Math.PI * 0.42, sx * 0.34, 0, 0.86, 0.86, 0.72, 0);
      }
      if (armIt === 'frost_mantle') {
        addG(g, bracerTrimGeo, mRaceFur, 0, -0.052, 0, Math.PI * 0.5, 0, 0, 1.05, 1.05, 1.15, 0);
        if (curTier >= 3) addG(g, wPipGeo, curStyle === 'magic' ? mGem : mBaseTrim, sx * 0.068 * bk, -0.082, 0.018, 0, 0, -sx * 0.35, 0.85, 1.25, 0.65, 0);
      } else if (mRaceFur) addG(g, bracerTrimGeo, mRaceFur, 0, -0.052, 0, Math.PI * 0.5, 0, 0, 1.08, 1.08, 1.35, 0);
      else if (armIt === 'coat_split') addG(g, vambraceGeo, mBaseTop, 0, -0.102, 0, 0, 0, 0, 1.08, 0.52, 1.08, 0);
      else if (armIt === 'vine_graft') addG(g, bracerTrimGeo, mBaseTop, 0, -0.068, 0, Math.PI * 0.5, 0.28 * sx, 0, 1.06, 1.06, 1.0, 0);
      else if (armIt === 'tidal_drape' && curTier >= 2) addG(g, wHornGeo, mBaseTop, sx * 0.072 * bk, -0.084, -0.012, -0.25, 0, -sx * 0.88, 0.82, 1.18, 0.35, 0);
      else if (armIt === 'nomad_sash' && curTier >= 2) addG(g, bracerTrimGeo, mBaseTop, 0, -0.076, 0, Math.PI * 0.5, -0.24 * sx, 0, 1.05, 1.05, 1.12, 0);
      else if ((armIt === 'scale_weave' || armIt === 'feather_crest') && curTier >= 2) addG(g, armSpikeGeo, mBaseTrim, sx * 0.068 * bk, -0.078, -0.016, -0.35, 0, -sx * 0.78, 0.72, 0.82, 0.42, 0);
      else if (curTier >= 2) addG(g, bracerTrimGeo, mBaseTrim, 0, -0.064, 0, Math.PI * 0.5, 0, 0, 1.03, 1.03, 0.85, 0);
    }
    const mt = sx < 0 ? mittenProto : new THREE.Mesh(mittenProto.geometry, mittenProto.material); mt.position.set(0, -0.168, 0.014);
    if (sx > 0 && curLook === 'ink') mt.add(makeSmoothOutlineMesh(mittenProto.geometry, 0.014)); g.add(mt);
    if (!isUnarmored && curStyle === 'melee' && curTier >= 4) addG(g, knuckleGeo, mTrim, 0, -0.156, 0.064, 0, 0, 0, 1, 1, 1, 0);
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

  const cWep = new THREE.Group(), oWep = new THREE.Group(); cWep.scale.setScalar(1.30); oWep.scale.setScalar(1.24); hero.combatWepGrp = cWep; hero.offWepGrp = oWep; hero.wepSock.add(cWep); hero.shdSock.add(oWep);
  const addBlade = (grp, wB, lenB, rotArr, bt = wepTier) => {
    const bMat = bt === wepTier ? mWepBlade : mOffBlade, tMat = bt === wepTier ? mWepTrim : mOffTrim, oMat = bt === wepTier ? mWepOrb : mOffOrb;
    const sw = new THREE.Group(); sw.rotation.order = 'ZXY'; sw.rotation.set(rotArr[0], rotArr[1], rotArr[2]);
    const isBig = lenB > 0.32, gripL = isBig ? 0.145 : 0.105, pomY = isBig ? -0.105 : -0.080, guardW = wB * 3.45;
    addG(sw, wCylGeo, mLeath, 0, -0.018, 0, 0, 0, 0, 0.016, gripL, 0.016, 0.008);
    addG(sw, wCylGeo, tMat, 0, pomY, 0, Math.PI * 0.5, 0, 0, 0.024, 0.018, 0.024, 0.008);
    addG(sw, wPipGeo, tMat, 0, pomY, 0, 0, 0, 0, 1.35, 1.20, 1.35, 0.006);
    addG(sw, wBoxGeo, tMat, 0, 0.048, 0, 0, 0, 0, guardW, 0.026, 0.032, 0.010);
    [-1, 1].forEach((s) => addG(sw, wBoxGeo, tMat, s * guardW * 0.50, 0.056, 0, 0, 0, -s * 0.42, wB * 0.92, 0.022, 0.026, 0.008));
    const blGeo = cachedGeo(`wblade_v2_${wB}_${lenB}`, () => {
      const bw = wB * 1.22, blSh = new THREE.Shape();
      blSh.moveTo(-bw * 0.96, 0); blSh.lineTo(bw * 0.96, 0); blSh.lineTo(bw * 1.06, lenB * 0.14); blSh.lineTo(bw * 0.86, lenB * 0.74); blSh.lineTo(0, lenB * 1.06); blSh.lineTo(-bw * 0.86, lenB * 0.74); blSh.lineTo(-bw * 1.06, lenB * 0.14); blSh.closePath();
      return new THREE.ExtrudeGeometry(blSh, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1 });
    });
    addG(sw, blGeo, bMat, 0, 0.058, -0.009, 0, 0, 0, 1, 1, 1, 0.014);
    addG(sw, wBoxGeo, mDark, 0, 0.058 + lenB * 0.34, 0, 0, 0, 0, wB * 0.32, lenB * 0.58, 0.036, 0);
    addG(sw, wBoxGeo, tMat, 0, 0.058 + lenB * 0.05, 0, 0, 0, 0, wB * 1.45, 0.026, 0.038, 0.006);
    if (bt >= 2) {
      [-0.036, 0.006].forEach((gy) => addG(sw, wRingGeo, tMat, 0, gy, 0, Math.PI * 0.5, 0, 0, 0.34, 0.34, 0.65, 0));
      [-1, 1].forEach((s) => addG(sw, wPipGeo, tMat, s * guardW * 0.52, 0.048, 0, 0, 0, 0, 0.85, 0.72, 0.72, 0));
    }
    if (bt >= 3) [-1, 1].forEach((s) => addG(sw, wBoxGeo, tMat, s * wB * 1.48, 0.066, 0, 0, 0, s * 0.48, wB * 0.95, 0.016, 0.018, 0));
    if (bt >= 4) {
      addG(sw, wBoxGeo, tMat, 0, 0.070, 0, 0, 0, 0, wB * 1.50, 0.026, 0.024, 0);
      addG(sw, wBoxGeo, tMat, 0, 0.058 + lenB * 0.36, 0, 0, 0, 0, 0.009, lenB * 0.62, 0.027, 0);
    }
    if (bt >= 5) [-1, 1].forEach((s) => addG(sw, wHornGeo, tMat, s * wB * 1.18, 0.058 + lenB * 0.24, 0, 0, 0, -s * 0.62, 0.78, 0.92, 0.45, 0));
    if (bt >= 6) {
      [-1, 1].forEach((s) => addG(sw, wHornGeo, tMat, s * wB * 1.58, 0.078, 0, 0, 0, -s * 0.45, 1.05, 1.25, 0.72, 0));
      addG(sw, wPipGeo, oMat, 0, 0.052, 0.015, 0, 0, 0, 1.05, 1.20, 0.65, 0);
      addG(sw, wBoxGeo, oMat, 0, 0.058 + lenB * 0.38, 0, 0, 0, 0, 0.007, lenB * 0.68, 0.029, 0);
    }
    if (bt >= 7) {
      addG(sw, wHornGeo, tMat, 0, pomY - 0.024, 0, Math.PI, 0, 0, 0.92, 0.85, 0.92, 0);
      [-1, 1].forEach((s) => addG(sw, wHornGeo, bMat, s * wB * 1.04, 0.058 + lenB * 0.62, 0, 0, 0, -s * 0.46, 0.72, 0.95, 0.42, 0));
      addG(sw, wRingGeo, oMat, 0, 0.052, 0, 0, 0, 0, 0.78, 0.78, 0.78, 0);
    }
    grp.add(sw);
  };
  if (wepKind === 'none') {
    // Unarmed display (Character Creation Base T0 / bare-hands preview)
  } else if (wepKind === 'greatsword') addBlade(cWep, 0.028, 0.38, [0.56, -1.32, 0.28], wepTier);
  else if (wepKind === 'dagger') { addBlade(cWep, 0.017, 0.18, [0.68, -1.36, 0.34], wepTier); addBlade(oWep, 0.017, 0.18, [0.58, -1.36, -0.32], offTier); }
  else if (wepKind === 'axe') {
    const ax = new THREE.Group(); ax.rotation.order = 'ZXY'; ax.rotation.set(0.58, -1.34, 0.30);
    addG(ax, wCylGeo, mBowWood, 0, 0.12, 0, 0, 0, 0, 0.016, 0.36, 0.016, 0.010);
    addG(ax, wCylGeo, mLeath, 0, 0.01, 0, 0, 0, 0, 0.020, 0.105, 0.020, 0.007);
    addG(ax, wPipGeo, mWepTrim, 0, -0.065, 0, 0, 0, 0, 1.35, 1.15, 1.35, 0.006);
    addG(ax, wBoxGeo, mWepTrim, 0, 0.23, 0, 0, 0, 0, 0.044, 0.084, 0.038, 0.010);
    const aGeo = cachedGeo('waxe_head_v2', () => {
      const aSh = new THREE.Shape();
      aSh.moveTo(0, 0.036); aSh.quadraticCurveTo(0.068, 0.062, 0.132, 0.112); aSh.quadraticCurveTo(0.158, 0.002, 0.124, -0.108); aSh.quadraticCurveTo(0.058, -0.052, 0.004, -0.032); aSh.closePath();
      return new THREE.ExtrudeGeometry(aSh, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.005, bevelSegments: 1 });
    });
    addG(ax, aGeo, mWepBlade, 0.008, 0.23, -0.008, 0, 0, 0, 1, 1, 1, 0.014);
    addG(ax, wHornGeo, mWepTrim, -0.038, 0.23, 0, 0, 0, Math.PI * 0.5, 0.85, 1.05, 0.85, 0.008);
    if (wepTier >= 2) addG(ax, wHornGeo, mWepTrim, -0.032, 0.22, 0, 0, 0, Math.PI * 0.5, 0.92, 0.95, 0.92, 0);
    if (wepTier >= 3) [-0.022, 0.068].forEach((ay) => addG(ax, wRingGeo, mWepTrim, 0, ay, 0, Math.PI * 0.5, 0, 0, 0.36, 0.36, 0.72, 0));
    if (wepTier >= 4) addG(ax, wHornGeo, mWepTrim, 0, 0.285, 0, 0, 0, 0, 0.95, 1.10, 0.95, 0);
    if (wepTier >= 5) addG(ax, wPipGeo, mWepOrb, 0, 0.22, 0.018, 0, 0, 0, 0.95, 1.25, 0.72, 0);
    if (wepTier >= 6) addG(ax, aGeo, mWepBlade, -0.006, 0.22, 0.0045, 0, Math.PI, 0, 0.85, 0.85, 1, 0.008);
    if (wepTier >= 7) {
      addG(ax, wHornGeo, mWepTrim, 0, -0.080, 0, Math.PI, 0, 0, 0.85, 0.85, 0.85, 0);
      addG(ax, wRingGeo, mWepOrb, 0, 0.22, 0, 0, 0, 0, 0.88, 0.88, 0.88, 0);
    }
    cWep.add(ax);
  } else if (wepKind === 'hammer') {
    const hm = new THREE.Group(); hm.rotation.order = 'ZXY'; hm.rotation.set(0.58, -1.34, 0.30);
    addG(hm, wCylGeo, mBowWood, 0, 0.12, 0, 0, 0, 0, 0.016, 0.36, 0.016, 0.010);
    addG(hm, wCylGeo, mLeath, 0, 0.01, 0, 0, 0, 0, 0.020, 0.105, 0.020, 0.007);
    addG(hm, wCylGeo, mWepTrim, 0, 0.18, 0, 0, 0, 0, 0.024, 0.056, 0.024, 0.008);
    addG(hm, wBoxGeo, mWepBlade, 0, 0.24, 0, 0, 0, 0, 0.132, 0.084, 0.084, 0.014);
    [-0.072, 0.072].forEach((hx) => addG(hm, wBoxGeo, mWepTrim, hx, 0.24, 0, 0, 0, 0, 0.026, 0.098, 0.098, 0.010));
    addG(hm, wHornGeo, mWepTrim, 0, 0.305, 0, 0, Math.PI * 0.25, 0, 1.05, 1.15, 1.05, 0.008);
    if (wepTier >= 2) [-0.064, 0.064].forEach((hx) => addG(hm, wCylGeo, mWepTrim, hx, 0.23, 0, 0, 0, Math.PI * 0.5, 0.033, 0.022, 0.033, 0));
    if (wepTier >= 3) [-0.040, 0.040].forEach((hz) => addG(hm, wPipGeo, mWepTrim, 0, 0.23, hz, 0, 0, 0, 1.0, 1.0, 0.65, 0));
    if (wepTier >= 4) addG(hm, wHornGeo, mWepTrim, 0, 0.292, 0, 0, Math.PI * 0.25, 0, 1.12, 0.92, 1.12, 0);
    if (wepTier >= 5) addG(hm, wPipGeo, mWepOrb, 0, 0.23, 0.044, 0, 0, 0, 1.05, 1.05, 0.72, 0);
    if (wepTier >= 6) [-1, 1].forEach((s) => addG(hm, wHornGeo, mWepTrim, s * 0.046, 0.278, 0, 0, 0, -s * 0.52, 0.78, 0.88, 0.78, 0));
    if (wepTier >= 7) {
      addG(hm, wRingGeo, mWepOrb, 0, 0.18, 0, Math.PI * 0.5, 0, 0, 0.72, 0.72, 0.85, 0);
      addG(hm, wHornGeo, mWepTrim, 0, -0.072, 0, Math.PI, 0, 0, 0.85, 0.85, 0.85, 0);
    }
    cWep.add(hm);
  } else if (wepKind === 'spear') {
    const sp = new THREE.Group(); sp.rotation.set(0.28, 0, 0.14);
    addG(sp, wCylGeo, mBowWood, 0, 0.17, 0, 0, 0, 0, 0.014, 0.52, 0.014, 0.009);
    addG(sp, wCylGeo, mWepTrim, 0, 0.35, 0, 0, 0, 0, 0.022, 0.048, 0.022, 0.008);
    addG(sp, wBoxGeo, mWepTrim, 0, 0.37, 0, 0, 0, 0, 0.088, 0.020, 0.022, 0.008);
    const spHeadGeo = cachedGeo('wspear_leaf_v2', () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(0.044, 0.045); sh.lineTo(0.030, 0.115); sh.lineTo(0, 0.195); sh.lineTo(-0.030, 0.115); sh.lineTo(-0.044, 0.045); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.004, bevelSegments: 1 });
    });
    addG(sp, spHeadGeo, mWepBlade, 0, 0.375, -0.008, 0, 0, 0, 1, 1, 1, 0.014);
    addG(sp, wBoxGeo, mDark, 0, 0.445, 0, 0, 0, 0, 0.008, 0.115, 0.032, 0);
    if (wepTier >= 2) {
      addG(sp, wCylGeo, mLeath, 0, 0.06, 0, 0, 0, 0, 0.013, 0.088, 0.013, 0);
      addG(sp, wHornGeo, mWepTrim, 0, -0.095, 0, Math.PI, 0, 0, 0.72, 0.78, 0.72, 0);
    }
    if (wepTier >= 3) [-1, 1].forEach((s) => addG(sp, wHornGeo, mWepTrim, s * 0.044, 0.36, 0, 0, 0, -s * 1.15, 0.65, 0.78, 0.55, 0));
    if (wepTier >= 4) [-1, 1].forEach((s) => addG(sp, wHornGeo, mWepBlade, s * 0.026, 0.40, 0, 0, 0, -s * 0.38, 0.72, 0.95, 0.42, 0));
    if (wepTier >= 5) addG(sp, wPipGeo, mWepOrb, 0, 0.36, 0.014, 0, 0, 0, 0.88, 1.10, 0.65, 0);
    if (wepTier >= 6) addG(sp, wBoxGeo, mWepBlade, 0.032, 0.40, 0, 0, 0, -0.22, 0.060, 0.076, 0.010, 0.006);
    if (wepTier >= 7) {
      addG(sp, wHornGeo, mWepTrim, -0.034, 0.40, 0, 0, 0, 1.35, 0.72, 0.92, 0.50, 0);
      addG(sp, wRingGeo, mWepOrb, 0, 0.36, 0, 0, 0, 0, 0.75, 0.75, 0.75, 0);
    }
    cWep.add(sp);
  } else if (wepKind === 'bow') {
    const bow = new THREE.Group(); bow.position.set(0.012, 0.016, 0.042); bow.rotation.set(Math.PI * 0.34, 0.08, 0.04);
    addG(bow, wCylGeo, mLeath, 0, 0, 0, 0, 0, 0, 0.017, 0.078, 0.017, 0.008);
    addG(bow, wBoxGeo, mWepTrim, 0, 0, 0.012, 0, 0, 0, 0.028, 0.064, 0.024, 0.007);
    const recurveZ = wepTier >= 3 ? -0.036 : -0.064;
    [-1, 1].forEach((dir) => {
      const limbGeo = cachedGeo(`wbow_v2_${dir}_${wepTier}`, () => {
        const crv = new THREE.CatmullRomCurve3([new THREE.Vector3(0, dir * 0.026, 0), new THREE.Vector3(0, dir * 0.092, wepTier >= 4 ? 0.030 : 0.016), new THREE.Vector3(0, dir * 0.162, -0.024), new THREE.Vector3(0, dir * 0.208, -0.068), new THREE.Vector3(0, dir * 0.232, recurveZ)]);
        return new THREE.TubeGeometry(crv, 10, 0.015 + wepTier * 0.0008, 6, false);
      });
      addG(bow, limbGeo, mBowWood, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0.012);
      addG(bow, wBoxGeo, mWepTrim, 0, dir * 0.232, recurveZ, 0, 0, 0, 0.024, 0.022, 0.024, 0.006);
      if (wepTier >= 2) addG(bow, wRingGeo, mWepTrim, 0, dir * 0.056, 0.010, Math.PI * 0.5, 0, 0, 0.30, 0.30, 0.65, 0);
      if (wepTier >= 3) addG(bow, wHornGeo, mWepTrim, 0, dir * 0.208, recurveZ, dir > 0 ? 0.55 : Math.PI - 0.55, 0, 0, 0.72, 0.64, 0.72, 0);
      if (wepTier >= 5) addG(bow, wRingGeo, mWepTrim, 0, dir * 0.118, 0.012, Math.PI * 0.5, 0, 0, 0.28, 0.28, 0.60, 0);
      if (wepTier >= 6) addG(bow, wHornGeo, mWepTrim, 0, dir * 0.156, 0.004, dir > 0 ? 0.85 : Math.PI - 0.85, 0, 0, 0.55, 0.88, 0.45, 0);
    });
    if (wepTier >= 4) addG(bow, wBoxGeo, mWepTrim, 0, 0, 0.020, 0, 0, 0, 0.022, 0.088, 0.018, 0);
    if (wepTier >= 5) addG(bow, wPipGeo, mWepOrb, 0, 0, 0.032, 0, 0, 0, 0.72, 0.95, 0.65, 0);
    if (wepTier >= 7) addG(bow, wRingGeo, mWepOrb, 0, 0, 0.014, 0, Math.PI * 0.5, 0, 0.92, 0.92, 0.75, 0);
    addG(bow, wCylGeo, wepTier >= 6 ? mWepOrb : mSteel, 0, 0, -0.050, 0, 0, 0, 0.006, 0.46, 0.006, 0.003);
    const nArr = new THREE.Group(); nArr.position.set(0.012, 0.008, 0.018); nArr.rotation.set(Math.PI * 0.5, 0, 0);
    addG(nArr, wCylGeo, mBowWood, 0, 0.052, 0, 0, 0, 0, 0.008, 0.25, 0.008, 0.004);
    addG(nArr, wHornGeo, wepTier >= 6 ? mWepOrb : mWepBlade, 0, 0.188, 0, 0, 0, 0, 1.15, 1.30, 0.72, 0.008);
    addG(nArr, wBoxGeo, mWepTrim, 0, -0.058, 0, 0, 0, 0, 0.032, 0.048, 0.010, 0.005);
    bow.add(nArr); oWep.add(bow);
    addG(hero.torso, wCylGeo, mLeath, -0.088*bk, 0.20, -0.205, 0, 0, -0.30, 0.034, 0.18, 0.034, 0.008);
    [-0.010, 0.010].forEach((fx) => addG(hero.torso, wBoxGeo, mOffTrim, -0.118*bk + fx, 0.29, -0.205, 0, 0.4, -0.30, 0.020, 0.040, 0.007, 0));
    if (offTier >= 2) addG(hero.torso, wRingGeo, mOffTrim, -0.088*bk, 0.20, -0.205, Math.PI * 0.5, 0, -0.30, 0.82, 0.82, 0.80, 0);
    if (offTier >= 3) addG(hero.torso, wRingGeo, mOffTrim, -0.112*bk, 0.268, -0.205, Math.PI * 0.5, 0, -0.30, 0.85, 0.85, 0.85, 0);
    if (offTier >= 4) {
      addG(hero.torso, wPipGeo, mOffTrim, -0.062*bk, 0.115, -0.205, 0, 0, -0.30, 1.05, 0.95, 1.05, 0);
      addG(hero.torso, wBoxGeo, mOffBlade, -0.118*bk, 0.302, -0.205, 0, -0.4, -0.30, 0.022, 0.044, 0.007, 0);
    }
    if (offTier >= 5) addG(hero.torso, wRingGeo, mOffBlade, -0.074*bk, 0.155, -0.205, Math.PI * 0.5, 0, -0.30, 0.82, 0.82, 0.80, 0);
    if (offTier >= 6) addG(hero.torso, wHornGeo, mOffTrim, -0.132*bk, 0.278, -0.228, -0.35, 0, 0.42, 0.72, 1.15, 0.45, 0);
    if (offTier >= 7) addG(hero.torso, wPipGeo, mOffOrb, -0.088*bk, 0.20, -0.242, 0, 0, 0, 0.85, 1.05, 0.65, 0);
  } else if (wepKind === 'crossbow') {
    const xb = new THREE.Group(); xb.position.set(0, 0.012, 0.052);
    addG(xb, wBoxGeo, mBowWood, 0, 0, 0.045, 0, 0, 0, 0.040, 0.046, 0.26, 0.010);
    [-1, 1].forEach((s) => addG(xb, wBoxGeo, mWepBlade, s * 0.072, 0.008, 0.138, 0, -s * 0.34, 0, 0.145, 0.022, 0.030, 0.009));
    [-1, 1].forEach((s) => addG(xb, wCylGeo, wepTier >= 6 ? mWepOrb : mSteel, s * 0.068, 0.014, 0.078, Math.PI * 0.5, 0, s * 0.90, 0.0055, 0.148, 0.0055, 0.002));
    addG(xb, wCylGeo, wepTier >= 5 ? mWepOrb : mWepTrim, 0, 0.028, 0.125, Math.PI * 0.5, 0, 0, 0.009, 0.20, 0.009, 0.005);
    addG(xb, wHornGeo, wepTier >= 6 ? mWepOrb : mWepBlade, 0, 0.028, 0.232, Math.PI * 0.5, 0, 0, 0.95, 1.15, 0.72, 0.007);
    if (wepTier >= 2) addG(xb, wBoxGeo, mWepTrim, 0, -0.004, -0.068, 0, 0, 0, 0.034, 0.046, 0.024, 0);
    if (wepTier >= 3) addG(xb, wRingGeo, mWepTrim, 0, 0.006, 0.165, Math.PI * 0.5, 0, 0, 0.55, 0.55, 0.72, 0);
    if (wepTier >= 4) [-0.018, 0.018].forEach((rx) => addG(xb, wBoxGeo, mWepTrim, rx, 0.022, 0.075, 0, 0, 0, 0.007, 0.014, 0.16, 0));
    if (wepTier >= 5) addG(xb, wRingGeo, mWepTrim, 0.024, 0.002, 0.01, 0, Math.PI * 0.5, 0, 0.42, 0.42, 0.72, 0);
    if (wepTier >= 6) [-1, 1].forEach((s) => addG(xb, wHornGeo, mWepTrim, s * 0.112, 0.010, 0.138, 0.4, 0, -s * 1.15, 0.72, 0.92, 0.55, 0));
    if (wepTier >= 7) addG(xb, wRingGeo, mWepOrb, 0, 0.014, 0.135, 0, 0, 0, 0.75, 0.75, 0.75, 0);
    cWep.add(xb);
  } else if (wepKind === 'thrown') {
    const ch = new THREE.Group(); ch.rotation.set(0.25, 0, Math.PI * 0.5);
    addG(ch, wRingGeo, mWepBlade, 0, 0.030, 0, 0, 0, 0, 1.56, 1.56, 1.56, 0.012);
    addG(ch, wBoxGeo, mWepTrim, 0, 0.030, 0, 0, 0, 0, 0.024, 0.145, 0.014, 0.008);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; addG(ch, wHornGeo, mWepBlade, Math.cos(a) * 0.088, 0.030 + Math.sin(a) * 0.088, 0, 0, 0, a - Math.PI * 0.5, 0.52, 0.62, 0.42, 0.007); }
    if (wepTier >= 2) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; addG(ch, wHornGeo, mWepTrim, Math.cos(a)*0.082, 0.030 + Math.sin(a)*0.082, 0, 0, 0, a - Math.PI * 0.5, 0.60, 0.65, 0.45, 0); }
    if (wepTier >= 3) addG(ch, wRingGeo, mWepTrim, 0, 0.030, 0, 0, 0, 0, 0.92, 0.92, 0.85, 0);
    if (wepTier >= 4) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25; addG(ch, wHornGeo, mWepBlade, Math.cos(a)*0.084, 0.030 + Math.sin(a)*0.084, 0, 0, 0, a - Math.PI * 0.5, 0.65, 0.72, 0.45, 0); }
    if (wepTier >= 5) addG(ch, wPipGeo, mWepOrb, 0, 0.030, 0, 0, 0, 0, 1.15, 1.15, 0.85, 0);
    if (wepTier >= 6) addG(ch, wRingGeo, mWepTrim, 0, 0.030, 0, 0, 0, 0, 1.62, 1.62, 0.65, 0);
    if (wepTier >= 7) addG(ch, wRingGeo, mWepOrb, 0, 0.030, 0, 0, 0, 0, 1.88, 1.88, 0.60, 0);
    cWep.add(ch);
  } else if (wepKind === 'wand') {
    const wd = new THREE.Group(); wd.rotation.set(0.32, 0, 0.15);
    addG(wd, wCylGeo, mBowWood, 0, 0.078, 0, 0, 0, 0, 0.015, 0.24, 0.015, 0.010);
    addG(wd, wCylGeo, mWepTrim, 0, 0.162, 0, 0, 0, 0, 0.020, 0.032, 0.020, 0.007);
    [-1, 1].forEach((s) => addG(wd, wHornGeo, mWepTrim, s * 0.020, 0.190, 0, 0, 0, -s * 0.32, 0.44, 0.72, 0.44, 0.006));
    addG(wd, wPipGeo, mWepOrb, 0, 0.212, 0, 0, 0, 0, 1.85, 2.45, 1.85, 0.009);
    if (wepTier >= 2) addG(wd, wCylGeo, mWepTrim, 0, 0.115, 0, 0, 0, 0, 0.018, 0.026, 0.018, 0.005);
    if (wepTier >= 3) [-1, 1].forEach((s) => addG(wd, wHornGeo, mWepTrim, s * 0.022, 0.198, 0, 0, 0, -s * 0.28, 0.52, 0.82, 0.52, 0));
    if (wepTier >= 4) addG(wd, wRingGeo, mWepTrim, 0, 0.105, 0, Math.PI * 0.5, 0.22, 0, 0.34, 0.34, 0.72, 0);
    if (wepTier >= 5) addG(wd, wRingGeo, mWepTrim, 0, 0.195, 0, 0.4, 0.3, 0, 0.88, 0.88, 0.75, 0);
    if (wepTier >= 6) [-1, 1].forEach((s) => addG(wd, wHornGeo, mWepTrim, s * 0.034, 0.188, 0, 0, 0, -s * 0.85, 0.58, 0.95, 0.45, 0));
    if (wepTier >= 7) addG(wd, wRingGeo, mWepOrb, 0, 0.195, 0, -0.4, -0.3, 0, 1.12, 1.12, 0.70, 0);
    cWep.add(wd);
    addG(oWep, wPipGeo, mOffOrb, 0.018, 0.030, 0.044, 0, 0, 0, 1.85, 2.05, 1.85, 0);
    if (offTier >= 2) addG(oWep, wRingGeo, mOffTrim, 0.018, 0.014, 0.044, Math.PI * 0.5, 0, 0, 0.52, 0.52, 0.65, 0);
    if (offTier >= 3) [-1, 1].forEach((s) => addG(oWep, wHornGeo, mOffTrim, 0.018 + s * 0.026, 0.032, 0.044, 0, 0, -s * 0.35, 0.48, 0.68, 0.48, 0));
    if (offTier >= 4) addG(oWep, wRingGeo, mOffTrim, 0.018, 0.030, 0.044, 0.45, 0.3, 0, 0.92, 0.92, 0.72, 0);
    if (offTier >= 5) addG(oWep, wPipGeo, mOffTrim, 0.018, 0.064, 0.044, 0, 0, 0, 0.72, 0.92, 0.72, 0);
    if (offTier >= 6) [-1, 1].forEach((s) => addG(oWep, wPipGeo, mOffOrb, 0.018 + s * 0.048, 0.030, 0.044, 0, 0, 0, 0.65, 0.85, 0.65, 0));
    if (offTier >= 7) addG(oWep, wRingGeo, mOffOrb, 0.018, 0.030, 0.044, -0.45, -0.3, 0, 1.18, 1.18, 0.65, 0);
  } else if (wepKind === 'sunstone') {
    const sn = new THREE.Group(); sn.rotation.set(0.24, 0, 0.16);
    addG(sn, wCylGeo, mWepTrim, 0, 0.145, 0, 0, 0, 0, 0.016, 0.46, 0.016, 0.011);
    addG(sn, wHornGeo, mWepTrim, 0, -0.095, 0, Math.PI, 0, 0, 0.85, 0.95, 0.85, 0.008);
    addG(sn, wCylGeo, mWepTrim, 0, 0.312, 0, 0, 0, 0, 0.022, 0.044, 0.022, 0.008);
    addG(sn, wRingGeo, mWepTrim, 0, 0.382, 0, 0, 0, 0, 1.38, 1.38, 1.38, 0.011);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; addG(sn, wHornGeo, mWepTrim, Math.cos(a) * 0.082, 0.382 + Math.sin(a) * 0.082, 0, 0, 0, a - Math.PI * 0.5, 0.55, 0.72, 0.42, 0.007); }
    addG(sn, wPipGeo, mWepOrb, 0, 0.382, 0, 0, 0, 0, 2.45, 2.85, 2.45, 0.009);
    if (wepTier >= 2) addG(sn, wCylGeo, mLeath, 0, 0.04, 0, 0, 0, 0, 0.014, 0.092, 0.014, 0);
    if (wepTier >= 3) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; addG(sn, wHornGeo, mWepTrim, Math.cos(a)*0.078, 0.375 + Math.sin(a)*0.078, 0, 0, 0, a - Math.PI * 0.5, 0.62, 0.75, 0.45, 0); }
    if (wepTier >= 4) addG(sn, wRingGeo, mWepTrim, 0, 0.375, 0, 0.55, 0.4, 0, 1.02, 1.02, 0.80, 0);
    if (wepTier >= 5) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25; addG(sn, wHornGeo, mWepTrim, Math.cos(a)*0.076, 0.375 + Math.sin(a)*0.076, 0, 0, 0, a - Math.PI * 0.5, 0.55, 0.68, 0.45, 0); }
    if (wepTier >= 6) [-1, 1].forEach((s) => addG(sn, wPipGeo, mWepOrb, s * 0.095, 0.375, 0, 0, 0, 0, 0.80, 1.25, 0.80, 0));
    if (wepTier >= 7) addG(sn, wRingGeo, mWepOrb, 0, 0.375, 0, 0, 0, 0, 1.72, 1.72, 0.65, 0);
    cWep.add(sn);
  } else if (wepKind === 'staff' || curStyle === 'magic') {
    const stf = new THREE.Group(); stf.position.set(-0.016, 0.012, 0.032); stf.rotation.set(0.14, 0, 0.20);
    addG(stf, wCylGeo, mBowWood, 0, 0.145, 0, 0, 0, 0, 0.016, 0.48, 0.016, 0.010);
    addG(stf, wHornGeo, mWepTrim, 0, -0.105, 0, Math.PI, 0, 0, 0.85, 0.95, 0.85, 0.007);
    addG(stf, wCylGeo, mWepTrim, 0, 0.352, 0, 0, 0, 0, 0.022, 0.056, 0.022, 0.008);
    addG(stf, cachedGeo('wstf_arc_v2', () => new THREE.TorusGeometry(0.056, 0.011, 6, 12, Math.PI * 1.48)), mWepTrim, 0, 0.415, 0, 0, 0, 0.78, 1, 1, 1, 0.009);
    addG(stf, wPipGeo, mWepOrb, 0, 0.415, 0, 0, 0, 0, 2.05, 2.85, 2.05, 0.008);
    if (wepTier >= 2) {
      addG(stf, wCylGeo, mLeath, 0, 0.03, 0, 0, 0, 0, 0.014, 0.084, 0.014, 0);
      addG(stf, wRingGeo, mWepTrim, 0, 0.388, 0, 0, 0, 0, 0.96, 1.15, 0.92, 0);
    }
    if (wepTier >= 3) [-1, 1].forEach((s) => addG(stf, wHornGeo, mWepTrim, s * 0.038, 0.392, 0, 0, 0, -s * 0.34, 0.78, 1.12, 0.78, 0));
    if (wepTier >= 4) [-1, 1].forEach((s) => addG(stf, wHornGeo, mWepTrim, s * 0.056, 0.372, 0, 0, 0, -s * 0.92, 0.72, 1.18, 0.55, 0));
    if (wepTier >= 5) addG(stf, wRingGeo, mWepTrim, 0, 0.388, 0, 0.52, 0.42, 0, 1.14, 1.14, 0.82, 0);
    if (wepTier >= 6) [-1, 1].forEach((s) => addG(stf, wPipGeo, mWepOrb, s * 0.068, 0.398, 0, 0, 0, 0, 0.72, 1.22, 0.72, 0));
    if (wepTier >= 7) {
      addG(stf, wRingGeo, mWepOrb, 0, 0.388, 0, -0.45, -0.35, 0, 1.38, 1.38, 0.68, 0);
      addG(stf, wPipGeo, mWepOrb, 0, -0.095, 0, 0, 0, 0, 0.82, 1.15, 0.82, 0);
    }
    cWep.add(stf);
    const tome = new THREE.Group(); tome.position.set(0.022, 0.016, 0.052); tome.rotation.set(0.36, -0.22, -0.36);
    const mCov = mOffBlade, mPage = mSteel;
    [-1, 1].forEach((sx) => { addG(tome, wBoxGeo, mCov, sx * 0.028, 0.004, 0, 0, 0, sx * 0.26, 0.050, 0.009, 0.084, 0.006); addG(tome, wBoxGeo, mPage, sx * 0.026, 0.010, 0, 0, 0, sx * 0.26, 0.044, 0.009, 0.074, 0); });
    addG(tome, wPipGeo, mOffOrb, 0, 0.017, 0.021, 0, 0, 0, 0.75, 0.45, 0.75, 0);
    if (offTier >= 2) addG(tome, wBoxGeo, mOffTrim, 0, -0.003, 0, 0, 0, 0, 0.014, 0.012, 0.088, 0);
    if (offTier >= 3) [-1, 1].forEach((sx) => addG(tome, wBoxGeo, mOffTrim, sx * 0.048, 0.009, 0.034, 0, 0, sx * 0.26, 0.012, 0.012, 0.018, 0));
    if (offTier >= 4) [-1, 1].forEach((sx) => addG(tome, wBoxGeo, mOffTrim, sx * 0.048, 0.009, -0.034, 0, 0, sx * 0.26, 0.012, 0.012, 0.018, 0));
    if (offTier >= 5) addG(tome, wRingGeo, mOffTrim, 0, 0.036, 0, Math.PI * 0.5, 0, 0, 0.72, 0.72, 0.65, 0);
    if (offTier >= 6) [-1, 1].forEach((sx) => addG(tome, wPipGeo, mOffOrb, sx * 0.036, 0.028, 0, 0, 0, 0, 0.62, 0.78, 0.62, 0));
    if (offTier >= 7) addG(tome, wRingGeo, mOffOrb, 0, 0.044, 0, Math.PI * 0.5, 0.18, 0, 1.02, 1.02, 0.55, 0);
    oWep.add(tome);
  } else {
    addBlade(cWep, 0.022, 0.29, [0.62, -1.36, 0.34], wepTier);
    if (offKind === 'shield') {
      const sh = new THREE.Group(); sh.position.set(0.028, 0.016, 0.044); sh.rotation.set(0.12, 0.42, 0);
      addG(sh, wCylGeo, mOffBlade, 0, 0, 0, Math.PI * 0.5, 0, 0, 0.104, 0.026, 0.124, 0.012);
      addG(sh, wPipGeo, mOffTrim, 0, 0, 0.018, 0, 0, 0, 1.62, 1.62, 1.15, 0.008);
      if (offTier >= 2) addG(sh, wRingGeo, mOffTrim, 0, 0, 0.004, 0, 0, 0, 1.92, 2.22, 1.0, 0);
      if (offTier >= 3) {
        addG(sh, wBoxGeo, mOffTrim, 0, 0, 0.010, 0, 0, 0, 0.016, 0.185, 0.012, 0);
        addG(sh, wBoxGeo, mOffTrim, 0, 0.012, 0.010, 0, 0, 0, 0.155, 0.016, 0.012, 0);
        addG(sh, wPipGeo, mOffTrim, 0, 0, 0.016, 0, 0, 0, 0.65, 0.65, 0.55, 0);
      }
      if (offTier >= 4) [-1, 1].forEach((sy) => addG(sh, wHornGeo, mOffTrim, 0, sy * 0.118, 0.006, sy > 0 ? 0 : Math.PI, 0, 0, 0.85, 0.78, 0.65, 0));
      if (offTier >= 5) [-1, 1].forEach((sx) => addG(sh, wBoxGeo, mOffBlade, sx * 0.096, 0.008, -0.002, 0, sx * 0.28, 0, 0.032, 0.128, 0.014, 0));
      if (offTier >= 6) addG(sh, wPipGeo, mOffOrb, 0, 0, 0.026, 0, 0, 0, 1.05, 1.05, 0.70, 0);
      if (offTier >= 7) addG(sh, wRingGeo, mOffOrb, 0, 0, 0.012, 0, 0, 0, 2.20, 2.48, 0.65, 0);
      oWep.add(sh);
    } else if (offKind === 'parry') addBlade(oWep, 0.017, 0.18, [0.58, -1.36, -0.32], offTier);
  }

  const mkTool = (key) => { const g = new THREE.Group(); g.visible = false; hero.wepSock.add(g); hero.skillTools[key] = g; return g; }; const tPick = mkTool('mining'); tPick.rotation.set(1.15, 0, 0);
  const tHaft48 = cachedGeo('tool_haft48', () => new THREE.CylinderGeometry(0.015, 0.018, 0.48, 7));
  addG(tPick, tHaft48, mWood, 0, 0.17, 0, 0, 0, 0, 1, 1, 1, 0.006); addG(tPick, cachedGeo('tool_pick_arc', () => new THREE.TorusGeometry(0.15, 0.019, 6, 10, Math.PI * 0.65)), mSteel, 0, 0.26, 0, 0, Math.PI * 0.5, 0.55, 1, 1, 1, 0.008);
  const tAxe = mkTool('woodcutting'); tAxe.rotation.set(1.05, 0, 0); addG(tAxe, tHaft48, mWood, 0, 0.17, 0, 0, 0, 0, 1, 1, 1, 0.006);
  addG(tAxe, cachedGeo('tool_axe_hd', () => new THREE.BoxGeometry(0.022, 0.13, 0.15)), mSteel, 0, 0.36, 0.065, 0, 0, 0, 1, 1, 1, 0.008); const tRod = mkTool('fishing'); tRod.rotation.set(1.18, 0, 0);
  addG(tRod, cachedGeo('tool_rod', () => new THREE.CylinderGeometry(0.006, 0.016, 0.96, 6)), mWood, 0, 0.44, 0, 0, 0, 0, 1, 1, 1, 0.006); addG(tRod, cachedGeo('tool_line', () => new THREE.CylinderGeometry(0.0025, 0.0025, 0.68, 4)), mSteel, 0, 0.62, 0.26, 0.68, 0, 0, 1, 1, 1, 0);
  addG(tRod, cachedGeo('tool_bob', () => new THREE.SphereGeometry(0.028, 7, 6)), makeInkMat({ color: 0xef4444, rough: 0.94, metal: 0.0 }), 0, 0.36, 0.48, 0, 0, 0, 1, 1.2, 1, 0.006); const tSiph = mkTool('siphoning'); tSiph.rotation.set(0.85, 0, 0);
  addG(tSiph, cachedGeo('tool_siph_haft', () => new THREE.CylinderGeometry(0.014, 0.017, 0.42, 7)), mTrim, 0, 0.15, 0, 0, 0, 0, 1, 1, 1, 0.006); addG(tSiph, cachedGeo('tool_siph_arc', () => new THREE.TorusGeometry(0.074, 0.014, 6, 12, Math.PI * 1.3)), mTrim, 0, 0.38, 0, 0, 0, -0.45, 1, 1, 1, 0.006);
  addG(tSiph, cachedGeo('tool_siph_gem', () => new THREE.OctahedronGeometry(0.044, 0)), mGem, 0, 0.38, 0, 0, 0, 0, 0.9, 1.28, 0.9, 0.006);

  if (typeof rig._hairHook === 'function') { try { rig._hairHook(hero, r, t, wH, isFem, hasBeard); } catch (e) {} }
  if (typeof rig._traitHook === 'function') { try { rig._traitHook(hero, r, t, wH, isFem); } catch (e) {} }
  const batchFn = window.batchRS25DStaticGroup || window._rsBatchStaticRef || (typeof batchStaticGroup25D === 'function' ? batchStaticGroup25D : null);
  if (typeof batchFn === 'function') {
    const mergeArmWithWep = (armGrp, sock, wepGrp) => {
      if (!armGrp || !sock || !wepGrp || !wepGrp.children.length) { if (armGrp) batchFn(armGrp); return null; }
      const combat = new THREE.Group(), bare = new THREE.Group();
      for (let i = armGrp.children.length - 1; i >= 0; i--) { const ch = armGrp.children[i]; if (ch === sock) continue; armGrp.remove(ch); combat.add(ch); }
      const bareSrc = combat.clone(true), sharedGeos = [];
      bareSrc.traverse((nd) => { if (nd.isMesh && nd.geometry && !nd.geometry.userData._rsShared) { nd.geometry.userData._rsShared = true; sharedGeos.push(nd.geometry); } });
      bare.add(bareSrc);
      const wepWrap = new THREE.Group(); wepWrap.position.copy(sock.position); wepWrap.rotation.copy(sock.rotation); wepWrap.scale.copy(sock.scale);
      sock.remove(wepGrp); wepWrap.add(wepGrp); combat.add(wepWrap);
      batchFn(combat);
      for (let i = 0; i < sharedGeos.length; i++) sharedGeos[i].userData._rsShared = false;
      batchFn(bare);
      combat.userData._noBatch = true; bare.userData._noBatch = true; bare.visible = false;
      armGrp.add(combat, bare);
      return { combat, bare };
    };
    [hero.torso, hero.legR, hero.legL, hero.armR, hero.armL, hero.tail, hero.wepSock, hero.shdSock].forEach((n) => { if (n) n.userData._noBatch = true; });
    [hero.pelvis, hero.legR, hero.legL, hero.torso, hero.tail].forEach((g) => { if (g) batchFn(g); });
    const rM = mergeArmWithWep(hero.armR, hero.wepSock, hero.combatWepGrp); if (rM) { hero._armRCombat = rM.combat; hero._armRBare = rM.bare; }
    const lM = mergeArmWithWep(hero.armL, hero.shdSock, hero.offWepGrp); if (lM) { hero._armLCombat = lM.combat; hero._armLBare = lM.bare; }
    hero._rsLimbsBatched = true;
  }

  let lsPd = null; try { if (typeof localStorage !== 'undefined') lsPd = localStorage.getItem('rs_25d_paperdoll'); } catch (e) {}
  const hasManifestPd = Boolean(window._rsForgeManifest && typeof window._rsForgeManifest.paperDollEnabled === 'boolean');
  const usePaperDoll = typeof rig._paperDollMode === 'boolean'
    ? rig._paperDollMode
    : (hasManifestPd ? window._rsForgeManifest.paperDollEnabled : lsPd === '1');
  if (usePaperDoll) {
    [hero.torso, hero.legR, hero.legL, hero.armR, hero.armL, hero.tail].forEach((g) => { if (g) g.visible = false; });
    const pd = new THREE.Group();
    pd.position.set(0, 0.54, 0);
    const layerDefs = [
      { key: 'hair_back', z: -0.04, y: 0.22, w: 0.78, h: 0.78, shadow: false },
      { key: 'body_base', z: -0.02, y: 0.02, w: 0.76, h: 0.98, shadow: true },
      { key: 'clothing', z: 0.00, y: -0.03, w: 0.74, h: 0.74, shadow: true },
      { key: 'face_eyes', z: 0.02, y: 0.24, w: 0.50, h: 0.50, shadow: false },
      { key: 'hair_front', z: 0.04, y: 0.28, w: 0.78, h: 0.78, shadow: false },
      { key: 'weapon_hand', z: 0.06, y: 0.04, w: 0.72, h: 0.72, x: 0.32, shadow: true }
    ];
    const manifest = window._rsForgeManifest && window._rsForgeManifest.layers ? window._rsForgeManifest.layers : {};
    const texLoader = rig._texLoader || (rig._texLoader = new THREE.TextureLoader());
    const texCache = rig._texCache || (rig._texCache = {});
    const makeFallbackBodyTex = () => {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 160; const cx = cv.getContext('2d');
      if (cx) {
        cx.fillStyle = r.skin; cx.strokeStyle = '#0b090f'; cx.lineWidth = 6;
        if (typeof cx.roundRect === 'function') {
          cx.beginPath(); cx.roundRect(38, 86, 52, 54, 12); cx.fill(); cx.stroke();
          cx.beginPath(); cx.roundRect(24, 18, 80, 72, 24); cx.fill(); cx.stroke();
        } else {
          cx.fillRect(38, 86, 52, 54); cx.strokeRect(38, 86, 52, 54);
          cx.fillRect(24, 18, 80, 72); cx.strokeRect(24, 18, 80, 72);
        }
      }
      const ft = new THREE.CanvasTexture(cv); ft.encoding = THREE.sRGBEncoding; return ft;
    };
    hero.paperDollLayers = {};
    layerDefs.forEach((ld, idx) => {
      const entry = manifest[ld.key];
      let tex = null;
      let plane = null;
      let mat = null;
      if (entry && entry.path) {
        const url = entry.path + '?v=' + (entry.updatedAt || 1);
        tex = texCache[url];
        if (!tex) {
          tex = texLoader.load(url, undefined, undefined, () => {
            delete texCache[url];
            if (!plane || !mat) return;
            if (ld.key === 'body_base') {
              if (mat.map && !mat.map._rsShared && mat.map.dispose) { try { mat.map.dispose(); } catch (e) {} }
              mat.map = makeFallbackBodyTex();
              mat.needsUpdate = true;
            } else {
              plane.visible = false;
            }
          });
          tex.encoding = THREE.sRGBEncoding;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex._rsShared = true;
          texCache[url] = tex;
        }
      } else if (ld.key === 'body_base') {
        tex = makeFallbackBodyTex();
      }
      if (!tex) return;
      mat = new THREE.MeshToonMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.20,
        side: THREE.DoubleSide,
        emissive: new THREE.Color(0x26212e),
        emissiveIntensity: 0.28
      });
      const sc = Number.isFinite(Number(entry && entry.scale)) ? Number(entry.scale) : 1;
      const ox = Number.isFinite(Number(entry && entry.offsetX)) ? Number(entry.offsetX) : 0;
      const oy = Number.isFinite(Number(entry && entry.offsetY)) ? Number(entry.offsetY) : 0;
      plane = new THREE.Mesh(new THREE.PlaneGeometry(ld.w * sc, ld.h * sc), mat);
      plane.position.set((ld.x || 0) + ox, ld.y + oy, ld.z);
      plane.castShadow = false;
      plane.receiveShadow = false;
      plane.renderOrder = 2 + idx;
      pd.add(plane);
      hero.paperDollLayers[ld.key] = plane;
    });
    hero.pelvis.add(pd);
    hero.paperDoll = pd;
  }
  if (!rig._forgeManifestLoaded && typeof fetch === 'function') {
    rig._forgeManifestLoaded = true;
    if (!window._rsForgeManifestPromise) {
      window._rsForgeManifestPromise = fetch('assets/forge/forge_manifest.json?v=' + Date.now())
        .then((res) => (res.ok ? res.json() : null))
        .then((j) => {
          window._rsForgeManifest = (j && typeof j === 'object') ? j : { version: 1, layers: {} };
          return window._rsForgeManifest;
        })
        .catch(() => {
          window._rsForgeManifestPromise = null;
          window._rsForgeManifest = window._rsForgeManifest || { version: 1, layers: {} };
          return window._rsForgeManifest;
        });
    }
    window._rsForgeManifestPromise.then((json) => {
      if (json && typeof json === 'object' && (typeof json.paperDollEnabled === 'boolean' || (json.layers && Object.keys(json.layers).length))) {
        window._rsForgeManifest = json;
        rig._lastSig = '';
      }
    });
  }
  rig.reloadForgeManifest = () => {
    window._rsForgeManifestPromise = null;
    rig._forgeManifestLoaded = false;
    rig._lastSig = '';
  };
  rig.setPaperDollMode = (on) => {
    rig._paperDollMode = Boolean(on);
    try { localStorage.setItem('rs_25d_paperdoll', rig._paperDollMode ? '1' : '0'); } catch (e) {}
    rig._lastSig = '';
  };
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
    const offhandTier = clampT(sLoad.offhand?.tier || sLoad.shield?.tier || st?.loadout?.offhand?.tier || st?.loadout?.shield?.tier, weaponTier);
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
  const _repTierSig = (typeof window.RS25D_HERO?.getReputationVisualMod === 'function') ? window.RS25D_HERO.getReputationVisualMod(st?.reputation).tier : 'unknown';
  const sig = cfg.race + '|' + cfg.gender + '|' + cfg.style + '|' + cfg.tier + '|' + wepSpec + '|' + (hasVoidCos ? 'V1' : 'V0') + '|' + _repTierSig + '|' + (id.hairStyle ?? '') + '|' + (id.hornStyle ?? '') + '|' + (id.eyeStyle || 'B3') + '|' + (id.eyeColor || 'race') + '|' + (id.hairColor || 'race') + '|' + (api?.curLook || 'ink') + '|' + (window.RS25D_HAIR ? 'H' : '0');
  if (sig !== rig._lastSig || !rig.hero) {
    if (rig.hero && rig.hero.auraRing) {
      try { if (rig.hero.auraRing.parent) rig.hero.auraRing.parent.remove(rig.hero.auraRing); } catch (e) {}
      try { if (rig.hero.auraRing.geometry && !rig.hero.auraRing.geometry.userData?._rsShared) rig.hero.auraRing.geometry.dispose(); } catch (e) {}
      try { if (rig.hero.auraRing.material && !rig.hero.auraRing.material._rsShared) rig.hero.auraRing.material.dispose(); } catch (e) {}
      rig.hero.auraRing = null;
    }
    if (rig.hero && rig.hero.paperDollLayers) {
      for (const k in rig.hero.paperDollLayers) {
        const pl = rig.hero.paperDollLayers[k];
        if (!pl) continue;
        try { if (pl.geometry && !pl.geometry.userData?._rsShared) pl.geometry.dispose(); } catch (e) {}
        try { if (pl.material && pl.material.map && !pl.material.map._rsShared && !pl.material.map.userData?._rsShared && pl.material.map.dispose) pl.material.map.dispose(); } catch (e) {}
        try { if (pl.material && !pl.material._rsShared) pl.material.dispose(); } catch (e) {}
      }
    }
    rig._lastSig = sig; buildHeroRig(cfg.race, cfg.gender, cfg.style, cfg.tier, wepSpec); const h0 = rig.hero, hc = window.RS25D_HERO; if (h0 && h0.pelvis && hc) {
      if (!rig._auraRingGeo) { rig._auraRingGeo = new THREE.RingGeometry(0.38, 0.50, 24); rig._auraRingGeo.userData._rsShared = true; }
      const t = hc.getTierColors(Math.max(1, cfg.tier));
      const _repRingMod = (typeof hc.getReputationVisualMod === 'function') ? hc.getReputationVisualMod(st?.reputation) : null;
      const _ringCol = hasVoidCos ? 0xc084fc : ((_repRingMod && _repRingMod.auraHex) ? _repRingMod.auraHex : t.aura);
      const aMat = new THREE.MeshBasicMaterial({ color: _ringCol, side: THREE.DoubleSide, transparent: true, opacity: hasVoidCos ? 0.88 : 0.78 });
      if (api && typeof api.applyBorderlandsShader === 'function') api.applyBorderlandsShader(aMat, { cel: 0.85, crease: 0.25, noHatch: true });
      h0.auraRing = new THREE.Mesh(rig._auraRingGeo, aMat);
      h0.auraRing.rotation.x = -Math.PI * 0.5; h0.auraRing.position.y = 0.03; h0.auraRing.visible = Boolean(id.showAura || hasVoidCos); h0.pelvis.add(h0.auraRing);
    }
  } const h = rig.hero; if (!h || !h.root) return; h.wepKind = wepKind; const qNow = (api && api.stopMotion) ? Math.floor(now / 83.3) * 83.3 : now;
  h.root.rotation.x = 0; h.root.rotation.z = 0; if (h.torso) h.torso.rotation.set(0, 0, 0); if (h.armR) h.armR.rotation.set(0, 0, 0); if (h.armL) h.armL.rotation.set(0, 0, 0);
  if (h.legR) h.legR.rotation.x = 0; if (h.legL) h.legL.rotation.x = 0;
  const fNodeId = st?.stage?.mode === 'home' ? (st?.stage?.focusedNodeId || '') : '';
  let fNode = null;
  if (fNodeId && Array.isArray(window.HOME_NODES)) {
    if (rig._cachedFNodeId === fNodeId && rig._cachedHomeNodesRef === window.HOME_NODES && rig._cachedFNode && rig._cachedFNode.id === fNodeId) {
      fNode = rig._cachedFNode;
    } else {
      for (let ni = 0; ni < window.HOME_NODES.length; ni++) { const nd = window.HOME_NODES[ni]; if (nd && nd.id === fNodeId) { fNode = nd; break; } }
      rig._cachedFNodeId = fNodeId; rig._cachedHomeNodesRef = window.HOME_NODES; rig._cachedFNode = fNode;
    }
  } else {
    rig._cachedFNodeId = ''; rig._cachedFNode = null;
  }
  const rawAct = fNode ? String(fNode.act || st?.stage?.homeActivity || '') : ''; const toolKey = rawAct === 'runecrafting' ? 'siphoning' : rawAct;
  const hasTool = Boolean(fNode && h.skillTools && h.skillTools[toolKey]);
  if (h._armRCombat && h._armRBare) { h._armRCombat.visible = !hasTool; h._armRBare.visible = hasTool; } else if (h.combatWepGrp) h.combatWepGrp.visible = !hasTool;
  if (h._armLCombat && h._armLBare) { h._armLCombat.visible = !hasTool; h._armLBare.visible = hasTool; } else if (h.offWepGrp) h.offWepGrp.visible = !hasTool;
  if (h.skillTools) { for (const k in h.skillTools) h.skillTools[k].visible = hasTool && k === toolKey; }
  const aa = st?.stage?._agiAnim; if (aa && !aa.done && now < aa.endMs) {
    const u = Math.max(0, Math.min(1, (now - aa.startMs) / Math.max(120, aa.durMs || 900))), kind = aa.obsType || 'leap', arc = Math.sin(u * Math.PI); const dxW = (aa.toGx - aa.fromGx) * 2.0, dzW = (aa.toGy - aa.fromGy) * 3.5901;
    if (Math.hypot(dxW, dzW) > 0.05) rig._yaw = Math.atan2(dxW, dzW);
    h.root.rotation.y = rig._yaw; h.pelvis.position.y = 0; if (kind === 'monkeybar') {
      const sw = Math.sin(u * Math.PI * 8); h.root.rotation.z = sw * 0.14; h.root.rotation.x = 0.18; h.pelvis.position.y = 0.12 + Math.abs(sw) * 0.08;
      if (h.armR) { h.armR.rotation.x = -2.75 + sw * 0.45; h.armR.rotation.z = -0.18; } if (h.armL) { h.armL.rotation.x = -2.75 - sw * 0.45; h.armL.rotation.z = 0.18; }
      if (h.legR) h.legR.rotation.x = 0.42 + sw * 0.36; if (h.legL) h.legL.rotation.x = 0.42 - sw * 0.36;
    } else if (kind === 'swing' || kind === 'chain') {
      h.root.rotation.x = Math.cos(u * Math.PI) * 0.48; h.pelvis.position.y = arc * 0.32; if (h.armR) { h.armR.rotation.x = -2.82; h.armR.rotation.z = -0.16; }
      if (h.armL) { h.armL.rotation.x = -2.82; h.armL.rotation.z = 0.16; } if (h.legR) h.legR.rotation.x = 0.65; if (h.legL) h.legL.rotation.x = 0.48;
    } else if (kind === 'wallrun') {
      const wr = Math.sin(u * Math.PI * 10); h.root.rotation.z = -0.44 * arc; if (h.torso) h.torso.rotation.x = 0.24; h.pelvis.position.y = 0.18 * arc;
      if (h.armR) { h.armR.rotation.x = -1.15; h.armR.rotation.z = -0.65; } if (h.armL) { h.armL.rotation.x = wr * 0.85; h.armL.rotation.z = 0.22; }
      if (h.legR) h.legR.rotation.x = -0.35 + wr * 0.72; if (h.legL) h.legL.rotation.x = -0.35 - wr * 0.72;
    } else if (kind === 'vault') {
      h.pelvis.position.y = arc * 0.56; if (h.torso) { h.torso.rotation.x = 0.55 * arc; h.torso.rotation.z = -0.48 * arc; }
      if (h.armR) { h.armR.rotation.x = 0.35; h.armR.rotation.z = -0.25; } if (h.armL) { h.armL.rotation.x = -1.45 * arc; h.armL.rotation.z = 0.45 * arc; }
      if (h.legR) h.legR.rotation.x = -1.15 * arc; if (h.legL) h.legL.rotation.x = -1.25 * arc;
    } else if (kind === 'bounce') {
      h.pelvis.position.y = arc * 0.82; if (h.torso) h.torso.rotation.x = -0.22 * arc;
      if (h.armR) { h.armR.rotation.x = -2.15 * arc; h.armR.rotation.z = -0.95 * arc; } if (h.armL) { h.armL.rotation.x = -2.15 * arc; h.armL.rotation.z = 0.95 * arc; }
      if (h.legR) h.legR.rotation.x = -0.85 * arc; if (h.legL) h.legL.rotation.x = 0.55 * arc;
    } else if (kind === 'catwalk') {
      const sp = Math.sin(u * Math.PI * 10); if (h.torso) h.torso.rotation.x = 0.22; h.pelvis.position.y = Math.abs(sp) * 0.09;
      if (h.armR) { h.armR.rotation.x = sp * 0.92; h.armR.rotation.z = -0.14; } if (h.armL) { h.armL.rotation.x = -sp * 0.92; h.armL.rotation.z = 0.14; }
      if (h.legR) h.legR.rotation.x = -sp * 0.88; if (h.legL) h.legL.rotation.x = sp * 0.88;
    } else if (kind === 'roll') {
      h.pelvis.position.y = arc * 0.34; h.root.rotation.x = u * Math.PI * 2.0; if (h.torso) h.torso.rotation.x = 0.45 * arc;
      if (h.armR) { h.armR.rotation.x = -1.35 * arc; h.armR.rotation.z = -0.35 * arc; } if (h.armL) { h.armL.rotation.x = -1.35 * arc; h.armL.rotation.z = 0.35 * arc; }
      if (h.legR) h.legR.rotation.x = -1.25 * arc; if (h.legL) h.legL.rotation.x = -1.25 * arc;
    } else if (kind === 'tightrope' || kind === 'beam') {
      const wob = Math.sin(u * Math.PI * 6); if (h.torso) h.torso.rotation.z = wob * 0.18; if (h.armR) { h.armR.rotation.x = -0.15; h.armR.rotation.z = -1.28 + wob * 0.18; }
      if (h.armL) { h.armL.rotation.x = -0.15; h.armL.rotation.z = 1.28 + wob * 0.18; } if (h.legR) h.legR.rotation.x = wob * 0.48; if (h.legL) h.legL.rotation.x = -wob * 0.48;
    } else if (kind === 'climb') {
      const cl = Math.sin(u * Math.PI * 6); if (h.torso) h.torso.rotation.x = 0.30; if (h.armR) h.armR.rotation.x = -2.20 + cl * 0.65; if (h.armL) h.armL.rotation.x = -2.20 - cl * 0.65;
      if (h.legR) h.legR.rotation.x = -0.58 - cl * 0.54; if (h.legL) h.legL.rotation.x = -0.58 + cl * 0.54;
    } else {
      h.pelvis.position.y = arc * 0.42; h.root.rotation.x = u * Math.PI * 2.0; if (h.armR) { h.armR.rotation.x = -1.65 * arc; h.armR.rotation.z = -0.35 * arc; }
      if (h.armL) { h.armL.rotation.x = -1.65 * arc; h.armL.rotation.z = 0.35 * arc; } if (h.legR) h.legR.rotation.x = -0.95 * arc; if (h.legL) h.legL.rotation.x = -0.75 * arc;
    } if (h.paperDoll) {
      h.paperDoll.rotation.y = -h.root.rotation.y;
      h.paperDoll.scale.set(Math.sin(rig._yaw) < -0.15 ? -1 : 1, 1, 1);
      h.paperDoll.rotation.z = 0;
    } if (Number.isFinite(pwx)) rig._lastPx = pwx; if (Number.isFinite(pwz)) rig._lastPz = pwz; if (h.auraRing) { h.auraRing.visible = Boolean(id.showAura || hasVoidCos); h.auraRing.rotation.z += 0.025; } return;
  }
  const sPx = Number.isFinite(pwx) ? pwx : (Number.isFinite(rig._lastPx) ? rig._lastPx : 0), sPz = Number.isFinite(pwz) ? pwz : (Number.isFinite(rig._lastPz) ? rig._lastPz : 0);
  if (!Number.isFinite(rig._smoothSpd)) rig._smoothSpd = 0; if (!Number.isFinite(rig._yaw)) rig._yaw = 0; if (!Number.isFinite(rig._walkPhase)) rig._walkPhase = 0;
  const dx = sPx - (Number.isFinite(rig._lastPx) ? rig._lastPx : sPx), dz = sPz - (Number.isFinite(rig._lastPz) ? rig._lastPz : sPz); rig._lastPx = sPx; rig._lastPz = sPz;
  const rawSpd = Math.hypot(dx, dz), spd = rawSpd > 6.0 ? 0 : rawSpd;
  rig._smoothSpd += (Math.min(1, spd * 10) - rig._smoothSpd) * 0.25;
  if (spd > 0.002) {
    const twoPi = Math.PI * 2;
    const dY = ((Math.atan2(dx, dz) - rig._yaw + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
    if (Number.isFinite(dY)) rig._yaw = ((rig._yaw + dY * 0.28 + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  } else if (fNode && st?.stage?.playerTile) {
    const ndx = (fNode.gx - st.stage.playerTile.x) * 2.0, ndz = (fNode.gy - st.stage.playerTile.y) * 3.5901; if (Math.hypot(ndx, ndz) > 0.08) rig._yaw = Math.atan2(ndx, ndz);
  }
  const seatRaw = st?.stage?.playerTile?.seatedAt || st?.stage?.seatedAt;
  if (seatRaw && st?.stage?.playerTile) {
    const ptNow = st.stage.playerTile;
    const isObjSeat = typeof seatRaw === 'object';
    const seatGx = isObjSeat ? seatRaw.gx : ptNow.x;
    const seatGy = isObjSeat ? seatRaw.gy : ptNow.y;
    const dSeat = Math.hypot(seatGx - ptNow.x, seatGy - ptNow.y);
    const dTarget = Math.hypot(seatGx - (ptNow.tx ?? seatGx), seatGy - (ptNow.ty ?? seatGy));
    if (dTarget > 0.65 || spd >= 0.03) {
      if (isObjSeat) delete st.stage.seatedAt;
      ptNow.seatedAt = '';
      ptNow.seatType = '';
    } else if (dSeat <= 0.65 && spd < 0.02) {
      const sType = isObjSeat ? seatRaw.seatType : (ptNow.seatType || (String(seatRaw).includes('stool') ? 'stool' : 'chair'));
      const fYaw = isObjSeat && Number.isFinite(seatRaw.faceYaw) ? seatRaw.faceYaw : (Number.isFinite(ptNow.facingYaw) ? ptNow.facingYaw : 0);
      rig._yaw = fYaw;
      h.root.rotation.y = fYaw;
      if (h.pelvis) h.pelvis.position.y = sType === 'stool' ? -0.06 : -0.16;
      if (h.torso) h.torso.rotation.set(sType === 'stool' ? 0.05 : -0.04, 0, 0);
      if (h.legR) { h.legR.rotation.x = sType === 'stool' ? -0.68 : -1.18; h.legR.position.z = sType === 'stool' ? 0.12 : 0.18; }
      if (h.legL) { h.legL.rotation.x = sType === 'stool' ? -0.68 : -1.18; h.legL.position.z = sType === 'stool' ? 0.12 : 0.18; }
      if (h.armR) h.armR.rotation.set(-0.48, 0, -0.08);
      if (h.armL) h.armL.rotation.set(-0.48, 0, 0.08);
      if (h.paperDoll) h.paperDoll.rotation.y = -h.root.rotation.y;
      return;
    }
  }
  h.root.rotation.y = rig._yaw;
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
    } if (h.paperDoll) {
      const gPulse = Math.sin(qNow * 0.009);
      h.paperDoll.rotation.y = -h.root.rotation.y;
      h.paperDoll.scale.set((Math.sin(rig._yaw) < -0.15 ? -1 : 1) * (1 - gPulse * 0.03), 1 + gPulse * 0.04, 1);
      h.paperDoll.rotation.z = gPulse * 0.05;
      if (h.paperDollLayers && h.paperDollLayers.weapon_hand) h.paperDollLayers.weapon_hand.rotation.z = -0.22 + gPulse * 0.55;
    } if (h.tail) h.tail.rotation.y = Math.sin(qNow * 0.005) * 0.22; return;
  }
  const walkDt = Math.max(0.45, Math.min(2.4, (now - (rig._lastWalkMs || (now - 16.67))) / 16.667)); rig._lastWalkMs = now;
  rig._walkPhase = (rig._walkPhase + rig._smoothSpd * 0.26 * walkDt) % (Math.PI * 200); const wp = (api && api.stopMotion) ? Math.floor(rig._walkPhase * 4) * 0.25 : rig._walkPhase, sw = Math.sin(wp) * rig._smoothSpd;
  if (h.pelvis) h.pelvis.position.y = Math.abs(Math.cos(wp)) * 0.045 * rig._smoothSpd + Math.sin(qNow * 0.0032) * 0.012;
  if (h.paperDoll) {
    const faceSign = Math.sin(rig._yaw) < -0.15 ? -1 : 1;
    const breath = Math.sin(qNow * 0.0036) * 0.022;
    const bounce = Math.abs(Math.sin(wp)) * 0.065 * rig._smoothSpd;
    const atkAge = Math.max(0, now - (st?.stage?.lastAttackMs || st?.stage?.lastPlayerAttackMs || 0));
    const atkSwing = atkAge < 260 ? Math.sin((atkAge / 260) * Math.PI) * 1.15 : 0;
    const sy = 1 + bounce + breath;
    const sx = faceSign * (1 - (bounce + breath) * 0.45);
    h.paperDoll.rotation.y = -h.root.rotation.y;
    h.paperDoll.scale.set(sx, sy, 1);
    h.paperDoll.rotation.z = sw * 0.065 - atkSwing * 0.06;
    if (h.paperDollLayers) {
      if (h.paperDollLayers.weapon_hand) h.paperDollLayers.weapon_hand.rotation.z = -0.18 + sw * 0.42 - atkSwing;
      if (h.paperDollLayers.hair_front) h.paperDollLayers.hair_front.rotation.z = -sw * 0.045 - atkSwing * 0.06;
      if (h.paperDollLayers.hair_back) h.paperDollLayers.hair_back.rotation.z = -sw * 0.06 - atkSwing * 0.08;
    }
  }
  if (h.legR) h.legR.rotation.x = sw * 0.65; if (h.legL) h.legL.rotation.x = -sw * 0.65;
  if (wepKind === 'bow' && !hasTool) {
    if (h.armL) { h.armL.rotation.x = -0.46 + sw * 0.16; h.armL.rotation.z = 0.08; }
    if (h.armR) { h.armR.rotation.x = -0.34 - sw * 0.22; h.armR.rotation.z = -0.14; }
  } else {
    const idleBreathe = rig._smoothSpd < 0.02 ? Math.sin(qNow * 0.0032) * 0.035 : 0;
    if (h.armR) h.armR.rotation.x = -sw * 0.55 - idleBreathe;
    if (h.armL) h.armL.rotation.x = sw * 0.55 - idleBreathe;
  }
  if (st?.stage?.onRooftop && st?.stage?.rooftopObsType === 'tightrope' && spd < 0.01) {
    const bal = Math.sin(qNow * 0.008) * 0.14; if (h.torso) h.torso.rotation.z = bal; if (h.armR) { h.armR.rotation.x = -0.24; h.armR.rotation.z = -1.10 + bal; } if (h.armL) { h.armL.rotation.x = -0.24; h.armL.rotation.z = 1.10 + bal; }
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
