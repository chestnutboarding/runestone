(function () {
  if (window.RS25D_ACTORS && window.RS25D_ACTORS._v1) return;

  const act = {
    _v1: true,
    ready: false,
    group: null,
    pool: new Map(),
    seen: new Set(),
    _atkTimer: 0,
    _lastHitMs: 0,
    _inkTexCache: {},
    _getInkTex(kind) {
      const k = kind === 'chitin' ? 'chitin' : (kind === 'cloth' ? 'cloth' : 'hide');
      if (act._inkTexCache[k]) return act._inkTexCache[k];
      const c = document.createElement('canvas'); c.width = 128; c.height = 128;
      const g = c.getContext('2d');
      if (!g) return null;
      if (k === 'cloth') {
        g.fillStyle = '#efeae0'; g.fillRect(0, 0, 128, 128);
        g.strokeStyle = 'rgba(20,16,28,0.10)'; g.lineWidth = 1;
        for (let i = 0; i < 128; i += 6) {
          g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
        }
        g.strokeStyle = 'rgba(16,12,24,0.52)'; g.lineWidth = 1.6; g.setLineDash([6, 4]);
        g.beginPath(); g.moveTo(0, 32); g.lineTo(128, 32); g.moveTo(0, 96); g.lineTo(128, 96); g.stroke();
        g.setLineDash([]);
        g.strokeStyle = 'rgba(16,12,24,0.34)'; g.lineWidth = 1.1;
        for (let y = 16; y < 128; y += 32) for (let x = 8; x < 124; x += 24) {
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y + 7); g.moveTo(x + 4, y); g.lineTo(x + 10, y + 7); g.stroke();
        }
      } else if (k === 'chitin') {
        g.fillStyle = '#e5e1dc'; g.fillRect(0, 0, 128, 128);
        for (let row = 0; row < 4; row++) {
          const y = row * 32;
          g.fillStyle = row % 2 ? 'rgba(20,16,28,0.09)' : 'rgba(255,255,255,0.06)';
          g.fillRect(0, y, 128, 32);
          g.strokeStyle = 'rgba(16,12,24,0.68)'; g.lineWidth = 2.2;
          g.beginPath(); g.moveTo(0, y + 1); g.lineTo(128, y + 1); g.stroke();
          g.strokeStyle = 'rgba(16,12,24,0.42)'; g.lineWidth = 1.2;
          for (let hx = 6; hx < 126; hx += 12) {
            g.beginPath(); g.moveTo(hx, y + 22); g.lineTo(hx + 5, y + 30); g.stroke();
          }
          g.fillStyle = 'rgba(16,12,24,0.62)';
          for (let rx = 16; rx < 128; rx += 32) {
            g.beginPath(); g.arc(rx + (row % 2 ? 12 : 0), y + 10, 2.2, 0, Math.PI * 2); g.fill();
          }
        }
      } else {
        g.fillStyle = '#eee9e1'; g.fillRect(0, 0, 128, 128);
        for (let row = 0; row < 6; row++) {
          const y = row * 22, ox = (row % 2) * 16;
          for (let col = -1; col < 5; col++) {
            const x = col * 32 + ox;
            g.fillStyle = ((row + col) & 1) ? 'rgba(18,14,26,0.08)' : 'rgba(255,255,255,0.05)';
            g.beginPath(); g.arc(x + 16, y + 8, 14, 0, Math.PI); g.fill();
            g.strokeStyle = 'rgba(16,12,24,0.48)'; g.lineWidth = 1.6;
            g.beginPath(); g.arc(x + 16, y + 8, 14, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
            g.strokeStyle = 'rgba(16,12,24,0.32)'; g.lineWidth = 1.1;
            g.beginPath(); g.moveTo(x + 10, y + 14); g.lineTo(x + 14, y + 20); g.moveTo(x + 17, y + 15); g.lineTo(x + 21, y + 21); g.stroke();
          }
        }
        g.strokeStyle = 'rgba(16,12,24,0.58)'; g.lineWidth = 1.7;
        g.beginPath(); g.moveTo(22, 30); g.lineTo(46, 52); g.moveTo(84, 74); g.lineTo(108, 92); g.stroke();
      }
      const tx = new THREE.CanvasTexture(c);
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(2, 2);
      if (THREE.sRGBEncoding) tx.encoding = THREE.sRGBEncoding;
      tx._rsShared = true; tx.userData._rsShared = true;
      return (act._inkTexCache[k] = tx);
    }
  };

function screenToWorld(sx, sy) {
  const api = window.RS25D, mp = window.RS25D_MAP;
  const cnv = act._cnvEl || (act._cnvEl = document.getElementById('stageCanvas')), W = cnv ? cnv.width : 800, H = cnv ? cnv.height : 450;
  const zoom = (typeof state !== 'undefined' && state?.stage && typeof state.stage.zoom === 'number') ? Math.max(0.55, Math.min(2.25, state.stage.zoom)) : 1.0;
  if (api && api.isReady() && api.camera && api.camera.isPerspectiveCamera && mp && mp._lastKey) {
    const px = W * 0.50 + (sx - W * 0.50) * zoom, py = H * 0.54 + (sy - H * 0.54) * zoom;
    const c = typeof window.screenToGridCoords === 'function' ? window.screenToGridCoords(px, py) : { gx: 18, gy: 10 };
    const w = api.tileToWorld ? api.tileToWorld(c.gx, c.gy) : { x: c.gx * 2, z: c.gy * 3.58 };
    return { x: w.x, y: typeof window.getRS25DSurfaceY === 'function' ? window.getRS25DSurfaceY(c.gx, c.gy) : 0, z: w.z, gx: c.gx, gy: c.gy };
  }
  const geo = typeof getStageMapGeometry === 'function' ? getStageMapGeometry() : { tilePx: 64, cols: 36, rows: 20, defaultSpawn: { x: 18, y: 10 } };
  const tilePx = geo.tilePx || 64, pt = (typeof state !== 'undefined' && state?.stage?.playerTile) ? state.stage.playerTile : (geo.defaultSpawn || { x: 18, y: 10 });
  const halfC = Math.min(geo.cols * 0.5, (W * 0.48) / (tilePx * zoom)), halfR = Math.min(geo.rows * 0.5, (H * 0.46) / (tilePx * zoom));
  const camX = halfC >= geo.cols * 0.5 ? geo.cols * 0.5 : Math.max(halfC, Math.min(geo.cols - halfC, pt.x));
  const camY = halfR >= geo.rows * 0.5 ? geo.rows * 0.5 : Math.max(halfR, Math.min(geo.rows - halfR, pt.y));
  const gx = camX + (sx - W * 0.50) / tilePx, gy = camY + (sy - H * 0.54) / tilePx;
  const w = api && api.tileToWorld ? api.tileToWorld(gx, gy) : { x: gx * 2, z: gy * 3.58 };
  return { x: w.x, y: typeof window.getRS25DSurfaceY === 'function' ? window.getRS25DSurfaceY(gx, gy) : 0, z: w.z, gx, gy };
}

function buildNpcMesh(colorHex, raceId, actorMeta) {
  const rig = window.RS25D_RIG, hc = window.RS25D_HERO, api = window.RS25D, g = new THREE.Group();
  if (!rig || !hc) return g;
  const rKey = typeof normalizeRaceId === 'function' ? normalizeRaceId(raceId || 'nord') : (raceId || 'nord');
  const r = hc.getRaceSpec(rKey), tc = hc.getTierColors ? hc.getTierColors(actorMeta?.armTier || 4) : { arm: colorHex || '#475569', trim: '#d4a44a', boot: '#27202a', aura: '#38bdf8' };
  const isFem = actorMeta?.gender === 'female', style = actorMeta?.style || 'melee', bk = (r.bulk || 1) * (isFem ? 0.90 : 1.0);
  const seedStr = String(colorHex || '') + '|' + rKey + '|' + (isFem ? 'F' : 'M') + '|' + style;
  let hSeed = 2166136261; for (let i = 0; i < seedStr.length; i++) hSeed = Math.imul(hSeed ^ seedStr.charCodeAt(i), 16777619) >>> 0;
  const hairPalette = ['#2b1d16', '#5c3422', '#c89d54', '#334155', '#7c2d12', '#cbd5e1', '#1e293b', '#6d28d9'];
  const hairCol = rKey === 'redcap' ? '#7f1d1d' : (r.hairMid || hairPalette[hSeed % hairPalette.length]);
  const hairTop = rKey === 'redcap' ? '#b91c1c' : (r.hairTop || hairCol);
  const eyeCol = r.eyeMid || (style === 'magic' ? '#a855f7' : (style === 'ranged' ? '#22c55e' : '#38bdf8'));
  const coatCol = colorHex || tc.arm || '#475569', skinCol = r.skin || '#ecc8ae';
  const mCoat = rig.makeInkMat({ color: coatCol, grain: 0, hatch: 0.0, cel: 0.78, crease: 0.26, rough: 0.98, metal: 0.0 }), mCloth = rig.makeInkMat({ color: '#cfc2ae', grain: 0, hatch: 0.0, cel: 0.76, crease: 0.24, rough: 0.98, metal: 0.0 });
  const mSkin = rig.makeInkMat({ color: skinCol, grain: 0, hatch: 0.0, cel: 0.72, crease: 0.18, rough: 0.98, metal: 0.0 }), mHair = rig.makeInkMat({ color: hairCol, grain: 0, hatch: 0.0, cel: 0.80, crease: 0.22, rough: 0.99, metal: 0.0 });
  const mTrim = rig.makeInkMat({ color: tc.trim || '#d4a44a', grain: 0, hatch: 0.0, cel: 0.78, crease: 0.24 }), mDark = rig.makeInkMat({ color: '#221c28', grain: 0, hatch: 0.0, cel: 0.76, crease: 0.24 });
  const mSteel = rig.makeInkMat({ color: '#9eaab8', grain: 0, hatch: 0.0, cel: 0.80, crease: 0.26 }), mGlow = rig.makeInkMat({ color: eyeCol, emit: eyeCol, emitI: 0.65, hatch: 0.0, cel: 0.50, crease: 0.14 });

  if (!rig._shadowGeo) { rig._shadowGeo = new THREE.CircleGeometry(0.42, 16); rig._shadowGeo.userData._rsShared = true; }
  if (!rig._shadowMat) { rig._shadowMat = new THREE.MeshBasicMaterial({ color: 0x07050a, transparent: true, opacity: 0.38, depthWrite: false }); rig._shadowMat._rsShared = true; }
  const gShad = new THREE.Mesh(rig._shadowGeo, rig._shadowMat); gShad.rotation.x = -Math.PI * 0.5; gShad.position.set(0, 0.015, 0.01); gShad.scale.set(1.04, 0.76, 1); gShad.renderOrder = 1; g.add(gShad);

  [-0.118 * bk, 0.118 * bk].forEach((lx) => {
    rig.addG(g, new THREE.CylinderGeometry(0.078 * bk, 0.074 * bk, 0.175, 8), mDark, lx, 0.105, 0, 0, 0, 0, 1, 1, 1.04, 0.010);
    rig.addG(g, new THREE.BoxGeometry(0.146 * bk, 0.078, 0.178 * bk), mDark, lx, 0.040, 0.022, 0, 0, 0, 1, 1, 1, 0.010);
  });
  rig.addG(g, new THREE.CylinderGeometry(0.228 * bk, 0.244 * bk, 0.19, 8), mCoat, 0, 0.255, 0, 0, 0, 0, 1.05, 1, 0.86, 0.012);
  rig.addG(g, new THREE.CylinderGeometry(0.216 * bk, 0.228 * bk, 0.20, 8), mCoat, 0, 0.405, 0, 0, 0, 0, 1.05, 1, 0.86, 0.012);
  rig.addG(g, new THREE.BoxGeometry(0.128 * bk, 0.25, 0.032), mCloth, 0, 0.34, 0.184 * bk, -0.04, 0, 0, 1, 1, 1, 0.006);
  rig.addG(g, new THREE.CylinderGeometry(0.236 * bk, 0.240 * bk, 0.058, 8), mDark, 0, 0.280, 0, 0, 0, 0, 1.05, 1, 0.88, 0.008);
  rig.addG(g, new THREE.BoxGeometry(0.078, 0.064, 0.038), mTrim, 0, 0.280, 0.200 * bk, 0, 0, 0, 1, 1, 1, 0.006);

  const headG = new THREE.Group(); headG.position.set(0, 0.490, 0.014); headG.scale.setScalar(0.98); headG.rotation.x = -0.18; g.add(headG);
  const wH = (r.bulk > 1.06 ? 1.03 : 1.00) * (isFem ? 0.98 : 1.0);
  const eyeStyles = ['B1', 'B3', 'C2', 'C3', 'B4'];
  const eStyle = eyeStyles[hSeed % eyeStyles.length];
  const hasBeard = !isFem && (r.beard || /dwarven|nord|firbolg/.test(rKey)) && (hSeed % 2 === 0 || /dwarven/.test(rKey));
  const fTexPair = (window.RS25D_FACE && typeof window.RS25D_FACE.makeChibiFaceTextures === 'function')
    ? window.RS25D_FACE.makeChibiFaceTextures(r, isFem, hasBeard, eStyle, eyeCol)
    : null;
  const headMesh = hc.sculptSdfMesh(rig.makeLoftCage([
    { y: 0.00, rx: 0.172 * wH, rz: 0.162, zOff: 0.010, sq: 3.1 },
    { y: 0.075, rx: 0.304 * wH, rz: 0.282, zOff: 0.018, sq: 3.55, flatFront: 0.20 },
    { y: 0.255, rx: 0.308 * wH, rz: 0.286, zOff: 0.010, sq: 3.50, flatFront: 0.20 },
    { y: 0.425, rx: 0.290 * wH, rz: 0.274, zOff: -0.004, sq: 3.30 },
    { y: 0.515, rx: 0.222 * wH, rz: 0.212, zOff: -0.008, sq: 2.85 },
    { y: 0.550, rx: 0.114 * wH, rz: 0.110, zOff: -0.008, sq: 2.40 }
  ], 8), 1, {
    map: fTexPair?.mapTex || null, emissiveMap: fTexPair?.emitTex || null, emissiveIntensity: 0.65,
    colTop: skinCol, colBot: r.skinDk || skinCol, rough: 0.98, metal: 0.0, uvMode: 'head', forceInk: true, noHatch: true, crease: 0.24, outline: 0.013, wrap: 0.16
  });
  headG.add(headMesh);

  const hRings = [
    { y: 0.275, rx: 0.336 * wH, rz: 0.312, zOff: 0.002, sq: 3.45 },
    { y: 0.375, rx: 0.338 * wH, rz: 0.314, zOff: -0.002, sq: 3.40 },
    { y: 0.468, rx: 0.316 * wH, rz: 0.300, zOff: -0.006, sq: 3.25 },
    { y: 0.540, rx: 0.242 * wH, rz: 0.238, zOff: -0.008, sq: 2.85 },
    { y: 0.574, rx: 0.126 * wH, rz: 0.124, zOff: -0.008, sq: 2.35 }
  ];
  const hSegs = 10, hVerts = [], hFaces = [];
  hRings.forEach((rg, rIdx) => {
    for (let i = 0; i < hSegs; i++) {
      const a = (i / hSegs) * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a), den = Math.pow(Math.pow(Math.abs(sa), rg.sq) + Math.pow(Math.abs(ca), rg.sq), 1 / rg.sq) || 1;
      let yOff = 0;
      if (rIdx === 0) { if (ca > 0.10) yOff = 0.125 * ca; else if (ca < -0.15) yOff = -0.12 * Math.min(1, (-ca - 0.15) / 0.55); }
      hVerts.push([(sa / den) * rg.rx, rg.y + yOff, rg.zOff + (ca / den) * rg.rz]);
    }
  });
  for (let k = 0; k < hRings.length - 1; k++) { const b0 = k * hSegs, b1 = (k + 1) * hSegs; for (let i = 0; i < hSegs; i++) { const n = (i + 1) % hSegs; hFaces.push([b0 + i, b0 + n, b1 + n, b1 + i]); } }
  const hTi = hVerts.length, hBL = (hRings.length - 1) * hSegs; hVerts.push([0, 0.578, -0.008]);
  for (let i = 0; i < hSegs; i++) { const n = (i + 1) % hSegs; hFaces.push([hBL + i, hBL + n, hTi]); }
  headG.add(hc.sculptSdfMesh({ verts: hVerts, faces: hFaces }, 1, { colTop: hairTop, colBot: hairCol, rough: 0.99, metal: 0.0, hatch: 0.0, crease: 0.18, outline: 0.012 }));

  [-0.15, -0.05, 0.05, 0.15].forEach((bx, bi) => rig.addG(headG, new THREE.ConeGeometry(0.064, 0.14 + (bi % 2) * 0.025, 5), mHair, bx * wH, 0.41, 0.275 - Math.abs(bx) * 0.18, 2.80, 0, (bi - 1.5) * 0.22, 1.04, 1, 0.50, 0.007));
  if (isFem) { rig.addG(headG, new THREE.ConeGeometry(0.108, 0.34, 6), mHair, 0, 0.34, -0.33, -2.55, 0, 0, 1.04, 1, 0.80, 0.009); rig.addG(headG, new THREE.TorusGeometry(0.056, 0.017, 5, 8), mTrim, 0, 0.46, -0.28, 0.4, 0, 0, 1, 1, 1, 0.006); }
  if (/elf|pix|puck|boggart|redcap|gremlin/.test(rKey)) [-1, 1].forEach((sx) => rig.addG(headG, new THREE.ConeGeometry(0.048, 0.21, 5), mSkin, sx * 0.305 * wH, 0.21, -0.01, 0, 0, -sx * 1.18, 1, 1, 0.65, 0.008));
  if (/omenborn|drakekin|satyr|cherufe/.test(rKey)) [-1, 1].forEach((sx) => rig.addG(headG, new THREE.ConeGeometry(0.050, 0.24, 5), mDark, sx * 0.20 * wH, 0.53, 0.02, -0.20, 0, -sx * 0.52, 1, 1, 1, 0.008));
  if (/malkin|beastren/.test(rKey)) [-1, 1].forEach((sx) => rig.addG(headG, new THREE.ConeGeometry(0.068, 0.18, 5), mHair, sx * 0.19 * wH, 0.55, 0, 0.1, 0, -sx * 0.25, 1, 1, 0.7, 0.008));
  if (hasBeard) rig.addG(headG, new THREE.ConeGeometry(0.120, 0.18, 6), mHair, 0, 0.04, 0.215, 2.88, 0, 0, 1.06, 1, 0.62, 0.007);

  const armR = new THREE.Group(); armR.position.set(-0.244 * bk, 0.425, 0.012);
  const armL = new THREE.Group(); armL.position.set(0.244 * bk, 0.425, 0.012); g.add(armL);
  [armR, armL].forEach((aG) => { rig.addG(aG, new THREE.BoxGeometry(0.142 * bk, 0.042, 0.148 * bk), mDark, 0, 0.016, 0.006, 0.08, 0, 0, 1, 1, 1, 0.008); rig.addG(aG, new THREE.CylinderGeometry(0.064 * bk, 0.058 * bk, 0.115, 7), mCoat, 0, -0.055, 0.012, 0.16, 0, 0, 1, 1, 1, 0.009); rig.addG(aG, new THREE.CylinderGeometry(0.068 * bk, 0.060 * bk, 0.042, 7), mTrim, 0, -0.108, 0.024, 0.16, 0, 0, 1, 1, 1, 0.007); rig.addG(aG, new THREE.SphereGeometry(0.064 * bk, 8, 7), mSkin, 0, -0.148, 0.032, 0, 0, 0, 1, 0.96, 1.04, 0.009); });
  if (style === 'ranged') { rig.addG(armL, new THREE.TorusGeometry(0.115, 0.011, 6, 12, Math.PI * 1.18), mTrim, 0.020, -0.12, 0.10, 0, Math.PI * 0.5, -Math.PI * 0.59, 1, 1, 1, 0.005); rig.addG(g, new THREE.CylinderGeometry(0.032, 0.026, 0.16, 7), mDark, 0.065, 0.36, -0.125, 0.18, 0, -0.36, 1, 1, 1, 0.005); }
  else if (style === 'magic') { rig.addG(armR, new THREE.CylinderGeometry(0.012, 0.010, 0.38, 7), mDark, 0, -0.03, 0.095, 0.34, 0, 0, 1, 1, 1, 0.005); rig.addG(armR, new THREE.OctahedronGeometry(0.035, 0), mGlow, 0, 0.16, 0.17, 0, 0, 0, 1, 1.18, 1, 0.005); }
  else { rig.addG(armR, new THREE.ConeGeometry(0.022, 0.21, 4), mSteel, 0, -0.05, 0.13, 0.92, Math.PI * 0.25, 0, 0.55, 1, 1.15, 0.006); rig.addG(armR, new THREE.BoxGeometry(0.072, 0.018, 0.028), mTrim, 0, -0.13, 0.08, 0.92, 0, 0, 1, 1, 1, 0.005); rig.addG(armL, new THREE.CylinderGeometry(0.070, 0.070, 0.018, 10), mCoat, 0.026, -0.12, 0.08, 0.35, 0.35, 1.35, 1, 1, 1, 0.006); rig.addG(armL, new THREE.SphereGeometry(0.022, 7, 5), mTrim, 0.034, -0.12, 0.10, 0, 0, 0, 1, 1, 0.6, 0.005); }
  if (typeof window.batchRS25DStaticGroup === 'function') { window.batchRS25DStaticGroup(g); window.batchRS25DStaticGroup(armR); }
  g.add(armR);
  if (api && api.curLook === 'ink') g.traverse((n) => { if (n.isMesh) { n.castShadow = false; n.receiveShadow = false; } });
  g.scale.setScalar(1.48 * (r.scale || 1.0)); g.userData._armR = armR;
  return g;
}

function buildMonsterMesh(colorHex, scale, isBoss, label) {
  const rig = window.RS25D_RIG, g = new THREE.Group();
  if (!rig) return g;
  const sc0 = Math.max(0.82, Math.min(2.15, (scale || 1) * (isBoss ? 1.32 : 1.02)));
  const fgLayers = window._rsForgeManifest && window._rsForgeManifest.layers;
  const slug = String(label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const fgMob = fgLayers && ((slug && fgLayers['stage_monster_' + slug]) || (isBoss ? fgLayers.stage_boss : null) || fgLayers.stage_monster);
  if (fgMob && fgMob.path) {
    const loader = act._texLoader || (act._texLoader = new THREE.TextureLoader());
    const cache = act._texCache || (act._texCache = {});
    const url = fgMob.path + '?v=' + (fgMob.updatedAt || 1);
    let tex = cache[url];
    if (!tex) {
      tex = loader.load(url, undefined, undefined, () => { delete cache[url]; });
      tex.encoding = THREE.sRGBEncoding;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex._rsShared = true;
      cache[url] = tex;
    }
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 1.66),
      new THREE.MeshToonMaterial({ map: tex, transparent: true, alphaTest: 0.20, side: THREE.DoubleSide, emissive: new THREE.Color(0x241e2c), emissiveIntensity: 0.28 })
    );
    plane.position.set(0, 0.84, 0);
    plane.castShadow = false;
    plane.receiveShadow = false;
    if (!act._shadGeo) { act._shadGeo = new THREE.CircleGeometry(0.56, 16); act._shadGeo.userData._rsShared = true; }
    if (!act._shadMat) { act._shadMat = new THREE.MeshBasicMaterial({ color: 0x07050a, transparent: true, opacity: 0.38, depthWrite: false }); act._shadMat._rsShared = true; }
    const shad = new THREE.Mesh(act._shadGeo, act._shadMat);
    shad.rotation.x = -Math.PI * 0.5; shad.position.y = 0.02; shad.renderOrder = 1;
    g.add(shad, plane);
    if (isBoss) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.04, 24), new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }));
      ring.rotation.x = -Math.PI * 0.5; ring.position.y = 0.04; g.add(ring); g.userData._bossRing = ring;
    }
    g.userData._forgeBillboard = plane;
    g.scale.setScalar(sc0);
    return g;
  }
  if (!act._shadGeo) { act._shadGeo = new THREE.CircleGeometry(0.54, 16); act._shadGeo.userData._rsShared = true; }
  if (!act._shadMat) { act._shadMat = new THREE.MeshBasicMaterial({ color: 0x07050a, transparent: true, opacity: 0.36, depthWrite: false }); act._shadMat._rsShared = true; }
  const mShad = new THREE.Mesh(act._shadGeo, act._shadMat);
  mShad.rotation.x = -Math.PI * 0.5; mShad.position.set(0, 0.015, 0); mShad.renderOrder = 1;
  g.add(mShad);
  const cObj = new THREE.Color(colorHex || '#7f1d1d');
  const hsl = { h: 0, s: 0, l: 0 }; cObj.getHSL(hsl);
  cObj.setHSL(hsl.h, Math.min(0.48, hsl.s * 0.82), Math.max(0.17, Math.min(0.31, hsl.l * 0.58)));
  const mBody = rig.makeInkMat({ color: cObj.getHex(), grain: 0, hatch: 0.0, cel: 0.80, crease: 0.28 });
  const mArmor = rig.makeInkMat({ color: '#1c1622', grain: 0, hatch: 0.0, cel: 0.82, crease: 0.28 });
  const mBone = rig.makeInkMat({ color: '#bfb4a2', grain: 0, hatch: 0.0, cel: 0.78, crease: 0.24 });
  const mEye = rig.makeInkMat({ color: isBoss ? '#fb7185' : '#fbbf24', emit: isBoss ? '#e11d48' : '#f59e0b', emitI: 1.5, hatch: 0.0, cel: 0.50, crease: 0.14 });
  const sc = Math.max(0.82, Math.min(2.15, (scale || 1) * (isBoss ? 1.32 : 1.02)));
  let h = 0; const nm = String(label || 'fiend'); for (let i = 0; i < nm.length; i++) h = (h * 31 + nm.charCodeAt(i)) | 0;
  const arch = isBoss ? 0 : (Math.abs(h) % 3);
  let armR = null;
  if (arch === 2 && !isBoss) {
    rig.addG(g, new THREE.ConeGeometry(0.42, 1.18, 7), mArmor, 0, 0.72, 0, 0, 0, Math.PI, 1.08, 1, 0.92, 0.016);
    rig.addG(g, new THREE.SphereGeometry(0.28, 8, 7), mBody, 0, 1.34, 0.06, 0, 0, 0, 0.96, 1.06, 0.96, 0.014);
    [-1, 1].forEach(sx => {
      rig.addG(g, new THREE.ConeGeometry(0.08, 0.38, 5), mBone, sx * 0.22, 1.62, 0, -0.2, 0, -sx * 0.35, 1, 1, 1, 0.010);
      rig.addG(g, new THREE.OctahedronGeometry(0.13, 0), mEye, sx * 0.54, 1.05, 0.18, 0, 0, 0, 0.8, 1.4, 0.8, 0.010);
    });
    [-0.11, 0.11].forEach(ex => rig.addG(g, new THREE.SphereGeometry(0.052, 6, 5), mEye, ex, 1.34, 0.28, 0, 0, 0, 1.1, 0.75, 0.5, 0));
  } else if (arch === 1 && !isBoss) {
    [[-0.24, 0.24], [0.24, 0.24], [-0.22, -0.28], [0.22, -0.28]].forEach(([lx, lz]) => {
      rig.addG(g, new THREE.CylinderGeometry(0.10, 0.13, 0.46, 6), mArmor, lx, 0.23, lz, 0, 0, 0, 1, 1, 1, 0.012);
    });
    rig.addG(g, new THREE.SphereGeometry(0.38, 8, 7), mBody, 0, 0.62, -0.02, 0.18, 0, 0, 1.02, 0.86, 1.38, 0.016);
    rig.addG(g, new THREE.BoxGeometry(0.36, 0.32, 0.40), mBody, 0, 0.84, 0.44, 0.14, 0, 0, 1, 1, 1, 0.014);
    [-0.14, 0.0, 0.14].forEach((sz, si) => rig.addG(g, new THREE.ConeGeometry(0.07, 0.30 + (si === 1 ? 0.08 : 0), 5), mBone, 0, 0.98, sz - 0.12, -0.22, 0, 0, 1, 1, 1, 0.010));
    [-1, 1].forEach(sx => rig.addG(g, new THREE.ConeGeometry(0.065, 0.32, 5), mBone, sx * 0.18, 1.04, 0.42, 0.25, 0, -sx * 0.42, 1, 1, 1, 0.010));
    [-0.10, 0.10].forEach(ex => rig.addG(g, new THREE.SphereGeometry(0.048, 6, 5), mEye, ex, 0.88, 0.64, 0, 0, 0, 1.1, 0.75, 0.5, 0));
    armR = new THREE.Group(); armR.position.set(-0.36, 0.64, 0.30);
    rig.addG(armR, new THREE.CylinderGeometry(0.09, 0.08, 0.42, 6), mBody, 0, -0.18, 0.08, 0.45, 0, 0, 1, 1, 1, 0.011);
    [-0.06, 0, 0.06].forEach(cx => rig.addG(armR, new THREE.ConeGeometry(0.032, 0.26, 4), mBone, cx, -0.34, 0.28, 1.25, 0, 0, 1, 1, 1, 0.008));
  } else {
    [-0.18, 0.18].forEach(lx => rig.addG(g, new THREE.CylinderGeometry(0.13, 0.16, 0.44, 7), mArmor, lx, 0.22, 0, 0, 0, 0, 1, 1, 1.1, 0.013));
    rig.addG(g, new THREE.CylinderGeometry(0.40, 0.28, 0.72, 8), mBody, 0, 0.76, 0, 0.10, 0, 0, 1.16, 1, 0.92, 0.018);
    rig.addG(g, new THREE.BoxGeometry(0.62, 0.34, 0.52), mArmor, 0, 0.92, 0.02, 0.08, 0, 0, 1, 1, 1, 0.015);
    rig.addG(g, new THREE.BoxGeometry(0.38, 0.36, 0.38), mBody, 0, 1.32, 0.10, 0.08, 0.78, 0, 1, 1, 1, 0.015);
    [-1, 1].forEach(sx => {
      rig.addG(g, new THREE.SphereGeometry(0.22, 7, 6), mArmor, sx * 0.46, 1.02, 0, 0, 0, 0, 1.15, 0.85, 1.05, 0.013);
      rig.addG(g, new THREE.ConeGeometry(0.08, 0.42, 5), mBone, sx * 0.24, 1.60, 0.04, -0.28, 0, -sx * 0.52, 1, 1, 1, 0.011);
      rig.addG(g, new THREE.ConeGeometry(0.07, 0.30, 5), mBone, sx * 0.52, 1.20, 0, 0, 0, -sx * 0.65, 1, 1, 1, 0.010);
    });
    armR = new THREE.Group(); armR.position.set(-0.48, 0.94, 0.06);
    rig.addG(armR, new THREE.CylinderGeometry(0.12, 0.10, 0.48, 7), mBody, 0, -0.20, 0.08, 0.35, 0, 0, 1, 1, 1, 0.012);
    rig.addG(armR, new THREE.BoxGeometry(0.08, 0.88, 0.22), mBone, 0, -0.10, 0.42, 1.05, 0, 0, 1, 1, 1, 0.012);
    [-0.11, 0.11].forEach(ex => rig.addG(g, new THREE.SphereGeometry(0.052, 6, 5), mEye, ex, 1.34, 0.28, 0, 0, 0, 1.1, 0.75, 0.5, 0));
  }
  if (isBoss) {
    rig.addG(g, new THREE.OctahedronGeometry(0.16, 0), mEye, 0, 0.88, 0.30, 0, 0, 0, 1, 1.3, 0.7, 0.010);
    rig.addG(g, new THREE.TorusGeometry(0.28, 0.036, 6, 12), mBone, 0, 1.62, 0.08, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.010);
    [-1, 1].forEach(sx => rig.addG(g, new THREE.ConeGeometry(0.10, 0.82, 5), mArmor, sx * 0.54, 1.46, -0.26, -0.35, 0, -sx * 0.55, 1, 1, 0.6, 0.014));
  }
  if (typeof window.batchRS25DStaticGroup === 'function') {
    window.batchRS25DStaticGroup(g);
    if (armR) window.batchRS25DStaticGroup(armR);
  }
  if (armR) { g.add(armR); g.userData._armR = armR; }
  if (isBoss) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.04, 24), new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }));
    ring.rotation.x = -Math.PI * 0.5; ring.position.y = 0.04; g.add(ring); g.userData._bossRing = ring;
  }
  if (window.RS25D && window.RS25D.curLook === 'ink') g.traverse((n) => { if (n.isMesh) { n.castShadow = false; n.receiveShadow = false; } });
  g.scale.setScalar(sc);
  return g;
}

