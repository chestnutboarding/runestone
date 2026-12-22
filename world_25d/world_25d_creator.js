(function () {
  if (window.RS25D_CREATOR && window.RS25D_CREATOR._v1) return;

  const cr = {
    _v1: true,
    ready: false,
    pedestal: null,
    _origRenderFrame: null
  };

function ensurePedestal() {
  const api = window.RS25D, rig = window.RS25D_RIG;
  if (!api || !api.isReady() || !rig || cr.pedestal) return;
  const g = new THREE.Group();
  const mk = (col, o = {}) => rig.makeInkMat(Object.assign({ color: col, rough: 1.0, metal: 0.0 }, o));
  const add = (par, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, ow = 0.022) =>
    rig.addG(par, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz, ow);

  // Neutral-base 2048x1024 non-repeating hand-inked floor canvas so every biome tints cleanly
  const fC = document.createElement('canvas'); fC.width = 2048; fC.height = 1024;
  const fg = fC.getContext('2d');
  let fs = 49157;
  const frnd = () => { fs = (fs * 48271 + 17) % 2147483647; return fs / 2147483647; };
  if (fg) {
  const fBg = fg.createLinearGradient(0, 0, 0, 1024);
  fBg.addColorStop(0.0, '#d6d4d0'); fBg.addColorStop(0.5, '#c8c6c2'); fBg.addColorStop(1.0, '#b2b0ac');
  fg.fillStyle = fBg; fg.fillRect(0, 0, 2048, 1024);

  const cols = 13, rows = 9, tw = 2048 / cols, th = 1024 / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const shade = (frnd() - 0.5) * 28;
    fg.fillStyle = shade > 0 ? `rgba(255,255,255,${(shade / 240).toFixed(3)})` : `rgba(20,20,24,${(-shade / 190).toFixed(3)})`;
    fg.fillRect(c * tw, r * th, tw, th);
  }
  for (let i = 0; i < 65; i++) {
    const rx = frnd() * 2048, ry = frnd() * 1024, rad = 90 + frnd() * 260;
    const gr = fg.createRadialGradient(rx, ry, 8, rx, ry, rad);
    const wCols = ['rgba(40,38,42,0.22)', 'rgba(245,245,248,0.16)', 'rgba(85,84,88,0.20)', 'rgba(18,16,20,0.24)'];
    gr.addColorStop(0, wCols[i % wCols.length]); gr.addColorStop(1, 'rgba(0,0,0,0)');
    fg.fillStyle = gr; fg.fillRect(0, 0, 2048, 1024);
  }
  fg.lineCap = 'round'; fg.lineJoin = 'round';
  for (let k = 0; k < 58; k++) {
    let cx = 24 + frnd() * 2000, cy = 24 + frnd() * 976;
    const pts = [[cx, cy]], segs = 3 + Math.floor(frnd() * 5);
    for (let j = 0; j < segs; j++) { cx += (frnd() - 0.5) * 115; cy += (frnd() - 0.5) * 85; pts.push([cx, cy]); }
    fg.strokeStyle = 'rgba(250,250,250,0.22)'; fg.lineWidth = 2.6;
    fg.beginPath(); pts.forEach(([x, y], idx) => idx ? fg.lineTo(x + 1.5, y + 1.5) : fg.moveTo(x + 1.5, y + 1.5)); fg.stroke();
    fg.strokeStyle = '#08060a'; fg.lineWidth = 2.2 + frnd() * 2.2;
    fg.beginPath(); pts.forEach(([x, y], idx) => idx ? fg.lineTo(x, y) : fg.moveTo(x, y)); fg.stroke();
  }
  fg.strokeStyle = '#060508';
  for (let c = 0; c <= cols; c++) {
    const x = c * tw; fg.lineWidth = 4.5 + (c % 2) * 1.2; fg.beginPath(); fg.moveTo(x, 0);
    for (let y = 32; y <= 1024; y += 32) fg.lineTo(x + (frnd() - 0.5) * 3.2, y); fg.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const y = r * th; fg.lineWidth = 4.5 + (r % 2) * 1.2; fg.beginPath(); fg.moveTo(0, y);
    for (let x = 32; x <= 2048; x += 32) fg.lineTo(x, y + (frnd() - 0.5) * 3.2); fg.stroke();
  }
  for (let i = 0; i < 640; i++) {
    const dx = frnd() * 2048, dy = frnd() * 1024, dr = frnd() < 0.72 ? (1.2 + frnd() * 2.4) : (3.0 + frnd() * 4.6);
    fg.fillStyle = 'rgba(6,5,8,0.88)';
    fg.beginPath(); fg.ellipse(dx, dy, dr, dr * (0.62 + frnd() * 0.65), frnd() * Math.PI, 0, Math.PI * 2); fg.fill();
  }
  }
  const floorTex = fg ? new THREE.CanvasTexture(fC) : null; if (floorTex) { floorTex.encoding = THREE.sRGBEncoding; floorTex.anisotropy = 4; }

  // Hand-inked neutral foliage canvas so pine trees render rich green instead of brown stone
  const lC = document.createElement('canvas'); lC.width = lC.height = 256; const lg = lC.getContext('2d');
  if (lg) {
    lg.fillStyle = '#d4dcd2'; lg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      const lx = frnd() * 256, ly = frnd() * 256, len = 12 + frnd() * 24;
      lg.strokeStyle = i % 5 === 0 ? 'rgba(245,255,245,0.28)' : 'rgba(8,14,10,0.78)';
      lg.lineWidth = i % 4 === 0 ? 2.4 : 1.4;
      lg.beginPath(); lg.moveTo(lx, ly); lg.lineTo(lx + (frnd() - 0.5) * 14, ly + len); lg.stroke();
    }
  }
  const leafTex = lg ? new THREE.CanvasTexture(lC) : null; if (leafTex) leafTex.encoding = THREE.sRGBEncoding;

  const floorGeo = new THREE.PlaneGeometry(26, 18); floorGeo.rotateX(-Math.PI * 0.5);
  const slabMat = mk(0xc88860, Object.assign({ crease: 0.10, cel: 0.0 }, floorTex ? { map: floorTex } : {}));
  const floorMesh = new THREE.Mesh(floorGeo, slabMat); floorMesh.receiveShadow = true; g.add(floorMesh);

  const shC = document.createElement('canvas'); shC.width = shC.height = 128; const shG = shC.getContext('2d');
  if (shG) {
    const shGr = shG.createRadialGradient(64, 64, 10, 64, 64, 62);
    shGr.addColorStop(0, 'rgba(6,4,8,0.72)'); shGr.addColorStop(0.58, 'rgba(6,4,8,0.34)'); shGr.addColorStop(1, 'rgba(6,4,8,0)');
    shG.fillStyle = shGr; shG.fillRect(0, 0, 128, 128);
  }
  const shMat = new THREE.MeshBasicMaterial(shG ? { map: new THREE.CanvasTexture(shC), transparent: true, depthWrite: false } : { color: 0x060408, transparent: true, opacity: 0.42, depthWrite: false });
  const addShadow = (par, x, z, r) => { const s = new THREE.Mesh(new THREE.CircleGeometry(r, 18), shMat); s.rotation.x = -Math.PI * 0.5; s.position.set(x, 0.015, z); par.add(s); };
  addShadow(g, 0, 0.08, 0.98);

  const stTex = Array.isArray(api.stoneTexList) ? api.stoneTexList : [];
  const mStone = mk(0xb8aea0, { map: stTex[1] || null, bumpMap: stTex[1] || null, bumpScale: 0.032, crease: 0.52 });
  const mScrap = mk(0x9a8f82, { map: stTex[2] || null, bumpMap: stTex[2] || null, bumpScale: 0.032, crease: 0.55 });
  const mRust  = mk(0xb8865c, { map: stTex[3] || null, bumpMap: stTex[3] || null, bumpScale: 0.032, crease: 0.52 });
  const mFlame = new THREE.MeshBasicMaterial({ color: 0xfff028 });
  const mRune  = new THREE.MeshBasicMaterial({ color: 0xfff028 });
  const mLeaf  = mk(0x3e8042, Object.assign({ crease: 0.48 }, leafTex ? { map: leafTex } : {}));
  const mWood  = mk(0x7c5434, stTex[3] ? { map: stTex[3] } : {});

  const gRuins = new THREE.Group(), gForest = new THREE.Group(), gCrystals = new THREE.Group();
  [[-4.2, -2.0, 2.2], [4.2, -2.0, 2.0], [-6.8, -0.4, 1.45], [6.8, -0.4, 1.50]].forEach(([px, pz, h]) => {
    addShadow(gRuins, px, pz + 0.12, 1.18);
    add(gRuins, new THREE.BoxGeometry(1.22, 0.28, 1.22), mScrap, px, 0.14, pz, 0, 0, 0, 1, 1, 1, 0.024);
    add(gRuins, new THREE.BoxGeometry(0.86, h, 0.86), mStone, px, 0.28 + h * 0.5, pz, 0, 0, 0, 1, 1, 1, 0.024);
  });
  addShadow(gRuins, -6.0, -3.0, 1.65);
  add(gRuins, new THREE.BoxGeometry(1.55, 1.25, 1.30), mScrap, -6.2, 0.62, -3.2, 0.06, 0.24, -0.05, 1, 1, 1, 0.024);
  [-0.55, -0.18, 0.18, 0.55].forEach(ox => add(gRuins, new THREE.BoxGeometry(0.14, 1.18, 0.12), mRust, -6.2 + ox, 0.60, -2.54, 0.06, 0.24, 0, 1, 1, 1, 0.014));
  add(gRuins, new THREE.BoxGeometry(0.75, 0.86, 0.14), mRust, -5.2, 0.42, -2.45, -0.22, -0.44, 0.14, 1, 1, 1, 0.020);
  add(gRuins, new THREE.DodecahedronGeometry(0.28, 0), mScrap, -3.4, 0.14, -2.55, 0.3, 0.7, 0.2, 1.3, 0.55, 1.0, 0.018);
  addShadow(gRuins, 6.2, -3.0, 1.65);
  add(gRuins, new THREE.CylinderGeometry(0.56, 0.58, 1.35, 10), mScrap, 6.3, 0.68, -3.1, 0.08, 0.2, 0.10, 1, 1, 1, 0.024);
  add(gRuins, new THREE.BoxGeometry(1.05, 1.15, 0.22), mRust, 5.1, 0.55, -3.05, -0.16, 0.28, -0.08, 1, 1, 1, 0.022);
  add(gRuins, new THREE.TorusGeometry(0.52, 0.045, 5, 14, Math.PI * 1.4), mScrap, 5.3, 0.06, -2.15, Math.PI * 0.5, 0, 0.4, 1.3, 0.8, 1, 0.012);
  addShadow(gRuins, -6.4, 2.5, 1.55);
  add(gRuins, new THREE.BoxGeometry(1.30, 0.92, 1.10), mScrap, -6.7, 0.46, 2.45, 0.10, 0.42, -0.08, 1, 1, 1, 0.024);
  add(gRuins, new THREE.BoxGeometry(0.95, 0.72, 0.16), mRust, -5.5, 0.32, 2.85, -0.35, 0.65, 0.18, 1, 1, 1, 0.020);
  add(gRuins, new THREE.TorusGeometry(0.68, 0.045, 5, 14, Math.PI * 1.3), mScrap, 5.8, 0.06, 2.35, Math.PI * 0.5, 0, -0.6, 1.4, 0.75, 1, 0.012);

  [[-3.8, -2.1, 1.05], [3.9, -2.0, 1.15], [-6.2, -1.2, 0.92], [6.1, -1.0, 1.0]].forEach(([tx, tz, sc]) => {
    addShadow(gForest, tx, tz, 1.15 * sc);
    add(gForest, new THREE.CylinderGeometry(0.20 * sc, 0.30 * sc, 1.1 * sc, 7), mWood, tx, 0.55 * sc, tz, 0, 0, 0, 1, 1, 1, 0.018);
    add(gForest, new THREE.ConeGeometry(0.95 * sc, 1.4 * sc, 7), mLeaf, tx, 1.45 * sc, tz, 0, 0.3, 0, 1, 1, 1, 0.024);
    add(gForest, new THREE.ConeGeometry(0.68 * sc, 1.1 * sc, 7), mLeaf, tx, 2.15 * sc, tz, 0, 0.9, 0, 1, 1, 1, 0.022);
  });
  [[-3.4, -1.35, 1.0], [3.5, -1.35, 0.96], [-5.4, -0.95, 0.86], [5.4, -0.95, 0.92]].forEach(([cx, cz, sc]) => {
    add(gCrystals, new THREE.OctahedronGeometry(0.46 * sc, 0), mRune, cx, 0.98 * sc, cz, 0.06, 0.55, cx < 0 ? 0.10 : -0.10, 0.55, 1.55, 0.22, 0.022);
  });

  const brazier = new THREE.Group(); brazier.position.set(2.55, 0, -1.15);
  addShadow(brazier, 0, 0.06, 0.78);
  add(brazier, new THREE.CylinderGeometry(0.40, 0.52, 0.58, 9), mScrap, 0, 0.29, 0, 0, 0, 0, 1, 1, 1, 0.020);
  const bFlm = add(brazier, new THREE.ConeGeometry(0.22, 0.62, 7), mFlame, 0, 0.76, 0, 0, 0, 0, 1, 1, 1, 0.018);
  const bLight = new THREE.PointLight(0xffd24c, 2.1, 11, 2.0); bLight.position.set(2.55, 1.35, -1.15);

  const obelisk = new THREE.Group(); obelisk.position.set(-2.65, 0, -1.15);
  addShadow(obelisk, 0, 0.06, 0.82);
  add(obelisk, new THREE.CylinderGeometry(0.48, 0.60, 0.24, 6), mScrap, 0, 0.12, 0, 0, 0, 0, 1, 1, 1, 0.020);
  const obCrys = add(obelisk, new THREE.CylinderGeometry(0.18, 0.36, 1.24, 6), mk(0xebd08c, { map: stTex[0] || null, crease: 0.52 }), 0, 0.84, 0, 0, 0, 0, 1, 1, 1, 0.022);
  const rLight = new THREE.PointLight(0xfff028, 1.8, 10, 2.0); rLight.position.set(-2.65, 1.25, -1.15);

  if (typeof window.batchRS25DStaticGroup === 'function') { window.batchRS25DStaticGroup(gRuins); window.batchRS25DStaticGroup(gForest); window.batchRS25DStaticGroup(gCrystals); }
  g.add(gRuins, gForest, gCrystals, brazier, bLight, obelisk, rLight);
  g.userData = { slabMat, slabMats: [slabMat], mStone, mLeaf, mRune, mFlame, bFlm, obCrys, bLight, rLight, gRuins, gForest, gCrystals, lastTheme: '' };
  g.visible = false;
  api.worldRoot.add(g);
  cr.pedestal = g;
}

