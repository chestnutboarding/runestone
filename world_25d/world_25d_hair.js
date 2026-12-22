(function () {
  if (window.RS25D_HAIR && window.RS25D_HAIR._v1) return;

const GROWSTONE_HAIR_PRESETS = {
  hiro: {
    name: 'Hiro Swept Spikes',
    scalp: { sq: 3.25, puff: 1.0, topY: 0.59 },
    spikes: [
      { pts: [[0.10, 0.50, 0.18], [-0.08, 0.44, 0.30], [-0.28, 0.44, 0.30], [-0.42, 0.48, 0.24]], ws: [0.125, 0.115, 0.088, 0.022], ts: [0.076, 0.068, 0.052, 0.018] },
      { pts: [[0.16, 0.50, 0.16], [0.04, 0.42, 0.30], [-0.08, 0.33, 0.31]], ws: [0.105, 0.092, 0.024], ts: [0.064, 0.056, 0.018] },
      { pts: [[-0.08, 0.54, 0.06], [-0.26, 0.62, 0.08], [-0.42, 0.60, 0.04]], ws: [0.10, 0.086, 0.018], ts: [0.064, 0.052, 0.016] },
      { sym: true, pts: [[0.30, 0.40, 0.12], [0.35, 0.26, 0.12], [0.32, 0.12, 0.10]], ws: [0.076, 0.072, 0.026], ts: [0.048, 0.044, 0.020] }
    ]
  },
  ninja: {
    name: 'Ninja Wild Spikes + Headband',
    scalp: { sq: 3.2, puff: 1.02, topY: 0.60 },
    headband: { color: '#1b2430', y: 0.39, tails: true },
    spikes: [
      { pts: [[0.04, 0.50, 0.18], [-0.14, 0.68, 0.26], [-0.30, 0.80, 0.22]], ws: [0.12, 0.10, 0.016], ts: [0.08, 0.068, 0.014] },
      { pts: [[-0.06, 0.54, 0.08], [-0.28, 0.66, 0.12], [-0.48, 0.64, 0.06]], ws: [0.11, 0.095, 0.016], ts: [0.075, 0.062, 0.014] },
      { pts: [[0.08, 0.54, 0.04], [0.22, 0.72, 0.04], [0.32, 0.82, -0.04]], ws: [0.115, 0.095, 0.016], ts: [0.078, 0.064, 0.014] },
      { pts: [[0.18, 0.48, -0.04], [0.38, 0.58, -0.10], [0.50, 0.54, -0.14]], ws: [0.105, 0.088, 0.015], ts: [0.068, 0.054, 0.014] }
    ]
  },
  kunoichi: {
    name: 'Kunoichi High Ponytail',
    scalp: { sq: 3.25, puff: 1.0, topY: 0.59 },
    spikes: [
      { sym: true, pts: [[0.05, 0.50, 0.18], [0.24, 0.40, 0.27], [0.34, 0.16, 0.18]], ws: [0.11, 0.115, 0.036], ts: [0.068, 0.064, 0.024] },
      { pts: [[0.0, 0.50, 0.22], [-0.04, 0.41, 0.30], [-0.08, 0.34, 0.30]], ws: [0.085, 0.075, 0.024], ts: [0.050, 0.044, 0.018] }
    ],
    ponytail: { tie: [0, 0.54, -0.22], pts: [[0, 0.55, -0.23], [0.08, 0.68, -0.38], [0.16, 0.46, -0.52], [0.10, 0.16, -0.48], [0.22, 0.14, -0.38]], ws: [0.105, 0.155, 0.135, 0.095, 0.024], ts: [0.088, 0.125, 0.105, 0.076, 0.020] }
  },
  miho: {
    name: 'Miho Parted M-Bangs + Braids',
    scalp: { sq: 3.25, puff: 1.0, topY: 0.59 },
    spikes: [
      { pts: [[0, 0.52, 0.20], [0, 0.40, 0.30], [0, 0.31, 0.30]], ws: [0.092, 0.082, 0.024], ts: [0.056, 0.048, 0.020] },
      { sym: true, pts: [[0.12, 0.50, 0.18], [0.28, 0.36, 0.24], [0.35, 0.12, 0.16]], ws: [0.105, 0.105, 0.040], ts: [0.064, 0.060, 0.026] }
    ],
    braids: [{ sym: true, pts: [[0.32, 0.26, 0.10], [0.36, 0.06, 0.16], [0.26, -0.14, 0.20]], ws: [0.088, 0.086, 0.032], ts: [0.066, 0.064, 0.026] }]
  },
  kassy: {
    name: 'Kassy Messy High Bun',
    scalp: { sq: 3.2, puff: 1.0, topY: 0.59 },
    spikes: [
      { sym: true, pts: [[0.04, 0.50, 0.20], [0.24, 0.40, 0.26], [0.34, 0.10, 0.16]], ws: [0.105, 0.105, 0.030], ts: [0.064, 0.060, 0.022] }
    ],
    bun: { pos: [0.04, 0.64, -0.14], r: 0.155, scale: [1.15, 0.88, 1.05], wisps: true }
  }
};

function readActiveHairBlueprint() {
  try {
    if (typeof state !== 'undefined' && state?.identity?.customHairBp && typeof state.identity.customHairBp === 'object') {
      return state.identity.customHairBp;
    }
    const raw = localStorage.getItem('rs_custom_hair_bp_v1');
    if (raw) { const parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed; }
  } catch (e) {}
  return null;
}

window.RS25D_HAIR_STUDIO = {
  presets: GROWSTONE_HAIR_PRESETS,
  getActiveBlueprint: readActiveHairBlueprint,
  setCustomBlueprint(bp) {
    try {
      if (!bp || typeof bp !== 'object') return false;
      localStorage.setItem('rs_custom_hair_bp_v1', JSON.stringify(bp));
      if (typeof state !== 'undefined' && state && state.identity) state.identity.customHairBp = bp;
      if (window.RS25D_RIG) window.RS25D_RIG._lastSig = '';
      return true;
    } catch (e) { return false; }
  },
  clearCustomBlueprint() {
    try {
      localStorage.removeItem('rs_custom_hair_bp_v1');
      if (typeof state !== 'undefined' && state && state.identity) delete state.identity.customHairBp;
      if (window.RS25D_RIG) window.RS25D_RIG._lastSig = '';
      return true;
    } catch (e) { return false; }
  }
};

function makeBorderlandsHairAtlas(topHex, midHex, rootHex, isBeard) {
  topHex = topHex || '#d4ae62'; midHex = midHex || '#8c6830'; rootHex = rootHex || '#3d2810';
  const aCache = makeBorderlandsHairAtlas._cache || (makeBorderlandsHairAtlas._cache = new Map());
  const aKey = [topHex, midHex, rootHex, isBeard ? 1 : 0].join('|');
  if (aCache.has(aKey)) {
    const hit = aCache.get(aKey);
    aCache.delete(aKey);
    aCache.set(aKey, hit);
    return hit;
  }
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  if (!g) return null;
  const bg = g.createLinearGradient(0, 0, 0, 256);
  if (isBeard) {
    bg.addColorStop(0.00, midHex); bg.addColorStop(0.58, midHex); bg.addColorStop(0.64, rootHex); bg.addColorStop(1.00, rootHex);
  } else {
    bg.addColorStop(0.00, topHex); bg.addColorStop(0.30, topHex); bg.addColorStop(0.36, midHex); bg.addColorStop(0.76, midHex); bg.addColorStop(0.84, rootHex); bg.addColorStop(1.00, rootHex);
  }
  g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
  if (!isBeard) {
    g.fillStyle = topHex; g.globalAlpha = 0.45;
    g.beginPath(); g.moveTo(0, 42);
    for (let x = 0; x <= 256; x += 32) g.lineTo(x, 42 + ((x / 32) % 2 === 0 ? -8 : 6));
    for (let x = 256; x >= 0; x -= 32) g.lineTo(x, 66 + ((x / 32) % 2 === 0 ? -6 : 8));
    g.closePath(); g.fill();
  }
  const count = isBeard ? 6 : 8;
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = Math.round((i + 0.5) * (256 / count));
    if (!isBeard) {
      g.strokeStyle = topHex; g.globalAlpha = 0.28; g.lineWidth = 8.0;
      g.beginPath(); g.moveTo(x + 4, 18); g.quadraticCurveTo(x + 1, 86, x + 4, 152); g.stroke();
    }
    g.strokeStyle = rootHex; g.globalAlpha = isBeard ? 0.44 : 0.34; g.lineWidth = i % 2 === 0 ? 2.6 : 1.8;
    g.beginPath(); g.moveTo(x - 4, isBeard ? 20 : 34); g.quadraticCurveTo(x - 1, 138, x - 5, 246); g.stroke();
  }
  g.globalAlpha = 1;
  const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding; tx.anisotropy = 4;
  tx.wrapS = THREE.RepeatWrapping; tx.wrapT = THREE.ClampToEdgeWrapping;
  tx._rsShared = true; tx.userData._rsShared = true;
  if (aCache.size >= 48) {
    const oldK = aCache.keys().next().value;
    const oldTx = aCache.get(oldK);
    aCache.delete(oldK);
    if (oldTx) {
      try { if (oldTx.image && typeof oldTx.image.width === 'number') { oldTx.image.width = 0; oldTx.image.height = 0; } } catch (e) {}
      try { oldTx.dispose(); } catch (e) {}
    }
  }
  aCache.set(aKey, tx);
  return tx;
}

function sweepRibbon(pts, widths, thicks, mat, refC, opts = {}) {
  if (!Array.isArray(pts) || pts.length < 2) return new THREE.Group();
  const api = window.RS25D;
  const segs = Math.max(4, opts.segs || 12), roll = opts.roll || 0, nBlend = opts.normalBlend ?? 0.78, outW = opts.outline ?? 0.0045;
  const wArr = (Array.isArray(widths) && widths.length) ? widths : [0.06, 0.01];
  const tArr = (Array.isArray(thicks) && thicks.length) ? thicks : [0.035, 0.008];
  const gCache = sweepRibbon._geoCache || (sweepRibbon._geoCache = new Map());
  const q = n => Math.round((Number(n) || 0) * 1000);
  const gKey = pts.map(p => q(p[0]) + ',' + q(p[1]) + ',' + q(p[2])).join(';') + '|' + wArr.map(q).join(',') + '|' + tArr.map(q).join(',') + '|' + q(refC.x) + ',' + q(refC.y) + ',' + q(refC.z) + '|' + segs + '|' + q(roll) + '|' + q(nBlend);
  let geo = gCache.get(gKey);
  if (geo) {
    gCache.delete(gKey);
    gCache.set(gKey, geo);
  } else {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    const prof = [[-1.00,0.00,0],[-0.82,0.58,0.14],[-0.42,0.92,0.30],[0,1.00,0.48],[0.42,0.92,0.66],[0.82,0.58,0.82],[1.00,0.00,0.92],[0.68,-0.58,0.94],[0,-0.76,0.96],[-0.68,-0.58,0.98],[-1.00,0.00,1]];
    const S = prof.length, pos = [], uvs = [], idx = [];
    const sA = (arr, u) => { const f = u * (arr.length - 1), i0 = Math.floor(f), i1 = Math.min(arr.length - 1, i0 + 1); return arr[i0] + (arr[i1] - arr[i0]) * (f - i0); };
    const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), R = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const v = i / segs; curve.getPointAt(v, P); curve.getTangentAt(v, T);
      if (T.lengthSq() < 1e-8) T.set(0, 1, 0); else T.normalize();
      N.copy(P).sub(refC); N.addScaledVector(T, -N.dot(T));
      if (N.lengthSq() < 1e-6) N.set(0, 1, 0).addScaledVector(T, -T.y);
      if (N.lengthSq() < 1e-6) N.set(1, 0, 0).addScaledVector(T, -T.x);
      N.normalize(); R.crossVectors(N, T);
      if (R.lengthSq() < 1e-8) R.set(1, 0, 0); else R.normalize();
      if (roll) {
        const ang = roll * v, ca = Math.cos(ang), sa = Math.sin(ang);
        const rx0 = R.x, ry0 = R.y, rz0 = R.z;
        R.set(rx0 * ca + N.x * sa, ry0 * ca + N.y * sa, rz0 * ca + N.z * sa).normalize();
        N.crossVectors(T, R).normalize();
      }
      const tipFade = i === segs ? 0.06 : (i === segs - 1 ? 0.62 : 1.0);
      const w = sA(wArr, v) * tipFade, th = sA(tArr, v) * tipFade;
      for (let j = 0; j < S; j++) {
        const pr = prof[j];
        pos.push(P.x + R.x * pr[0] * w + N.x * pr[1] * th, P.y + R.y * pr[0] * w + N.y * pr[1] * th, P.z + R.z * pr[0] * w + N.z * pr[1] * th);
        uvs.push(pr[2], 1.0 - v);
      }
    }
    for (let i = 0; i < segs; i++) {
      const b0 = i * S, b1 = (i + 1) * S;
      for (let j = 0; j < S - 1; j++) { const a = b0 + j, b = b0 + j + 1, c = b1 + j + 1, d = b1 + j; idx.push(a, d, c, a, c, b); }
    }
    const tipCenter = pos.length / 3;
    curve.getPointAt(1, P); pos.push(P.x, P.y, P.z); uvs.push(0.5, 0.0);
    const lastB = segs * S;
    for (let j = 0; j < S - 1; j++) idx.push(lastB + j, tipCenter, lastB + j + 1);
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const nAttr = geo.attributes.normal, pAttr = geo.attributes.position, tmp = new THREE.Vector3();
    for (let k = 0; k < pAttr.count; k++) {
      tmp.set(pAttr.getX(k) - refC.x, pAttr.getY(k) - refC.y, pAttr.getZ(k) - refC.z);
      if (tmp.lengthSq() > 1e-8) tmp.normalize(); else tmp.set(0, 1, 0);
      const nx = nAttr.getX(k) * (1 - nBlend) + tmp.x * nBlend, ny = nAttr.getY(k) * (1 - nBlend) + tmp.y * nBlend, nz = nAttr.getZ(k) * (1 - nBlend) + tmp.z * nBlend;
      const len = Math.hypot(nx, ny, nz) || 1; nAttr.setXYZ(k, nx / len, ny / len, nz / len);
    }
    nAttr.needsUpdate = true;
    geo.userData._rsShared = true;
    if (gCache.size >= 256) gCache.delete(gCache.keys().next().value);
    gCache.set(gKey, geo);
  }
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
  if (api && api.curLook === 'ink' && outW > 0 && typeof api.makeSmoothOutlineMesh === 'function') m.add(api.makeSmoothOutlineMesh(geo, outW));
  return m;
}