function buildPetMesh(petId, petTier = 1) {
  const rig = window.RS25D_RIG, g = new THREE.Group();
  if (!rig) return g;
  let hash = 0; const s = String(petId || 'pet');
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) | 0;
  const hues = [0x38bdf8, 0xf97316, 0x4ade80, 0xc084fc, 0xfacc15, 0xf43f5e];
  const lowId = s.toLowerCase();
  const baseCol = lowId === 'fire_imp' || /fire|flame|ember|pyre|solar|cinder/.test(lowId) ? 0xe85d24
    : lowId === 'frost_imp' || /frost|ice|glac|snow|chill/.test(lowId) ? 0x38bdf8
    : lowId === 'moss_imp' || /moss|thorn|vine|leaf|briar|grove/.test(lowId) ? 0x4ade80
    : /void|abyss|shadow|umbral|night|wraith/.test(lowId) ? 0xc084fc
    : /gold|sun|crown|sovereign|radiant/.test(lowId) ? 0xfacc15
    : hues[Math.abs(hash) % hues.length];
  const mPet = rig.makeInkMat({ color: baseCol, grain: 0, hatch: 0.0, cel: 0.78, crease: 0.24 });
  const mDark = rig.makeInkMat({ color: 0x181420, grain: 0, hatch: 0.0, cel: 0.80, crease: 0.26 });
  const mEye = rig.makeInkMat({ color: 0xffffff, emit: 0xfef08a, emitI: 1.2, hatch: 0.0, cel: 0.50, crease: 0.12 });
  rig.addG(g, new THREE.SphereGeometry(0.24, 8, 7), mPet, 0, 0.28, 0, 0, 0, 0, 1.05, 0.95, 1.12, 0.012);
  rig.addG(g, new THREE.ConeGeometry(0.08, 0.26, 5), mDark, 0, 0.26, -0.26, -1.1, 0, 0, 1, 1, 1, 0.008);
  [-0.13, 0.13].forEach(sx => {
    rig.addG(g, new THREE.ConeGeometry(0.075, 0.24, 5), mPet, sx, 0.52, 0.02, 0.12, 0, -sx * 0.45, 1, 1, 1, 0.009);
    rig.addG(g, new THREE.BoxGeometry(0.14, 0.04, 0.18), mDark, sx * 1.65, 0.32, -0.04, 0.2, 0, sx * 0.45, 1, 1, 1, 0.008);
    rig.addG(g, new THREE.SphereGeometry(0.042, 6, 5), mEye, sx * 0.65, 0.31, 0.23, 0, 0, 0, 1, 1.1, 0.5, 0);
  });
  const pT = Math.max(1, Math.min(7, Number(petTier) || 1));
  if (pT >= 5) {
    const mHalo = new THREE.MeshBasicMaterial({ color: pT >= 7 ? 0xc084fc : 0xfacc15 });
    rig.addG(g, new THREE.TorusGeometry(0.18, 0.024, 6, 14), mHalo, 0, 0.72, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.008);
  }
  if (pT > 1) g.scale.setScalar(1 + (pT - 1) * 0.07);
  if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
  if (window.RS25D && window.RS25D.curLook === 'ink') g.traverse((n) => { if (n.isMesh) { n.castShadow = false; n.receiveShadow = false; } });
  return g;
}