function renderCreatorPedestal(st) {
  const api = window.RS25D, rig = window.RS25D_RIG, mp = window.RS25D_MAP;
  if (!api || !api.isReady() || api._contextLost || !rig) return;
  ensurePedestal();
  if (!window._ccCustomStagePx && typeof window !== "undefined") window._ccCustomStagePx = Math.max(220, Math.round(window.innerHeight * 0.44));

  const cnv = document.getElementById('stageCanvas'), wrap = document.getElementById('stageCanvasWrap');
  const W = Math.max(1, Math.round((wrap && wrap.clientWidth) || (cnv && cnv.width) || 800));
  const H = Math.max(1, Math.round((wrap && wrap.clientHeight) || (cnv && cnv.height) || 450));
  const dpr = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
  if (api.renderer.getPixelRatio() !== dpr || W !== api._lastW || H !== api._lastH) {
    api.renderer.setPixelRatio(dpr);
    api.renderer.setSize(W, H, false);
    api._lastW = W; api._lastH = H;
  }
  if (api.renderer?.domElement) { api.renderer.domElement.style.zIndex = '5'; api.renderer.domElement.style.width = '100%'; api.renderer.domElement.style.height = '100%'; }
  if (mp && mp.group) mp.group.visible = false;
  if (api.entityRoot) api.entityRoot.visible = false;
  if (cr.pedestal) { cr.pedestal.visible = true; if (!cr._floorWide) { cr._floorWide = true; const fm = cr.pedestal.children[0]; if (fm && fm.isMesh) fm.scale.set(2.8, 1, 2.4); } }

  const pxPerUnit = Math.max(64, Math.min(132, H * 0.44));
  if (api.camera.isPerspectiveCamera) {
    api.camera.fov = 30; api.camera.aspect = W / H; api.camera.updateProjectionMatrix();
  } else {
    api.camera.left = -(W * 0.50) / pxPerUnit; api.camera.right = (W * 0.50) / pxPerUnit;
    api.camera.top = (H * 0.58) / pxPerUnit; api.camera.bottom = -(H * 0.42) / pxPerUnit;
    api.camera.updateProjectionMatrix();
  }

  const id = st?.identity || {}, race = id.race || 'nord';
  if (race !== cr._lastRace) {
    cr._lastRace = race;
    cr.previewStyle = '';
    id.hairStyle = ['redcap','saurian','drakekin','kynari','gremlin','cherufe'].includes(race) ? 8 : 0;
    id.hornStyle = -1;
    cr.manualYaw = 0;
    try { injectCreatorStyleControls(); } catch (e) {}
  }
  if (race === 'redcap' && id.hairStyle !== 8) id.hairStyle = 8;

  api.curLook = id.artLook || api.curLook || 'ink';
  api.stopMotion = id.stopMotion !== false;
  if (api.curLook === 'ink' && api.scene.environment) { api._savedEnv = api.scene.environment; api.scene.environment = null; }
  else if (api.curLook !== 'ink' && !api.scene.environment && api._savedEnv) { api.scene.environment = api._savedEnv; }

  const LORE_THEMES = {
    frost:    { bg: 0x101622, slab: 0x6c8098, stone: 0x7a899c, rune: 0x7de4ff, flame: 0xffa838, key: 0xd8e4f5, rim: 0x5c84b8, mode: 'ruins_crys' },
    forest:   { bg: 0x0d1510, slab: 0x587250, stone: 0x6a7a64, leaf: 0x2f6838, rune: 0x8ef576, flame: 0xffb838, key: 0xe2dcc4, rim: 0x4c8258, mode: 'forest' },
    volcanic: { bg: 0x160d0b, slab: 0x8f5d44, stone: 0x867468, rune: 0xffd048, flame: 0xff7b28, key: 0xf0cfa8, rim: 0xa65c42, mode: 'ruins_crys' },
    bog:      { bg: 0x0d120f, slab: 0x56644f, stone: 0x6c7262, rune: 0x9ef562, flame: 0xd8f038, key: 0xd6d4bc, rim: 0x587062, mode: 'ruins' },
    arcane:   { bg: 0x120d1a, slab: 0x6c5e82, stone: 0x7c728e, rune: 0xc084fc, flame: 0xe8a8ff, key: 0xe0d4ee, rim: 0x8a6cb8, mode: 'ruins_crys' }
  };
  const themeKey = ['nord','snowelf','tarnished','dwarven'].includes(race) ? 'frost'
    : ['woodelf','dryad','satyr','pix','puck','firbolg','leprechaun'].includes(race) ? 'forest'
    : ['drakekin','cherufe','omenborn','darkelf','orc'].includes(race) ? 'volcanic'
    : ['redcap','boggart','gremlin','saurian'].includes(race) ? 'bog' : 'arcane';
  const ud = cr.pedestal && cr.pedestal.userData;
  if (ud && ud.lastTheme !== themeKey) {
    ud.lastTheme = themeKey;
    const lt = LORE_THEMES[themeKey];
    if (api.scene.background?.setHex) api.scene.background.setHex(lt.bg);
    if (api.scene.fog) { api.scene.fog.color.setHex(lt.bg); api.scene.fog.density = 0.032; }
    ud.slabMat.color.setHex(lt.slab);
    ud.mStone.color.setHex(lt.stone);
    if (ud.mLeaf && lt.leaf) ud.mLeaf.color.setHex(lt.leaf);
    ud.mRune.color.setHex(lt.rune); ud.rLight.color.setHex(lt.rune); ud.rLight.intensity = 2.6;
    ud.mFlame.color.setHex(lt.flame); ud.bLight.color.setHex(lt.flame); ud.bLight.intensity = 3.0;
    if (api._hemiLight) { api._hemiLight.color.setHex(0x8ea4c4); api._hemiLight.groundColor.setHex(0x281e18); api._hemiLight.intensity = 0.62; }
    if (api._keyLight) { api._keyLight.color.setHex(lt.key); api._keyLight.intensity = 0.92; }
    if (api._rimLight) { api._rimLight.color.setHex(lt.rim); api._rimLight.intensity = 0.68; }
    ud.gForest.visible = lt.mode === 'forest'; ud.gRuins.visible = lt.mode !== 'forest'; ud.gCrystals.visible = lt.mode === 'ruins_crys';
  }

  const petId = id.starterPet || '';
  if (ud && ud.lastPetId !== petId) {
    ud.lastPetId = petId;
    if (ud.petMesh) {
      ud.petMesh.traverse((nd) => {
        try { if (nd.geometry && !nd.geometry.userData?._rsShared && nd.geometry.dispose) nd.geometry.dispose(); } catch (e) {}
        const mats = Array.isArray(nd.material) ? nd.material : (nd.material ? [nd.material] : []);
        mats.forEach((m) => { try { if (m && !m._rsShared && m !== api.outlineMat && m.dispose) m.dispose(); } catch (e) {} });
      });
      cr.pedestal.remove(ud.petMesh); ud.petMesh = null;
    }
    if (petId) {
      const pCols = { fire_imp: 0xe85d24, frost_imp: 0x38bdf8, moss_imp: 0x4ade80 };
      const pg = new THREE.Group(), mBody = rig.makeInkMat({ color: pCols[petId] || 0xf97316, rough: 1.0, metal: 0.0, grain: 0, hatch: 0.0, crease: 0.48 }), mHorn = rig.makeInkMat({ color: 0x262028, rough: 1.0, metal: 0.0, grain: 0, hatch: 0.0, crease: 0.62 }), mEye = new THREE.MeshBasicMaterial({ color: 0xfff028 });
      rig.addG(pg, new THREE.SphereGeometry(0.32, 10, 8), mBody, 0, 0.36, 0, 0, 0, 0, 1.04, 0.92, 1.02, 0.016);
      [-0.16, 0.16].forEach(sx => {
        rig.addG(pg, new THREE.ConeGeometry(0.08, 0.28, 6), mHorn, sx, 0.68, 0.02, 0.12, 0, -sx * 1.9, 1, 1, 1, 0.012);
        rig.addG(pg, new THREE.ConeGeometry(0.07, 0.22, 5), mBody, sx * 2.1, 0.44, -0.02, 0, 0, -sx * 3.8, 0.65, 1, 0.5, 0.010);
        rig.addG(pg, new THREE.SphereGeometry(0.055, 7, 6), mEye, sx * 0.65, 0.40, 0.30, 0, 0, 0, 1, 1.1, 0.5, 0.008);
      });
      rig.addG(pg, new THREE.ConeGeometry(0.06, 0.32, 5), mBody, 0, 0.28, -0.34, -1.15, 0, 0, 1, 1, 1, 0.010);
      pg.position.set(1.22, 0, 0.42); pg.rotation.y = -0.32; cr.pedestal.add(pg); ud.petMesh = pg;
    }
  }

  const gender = id.gender || 'male', voc = id.starterVocation || '';
  const rCat = typeof RACES !== 'undefined' ? RACES.find(x => x.id === race) : null;
  const raceStyle = rCat ? (rCat.prefStyle || (Array.isArray(rCat.prefStyles) && rCat.prefStyles[0]) || 'melee') : 'melee';
  const style = cr.previewStyle || (voc ? (['strider', 'ranger', 'huntsman', 'ordnance', 'seeker'].includes(voc) ? 'ranged' : (['mage', 'acolyte', 'witch_king'].includes(voc) ? 'magic' : 'melee')) : raceStyle);
  const tier = typeof cr.previewTier === 'number' ? cr.previewTier : 0;
  const activeBp = window.RS25D_HAIR_STUDIO?.getActiveBlueprint?.() || null;
  const bpKey = activeBp ? (String(activeBp.name || 'custom') + '_' + JSON.stringify(activeBp).length) : '';
  const hKey = [id.hairStyle ?? '', id.hornStyle ?? '', id.eyeStyle || 'B3', id.eyeColor || 'race', id.hairColor || 'race', api.curLook, tier, bpKey].join(':');
  const sig = 'CREATOR|' + race + '|' + gender + '|' + style + '|' + hKey;
  if (sig !== rig._lastSig || !rig.hero) {
    rig._lastSig = sig;
    rig.buildHeroRig(race, gender, style, tier, tier === 0 ? 'none:none' : undefined);
    const h0 = rig.hero, hc = window.RS25D_HERO;
    if (h0 && h0.pelvis && hc && !h0.auraRing) {
      if (!rig._auraRingGeo) { rig._auraRingGeo = new THREE.RingGeometry(0.38, 0.50, 24); rig._auraRingGeo.userData._rsShared = true; }
      const tCol = hc.getTierColors(Math.max(1, tier));
      h0.auraRing = new THREE.Mesh(rig._auraRingGeo, new THREE.MeshBasicMaterial({ color: tCol.aura, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }));
      h0.auraRing.rotation.x = -Math.PI * 0.5; h0.auraRing.position.y = 0.03; h0.auraRing.visible = !!id.showAura;
      h0.pelvis.add(h0.auraRing);
    }
  }

  if (!Number.isFinite(cr.manualYaw)) cr.manualYaw = 0;
  if (typeof keysDown !== 'undefined') {
    const inTextField = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
    if (!inTextField && keysDown['ArrowLeft']) cr.manualYaw -= 0.055;
    if (!inTextField && keysDown['ArrowRight']) cr.manualYaw += 0.055;
  }

  const now = performance.now(), qNow = api.stopMotion ? Math.floor(now / 83.3) * 83.3 : now;
  const br = Math.sin(qNow * 0.0036);
  api.heroGroup.position.set(0, 0, 0);
  if (rig.hero) {
    const h = rig.hero;
    if (h.root) h.root.rotation.y = cr.manualYaw;
    if (h.pelvis) h.pelvis.position.y = br * 0.016;
    if (h.wepKind === 'bow') {
      if (h.torso) h.torso.rotation.set(0, 0.24, 0);
      if (h.armL) h.armL.rotation.set(-1.05 + br * 0.03, 0, 0.14);
      if (h.armR) h.armR.rotation.set(-0.62 - br * 0.03, 0, -0.18);
    } else if (h.wepKind === 'staff') {
      if (h.torso) h.torso.rotation.set(0, 0, 0);
      if (h.armR) h.armR.rotation.set(-0.34 + br * 0.03, 0, 0.08);
      if (h.armL) h.armL.rotation.set(-0.48 - br * 0.03, 0, -0.06);
    } else {
      if (h.torso) h.torso.rotation.set(0, 0, 0);
      if (h.armR) h.armR.rotation.set(-0.24 + br * 0.04, 0, 0.06);
      if (h.armL) h.armL.rotation.set(-0.22 - br * 0.04, 0, -0.06);
    }
    if (h.auraRing) { h.auraRing.visible = !!id.showAura; h.auraRing.rotation.z += 0.02; }
    if (h.auraLight) h.auraLight.intensity = id.showAura ? 1.9 : 0;
  }
  if (ud && ud.petMesh) ud.petMesh.position.y = Math.abs(Math.sin(qNow * 0.0055)) * 0.14;
  if (ud && ud.bFlm) { const flk = 1 + Math.sin(now * 0.017) * 0.12; ud.bFlm.scale.set(1, flk, 1); ud.bLight.intensity = 2.8 + Math.sin(now * 0.021) * 0.35; ud.obCrys.position.y = 0.84 + Math.sin(now * 0.0025) * 0.04; }

  if (api._keyLight) {
    api._keyLight.position.set(6, 11, 9);
    if (api._keyLight.target) api._keyLight.target.position.set(0, 0.8, 0);
  }
  api.camera.position.set(0, 3.15, 7.6);
  api.camera.lookAt(0, 0.84, 0);
  api.renderer.render(api.scene, api.camera);

  if (wrap) {
    let badge = document.getElementById('rs25dCreatorBadge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'rs25dCreatorBadge';
      badge.setAttribute('data-no-emblem', '1');
      badge.style.cssText = 'position:absolute;top:6px;left:50%;transform:translateX(-50%);z-index:6;pointer-events:none;font:bold 11px "JetBrains Mono",monospace;color:#fde047;background:#120e0a;border:2px solid #060408;box-shadow:3px 3px 0 #060408;padding:2px 10px;border-radius:2px;';
      wrap.appendChild(badge);
    }
    const rSpec = window.RS25D_HERO?.getRaceSpec?.(race);
    const nextTxt = ((rSpec && rSpec.name) ? rSpec.name : race).toUpperCase() + ' (' + gender.toUpperCase() + ') • ' + (style === 'ranged' ? 'ARCHERY' : style.toUpperCase()) + ' ' + (tier === 0 ? 'BASE' : 'T' + tier) + ' • ◀/▶ SPIN';
    if (badge.textContent !== nextTxt) badge.textContent = nextTxt;
    badge.style.display = 'block';
  }
}