function buildBorderlandsHairHook(h, r, t, rawWH, isFem, hasBeard) {
  const api = window.RS25D, rig = window.RS25D_RIG, hc = window.RS25D_HERO;
  if (!api || !rig || !h || !h.head || !r || !t) return;
  const wH = Number(rawWH) || 1.0;
  const headGroup = h.head, headCenter = new THREE.Vector3(0, 0.28, 0.0);
  const hairStyle = Number(typeof state !== 'undefined' ? (state?.identity?.hairStyle || 0) : 0) || (isFem ? (r.defHairFem || 3) : (r.defHair || 1));
  const hornStyle = Number(typeof state !== 'undefined' ? (state?.identity?.hornStyle ?? -1) : -1) >= 0 ? Number(state.identity.hornStyle) : (r.defHorn || 0);
  let hTop = r.hairTop, hMid = r.hairMid, hRoot = r.hairRoot;
  const customHCol = (typeof state !== 'undefined' && state?.identity?.hairColor) || 'race';
  if (customHCol && customHCol !== 'race') {
    try {
      const bc = new THREE.Color(customHCol);
      hMid = '#' + bc.getHexString();
      hTop = '#' + bc.clone().lerp(new THREE.Color(0xffffff), 0.24).getHexString();
      hRoot = '#' + bc.clone().multiplyScalar(0.45).getHexString();
    } catch (e) {}
  }
  const hairTex = makeBorderlandsHairAtlas(hTop, hMid, hRoot, false);
  const _uGrad = buildBorderlandsHairHook._sculptGradRgba || (buildBorderlandsHairHook._sculptGradRgba = (() => {
    const dt = new THREE.DataTexture(new Uint8Array([146, 146, 146, 255, 212, 212, 212, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    dt.minFilter = dt.magFilter = THREE.NearestFilter;
    dt.generateMipmaps = false;
    dt.needsUpdate = true;
    return dt;
  })());
  const _uCache = buildBorderlandsHairHook._sculptTexCache || (buildBorderlandsHairHook._sculptTexCache = new Map());
  const _uKey = [hTop, hMid, hRoot].join('|');
  let _uTex = _uCache.get(_uKey);
  if (!_uTex) {
    const sc = document.createElement('canvas'); sc.width = 128; sc.height = 128;
    const sg = sc.getContext('2d');
    if (sg) {
      const bg = sg.createLinearGradient(0, 0, 0, 128);
      bg.addColorStop(0.00, hTop || '#d4ae62');
      bg.addColorStop(0.28, hTop || '#d4ae62');
      bg.addColorStop(0.56, hMid || '#8c6830');
      bg.addColorStop(0.84, hMid || '#8c6830');
      bg.addColorStop(1.00, hRoot || '#3d2810');
      sg.fillStyle = bg; sg.fillRect(0, 0, 128, 128);
      sg.globalAlpha = 0.24; sg.fillStyle = '#fff8e7';
      sg.beginPath(); sg.ellipse(64, 34, 66, 9, 0, 0, Math.PI * 2); sg.fill();
      sg.globalAlpha = 1.0;
      _uTex = new THREE.CanvasTexture(sc);
      _uTex.encoding = THREE.sRGBEncoding;
      _uTex.wrapS = THREE.RepeatWrapping; _uTex.wrapT = THREE.ClampToEdgeWrapping;
      _uTex._rsShared = true; _uTex.userData._rsShared = true;
      _uCache.set(_uKey, _uTex);
    }
  }
  const hairMat = new THREE.MeshToonMaterial({
    color: _uTex ? 0xffffff : (hMid || '#8c6830'),
    map: _uTex || hairTex || null,
    gradientMap: _uGrad,
    toneMapped: false
  });
  const mTrim = rig.mTrim || rig.makeInkMat({ color: t.trim, rough: 0.99, metal: 0.0, crease: 0.60 });
  const mBand = rig.makeInkMat({ color: '#1b2430', rough: 0.99, metal: 0.0, crease: 0.62 });

  const subJawPt = (phi, y, radScale = 1.0, zPush = 0) => {
    const ux = Math.sin(phi), uz = Math.cos(phi), sq = 3.1;
    const den = Math.pow(Math.pow(Math.abs(ux), sq) + Math.pow(Math.abs(uz), sq), 1 / sq) || 1;
    let sx = ux / den, sz = uz / den; if (sz > 0) sz *= (1 - 0.14 * sz * sz);
    let rx, rz, zOff;
    if (y >= 0.085) { const u = Math.min(1, (y - 0.085) / 0.16); rx = (0.305 - 0.008 * u) * wH; rz = 0.278 + 0.006 * u; zOff = 0.018 - 0.008 * u; }
    else if (y >= 0.00) { const k = Math.pow(Math.max(0, y / 0.085), 0.56); rx = (0.168 + 0.137 * k) * wH; rz = 0.158 + 0.120 * k; zOff = 0.010 + 0.008 * k; }
    else { const d = Math.min(0.08, -y); rx = Math.max(0.04, (0.168 - d * 1.15) * wH); rz = Math.max(0.05, 0.158 - d * 0.85); zOff = 0.014 + d * 0.04; }
    return [sx * rx * radScale, y, zOff + sz * rz * radScale + zPush];
  };
  const addRib = (pts, ws, ts, mat, opts = {}) => { const m = sweepRibbon(pts, ws, ts, mat || hairMat, opts.center || headCenter, opts); headGroup.add(m); return m; };
  const addLock = (pts, ws, ts, opts = {}) => addRib(pts, ws, ts, hairMat, Object.assign({ segs: 14, outline: 0.0036, normalBlend: 0.84 }, opts));
  const addSymLock = (pts, ws, ts, opts = {}) => {
    addLock(pts, ws, ts, opts);
    addLock(pts.map(p => [-p[0], p[1], p[2]]), ws, ts, opts);
  };

  const buildHairCap = (isAfro, bDrop, topY) => {
    const rings = isAfro ? [
      { y: 0.29, rx: 0.255 * wH, rz: 0.235, zOff: -0.006, sq: 2.2, fLift: 0.09, bDrop: false, wave: 0 },
      { y: 0.30, rx: 0.375 * wH, rz: 0.345, zOff: -0.010, sq: 2.08, fLift: 0.095, bDrop: true, wave: 0.032 },
      { y: 0.43, rx: 0.425 * wH, rz: 0.390, zOff: -0.014, sq: 2.02, fLift: 0.025, wave: 0.042 },
      { y: 0.56, rx: 0.415 * wH, rz: 0.380, zOff: -0.014, sq: 2.00, wave: 0.042 },
      { y: 0.67, rx: 0.305 * wH, rz: 0.280, zOff: -0.014, sq: 2.00, wave: 0.032 },
      { y: 0.73, rx: 0.145 * wH, rz: 0.135, zOff: -0.014, sq: 2.00, wave: 0.016 }
    ] : [
      { y: 0.27, rx: 0.298 * wH, rz: 0.280, zOff: -0.008, sq: 2.68, flatFront: 0.18, fLift: 0.114, bDrop: true, wave: 0.006 },
      { y: 0.315, rx: 0.324 * wH, rz: 0.306, zOff: -0.009, sq: 2.74, flatFront: 0.16, fLift: 0.088, bDrop: true, wave: 0.008 },
      { y: 0.40, rx: 0.328 * wH, rz: 0.312, zOff: -0.010, sq: 2.66, flatFront: 0.13, fLift: 0.036, bLift: -0.018, wave: 0.006 },
      { y: 0.49, rx: 0.304 * wH, rz: 0.290, zOff: -0.010, sq: 2.48, fLift: 0.012, wave: 0.004 },
      { y: topY - 0.032, rx: 0.228 * wH, rz: 0.218, zOff: -0.010, sq: 2.28, wave: 0 },
      { y: topY - 0.006, rx: 0.108 * wH, rz: 0.102, zOff: -0.010, sq: 2.08, wave: 0 }
    ];
    const segs = isAfro ? 26 : 24, su = segs + 1, pos = [], uvs = [], idx = [];
    rings.forEach((rg, ri) => {
      const v = Math.max(0, (ri - 0.4) / (rings.length - 0.4));
      for (let i = 0; i <= segs; i++) {
        const uFrac = i / segs, a = uFrac * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a);
        const den = Math.pow(Math.pow(Math.abs(sa), rg.sq) + Math.pow(Math.abs(ca), rg.sq), 1 / rg.sq) || 1;
        let sx = sa / den, sz = ca / den, yOff = 0;
        if (rg.flatFront && sz > 0) sz *= (1 - rg.flatFront * sz * sz);
        if (ca > 0 && rg.fLift) yOff = rg.fLift * Math.pow(ca, 0.85);
        else if (ca < 0 && rg.bDrop) yOff = (bDrop - rg.y) * Math.pow(-ca, 0.85);
        else if (ca < 0 && rg.bLift) yOff = rg.bLift * Math.pow(-ca, 0.85);
        const lobe = rg.wave
          ? (isAfro ? (1 + rg.wave * (0.65 * Math.sin(a * 9 + ri * 1.4) + 0.35 * Math.cos(a * 5 - ri * 0.9))) : (1 + rg.wave * Math.sin(a * 6)))
          : 1;
        pos.push(sx * rg.rx * lobe, rg.y + yOff, rg.zOff + sz * rg.rz * lobe);
        uvs.push(uFrac * 2.0, v);
      }
    });
    const crownIdx = pos.length / 3;
    pos.push(0, topY, -0.010); uvs.push(0.5, 1.0);
    for (let k = 0; k < rings.length - 1; k++) {
      const r0 = k * su, r1 = (k + 1) * su;
      for (let i = 0; i < segs; i++) { const a0 = r0 + i, b0 = r0 + i + 1, c0 = r1 + i + 1, d0 = r1 + i; idx.push(a0, b0, c0, a0, c0, d0); }
    }
    const lastR = (rings.length - 1) * su;
    for (let i = 0; i < segs; i++) idx.push(lastR + i, lastR + i + 1, crownIdx);
    const capGeo = new THREE.BufferGeometry();
    capGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    capGeo.setIndex(idx); capGeo.computeVertexNormals();
    const nA = capGeo.attributes.normal, pA = capGeo.attributes.position, tv = new THREE.Vector3();
    for (let k = 0; k < pA.count; k++) {
      tv.set(pA.getX(k) - headCenter.x, pA.getY(k) - headCenter.y, pA.getZ(k) - headCenter.z).normalize();
      const nx = nA.getX(k) * 0.22 + tv.x * 0.78, ny = nA.getY(k) * 0.22 + tv.y * 0.78, nz = nA.getZ(k) * 0.22 + tv.z * 0.78;
      const ln = Math.hypot(nx, ny, nz) || 1; nA.setXYZ(k, nx / ln, ny / ln, nz / ln);
    }
    nA.needsUpdate = true;
    const capMesh = new THREE.Mesh(capGeo, hairMat);
    capMesh.castShadow = capMesh.receiveShadow = api.curLook !== 'ink';
    if (api.curLook === 'ink' && typeof api.makeSmoothOutlineMesh === 'function') capMesh.add(api.makeSmoothOutlineMesh(capGeo, isAfro ? 0.011 : 0.0082));
    headGroup.add(capMesh);
  };

  const addNapeLayers = (dropY, spread = 1.0, opts = {}) => {
    const tuck = opts.tuck || 0;
    const flare = opts.flare || 0;
    const strands = [
      { bx: -0.22, dY: 0.025, zB: -0.270, sw: -0.012, w0: 0.102, w1: 0.108 },
      { bx: -0.11, dY: -0.012, zB: -0.302, sw: -0.006, w0: 0.108, w1: 0.114 },
      { bx: 0.00, dY: 0.006, zB: -0.314, sw: 0.00, w0: 0.114, w1: 0.118 },
      { bx: 0.11, dY: -0.014, zB: -0.300, sw: 0.006, w0: 0.108, w1: 0.114 },
      { bx: 0.22, dY: 0.022, zB: -0.270, sw: 0.012, w0: 0.102, w1: 0.108 }
    ];
    strands.forEach((s) => {
      const tipX = (s.bx * (1.0 - tuck) + s.sw + Math.sign(s.bx || 0) * flare) * spread * wH;
      const midX = (s.bx * 1.03 * spread) * wH;
      const tipZ = s.zB + (tuck > 0 ? 0.072 : 0.028 - flare * 0.35);
      addLock(
        [[s.bx * 0.90 * wH, 0.49, -0.175], [midX, 0.25, s.zB], [tipX, dropY + s.dY, tipZ]],
        [s.w0 * 0.96, s.w1, 0.030],
        [0.056, 0.068, 0.022],
        { segs: 16, outline: 0.0036, normalBlend: 0.88 }
      );
    });
  };

  const buildSculptedVolumeHair = () => {
    const segU = 40, segV = 18, su = segU + 1;
    const pos = [], uvs = [], idx = [];
    const topY = 0.618, zOff = -0.014;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = bottom edge, 1 = crown apex
      const arch = Math.sin(v * Math.PI * 0.5);
      const radProf = Math.pow(Math.max(0.0, 1.0 - Math.pow(v, 2.25)), 0.44);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const a = u * Math.PI * 2; // 0 = front (+Z), PI = back (-Z)
        const sa = Math.sin(a), ca = Math.cos(a);
        const frontW = Math.max(0, ca);
        const backW = Math.max(0, -ca);
        const sideW = Math.abs(sa);
        // Sculpted asymmetric side-part bangs, tapered cheek frames, deeper V-layered nape
        const partBias = Math.exp(-Math.pow((sa + 0.20) / 0.30, 2)) * frontW;
        const fringeTips = (0.032 * Math.cos(a * 5 + 0.55) - 0.024 * Math.sin(a * 3 - 0.3)) * Math.pow(frontW, 1.25);
        const sideEarClear = Math.exp(-Math.pow((ca + 0.08) / 0.28, 2)) * Math.pow(sideW, 2.0);
        const sideTip = -0.135 * Math.pow(sideW, 2.2) * (1 - 0.25 * backW) + 0.095 * sideEarClear;
        const napeV = -0.205 * Math.pow(backW, 1.55) - 0.042 * Math.pow(backW, 3.0);
        const napeTips = 0.026 * Math.cos(a * 7 + 0.2) * Math.pow(backW, 1.4);
        const yBot = 0.316 + 0.088 * partBias + fringeTips + sideTip + napeV + napeTips;
        const crownLift = 0.018 * Math.sin(v * Math.PI) * (0.6 + 0.4 * backW);
        const y = yBot + (topY - yBot) * (0.24 * v + 0.76 * arch) + crownLift;
        // Super-ellipsoid slightly softened so it hugs the chibi skull without looking boxy
        const sq = 2.40 + 0.22 * (1 - v);
        const den = Math.pow(Math.pow(Math.abs(sa), sq) + Math.pow(Math.abs(ca), sq), 1 / sq) || 1;
        const sx = sa / den, sz = ca / den;
        // Softer vertical fluting to avoid triggering jagged cel-shader crease seams
        const fluteFade = Math.sin(Math.min(1, v * 1.12) * Math.PI) * (1 - 0.5 * v);
        const flute = 1.0 + fluteFade * (0.022 * Math.cos(a * 9 + 0.4 * v) + 0.010 * Math.sin(a * 15 - 0.6 * v));
        // Stronger inward tuck along lower jaw/nape hem to avoid helmet-bowl flare
        const hemTuck = v < 0.24 ? (0.90 + 0.10 * Math.pow(v / 0.24, 0.85)) : 1.0;
        const rx = 0.344 * wH * radProf * flute * hemTuck;
        const rz = 0.324 * radProf * flute * hemTuck;
        pos.push(sx * rx, y, zOff + sz * rz);
        uvs.push(u * 2.0, v);
      }
    }
    const apexIdx = pos.length / 3;
    pos.push(0, topY + 0.008, zOff);
    uvs.push(0.5, 1.0);
    for (let iv = 0; iv < segV; iv++) {
      const r0 = iv * su, r1 = (iv + 1) * su;
      for (let iu = 0; iu < segU; iu++) {
        const a0 = r0 + iu, b0 = a0 + 1, c0 = r1 + iu + 1, d0 = r1 + iu;
        idx.push(a0, b0, c0, a0, c0, d0);
      }
    }
    const lastR = segV * su;
    for (let iu = 0; iu < segU; iu++) idx.push(lastR + iu, lastR + iu + 1, apexIdx);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    let sGrad = buildBorderlandsHairHook._sculptGrad;
    if (!sGrad) {
      const gData = new Uint8Array([118, 198, 255]);
      sGrad = new THREE.DataTexture(gData, 3, 1, THREE.LuminanceFormat);
      sGrad.minFilter = sGrad.magFilter = THREE.NearestFilter;
      sGrad.generateMipmaps = false;
      sGrad.needsUpdate = true;
      buildBorderlandsHairHook._sculptGrad = sGrad;
    }
    const sCache = buildBorderlandsHairHook._sculptTexCache || (buildBorderlandsHairHook._sculptTexCache = new Map());
    const sKey = [hTop, hMid, hRoot].join('|');
    let sTex = sCache.get(sKey);
    if (!sTex) {
      const sc = document.createElement('canvas'); sc.width = 128; sc.height = 128;
      const sg = sc.getContext('2d');
      if (sg) {
        const bg = sg.createLinearGradient(0, 0, 0, 128);
        bg.addColorStop(0.00, hTop || '#d4ae62');
        bg.addColorStop(0.28, hTop || '#d4ae62');
        bg.addColorStop(0.56, hMid || '#8c6830');
        bg.addColorStop(0.84, hMid || '#8c6830');
        bg.addColorStop(1.00, hRoot || '#3d2810');
        sg.fillStyle = bg; sg.fillRect(0, 0, 128, 128);
        // Soft curved angel-ring highlight band (no zig-zag or harsh dark strokes)
        sg.globalAlpha = 0.24; sg.fillStyle = '#fff8e7';
        sg.beginPath(); sg.ellipse(64, 34, 66, 9, 0, 0, Math.PI * 2); sg.fill();
        sg.globalAlpha = 1.0;
        sTex = new THREE.CanvasTexture(sc);
        sTex.encoding = THREE.sRGBEncoding;
        sTex.wrapS = THREE.RepeatWrapping; sTex.wrapT = THREE.ClampToEdgeWrapping;
        sTex._rsShared = true; sTex.userData._rsShared = true;
        if (sCache.size >= 32) {
          const ok = sCache.keys().next().value;
          const ot = sCache.get(ok);
          sCache.delete(ok);
          try { if (ot) ot.dispose(); } catch (e) {}
        }
        sCache.set(sKey, sTex);
      }
    }
    const rgbaGrad = buildBorderlandsHairHook._sculptGradRgba || (buildBorderlandsHairHook._sculptGradRgba = (() => {
      const dt = new THREE.DataTexture(new Uint8Array([146, 146, 146, 255, 212, 212, 212, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
      dt.minFilter = dt.magFilter = THREE.NearestFilter;
      dt.generateMipmaps = false;
      dt.needsUpdate = true;
      return dt;
    })());
    const sculptMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: sTex || null,
      gradientMap: rgbaGrad,
      toneMapped: false
    });
    const mesh = new THREE.Mesh(geo, sculptMat);
    mesh.castShadow = mesh.receiveShadow = api.curLook !== 'ink';
    if (api.curLook === 'ink' && typeof api.makeSmoothOutlineMesh === 'function') {
      mesh.add(api.makeSmoothOutlineMesh(geo, 0.0068));
    }
    headGroup.add(mesh);
  };

  const buildSpikyLatheHair = () => {
    const rgbaGrad = buildBorderlandsHairHook._sculptGradRgba || (buildBorderlandsHairHook._sculptGradRgba = (() => {
      const dt = new THREE.DataTexture(new Uint8Array([146, 146, 146, 255, 212, 212, 212, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
      dt.minFilter = dt.magFilter = THREE.NearestFilter;
      dt.generateMipmaps = false;
      dt.needsUpdate = true;
      return dt;
    })());
    const sCache = buildBorderlandsHairHook._sculptTexCache || (buildBorderlandsHairHook._sculptTexCache = new Map());
    const sTex = sCache.get([hTop, hMid, hRoot].join('|')) || null;
    const spkMat = new THREE.MeshToonMaterial({
      color: sTex ? 0xffffff : (hMid || '#8c6830'),
      map: sTex,
      gradientMap: rgbaGrad,
      toneMapped: false
    });
    const addOut = (m, g, w = 0.0062) => {
      if (api.curLook === 'ink' && typeof api.makeSmoothOutlineMesh === 'function') m.add(api.makeSmoothOutlineMesh(g, w));
    };
    // Single seamless rounded swept-back cap (zero back-of-head seam, open brow line)
    const baseGeo = new THREE.SphereGeometry(0.326, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.64);
    const baseMesh = new THREE.Mesh(baseGeo, spkMat);
    baseMesh.position.set(0, 0.352, -0.022);
    baseMesh.rotation.set(-0.34, 0, 0);
    baseMesh.scale.set(1.02 * wH, 0.90, 1.00);
    addOut(baseMesh, baseGeo, 0.0062);
    headGroup.add(baseMesh);
    // Cleanly rounded tied bun seated flush on crown-back
    const bunGeo = new THREE.SphereGeometry(0.118, 20, 16);
    const bunMesh = new THREE.Mesh(bunGeo, spkMat);
    bunMesh.position.set(0, 0.635, -0.145);
    bunMesh.scale.set(1.06, 0.92, 1.06);
    addOut(bunMesh, bunGeo, 0.0062);
    headGroup.add(bunMesh);
    // Hairband ring seated horizontally flush around the bun collar base (zero clipping)
    const bandGeo = new THREE.TorusGeometry(0.096, 0.018, 8, 20);
    const bandMesh = new THREE.Mesh(bandGeo, mBand);
    bandMesh.position.set(0, 0.562, -0.130);
    bandMesh.rotation.set(Math.PI * 0.5 - 0.30, 0, 0);
    addOut(bandMesh, bandGeo, 0.0046);
    headGroup.add(bandMesh);
  };

  const buildBobVolumeHair = () => {
    const rgbaGrad = buildBorderlandsHairHook._sculptGradRgba || (buildBorderlandsHairHook._sculptGradRgba = (() => {
      const dt = new THREE.DataTexture(new Uint8Array([146, 146, 146, 255, 212, 212, 212, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
      dt.minFilter = dt.magFilter = THREE.NearestFilter;
      dt.generateMipmaps = false;
      dt.needsUpdate = true;
      return dt;
    })());
    const sCache = buildBorderlandsHairHook._sculptTexCache || (buildBorderlandsHairHook._sculptTexCache = new Map());
    const sTex = sCache.get([hTop, hMid, hRoot].join('|')) || null;
    const bobMat = new THREE.MeshToonMaterial({
      color: sTex ? 0xffffff : (hMid || '#8c6830'),
      map: sTex,
      gradientMap: rgbaGrad,
      toneMapped: false
    });
    const segU = 42, segV = 20, su = segU + 1;
    const pos = [], uvs = [], idx = [];
    const topY = 0.620, zOff = -0.016;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = hem, 1 = crown apex
      const arch = Math.sin(v * Math.PI * 0.5);
      const radProf = Math.pow(Math.max(0.0, 1.0 - Math.pow(v, 2.35)), 0.42);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const a = u * Math.PI * 2; // 0 = front (+Z), PI = back (-Z)
        const sa = Math.sin(a), ca = Math.cos(a);
        const frontW = Math.max(0, ca);
        const backW = Math.max(0, -ca);
        const sideW = Math.abs(sa);
        // High arched bangs above eyes, chin-length A-line sides, rounded tucked nape
        const browLift = 0.145 * Math.pow(frontW, 1.35);
        const partNotch = 0.028 * Math.exp(-Math.pow(sa / 0.18, 2)) * frontW;
        const sideDrop = -0.155 * Math.pow(sideW, 1.8) * (0.85 + 0.25 * frontW);
        const backDrop = -0.125 * Math.pow(backW, 1.35);
        const yBot = 0.268 + browLift + partNotch + sideDrop + backDrop;
        const y = yBot + (topY - yBot) * (0.26 * v + 0.74 * arch);
        const sq = 2.45 + 0.18 * (1 - v);
        const den = Math.pow(Math.pow(Math.abs(sa), sq) + Math.pow(Math.abs(ca), sq), 1 / sq) || 1;
        const sx = sa / den, sz = ca / den;
        // Classic inward curl at bottom hem for a crisp polished bob silhouette
        const bobCurve = v < 0.28 ? (0.89 + 0.11 * Math.pow(v / 0.28, 0.72)) : (1.0 + 0.03 * Math.sin((v - 0.28) * Math.PI));
        const bellFlare = 1.0 + 0.055 * (1 - v) * sideW;
        const rx = 0.352 * wH * radProf * bobCurve * bellFlare;
        const rz = 0.332 * radProf * bobCurve;
        pos.push(sx * rx, y, zOff + sz * rz);
        uvs.push(u * 2.0, v);
      }
    }
    const apexIdx = pos.length / 3;
    pos.push(0, topY + 0.008, zOff);
    uvs.push(0.5, 1.0);
    for (let iv = 0; iv < segV; iv++) {
      const r0 = iv * su, r1 = (iv + 1) * su;
      for (let iu = 0; iu < segU; iu++) {
        const a0 = r0 + iu, b0 = a0 + 1, c0 = r1 + iu + 1, d0 = r1 + iu;
        idx.push(a0, b0, c0, a0, c0, d0);
      }
    }
    const lastR = segV * su;
    for (let iu = 0; iu < segU; iu++) idx.push(lastR + iu, lastR + iu + 1, apexIdx);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, bobMat);
    mesh.castShadow = mesh.receiveShadow = api.curLook !== 'ink';
    if (api.curLook === 'ink' && typeof api.makeSmoothOutlineMesh === 'function') {
      mesh.add(api.makeSmoothOutlineMesh(geo, 0.0068));
    }
    headGroup.add(mesh);
  };

  const buildLongDrapeHair = () => {
    const rgbaGrad = buildBorderlandsHairHook._sculptGradRgba || (buildBorderlandsHairHook._sculptGradRgba = (() => {
      const dt = new THREE.DataTexture(new Uint8Array([146, 146, 146, 255, 212, 212, 212, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
      dt.minFilter = dt.magFilter = THREE.NearestFilter;
      dt.generateMipmaps = false;
      dt.needsUpdate = true;
      return dt;
    })());
    const sCache = buildBorderlandsHairHook._sculptTexCache || (buildBorderlandsHairHook._sculptTexCache = new Map());
    const sTex = sCache.get([hTop, hMid, hRoot].join('|')) || null;
    const longMat = new THREE.MeshToonMaterial({
      color: sTex ? 0xffffff : (hMid || '#8c6830'),
      map: sTex,
      gradientMap: rgbaGrad,
      toneMapped: false
    });
    const segU = 42, segV = 22, su = segU + 1;
    const pos = [], uvs = [], idx = [];
    const topY = 0.622, zOff = -0.016;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = flowing lower tips, 1 = crown apex
      const arch = Math.sin(v * Math.PI * 0.5);
      const radProf = Math.pow(Math.max(0.0, 1.0 - Math.pow(v, 2.30)), 0.43);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const a = u * Math.PI * 2; // 0 = front (+Z), PI = back (-Z)
        const sa = Math.sin(a), ca = Math.cos(a);
        const frontW = Math.max(0, ca);
        const backW = Math.max(0, -ca);
        const sideW = Math.abs(sa);
        // Full crown hairline resting cleanly above the brows (0.405 in front), flowing long behind ears
        const partArch = 0.048 * Math.exp(-Math.pow(sa / 0.24, 2)) * frontW;
        const sideTuck = 0.042 * Math.exp(-Math.pow((ca - 0.10) / 0.28, 2)) * sideW;
        const behindEar = Math.max(0, (-ca - 0.06) / 0.94);
        const backFlow = -0.345 * Math.pow(behindEar, 1.45) - 0.060 * Math.pow(backW, 2.4);
        const vTaper = 0.022 * Math.cos(a * 6) * Math.pow(backW, 1.8);
        const yBot = 0.318 + partArch + sideTuck + backFlow + vTaper;
        const y = yBot + (topY - yBot) * (0.24 * v + 0.76 * arch);
        const sq = 2.42 + 0.20 * (1 - v);
        const den = Math.pow(Math.pow(Math.abs(sa), sq) + Math.pow(Math.abs(ca), sq), 1 / sq) || 1;
        const sx = sa / den, sz = ca / den;
        // Sweep lower back curtain cleanly behind shoulders while clearing the forehead skin
        const lowerW = Math.pow(1 - v, 1.50);
        const backSweep = -0.115 * lowerW * Math.pow(behindEar, 1.65);
        const sideFlare = 1.0 + 0.04 * lowerW * Math.pow(behindEar, 1.45) * (0.7 + 0.3 * sideW);
        const rx = 0.344 * wH * radProf * sideFlare;
        const rz = 0.332 * radProf * (1.0 + 0.04 * lowerW * backW);
        pos.push(sx * rx, y, zOff + sz * rz + backSweep);
        uvs.push(u * 2.0, v);
      }
    }
    const apexIdx = pos.length / 3;
    pos.push(0, topY + 0.008, zOff);
    uvs.push(0.5, 1.0);
    for (let iv = 0; iv < segV; iv++) {
      const r0 = iv * su, r1 = (iv + 1) * su;
      for (let iu = 0; iu < segU; iu++) {
        const a0 = r0 + iu, b0 = a0 + 1, c0 = r1 + iu + 1, d0 = r1 + iu;
        idx.push(a0, b0, c0, a0, c0, d0);
      }
    }
    const lastR = segV * su;
    for (let iu = 0; iu < segU; iu++) idx.push(lastR + iu, lastR + iu + 1, apexIdx);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, longMat);
    mesh.castShadow = mesh.receiveShadow = api.curLook !== 'ink';
    if (api.curLook === 'ink' && typeof api.makeSmoothOutlineMesh === 'function') {
      mesh.add(api.makeSmoothOutlineMesh(geo, 0.0068));
    }
    headGroup.add(mesh);
  };

  if (hairStyle === 1) {
    buildSculptedVolumeHair();
  } else if (hairStyle === 2) {
    buildSpikyLatheHair();
  } else if (hairStyle === 4) {
    buildBobVolumeHair();
  } else if (hairStyle === 6) {
    buildLongDrapeHair();
  } else if (hairStyle === 3 || hairStyle === 5) {
    const isMohawk = false, isAfro = false;
    const bDrop = hairStyle === 3 ? 0.18 : 0.13;
    const topY = 0.602;
    buildHairCap(isAfro, bDrop, topY);

    if (hairStyle === 2) {
      rig.addG(headGroup, new THREE.TorusGeometry(0.338, 0.022, 7, 24), mBand, 0, 0.382, -0.006, Math.PI * 0.5, 0, 0, wH * 1.00, 0.94, 0.82, 0.008);
      addRib([[0.05 * wH, 0.375, -0.28], [0.16 * wH, 0.32, -0.40], [0.24 * wH, 0.18, -0.47]], [0.048, 0.056, 0.016], [0.018, 0.020, 0.010], mBand, { outline: 0.008, segs: 8 });
      addRib([[-0.04 * wH, 0.370, -0.28], [-0.14 * wH, 0.28, -0.39], [-0.19 * wH, 0.13, -0.46]], [0.042, 0.048, 0.014], [0.016, 0.018, 0.010], mBand, { outline: 0.008, segs: 8 });
      // Sculpted spiky bangs peeking below headband + bold multi-tier crown spikes
      addLock([[0.04 * wH, 0.41, 0.22], [-0.06 * wH, 0.35, 0.285], [-0.15 * wH, 0.29, 0.27]], [0.078, 0.064, 0.014], [0.034, 0.028, 0.010]);
      addLock([[-0.04 * wH, 0.41, 0.22], [0.08 * wH, 0.35, 0.28], [0.17 * wH, 0.30, 0.26]], [0.072, 0.058, 0.014], [0.032, 0.026, 0.010]);
      addLock([[0.03 * wH, 0.50, 0.13], [-0.12 * wH, 0.68, 0.17], [-0.29 * wH, 0.78, 0.10]], [0.118, 0.094, 0.014], [0.066, 0.052, 0.012]);
      addLock([[-0.06 * wH, 0.51, 0.05], [-0.27 * wH, 0.65, 0.05], [-0.45 * wH, 0.60, -0.02]], [0.110, 0.088, 0.014], [0.062, 0.048, 0.012]);
      addLock([[0.07 * wH, 0.52, 0.03], [0.23 * wH, 0.70, 0.01], [0.37 * wH, 0.78, -0.08]], [0.114, 0.090, 0.014], [0.064, 0.050, 0.012]);
      addLock([[0.15 * wH, 0.47, -0.05], [0.34 * wH, 0.57, -0.12], [0.46 * wH, 0.49, -0.17]], [0.102, 0.082, 0.014], [0.056, 0.044, 0.012]);
      addSymLock([[0.27 * wH, 0.37, 0.10], [0.315 * wH, 0.24, 0.10], [0.28 * wH, 0.12, 0.08]], [0.068, 0.056, 0.016], [0.034, 0.028, 0.010]);
    } else if (hairStyle === 3) {
      addSymLock([[0.04 * wH, 0.50, 0.16], [0.20 * wH, 0.40, 0.255], [0.31 * wH, 0.18, 0.16]], [0.098, 0.088, 0.022], [0.042, 0.036, 0.012]);
      addLock([[0.02 * wH, 0.50, 0.17], [-0.05 * wH, 0.42, 0.270], [-0.11 * wH, 0.33, 0.258]], [0.082, 0.068, 0.016], [0.034, 0.028, 0.010]);
      addLock([[-0.02 * wH, 0.49, 0.17], [0.07 * wH, 0.41, 0.266], [0.14 * wH, 0.33, 0.248]], [0.076, 0.062, 0.014], [0.032, 0.026, 0.010]);
      rig.addG(headGroup, new THREE.TorusGeometry(0.070, 0.022, 7, 16), mTrim, 0, 0.57, -0.17, 0.45, 0, 0, 1, 1, 1, 0.008);
      addLock([[0, 0.57, -0.18], [0.07 * wH, 0.77, -0.33], [0.15 * wH, 0.50, -0.49], [0.10 * wH, 0.14, -0.46], [0.17 * wH, 0.02, -0.35]], [0.112, 0.162, 0.142, 0.096, 0.020], [0.084, 0.118, 0.100, 0.068, 0.016], { segs: 16 });
      addLock([[-0.03 * wH, 0.57, -0.18], [-0.10 * wH, 0.72, -0.31], [-0.16 * wH, 0.42, -0.45], [-0.11 * wH, 0.18, -0.41]], [0.084, 0.104, 0.078, 0.018], [0.062, 0.074, 0.054, 0.014], { segs: 14 });
      addLock([[0.04 * wH, 0.56, -0.19], [0.16 * wH, 0.66, -0.32], [0.22 * wH, 0.36, -0.43], [0.16 * wH, 0.16, -0.39]], [0.072, 0.086, 0.064, 0.016], [0.052, 0.062, 0.044, 0.012], { segs: 12 });
    } else if (hairStyle === 4) {
      addLock([[0, 0.50, 0.17], [0, 0.41, 0.268], [0, 0.32, 0.258]], [0.080, 0.066, 0.016], [0.034, 0.028, 0.010]);
      addSymLock([[0.07 * wH, 0.49, 0.16], [0.23 * wH, 0.37, 0.240], [0.31 * wH, 0.16, 0.15]], [0.094, 0.086, 0.024], [0.040, 0.034, 0.012]);
      addSymLock([[0.28 * wH, 0.26, 0.10], [0.325 * wH, 0.04, 0.14], [0.24 * wH, -0.16, 0.19]], [0.084, 0.078, 0.024], [0.054, 0.048, 0.018]);
      [-1, 1].forEach(s => {
        rig.addG(headGroup, new THREE.TorusGeometry(0.042, 0.012, 6, 12), mTrim, s * 0.312 * wH, 0.09, 0.132, Math.PI * 0.45, 0, 0, 1, 1, 1, 0.006);
        rig.addG(headGroup, new THREE.TorusGeometry(0.038, 0.011, 6, 12), mTrim, s * 0.262 * wH, -0.07, 0.172, Math.PI * 0.45, 0, 0, 1, 1, 1, 0.006);
      });
      addNapeLayers(0.06, 1.0);
    } else if (hairStyle === 5) {
      addLock([[0, 0.50, 0.17], [-0.04 * wH, 0.42, 0.264], [-0.08 * wH, 0.34, 0.252]], [0.074, 0.060, 0.014], [0.032, 0.026, 0.010]);
      addSymLock([[0.05 * wH, 0.49, 0.16], [0.20 * wH, 0.39, 0.246], [0.30 * wH, 0.18, 0.16]], [0.092, 0.082, 0.022], [0.038, 0.034, 0.012]);
      [-1, 1].forEach(s => {
        rig.addG(headGroup, new THREE.TorusGeometry(0.060, 0.018, 7, 14), mTrim, s * 0.30 * wH, 0.47, -0.08, 0.18, s * 0.85, 0, 1, 1, 1, 0.008);
        addLock([[s * 0.30 * wH, 0.47, -0.08], [s * 0.46 * wH, 0.44, -0.13], [s * 0.50 * wH, 0.16, -0.16], [s * 0.40 * wH, -0.10, -0.10]], [0.094, 0.126, 0.102, 0.022], [0.068, 0.090, 0.070, 0.016], { segs: 14 });
        addLock([[s * 0.31 * wH, 0.45, -0.10], [s * 0.42 * wH, 0.34, -0.22], [s * 0.41 * wH, 0.08, -0.24]], [0.066, 0.074, 0.016], [0.046, 0.052, 0.012], { segs: 10 });
      });
    } else if (hairStyle === 6) {
      addLock([[0.02 * wH, 0.50, 0.17], [-0.06 * wH, 0.41, 0.264], [-0.14 * wH, 0.34, 0.248]], [0.082, 0.068, 0.016], [0.034, 0.028, 0.010]);
      addSymLock([[0.05 * wH, 0.49, 0.16], [0.20 * wH, 0.39, 0.248], [0.305 * wH, 0.16, 0.15]], [0.092, 0.084, 0.022], [0.038, 0.034, 0.012]);
      rig.addG(headGroup, new THREE.TorusGeometry(0.106, 0.022, 7, 16), mTrim, 0, 0.575, -0.07, Math.PI * 0.46, 0, 0, 1, 1, 1, 0.007);
      rig.addG(headGroup, new THREE.SphereGeometry(0.162, 14, 10), hairMat, 0, 0.672, -0.08, 0, 0, 0, 1.15, 0.90, 1.08, 0.011);
      rig.addG(headGroup, new THREE.TorusGeometry(0.132, 0.038, 7, 16), hairMat, 0, 0.625, -0.08, Math.PI * 0.48, 0, 0, 1.08, 1.02, 0.92, 0.009);
      addLock([[0.04 * wH, 0.67, -0.10], [0.17 * wH, 0.77, -0.18], [0.24 * wH, 0.70, -0.26]], [0.074, 0.058, 0.016], [0.046, 0.036, 0.012]);
      addLock([[-0.04 * wH, 0.68, -0.08], [-0.16 * wH, 0.77, -0.15], [-0.22 * wH, 0.71, -0.23]], [0.068, 0.052, 0.016], [0.042, 0.032, 0.012]);
    } else if (hairStyle === 7) {
      addLock([[0.08 * wH, 0.52, 0.16], [-0.07 * wH, 0.42, 0.270], [-0.21 * wH, 0.36, 0.244], [-0.27 * wH, 0.25, 0.16]], [0.108, 0.092, 0.068, 0.016], [0.044, 0.038, 0.028, 0.010]);
      addLock([[0.10 * wH, 0.51, 0.16], [0.21 * wH, 0.41, 0.244], [0.28 * wH, 0.28, 0.16]], [0.090, 0.074, 0.016], [0.038, 0.032, 0.010]);
      addSymLock([[0.21 * wH, 0.48, 0.12], [0.345 * wH, 0.27, 0.13], [0.335 * wH, 0.09, 0.10], [0.20 * wH, -0.02, 0.11]], [0.102, 0.118, 0.086, 0.018], [0.052, 0.056, 0.040, 0.012], { segs: 14 });
      addNapeLayers(0.03, 1.06, { tuck: 0.22 });
    } else if (hairStyle === 9) {
      addLock([[0, 0.48, 0.14], [0, 0.56, -0.06], [0, 0.40, -0.265], [0, 0.16, -0.282]], [0.082, 0.076, 0.066, 0.034], [0.052, 0.056, 0.044, 0.024], { segs: 14 });
      [
        [[0, 0.46, 0.18], [0, 0.67, 0.24], [0, 0.80, 0.15]],
        [[0, 0.52, 0.07], [0, 0.74, 0.04], [0, 0.87, -0.07]],
        [[0, 0.51, -0.05], [0, 0.70, -0.15], [0, 0.80, -0.27]],
        [[0, 0.42, -0.19], [0, 0.54, -0.32], [0, 0.56, -0.43]],
        [[0, 0.29, -0.26], [0, 0.32, -0.38], [0, 0.25, -0.47]],
        [[0, 0.17, -0.28], [0, 0.14, -0.37], [0, 0.05, -0.41]]
      ].forEach((p, idx) => addLock(p, [0.092 - idx * 0.004, 0.074, 0.014], [0.096, 0.078, 0.014], { segs: 12, outline: 0.0056 }));
    } else if (hairStyle === 10) {
      addLock([[0.02 * wH, 0.51, 0.16], [-0.07 * wH, 0.41, 0.268], [-0.15 * wH, 0.32, 0.246]], [0.086, 0.072, 0.016], [0.036, 0.030, 0.010]);
      addSymLock([[0.05 * wH, 0.51, 0.16], [0.22 * wH, 0.38, 0.242], [0.345 * wH, 0.10, 0.14], [0.33 * wH, -0.24, 0.06]], [0.096, 0.108, 0.088, 0.018], [0.046, 0.052, 0.042, 0.012], { segs: 14 });
      addSymLock([[0.22 * wH, 0.44, 0.02], [0.36 * wH, 0.14, -0.06], [0.40 * wH, -0.14, -0.16]], [0.082, 0.088, 0.016], [0.044, 0.048, 0.012], { segs: 12 });
      addNapeLayers(-0.24, 1.14, { flare: 0.055 });
    } else if (hairStyle === 11) {
      addLock([[0.02 * wH, 0.50, 0.16], [-0.09 * wH, 0.42, 0.266], [-0.17 * wH, 0.33, 0.248]], [0.090, 0.076, 0.016], [0.038, 0.032, 0.010]);
      addLock([[0.05 * wH, 0.50, 0.16], [0.15 * wH, 0.41, 0.256], [0.22 * wH, 0.33, 0.236]], [0.090, 0.076, 0.016], [0.038, 0.032, 0.010]);
      addSymLock([[0.10 * wH, 0.55, 0.06], [0.26 * wH, 0.64, 0.00], [0.40 * wH, 0.56, -0.06]], [0.092, 0.076, 0.016], [0.048, 0.038, 0.012]);
      addSymLock([[0.21 * wH, 0.46, 0.08], [0.34 * wH, 0.31, 0.06], [0.41 * wH, 0.13, 0.00], [0.47 * wH, 0.04, -0.06]], [0.098, 0.104, 0.078, 0.018], [0.048, 0.050, 0.036, 0.012]);
      addNapeLayers(0.04, 1.12);
    } else if (hairStyle === 12) {
      addLock([[0, 0.44, 0.21], [0, 0.64, 0.30], [0, 0.74, 0.12], [0, 0.63, -0.14]], [0.164, 0.186, 0.158, 0.092], [0.092, 0.124, 0.100, 0.056], { segs: 14 });
      addSymLock([[0.16 * wH, 0.48, 0.14], [0.24 * wH, 0.59, 0.04], [0.22 * wH, 0.51, -0.16]], [0.092, 0.084, 0.042], [0.050, 0.046, 0.024]);
      addSymLock([[0.26 * wH, 0.37, 0.09], [0.30 * wH, 0.24, 0.08], [0.27 * wH, 0.14, 0.06]], [0.062, 0.052, 0.016], [0.032, 0.026, 0.010]);
    } else if (hairStyle === 13) {
      [-1, 1].forEach(s => {
        const locs = [
          [0.19, 0.47, 0.15, 0.325, 0.19, 0.18, 0.29, -0.10, 0.16, 0.056, 0.030],
          [0.25, 0.46, 0.02, 0.365, 0.16, 0.00, 0.345, -0.17, -0.05, 0.052, 0.028],
          [0.22, 0.47, -0.12, 0.32, 0.15, -0.23, 0.295, -0.21, -0.22, 0.058, 0.032],
          [0.10, 0.47, -0.22, 0.135, 0.16, -0.34, 0.115, -0.18, -0.31, 0.060, 0.030]
        ];
        locs.forEach((d, li) => {
          addLock([[s * d[0] * wH, d[1], d[2]], [s * d[3] * wH, d[4], d[5]], [s * d[6] * wH, d[7], d[8]]], [d[9], d[9] * 0.96, d[10]], [d[9] * 0.9, d[9] * 0.88, d[10]], { segs: 12 });
          if (li % 2 === 0) rig.addG(headGroup, new THREE.TorusGeometry(0.036, 0.011, 6, 10), mTrim, s * (d[3] * 0.96) * wH, 0.05 + li * 0.04, d[5] * 0.96, Math.PI * 0.45, 0, 0, 1, 1, 1, 0.006);
        });
      });
      addLock([[0, 0.48, -0.22], [0, 0.17, -0.35], [0, -0.22, -0.32]], [0.058, 0.056, 0.028], [0.054, 0.052, 0.026], { segs: 12 });
      addLock([[0.05 * wH, 0.50, 0.16], [-0.08 * wH, 0.42, 0.268], [-0.17 * wH, 0.32, 0.24]], [0.064, 0.056, 0.024], [0.054, 0.048, 0.022]);
    } else if (hairStyle === 14) {
      addSymLock([[0.27 * wH, 0.34, 0.09], [0.30 * wH, 0.23, 0.08], [0.27 * wH, 0.14, 0.06]], [0.056, 0.048, 0.016], [0.030, 0.026, 0.010]);
    } else if (hairStyle === 15) {
      rig.addG(headGroup, new THREE.TorusGeometry(0.318, 0.046, 8, 24), hairMat, 0, 0.480, -0.005, Math.PI * 0.5, 0, 0, wH * 1.01, 0.91, 0.92, 0.009);
      rig.addG(headGroup, new THREE.TorusGeometry(0.326, 0.016, 6, 24), mTrim, 0, 0.504, -0.005, Math.PI * 0.5, 0, 0, wH * 1.01, 0.91, 0.92, 0.006);
      addSymLock([[0.08 * wH, 0.48, 0.17], [0.23 * wH, 0.36, 0.240], [0.315 * wH, 0.15, 0.15]], [0.094, 0.084, 0.024], [0.040, 0.034, 0.012]);
      [-1, 1].forEach(s => rig.addG(headGroup, new THREE.TorusGeometry(0.036, 0.010, 6, 10), mTrim, s * 0.305 * wH, 0.16, 0.15, Math.PI * 0.45, 0, 0, 1, 1, 1, 0.006));
      addNapeLayers(-0.06, 1.04);
    } else {
      addLock([[0.08 * wH, 0.53, 0.16], [-0.08 * wH, 0.44, 0.282], [-0.22 * wH, 0.36, 0.258], [-0.30 * wH, 0.28, 0.17]], [0.116, 0.102, 0.072, 0.016], [0.048, 0.042, 0.030, 0.010]);
      addLock([[0.10 * wH, 0.53, 0.16], [0.02 * wH, 0.43, 0.288], [-0.07 * wH, 0.33, 0.272]], [0.102, 0.082, 0.018], [0.042, 0.036, 0.010]);
      addLock([[0.08 * wH, 0.52, 0.16], [0.20 * wH, 0.42, 0.264], [0.28 * wH, 0.32, 0.20]], [0.094, 0.076, 0.018], [0.040, 0.032, 0.010]);
      addLock([[0.02 * wH, 0.57, 0.06], [-0.14 * wH, 0.64, 0.02], [-0.26 * wH, 0.57, -0.06]], [0.098, 0.078, 0.016], [0.048, 0.038, 0.010]);
      addLock([[-0.03 * wH, 0.57, 0.02], [0.12 * wH, 0.64, -0.03], [0.23 * wH, 0.57, -0.09]], [0.090, 0.072, 0.016], [0.044, 0.034, 0.010]);
      addSymLock([[0.27 * wH, 0.40, 0.10], [0.328 * wH, 0.25, 0.10], [0.295 * wH, 0.12, 0.08]], [0.080, 0.068, 0.020], [0.038, 0.032, 0.012]);
      addNapeLayers(0.06, 1.04);
    }
  }

  const hornMat = { rough: 0.99, metal: 0.0, crease: 0.62, outline: 0.009 };
  if (hornStyle === 1 && rig.addSymClump) rig.addSymClump(headGroup, [[0.20*wH,0.48,0.10],[0.32*wH,0.59,0.02],[0.36*wH,0.67,-0.12],[0.29*wH,0.74,-0.22]], [0.048,0.038,0.024,0.007], [0.044,0.035,0.022,0.006], [0,1,0,true], '#231b26', '#4a3a4f', '#d8cfc4', hornMat, { segs:5 });
  else if (hornStyle === 2 && rig.addSymClump) rig.addSymClump(headGroup, [[0.18*wH,0.47,0.16],[0.24*wH,0.58,0.22],[0.21*wH,0.69,0.18]], [0.044,0.032,0.007], [0.042,0.030,0.007], [0,1,0,true], '#5c1f24', '#c9b89c', '#fff7e8', hornMat, { segs:4 });
  else if (hornStyle === 5 && rig.addSymClump) rig.addSymClump(headGroup, [[0.21*wH,0.46,0.04],[0.34*wH,0.50,-0.14],[0.29*wH,0.58,-0.32]], [0.046,0.034,0.007], [0.042,0.030,0.007], [0,1,0,true], '#1d1820', '#483842', '#bfa898', hornMat, { segs:5 });
  else if (hornStyle === 6 && rig.addSymClump) {
    rig.addSymClump(headGroup, [[0.19*wH,0.48,0.12],[0.30*wH,0.63,0.06],[0.24*wH,0.78,-0.02]], [0.044,0.032,0.007], [0.040,0.028,0.006], [0,1,0,true], '#2e1a1c', '#7a3b2e', '#f5c247', hornMat, { segs:5 });
    rig.addSymClump(headGroup, [[0.25*wH,0.42,-0.04],[0.36*wH,0.51,-0.17]], [0.032,0.007], [0.028,0.006], [0,1,0,true], '#2e1a1c', '#632e24', '#d4a44a', hornMat, { segs:4 });
  } else if ((hornStyle === 3 || hornStyle === 7 || hornStyle === 8 || hornStyle === 9) && rig.addSymClump) {
    const sc = hornStyle === 7 ? 0.65 : (hornStyle === 9 ? 1.16 : 0.94);
    rig.addSymClump(headGroup, [[0.24*wH,0.48,0.02],[0.36*wH*sc,0.62*sc,-0.02],[0.44*wH*sc,0.75*sc,-0.06]], [0.030,0.021,0.007], [0.028,0.019,0.006], [0,1,0,true], '#3e2b1d', '#6e4f35', '#bfa07a', hornMat, { segs:4 });
    if (hornStyle !== 7) rig.addSymClump(headGroup, [[0.33*wH*sc,0.60*sc,-0.02],[0.30*wH*sc,0.72*sc,0.08]], [0.018,0.006], [0.016,0.006], [0,1,0,true], '#523926', '#8a6848', '#d4b894', hornMat, { segs:3 });
    if (hornStyle === 8 || hornStyle === 9) rig.addSymClump(headGroup, [[0.39*wH*sc,0.68*sc,-0.04],[0.50*wH*sc,0.70*sc,-0.13]], [0.016,0.006], [0.015,0.005], [0,1,0,true], '#3e2b1d', '#6e4f35', '#96b868', hornMat, { segs:3 });
  } else if ((hornStyle === 4 || hornStyle === 10 || hornStyle === 11 || hornStyle === 12) && rig.addClump && rig.addSymClump) {
    const cH = hornStyle === 10 ? 0.78 : (hornStyle === 11 ? 1.20 : 0.96);
    [[[0,0.42,0.14],[0,0.56*cH,0.08],[0,0.64*cH,-0.04]],[[0,0.48,0.02],[0,0.60*cH,-0.08],[0,0.66*cH,-0.22]],[[0,0.44,-0.10],[0,0.52*cH,-0.22],[0,0.56*cH,-0.34]]].forEach(p => rig.addClump(headGroup, p, [0.052,0.040,0.009], [0.042,0.034,0.008], [0,1,0,true], hRoot, hMid, hTop, hornMat, { segs:4 }));
    if (hornStyle === 4 || hornStyle === 12) rig.addSymClump(headGroup, [[0.25,0.28,-0.02],[0.38,0.34,-0.14],[0.42,0.40,-0.26]], [0.046,0.032,0.008], [0.040,0.028,0.007], [0,1,0,true], hRoot, hMid, hTop, hornMat, { segs:4 });
  }

  if (hasBeard) {
    const rgbaGrad = buildBorderlandsHairHook._sculptGradRgba || (buildBorderlandsHairHook._sculptGradRgba = (() => {
      const dt = new THREE.DataTexture(new Uint8Array([146, 146, 146, 255, 212, 212, 212, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
      dt.minFilter = dt.magFilter = THREE.NearestFilter;
      dt.generateMipmaps = false;
      dt.needsUpdate = true;
      return dt;
    })());
    const sCache = buildBorderlandsHairHook._sculptTexCache || (buildBorderlandsHairHook._sculptTexCache = new Map());
    const sTex = sCache.get([hTop, hMid, hRoot].join('|')) || null;
    const beardMat = new THREE.MeshToonMaterial({
      color: sTex ? 0xffffff : (hMid || '#8c6830'),
      map: sTex,
      gradientMap: rgbaGrad,
      toneMapped: false
    });
    const jawCenter = new THREE.Vector3(0, 0.14, 0.02);
    const segU = 22, segV = 10, su = segU + 1, sv = segV + 1, fN = su * sv, pos = [], uvs = [], idx = [];
    for (let side = 0; side < 2; side++) for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU, f = (u - 0.5) * 2, af = Math.abs(f), phi = f * 1.12;
        const yTop = 0.104 + 0.088 * Math.pow(af, 1.55), yBot = -0.048 + 0.148 * Math.pow(af, 1.48) + Math.cos(f * Math.PI * 3.0) * 0.008 * v * v * (1 - af * 0.7);
        const y = yTop + (yBot - yTop) * v, swell = Math.sin(v * Math.PI) * (1 - af * 0.55);
        // Snug jaw-hugging contour (eliminates protruding chin-cup shelf)
        const p = subJawPt(phi, y, side === 0 ? (0.945 + 0.036 * swell + 0.014 * (1 - af) * v) : (0.84 - 0.05 * v), side === 0 ? ((0.002 + 0.004 * Math.sin(v * Math.PI * 0.85)) * (1 - af * 0.55)) : -0.016);
        pos.push(p[0], p[1], p[2]); uvs.push(u, 1.0 - v * 0.75);
      }
    }
    for (let iv = 0; iv < segV; iv++) for (let iu = 0; iu < segU; iu++) { const a = iv * su + iu, b = a + 1, c = a + su + 1, d = a + su; idx.push(a, d, c, a, c, b, fN + a, fN + b, fN + c, fN + a, fN + c, fN + d); }
    for (let iu = 0; iu < segU; iu++) { const i0 = segV * su + iu, i1 = i0 + 1; idx.push(i0, i1, fN + i1, i0, fN + i1, fN + i0); idx.push(iu, iu + 1, fN + iu + 1, iu, fN + iu + 1, fN + iu); }
    const bGeo = new THREE.BufferGeometry(); bGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); bGeo.setIndex(idx); bGeo.computeVertexNormals();
    const bMesh = new THREE.Mesh(bGeo, beardMat); bMesh.castShadow = bMesh.receiveShadow = api.curLook !== 'ink';
    if (api.curLook === 'ink' && typeof api.makeSmoothOutlineMesh === 'function') bMesh.add(api.makeSmoothOutlineMesh(bGeo, 0.0058));
    headGroup.add(bMesh);
    [-1, 1].forEach(s => addRib([subJawPt(s * -0.020, 0.114, 0.92, 0.001), subJawPt(s * 0.17, 0.112, 0.94, 0.002), subJawPt(s * 0.35, 0.094, 0.93, 0.001), subJawPt(s * 0.48, 0.070, 0.90, 0)], [0.020, 0.020, 0.016, 0.009], [0.010, 0.012, 0.010, 0.007], beardMat, { center: jawCenter, outline: 0.0028, segs: 10 }));
  }
}

function applyRaceTraitsHook(hero, r, t, rawWH, isFem) {
  const api = window.RS25D, hc = window.RS25D_HERO;
  if (!api || !hc || !hero || !hero.head || !hero.torso || !hero.pelvis || !r) return;
  const wH = (Number(rawWH) || 1.0) * 0.855;
  const curLook = api.curLook || 'ink', bk = r.bulk * (isFem ? 0.93 : 1.0);
  const sculptSdfMesh = hc.sculptSdfMesh, makeSmoothOutlineMesh = api.makeSmoothOutlineMesh;
  const mkM = (col, o = {}) => {
    const cfg = {
      color: o.map ? 0xffffff : col, map: o.map || null,
      emissive: o.emit ? new THREE.Color(o.emit) : new THREE.Color(0x000000), emissiveIntensity: o.emitI ?? 0,
      transparent: Boolean(o.alpha), opacity: o.alpha ?? 1.0, side: o.side || THREE.FrontSide
    };
    const mat = curLook === 'ink'
      ? new THREE.MeshLambertMaterial(cfg)
      : new THREE.MeshStandardMaterial(Object.assign(cfg, { roughness: Math.max(0.96, o.rough ?? 0.97), metalness: 0.0 }));
    return api.applyBorderlandsShader(mat, o);
  };
  const addP = (par, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, outW = 0.009) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
    m.castShadow = m.receiveShadow = !mat.transparent; if (curLook === 'ink' && outW > 0 && typeof makeSmoothOutlineMesh === 'function') m.add(makeSmoothOutlineMesh(geo, outW));
    par.add(m); return m;
  };
  const addLoft = (par, rings, segs, matOpts, axis = 'y', capBot = false, capTop = true) => {
    const verts = [], faces = [];
    rings.forEach(rg => {
      const sq = rg.sq || 2.0, xo = rg.xOff || 0, yo = rg.yOff || 0, zo = rg.zOff || 0;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a), den = Math.pow(Math.pow(Math.abs(sa), sq) + Math.pow(Math.abs(ca), sq), 1 / sq) || 1;
        verts.push(axis === 'z' ? [xo + (sa / den) * rg.rx, yo + (ca / den) * rg.ry, rg.z] : [xo + (sa / den) * rg.rx, rg.y, zo + (ca / den) * rg.rz]);
      }
    });
    for (let k = 0; k < rings.length - 1; k++) { const b0 = k * segs, b1 = (k + 1) * segs; for (let i = 0; i < segs; i++) { const n = (i + 1) % segs; faces.push(axis === 'z' ? [b0 + i, b1 + i, b1 + n, b0 + n] : [b0 + i, b0 + n, b1 + n, b1 + i]); } }
    if (capBot) { const r0 = rings[0], bi = verts.length; verts.push(axis === 'z' ? [r0.xOff || 0, r0.yOff || 0, r0.z] : [r0.xOff || 0, r0.y, r0.zOff || 0]); for (let i = 0; i < segs; i++) { const n = (i + 1) % segs; faces.push(axis === 'z' ? [i, n, bi] : [n, i, bi]); } }
    if (capTop) { const rL = rings[rings.length - 1], ti = verts.length, bL = (rings.length - 1) * segs; verts.push(axis === 'z' ? [rL.xOff || 0, rL.yOff || 0, rL.z + (rL.tipDz || 0)] : [rL.xOff || 0, rL.y + (rL.tipDy || 0), rL.zOff || 0]); for (let i = 0; i < segs; i++) { const n = (i + 1) % segs; faces.push(axis === 'z' ? [bL + i, ti, bL + n] : [bL + i, bL + n, ti]); } }
    const m = sculptSdfMesh({ verts, faces }, 1, matOpts); par.add(m); return m;
  };
  const addRibbon = (par, pts, ws, ts, mat, refC, outW = 0.007, segs = 6) => { const m = sweepRibbon(pts, ws, ts, mat, refC, { outline: outW, segs, normalBlend: 0.65 }); par.add(m); return m; };
  const headC = new THREE.Vector3(0, 0.34, -0.01);
  const mSkin = mkM(r.skin, { rough: 0.96, metal: 0.0, hatch: 0.25 }), mSkinD = mkM(r.skinDk, { rough: 0.96, metal: 0.0, hatch: 0.30 });
  const mHair = mkM(r.hairMid, { rough: 0.95, metal: 0.0, hatch: 0.22 }), mGold = mkM('#d4a648', { rough: 0.94, metal: 0.0 }), mDark = mkM('#161318', { rough: 0.96, metal: 0.0 });
  const addTail = (pts, col, tipCol) => {
    const grp = new THREE.Group(); grp.position.set(0, 0.06, -0.15); const mT = mkM(col, { rough: 0.96, metal: 0.0, hatch: 0.28 });
    pts.forEach(([y, z, rad], i) => addP(grp, new THREE.SphereGeometry(rad, 8, 7), (i === pts.length - 1 && tipCol) ? mkM(tipCol, { rough: 0.95, metal: 0.0 }) : mT, 0, y, z, 0, 0, 0, 0.9, 1.0, 1.35, 0.009));
    hero.pelvis.add(grp); hero.tail = grp;
  };
  const addWings = (col, emitCol, scale = 1.0, bat = false) => {
    const mW = mkM(col, { rough: 0.95, metal: 0.0, alpha: bat ? 0 : 0.68, emit: emitCol || 0, emitI: emitCol ? 0.50 : 0, side: THREE.DoubleSide, hatch: bat ? 0.38 : 0.08 });
    [-1, 1].forEach(s => {
      if (bat) { addP(hero.torso, new THREE.ConeGeometry(0.14 * scale, 0.40 * scale, 4), mW, s * 0.23 * scale, 0.24, -0.19, -0.32, s * 0.26, -s * 1.12, 0.24, 1.0, 1.0, 0.008); addP(hero.torso, new THREE.ConeGeometry(0.09 * scale, 0.25 * scale, 4), mW, s * 0.18 * scale, 0.12, -0.18, -0.18, s * 0.22, -s * 1.50, 0.24, 1.0, 1.0, 0.007); }
      else { addP(hero.torso, new THREE.SphereGeometry(0.16 * scale, 10, 8), mW, s * 0.22 * scale, 0.26, -0.19, 0.12, -s * 0.36, -s * 0.42, 1.45, 0.72, 0.08, 0.006); addP(hero.torso, new THREE.SphereGeometry(0.11 * scale, 10, 8), mW, s * 0.17 * scale, 0.13, -0.18, 0.08, -s * 0.32, s * 0.35, 1.25, 0.65, 0.08, 0.005); }
    });
  };
  const addFlatCatNose = (col) => addP(hero.head, new THREE.ConeGeometry(0.025, 0.028, 3), mkM(col, { rough: 0.95, metal: 0.0 }), 0, 0.192, 0.296, Math.PI * 0.5, 0, Math.PI, 1.15, 0.45, 0.85, 0.004);
  const tr = r.trait, rk = tr || String(r.name || '').toLowerCase().replace(/[^a-z]/g, '');
  if (tr === 'corsair') {
    const strapGrp = new THREE.Group(); strapGrp.position.set(0, 0.295, 0.006); strapGrp.rotation.set(0.22, 0, 0.28);
    addP(strapGrp, new THREE.TorusGeometry(0.348 * wH, 0.014, 6, 26), mDark, 0, 0, 0, Math.PI * 0.5, 0, 0, 1.05, 0.96, 1.0, 0.005); hero.head.add(strapGrp);
    addP(hero.head, new THREE.SphereGeometry(0.072, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), mDark, -0.136 * wH, 0.214, 0.266, Math.PI * 0.52, -0.34, 0, 1.04, 0.46, 0.88, 0.006);
    addP(hero.head, new THREE.TorusGeometry(0.032, 0.009, 6, 12), mGold, 0.372 * wH, 0.17, 0.02, 0, Math.PI * 0.5, 0, 1, 1, 1, 0.004);
  } else if (tr === 'highelf' || tr === 'woodelf' || tr === 'snowelf') {
    const cMat = tr === 'highelf' ? mGold : (tr === 'woodelf' ? mkM('#3f6212', { rough: 0.96, metal: 0.0 }) : mkM('#bae6fd', { rough: 0.94, metal: 0.0, emit: '#38bdf8', emitI: 0.45 }));
    addP(hero.head, new THREE.TorusGeometry(0.346 * wH, 0.016, 6, 20), cMat, 0, 0.47, 0.01, Math.PI * 0.48, 0, 0, 1.0, 0.92, 1.0, 0.005);
    addP(hero.head, new THREE.OctahedronGeometry(0.044, 0), tr === 'woodelf' ? mkM('#4ade80', { rough: 0.94, metal: 0.0, emit: '#22c55e', emitI: 0.35 }) : cMat, 0, 0.485, 0.326, 0, 0, 0, 0.72, 1.25, 0.65, 0.006);
  } else if (tr === 'malkin') {
    [-1, 1].forEach(s => { addP(hero.head, new THREE.ConeGeometry(0.086, 0.22, 5), mSkin, s * 0.24 * wH, 0.61, 0.02, 0.10, 0, -s * 0.36, 1, 1, 0.65, 0.009); addP(hero.head, new THREE.ConeGeometry(0.050, 0.13, 5), mSkinD, s * 0.24 * wH, 0.60, 0.048, 0.12, 0, -s * 0.36, 1, 1, 0.45, 0); });
    addFlatCatNose('#3b1d20'); addTail([[0.00,-0.02,0.044],[0.02,-0.12,0.036],[0.09,-0.21,0.032],[0.19,-0.26,0.028],[0.27,-0.22,0.024]], r.skin, r.hairRoot);
  } else if (tr === 'beastren') {
    [-1, 1].forEach(s => addP(hero.head, new THREE.SphereGeometry(0.072, 8, 8), mSkin, s * 0.25 * wH, 0.59, 0.03, 0, 0, 0, 1.0, 1.0, 0.52, 0.009));
    if (!isFem) {
      const mMane = mkM('#ffffff', { map: makeBorderlandsHairAtlas(r.hairTop, r.hairMid, r.hairRoot, false), rough: 0.95, metal: 0.0, hatch: 0.18, crease: 0.34, wrap: 0.12 });
      const collar = new THREE.Mesh(new THREE.SphereGeometry(0.365, 16, 12), mkM(r.hairRoot, { rough: 0.96, metal: 0.0, hatch: 0.28 }));
      collar.scale.set(1.04 * wH, 1.04, 0.90); collar.position.set(0, 0.34, -0.09); if (curLook === 'ink') collar.add(makeSmoothOutlineMesh(collar.geometry, 0.011)); hero.head.add(collar);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a), alt = (i & 1) ? 0.025 : -0.01; addRibbon(hero.head, [[sa*0.31*wH, 0.32+ca*0.28, 0.08-Math.abs(sa)*0.04],[sa*(0.43+alt)*wH, 0.31+ca*(0.39+alt), -0.05],[sa*(0.47+alt)*wH, 0.22+ca*(0.37+alt)-0.08, -0.22],[sa*(0.36+alt)*wH, 0.08+ca*0.24-0.12, -0.30]], [0.068, 0.105, 0.075, 0.012], [0.030, 0.044, 0.032, 0.008], mMane, headC, 0.007, 10); }
      for (let i = 0; i < 9; i++) { const f = (i / 8 - 0.5) * 2, phi = Math.PI + f * 1.45; addRibbon(hero.head, [[Math.sin(phi)*0.14,0.67,-0.05+Math.cos(phi)*0.12],[Math.sin(phi)*0.36,0.56,-0.10+Math.cos(phi)*0.28],[Math.sin(phi)*0.40,0.24,-0.14+Math.cos(phi)*0.30],[Math.sin(phi)*0.30,-0.06,-0.12+Math.cos(phi)*0.24]], [0.078, 0.118, 0.088, 0.014], [0.030, 0.040, 0.028, 0.008], mMane, headC, 0.007, 10); }
      addRibbon(hero.torso, [[-0.14,0.29,0.14],[-0.08,0.16,0.21],[0,0.03,0.18]], [0.065,0.085,0.012], [0.028,0.034,0.008], mMane, new THREE.Vector3(0,0.20,0), 0.007, 8);
      addRibbon(hero.torso, [[0.14,0.29,0.14],[0.08,0.16,0.21],[0,0.03,0.18]], [0.065,0.085,0.012], [0.028,0.034,0.008], mMane, new THREE.Vector3(0,0.20,0), 0.007, 8);
    }
    addFlatCatNose('#2b1612'); addTail([[0.00,-0.02,0.048],[-0.03,-0.13,0.036],[-0.02,-0.24,0.030],[0.03,-0.33,0.056]], r.skin, r.hairRoot);
  } else if (tr === 'drakekin') {
    const mEmb = mkM('#f97316', { rough: 0.94, metal: 0.0, emit: '#ea580c', emitI: 0.70 });
    [[0,0.62,-0.10],[0,0.50,-0.26],[0,0.34,-0.32]].forEach(([x,y,z]) => addP(hero.head, new THREE.ConeGeometry(0.038, 0.12, 4), mEmb, x, y, z, -1.15, 0, 0, 0.65, 1.0, 1.0, 0.007));
    addWings('#2b1315', '#7c2d12', 1.08, true);
  } else if (tr === 'kynari') {
    addLoft(hero.head, [{ z: 0.255, rx: 0.072, ry: 0.055, yOff: 0.195, sq: 2.1 }, { z: 0.325, rx: 0.050, ry: 0.042, yOff: 0.188, sq: 2.0 }, { z: 0.378, rx: 0.022, ry: 0.022, yOff: 0.165, sq: 2.0 }, { z: 0.402, rx: 0.007, ry: 0.008, yOff: 0.138, tipDz: 0.006, sq: 2.0 }], 8, { colTop: '#d6a43e', colBot: '#946518', rough: 0.94, metal: 0.0, outline: 0.008 }, 'z', false, true);
    addLoft(hero.head, [{ z: 0.250, rx: 0.050, ry: 0.026, yOff: 0.148, sq: 2.0 }, { z: 0.315, rx: 0.032, ry: 0.020, yOff: 0.146, sq: 2.0 }, { z: 0.352, rx: 0.010, ry: 0.009, yOff: 0.144, tipDz: 0.004, sq: 2.0 }], 6, { colTop: '#a87522', colBot: '#69450f', rough: 0.95, metal: 0.0, outline: 0.006 }, 'z', false, true);
    const mPlume = mkM('#ffffff', { map: makeBorderlandsHairAtlas(r.hairTop, r.hairMid, r.hairRoot, false), rough: 0.95, metal: 0.0, hatch: 0.18, crease: 0.32 });
    const mWing = mkM(r.hairMid, { rough: 0.96, metal: 0.0, hatch: 0.28 }), mWingL = mkM(r.hairTop, { rough: 0.95, metal: 0.0, hatch: 0.20 });
    [[-0.08,0.62,0.14,-0.16,0.72,-0.28],[0,0.65,0.16,0,0.76,-0.32],[0.08,0.62,0.14,0.16,0.72,-0.28],[-0.18,0.52,0.08,-0.28,0.54,-0.34],[0.18,0.52,0.08,0.28,0.54,-0.34],[-0.28,0.34,0.04,-0.38,0.28,-0.26],[0.28,0.34,0.04,0.38,0.28,-0.26]].forEach(([x0,y0,z0,x1,y1,z1]) => addRibbon(hero.head, [[x0,y0,z0],[(x0+x1)*0.5,(y0+y1)*0.5+0.04,(z0+z1)*0.5],[x1,y1,z1]], [0.056,0.072,0.010], [0.022,0.026,0.007], mPlume, headC, 0.007, 8));
    [-1, 1].forEach(s => { addP(hero.torso, new THREE.ConeGeometry(0.14, 0.44, 5), mWing, s * 0.24, 0.27, -0.20, -0.25, s * 0.28, -s * 1.15, 0.26, 1.0, 1.0, 0.008); addP(hero.torso, new THREE.ConeGeometry(0.10, 0.32, 5), mWingL, s * 0.20, 0.16, -0.21, -0.18, s * 0.24, -s * 1.48, 0.24, 1.0, 1.0, 0.007); });
    const tGrp = new THREE.Group(); tGrp.position.set(0, 0.07, -0.16); [-0.42, -0.20, 0, 0.20, 0.42].forEach((ry, i) => addP(tGrp, new THREE.ConeGeometry(0.055, 0.29, 4), (i & 1) ? mWingL : mWing, Math.sin(ry) * 0.06, 0.02, -0.14, -1.32, ry, 0, 0.42, 1.0, 1.0, 0.007)); hero.pelvis.add(tGrp); hero.tail = tGrp;
  } else if (tr === 'omenborn') {
    [-1, 1].forEach(s => addLoft(hero.head, [{ y: 0.095, rx: 0.026, rz: 0.024, xOff: s * 0.095 * wH, zOff: 0.220 }, { y: 0.135, rx: 0.020, rz: 0.019, xOff: s * 0.092 * wH, zOff: 0.260 }, { y: 0.185, rx: 0.007, rz: 0.007, xOff: s * 0.086 * wH, zOff: 0.278, tipDy: 0.012 }], 6, { colTop: '#efe7d8', colBot: '#b0a288', rough: 0.95, metal: 0.0, outline: 0.006 }, 'y', false, true));
  } else if (tr === 'redcap') {
    [-1, 1].forEach(s => addP(hero.head, new THREE.ConeGeometry(0.058, 0.28, 6), mSkin, s * 0.41 * wH, 0.25, -0.02, 0.05, 0, -s * 1.42, 1, 1, 0.62, 0.009));
    addLoft(hero.head, [{ y: 0.415, rx: 0.330 * wH, rz: 0.300, zOff: -0.012, sq: 2.2 }, { y: 0.445, rx: 0.382 * wH, rz: 0.352, zOff: -0.012, sq: 2.2 }, { y: 0.505, rx: 0.372 * wH, rz: 0.342, zOff: -0.015, sq: 2.2 }, { y: 0.545, rx: 0.336 * wH, rz: 0.312, zOff: -0.024, sq: 2.1 }, { y: 0.635, rx: 0.295 * wH, rz: 0.280, zOff: -0.048, sq: 2.1 }, { y: 0.705, rx: 0.195 * wH, rz: 0.200, zOff: -0.098, sq: 2.0 }, { y: 0.675, rx: 0.105 * wH, rz: 0.110, zOff: -0.175, sq: 2.0 }, { y: 0.620, rx: 0.040 * wH, rz: 0.040, zOff: -0.230, tipDy: -0.018, sq: 2.0 }], 12, { colTop: '#9b1c1c', colBot: '#4a0b0b', rough: 0.96, metal: 0.0, hatch: 0.32, crease: 0.36, outline: 0.005 }, 'y', false, true);
  } else if (tr === 'satyr') {
    if (!isFem) addP(hero.head, new THREE.ConeGeometry(0.046, 0.12, 6), mHair, 0, 0.02, 0.13, 0.25, 0, Math.PI, 1, 1, 0.8, 0.006);
    addTail([[0.04,-0.02,0.050],[0.09,-0.08,0.034]], r.hairMid, r.hairTop);
    [hero.legL, hero.legR].forEach(lg => lg && addP(lg, new THREE.CylinderGeometry(0.072, 0.084, 0.10, 8), mDark, 0, -0.18, 0.02, 0, 0, 0, 1, 1, 1.15, 0.008));
  } else if (tr === 'pix') {
    addWings('#7dd3fc', '#38bdf8', 1.16, false);
  } else if (tr === 'boggart') {
    [-1, 1].forEach(s => addP(hero.head, new THREE.ConeGeometry(0.056, 0.26, 5), mSkin, s * 0.40 * wH, 0.24, -0.02, 0.1, 0, -s * 1.62, 1, 1, 0.6, 0.009));
  } else if (tr === 'dryad') {
    const mLf = mkM('#2e6f3b', { rough: 0.96, metal: 0.0, hatch: 0.30 });
    [-1, 1].forEach(s => { addP(hero.torso, new THREE.SphereGeometry(0.090 * bk, 7, 6), mLf, s * 0.26 * bk, 0.31, 0.0, 0, 0, 0, 1.2, 0.7, 1.0, 0.008); addP(hero.head, new THREE.SphereGeometry(0.058, 7, 6), mLf, s * 0.24 * wH, 0.66, 0.02, 0, 0, 0, 1.3, 0.7, 0.9, 0.007); });
  } else if (tr === 'naiad') {
    const mFin = mkM('#67e8f9', { rough: 0.94, metal: 0.0, alpha: 0.78, emit: '#0891b2', emitI: 0.35, side: THREE.DoubleSide });
    [-1, 1].forEach(s => addP(hero.head, new THREE.ConeGeometry(0.092, 0.24, 4), mFin, s * 0.39 * wH, 0.26, -0.04, 0.15, s * 0.35, -s * 1.15, 0.28, 1.0, 1.0, 0.007));
    addP(hero.head, new THREE.TorusGeometry(0.32 * wH, 0.014, 6, 18), mGold, 0, 0.48, 0.01, Math.PI * 0.48, 0, 0, 1, 0.92, 1, 0.004);
    addP(hero.head, new THREE.SphereGeometry(0.038, 8, 8), mkM('#e0f2fe', { rough: 0.94, metal: 0.0 }), 0, 0.50, 0.31, 0, 0, 0, 1, 1, 1, 0.005);
  } else if (tr === 'oread') {
    const mCr = mkM('#fde047', { rough: 0.94, metal: 0.0, emit: '#ca8a04', emitI: 0.55 });
    [-1, 1].forEach(s => { addP(hero.head, new THREE.OctahedronGeometry(0.064, 0), mCr, s * 0.27 * wH, 0.56, 0.04, 0.2, 0, -s * 0.45, 0.65, 1.50, 0.65, 0.007); addP(hero.torso, new THREE.OctahedronGeometry(0.072, 0), mCr, s * 0.27 * bk, 0.34, -0.03, 0, 0, -s * 0.55, 0.65, 1.40, 0.65, 0.007); });
  } else if (tr === 'dwarven') {
    addP(hero.head, new THREE.TorusGeometry(0.335 * wH, 0.020, 6, 18), mGold, 0, 0.48, 0.00, Math.PI * 0.48, 0, 0, 1, 0.92, 1, 0.006);
  } else if (tr === 'gnome') {
    const mLens = mkM('#38bdf8', { rough: 0.94, metal: 0.0, emit: '#0284c7', emitI: 0.65 });
    addP(hero.head, new THREE.TorusGeometry(0.325 * wH, 0.018, 6, 18), mDark, 0, 0.45, 0.00, Math.PI * 0.48, 0, 0, 1, 0.94, 1, 0.005);
    [-1, 1].forEach(s => { addP(hero.head, new THREE.CylinderGeometry(0.084, 0.084, 0.046, 12), mGold, s * 0.125 * wH, 0.46, 0.285, Math.PI * 0.45, 0, 0, 1, 1, 1, 0.006); addP(hero.head, new THREE.CylinderGeometry(0.060, 0.060, 0.054, 12), mLens, s * 0.125 * wH, 0.46, 0.290, Math.PI * 0.45, 0, 0, 1, 1, 1, 0); });
  } else if (tr === 'gremlin') {
    [-1, 1].forEach(s => addP(hero.head, new THREE.ConeGeometry(0.105, 0.34, 4), mSkin, s * 0.43 * wH, 0.30, -0.02, 0.05, 0, -s * 1.28, 0.65, 1.0, 0.55, 0.009));
    addP(hero.head, new THREE.TorusGeometry(0.036, 0.010, 6, 12), mGold, 0.48 * wH, 0.28, 0.02, 0, 0.4, 0, 1, 1, 1, 0.004);
    addTail([[0.00,-0.02,0.032],[-0.02,-0.12,0.024],[0.04,-0.22,0.020],[0.12,-0.29,0.032]], r.skinDk, r.skin);
  } else if (tr === 'leprechaun') {
    const mHat = mkM('#166534', { rough: 0.96, metal: 0.0, hatch: 0.28 });
    addP(hero.head, new THREE.CylinderGeometry(0.50 * wH, 0.51 * wH, 0.036, 18), mHat, 0, 0.545, -0.010, -0.04, 0, 0, 1, 1, 1, 0.010);
    addP(hero.head, new THREE.CylinderGeometry(0.43 * wH, 0.395 * wH, 0.34, 18), mHat, 0, 0.725, -0.018, -0.04, 0, 0, 1, 1, 1, 0.011);
    addP(hero.head, new THREE.CylinderGeometry(0.408 * wH, 0.402 * wH, 0.072, 18), mDark, 0, 0.595, -0.014, -0.04, 0, 0, 1, 1, 1, 0);
    addP(hero.head, new THREE.BoxGeometry(0.118, 0.094, 0.042), mGold, 0, 0.600, 0.396, -0.04, 0, 0, 1, 1, 1, 0.006);
  } else if (tr === 'tarnished') {
    const mIce = mkM('#bae6fd', { rough: 0.94, metal: 0.0, emit: '#38bdf8', emitI: 0.42 });
    [-1, 1].forEach(s => addP(hero.torso, new THREE.ConeGeometry(0.052, 0.19, 5), mIce, s * 0.27 * bk, 0.36, -0.04, -0.2, 0, -s * 0.45, 1, 1, 1, 0.008));
  } else if (tr === 'firbolg') {
    [-1, 1].forEach(s => addP(hero.head, new THREE.ConeGeometry(0.064, 0.26, 6), mSkin, s * 0.41 * wH, 0.20, -0.01, 0.12, 0, -s * 1.95, 1, 1, 0.65, 0.009));
  } else if (tr === 'cherufe') {
    const mMag = mkM('#f97316', { rough: 0.96, metal: 0.0, emit: '#ea580c', emitI: 0.95 });
    [-1, 1].forEach(s => addP(hero.torso, new THREE.OctahedronGeometry(0.070, 0), mMag, s * 0.26 * bk, 0.33, -0.02, 0, 0, -s * 0.4, 0.8, 1.30, 0.8, 0.007));
    addP(hero.head, new THREE.OctahedronGeometry(0.046, 0), mMag, 0, 0.45, 0.295, 0, 0, 0, 1.1, 0.7, 0.6, 0.005);
  }
}

  function wrap2DPlayerSprite() {
    if (typeof window.draw2BitSprite !== 'function' || window.draw2BitSprite._rs25dPlayerWrapped) return;
    const orig = window.draw2BitSprite;
    const wrapped = function (x, y, scale, primaryColor, isPlayer, label, subLabel, overheadPrayer, actorMeta) {
      const isSelfPlayer = Boolean(
        isPlayer &&
        window.RS25D && window.RS25D.isReady() &&
        window.RS25D_RIG && window.RS25D_RIG.ready &&
        (label === 'YOU' || (typeof label === 'string' && label.indexOf('YOU') === 0) || (actorMeta && actorMeta.isSelf))
      );
      if (isSelfPlayer && typeof ctx !== 'undefined' && ctx) {
        ctx.save();
        ctx.textAlign = 'center';
        const topY = y - 62 * (scale || 1);
        if (overheadPrayer) {
          ctx.font = 'bold 14px sans-serif';
          ctx.fillText(overheadPrayer, x, topY - 14);
        }
        if (typeof window.drawOverheadChat === 'function') {
          window.drawOverheadChat(ctx, x, overheadPrayer ? (topY - 22) : (topY - 4), 'self');
        }
        ctx.restore();
        return;
      }
      return orig.apply(this, arguments);
    };
    wrapped._rs25dPlayerWrapped = true;
    window.draw2BitSprite = wrapped;
  }

  function initHair() {
    if (window.RS25D_RIG) {
      window.RS25D_RIG._hairHook = buildBorderlandsHairHook;
      window.RS25D_RIG._traitHook = applyRaceTraitsHook;
      window.RS25D_RIG._lastSig = '';
    }
    wrap2DPlayerSprite();
  }

  window.RS25D_HAIR = { _v1: true, init: initHair, makeBorderlandsHairAtlas, sweepRibbon };
  initHair();
})();