if (typeof window.pushOverheadChat !== 'function') {
  window._rsOverheadChats = window._rsOverheadChats || new Map();
  window.pushOverheadChat = function (speakerKey, rawText, durationMs) {
    const k = String(speakerKey || 'self').trim() || 'self';
    const clean = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 96);
    if (!clean) return;
    window._rsOverheadChats.set(k, { text: clean, expiresAt: performance.now() + Math.max(2000, Number(durationMs) || 4500) });
  };
  window.drawOverheadChat = function (c2d, x, y, speakerKey, opts) {
    if (!c2d || !window._rsOverheadChats) return;
    const k = String(speakerKey || 'self').trim() || 'self';
    const entry = window._rsOverheadChats.get(k);
    if (!entry) return;
    const remMs = entry.expiresAt - performance.now();
    if (remMs <= 0) { window._rsOverheadChats.delete(k); return; }
    const words = entry.text.split(' '), lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const cand = cur ? (cur + ' ' + words[i]) : words[i];
      if (cand.length > 34 && cur) { lines.push(cur); cur = words[i]; if (lines.length >= 2) break; }
      else cur = cand;
    }
    if (cur && lines.length < 2) lines.push(cur);
    c2d.save();
    if (remMs < 400) c2d.globalAlpha = Math.max(0.15, remMs / 400);
    c2d.font = 'bold 12px "JetBrains Mono", monospace';
    c2d.textAlign = 'center';
    c2d.textBaseline = 'bottom';
    const cw = (c2d.canvas && c2d.canvas.width) || 800;
    const isTrans = Boolean(opts && opts.translated);
    const cx = isTrans ? Math.round(x) : Math.max(46, Math.min(cw - 46, Math.round(x)));
    const baseY = isTrans ? Math.round(y) : Math.max(26, Math.round(y));
    for (let li = 0; li < lines.length; li++) {
      const ly = baseY - (lines.length - 1 - li) * 15;
      c2d.lineWidth = 3.2; c2d.lineJoin = 'round'; c2d.strokeStyle = '#000000'; c2d.strokeText(lines[li], cx, ly);
      c2d.fillStyle = '#ffff00'; c2d.fillText(lines[li], cx, ly);
    }
    c2d.restore();
  };
}