function injectCreatorStyleControls() {
  if (typeof state === 'undefined' || state.charCreated || (state.charCreationStep || 1) !== 1) return;
  const host = document.getElementById('charCreationAccordionBody') || document.getElementById('charCreationBody') || document.getElementById('charCreationModal');
  if (!host) return;
  const modalEl = document.getElementById('charCreationModal'), rgEl = document.getElementById('ccRaceScrollGrid');
  const savedM = modalEl ? modalEl.scrollTop : 0, savedR = rgEl ? rgEl.scrollTop : (window._ccSavedRaceScroll || 0);
  const parseAnyColorToHex = (raw) => {
    let s = String(raw || '').trim(); if (!s) return null;
    if (/^[0-9a-fA-F]{3,8}$/.test(s)) s = '#' + s; else if (/^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(s)) s = 'rgb(' + s + ')';
    let cv = injectCreatorStyleControls._c;
    if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = 1; injectCreatorStyleControls._c = cv; }
    const cx = cv.getContext('2d'); if (!cx) return null;
    cx.fillStyle = '#010203'; cx.fillStyle = s; const p1 = cx.fillStyle; cx.fillStyle = '#fefdfc'; cx.fillStyle = s; if (p1 !== cx.fillStyle) return null;
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data;
    return '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  window.openRs25dColorPopup = function (field) {
    if (typeof state === 'undefined' || !state.identity) return;
    const prev = document.getElementById('rs25dColorPopup'); if (prev) prev.remove();
    const isHair = field === 'hairColor', rSpec = window.RS25D_HERO?.getRaceSpec?.(state.identity.race || 'nord');
    const defHex = isHair ? (rSpec?.hairMid || '#d4ae62') : (rSpec?.eyeMid || '#38bdf8'), curVal = String(state.identity[field] || 'race');
    const startHex = curVal === 'race' ? defHex : (parseAnyColorToHex(curVal) || defHex);
    const ov = document.createElement('div'); ov.id = 'rs25dColorPopup'; ov.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 mono';
    ov.innerHTML = `<div class="w-full max-w-xs rounded-sm border-2 border-[#060408] bg-[#17130e] p-3 shadow-[4px_4px_0_#060408] space-y-2.5 text-[11px] text-[#f1ebe0]"><div class="flex items-center justify-between border-b border-[#2e281f] pb-1"><span class="font-bold uppercase text-[#e5b94c]">${isHair ? 'Hair Color' : 'Eye Color'}</span><button type="button" id="rs25dColClose" class="px-2 py-0.5 rounded border border-[#3d352a] text-[#b8ab99]">✕</button></div><div class="flex items-center gap-2.5"><input id="rs25dColPicker" type="color" value="${startHex}" class="w-14 h-11 rounded cursor-pointer border border-[#5b5040] bg-transparent shrink-0" /><div class="flex-1 space-y-1"><label class="block text-[9.5px] text-[#b8ab99]">HEX, RGB, HSL, OKLCH, or name:</label><input id="rs25dColInput" type="text" value="${curVal === 'race' ? startHex : curVal}" placeholder="#ff3366, rgb(255,51,102), crimson" class="w-full px-2 py-1 rounded border border-[#3d352a] bg-[#0f0c09] text-[#f1ebe0] text-[11px] outline-none focus:border-[#e5b94c]" /></div></div><div id="rs25dColStatus" class="text-[10px] text-[#e5b94c]">Active: ${startHex.toUpperCase()}</div><div class="flex items-center justify-between gap-2"><button type="button" id="rs25dColReset" class="px-2.5 py-1 rounded border border-[#3d352a] bg-[#1f1a14] text-[#d6cbba]">Race Default</button><button type="button" id="rs25dColDone" class="px-3 py-1 rounded border border-[#e5b94c] bg-[#2e2414] text-[#f7e7c4] font-bold">Done</button></div></div>`;
    document.body.appendChild(ov);
    const picker = document.getElementById('rs25dColPicker'), inp = document.getElementById('rs25dColInput'), status = document.getElementById('rs25dColStatus');
    const applyHex = (hex) => { state.identity[field] = hex; if (window.RS25D_RIG) window.RS25D_RIG._lastSig = ''; status.className = 'text-[10px] text-[#e5b94c]'; status.textContent = 'Active: ' + hex.toUpperCase(); injectCreatorStyleControls(); };
    picker.addEventListener('input', () => { inp.value = picker.value; applyHex(picker.value); });
    inp.addEventListener('input', () => { const hex = parseAnyColorToHex(inp.value); if (hex) { picker.value = hex; applyHex(hex); } else { status.className = 'text-[10px] text-[#e07a5f]'; status.textContent = 'Invalid color format'; } });
    document.getElementById('rs25dColReset').onclick = () => { state.identity[field] = 'race'; if (window.RS25D_RIG) window.RS25D_RIG._lastSig = ''; ov.remove(); injectCreatorStyleControls(); };
    const close = () => ov.remove(); document.getElementById('rs25dColClose').onclick = close; document.getElementById('rs25dColDone').onclick = close; ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  };
  window.setRs25dCreatorStyle = function (field, val) {
    if (typeof state === 'undefined' || !state.identity) return;
    if (field === 'previewStyle') cr.previewStyle = String(val);
    else if (field === 'previewTier') cr.previewTier = Number(val);
    else if (field === 'showAura') state.identity.showAura = !state.identity.showAura;
    else if (field === 'stopMotion') state.identity.stopMotion = state.identity.stopMotion === false;
    else if (field === 'artLook') state.identity.artLook = (state.identity.artLook || 'ink') === 'ink' ? 'pbr' : 'ink';
    else if (field === 'clearCustomHair') { window.RS25D_HAIR_STUDIO?.clearCustomBlueprint?.(); }
    else if (field === 'eyeCat') {
      const lists = {
        B: ['B1','B2','B3','B4','B5','B6','B8'],
        W: ['W1','W2','W3','W4','W5','W6','W7','W8','W9'],
        C: ['C1','C2','C3','C4','C5','C6','C7','C8','C9','C10','C11','C12','C13','C14','C15','C16','F1','F2','F3','F4','U1','U2','U3']
      };
      const cat = lists[val] ? String(val) : 'B';
      const cur = String(state.identity.eyeStyle || 'B3');
      if (!lists[cat].includes(cur)) state.identity.eyeStyle = lists[cat][0];
    } else if (field === 'eyeStep') {
      const lists = {
        B: ['B1','B2','B3','B4','B5','B6','B8'],
        W: ['W1','W2','W3','W4','W5','W6','W7','W8','W9'],
        C: ['C1','C2','C3','C4','C5','C6','C7','C8','C9','C10','C11','C12','C13','C14','C15','C16','F1','F2','F3','F4','U1','U2','U3']
      };
      const cur = String(state.identity.eyeStyle || 'B3');
      const cat = lists.B.includes(cur) ? 'B' : (lists.W.includes(cur) ? 'W' : 'C');
      const arr = lists[cat];
      const idx = Math.max(0, arr.indexOf(cur));
      state.identity.eyeStyle = arr[(idx + Number(val) + arr.length) % arr.length];
    } else if (field === 'eyeStyle' || field === 'eyeColor' || field === 'hairColor') state.identity[field] = String(val);
    else {
      if (field === 'hairStyle') window.RS25D_HAIR_STUDIO?.clearCustomBlueprint?.();
      const numVal = Number(val);
      state.identity[field] = Number.isFinite(numVal) ? numVal : String(val);
    }
    if (window.RS25D_RIG) window.RS25D_RIG._lastSig = '';
    injectCreatorStyleControls();
    if (typeof renderCharCreationModal === 'function') renderCharCreationModal();
  };
  const id = state.identity || {}, race = id.race || 'nord', curHair = Number(id.hairStyle || 0), curHorn = Number(id.hornStyle ?? -1);
  const curEye = String(id.eyeStyle || 'B3'), curECol = String(id.eyeColor || 'race'), curHCol = String(id.hairColor || 'race');
  const rCatBtn = typeof RACES !== 'undefined' ? RACES.find(x => x.id === race) : null;
  const defRaceSt = rCatBtn ? (rCatBtn.prefStyle || (Array.isArray(rCatBtn.prefStyles) && rCatBtn.prefStyles[0]) || 'melee') : 'melee';
  const vocBtn = id.starterVocation || '';
  const curStyle = cr.previewStyle || (vocBtn ? (['strider', 'ranger', 'huntsman', 'ordnance', 'seeker'].includes(vocBtn) ? 'ranged' : (['mage', 'acolyte', 'witch_king'].includes(vocBtn) ? 'magic' : 'melee')) : defRaceSt);
  const curLook = id.artLook || 'ink', curSM = id.stopMotion !== false, curAura = !!id.showAura, curTier = typeof cr.previewTier === 'number' ? cr.previewTier : 0;
  const mkBtn = (field, val, lbl, active) => `<button type="button" onclick="setRs25dCreatorStyle('${field}', ${typeof val === 'string' ? `'${val}'` : val})" class="px-1.5 py-0.5 rounded-sm border-2 border-[#060408] text-[9.5px] mono transition ${active ? 'bg-[#2e2414] shadow-[inset_0_0_0_1px_#e5b94c,2px_2px_0_#060408] text-[#f7e7c4] font-bold' : 'bg-[#17130e] shadow-[inset_0_0_0_1px_#3d352a,2px_2px_0_#060408] text-[#d6cbba] hover:shadow-[inset_0_0_0_1px_#786a56,2px_2px_0_#060408]'}">${lbl}</button>`;
  const mkWheel = (field, curVal, title) => {
    const isCustom = curVal && curVal !== 'race', dot = isCustom ? `<span style="background:${curVal}" class="inline-block w-2.5 h-2.5 rounded-full border border-black/80"></span>` : '';
    return `<button type="button" onclick="openRs25dColorPopup('${field}')" title="${title}" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] mono ${isCustom ? 'bg-[#2e2414] border-[#e5b94c] text-[#f7e7c4] font-bold' : 'bg-[#17130e] border-[#3d352a] text-[#d6cbba] hover:border-[#786a56]'}"><span style="background:conic-gradient(#f43f5e,#facc15,#4ade80,#38bdf8,#a855f7,#f43f5e)" class="inline-block w-3 h-3 rounded-full border border-black/80 shrink-0"></span>${dot}</button>${isCustom ? mkBtn(field, 'race', '↺', false) : ''}`;
  };
  const HORN_RACES = { drakekin: 'Horns', omenborn: 'Horns', satyr: 'Horns', cherufe: 'Horns', dryad: 'Antlers', firbolg: 'Antlers', saurian: 'Crest' }, traitCat = HORN_RACES[race] || '';
  const traitOpts = traitCat === 'Horns' ? [[-1,'Auto'],[1,'Curved'],[2,'Oni'],[5,'Swept'],[6,'Crown']] : traitCat === 'Antlers' ? [[-1,'Auto'],[3,'Stag'],[7,'Sprout'],[8,'Thorn'],[9,'Elder']] : traitCat === 'Crest' ? [[-1,'Auto'],[4,'Fin'],[10,'Ridge'],[11,'Spines'],[12,'Frill']] : [];
  const hairOpts = [[8, 'None'], [1, 'Sculpt'], [2, 'Topknot'], [4, 'Bob'], [3, 'Pony'], [5, 'Twin']];
  const eyeLists = {
    B: ['B1','B2','B3','B4','B5','B6','B8'],
    W: ['W1','W2','W3','W4','W5','W6','W7','W8','W9'],
    C: ['C1','C2','C3','C4','C5','C6','C7','C8','C9','C10','C11','C12','C13','C14','C15','C16','F1','F2','F3','F4','U1','U2','U3']
  };
  const curEyeCat = eyeLists.B.includes(curEye) ? 'B' : (eyeLists.W.includes(curEye) ? 'W' : 'C');
  const activeCustomBp = window.RS25D_HAIR_STUDIO?.getActiveBlueprint?.() || null;
  const customBpBadge = activeCustomBp ? mkBtn('clearCustomHair', 1, '✕ ' + String(activeCustomBp.name || 'Custom').slice(0, 12), true) : '';
  if (modalEl && typeof state !== 'undefined' && !state.charCreated) {
    modalEl.style.zIndex = '60';
    modalEl.style.backgroundColor = '#14110c';
  }
  const traitRow = traitCat ? `<div class="flex flex-wrap items-center gap-1 min-w-0"><span class="w-11 shrink-0 text-[#b8ab99] font-bold uppercase">${traitCat}</span>${traitOpts.map(([v, n]) => mkBtn('hornStyle', v, n, curHorn === v)).join('')}</div>` : '';
  const hairRow = race === 'redcap' ? '' : `<div class="flex flex-wrap items-center gap-1 min-w-0 pb-0.5"><span class="w-11 shrink-0 text-[#b8ab99] font-bold uppercase">Hair</span>${mkWheel('hairColor', curHCol, 'Hair Color')}${customBpBadge}${hairOpts.map(([idVal, n]) => mkBtn('hairStyle', idVal, n, !activeCustomBp && curHair === idVal)).join('')}</div>`;
  const eyeRow = `<div class="flex flex-wrap items-center gap-1 min-w-0"><span class="w-11 shrink-0 text-[#b8ab99] font-bold uppercase">Eyes</span>${mkWheel('eyeColor', curECol, 'Eye Color')}${mkBtn('eyeCat', 'B', 'B', curEyeCat === 'B')}${mkBtn('eyeCat', 'W', 'W', curEyeCat === 'W')}${mkBtn('eyeCat', 'C', 'C', curEyeCat === 'C')}${mkBtn('eyeStep', -1, '◀', false)}<span class="px-1.5 py-0.5 text-[9.5px] mono text-[#f7e7c4] font-bold min-w-[2.4rem] text-center">${curEye}</span>${mkBtn('eyeStep', 1, '▶', false)}</div>`;
  const inner = `<div class="space-y-1.5 min-w-0">${hairRow}${traitRow}<div class="flex flex-wrap items-center gap-1 min-w-0"><span class="w-11 shrink-0 text-[#b8ab99] font-bold uppercase">Gear</span>${[['melee','Melee'],['ranged','Bow'],['magic','Magic']].map(([v, l]) => mkBtn('previewStyle', v, l, curStyle === v)).join('')}${[0,1,2,3,4,5,6,7].map((t) => mkBtn('previewTier', t, t === 0 ? 'Base' : 'T'+t, curTier === t)).join('')}</div><div class="flex flex-wrap items-center gap-1 min-w-0"><span class="w-11 shrink-0 text-[#b8ab99] font-bold uppercase">View</span>${mkBtn('stopMotion', 1, '12 FPS', curSM)}${mkBtn('artLook', 1, curLook === 'ink' ? 'Ink' : 'PBR', curLook === 'ink')}${mkBtn('showAura', 1, 'Aura', curAura)}</div>${eyeRow}</div>`;
  let bar = document.getElementById('rs25dCreatorStyleBar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'rs25dCreatorStyleBar'; bar.className = 'w-full mt-2 p-2.5 rounded-sm border-2 border-[#060408] shadow-[inset_0_0_0_1px_#3d352a,3px_3px_0_#060408] bg-[#14110c] grid grid-cols-1 gap-2 text-[9.5px] mono'; host.appendChild(bar); }
  bar.innerHTML = inner; if (rgEl) rgEl.scrollTop = savedR; if (modalEl) modalEl.scrollTop = savedM;
}

function wrapCreatorHooks() {
  const startCreatorLoop = () => {
    if (cr._rafStarted) return;
    cr._rafStarted = true;
    const tickCreator = () => {
      const api = window.RS25D, mp = window.RS25D_MAP;
      const hdl = document.getElementById('rs25dSplitHandle'), topW = document.getElementById('topStageWrapper');
      const vit = document.getElementById('stdVitalsRow'), nav = document.getElementById('stdNavBar');
      if (typeof state !== 'undefined' && !state.charCreated) {
        if (hdl && hdl.style.display !== 'block') hdl.style.display = 'block';
        if (vit && vit.style.display !== 'none') vit.style.display = 'none';
        if (nav && nav.style.display !== 'none') nav.style.display = 'none';
        if (topW) {
          const wantH = window._ccCustomStagePx > 0 ? (window._ccCustomStagePx + 'px') : '32vh';
          if (topW.style.height !== wantH) {
            topW.style.height = wantH; topW.style.minHeight = '165px'; topW.style.maxHeight = '52vh';
            if (typeof resizeStageCanvas === 'function') resizeStageCanvas();
          }
        }
        if (api && api.isReady()) renderCreatorPedestal(state);
        requestAnimationFrame(tickCreator);
        return;
      }
      let needsResize = false;
      const isClassic = typeof state !== 'undefined' && !!state.classicUiMode;
      if (hdl && hdl.style.display !== 'none') { hdl.style.display = 'none'; needsResize = true; }
      if (vit && vit.style.display === 'none' && !isClassic) vit.style.display = 'flex';
      if (nav && nav.style.display === 'none' && !isClassic) nav.style.display = 'flex';
      if (topW && (topW.style.height === '32vh' || window._ccCustomStagePx > 0)) {
        window._ccCustomStagePx = 0; topW.style.height = `${state?.stageHeightVh || 38}vh`; topW.style.maxHeight = '82vh'; needsResize = true;
      }
      if (api?.renderer?.domElement && api.renderer.domElement.style.zIndex !== '0') api.renderer.domElement.style.zIndex = '0';
      if (api?.renderer && api.renderer.getPixelRatio() !== 1) { api.renderer.setPixelRatio(1); api._lastW = 0; api._lastH = 0; needsResize = true; }
      const colPop = document.getElementById('rs25dColorPopup'); if (colPop) colPop.remove();
      const badge = document.getElementById('rs25dCreatorBadge');
      if (badge && badge.style.display !== 'none') badge.style.display = 'none';
      if (cr.pedestal && cr.pedestal.visible) cr.pedestal.visible = false;
      if (mp && mp.group && !mp.group.visible) mp.group.visible = true;
      if (api && api.entityRoot && !api.entityRoot.visible) api.entityRoot.visible = true;
      if (needsResize && typeof resizeStageCanvas === 'function') resizeStageCanvas();
      cr._rafStarted = false;
    };
    requestAnimationFrame(tickCreator);
  };
  if (!document.getElementById('rs25dSplitHandle')) {
    const topW = document.getElementById('topStageWrapper');
    if (topW && topW.parentElement) {
      const hdl = document.createElement('div');
      hdl.id = 'rs25dSplitHandle';
      hdl.title = 'Drag to resize stage / bottom panel';
      hdl.style.cssText = 'height:7px;width:100%;cursor:ns-resize;background:linear-gradient(90deg,#1a1612,#5c4e3c,#1a1612);border-top:1px solid #09070a;border-bottom:1px solid #09070a;flex-shrink:0;z-index:55;display:none;';
      let dragging = false;
      hdl.addEventListener('pointerdown', (e) => { dragging = true; e.preventDefault(); });
      window.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        window._ccCustomStagePx = Math.max(165, Math.min(Math.round(window.innerHeight * 0.52), e.clientY));
        topW.style.height = window._ccCustomStagePx + 'px';
        if (typeof resizeStageCanvas === 'function') resizeStageCanvas();
      });
      window.addEventListener('pointerup', () => { dragging = false; });
      window.addEventListener('pointercancel', () => { dragging = false; });
      window.addEventListener('blur', () => { dragging = false; });
      topW.insertAdjacentElement('afterend', hdl);
    }
  }
  if (typeof window.renderCharCreationModal === 'function' && !window.renderCharCreationModal._rs25dWrapped) {
    const orig = window.renderCharCreationModal;
    const wrapped = function () {
      const rg = document.getElementById('ccRaceScrollGrid'), md = document.getElementById('charCreationModal');
      if (rg) window._ccSavedRaceScroll = rg.scrollTop;
      if (md) window._ccSavedModalScroll = md.scrollTop;
      const res = orig.apply(this, arguments);
      try { injectCreatorStyleControls(); } catch (e) {}
      const rg2 = document.getElementById('ccRaceScrollGrid'), md2 = document.getElementById('charCreationModal');
      if (rg2 && typeof window._ccSavedRaceScroll === 'number') rg2.scrollTop = window._ccSavedRaceScroll;
      if (md2 && typeof window._ccSavedModalScroll === 'number') md2.scrollTop = window._ccSavedModalScroll;
      if (typeof state === 'undefined' || !state.charCreated) startCreatorLoop();
      return res;
    };
    wrapped._rs25dWrapped = true;
    window.renderCharCreationModal = wrapped;
  }
  if (typeof state === 'undefined' || !state.charCreated) startCreatorLoop();
}

function initCreator() {
  wrapCreatorHooks();
  try { injectCreatorStyleControls(); } catch (e) {}
  cr.ready = true;
}

  window.RS25D_CREATOR = cr;
  cr.init = initCreator;
  initCreator();
})();