function drawOverlayLabel(x, y, scale, primaryColor, label, subLabel, overheadPrayer) {
  if (typeof ctx === 'undefined' || !ctx) return;
  const _nowMs = Date.now();
  if (_nowMs - (drawOverlayLabel._lastBarkTick || 0) > 650 && typeof window.tickNpcProximityBarks === 'function') {
    drawOverlayLabel._lastBarkTick = _nowMs;
    window.tickNpcProximityBarks();
  }
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.textAlign = 'center';
  const cw = (ctx.canvas && ctx.canvas.width) || 800;
  const ix = Math.round(x), topY = Math.max(18, Math.round(y - (subLabel ? 78 : 64) * (scale || 1)));
  if (overheadPrayer) { ctx.font = 'bold 14px sans-serif'; ctx.fillText(overheadPrayer, Math.max(12, Math.min(cw - 12, ix)), topY - 14); }
  const barks = window._rsNpcOverheadBarks;
  if (barks && label) {
    const cleanLbl = String(label).replace(/\s*\(\d+\)\s*$/, '').trim().toLowerCase();
    let bark = barks[cleanLbl];
    if (!bark) {
      const bKeys = Object.keys(barks);
      for (let bi = 0; bi < bKeys.length; bi++) {
        const bk = bKeys[bi];
        if (bk && cleanLbl.includes(bk)) { bark = barks[bk]; break; }
      }
    }
    if (bark && bark.expiresAt > _nowMs && bark.text) {
      const bt = String(bark.text);
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      const btw = Math.ceil(ctx.measureText(bt).width) + 14;
      const bbx = Math.max(6, Math.min(cw - btw - 6, ix - (btw >> 1)));
      const bby = Math.max(4, topY - (overheadPrayer ? 44 : 30));
      ctx.fillStyle = '#07050a'; ctx.fillRect(bbx + 2, bby + 2, btw, 17);
      ctx.fillStyle = 'rgba(24,20,28,0.96)'; ctx.fillRect(bbx, bby, btw, 17);
      ctx.strokeStyle = '#d4a446'; ctx.lineWidth = 1.5; ctx.strokeRect(bbx, bby, btw, 17);
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(bt, bbx + (btw >> 1), bby + 12);
    }
  }
  if (label) {
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    const wc = drawOverlayLabel._wCache || (drawOverlayLabel._wCache = new Map());
    let mw = wc.get(label);
    if (mw === undefined) {
      if (wc.size > 256) wc.clear();
      mw = Math.ceil(ctx.measureText(label).width);
      wc.set(label, mw);
    }
    const rawW = mw + 12, tw = rawW + (rawW & 1);
    const bx = Math.max(6, Math.min(cw - tw - 6, ix - (tw >> 1))), by = topY - 10;
    ctx.fillStyle = '#07050a'; ctx.fillRect(bx + 2, by + 2, tw, 15);
    ctx.fillStyle = 'rgba(18,14,22,0.95)'; ctx.fillRect(bx, by, tw, 15);
    ctx.strokeStyle = primaryColor || '#d4a446'; ctx.lineWidth = 1; ctx.strokeRect(bx + 1.5, by + 1.5, tw - 3, 12);
    ctx.strokeStyle = '#07050a'; ctx.lineWidth = 2; ctx.strokeRect(bx, by, tw, 15);
    ctx.fillStyle = primaryColor || '#fde047';
    ctx.fillText(label, bx + (tw >> 1), topY + 1);
  }
  if (subLabel) {
    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    const wc = drawOverlayLabel._wCache || (drawOverlayLabel._wCache = new Map());
    const sk = 's:' + subLabel;
    let sw = wc.get(sk);
    if (sw === undefined) {
      if (wc.size > 256) wc.clear();
      sw = Math.ceil(ctx.measureText(subLabel).width);
      wc.set(sk, sw);
    }
    const rsw = sw + 10, stw = rsw + (rsw & 1);
    const sbx = Math.max(6, Math.min(cw - stw - 6, ix - (stw >> 1))), sby = topY + 5;
    ctx.fillStyle = 'rgba(12,9,16,0.90)'; ctx.fillRect(sbx, sby, stw, 12);
    ctx.strokeStyle = '#07050a'; ctx.lineWidth = 1.5; ctx.strokeRect(sbx, sby, stw, 12);
    ctx.fillStyle = 'rgba(241,234,218,0.96)'; ctx.fillText(subLabel, sbx + (stw >> 1), topY + 14);
  }
  ctx.restore();
}

function wrapActorsAndPets() {
  if (!window._rsSpawn25DVfx) {
    window._rsSpawn25DVfx = function (kind, gx, gy) {
      const api = window.RS25D; if (!api || typeof api.tileToWorld !== 'function') return; const now = performance.now(); act._skillVfxCd = act._skillVfxCd || {};
      if (now - (act._skillVfxCd[kind] || 0) < 320) return;
      act._skillVfxCd[kind] = now; const wp = api.tileToWorld(gx, gy), y0 = (typeof window.getRS25DSurfaceY === 'function' ? window.getRS25DSurfaceY(gx, gy) : 0) || 0;
      if (!wp || !Number.isFinite(wp.x) || !Number.isFinite(wp.z)) return;
      act._pendingSkillVfx = act._pendingSkillVfx || [];
      if (act._pendingSkillVfx.length >= 32) act._pendingSkillVfx.shift();
      act._pendingSkillVfx.push({ kind, x: wp.x, y: Number.isFinite(y0) ? y0 : 0, z: wp.z });
    };
  }
  if (typeof window.draw2BitSprite === 'function' && !window.draw2BitSprite._rs25dActorsWrapped) {
    const orig = window.draw2BitSprite;
    const wrapped = function (x, y, scale, primaryColor, isPlayer, label, subLabel, overheadPrayer, actorMeta) {
      const api = window.RS25D, mp = window.RS25D_MAP; if (!api || !api.isReady() || !mp || !mp.ready || !window.RS25D_RIG?.ready) return orig.apply(this, arguments);
      if (typeof state !== 'undefined' && !state.charCreated) return orig.apply(this, arguments);
      const wp = screenToWorld(x, y);
      if (!wp || !Number.isFinite(wp.x) || !Number.isFinite(wp.z)) return;
      const liftPx = (Number.isFinite(wp.y) ? wp.y : 0) * 26.5;
      const isSelf = Boolean(isPlayer && (label === 'YOU' || (typeof label === 'string' && label.indexOf('YOU') === 0) || (actorMeta && actorMeta.isSelf)));
      const projectHeadCanvasPt = (worldPos, yOff) => {
        if (!worldPos || !api.camera || typeof THREE === 'undefined' || typeof ctx === 'undefined' || !ctx?.canvas) return null;
        const v = (act._chatProjV || (act._chatProjV = new THREE.Vector3())).set(worldPos.x, worldPos.y + yOff, worldPos.z).project(api.camera);
        if (v.z < -1.0 || v.z > 1.0) return null;
        return { x: (v.x * 0.5 + 0.5) * ctx.canvas.width, y: (-v.y * 0.5 + 0.5) * ctx.canvas.height };
      };
      if (isSelf) {
        act._selfSwinging = Boolean(actorMeta && actorMeta.swinging); act._selfStyle = (actorMeta && actorMeta.style) || (typeof state !== 'undefined' && state?.loadout?.style) || 'melee';
        const hp = api.heroGroup ? projectHeadCanvasPt(api.heroGroup.position, overheadPrayer ? 2.15 : 1.92) : null;
        if (overheadPrayer) drawOverlayLabel(x, y - liftPx, scale || 1, primaryColor, '', '', overheadPrayer);
        if (typeof window.drawOverheadChat === 'function') {
          window.drawOverheadChat(ctx, hp ? hp.x : x, hp ? hp.y : (y - liftPx - (overheadPrayer ? 80 : 66) * (scale || 1)), 'self');
        }
        return;
      }
      if (!act.group) { act.group = new THREE.Group(); api.entityRoot.add(act.group); }
      const isBoss = !isPlayer && ((scale || 1) >= 1.35 || String(label || '').includes('★') || Boolean(actorMeta?.isSuperior));
      const kind = isPlayer ? 'npc' : (isBoss ? 'boss' : 'mob');
      const key = kind + '|' + String(label || '') + '|' + String(primaryColor || '') + '|' + String(actorMeta?.race || '') + '|' + String(actorMeta?.style || '');
      act.seen.add(key);
      let entry = act.pool.get(key);
      if (!entry) {
        const mesh = isPlayer ? buildNpcMesh(primaryColor, actorMeta?.race, actorMeta) : buildMonsterMesh(primaryColor, scale || 1, isBoss, label);
        act.group.add(mesh); entry = { mesh, kind, phase: Math.random() * 6.28, baseY: 0, swinging: false, recoil: 0 }; act.pool.set(key, entry);
      }
      entry.baseY = wp.y || 0;
      entry.swinging = Boolean(actorMeta?.swinging || (!isPlayer && typeof state !== 'undefined' && (state.combat?.respawnTimerSec || 0) <= 0));
      entry.mesh.position.set(wp.x, entry.baseY, wp.z);
      const isPvpFoe = isPlayer && typeof state !== 'undefined' && (state.stage?.mode === 'arena' || state.combat?.ambush?.active || state.pvpDuelState?.active);
      if ((!isPlayer && actorMeta?.isTarget !== false) || isPvpFoe) {
        act._targetEntry = entry;
        const twb = act._targetWorldBuf || (act._targetWorldBuf = { x: 0, y: 0, z: 0 });
        twb.x = wp.x; twb.y = entry.baseY + (isBoss ? 1.35 : 0.92); twb.z = wp.z;
        act._targetWorld = twb;
      }
      if (api.heroGroup) {
        const dx = api.heroGroup.position.x - wp.x, dz = api.heroGroup.position.z - wp.z;
        if (dx * dx + dz * dz > 0.25) entry.mesh.rotation.y = Math.atan2(dx, dz);
      }
      entry.mesh.visible = true;
      let cleanSub = subLabel;
      const rawLbl = String(label || '');
      const isTownNpc = Boolean(isPlayer && !isPvpFoe && !actorMeta?.isLivePeer && (actorMeta?.isNpc || cleanSub === 'Town NPC' || /\(99\)\s*$/.test(rawLbl) || /Auctioneer|Bursar|Master|Vicar|Keeper|Barkeep|Madame|Fence|Quartermaster|Priest|Warden|Captain|Prelate|Hostess|Courtesan|Croupier|Assayer|Custodian|Innkeeper|Tavernkeep|Hearthkeeper|Vault-Boss|Barnaby|Nyx/i.test(rawLbl)));
      if (isTownNpc) {
        const cleanNpcLbl = rawLbl.replace(/\s*\(\d+\)\s*$/, '');
        const hovId = window._rsHoveredNpcId || '';
        if (hovId && (actorMeta?.npcId === hovId || cleanNpcLbl === hovId || rawLbl.indexOf(hovId) === 0)) {
          drawOverlayLabel(x, y - liftPx, scale || 1, primaryColor, cleanNpcLbl, '', overheadPrayer);
        }
      } else if (isPlayer && !isPvpFoe) {
        if (overheadPrayer) drawOverlayLabel(x, y - liftPx, scale || 1, primaryColor, '', '', overheadPrayer);
        const peerKey = rawLbl.replace(/\s*\(\d+\)\s*$/, '').trim();
        if (peerKey && typeof window.drawOverheadChat === 'function') {
          const pp = entry?.mesh ? projectHeadCanvasPt(entry.mesh.position, overheadPrayer ? 2.15 : 1.92) : null;
          window.drawOverheadChat(ctx, pp ? pp.x : x, pp ? pp.y : (y - liftPx - (overheadPrayer ? 80 : 66) * (scale || 1)), peerKey);
        }
      } else {
        if (cleanSub === 'Player') cleanSub = '';
        drawOverlayLabel(x, y - liftPx, scale || 1, primaryColor, rawLbl, cleanSub, overheadPrayer);
      }
    };
    wrapped._rs25dActorsWrapped = true; window.draw2BitSprite = wrapped;
  }
  if (typeof window.drawPetSprite === 'function' && !window.drawPetSprite._rs25dPetWrapped) {
    const origPet = window.drawPetSprite;
    const wrappedPet = function (x, y, petId) {
      const api = window.RS25D, mp = window.RS25D_MAP; if (!api || !api.isReady() || !mp || !mp.ready || !petId || (typeof state !== 'undefined' && !state.charCreated)) return origPet.apply(this, arguments);
      if (!act.group) { act.group = new THREE.Group(); api.entityRoot.add(act.group); }
      const pTier = Math.max(1, Math.min(7, Number(typeof state !== 'undefined' ? (state?.loadout?.pet?.tier || 1) : 1)));
      const key = 'pet|' + String(petId) + '|T' + pTier; act.seen.add(key); let entry = act.pool.get(key);
      if (!entry) { const mesh = buildPetMesh(petId, pTier); act.group.add(mesh); entry = { mesh, kind: 'pet', phase: 0, baseY: 0, recoil: 0 }; act.pool.set(key, entry); }
      const wp = screenToWorld(x, y); if (!wp || !Number.isFinite(wp.x) || !Number.isFinite(wp.z)) return; entry.baseY = (typeof state !== 'undefined' && state?.stage?.onRooftop && api?.heroGroup && Number.isFinite(api.heroGroup.position.y)) ? api.heroGroup.position.y : (Number.isFinite(wp.y) ? wp.y : 0); entry.mesh.position.set(wp.x, entry.baseY, wp.z); entry.mesh.visible = true;
    };
    wrappedPet._rs25dPetWrapped = true; window.drawPetSprite = wrappedPet;
  }
}

function animateActorsFrame(st, now) {
  const api = window.RS25D, mp = window.RS25D_MAP;
  if (api && !act._perfAndLightTuned) {
    act._perfAndLightTuned = true;
    if (api.renderer && api.renderer.shadowMap) api.renderer.shadowMap.enabled = false;
    if (api._keyLight) api._keyLight.castShadow = false;
  }
  if (mp && mp.ready) {
    if (mp.cobbleInst && mp.cobbleInst.visible) mp.cobbleInst.visible = false;
    if (mp.pebbleInst && mp.pebbleInst.visible) mp.pebbleInst.visible = false;
    if (mp.aoInst && mp.aoInst.visible) mp.aoInst.visible = false;
  }
  if (api && api.entityRoot && !act._vfxPool) {
    act._vfxGroup = new THREE.Group(); api.entityRoot.add(act._vfxGroup);
    act._vfxGeos = {
      ring: new THREE.RingGeometry(0.36, 0.56, 18), arc: new THREE.TorusGeometry(0.66, 0.065, 6, 14, Math.PI * 0.85),
      shard: new THREE.OctahedronGeometry(0.15, 0), bolt: new THREE.ConeGeometry(0.085, 0.72, 5), pillar: new THREE.CylinderGeometry(0.46, 0.62, 3.5, 10, 1, true)
    };
    act._vfxPool = []; act._vfxCursor = 0;
    for (let i = 0; i < 44; i++) {
      const vMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false });
      if (typeof api.applyBorderlandsShader === 'function') api.applyBorderlandsShader(vMat, { cel: 0.85, crease: 0.25, noHatch: true });
      const m = new THREE.Mesh(act._vfxGeos.shard, vMat);
      m.visible = false; act._vfxGroup.add(m); act._vfxPool.push({ mesh: m, end: 0, start: 0, dur: 400, mode: 'burst', x0: 0, y0: 0, z0: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, spin: 0 });
    }
  }
  act._frameNow = now;
  const emitVfx = act._emitVfx || (act._emitVfx = (geoKey, hex, x0, y0, z0, vx, vy, vz, dur, s0, s1, rx = 0, ry = 0, rz = 0, mode = 'burst', spin = 0) => {
    if (!Array.isArray(act._vfxPool) || !act._vfxPool.length) return;
    const tNow = act._frameNow || performance.now();
    const sl = act._vfxPool[act._vfxCursor]; act._vfxCursor = (act._vfxCursor + 1) % act._vfxPool.length;
    if (!sl || !sl.mesh || !sl.mesh.material) return;
    sl.mesh.geometry = (act._vfxGeos && act._vfxGeos[geoKey]) || (act._vfxGeos && act._vfxGeos.shard) || sl.mesh.geometry;
    sl.mesh.material.color.setHex(hex); sl.mesh.material.opacity = 0.95;
    sl.mesh.position.set(x0, y0, z0); sl.mesh.rotation.set(rx, ry, rz); sl.mesh.scale.setScalar(s0); sl.mesh.visible = true;
    sl.start = tNow; sl.dur = dur; sl.end = tNow + dur; sl.x0 = x0; sl.y0 = y0; sl.z0 = z0; sl.vx = vx; sl.vy = vy; sl.vz = vz; sl.s0 = s0; sl.s1 = s1; sl.mode = mode; sl.spin = spin;
  });
  if (act._vfxPool) {
    for (let i = 0; i < act._vfxPool.length; i++) {
      const p = act._vfxPool[i]; if (!p.mesh.visible) continue; if (now >= p.end) { p.mesh.visible = false; continue; }
      const u = Math.max(0, Math.min(1, (now - p.start) / Math.max(1, p.dur || 1))), sc = p.s0 + (p.s1 - p.s0) * u;
      p.mesh.position.set(p.x0 + p.vx * u, p.y0 + p.vy * u + (p.mode === 'arcProj' ? Math.sin(u * Math.PI) * 0.85 : 0), p.z0 + p.vz * u);
      if (p.mode === 'ringFlat') p.mesh.scale.set(sc, sc, sc);
      else if (p.mode === 'pillar') p.mesh.scale.set(sc, 1 + u * 0.35, sc);
      else p.mesh.scale.setScalar(sc);
      if (p.spin) { p.mesh.rotation.z += p.spin; if (p.mode === 'arcProj') p.mesh.rotation.x += p.spin * 0.65; }
      p.mesh.material.opacity = (1 - u * u) * 0.94;
    }
  }
  if (act._pendingSkillVfx && act._pendingSkillVfx.length) {
    const qVfx = act._pendingSkillVfx;
    for (let qi = 0; qi < qVfx.length; qi++) {
      const ev = qVfx[qi];
      if (!ev) continue;
      const hx = api?.heroGroup?.position?.x || ev.x, hz = api?.heroGroup?.position?.z || ev.z;
      if (ev.kind === 'mining') {
        emitVfx('ring', 0xfbbf24, ev.x, ev.y + 0.35, ev.z, 0, 0.1, 0, 340, 0.4, 1.5, -Math.PI * 0.5, 0, 0, 'ringFlat');
        for (let k = 0; k < 4; k++) { const a = k * 1.57 + now * 0.01; emitVfx('shard', k % 2 ? 0xfde047 : 0x94a3b8, ev.x, ev.y + 0.8, ev.z, Math.cos(a) * 1.2, 1.1, Math.sin(a) * 1.2, 380, 1.0, 0.2, a, a, 0, 'arcProj', 0.22); }
      } else if (ev.kind === 'woodcutting') {
        emitVfx('ring', 0xd97706, ev.x, ev.y + 0.9, ev.z, 0, 0, 0, 320, 0.3, 1.3, -Math.PI * 0.5, 0, 0, 'ringFlat');
        for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.4; emitVfx('shard', k % 2 ? 0xb45309 : 0x4ade80, ev.x, ev.y + 1.1, ev.z, Math.cos(a) * 1.3, 0.8, Math.sin(a) * 1.3, 400, 1.1, 0.3, a, 0, a, 'arcProj', 0.18); }
      } else if (ev.kind === 'fishing') {
        emitVfx('ring', 0x67e8f9, ev.x, ev.y + 0.08, ev.z, 0, 0, 0, 520, 0.3, 2.1, -Math.PI * 0.5, 0, 0, 'ringFlat');
        for (let k = 0; k < 3; k++) { const a = k * 2.1; emitVfx('shard', 0xe0f2fe, ev.x, ev.y + 0.15, ev.z, Math.cos(a) * 0.7, 1.0, Math.sin(a) * 0.7, 420, 0.9, 0.2, 0, 0, 0, 'arcProj'); }
      } else if (ev.kind === 'siphoning') {
        for (let k = 0; k < 3; k++) { const ox = (k - 1) * 0.45; emitVfx('shard', k % 2 ? 0xc084fc : 0x38bdf8, ev.x + ox, ev.y + 1.1, ev.z, hx - (ev.x + ox), 0.15, hz - ev.z, 460, 1.15, 0.35, 0, 0, 0, 'arcProj', 0.24); }
      }
    }
    qVfx.length = 0;
  }
  if (!window._rsSpawn25DVfx && typeof wrapActorsAndPets === 'function') wrapActorsAndPets();
  const hx0 = api?.heroGroup?.position?.x || 0, hy0 = api?.heroGroup?.position?.y || 0, hz0 = api?.heroGroup?.position?.z || 0, splats = window.floatingSplats;
  if (Array.isArray(splats) && splats.length) {
    const topS = splats[splats.length - 1];
    if (topS && topS !== act._lastSplatRef) {
      act._lastSplatRef = topS;
      if (topS.splatType === 'heal') emitVfx('ring', 0x4ade80, hx0, hy0 + 0.18, hz0, 0, 0.9, 0, 460, 0.55, 1.45, -Math.PI * 0.5, 0, 0, 'ringFlat');
      else if (topS.isCrit && act._targetWorld) {
        emitVfx('shard', 0xfef08a, act._targetWorld.x, act._targetWorld.y + 0.35, act._targetWorld.z, 0, 0.5, 0, 260, 1.65, 0.25, 0.4, 0.4, 0, 'burst', 0.32);
        emitVfx('ring', 0xfbbf24, act._targetWorld.x, Math.max(0.08, act._targetWorld.y - 0.65), act._targetWorld.z, 0, 0.1, 0, 280, 0.4, 1.55, -Math.PI * 0.5, 0, 0, 'ringFlat');
      }
    }
  }
  const safeModes = act._safeModes || (act._safeModes = new Set(['home', 'calderon', 'cabin', 'guild', 'town', 'town_idle_skip', 'crypt', 'dungeon_lobby', 'dark_brethren']));
  const inDangerCbt = !safeModes.has(st?.stage?.mode || 'home');
  if (!inDangerCbt) { act._targetWorld = null; act._targetEntry = null; act._lastEnemyHp = null; act._specAnim = null; act._prevConds = null; }
  const cbt = st?.combat, tw = act._targetWorld;
  if (cbt && (cbt.striderGrappleTimerSec || 0) > 0.70 && tw && now - (act._lastGrapMs || 0) > 600) {
    act._lastGrapMs = now; emitVfx('bolt', 0xfde047, hx0, hy0 + 1.05, hz0, tw.x - hx0, tw.y - (hy0 + 1.05), tw.z - hz0, 240, 1.4, 0.8, Math.PI * 0.5, 0, 0);
  }
  if (cbt && tw) {
    if (typeof act._lastEnemyHp === 'number' && cbt.enemyHp < act._lastEnemyHp && cbt.enemyHp >= 0 && act._targetEntry) act._targetEntry.recoil = 1.0;
    act._lastEnemyHp = cbt.enemyHp; const curSpecCnt = cbt.specsFiredCount || 0;
    if (typeof act._lastSpecCnt === 'number' && curSpecCnt > act._lastSpecCnt) {
      const isOff = cbt.lastWeaveSource === 'off_spec' || (cbt.offSpecLastTickMs || 0) > (cbt.mainSpecLastTickMs || 0), spId = String((isOff ? (st?.loadout?.offSpecId || st?.loadout?.offSpec?.id || cbt.activeOffSpecBuff?.specId) : (st?.loadout?.specId || st?.loadout?.spec?.id || cbt.activeSpecBuff?.specId)) || '');
      const hex = isOff ? 0x38bdf8 : (/sanguine|ruby|crimson/.test(spId) ? 0xef4444 : (/void|eclipse|cataclysm/.test(spId) ? 0xc084fc : (/renewal|righteous/.test(spId) ? 0x34d399 : 0xfbbf24)));
      act._specAnim = { start: now, end: now + 700, style: act._selfStyle || 'melee' };
      emitVfx('pillar', hex, tw.x, tw.y + 0.7, tw.z, 0, 0.3, 0, 620, 0.65, 1.65, 0, 0, 0, 'pillar', 0.14);
      emitVfx('ring', hex, tw.x, Math.max(0.08, tw.y - 0.8), tw.z, 0, 0, 0, 580, 0.5, 3.6, -Math.PI * 0.5, 0, 0, 'ringFlat');
      emitVfx('ring', 0xffffff, tw.x, tw.y + 0.2, tw.z, 0, 0.2, 0, 460, 0.4, 2.6, Math.PI * 0.35, 0.3, 0, 'burst', 0.22);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; emitVfx('shard', hex, tw.x, tw.y + 0.3, tw.z, Math.cos(a) * 2.4, 1.4, Math.sin(a) * 2.4, 520, 1.5, 0.3, a, 0, a, 'arcProj', 0.25); }
    }
    act._lastSpecCnt = curSpecCnt;
    // Safe-zone combat guard evaluated above (includes 'crypt' and 'town_idle_skip')
    const spiked = act._spikedBuf || (act._spikedBuf = []); spiked.length = 0;
    if (inDangerCbt && now - (act._lastCondScanMs || 0) > 180) {
      act._lastCondScanMs = now;
      const eSt = cbt.enemyStatuses || {}; act._prevConds = act._prevConds || {};
      for (const ck in eSt) {
        const curV = eSt[ck] || 0, prvV = act._prevConds[ck] || 0;
        if (curV > prvV) spiked.push(ck);
        act._prevConds[ck] = curV;
      }
    }
    if (spiked.length) {
      const spikeLim = Math.min(2, spiked.length);
      for (let si = 0; si < spikeLim; si++) {
        const k = String(spiked[si] || '').toLowerCase();
        if (/bleed|scar|rend|wound|sanguine/.test(k)) { emitVfx('arc', 0xef4444, tw.x, tw.y + 0.2, tw.z, 0, 0.15, 0, 340, 0.7, 1.45, 0.6, 0.4, 0.8, 'burst', 0.18); emitVfx('arc', 0x991b1b, tw.x, tw.y + 0.2, tw.z, 0, 0.15, 0, 340, 0.7, 1.45, -0.6, -0.4, -0.8, 'burst', -0.18); }
        else if (/burn|scorch|blast|ignite|heat/.test(k)) { emitVfx('ring', 0xf97316, tw.x, Math.max(0.08, tw.y - 0.75), tw.z, 0, 0.2, 0, 380, 0.4, 2.0, -Math.PI * 0.5, 0, 0, 'ringFlat'); for (let i = 0; i < 3; i++) emitVfx('shard', i % 2 ? 0xfbbf24 : 0xea580c, tw.x + (i - 1) * 0.35, tw.y, tw.z, (i - 1) * 0.5, 1.8, 0, 420, 1.2, 0.2, 0, 0, 0, 'burst', 0.2); }
        else if (/frost|torpor|chill|freeze|ice/.test(k)) { emitVfx('ring', 0x38bdf8, tw.x, Math.max(0.08, tw.y - 0.8), tw.z, 0, 0, 0, 420, 0.4, 2.1, -Math.PI * 0.5, 0, 0, 'ringFlat'); for (let i = -1; i <= 1; i++) { const ox = i * 0.45; emitVfx('bolt', 0x7dd3fc, tw.x + ox, tw.y - 0.5, tw.z, 0, 0.9, 0, 420, 1.3, 0.4, 0, 0, ox * 0.4); } }
        else if (/venom|poison|blight|miasma|rot/.test(k)) { emitVfx('ring', 0x22c55e, tw.x, Math.max(0.08, tw.y - 0.8), tw.z, 0, 0.1, 0, 440, 0.5, 1.9, -Math.PI * 0.5, 0, 0, 'ringFlat'); for (let i = -1; i <= 1; i += 2) { const ox = i * 0.35; emitVfx('shard', 0x4ade80, tw.x + ox, tw.y - 0.1, tw.z, ox * 0.6, 1.4, 0, 440, 1.1, 0.3, 0, 0, 0, 'burst', 0.15); } }
        else if (/shock|overcharge|storm|jolt/.test(k)) { emitVfx('bolt', 0xfacc15, tw.x, tw.y + 2.2, tw.z, 0, -2.0, 0, 280, 1.8, 0.7, Math.PI, 0, 0.12); emitVfx('ring', 0x38bdf8, tw.x, tw.y, tw.z, 0, 0, 0, 300, 0.3, 1.8, -Math.PI * 0.5, 0, 0, 'ringFlat'); }
        else if (/stagger|sunder|grapple/.test(k)) emitVfx('ring', 0xf59e0b, tw.x, Math.max(0.08, tw.y - 0.82), tw.z, 0, 0, 0, 400, 0.5, 2.4, -Math.PI * 0.5, 0, 0, 'ringFlat');
        else emitVfx('ring', 0xc084fc, tw.x, tw.y + 0.1, tw.z, 0, 0, 0, 380, 1.9, 0.35, Math.PI * 0.4, 0.3, 0, 'burst', 0.25);
      }
      if (spiked.length >= 2) {
        emitVfx('ring', 0xfde047, tw.x, tw.y + 0.2, tw.z, 0, 0, 0, 480, 0.4, 3.0, 0.4, 0.4, 0, 'burst', 0.28);
        for (let r = 0; r < 5; r++) { const a = (r / 5) * Math.PI * 2; emitVfx('shard', r % 2 ? 0x38bdf8 : 0xf43f5e, tw.x, tw.y + 0.3, tw.z, Math.cos(a) * 2.1, 1.0, Math.sin(a) * 2.1, 450, 1.35, 0.25, a, 0, 0, 'arcProj', 0.24); }
      }
    }
  }
  for (const [key, entry] of act.pool) {
    if (!entry?.mesh) continue;
    if (!act.seen.has(key)) {
      entry.mesh.visible = false;
      if (!entry.lastSeenMs) entry.lastSeenMs = now;
      if (act.pool.size > 48 && (now - entry.lastSeenMs) > 30000) {
        if (act.group) act.group.remove(entry.mesh);
        entry.mesh.traverse((nd) => {
          if (!nd.isMesh) return;
          if (nd.geometry && !nd.geometry.userData?._rsShared && typeof nd.geometry.dispose === 'function') { try { nd.geometry.dispose(); } catch (e) {} }
          const mats = Array.isArray(nd.material) ? nd.material : (nd.material ? [nd.material] : []);
          for (let mi = 0; mi < mats.length; mi++) {
            const mt = mats[mi];
            if (mt && !mt._rsShared && mt !== api?.outlineMat && typeof mt.dispose === 'function') {
              try { if (mt.map && mt.map.isCanvasTexture && !mt.map._rsShared && !mt.map.userData?._rsShared && typeof mt.map.dispose === 'function') mt.map.dispose(); mt.dispose(); } catch (e) {}
            }
          }
        });
        act.pool.delete(key);
      }
      continue;
    }
    entry.lastSeenMs = now;
    const t = now * 0.004 + entry.phase, bY = entry.baseY || 0;
    entry.mesh.position.y = bY + (entry.kind === 'pet' ? Math.abs(Math.sin(t * 1.4)) * 0.18 : Math.sin(t) * 0.03);
    const baseS = entry.baseScale || (entry.baseScale = entry.mesh.scale.x || 1);
    if (entry.recoil > 0.02) { const rc = entry.recoil; entry.mesh.rotation.x = -rc * 0.28; entry.mesh.scale.set(baseS * (1 + rc * 0.11), baseS * (1 - rc * 0.08), baseS * (1 + rc * 0.11)); entry.recoil *= 0.80; } else { entry.mesh.rotation.x = 0; entry.mesh.scale.set(baseS, baseS, baseS); entry.recoil = 0; }
    if (entry.mesh.userData._bossRing) entry.mesh.userData._bossRing.rotation.z += 0.025;
    if (entry.mesh.userData._armR) entry.mesh.userData._armR.rotation.x = entry.swinging ? (-0.95 * Math.max(0, Math.sin(now * 0.007 + entry.phase))) : (Math.sin(t) * 0.08);
    if (entry.mesh.userData._forgeBillboard) {
      const bb = entry.mesh.userData._forgeBillboard;
      const yaw = entry.mesh.rotation.y || 0;
      const br = Math.sin(t) * 0.028;
      const sw = entry.swinging ? Math.max(0, Math.sin(now * 0.007 + entry.phase)) : 0;
      bb.rotation.y = -yaw;
      bb.rotation.z = sw * 0.14;
      bb.scale.set((Math.sin(yaw) < -0.15 ? -1 : 1) * (1 - br * 0.5 + sw * 0.06), 1 + br + sw * 0.05, 1);
    }
  }
  act.seen.clear();
  const rig = window.RS25D_RIG, h = rig?.hero; if (!h || !h.armR) return;
  const hx = api?.heroGroup?.position?.x || 0, hy = api?.heroGroup?.position?.y || 0, hz = api?.heroGroup?.position?.z || 0;
  if ((act._selfSwinging || (act._specAnim && now < act._specAnim.end)) && tw && (Math.hypot(tw.x - hx, tw.z - hz) > 0.15)) {
    rig._yaw = Math.atan2(tw.x - hx, tw.z - hz); if (h.root) h.root.rotation.y = rig._yaw;
  }
  if (act._specAnim && now < act._specAnim.end) {
    const u = (now - act._specAnim.start) / Math.max(1, act._specAnim.end - act._specAnim.start), arc = Math.sin(u * Math.PI);
    if (act._specAnim.style === 'ranged') {
      if (h.torso) h.torso.rotation.x = -0.16 * arc;
      if (h.armL) { h.armL.rotation.x = -0.72; h.armL.rotation.z = 0.10; }
      h.armR.rotation.x = -0.82 + Math.sin(u * Math.PI * 6) * 0.45; if (h.pelvis) h.pelvis.position.y = arc * 0.25;
    } else if (act._specAnim.style === 'magic') {
      if (h.pelvis) h.pelvis.position.y = arc * 0.45; h.armR.rotation.x = -2.45 * arc; h.armR.rotation.z = -0.38;
      if (h.armL) { h.armL.rotation.x = -2.45 * arc; h.armL.rotation.z = 0.38; }
    } else {
      if (h.pelvis) h.pelvis.position.y = arc * 0.55; if (h.root) h.root.rotation.y = rig._yaw + u * Math.PI * 2;
      h.armR.rotation.x = -2.35 + u * 2.6; if (h.armL) h.armL.rotation.x = -1.85 + u * 2.0;
    }
    if (h.paperDoll && h.root) h.paperDoll.rotation.y = -h.root.rotation.y;
    return;
  }
  if (act._selfSwinging) {
    const wk = h.wepKind || (act._selfStyle === 'ranged' ? 'bow' : (act._selfStyle === 'magic' ? 'staff' : 'sword'));
    const dtSc = Math.max(0.45, Math.min(2.4, (now - (act._lastAtkFrameMs || (now - 16.67))) / 16.667));
    act._lastAtkFrameMs = now;
    const rate = (wk === 'dagger' ? 0.175 : (wk === 'greatsword' || wk === 'hammer' || wk === 'crossbow' ? 0.088 : 0.122)) * dtSc;
    const prevT = act._atkTimer || 0; act._atkTimer = (prevT + rate) % (Math.PI * 2);
    const s = Math.sin(act._atkTimer), c = Math.cos(act._atkTimer), punch = Math.max(0, s);
    const fired = prevT < 1.35 && act._atkTimer >= 1.35;
    if (fired) act._comboFlip = !act._comboFlip;
    const fl = act._comboFlip ? -1 : 1;
    if (wk === 'dagger') {
      if (h.torso) { h.torso.rotation.x = 0.24; h.torso.rotation.y = s * 0.48; }
      h.armR.rotation.x = -0.85 - Math.max(0, s) * 1.15; h.armR.rotation.z = 0.35 * Math.max(0, s);
      if (h.armL) { h.armL.rotation.x = -0.85 - Math.max(0, -s) * 1.15; h.armL.rotation.z = -0.35 * Math.max(0, -s); }
      if (fired && tw) emitVfx('arc', 0xe2e8f0, tw.x, tw.y + 0.1, tw.z, 0, 0, 0, 240, 0.55, 1.2, 0.5 * fl, rig._yaw, 0.7 * fl, 'burst', 0.25 * fl);
    } else if (wk === 'greatsword' || wk === 'axe') {
      if (h.torso) { h.torso.rotation.y = -c * 0.72; h.torso.rotation.x = punch * 0.28; }
      h.armR.rotation.x = -1.65 + punch * 1.45; h.armR.rotation.z = 0.48 * c;
      if (h.armL) { h.armL.rotation.x = -1.45 + punch * 1.25; h.armL.rotation.z = -0.32; }
      if (fired && tw) {
        emitVfx('arc', wk === 'axe' ? 0xf87171 : 0x93c5fd, (hx + tw.x) * 0.5, hy + 1.0, (hz + tw.z) * 0.5, (tw.x - hx) * 0.35, 0, (tw.z - hz) * 0.35, 300, 0.75, 1.65, Math.PI * 0.45, rig._yaw, 0, 'burst', 0.24);
        emitVfx('ring', wk === 'axe' ? 0xfb7185 : 0x60a5fa, tw.x, Math.max(0.08, tw.y - 0.75), tw.z, 0, 0.08, 0, 320, 0.35, 1.75, -Math.PI * 0.5, 0, 0, 'ringFlat');
      }
    } else if (wk === 'hammer') {
      if (h.torso) h.torso.rotation.x = -0.25 * c + punch * 0.38;
      h.armR.rotation.x = -2.15 + punch * 1.95; if (h.armL) h.armL.rotation.x = -1.95 + punch * 1.75;
      if (fired && tw) emitVfx('ring', 0xfbbf24, tw.x, Math.max(0.08, tw.y - 0.8), tw.z, 0, 0, 0, 360, 0.35, 2.0, -Math.PI * 0.5, 0, 0, 'ringFlat');
    } else if (wk === 'spear') {
      if (h.torso) { h.torso.rotation.y = -0.35 + punch * 0.55; h.torso.rotation.x = punch * 0.22; }
      h.armR.rotation.x = -1.25 - punch * 0.45; if (h.pelvis) h.pelvis.position.y += punch * 0.08;
      if (fired && tw) emitVfx('bolt', 0xe2e8f0, (hx + tw.x) * 0.5, hy + 1.05, (hz + tw.z) * 0.5, (tw.x - hx) * 0.45, 0, (tw.z - hz) * 0.45, 240, 1.25, 0.5, Math.PI * 0.5, 0, -rig._yaw);
    } else if (wk === 'bow') {
      const draw = Math.max(0, -c); if (h.torso) h.torso.rotation.y = 0.36;
      if (h.armL) { h.armL.rotation.x = -0.72; h.armL.rotation.z = 0.10; }
      h.armR.rotation.x = -0.82 + draw * 0.45 - punch * 0.20; h.armR.rotation.z = -0.28 - draw * 0.20;
      if (fired && tw) emitVfx('bolt', 0xfde68a, hx, hy + 1.12, hz, tw.x - hx, tw.y - (hy + 1.12), tw.z - hz, 300, 1.0, 0.9, Math.PI * 0.5, 0, -rig._yaw, 'arcProj');
    } else if (wk === 'crossbow') {
      const kick = Math.max(0, s); if (h.armL) h.armL.rotation.x = -1.22 - kick * 0.18;
      h.armR.rotation.x = -1.25 - kick * 0.38; if (h.torso) h.torso.rotation.x = -kick * 0.14;
      if (fired && tw) emitVfx('bolt', 0xf97316, hx, hy + 1.08, hz, tw.x - hx, tw.y - (hy + 1.08), tw.z - hz, 220, 1.15, 0.9, Math.PI * 0.5, 0, -rig._yaw);
    } else if (wk === 'thrown') {
      if (h.torso) h.torso.rotation.y = -c * 0.62; h.armR.rotation.x = -1.15 - punch * 0.65; h.armR.rotation.z = -0.55 * s;
      if (fired && tw) emitVfx('ring', 0x38bdf8, hx, hy + 1.08, hz, tw.x - hx, tw.y - (hy + 1.08), tw.z - hz, 290, 0.55, 0.55, Math.PI * 0.5, 0, 0, 'arcProj', 0.42);
    } else if (wk === 'wand') {
      if (h.torso) h.torso.rotation.y = s * 0.28; if (h.armL) h.armL.rotation.x = -0.95 + c * 0.18;
      h.armR.rotation.x = -1.05 - punch * 0.75; h.armR.rotation.z = c * 0.42;
      if (fired && tw) emitVfx('shard', 0xc084fc, hx, hy + 1.18, hz, tw.x - hx, tw.y - (hy + 1.18), tw.z - hz, 280, 1.15, 0.5, 0, 0, 0, 'arcProj', 0.28);
    } else if (wk === 'sunstone') {
      if (h.pelvis) h.pelvis.position.y += 0.10 + punch * 0.08; if (h.torso) h.torso.rotation.y = -c * 0.52;
      h.armR.rotation.x = -1.45 + punch * 1.10; h.armR.rotation.z = 0.35 * s; if (h.armL) h.armL.rotation.x = -1.15 - c * 0.35;
      if (fired && tw) emitVfx('arc', 0xfbbf24, hx, hy + 1.12, hz, tw.x - hx, tw.y - (hy + 1.12), tw.z - hz, 300, 0.65, 1.35, Math.PI * 0.45, rig._yaw, 0, 'arcProj', 0.26);
    } else if (wk === 'staff' || act._selfStyle === 'magic') {
      if (h.armL) { h.armL.rotation.x = -0.92; h.armL.rotation.z = 0.22; }
      h.armR.rotation.x = -0.75 - punch * 1.15; h.armR.rotation.z = 0.20 * s; if (h.torso) h.torso.rotation.x = -punch * 0.14;
      if (fired && tw) emitVfx('shard', 0x38bdf8, hx, hy + 1.35, hz, tw.x - hx, tw.y - (hy + 1.35), tw.z - hz, 320, 1.35, 0.55, 0, 0, 0, 'arcProj', 0.24);
    } else {
      if (h.torso) h.torso.rotation.y = fl * (-0.34 + punch * 0.68);
      h.armR.rotation.x = 0.32 - punch * 1.88; h.armR.rotation.z = fl * 0.52 * punch;
      if (h.armL) h.armL.rotation.x = -0.65 - (1 - punch) * 0.25;
      if (fired && tw) emitVfx('arc', 0xf8fafc, (hx + tw.x) * 0.5, hy + 1.02, (hz + tw.z) * 0.5, (tw.x - hx) * 0.3, 0, (tw.z - hz) * 0.3, 260, 0.6, 1.3, 0.35 * fl, rig._yaw, 0.45 * fl, 'burst', 0.22 * fl);
    }
  } else if (act._atkTimer > 0.02) {
    act._atkTimer *= 0.78; if (act._atkTimer < 0.03) act._atkTimer = 0;
  }
  const ptSeat = st?.stage?.playerTile;
  const rawSeat = ptSeat?.seatedAt || st?.stage?.seatedAt;
  if (ptSeat && rawSeat && !ptSeat.isMoving && !act._selfSwinging) {
    const isObjSeat = typeof rawSeat === 'object';
    const sType = isObjSeat ? rawSeat.seatType : (ptSeat.seatType || (String(rawSeat).includes('stool') ? 'stool' : 'chair'));
    const isStool = sType === 'stool';
    const yawSeat = isObjSeat && Number.isFinite(rawSeat.faceYaw) ? rawSeat.faceYaw : (Number.isFinite(ptSeat.facingYaw) ? ptSeat.facingYaw : 0);
    rig._yaw = yawSeat;
    if (h.root) h.root.rotation.y = yawSeat;
    if (h.pelvis) h.pelvis.position.y = isStool ? -0.06 : -0.16;
    if (h.torso) h.torso.rotation.x = isStool ? 0.05 : -0.04;
    if (h.legL) { h.legL.rotation.x = isStool ? -0.68 : -1.18; h.legL.position.z = isStool ? 0.12 : 0.18; }
    if (h.legR) { h.legR.rotation.x = isStool ? -0.68 : -1.18; h.legR.position.z = isStool ? 0.12 : 0.18; }
    if (h.armR) h.armR.rotation.set(-0.48, 0, -0.08);
    if (h.armL) h.armL.rotation.set(-0.48, 0, 0.08);
    if (h.paperDoll && h.root) h.paperDoll.rotation.y = -h.root.rotation.y;
  } else {
    if (h.legL && Math.abs(h.legL.position.z) > 0.001) h.legL.position.z = 0;
    if (h.legR && Math.abs(h.legR.position.z) > 0.001) h.legR.position.z = 0;
    if (!act._selfSwinging && h.pelvis && Math.abs(h.pelvis.position.y) > 0.001) h.pelvis.position.y = 0;
    if (!act._selfSwinging && h.torso && Math.abs(h.torso.rotation.x) > 0.001) h.torso.rotation.x = 0;
    if (!act._selfSwinging && h.armR) {
      if (Math.abs(h.armR.rotation.x) > 0.01) h.armR.rotation.x *= 0.80; else h.armR.rotation.x = 0;
      if (Math.abs(h.armR.rotation.z) > 0.01) h.armR.rotation.z *= 0.80; else h.armR.rotation.z = 0;
    }
    if (!act._selfSwinging && h.armL) {
      if (Math.abs(h.armL.rotation.x) > 0.01) h.armL.rotation.x *= 0.80; else h.armL.rotation.x = 0;
      if (Math.abs(h.armL.rotation.z) > 0.01) h.armL.rotation.z *= 0.80; else h.armL.rotation.z = 0;
    }
  }
}

  function initActors() {
    const api = window.RS25D;
    if (!api || !api.isReady()) return;
    if (!api._onRenderHooks.includes(animateActorsFrame)) api._onRenderHooks.push(animateActorsFrame);
    wrapActorsAndPets();
    act.ready = true;
  }

  window.RS25D_ACTORS = act;
  act.init = initActors;
  initActors();
})();
