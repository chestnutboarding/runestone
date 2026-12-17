(function () {
  if (window.RS25D_MAP && window.RS25D_MAP._v1) return;

  const TILE_W = 2.0;
  const CAM_Y = 13.8;
  const CAM_DZ = 13.2;
  const SIN_PITCH = CAM_Y / Math.hypot(CAM_Y, CAM_DZ);
  const TILE_Z = TILE_W;
  const MAX_SLABS = 1600;
  const MAX_WALLS = 1000;
  const MAX_WATER = 1000;
  const MAX_PROPS = 500;

  const MAP_THEMES = {
    calderon:          { bg: 0x07060b, fog: 0x07060b, slab: 0x2a2733, road: 0x3b3746, wall: 0x433e50, water: 0x132b42, prop: 0x383444, tree: false },
    whitecrag:         { bg: 0x0b0e16, fog: 0x0d121c, slab: 0x32394a, road: 0x454e63, wall: 0x525c73, water: 0x183954, prop: 0x4b556b, tree: true },
    frosthold:         { bg: 0x090e17, fog: 0x0c1320, slab: 0x384357, road: 0x4d5b73, wall: 0x596a85, water: 0x163d5c, prop: 0x4e607a, tree: true },
    seerwood:          { bg: 0x070d09, fog: 0x09130c, slab: 0x223326, road: 0x373127, wall: 0x344736, water: 0x123836, prop: 0x27472c, tree: true },
    mariners_port:     { bg: 0x080c12, fog: 0x0a1018, slab: 0x36312a, road: 0x4a4339, wall: 0x4f4940, water: 0x113654, prop: 0x4a3d2f, tree: false },
    riftway:           { bg: 0x0d0812, fog: 0x110a18, slab: 0x292136, road: 0x3b2e4d, wall: 0x47365c, water: 0x231645, prop: 0x3d2a54, tree: false },
    wilds:             { bg: 0x080b0a, fog: 0x0a0f0d, slab: 0x242b26, road: 0x38342c, wall: 0x3d3b45, water: 0x123242, prop: 0x2b3b2d, tree: true },
    tpl_cabin:         { bg: 0x0c0907, fog: 0x100c09, slab: 0x3a2c20, road: 0x4a392a, wall: 0x523f2e, water: 0x153147, prop: 0x473526, tree: false },
    tpl_guild:         { bg: 0x0a090d, fog: 0x0e0c12, slab: 0x2e2a38, road: 0x423c4f, wall: 0x4b4459, water: 0x162f47, prop: 0x403a4d, tree: false },
    tpl_arena:         { bg: 0x110b08, fog: 0x170f0a, slab: 0x453526, road: 0x574432, wall: 0x523f34, water: 0x291714, prop: 0x4f3a2e, tree: false },
    tpl_sewers:        { bg: 0x060b08, fog: 0x08100b, slab: 0x212924, road: 0x2d3831, wall: 0x303b35, water: 0x183d24, prop: 0x2a362f, tree: false },
    tpl_dungeon_crypt: { bg: 0x07060a, fog: 0x0a080f, slab: 0x262430, road: 0x333040, wall: 0x3c384a, water: 0x172436, prop: 0x353142, tree: false },
    tpl_dungeon_cavern:{ bg: 0x0b0807, fog: 0x100b09, slab: 0x302622, road: 0x40332d, wall: 0x4a3a33, water: 0x1c2c38, prop: 0x42332c, tree: false },
    tpl_dungeon_frost: { bg: 0x080c14, fog: 0x0b121e, slab: 0x2d3b4f, road: 0x3d4f69, wall: 0x495e7d, water: 0x153b59, prop: 0x415675, tree: false },
    tpl_dungeon_abyss: { bg: 0x0d060b, fog: 0x140810, slab: 0x2b1929, road: 0x3d2239, wall: 0x4a2745, water: 0x3d122c, prop: 0x421e3b, tree: false }
  };

  const mod = {
    _v1: true,
    ready: false,
    group: null,
    slabInst: null,
    wallInst: null,
    wallCapInst: null,
    waterInst: null,
    pillarInst: null,
    treeInst: null,
    _lastKey: '',
    TILE_W,
    TILE_Z,
    SIN_PITCH
  };

  const _dummy = new THREE.Object3D();
  const _col = new THREE.Color();

function initMapLayer() {
  const api = window.RS25D;
  if (!api || !api.isReady() || (mod.ready && mod._planarFloorV3)) return;
  if (mod.group && mod.group.parent) mod.group.parent.remove(mod.group);
  if (api._slabGrid) api._slabGrid.visible = false;
  if (api._propGroup) api._propGroup.visible = false;
  if (!api.camera.isPerspectiveCamera) { const pCam = new THREE.PerspectiveCamera(34, 16 / 9, 0.8, 320); pCam.layers.enableAll(); api.camera = pCam; }
  if (api._keyLight?.shadow) {
    const sh = api._keyLight.shadow; sh.mapSize.set(1024, 1024); sh.bias = -0.0005;
    sh.camera.left = -38; sh.camera.right = 38; sh.camera.top = 38; sh.camera.bottom = -38; sh.camera.near = 1.0; sh.camera.far = 110; sh.camera.updateProjectionMatrix();
  }
  const grp = new THREE.Group(); api.worldRoot.add(grp);
  let s = 73856093; const rnd = () => { s = (s * 48271 + 17) % 2147483647; return s / 2147483647; };
  const mkTex = (w, h, drawFn, repX = 1, repY = 1, clamp = false) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); if (g) drawFn(g, w, h);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t._rsShared = true; t.userData._rsShared = true;
    t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.repeat.set(repX, repY); t.anisotropy = 4; return t;
  };
  const groundTex = mkTex(64, 64, (g, w, h) => { g.fillStyle = '#f8f5ee'; g.fillRect(0, 0, w, h); });
  const dockTex = mkTex(256, 256, (g, w, h) => {
    g.fillStyle = '#140e0a'; g.fillRect(0, 0, w, h); const tones = ['#a4764a', '#96693f', '#ae8053', '#8b5f37'];
    for (let r = 0; r < 8; r++) {
      const y = r * 32, jx = ((r * 97 + 36) % 180) + 36;
      g.fillStyle = tones[r % 4]; g.fillRect(0, y + 2, w, 28); g.fillStyle = 'rgba(255,238,210,0.28)'; g.fillRect(0, y + 2, w, 2.5);
      g.fillStyle = '#140e0a'; g.fillRect(jx, y, 3, 32);
      for (const bx of [jx - 8, jx + 9, (jx + 120) % 240 + 8]) { g.beginPath(); g.arc(bx, y + 10, 2.4, 0, Math.PI * 2); g.arc(bx, y + 22, 2.4, 0, Math.PI * 2); g.fill(); }
    }
  });
  dockTex._rsShared = true;
  const waterTex = mkTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4a90c4'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const wx = (i * 53) % w, wy = (i * 41) % h, wl = 32 + (i % 4) * 14;
      for (const ox of [-w, 0, w]) {
        g.strokeStyle = 'rgba(14,24,42,0.55)'; g.lineWidth = 3.0; g.beginPath(); g.moveTo(wx + ox, wy + 3); g.quadraticCurveTo(wx + ox + wl * 0.5, wy - 4, wx + ox + wl, wy + 3); g.stroke();
        g.strokeStyle = 'rgba(235,250,255,0.68)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(wx + ox, wy); g.quadraticCurveTo(wx + ox + wl * 0.5, wy - 6, wx + ox + wl, wy); g.stroke();
      }
    }
  });
  const leafTex = mkTex(256, 256, (g, w, h) => {
    g.fillStyle = '#cbe0c4'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 140; i++) {
      const lx = rnd() * w, ly = rnd() * h; g.strokeStyle = i % 4 === 0 ? 'rgba(248,255,242,0.45)' : 'rgba(12,20,12,0.72)'; g.lineWidth = i % 4 === 0 ? 2.2 : 1.6;
      g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + (rnd() - 0.5) * 12, ly + 13 + rnd() * 16); g.stroke();
    }
  });
  leafTex._rsShared = true;
  const aoTex = mkTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 60);
    gr.addColorStop(0, 'rgba(8,6,12,0.50)'); gr.addColorStop(0.55, 'rgba(10,8,14,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }, 1, 1, true);

  const mkMat = (col, o = {}) => { const lc = { color: col }; if (o.map) lc.map = o.map; if (o.side !== undefined) lc.side = o.side; if (o.transparent) lc.transparent = true; if (o.opacity !== undefined) lc.opacity = o.opacity; if (o.alphaTest) lc.alphaTest = o.alphaTest; if (o.emissive !== undefined) lc.emissive = o.emissive; if (o.emissiveIntensity !== undefined) lc.emissiveIntensity = o.emissiveIntensity; if (o.polygonOffset) { lc.polygonOffset = true; lc.polygonOffsetFactor = o.polygonOffsetFactor || 0; lc.polygonOffsetUnits = o.polygonOffsetUnits || 0; } return api.applyBorderlandsShader(new THREE.MeshLambertMaterial(lc), { crease: o.crease ?? 0.38, cel: o.cel ?? 0.65 }); };
  const initAtlas = buildRS25DFloorAtlas('calderon', mkTex), blankMask = mkTex(32, 32, (g) => { g.fillStyle = '#000000'; g.fillRect(0, 0, 32, 32); }, 1, 1, true);
  const floorUniforms = {
    uRsGroundTex: { value: initAtlas.ground }, uRsRoadTex: { value: initAtlas.road }, uRsAccentTex: { value: initAtlas.accent },
    uRsZoneMask: { value: blankMask }, uRsTileScale: { value: new THREE.Vector2(1 / (4.0 * TILE_W), 1 / (4.0 * TILE_Z)) }, uRsCircleClip: { value: new THREE.Vector4(0, 0, 0, 0) }
  };
  const groundMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: groundTex });
  groundMat.customProgramCacheKey = () => 'rs_bl_planar_floor_v6_sunset';
  groundMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, floorUniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRsWorldXZ;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 rsWp = modelMatrix * vec4(transformed, 1.0);\nvRsWorldXZ = rsWp.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vRsWorldXZ; uniform sampler2D uRsGroundTex; uniform sampler2D uRsRoadTex; uniform sampler2D uRsAccentTex; uniform sampler2D uRsZoneMask;
        uniform vec2 uRsTileScale; uniform vec4 uRsCircleClip; vec3 rsSrgbToLin(vec3 c){ return pow(max(c, vec3(0.0)), vec3(2.2)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (uRsCircleClip.z > 0.5) { vec2 cd = (vRsWorldXZ - uRsCircleClip.xy) / uRsCircleClip.zw; if (dot(cd, cd) > 1.0) discard; }
        vec2 rsUv = vRsWorldXZ * uRsTileScale;
        vec3 rsGnd = rsSrgbToLin(texture2D(uRsGroundTex, rsUv).rgb), rsRd = rsSrgbToLin(texture2D(uRsRoadTex, rsUv).rgb), rsAcc = rsSrgbToLin(texture2D(uRsAccentTex, rsUv).rgb);
        vec3 rsMsk = texture2D(uRsZoneMask, vUv).rgb;
        float wRd = clamp(rsMsk.r, 0.0, 1.0), wAcc = clamp(rsMsk.g * (1.0 - wRd), 0.0, 1.0), wGnd = clamp(1.0 - wRd - wAcc, 0.0, 1.0);
        vec3 rsDet = rsGnd * wGnd + rsRd * wRd + rsAcc * wAcc;
        diffuseColor.rgb = mix(rsDet * diffuseColor.rgb, diffuseColor.rgb * rsDet * 1.15, clamp(rsMsk.b, 0.0, 1.0));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.directSpecular = vec3(0.0); reflectedLight.indirectSpecular = vec3(0.0);`)
      .replace('#include <output_fragment>', `float rsLum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
        float rsLift = mix(1.55, 1.12, smoothstep(0.06, 0.45, rsLum));
        vec3 rsSunsetCast = mix(vec3(0.92, 0.78, 0.86), vec3(1.18, 0.92, 0.68), smoothstep(0.05, 0.38, rsLum));
        outgoingLight = outgoingLight * rsLift * rsSunsetCast + diffuseColor.rgb * vec3(0.09, 0.06, 0.05);\n#include <output_fragment>`);
  };
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), groundMat);
  groundMesh.rotation.x = -Math.PI * 0.5; groundMesh.position.y = -0.02; groundMesh.receiveShadow = true;
  const detailMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ visible: false })); detailMesh.visible = false;
  grp.add(groundMesh, detailMesh);

  const mkInst = (geo, mat, cnt, shd = true) => { const m = new THREE.InstancedMesh(geo, mat, cnt); m.castShadow = shd; m.receiveShadow = true; m.frustumCulled = false; return m; };
  const slabInst = mkInst(new THREE.PlaneGeometry(TILE_W * 1.02, TILE_Z * 1.02).rotateX(-Math.PI * 0.5), mkMat(0xffffff, { crease: 0.04 }), MAX_SLABS, false); slabInst.visible = false;
  const dockInst = mkInst(new THREE.BoxGeometry(TILE_W * 1.03, 0.28, TILE_Z * 1.03), mkMat(0xffffff, { map: dockTex, crease: 0.42 }), MAX_SLABS);
  const pilingMesh = mkInst(new THREE.CylinderGeometry(0.19, 0.24, 1.55, 7), mkMat(0x5c3e26, { map: dockTex, crease: 0.52 }), MAX_PROPS);
  const stTex = Array.isArray(api.stoneTexList) ? api.stoneTexList : [];
  const quayInst = mkInst(new THREE.BoxGeometry(TILE_W * 1.04, 0.62, 0.42), mkMat(0xa8a298, { map: stTex[1] || null, crease: 0.56 }), MAX_WALLS);
  const wallInst = mkInst(new THREE.BoxGeometry(TILE_W * 1.03, 3.15, TILE_Z * 1.03), mkMat(0xffffff, { map: stTex[1] || null, bumpMap: stTex[1] || null, bumpScale: 0.032, crease: 0.52 }), MAX_WALLS);
  const wallCapInst = mkInst(new THREE.BoxGeometry(TILE_W * 1.06, 0.28, TILE_Z * 1.06), mkMat(0x464252, { map: stTex[2] || null, crease: 0.58 }), MAX_WALLS);
  const waterInst = mkInst(new THREE.BoxGeometry(TILE_W * 1.03, 0.12, TILE_Z * 1.03), mkMat(0xffffff, { map: waterTex, crease: 0.12, cel: 0.40 }), MAX_WATER, false);
  const pillarInst = mkInst(new THREE.DodecahedronGeometry(0.76, 0), mkMat(0xffffff, { map: stTex[2] || null, crease: 0.58 }), MAX_PROPS);
  const trunkInst = mkInst(new THREE.CylinderGeometry(0.24, 0.42, 1.55, 7), mkMat(0x6b482e, { map: dockTex, crease: 0.54 }), MAX_PROPS); trunkInst.count = 0;
  const treeInst = mkInst(new THREE.ConeGeometry(1.38, 3.35, 7), mkMat(0xffffff, { map: leafTex, crease: 0.50 }), MAX_PROPS);
  const cobbleInst = mkInst(new THREE.CylinderGeometry(0.62, 0.78, 0.15, 6), mkMat(0xffffff, { map: stTex[2] || null, crease: 0.50 }), MAX_SLABS); cobbleInst.count = 0;
  const aoInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.8, 2.8 * (TILE_Z / TILE_W)).rotateX(-Math.PI * 0.5), new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false }), MAX_SLABS);
  aoInst.frustumCulled = false; aoInst.count = 0;
  const pebbleInst = mkInst(new THREE.DodecahedronGeometry(0.14, 0), mkMat(0x7c756c), MAX_PROPS, false); pebbleInst.count = 0;
  const setDressGroup = new THREE.Group();
  grp.add(slabInst, aoInst, cobbleInst, dockInst, pilingMesh, quayInst, waterInst, wallInst, wallCapInst, pillarInst, trunkInst, treeInst, pebbleInst, setDressGroup);

  mod._floorAtlasCache = { calderon: initAtlas }; mod._zoneMaskCache = {};
  groundMesh.onBeforeRender = () => {
    const st = typeof state !== 'undefined' ? state : null;
    if (api.syncBiomePalette) api.syncBiomePalette(st);
    const geo = typeof getStageMapGeometry === 'function' ? getStageMapGeometry() : { cols: 68, rows: 46, mapId: 'calderon', cx: 66, cy: 66, radius: 60 };
    const mId = geo.mapId || 'calderon', tm = window.RS_THREE_LAYER_MAP_ENGINE, mObj = tm?.maps?.[mId] || null;
    if (!mod._floorAtlasCache[mId]) mod._floorAtlasCache[mId] = buildRS25DFloorAtlas(mId, mkTex);
    const atl = mod._floorAtlasCache[mId];
    floorUniforms.uRsGroundTex.value = atl.ground; floorUniforms.uRsRoadTex.value = atl.road; floorUniforms.uRsAccentTex.value = atl.accent;
    if (mId === 'calderon') floorUniforms.uRsCircleClip.value.set((geo.cx || 66) * TILE_W, (geo.cy || 66) * TILE_Z, ((geo.radius || 60) + 1.8) * TILE_W, ((geo.radius || 60) + 1.8) * TILE_Z);
    else floorUniforms.uRsCircleClip.value.set(0, 0, 0, 0);
    if (mId !== 'wilds' && mod.cobbleInst && mod.cobbleInst.count !== 0) { mod.cobbleInst.count = 0; mod.cobbleInst.instanceMatrix.needsUpdate = true; }

    const colCfg = window.CALDERON_CAPITAL_LAYOUT?.colosseum || {};
    const zKey = mId + ':' + geo.cols + 'x' + geo.rows + ':' + (colCfg.roadParallel ? 'rp1' : 'rp0') + ':' + ((mObj && mObj._studioRev) || 0) + ':' + (st?.stage?.mode === 'cabin' ? (st.stage.houseTier || 1) : 0);
    if (!mod._zoneMaskCache[zKey]) {
      const mw = mId === 'calderon' || mId === 'wilds' ? 512 : 256, mh = Math.max(128, Math.round(mw * (geo.rows || 46) / Math.max(1, geo.cols || 68)));
      const sx = mw / Math.max(1, geo.cols), sy = mh / Math.max(1, geo.rows);
      const mc = document.createElement('canvas'); mc.width = mw; mc.height = mh; const mg = mc.getContext('2d');
      const tc = document.createElement('canvas'); tc.width = mw; tc.height = mh; const tg = tc.getContext('2d');
      if (mg && tg) {
        mg.fillStyle = '#000000'; mg.fillRect(0, 0, mw, mh); mg.lineCap = 'round'; mg.lineJoin = 'round';
        tg.fillStyle = '#f8f5ef'; tg.fillRect(0, 0, mw, mh); tg.lineCap = 'round'; tg.lineJoin = 'round';
        const drawRoadPath = (fn, wTiles) => {
          tg.strokeStyle = '#1c1824'; tg.lineWidth = (wTiles + 0.75) * sx; fn(tg); tg.stroke();
          tg.strokeStyle = '#fffdf8'; tg.lineWidth = wTiles * sx; fn(tg); tg.stroke();
          mg.strokeStyle = '#ff0000'; mg.lineWidth = wTiles * sx; fn(mg); mg.stroke();
        };
        if (mId === 'calderon') {
          const cxT = geo.cx || 66, cyT = geo.cy || 66, cx = cxT * sx, cy = cyT * sy;
          drawRoadPath((g) => { g.beginPath(); g.moveTo(cx, 6 * sy); g.lineTo(cx, 126 * sy); g.moveTo(6 * sx, cy); g.lineTo(126 * sx, cy); }, 7.4);
          drawRoadPath((g) => { g.beginPath(); g.arc(cx, cy, 57.4 * sx, 0, Math.PI * 2); }, 3.4);
          drawRoadPath((g) => { g.beginPath(); g.arc(cx, cy, 21.8 * sx, 0, Math.PI * 2); }, 3.0);
          const traceSec = (g, qx, qy) => {
            const t0 = Math.asin(7.2 / 54.2), t1 = Math.PI * 0.5 - t0; g.beginPath();
            for (let i = 0; i <= 20; i++) { const t = t0 + (t1 - t0) * (i / 20), px = (cxT + qx * Math.cos(t) * 54.2) * sx, py = (cyT + qy * Math.sin(t) * 54.2) * sy; if (i === 0) g.moveTo(px, py); else g.lineTo(px, py); }
            for (let i = 20; i >= 0; i--) { const t = t0 + (t1 - t0) * (i / 20), rM = Math.max(25.2, 7.2 / Math.cos(t), 7.2 / Math.sin(t)); g.lineTo((cxT + qx * Math.cos(t) * rM) * sx, (cyT + qy * Math.sin(t) * rM) * sy); }
            g.closePath();
          };
          [[-1, -1], [-1, 1], [1, 1]].forEach(([qx, qy]) => { tg.fillStyle = '#efe8d8'; traceSec(tg, qx, qy); tg.fill(); tg.strokeStyle = '#15121c'; tg.lineWidth = 3.2; tg.stroke(); mg.fillStyle = '#ff0000'; traceSec(mg, qx, qy); mg.fill(); });
          tg.fillStyle = '#15121c'; tg.beginPath(); tg.arc(cx, cy, 19.1 * sx, 0, Math.PI * 2); tg.fill();
          tg.fillStyle = '#fffdf8'; tg.beginPath(); tg.arc(cx, cy, 18.5 * sx, 0, Math.PI * 2); tg.fill();
          mg.fillStyle = '#ff0000'; mg.beginPath(); mg.arc(cx, cy, 18.5 * sx, 0, Math.PI * 2); mg.fill();
          mg.save(); mg.beginPath(); mg.arc(cx, cy, 48.2 * sx, -Math.PI * 0.5, 0); mg.arc(cx, cy, 27.2 * sx, 0, -Math.PI * 0.5, true); mg.closePath(); mg.clip();
          mg.fillStyle = '#00ff00'; mg.fillRect(78.0 * sx, 17.5 * sy, 36.0 * sx, 36.2 * sy); mg.restore();
        } else if (mId === 'wilds') {
          (window.OUTER_MARCHES_LAYOUT?.dirtTrails || []).forEach(pts => {
            if (!pts || pts.length < 2) return;
            drawRoadPath((g) => { g.beginPath(); pts.forEach((p, i) => { const px = (Array.isArray(p) ? p[0] : p.x) * sx, py = (Array.isArray(p) ? p[1] : p.y) * sy; if (i === 0) g.moveTo(px, py); else g.lineTo(px, py); }); }, 6.0);
          });
        } else {
          const l1 = mObj?.layer1 || {};
          for (const [k, stp] of Object.entries(l1)) if (Array.isArray(stp) && stp[0] === 'starter_ref_32' && stp[2] === 1 && stp[1] >= 4 && stp[1] <= 6) {
            const [tx, ty] = k.split(',').map(Number); tg.fillStyle = '#1c1824'; tg.fillRect((tx - 0.3) * sx, (ty - 0.3) * sy, 1.6 * sx, 1.6 * sy);
          }
          for (const [k, stp] of Object.entries(l1)) if (Array.isArray(stp) && stp[0] === 'starter_ref_32' && stp[2] === 1 && stp[1] >= 4 && stp[1] <= 6) {
            const [tx, ty] = k.split(',').map(Number);
            tg.fillStyle = '#fffdf8'; tg.fillRect((tx - 0.1) * sx, (ty - 0.1) * sy, 1.2 * sx, 1.2 * sy);
            mg.fillStyle = '#ff0000'; mg.fillRect((tx - 0.1) * sx, (ty - 0.1) * sy, 1.2 * sx, 1.2 * sy);
          }
          (window.FIVE_REACHES_LAYOUTS?.[mId]?.portals || []).forEach(p => { if (p.wTiles) { mg.fillStyle = '#ff0000'; mg.fillRect((p.gx - p.wTiles * 0.55) * sx, (p.gy - p.dTiles * 0.55) * sy, p.wTiles * 1.1 * sx, (p.dTiles * 1.1 + 2.2) * sy); } });
          if (['whitecrag', 'seerwood', 'frosthold'].includes(mId)) { mg.fillStyle = '#00ff00'; mg.beginPath(); mg.arc(34 * sx, 22.5 * sy, 4.8 * sx, 0, Math.PI * 2); mg.fill(); }
        }
      }
      const mt = new THREE.CanvasTexture(mc); mt.wrapS = mt.wrapT = THREE.ClampToEdgeWrapping; mt._rsShared = true; mt.userData._rsShared = true;
      const tt = new THREE.CanvasTexture(tc); tt.encoding = THREE.sRGBEncoding; tt.wrapS = tt.wrapT = THREE.ClampToEdgeWrapping; tt._rsShared = true; tt.userData._rsShared = true;
      const zKeys = Object.keys(mod._zoneMaskCache);
      if (zKeys.length >= 16) {
        const oldEntry = mod._zoneMaskCache[zKeys[0]];
        if (oldEntry) {
          try { if (oldEntry.mask && typeof oldEntry.mask.dispose === 'function') oldEntry.mask.dispose(); } catch (e) {}
          try { if (oldEntry.tint && typeof oldEntry.tint.dispose === 'function') oldEntry.tint.dispose(); } catch (e) {}
        }
        delete mod._zoneMaskCache[zKeys[0]];
      }
      mod._zoneMaskCache[zKey] = { mask: mt, tint: tt };
    }
    const zEntry = mod._zoneMaskCache[zKey];
    floorUniforms.uRsZoneMask.value = zEntry.mask;
    const hasCustom = Array.isArray(mObj?.fillTile) && mObj.fillTile[0] === '@ground';
    if (!hasCustom && groundMat.map !== zEntry.tint) { groundMat.map = zEntry.tint; groundMat.needsUpdate = true; }

    if (mId === 'calderon' && mod._planarKey !== mod._setDressMapId) {
      mod._planarKey = mod._setDressMapId;
      mod.setDressGroup.traverse((ch) => {
        if (!ch.isMesh || !ch.geometry?.attributes?.position || !ch.geometry?.attributes?.uv || !ch.geometry?.attributes?.normal) return;
        const pos = ch.geometry.attributes.position, nrm = ch.geometry.attributes.normal, uv = ch.geometry.attributes.uv;
        if (pos.count > 60 && ch.position.x === 0 && ch.position.z === 0) {
          for (let i = 0; i < pos.count; i++) if (Math.abs(nrm.getY(i)) > 0.75) uv.setXY(i, pos.getX(i) * 0.16, pos.getZ(i) * (0.16 * TILE_W / TILE_Z));
          uv.needsUpdate = true;
          if (ch.position.y === 0 && pos.getY(0) < 0.35 && ch.material) { ch.material = ch.material.clone(); ch.material._rsOwnedMat = true; ch.material.color.setHex(0xe8dfd0); ch.material.map = stTex[0] || null; }
        }
      });
    }
  };

  const boxUV = (w, h, d, uS = 0.24, vS = 0.28) => {
    const geo = new THREE.BoxGeometry(w, h, d), pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      if (Math.abs(nrm.getY(i)) > 0.7) uv.setXY(i, px * uS, pz * uS);
      else if (Math.abs(nrm.getX(i)) > 0.7) uv.setXY(i, pz * uS, py * vS);
      else uv.setXY(i, px * uS, py * vS);
    }
    uv.needsUpdate = true; return geo;
  };
  Object.assign(mod, {
    _planarFloorV3: true, boxUV, group: grp, groundMesh, groundMat, groundTex, detailMesh, mkTex, dockTex, leafTex, aoTex, slabInst, dockInst, pilingInst: pilingMesh,
    quayInst, waterInst, wallInst, wallCapInst, pillarInst, trunkInst, treeInst, cobbleInst, aoInst, pebbleInst, setDressGroup, _splatCache: {}, _setDressMapId: '', ready: true
  });
  window.RS25D_MAP = mod;
  api.tileToWorld = (gx, gy) => ({ x: gx * TILE_W, z: gy * TILE_Z });
  api.renderFrame = renderMapDrivenFrame;
  const _pV = new THREE.Vector3(), _rO = new THREE.Vector3(), _rE = new THREE.Vector3();
  const getStageCnv = () => (mod._cnvEl && mod._cnvEl.isConnected) ? mod._cnvEl : (mod._cnvEl = document.getElementById('stageCanvas'));
  if (typeof window.tileToScreen === 'function' && !window.tileToScreen._rs25dPerspBound) {
    const origT2S = window.tileToScreen;
    const perspT2S = function (gx, gy) {
      if (!window._rsWorld10xInitialized || !api.isReady() || !api.camera || !api.camera.isPerspectiveCamera || !mod._lastKey) return origT2S(gx, gy);
      const cnv = getStageCnv(), W = cnv ? cnv.width : 800, H = cnv ? cnv.height : 450;
      const zoom = (typeof state !== 'undefined' && state.stage && Number.isFinite(state.stage.zoom)) ? Math.max(0.55, Math.min(2.25, state.stage.zoom)) : 1.0;
      const wy = typeof window.getRS25DSurfaceY === 'function' ? window.getRS25DSurfaceY(gx, gy) : 0;
      _pV.set(gx * TILE_W, Number.isFinite(wy) ? wy : 0, gy * TILE_Z).project(api.camera);
      if (!Number.isFinite(_pV.x) || !Number.isFinite(_pV.y)) return origT2S(gx, gy);
      return { x: W * 0.50 + (((_pV.x * 0.5 + 0.5) * W) - W * 0.50) / zoom, y: H * 0.54 + (((-_pV.y * 0.5 + 0.5) * H) - H * 0.54) / zoom };
    };
    perspT2S._rs25dPerspBound = true; window.tileToScreen = perspT2S;
  }
  if (typeof window.screenToGridCoords === 'function' && !window.screenToGridCoords._rs25dPerspBound) {
    const origS2G = window.screenToGridCoords;
    const perspS2G = function (mx, my) {
      const base = origS2G(mx, my);
      if (!api.isReady() || !api.camera || !api.camera.isPerspectiveCamera || !mod._lastKey) return base;
      const cnv = getStageCnv(), W = cnv ? cnv.width : 800, H = cnv ? cnv.height : 450;
      const geo = typeof getStageMapGeometry === 'function' ? getStageMapGeometry() : { cols: 36, rows: 20 };
      const ndcX = (mx / Math.max(1, W)) * 2 - 1, ndcY = -(my / Math.max(1, H)) * 2 + 1;
      _rO.set(ndcX, ndcY, -1).unproject(api.camera); _rE.set(ndcX, ndcY, 0.5).unproject(api.camera).sub(_rO);
      const tHit = Math.abs(_rE.y) > 1e-4 ? ((mod._lastHeroY || 0) - _rO.y) / _rE.y : 0;
      const rawGx = (_rO.x + _rE.x * tHit) / TILE_W, rawGy = (_rO.z + _rE.z * tHit) / TILE_Z;
      if (!Number.isFinite(rawGx) || !Number.isFinite(rawGy)) return base;
      return { gx: Math.max(0.65, Math.min(geo.cols - 0.65, rawGx)), gy: Math.max(0.65, Math.min(geo.rows - 0.65, rawGy)) };
    };
    perspS2G._rs25dPerspBound = true; window.screenToGridCoords = perspS2G;
  }
}

function rebuildVisibleChunks(st, geo, mapId, mapObj, tmEngine, camX, camY, halfCols, halfRows) {
  const BIOME_PAL = {
    riftway: { wall: 0x6e667c, water: 0x32386e, prop: 0x4c8448, tree: false }, mariners_port: { wall: 0x9c968c, water: 0x2f74a8, prop: 0x4c884c, tree: false }, whitecrag: { wall: 0x7c8290, water: 0x345874, prop: 0x6e727c, tree: false }, seerwood: { wall: 0x78826c, water: 0x32727c, prop: 0x48944c, tree: true },
    frosthold: { wall: 0x9cb0c6, water: 0x386e98, prop: 0x78b8da, tree: false }, calderon: { wall: 0xb8b2a6, water: 0x346888, prop: 0x5c7c58, tree: false }, wilds: { wall: 0x848894, water: 0x346888, prop: 0x468248, tree: true }, tpl_cabin: { wall: 0x88684c, water: 0x346888, prop: 0x846448, tree: false },
    tpl_guild: { wall: 0x847a70, water: 0x346888, prop: 0x847464, tree: false }, tpl_arena: { wall: 0x948678, water: 0x346888, prop: 0x948270, tree: false }, tpl_sewers: { wall: 0x626c64, water: 0x2e5844, prop: 0x5c6c5c, tree: false }, tpl_dungeon_crypt: { wall: 0x6c6878, water: 0x2e4c64, prop: 0x6e6a7a, tree: false },
    tpl_dungeon_cavern: { wall: 0x76645a, water: 0x324e62, prop: 0x78685e, tree: false }, tpl_dungeon_frost: { wall: 0x8ea6be, water: 0x346894, prop: 0x78b4d6, tree: false }, tpl_dungeon_abyss: { wall: 0x624e76, water: 0x462868, prop: 0x8e58b0, tree: false }, tpl_woodland_grove: { wall: 0x727c68, water: 0x32727c, prop: 0x48924c, tree: true }
  };
  const KIT_SPLAT_HEX = { kit_ground_dirt: '#8a6642', kit_ground_grass: '#3f6838', kit_ground_tallgrass: '#31562d', kit_ground_slate: '#4e4d52', kit_ground_snow: '#b8ccdc', kit_ground_rift: '#544266', kit_ground_planks: '#785436', kit_ground_crypt: '#525058', kit_ground_water: '#244e6c', kit_ground_riftwater: '#462266', kit_ground_sandstone: '#96744c', kit_ground_arena: '#be9b66', kit_ground_obsidian: '#1c1824', kit_road_dirt: '#8e6944', kit_road_flagstone: '#6e6a64', kit_road_plaza: '#626064', kit_road_market: '#9c7c4e' };
  const t = BIOME_PAL[mapId] || BIOME_PAL.calderon, api = window.RS25D, rig = window.RS25D_RIG; if (api.syncBiomePalette) api.syncBiomePalette(st);
  let bX0 = 0, bX1 = geo.cols, bY0 = 0, bY1 = geo.rows;
  if (st?.stage?.mode === 'cabin') { const hT = st.stage.houseTier || 1, hw = 4 + hT * 2, hh = 3 + hT; bX0 = Math.max(0, 18 - hw); bX1 = Math.min(geo.cols, 18 + hw); bY0 = Math.max(0, 10 - hh); bY1 = Math.min(geo.rows, 10 + hh); }
  const l0 = mapObj?.layer0 || {}, l1 = mapObj?.layer1 || {}, l2 = mapObj?.layer2 || {};
  const revTag = (window._rsStudioWorldRev || 0) + ':' + ((mapObj && mapObj._studioRev) || 0) + ':' + ((mapObj && mapObj._splatRev) || 0) + ':' + Object.keys(l0).length + ':' + Object.keys(l1).length;
  const hasCustomGround = (Array.isArray(mapObj?.fillTile) && mapObj.fillTile[0] === '@ground') || Object.values(l0).some(v => Array.isArray(v) && v[0] === '@img');
  if (hasCustomGround) {
    const splatKey = 'cust:' + mapId + ':' + revTag;
    if (!mod._splatCache[splatKey]) {
      const _sKeys = Object.keys(mod._splatCache);
      if (_sKeys.length >= 8) { const _oldTx = mod._splatCache[_sKeys[0]]; if (_oldTx && typeof _oldTx.dispose === 'function') { try { _oldTx.dispose(); } catch (e) {} } delete mod._splatCache[_sKeys[0]]; }
      mod._splatCache[splatKey] = mod.mkTex(1024, 1024, (g, w, h) => {
        const sx = w / Math.max(1, geo.cols || 1), sy = h / Math.max(1, geo.rows || 1), ft = mapObj?.fillTile; g.fillStyle = '#f4f0e8'; g.fillRect(0, 0, w, h);
        if (Array.isArray(ft) && ft[0] === '@ground') { const gHex = KIT_SPLAT_HEX[ft[1]], shCv = tmEngine?.sheets?.[ft[1]]?.canvas; if (gHex) { g.fillStyle = gHex; g.fillRect(0, 0, w, h); } else if (shCv && shCv.width > 0) g.drawImage(shCv, 0, 0, w, h); }
        Object.values(l0).forEach(stp => {
          if (!Array.isArray(stp) || stp[0] !== '@img') return;
          const sid = stp[1], gx = Number(stp[2]) || 0, gy = Number(stp[3]) || 0, wT = Math.max(0.5, Number(stp[4]) || 4), hT = Math.max(0.5, Number(stp[5]) || 4), hex = KIT_SPLAT_HEX[sid], shCv = tmEngine?.sheets?.[sid]?.canvas;
          g.save(); g.translate(gx * sx, gy * sy); if (parseFloat(stp[7])) g.rotate(parseFloat(stp[7]) * Math.PI / 180);
          if (hex) { g.fillStyle = hex; g.beginPath(); g.ellipse(0, 0, wT * 0.5 * sx, hT * 0.5 * sy, 0, 0, Math.PI * 2); g.fill(); } else if (shCv && shCv.width > 0) g.drawImage(shCv, -wT * 0.5 * sx, -hT * 0.5 * sy, wT * sx, hT * sy);
          g.restore();
        });
      }, 1, 1, true);
    }
    mod.groundMat.map = mod._splatCache[splatKey]; mod.groundMat.needsUpdate = true;
  }
  mod.groundMesh.scale.set((bX1 - bX0) * TILE_W, (bY1 - bY0) * TILE_Z, 1); mod.groundMesh.position.set((bX0 + bX1) * 0.5 * TILE_W, -0.02, (bY0 + bY1) * 0.5 * TILE_Z); mod.groundMat.color.setHex(0xffffff);
  const customReach = mapId === 'whitecrag' || mapId === 'seerwood' || Boolean(window._rsCustomReachLandmarks && window._rsCustomReachLandmarks[mapId]);
  const x0 = Math.max(bX0, Math.floor(camX - halfCols) - 3), x1 = Math.min(bX1 - 1, Math.ceil(camX + halfCols) + 3), y0 = Math.max(bY0, Math.floor(camY - halfRows) - 3), y1 = Math.min(bY1 - 1, Math.ceil(camY + halfRows) + 3);
  let dN = 0, pilN = 0, qN = 0, wN = 0, wtN = 0, pN = 0, trN = 0, tkN = 0, cbN = 0, aoN = 0, pbN = 0;
  const skipGridWalls = (mapId === 'calderon' || mapId === 'wilds' || customReach), wallHandled = new Set();
  const hasL012 = (Object.keys(l0).length | Object.keys(l1).length | Object.keys(l2).length) > 0;
  const needCellKey = hasL012 || !skipGridWalls;
  const isGridWall = (gx, gy) => !skipGridWalls && ((tmEngine && tmEngine.getCellCollision(mapId, gx, gy) === 1) || (gy <= bY0 + 1 && (gx === bX0 || gx === bX1 - 1 || gy === bY0 || gy === bY1 - 1)));
  const pushAo = (ax, az, scX = 1.0, scZ = 1.0) => { if (!mod.aoInst || aoN >= MAX_SLABS) return; _dummy.position.set(ax, 0.015, az); _dummy.rotation.set(0, 0, 0); _dummy.scale.set(scX, 1, scZ); _dummy.updateMatrix(); mod.aoInst.setMatrixAt(aoN++, _dummy.matrix); };
  const wildsFast5 = mapId === 'wilds' && !hasL012 && !(mapObj?.collision && Object.keys(mapObj.collision).length > 0);
  if (tmEngine && !tmEngine._rsFastColGridV3 && typeof window.isStageTileBlocked === 'function') window.isStageTileBlocked(camX, camY, 0.05);
  const stepT = wildsFast5 ? 5 : 1, sy0 = wildsFast5 ? Math.ceil(y0 / 5) * 5 : y0, sx0 = wildsFast5 ? Math.ceil(x0 / 5) * 5 : x0;
  const skipCaldScan = mapId === 'calderon' && !hasL012;
  if (!skipCaldScan) for (let ty = sy0; ty <= y1; ty += stepT) for (let tx = sx0; tx <= x1; tx += stepT) {
    const key = needCellKey ? (tx + ',' + ty) : '', wx = (tx + 0.5) * TILE_W, wz = (ty + 0.5) * TILE_Z, hHash = Math.abs((tx * 37 + ty * 19) ^ (tx * 13 + ty * 7)), col = tmEngine ? tmEngine.getCellCollision(mapId, tx, ty) : 0;
    const st1 = key ? l1[key] : null, st0 = key ? l0[key] : null, isDock = Array.isArray(st1) && st1[0] === 'starter_ref_32' && st1[1] === 7 && st1[2] === 1;
    const isWater = col === 2 || (Array.isArray(st0) && st0[0] === 'starter_ref_32' && (st0[1] === 8 || st0[1] === 9) && st0[2] === 0 && !isDock);
    if (isWater && wtN < MAX_WATER) {
      _dummy.position.set(wx, -0.14, wz); _dummy.rotation.set(0, 0, 0); _dummy.scale.set(1, 1, 1); _dummy.updateMatrix(); mod.waterInst.setMatrixAt(wtN, _dummy.matrix); _col.setHex(t.water); mod.waterInst.setColorAt(wtN++, _col);
      const aboveCol = tmEngine ? tmEngine.getCellCollision(mapId, tx, ty - 1) : 0, aboveSt1 = l1[tx + ',' + (ty - 1)];
      if (aboveCol === 0 && !(Array.isArray(aboveSt1) && aboveSt1[1] === 7 && aboveSt1[2] === 1) && qN < MAX_WALLS) { _dummy.position.set(wx, 0.04, wz - TILE_Z * 0.46); _dummy.updateMatrix(); mod.quayInst.setMatrixAt(qN++, _dummy.matrix); }
      continue;
    }
    if (isDock && dN < MAX_SLABS) {
      _dummy.position.set(wx, 0.08, wz); _dummy.rotation.set(0, 0, 0); _dummy.scale.set(1, 1, 1); _dummy.updateMatrix(); mod.dockInst.setMatrixAt(dN, _dummy.matrix); _col.setHex(0xd8b48c); mod.dockInst.setColorAt(dN++, _col);
      if (wtN < MAX_WATER) { _dummy.position.set(wx, -0.16, wz); _dummy.updateMatrix(); mod.waterInst.setMatrixAt(wtN, _dummy.matrix); _col.setHex(t.water); mod.waterInst.setColorAt(wtN++, _col); }
      const nL = !l1[(tx - 1) + ',' + ty], nR = !l1[(tx + 1) + ',' + ty], nB = !l1[tx + ',' + (ty + 1)];
      if ((nL || nR || nB) && ((tx + ty) % 2 === 0) && pilN < MAX_PROPS) { _dummy.position.set(wx + (nL ? -0.78 : (nR ? 0.78 : 0)), -0.18, wz + (nB ? 0.72 : 0)); _dummy.updateMatrix(); mod.pilingInst.setMatrixAt(pilN++, _dummy.matrix); }
    }
    if (isGridWall(tx, ty) && !wallHandled.has(key) && wN < MAX_WALLS) {
      wallHandled.add(key);
      _dummy.position.set(wx, 1.32, wz); _dummy.rotation.set(0, 0, 0); _dummy.scale.set(1, 1, 1); _dummy.updateMatrix(); mod.wallInst.setMatrixAt(wN, _dummy.matrix); _col.setHex(t.wall); mod.wallInst.setColorAt(wN, _col);
      _dummy.position.set(wx, 2.94, wz); _dummy.scale.set(1, 1, 1); _dummy.updateMatrix(); mod.wallCapInst.setMatrixAt(wN++, _dummy.matrix); pushAo(wx, wz, 1.15, 1.15);
    } else if (mapId === 'wilds' && col === 0 && (tx % 5 === 0) && (ty % 5 === 0)) {
      if (!mod._wildsTrailPts) {
        const flat = [];
        for (const pts of (window.OUTER_MARCHES_LAYOUT?.dirtTrails || [])) {
          for (const p of pts) flat.push(Array.isArray(p) ? p[0] : p.x, Array.isArray(p) ? p[1] : p.y);
        }
        mod._wildsTrailPts = new Float32Array(flat);
      }
      const f = Math.abs(Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453) % 1, tp = mod._wildsTrailPts;
      let nearRoad = false;
      for (let ti = 0; ti < tp.length; ti += 2) { const dx = tp[ti] - tx, dy = tp[ti + 1] - ty; if (dx * dx + dy * dy < 49) { nearRoad = true; break; } }
      if (!nearRoad && f > 0.67 && trN < MAX_PROPS) {
        const sc = 0.95 + (f * 1.4) % 0.55, twx = wx + (f - 0.5) * 3;
        if (mod.trunkInst && tkN < MAX_PROPS) { _dummy.position.set(twx, 0.72 * sc, wz); _dummy.rotation.set(0, f * 4.1, 0); _dummy.scale.set(sc, sc, sc); _dummy.updateMatrix(); mod.trunkInst.setMatrixAt(tkN++, _dummy.matrix); }
        _dummy.position.set(twx, 2.15 * sc, wz); _dummy.rotation.set(0, f * 6.2, 0); _dummy.scale.set(sc * 1.08, sc, sc * 1.08); _dummy.updateMatrix(); mod.treeInst.setMatrixAt(trN, _dummy.matrix); _col.setHex(ty < 280 && tx > 700 ? 0x72a8b8 : 0x48884c); mod.treeInst.setColorAt(trN++, _col); pushAo(twx, wz, sc * 1.1, sc);
      } else if (!nearRoad && f < 0.21 && pN < MAX_PROPS) {
        const sc = 0.74 + (f * 3.1) % 0.68; _dummy.position.set(wx, 0.38 * sc, wz); _dummy.rotation.set(f * 2.1, f * 5.2, (f - 0.1) * 0.6); _dummy.scale.set(sc * 1.38, sc * 0.88, sc * 1.22); _dummy.updateMatrix(); mod.pillarInst.setMatrixAt(pN, _dummy.matrix); _col.setHex(((tx + ty) & 1) ? 0x7d7366 : 0x6b645c); mod.pillarInst.setColorAt(pN++, _col); pushAo(wx, wz, sc * 1.08, sc * 0.98);
      }
    } else if (!customReach && l2[key] && (!Array.isArray(l2[key]) || l2[key][0] !== '@img')) {
      if (t.tree && trN < MAX_PROPS) {
        const sc = 0.95 + (hHash % 4) * 0.14;
        if (mod.trunkInst && tkN < MAX_PROPS) { _dummy.position.set(wx, 0.72 * sc, wz); _dummy.rotation.set(0, (hHash % 5) * 0.6, 0); _dummy.scale.set(sc, sc, sc); _dummy.updateMatrix(); mod.trunkInst.setMatrixAt(tkN++, _dummy.matrix); }
        _dummy.position.set(wx, 2.15 * sc, wz); _dummy.rotation.set(0, (hHash % 7) * 0.5, 0); _dummy.scale.set(sc * 1.06, sc, sc * 1.06); _dummy.updateMatrix(); mod.treeInst.setMatrixAt(trN, _dummy.matrix); _col.setHex(t.prop); mod.treeInst.setColorAt(trN++, _col); pushAo(wx, wz, sc, sc);
      } else if (pN < MAX_PROPS) { _dummy.position.set(wx, 0.52, wz); _dummy.rotation.set(0, (hHash % 5) * 0.6, 0); _dummy.scale.set(1, 0.88, 1); _dummy.updateMatrix(); mod.pillarInst.setMatrixAt(pN, _dummy.matrix); _col.setHex(t.wall); mod.pillarInst.setColorAt(pN++, _col); pushAo(wx, wz, 0.95, 0.95); }
    }
  }
  if (mod.slabInst) mod.slabInst.count = 0;
  [[mod.dockInst, dN], [mod.pilingInst, pilN], [mod.quayInst, qN], [mod.wallInst, wN], [mod.wallCapInst, wN], [mod.waterInst, wtN], [mod.pillarInst, pN], [mod.treeInst, trN], [mod.trunkInst, tkN], [mod.cobbleInst, cbN], [mod.aoInst, aoN], [mod.pebbleInst, pbN]].forEach(([inst, cnt]) => { if (!inst) return; inst.count = cnt; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; });
  const dressKey = 'v5|' + mapId + (mapId === 'tpl_cabin' ? '|' + (st?.stage?.houseTier || 1) : '') + '|' + revTag + '|' + Object.keys(l2).length;
  if (mod._setDressMapId !== dressKey && rig) {
    mod._setDressCache = mod._setDressCache || new Map();
    if (mod.setDressGroup && mod.setDressGroup.parent === mod.group) mod.group.remove(mod.setDressGroup);
    const cachedDress = mod._setDressCache.get(dressKey);
    if (cachedDress && cachedDress.group) {
      mod._setDressCache.delete(dressKey);
      mod._setDressCache.set(dressKey, cachedDress);
      mod._setDressMapId = dressKey;
      mod.setDressGroup = cachedDress.group;
      mod.setDressGroup.visible = true;
      mod.group.add(mod.setDressGroup);
      if (mapId === 'calderon') {
        mod._calderonSectorRoofs = cachedDress.caldRoofs || [];
        mod._calderonIndRoofsGrp = cachedDress.caldIndRoofs || null;
        mod._calderonAllRoofsBatch = cachedDress.caldAllRoofs || null;
      }
      return;
    }
    if (mod._setDressCache.size >= 6) {
      const oldKey = mod._setDressCache.keys().next().value;
      const oldEntry = mod._setDressCache.get(oldKey);
      mod._setDressCache.delete(oldKey);
      if (oldEntry && oldEntry.group) {
        if (oldEntry.group.parent) oldEntry.group.parent.remove(oldEntry.group);
        oldEntry.group.traverse((ch) => { if (ch.isMesh) { if (ch.geometry?.userData?._rsOwned) { try { ch.geometry.dispose(); } catch (e) {} } if (ch.material?._rsOwnedMat) { try { ch.material.dispose(); } catch (e) {} } } });
      }
    }
    mod._setDressMapId = dressKey;
    const freshDressGrp = new THREE.Group();
    mod.setDressGroup = freshDressGrp;
    mod.group.add(freshDressGrp);
    if (tmEngine && !tmEngine._rsFastColGridV3 && typeof window.isStageTileBlocked === 'function') window.isStageTileBlocked(camX, camY, 0.05);
    if (tmEngine && typeof tmEngine.getCellCollision === 'function') tmEngine.getCellCollision(mapId, 0, 0);
    if (mod.dockTex) mod.dockTex._rsShared = true;
    if (mod.leafTex) mod.leafTex._rsShared = true;
    const stTex = Array.isArray(api.stoneTexList) ? api.stoneTexList : [];
    const mkM = (c, o = {}) => rig.makeInkMat(Object.assign({ color: c, rough: 1.0, metal: 0.0 }, o));
    const mWood = mkM(0x5c3e26, { map: mod.dockTex }), mCrate = mkM(0x7c5a3a, { map: mod.dockTex }), mIron = mkM(0x1f1c26), mStone = mkM(t.wall, { map: stTex[1] || null });
    const rugTex = api.makeInkArchTex ? api.makeInkArchTex('woven_rug', { repX: 2, repY: 4, shared: true }) : null;
    const mTrim = mkM(0x4a4d58, { map: stTex[2] || null }), mPlast = mkM(0x9a8d7e, { map: stTex[0] || null }), mRoof = mkM(0x5c2c24, { map: stTex[2] || null }), mRug = mkM(0x6e2026, { map: rugTex, rough: 0.96, metal: 0.0 });
    const mLeaf = mkM(0x365430, { map: mod.leafTex }), mGlow = new THREE.MeshBasicMaterial({ color: 0xffb84d }), mFrost = new THREE.MeshBasicMaterial({ color: 0x64b8e6 }), mVoid = new THREE.MeshBasicMaterial({ color: 0xa86ce8 });
    const buildArcSolid = (cxT, cyT, r0, r1, y0, y1, a0, a1, segs, mat, ink = 0.022) => {
      const pos = [], uvs = [], idx = [], p = (r, a, y) => [(cxT + Math.cos(a) * r) * TILE_W, y, (cyT + Math.sin(a) * r) * TILE_Z];
      const q = (A, B, C, D, top) => { const b = pos.length / 3; pos.push(...A, ...B, ...C, ...D); if (top) uvs.push(A[0] * 0.18, A[2] * 0.10, B[0] * 0.18, B[2] * 0.10, C[0] * 0.18, C[2] * 0.10, D[0] * 0.18, D[2] * 0.10); else uvs.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
      for (let i = 0; i < segs; i++) { const t0 = a0 + (a1 - a0) * (i / segs), t1 = a0 + (a1 - a0) * ((i + 1) / segs); q(p(r0, t0, y1), p(r0, t1, y1), p(r1, t1, y1), p(r1, t0, y1), true); q(p(r1, t0, y0), p(r1, t0, y1), p(r1, t1, y1), p(r1, t1, y0), false); q(p(r0, t0, y0), p(r0, t1, y0), p(r0, t1, y1), p(r0, t0, y1), false); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); rig.addG(mod.setDressGroup, g, mat, 0, 0, 0, 0, 0, 0, 1, 1, 1, ink);
    };
    const addTower = (gx, gy, h = 4.6, rad = 1.35, beaconCol = 0) => {
      const wp = api.tileToWorld(gx, gy), tg = new THREE.Group(); tg.position.set(wp.x, 0, wp.z);
      rig.addG(tg, new THREE.CylinderGeometry(rad * 0.90, rad * 1.08, h, 8), mStone, 0, h * 0.5, 0, 0, Math.PI * 0.125, 0, 1, 1, TILE_Z / TILE_W, 0.024); rig.addG(tg, new THREE.CylinderGeometry(rad * 1.10, rad * 1.02, 0.44, 8), mIron, 0, h + 0.20, 0, 0, Math.PI * 0.125, 0, 1, 1, TILE_Z / TILE_W, 0.020);
      if (beaconCol) rig.addG(tg, new THREE.OctahedronGeometry(0.46, 0), beaconCol === 0x7de4ff ? mFrost : (beaconCol === 0xc084fc ? mVoid : mGlow), 0, h + 0.92, 0, 0, 0, 0, 1, 1.25, 1, 0.016); mod.setDressGroup.add(tg);
    };
    const addBrazier = (gx, gy, yB = 0, colHex = 0xffb840) => {
      const wp = api.tileToWorld(gx, gy), bg = new THREE.Group(); bg.position.set(wp.x, yB, wp.z);
      rig.addG(bg, new THREE.CylinderGeometry(0.48, 0.64, 0.86, 8), mIron, 0, 0.43, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(bg, new THREE.ConeGeometry(0.36, 0.82, 7), colHex === 0xc084fc ? mVoid : (colHex === 0x7de4ff ? mFrost : mGlow), 0, 1.12, 0, 0, 0, 0, 1, 1, 1, 0.014); mod.setDressGroup.add(bg);
    };
    const addGatehouse = (gx, gy, horiz, colHex = 0xffdc58) => {
      const o = horiz ? [[-2.9, 0], [2.9, 0]] : [[0, -2.9], [0, 2.9]]; addTower(gx + o[0][0], gy + o[0][1], 5.0, 1.35, colHex); addTower(gx + o[1][0], gy + o[1][1], 5.0, 1.35, colHex);
      const wp = api.tileToWorld(gx, gy); rig.addG(mod.setDressGroup, new THREE.BoxGeometry(horiz ? 6.4 * TILE_W : 1.5 * TILE_W, 1.15, horiz ? 1.4 * TILE_Z : 6.4 * TILE_Z), mTrim, wp.x, 4.05, wp.z, 0, 0, 0, 1, 1, 1, 0.022);
    };
    if (mapId === 'calderon') buildCalderonColosseumAndStreets(mod, api, rig, mkM);
    else if (mapId === 'wilds') {
      const d = Math.PI / 180;
      [[-84, -6], [6, 84], [96, 174], [-174, -96]].forEach(([g0, g1]) => { buildArcSolid(600, 500, 50.0, 52.4, -0.1, 4.5, g0 * d, g1 * d, 24, mStone, 0.026); buildArcSolid(600, 500, 49.8, 52.6, 4.5, 4.95, g0 * d, g1 * d, 24, mIron, 0.020); });
      addGatehouse(600, 448, true); addGatehouse(600, 552, true); addGatehouse(548, 500, false); addGatehouse(652, 500, false);
      [[595.5, 444.5], [604.5, 444.5], [595.5, 555.5], [604.5, 555.5], [544.5, 495.5], [544.5, 504.5], [655.5, 495.5], [655.5, 504.5]].forEach(([bx, by]) => addBrazier(bx, by, 0));
      const rCols = { whitecrag: 0xff9838, frosthold: 0x7de4ff, seerwood: 0x7ef576, mariners_port: 0x38bdf8, riftway: 0xc084fc };
      (window.OUTER_MARCHES_LAYOUT?.enclosures || []).filter(e => e.id !== 'calderon').forEach(enc => {
        const w = (enc.x1 - enc.x0) * TILE_W, h = (enc.y1 - enc.y0) * TILE_Z, cxW = ((enc.x0 + enc.x1) * 0.5) * TILE_W, czW = ((enc.y0 + enc.y1) * 0.5) * TILE_Z, bCol = rCols[enc.id] || 0xffdc58, gSide = (enc.gates && enc.gates[0]) || 'S';
        const addCurtain = (bx, bz, bw, bzD) => { rig.addG(mod.setDressGroup, mod.boxUV(bw, 3.65, bzD), mStone, bx, 1.82, bz, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(mod.setDressGroup, new THREE.BoxGeometry(bw + 0.25, 0.32, bzD + 0.25), mIron, bx, 3.78, bz, 0, 0, 0, 1, 1, 1, 0.018); };
        const mx = (enc.x0 + enc.x1) * 0.5, my = (enc.y0 + enc.y1) * 0.5, gH = 2.8;
        const addSplitH = (yT, hasGate) => { if (!hasGate) { addCurtain(cxW, yT * TILE_Z, w, 1.5 * TILE_Z); return; } const lw = Math.max(0.5, (mx - gH - enc.x0) * TILE_W), rw = Math.max(0.5, (enc.x1 - (mx + gH)) * TILE_W); addCurtain((enc.x0 + mx - gH) * 0.5 * TILE_W, yT * TILE_Z, lw, 1.5 * TILE_Z); addCurtain((mx + gH + enc.x1) * 0.5 * TILE_W, yT * TILE_Z, rw, 1.5 * TILE_Z); };
        const addSplitV = (xT, hasGate) => { if (!hasGate) { addCurtain(xT * TILE_W, czW, 1.5 * TILE_W, h); return; } const th = Math.max(0.5, (my - gH - enc.y0) * TILE_Z), bh = Math.max(0.5, (enc.y1 - (my + gH)) * TILE_Z); addCurtain(xT * TILE_W, (enc.y0 + my - gH) * 0.5 * TILE_Z, 1.5 * TILE_W, th); addCurtain(xT * TILE_W, (my + gH + enc.y1) * 0.5 * TILE_Z, 1.5 * TILE_W, bh); };
        addSplitH(enc.y0 + 0.75, gSide === 'N'); addSplitH(enc.y1 - 0.75, gSide === 'S'); addSplitV(enc.x0 + 0.75, gSide === 'W'); addSplitV(enc.x1 - 0.75, gSide === 'E');
        [[enc.x0 + 0.8, enc.y0 + 0.8], [enc.x1 - 0.8, enc.y0 + 0.8], [enc.x0 + 0.8, enc.y1 - 0.8], [enc.x1 - 0.8, enc.y1 - 0.8]].forEach(([tx, ty]) => addTower(tx, ty, 4.9, 1.35, bCol));
        if (gSide === 'N' || gSide === 'S') addGatehouse(mx, gSide === 'N' ? enc.y0 + 0.6 : enc.y1 - 0.6, true, bCol); else addGatehouse(gSide === 'W' ? enc.x0 + 0.6 : enc.x1 - 0.6, my, false, bCol);
        rig.addG(mod.setDressGroup, new THREE.BoxGeometry(w * 0.46, 2.8, h * 0.40), mPlast, cxW, 2.9, czW, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(mod.setDressGroup, new THREE.ConeGeometry(w * 0.34, 2.4, 4), mRoof, cxW, 5.4, czW, 0, Math.PI * 0.25, 0, 1, 1, 0.85, 0.024);
      });
      (window.OUTER_MARCHES_LAYOUT?.dirtTrails || []).forEach((pts, ti) => {
        if (!Array.isArray(pts) || pts.length < 30) return;
        [9, 18, 27].forEach((idx, mi) => {
          const p0 = pts[idx], p1 = pts[Math.min(pts.length - 1, idx + 1)];
          const x0 = Array.isArray(p0) ? p0[0] : p0.x, y0 = Array.isArray(p0) ? p0[1] : p0.y;
          const x1 = Array.isArray(p1) ? p1[0] : p1.x, y1 = Array.isArray(p1) ? p1[1] : p1.y;
          const len = Math.hypot(x1 - x0, y1 - y0) || 1, side = (ti + mi) % 2 ? 1 : -1;
          const wp = api.tileToWorld(x0 + (-(y1 - y0) / len) * 4.4 * side, y0 + ((x1 - x0) / len) * 4.4 * side);
          const mg = new THREE.Group(); mg.position.set(wp.x, 0, wp.z);
          rig.addG(mg, new THREE.CylinderGeometry(0.55, 0.72, 1.35, 6), mStone, 0, 0.68, 0, 0, mi, 0, 1, 1, 1, 0.020);
          rig.addG(mg, new THREE.CylinderGeometry(0.08, 0.11, 2.65, 6), mIron, 0.72 * side, 1.32, 0, 0, 0, 0, 1, 1, 1, 0.014);
          rig.addG(mg, new THREE.BoxGeometry(0.32, 0.42, 0.32), mGlow, 0.72 * side, 2.68, 0, 0, 0, 0, 1, 1, 1, 0.012);
          mod.setDressGroup.add(mg);
        });
      });
    } else if (typeof buildReachTownSetDressing === 'function' && buildReachTownSetDressing(mapId, mod, api, rig, mkM, geo)) {
    } else if (['riftway', 'mariners_port', 'whitecrag', 'frosthold', 'seerwood'].includes(mapId)) {
      const mC = geo.cols || 68; [[1.5, 2.4], [mC - 1.5, 2.4]].forEach(([x, y]) => addTower(x, y, 4.4, 1.3, mapId === 'frosthold' ? 0x7de4ff : 0xffdc58)); [[mC * 0.38, 5.5], [mC * 0.62, 5.5]].forEach(([x, y]) => addBrazier(x, y, 0, mapId === 'frosthold' ? 0x7de4ff : 0xffb840));
    } else if (mapId === 'tpl_cabin') {
      if (typeof buildCabinInteriorSetDressing === 'function') buildCabinInteriorSetDressing(st, mod, api, rig, mkM, bY0);
      else { const wp = api.tileToWorld(18, bY0 + 1.6), rp = api.tileToWorld(18, 10); rig.addG(mod.setDressGroup, new THREE.BoxGeometry(2.6, 2.4, 1.1), mStone, wp.x, 1.2, wp.z, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(mod.setDressGroup, new THREE.BoxGeometry(5.2, 0.06, 4.4), mRug, rp.x, 0.03, rp.z, 0, 0, 0, 1, 1, 1, 0.012); }
    } else if (mapId === 'tpl_guild') {
      [[11.5, 4.5], [24.5, 4.5], [11.5, 13.5], [24.5, 13.5]].forEach(([x, y]) => addBrazier(x, y, 0));
      [[9.2, 6.2, 0.22], [26.8, 12.2, -0.22]].forEach(([gx, gy, rotG]) => {
        const wp = api.tileToWorld(gx, gy), gg = new THREE.Group(); gg.position.set(wp.x, 0, wp.z); gg.rotation.y = rotG;
        rig.addG(gg, new THREE.BoxGeometry(1.06, 0.68, 0.84), mCrate, 0, 0.34, 0, 0, 0, 0, 1, 1, 1, 0.018);
        rig.addG(gg, new THREE.CylinderGeometry(0.28, 0.32, 0.66, 8), mWood, 0.78, 0.33, 0.08, 0, 0, 0, 1, 1, 1, 0.016);
        rig.addG(gg, new THREE.BoxGeometry(0.22, 0.28, 0.22), mGlow, 0, 0.82, 0, 0, 0.25, 0, 1, 1, 1, 0.012);
        mod.setDressGroup.add(gg);
      });
      const rp = api.tileToWorld(18, 9.5); rig.addG(mod.setDressGroup, new THREE.BoxGeometry(4.2, 0.06, 16.0), mRug, rp.x, 0.03, rp.z, 0, 0, 0, 1, 1, 1, 0.012);
    } else if (mapId === 'tpl_dungeon_crypt') {
      const rp = api.tileToWorld(18.0, 10.2);
      const cryptRugTex = api.makeInkArchTex ? api.makeInkArchTex('woven_rug', { repX: 1, repY: 5, shared: true }) : null;
      const mCryptVelvet = mkM(0x5c1828, { map: cryptRugTex, rough: 0.96, metal: 0.0 });
      const mCryptGold = mkM(0x9a7836, { rough: 0.95, metal: 0.0 });
      rig.addG(mod.setDressGroup, new THREE.BoxGeometry(5.5, 0.055, 27.6), mCryptVelvet, rp.x, 0.028, rp.z, 0, 0, 0, 1, 1, 1, 0.014);
      [-2.42, 2.42].forEach(dx => rig.addG(mod.setDressGroup, new THREE.BoxGeometry(0.18, 0.068, 27.6), mCryptGold, rp.x + dx, 0.034, rp.z, 0, 0, 0, 1, 1, 1, 0.010));
      [-2.74, 2.74].forEach(dx => rig.addG(mod.setDressGroup, new THREE.BoxGeometry(0.14, 0.064, 27.6), mIron, rp.x + dx, 0.032, rp.z, 0, 0, 0, 1, 1, 1, 0.010));
      [-7.8, 0, 7.8].forEach(dz => {
        rig.addG(mod.setDressGroup, new THREE.BoxGeometry(4.6, 0.066, 0.22), mCryptGold, rp.x, 0.033, rp.z + dz, 0, 0, 0, 1, 1, 1, 0.008);
        rig.addG(mod.setDressGroup, new THREE.BoxGeometry(1.15, 0.072, 1.15), mTrim, rp.x, 0.036, rp.z + dz, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.008);
      });
      [[15.4, 5.6], [20.6, 5.6], [13.2, 13.6], [22.8, 13.6]].forEach(([x, y]) => addBrazier(x, y, 0, 0xc084fc));
      [[13.5, 7.6], [22.5, 7.6], [13.5, 11.8], [22.5, 11.8]].forEach(([px, py]) => {
        const wp = api.tileToWorld(px, py);
        rig.addG(mod.setDressGroup, new THREE.BoxGeometry(1.18, 0.34, 1.18), mTrim, wp.x, 0.17, wp.z, 0, 0, 0, 1, 1, 1, 0.018);
        rig.addG(mod.setDressGroup, new THREE.CylinderGeometry(0.44, 0.56, 3.35, 8), mStone, wp.x, 1.85, wp.z, 0, 0, 0, 1, 1, 1, 0.022);
        rig.addG(mod.setDressGroup, new THREE.BoxGeometry(1.24, 0.28, 1.24), mIron, wp.x, 3.62, wp.z, 0, 0, 0, 1, 1, 1, 0.018);
      });
      [[3.2, 3.4], [32.8, 3.4], [3.2, 16.6], [32.8, 16.6]].forEach(([sx, sy]) => {
        const wp = api.tileToWorld(sx, sy);
        rig.addG(mod.setDressGroup, new THREE.BoxGeometry(2.25, 0.88, 1.35), mTrim, wp.x, 0.44, wp.z, 0, 0, 0, 1, 1, 1, 0.020);
        rig.addG(mod.setDressGroup, new THREE.BoxGeometry(2.42, 0.20, 1.48), mStone, wp.x, 0.96, wp.z, 0, 0, 0, 1, 1, 1, 0.016);
      });
    } else if (mapId.startsWith('tpl_')) {
      const isAbyss = mapId.includes('abyss'), isFrost = mapId.includes('frost'), isSewer = mapId === 'tpl_sewers', isArena = mapId === 'tpl_arena', isCavern = mapId.includes('cavern');
      [[5.5, 4.5], [30.5, 4.5], [5.5, 15.5], [30.5, 15.5]].forEach(([x, y]) => addBrazier(x, y, 0, isAbyss ? 0xc084fc : (isFrost ? 0x7de4ff : 0xffb840)));
      [[3.2, 3.2], [32.8, 3.2], [3.2, 16.8], [32.8, 16.8]].forEach(([px, py], pi) => {
        const wp = api.tileToWorld(px, py);
        rig.addG(mod.setDressGroup, new THREE.CylinderGeometry(0.52, 0.64, 3.1, 8), mStone, wp.x, 1.55, wp.z, 0, 0, 0, 1, 1, 1, 0.022);
        if (isFrost || isAbyss) rig.addG(mod.setDressGroup, new THREE.OctahedronGeometry(0.52, 0), isFrost ? mFrost : mVoid, wp.x + (pi % 2 ? -1.0 : 1.0), 0.72, wp.z + 0.5, 0.2, pi, 0, 0.8, 1.7, 0.8, 0.016);
        else rig.addG(mod.setDressGroup, new THREE.DodecahedronGeometry(0.48, 0), mTrim, wp.x + (pi % 2 ? -0.9 : 0.9), 0.26, wp.z + 0.6, 0.2, pi, 0, 1.25, 0.75, 1.1, 0.016);
      });
      if (isSewer) {
        const mSludge = mkM(0x235c34, { rough: 0.95, metal: 0.0 });
        [[12.0, 2.4], [24.0, 2.4]].forEach(([gx, gy]) => {
          const wp = api.tileToWorld(gx, gy);
          rig.addG(mod.setDressGroup, new THREE.BoxGeometry(3.1, 2.45, 0.62), mStone, wp.x, 1.22, wp.z - 0.14, 0, 0, 0, 1, 1, 1, 0.020);
          rig.addG(mod.setDressGroup, new THREE.BoxGeometry(2.5, 1.95, 0.24), mIron, wp.x, 0.98, wp.z + 0.08, 0, 0, 0, 1, 1, 1, 0.016);
          [-0.9, -0.3, 0.3, 0.9].forEach(bx => rig.addG(mod.setDressGroup, new THREE.CylinderGeometry(0.08, 0.08, 1.92, 6), mTrim, wp.x + bx, 0.98, wp.z + 0.22, 0, 0, 0, 1, 1, 1, 0.012));
          rig.addG(mod.setDressGroup, new THREE.CylinderGeometry(1.15, 1.25, 0.08, 10), mSludge, wp.x, 0.04, wp.z + 1.15, 0, 0, 0, 1.15, 1, 0.72, 0.010);
        });
        const lp = api.tileToWorld(5.2, 10.0);
        const mLadGold = mkM(0xc99c42, { rough: 0.95, metal: 0.0 });
        rig.addG(mod.setDressGroup, new THREE.BoxGeometry(1.92, 0.18, 1.92), mStone, lp.x, 0.09, lp.z, 0, 0, 0, 1, 1, 1, 0.018);
        rig.addG(mod.setDressGroup, new THREE.BoxGeometry(1.42, 0.07, 1.42), mIron, lp.x, 0.18, lp.z, 0, 0, 0, 1, 1, 1, 0.012);
        [-0.40, 0.40].forEach(lx => rig.addG(mod.setDressGroup, new THREE.BoxGeometry(0.11, 3.35, 0.11), mIron, lp.x + lx, 1.72, lp.z - 0.14, -0.10, 0, 0, 1, 1, 1, 0.014));
        for (let r = 0; r < 6; r++) {
          const ry = 0.44 + r * 0.48;
          rig.addG(mod.setDressGroup, new THREE.BoxGeometry(0.86, 0.08, 0.09), r === 5 ? mLadGold : mTrim, lp.x, ry, lp.z - 0.14 - (ry - 1.72) * 0.10, 0, 0, 0, 1, 1, 1, 0.010);
        }
      } else if (isArena) {
        [[11.5, 2.35], [24.5, 2.35]].forEach(([gx, gy]) => {
          const wp = api.tileToWorld(gx, gy);
          rig.addG(mod.setDressGroup, new THREE.CylinderGeometry(0.09, 0.11, 3.6, 6), mIron, wp.x, 1.8, wp.z, 0, 0, 0, 1, 1, 1, 0.016);
          rig.addG(mod.setDressGroup, new THREE.BoxGeometry(1.55, 0.14, 0.14), mIron, wp.x, 3.45, wp.z + 0.10, 0, 0, 0, 1, 1, 1, 0.014);
          rig.addG(mod.setDressGroup, new THREE.BoxGeometry(1.25, 2.05, 0.09), mRug, wp.x, 2.38, wp.z + 0.14, 0, 0, 0, 1, 1, 1, 0.016);
        });
        [[2.8, 9.8], [33.2, 9.8]].forEach(([gx, gy]) => {
          const wp = api.tileToWorld(gx, gy);
          rig.addG(mod.setDressGroup, new THREE.BoxGeometry(0.38, 1.75, 2.35), mWood, wp.x, 0.88, wp.z, 0, 0, 0, 1, 1, 1, 0.018);
          rig.addG(mod.setDressGroup, new THREE.BoxGeometry(0.46, 0.12, 2.45), mIron, wp.x, 1.78, wp.z, 0, 0, 0, 1, 1, 1, 0.012);
          [-0.65, 0, 0.65].forEach(rz => rig.addG(mod.setDressGroup, new THREE.BoxGeometry(0.10, 1.35, 0.14), mIron, wp.x + (gx < 18 ? 0.22 : -0.22), 1.05, wp.z + rz, 0, 0, 0.14, 1, 1, 1, 0.012));
        });
      } else if (isCavern) {
        [[11.5, 2.4], [24.5, 2.4]].forEach(([gx, gy]) => {
          const wp = api.tileToWorld(gx, gy);
          [-1.1, 1.1].forEach(px => rig.addG(mod.setDressGroup, new THREE.BoxGeometry(0.32, 3.1, 0.34), mWood, wp.x + px, 1.55, wp.z, 0, 0, 0, 1, 1, 1, 0.018));
          rig.addG(mod.setDressGroup, new THREE.BoxGeometry(2.75, 0.34, 0.42), mWood, wp.x, 3.15, wp.z, 0, 0, 0, 1, 1, 1, 0.018);
        });
        [[2.7, 9.6], [33.3, 9.6]].forEach(([gx, gy], ci) => {
          const wp = api.tileToWorld(gx, gy);
          rig.addG(mod.setDressGroup, new THREE.ConeGeometry(0.72, 2.35, 6), mTrim, wp.x, 1.18, wp.z, 0.06, ci, -0.05, 1, 1, 1, 0.020);
          rig.addG(mod.setDressGroup, new THREE.OctahedronGeometry(0.42, 0), mGlow, wp.x + (ci ? -0.45 : 0.45), 0.72, wp.z + 0.42, 0.2, ci, 0.3, 0.85, 1.45, 0.85, 0.014);
        });
      } else if (isFrost) {
        [[11.5, 2.4], [24.5, 2.4]].forEach(([gx, gy], fi) => {
          const wp = api.tileToWorld(gx, gy);
          rig.addG(mod.setDressGroup, new THREE.BoxGeometry(1.35, 0.42, 1.35), mStone, wp.x, 0.21, wp.z, 0, 0, 0, 1, 1, 1, 0.018);
          rig.addG(mod.setDressGroup, new THREE.OctahedronGeometry(0.74, 0), mFrost, wp.x, 1.65, wp.z, 0, fi * 0.7, 0, 0.78, 1.95, 0.78, 0.018);
        });
        [[2.8, 10.0], [33.2, 10.0]].forEach(([gx, gy], fi) => {
          const wp = api.tileToWorld(gx, gy);
          rig.addG(mod.setDressGroup, new THREE.OctahedronGeometry(0.62, 0), mFrost, wp.x, 1.05, wp.z, 0.18, fi, -0.15, 0.8, 1.65, 0.8, 0.016);
        });
      } else if (isAbyss) {
        [[11.5, 2.4], [24.5, 2.4]].forEach(([gx, gy], ai) => {
          const wp = api.tileToWorld(gx, gy);
          rig.addG(mod.setDressGroup, new THREE.CylinderGeometry(0.42, 0.68, 3.25, 6), mIron, wp.x, 1.62, wp.z, 0, ai * 0.5, 0, 1, 1, 1, 0.022);
          rig.addG(mod.setDressGroup, new THREE.OctahedronGeometry(0.48, 0), mVoid, wp.x, 3.85, wp.z, 0, ai, 0, 0.9, 1.4, 0.9, 0.016);
        });
        [[2.8, 10.0], [33.2, 10.0]].forEach(([gx, gy]) => {
          const wp = api.tileToWorld(gx, gy);
          rig.addG(mod.setDressGroup, new THREE.CylinderGeometry(0.92, 1.02, 0.18, 10), mRug, wp.x, 0.09, wp.z, 0, 0, 0, 1, 1, 1, 0.016);
          rig.addG(mod.setDressGroup, new THREE.OctahedronGeometry(0.44, 0), mVoid, wp.x, 1.25, wp.z, 0, 0.4, 0, 0.85, 1.5, 0.85, 0.014);
        });
      }
    }
    const renderStudioMesh = (stp) => {
      if (!Array.isArray(stp) || stp[0] !== '@img' || KIT_SPLAT_HEX[stp[1]]) return;
      const sid = stp[1], gx = Number(stp[2]) || 0, gy = Number(stp[3]) || 0, wT = Math.max(0.5, Number(stp[4]) || 2), hT = Math.max(0.5, Number(stp[5]) || 2), rotY = -((parseFloat(stp[7]) || 0) * Math.PI) / 180, wp = api.tileToWorld(gx, gy), bw = wT * TILE_W, bz = hT * TILE_Z;
      if (sid === 'kit_prop_gatehouse') { addGatehouse(gx, gy, Math.abs(Math.cos(rotY)) >= 0.5); return; }
      if (sid === 'kit_prop_tower') { addTower(gx, gy, 4.6, Math.max(0.9, wT * 0.42), 0xffdc58); return; }
      if (sid === 'kit_prop_pedestal') { addBrazier(gx, gy, 0); return; }
      const sg = new THREE.Group(); sg.position.set(wp.x, 0, wp.z); sg.rotation.y = rotY; if (stp[6]) sg.scale.x = -1;
      if (sid === 'kit_wall_solid' || sid === 'kit_wall_stone' || sid === 'kit_wall_window') {
        rig.addG(sg, mod.boxUV(bw, 2.75, bz), mStone, 0, 1.38, 0, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(sg, new THREE.BoxGeometry(bw + 0.18, 0.26, bz + 0.18), mIron, 0, 2.86, 0, 0, 0, 0, 1, 1, 1, 0.018);
        if (sid === 'kit_wall_solid') { for (let mx = -bw * 0.36; mx <= bw * 0.38; mx += 1.2) rig.addG(sg, new THREE.BoxGeometry(0.55, 0.42, bz * 0.55), mTrim, mx, 3.16, 0, 0, 0, 0, 1, 1, 1, 0.016); }
        else if (sid === 'kit_wall_window') rig.addG(sg, new THREE.BoxGeometry(Math.min(bw * 0.5, 1.4), 1.0, bz + 0.14), mIron, 0, 1.55, 0, 0, 0, 0, 1, 1, 1, 0.014);
      } else if (sid === 'kit_wall_door') {
        [-bw * 0.34, bw * 0.34].forEach(px => rig.addG(sg, new THREE.BoxGeometry(bw * 0.28, 3.0, bz), mStone, px, 1.5, 0, 0, 0, 0, 1, 1, 1, 0.022));
        rig.addG(sg, new THREE.BoxGeometry(bw + 0.15, 0.72, bz + 0.12), mTrim, 0, 2.72, 0, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(sg, new THREE.BoxGeometry(bw * 0.42, 2.35, bz * 0.36), mWood, 0, 1.18, 0, 0, 0, 0, 1, 1, 1, 0.018);
      } else if (sid === 'kit_road_stairs') {
        for (let s = 0; s < 5; s++) rig.addG(sg, new THREE.BoxGeometry(bw * 0.86, (s + 1) * 0.23, bz / 5), mTrim, 0, ((s + 1) * 0.23) * 0.5, (0.4 - s * 0.2) * bz, 0, 0, 0, 1, 1, 1, 0.016);
        [-bw * 0.46, bw * 0.46].forEach(px => rig.addG(sg, new THREE.BoxGeometry(0.28, 1.35, bz), mStone, px, 0.68, 0, 0, 0, 0, 1, 1, 1, 0.018));
      } else if (sid === 'kit_road_dock') {
        rig.addG(sg, new THREE.BoxGeometry(bw, 0.24, bz), mWood, 0, 0.18, 0, 0, 0, 0, 1, 1, 1, 0.018); [[-bw * 0.42, -bz * 0.42], [bw * 0.42, -bz * 0.42], [-bw * 0.42, bz * 0.42], [bw * 0.42, bz * 0.42]].forEach(([px, pz]) => rig.addG(sg, new THREE.CylinderGeometry(0.16, 0.2, 0.85, 7), mWood, px, -0.1, pz, 0, 0, 0, 1, 1, 1, 0.014));
      } else if (sid === 'kit_prop_tree') {
        const sc = Math.max(0.7, wT / 3.0); rig.addG(sg, new THREE.CylinderGeometry(0.28 * sc, 0.42 * sc, 1.5 * sc, 7), mWood, 0, 0.75 * sc, 0, 0, 0, 0, 1, 1, 1, 0.018); [[1.9, 2.2, 1.8], [1.45, 1.9, 3.0], [0.95, 1.5, 4.0]].forEach(([r, h, y]) => rig.addG(sg, new THREE.ConeGeometry(r * sc, h * sc, 7), mLeaf, 0, y * sc, 0, 0, 0, 0, 1, 1, 1, 0.022));
      } else if (sid === 'kit_prop_bush') [[-0.45, 0.45, 0.65], [0.45, 0.45, 0.65], [0, 0.65, 0.82]].forEach(([px, py, r]) => rig.addG(sg, new THREE.DodecahedronGeometry(r * (wT / 1.6), 0), mLeaf, px, py, 0, 0, 0, 0, 1, 0.85, 1, 0.018));
      else if (sid === 'kit_prop_pillar') { rig.addG(sg, new THREE.BoxGeometry(1.36, 0.38, 1.36), mTrim, 0, 0.19, 0, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(sg, new THREE.CylinderGeometry(0.46, 0.52, 2.8, 7), mPlast, 0, 1.75, 0, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(sg, new THREE.BoxGeometry(1.44, 0.40, 1.44), mIron, 0, 3.32, 0, 0, 0, 0, 1, 1, 1, 0.020); }
      else if (sid === 'kit_prop_bench') { rig.addG(sg, new THREE.BoxGeometry(bw * 0.88, 0.24, Math.min(1.2, bz * 0.65)), mPlast, 0, 0.68, 0, 0, 0, 0, 1, 1, 1, 0.022); [-bw * 0.34, bw * 0.34].forEach(px => rig.addG(sg, new THREE.BoxGeometry(0.32, 0.62, 0.9), mIron, px, 0.31, 0, 0, 0, 0, 1, 1, 1, 0.020)); }
      else if (sid === 'kit_prop_crate') { rig.addG(sg, new THREE.BoxGeometry(bw * 0.72, 1.15, bz * 0.55), mCrate, 0, 0.58, 0, 0, 0.08, 0, 1, 1, 1, 0.024); rig.addG(sg, new THREE.BoxGeometry(bw * 0.76, 0.14, bz * 0.59), mIron, 0, 1.12, 0, 0, 0.08, 0, 1, 1, 1, 0.018); rig.addG(sg, new THREE.BoxGeometry(bw * 0.76, 0.14, bz * 0.59), mIron, 0, 0.14, 0, 0, 0.08, 0, 1, 1, 1, 0.018); }
      else if (sid === 'kit_prop_barrel') { rig.addG(sg, new THREE.CylinderGeometry(0.48, 0.54, 1.2, 8), mWood, 0, 0.6, 0, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(sg, new THREE.CylinderGeometry(0.51, 0.53, 0.12, 8), mIron, 0, 0.96, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(sg, new THREE.CylinderGeometry(0.53, 0.56, 0.12, 8), mIron, 0, 0.24, 0, 0, 0, 0, 1, 1, 1, 0.018); }
      else if (sid === 'kit_prop_fountain') { rig.addG(sg, new THREE.CylinderGeometry(bw * 0.45, bw * 0.50, 0.72, 8), mStone, 0, 0.36, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W * 0.72, 0.026); rig.addG(sg, new THREE.CylinderGeometry(bw * 0.38, bw * 0.38, 0.12, 8), mFrost, 0, 0.66, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W * 0.72, 0.012); rig.addG(sg, new THREE.CylinderGeometry(0.32, 0.44, 1.85, 7), mIron, 0, 1.35, 0, 0, 0, 0, 1, 1, 1, 0.022); }
      else if (sid === 'kit_prop_signpost') { rig.addG(sg, new THREE.CylinderGeometry(0.12, 0.16, 2.2, 6), mIron, 0, 1.1, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(sg, new THREE.BoxGeometry(1.62, 0.48, 0.18), mCrate, 0.24, 1.78, 0, 0, 0.15, 0, 1, 1, 1, 0.022); rig.addG(sg, new THREE.BoxGeometry(1.36, 0.34, 0.22), mTrim, -0.14, 1.24, 0, 0, -0.22, 0, 1, 1, 1, 0.020); }
      else {
        const shCv = tmEngine?.sheets?.[sid]?.canvas; if (shCv && shCv.width > 0) {
          if (!mod._customPropTex) mod._customPropTex = {}; if (!mod._customPropTex[sid]) { const tx = new THREE.CanvasTexture(shCv); tx.encoding = THREE.sRGBEncoding; tx.anisotropy = 1; tx._rsShared = true; mod._customPropTex[sid] = tx; }
          const pGeo = new THREE.PlaneGeometry(bw, hT * 2.1); pGeo.userData._rsOwned = true; const pMat = new THREE.MeshBasicMaterial({ map: mod._customPropTex[sid], transparent: true, alphaTest: 0.12, side: THREE.DoubleSide }); pMat._rsOwnedMat = true; const pm = new THREE.Mesh(pGeo, pMat); pm.position.set(0, hT * 1.05, 0); pm.rotation.x = -0.42; sg.add(pm);
        }
      }
      if (sg.children.length) mod.setDressGroup.add(sg);
    };
    Object.values(l1).forEach(renderStudioMesh); Object.values(l2).forEach(renderStudioMesh);
    if (mod._setDressCache) {
      mod._setDressCache.set(dressKey, {
        group: mod.setDressGroup,
        caldRoofs: mapId === 'calderon' ? mod._calderonSectorRoofs : null,
        caldIndRoofs: mapId === 'calderon' ? mod._calderonIndRoofsGrp : null,
        caldAllRoofs: mapId === 'calderon' ? mod._calderonAllRoofsBatch : null
      });
    }
  }
}

function renderMapDrivenFrame(st, theme, geoIn) {
  const api = window.RS25D; if (!api || !api.isReady()) return; const tStart = performance.now(); if (!api._v8CleanInit) { api._v8CleanInit = true;
    const vig = document.getElementById('rs25dVig'); if (vig) vig.style.display = 'none'; if (api.scene && api.scene.environment) { try { api.scene.environment.dispose(); } catch (e) {} api.scene.environment = null; }
    if (api._propGroup) { while (api._propGroup.children.length) api._propGroup.remove(api._propGroup.children[0]); api._propGroup.visible = false; }
    if (api._slabGrid) { while (api._slabGrid.children.length) api._slabGrid.remove(api._slabGrid.children[0]); api._slabGrid.visible = false; } if (api._keyLight) api._keyLight.castShadow = false;
    if (api.renderer) { const _cEl = api.renderer.domElement, _cw = _cEl ? (_cEl.clientWidth || 960) : 960, _ch = _cEl ? (_cEl.clientHeight || 540) : 540, _sc = (_cw * _ch > 380000) ? Math.max(0.60, Math.min(1, Math.sqrt(380000 / (_cw * _ch)))) : 1; api.renderer.setPixelRatio(_sc); api.renderer.shadowMap.enabled = false; api.renderer.shadowMap.autoUpdate = false; api.renderer.toneMapping = THREE.NoToneMapping; api.renderer.outputEncoding = THREE.sRGBEncoding; }
    if (api.makeInkArchTex && !api.makeInkArchTex._v7Cached) { const rawArch = api.makeInkArchTex; api._archTexCache = api._archTexCache || {};
    const cachedArch = (kind, opts) => { const o = opts || {}, k = kind + '|' + (o.plaster || '') + '|' + (o.beam || '') + '|' + (o.colA || '') + '|' + (o.colB || '') + '|' + (o.repX || 1) + '|' + (o.repY || 1); const tx = api._archTexCache[k] || (api._archTexCache[k] = rawArch(kind, o)); if (tx) tx._rsShared = true; return tx; };
    cachedArch._v7Cached = true; api.makeInkArchTex = cachedArch; } const c2dEl = document.getElementById('stageCanvas'), c2d = c2dEl ? c2dEl.getContext('2d') : null; if (c2d && !c2d._rsNoBlurPatched) {
    c2d._rsNoBlurPatched = true; try { Object.defineProperty(c2d, 'shadowBlur', { get: () => 0, set: () => {}, configurable: true }); } catch (e) {} const rawFillRect = c2d.fillRect.bind(c2d);
    c2d.fillRect = (x, y, w, h) => ((x === 0 && y === 0 && c2dEl && w >= c2dEl.width && h >= c2dEl.height && typeof state !== 'undefined' && state.charCreated) ? undefined : rawFillRect(x, y, w, h)); } }
  if (!mod.ready) initMapLayer(); if (!mod._waterTimeU) mod._waterTimeU = { value: 0.0 }; mod._waterTimeU.value = (tStart * 0.001) % 3600; window._rsBatchStaticRef = batchStaticGroup25D;
  if (!window.batchRS25DStaticGroup) window.batchRS25DStaticGroup = (grp) => { if (grp && !grp.userData?._rsBatched) batchStaticGroup25D(grp); };
  if (mod._floorAtlasCache && !mod._v14SunsetAtlasCleared) { mod._v14SunsetAtlasCleared = true; Object.values(mod._floorAtlasCache).forEach((atl) => { if (!atl) return; ['ground', 'road', 'accent'].forEach((k) => { try { if (atl[k] && typeof atl[k].dispose === 'function') atl[k].dispose(); } catch (e) {} }); }); mod._floorAtlasCache = {}; mod._lastFastFloorKey = ''; } if (!mod._stdInstSyncedV10) { mod._stdInstSyncedV10 = true;
    [mod.dockTex, mod.leafTex, mod.waterTex, mod.groundTex].forEach((tx) => { if (tx) tx.anisotropy = 1; });
    [mod.dockInst, mod.pilingInst, mod.quayInst, mod.wallInst, mod.wallCapInst, mod.pillarInst, mod.trunkInst, mod.treeInst].forEach((inst) => {
    if (!inst || !inst.material) return; inst.castShadow = inst.receiveShadow = false; if (!inst.material._v12Lambert) {
    const oldM = inst.material, lm = new THREE.MeshLambertMaterial({ color: oldM.color ? oldM.color.getHex() : 0xffffff, map: oldM.map || null, side: oldM.side });
    if (lm.map) lm.map.anisotropy = 1; api.applyBorderlandsShader(lm, { cel: 0.86, crease: 0.50 }); lm._v12Lambert = true; inst.material = lm; } }); if (mod.waterInst) {
    mod.waterInst.position.y = 0.145; mod.waterInst.castShadow = false; mod.waterInst.receiveShadow = false; const wMat = new THREE.MeshBasicMaterial({ color: 0x161c2c });
    wMat.customProgramCacheKey = () => 'rs_bl_water_sunset_v15'; wMat.onBeforeCompile = (sh) => { sh.uniforms.uRsWaterTime = mod._waterTimeU;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uRsWaterTime;\nvarying vec2 vRsWaterXZ;').replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 rsWPos = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            rsWPos = instanceMatrix * rsWPos;
          #endif
          rsWPos = modelMatrix * rsWPos; vRsWaterXZ = rsWPos.xz;`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRsWaterTime;\nvarying vec2 vRsWaterXZ;').replace('#include <color_fragment>', `#include <color_fragment>
          vec2 wp = vRsWaterXZ; float t = uRsWaterTime * 0.16;
          float r = sin(wp.x * 0.32 + wp.y * 0.58 + t) * 0.55 + cos(wp.x * 0.18 - wp.y * 0.42 - t * 0.8) * 0.45;
          vec3 wCol = mix(vec3(0.05, 0.06, 0.12), vec3(0.11, 0.13, 0.21), smoothstep(-0.18, 0.22, r));
          float glint = smoothstep(0.72, 0.88, r);
          diffuseColor.rgb = mix(wCol, vec3(0.86, 0.42, 0.22), glint * 0.55);`);
      }; mod.waterInst.material = wMat; } } if (mod.groundMesh && !mod.groundMesh._v5FastHook && mod.groundMesh.onBeforeRender) { const origOBR = mod.groundMesh.onBeforeRender; mod.groundMesh._v5FastHook = true;
    mod.groundMesh.onBeforeRender = function () { const s0 = typeof state !== 'undefined' ? state : null;
    const curKey = s0?.stage ? (s0.stage.mode + ':' + (s0.stage.estateBiome || s0.stage.kingdomId || '') + ':' + (s0.stage.houseTier || 1) + ':' + (window._rsStudioWorldRev || 0)) : '';
    if (curKey && curKey === mod._lastFastFloorKey) return; mod._lastFastFloorKey = curKey; origOBR.apply(this, arguments); if (mod.groundMat?.map) mod.groundMat.map.anisotropy = 1; }; }
  if (mod.groundMat && !mod.groundMat._v7StdFloor) { mod.groundMat._v7StdFloor = true; mod._floorCustomU = { value: 0.0 }; const origOBC = mod.groundMat.onBeforeCompile; mod.groundMat.bumpMap = null;
    mod.groundMat.customProgramCacheKey = () => 'rs_bl_std_floor_v15'; mod.groundMat.onBeforeCompile = (sh) => { if (origOBC) origOBC(sh); sh.uniforms.uRsCustomSplat = mod._floorCustomU;
    ['uRsGroundTex', 'uRsRoadTex', 'uRsAccentTex', 'uRsZoneMask'].forEach((u) => { const tx = sh.uniforms[u]?.value; if (tx) tx.anisotropy = 1; });
    if (sh.uniforms.uRsTileScale) sh.uniforms.uRsTileScale.value.set(1 / 6.4, 1 / 6.4); sh.fragmentShader = sh.fragmentShader
    .replace('pow(max(c, vec3(0.0)), vec3(2.2))', '(c * c)')
    .replace('uniform vec4 uRsCircleClip;', 'uniform vec4 uRsCircleClip; uniform float uRsCustomSplat;')
    .replace(/vec3 rsGnd =[\s\S]*?diffuseColor\.rgb =[^;]+;/,
          `vec3 rsMsk = texture2D(uRsZoneMask, vUv).rgb;
          float wRd = smoothstep(0.32, 0.68, rsMsk.r), wAcc = smoothstep(0.28, 0.72, rsMsk.g) * (1.0 - wRd);
          vec3 rsPure;
          if (wRd > 0.99) { rsPure = rsSrgbToLin(texture2D(uRsRoadTex, rsUv).rgb); }
          else if (wRd < 0.01 && wAcc < 0.01) { rsPure = rsSrgbToLin(texture2D(uRsGroundTex, rsUv).rgb); }
          else { float wGnd = max(0.0, 1.0 - wRd - wAcc), rsCurbR = exp(-pow((rsMsk.r - 0.50) * 15.0, 2.0)), rsCurbG = exp(-pow((rsMsk.g - 0.50) * 15.0, 2.0)) * (1.0 - wRd), rsCurb = 1.0 - min(0.86, rsCurbR * 0.80 + rsCurbG * 0.72); rsPure = (rsSrgbToLin(texture2D(uRsGroundTex, rsUv).rgb) * wGnd + rsSrgbToLin(texture2D(uRsRoadTex, rsUv).rgb) * wRd + rsSrgbToLin(texture2D(uRsAccentTex, rsUv).rgb) * wAcc) * rsCurb; }
          float rsMacro = sin(vUv.x * 29.0 + sin(vUv.y * 17.0) * 1.4) * cos(vUv.y * 23.0 - cos(vUv.x * 19.0) * 1.3);
          rsPure *= (0.91 + 0.07 * step(-0.22, rsMacro) + 0.07 * step(0.30, rsMacro));
          diffuseColor.rgb = mix(rsPure, diffuseColor.rgb * rsPure * 1.12, uRsCustomSplat);`);
    }; mod.groundMat.needsUpdate = true; } const cnv = (mod._cnvEl && mod._cnvEl.isConnected) ? mod._cnvEl : (mod._cnvEl = document.getElementById('stageCanvas')), W = cnv ? cnv.width : 800, H = cnv ? cnv.height : 450, now = tStart;
  const cssW = Math.max(320, W), cssH = Math.max(180, H);
  if (cssW !== api._lastW || cssH !== api._lastH) { const _rSc = (cssW * cssH > 380000) ? Math.max(0.60, Math.min(1, Math.sqrt(380000 / (cssW * cssH)))) : 1; api.renderer.setPixelRatio(_rSc); api.renderer.setSize(cssW, cssH, false); api._lastW = cssW; api._lastH = cssH; if (api.renderer.domElement) { api.renderer.domElement.style.width = '100%'; api.renderer.domElement.style.height = '100%'; } }
  const geo = geoIn || (typeof getStageMapGeometry === 'function' ? getStageMapGeometry() : { tilePx: 64, cols: 36, rows: 20, defaultSpawn: { x: 18, y: 10 }, mapId: 'whitecrag' });
  const tilePx = geo.tilePx || 64, zoom = (st && st.stage && Number.isFinite(st.stage.zoom)) ? Math.max(0.55, Math.min(2.25, st.stage.zoom)) : 1.0;
  const camTilePx = Math.max(54, tilePx), visWorldH = H / Math.max(12, (camTilePx * zoom) / TILE_W); const pt = (st && st.stage && st.stage.playerTile) ? st.stage.playerTile : (geo.defaultSpawn || { x: 18, y: 10 });
  const aa = st?.stage?._agiAnim; let agiHeroY = null, agiTiltZ = 0; if (aa && !aa.done && (!aa.expectedMode || aa.expectedMode === st?.stage?.mode)) { const rawT = Math.max(0, Math.min(1, (now - (Number(aa.startMs) || now)) / Math.max(120, Number(aa.durMs) || 600)));
    let gxNow = aa.toGx, gyNow = aa.toGy, yNow = aa.toY, dxT = aa.toGx - aa.fromGx, dyT = aa.toGy - aa.fromGy; if (aa.obsType === 'climb') {
    if (rawT < 0.72) { const u = rawT / 0.72; gxNow = aa.fromGx + dxT * u * 0.62; gyNow = aa.fromGy + dyT * u * 0.62; yNow = aa.fromY + (aa.midY - aa.fromY) * u; }
    else { const v = (rawT - 0.72) / 0.28; gxNow = aa.fromGx + dxT * (0.62 + 0.38 * v); gyNow = aa.fromGy + dyT * (0.62 + 0.38 * v); yNow = aa.midY + Math.sin(Math.PI * v) * 0.28; } } else if (aa.isLapEnd) {
    if (rawT < 0.66) { const u = rawT / 0.66; gxNow = aa.fromGx + (aa.midGx - aa.fromGx) * u; gyNow = aa.fromGy + (aa.midGy - aa.fromGy) * u; yNow = aa.fromY + (aa.midY - aa.fromY) * u + 0.14 + (aa.obsType === 'tightrope' || aa.obsType === 'beam' ? 0 : Math.sin(Math.PI * u) * 0.65); dxT = aa.midGx - aa.fromGx; dyT = aa.midGy - aa.fromGy; }
    else { const v = (rawT - 0.66) / 0.34; gxNow = aa.midGx + (aa.toGx - aa.midGx) * v; gyNow = aa.midGy + (aa.toGy - aa.midGy) * v; yNow = aa.midY * (1 - v) + Math.sin(Math.PI * v) * 1.15; dxT = aa.toGx - aa.midGx; dyT = aa.toGy - aa.midGy; }
    } else { const isWalkSpan = aa.obsType === 'tightrope' || aa.obsType === 'beam', e = isWalkSpan ? rawT : (rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) * 0.5);
    gxNow = aa.fromGx + dxT * e; gyNow = aa.fromGy + dyT * e;
    yNow = aa.fromY + (aa.toY - aa.fromY) * e + 0.14 + (isWalkSpan ? 0 : (aa.obsType === 'swing' || aa.obsType === 'chain' ? -Math.sin(Math.PI * rawT) * 0.36 : Math.sin(Math.PI * rawT) * 1.05));
    if (isWalkSpan) agiTiltZ = Math.sin(rawT * Math.PI * 6) * 0.08; } const dLen = Math.hypot(dxT, dyT) || 1; if (Number.isFinite(gxNow) && Number.isFinite(gyNow)) { pt.x = gxNow; pt.y = gyNow; pt.tx = gxNow + (dxT / dLen) * 0.42; pt.ty = gyNow + (dyT / dLen) * 0.42; }
    aa.lastSetTx = pt.tx; aa.lastSetTy = pt.ty; st.stage.rooftopElevY = yNow; agiHeroY = yNow; }
  const halfColsVis = Math.min(geo.cols * 0.5, (W * 0.56) / (camTilePx * zoom)), halfRowsVis = Math.min(geo.rows * 0.5, (H * 0.56) / (camTilePx * zoom));
  const safePtX = Number.isFinite(pt.x) ? pt.x : (geo.defaultSpawn?.x || 18), safePtY = Number.isFinite(pt.y) ? pt.y : (geo.defaultSpawn?.y || 10);
  const camX = halfColsVis >= geo.cols * 0.5 ? geo.cols * 0.5 : Math.max(halfColsVis, Math.min(geo.cols - halfColsVis, safePtX));
  const camY = halfRowsVis >= geo.rows * 0.5 ? geo.rows * 0.5 : Math.max(halfRowsVis, Math.min(geo.rows - halfRowsVis, safePtY)); const tmEngine = window.RS_THREE_LAYER_MAP_ENGINE || null;
  const mapId = geo.mapId || (tmEngine ? tmEngine.resolveStageMapId(st?.stage?.mode || 'home', st?.stage?.estateBiome || 'whitecrag') : 'whitecrag'); const mapObj = tmEngine ? tmEngine.getOrInitMap(mapId) : null;
  const studioRev = (window._rsStudioWorldRev || 0) + ':' + ((mapObj && mapObj._studioRev) || 0) + ':' + ((mapObj && mapObj._splatRev) || 0) + ':' + (window.RS25D_RIG ? 'r1' : 'r0');
  if (mod._floorCustomU && mod._floorCustomSig !== mapId + ':' + studioRev) { mod._floorCustomSig = mapId + ':' + studioRev; let hasCust = Array.isArray(mapObj?.fillTile) && mapObj.fillTile[0] === '@ground';
    if (!hasCust && mapObj?.layer0) { for (const k in mapObj.layer0) { const v = mapObj.layer0[k]; if (Array.isArray(v) && v[0] === '@img') { hasCust = true; break; } } } mod._floorCustomU.value = hasCust ? 1.0 : 0.0; }
  if (!mod._wildsColRegistered && typeof window.register25DObstacleList === 'function') { mod._wildsColRegistered = true; const wildsWalls = [], d = Math.PI / 180;
    [[-84, -6], [6, 84], [96, 174], [-174, -96]].forEach(([g0, g1]) => { for (let a = g0; a <= g1; a += 3.5) wildsWalls.push({ gx: 600 + Math.cos(a * d) * 51.2, gy: 500 + Math.sin(a * d) * 51.2, r: 1.35 }); });
    (window.OUTER_MARCHES_LAYOUT?.enclosures || []).filter((e) => e.id !== 'calderon').forEach((enc) => { const gSide = (enc.gates && enc.gates[0]) || 'S', mx = (enc.x0 + enc.x1) * 0.5, my = (enc.y0 + enc.y1) * 0.5;
    for (let x = enc.x0; x <= enc.x1; x += 1.5) { if (!(gSide === 'N' && Math.abs(x - mx) < 2.6)) wildsWalls.push({ gx: x, gy: enc.y0 + 0.75, r: 0.85 }); if (!(gSide === 'S' && Math.abs(x - mx) < 2.6)) wildsWalls.push({ gx: x, gy: enc.y1 - 0.75, r: 0.85 }); }
    for (let y = enc.y0; y <= enc.y1; y += 1.5) { if (!(gSide === 'W' && Math.abs(y - my) < 2.6)) wildsWalls.push({ gx: enc.x0 + 0.75, gy: y, r: 0.85 }); if (!(gSide === 'E' && Math.abs(y - my) < 2.6)) wildsWalls.push({ gx: enc.x1 - 0.75, gy: y, r: 0.85 }); }
    }); window.register25DObstacleList('wilds', wildsWalls, (cx, cy) => { const out = [], xS = Math.max(5, Math.floor((cx * 4 - 2) / 5) * 5), xE = Math.min(1195, Math.ceil(((cx + 1) * 4 + 2) / 5) * 5);
    const yS = Math.max(5, Math.floor((cy * 4 - 2) / 5) * 5), yE = Math.min(995, Math.ceil(((cy + 1) * 4 + 2) / 5) * 5);
    if (!mod._wildsTrailPts) {
      const flat = [];
      for (const pts of (window.OUTER_MARCHES_LAYOUT?.dirtTrails || [])) {
        for (const p of pts) flat.push(Array.isArray(p) ? p[0] : p.x, Array.isArray(p) ? p[1] : p.y);
      }
      mod._wildsTrailPts = new Float32Array(flat);
    }
    const tp = mod._wildsTrailPts, encs = window.OUTER_MARCHES_LAYOUT?.enclosures || []; for (let ty = yS; ty <= yE; ty += 5) for (let tx = xS; tx <= xE; tx += 5) {
    const f = Math.abs(Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453) % 1; if (f >= 0.21 && f <= 0.67) continue;
    if (encs.some((e) => e.shape === 'circle' ? Math.hypot(tx - e.cx, ty - e.cy) < e.r + 4 : (tx >= e.x0 - 3 && tx <= e.x1 + 3 && ty >= e.y0 - 3 && ty <= e.y1 + 3))) continue;
    let nearTrail = false;
    for (let ti = 0; ti < tp.length; ti += 2) { const dx = tp[ti] - tx, dy = tp[ti + 1] - ty; if (dx * dx + dy * dy < 49) { nearTrail = true; break; } }
    if (nearTrail) continue;
    if (f > 0.67) out.push({ gx: tx + 0.5 + (f - 0.5) * 1.5, gy: ty + 0.5, r: 0.58 }); else { const sc = 0.72 + (f * 3.1) % 0.65; out.push({ gx: tx + 0.5, gy: ty + 0.5, r: +(0.78 * sc).toFixed(2) }); } } return out; });
  } const smallMap = geo.cols <= 140 && geo.rows <= 140;
  const rebuildKey = mapId + '|' + (smallMap ? 'full' : (Math.round(camX / 18) + ':' + Math.round(camY / 18) + ':' + Math.round(halfColsVis))) + '|' + (st?.stage?.houseTier || 1) + '|' + studioRev;
  if (rebuildKey !== mod._lastKey) { const mapChanged = mod._lastMapId !== mapId; mod._lastKey = rebuildKey; mod._lastMapId = mapId; if (mapChanged) { mod._smoothCamY = null; mod._sweepLeft = 3; } const padC = smallMap ? geo.cols : (halfColsVis + 22), padR = smallMap ? geo.rows : (halfRowsVis + 22);
    const prevPlanarKey = mod._planarKey;
    const cX = smallMap ? geo.cols * 0.5 : camX, cY = smallMap ? geo.rows * 0.5 : camY; rebuildVisibleChunks(st, geo, mapId, mapObj, tmEngine, cX, cY, padC, padR); mod._planarKey = mod._setDressMapId;
    const dressChanged = mapChanged || prevPlanarKey !== mod._setDressMapId || !mod.setDressGroup?.userData?._rsBatched;
    if (mod.setDressGroup && !mod.setDressGroup.userData?._rsBatched) batchStaticGroup25D(mod.setDressGroup);
    if (mod.setDressGroup && dressChanged) { mod.setDressGroup.userData._rsMatrixFrozen = false; }
    if (mod.setDressGroup && dressChanged && !mod.setDressGroup.userData?._rsMatrixFrozen) { mod.setDressGroup.userData._rsMatrixFrozen = true; mod.setDressGroup.traverse((nd) => { if (nd.isMesh && !nd.userData?._rsKeepDyn && !nd.userData?.bob && !nd.userData?.spin && !nd.userData?.flicker && !nd.userData?.anim) { nd.updateMatrix(); nd.matrixAutoUpdate = false; } }); mod.setDressGroup.updateMatrixWorld(true); }
    [mod.groundMesh, mod.dockInst, mod.pilingInst, mod.quayInst, mod.wallInst, mod.wallCapInst, mod.pillarInst, mod.trunkInst, mod.treeInst, mod.waterInst].forEach((stM) => { if (stM) { stM.updateMatrix(); stM.matrixAutoUpdate = false; stM.updateMatrixWorld(true); } }); } const cwx = camX * TILE_W, cwz = camY * TILE_Z;
  let heroY = agiHeroY !== null ? agiHeroY : (typeof window.getRS25DSurfaceY === 'function' ? window.getRS25DSurfaceY(safePtX, safePtY) : 0);
  if (agiHeroY === null && st?.stage?.onRooftop) heroY = Math.max(heroY, st?.stage?.rooftopElevY || 3.1); if (!Number.isFinite(heroY)) heroY = 0; mod._lastHeroY = heroY; const pwx = safePtX * TILE_W, pwz = safePtY * TILE_Z;
  if (api.heroGroup) { api.heroGroup.position.set(pwx, heroY, pwz); api.heroGroup.rotation.z = agiTiltZ; }
  const dist = (visWorldH * 0.5) / Math.tan((17 * Math.PI) / 180), hyp = Math.hypot(CAM_Y, CAM_DZ), uY = CAM_Y / hyp, uZ = CAM_DZ / hyp;
  const lookZ = cwz - (visWorldH * 0.04) / Math.max(0.3, uY), wantAspect = Math.max(0.25, W / Math.max(1, H));
  if (api.camera.fov !== 34 || Math.abs(api.camera.aspect - wantAspect) > 0.002) { api.camera.fov = 34; api.camera.aspect = wantAspect; api.camera.updateProjectionMatrix(); }
  const targetCamY = heroY * 0.45;
  mod._smoothCamY = (mod._smoothCamY === null || !Number.isFinite(mod._smoothCamY)) ? targetCamY : (mod._smoothCamY + (targetCamY - mod._smoothCamY) * 0.14);
  api.camera.position.set(cwx, mod._smoothCamY + dist * uY, lookZ + dist * uZ); api.camera.lookAt(cwx, mod._smoothCamY, lookZ);
  api.camera.updateMatrixWorld();
  if (api._keyLight) { api._keyLight.position.set(cwx - 28, 11.5, cwz - 16); if (api._keyLight.target) api._keyLight.target.position.set(cwx, 0, cwz); }
  const _tHk0 = performance.now();
  const _hkList = Array.isArray(api._onRenderHooks) ? api._onRenderHooks : [];
  for (let i = 0; i < _hkList.length; i++) { try { _hkList[i](st, now, pwx, pwz, geo); } catch (e) {} }
  const _fpM = window._rsFramePhaseMs || (window._rsFramePhaseMs = { stageJsMs: 0, hooksMs: 0, glRenderMs: 0, terrain25dMs: 0, queueMs: 0 });
  _fpM.hooksMs = +(performance.now() - _tHk0).toFixed(2);
  if (mod._sweepLeft > 0) { mod._sweepLeft--; const deadL = []; api.scene.traverse((nd) => { if (nd.isPointLight || nd.isSpotLight) deadL.push(nd); }); deadL.forEach((lt) => { lt.visible = false; lt.intensity = 0; if (lt.parent) lt.parent.remove(lt); }); }
  const _tGl0 = performance.now(); if (!api._contextLost) api.renderer.render(api.scene, api.camera); _fpM.glRenderMs = +(performance.now() - _tGl0).toFixed(2); const rInfo = api.renderer.info?.render || {}; const fMs = Math.max(0.05, performance.now() - tStart); if (!api._frameMsBuf) { api._frameMsBuf = new Float32Array(60); api._frameMsTmp = new Float32Array(60); api._frameMsIdx = 0; api._frameMsCnt = 0; } api._frameMsBuf[api._frameMsIdx] = fMs; api._frameMsIdx = (api._frameMsIdx + 1) % 60; if (api._frameMsCnt < 60) api._frameMsCnt++; const ps = api._perfStats || (api._perfStats = { dc: 0, tri: 0, frameMs: 0, p95Ms: 0, frames: 0, at: 0 }); ps.dc = rInfo.calls || 0; ps.tri = rInfo.triangles || 0; ps.frameMs = +fMs.toFixed(2); ps.frames++; ps.at = Date.now(); if (ps.frames <= 5 || (ps.frames % 15) === 0) { const n = api._frameMsCnt, tmp = api._frameMsTmp; for (let i = 0; i < n; i++) tmp[i] = api._frameMsBuf[i]; tmp.subarray(0, n).sort(); ps.p95Ms = +(tmp[Math.min(n - 1, Math.floor(n * 0.95))] || fMs).toFixed(2); } }

  mod.init = initMapLayer;
  window.RS25D_MAP = mod;
  if (window.RS25D && window.RS25D.isReady()) initMapLayer();
  setTimeout(() => {
    try {
      const a = window.RS25D;
      if (a && a.isReady() && !(a.renderer.info?.render?.calls > 0) && typeof state !== 'undefined' && state?.charCreated) renderMapDrivenFrame(state, null, null);
    } catch (e) {
      mod._lastKey = ''; mod._setDressMapId = '';
      console.error('[RS25D_MAP warmup]', e);
    }
  }, 450);
})();

function buildRS25DFloorAtlas(mapId, mkTex) {
  mapId = String(mapId || 'calderon');
  let seed = 2166136261; for (let i = 0; i < mapId.length; i++) seed = Math.imul(seed ^ mapId.charCodeAt(i), 16777619) >>> 0; seed = ((seed >>> 0) % 2147483646) + 1;
  const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; const S = 512, wrap = (g, fn, x0, y0, x1, y1) => {
    const hasB = x0 !== undefined;
    const minOx = hasB ? (x1 > S ? -S : 0) : -S, maxOx = hasB ? (x0 < 0 ? S : 0) : S;
    const minOy = hasB ? (y1 > S ? -S : 0) : -S, maxOy = hasB ? (y0 < 0 ? S : 0) : S;
    for (let oy = minOy; oy <= maxOy; oy += S) for (let ox = minOx; ox <= maxOx; ox += S) { if (ox === 0 && oy === 0) fn(); else { g.save(); g.translate(ox, oy); fn(); g.restore(); } } }; const ink = (g, x0, y0, x1, y1, lw, col = '#171321') => {
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) * 0.5 + (rnd() - 0.5) * 1.9, (y0 + y1) * 0.5 + (rnd() - 0.5) * 1.9, x1, y1); g.stroke(); };
  const hatch = (g, x, y, n, len, ang = -2.35, col = 'rgba(15,11,22,0.42)') => { const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len, px = -Math.sin(ang) * 4.0, py = Math.cos(ang) * 4.0;
    g.strokeStyle = col; g.lineWidth = 1.45; for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(x + px * i, y + py * i); g.lineTo(x + px * i + dx, y + py * i + dy); g.stroke(); } };
  const mkAshlar = (rows, cols, tones, mortar, hiCol, inlayCol) => mkTex(S, S, (g) => { const rh = S / rows, cw = S / cols; g.fillStyle = mortar; g.fillRect(0, 0, S, S); g.lineCap = 'round'; g.lineJoin = 'round';
    for (let r = 0; r < rows; r++) { const off = (r % 2) * (cw * 0.5), y = r * rh, xs = []; for (let c = 0; c <= cols; c++) xs.push(c === 0 || c === cols ? c * cw : c * cw + (rnd() - 0.5) * 8);
    for (let c = 0; c < cols; c++) { const bx = off + xs[c], bw = xs[c + 1] - xs[c], pad = 1.6, fill = tones[(r * 3 + c + (rnd() < 0.4 ? 1 : 0)) % tones.length];
    const doH = rnd() < 0.62, hN = 2 + Math.floor(rnd() * 3), showInlay = inlayCol && (r % 2 === 0) && (c % 2 === 0); const doCrack = rnd() < 0.24; wrap(g, () => {
    g.fillStyle = fill; g.fillRect(bx + pad, y + pad, bw - pad * 2, rh - pad * 2);
    g.fillStyle = hiCol; g.fillRect(bx + pad + 0.5, y + pad + 0.5, bw - pad * 2 - 1, 2.8); g.fillRect(bx + pad + 0.5, y + pad + 0.5, 2.5, rh - pad * 2 - 1);
    g.fillStyle = 'rgba(14,10,20,0.26)'; g.fillRect(bx + pad + 1, y + rh - pad - 3.2, bw - pad * 2 - 2, 3.0); ink(g, bx, y, bx + bw, y, 2.9, mortar); ink(g, bx, y, bx, y + rh, 2.7, mortar);
    if (doH) hatch(g, bx + bw - 18, y + rh - 9, hN, 7.5);
    if (doCrack) { ink(g, bx + bw * 0.26, y + pad, bx + bw * 0.43, y + rh * 0.48, 1.5, 'rgba(14,10,22,0.68)'); ink(g, bx + bw * 0.43, y + rh * 0.48, bx + bw * 0.62, y + rh * 0.72, 1.15, 'rgba(14,10,22,0.52)'); }
    if (((r * 7 + c * 11) & 3) === 0) { g.fillStyle = 'rgba(12,9,18,0.14)'; g.beginPath(); g.ellipse(bx + bw * 0.52, y + rh * 0.56, bw * 0.26, rh * 0.22, 0.35, 0, Math.PI * 2); g.fill(); }
    if (((r + c) & 1) === 0) { g.fillStyle = 'rgba(14,10,22,0.55)'; g.fillRect(bx + 6, y + rh - 7, 2.2, 2.2); g.fillRect(bx + bw - 9, y + 6, 1.8, 1.8); }
    if (showInlay) {
    g.fillStyle = inlayCol; g.beginPath(); g.moveTo(bx, y - 6); g.lineTo(bx + 6, y); g.lineTo(bx, y + 6); g.lineTo(bx - 6, y); g.closePath(); g.fill(); g.strokeStyle = mortar; g.lineWidth = 2.3; g.stroke(); } }, bx - 10, y - 10, bx + bw + 10, y + rh + 10); } } });
  const mkFlagstone = (rows, cols, tones, mortar, extra) => mkTex(S, S, (g) => { const rw = S / cols, rh = S / rows; g.fillStyle = mortar; g.fillRect(0, 0, S, S); g.lineCap = 'round'; g.lineJoin = 'round';
    const seamY = []; for (let r = 0; r <= rows; r++) { if (r === rows) { seamY[r] = seamY[0].map((v) => v + S); continue; } seamY[r] = [];
    for (let k = 0; k <= 16; k++) seamY[r][k] = k === 0 || k === 16 ? r * rh : r * rh + (rnd() - 0.5) * 6.0; }
    const yAt = (r, x) => { const u = (((x % S) + S) % S) / (S / 16), i = Math.min(15, Math.floor(u)), f = u - i; return seamY[r][i] * (1 - f) + seamY[r][i + 1] * f; }; for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (rw * 0.48), xs = []; for (let c = 0; c <= cols; c++) xs.push(c === 0 || c === cols ? c * rw : c * rw + (rnd() - 0.5) * 11); for (let c = 0; c < cols; c++) {
    const x0 = off + xs[c], x1 = off + xs[c + 1], xm = (x0 + x1) * 0.5;
    const p0 = [x0, yAt(r, x0)], pmT = [xm, yAt(r, xm)], p1 = [x1, yAt(r, x1)], p2 = [x1, yAt(r + 1, x1)], pmB = [xm, yAt(r + 1, xm)], p3 = [x0, yAt(r + 1, x0)];
    const fill = tones[(r * 3 + c * 2 + (rnd() < 0.45 ? 1 : 0)) % tones.length]; const ember = extra === 'ember' && rnd() < 0.20, moss = extra === 'moss' && rnd() < 0.48, doH = rnd() < 0.58; wrap(g, () => {
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(pmT[0], pmT[1]); g.lineTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(pmB[0], pmB[1]); g.lineTo(p3[0], p3[1]); g.closePath(); g.fillStyle = fill; g.fill();
    g.strokeStyle = 'rgba(255,252,244,0.36)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(p0[0] + 2, p0[1] + 2.4); g.lineTo(pmT[0], pmT[1] + 2.4); g.lineTo(p1[0] - 2, p1[1] + 2.4); g.stroke();
    g.strokeStyle = 'rgba(14,10,22,0.28)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(p3[0] + 2, p3[1] - 2.4); g.lineTo(pmB[0], pmB[1] - 2.4); g.lineTo(p2[0] - 2, p2[1] - 2.4); g.stroke();
    g.strokeStyle = mortar; g.lineWidth = 2.9; g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(pmT[0], pmT[1]); g.lineTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(pmB[0], pmB[1]); g.lineTo(p3[0], p3[1]); g.closePath(); g.stroke();
    if (doH) hatch(g, p2[0] - 18, p2[1] - 9, 3, 7.0);
    if (((r * 5 + c * 9) % 7) < 2) { const mxC = (p0[0] + p2[0]) * 0.5, myC = (p0[1] + p2[1]) * 0.5; ink(g, p0[0] + 6, p0[1] + 5, mxC, myC, 1.55, 'rgba(12,9,20,0.66)'); ink(g, mxC, myC, mxC + 10, p2[1] - 6, 1.15, 'rgba(12,9,20,0.48)'); }
    if (((r * 3 + c * 5) & 3) === 1) { g.fillStyle = 'rgba(10,8,16,0.16)'; g.beginPath(); g.ellipse((p0[0] + p2[0]) * 0.5, (p0[1] + p2[1]) * 0.5, 16, 10, 0.4, 0, Math.PI * 2); g.fill(); }
    if (((r * 2 + c) % 3) === 0) { g.fillStyle = 'rgba(12,9,20,0.58)'; g.fillRect(p0[0] + 7, p0[1] + 6, 2.2, 2.2); g.fillRect(p1[0] - 10, p2[1] - 8, 2.0, 2.0); }
    if (ember) { g.strokeStyle = '#f97316'; g.lineWidth = 2.0; g.beginPath(); g.moveTo(p3[0] + 5, p3[1]); g.lineTo(pmB[0], pmB[1]); g.stroke(); } if (moss) {
    for (let mb = -1; mb <= 1; mb++) { g.strokeStyle = '#142610'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(p0[0] + mb * 2.5, p0[1] + 1); g.lineTo(p0[0] + mb * 4.2, p0[1] - 5.5); g.stroke();
    g.strokeStyle = '#74c655'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(p0[0] + mb * 2.5, p0[1]); g.lineTo(p0[0] + mb * 4.2, p0[1] - 5.5); g.stroke(); } } }, x0 - 12, Math.min(p0[1], pmT[1], p1[1]) - 12, x1 + 12, Math.max(p3[1], pmB[1], p2[1]) + 12); } } });
  const mkTurf = (base, midCols, bladeInk, tipCol, flowerCols) => mkTex(S, S, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, S, S); g.lineCap = 'round'; g.lineJoin = 'round';
    for (let h = 0; h < 22; h++) {
      const hx = ((h * 73 + 19) % (S - 28)) + 10, hy = ((h * 97 + 23) % (S - 28)) + 10;
      wrap(g, () => { hatch(g, hx, hy, 3, 8.0, -2.35, 'rgba(12,10,16,0.34)'); });
    }
    for (let p = 0; p < 38; p++) {
      const px = rnd() * S, py = rnd() * S, rx = 20 + rnd() * 38, ry = 12 + rnd() * 22, rot = rnd() * Math.PI;
      const col = midCols[p % midCols.length];
      wrap(g, () => {
        g.fillStyle = col; g.beginPath(); g.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2); g.fill();
        if (p % 2 === 0) { g.strokeStyle = 'rgba(18,14,12,0.34)'; g.lineWidth = 1.9; g.beginPath(); g.arc(px, py, rx * 0.68, 0.25, 2.15); g.stroke(); }
      });
    }
    for (let k = 0; k < 36; k++) {
      const x = rnd() * S, y = rnd() * S, len = 14 + rnd() * 24, ang = (rnd() - 0.5) * 0.7;
      wrap(g, () => { g.strokeStyle = 'rgba(18,14,12,0.42)'; g.lineWidth = 1.75; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len * 0.5, y - 3.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke(); });
    }
    for (let pb = 0; pb < 34; pb++) {
      const px = rnd() * S, py = rnd() * S, rad = 2.0 + rnd() * 3.2;
      wrap(g, () => { g.fillStyle = pb % 2 ? tipCol : midCols[0]; g.beginPath(); g.arc(px, py, rad, 0, Math.PI * 2); g.fill(); g.strokeStyle = bladeInk; g.lineWidth = 1.6; g.stroke(); });
    }
    const rows = 9, cols = 9, cw = S / cols, rh = S / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const gx = (c + 0.18 + rnd() * 0.64) * cw, gy = (r + 0.22 + rnd() * 0.62) * rh;
        const blades = 3 + (Math.floor(rnd() * 2)), baseH = 11 + rnd() * 8.5, lean = (rnd() - 0.5) * 5.0;
        const midC = midCols[(r * 5 + c * 3) % midCols.length];
        wrap(g, () => {
          g.fillStyle = 'rgba(16,18,12,0.28)'; g.beginPath(); g.ellipse(gx, gy + 1.5, blades * 2.4, 2.5, 0, 0, Math.PI * 2); g.fill();
          for (let b = 0; b < blades; b++) {
            const u = blades === 1 ? 0 : (b / (blades - 1)) * 2 - 1;
            const bx = gx + u * 4.2, bh = baseH * (1 - Math.abs(u) * 0.22), tx = bx + u * 5.8 + lean, ty = gy - bh;
            const cx = (bx + tx) * 0.5 + u * 1.8;
            g.strokeStyle = bladeInk; g.lineWidth = 2.6; g.beginPath(); g.moveTo(bx, gy); g.quadraticCurveTo(cx, gy - bh * 0.55, tx, ty); g.stroke();
            g.strokeStyle = midC; g.lineWidth = 1.65; g.beginPath(); g.moveTo(bx, gy - 0.5); g.quadraticCurveTo(cx, gy - bh * 0.55, tx, ty + 0.5); g.stroke();
            g.strokeStyle = tipCol; g.lineWidth = 1.1; g.beginPath(); g.moveTo((bx + tx) * 0.5, gy - bh * 0.48); g.lineTo(tx, ty); g.stroke();
          }
        });
      }
    }
    if (flowerCols) {
      for (let f = 0; f < 22; f++) {
        const fx = rnd() * S, fy = rnd() * S, fc = flowerCols[f % flowerCols.length];
        wrap(g, () => {
          g.fillStyle = bladeInk; g.beginPath(); g.arc(fx, fy, 4.0, 0, Math.PI * 2); g.fill();
          for (let p = 0; p < 4; p++) { const pa = (p * Math.PI) * 0.5 + 0.4; g.fillStyle = fc; g.beginPath(); g.arc(fx + Math.cos(pa) * 1.8, fy + Math.sin(pa) * 1.8, 1.7, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#facc15'; g.beginPath(); g.arc(fx, fy, 1.2, 0, Math.PI * 2); g.fill();
        });
      }
    }
  }); const mkSandOrSnow = (base, hi, shadow, inkCol, cold) => mkTex(S, S, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, S, S); g.lineCap = 'round'; for (let i = 0; i < 34; i++) { const x = rnd() * S, y = rnd() * S, w = 70 + rnd() * 105; wrap(g, () => {
    g.strokeStyle = shadow; g.lineWidth = 6.5; g.beginPath(); g.moveTo(x, y + 3); g.quadraticCurveTo(x + w * 0.5, y - 8, x + w, y + 3); g.stroke();
    g.strokeStyle = hi; g.lineWidth = 3.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w * 0.5, y - 10, x + w, y); g.stroke();
    g.strokeStyle = inkCol; g.lineWidth = 1.9; g.beginPath(); g.moveTo(x + 5, y + 4); g.quadraticCurveTo(x + w * 0.5, y - 6, x + w - 5, y + 4); g.stroke(); }); } for (let p = 0; p < 48; p++) {
    const px = rnd() * S, py = rnd() * S, r = Math.max(1.2, 1.9 + rnd() * 2.8);
    wrap(g, () => { g.fillStyle = cold ? '#b2c4d8' : '#c2a06c'; g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill(); g.strokeStyle = inkCol; g.lineWidth = 1.35; g.stroke(); }); } });
  const mkOakPlanks = () => mkTex(S, S, (g) => { const rows = 8, ph = S / rows, tones = ['#c28e5c', '#b37d4c', '#cf9b68', '#a67244']; g.fillStyle = '#1b110b'; g.fillRect(0, 0, S, S); g.lineCap = 'round';
    for (let r = 0; r < rows; r++) { const y = r * ph, sx = ((r * 163 + 72) % (S - 96)) + 48; g.fillStyle = tones[r % tones.length]; g.fillRect(0, y + 1.8, S, ph - 3.6);
    g.fillStyle = 'rgba(255,242,220,0.34)'; g.fillRect(0, y + 2.2, S, 2.5); g.fillStyle = 'rgba(20,12,8,0.28)'; g.fillRect(0, y + ph - 4.4, S, 2.6); ink(g, 0, y, S, y, 3.1, '#1b110b'); wrap(g, () => {
    ink(g, sx, y, sx, y + ph, 2.7, '#1b110b'); hatch(g, sx - 22, y + ph - 10, 3, 6.5, -2.4, 'rgba(24,14,8,0.36)');
    g.fillStyle = '#140c08'; g.beginPath(); g.arc(sx - 7, y + ph * 0.30, 2.3, 0, Math.PI * 2); g.arc(sx + 7, y + ph * 0.70, 2.3, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(38,22,10,0.34)'; g.lineWidth = 1.45;
    for (let k = 0; k < 2; k++) { const gy = y + 12 + k * (ph * 0.42); g.beginPath(); g.moveTo(0, gy); g.bezierCurveTo(S * 0.35, gy + 3.5, S * 0.68, gy - 3.5, S, gy); g.stroke(); } }); } });
  const bindForgeFloor = (atlas) => {
    const biomeKey = (mapId === 'seerwood' || mapId === 'tpl_woodland_grove') ? 'seerwood'
      : ((mapId === 'frosthold' || mapId === 'tpl_dungeon_frost') ? 'frosthold'
      : (['calderon', 'riftway', 'mariners_port', 'wilds', 'whitecrag'].includes(mapId) ? mapId : ''));
    const applySlot = (targetTex, entry) => {
      if (!entry || !entry.path || !targetTex || !targetTex.image || !targetTex.image.getContext) return;
      const im = new Image();
      im.onload = () => {
        const g = targetTex.image.getContext('2d');
        if (!g) return;
        g.drawImage(im, 0, 0, S * 0.5, S * 0.5); g.drawImage(im, S * 0.5, 0, S * 0.5, S * 0.5);
        g.drawImage(im, 0, S * 0.5, S * 0.5, S * 0.5); g.drawImage(im, S * 0.5, S * 0.5, S * 0.5, S * 0.5);
        targetTex._rsForgeApplied = true;
        targetTex.needsUpdate = true;
      };
      im.src = entry.path + '?v=' + (entry.updatedAt || 1);
    };
    const applyFromLayers = (layers) => {
      if (!layers || !biomeKey) return;
      applySlot(atlas.ground, layers['stage_floor_' + biomeKey]);
      applySlot(atlas.road, layers['stage_road_' + biomeKey]);
      applySlot(atlas.accent, layers['stage_accent_' + biomeKey]);
    };
    const curLayers = window._rsForgeManifest && window._rsForgeManifest.layers;
    if (curLayers) applyFromLayers(curLayers);
    else if (typeof fetch === 'function') {
      if (!window._rsForgeManifestPromise) {
        window._rsForgeManifestPromise = fetch('assets/forge/forge_manifest.json?v=' + Date.now())
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => {
            window._rsForgeManifest = (j && typeof j === 'object') ? j : { version: 1, layers: {} };
            return window._rsForgeManifest;
          })
          .catch(() => {
            window._rsForgeManifest = { version: 1, layers: {} };
            return window._rsForgeManifest;
          });
      }
      window._rsForgeManifestPromise.then((j) => { if (j && j.layers) applyFromLayers(j.layers); });
    }
    return atlas;
  };
  if (mapId === 'calderon') return bindForgeFloor({ ground: mkFlagstone(8, 7, ['#7a7270', '#6e6665', '#857c79', '#635c5b'], '#120e18', 'ember'), road: mkAshlar(8, 5, ['#a69582', '#998876', '#b09f8b', '#8d7d6c'], '#130e19', 'rgba(255,220,185,0.34)', '#5c505e'), accent: mkSandOrSnow('#9a7752', '#b08b62', '#7a5a3a', 'rgba(22,14,12,0.68)', false) });
  if (mapId === 'whitecrag') return bindForgeFloor({ ground: mkFlagstone(8, 7, ['#756e7d', '#696271', '#81798a', '#5e5866'], '#100c16', 'ember'), road: mkAshlar(8, 5, ['#948e9c', '#87818f', '#a19ba8', '#7b7582'], '#110d17', 'rgba(255,212,176,0.34)', '#5e5460'), accent: mkSandOrSnow('#846e60', '#988070', '#6a564a', 'rgba(18,12,14,0.64)', false) });
  if (mapId === 'seerwood' || mapId === 'tpl_woodland_grove') return bindForgeFloor({ ground: mkTurf('#38442a', ['#445232', '#2e3822', '#4f5d38'], '#0e120c', '#828a52', ['#c98a3a', '#a85a3a']), road: mkFlagstone(8, 7, ['#8a7c6c', '#7e7060', '#948676', '#726556'], '#161214', 'moss'), accent: mkSandOrSnow('#664e3a', '#785d46', '#4d3a2a', 'rgba(20,14,10,0.66)', false) });
  if (mapId === 'frosthold' || mapId === 'tpl_dungeon_frost') return bindForgeFloor({ ground: mkSandOrSnow('#8e9aad', '#a8b5c8', '#6c798e', 'rgba(18,22,36,0.64)', true), road: mkAshlar(8, 5, ['#7f8ea2', '#738296', '#8a99ad', '#68768a'], '#131926', 'rgba(230,238,255,0.40)', '#4e6c96'), accent: mkAshlar(8, 6, ['#677f98', '#5b728a', '#728aa3', '#50667d'], '#111c2b', 'rgba(215,232,250,0.38)', '') });
  if (mapId === 'mariners_port') return bindForgeFloor({ ground: mkTurf('#3f4a32', ['#4a573a', '#343e29', '#556142'], '#0f140d', '#868d58', ['#c29b54']), road: mkFlagstone(8, 7, ['#8e8478', '#81776c', '#988e82', '#756c62'], '#181416', 'moss'), accent: mkOakPlanks() });
  if (mapId === 'riftway') return bindForgeFloor({ ground: mkTex(S, S, (g) => { g.fillStyle = '#685a68'; g.fillRect(0, 0, S, S); g.lineCap = 'round'; g.lineJoin = 'round'; for (let p = 0; p < 46; p++) {
    const px = rnd() * S, py = rnd() * S, rx = 18 + rnd() * 34, ry = 10 + rnd() * 20, rot = rnd() * Math.PI; const col = p % 3 === 0 ? '#5b4e5e' : (p % 3 === 1 ? '#766674' : '#5d645b');
    wrap(g, () => { g.fillStyle = col; g.beginPath(); g.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2); g.fill();
    if (p % 2 === 0) { g.strokeStyle = 'rgba(14,10,20,0.62)'; g.lineWidth = 2.0; g.beginPath(); g.arc(px, py, rx * 0.72, 0.2, 2.3); g.stroke(); } }); } for (let k = 0; k < 62; k++) {
    const x = rnd() * S, y = rnd() * S, len = 14 + rnd() * 28, ang = (rnd() - 0.5) * 0.8;
    wrap(g, () => { g.strokeStyle = 'rgba(15,10,20,0.72)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len * 0.5, y - 4, x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke(); }); }
    for (let r = 0; r < 54; r++) { const px = rnd() * S, py = rnd() * S, rad = 2.2 + rnd() * 3.8;
    wrap(g, () => { g.fillStyle = r % 2 ? '#8d8399' : '#776d82'; g.beginPath(); g.arc(px, py, rad, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#120d18'; g.lineWidth = 1.9; g.stroke(); }); }
    for (let t = 0; t < 115; t++) { const gx = rnd() * S, gy = rnd() * S, blades = 3 + Math.floor(rnd() * 3), baseH = 9 + rnd() * 8; const midC = t % 3 === 0 ? '#648c5e' : (t % 3 === 1 ? '#789964' : '#687a70');
    wrap(g, () => { for (let b = 0; b < blades; b++) { const u = blades === 1 ? 0 : (b / (blades - 1)) * 2 - 1, bx = gx + u * 3.6, bh = baseH * (1 - Math.abs(u) * 0.2), tx = bx + u * 5.2, ty = gy - bh;
    g.strokeStyle = '#110c16'; g.lineWidth = 3.1; g.beginPath(); g.moveTo(bx, gy); g.quadraticCurveTo((bx + tx) * 0.5, gy - bh * 0.55, tx, ty); g.stroke();
    g.strokeStyle = midC; g.lineWidth = 1.8; g.beginPath(); g.moveTo(bx, gy - 0.5); g.quadraticCurveTo((bx + tx) * 0.5, gy - bh * 0.55, tx, ty + 0.5); g.stroke(); } }); }
  }), road: mkFlagstone(7, 6, ['#9a92ad', '#8c849f', '#a69eb8', '#7d758f'], '#120d1a', 'moss'), accent: mkOakPlanks() });
  if (mapId === 'tpl_cabin' || mapId === 'tpl_guild') { const oak = mkOakPlanks(); return bindForgeFloor({ ground: oak, road: oak, accent: oak }); }
  if (mapId === 'wilds') return bindForgeFloor({ ground: mkTurf('#666746', ['#767852', '#585a3d', '#827c54'], '#1b1a14', '#b8a86a', ['#d48244', '#b89f74']), road: mkFlagstone(8, 7, ['#8a725b', '#7d6650', '#967c64', '#705a46'], '#181210', 'ember'), accent: mkFlagstone(8, 7, ['#6c6770', '#5e5a62', '#78737c', '#524e56'], '#131018', '') });
  return bindForgeFloor({ ground: mkFlagstone(8, 7, ['#7e7c8a', '#72707f', '#898796', '#676574'], '#181521', mapId === 'tpl_sewers' ? 'moss' : ''), road: mkAshlar(8, 5, ['#9e9ba8', '#918e9c', '#aaa7b4', '#858290'], '#171420', 'rgba(238,235,248,0.42)', ''), accent: mkSandOrSnow('#c8a670', '#debc86', '#a88752', 'rgba(30,20,10,0.56)', false) });
}

function buildCalderonColosseumAndStreets(mod, api, rig, mkM) {
  const TILE_W = mod.TILE_W || 2.0, TILE_Z = mod.TILE_Z || 3.5901, grp = mod.setDressGroup, cx = 66.0, cy = 66.0, cldRad = 60.0, d = Math.PI / 180;
  const c2d = document.getElementById('stageCanvas')?.getContext?.('2d');
  if (c2d && !c2d._rsNoYellowAgiDash) {
    c2d._rsNoYellowAgiDash = true; const origDash = c2d.setLineDash.bind(c2d), origStroke = c2d.stroke.bind(c2d);
    c2d.setLineDash = function (arr) { c2d._rsSkipAgi = Boolean(window.RS25D?.isReady?.() && Array.isArray(arr) && arr.length === 2 && arr[0] === 6 && arr[1] === 5); return origDash(arr); };
    c2d.stroke = function () { if (c2d._rsSkipAgi) { c2d._rsSkipAgi = false; return; } return origStroke.apply(this, arguments); };
  }
  const mStone = mkM(0x7c746e, { map: api.stoneTexList[1], crease: 0.68 }), mAshlar = mkM(0x988b7d, { map: api.stoneTexList[0], crease: 0.62 }), mTrim = mkM(0x4a4854, { map: api.stoneTexList[2], crease: 0.66 }), mIron = mkM(0x1e1a24, { crease: 0.68 });
  const mWood = mkM(0x5c3d28, { map: mod.dockTex, crease: 0.64 }), mGold = mkM(0xb58130, { map: api.stoneTexList[1], crease: 0.60 }), mCrimson = mkM(0x781f2a, { map: api.stoneTexList[0], crease: 0.58 }), mGlow = mkM(0xffb84d, { rough: 0.96, metal: 0.0, crease: 0.35 }), mAmber = mkM(0xff7828, { rough: 0.96, metal: 0.0, crease: 0.35 });
  const addBoxT = (gx0, gy0, gx1, gy1, y0, y1, mat, ink = 0.024, tg = grp) => {
    const w = Math.abs(gx1 - gx0) * TILE_W, h = y1 - y0, dz = Math.abs(gy1 - gy0) * TILE_Z, wx = ((gx0 + gx1) * 0.5) * TILE_W, wz = ((gy0 + gy1) * 0.5) * TILE_Z;
    const geo = new THREE.BoxGeometry(w, h, dz), pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i) + wx, py = pos.getY(i) + y0 + h * 0.5, pz = pos.getZ(i) + wz;
      if (Math.abs(nrm.getY(i)) > 0.7) uv.setXY(i, px * 0.18, pz * (0.18 * TILE_W / TILE_Z)); else if (Math.abs(nrm.getX(i)) > 0.7) uv.setXY(i, pz * 0.16, py * 0.28); else uv.setXY(i, px * 0.22, py * 0.28);
    }
    rig.addG(tg, geo, mat, wx, y0 + h * 0.5, wz, 0, 0, 0, 1, 1, 1, ink);
  };
  const buildArcPlanar = (r0, r1, y0, y1, a0, a1, segs, mat, ink = 0.024, tg = grp) => {
    const pos = [], uvs = [], idx = [], p = (r, a, y) => [(cx + Math.cos(a) * r) * TILE_W, y, (cy + Math.sin(a) * r) * TILE_Z], uvTop = (pt) => [pt[0] * 0.18, pt[2] * (0.18 * TILE_W / TILE_Z)];
    const qTop = (A, B, C, D) => { const b = pos.length / 3; pos.push(...A, ...B, ...C, ...D); uvs.push(...uvTop(A), ...uvTop(B), ...uvTop(C), ...uvTop(D)); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    const qSide = (A, B, C, D, uS, vS) => { const b = pos.length / 3; pos.push(...A, ...B, ...C, ...D); uvs.push(0, 0, uS, 0, uS, vS, 0, vS); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    const hU = Math.max(0.2, (y1 - y0) * 0.32), wU = Math.max(0.2, (r1 - r0) * 0.45);
    for (let i = 0; i < segs; i++) {
      const t0 = a0 + (a1 - a0) * (i / segs), t1 = a0 + (a1 - a0) * ((i + 1) / segs), arcU = Math.max(0.2, Math.abs(t1 - t0) * r1 * 0.45);
      qTop(p(r0, t0, y1), p(r0, t1, y1), p(r1, t1, y1), p(r1, t0, y1)); qSide(p(r1, t0, y0), p(r1, t0, y1), p(r1, t1, y1), p(r1, t1, y0), hU, arcU); qSide(p(r0, t0, y0), p(r0, t1, y0), p(r0, t1, y1), p(r0, t0, y1), arcU, hU);
    }
    if (Math.abs(a1 - a0) < Math.PI * 1.99) { qSide(p(r0, a0, y0), p(r0, a0, y1), p(r1, a0, y1), p(r1, a0, y0), hU, wU); qSide(p(r0, a1, y0), p(r1, a1, y0), p(r1, a1, y1), p(r0, a1, y1), wU, hU); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
    rig.addG(tg, g, mat, 0, 0, 0, 0, 0, 0, 1, 1, 1, ink);
  };
  const addTower = (gx, gy, h = 5.4, rad = 1.45, beacon = false, tg = grp, yBase = 0) => {
    const wp = api.tileToWorld(gx, gy), tw = new THREE.Group(); tw.position.set(wp.x, yBase, wp.z);
    rig.addG(tw, new THREE.CylinderGeometry(rad * 1.06, rad * 1.18, 0.48, 6), mIron, 0, 0.24, 0, 0, Math.PI / 6, 0, 1, 1, TILE_Z / TILE_W, 0.024);
    rig.addG(tw, new THREE.CylinderGeometry(rad * 0.92, rad * 1.08, h, 6), mStone, 0, h * 0.5, 0, 0, Math.PI / 6, 0, 1, 1, TILE_Z / TILE_W, 0.028);
    rig.addG(tw, new THREE.CylinderGeometry(rad * 1.14, rad * 1.04, 0.48, 6), mIron, 0, h + 0.22, 0, 0, Math.PI / 6, 0, 1, 1, TILE_Z / TILE_W, 0.024);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; rig.addG(tw, new THREE.BoxGeometry(0.48, 0.46, 0.48), mTrim, Math.cos(a) * rad * 0.96, h + 0.64, Math.sin(a) * rad * 0.96 * (TILE_Z / TILE_W), 0, a, 0, 1, 1, 1, 0.020); }
    if (beacon) rig.addG(tw, new THREE.OctahedronGeometry(0.48, 0), mGlow, 0, h + 1.18, 0, 0, 0, 0, 1, 1.35, 1, 0.020);
    tg.add(tw);
  };
  const addBrazier = (gx, gy, yB = 0) => { const wp = api.tileToWorld(gx, gy), bg = new THREE.Group(); bg.position.set(wp.x, yB, wp.z); rig.addG(bg, new THREE.CylinderGeometry(0.60, 0.72, 0.18, 7), mIron, 0, 0.09, 0, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(bg, new THREE.CylinderGeometry(0.48, 0.64, 0.84, 7), mTrim, 0, 0.50, 0, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(bg, new THREE.ConeGeometry(0.38, 0.86, 6), mAmber, 0, 1.18, 0, 0, 0, 0, 1, 1, 1, 0.018); grp.add(bg); };
  const addStreetLamp = (gx, gy, armDirX = 1) => {
    const wp = api.tileToWorld(gx, gy), lg = new THREE.Group(); lg.position.set(wp.x, 0, wp.z);
    rig.addG(lg, new THREE.CylinderGeometry(0.22, 0.30, 0.36, 6), mTrim, 0, 0.18, 0, 0, 0, 0, 1, 1, 1, 0.014); rig.addG(lg, new THREE.CylinderGeometry(0.08, 0.11, 2.95, 6), mIron, 0, 1.65, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(lg, new THREE.BoxGeometry(0.75, 0.10, 0.10), mIron, armDirX * 0.34, 2.98, 0, 0, 0, 0, 1, 1, 1, 0.012); rig.addG(lg, new THREE.BoxGeometry(0.32, 0.44, 0.32), mGlow, armDirX * 0.64, 2.68, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(lg, new THREE.ConeGeometry(0.28, 0.24, 4), mIron, armDirX * 0.64, 2.98, 0, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.012); grp.add(lg);
  };
  const addBench = (gx, gy, horiz = true) => {
    const wp = api.tileToWorld(gx, gy), bg = new THREE.Group(); bg.position.set(wp.x, 0, wp.z); if (!horiz) bg.rotation.y = Math.PI * 0.5;
    rig.addG(bg, new THREE.BoxGeometry(2.1, 0.14, 0.72), mWood, 0, 0.52, 0, 0, 0, 0, 1, 1, 1, 0.014); rig.addG(bg, new THREE.BoxGeometry(2.1, 0.46, 0.12), mWood, 0, 0.80, -0.30, -0.12, 0, 0, 1, 1, 1, 0.014);
    [-0.78, 0.78].forEach((px) => rig.addG(bg, new THREE.BoxGeometry(0.22, 0.50, 0.66), mTrim, px, 0.25, 0, 0, 0, 0, 1, 1, 1, 0.012)); grp.add(bg);
  };
  const addTriumphalArch = (gx, gy, horiz) => {
    const wp = api.tileToWorld(gx, gy), ag = new THREE.Group(); ag.position.set(wp.x, 0, wp.z); if (!horiz) ag.rotation.y = Math.PI * 0.5;
    [-7.4, 7.4].forEach((px) => { rig.addG(ag, new THREE.BoxGeometry(1.75, 4.4, 1.95), mAshlar, px, 2.2, 0, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(ag, new THREE.BoxGeometry(0.75, 1.95, 0.16), mCrimson, px, 2.9, 1.05, 0, 0, 0, 1, 1, 1, 0.014); });
    rig.addG(ag, new THREE.BoxGeometry(16.9, 1.05, 2.05), mStone, 0, 5.05, 0, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(ag, new THREE.BoxGeometry(17.3, 0.28, 2.35), mGold, 0, 5.68, 0, 0, 0, 0, 1, 1, 1, 0.018); grp.add(ag);
  };
  const addGatehouse = (gx, gy, horiz) => {
    const o = horiz ? [[-3.4, 0], [3.4, 0]] : [[0, -3.4], [0, 3.4]]; addTower(gx + o[0][0], gy + o[0][1], 5.8, 1.55, true); addTower(gx + o[1][0], gy + o[1][1], 5.8, 1.55, true);
    const wp = api.tileToWorld(gx, gy), bw = horiz ? 7.2 * TILE_W : 1.7 * TILE_W, bz = horiz ? 1.6 * TILE_Z : 7.2 * TILE_Z;
    rig.addG(grp, new THREE.BoxGeometry(bw, 1.45, bz), mStone, wp.x, 4.45, wp.z, 0, 0, 0, 1, 1, 1, 0.026); rig.addG(grp, new THREE.BoxGeometry(bw + 0.24, 0.30, bz + 0.24), mIron, wp.x, 5.28, wp.z, 0, 0, 0, 1, 1, 1, 0.020);
    for (let k = -2; k <= 2; k++) rig.addG(grp, new THREE.CylinderGeometry(0.07, 0.07, 1.15, 6), mIron, horiz ? wp.x + k * 1.15 : wp.x, 3.25, horiz ? wp.z : wp.z + k * 1.85, 0, 0, 0, 1, 1, 1, 0.012);
    [-1, 1].forEach((s) => rig.addG(grp, new THREE.BoxGeometry(horiz ? 0.9 : 0.16, 1.8, horiz ? 0.16 : 0.9), mCrimson, wp.x + (horiz ? s * 2.2 : 0), 3.2, wp.z + (horiz ? 0.95 : s * 2.2), 0, 0, 0, 1, 1, 1, 0.014));
  };
  const caldOuterWalls = [];
  [[-84, -6], [6, 84], [96, 174], [-174, -96]].forEach(([g0, g1]) => {
    buildArcPlanar(cldRad, cldRad + 2.4, -0.1, 4.05, g0 * d, g1 * d, 18, mStone, 0.028);
    buildArcPlanar(cldRad - 0.15, cldRad + 2.55, 4.05, 4.42, g0 * d, g1 * d, 18, mIron, 0.022);
    for (let deg = g0; deg <= g1; deg += 2.5) caldOuterWalls.push({ gx: cx + Math.cos(deg * d) * (cldRad + 1.2), gy: cy + Math.sin(deg * d) * (cldRad + 1.2), r: 1.35 });
  });
  addGatehouse(cx, cy - cldRad - 0.4, true); addGatehouse(cx, cy + cldRad + 0.4, true); addGatehouse(cx - cldRad - 0.4, cy, false); addGatehouse(cx + cldRad + 0.4, cy, false);
  buildArcPlanar(2.76, 4.2, 0.04, 0.24, 0, Math.PI * 2, 16, mAshlar, 0.018); buildArcPlanar(0.08, 2.75, 0.24, 0.44, 0, Math.PI * 2, 16, mStone, 0.016); buildArcPlanar(18.1, 18.7, 0.05, 0.22, 0, Math.PI * 2, 24, mGold, 0.016);
  [[cx, 44.5, true], [cx, 87.5, true], [44.5, cy, false], [87.5, cy, false]].forEach(([ax, ay, hz]) => addTriumphalArch(ax, ay, hz));
  [[19, 30], [38, 43.5], [88.5, 96], [104, 120]].forEach(([a, b]) => { addBoxT(62.4, a, 62.75, b, 0.05, 0.20, mTrim, 0.012); addBoxT(69.25, a, 69.6, b, 0.05, 0.20, mTrim, 0.012); addBoxT(a, 62.4, b, 62.75, 0.05, 0.20, mTrim, 0.012); addBoxT(a, 69.25, b, 69.6, 0.05, 0.20, mTrim, 0.012); });
  [20, 31, 43, 89, 101, 113].forEach((pos) => { addStreetLamp(61.8, pos, 1); addStreetLamp(70.2, pos, -1); addStreetLamp(pos, 61.8, 1); addStreetLamp(pos, 70.2, -1); });
  [[57.5, 61.5, true], [74.5, 61.5, true], [57.5, 70.5, true], [74.5, 70.5, true], [61.5, 57.5, false], [74.5, 57.5, false], [61.5, 74.5, false]].forEach(([bx, by, hz]) => addBench(bx, by, hz));
  [[cx - 12.5, cy - 12.5], [cx + 12.5, cy - 12.5], [cx - 12.5, cy + 12.5], [cx + 12.5, cy + 12.5]].forEach(([bx, by]) => addBrazier(bx, by, 0));
  const addRubble = (gx, gy, sc = 1.0) => {
    const wp = api.tileToWorld(gx, gy), rg = new THREE.Group(); rg.position.set(wp.x, 0, wp.z);
    [[-0.45, 0.26, 0.22, 0.52, mStone], [0.38, 0.20, -0.24, 0.42, mTrim], [0.05, 0.36, 0.02, 0.38, mAshlar]].forEach(([rx, ry, rz, rad, mat], i) => {
      rig.addG(rg, new THREE.OctahedronGeometry(rad * sc, 0), mat, rx * sc, ry * sc, rz * sc, i * 0.4, i * 1.1, 0.2, 1.25, 0.72, 1.1, 0.016);
    });
    grp.add(rg);
  };
  const addBarricade = (gx, gy, horiz = true) => {
    const wp = api.tileToWorld(gx, gy), bg = new THREE.Group(); bg.position.set(wp.x, 0, wp.z); if (!horiz) bg.rotation.y = Math.PI * 0.5;
    rig.addG(bg, new THREE.BoxGeometry(2.8, 0.24, 0.26), mWood, 0, 0.65, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(bg, new THREE.BoxGeometry(2.86, 0.07, 0.30), mIron, 0, 0.76, 0, 0, 0, 0, 1, 1, 1, 0.012);
    [-1.0, 0, 1.0].forEach((px) => {
      rig.addG(bg, new THREE.CylinderGeometry(0.08, 0.12, 1.55, 6), mWood, px, 0.72, -0.18, 0.48, 0, 0, 1, 1, 1, 0.014);
      rig.addG(bg, new THREE.CylinderGeometry(0.08, 0.12, 1.55, 6), mIron, px, 0.72, 0.18, -0.48, 0, 0, 1, 1, 1, 0.014);
    });
    grp.add(bg);
  };
  const addBannerPole = (gx, gy) => {
    const wp = api.tileToWorld(gx, gy), pg = new THREE.Group(); pg.position.set(wp.x, 0, wp.z);
    rig.addG(pg, new THREE.CylinderGeometry(0.085, 0.115, 4.15, 6), mIron, 0, 2.08, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(pg, new THREE.BoxGeometry(0.98, 0.11, 0.11), mIron, 0.46, 3.85, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(pg, new THREE.BoxGeometry(0.84, 0.09, 0.10), mIron, 0.48, 2.10, 0.06, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(pg, new THREE.BoxGeometry(0.78, 1.65, 0.08), mCrimson, 0.48, 2.95, 0.06, 0.08, 0, 0, 1, 1, 1, 0.016);
    rig.addG(pg, new THREE.OctahedronGeometry(0.14, 0), mGold, 0, 4.24, 0, 0, 0.3, 0, 0.85, 1.35, 0.85, 0.012);
    grp.add(pg);
  };
  [[60.8, 50.5], [71.2, 50.5], [60.8, 81.5], [71.2, 81.5], [50.5, 60.8], [50.5, 71.2], [81.5, 60.8], [81.5, 71.2]].forEach(([px, py]) => addBannerPole(px, py));
  [[49.6, 49.6, 1.05], [82.4, 49.6, 0.95], [49.6, 82.4, 0.95], [82.4, 82.4, 1.05]].forEach(([rx, ry, rsc]) => addRubble(rx, ry, rsc));
  [[52.5, 47.2, true], [79.5, 47.2, true], [52.5, 84.8, true], [79.5, 84.8, true]].forEach(([bx, by, bhz], bi) => {
    addBarricade(bx, by, bhz);
    const wp = api.tileToWorld(bx, by), cap = new THREE.Group(); cap.position.set(wp.x, 0, wp.z);
    if (!bhz) cap.rotation.y = Math.PI * 0.5;
    rig.addG(cap, new THREE.BoxGeometry(0.36, 0.34, 0.36), bi % 2 ? mAmber : mGlow, -1.0, 1.48, 0.18, 0, 0.35, 0, 0.85, 1.15, 0.85, 0.012);
    grp.add(cap);
  });
  [[66.0, 47.5], [66.0, 84.5], [47.5, 66.0], [84.5, 66.0]].forEach(([mx, my]) => {
    const wp = api.tileToWorld(mx, my), mg = new THREE.Group(); mg.position.set(wp.x, 0, wp.z);
    rig.addG(mg, new THREE.BoxGeometry(0.76, 0.24, 0.76), mTrim, 0, 0.12, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(mg, new THREE.BoxGeometry(0.54, 1.15, 0.54), mAshlar, 0, 0.78, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(mg, new THREE.BoxGeometry(0.64, 0.14, 0.64), mIron, 0, 1.38, 0, 0, 0, 0, 1, 1, 1, 0.014);
    grp.add(mg);
  });
  addBoxT(72.8, 12.6, 73.6, 41.6, 0, 2.75, mStone, 0.026); addBoxT(73.6, 13.0, 76.6, 41.8, 0, 1.75, mAshlar, 0.020); addBoxT(76.6, 16.8, 77.5, 41.5, 0, 1.25, mStone, 0.018);
  addBoxT(77.5, 18.8, 78.2, 41.3, 0, 2.35, mTrim, 0.022); addBoxT(77.4, 18.8, 78.3, 41.3, 2.35, 2.62, mIron, 0.018);
  addBoxT(90.4, 58.4, 119.4, 59.2, 0, 2.75, mStone, 0.026); addBoxT(90.2, 55.4, 119.0, 58.4, 0, 1.75, mAshlar, 0.020); addBoxT(90.5, 54.5, 115.2, 55.4, 0, 1.25, mStone, 0.018);
  addBoxT(90.7, 53.8, 113.2, 54.5, 0, 2.35, mTrim, 0.022); addBoxT(90.7, 53.7, 113.2, 54.6, 2.35, 2.62, mIron, 0.018);
  buildArcPlanar(53.2, 54.2, 0, 2.72, -82.2 * d, -7.8 * d, 18, mStone, 0.026); buildArcPlanar(49.6, 53.2, 0, 1.72, -81.6 * d, -8.4 * d, 18, mAshlar, 0.020); buildArcPlanar(48.6, 49.6, 0, 1.22, -77.5 * d, -12.5 * d, 16, mStone, 0.018);
  buildArcPlanar(47.9, 48.6, 0, 2.32, -76.0 * d, -14.0 * d, 16, mTrim, 0.022); buildArcPlanar(47.8, 48.7, 2.32, 2.59, -76.0 * d, -14.0 * d, 16, mIron, 0.018);
  buildArcPlanar(25.2, 26.2, 0, 2.72, -73.6 * d, -16.4 * d, 14, mStone, 0.026); buildArcPlanar(26.2, 27.6, 0, 2.32, -65.0 * d, -25.0 * d, 12, mTrim, 0.022); buildArcPlanar(26.1, 27.7, 2.32, 2.59, -65.0 * d, -25.0 * d, 12, mIron, 0.018);
  for (let deg = -82.2; deg <= -7.8; deg += 2.2) caldOuterWalls.push({ gx: cx + Math.cos(deg * d) * 53.7, gy: cy + Math.sin(deg * d) * 53.7, r: 0.85 });
  for (let deg = -73.6; deg <= -16.4; deg += 2.6) caldOuterWalls.push({ gx: cx + Math.cos(deg * d) * 25.7, gy: cy + Math.sin(deg * d) * 25.7, r: 0.80 });
  mod._calderonOuterWalls = caldOuterWalls;
  [[73.2, 41.6, 4.8, 1.15], [90.4, 58.8, 4.8, 1.15], [73.2, 12.6, 5.0, 1.2], [119.4, 58.8, 5.0, 1.2], [cx + Math.cos(-45 * d) * 53.8, cy + Math.sin(-45 * d) * 53.8, 5.2, 1.25]].forEach(([tx, ty, th, tr]) => addTower(tx, ty, th, tr, true));
  [[78.0, 24.0], [78.0, 35.0], [97.0, 54.0], [108.0, 54.0], [98.0, 29.0]].forEach(([bx, by]) => addBrazier(bx, by, 2.62));
  [[77.8, 29.5], [102.5, 54.2]].forEach(([px, py], pi) => {
    const wp = api.tileToWorld(px, py), pg = new THREE.Group(); pg.position.set(wp.x, 2.62, wp.z); if (pi === 1) pg.rotation.y = Math.PI * 0.5;
    rig.addG(pg, new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), mIron, 0, 1.1, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(pg, new THREE.BoxGeometry(0.56, 1.05, 0.07), mCrimson, 0.30, 1.55, 0.04, 0.06, 0, 0, 1, 1, 1, 0.012);
    grp.add(pg);
  });
  addBoxT(75.0, 49.8, 78.2, 52.8, 0, 0.22, mAshlar, 0.016);
  for (let s = 0; s < 8; s++) { const yT = ((s + 1) / 8) * 1.75; addBoxT(73.8, 10.6 + s * 0.42, 76.4, 11.08 + s * 0.42, 0, yT, mTrim, 0.014); addBoxT(121.4 - (s + 1) * 0.42, 55.6, 121.88 - s * 0.42, 58.2, 0, yT, mTrim, 0.014); }
  // Borderlands comic-ink trim bands & lived-in plaza supply caches outside clear lanes
  addBoxT(62.35, 44.5, 62.80, 56.0, 0.21, 0.25, mGold, 0.016);
  addBoxT(62.35, 76.0, 62.80, 87.5, 0.21, 0.25, mGold, 0.016);
  addBoxT(69.20, 44.5, 69.65, 56.0, 0.21, 0.25, mGold, 0.016);
  addBoxT(69.20, 76.0, 69.65, 87.5, 0.21, 0.25, mGold, 0.016);
  [[55.8, 55.8], [76.2, 55.8], [55.8, 76.2], [76.2, 76.2]].forEach(([cxP, cyP], ci) => {
    const wp = api.tileToWorld(cxP, cyP), cg = new THREE.Group(); cg.position.set(wp.x, 0, wp.z);
    rig.addG(cg, new THREE.BoxGeometry(0.92, 0.88, 0.92), mWood, -0.35, 0.44, 0, 0, 0.18 + ci * 0.2, 0, 1, 1, 1, 0.022);
    rig.addG(cg, new THREE.BoxGeometry(0.96, 0.12, 0.96), mIron, -0.35, 0.84, 0, 0, 0.18 + ci * 0.2, 0, 1, 1, 1, 0.016);
    rig.addG(cg, new THREE.CylinderGeometry(0.38, 0.44, 0.98, 8), mCrimson, 0.46, 0.49, 0.22, 0, 0, 0, 1, 1, 1, 0.022);
    rig.addG(cg, new THREE.CylinderGeometry(0.41, 0.43, 0.10, 8), mGold, 0.46, 0.78, 0.22, 0, 0, 0, 1, 1, 1, 0.016);
    grp.add(cg);
  });
  [[59.8, 59.8], [72.2, 59.8], [59.8, 72.2], [72.2, 72.2]].forEach(([pxG, pyG], pi) => {
    const wp = api.tileToWorld(pxG, pyG), pg = new THREE.Group(); pg.position.set(wp.x, 0, wp.z); pg.rotation.y = pi * 0.45;
    rig.addG(pg, new THREE.BoxGeometry(0.76, 0.54, 0.64), mWood, 0, 0.27, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(pg, new THREE.BoxGeometry(0.80, 0.08, 0.68), mTrim, 0, 0.56, 0, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(pg, new THREE.CylinderGeometry(0.065, 0.09, 1.55, 6), mIron, 0.52, 0.78, -0.14, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(pg, new THREE.OctahedronGeometry(0.18, 0), pi % 2 ? mAmber : mGlow, 0.52, 1.66, -0.14, 0, 0.25, 0, 0.85, 1.3, 0.85, 0.012);
    grp.add(pg);
  });
  if (window.CALDERON_CAPITAL_LAYOUT) {
    Object.assign(window.CALDERON_CAPITAL_LAYOUT.colosseum || {}, { roadParallel: true, minX: 73.2, maxY: 58.8, xWest: 73.2, ySouth: 58.8, pitX: 78.2, pitY: 53.8, innerR: 25.5, outerR: 48.0, galleryInnerR: 49.6, galleryOuterR: 54.0, spawnA: { gx: 86.0, gy: 42.0 }, spawnB: { gx: 94.0, gy: 42.0 } });
    const lms = (window.CALDERON_CAPITAL_LAYOUT.landmarks || []).filter((l) => l && l.id !== 'cinder_cask_pub' && l.id !== 'calderon_bank_hall' && l.id !== 'velvet_veil_brothel');
    const upLm = (id, patch) => { const f = lms.find((l) => l.id === id); if (f) Object.assign(f, patch); else lms.push(patch); };
    upLm('basilica_threshold', { id: 'basilica_threshold', kind: 'basilica', buildingType: 'basilica', walkIn: true, sectorHall: true, sx: -1, sy: -1, dRoad: 7.2, rInner: 25.2, rOuter: 54.2, wTiles: 0, dTiles: 0, gx: 28.0, gy: 28.0, col: '#7dd3fc', roof: '#1e293b', lbl: 'Grand Basilica of the Threshold', shortLbl: 'Grand Basilica' });
    upLm('basilica_crypt_stairs', { id: 'basilica_crypt_stairs', kind: 'crypt_stairs', gx: 48.5, gy: 34.5, col: '#c084fc', top: '#2e1065', lbl: 'Underground Crypt Stairwell (Dark Brethren)', shortLbl: 'Crypt Stairs (Dark Brethren)', optLbl: 'Descend Crypt Stairs (Dark Brethren)' });
    upLm('calderon_slayer_hall', { id: 'calderon_slayer_hall', kind: 'guild_hall', buildingType: 'guild_hall', guildId: 'slayers', walkIn: true, sectorHall: true, sx: -1, sy: 1, dRoad: 7.2, rInner: 25.2, rOuter: 54.2, wTiles: 0, dTiles: 0, gx: 28.0, gy: 104.0, col: '#f87171', roof: '#3b1818', lbl: "Slayer's Hunting Lodge, Pub & Velvet Suites", shortLbl: 'Slayer Lodge' });
    upLm('calderon_clan_citadel', { id: 'calderon_clan_citadel', kind: 'clan_citadel', buildingType: 'clan_citadel', walkIn: true, sectorHall: true, sx: 1, sy: 1, dRoad: 7.2, rInner: 25.2, rOuter: 54.2, wTiles: 0, dTiles: 0, gx: 104.0, gy: 104.0, col: '#60a5fa', roof: '#1e293b', lbl: 'Calderon Clan Citadel', shortLbl: 'Clan Citadel' });
    const rmIdx = lms.findIndex((l) => l && l.id === 'velvet_roulette_2');
    if (rmIdx >= 0) lms.splice(rmIdx, 1);
    upLm('velvet_roulette_1', { id: 'velvet_roulette_1', kind: 'roulette_table', tableId: 1, gx: 47.5, gy: 95.0, col: '#34d399', lbl: "Hans's Roulette Table", shortLbl: 'Roulette (Hans)', optLbl: 'Play Roulette (Host: Hans)' });
    upLm('lodge_blackjack_1', { id: 'lodge_blackjack_1', kind: 'blackjack_table', tableId: 1, gx: 38.5, gy: 86.5, col: '#fde047', lbl: "Hans's Blackjack Table", shortLbl: 'Blackjack (Hans)', optLbl: 'Play Blackjack (Host: Hans)' });
    [-0.95, 0, 0.95].forEach((bx, bi) => {
      upLm('lodge_blackjack_1_seat_' + bi, { id: 'lodge_blackjack_1_seat_' + bi, kind: 'lodge_seat', seatType: 'chair', tableId: 1, gx: +(38.5 + bx).toFixed(2), gy: 87.65, rotDeg: 180, faceYaw: Math.PI, col: '#fde047', lbl: 'Blackjack Seat', shortLbl: '', optLbl: 'Sit at Blackjack Table' });
    });
    // Zoned Slayer Lodge layout: West/Center-Left Poker Room (#1 Low 5k/10k, #2 Mid 25k/50k, #3 High 100k/200k),
    // Center-East Blackjack & Roulette Pit, South Cinder-Cask Pub Counter & Stools, North/West Hearths & Trophy Racks.
    const lodgePokerSpecs = [[1, 30.8, 84.5, '5k/10k'], [2, 31.8, 92.8, '25k/50k'], [3, 40.8, 94.8, '100k/200k']];
    lodgePokerSpecs.forEach(([tid, px, py, blindTag]) => {
      upLm('lodge_poker_' + tid, { id: 'lodge_poker_' + tid, kind: 'poker_table', tableId: tid, gx: px, gy: py, col: '#f59e0b', lbl: `Poker Table #${tid} (${blindTag} Blinds • Host: Hans)`, shortLbl: `Poker #${tid} (${blindTag})`, optLbl: `Play Poker #${tid} (${blindTag})` });
      [[0, -0.92, 0], [0, 0.92, Math.PI], [-1.35, 0, Math.PI * 0.5], [1.35, 0, -Math.PI * 0.5]].forEach(([ox, oy, fy], si) => {
        const sx = +(px + ox).toFixed(2), sy = +(py + oy).toFixed(2);
        upLm(`lodge_poker_${tid}_seat_${si}`, { id: `lodge_poker_${tid}_seat_${si}`, kind: 'lodge_seat', seatType: 'chair', tableId: tid, gx: sx, gy: sy, rotDeg: Math.round((fy * 180) / Math.PI), faceYaw: fy, col: '#d97706', lbl: `Poker #${tid} Seat`, shortLbl: '', optLbl: 'Sit at Poker Table' });
      });
    });
    [45.3, 46.4, 47.5, 48.6, 49.7].forEach((bx, bi) => {
      upLm('lodge_bar_stool_' + bi, { id: 'lodge_bar_stool_' + bi, kind: 'lodge_seat', seatType: 'stool', gx: bx, gy: 100.3, rotDeg: 0, faceYaw: 0, col: '#fbbf24', lbl: 'Bar Stool', shortLbl: '', optLbl: 'Sit at Bar Stool' });
    });
    upLm('colosseum_stairs_n', { gx: 75.1, gy: 10.4, galleryX: 75.1, galleryY: 14.8 }); upLm('colosseum_stairs_e', { gx: 121.6, gy: 56.9, galleryX: 117.2, galleryY: 56.9 });
    window.CALDERON_CAPITAL_LAYOUT.landmarks = lms;
    const agi = window.CALDERON_CAPITAL_LAYOUT.agilityCourse?.obstacles;
    if (Array.isArray(agi) && agi.length >= 10) [[34.0, 72.2, 0.0], [38.0, 88.0, 7.65], [57.5, 96.0, 7.65], [74.5, 96.0, 7.85], [94.0, 88.0, 7.85], [66.0, 62.0, 6.05], [46.5, 46.5, 8.75], [34.0, 34.0, 9.25], [58.0, 26.0, 8.75], [75.0, 26.0, 3.05]].forEach(([ax, ay, ae], idx) => { agi[idx].gx = ax; agi[idx].gy = ay; agi[idx].elevY = ae; });
  }
  mod._calderonSectorHelpers = { buildArcPlanar, addTower, addBoxT }; if (typeof buildCalderonBazaarAndCityBlocks === 'function') buildCalderonBazaarAndCityBlocks(mod, api, rig, mkM);
  const sectorRoofFor = (gx, gy, elevY = 0) => {
    if (elevY <= 1.5 || !Array.isArray(mod._calderonSectorRoofs)) return grp;
    const dxS = gx - cx, dyS = gy - cy, rS = Math.hypot(dxS, dyS);
    if (Math.abs(dxS) < 6.8 || Math.abs(dyS) < 6.8 || rS < 24.5 || rS > 55.0) return grp;
    const sx = dxS < 0 ? -1 : 1, sy = dyS < 0 ? -1 : 1;
    const hit = mod._calderonSectorRoofs.find((sr) => sr && sr.sx === sx && sr.sy === sy);
    return (hit && hit.roofG) || grp;
  };
  const agiObs = window.CALDERON_CAPITAL_LAYOUT?.agilityCourse?.obstacles || [];
  const addAgiDeck = (wx, wz, yTop, baseY = 0, targetGrp = grp) => {
    const legH = Math.max(0.8, yTop - baseY), pg = new THREE.Group(); pg.position.set(wx, baseY, wz);
    rig.addG(pg, new THREE.BoxGeometry(2.35, 0.22, 2.35), mWood, 0, legH - 0.11, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(pg, new THREE.BoxGeometry(2.50, 0.14, 2.50), mIron, 0, legH - 0.24, 0, 0, 0, 0, 1, 1, 1, 0.014);
    [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]].forEach(([px, pz]) => {
      rig.addG(pg, new THREE.CylinderGeometry(0.11, 0.14, legH, 6), mIron, px, legH * 0.5, pz, 0, 0, 0, 1, 1, 1, 0.014);
      if (baseY <= 0.1) rig.addG(pg, new THREE.BoxGeometry(0.42, 0.28, 0.42), mTrim, px, 0.14, pz, 0, 0, 0, 1, 1, 1, 0.012);
    });
    targetGrp.add(pg);
  };
  for (let i = 0; i < agiObs.length; i++) {
    const A = agiObs[i], wA = api.tileToWorld(A.gx, A.gy), yA = A.elevY || 0, tgA = sectorRoofFor(A.gx, A.gy, yA);
    if (i === 0 || A.obsType === 'climb') {
      const nextY = (agiObs[i + 1]?.elevY ?? 7.65), lh = Math.max(3.6, nextY + 0.2);
      [-0.30, 0.30].forEach((rx) => rig.addG(grp, new THREE.CylinderGeometry(0.06, 0.075, lh, 6), mIron, wA.x + rx, lh * 0.5, wA.z, 0, 0, 0, 1, 1, 1, 0.014));
      for (let r = 0.5; r < lh - 0.2; r += 0.55) rig.addG(grp, new THREE.CylinderGeometry(0.042, 0.042, 0.62, 6), mGold, wA.x, r, wA.z, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.010);
      addAgiDeck(wA.x, wA.z, lh, 0, grp);
    } else if (yA > 1.5) {
      addAgiDeck(wA.x, wA.z, yA, i === 5 ? 0 : (i === 9 ? 1.75 : Math.max(0, yA - 2.4)), tgA);
    }
    if (i >= agiObs.length - 1) continue;
    const B = agiObs[i + 1], bType = B.obsType || 'leap', wB = api.tileToWorld(B.gx, B.gy), yB = B.elevY || 7.65, dxW = wB.x - wA.x, dzW = wB.z - wA.z, lenXZ = Math.hypot(dxW, dzW), yaw = Math.atan2(dxW, dzW);
    if (lenXZ < 0.5 || lenXZ > 78 || B.isLapEnd) continue;
    const startY = i === 0 ? yB : yA, tgB = sectorRoofFor(B.gx, B.gy, yB), tgSpan = tgA !== grp ? tgA : tgB;
    if (bType === 'tightrope' || bType === 'swing' || bType === 'beam') {
      const topA = startY + 0.22, topB = yB + 0.22, dyW = topB - topA, len3 = Math.hypot(lenXZ, dyW), pitch = -Math.atan2(dyW, lenXZ);
      [[wA.x, wA.z, topA, tgA], [wB.x, wB.z, topB, tgB]].forEach(([px, pz, py, pTg]) => {
        rig.addG(pTg, new THREE.CylinderGeometry(0.09, 0.11, 1.15, 6), mIron, px, py + 0.35, pz, 0, 0, 0, 1, 1, 1, 0.014);
        rig.addG(pTg, new THREE.BoxGeometry(0.28, 0.12, 0.28), mIron, px, py + 0.12, pz, 0, 0, 0, 1, 1, 1, 0.010);
      });
      const span = new THREE.Group(); span.position.set((wA.x + wB.x) * 0.5, (topA + topB) * 0.5 + 0.12, (wA.z + wB.z) * 0.5); span.rotation.y = yaw;
      rig.addG(span, bType === 'beam' ? new THREE.BoxGeometry(0.56, 0.18, len3) : new THREE.CylinderGeometry(0.06, 0.06, len3, 6), bType === 'beam' ? mWood : mGold, 0, 0, 0, bType === 'beam' ? pitch : (Math.PI * 0.5 + pitch), 0, 0, 1, 1, 1, 0.014); tgSpan.add(span);
    } else {
      const lp = new THREE.Group(); lp.position.set(wA.x, startY, wA.z); lp.rotation.y = yaw;
      rig.addG(lp, new THREE.BoxGeometry(1.15, 0.16, 1.55), mWood, 0, 0.10, 0.72, -0.14, 0, 0, 1, 1, 1, 0.016);
      rig.addG(lp, new THREE.BoxGeometry(1.22, 0.12, 0.24), mGold, 0, 0.22, 1.38, -0.14, 0, 0, 1, 1, 1, 0.012); tgA.add(lp);
    }
  }
  batchStaticGroup25D(grp);
  const indRoofsG = new THREE.Group(), allRoofsG = new THREE.Group();
  (mod._calderonSectorRoofs || []).forEach((sr) => {
    batchStaticGroup25D(sr.roofG);
    sr.roofG.traverse((ch) => { if (ch.isMesh && ch.geometry) ch.geometry.userData._rsShared = true; });
    const cl = sr.roofG.clone(true); cl.traverse((c) => { c.visible = true; });
    allRoofsG.add(cl); indRoofsG.add(sr.roofG);
  });
  batchStaticGroup25D(allRoofsG);
  indRoofsG.visible = false; allRoofsG.visible = true;
  grp.add(indRoofsG); grp.add(allRoofsG);
  mod._calderonIndRoofsGrp = indRoofsG; mod._calderonAllRoofsBatch = allRoofsG;
  const caldMap = window.RS_THREE_LAYER_MAP_ENGINE?.maps?.calderon;
  if (caldMap && !caldMap._v16SectorColSynced) {
    caldMap._v16SectorColSynced = true;
    const setCol = (k, blocked) => { if (blocked) caldMap.collision[k] = 1; else if (caldMap.collision[k]) delete caldMap.collision[k]; };
    for (let y = 6; y <= 126; y++) for (let x = 6; x <= 126; x++) {
      const px = x + 0.5, py = y + 0.5, dx = px - cx, dy = py - cy, r = Math.hypot(dx, dy); if (r > 60.0) continue;
      const key = x + ',' + y;
      if (dx > 0 && dy < 0) {
        if ((px >= 73.6 && px <= 76.6 && py >= 10.2 && py <= 14.6) || (py >= 55.4 && py <= 58.4 && px >= 117.4 && px <= 122.0)) { setCol(key, false); continue; }
        if (!(px >= 72.8 && py <= 59.2 && r >= 25.2 && r <= 54.4)) { setCol(key, false); continue; }
        const walk = (px >= 73.6 && px <= 76.6 && py >= 13.0 && py <= 41.4) || (py >= 55.4 && py <= 58.4 && px >= 90.4 && px <= 119.0) || (r >= 49.6 && r <= 53.2 && px >= 73.6 && py <= 58.4) || (px >= 78.4 && py <= 53.6 && r >= 27.8 && r <= 47.7);
        setCol(key, !walk); continue;
      }
      const u = Math.abs(dx), v = Math.abs(dy), th = Math.atan2(v, u);
      if (u < 7.0 || v < 7.0 || r < 25.0 || r > 54.4) { setCol(key, false); continue; }
      const onU = u <= 8.1 && v >= 24.0 && v <= 53.9 && !(v >= 34.4 && v <= 41.6), onV = v <= 8.1 && u >= 24.0 && u <= 53.9 && !(u >= 34.4 && u <= 41.6);
      setCol(key, onU || onV || (r <= 26.2 && !(th >= 35.5 * d && th <= 54.5 * d)) || r >= 53.2);
    }
    [[57.2, 59.5], [60.2, 56.8], [71.2, 56.6], [57.2, 72.5], [59.0, 74.8], [73.2, 74.8], [74.8, 72.5]].forEach(([sx, sy]) => { for (let y = Math.floor(sy - 0.6); y <= Math.floor(sy + 0.6); y++) for (let x = Math.floor(sx - 0.8); x <= Math.floor(sx + 0.8); x++) caldMap.collision[x + ',' + y] = 1; });
    for (let bx = 44; bx <= 50; bx++) caldMap.collision[bx + ',101'] = 1;
    [22, 45, 68].forEach((dg) => { const bx = Math.floor(cx - Math.cos(dg * d) * 51.2), by = Math.floor(cy + Math.sin(dg * d) * 51.2); caldMap.collision[bx + ',' + by] = 1; });
    if (window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps) delete window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps.calderon;
    if (typeof window.RS_THREE_LAYER_MAP_ENGINE.getCellCollision === 'function') window.RS_THREE_LAYER_MAP_ENGINE.getCellCollision('calderon', 0, 0);
  }
  const zKey = 'calderon:132x132:rp1:' + ((caldMap && caldMap._studioRev) || 0) + ':0';
  if (mod._zoneMaskCache && !mod._zoneMaskCache._v16FourSectorMaskCleared) { mod._zoneMaskCache._v16FourSectorMaskCleared = true; delete mod._zoneMaskCache[zKey]; }
  if (mod._zoneMaskCache && !mod._zoneMaskCache[zKey]) {
    const S = 512, sx = S / 132, mc = document.createElement('canvas'); mc.width = mc.height = S; const mg = mc.getContext('2d'), tc = document.createElement('canvas'); tc.width = tc.height = S; const tg = tc.getContext('2d');
    mg.fillStyle = '#000000'; mg.fillRect(0, 0, S, S); tg.fillStyle = '#f8f5ef'; tg.fillRect(0, 0, S, S); mg.lineCap = tg.lineCap = 'round'; mg.lineJoin = tg.lineJoin = 'round';
    const road = (fn, wT) => { tg.strokeStyle = '#15121c'; tg.lineWidth = (wT + 0.95) * sx; fn(tg); tg.stroke(); tg.strokeStyle = '#fffdf8'; tg.lineWidth = wT * sx; fn(tg); tg.stroke(); mg.strokeStyle = '#ff0000'; mg.lineWidth = wT * sx; fn(mg); mg.stroke(); };
    road((g) => { g.beginPath(); g.moveTo(66 * sx, 6 * sx); g.lineTo(66 * sx, 126 * sx); g.moveTo(6 * sx, 66 * sx); g.lineTo(126 * sx, 66 * sx); }, 7.4);
    road((g) => { g.beginPath(); g.arc(66 * sx, 66 * sx, 57.4 * sx, 0, Math.PI * 2); }, 3.4); road((g) => { g.beginPath(); g.arc(66 * sx, 66 * sx, 21.8 * sx, 0, Math.PI * 2); }, 3.0);
    const traceSec = (g, qx, qy) => {
      const t0 = Math.asin(7.2 / 54.2), t1 = Math.PI * 0.5 - t0; g.beginPath();
      for (let i = 0; i <= 20; i++) { const t = t0 + (t1 - t0) * (i / 20), px = (cx + qx * Math.cos(t) * 54.2) * sx, py = (cy + qy * Math.sin(t) * 54.2) * sx; if (i === 0) g.moveTo(px, py); else g.lineTo(px, py); }
      for (let i = 20; i >= 0; i--) { const t = t0 + (t1 - t0) * (i / 20), rM = Math.max(25.2, 7.2 / Math.cos(t), 7.2 / Math.sin(t)); g.lineTo((cx + qx * Math.cos(t) * rM) * sx, (cy + qy * Math.sin(t) * rM) * sx); }
      g.closePath();
    };
    [[-1, -1], [-1, 1], [1, 1]].forEach(([qx, qy]) => { tg.fillStyle = '#efe8d8'; traceSec(tg, qx, qy); tg.fill(); tg.strokeStyle = '#15121c'; tg.lineWidth = 3.2; tg.stroke(); mg.fillStyle = '#ff0000'; traceSec(mg, qx, qy); mg.fill(); });
    tg.fillStyle = '#15121c'; tg.beginPath(); tg.arc(66 * sx, 66 * sx, 19.1 * sx, 0, Math.PI * 2); tg.fill(); tg.fillStyle = '#fffdf8'; tg.beginPath(); tg.arc(66 * sx, 66 * sx, 18.5 * sx, 0, Math.PI * 2); tg.fill();
    mg.fillStyle = '#ff0000'; mg.beginPath(); mg.arc(66 * sx, 66 * sx, 18.5 * sx, 0, Math.PI * 2); mg.fill();
    mg.save(); mg.beginPath(); mg.arc(66 * sx, 66 * sx, 48.2 * sx, -Math.PI * 0.5, 0); mg.arc(66 * sx, 66 * sx, 27.2 * sx, 0, -Math.PI * 0.5, true); mg.closePath(); mg.clip(); mg.fillStyle = '#00ff00'; mg.fillRect(78.0 * sx, 17.5 * sx, 36.0 * sx, 36.2 * sx); mg.restore();
    const mt = new THREE.CanvasTexture(mc); mt.wrapS = mt.wrapT = THREE.ClampToEdgeWrapping; mt._rsShared = true; mt.userData._rsShared = true; const tt = new THREE.CanvasTexture(tc); tt.encoding = THREE.sRGBEncoding; tt.wrapS = tt.wrapT = THREE.ClampToEdgeWrapping; tt._rsShared = true; tt.userData._rsShared = true; mod._zoneMaskCache[zKey] = { mask: mt, tint: tt };
  }
  if (!window._rs25dRpSurfWrapped) {
    const prevSurf = window.getRS25DSurfaceY, rpSurf = function (gx, gy) {
      if ((typeof state !== 'undefined' ? state?.stage?.mode : '') === 'calderon') {
        const r = Math.hypot(gx - cx, gy - cy); if (r <= 2.6) return 0.46; if (r <= 4.2) return 0.24;
        if (gx >= 73.6 && gx <= 76.6 && gy >= 10.4 && gy < 13.8) return Math.max(0, Math.min(1.75, ((gy - 10.4) / 3.4) * 1.75));
        if (gy >= 55.4 && gy <= 58.4 && gx > 118.2 && gx <= 121.6) return Math.max(0, Math.min(1.75, ((121.6 - gx) / 3.4) * 1.75));
        if ((gx >= 73.5 && gx <= 76.7 && gy >= 13.0 && gy <= 41.6) || (gy >= 55.3 && gy <= 58.5 && gx >= 90.2 && gx <= 119.0) || (r >= 49.5 && r <= 53.3 && gx >= 73.5 && gy <= 58.5)) return 1.75;
        return 0;
      }
      return typeof prevSurf === 'function' ? prevSurf(gx, gy) : 0;
    }; window._rs25dRpSurfWrapped = true; window.getRS25DSurfaceY = rpSurf;
  }
  if (!window._rsSectorNpcSynced && typeof window.getRoomOtherPlayers === 'function') {
    const origPeers = window.getRoomOtherPlayers, npcSec = { vaelen: [42.5, 42.5], kaelen: [49.5, 82.0], malygos: [36.5, 78.5], gormund: [47.5, 103.2], vane: [42.5, 79.5], lyra: [21.3, 84.1], camilla: [31.9, 100.1], seraphina: [47.9, 110.7], vivienne: [49.4, 95.5] };
    window._rsSectorNpcSynced = true; window.getRoomOtherPlayers = function () {
      const list = origPeers.apply(this, arguments);
      if (typeof state !== 'undefined' && state?.stage?.mode === 'calderon' && Array.isArray(list)) list.forEach((p) => { const c = p && p.isNpc && npcSec[p.npcId]; if (c) { p.gx = c[0]; p.gy = c[1]; } });
      return list;
    };
  }
}

function buildCalderonBazaarAndCityBlocks(mod, api, rig, mkM) {
  const TILE_W = mod.TILE_W || 2.0, TILE_Z = mod.TILE_Z || 3.5901, grp = mod.setDressGroup, cx = 66.0, cy = 66.0, d = Math.PI / 180;
  const mkArch = (k, o) => (typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex(k, o) : api.stoneTexList[0]);
  const caldShingTex = mkArch('shingles', { colA: '#d8dce2', colB: '#a4aab4', repX: 3, repY: 2 });
  const roofMats = { slate: mkM(0x465268, { map: caldShingTex, crease: 0.64 }), terra: mkM(0x8c4636, { map: caldShingTex, crease: 0.64 }), crimson: mkM(0x7c2a3a, { map: caldShingTex, crease: 0.64 }) };
  const awnMats = { emerald: mkM(0xbcb6ac, { map: mkArch('awning', { colA: '#28563a', colB: '#b8aa94' }), crease: 0.54 }), crimson: mkM(0xbcb6ac, { map: mkArch('awning', { colA: '#7a2224', colB: '#b8aa94' }), crease: 0.54 }), amber: mkM(0xbcb6ac, { map: mkArch('awning', { colA: '#965c1e', colB: '#b8aa94' }), crease: 0.54 }), royal: mkM(0xbcb6ac, { map: mkArch('awning', { colA: '#26426c', colB: '#b8aa94' }), crease: 0.54 }) };
  const mStone = mkM(0x7c746c, { map: api.stoneTexList[1], crease: 0.66 }), mAshlar = mkM(0x96897a, { map: api.stoneTexList[0], crease: 0.60 }), mPale = mkM(0xa69b8e, { map: api.stoneTexList[1], crease: 0.60 });
  const mTimber = mkM(0xc4b8a8, { map: mkArch('plaster_timber', { plaster: '#b6a58e', beam: '#342216', repX: 2, repY: 1 }), crease: 0.58 }), mRoseWall = mkM(0xc4b4b8, { map: mkArch('plaster_timber', { plaster: '#b89ea6', beam: '#381824', repX: 2, repY: 1 }), crease: 0.58 });
  const mBeam = mkM(0x362418, { map: mod.dockTex, crease: 0.66 }), mWood = mkM(0x62422a, { map: mod.dockTex, crease: 0.60 }), mParlor = mkM(0x522a2a, { map: mod.dockTex, crease: 0.56 }), mCrate = mkM(0x7c5a3a, { map: mod.dockTex, crease: 0.60 });
  const mIron = mkM(0x1c1a24, { crease: 0.66 }), mObs = mkM(0x221b2c, { map: api.stoneTexList[2], crease: 0.68 }), mGold = mkM(0xb0802e, { map: api.stoneTexList[1], crease: 0.60 }), mIvory = mkM(0xb2a696, { map: api.stoneTexList[0], crease: 0.58 });
  const rugTex = mkArch('woven_rug', { repX: 2, repY: 6 }), feltTex = mkArch('felt_cloth', { repX: 4, repY: 4 });
  const mRugRoyal = mkM(0x28457a, { map: rugTex, crease: 0.52 }), mRugCrim = mkM(0x6e1f2c, { map: rugTex, crease: 0.52 }), mRugRose = mkM(0x7a2744, { map: rugTex, crease: 0.52 }), mRugFelt = mkM(0x1d5234, { map: feltTex, crease: 0.54 });
  const mWin = mkM(0xffe082, { rough: 0.96, metal: 0.0, crease: 0.32 }), mLava = mkM(0xff4d2e, { rough: 0.96, metal: 0.0, crease: 0.36 }), mSewer = mkM(0x84cc16, { rough: 0.96, metal: 0.0, crease: 0.36 }), mCyan = mkM(0x67e8f9, { rough: 0.96, metal: 0.0, crease: 0.34 }), mRuby = mkM(0xfb7185, { rough: 0.96, metal: 0.0, crease: 0.34 }), mViolet = mkM(0xc084fc, { rough: 0.96, metal: 0.0, crease: 0.34 });
  const geP = api.tileToWorld(66.0, 66.0), geG = new THREE.Group(); geG.position.set(geP.x, 0.46, geP.z);
  rig.addG(geG, new THREE.CylinderGeometry(4.35, 4.65, 0.24, 6), mIron, 0, 0.12, 0, 0, 0, 0, 1, 1, 1, 0.022);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, rx = Math.cos(a) * 3.4, rz = Math.sin(a) * 3.4; rig.addG(geG, new THREE.CylinderGeometry(0.24, 0.30, 3.1, 7), mAshlar, rx, 1.55, rz, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(geG, new THREE.BoxGeometry(0.76, 0.28, 0.76), mIron, rx, 3.15, rz, 0, 0, 0, 1, 1, 1, 0.020); }
  rig.addG(geG, new THREE.CylinderGeometry(4.15, 4.35, 0.40, 6), mIron, 0, 3.44, 0, 0, 0, 0, 1, 1, 1, 0.026); rig.addG(geG, new THREE.ConeGeometry(4.40, 2.02, 6), roofMats.slate, 0, 4.60, 0, 0, 0, 0, 1, 1, 1, 0.028);
  rig.addG(geG, new THREE.OctahedronGeometry(0.48, 0), mGold, 0, 5.92, 0, 0, 0, 0, 1, 1.38, 1, 0.022); rig.addG(geG, new THREE.CylinderGeometry(1.48, 1.68, 0.94, 7), mStone, 0, 0.47, 0, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(geG, new THREE.CylinderGeometry(1.62, 1.62, 0.16, 7), mIron, 0, 0.98, 0, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(geG, new THREE.TorusGeometry(1.78, 0.07, 6, 14), mGold, 0, 0.20, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.014); grp.add(geG);
  const bkP = api.tileToWorld(75.2, 62.2), bkG = new THREE.Group(); bkG.position.set(bkP.x, 0, bkP.z); bkG.rotation.y = -0.35;
  rig.addG(bkG, new THREE.BoxGeometry(3.8, 0.22, 2.5), mIron, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(bkG, new THREE.BoxGeometry(3.4, 1.14, 1.05), mAshlar, 0, 0.68, 0.35, 0, 0, 0, 1, 1, 1, 0.020);
  for (let b = -1.2; b <= 1.25; b += 0.6) rig.addG(bkG, new THREE.CylinderGeometry(0.045, 0.045, 1.15, 6), mGold, b, 1.82, 0.35, 0, 0, 0, 1, 1, 1, 0.010);
  rig.addG(bkG, new THREE.BoxGeometry(3.9, 0.28, 2.7), roofMats.slate, 0, 2.52, 0, 0.08, 0, 0, 1, 1, 1, 0.022); rig.addG(bkG, new THREE.CylinderGeometry(0.68, 0.68, 0.28, 12), mGold, 0, 1.45, -0.78, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.018); grp.add(bkG);
  [[57.2, 59.5, 0.55, 'emerald', 'potion'], [60.2, 56.8, 0.25, 'emerald', 'herb'], [71.2, 56.6, -0.25, 'crimson', 'weapon'], [57.2, 72.5, 2.55, 'amber', 'bread'], [59.0, 74.8, 2.85, 'amber', 'cask'], [73.2, 74.8, -2.85, 'royal', 'silk'], [74.8, 72.5, -2.55, 'royal', 'curio']].forEach(([sx, sy, rot, awnKey, goods]) => {
    const wp = api.tileToWorld(sx, sy), sg = new THREE.Group(); sg.position.set(wp.x, 0, wp.z); sg.rotation.y = rot;
    rig.addG(sg, new THREE.BoxGeometry(3.4, 0.14, 2.3), mStone, 0, 0.07, 0, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(sg, new THREE.BoxGeometry(3.1, 0.98, 1.15), mWood, 0, 0.56, 0.35, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(sg, new THREE.BoxGeometry(3.26, 0.12, 1.32), mCrate, 0, 1.08, 0.35, 0, 0, 0, 1, 1, 1, 0.016);
    [[-1.42, -0.85], [1.42, -0.85], [-1.42, 0.85], [1.42, 0.85]].forEach(([px, pz]) => rig.addG(sg, new THREE.CylinderGeometry(0.09, 0.10, 2.45, 6), mBeam, px, 1.28, pz, 0, 0, 0, 1, 1, 1, 0.014));
    rig.addG(sg, new THREE.BoxGeometry(3.55, 0.24, 2.45), awnMats[awnKey], 0, 2.48, 0.05, 0.16, 0, 0, 1, 1, 1, 0.020); rig.addG(sg, new THREE.CylinderGeometry(0.34, 0.38, 0.82, 8), mWood, -1.95, 0.41, 0.35, 0, 0, 0, 1, 1, 1, 0.016);
    if (goods === 'potion' || goods === 'herb') [-0.8, 0, 0.8].forEach((gx, i) => rig.addG(sg, new THREE.CylinderGeometry(0.12, 0.16, 0.36, 7), i === 1 ? mCyan : mSewer, gx, 1.32, 0.35, 0, 0, 0, 1, 1, 1, 0.012));
    else if (goods === 'weapon') [-0.7, 0.1, 0.8].forEach((gx) => rig.addG(sg, new THREE.BoxGeometry(0.42, 0.52, 0.12), mIron, gx, 1.38, 0.35, -0.2, 0, 0, 1, 1, 1, 0.014));
    else [-0.7, 0.2].forEach((gx) => rig.addG(sg, new THREE.DodecahedronGeometry(0.26, 0), mCrate, gx, 1.30, 0.35, 0, 0, 0, 1.2, 0.8, 1, 0.014));
    grp.add(sg);
  });
  const tsP = api.tileToWorld(66.0, 53.5), tsG = new THREE.Group(); tsG.position.set(tsP.x, 0, tsP.z);
  rig.addG(tsG, new THREE.CylinderGeometry(2.65, 2.95, 0.36, 12), mIron, 0, 0.18, 0, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(tsG, new THREE.CylinderGeometry(2.05, 2.05, 0.12, 12), mLava, 0, 0.34, 0, 0, 0, 0, 1, 1, 1, 0.014);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25; rig.addG(tsG, new THREE.BoxGeometry(0.58, 2.35, 0.58), mIron, Math.cos(a) * 2.35, 1.22, Math.sin(a) * 2.35, -Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18, 1, 1, 1, 0.020); }
  rig.addG(tsG, new THREE.OctahedronGeometry(0.62, 0), mLava, 0, 2.15, 0, 0, 0.4, 0, 0.85, 1.55, 0.85, 0.020); grp.add(tsG);
  [[62.6, 69.8], [69.4, 69.8], [63.6, 78.6], [68.4, 78.6], [62.6, 62.2], [69.4, 62.2]].forEach(([lx, ly]) => {
    const lp = api.tileToWorld(lx, ly), lg = new THREE.Group(); lg.position.set(lp.x, 0, lp.z);
    rig.addG(lg, new THREE.CylinderGeometry(0.28, 0.36, 0.34, 6), mStone, 0, 0.17, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(lg, new THREE.CylinderGeometry(0.08, 0.11, 2.55, 6), mIron, 0, 1.56, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(lg, new THREE.BoxGeometry(0.42, 0.50, 0.42), mWin, 0, 2.98, 0, 0, 0.4, 0, 1, 1, 1, 0.012);
    rig.addG(lg, new THREE.ConeGeometry(0.38, 0.34, 4), mIron, 0, 3.38, 0, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.014);
    rig.addG(lg, new THREE.OctahedronGeometry(0.12, 0), mGold, 0, 3.60, 0, 0, 0, 0, 1, 1.2, 1, 0.010);
    grp.add(lg);
  });
  [[61.2, 68.2, 0.45, mRugCrim], [70.8, 68.2, -0.45, mRugCrim], [61.2, 63.8, -0.45, mRugRoyal], [70.8, 63.8, 0.45, mRugRoyal]].forEach(([bx, by, rotB, bMat]) => {
    const bp = api.tileToWorld(bx, by), bg = new THREE.Group(); bg.position.set(bp.x, 0, bp.z); bg.rotation.y = rotB;
    rig.addG(bg, new THREE.BoxGeometry(0.68, 0.32, 0.68), mStone, 0, 0.16, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(bg, new THREE.CylinderGeometry(0.075, 0.095, 3.65, 6), mIron, 0, 2.02, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(bg, new THREE.BoxGeometry(1.18, 0.10, 0.10), mGold, 0, 3.55, 0.08, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(bg, new THREE.BoxGeometry(0.92, 1.75, 0.07), bMat, 0, 2.62, 0.12, 0.04, 0, 0, 1, 1, 1, 0.014);
    rig.addG(bg, new THREE.BoxGeometry(0.96, 0.12, 0.09), mGold, 0, 1.74, 0.14, 0.04, 0, 0, 1, 1, 1, 0.010);
    rig.addG(bg, new THREE.OctahedronGeometry(0.16, 0), mGold, 0, 3.98, 0, 0, 0, 0, 0.85, 1.4, 0.85, 0.012);
    grp.add(bg);
  });
  [[61.5, 76.5], [70.5, 76.5]].forEach(([gx, gy]) => {
    const sp = api.tileToWorld(gx, gy), sg = new THREE.Group(); sg.position.set(sp.x, 0, sp.z);
    rig.addG(sg, new THREE.BoxGeometry(2.5, 0.22, 2.5), mStone, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(sg, new THREE.BoxGeometry(1.75, 0.08, 1.75), mSewer, 0, 0.19, 0, 0, 0, 0, 1, 1, 1, 0.010);
    for (let b = -0.68; b <= 0.70; b += 0.34) { rig.addG(sg, new THREE.BoxGeometry(1.82, 0.08, 0.09), mIron, 0, 0.25, b, 0, 0, 0, 1, 1, 1, 0.010); rig.addG(sg, new THREE.BoxGeometry(0.09, 0.08, 1.82), mIron, b, 0.25, 0, 0, 0, 0, 1, 1, 1, 0.010); }
    grp.add(sg);
  });
  [[60.4, 79.2, 0.24, true], [71.6, 79.2, -0.24, false]].forEach(([cxG, cyG, rotC, hasBeacon]) => {
    const wp = api.tileToWorld(cxG, cyG), cg = new THREE.Group(); cg.position.set(wp.x, 0, wp.z); cg.rotation.y = rotC;
    rig.addG(cg, new THREE.BoxGeometry(1.20, 0.88, 1.06), mCrate, 0, 0.44, 0, 0, 0, 0, 1, 1, 1, 0.024);
    rig.addG(cg, new THREE.BoxGeometry(1.26, 0.11, 1.14), mIron, 0, 0.90, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(cg, new THREE.BoxGeometry(1.24, 0.09, 1.10), mIron, 0, 0.22, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(cg, new THREE.CylinderGeometry(0.32, 0.36, 0.82, 8), mWood, 0.92, 0.41, 0.12, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(cg, new THREE.TorusGeometry(0.33, 0.038, 5, 10), mIron, 0.92, 0.64, 0.12, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.012);
    if (hasBeacon) rig.addG(cg, new THREE.BoxGeometry(0.22, 0.28, 0.22), mLava, -0.45, 1.06, 0.10, 0, 0.25, 0, 1, 1, 1, 0.012);
    grp.add(cg);
  });
  [[59.8, 82.6, 0.18, mGold], [72.2, 82.6, -0.18, mIron]].forEach(([sxG, syG, rotS, trimM]) => {
    const wp = api.tileToWorld(sxG, syG), mg = new THREE.Group(); mg.position.set(wp.x, 0, wp.z); mg.rotation.y = rotS;
    rig.addG(mg, new THREE.BoxGeometry(1.48, 0.78, 0.94), mWood, 0, 0.39, 0, 0, 0, 0, 1, 1, 1, 0.022);
    rig.addG(mg, new THREE.BoxGeometry(1.54, 0.11, 1.00), trimM, 0, 0.81, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(mg, new THREE.CylinderGeometry(0.065, 0.085, 1.72, 6), mIron, -0.62, 0.86, -0.34, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(mg, new THREE.BoxGeometry(0.25, 0.32, 0.25), mWin, -0.62, 1.76, -0.34, 0, 0.3, 0, 1, 1, 1, 0.012);
    grp.add(mg);
  });
  [[57.8, 85.2, 0.28], [74.2, 85.2, -0.28]].forEach(([pxG, pyG, rotP]) => {
    const wp = api.tileToWorld(pxG, pyG), pg = new THREE.Group(); pg.position.set(wp.x, 0, wp.z); pg.rotation.y = rotP;
    rig.addG(pg, new THREE.BoxGeometry(1.06, 0.76, 0.96), mCrate, 0, 0.38, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(pg, new THREE.CylinderGeometry(0.11, 0.13, 1.45, 6), mBeam, 0.72, 0.72, -0.18, 0, 0, 0, 1, 1, 1, 0.014);
    [-0.14, 0.14].forEach((sz) => rig.addG(pg, new THREE.CylinderGeometry(0.032, 0.038, 2.25, 6), mIron, 0.72, 1.12, -0.18 + sz, 0.06, 0, 0, 1, 1, 1, 0.010));
    grp.add(pg);
  });
  [[60.6, 87.6, 0.15], [71.4, 87.6, -0.15]].forEach(([bxG, byG, rotB]) => {
    const wp = api.tileToWorld(bxG, byG), bg = new THREE.Group(); bg.position.set(wp.x, 0, wp.z); bg.rotation.y = rotB;
    rig.addG(bg, new THREE.CylinderGeometry(0.24, 0.30, 0.96, 6), mStone, 0, 0.48, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(bg, new THREE.BoxGeometry(0.56, 0.12, 0.56), mIron, 0, 0.98, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(bg, new THREE.BoxGeometry(0.92, 0.54, 0.76), mWood, 0.78, 0.27, 0.08, 0, 0.2, 0, 1, 1, 1, 0.018);
    grp.add(bg);
  });
  [[88.5, 45.5, 0.35], [96.5, 45.5, -0.35], [89.5, 38.0, 0.20]].forEach(([axG, ayG, rotA], ai) => {
    const wp = api.tileToWorld(axG, ayG), ag = new THREE.Group(); ag.position.set(wp.x, 0, wp.z); ag.rotation.y = rotA;
    rig.addG(ag, new THREE.CylinderGeometry(0.24, 0.32, 0.28, 6), mIron, 0, 0.14, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(ag, new THREE.CylinderGeometry(0.08, 0.11, 3.4, 6), mIron, 0, 1.7, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(ag, new THREE.BoxGeometry(0.85, 0.10, 0.10), mIron, 0.40, 3.2, 0, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(ag, new THREE.BoxGeometry(0.68, 1.45, 0.08), ai % 2 === 0 ? mRugCrim : mRugRoyal, 0.42, 2.42, 0.05, 0.06, 0, 0, 1, 1, 1, 0.014);
    rig.addG(ag, new THREE.OctahedronGeometry(0.16, 0), mGold, 0, 3.54, 0, 0, 0.35, 0, 0.85, 1.35, 0.85, 0.012);
    rig.addG(ag, new THREE.BoxGeometry(1.15, 0.46, 0.62), mCrate, -0.68, 0.23, 0.12, 0, 0.15, 0, 1, 1, 1, 0.018);
    grp.add(ag);
  });
  [[43.8, 99.6, 0.24], [52.2, 99.6, -0.24]].forEach(([lgX, lgY, rotL]) => {
    const wp = api.tileToWorld(lgX, lgY), lg = new THREE.Group(); lg.position.set(wp.x, 0.18, wp.z); lg.rotation.y = rotL;
    rig.addG(lg, new THREE.BoxGeometry(1.04, 0.72, 0.92), mCrate, 0, 0.36, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(lg, new THREE.CylinderGeometry(0.28, 0.32, 0.74, 8), mWood, 0.82, 0.37, 0.08, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(lg, new THREE.TorusGeometry(0.29, 0.03, 5, 10), mIron, 0.82, 0.58, 0.08, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.010);
    grp.add(lg);
  });
  [[58.4, 77.6, 0.20], [73.6, 77.6, -0.20]].forEach(([sgX, sgY, rotS]) => {
    const wp = api.tileToWorld(sgX, sgY), sg = new THREE.Group(); sg.position.set(wp.x, 0, wp.z); sg.rotation.y = rotS;
    rig.addG(sg, new THREE.BoxGeometry(0.96, 0.24, 0.96), mStone, 0, 0.12, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(sg, new THREE.BoxGeometry(0.84, 0.64, 0.78), mCrate, 0, 0.56, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(sg, new THREE.BoxGeometry(0.26, 0.32, 0.26), mWin, 0.56, 0.40, 0.06, 0, 0.35, 0, 1, 1, 1, 0.012);
    grp.add(sg);
  });
  [[60.8, 55.2, 0.18], [71.2, 55.2, -0.18]].forEach(([ngX, ngY, rotN]) => {
    const wp = api.tileToWorld(ngX, ngY), ng = new THREE.Group(); ng.position.set(wp.x, 0, wp.z); ng.rotation.y = rotN;
    rig.addG(ng, new THREE.BoxGeometry(1.12, 0.14, 0.96), mBeam, 0, 0.07, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(ng, new THREE.BoxGeometry(0.98, 0.72, 0.84), mCrate, 0, 0.50, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(ng, new THREE.CylinderGeometry(0.28, 0.32, 0.70, 8), mWood, 0.84, 0.35, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    grp.add(ng);
  });
  [[60.2, 84.8, 0.22], [71.8, 84.8, -0.22]].forEach(([fgX, fgY, rotF]) => {
    const wp = api.tileToWorld(fgX, fgY), fg = new THREE.Group(); fg.position.set(wp.x, 0, wp.z); fg.rotation.y = rotF;
    rig.addG(fg, new THREE.BoxGeometry(1.02, 0.68, 0.88), mCrate, 0, 0.34, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(fg, new THREE.CylinderGeometry(0.26, 0.30, 0.66, 8), mWood, 0.78, 0.33, 0.08, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(fg, new THREE.TorusGeometry(0.27, 0.03, 5, 10), mIron, 0.78, 0.52, 0.08, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.010);
    grp.add(fg);
  });
  [[58.6, 67.6, 0.16], [73.4, 67.6, -0.16]].forEach(([wgX, wgY, rotW]) => {
    const wp = api.tileToWorld(wgX, wgY), wg = new THREE.Group(); wg.position.set(wp.x, 0, wp.z); wg.rotation.y = rotW;
    rig.addG(wg, new THREE.BoxGeometry(0.94, 0.22, 0.94), mStone, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(wg, new THREE.BoxGeometry(0.82, 0.60, 0.74), mCrate, 0, 0.52, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(wg, new THREE.BoxGeometry(0.24, 0.28, 0.24), mWin, 0.52, 0.36, 0.06, 0, 0.35, 0, 1, 1, 1, 0.012);
    grp.add(wg);
  });
  [[60.8, 59.8, 0.18], [71.2, 59.8, -0.18]].forEach(([ugX, ugY, rotU], ui) => {
    const wp = api.tileToWorld(ugX, ugY), ug = new THREE.Group(); ug.position.set(wp.x, 0, wp.z); ug.rotation.y = rotU;
    rig.addG(ug, new THREE.BoxGeometry(1.04, 0.62, 0.86), mIron, 0, 0.31, 0, 0, 0, 0, 1, 1, 1, 0.022);
    rig.addG(ug, new THREE.CylinderGeometry(0.28, 0.32, 0.68, 8), mCrate, 0.78, 0.34, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(ug, new THREE.OctahedronGeometry(0.22, 0), ui === 0 ? mCyan : mGold, 0, 0.82, 0, 0, 0.25, 0, 0.9, 1.25, 0.9, 0.012);
    grp.add(ug);
  });
  [[60.2, 88.8, 0.20], [71.8, 88.8, -0.20]].forEach(([lgX, lgY, rotL], li) => {
    const wp = api.tileToWorld(lgX, lgY), lg = new THREE.Group(); lg.position.set(wp.x, 0, wp.z); lg.rotation.y = rotL;
    rig.addG(lg, new THREE.BoxGeometry(1.02, 0.24, 0.98), mIron, 0, 0.12, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(lg, new THREE.CylinderGeometry(0.36, 0.42, 0.54, 7), mBeam, 0, 0.51, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(lg, new THREE.BoxGeometry(0.28, 0.32, 0.28), li === 0 ? mRuby : mWin, 0.56, 0.40, 0.06, 0, 0.35, 0, 1, 1, 1, 0.012);
    grp.add(lg);
  });
  [[60.8, 63.6, 0.16], [71.2, 63.6, -0.16]].forEach(([jgX, jgY, rotJ]) => {
    const wp = api.tileToWorld(jgX, jgY), jg = new THREE.Group(); jg.position.set(wp.x, 0, wp.z); jg.rotation.y = rotJ;
    rig.addG(jg, new THREE.BoxGeometry(1.04, 0.14, 0.90), mBeam, 0, 0.07, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(jg, new THREE.BoxGeometry(0.92, 0.66, 0.78), mCrate, 0, 0.47, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(jg, new THREE.CylinderGeometry(0.26, 0.30, 0.64, 8), mWood, 0.78, 0.32, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    grp.add(jg);
  });
  [[60.2, 92.4, 0.20], [71.8, 92.4, -0.20]].forEach(([sgX, sgY, rotS]) => {
    const wp = api.tileToWorld(sgX, sgY), sg = new THREE.Group(); sg.position.set(wp.x, 0, wp.z); sg.rotation.y = rotS;
    rig.addG(sg, new THREE.BoxGeometry(0.98, 0.66, 0.84), mCrate, 0, 0.33, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(sg, new THREE.CylinderGeometry(0.26, 0.30, 0.64, 8), mWood, 0.78, 0.32, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(sg, new THREE.TorusGeometry(0.27, 0.03, 5, 10), mIron, 0.78, 0.52, 0.06, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.010);
    grp.add(sg);
  });
  [[58.6, 71.8, 0.16], [73.4, 71.8, -0.16]].forEach(([egX, egY, rotE]) => {
    const wp = api.tileToWorld(egX, egY), eg = new THREE.Group(); eg.position.set(wp.x, 0, wp.z); eg.rotation.y = rotE;
    rig.addG(eg, new THREE.BoxGeometry(0.94, 0.22, 0.94), mStone, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(eg, new THREE.BoxGeometry(0.82, 0.60, 0.74), mCrate, 0, 0.52, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(eg, new THREE.BoxGeometry(0.24, 0.28, 0.24), mWin, 0.52, 0.36, 0.06, 0, 0.35, 0, 1, 1, 1, 0.012);
    grp.add(eg);
  });
  [[60.8, 67.6, 0.16], [71.2, 67.6, -0.16]].forEach(([cgX, cgY, rotC]) => {
    const wp = api.tileToWorld(cgX, cgY), cg = new THREE.Group(); cg.position.set(wp.x, 0, wp.z); cg.rotation.y = rotC;
    rig.addG(cg, new THREE.BoxGeometry(0.96, 0.66, 0.82), mCrate, 0, 0.33, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(cg, new THREE.CylinderGeometry(0.26, 0.30, 0.64, 8), mWood, 0.76, 0.32, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(cg, new THREE.BoxGeometry(0.32, 0.12, 0.32), mGold, 0, 0.70, 0, 0, 0, 0, 1, 1, 1, 0.012);
    grp.add(cg);
  });
  [[60.2, 95.6, 0.18], [71.8, 95.6, -0.18]].forEach(([rgX, rgY, rotR]) => {
    const wp = api.tileToWorld(rgX, rgY), rg = new THREE.Group(); rg.position.set(wp.x, 0, wp.z); rg.rotation.y = rotR;
    rig.addG(rg, new THREE.BoxGeometry(0.94, 0.22, 0.94), mStone, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(rg, new THREE.BoxGeometry(0.84, 0.62, 0.76), mCrate, 0, 0.53, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(rg, new THREE.BoxGeometry(0.24, 0.28, 0.24), mWin, 0.54, 0.36, 0.06, 0, 0.35, 0, 1, 1, 1, 0.012);
    grp.add(rg);
  });
  [[60.2, 99.2, 0.18], [71.8, 99.2, -0.18]].forEach(([pgX, pgY, rotP]) => {
    const wp = api.tileToWorld(pgX, pgY), pg = new THREE.Group(); pg.position.set(wp.x, 0, wp.z); pg.rotation.y = rotP;
    rig.addG(pg, new THREE.BoxGeometry(0.96, 0.64, 0.82), mCrate, 0, 0.32, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(pg, new THREE.CylinderGeometry(0.26, 0.30, 0.62, 8), mWood, 0.76, 0.31, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(pg, new THREE.BoxGeometry(0.32, 0.12, 0.32), mGold, 0, 0.68, 0, 0, 0, 0, 1, 1, 1, 0.012);
    grp.add(pg);
  });
  [[60.2, 102.8, 0.22], [71.8, 102.8, -0.22]].forEach(([kgX, kgY, rotK], ki) => {
    const wp = api.tileToWorld(kgX, kgY), kg = new THREE.Group(); kg.position.set(wp.x, 0, wp.z); kg.rotation.y = rotK;
    rig.addG(kg, new THREE.BoxGeometry(1.28, 0.18, 0.56), mBeam, 0, 0.09, 0, 0, 0, 0, 1, 1, 1, 0.018);
    [-0.48, 0.48].forEach((px) => rig.addG(kg, new THREE.BoxGeometry(0.14, 1.48, 0.16), mIron, px, 0.78, -0.06, -0.10, 0, 0, 1, 1, 1, 0.014));
    rig.addG(kg, new THREE.BoxGeometry(0.14, 1.36, 0.10), mGold, -0.22, 0.86, 0.06, 0.12, 0, 0.08, 1, 1, 1, 0.012);
    rig.addG(kg, new THREE.BoxGeometry(0.16, 1.42, 0.12), ki === 0 ? mRuby : mCyan, 0.22, 0.88, 0.06, 0.12, 0, -0.08, 1, 1, 1, 0.012);
    rig.addG(kg, new THREE.CylinderGeometry(0.28, 0.32, 0.66, 8), mWood, 0.88, 0.33, 0.08, 0, 0, 0, 1, 1, 1, 0.016);
    grp.add(kg);
  });
  [[60.2, 106.4, 0.18], [71.8, 106.4, -0.18]].forEach(([zgX, zgY, rotZ], zi) => {
    const wp = api.tileToWorld(zgX, zgY), zg = new THREE.Group(); zg.position.set(wp.x, 0, wp.z); zg.rotation.y = rotZ;
    rig.addG(zg, new THREE.CylinderGeometry(0.38, 0.48, 0.44, 7), mIron, 0, 0.22, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(zg, new THREE.ConeGeometry(0.42, 0.56, 7), zi === 0 ? mLava : mWin, 0, 0.66, 0, 0, 0, 0, 1.05, 1, 1.05, 0.012);
    rig.addG(zg, new THREE.BoxGeometry(0.92, 0.56, 0.74), mCrate, 0.82, 0.28, 0.06, 0, 0.16, 0, 1, 1, 1, 0.018);
    grp.add(zg);
  });
  [[60.8, 79.2, 0.16], [71.2, 79.2, -0.16]].forEach(([agX, agY, rotA]) => {
    const wp = api.tileToWorld(agX, agY), ag = new THREE.Group(); ag.position.set(wp.x, 0, wp.z); ag.rotation.y = rotA;
    rig.addG(ag, new THREE.BoxGeometry(0.94, 0.22, 0.94), mStone, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(ag, new THREE.BoxGeometry(0.84, 0.62, 0.76), mCrate, 0, 0.53, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(ag, new THREE.BoxGeometry(0.24, 0.28, 0.24), mWin, 0.54, 0.36, 0.06, 0, 0.35, 0, 1, 1, 1, 0.012);
    grp.add(ag);
  });
  [[60.8, 75.6, 0.16], [71.2, 75.6, -0.16]].forEach(([ggX, ggY, rotG]) => {
    const wp = api.tileToWorld(ggX, ggY), gg = new THREE.Group(); gg.position.set(wp.x, 0, wp.z); gg.rotation.y = rotG;
    rig.addG(gg, new THREE.BoxGeometry(0.96, 0.66, 0.82), mCrate, 0, 0.33, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(gg, new THREE.CylinderGeometry(0.26, 0.30, 0.64, 8), mWood, 0.76, 0.32, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(gg, new THREE.BoxGeometry(0.32, 0.12, 0.32), mGold, 0, 0.70, 0, 0, 0, 0, 1, 1, 1, 0.012);
    grp.add(gg);
  });
  [[60.8, 71.8, 0.16], [71.2, 71.8, -0.16]].forEach(([mgX, mgY, rotM]) => {
    const wp = api.tileToWorld(mgX, mgY), mg = new THREE.Group(); mg.position.set(wp.x, 0, wp.z); mg.rotation.y = rotM;
    rig.addG(mg, new THREE.BoxGeometry(0.94, 0.22, 0.94), mStone, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(mg, new THREE.BoxGeometry(0.84, 0.62, 0.76), mCrate, 0, 0.53, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(mg, new THREE.BoxGeometry(0.24, 0.28, 0.24), mWin, 0.54, 0.36, 0.06, 0, 0.35, 0, 1, 1, 1, 0.012);
    grp.add(mg);
  });
  [[60.8, 57.6, 0.16], [71.2, 57.6, -0.16]].forEach(([ngX, ngY, rotN]) => {
    const wp = api.tileToWorld(ngX, ngY), ng = new THREE.Group(); ng.position.set(wp.x, 0, wp.z); ng.rotation.y = rotN;
    rig.addG(ng, new THREE.BoxGeometry(0.96, 0.66, 0.82), mCrate, 0, 0.33, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(ng, new THREE.BoxGeometry(1.02, 0.08, 0.88), mIron, 0, 0.67, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(ng, new THREE.CylinderGeometry(0.26, 0.30, 0.64, 8), mWood, 0.76, 0.32, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(ng, new THREE.BoxGeometry(0.32, 0.12, 0.32), mGold, 0, 0.74, 0, 0, 0, 0, 1, 1, 1, 0.012);
    grp.add(ng);
  });
  const hlp = mod._calderonSectorHelpers || {}, arcP = hlp.buildArcPlanar, addTw = hlp.addTower, boxTG = (tg, x0, y0, x1, y1, h0, h1, mt, ik) => hlp.addBoxT && hlp.addBoxT(x0, y0, x1, y1, h0, h1, mt, ik || 0.024, tg);
  const pushQUp = (pos, uvs, idx, A, B, C, D) => {
    const b = pos.length / 3; pos.push(...A, ...B, ...C, ...D); [A, B, C, D].forEach((P) => uvs.push(P[0] * 0.16, P[2] * (0.16 * TILE_W / TILE_Z)));
    if ((B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]) >= 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3); else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  mod._calderonSectorRoofs = [];
  const caldWalls = Array.isArray(mod._calderonOuterWalls) ? mod._calderonOuterWalls.slice() : [];
  const pushCaldWallBox = (x0, y0, x1, y1) => {
    const xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1);
    caldWalls.push({ shape: 'box', gx: (xa + xb) * 0.5, gy: (ya + yb) * 0.5, hw: Math.max(0.28, (xb - xa) * 0.5), hh: Math.max(0.28, (yb - ya) * 0.5) });
  };
  const buildSectorHall = (qx, qy, sp) => {
    [[24.2, 34.4], [41.6, 53.6]].forEach(([s0, s1]) => {
      pushCaldWallBox(cx + qx * 7.2, cy + qy * s0, cx + qx * 8.0, cy + qy * s1);
      pushCaldWallBox(cx + qx * s0, cy + qy * 7.2, cx + qx * s1, cy + qy * 8.0);
    });
    [[16.5, 35.8], [54.2, 73.5]].forEach(([g0, g1]) => {
      for (let deg = g0; deg <= g1; deg += 2.2) caldWalls.push({ gx: cx + qx * Math.cos(deg * d) * 25.6, gy: cy + qy * Math.sin(deg * d) * 25.6, r: 0.65 });
    });
    for (let deg = 7.8; deg <= 82.2; deg += 1.5) caldWalls.push({ gx: cx + qx * Math.cos(deg * d) * 53.8, gy: cy + qy * Math.sin(deg * d) * 53.8, r: 0.72 });
    const roofG = new THREE.Group(), dR = 7.2, rIn = 25.2, rOut = 54.2, wH = sp.wH, rH = sp.rH;
    const t0 = Math.asin(dR / rOut), tA = Math.asin(dR / rIn), tB = Math.PI * 0.5 - tA, t1 = Math.PI * 0.5 - t0, knots = [];
    for (let i = 0; i < 4; i++) knots.push(t0 + (tA - t0) * (i / 4)); for (let i = 0; i <= 16; i++) knots.push(tA + (tB - tA) * (i / 16)); for (let i = 1; i <= 4; i++) knots.push(tB + (t1 - tB) * (i / 4));
    const ptQ = (r, t, y) => [(cx + qx * Math.cos(t) * r) * TILE_W, y, (cy + qy * Math.sin(t) * r) * TILE_Z], rMinF = (t) => Math.max(rIn, dR / Math.cos(t), dR / Math.sin(t));
    const fPos = [], fUv = [], fIdx = [], rPos = [], rUv = [], rIdx = [];
    for (let i = 0; i < knots.length - 1; i++) {
      const a = knots[i], b = knots[i + 1], rmA = rMinF(a), rmB = rMinF(b), mdA = (rmA + rOut) * 0.5, mdB = (rmB + rOut) * 0.5;
      pushQUp(fPos, fUv, fIdx, ptQ(rmA + 0.3, a, 0.18), ptQ(rmB + 0.3, b, 0.18), ptQ(rOut - 0.3, b, 0.18), ptQ(rOut - 0.3, a, 0.18));
      pushQUp(rPos, rUv, rIdx, ptQ(rmA - 0.45, a, wH + 0.32), ptQ(rmB - 0.45, b, wH + 0.32), ptQ(mdB, b, wH + rH + 0.20), ptQ(mdA, a, wH + rH + 0.20));
      pushQUp(rPos, rUv, rIdx, ptQ(mdA, a, wH + rH + 0.20), ptQ(mdB, b, wH + rH + 0.20), ptQ(rOut + 0.45, b, wH + 0.32), ptQ(rOut + 0.45, a, wH + 0.32));
      const P0 = ptQ(mdA, a, wH + rH + 0.28), P1 = ptQ(mdB, b, wH + rH + 0.28), dxR = P1[0] - P0[0], dzR = P1[2] - P0[2];
      rig.addG(roofG, new THREE.BoxGeometry(0.52, 0.34, Math.hypot(dxR, dzR) + 0.22), mBeam, (P0[0] + P1[0]) * 0.5, wH + rH + 0.30, (P0[2] + P1[2]) * 0.5, 0, Math.atan2(dxR, dzR), 0, 1, 1, 1, 0.020);
    }
    for (let st = 0; st < 3; st++) {
      const gh = (rH - 0.25) * 0.30, span = 10.5 * (1 - st * 0.30), yLo = wH + 0.32 + gh * st, yHi = yLo + gh;
      boxTG(roofG, cx + qx * (39.5 - span), cy + qy * 7.35, cx + qx * (39.5 + span), cy + qy * 7.85, yLo, yHi, sp.wallM, 0.018);
      boxTG(roofG, cx + qx * 7.35, cy + qy * (39.5 - span), cx + qx * 7.85, cy + qy * (39.5 + span), yLo, yHi, sp.wallM, 0.018);
    }
    const mkBuf = (P, U, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; };
    rig.addG(grp, mkBuf(fPos, fUv, fIdx), sp.floorM, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(roofG, mkBuf(rPos, rUv, rIdx), sp.roofM, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0.028);
    const toAng = (deg) => Math.atan2(qy * Math.sin(deg * d), qx * Math.cos(deg * d));
    const arcSeg = (r0, r1, y0, y1, deg0, deg1, segs, mat, tg) => {
      const A0 = toAng(deg0), A1 = toAng(deg1); let diff = A1 - A0; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
      if (arcP) arcP(r0, r1, y0, y1, diff >= 0 ? A0 : A0 + diff, diff >= 0 ? A0 + diff : A0, segs, mat, 0.024, tg);
    };
    const cutS = qy < 0, cutOut = qy > 0;
    [[24.2, 34.4], [41.6, 53.6]].forEach(([s0, s1]) => {
      boxTG(grp, cx + qx * 7.2, cy + qy * s0, cx + qx * 8.0, cy + qy * s1, 0, wH, sp.wallM); boxTG(grp, cx + qx * 7.1, cy + qy * s0, cx + qx * 8.1, cy + qy * s1, wH, wH + 0.28, mIron, 0.018);
      if (cutS) { boxTG(grp, cx + qx * s0, cy + qy * 7.2, cx + qx * s1, cy + qy * 8.0, 0, 1.08, sp.trimM); boxTG(roofG, cx + qx * s0, cy + qy * 7.2, cx + qx * s1, cy + qy * 8.0, 1.08, wH, sp.wallM); boxTG(roofG, cx + qx * s0, cy + qy * 7.1, cx + qx * s1, cy + qy * 8.1, wH, wH + 0.28, mIron, 0.018); }
      else { boxTG(grp, cx + qx * s0, cy + qy * 7.2, cx + qx * s1, cy + qy * 8.0, 0, wH, sp.wallM); boxTG(grp, cx + qx * s0, cy + qy * 7.1, cx + qx * s1, cy + qy * 8.1, wH, wH + 0.28, mIron, 0.018); }
    });
    boxTG(grp, cx + qx * 7.1, cy + qy * 34.1, cx + qx * 8.1, cy + qy * 41.9, wH - 0.85, wH + 0.25, sp.trimM); boxTG(cutS ? roofG : grp, cx + qx * 34.1, cy + qy * 7.1, cx + qx * 41.9, cy + qy * 8.1, wH - 0.85, wH + 0.25, sp.trimM);
    [34.2, 41.8].forEach((pP) => {
      boxTG(grp, cx + qx * 7.0, cy + qy * (pP - 0.45), cx + qx * 8.2, cy + qy * (pP + 0.45), 0, wH + 0.42, sp.trimM);
      boxTG(grp, cx + qx * (pP - 0.45), cy + qy * 7.0, cx + qx * (pP + 0.45), cy + qy * 8.2, 0, cutS ? 1.25 : wH + 0.42, sp.trimM);
      if (cutS) boxTG(roofG, cx + qx * (pP - 0.45), cy + qy * 7.0, cx + qx * (pP + 0.45), cy + qy * 8.2, 1.25, wH + 0.42, sp.trimM);
    });
    [[16.5, 35.8], [54.2, 73.5]].forEach(([g0, g1]) => {
      if (cutS) { arcSeg(25.2, 26.0, 0, 1.08, g0, g1, 10, sp.trimM, grp); arcSeg(25.2, 26.0, 1.08, wH, g0, g1, 10, sp.wallM, roofG); arcSeg(25.1, 26.1, wH, wH + 0.28, g0, g1, 10, mIron, roofG); }
      else { arcSeg(25.2, 26.0, 0, wH, g0, g1, 10, sp.wallM, grp); arcSeg(25.1, 26.1, wH, wH + 0.28, g0, g1, 10, mIron, grp); }
    });
    arcSeg(25.1, 26.1, wH - 0.85, wH + 0.30, 35.2, 54.8, 8, sp.trimM, cutS ? roofG : grp);
    [35.6, 54.4].forEach((dg) => { const wp = api.tileToWorld(cx + qx * Math.cos(dg * d) * 25.6, cy + qy * Math.sin(dg * d) * 25.6); rig.addG(grp, new THREE.CylinderGeometry(0.58, 0.68, cutS ? 1.35 : wH + 0.4, 8), sp.trimM, wp.x, (cutS ? 1.35 : wH + 0.4) * 0.5, wp.z, 0, 0, 0, 1, 1, 1, 0.022); });
    if (cutOut) { arcSeg(53.4, 54.2, 0, 1.08, 7.8, 82.2, 16, sp.trimM, grp); arcSeg(53.4, 54.2, 1.08, wH, 7.8, 82.2, 16, sp.wallM, roofG); arcSeg(53.3, 54.3, wH, wH + 0.28, 7.8, 82.2, 16, mIron, roofG); }
    else { arcSeg(53.4, 54.2, 0, wH, 7.8, 82.2, 16, sp.wallM, grp); arcSeg(53.3, 54.3, wH, wH + 0.28, 7.8, 82.2, 16, mIron, grp); }
    if (!(qx === -1 && qy === 1)) arcSeg(26.4, 49.2, 0.19, 0.25, 41.5, 48.5, 6, sp.rugM, grp);
    if (addTw) [[7.4, 24.4, false], [24.4, 7.4, cutS], [7.4, 53.5, cutOut], [53.5, 7.4, cutS], [Math.cos(45 * d) * 53.8, Math.sin(45 * d) * 53.8, cutOut]].forEach(([tu, tv, isC]) => {
      if (isC) { addTw(cx + qx * tu, cy + qy * tv, 1.15, 1.22, false, grp, 0); addTw(cx + qx * tu, cy + qy * tv, wH + 0.55 - 1.15, 1.18, true, roofG, 1.15); }
      else addTw(cx + qx * tu, cy + qy * tv, wH + 0.55, 1.22, true, grp, 0);
    });
    const spP = api.tileToWorld(cx + qx * Math.cos(45 * d) * 39.5, cy + qy * Math.sin(45 * d) * 39.5), topY = wH + rH;
    if (qx === -1 && qy === -1) {
      // NW Grand Basilica Crown: pillared cathedral dome, lantern cross spire, twin Gothic belfries, cross-transept & rose window
      rig.addG(roofG, new THREE.CylinderGeometry(5.1, 5.5, 3.6, 12), mPale, spP.x, topY + 1.5, spP.z, 0, 0, 0, 1, 1, 1, 0.028);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; rig.addG(roofG, new THREE.CylinderGeometry(0.32, 0.38, 3.8, 7), mIvory, spP.x + Math.cos(a) * 5.25, topY + 1.6, spP.z + Math.sin(a) * 5.25, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(roofG, new THREE.BoxGeometry(0.85, 1.9, 0.35), mCyan, spP.x + Math.cos(a + Math.PI / 8) * 5.08, topY + 1.6, spP.z + Math.sin(a + Math.PI / 8) * 5.08, 0, -a - Math.PI / 8, 0, 1, 1, 1, 0.012); }
      rig.addG(roofG, new THREE.SphereGeometry(5.25, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), roofMats.slate, spP.x, topY + 3.2, spP.z, 0, 0, 0, 1, 0.92, 1, 0.030);
      rig.addG(roofG, new THREE.TorusGeometry(5.22, 0.24, 6, 16), mGold, spP.x, topY + 3.3, spP.z, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.018);
      rig.addG(roofG, new THREE.CylinderGeometry(1.45, 1.65, 2.2, 8), mIvory, spP.x, topY + 8.6, spP.z, 0, 0, 0, 1, 1, 1, 0.020);
      rig.addG(roofG, new THREE.ConeGeometry(1.75, 3.4, 8), mGold, spP.x, topY + 11.4, spP.z, 0, 0, 0, 1, 1, 1, 0.022);
      rig.addG(roofG, new THREE.BoxGeometry(0.34, 2.6, 0.34), mGold, spP.x, topY + 14.0, spP.z, 0, 0, 0, 1, 1, 1, 0.014);
      rig.addG(roofG, new THREE.BoxGeometry(1.75, 0.34, 0.34), mGold, spP.x, topY + 14.4, spP.z, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.014);
      [25, 65].forEach((dg) => {
        const bp = api.tileToWorld(cx - Math.cos(dg * d) * 36.5, cy - Math.sin(dg * d) * 36.5);
        rig.addG(roofG, new THREE.BoxGeometry(3.2, 7.2, 3.2), mPale, bp.x, topY + 2.4, bp.z, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.024);
        rig.addG(roofG, new THREE.BoxGeometry(3.55, 0.45, 3.55), mStone, bp.x, topY + 6.1, bp.z, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.018);
        rig.addG(roofG, new THREE.BoxGeometry(1.4, 2.2, 3.35), mCyan, bp.x, topY + 4.2, bp.z, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.012);
        rig.addG(roofG, new THREE.ConeGeometry(2.55, 5.2, 4), roofMats.slate, bp.x, topY + 8.8, bp.z, 0, 0, 0, 1, 1, 1, 0.024);
        rig.addG(roofG, new THREE.OctahedronGeometry(0.45, 0), mGold, bp.x, topY + 11.8, bp.z, 0, 0, 0, 0.85, 1.5, 0.85, 0.014);
      });
      const rwP = api.tileToWorld(cx - Math.cos(45 * d) * 28.5, cy - Math.sin(45 * d) * 28.5);
      rig.addG(roofG, new THREE.BoxGeometry(6.8, 4.4, 2.4), mPale, rwP.x, topY + 0.8, rwP.z, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.022);
      rig.addG(roofG, new THREE.CylinderGeometry(1.75, 1.75, 0.45, 12), mCyan, rwP.x + 0.9, topY + 1.0, rwP.z + 0.9, Math.PI * 0.5, 0, -Math.PI * 0.25, 1, 1, 1, 0.016);
      rig.addG(roofG, new THREE.TorusGeometry(1.80, 0.22, 6, 14), mGold, rwP.x + 1.05, topY + 1.0, rwP.z + 1.05, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.014);
    } else if (qx === -1 && qy === 1) {
      // SW Slayer's Hunting Lodge Roof: radial heavy log rafters, 3 gabled lodge dormers, tall fieldstone chimney & antler entry gable
      [18, 30, 42, 54, 66, 76].forEach((dg) => {
        const pIn = api.tileToWorld(cx - Math.cos(dg * d) * 27.5, cy + Math.sin(dg * d) * 27.5), pOut = api.tileToWorld(cx - Math.cos(dg * d) * 53.0, cy + Math.sin(dg * d) * 53.0);
        const mx = (pIn.x + pOut.x) * 0.5, mz = (pIn.z + pOut.z) * 0.5, lenR = Math.hypot(pOut.x - pIn.x, pOut.z - pIn.z), yawR = Math.atan2(pOut.x - pIn.x, pOut.z - pIn.z);
        rig.addG(roofG, new THREE.BoxGeometry(0.68, 0.55, lenR * 0.52), mBeam, (pIn.x + mx) * 0.5, wH + rH * 0.55 + 0.35, (pIn.z + mz) * 0.5, -0.14, yawR, 0, 1, 1, 1, 0.018);
        rig.addG(roofG, new THREE.BoxGeometry(0.68, 0.55, lenR * 0.52), mBeam, (pOut.x + mx) * 0.5, wH + rH * 0.55 + 0.35, (pOut.z + mz) * 0.5, 0.14, yawR, 0, 1, 1, 1, 0.018);
      });
      [27, 45, 63].forEach((dg) => {
        const dp = api.tileToWorld(cx - Math.cos(dg * d) * 34.5, cy + Math.sin(dg * d) * 34.5), yawD = Math.atan2(Math.cos(dg * d), -Math.sin(dg * d));
        const dmG = new THREE.Group(); dmG.position.set(dp.x, topY - 0.65, dp.z); dmG.rotation.y = yawD;
        rig.addG(dmG, new THREE.BoxGeometry(3.8, 2.3, 4.4), mTimber, 0, 1.15, 0, 0, 0, 0, 1, 1, 1, 0.020);
        rig.addG(dmG, new THREE.BoxGeometry(2.1, 1.25, 0.24), mWin, 0, 1.2, 2.22, 0, 0, 0, 1, 1, 1, 0.012);
        rig.addG(dmG, new THREE.ConeGeometry(3.2, 2.1, 4), roofMats.terra, 0, 3.25, 0, 0, Math.PI * 0.25, 0, 1.05, 1, 1.22, 0.022);
        rig.addG(dmG, new THREE.BoxGeometry(0.32, 0.32, 5.2), mBeam, 0, 4.15, 0, 0, 0, 0, 1, 1, 1, 0.016);
        roofG.add(dmG);
      });
      const chP = api.tileToWorld(39.5, 76.5);
      rig.addG(roofG, new THREE.BoxGeometry(3.6, 7.6, 3.2), mStone, chP.x, topY + 2.4, chP.z, 0, 0, 0, 1, 1, 1, 0.026);
      rig.addG(roofG, new THREE.BoxGeometry(2.9, 3.2, 2.5), mAshlar, chP.x, topY + 7.4, chP.z, 0, 0, 0, 1, 1, 1, 0.022);
      rig.addG(roofG, new THREE.BoxGeometry(3.5, 0.48, 3.1), mIron, chP.x, topY + 9.2, chP.z, 0, 0, 0, 1, 1, 1, 0.018);
      rig.addG(roofG, new THREE.DodecahedronGeometry(0.95, 0), mLava, chP.x, topY + 9.8, chP.z, 0, 0, 0, 1.1, 0.65, 1.1, 0.014);
      const lgP = api.tileToWorld(cx - Math.cos(45 * d) * 28.0, cy + Math.sin(45 * d) * 28.0), lgG = new THREE.Group(); lgG.position.set(lgP.x, topY - 0.5, lgP.z); lgG.rotation.y = Math.PI * 0.75;
      rig.addG(lgG, new THREE.ConeGeometry(4.8, 3.2, 4), roofMats.terra, 0, 2.6, 0, 0, Math.PI * 0.25, 0, 1.1, 1, 1.1, 0.024);
      rig.addG(lgG, new THREE.DodecahedronGeometry(0.82, 0), mIron, 0, 2.1, 2.6, 0, 0, 0, 1.2, 1.0, 1.0, 0.016);
      [-1.05, 1.05].forEach((ax) => rig.addG(lgG, new THREE.ConeGeometry(0.22, 2.1, 6), mIvory, ax, 2.9, 2.7, 0.25, 0, ax < 0 ? 0.65 : -0.65, 1, 1, 1, 0.014));
      roofG.add(lgG);
    } else {
      // SE Calderon Clan Citadel Crown: fortified stone keep, crenellated battlements, 4 corner watch-turrets, cyan beacon & war banners
      const kpG = new THREE.Group(); kpG.position.set(spP.x, topY - 0.4, spP.z); kpG.rotation.y = Math.PI * 0.25;
      rig.addG(kpG, new THREE.BoxGeometry(9.6, 6.2, 9.6), mStone, 0, 3.1, 0, 0, 0, 0, 1, 1, 1, 0.028);
      rig.addG(kpG, new THREE.BoxGeometry(10.4, 0.55, 10.4), mObs, 0, 6.4, 0, 0, 0, 0, 1, 1, 1, 0.022);
      [[-4.4, -4.4], [4.4, -4.4], [-4.4, 4.4], [4.4, 4.4]].forEach(([tx, tz]) => {
        rig.addG(kpG, new THREE.CylinderGeometry(1.25, 1.40, 8.6, 8), mAshlar, tx, 4.3, tz, 0, 0, 0, 1, 1, 1, 0.024);
        rig.addG(kpG, new THREE.ConeGeometry(1.55, 2.4, 8), roofMats.slate, tx, 9.8, tz, 0, 0, 0, 1, 1, 1, 0.022);
        rig.addG(kpG, new THREE.OctahedronGeometry(0.32, 0), mGold, tx, 11.2, tz, 0, 0, 0, 0.9, 1.4, 0.9, 0.012);
      });
      [-3.0, -1.0, 1.0, 3.0].forEach((m) => {
        rig.addG(kpG, new THREE.BoxGeometry(1.05, 1.05, 0.72), mAshlar, m, 7.15, -4.85, 0, 0, 0, 1, 1, 1, 0.016);
        rig.addG(kpG, new THREE.BoxGeometry(1.05, 1.05, 0.72), mAshlar, m, 7.15, 4.85, 0, 0, 0, 1, 1, 1, 0.016);
        rig.addG(kpG, new THREE.BoxGeometry(0.72, 1.05, 1.05), mAshlar, -4.85, 7.15, m, 0, 0, 0, 1, 1, 1, 0.016);
        rig.addG(kpG, new THREE.BoxGeometry(0.72, 1.05, 1.05), mAshlar, 4.85, 7.15, m, 0, 0, 0, 1, 1, 1, 0.016);
      });
      rig.addG(kpG, new THREE.CylinderGeometry(1.4, 1.8, 1.2, 8), mIron, 0, 7.1, 0, 0, 0, 0, 1, 1, 1, 0.020);
      rig.addG(kpG, new THREE.OctahedronGeometry(1.05, 0), mCyan, 0, 8.8, 0, 0, 0, 0, 1, 1.55, 1, 0.020);
      [-2.8, 2.8].forEach((bx) => {
        rig.addG(kpG, new THREE.BoxGeometry(1.35, 3.6, 0.14), mRugRoyal, bx, 3.5, -4.92, 0, 0, 0, 1, 1, 1, 0.016);
        rig.addG(kpG, new THREE.BoxGeometry(1.45, 0.24, 0.18), mGold, bx, 5.3, -4.94, 0, 0, 0, 1, 1, 1, 0.012);
      });
      roofG.add(kpG);
    }
    mod._calderonSectorRoofs.push({ roofG, sx: qx, sy: qy });
  };
  [[-1, -1, { wH: 5.05, rH: 3.30, wallM: mPale, floorM: mAshlar, trimM: mStone, roofM: roofMats.slate, rugM: mRugRoyal, glowM: mCyan }], [-1, 1, { wH: 4.45, rH: 2.85, wallM: mTimber, floorM: mWood, trimM: mStone, roofM: roofMats.terra, rugM: mRugCrim, glowM: mWin }], [1, 1, { wH: 4.95, rH: 2.65, wallM: mStone, floorM: mAshlar, trimM: mObs, roofM: roofMats.slate, rugM: mRugRoyal, glowM: mCyan }]].forEach(([qx, qy, s]) => buildSectorHall(qx, qy, s));
  const altP = api.tileToWorld(37.5, 37.5), altG = new THREE.Group(); altG.position.set(altP.x, 0.18, altP.z); altG.rotation.y = Math.PI * 0.25;
  rig.addG(altG, new THREE.BoxGeometry(8.85, 0.34, 5.25), mIron, 0, 0.17, 0, 0, 0, 0, 1, 1, 1, 0.026);
  rig.addG(altG, new THREE.BoxGeometry(8.4, 0.26, 4.8), mIvory, 0, 0.36, 0, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(altG, new THREE.BoxGeometry(4.2, 1.18, 1.65), mIvory, 0, 1.04, -0.6, 0, 0, 0, 1, 1, 1, 0.024);
  rig.addG(altG, new THREE.BoxGeometry(4.45, 0.20, 1.85), mGold, 0, 1.70, -0.6, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(altG, new THREE.OctahedronGeometry(0.58, 0), mCyan, 0, 2.60, -0.6, 0, 0, 0, 1, 1.45, 1, 0.018); grp.add(altG);
  [31.5, 36.5, 41.5].forEach((rP) => [36, 54].forEach((dg) => { const wp = api.tileToWorld(cx - Math.cos(dg * d) * rP, cy - Math.sin(dg * d) * rP); rig.addG(grp, new THREE.CylinderGeometry(0.42, 0.52, 4.6, 10), mIvory, wp.x, 2.48, wp.z, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(grp, new THREE.BoxGeometry(1.12, 0.24, 1.12), mIron, wp.x, 0.30, wp.z, 0, 0, 0, 1, 1, 1, 0.014); }));
  [[30.5, 27], [34.5, 27], [38.5, 27], [30.5, 63], [41.5, 68], [45.5, 66]].forEach(([rP, dg]) => { const wp = api.tileToWorld(cx - Math.cos(dg * d) * rP, cy - Math.sin(dg * d) * rP); rig.addG(grp, new THREE.BoxGeometry(3.6, 0.58, 0.85), mWood, wp.x, 0.47, wp.z, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.014); rig.addG(grp, new THREE.BoxGeometry(3.6, 0.52, 0.14), mBeam, wp.x - 0.28, 0.82, wp.z + 0.28, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.012); });
  [[46.2, 33.2], [50.8, 35.8]].forEach(([bx, by]) => { const wp = api.tileToWorld(bx, by); rig.addG(grp, new THREE.CylinderGeometry(0.40, 0.52, 0.82, 8), mIron, wp.x, 0.59, wp.z, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(grp, new THREE.OctahedronGeometry(0.30, 0), mViolet, wp.x, 1.28, wp.z, 0, 0, 0, 0.9, 1.35, 0.9, 0.012); });
  [[30.0, 29.0], [29.0, 39.0]].forEach(([lx, ly]) => { const wp = api.tileToWorld(lx, ly); rig.addG(grp, new THREE.BoxGeometry(1.15, 1.15, 0.85), mIvory, wp.x, 0.76, wp.z, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.016); rig.addG(grp, new THREE.BoxGeometry(0.82, 0.14, 0.62), mGold, wp.x, 1.40, wp.z, 0.22, Math.PI * 0.25, 0, 1, 1, 1, 0.012); });
  const pubP = api.tileToWorld(47.5, 101.8), pubG = new THREE.Group(); pubG.position.set(pubP.x, 0.18, pubP.z);
  rig.addG(pubG, new THREE.BoxGeometry(11.6, 1.16, 1.35), mWood, 0, 0.58, 0, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(pubG, new THREE.BoxGeometry(11.9, 0.16, 1.55), mBeam, 0, 1.24, 0, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(pubG, new THREE.BoxGeometry(11.4, 0.10, 0.14), mIron, 0, 0.22, 0.74, 0, 0, 0, 1, 1, 1, 0.012);
  [-4.2, -1.4, 1.4, 4.2].forEach((bx) => rig.addG(pubG, new THREE.CylinderGeometry(0.64, 0.72, 1.5, 10), mWood, bx, 1.05, 2.4, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.018)); grp.add(pubG);
  const hrtP = api.tileToWorld(39.5, 75.6); rig.addG(grp, new THREE.BoxGeometry(4.4, 3.1, 1.25), mStone, hrtP.x, 1.73, hrtP.z, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(grp, new THREE.BoxGeometry(4.7, 0.22, 1.42), mIron, hrtP.x, 3.36, hrtP.z, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(grp, new THREE.BoxGeometry(2.2, 1.3, 0.55), mIron, hrtP.x, 0.84, hrtP.z + 0.48, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(grp, new THREE.ConeGeometry(0.65, 1.15, 7), mLava, hrtP.x, 0.92, hrtP.z + 0.58, 0, 0, 0, 1.2, 1, 0.8, 0.012);
  const brdP = api.tileToWorld(57.45, 92.5); rig.addG(grp, new THREE.BoxGeometry(2.6, 1.95, 0.22), mWood, brdP.x, 1.86, brdP.z, 0, -Math.PI * 0.5, 0, 1, 1, 1, 0.016); rig.addG(grp, new THREE.BoxGeometry(2.85, 0.22, 0.30), mBeam, brdP.x, 2.86, brdP.z, 0, -Math.PI * 0.5, 0, 1, 1, 1, 0.014);
  const vatP = api.tileToWorld(33.2, 78.2); rig.addG(grp, new THREE.CylinderGeometry(1.12, 1.32, 2.35, 10), mObs, vatP.x, 1.36, vatP.z, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(grp, new THREE.CylinderGeometry(0.82, 0.82, 1.95, 10), mSewer, vatP.x, 1.58, vatP.z, 0, 0, 0, 1, 1, 1, 0.014); rig.addG(grp, new THREE.OctahedronGeometry(0.52, 0), mRuby, vatP.x, 3.12, vatP.z, 0, 0, 0, 1, 1.4, 1, 0.016);
  // SW Slayer Lodge Central Casino Rug + West Poker Wing Rug
  const fltP = api.tileToWorld(43.2, 90.7); rig.addG(grp, new THREE.BoxGeometry(24.4, 0.06, 20.6), mRugFelt, fltP.x, 0.22, fltP.z, 0, 0.0, 0, 1, 1, 1, 0.014);
  const pkRugP = api.tileToWorld(31.3, 88.6); rig.addG(grp, new THREE.BoxGeometry(12.4, 0.055, 24.4), mRugCrim, pkRugP.x, 0.22, pkRugP.z, 0, 0.0, 0, 1, 1, 1, 0.014);
  // SW Slayer Lodge Back Wall (Outer SW Arc): 3 Velvet Canopy Suites & Ruby Sconces (Lyra, Camilla, Seraphina)
  [22, 45, 68].forEach((dg) => {
    const scP = api.tileToWorld(cx - Math.cos(dg * d) * 48.2, cy + Math.sin(dg * d) * 48.2);
    rig.addG(grp, new THREE.CylinderGeometry(0.10, 0.14, 1.05, 7), mGold, scP.x, 0.70, scP.z, 0, 0, 0, 1, 1, 1, 0.012); rig.addG(grp, new THREE.SphereGeometry(0.14, 7, 5), mRuby, scP.x, 1.28, scP.z, 0, 0, 0, 1, 1, 1, 0.010);
    const wp = api.tileToWorld(cx - Math.cos(dg * d) * 51.2, cy + Math.sin(dg * d) * 51.2), bg = new THREE.Group(); bg.position.set(wp.x, 0.18, wp.z); bg.rotation.y = Math.atan2(Math.cos(dg * d), -Math.sin(dg * d));
    rig.addG(bg, new THREE.BoxGeometry(4.6, 0.52, 3.0), mRugRose, 0, 0.28, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(bg, new THREE.BoxGeometry(3.8, 0.24, 0.72), mIvory, 0, 0.62, -1.02, 0, 0, 0, 1, 1, 1, 0.012);
    [[-2.18, -1.38], [2.18, -1.38], [-2.18, 1.38], [2.18, 1.38]].forEach(([px, pz]) => {
      rig.addG(bg, new THREE.CylinderGeometry(0.10, 0.12, 2.45, 7), mBeam, px, 1.24, pz, 0, 0, 0, 1, 1, 1, 0.012);
      rig.addG(bg, new THREE.OctahedronGeometry(0.16, 0), mGold, px, 2.58, pz, 0, 0, 0, 1, 1.25, 1, 0.010);
    });
    rig.addG(bg, new THREE.BoxGeometry(4.56, 0.16, 0.14), mRugCrim, 0, 2.38, -1.38, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(bg, new THREE.BoxGeometry(4.56, 0.16, 0.14), mRugCrim, 0, 2.38, 1.38, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(bg, new THREE.OctahedronGeometry(0.32, 0), mViolet, 0, 2.08, -1.2, 0, 0, 0, 1, 1.3, 1, 0.014);
    grp.add(bg);
  });
  // SE Calderon Clan Citadel Interior: Sovereign Throne Dais, Holographic War Table, Colonnade & Tribute Vaults
  const thrP = api.tileToWorld(97.0, 97.0), thrG = new THREE.Group(); thrG.position.set(thrP.x, 0.18, thrP.z); thrG.rotation.y = -Math.PI * 0.75;
  rig.addG(thrG, new THREE.BoxGeometry(9.2, 0.42, 5.8), mStone, 0, 0.21, 0, 0, 0, 0, 1, 1, 1, 0.022);
  rig.addG(thrG, new THREE.BoxGeometry(6.8, 0.36, 4.0), mAshlar, 0, 0.60, -0.35, 0, 0, 0, 1, 1, 1, 0.018);
  rig.addG(thrG, new THREE.BoxGeometry(2.6, 2.95, 1.35), mObs, 0, 2.25, -0.85, 0, 0, 0, 1, 1, 1, 0.020);
  rig.addG(thrG, new THREE.BoxGeometry(2.85, 0.22, 1.55), mGold, 0, 3.78, -0.85, 0, 0, 0, 1, 1, 1, 0.016);
  [-3.4, 3.4].forEach((bx) => { rig.addG(thrG, new THREE.CylinderGeometry(0.45, 0.56, 1.15, 8), mIron, bx, 1.0, 1.1, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(thrG, new THREE.OctahedronGeometry(0.42, 0), mCyan, bx, 1.95, 1.1, 0, 0, 0, 0.9, 1.4, 0.9, 0.014); });
  grp.add(thrG);
  const warP = api.tileToWorld(89.5, 89.5), warG = new THREE.Group(); warG.position.set(warP.x, 0.18, warP.z); warG.rotation.y = Math.PI * 0.25;
  rig.addG(warG, new THREE.BoxGeometry(6.2, 1.05, 3.8), mStone, 0, 0.52, 0, 0, 0, 0, 1, 1, 1, 0.020);
  rig.addG(warG, new THREE.BoxGeometry(6.5, 0.16, 4.1), mGold, 0, 1.10, 0, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(warG, new THREE.CylinderGeometry(1.45, 1.45, 0.14, 12), mCyan, 0, 1.24, 0, 0, 0, 0, 1, 1, 1, 0.014);
  grp.add(warG);
  [31.5, 37.5, 43.5].forEach((rP) => [35, 55].forEach((dg) => { const wp = api.tileToWorld(cx + Math.cos(dg * d) * rP, cy + Math.sin(dg * d) * rP); rig.addG(grp, new THREE.CylinderGeometry(0.48, 0.58, 4.6, 8), mStone, wp.x, 2.48, wp.z, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(grp, new THREE.BoxGeometry(1.05, 1.9, 0.12), mRugRoyal, wp.x, 2.6, wp.z + 0.52, 0, 0, 0, 1, 1, 1, 0.012); }));
  [[78.5, 92.5], [81.5, 99.5], [92.5, 78.5], [99.5, 81.5]].forEach(([vx, vy]) => { const wp = api.tileToWorld(vx, vy); rig.addG(grp, new THREE.BoxGeometry(2.6, 1.35, 1.65), mIron, wp.x, 0.86, wp.z, 0, 0.2, 0, 1, 1, 1, 0.018); rig.addG(grp, new THREE.BoxGeometry(2.75, 0.22, 1.78), mGold, wp.x, 1.56, wp.z, 0, 0.2, 0, 1, 1, 1, 0.014); });
  [18, 27, 36, 45, 54, 63, 72].forEach((dg, gi) => {
    const wp = api.tileToWorld(cx - Math.cos(dg * d) * 49.0, cy - Math.sin(dg * d) * 49.0);
    rig.addG(grp, new THREE.CylinderGeometry(0.42, 0.56, 1.05, 8), mIvory, wp.x, 0.70, wp.z, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(grp, new THREE.CylinderGeometry(0.12, 0.16, 1.35, 7), mGold, wp.x, 1.88, wp.z, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(grp, new THREE.OctahedronGeometry(0.26, 0), gi % 2 ? mWin : mCyan, wp.x, 2.75, wp.z, 0, 0, 0, 0.9, 1.35, 0.9, 0.012);
  });
  [-4.4, -2.65, -0.9, 0.9, 2.65, 4.4].forEach((sx, si) => {
    if (si % 2 === 0) rig.addG(pubG, new THREE.CylinderGeometry(0.14, 0.16, 0.30, 7), mGold, sx + 0.25, 1.46, -0.15, 0, 0, 0, 1, 1, 1, 0.010);
  });
  [[35.8, 98.4], [41.5, 98.4], [25.8, 88.5], [37.5, 102.2]].forEach(([tx, ty]) => {
    const wp = api.tileToWorld(tx, ty);
    rig.addG(grp, new THREE.CylinderGeometry(1.12, 1.12, 0.14, 12), mWood, wp.x, 0.94, wp.z, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(grp, new THREE.CylinderGeometry(0.22, 0.34, 0.72, 8), mBeam, wp.x, 0.54, wp.z, 0, 0, 0, 1, 1, 1, 0.014);
    [-1.45, 1.45].forEach((ox) => {
      rig.addG(grp, new THREE.CylinderGeometry(0.28, 0.26, 0.10, 8), mWood, wp.x + ox, 0.72, wp.z + 0.12, 0, 0, 0, 1, 1, 1, 0.012);
      rig.addG(grp, new THREE.CylinderGeometry(0.10, 0.16, 0.66, 7), mBeam, wp.x + ox, 0.36, wp.z + 0.12, 0, 0, 0, 1, 1, 1, 0.010);
    });
    rig.addG(grp, new THREE.CylinderGeometry(0.12, 0.14, 0.26, 7), mGold, wp.x + 0.35, 1.14, wp.z - 0.18, 0, 0, 0, 1, 1, 1, 0.010);
  });
  rig.addG(grp, new THREE.DodecahedronGeometry(0.56, 0), mIron, hrtP.x, 3.02, hrtP.z + 0.78, 0, 0, 0, 1.15, 0.95, 1.05, 0.016);
  [-0.58, 0.58].forEach((hx) => rig.addG(grp, new THREE.ConeGeometry(0.14, 0.92, 6), mIvory, hrtP.x + hx, 3.45, hrtP.z + 0.86, 0.32, 0, hx < 0 ? 0.55 : -0.55, 1, 1, 1, 0.012));
  const wrP = api.tileToWorld(57.45, 96.4);
  rig.addG(grp, new THREE.BoxGeometry(0.72, 0.20, 2.15), mBeam, wrP.x, 0.30, wrP.z, 0, 0, 0, 1, 1, 1, 0.014);
  [-0.72, 0, 0.72].forEach((wz, wi) => rig.addG(grp, new THREE.BoxGeometry(0.10, 1.85, 0.14), wi === 1 ? mGold : mIron, wrP.x - 0.08, 1.30, wrP.z + wz, 0, 0, -0.10, 1, 1, 1, 0.012));
  [[18.2, 74.45], [22.0, 74.45]].forEach(([wxG, wyG]) => {
    const wp = api.tileToWorld(wxG, wyG);
    rig.addG(grp, new THREE.BoxGeometry(1.35, 1.65, 0.22), mWood, wp.x, 1.45, wp.z, 0, 0, 0, 1, 1, 1, 0.014);
    [-0.30, 0.30].forEach((ox) => rig.addG(grp, new THREE.BoxGeometry(0.14, 1.22, 0.08), mIron, wp.x + ox, 1.48, wp.z + 0.14, 0, 0, 0, 1, 1, 1, 0.010));
    rig.addG(grp, new THREE.CylinderGeometry(0.18, 0.22, 0.24, 7), mGold, wp.x, 1.98, wp.z + 0.12, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.008);
  });
  [[26.5, 80.5], [35.2, 82.0], [35.2, 95.8], [53.2, 98.8]].forEach(([gxL, gyL]) => {
    const wp = api.tileToWorld(gxL, gyL);
    rig.addG(grp, new THREE.CylinderGeometry(0.20, 0.26, 0.32, 7), mStone, wp.x, 0.34, wp.z, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(grp, new THREE.CylinderGeometry(0.06, 0.08, 2.35, 6), mIron, wp.x, 1.60, wp.z, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(grp, new THREE.BoxGeometry(0.36, 0.44, 0.36), mWin, wp.x, 2.86, wp.z, 0, 0.35, 0, 1, 1, 1, 0.010);
  });
  [[43.4, 102.4], [51.6, 102.4], [21.5, 76.2]].forEach(([bxG, byG], bi) => {
    const wp = api.tileToWorld(bxG, byG);
    rig.addG(grp, new THREE.CylinderGeometry(0.36, 0.40, 0.92, 8), mCrate, wp.x, 0.64, wp.z, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(grp, new THREE.TorusGeometry(0.37, 0.03, 5, 10), mIron, wp.x, 0.90, wp.z, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.008);
    if (bi === 0) rig.addG(grp, new THREE.CylinderGeometry(0.28, 0.30, 0.56, 8), mWood, wp.x - 0.52, 0.46, wp.z - 0.18, 0, 0, 0, 1, 1, 1, 0.012);
  });
  [[41.5, 105.6], [51.2, 106.4]].forEach(([rx, ry]) => {
    const wp = api.tileToWorld(rx, ry);
    [[-2.1, 0.6], [2.1, 0.6], [0, 2.2]].forEach(([ox, oz]) => {
      rig.addG(grp, new THREE.CylinderGeometry(0.30, 0.28, 0.12, 8), mRugCrim, wp.x + ox, 0.78, wp.z + oz, 0, 0, 0, 1, 1, 1, 0.012);
      rig.addG(grp, new THREE.CylinderGeometry(0.10, 0.16, 0.68, 7), mGold, wp.x + ox, 0.40, wp.z + oz, 0, 0, 0, 1, 1, 1, 0.010);
    });
  });
  [fltP, pkRugP].forEach((chP) => {
    rig.addG(grp, new THREE.TorusGeometry(1.55, 0.10, 6, 16), mGold, chP.x, 3.85, chP.z, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.014);
    for (let c = 0; c < 6; c++) { const ca = (c / 6) * Math.PI * 2, gx = chP.x + Math.cos(ca) * 1.55, gz = chP.z + Math.sin(ca) * 1.55; rig.addG(grp, new THREE.CylinderGeometry(0.14, 0.18, 0.08, 6), mIron, gx, 3.92, gz, 0, 0, 0, 1, 1, 1, 0.010); rig.addG(grp, new THREE.OctahedronGeometry(0.20, 0), c % 2 ? mRuby : mWin, gx, 3.72, gz, 0, 0, 0, 0.9, 1.3, 0.9, 0.010); }
  });
  pushCaldWallBox(72.8, 12.6, 78.2, 41.6);
  pushCaldWallBox(90.4, 53.8, 119.4, 59.2);
  if (typeof window.register25DMapWallObstacles === 'function') window.register25DMapWallObstacles('calderon', caldWalls);
  else if (typeof window.register25DObstacleList === 'function') window.register25DObstacleList('calderon', caldWalls, null, '_rs25dMapWallsByMap');
}

function buildReachTownSetDressing(mapId, mod, api, rig, mkM, geo) {
  if (!['whitecrag', 'seerwood', 'frosthold', 'mariners_port', 'riftway'].includes(mapId)) return false; window._rsCustomReachLandmarks = Object.assign(window._rsCustomReachLandmarks || {}, { whitecrag: 1, seerwood: 1 });
  const TILE_W = mod.TILE_W || 2.0, TILE_Z = mod.TILE_Z || 3.5901, grp = mod.setDressGroup; const sGrp = new THREE.Group(); sGrp.position.y = 0.0002; grp.add(sGrp);
  const mkA = (k, o) => (typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex(k, o) : api.stoneTexList[0]);
  const mWood = mkM(0x6c482b, { map: mod.dockTex, crease: 0.64 }), mBeam = mkM(0x3b2718, { map: mod.dockTex, crease: 0.68 });
  const mIron = mkM(0x262432, { crease: 0.56 }), mGold = mkM(0xdca63c, { crease: 0.46 }), mCrim = mkM(0x982432, { crease: 0.44 });
  const rLayout = window.FIVE_REACHES_LAYOUTS?.[mapId] || {}, rObs = rLayout?.rooftops?.obstacles || [];
  const addReachAgiTower = (wx, wz, yTop) => {
    const h = Math.max(2.4, yTop), tg = new THREE.Group(); tg.position.set(wx, 0, wz);
    rig.addG(tg, new THREE.BoxGeometry(2.25, 0.20, 2.25), mWood, 0, h - 0.10, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(tg, new THREE.BoxGeometry(2.40, 0.14, 2.40), mIron, 0, h - 0.24, 0, 0, 0, 0, 1, 1, 1, 0.014);
    [[-0.92, -0.92], [0.92, -0.92], [-0.92, 0.92], [0.92, 0.92]].forEach(([px, pz]) => {
      rig.addG(tg, new THREE.CylinderGeometry(0.11, 0.15, h, 6), mBeam, px, h * 0.5, pz, 0, 0, 0, 1, 1, 1, 0.014);
      rig.addG(tg, new THREE.BoxGeometry(0.42, 0.26, 0.42), mIron, px, 0.13, pz, 0, 0, 0, 1, 1, 1, 0.012);
    });
    if (h > 3.2) rig.addG(tg, new THREE.BoxGeometry(2.05, 0.14, 2.05), mBeam, 0, h * 0.5, 0, 0, 0, 0, 1, 1, 1, 0.012);
    sGrp.add(tg);
  };
  const rPortals = rLayout?.portals || [];
  const onBuildingRoof = (gx, gy) => rPortals.some((p) => p.wTiles && p.dTiles && Math.abs(gx - p.gx) <= p.wTiles * 0.52 && Math.abs(gy - p.gy) <= p.dTiles * 0.52);
  const obsElevs = rObs.map((cur, idx) => (idx > 0 && (cur.elevY || 0) > 0.5 && cur.elevY < 5.65) ? (5.65 + (idx % 2) * 0.14) : (cur.elevY || 0));
  for (let i = 0; i < rObs.length; i++) { const A = rObs[i], wA = api.tileToWorld(A.gx, A.gy), yA = obsElevs[i] || 0;
    const isRoof = onBuildingRoof(A.gx, A.gy);
    if (i === 0 || A.obsType === 'climb') {
      const topY = Math.max(yA, obsElevs[i + 1] || 5.65), ld = new THREE.Group(); ld.position.set(wA.x, 0, wA.z);
      [-0.28, 0.28].forEach((rx) => rig.addG(ld, new THREE.CylinderGeometry(0.055, 0.068, topY, 6), mBeam, rx, topY * 0.5, 1.05, -0.06, 0, 0, 1, 1, 1, 0.012));
      for (let r = 0.45; r < topY - 0.2; r += 0.50) rig.addG(ld, new THREE.CylinderGeometry(0.04, 0.04, 0.58, 6), mIron, 0, r, 1.05 + (r - topY * 0.5) * 0.06, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.010);
      sGrp.add(ld); if (!isRoof) addReachAgiTower(wA.x, wA.z, topY);
    } else if (yA > 1.2 && !isRoof) { addReachAgiTower(wA.x, wA.z, yA); }
    if (i >= rObs.length - 1) continue; const B = rObs[i + 1], bType = B.obsType || 'leap';
    if (B.isLapEnd) continue; const wB = api.tileToWorld(B.gx, B.gy), yB = B.elevY || 5.65, startY = i === 0 ? yB : Math.max(yA, 5.65);
    const dxW = wB.x - wA.x, dzW = wB.z - wA.z, lXZ = Math.hypot(dxW, dzW), yaw = Math.atan2(dxW, dzW);
    if (lXZ < 0.6 || lXZ > 68) continue;
    if (bType === 'tightrope' || bType === 'swing' || bType === 'chain' || bType === 'beam') {
      const topA = startY + (bType === 'swing' || bType === 'chain' ? 1.25 : 0.20), topB = Math.max(yB, 5.65) + (bType === 'swing' || bType === 'chain' ? 1.25 : 0.20);
      const dyW = topB - topA, l3 = Math.hypot(lXZ, dyW), pitch = -Math.atan2(dyW, lXZ);
      [[wA.x, wA.z, topA, startY], [wB.x, wB.z, topB, Math.max(yB, 5.65)]].forEach(([px, pz, py, baseY]) => {
        const postH = Math.max(0.85, py - baseY + 0.35);
        rig.addG(sGrp, new THREE.CylinderGeometry(0.08, 0.11, postH, 6), mBeam, px, baseY + postH * 0.5 - 0.15, pz, 0, 0, 0, 1, 1, 1, 0.012);
        rig.addG(sGrp, new THREE.BoxGeometry(0.32, 0.14, 0.32), mIron, px, py + 0.06, pz, 0, 0, 0, 1, 1, 1, 0.010);
      });
      const sp = new THREE.Group(); sp.position.set((wA.x + wB.x) * 0.5, (topA + topB) * 0.5, (wA.z + wB.z) * 0.5); sp.rotation.y = yaw;
      if (bType === 'beam') {
        rig.addG(sp, new THREE.BoxGeometry(0.48, 0.16, l3), mWood, 0, 0, 0, pitch, 0, 0, 1, 1, 1, 0.014);
        for (let z = -l3 * 0.38; z <= l3 * 0.38; z += 2.4) rig.addG(sp, new THREE.BoxGeometry(0.58, 0.22, 0.14), mIron, 0, -z * Math.sin(pitch), z * Math.cos(pitch), pitch, 0, 0, 1, 1, 1, 0.010);
      } else if (bType === 'swing' || bType === 'chain') {
        rig.addG(sp, new THREE.CylinderGeometry(0.055, 0.055, l3, 6), mIron, 0, 0, 0, Math.PI * 0.5 + pitch, 0, 0, 1, 1, 1, 0.012);
        for (let k = -1; k <= 1; k++) { const zOff = k * (l3 * 0.26), yOff = -zOff * Math.sin(pitch);
          rig.addG(sp, new THREE.CylinderGeometry(0.025, 0.025, 0.85, 5), mIron, 0, yOff - 0.42, zOff * Math.cos(pitch), 0, 0, 0, 1, 1, 1, 0.008);
          rig.addG(sp, new THREE.TorusGeometry(0.18, 0.04, 6, 10), mGold, 0, yOff - 0.92, zOff * Math.cos(pitch), 0, Math.PI * 0.5, 0, 1, 1, 1, 0.010); }
      } else {
        rig.addG(sp, new THREE.CylinderGeometry(0.05, 0.05, l3, 6), mGold, 0, 0, 0, Math.PI * 0.5 + pitch, 0, 0, 1, 1, 1, 0.012);
        for (let f = -2; f <= 2; f++) { const zf = f * (l3 * 0.17); rig.addG(sp, new THREE.ConeGeometry(0.14, 0.32, 3), f % 2 ? mCrim : mGold, 0, -zf * Math.sin(pitch) - 0.20, zf * Math.cos(pitch), Math.PI, 0, 0, 0.4, 1, 1, 0.008); }
      }
      sGrp.add(sp);
    } else {
      const lp = new THREE.Group(); lp.position.set(wA.x, startY, wA.z); lp.rotation.y = yaw;
      rig.addG(lp, new THREE.BoxGeometry(1.05, 0.14, 1.45), mWood, 0, 0.08, 0.65, -0.14, 0, 0, 1, 1, 1, 0.014);
      rig.addG(lp, new THREE.BoxGeometry(1.12, 0.10, 0.22), mGold, 0, 0.18, 1.28, -0.14, 0, 0, 1, 1, 1, 0.010); sGrp.add(lp);
    }
  }
  if (typeof buildFrostholdAndHarborTowns === 'function' && buildFrostholdAndHarborTowns(mapId, mod, api, rig, mkM, geo)) { batchStaticGroup25D(sGrp); return true; }
  if (mapId !== 'whitecrag' && mapId !== 'seerwood') return false; const mObj = window.RS_THREE_LAYER_MAP_ENGINE?.maps?.[mapId], l1 = mObj?.layer1 || {};
  const portals = rLayout?.portals || [], actNodes = rLayout?.activeNodes || []; const isFootprintFree = (hx, hy, wT, dT) => { const hw = wT * 0.5 + 1.2, hd = dT * 0.5 + 1.4;
    if (Math.hypot(hx - 34.0, hy - 22.5) < Math.max(hw, hd) + 5.2) return false;
    if (portals.some((p) => Math.abs(hx - p.gx) < hw + (p.wTiles || 5) * 0.55 + 1.2 && Math.abs(hy - p.gy) < hd + (p.dTiles || 4) * 0.55 + 1.8)) return false;
    if (actNodes.some((n) => Math.abs(hx - n.gx) < hw + 1.8 && Math.abs(hy - n.gy) < hd + 1.8)) return false; if (rObs.some((o) => Math.abs(hx - o.gx) < hw + 1.4 && Math.abs(hy - o.gy) < hd + 1.4)) return false;
    for (let ty = Math.floor(hy - dT * 0.5); ty <= Math.ceil(hy + dT * 0.5); ty++) { for (let tx = Math.floor(hx - wT * 0.5); tx <= Math.ceil(hx + wT * 0.5); tx++) { if (l1[tx + ',' + ty]) return false; } } return true; };
  const mBasalt = mkM(0x52505c, { map: api.stoneTexList[1], crease: 0.66 }), mObsid = mkM(0x1f1c28, { map: api.stoneTexList[2], crease: 0.68 });
  const mAshlar = mkM(0x8e8376, { map: api.stoneTexList[1], crease: 0.60 }), mTimber = mkM(0xbcb0a0, { map: mkA('plaster_timber', { plaster: '#b29e88', beam: '#322014' }), crease: 0.58 });
  const mBark = mkM(0x452d1c, { map: mod.dockTex, crease: 0.64 }), mCrate = mkM(0x7c5a3a, { map: mod.dockTex, crease: 0.58 }); const mCopper = mkM(0x8c5028, { crease: 0.58 }), mBanG = mkM(0x244f32, { crease: 0.54 });
  const mLeaf = mkM(0x32522c, { map: mod.leafTex, crease: 0.60 }), mLeafB = mkM(0x466634, { map: mod.leafTex, crease: 0.58 });
  const rfSlate = mkM(0x98a2b2, { map: mkA('shingles', { colA: '#303a4a', colB: '#222a38' }), crease: 0.62 }); const rfTerra = mkM(0xb49286, { map: mkA('shingles', { colA: '#6c3224', colB: '#52241a' }), crease: 0.62 });
  const rfMoss = mkM(0x9ca894, { map: mkA('shingles', { colA: '#364d2c', colB: '#26381f' }), crease: 0.62 });
  const glWarm = mkM(0xffe07d, { rough: 0.96, metal: 0.0, crease: 0.32 }), glFire = mkM(0xff6e24, { rough: 0.96, metal: 0.0, crease: 0.36 }), glEm = mkM(0x4ade80, { rough: 0.96, metal: 0.0, crease: 0.34 }), glRuby = mkM(0xfb7185, { rough: 0.96, metal: 0.0, crease: 0.34 });
  const addLamp = (gx, gy, glM) => { const wp = api.tileToWorld(gx, gy), lg = new THREE.Group(); lg.position.set(wp.x, 0, wp.z);
    rig.addG(lg, new THREE.CylinderGeometry(0.22, 0.30, 0.28, 6), mIron, 0, 0.14, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(lg, new THREE.CylinderGeometry(0.10, 0.16, 2.75, 6), mIron, 0, 1.38, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(lg, new THREE.BoxGeometry(0.38, 0.48, 0.38), glM, 0, 2.78, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(lg, new THREE.ConeGeometry(0.36, 0.30, 4), mIron, 0, 3.14, 0, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.016); sGrp.add(lg); }; const addStall = (gx, gy, rotY, clothM) => { if (!isFootprintFree(gx, gy, 1.8, 1.2)) return;
    const wp = api.tileToWorld(gx, gy), st = new THREE.Group(); st.position.set(wp.x, 0, wp.z); st.rotation.y = rotY; rig.addG(st, new THREE.BoxGeometry(2.64, 0.88, 1.38), mWood, 0, 0.44, 0, 0, 0, 0, 1, 1, 1, 0.022);
    rig.addG(st, new THREE.BoxGeometry(2.72, 0.12, 1.44), mIron, 0, 0.86, 0, 0, 0, 0, 1, 1, 1, 0.016);
    [[-1.15, -0.55], [1.15, -0.55], [-1.15, 0.55], [1.15, 0.55]].forEach(([px, pz]) => rig.addG(st, new THREE.CylinderGeometry(0.075, 0.085, 2.25, 6), mBeam, px, 1.12, pz, 0, 0, 0, 1, 1, 1, 0.016));
    rig.addG(st, new THREE.BoxGeometry(2.94, 0.20, 1.78), clothM, 0, 2.26, 0.06, 0.16, 0, 0, 1, 1, 1, 0.020); rig.addG(st, new THREE.BoxGeometry(0.62, 0.42, 0.52), mCrate, -0.55, 1.08, 0, 0, 0.12, 0, 1, 1, 1, 0.016);
    rig.addG(st, new THREE.CylinderGeometry(0.28, 0.32, 0.58, 7), mBark, 0.65, 1.15, 0, 0, 0, 0, 1, 1, 1, 0.016); sGrp.add(st); }; const syncCol = (mId, tag, houses, props) => {
    const m = window.RS_THREE_LAYER_MAP_ENGINE?.maps?.[mId]; if (!m || m[tag]) return; m[tag] = true;
    houses.forEach(([hx, hy, wT, dT]) => { for (let y = Math.floor(hy - dT * 0.5); y <= Math.ceil(hy + dT * 0.5) - 1; y++) for (let x = Math.floor(hx - wT * 0.5); x <= Math.ceil(hx + wT * 0.5) - 1; x++) m.collision[x + ',' + y] = 1; });
    props.forEach(([px, py, rx, ry]) => { for (let y = Math.floor(py - ry); y <= Math.floor(py + ry); y++) for (let x = Math.floor(px - rx); x <= Math.floor(px + rx); x++) m.collision[x + ',' + y] = 1; });
    if (window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps) delete window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps[mId]; }; if (mapId === 'whitecrag') { const addWall = (x0, y0, x1, y1) => {
    const w = Math.max(1.2, Math.abs(x1 - x0) * TILE_W), d = Math.max(1.2, Math.abs(y1 - y0) * TILE_Z), wx = (x0 + x1) * 0.5 * TILE_W, wz = (y0 + y1) * 0.5 * TILE_Z;
    rig.addG(sGrp, mod.boxUV(w, 3.65, d), mBasalt, wx, 1.82, wz, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(sGrp, new THREE.BoxGeometry(w + 0.24, 0.32, d + 0.24), mIron, wx, 3.80, wz, 0, 0, 0, 1, 1, 1, 0.018); };
    addWall(0.5, 0.8, 67.5, 1.8); addWall(0.5, 1.8, 1.4, 45.2); addWall(66.6, 1.8, 67.5, 45.2); addWall(0.5, 44.6, 30.4, 45.5); addWall(37.6, 44.6, 67.5, 45.5);
    [[1.4, 1.6], [66.6, 1.6], [1.4, 44.6], [66.6, 44.6], [30.4, 43.2], [37.6, 43.2]].forEach(([tx, ty]) => { const wp = api.tileToWorld(tx, ty), tg = new THREE.Group(); tg.position.set(wp.x, 0, wp.z);
    rig.addG(tg, new THREE.CylinderGeometry(1.35, 1.6, 5.3, 8), mBasalt, 0, 2.65, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W, 0.024);
    rig.addG(tg, new THREE.CylinderGeometry(1.68, 1.5, 0.48, 8), mIron, 0, 5.45, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W, 0.020);
    rig.addG(tg, new THREE.ConeGeometry(0.52, 1.05, 7), glFire, 0, 6.08, 0, 0, 0, 0, 1, 1, 1, 0.014); sGrp.add(tg); }); const gp = api.tileToWorld(34.0, 43.2);
    rig.addG(sGrp, new THREE.BoxGeometry(8.2 * TILE_W, 1.4, 1.6 * TILE_Z), mBasalt, gp.x, 4.4, gp.z, 0, 0, 0, 1, 1, 1, 0.024);
    for (let b = -2; b <= 2; b++) rig.addG(sGrp, new THREE.CylinderGeometry(0.08, 0.08, 1.25, 6), mIron, gp.x + b * 1.25, 3.15, gp.z, 0, 0, 0, 1, 1, 1, 0.010);
    [-2.2, 2.2].forEach((bx) => rig.addG(sGrp, new THREE.BoxGeometry(0.92, 1.85, 0.16), mCrim, gp.x + bx, 3.15, gp.z - 2.6, 0, 0, 0, 1, 1, 1, 0.012));
    const vp = api.tileToWorld(34.0, 22.5), vg = new THREE.Group(); vg.position.set(vp.x, 0, vp.z); rig.addG(vg, new THREE.CylinderGeometry(3.5, 3.9, 0.36, 8), mObsid, 0, 0.18, 0, 0, 0, 0, 1, 1, 1.15, 0.022);
    [[-0.9, -0.6, 1.45, 2.8], [0.95, -0.4, 1.35, 2.5], [0, 0.65, 1.55, 3.35], [-1.35, 0.75, 1.05, 1.95], [1.3, 0.8, 1.1, 2.1]].forEach(([rx, rz, r, h]) => rig.addG(vg, new THREE.DodecahedronGeometry(r, 0), mObsid, rx, h * 0.45, rz, 0.2, rx, 0, 0.9, h / (r * 1.6), 0.9, 0.022));
    [[0, 2.95, 0.1, 0.52, 1.65, glFire], [-1.05, 2.15, -0.4, 0.38, 1.25, glRuby], [1.1, 2.05, 0.3, 0.38, 1.25, glWarm], [0.45, 1.55, 1.15, 0.34, 1.05, glFire], [-0.75, 1.45, 1.05, 0.32, 1.0, glWarm]].forEach(([cx, cy, cz, r, h, m]) => rig.addG(vg, new THREE.OctahedronGeometry(r, 0), m, cx, cy, cz, cx * 0.2, 0, -cx * 0.25, 0.85, h / r, 0.85, 0.016));
    sGrp.add(vg); [[-1, 26.8], [1, 41.2]].forEach(([dir, cx]) => { const rp = api.tileToWorld(34.0 + dir * 6.2, 22.5);
    [-0.42, 0.42].forEach((rz) => rig.addG(sGrp, new THREE.BoxGeometry(11.5, 0.09, 0.10), mIron, rp.x, 0.06, rp.z + rz, 0, 0, 0, 1, 1, 1, 0.008));
    const cp = api.tileToWorld(cx, 22.5), cg = new THREE.Group(); cg.position.set(cp.x, 0, cp.z); rig.addG(cg, new THREE.BoxGeometry(2.15, 0.95, 1.35), mIron, 0, 0.68, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(cg, new THREE.DodecahedronGeometry(0.58, 0), glFire, -0.35, 1.22, 0, 0, 0, 0, 1.2, 0.7, 0.9, 0.012);
    rig.addG(cg, new THREE.DodecahedronGeometry(0.52, 0), glWarm, 0.42, 1.18, 0, 0, 0.4, 0, 1.1, 0.7, 0.9, 0.012); sGrp.add(cg); }); [[25.6, 19.8, true], [42.4, 19.8, false]].forEach(([sx, sy, gantry]) => {
    const sp = api.tileToWorld(sx, sy), sg = new THREE.Group(); sg.position.set(sp.x, 0, sp.z); rig.addG(sg, new THREE.CylinderGeometry(1.25, 1.55, 2.65, 8), mObsid, 0, 1.32, 0, 0, 0, 0, 1, 1, 1, 0.022);
    rig.addG(sg, new THREE.CylinderGeometry(0.58, 0.78, 2.15, 8), mCopper, 0, 3.45, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(sg, new THREE.BoxGeometry(0.95, 0.82, 0.32), glFire, 0, 0.85, 1.38, 0, 0, 0, 1, 1, 1, 0.012);
    if (gantry) rig.addG(sg, new THREE.BoxGeometry(2.8, 0.24, 3.6), mBeam, 0.6, 3.18, -3.2, 0, 0, 0, 1, 1, 1, 0.016); sGrp.add(sg); }); [[26.2, 25.6], [41.8, 25.6]].forEach(([ax, ay], ai) => {
    const ap = api.tileToWorld(ax, ay), ag = new THREE.Group(); ag.position.set(ap.x, 0, ap.z); rig.addG(ag, new THREE.BoxGeometry(1.25, 0.86, 0.68), mIron, 0, 0.43, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(ag, new THREE.CylinderGeometry(0.42, 0.46, 0.88, 8), mWood, 1.15, 0.44, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(ag, new THREE.BoxGeometry(0.92, 0.36, 0.58), mGold, -1.15, 0.18, 0.2, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(ag, new THREE.BoxGeometry(0.76, 0.12, 0.62), mIron, ai ? -1.15 : 1.15, 0.92, -0.15, 0, 0.18, 0, 1, 1, 1, 0.012); sGrp.add(ag); });
    const crP = api.tileToWorld(42.0, 32.8), crG = new THREE.Group(); crG.position.set(crP.x, 0, crP.z); rig.addG(crG, new THREE.BoxGeometry(3.2, 0.28, 3.2), mBeam, 0, 4.55, -1.8, 0, 0, 0, 1, 1, 1, 0.018);
    [[-1.2, -2.9], [1.2, -2.9], [-1.2, -0.7], [1.2, -0.7]].forEach(([px, pz]) => rig.addG(crG, new THREE.CylinderGeometry(0.18, 0.22, 4.55, 6), mBeam, px, 2.28, pz, 0, 0, 0, 1, 1, 1, 0.016));
    rig.addG(crG, new THREE.CylinderGeometry(0.24, 0.28, 5.8, 7), mBeam, 0, 2.9, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(crG, new THREE.BoxGeometry(0.32, 0.32, 4.4), mCopper, 0, 5.55, -1.6, 0.22, 0, 0, 1, 1, 1, 0.016); sGrp.add(crG); const addDwarfHall = (hx, hy, wT, dT, kind, rotY) => {
    const wp = api.tileToWorld(hx, hy), hg = new THREE.Group(); hg.position.set(wp.x, 0, wp.z); hg.rotation.y = rotY || 0; const W = wT * TILE_W, D = dT * TILE_Z;
    rig.addG(hg, mod.boxUV(W + 0.42, 0.32, D + 0.42), mObsid, 0, 0.16, 0, 0, 0, 0, 1, 1, 1, 0.020); if (kind === 0) { rig.addG(hg, mod.boxUV(W, 2.75, D), mBasalt, 0, 1.65, 0, 0, 0, 0, 1, 1, 1, 0.024);
    rig.addG(hg, new THREE.BoxGeometry(W + 0.3, 0.38, D + 0.3), mIron, 0, 3.16, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(hg, new THREE.BoxGeometry(W * 0.68, 1.05, D * 0.68), mObsid, 0, 3.82, 0, 0, 0, 0, 1, 1, 1, 0.020);
    [-0.75, 0.75].forEach((cx) => { rig.addG(hg, new THREE.CylinderGeometry(0.28, 0.36, 1.55, 7), mCopper, cx, 4.65, -D * 0.18, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(hg, new THREE.CylinderGeometry(0.38, 0.34, 0.18, 7), mIron, cx, 5.46, -D * 0.18, 0, 0, 0, 1, 1, 1, 0.014); });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => rig.addG(hg, new THREE.BoxGeometry(0.36, 2.86, 0.36), mIron, sx * (W * 0.49), 1.68, sz * (D * 0.49), 0, 0, 0, 1, 1, 1, 0.016));
    rig.addG(hg, new THREE.BoxGeometry(1.42, 1.32, 0.22), glFire, 0, 1.02, D * 0.5 + 0.05, 0, 0, 0, 1, 1, 1, 0.012);
    [-0.84, 0.84].forEach((jx) => rig.addG(hg, new THREE.BoxGeometry(0.26, 1.56, 0.36), mIron, jx, 1.08, D * 0.5 + 0.08, 0, 0, 0, 1, 1, 1, 0.014));
    rig.addG(hg, new THREE.BoxGeometry(2.06, 0.30, 0.42), mIron, 0, 1.88, D * 0.5 + 0.10, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(hg, new THREE.BoxGeometry(0.42, 0.38, 0.46), mCopper, 0, 2.02, D * 0.5 + 0.12, 0, 0, 0, 1, 1, 1, 0.014);
    [-W * 0.32, W * 0.32].forEach((wx) => { rig.addG(hg, new THREE.BoxGeometry(0.88, 0.86, 0.24), mIron, wx, 1.62, D * 0.5 + 0.05, 0, 0, 0, 1, 1, 1, 0.012); rig.addG(hg, new THREE.BoxGeometry(0.64, 0.62, 0.28), glWarm, wx, 1.62, D * 0.5 + 0.07, 0, 0, 0, 1, 1, 1, 0.010); }); } else if (kind === 1) {
    rig.addG(hg, new THREE.CylinderGeometry(W * 0.48, W * 0.54, 3.4, 8), mBasalt, 0, 1.9, 0, 0, Math.PI * 0.125, 0, 1, 1, D / W, 0.024);
    rig.addG(hg, new THREE.ConeGeometry(W * 0.56, 1.65, 8), mCopper, 0, 4.35, 0, 0, Math.PI * 0.125, 0, 1, 1, D / W, 0.022);
    [-0.85, 0.85].forEach((wx) => rig.addG(hg, new THREE.BoxGeometry(0.55, 1.1, 0.2), glWarm, wx, 2.15, D * 0.46, 0, 0, 0, 1, 1, 1, 0.012)); } else {
    const hs = W * 0.5 + 0.5, rH = 1.68, sl = Math.hypot(hs, rH) * 0.985, ang = Math.atan2(rH, hs); rig.addG(hg, mod.boxUV(W, 2.42, D), mBasalt, 0, 1.48, 0, 0, 0, 0, 1, 1, 1, 0.022);
    rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.72), rfTerra, -hs * 0.5, 2.78 + rH * 0.5, 0, 0, 0, ang, 1, 1, 1, 0.022);
    rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.72), rfSlate, hs * 0.5, 2.78 + rH * 0.5, 0, 0, 0, -ang, 1, 1, 1, 0.022);
    rig.addG(hg, new THREE.BoxGeometry(0.36, 0.28, D + 0.84), mIron, 0, 2.82 + rH, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(hg, new THREE.BoxGeometry(1.15, 1.75, 0.2), mIron, 0, 1.15, D * 0.5 + 0.06, 0, 0, 0, 1, 1, 1, 0.014);
    [-W * 0.28, W * 0.28].forEach((wx) => rig.addG(hg, new THREE.BoxGeometry(0.82, 0.78, 0.18), glWarm, wx, 1.55, D * 0.5 + 0.05, 0, 0, 0, 1, 1, 1, 0.012)); } sGrp.add(hg); };
    const rawWc = [[26.2, 10.2, 5.2, 3.6, 0, 0], [41.2, 10.2, 4.8, 3.6, 1, 0], [18.2, 13.8, 5.0, 3.6, 2, 0.08], [49.8, 13.8, 5.0, 3.6, 0, -0.08], [17.5, 22.8, 4.8, 3.6, 1, Math.PI * 0.5], [50.5, 22.8, 4.8, 3.6, 2, -Math.PI * 0.5], [18.5, 34.2, 5.2, 3.8, 2, 0], [26.0, 35.8, 5.0, 3.6, 0, 0], [49.5, 34.8, 5.2, 3.8, 0, 0], [8.2, 15.5, 5.0, 3.6, 2, 0], [59.8, 16.0, 5.0, 3.6, 1, 0]];
    const wcH = rawWc.filter((h, idx) => idx < 2 || isFootprintFree(h[0], h[1], h[2], h[3])); wcH.forEach((h) => addDwarfHall(h[0], h[1], h[2], h[3], h[4], h[5]));
    [[22.4, 17.4, 0, mCrim], [45.6, 17.4, 0, mCopper], [29.4, 30.8, 0.2, mCrim]].forEach(([sx, sy, r, m]) => addStall(sx, sy, r, m)); [[29.5, 17.5, 38.5, 17.5], [29.5, 27.5, 38.5, 27.5]].forEach(([x0, y0, x1, y1]) => {
    const w0 = api.tileToWorld(x0, y0), w1 = api.tileToWorld(x1, y1); [w0, w1].forEach((w) => rig.addG(sGrp, new THREE.CylinderGeometry(0.18, 0.22, 4.2, 7), mCopper, w.x, 2.1, w.z, 0, 0, 0, 1, 1, 1, 0.014));
    rig.addG(sGrp, new THREE.CylinderGeometry(0.16, 0.16, Math.abs(w1.x - w0.x), 7), mCopper, (w0.x + w1.x) * 0.5, 4.15, w0.z, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.014); });
    [[29.2, 18.2], [38.8, 18.2], [29.2, 26.8], [38.8, 26.8], [31.2, 35.0], [36.8, 35.0], [31.2, 40.5], [36.8, 40.5]].forEach(([lx, ly]) => addLamp(lx, ly, glFire));
    [[29.4, 41.8], [38.6, 41.8], [23.0, 29.8], [45.0, 29.8], [13.5, 29.5], [54.5, 29.5]].forEach(([rx, ry], ri) => {
      const rp = api.tileToWorld(rx, ry), rg = new THREE.Group(); rg.position.set(rp.x, 0, rp.z);
      rig.addG(rg, new THREE.DodecahedronGeometry(0.56, 0), mBasalt, -0.32, 0.28, 0.14, 0.3, ri, 0, 1.25, 0.72, 1.1, 0.016);
      rig.addG(rg, new THREE.DodecahedronGeometry(0.42, 0), mObsid, 0.35, 0.22, -0.18, 0.1, ri + 1, 0.2, 1.15, 0.68, 1.0, 0.014);
      if (ri < 2) {
        rig.addG(rg, new THREE.BoxGeometry(2.4, 0.22, 0.24), mBeam, 0, 0.62, 0, 0, 0, 0, 1, 1, 1, 0.014);
        [-0.85, 0, 0.85].forEach((px) => rig.addG(rg, new THREE.CylinderGeometry(0.07, 0.11, 1.45, 6), mIron, px, 0.68, 0.14, -0.45, 0, 0, 1, 1, 1, 0.012));
        rig.addG(rg, new THREE.OctahedronGeometry(0.16, 0), glFire, 0, 0.84, 0.04, 0, 0, 0, 0.85, 1.25, 0.85, 0.010);
      }
      sGrp.add(rg);
    });
    [[6.8, 6.8], [61.2, 6.8], [7.2, 38.8], [60.8, 38.8]].forEach(([ox, oy], oi) => {
      if (!isFootprintFree(ox, oy, 2.2, 1.8)) return;
      const op = api.tileToWorld(ox, oy), og = new THREE.Group(); og.position.set(op.x, 0, op.z); og.rotation.y = oi * 0.7;
      rig.addG(og, new THREE.BoxGeometry(1.95, 0.78, 1.25), mIron, 0, 0.56, 0, 0, 0, 0, 1, 1, 1, 0.018);
      rig.addG(og, new THREE.DodecahedronGeometry(0.55, 0), oi % 2 ? glFire : mObsid, 0, 1.08, 0, 0.2, oi, 0, 1.25, 0.75, 1.0, 0.014);
      rig.addG(og, new THREE.BoxGeometry(0.92, 0.68, 0.78), mCrate, 1.45, 0.34, 0.35, 0, 0.25, 0, 1, 1, 1, 0.014);
      sGrp.add(og);
    });
    [[30.6, 38.5, 1], [37.4, 38.5, -1]].forEach(([gx, gy, dir]) => {
      if (!isFootprintFree(gx, gy, 1.2, 1.2)) return;
      const gp = api.tileToWorld(gx, gy), sg = new THREE.Group(); sg.position.set(gp.x, 0, gp.z);
      rig.addG(sg, new THREE.CylinderGeometry(0.10, 0.14, 2.25, 6), mBeam, 0, 1.12, 0, 0, 0, 0, 1, 1, 1, 0.014);
      rig.addG(sg, new THREE.BoxGeometry(1.45, 0.44, 0.14), mCrate, dir * 0.25, 1.82, 0, 0, dir * 0.18, 0, 1, 1, 1, 0.014);
      rig.addG(sg, new THREE.BoxGeometry(0.76, 0.56, 0.68), mIron, -dir * 0.65, 0.28, 0.32, 0, 0.2, 0, 1, 1, 1, 0.014);
      sGrp.add(sg);
    });
    [[31.4, 41.2], [36.6, 41.2]].forEach(([bx, by]) => {
      if (!isFootprintFree(bx, by, 1.0, 1.0)) return;
      const bp = api.tileToWorld(bx, by), bg = new THREE.Group(); bg.position.set(bp.x, 0, bp.z);
      rig.addG(bg, new THREE.CylinderGeometry(0.26, 0.34, 1.45, 6), mBasalt, 0, 0.72, 0, 0, 0, 0, 1, 1, 1, 0.016);
      rig.addG(bg, new THREE.BoxGeometry(0.46, 0.16, 0.46), mIron, 0, 1.48, 0, 0, 0.2, 0, 1, 1, 1, 0.012);
      sGrp.add(bg);
    });
    [[12.2, 11.4, 0.24], [55.8, 11.4, -0.24], [12.4, 34.4, -0.18], [55.6, 34.4, 0.18]].forEach(([cxG, cyG, rotC], ci) => {
      if (!isFootprintFree(cxG, cyG, 1.5, 1.2)) return;
      const wp = api.tileToWorld(cxG, cyG), cg = new THREE.Group(); cg.position.set(wp.x, 0, wp.z); cg.rotation.y = rotC;
      rig.addG(cg, new THREE.BoxGeometry(0.96, 0.64, 0.78), mCrate, 0, 0.32, 0, 0, 0, 0, 1, 1, 1, 0.020);
      rig.addG(cg, new THREE.BoxGeometry(1.02, 0.10, 0.84), mIron, 0, 0.66, 0, 0, 0, 0, 1, 1, 1, 0.014);
      rig.addG(cg, new THREE.CylinderGeometry(0.28, 0.32, 0.72, 8), mCopper, 0.76, 0.36, 0.08, 0, 0, 0, 1, 1, 1, 0.016);
      rig.addG(cg, new THREE.OctahedronGeometry(0.18, 0), ci % 2 ? glFire : glWarm, 0, 0.84, 0, 0, 0.3, 0, 0.9, 1.25, 0.9, 0.012);
      sGrp.add(cg);
    });
    [[23.8, 12.2, 0.15], [44.2, 12.2, -0.15]].forEach(([pxG, pyG, rotP], pi) => {
      if (!isFootprintFree(pxG, pyG, 1.4, 1.2)) return;
      const wp = api.tileToWorld(pxG, pyG), pg = new THREE.Group(); pg.position.set(wp.x, 0, wp.z); pg.rotation.y = rotP;
      rig.addG(pg, new THREE.BoxGeometry(1.38, 0.14, 1.04), mBeam, 0, 0.07, 0, 0, 0, 0, 1, 1, 1, 0.016);
      rig.addG(pg, new THREE.BoxGeometry(0.78, 0.46, 0.64), mCrate, -0.24, 0.37, 0, 0, 0.12, 0, 1, 1, 1, 0.016);
      rig.addG(pg, new THREE.CylinderGeometry(0.18, 0.22, 0.56, 7), mIron, 0.44, 0.42, 0.12, 0, 0, 0, 1, 1, 1, 0.014);
      rig.addG(pg, new THREE.BoxGeometry(0.46, 0.10, 0.46), pi % 2 ? glFire : glWarm, 0.44, 0.74, 0.12, 0, 0, 0, 1, 1, 1, 0.010);
      sGrp.add(pg);
    });
    syncCol('whitecrag', '_wcTownColV3', wcH, [[25.6, 19.8, 1.1, 1.0], [42.4, 19.8, 1.1, 1.0], [26.8, 22.5, 0.9, 0.6], [41.2, 22.5, 0.9, 0.6], [42.0, 32.8, 1.1, 1.0]]); batchStaticGroup25D(sGrp); return true; }
  const addPalisade = (x0, y0, x1, y1, horiz) => { const w = Math.max(0.95, Math.abs(x1 - x0) * TILE_W), d = Math.max(0.95, Math.abs(y1 - y0) * TILE_Z), wx = (x0 + x1) * 0.5 * TILE_W, wz = (y0 + y1) * 0.5 * TILE_Z;
    rig.addG(sGrp, mod.boxUV(w, 2.95, d), mBark, wx, 1.48, wz, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(sGrp, new THREE.BoxGeometry(w + 0.18, 0.26, d + 0.18), mBeam, wx, 3.02, wz, 0, 0, 0, 1, 1, 1, 0.016);
    const steps = Math.max(2, Math.round((horiz ? Math.abs(x1 - x0) : Math.abs(y1 - y0)) / 4.5));
    for (let i = 0; i <= steps; i++) { const wp = api.tileToWorld(x0 + (x1 - x0) * (i / steps), y0 + (y1 - y0) * (i / steps)); rig.addG(sGrp, new THREE.ConeGeometry(0.42, 0.85, 6), mWood, wp.x, 3.48, wp.z, 0, 0, 0, 1, 1, 1, 0.014); }
  }; addPalisade(1.2, 1.2, 66.8, 1.2, true); addPalisade(1.2, 1.6, 1.2, 44.6, false); addPalisade(1.2, 44.8, 66.8, 44.8, true); addPalisade(66.5, 1.6, 66.5, 19.4, false); addPalisade(66.5, 26.6, 66.5, 44.6, false);
  [[2.0, 2.0], [65.8, 2.0], [2.0, 44.0], [65.8, 44.0], [64.2, 19.4], [64.2, 26.6]].forEach(([tx, ty]) => { const wp = api.tileToWorld(tx, ty), tg = new THREE.Group(); tg.position.set(wp.x, 0, wp.z);
    rig.addG(tg, new THREE.CylinderGeometry(1.15, 1.35, 4.6, 7), mBark, 0, 2.3, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W, 0.022);
    rig.addG(tg, new THREE.ConeGeometry(1.9, 2.25, 7), rfMoss, 0, 5.5, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W, 0.022); rig.addG(tg, new THREE.OctahedronGeometry(0.38, 0), glEm, 0, 4.2, 0, 0, 0, 0, 1, 1.3, 1, 0.014); sGrp.add(tg);
  }); const egp = api.tileToWorld(64.2, 23.0); rig.addG(sGrp, new THREE.BoxGeometry(1.8 * TILE_W, 1.25, 7.4 * TILE_Z), mBeam, egp.x, 4.25, egp.z, 0, 0, 0, 1, 1, 1, 0.022);
  [-2.2, 2.2].forEach((bz) => rig.addG(sGrp, new THREE.BoxGeometry(0.16, 1.85, 0.92), mBanG, egp.x - 1.9, 3.15, egp.z + bz * 2.2, 0, 0, 0, 1, 1, 1, 0.012));
  const hp = api.tileToWorld(34.0, 22.5), htg = new THREE.Group(); htg.position.set(hp.x, 0, hp.z); rig.addG(htg, new THREE.CylinderGeometry(3.6, 3.95, 0.28, 12), mAshlar, 0, 0.14, 0, 0, 0, 0, 1, 1, 1.15, 0.020);
  rig.addG(htg, new THREE.CylinderGeometry(1.22, 2.05, 5.8, 9), mBark, 0, 2.9, 0, 0, 0, 0, 1, 1, 1, 0.026); rig.addG(htg, new THREE.OctahedronGeometry(0.72, 0), glEm, 0, 2.2, 1.45, 0, 0, 0, 0.85, 1.45, 0.55, 0.014);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, rx = Math.cos(a), rz = Math.sin(a);
    rig.addG(htg, new THREE.CylinderGeometry(0.24, 0.48, 2.6, 6), mBark, rx * 2.1, 0.65, rz * 2.3, rz * 0.85, 0, -rx * 0.85, 1, 1, 1, 0.018); if (k < 4) {
    const ba = (k / 4) * Math.PI * 2 + 0.4, bx = Math.cos(ba), bz = Math.sin(ba); rig.addG(htg, new THREE.CylinderGeometry(0.26, 0.42, 3.6, 6), mBark, bx * 2.1, 5.1, bz * 2.1, bz * 0.9, 0, -bx * 0.9, 1, 1, 1, 0.018);
    rig.addG(htg, new THREE.OctahedronGeometry(0.30, 0), glWarm, bx * 3.2, 4.35, bz * 3.2, 0, 0, 0, 0.9, 1.35, 0.9, 0.012); } }
  [[0, 7.2, 0, 3.6, 3.0, mLeaf], [-2.5, 6.2, -1.6, 2.6, 2.3, mLeafB], [2.5, 6.3, -1.5, 2.6, 2.3, mLeafB], [-2.3, 6.1, 1.8, 2.5, 2.2, mLeaf], [2.4, 6.2, 1.7, 2.5, 2.2, mLeafB]].forEach(([cx, cy, cz, r, h, m]) => rig.addG(htg, new THREE.ConeGeometry(r, h, 8), m, cx, cy, cz, 0, 0, 0, 1, 1, 1, 0.024));
  sGrp.add(htg); [[27.0, 14.2, 4.55], [39.0, 35.8, 4.55]].forEach(([bx, by, bh]) => { const bp = api.tileToWorld(bx, by), bg = new THREE.Group(); bg.position.set(bp.x, 0, bp.z);
    rig.addG(bg, new THREE.CylinderGeometry(0.42, 0.62, bh, 7), mBark, 0, bh * 0.5, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(bg, new THREE.CylinderGeometry(1.45, 1.25, 0.26, 8), mWood, 0, bh, 0, 0, 0, 0, 1, 1, 1, 0.016); sGrp.add(bg); }); const addElfLodge = (hx, hy, wT, dT, kind, rotY) => {
    const wp = api.tileToWorld(hx, hy), hg = new THREE.Group(); hg.position.set(wp.x, 0, wp.z); hg.rotation.y = rotY || 0; const W = wT * TILE_W, D = dT * TILE_Z; if (kind === 0) {
    rig.addG(hg, new THREE.CylinderGeometry(W * 0.48, W * 0.52, 2.5, 9), mTimber, 0, 1.3, 0, 0, 0, 0, 1, 1, D / W, 0.022);
    rig.addG(hg, new THREE.ConeGeometry(W * 0.62, 2.35, 9), rfMoss, 0, 3.65, 0, 0, 0, 0, 1, 1, D / W, 0.024);
    [-0.85, 0.85].forEach((wx) => rig.addG(hg, new THREE.BoxGeometry(0.48, 1.15, 0.18), glEm, wx, 1.5, D * 0.48, 0, 0, 0, 1, 1, 1, 0.012)); } else if (kind === 1) {
    [[-W * 0.36, -D * 0.34], [W * 0.36, -D * 0.34], [-W * 0.36, D * 0.34], [W * 0.36, D * 0.34]].forEach(([px, pz]) => rig.addG(hg, new THREE.CylinderGeometry(0.22, 0.34, 1.25, 6), mBark, px, 0.62, pz, 0, 0, 0, 1, 1, 1, 0.016));
    rig.addG(hg, new THREE.BoxGeometry(W + 0.35, 0.24, D + 0.35), mWood, 0, 1.26, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(hg, new THREE.BoxGeometry(W * 0.88, 1.95, D * 0.86), mTimber, 0, 2.35, 0, 0, 0, 0, 1, 1, 1, 0.022);
    const rRad = (W * 0.44 + 0.55) * Math.SQRT2; rig.addG(hg, new THREE.ConeGeometry(rRad, 2.05, 4), rfMoss, 0, 4.30, 0, 0, Math.PI * 0.25, 0, 1, 1, (D * 0.86 + 1.1) / (W * 0.88 + 1.1), 0.022); } else {
    const hs = W * 0.5 + 0.55, rH = 2.05, sl = Math.hypot(hs, rH) * 0.985, ang = Math.atan2(rH, hs); rig.addG(hg, mod.boxUV(W + 0.2, 0.65, D + 0.2), mAshlar, 0, 0.32, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(hg, mod.boxUV(W, 2.15, D), mTimber, 0, 1.6, 0, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.85), rfMoss, -hs * 0.5, 2.76 + rH * 0.5, 0, 0, 0, ang, 1, 1, 1, 0.022);
    rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.85), rfMoss, hs * 0.5, 2.76 + rH * 0.5, 0, 0, 0, -ang, 1, 1, 1, 0.022);
    rig.addG(hg, new THREE.BoxGeometry(0.36, 0.28, D + 0.96), mBeam, 0, 2.80 + rH, 0, 0, 0, 0, 1, 1, 1, 0.016);
    [-W * 0.28, W * 0.28].forEach((wx) => rig.addG(hg, new THREE.BoxGeometry(0.78, 0.82, 0.16), glWarm, wx, 1.5, D * 0.5 + 0.06, 0, 0, 0, 1, 1, 1, 0.012)); } sGrp.add(hg); };
  const rawSw = [[26.2, 9.8, 5.2, 3.6, 2, 0], [18.0, 13.2, 5.0, 3.6, 0, 0.1], [49.5, 13.2, 4.8, 3.6, 1, -0.1], [17.5, 22.8, 4.8, 3.6, 1, Math.PI * 0.5], [18.5, 34.5, 5.0, 3.8, 2, 0], [26.8, 36.2, 5.2, 3.8, 0, 0], [47.5, 34.8, 5.0, 3.6, 1, 0], [56.5, 31.5, 5.0, 3.8, 2, -0.08], [8.5, 15.8, 5.0, 3.6, 0, 0], [58.5, 14.5, 5.0, 3.6, 1, 0]];
  const swH = rawSw.filter((h, idx) => idx === 0 || isFootprintFree(h[0], h[1], h[2], h[3])); swH.forEach((h) => addElfLodge(h[0], h[1], h[2], h[3], h[4], h[5]));
  [[22.4, 17.6, 0.15, mBanG], [45.2, 17.6, -0.15, mBanG], [30.0, 30.8, 0, mBanG]].forEach(([sx, sy, r, m]) => addStall(sx, sy, r, m)); [9.8, 11.4, 13.0].forEach((ty) => {
    const tp = api.tileToWorld(40.2, ty), tg = new THREE.Group(); tg.position.set(tp.x, 0, tp.z); rig.addG(tg, new THREE.CylinderGeometry(0.66, 0.66, 0.24, 12), mCrate, 0, 1.25, 0, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.016);
    rig.addG(tg, new THREE.CylinderGeometry(0.28, 0.28, 0.28, 10), glRuby, 0, 1.25, 0, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.012); sGrp.add(tg); });
  [[11.5, 6.5], [20.5, 6.2], [47.5, 6.2], [57.5, 6.8], [10.5, 19.0], [10.5, 28.5], [11.5, 39.5], [22.0, 40.2], [34.0, 40.5], [46.5, 40.2], [57.5, 38.5]].forEach(([tx, ty], i) => {
    if (!isFootprintFree(tx, ty, 1.2, 1.2)) return; const tp = api.tileToWorld(tx, ty), sc = 1.05 + (i % 3) * 0.18, tg = new THREE.Group(); tg.position.set(tp.x, 0, tp.z);
    rig.addG(tg, new THREE.CylinderGeometry(0.32 * sc, 0.52 * sc, 1.8 * sc, 7), mBark, 0, 0.9 * sc, 0, 0, 0, 0, 1, 1, 1, 0.018);
    [[2.0, 2.3, 2.1], [1.55, 2.0, 3.3], [1.05, 1.6, 4.3]].forEach(([r, h, y], li) => rig.addG(tg, new THREE.ConeGeometry(r * sc, h * sc, 7), li % 2 ? mLeafB : mLeaf, 0, y * sc, 0, 0, 0, 0, 1, 1, 1, 0.020)); sGrp.add(tg); });
  [[29.2, 17.8], [38.8, 17.8], [29.2, 27.6], [38.8, 27.6], [46.0, 20.6], [56.0, 20.6], [46.0, 25.4], [56.0, 25.4]].forEach(([lx, ly]) => addLamp(lx, ly, glEm));
  [[61.5, 18.8], [61.5, 27.2], [24.2, 28.8], [43.8, 28.8], [14.5, 29.2], [53.2, 16.2]].forEach(([rx, ry], ri) => {
    const rp = api.tileToWorld(rx, ry), rg = new THREE.Group(); rg.position.set(rp.x, 0, rp.z);
    if (ri < 2) {
      rg.rotation.y = Math.PI * 0.5;
      rig.addG(rg, new THREE.BoxGeometry(2.35, 0.22, 0.24), mBark, 0, 0.62, 0, 0, 0, 0, 1, 1, 1, 0.014);
      [-0.85, 0, 0.85].forEach((px) => rig.addG(rg, new THREE.CylinderGeometry(0.07, 0.11, 1.45, 6), mBeam, px, 0.68, 0.14, -0.45, 0, 0, 1, 1, 1, 0.012));
    } else {
      rig.addG(rg, new THREE.CylinderGeometry(0.28, 0.34, 2.2, 7), mBark, 0, 0.26, 0, 0, ri * 0.7, Math.PI * 0.5, 1, 1, 1, 0.016);
      rig.addG(rg, new THREE.DodecahedronGeometry(0.48, 0), mAshlar, 0.65, 0.24, 0.32, 0.2, ri, 0, 1.15, 0.72, 1.0, 0.014);
    }
    sGrp.add(rg);
  });
  [[7.2, 6.8], [60.2, 6.8], [7.2, 37.8], [60.2, 38.2], [25.0, 31.8], [42.5, 31.8]].forEach(([sx, sy], si) => {
    if (!isFootprintFree(sx, sy, 2.0, 1.6)) return;
    const sp = api.tileToWorld(sx, sy), sg = new THREE.Group(); sg.position.set(sp.x, 0, sp.z);
    if (si < 4) {
      rig.addG(sg, new THREE.CylinderGeometry(0.42, 0.64, 2.15, 6), mAshlar, 0, 1.08, 0, 0.06, si, -0.05, 1, 1, 0.72, 0.020);
      rig.addG(sg, new THREE.OctahedronGeometry(0.24, 0), glEm, 0, 2.38, 0, 0, 0, 0, 0.9, 1.35, 0.9, 0.012);
    } else {
      [-0.78, 0.78].forEach((bx) => rig.addG(sg, new THREE.BoxGeometry(0.16, 0.74, 0.92), mBeam, bx, 0.37, 0, 0, 0, 0, 1, 1, 1, 0.014));
      [-0.32, 0.32].forEach((lz) => rig.addG(sg, new THREE.CylinderGeometry(0.20, 0.22, 1.95, 7), mBark, 0, 0.24, lz, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.014));
      rig.addG(sg, new THREE.CylinderGeometry(0.20, 0.22, 1.95, 7), mWood, 0, 0.56, 0, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.014);
      rig.addG(sg, new THREE.OctahedronGeometry(0.18, 0), glEm, 0, 0.92, 0, 0, 0.3, 0, 0.9, 1.2, 0.9, 0.010);
    }
    sGrp.add(sg);
  });
  [[59.0, 19.6, 1], [59.0, 26.4, -1]].forEach(([gx, gy, dir]) => {
    if (!isFootprintFree(gx, gy, 1.2, 1.2)) return;
    const gp = api.tileToWorld(gx, gy), sg = new THREE.Group(); sg.position.set(gp.x, 0, gp.z);
    rig.addG(sg, new THREE.CylinderGeometry(0.10, 0.14, 2.2, 6), mBark, 0, 1.1, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(sg, new THREE.BoxGeometry(1.42, 0.42, 0.14), mWood, 0, 1.78, dir * 0.15, 0, Math.PI * 0.5 + dir * 0.18, 0, 1, 1, 1, 0.014);
    sGrp.add(sg);
  });
  [[61.5, 20.4], [61.5, 25.6]].forEach(([bx, by]) => {
    if (!isFootprintFree(bx, by, 1.0, 1.0)) return;
    const bp = api.tileToWorld(bx, by), bg = new THREE.Group(); bg.position.set(bp.x, 0, bp.z);
    rig.addG(bg, new THREE.CylinderGeometry(0.22, 0.30, 1.35, 6), mBark, 0, 0.68, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(bg, new THREE.BoxGeometry(0.42, 0.14, 0.42), mCopper, 0, 1.38, 0, 0, 0.15, 0, 1, 1, 1, 0.012);
    sGrp.add(bg);
  });
  [[21.5, 38.6, 0.20], [46.5, 38.6, -0.20]].forEach(([lx, ly, rotL]) => {
    if (!isFootprintFree(lx, ly, 1.5, 1.2)) return;
    const lp = api.tileToWorld(lx, ly), lg = new THREE.Group(); lg.position.set(lp.x, 0, lp.z); lg.rotation.y = rotL;
    rig.addG(lg, new THREE.BoxGeometry(1.12, 0.56, 0.82), mCrate, 0, 0.28, 0, 0, 0.08, 0, 1, 1, 1, 0.016);
    rig.addG(lg, new THREE.CylinderGeometry(0.16, 0.22, 0.20, 6), mIron, 0.68, 0.10, -0.14, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(lg, new THREE.CylinderGeometry(0.08, 0.11, 2.25, 6), mBark, 0.68, 1.12, -0.14, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(lg, new THREE.OctahedronGeometry(0.20, 0), glEm, 0.68, 2.38, -0.14, 0, 0, 0, 0.85, 1.35, 0.85, 0.012);
    sGrp.add(lg);
  });
  [[13.8, 11.8, 0.22], [53.8, 11.2, -0.22], [14.2, 34.8, -0.16], [53.2, 35.2, 0.16]].forEach(([sgX, sgY, rotS]) => {
    if (!isFootprintFree(sgX, sgY, 1.4, 1.2)) return;
    const wp = api.tileToWorld(sgX, sgY), sg = new THREE.Group(); sg.position.set(wp.x, 0, wp.z); sg.rotation.y = rotS;
    rig.addG(sg, new THREE.BoxGeometry(0.92, 0.58, 0.74), mCrate, 0, 0.29, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(sg, new THREE.CylinderGeometry(0.24, 0.28, 0.64, 8), mBark, 0.72, 0.32, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(sg, new THREE.CylinderGeometry(0.25, 0.26, 0.08, 8), mCopper, 0.72, 0.54, 0.06, 0, 0, 0, 1, 1, 1, 0.012);
    sGrp.add(sg);
  });
  syncCol('seerwood', '_swTownColV3', swH, [[40.2, 11.4, 0.8, 1.8], [39.0, 35.8, 0.9, 0.9], [21.5, 38.6, 0.6, 0.5], [46.5, 38.6, 0.6, 0.5]]); batchStaticGroup25D(sGrp); return true; }

function buildFrostholdAndHarborTowns(mapId, mod, api, rig, mkM, geo) {
  window._rsCustomReachLandmarks = Object.assign(window._rsCustomReachLandmarks || {}, { whitecrag: 1, seerwood: 1, frosthold: 1 });
  if (typeof buildHarborTowns25D === 'function' && buildHarborTowns25D(mapId, mod, api, rig, mkM, geo)) { batchStaticGroup25D(mod.setDressGroup); return true; } if (mapId !== 'frosthold') return false;
  if (mod.wallInst) { mod.wallInst.count = 0; mod.wallInst.instanceMatrix.needsUpdate = true; } if (mod.wallCapInst) { mod.wallCapInst.count = 0; mod.wallCapInst.instanceMatrix.needsUpdate = true; }
  if (mod.pillarInst) { mod.pillarInst.count = 0; mod.pillarInst.instanceMatrix.needsUpdate = true; }
  const TILE_W = mod.TILE_W || 2.0, TILE_Z = mod.TILE_Z || 3.5901, grp = mod.setDressGroup; const mkA = (k, o) => (typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex(k, o) : api.stoneTexList[0]);
  const mFrostStone = mkM(0x8a99ad, { map: api.stoneTexList[1], crease: 0.62 }), mGlacier = mkM(0x6c7c92, { map: api.stoneTexList[1], crease: 0.64 });
  const mObsid = mkM(0x201e30, { map: api.stoneTexList[2], crease: 0.68 }), mSnow = mkM(0xaab6c8, { map: api.stoneTexList[0], crease: 0.46 });
  const mIce = mkM(0x649ec0, { crease: 0.56 }), mTimber = mkM(0xb8c0cc, { map: mkA('plaster_timber', { plaster: '#a2aebc', beam: '#283042' }), crease: 0.58 });
  const mSpruce = mkM(0x3b332c, { map: mod.dockTex, crease: 0.56 }), mWood = mkM(0x745238, { map: mod.dockTex, crease: 0.50 }), mCrate = mkM(0x9e744c, { map: mod.dockTex, crease: 0.50 });
  const mIron = mkM(0x252636, { crease: 0.56 }), mBrass = mkM(0xdca83e, { crease: 0.46 }), mBanner = mkM(0x274c8f, { crease: 0.42 });
  const mAwnSapph = mkM(0xffffff, { map: mkA('awning', { colA: '#285292', colB: '#eef5fc' }), crease: 0.40 }); const mAwnViolet = mkM(0xffffff, { map: mkA('awning', { colA: '#543284', colB: '#eef5fc' }), crease: 0.40 });
  const mPine = mkM(0x2d5852, { map: mod.leafTex, crease: 0.52 }), mPineSnow = mkM(0xdbeaf8, { map: mod.leafTex, crease: 0.38 });
  const rfNord = mkM(0xd6e0f2, { map: mkA('shingles', { colA: '#364468', colB: '#283350' }), crease: 0.54 }); const rfIndigo = mkM(0xd8dcf8, { map: mkA('shingles', { colA: '#3e3872', colB: '#2c2756' }), crease: 0.54 });
  const glCyan = mkM(0x67e8f9, { rough: 0.96, metal: 0.0, crease: 0.34 }), glViolet = mkM(0xc084fc, { rough: 0.96, metal: 0.0, crease: 0.34 }), glWarm = mkM(0xffe07d, { rough: 0.96, metal: 0.0, crease: 0.32 });
  const rLayout = window.FIVE_REACHES_LAYOUTS?.frosthold || {}, portals = rLayout.portals || [], actNodes = rLayout.activeNodes || []; const fhMap = window.RS_THREE_LAYER_MAP_ENGINE?.maps?.frosthold, l1 = fhMap?.layer1 || {};
  const isFree = (hx, hy, wT, dT) => { const hw = wT * 0.5 + 1.2, hd = dT * 0.5 + 1.4; if (Math.hypot(hx - 34.0, hy - 22.5) < Math.max(hw, hd) + 5.2) return false;
    if (portals.some((p) => Math.abs(hx - p.gx) < hw + (p.wTiles || 5) * 0.55 + 1.2 && Math.abs(hy - p.gy) < hd + (p.dTiles || 4) * 0.55 + 1.8)) return false;
    if (actNodes.some((n) => Math.abs(hx - n.gx) < hw + 1.8 && Math.abs(hy - n.gy) < hd + 1.8)) return false;
    if ((rLayout.rooftops?.obstacles || []).some((o) => Math.abs(hx - o.gx) < hw + 1.4 && Math.abs(hy - o.gy) < hd + 1.4)) return false;
    for (let ty = Math.floor(hy - dT * 0.5); ty <= Math.ceil(hy + dT * 0.5); ty++) for (let tx = Math.floor(hx - wT * 0.5); tx <= Math.ceil(hx + wT * 0.5); tx++) { if (l1[tx + ',' + ty]) return false; } return true; };
  const addWall = (x0, y0, x1, y1) => { const w = Math.max(1.2, Math.abs(x1 - x0) * TILE_W), d = Math.max(1.2, Math.abs(y1 - y0) * TILE_Z), wx = (x0 + x1) * 0.5 * TILE_W, wz = (y0 + y1) * 0.5 * TILE_Z;
    rig.addG(grp, mod.boxUV(w, 3.60, d), mGlacier, wx, 1.80, wz, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(grp, new THREE.BoxGeometry(w + 0.24, 0.28, d + 0.24), mIron, wx, 3.72, wz, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(grp, new THREE.BoxGeometry(w + 0.12, 0.14, d + 0.12), mSnow, wx, 3.92, wz, 0, 0, 0, 1, 1, 1, 0.012);
  }; addWall(0.5, 0.8, 67.5, 1.8); addWall(66.6, 1.8, 67.5, 45.2); addWall(0.5, 44.6, 67.5, 45.5); addWall(0.5, 1.8, 1.4, 19.2); addWall(0.5, 26.8, 1.4, 44.8);
  [[1.5, 1.6, 5.2], [66.5, 1.6, 5.2], [1.5, 44.5, 5.2], [66.5, 44.5, 5.2], [3.8, 19.2, 5.6], [3.8, 26.8, 5.6]].forEach(([tx, ty, h]) => {
    const wp = api.tileToWorld(tx, ty), tg = new THREE.Group(); tg.position.set(wp.x, 0, wp.z); rig.addG(tg, new THREE.CylinderGeometry(1.32, 1.52, h, 8), mFrostStone, 0, h * 0.5, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W, 0.024);
    rig.addG(tg, new THREE.CylinderGeometry(1.58, 1.44, 0.38, 8), mIron, 0, h + 0.18, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W, 0.018);
    rig.addG(tg, new THREE.ConeGeometry(1.75, 2.25, 8), rfNord, 0, h + 1.45, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W, 0.022);
    rig.addG(tg, new THREE.OctahedronGeometry(0.42, 0), glCyan, 0, h + 2.95, 0, 0, 0, 0, 0.9, 1.4, 0.9, 0.014); grp.add(tg); }); const wgp = api.tileToWorld(3.8, 23.0);
  rig.addG(grp, new THREE.BoxGeometry(1.8 * TILE_W, 1.38, 7.6 * TILE_Z), mFrostStone, wgp.x, 4.35, wgp.z, 0, 0, 0, 1, 1, 1, 0.024);
  rig.addG(grp, new THREE.BoxGeometry(1.95 * TILE_W, 0.24, 7.8 * TILE_Z), mSnow, wgp.x, 5.14, wgp.z, 0, 0, 0, 1, 1, 1, 0.014);
  for (let b = -2; b <= 2; b++) rig.addG(grp, new THREE.CylinderGeometry(0.08, 0.08, 1.32, 6), mIron, wgp.x, 3.12, wgp.z + b * 1.95, 0, 0, 0, 1, 1, 1, 0.010);
  [-2.2, 2.2].forEach((bz) => rig.addG(grp, new THREE.BoxGeometry(0.16, 1.95, 0.95), mBanner, wgp.x + 1.95, 3.18, wgp.z + bz * 2.2, 0, 0, 0, 1, 1, 1, 0.012)); [13.5, 21.5, 46.5].forEach((ax, ai) => {
    const pN = api.tileToWorld(ax, 20.1), pS = api.tileToWorld(ax, 25.9), midZ = (pN.z + pS.z) * 0.5, spZ = Math.abs(pS.z - pN.z);
    [pN, pS].forEach((p) => { rig.addG(grp, new THREE.CylinderGeometry(0.52, 0.64, 4.05, 8), mFrostStone, p.x, 2.02, p.z, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(grp, new THREE.BoxGeometry(1.38, 0.28, 1.38), mObsid, p.x, 4.10, p.z, 0, 0, 0, 1, 1, 1, 0.016); });
    rig.addG(grp, new THREE.BoxGeometry(1.25, 0.46, spZ + 1.2), mFrostStone, pN.x, 4.35, midZ, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(grp, new THREE.OctahedronGeometry(0.32, 0), ai % 2 ? glViolet : glCyan, pN.x, 4.98, midZ, 0, 0, 0, 0.9, 1.35, 0.9, 0.012);
  }); const op = api.tileToWorld(34.0, 22.5), og = new THREE.Group(); og.position.set(op.x, 0, op.z);
  rig.addG(og, new THREE.CylinderGeometry(3.92, 4.32, 0.28, 8), mIron, 0, 0.14, 0, 0, Math.PI * 0.125, 0, 1, 1, 1.15, 0.024);
  rig.addG(og, new THREE.CylinderGeometry(2.58, 2.88, 0.30, 8), mObsid, 0, 0.39, 0, 0, Math.PI * 0.125, 0, 1, 1, 1.15, 0.024);
  rig.addG(og, new THREE.CylinderGeometry(0.68, 1.12, 2.45, 4), mObsid, 0, 1.72, 0, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.024); rig.addG(og, new THREE.OctahedronGeometry(0.66, 0), glCyan, 0, 3.65, 0, 0, 0.4, 0, 0.9, 1.55, 0.9, 0.018);
  rig.addG(og, new THREE.TorusGeometry(1.35, 0.08, 8, 20), mBrass, 0, 3.65, 0, 0.52, 0.35, 0, 1, 1, 1, 0.014); rig.addG(og, new THREE.TorusGeometry(1.08, 0.06, 8, 18), glViolet, 0, 3.65, 0, -0.48, -0.30, 0, 1, 1, 1, 0.012);
  rig.addG(og, new THREE.CylinderGeometry(0.26, 0.58, 1.95, 4), mFrostStone, 0, 5.45, 0, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.022);
  rig.addG(og, new THREE.ConeGeometry(0.42, 0.95, 4), glCyan, 0, 6.85, 0, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.016); for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25, px = Math.cos(a) * 3.15, pz = Math.sin(a) * 3.55;
    rig.addG(og, new THREE.BoxGeometry(0.62, 2.35, 0.62), mObsid, px, 1.32, pz, -Math.sin(a) * 0.14, 0, Math.cos(a) * 0.14, 1, 1, 1, 0.018);
    rig.addG(og, new THREE.OctahedronGeometry(0.28, 0), k % 2 ? glViolet : glCyan, px * 0.92, 2.68, pz * 0.92, 0, 0, 0, 0.9, 1.4, 0.9, 0.012); }
  grp.add(og); const cpN = api.tileToWorld(28.0, 14.1), cpS = api.tileToWorld(28.0, 18.8), cMidZ = (cpN.z + cpS.z) * 0.5, cSpanZ = Math.abs(cpS.z - cpN.z);
  [cpN, cpS].forEach((p) => { rig.addG(grp, new THREE.BoxGeometry(1.65, 4.55, 1.65), mFrostStone, p.x, 2.28, p.z, 0, 0, 0, 1, 1, 1, 0.020); rig.addG(grp, new THREE.OctahedronGeometry(0.28, 0), glCyan, p.x, 4.95, p.z, 0, 0, 0, 0.9, 1.35, 0.9, 0.012); });
  rig.addG(grp, new THREE.BoxGeometry(1.85, 0.30, cSpanZ + 1.4), mFrostStone, cpN.x, 4.52, cMidZ, 0, 0, 0, 1, 1, 1, 0.020); const gsP = api.tileToWorld(40.0, 35.0), gsG = new THREE.Group(); gsG.position.set(gsP.x, 0, gsP.z);
  rig.addG(gsG, new THREE.CylinderGeometry(1.45, 1.78, 4.58, 8), mFrostStone, 0, 2.29, 0, 0, 0, 0, 1, 1, 1.12, 0.022);
  [-1.2, 1.2].forEach((sx) => rig.addG(gsG, new THREE.BoxGeometry(0.32, 2.1, 0.62), glCyan, sx, 2.35, 0, 0, 0, 0, 1, 1, 1, 0.012)); grp.add(gsG);
  [[24.6, 19.4, 0.35, mAwnSapph], [42.2, 26.0, -2.75, mAwnViolet], [30.2, 31.2, 0.15, mAwnSapph]].forEach(([sx, sy, rot, mAwn], si) => {
    const sp = api.tileToWorld(sx, sy), sg = new THREE.Group(); sg.position.set(sp.x, 0, sp.z); sg.rotation.y = rot;
    rig.addG(sg, new THREE.BoxGeometry(3.12, 0.14, 1.32), mIron, 0, 0.07, 0.2, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(sg, new THREE.BoxGeometry(3.0, 0.96, 1.2), mWood, 0, 0.48, 0.2, 0, 0, 0, 1, 1, 1, 0.016);
    [[-1.35, -0.75], [1.35, -0.75], [-1.35, 0.75], [1.35, 0.75]].forEach(([px, pz]) => rig.addG(sg, new THREE.CylinderGeometry(0.08, 0.09, 2.35, 6), mSpruce, px, 1.2, pz, 0, 0, 0, 1, 1, 1, 0.012));
    rig.addG(sg, new THREE.BoxGeometry(3.35, 0.22, 2.25), mAwn, 0, 2.38, 0, 0.16, 0, 0, 1, 1, 1, 0.016);
    [-0.65, 0, 0.65].forEach((gx, gi) => rig.addG(sg, new THREE.OctahedronGeometry(0.18, 0), (si + gi) % 2 ? glCyan : glViolet, gx, 1.22, 0.2, 0, 0, 0, 0.85, 1.4, 0.85, 0.010)); grp.add(sg); });
  [[26.2, 26.2], [41.8, 19.8]].forEach(([ax, ay], ai) => {
    const ap = api.tileToWorld(ax, ay), ag = new THREE.Group(); ag.position.set(ap.x, 0, ap.z); rig.addG(ag, new THREE.CylinderGeometry(1.05, 1.25, 0.42, 8), mGlacier, 0, 0.21, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(ag, new THREE.TorusGeometry(0.56, 0.06, 7, 16), mBrass, 0, 1.75, 0, 0.45, ai ? -0.4 : 0.4, 0, 1, 1, 1, 0.012);
    rig.addG(ag, new THREE.OctahedronGeometry(0.24, 0), ai ? glViolet : glCyan, 0, 1.75, 0, 0, 0, 0, 1, 1.3, 1, 0.010); grp.add(ag); });
  [[10.5, 20.4], [17.5, 20.4], [24.5, 20.4], [10.5, 25.6], [17.5, 25.6], [24.5, 25.6], [29.0, 18.2], [39.0, 18.2], [29.0, 27.2], [39.0, 27.2]].forEach(([lx, ly]) => {
    const lp = api.tileToWorld(lx, ly), lg = new THREE.Group(); lg.position.set(lp.x, 0, lp.z); rig.addG(lg, new THREE.CylinderGeometry(0.10, 0.17, 2.85, 6), mIron, 0, 1.42, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(lg, new THREE.OctahedronGeometry(0.28, 0), glCyan, 0, 2.95, 0, 0, 0, 0, 0.85, 1.45, 0.85, 0.012); grp.add(lg); });
  [[6.4, 18.8], [6.4, 27.2], [23.8, 30.2], [44.2, 30.2], [14.5, 16.5], [53.5, 18.2]].forEach(([rx, ry], ri) => {
    const rp = api.tileToWorld(rx, ry), rg = new THREE.Group(); rg.position.set(rp.x, 0, rp.z);
    if (ri < 2) {
      rg.rotation.y = Math.PI * 0.5;
      rig.addG(rg, new THREE.BoxGeometry(2.35, 0.22, 0.24), mSpruce, 0, 0.62, 0, 0, 0, 0, 1, 1, 1, 0.014);
      [-0.85, 0, 0.85].forEach((px) => rig.addG(rg, new THREE.CylinderGeometry(0.07, 0.11, 1.45, 6), mIron, px, 0.68, 0.14, -0.45, 0, 0, 1, 1, 1, 0.012));
    } else {
      rig.addG(rg, new THREE.DodecahedronGeometry(0.55, 0), mGlacier, -0.25, 0.28, 0.12, 0.2, ri, 0, 1.2, 0.78, 1.05, 0.016);
      rig.addG(rg, new THREE.DodecahedronGeometry(0.38, 0), mSnow, 0.35, 0.20, -0.18, 0.1, ri + 1, 0, 1.1, 0.65, 1.0, 0.012);
    }
    grp.add(rg);
  });
  [[7.5, 6.8], [60.8, 6.8], [7.5, 39.2], [60.8, 39.2]].forEach(([fx, fy], fi) => {
    if (!isFree(fx, fy, 2.0, 1.6)) return;
    const fp = api.tileToWorld(fx, fy), fg = new THREE.Group(); fg.position.set(fp.x, 0, fp.z); fg.rotation.y = fi * 0.6;
    rig.addG(fg, new THREE.BoxGeometry(2.16, 0.26, 1.26), mIron, 0, 0.13, 0, 0, 0, 0, 1, 1, 1, 0.022);
    rig.addG(fg, new THREE.BoxGeometry(2.05, 0.20, 1.15), mSpruce, 0, 0.30, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(fg, new THREE.BoxGeometry(0.88, 0.66, 0.78), mCrate, -0.35, 0.72, 0, 0, 0.14, 0, 1, 1, 1, 0.018);
    rig.addG(fg, new THREE.BoxGeometry(0.92, 0.10, 0.82), mBrass, -0.35, 1.06, 0, 0, 0.14, 0, 1, 1, 1, 0.012);
    rig.addG(fg, new THREE.BoxGeometry(0.90, 0.08, 0.80), mIron, -0.35, 0.56, 0, 0, 0.14, 0, 1, 1, 1, 0.012);
    rig.addG(fg, new THREE.OctahedronGeometry(0.32, 0), fi % 2 ? glViolet : glCyan, 0.62, 0.82, 0, 0, 0, 0, 0.85, 1.45, 0.85, 0.012);
    if (fi % 2 === 0) {
      rig.addG(fg, new THREE.CylinderGeometry(0.06, 0.08, 1.85, 6), mIron, -0.82, 0.92, -0.44, 0, 0, 0, 1, 1, 1, 0.012);
      rig.addG(fg, new THREE.OctahedronGeometry(0.16, 0), glCyan, -0.82, 1.94, -0.44, 0, 0, 0, 0.85, 1.3, 0.85, 0.010);
    }
    grp.add(fg);
  });
  [[8.8, 19.6, 1], [8.8, 26.4, -1]].forEach(([gx, gy, dir]) => {
    if (!isFree(gx, gy, 1.2, 1.2)) return;
    const gp = api.tileToWorld(gx, gy), sg = new THREE.Group(); sg.position.set(gp.x, 0, gp.z);
    rig.addG(sg, new THREE.CylinderGeometry(0.10, 0.14, 2.25, 6), mSpruce, 0, 1.12, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(sg, new THREE.BoxGeometry(1.42, 0.42, 0.14), mCrate, 0, 1.80, dir * 0.15, 0, Math.PI * 0.5 + dir * 0.15, 0, 1, 1, 1, 0.014);
    grp.add(sg);
  });
  [[13.8, 12.2, 0.22], [54.2, 12.2, -0.22]].forEach(([pxG, pyG, rotP], pi) => {
    if (!isFree(pxG, pyG, 1.6, 1.3)) return;
    const pp = api.tileToWorld(pxG, pyG), pg = new THREE.Group(); pg.position.set(pp.x, 0, pp.z); pg.rotation.y = rotP;
    rig.addG(pg, new THREE.BoxGeometry(1.18, 0.14, 0.96), mIron, 0, 0.07, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(pg, new THREE.BoxGeometry(1.06, 0.68, 0.84), mCrate, 0, 0.48, 0, 0, 0.10, 0, 1, 1, 1, 0.016);
    rig.addG(pg, new THREE.CylinderGeometry(0.08, 0.11, 2.35, 6), mIron, 0.72, 1.18, -0.18, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(pg, new THREE.OctahedronGeometry(0.22, 0), pi === 0 ? glCyan : glWarm, 0.72, 2.48, -0.18, 0, 0, 0, 0.85, 1.35, 0.85, 0.012);
    grp.add(pg);
  });
  [[21.0, 12.6, 0.16], [47.0, 12.6, -0.16]].forEach(([cxG, cyG, rotC], ci) => {
    if (!isFree(cxG, cyG, 1.4, 1.2)) return;
    const cp = api.tileToWorld(cxG, cyG), cg = new THREE.Group(); cg.position.set(cp.x, 0, cp.z); cg.rotation.y = rotC;
    rig.addG(cg, new THREE.BoxGeometry(0.94, 0.62, 0.76), mCrate, 0, 0.31, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(cg, new THREE.CylinderGeometry(0.28, 0.32, 0.68, 8), mWood, 0.72, 0.34, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(cg, new THREE.OctahedronGeometry(0.18, 0), ci === 0 ? glCyan : glViolet, 0, 0.78, 0, 0, 0.25, 0, 0.9, 1.3, 0.9, 0.012);
    grp.add(cg);
  });
  [[24.5, 16.5, 0.20], [43.5, 29.5, -0.20]].forEach(([fgX, fgY, rotF], fi) => {
    if (!isFree(fgX, fgY, 1.5, 1.2)) return;
    const fp = api.tileToWorld(fgX, fgY), fg = new THREE.Group(); fg.position.set(fp.x, 0, fp.z); fg.rotation.y = rotF;
    rig.addG(fg, new THREE.BoxGeometry(1.12, 0.14, 0.92), mSpruce, 0, 0.07, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(fg, new THREE.BoxGeometry(0.86, 0.52, 0.70), mCrate, -0.18, 0.40, 0, 0, 0.12, 0, 1, 1, 1, 0.016);
    rig.addG(fg, new THREE.CylinderGeometry(0.26, 0.32, 0.48, 8), mIron, 0.42, 0.38, 0.08, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(fg, new THREE.OctahedronGeometry(0.16, 0), fi === 0 ? glCyan : glWarm, 0.42, 0.70, 0.08, 0, 0.2, 0, 0.85, 1.25, 0.85, 0.010);
    grp.add(fg);
  });
  const rawFh = [[27.6, 9.8, 5.0, 3.6, 1, 0], [40.2, 10.2, 4.8, 3.6, 0, 0], [18.5, 13.8, 5.0, 3.6, 2, 0.08], [49.8, 13.8, 5.0, 3.6, 0, -0.08], [52.5, 22.8, 4.8, 3.6, 1, -Math.PI * 0.5], [18.2, 32.8, 5.2, 3.6, 0, 0], [29.2, 35.8, 5.2, 3.6, 2, 0], [49.5, 34.8, 5.0, 3.6, 1, 0], [59.8, 15.5, 5.0, 3.6, 2, 0], [59.8, 29.5, 5.0, 3.6, 0, 0]];
  const fhH = rawFh.filter((h, i) => i < 2 || isFree(h[0], h[1], h[2], h[3])); fhH.forEach(([hx, hy, wT, dT, kind, rotY], idx) => {
    const wp = api.tileToWorld(hx, hy), hg = new THREE.Group(); hg.position.set(wp.x, 0, wp.z); hg.rotation.y = rotY || 0; const W = wT * TILE_W, D = dT * TILE_Z;
    rig.addG(hg, new THREE.BoxGeometry(W + 0.36, 0.26, D + 0.36), mObsid, 0, 0.13, 0, 0, 0, 0, 1, 1, 1, 0.018); if (kind === 0) {
    rig.addG(hg, new THREE.CylinderGeometry(W * 0.46, W * 0.52, 3.25, 10), mFrostStone, 0, 1.75, 0, 0, 0, 0, 1, 1, D / W, 0.022);
    rig.addG(hg, new THREE.SphereGeometry(W * 0.48, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), rfIndigo, 0, 3.32, 0, 0, 0, 0, 1, 0.95, D / W, 0.022);
    rig.addG(hg, new THREE.TorusGeometry(0.68, 0.05, 6, 14), mBrass, 0, 5.25, 0, 0.4, 0.3, 0, 1, 1, 1, 0.012); rig.addG(hg, new THREE.OctahedronGeometry(0.28, 0), glCyan, 0, 5.25, 0, 0, 0, 0, 0.85, 1.4, 0.85, 0.012);
    } else if (kind === 1) { const hs = W * 0.5 + 0.58, rH = 2.25, sl = Math.hypot(hs, rH) * 0.985, ang = Math.atan2(rH, hs); rig.addG(hg, mod.boxUV(W, 2.35, D), mTimber, 0, 1.42, 0, 0, 0, 0, 1, 1, 1, 0.022);
    rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.88), rfNord, -hs * 0.5, 2.70 + rH * 0.5, 0, 0, 0, ang, 1, 1, 1, 0.022);
    rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.88), rfNord, hs * 0.5, 2.70 + rH * 0.5, 0, 0, 0, -ang, 1, 1, 1, 0.022); rig.addG(hg, new THREE.BoxGeometry(0.42, 0.28, D + 1.05), mSnow, 0, 2.76 + rH, 0, 0, 0, 0, 1, 1, 1, 0.012);
    [-1, 1].forEach((s) => rig.addG(hg, new THREE.ConeGeometry(0.22, 0.8, 4), mBrass, 0, 2.95 + rH, s * (D * 0.5 + 0.48), s * 0.45, 0, 0, 1, 1, 1, 0.012)); } else {
    const rRad = (W * 0.5 + 0.58) * Math.SQRT2; rig.addG(hg, mod.boxUV(W, 2.85, D), mGlacier, 0, 1.65, 0, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(hg, new THREE.ConeGeometry(rRad, 2.05, 4), rfIndigo, 0, 4.06, 0, 0, Math.PI * 0.25, 0, 1, 1, (D + 1.16) / (W + 1.16), 0.022);
    [-W * 0.52, W * 0.52].forEach((bx) => rig.addG(hg, new THREE.OctahedronGeometry(0.38, 0), mIce, bx, 1.35, 0, 0, 0, 0, 0.7, 3.2, 0.8, 0.014)); }
    [-W * 0.26, W * 0.26].forEach((wx) => rig.addG(hg, new THREE.BoxGeometry(0.78, 0.82, 0.16), idx % 2 ? glWarm : glCyan, wx, 1.48, D * 0.5 + 0.06, 0, 0, 0, 1, 1, 1, 0.012)); grp.add(hg); });
  [[10.5, 5.5], [22.5, 5.2], [45.5, 5.2], [58.0, 5.8], [9.5, 39.5], [22.0, 41.2], [43.5, 41.2], [58.5, 40.5]].forEach(([tx, ty], i) => { if (!isFree(tx, ty, 1.2, 1.2)) return;
    const tp = api.tileToWorld(tx, ty), sc = 1.02 + (i % 3) * 0.16, tg = new THREE.Group(); tg.position.set(tp.x, 0, tp.z);
    rig.addG(tg, new THREE.CylinderGeometry(0.26 * sc, 0.44 * sc, 1.6 * sc, 7), mSpruce, 0, 0.8 * sc, 0, 0, 0, 0, 1, 1, 1, 0.016); [[1.85, 2.2, 2.0], [1.42, 1.9, 3.2], [0.95, 1.55, 4.2]].forEach(([r, h, y]) => {
    rig.addG(tg, new THREE.ConeGeometry(r * sc, h * sc, 7), mPine, 0, y * sc, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(tg, new THREE.ConeGeometry(r * 0.86 * sc, h * 0.42 * sc, 7), mPineSnow, 0, (y + h * 0.28) * sc, 0, 0, 0, 0, 1, 1, 1, 0.012); }); grp.add(tg); }); if (fhMap && !fhMap._fhTownColV3) { fhMap._fhTownColV3 = true;
    fhH.forEach(([hx, hy, wT, dT]) => { for (let y = Math.floor(hy - dT * 0.5); y <= Math.ceil(hy + dT * 0.5) - 1; y++) for (let x = Math.floor(hx - wT * 0.5); x <= Math.ceil(hx + wT * 0.5) - 1; x++) fhMap.collision[x + ',' + y] = 1; });
    [[28.0, 14.1, 0.7, 0.6], [28.0, 18.8, 0.7, 0.6], [40.0, 35.0, 1.1, 1.1], [26.2, 26.2, 0.9, 0.9], [41.8, 19.8, 0.9, 0.9], [24.6, 19.4, 0.9, 0.7], [42.2, 26.0, 0.9, 0.7]].forEach(([px, py, rx, ry]) => {
    for (let y = Math.floor(py - ry); y <= Math.floor(py + ry); y++) for (let x = Math.floor(px - rx); x <= Math.floor(px + rx); x++) fhMap.collision[x + ',' + y] = 1;
    }); if (window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps) delete window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps.frosthold; } batchStaticGroup25D(grp); return true; }

function buildHarborTowns25D(mapId, mod, api, rig, mkM, geo) { window._rsCustomReachLandmarks = Object.assign(window._rsCustomReachLandmarks || {}, { whitecrag: 1, seerwood: 1, frosthold: 1, mariners_port: 1, riftway: 1 });
  if (mapId !== 'mariners_port' && mapId !== 'riftway') return false; if (mod.wallInst) { mod.wallInst.count = 0; mod.wallInst.instanceMatrix.needsUpdate = true; }
  if (mod.wallCapInst) { mod.wallCapInst.count = 0; mod.wallCapInst.instanceMatrix.needsUpdate = true; } if (mod.pillarInst) { mod.pillarInst.count = 0; mod.pillarInst.instanceMatrix.needsUpdate = true; }
  const TILE_W = mod.TILE_W || 2.0, TILE_Z = mod.TILE_Z || 3.5901, grp = mod.setDressGroup, isRift = mapId === 'riftway'; const mkA = (k, o) => (typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex(k, o) : api.stoneTexList[0]);
  const mSeaStone = mkM(isRift ? 0x483f56 : 0x8a8c88, { map: api.stoneTexList[1], crease: 0.62 }); const mBasalt = mkM(0x221e2e, { map: api.stoneTexList[2], crease: 0.66 }); const mIvory = mkM(0xa89f92, { map: api.stoneTexList[0], crease: 0.54 });
  const mLighthouseRed = mkM(0x882426, { crease: 0.56 }); const mTimberPort = mkM(0xbab4aa, { map: mkA('plaster_timber', { plaster: isRift ? '#9e8976' : '#a8b0b4', beam: isRift ? '#2b1a14' : '#263846' }), crease: 0.58 });
  const mClinkerTeal = mkM(0x286470, { map: mod.dockTex, crease: 0.54 }); const mHullDark = mkM(0x462b1c, { map: mod.dockTex, crease: 0.56 }); const mHullTar = mkM(0x2b1e1b, { map: mod.dockTex, crease: 0.58 });
  const mDeck = mkM(0x8c603a, { map: mod.dockTex, crease: 0.50 }); const mCrate = mkM(0xa67a4e, { map: mod.dockTex, crease: 0.50 }); const mIron = mkM(0x242330, { crease: 0.56 }), mBrass = mkM(0xdca83e, { crease: 0.46 });
  const mSailCream = mkM(0xf6efe0, { crease: 0.36 }), mSailBlack = mkM(0x262032, { crease: 0.48 }), mSailCrim = mkM(0x9a2034, { crease: 0.44 }); const mBanner = mkM(isRift ? 0x6c2484 : 0x1b6e7c, { crease: 0.42 });
  const hrbShingTex = mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' });
  const rfPort = mkM(0x44687e, { map: hrbShingTex, crease: 0.54 }); const rfTerra = mkM(0x9c4c38, { map: hrbShingTex, crease: 0.54 });
  const rfRift = mkM(0x5e347a, { map: hrbShingTex, crease: 0.54 }); const awnPort = mkM(0xffffff, { map: mkA('awning', { colA: isRift ? '#8e1e3c' : '#1b747c', colB: '#f6eedc' }), crease: 0.40 });
  const awnGold = mkM(0xffffff, { map: mkA('awning', { colA: isRift ? '#52246e' : '#c88428', colB: '#f6eedc' }), crease: 0.40 }); const glWarm = mkM(0xffe078, { rough: 0.96, metal: 0.0, crease: 0.32 }), glTeal = mkM(0x5eead4, { rough: 0.96, metal: 0.0, crease: 0.34 });
  const glViolet = mkM(0xc084fc, { rough: 0.96, metal: 0.0, crease: 0.34 }), glRuby = mkM(0xfb7185, { rough: 0.96, metal: 0.0, crease: 0.34 }); const rLayout = window.FIVE_REACHES_LAYOUTS?.[mapId] || {}, portals = rLayout.portals || [], actNodes = rLayout.activeNodes || [];
  const mObj = window.RS_THREE_LAYER_MAP_ENGINE?.maps?.[mapId], l1 = mObj?.layer1 || {}; const isFree = (hx, hy, wT, dT) => { const hw = wT * 0.5 + 1.15, hd = dT * 0.5 + 1.35; if (Math.hypot(hx - 34.0, hy - 22.8) < Math.max(hw, hd) + 4.8) return false;
  if (Math.abs(hx - 34.0) < hw + 3.4 && hy < 24.5) return false; if (portals.some((p) => Math.abs(hx - p.gx) < hw + (p.wTiles || 5) * 0.55 + 1.1 && Math.abs(hy - p.gy) < hd + (p.dTiles || 4) * 0.55 + 1.7)) return false;
  if (actNodes.some((n) => Math.abs(hx - n.gx) < hw + 1.8 && Math.abs(hy - n.gy) < hd + 1.8)) return false; if ((rLayout.rooftops?.obstacles || []).some((o) => Math.abs(hx - o.gx) < hw + 1.4 && Math.abs(hy - o.gy) < hd + 1.4)) return false;
  for (let ty = Math.floor(hy - dT * 0.5); ty <= Math.ceil(hy + dT * 0.5); ty++) { for (let tx = Math.floor(hx - wT * 0.5); tx <= Math.ceil(hx + wT * 0.5); tx++) { if (l1[tx + ',' + ty]) return false; } } return true; }; const seaWallY1 = isRift ? 29.0 : 30.0;
  const addWall = (x0, y0, x1, y1) => { const w = Math.max(1.2, Math.abs(x1 - x0) * TILE_W), d = Math.max(1.2, Math.abs(y1 - y0) * TILE_Z); const wx = (x0 + x1) * 0.5 * TILE_W, wz = (y0 + y1) * 0.5 * TILE_Z;
  rig.addG(grp, mod.boxUV(w, 3.45, d), isRift ? mBasalt : mSeaStone, wx, 1.72, wz, 0, 0, 0, 1, 1, 1, 0.024); rig.addG(grp, new THREE.BoxGeometry(w + 0.22, 0.28, d + 0.22), mIron, wx, 3.56, wz, 0, 0, 0, 1, 1, 1, 0.018); };
  addWall(0.5, 0.8, 30.2, 1.8); addWall(37.8, 0.8, 67.5, 1.8); addWall(0.5, 1.8, 1.4, seaWallY1); addWall(66.6, 1.8, 67.5, seaWallY1); [[1.5, 1.6], [66.5, 1.6], [1.5, seaWallY1], [66.5, seaWallY1], [30.2, 3.8], [37.8, 3.8]].forEach(([tx, ty]) => {
  const wp = api.tileToWorld(tx, ty), tg = new THREE.Group(); tg.position.set(wp.x, 0, wp.z); rig.addG(tg, new THREE.CylinderGeometry(1.28, 1.48, 5.0, 8), isRift ? mBasalt : mSeaStone, 0, 2.5, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W, 0.024);
  rig.addG(tg, new THREE.CylinderGeometry(1.55, 1.40, 0.42, 8), mIron, 0, 5.15, 0, 0, 0, 0, 1, 1, TILE_Z / TILE_W, 0.018); if (isRift) rig.addG(tg, new THREE.ConeGeometry(1.62, 1.95, 4), rfRift, 0, 6.22, 0, 0, Math.PI * 0.25, 0, 1, 1, TILE_Z / TILE_W, 0.020);
  rig.addG(tg, new THREE.OctahedronGeometry(0.42, 0), isRift ? glViolet : glTeal, 0, isRift ? 7.45 : 5.85, 0, 0, 0, 0, 0.9, 1.35, 0.9, 0.014); grp.add(tg); }); const ngp = api.tileToWorld(34.0, 3.8);
  rig.addG(grp, new THREE.BoxGeometry(8.2 * TILE_W, 1.32, 1.6 * TILE_Z), isRift ? mBasalt : mSeaStone, ngp.x, 4.25, ngp.z, 0, 0, 0, 1, 1, 1, 0.024);
  for (let b = -2; b <= 2; b++) rig.addG(grp, new THREE.CylinderGeometry(0.08, 0.08, 1.25, 6), mIron, ngp.x + b * 1.25, 3.08, ngp.z, 0, 0, 0, 1, 1, 1, 0.010);
  [-2.3, 2.3].forEach((bx) => rig.addG(grp, new THREE.BoxGeometry(0.92, 1.88, 0.16), mBanner, ngp.x + bx, 3.12, ngp.z + 2.65, 0, 0, 0, 1, 1, 1, 0.012)); const apW = api.tileToWorld(31.2, 11.5), apE = api.tileToWorld(36.8, 11.5);
  [apW, apE].forEach((p) => rig.addG(grp, new THREE.CylinderGeometry(0.44, 0.56, 4.05, 8), isRift ? mHullTar : mSeaStone, p.x, 2.02, p.z, 0, 0, 0, 1, 1, 1, 0.018));
  rig.addG(grp, new THREE.BoxGeometry(Math.abs(apE.x - apW.x) + 1.4, 0.44, 1.15), isRift ? mHullTar : mBrass, (apW.x + apE.x) * 0.5, 4.18, apW.z, 0, 0, 0, 1, 1, 1, 0.018);
  rig.addG(grp, new THREE.OctahedronGeometry(0.34, 0), isRift ? glViolet : glTeal, (apW.x + apE.x) * 0.5, 4.72, apW.z, 0, 0, 0, 0.9, 1.35, 0.9, 0.012); const addMarinerHouse = (hx, hy, wT, dT, kind, rotY, idx) => {
  const wp = api.tileToWorld(hx, hy), hg = new THREE.Group(); hg.position.set(wp.x, 0, wp.z); hg.rotation.y = rotY || 0; const W = wT * TILE_W, D = dT * TILE_Z;
  rig.addG(hg, mod.boxUV(W + 0.36, 0.26, D + 0.36), mSeaStone, 0, 0.13, 0, 0, 0, 0, 1, 1, 1, 0.018); if (kind === 0) { const hs = W * 0.5 + 0.56, rH = 2.15, sl = Math.hypot(hs, rH) * 0.985, ang = Math.atan2(rH, hs);
  rig.addG(hg, mod.boxUV(W, 1.85, D), mIvory, 0, 1.18, 0, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(hg, mod.boxUV(W + 0.36, 1.72, D + 0.32), mTimberPort, 0, 2.96, 0, 0, 0, 0, 1, 1, 1, 0.022);
  rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.88), rfPort, -hs * 0.5, 3.92 + rH * 0.5, 0, 0, 0, ang, 1, 1, 1, 0.022); rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.88), rfPort, hs * 0.5, 3.92 + rH * 0.5, 0, 0, 0, -ang, 1, 1, 1, 0.022);
  rig.addG(hg, new THREE.BoxGeometry(0.36, 0.28, D + 0.98), mHullDark, 0, 3.96 + rH, 0, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(hg, new THREE.CylinderGeometry(0.46, 0.46, 0.18, 10), mBrass, 0, 4.35, D * 0.5 + 0.22, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.014); rig.addG(hg, new THREE.BoxGeometry(0.20, 0.22, 1.65), mHullDark, 0, 5.55, D * 0.5 + 0.65, 0, 0, 0, 1, 1, 1, 0.014);
  rig.addG(hg, new THREE.BoxGeometry(0.68, 0.62, 0.68), mCrate, 0, 3.65, D * 0.5 + 1.25, 0, 0.2, 0, 1, 1, 1, 0.012); } else if (kind === 1) { const hs = W * 0.5 + 0.52, rH = 1.65, sl = Math.hypot(hs, rH) * 0.985, ang = Math.atan2(rH, hs);
  rig.addG(hg, mod.boxUV(W, 2.85, D), mIvory, 0, 1.68, 0, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.76), rfTerra, -hs * 0.5, 3.20 + rH * 0.5, 0, 0, 0, ang, 1, 1, 1, 0.022);
  rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.76), rfTerra, hs * 0.5, 3.20 + rH * 0.5, 0, 0, 0, -ang, 1, 1, 1, 0.022); rig.addG(hg, new THREE.BoxGeometry(0.36, 0.28, D + 0.88), mHullDark, 0, 3.24 + rH, 0, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(hg, new THREE.CylinderGeometry(0.82, 0.92, 1.15, 8), mTimberPort, 0, 4.75, 0, 0, 0, 0, 1, 1, 1, 0.018);
  rig.addG(hg, new THREE.SphereGeometry(0.88, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), mBrass, 0, 5.28, 0, 0, 0, 0, 1, 0.9, 1, 0.016);
  rig.addG(hg, new THREE.TorusGeometry(0.36, 0.09, 6, 12), mLighthouseRed, W * 0.34, 1.55, D * 0.5 + 0.10, 0, 0, 0, 1, 1, 1, 0.010); } else { const hs = W * 0.5 + 0.58, rH = 2.05, sl = Math.hypot(hs, rH) * 0.985, ang = Math.atan2(rH, hs);
  rig.addG(hg, mod.boxUV(W, 2.45, D), mClinkerTeal, 0, 1.48, 0, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.86), rfPort, -hs * 0.5, 2.80 + rH * 0.5, 0, 0, 0, ang, 1, 1, 1, 0.022);
  rig.addG(hg, mod.boxUV(sl, 0.22, D + 0.86), rfPort, hs * 0.5, 2.80 + rH * 0.5, 0, 0, 0, -ang, 1, 1, 1, 0.022); rig.addG(hg, new THREE.BoxGeometry(0.36, 0.28, D + 0.98), mHullDark, 0, 2.84 + rH, 0, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(hg, new THREE.BoxGeometry(0.62, 1.45, 0.62), mLighthouseRed, W * 0.30, 4.15, -D * 0.20, 0, 0, 0, 1, 1, 1, 0.014);
  [-1, 1].forEach((s) => rig.addG(hg, new THREE.BoxGeometry(1.55, 0.10, 0.12), mDeck, 0, 3.65, D * 0.5 + 0.22, 0, 0, s * 0.58, 1, 1, 1, 0.010)); }
  rig.addG(hg, new THREE.BoxGeometry(2.25, 0.18, 1.12), idx % 2 ? awnGold : awnPort, 0, 2.08, D * 0.5 + 0.48, 0.20, 0, 0, 1, 1, 1, 0.014);
  [-W * 0.28, W * 0.28].forEach((wx) => rig.addG(hg, new THREE.BoxGeometry(0.82, 0.80, 0.14), glWarm, wx, 1.38, D * 0.5 + 0.06, 0, 0, 0, 1, 1, 1, 0.012)); grp.add(hg); }; const addRiftHouse = (hx, hy, wT, dT, kind, rotY, idx) => {
  const wp = api.tileToWorld(hx, hy), hg = new THREE.Group(); hg.position.set(wp.x, 0, wp.z); hg.rotation.y = rotY || 0; const W = wT * TILE_W, D = dT * TILE_Z; if (kind === 0) {
  [[-W * 0.42, -D * 0.40], [W * 0.42, -D * 0.40], [-W * 0.42, D * 0.40], [W * 0.42, D * 0.40]].forEach(([px, pz]) => { rig.addG(hg, new THREE.CylinderGeometry(0.18, 0.22, 0.78, 6), mHullTar, px, 0.39, pz, 0, 0, 0, 1, 1, 1, 0.014); });
  rig.addG(hg, mod.boxUV(W + 0.48, 0.20, D + 0.48), mDeck, 0, 0.78, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(hg, mod.boxUV(W, 2.15, D), mTimberPort, 0, 1.95, 0, 0, 0, 0, 1, 1, 1, 0.022);
  rig.addG(hg, new THREE.CylinderGeometry(W * 0.54, W * 0.58, D + 1.15, 7, 1, false, 0, Math.PI), mHullDark, 0, 3.02, 0, Math.PI * 0.5, 0, Math.PI * 0.5, 1, 1, 0.76, 0.024);
  rig.addG(hg, new THREE.BoxGeometry(0.28, 0.34, D + 1.45), mBrass, 0, 4.42, 0, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(hg, new THREE.OctahedronGeometry(0.26, 0), glViolet, 0, 3.85, D * 0.5 + 0.72, 0, 0, 0, 0.9, 1.35, 0.9, 0.012); } else if (kind === 1) {
  rig.addG(hg, new THREE.BoxGeometry(W + 0.32, 0.28, D + 0.32), mBasalt, 0, 0.14, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(hg, new THREE.BoxGeometry(W * 0.92, 2.25, D * 0.92), mBasalt, 0, 1.40, 0, 0, 0, 0, 1, 1, 1, 0.022);
  rig.addG(hg, new THREE.BoxGeometry(W + 0.72, 0.18, D + 0.72), mDeck, 0, 2.58, 0, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(hg, new THREE.CylinderGeometry(W * 0.42, W * 0.48, 1.95, 8), mHullTar, 0, 3.62, 0, 0, 0.08, 0.03, 1, 1, D / W, 0.022);
  rig.addG(hg, new THREE.ConeGeometry(W * 0.62, 1.95, 8), mSailCrim, 0, 5.45, 0, 0, 0, 0, 1, 1, D / W, 0.022); rig.addG(hg, new THREE.BoxGeometry(0.36, 0.48, 0.36), glViolet, W * 0.52, 2.15, D * 0.48, 0, 0, 0, 1, 1, 1, 0.012); } else {
  rig.addG(hg, mod.boxUV(W + 0.36, 0.28, D + 0.36), mBasalt, 0, 0.14, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(hg, mod.boxUV(W, 2.65, D), mSeaStone, 0, 1.60, 0, 0, 0, 0, 1, 1, 1, 0.024);
  const rRad = (W * 0.5 + 0.58) * Math.SQRT2; rig.addG(hg, new THREE.ConeGeometry(rRad, 1.95, 4), rfRift, 0, 3.88, 0, 0, Math.PI * 0.25, 0, 1, 1, (D + 1.16) / (W + 1.16), 0.022);
  [-W * 0.32, W * 0.32].forEach((vx) => rig.addG(hg, new THREE.CylinderGeometry(0.16, 0.22, 1.15, 6), mIron, vx, 4.35, 0, 0, 0, 0, 1, 1, 1, 0.012)); rig.addG(hg, new THREE.OctahedronGeometry(0.28, 0), glRuby, 0, 5.05, 0, 0, 0, 0, 0.9, 1.35, 0.9, 0.012); }
  [-W * 0.26, W * 0.26].forEach((wx) => rig.addG(hg, new THREE.BoxGeometry(0.76, 0.76, 0.14), idx % 2 ? glViolet : glWarm, wx, 1.65, D * 0.5 + 0.06, 0, 0, 0, 1, 1, 1, 0.012)); grp.add(hg); }; const rawHouses = isRift
  ? [[25.2, 9.8, 5.0, 3.6, 0, 0], [42.0, 10.2, 4.8, 3.6, 1, 0], [15.8, 11.8, 4.8, 3.6, 2, 0.10], [52.2, 11.8, 4.8, 3.6, 0, -0.10], [8.2, 10.2, 5.0, 3.6, 1, 0], [59.8, 10.2, 5.0, 3.6, 2, 0], [16.5, 20.5, 4.8, 3.6, 1, 0.06], [51.5, 20.5, 4.8, 3.6, 2, -0.06], [25.0, 22.4, 4.6, 3.4, 0, 0], [43.0, 22.4, 4.6, 3.4, 1, 0], [10.8, 25.5, 4.8, 3.6, 2, 0], [57.2, 25.5, 4.8, 3.6, 0, 0]]
  : [[25.2, 9.8, 5.0, 3.6, 0, 0], [41.8, 10.2, 4.8, 3.6, 1, 0], [15.5, 11.8, 5.0, 3.6, 2, 0.06], [52.5, 11.8, 5.0, 3.6, 0, -0.06], [8.2, 10.2, 5.0, 3.6, 2, 0], [59.8, 10.2, 5.0, 3.6, 0, 0], [16.8, 20.2, 4.8, 3.6, 1, 0], [51.2, 20.2, 4.8, 3.6, 2, 0], [25.0, 22.5, 4.6, 3.4, 0, 0], [43.0, 22.5, 4.6, 3.4, 1, 0], [10.5, 26.2, 4.8, 3.6, 2, 0], [57.5, 26.2, 4.8, 3.6, 1, 0]];
  const hList = rawHouses.filter((h) => isFree(h[0], h[1], h[2], h[3])); hList.forEach((h, i) => (isRift ? addRiftHouse : addMarinerHouse)(h[0], h[1], h[2], h[3], h[4], h[5], i)); const placedStalls = []; const addStall = (sx, sy, yBase, rotY = 0) => {
  if (yBase === 0 && !isFree(sx, sy, 2.0, 1.4)) return; placedStalls.push([sx, sy, 0.85, 0.55]); const sp = api.tileToWorld(sx, sy), sg = new THREE.Group(); sg.position.set(sp.x, yBase, sp.z); sg.rotation.y = rotY;
  rig.addG(sg, new THREE.BoxGeometry(3.0, 0.94, 1.15), mDeck, 0, 0.47, 0, 0, 0, 0, 1, 1, 1, 0.016);
  [[-1.35, -0.75], [1.35, -0.75], [-1.35, 0.75], [1.35, 0.75]].forEach(([px, pz]) => rig.addG(sg, new THREE.CylinderGeometry(0.08, 0.10, 2.35, 6), mHullDark, px, 1.18, pz, 0, 0, 0, 1, 1, 1, 0.012));
  rig.addG(sg, new THREE.BoxGeometry(3.35, 0.22, 2.25), sx % 2 > 1 ? awnGold : awnPort, 0, 2.35, 0, 0.14, 0, 0, 1, 1, 1, 0.016);
  [-0.75, 0, 0.75].forEach((gx, gi) => rig.addG(sg, new THREE.BoxGeometry(0.55, 0.28, 0.52), gi === 1 ? mBrass : (isRift ? glViolet : glTeal), gx, 1.10, 0, 0, 0, 0, 1, 1, 1, 0.010)); grp.add(sg); }; const addShip = (gx, gy, rotY, sc, pirate, idx) => {
  const wp = api.tileToWorld(gx, gy), sg = new THREE.Group(); sg.position.set(wp.x, -0.04, wp.z); sg.rotation.y = rotY;
  const mHull = pirate ? mHullTar : (idx === 1 ? mClinkerTeal : mHullDark), mSail = pirate ? (idx === 1 ? mSailBlack : mSailCrim) : mSailCream; rig.addG(sg, new THREE.BoxGeometry(8.6 * sc, 1.45 * sc, 3.2 * sc), mHull, 0, 0.65 * sc, 0, 0, 0, 0, 1, 1, 1, 0.024);
  rig.addG(sg, new THREE.BoxGeometry(8.2 * sc, 0.16 * sc, 2.95 * sc), mDeck, 0, 1.42 * sc, 0, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(sg, new THREE.ConeGeometry(1.65 * sc, 2.8 * sc, 4), mHull, 5.2 * sc, 0.78 * sc, 0, 0, 0, -Math.PI * 0.5, 1, 1, 0.92, 0.022);
  rig.addG(sg, new THREE.BoxGeometry(2.6 * sc, 1.35 * sc, 2.85 * sc), pirate ? mHull : mIvory, -3.1 * sc, 2.05 * sc, 0, 0, 0, 0, 1, 1, 1, 0.020);
  rig.addG(sg, new THREE.BoxGeometry(2.85 * sc, 0.18 * sc, 3.05 * sc), mDeck, -3.1 * sc, 2.78 * sc, 0, 0, 0, 0, 1, 1, 1, 0.014);
  rig.addG(sg, new THREE.CylinderGeometry(0.08 * sc, 0.14 * sc, 3.2 * sc, 6), mDeck, 6.4 * sc, 1.65 * sc, 0, 0, 0, -1.25, 1, 1, 1, 0.012);
  rig.addG(sg, new THREE.CylinderGeometry(0.16 * sc, 0.24 * sc, 6.8 * sc, 7), mDeck, 0.4 * sc, 4.6 * sc, 0, 0, 0, 0, 1, 1, 1, 0.018);
  rig.addG(sg, new THREE.BoxGeometry(0.24 * sc, 1.85 * sc, 4.6 * sc), mSail, 0.55 * sc, 4.85 * sc, 0, 0, 0, 0.06, 1, 1, 1, 0.018);
  rig.addG(sg, new THREE.CylinderGeometry(0.55 * sc, 0.42 * sc, 0.52 * sc, 8), mHullDark, 0.4 * sc, 6.95 * sc, 0, 0, 0, 0, 1, 1, 1, 0.014);
  rig.addG(sg, new THREE.BoxGeometry(1.15 * sc, 0.62 * sc, 0.10), pirate ? mSailCrim : mBanner, 0.95 * sc, 7.85 * sc, 0, 0, 0, 0, 1, 1, 1, 0.010);
  rig.addG(sg, new THREE.OctahedronGeometry(0.26 * sc, 0), pirate ? glViolet : glWarm, -4.5 * sc, 2.65 * sc, 0, 0, 0, 0, 0.9, 1.35, 0.9, 0.012); if (pirate) {
  rig.addG(sg, new THREE.CylinderGeometry(0.12 * sc, 0.18 * sc, 5.0 * sc, 7), mDeck, 3.1 * sc, 3.6 * sc, 0, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(sg, new THREE.BoxGeometry(0.20 * sc, 1.35 * sc, 3.4 * sc), mSail, 3.22 * sc, 3.95 * sc, 0, 0, 0, 0.06, 1, 1, 1, 0.016);
  [-1.4, 0.4, 2.2].forEach((cx) => rig.addG(sg, new THREE.CylinderGeometry(0.14 * sc, 0.18 * sc, 0.95 * sc, 7), mIron, cx * sc, 1.62 * sc, -1.65 * sc, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.010));
  rig.addG(sg, new THREE.BoxGeometry(1.55, 0.16, 4.85), mDeck, 0, 0.80, -3.85, -0.26, 0, 0, 1, 1, 1, 0.016); [-0.72, 0.72].forEach((rx) => rig.addG(sg, new THREE.BoxGeometry(0.08, 0.42, 4.75), mBrass, rx, 1.12, -3.85, -0.26, 0, 0, 1, 1, 1, 0.010)); } else {
  rig.addG(sg, new THREE.CylinderGeometry(0.10 * sc, 0.14 * sc, 4.2 * sc, 6), mIron, -1.6 * sc, 3.1 * sc, 0, 0, 0, 0.45, 1, 1, 1, 0.014); } grp.add(sg); }; const mpP = api.tileToWorld(34.0, 22.8), mpG = new THREE.Group(); mpG.position.set(mpP.x, 0, mpP.z);
  if (!isRift) { rig.addG(mpG, new THREE.CylinderGeometry(3.25, 3.55, 0.30, 12), mSeaStone, 0, 0.15, 0, 0, 0, 0, 1, 1, 1.12, 0.022); rig.addG(mpG, new THREE.CylinderGeometry(2.35, 2.55, 0.36, 12), glTeal, 0, 0.24, 0, 0, 0, 0, 1, 1, 1.12, 0.014);
  for (let k = 0; k < 4; k++) rig.addG(mpG, new THREE.BoxGeometry(5.6, 0.10, 0.24), mBrass, 0, 0.36, 0, 0, (k / 4) * Math.PI, 0, 1, 1, 1, 0.012); rig.addG(mpG, new THREE.CylinderGeometry(0.42, 0.62, 3.15, 8), mIvory, 0, 1.85, 0, 0, 0, 0, 1, 1, 1, 0.020);
  rig.addG(mpG, new THREE.TorusGeometry(1.15, 0.16, 8, 14, Math.PI), mBrass, 0, 1.55, 0, 0, 0, Math.PI, 1, 1, 1, 0.018); rig.addG(mpG, new THREE.OctahedronGeometry(0.44, 0), glTeal, 0, 3.95, 0, 0, 0, 0, 0.9, 1.45, 0.9, 0.014); rig.addG(mpG, new THREE.ConeGeometry(0.32, 0.26, 6), mIron, 0, 4.72, 0, 0, 0, 0, 1, 1, 1, 0.014); } else {
  rig.addG(mpG, new THREE.CylinderGeometry(3.05, 3.45, 0.34, 8), mBasalt, 0, 0.17, 0, 0, Math.PI * 0.125, 0, 1, 1, 1.12, 0.022); rig.addG(mpG, new THREE.CylinderGeometry(1.05, 1.28, 1.45, 8), mHullTar, 0, 0.95, 0, 0, 0, 0, 1, 1, 1, 0.020);
  for (let k = 0; k < 4; k++) rig.addG(mpG, new THREE.BoxGeometry(3.4, 0.16, 0.18), mDeck, 0, 1.35, 0, 0, (k / 4) * Math.PI, 0, 1, 1, 1, 0.014); rig.addG(mpG, new THREE.DodecahedronGeometry(0.78, 0), mIvory, 0, 2.35, 0, 0.15, 0, 0, 1, 1.15, 0.95, 0.020);
  rig.addG(mpG, new THREE.TorusGeometry(0.96, 0.06, 6, 12), mBrass, 0, 1.62, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.012);
  [-0.28, 0.28].forEach((ex) => rig.addG(mpG, new THREE.OctahedronGeometry(0.18, 0), glViolet, ex, 2.42, 0.68, 0, 0, 0, 1, 1, 1, 0.010)); rig.addG(mpG, new THREE.OctahedronGeometry(0.42, 0), glRuby, 0, 3.55, 0, 0, 0, 0, 0.9, 1.45, 0.9, 0.014); rig.addG(mpG, new THREE.ConeGeometry(0.32, 0.26, 6), mIron, 0, 4.32, 0, 0, 0, 0, 1, 1, 1, 0.014); } grp.add(mpG);
  [[31.2, 9.5], [36.8, 9.5], [29.0, 16.5], [39.0, 16.5], [29.0, 26.8], [39.0, 26.8], [21.5, 16.5], [46.5, 16.5]].forEach(([lx, ly]) => { const lp = api.tileToWorld(lx, ly), lg = new THREE.Group(); lg.position.set(lp.x, 0, lp.z);
  rig.addG(lg, new THREE.CylinderGeometry(0.10, 0.16, 2.75, 6), mIron, 0, 1.38, 0, 0, 0, 0, 1, 1, 1, 0.014); rig.addG(lg, new THREE.BoxGeometry(0.34, 0.44, 0.34), isRift ? glViolet : glWarm, 0, 2.78, 0, 0, 0, 0, 1, 1, 1, 0.012); rig.addG(lg, new THREE.ConeGeometry(0.30, 0.24, 4), mIron, 0, 3.12, 0, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.012); grp.add(lg); });
  [[29.6, 5.8], [38.4, 5.8], [21.0, 26.8], [47.0, 26.8]].forEach(([rx, ry], ri) => {
    const rp = api.tileToWorld(rx, ry), rg = new THREE.Group(); rg.position.set(rp.x, 0, rp.z);
    if (ri < 2) {
      rig.addG(rg, new THREE.BoxGeometry(2.35, 0.22, 0.24), mHullDark, 0, 0.62, 0, 0, 0, 0, 1, 1, 1, 0.014);
      [-0.85, 0, 0.85].forEach((px) => rig.addG(rg, new THREE.CylinderGeometry(0.07, 0.11, 1.45, 6), mIron, px, 0.68, 0.14, -0.45, 0, 0, 1, 1, 1, 0.012));
    } else {
      rig.addG(rg, new THREE.BoxGeometry(0.88, 0.72, 0.78), mCrate, -0.35, 0.36, 0, 0, 0.24, 0, 1, 1, 1, 0.014);
      rig.addG(rg, new THREE.DodecahedronGeometry(0.46, 0), mBasalt, 0.48, 0.24, 0.18, 0.2, ri, 0, 1.2, 0.72, 1.0, 0.014);
    }
    grp.add(rg);
  }); if (!isRift) {
  [15.0, 34.0, 53.0].forEach((sx, si) => addShip(sx, si === 1 ? 40.2 : 39.4, si === 2 ? Math.PI - 0.12 : 0.10, 0.92, false, si));
  [[15.0, 30.7, 0], [39.5, 30.7, 0], [28.4, 18.8, 0.32], [39.6, 18.8, -0.32]].forEach(([sx, sy, rot]) => addStall(sx, sy, sy > 29 ? 0.14 : 0, rot)); const lhP = api.tileToWorld(65.2, 36.8), lhG = new THREE.Group(); lhG.position.set(lhP.x, 0, lhP.z);
  rig.addG(lhG, new THREE.DodecahedronGeometry(2.4, 0), mBasalt, 0, 0.45, 0, 0, 0, 0, 1.25, 0.55, 1.25, 0.022);
  [0, 1, 2, 3].forEach((s) => rig.addG(lhG, new THREE.CylinderGeometry(1.28 - s * 0.14, 1.42 - s * 0.14, 1.85, 10), s % 2 ? mLighthouseRed : mIvory, 0, 1.65 + s * 1.82, 0, 0, 0, 0, 1, 1, 1, 0.022));
  rig.addG(lhG, new THREE.CylinderGeometry(1.15, 1.05, 0.32, 10), mIron, 0, 8.20, 0, 0, 0, 0, 1, 1, 1, 0.018); rig.addG(lhG, new THREE.CylinderGeometry(0.78, 0.78, 1.15, 10), glWarm, 0, 8.92, 0, 0, 0, 0, 1, 1, 1, 0.014);
  rig.addG(lhG, new THREE.ConeGeometry(1.05, 1.15, 10), mIron, 0, 9.95, 0, 0, 0, 0, 1, 1, 1, 0.018); grp.add(lhG); [[22.0, 30.7], [48.0, 30.7]].forEach(([cx, cy]) => {
  const cp = api.tileToWorld(cx, cy), cg = new THREE.Group(); cg.position.set(cp.x, 0.14, cp.z); rig.addG(cg, new THREE.CylinderGeometry(0.22, 0.28, 4.2, 7), mHullDark, 0, 2.1, 0, 0, 0, 0, 1, 1, 1, 0.018);
  rig.addG(cg, new THREE.BoxGeometry(0.26, 0.26, 3.6), mDeck, 0, 3.95, 1.35, 0.22, 0, 0, 1, 1, 1, 0.016); rig.addG(cg, new THREE.BoxGeometry(0.92, 0.85, 0.85), mCrate, 0, 1.45, 2.85, 0, 0, 0, 1, 1, 1, 0.014); grp.add(cg); });
  [[9.5, 30.7], [28.5, 30.7], [56.5, 30.7]].forEach(([rx, ry]) => { const rp = api.tileToWorld(rx, ry), rg = new THREE.Group(); rg.position.set(rp.x, 0.14, rp.z);
  [-1.1, 1.1].forEach((px) => rig.addG(rg, new THREE.CylinderGeometry(0.08, 0.10, 2.15, 6), mHullDark, px, 1.05, 0, 0.18, 0, 0, 1, 1, 1, 0.012)); rig.addG(rg, new THREE.BoxGeometry(2.5, 0.12, 0.12), mDeck, 0, 1.95, 0, 0, 0, 0, 1, 1, 1, 0.012);
  [-0.65, 0, 0.65].forEach((fx) => rig.addG(rg, new THREE.ConeGeometry(0.18, 0.68, 6), glTeal, fx, 1.42, 0, Math.PI, 0, 0, 1, 1, 0.5, 0.010));
  rig.addG(rg, new THREE.BoxGeometry(0.95, 0.62, 0.72), mCrate, 1.65, 0.31, 0.15, 0, 0, 0, 1, 1, 1, 0.012); grp.add(rg); });
  [8, 18, 28, 38, 48, 58].forEach((bx, bi) => {
    if (!isFree(bx, 33.6, 1.4, 1.2)) return;
    const bp = api.tileToWorld(bx, 33.6), dg = new THREE.Group(); dg.position.set(bp.x, 0.14, bp.z); dg.rotation.y = (bi % 2 ? -1 : 1) * 0.24;
    rig.addG(dg, new THREE.CylinderGeometry(0.19, 0.25, 0.66, 7), mIron, 0, 0.33, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(dg, new THREE.TorusGeometry(0.32, 0.058, 6, 12), mBrass, 0.34, 0.14, 0.08, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.012);
    if (bi % 2 === 1) {
      rig.addG(dg, new THREE.BoxGeometry(0.68, 0.44, 0.56), mCrate, -0.58, 0.22, -0.06, 0, 0.18, 0, 1, 1, 1, 0.016);
      rig.addG(dg, new THREE.OctahedronGeometry(0.17, 0), glWarm, -0.58, 0.58, -0.06, 0, 0, 0, 0.85, 1.25, 0.85, 0.012);
    }
    grp.add(dg);
  });
  [[6.5, 5.8], [61.5, 5.8], [6.5, 25.5], [61.5, 25.5]].forEach(([hx, hy], hi) => {
    if (!isFree(hx, hy, 2.0, 1.6)) return;
    const hp = api.tileToWorld(hx, hy), hg = new THREE.Group(); hg.position.set(hp.x, 0, hp.z);
    rig.addG(hg, new THREE.BoxGeometry(1.16, 0.14, 0.98), mIron, -0.38, 0.07, 0, 0, 0.2, 0, 1, 1, 1, 0.018);
    rig.addG(hg, new THREE.BoxGeometry(1.12, 0.86, 0.94), mCrate, -0.38, 0.48, 0, 0, 0.2, 0, 1, 1, 1, 0.018);
    rig.addG(hg, new THREE.CylinderGeometry(0.38, 0.42, 0.92, 8), mDeck, 0.65, 0.46, 0.22, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(hg, new THREE.TorusGeometry(0.44, 0.10, 6, 12), mIron, 0.12, 0.18, 0.82, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.016);
    grp.add(hg);
  });
  [[30.8, 6.4, 1], [37.2, 6.4, -1]].forEach(([sx, sy, dir]) => {
    if (!isFree(sx, sy, 1.2, 1.2)) return;
    const sp = api.tileToWorld(sx, sy), sg = new THREE.Group(); sg.position.set(sp.x, 0, sp.z);
    rig.addG(sg, new THREE.CylinderGeometry(0.10, 0.14, 2.25, 6), mHullDark, 0, 1.12, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(sg, new THREE.BoxGeometry(1.45, 0.44, 0.14), mDeck, dir * 0.22, 1.82, 0, 0, dir * 0.16, 0, 1, 1, 1, 0.014);
    grp.add(sg);
  });
  [[4.8, 32.6], [34.0, 33.4], [62.2, 32.6]].forEach(([mx, my]) => {
    const mp = api.tileToWorld(mx, my), mg = new THREE.Group(); mg.position.set(mp.x, 0.14, mp.z);
    rig.addG(mg, new THREE.TorusGeometry(0.42, 0.11, 6, 12), mDeck, -0.35, 0.14, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.012);
    rig.addG(mg, new THREE.CylinderGeometry(0.32, 0.36, 0.78, 8), mHullDark, 0.48, 0.39, 0.12, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(mg, new THREE.TorusGeometry(0.34, 0.036, 5, 10), mBrass, 0.48, 0.62, 0.12, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.010);
    grp.add(mg);
  }); } else {
  [13.0, 34.0, 55.0].forEach((sx, si) => addShip(sx, 40.9, 0, 1.02, true, si)); [[21.5, 29.8, 0], [46.5, 29.8, 0], [28.2, 18.4, 0.35], [39.8, 18.4, -0.35]].forEach(([sx, sy, rot]) => addStall(sx, sy, sy > 28 ? 0.14 : 0, rot));
  [[10.4, 30.2], [31.4, 30.2], [52.4, 30.2]].forEach(([gx, gy]) => {
  const gp = api.tileToWorld(gx, gy), gg = new THREE.Group(); gg.position.set(gp.x, 0.14, gp.z); rig.addG(gg, new THREE.CylinderGeometry(0.12, 0.16, 3.2, 6), mHullTar, 0, 1.6, 0, 0, 0, 0, 1, 1, 1, 0.014);
  rig.addG(gg, new THREE.BoxGeometry(1.05, 0.14, 0.14), mHullTar, 0.45, 3.12, 0, 0, 0, 0, 1, 1, 1, 0.012); rig.addG(gg, new THREE.BoxGeometry(0.42, 0.58, 0.42), glViolet, 0.85, 2.52, 0, 0, 0, 0, 1, 1, 1, 0.014); grp.add(gg); });
  [[5.2, 37.5], [23.5, 38.5], [44.5, 38.5], [63.2, 37.5]].forEach(([rx, ry], ri) => { const rp = api.tileToWorld(rx, ry), rg = new THREE.Group(); rg.position.set(rp.x, -0.1, rp.z);
  rig.addG(rg, new THREE.DodecahedronGeometry(1.75, 0), mBasalt, 0, 1.35, 0, 0.2, ri, 0, 0.95, 1.65, 0.95, 0.024); rig.addG(rg, new THREE.OctahedronGeometry(0.45, 0), glViolet, 0.55, 2.85, -0.35, 0.2, 0, -0.2, 0.85, 1.55, 0.85, 0.014);
  if (ri === 1 || ri === 2) rig.addG(rg, new THREE.TorusGeometry(1.05, 0.10, 6, 10, Math.PI), mHullDark, -1.4, 0.55, -1.2, 0.2, 0.5, Math.PI, 1, 1, 1, 0.014); grp.add(rg); });
  [[10.6, 34.2, -1], [15.4, 35.6, 1], [31.6, 34.2, -1], [36.4, 35.6, 1], [52.6, 35.6, -1], [57.4, 34.2, 1]].forEach(([px, py, side], pi) => { const cp = api.tileToWorld(px, py), cg = new THREE.Group(); cg.position.set(cp.x, 0.16, cp.z); if (pi % 2 === 0) {
  rig.addG(cg, new THREE.BoxGeometry(0.95, 0.44, 0.72), mHullTar, 0, 0.22, 0, 0, 0, 0, 1, 1, 1, 0.014); rig.addG(cg, new THREE.CylinderGeometry(0.18, 0.24, 1.35, 8), mIron, side * 0.25, 0.56, 0, 0, 0, side * Math.PI * 0.46, 1, 1, 1, 0.016); } else {
  rig.addG(cg, new THREE.BoxGeometry(0.92, 0.78, 0.82), mCrate, 0, 0.39, 0, 0, 0.2, 0, 1, 1, 1, 0.014); rig.addG(cg, new THREE.CylinderGeometry(0.36, 0.40, 0.85, 8), mDeck, 0, 0.42, 0.92, 0, 0, 0, 1, 1, 1, 0.012); } grp.add(cg); });
  [[6.5, 5.8], [61.5, 5.8], [6.5, 20.5], [61.5, 20.5]].forEach(([rx, ry]) => {
    if (!isFree(rx, ry, 2.0, 1.6)) return;
    const rp = api.tileToWorld(rx, ry), rg = new THREE.Group(); rg.position.set(rp.x, 0, rp.z);
    [-0.45, 0.45].forEach((kx) => rig.addG(rg, new THREE.CylinderGeometry(0.38, 0.42, 0.95, 8), mHullTar, kx, 0.48, 0, 0, 0, 0, 1, 1, 1, 0.014));
    rig.addG(rg, new THREE.CylinderGeometry(0.08, 0.11, 2.45, 6), mIron, 0, 1.22, -0.58, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(rg, new THREE.BoxGeometry(0.34, 0.44, 0.34), glViolet, 0, 2.48, -0.58, 0, 0, 0, 1, 1, 1, 0.012);
    grp.add(rg);
  });
  [[30.8, 6.8, 1], [37.2, 6.8, -1]].forEach(([sx, sy, dir]) => {
    if (!isFree(sx, sy, 1.2, 1.2)) return;
    const sp = api.tileToWorld(sx, sy), sg = new THREE.Group(); sg.position.set(sp.x, 0, sp.z);
    rig.addG(sg, new THREE.CylinderGeometry(0.10, 0.14, 2.25, 6), mHullTar, 0, 1.12, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(sg, new THREE.BoxGeometry(1.45, 0.44, 0.14), mDeck, dir * 0.22, 1.82, 0, 0, dir * 0.18, 0, 1, 1, 1, 0.014);
    grp.add(sg);
  });
  [[25.5, 25.0], [42.5, 25.0], [16.5, 29.6], [51.5, 29.6]].forEach(([cx, cy], ci) => {
    if (cy < 28 && !isFree(cx, cy, 2.2, 1.6)) return;
    const cp = api.tileToWorld(cx, cy), cg = new THREE.Group(); cg.position.set(cp.x, cy > 28 ? 0.14 : 0, cp.z); cg.rotation.y = ci % 2 ? -0.22 : 0.22;
    rig.addG(cg, new THREE.BoxGeometry(1.24, 0.14, 0.98), mIron, -0.42, 0.07, 0, 0, 0.14, 0, 1, 1, 1, 0.018);
    rig.addG(cg, new THREE.BoxGeometry(1.18, 0.86, 0.92), mCrate, -0.42, 0.56, 0, 0, 0.14, 0, 1, 1, 1, 0.016);
    rig.addG(cg, new THREE.CylinderGeometry(0.36, 0.40, 0.90, 8), mHullTar, 0.62, 0.45, 0.12, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(cg, new THREE.BoxGeometry(0.68, 0.54, 0.64), mDeck, -0.24, 1.25, -0.05, 0, -0.28, 0, 1, 1, 1, 0.014);
    if (ci % 2 === 0) rig.addG(cg, new THREE.OctahedronGeometry(0.22, 0), isRift ? glViolet : glTeal, 0.62, 1.14, 0.12, 0, 0, 0, 0.9, 1.3, 0.9, 0.012);
    grp.add(cg);
  }); }
  const wingClusters = [[11.5, 16.2], [56.5, 16.2]];
  const placedWings = [];
  wingClusters.forEach(([wxT, wyT], wi) => {
    if (!isFree(wxT, wyT, 2.2, 1.6)) return;
    placedWings.push([wxT, wyT, 0.85, 0.65]);
    const wp = api.tileToWorld(wxT, wyT), wg = new THREE.Group();
    wg.position.set(wp.x, 0, wp.z); wg.rotation.y = wi === 0 ? 0.22 : -0.22;
    rig.addG(wg, new THREE.BoxGeometry(1.32, 0.16, 1.06), mIron, 0, 0.08, 0, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(wg, new THREE.BoxGeometry(1.22, 0.84, 0.96), mCrate, 0, 0.58, 0, 0, 0.12, 0, 1, 1, 1, 0.020);
    rig.addG(wg, new THREE.CylinderGeometry(0.36, 0.42, 0.96, 8), isRift ? mHullTar : mDeck, 0.96, 0.48, 0.14, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(wg, new THREE.TorusGeometry(0.38, 0.042, 6, 12), mBrass, 0.96, 0.76, 0.14, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.012);
    rig.addG(wg, new THREE.CylinderGeometry(0.08, 0.11, 2.25, 6), mIron, -0.84, 1.12, -0.24, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(wg, new THREE.BoxGeometry(0.34, 0.34, 0.34), mIron, -0.84, 2.26, -0.24, 0, 0.35, 0, 1, 1, 1, 0.014);
    rig.addG(wg, new THREE.OctahedronGeometry(0.18, 0), isRift ? glViolet : glTeal, -0.84, 2.52, -0.24, 0, 0, 0, 0.9, 1.3, 0.9, 0.012);
    grp.add(wg);
  });
  [[25.5, 31.8, 0.14], [42.5, 31.8, -0.14]].forEach(([dxG, dyG, rotD], di) => {
    if (!isFree(dxG, dyG, 1.4, 1.2)) return;
    const dp = api.tileToWorld(dxG, dyG), dg = new THREE.Group(); dg.position.set(dp.x, 0.14, dp.z); dg.rotation.y = rotD;
    rig.addG(dg, new THREE.BoxGeometry(0.92, 0.58, 0.74), mCrate, 0, 0.29, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(dg, new THREE.CylinderGeometry(0.28, 0.32, 0.68, 8), isRift ? mHullTar : mHullDark, 0.72, 0.34, 0.06, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(dg, new THREE.OctahedronGeometry(0.16, 0), isRift ? glViolet : glTeal, 0, 0.74, 0, 0, 0.2, 0, 0.85, 1.25, 0.85, 0.012);
    grp.add(dg);
  });
  [[20.8, 13.8, 0.16], [47.2, 13.8, -0.16]].forEach(([hkX, hkY, rotK], ki) => {
    if (!isFree(hkX, hkY, 1.4, 1.1)) return;
    const kp = api.tileToWorld(hkX, hkY), kg = new THREE.Group(); kg.position.set(kp.x, 0, kp.z); kg.rotation.y = rotK;
    rig.addG(kg, new THREE.BoxGeometry(1.16, 0.12, 0.88), mHullDark, 0, 0.06, 0, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(kg, new THREE.BoxGeometry(0.84, 0.44, 0.62), mCrate, -0.14, 0.34, 0, 0, 0.1, 0, 1, 1, 1, 0.016);
    rig.addG(kg, new THREE.BoxGeometry(0.46, 0.12, 0.38), mIron, 0.34, 0.18, 0.12, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(kg, new THREE.OctahedronGeometry(0.15, 0), ki === 0 ? (isRift ? glViolet : glTeal) : glWarm, 0.34, 0.42, 0.12, 0, 0.3, 0, 0.85, 1.2, 0.85, 0.010);
    grp.add(kg);
  });
  const colTag = '_harborColV3'; if (mObj && !mObj[colTag]) { mObj[colTag] = true; hList.forEach(([hx, hy, wT, dT]) => {
  for (let y = Math.floor(hy - dT * 0.5); y <= Math.ceil(hy + dT * 0.5) - 1; y++) for (let x = Math.floor(hx - wT * 0.5); x <= Math.ceil(hx + wT * 0.5) - 1; x++) mObj.collision[x + ',' + y] = 1; });
  const extra = (isRift ? [[34.0, 22.8, 1.2, 1.2]] : [[34.0, 22.8, 1.2, 1.2], [22.0, 30.7, 0.6, 0.5], [48.0, 30.7, 0.6, 0.5]]).concat(placedStalls, placedWings); extra.forEach(([px, py, rx, ry]) => {
  for (let y = Math.floor(py - ry); y <= Math.floor(py + ry); y++) for (let x = Math.floor(px - rx); x <= Math.floor(px + rx); x++) mObj.collision[x + ',' + y] = 1; });
  if (window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps) delete window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps[mapId]; } return true; }

function buildCabinInteriorSetDressing(st, mod, api, rig, mkM, bY0) {
  const TILE_W = mod.TILE_W || 2.0, TILE_Z = mod.TILE_Z || 3.5901, grp = mod.setDressGroup;
  const hT = Math.max(1, Math.min(5, st?.stage?.houseTier || 1)), hw = 4 + hT * 2, hh = 3 + hT;
  const xW = (18 - hw) * TILE_W, xE = (18 + hw) * TILE_W, cx = 18 * TILE_W, W = xE - xW;
  const zN = (bY0 ?? (10 - hh)) * TILE_Z, zS = (10 + hh) * TILE_Z, cz = 10 * TILE_Z, D = zS - zN;
  const mObj = window.RS_THREE_LAYER_MAP_ENGINE?.maps?.tpl_cabin;
  if (mObj && !mObj._cabCleanV2) {
    mObj._cabCleanV2 = true; mObj.collision = {}; mObj.layer1 = {}; mObj.layer2 = {};
    if (window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps) delete window.RS_THREE_LAYER_MAP_ENGINE._rsBakedColMaps.tpl_cabin;
  }
  if (mod.wallInst) { mod.wallInst.count = 0; mod.wallInst.instanceMatrix.needsUpdate = true; }
  if (mod.wallCapInst) { mod.wallCapInst.count = 0; mod.wallCapInst.instanceMatrix.needsUpdate = true; }
  if (mod.pillarInst) { mod.pillarInst.count = 0; mod.pillarInst.instanceMatrix.needsUpdate = true; }

  const mkA = (k, o) => (typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex(k, o) : api.stoneTexList[0]);
  const mStone = mkM(0x7c746c, { map: api.stoneTexList[1], crease: 0.62 });
  const mDarkStone = mkM(0x3a3746, { map: api.stoneTexList[2], crease: 0.66 });
  const mTimber = mkM(0xb8aa98, { map: mkA('plaster_timber', { plaster: '#ac9882', beam: '#322014' }), crease: 0.58 });
  const mBeam = mkM(0x362418, { map: mod.dockTex, crease: 0.64 });
  const mOak = mkM(0x624228, { map: mod.dockTex, crease: 0.58 });
  const mMahog = mkM(0x46221a, { map: mod.dockTex, crease: 0.60 });
  const mIron = mkM(0x1e1c26, { crease: 0.64 });
  const mBrass = mkM(0xb0802e, { crease: 0.54 });
  const mBone = mkM(0xb4aa98, { crease: 0.54 });
  const mPelt = mkM(0x5c4430, { crease: 0.56 });
  const cabRugTex = mkA('woven_rug', { repX: 1, repY: 1 });
  const mCrim = mkM(0x882433, { map: cabRugTex, crease: 0.54 });
  const mRoyal = mkM(0x2b4d88, { map: cabRugTex, crease: 0.54 });
  const mLeaf = mkM(0x345430, { map: mod.leafTex, crease: 0.58 });
  const glWarm = mkM(0xffe284, { rough: 0.96, metal: 0.0, crease: 0.32 });
  const glFire = mkM(0xff6e24, { rough: 0.96, metal: 0.0, crease: 0.36 });
  const glBlue = mkM(0x60a5fa, { rough: 0.96, metal: 0.0, crease: 0.34 });
  const glHerb = mkM(0x4ade80, { rough: 0.96, metal: 0.0, crease: 0.34 });

  rig.addG(grp, mod.boxUV(W + 0.6, 1.22, 0.48), mStone, cx, 0.61, zN, 0, 0, 0, 1, 1, 1, 0.022);
  rig.addG(grp, mod.boxUV(W + 0.6, 2.52, 0.40), mTimber, cx, 2.48, zN, 0, 0, 0, 1, 1, 1, 0.022);
  rig.addG(grp, mod.boxUV(W + 0.8, 0.28, 0.56), mBeam, cx, 3.82, zN, 0, 0, 0, 1, 1, 1, 0.018);
  for (let rx = xW + 2.4; rx <= xE - 2.2; rx += 3.6) rig.addG(grp, new THREE.BoxGeometry(0.22, 0.22, 1.45), mBeam, rx, 3.66, zN + 0.72, 0.12, 0, 0, 1, 1, 1, 0.012);
  [-W * 0.28, W * 0.28].forEach(wx => {
    rig.addG(grp, new THREE.BoxGeometry(1.82, 1.38, 0.20), mBeam, cx + wx, 2.38, zN + 0.22, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(grp, new THREE.BoxGeometry(1.50, 1.08, 0.14), glWarm, cx + wx, 2.38, zN + 0.26, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(grp, new THREE.BoxGeometry(1.90, 0.16, 0.26), mIron, cx + wx, 3.08, zN + 0.24, 0, 0, 0, 1, 1, 1, 0.012);
  });

  rig.addG(grp, new THREE.BoxGeometry(3.25, 0.24, 1.04), mIron, cx, 0.12, zN + 0.48, 0, 0, 0, 1, 1, 1, 0.020);
  rig.addG(grp, new THREE.BoxGeometry(3.15, 3.95, 0.92), mStone, cx, 1.98, zN + 0.44, 0, 0, 0, 1, 1, 1, 0.026);
  rig.addG(grp, new THREE.BoxGeometry(3.58, 0.28, 1.18), mIron, cx, 2.18, zN + 0.52, 0, 0, 0, 1, 1, 1, 0.022);
  rig.addG(grp, new THREE.BoxGeometry(1.78, 1.38, 0.48), mIron, cx, 0.72, zN + 0.72, 0, 0, 0, 1, 1, 1, 0.020);
  rig.addG(grp, new THREE.BoxGeometry(1.92, 0.14, 0.62), mBrass, cx, 1.42, zN + 0.74, 0, 0, 0, 1, 1, 1, 0.014);
  rig.addG(grp, new THREE.ConeGeometry(0.55, 0.92, 7), glFire, cx, 0.58, zN + 0.84, 0, 0, 0, 1.2, 1, 0.8, 0.012);
  rig.addG(grp, new THREE.CylinderGeometry(0.32, 0.26, 0.42, 8), mIron, cx + 0.42, 0.62, zN + 0.88, 0, 0, 0, 1, 1, 1, 0.012);
  [-0.52, -0.24].forEach((lx, li) => rig.addG(grp, new THREE.CylinderGeometry(0.08, 0.10, 0.72, 6), mOak, cx + lx, 0.24, zN + 0.92, 0, 0.2 + li * 0.35, Math.PI * 0.5, 1, 1, 1, 0.012));
  if (hT >= 2) {
    rig.addG(grp, new THREE.CylinderGeometry(0.58, 0.58, 0.12, 8), mCrim, cx, 3.05, zN + 0.92, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.014);
    [-0.45, 0.45].forEach((sx, si) => rig.addG(grp, new THREE.BoxGeometry(0.10, 1.55, 0.08), mBrass, cx, 3.05, zN + 0.98, 0, 0, si ? 0.65 : -0.65, 1, 1, 1, 0.010));
    if (hT >= 4) {
      rig.addG(grp, new THREE.TorusGeometry(1.15, 0.08, 6, 16), mBrass, cx, 3.55, cz - 1.2, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.012);
      for (let ci = 0; ci < 6; ci++) { const a = (ci / 6) * Math.PI * 2; rig.addG(grp, new THREE.ConeGeometry(0.11, 0.28, 6), glWarm, cx + Math.cos(a) * 1.15, 3.74, cz - 1.2 + Math.sin(a) * 1.15, 0, 0, 0, 1, 1, 1, 0.008); }
    }
    if (hT >= 5) {
      [-2.15, 2.15].forEach(hx => {
        rig.addG(grp, new THREE.CylinderGeometry(0.28, 0.34, 3.55, 8), mBone, cx + hx, 1.78, zN + 0.62, 0, 0, 0, 1, 1, 1, 0.016);
        rig.addG(grp, new THREE.BoxGeometry(0.76, 0.24, 0.76), mBrass, cx + hx, 3.62, zN + 0.62, 0, 0, 0, 1, 1, 1, 0.014);
      });
    }
  }

  [xW, xE].forEach((xw, si) => {
    const dir = si === 0 ? 1 : -1;
    rig.addG(grp, mod.boxUV(0.46, 1.56, D * 0.52), mTimber, xw, 1.98, zN + D * 0.26, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(grp, mod.boxUV(0.50, 1.18, D * 0.52), mStone, xw, 0.59, zN + D * 0.26, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(grp, mod.boxUV(0.46, 1.18, D * 0.48), mStone, xw, 0.59, zN + D * 0.76, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(grp, mod.boxUV(0.54, 0.18, D + 0.4), mBeam, xw, 1.24, cz, 0, 0, 0, 1, 1, 1, 0.016);
    [zN + D * 0.28, zN + D * 0.64].forEach(lz => {
      rig.addG(grp, new THREE.BoxGeometry(0.26, 0.38, 0.26), glWarm, xw + dir * 0.32, 1.95, lz, 0, 0, 0, 1, 1, 1, 0.010);
      rig.addG(grp, new THREE.BoxGeometry(0.32, 0.08, 0.32), mIron, xw + dir * 0.32, 2.17, lz, 0, 0, 0, 1, 1, 1, 0.012);
    });
  });

  const doorHalf = 1.65, segW = Math.max(1.2, (W - doorHalf * 2) * 0.5);
  rig.addG(grp, mod.boxUV(segW, 0.64, 0.44), mStone, xW + segW * 0.5, 0.32, zS, 0, 0, 0, 1, 1, 1, 0.018);
  rig.addG(grp, mod.boxUV(segW, 0.64, 0.44), mStone, xE - segW * 0.5, 0.32, zS, 0, 0, 0, 1, 1, 1, 0.018);
  [-doorHalf, doorHalf].forEach(dx => rig.addG(grp, new THREE.BoxGeometry(0.38, 2.55, 0.52), mBeam, cx + dx, 1.28, zS, 0, 0, 0, 1, 1, 1, 0.018));
  rig.addG(grp, new THREE.BoxGeometry(doorHalf * 2 + 0.65, 0.34, 0.58), mBeam, cx, 2.62, zS, 0, 0, 0, 1, 1, 1, 0.018);
  rig.addG(grp, new THREE.BoxGeometry(2.6, 0.06, 1.35), mCrim, cx, 0.03, zS - 0.95, 0, 0, 0, 1, 1, 1, 0.012);
  [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].forEach(([ix, iz], ci) => {
    rig.addG(grp, new THREE.BoxGeometry(0.56, 3.85, 0.56), mBeam, ci % 2 ? xE : xW, 1.92, ci < 2 ? zN : zS, 0, 0, 0, 1, 0.35 + (ci < 2 ? 0.65 : 0.05), 1, 0.018);
  });

  rig.addG(grp, new THREE.BoxGeometry(1.35, 0.62, 2.35), mOak, xW + 0.92, 0.31, zN + 1.48, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(grp, new THREE.BoxGeometry(1.22, 0.18, 2.15), hT >= 3 ? mRoyal : mCrim, xW + 0.92, 0.68, zN + 1.48, 0, 0, 0, 1, 1, 1, 0.012);
  rig.addG(grp, new THREE.BoxGeometry(1.15, 0.32, 0.52), mBone, xW + 0.92, 0.84, zN + 0.68, 0, 0, 0, 1, 1, 1, 0.010);
  rig.addG(grp, new THREE.BoxGeometry(1.85, 2.35, 0.42), mMahog, cx - 3.2, 1.18, zN + 0.44, 0, 0, 0, 1, 1, 1, 0.016);
  [0.75, 1.35, 1.95].forEach((by, bi) => rig.addG(grp, new THREE.BoxGeometry(1.45, 0.28, 0.28), bi % 2 ? mCrim : mRoyal, cx - 3.2, by, zN + 0.54, 0, 0, 0, 1, 1, 1, 0.010));
  rig.addG(grp, new THREE.BoxGeometry(2.05, 0.92, 0.82), mOak, xE - 1.28, 0.46, zN + 0.68, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(grp, new THREE.OctahedronGeometry(0.24, 0), glBlue, xE - 1.55, 1.14, zN + 0.68, 0, 0, 0, 0.9, 1.3, 0.9, 0.010);
  rig.addG(grp, new THREE.CylinderGeometry(0.38, 0.44, 0.92, 8), mOak, xW + 0.72, 0.46, zS - 1.25, 0, 0, 0, 1, 1, 1, 0.014);
  rig.addG(grp, new THREE.BoxGeometry(1.25, 0.68, 0.78), mMahog, xE - 0.92, 0.34, zS - 1.15, 0, 0, 0, 1, 1, 1, 0.014);
  rig.addG(grp, new THREE.BoxGeometry(1.65, 0.12, 0.56), mOak, xE - 1.35, 0.46, cz + 0.85, 0, 0.18, 0, 1, 1, 1, 0.014);
  [-0.58, 0.58].forEach((lx) => rig.addG(grp, new THREE.BoxGeometry(0.12, 0.42, 0.48), mBeam, xE - 1.35 + lx * Math.cos(0.18), 0.21, cz + 0.85 - lx * Math.sin(0.18), 0, 0.18, 0, 1, 1, 1, 0.012));
  [[-1, xW + 1.05], [1, xE - 1.05]].forEach(([dirX, cX]) => {
    rig.addG(grp, new THREE.BoxGeometry(0.92, 0.64, 0.78), mOak, cX, 0.32, cz - 1.15, 0, dirX * -0.14, 0, 1, 1, 1, 0.018);
    rig.addG(grp, new THREE.BoxGeometry(0.98, 0.10, 0.84), mBrass, cX, 0.66, cz - 1.15, 0, dirX * -0.14, 0, 1, 1, 1, 0.012);
    rig.addG(grp, new THREE.OctahedronGeometry(0.18, 0), glWarm, cX + dirX * 0.12, 0.84, cz - 1.15, 0, 0.25, 0, 0.9, 1.3, 0.9, 0.010);
  });

  const decorGrp = new THREE.Group(); decorGrp.userData._noBatch = true; grp.add(decorGrp);
  const buildDecorItem = (id, gx, gy) => {
    const wp = api.tileToWorld(gx, gy), dg = new THREE.Group(); dg.position.set(wp.x, 0, wp.z);
    if (id === 'hearth_fire') {
      rig.addG(dg, new THREE.CylinderGeometry(0.95, 1.08, 0.32, 10), mDarkStone, 0, 0.16, 0, 0, 0, 0, 1, 1, 1, 0.016);
      rig.addG(dg, new THREE.ConeGeometry(0.48, 0.95, 7), glFire, 0, 0.68, 0, 0, 0, 0, 1, 1, 1, 0.012);
      rig.addG(dg, new THREE.CylinderGeometry(0.06, 0.06, 1.45, 5), mIron, 0.45, 0.72, 0, 0, 0, 0.32, 1, 1, 1, 0.010);
    } else if (id === 'bear_rug') {
      rig.addG(dg, new THREE.CylinderGeometry(1.35, 1.38, 0.06, 10), mPelt, 0, 0.03, 0, 0, 0, 0, 1.15, 1, 1.35, 0.012);
      rig.addG(dg, new THREE.DodecahedronGeometry(0.36, 0), mPelt, 0, 0.22, 1.55, 0, 0, 0, 1, 0.75, 1.15, 0.014);
    } else if (id === 'oak_table') {
      rig.addG(dg, new THREE.BoxGeometry(1.98, 0.18, 1.38), mOak, 0, 0.86, 0, 0, 0, 0, 1, 1, 1, 0.022);
      [[-0.78, -0.48], [0.78, -0.48], [-0.78, 0.48], [0.78, 0.48]].forEach(([lx, lz]) => rig.addG(dg, new THREE.BoxGeometry(0.18, 0.84, 0.18), mIron, lx, 0.42, lz, 0, 0, 0, 1, 1, 1, 0.016));
      [-0.45, 0.45].forEach(tx => rig.addG(dg, new THREE.CylinderGeometry(0.14, 0.16, 0.28, 7), mBrass, tx, 1.08, 0, 0, 0, 0, 1, 1, 1, 0.014));
    } else if (id === 'weapon_rack') {
      rig.addG(dg, new THREE.BoxGeometry(1.72, 0.22, 0.76), mIron, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.020);
      [-0.68, 0.68].forEach(px => rig.addG(dg, new THREE.BoxGeometry(0.18, 1.95, 0.20), mOak, px, 1.05, 0, -0.10, 0, 0, 1, 1, 1, 0.020));
      rig.addG(dg, new THREE.BoxGeometry(1.70, 0.18, 0.24), mIron, 0, 1.55, -0.08, 0, 0, 0, 1, 1, 1, 0.016);
      [-0.42, 0, 0.42].forEach((wx, wi) => rig.addG(dg, new THREE.BoxGeometry(0.12, 1.65, 0.08), wi === 1 ? mBrass : (wi === 2 ? glBlue : mStone), wx, 1.12, 0.04, 0.12, 0, 0, 1, 1, 1, 0.012));
    } else if (id === 'herb_planter') {
      rig.addG(dg, new THREE.BoxGeometry(1.58, 0.68, 0.88), mOak, 0, 0.34, 0, 0, 0, 0, 1, 1, 1, 0.016);
      [-0.45, 0, 0.45].forEach((hx, hi) => {
        rig.addG(dg, new THREE.ConeGeometry(0.28, 0.72, 6), mLeaf, hx, 0.92, 0, 0, hi, 0, 1, 1, 1, 0.014);
        rig.addG(dg, new THREE.OctahedronGeometry(0.16, 0), hi === 1 ? mCrim : glHerb, hx, 1.32, 0, 0, 0, 0, 1, 1.2, 1, 0.010);
      });
    } else if (id === 'arcane_brazier') {
      rig.addG(dg, new THREE.CylinderGeometry(0.42, 0.62, 1.15, 8), mStone, 0, 0.58, 0, 0, 0, 0, 1, 1, 1, 0.016);
      rig.addG(dg, new THREE.CylinderGeometry(0.58, 0.38, 0.28, 8), mBrass, 0, 1.22, 0, 0, 0, 0, 1, 1, 1, 0.014);
      rig.addG(dg, new THREE.OctahedronGeometry(0.38, 0), glBlue, 0, 1.78, 0, 0, 0.4, 0, 0.85, 1.45, 0.85, 0.014);
    } else if (id === 'gilded_chest') {
      rig.addG(dg, new THREE.BoxGeometry(1.42, 0.76, 0.92), mMahog, 0, 0.38, 0, 0, 0, 0, 1, 1, 1, 0.016);
      rig.addG(dg, new THREE.CylinderGeometry(0.46, 0.46, 1.42, 8, 1, false, 0, Math.PI), mBrass, 0, 0.76, 0, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.016);
      rig.addG(dg, new THREE.BoxGeometry(0.24, 0.28, 0.16), glWarm, 0, 0.66, 0.48, 0, 0, 0, 1, 1, 1, 0.010);
    } else if (id === 'prayer_cushion') {
      rig.addG(dg, new THREE.BoxGeometry(1.05, 0.24, 0.72), mCrim, 0, 0.12, 0.32, 0, 0, 0, 1, 1, 1, 0.012);
      rig.addG(dg, new THREE.CylinderGeometry(0.22, 0.34, 1.18, 8), mBrass, 0, 0.59, -0.35, 0, 0, 0, 1, 1, 1, 0.014);
      rig.addG(dg, new THREE.ConeGeometry(0.22, 0.48, 6), glWarm, 0, 1.38, -0.35, 0, 0, 0, 1, 1, 1, 0.010);
    } else if (id === 'astronomy_globe') {
      rig.addG(dg, new THREE.CylinderGeometry(0.20, 0.52, 1.05, 7), mMahog, 0, 0.52, 0, 0, 0, 0, 1, 1, 1, 0.014);
      rig.addG(dg, new THREE.TorusGeometry(0.62, 0.06, 6, 16), mBrass, 0, 1.58, 0, 0.45, 0.25, 0, 1, 1, 1, 0.012);
      rig.addG(dg, new THREE.TorusGeometry(0.48, 0.05, 6, 14), mBrass, 0, 1.58, 0, -0.55, 0.85, 0, 1, 1, 1, 0.010);
      rig.addG(dg, new THREE.OctahedronGeometry(0.22, 0), glWarm, 0, 1.58, 0, 0, 0, 0, 1, 1, 1, 0.010);
    } else if (id === 'boss_head_plinth') {
      rig.addG(dg, new THREE.BoxGeometry(1.18, 1.25, 1.18), mDarkStone, 0, 0.62, 0, 0, 0, 0, 1, 1, 1, 0.018);
      rig.addG(dg, new THREE.DodecahedronGeometry(0.48, 0), mCrim, 0, 1.62, 0.08, 0, 0, 0, 1, 0.95, 1.15, 0.016);
      [-0.38, 0.38].forEach(hx => rig.addG(dg, new THREE.ConeGeometry(0.12, 0.68, 6), mBone, hx, 1.98, 0.12, 0.35, 0, hx < 0 ? 0.48 : -0.48, 1, 1, 1, 0.012));
    } else if (id === 'guthrik_statue') {
      rig.addG(dg, new THREE.CylinderGeometry(0.56, 0.66, 1.12, 8), mDarkStone, 0, 0.56, 0, 0, 0, 0, 1, 1, 1, 0.018);
      rig.addG(dg, new THREE.BoxGeometry(0.76, 0.92, 0.56), mStone, 0, 1.56, 0, 0, 0, 0, 1, 1, 1, 0.016);
      rig.addG(dg, new THREE.DodecahedronGeometry(0.34, 0), mStone, 0, 2.25, 0, 0, 0, 0, 0.95, 1.1, 0.95, 0.016);
      rig.addG(dg, new THREE.BoxGeometry(0.14, 1.35, 0.22), mBrass, 0.48, 1.65, 0.18, 0.2, 0, -0.18, 1, 1, 1, 0.012);
    } else {
      rig.addG(dg, new THREE.BoxGeometry(1.45, 0.96, 1.45), mDarkStone, 0, 0.48, 0, 0, 0, 0, 1, 1, 1, 0.018);
      rig.addG(dg, new THREE.ConeGeometry(0.68, 1.65, 6), mBone, 0, 1.45, 0.15, Math.PI * 0.42, 0, 0, 1, 1, 0.82, 0.020);
      [-0.48, 0.48].forEach(hx => rig.addG(dg, new THREE.ConeGeometry(0.16, 1.15, 6), mBone, hx, 1.95, -0.35, -0.55, 0, hx < 0 ? 0.52 : -0.52, 1, 1, 1, 0.014));
      [-0.22, 0.22].forEach(ex => rig.addG(dg, new THREE.OctahedronGeometry(0.14, 0), glFire, ex, 1.52, 0.48, 0, 0, 0, 1, 1, 1, 0.008));
    }
    decorGrp.add(dg);
  };

  const wGeo = new THREE.PlaneGeometry(3.2, 2.2); wGeo.userData._rsOwned = true; const wMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.18, depthWrite: false }); wMat._rsOwnedMat = true; const watchMesh = new THREE.Mesh(wGeo, wMat);
  watchMesh.rotation.x = -Math.PI * 0.5; watchMesh.position.set(cx, 0.015, zN + 1.65); watchMesh.frustumCulled = false;
  watchMesh.onBeforeRender = () => {
    if (mod.wallInst && mod.wallInst.count > 0) { mod.wallInst.count = 0; if (mod.wallInst.instanceMatrix) mod.wallInst.instanceMatrix.needsUpdate = true; }
    if (mod.wallCapInst && mod.wallCapInst.count > 0) { mod.wallCapInst.count = 0; if (mod.wallCapInst.instanceMatrix) mod.wallCapInst.instanceMatrix.needsUpdate = true; }
    const cs = typeof window.ensurePersonalCabinState === 'function' ? window.ensurePersonalCabinState() : null;
    const list = cs?.visitingOwner
      ? [{ gx: 18, gy: 8, id: 'hearth_fire' }, { gx: 18, gy: 10, id: 'bear_rug' }, { gx: 15, gy: 8, id: 'weapon_rack' }, { gx: 21, gy: 8, id: 'boss_head_plinth' }]
      : (cs?.placed || []);
    const sig = (cs?.visitingOwner || '') + '|' + list.map(p => p.id + ':' + p.gx + ',' + p.gy).join(';');
    if (decorGrp.userData.sig !== sig) {
      decorGrp.userData.sig = sig;
      decorGrp.traverse((ch) => { if (ch.isMesh) { if (ch.geometry?.userData?._rsOwned) { try { ch.geometry.dispose(); } catch (e) {} } if (ch.material?._rsOwnedMat) { try { ch.material.dispose(); } catch (e) {} } } });
      while (decorGrp.children.length) decorGrp.remove(decorGrp.children[0]);
      list.forEach(it => buildDecorItem(it.id, it.gx, it.gy));
      decorGrp.userData._rsBatched = false;
      if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(decorGrp);
    }
  };
  grp.add(watchMesh);
}

function batchStaticGroup25D(root) {
  if (!root || root.userData?._rsBatched || typeof THREE === 'undefined') return;
  root.userData._rsBatched = true; root.updateMatrix(); root.matrixWorld.identity();
  for (let i = 0; i < root.children.length; i++) root.children[i].updateMatrixWorld(true);
  const stdBuckets = new Map(), inkBuckets = new Map(), keepNodes = new Set(), keepMeshes = [], mergedGeos = new Set(), keepGeos = new Set(), mergedMats = new Set(), keepMats = new Set();
  const v3 = new THREE.Vector3(), nMat = new THREE.Matrix3(), api = window.RS25D, defOBR = THREE.Object3D?.prototype?.onBeforeRender;
  const hasProtectedAncestor = (node) => {
    for (let cur = node; cur && cur !== root; cur = cur.parent) {
      const ud = cur.userData;
      if (cur.visible === false || cur.name || (ud && (ud._noBatch || ud.cutaway || ud.isCutaway || ud.roof || ud.dynamic || ud.anim || ud.door))) {
        let top = cur; while (top.parent && top.parent !== root) top = top.parent; keepNodes.add(top); return true;
      }
    }
    return false;
  };
  root.traverse((ch) => {
    if (ch === root || ch.isLight || !ch.isMesh || !ch.geometry || hasProtectedAncestor(ch)) return;
    const mat = ch.material, hasCustomOBR = ch.onBeforeRender && defOBR && ch.onBeforeRender !== defOBR;
    if (ch.isInstancedMesh || Array.isArray(mat) || !mat || mat.transparent || mat.alphaMap || mat.emissiveMap || (mat.alphaTest && mat.alphaTest > 0) || hasCustomOBR) { keepGeos.add(ch.geometry); if (Array.isArray(mat)) mat.forEach((m0) => { if (m0) keepMats.add(m0); }); else if (mat) keepMats.add(mat); keepMeshes.push({ geo: ch.geometry, mat, mw: ch.matrixWorld.clone() }); return; }
    const geo = ch.geometry, posA = geo.attributes?.position; if (!posA || posA.count === 0) return;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const nrmA = geo.attributes.normal, uvA = geo.attributes.uv, colA = geo.attributes.color, vCnt = posA.count, mw = ch.matrixWorld, flip = mw.determinant() < 0;
    nMat.getNormalMatrix(mw); const cr = mat.color ? mat.color.r : 1, cg = mat.color ? mat.color.g : 1, cb = mat.color ? mat.color.b : 1, useVCol = Boolean(colA && mat.vertexColors);
    const isOutline = Boolean(mat.isMeshBasicMaterial && mat.side === THREE.BackSide && !mat.map), targetMap = isOutline ? inkBuckets : stdBuckets;
    const baseKey = isOutline ? 'ink_back' : ((mat.isMeshBasicMaterial ? 'basic|' : 'std|') + (mat.map ? mat.map.uuid : '0') + '|' + mat.side + '|' + (mat.polygonOffset ? 'po' : '0'));
    let bIdx = 0, key = baseKey + '_0', b = targetMap.get(key);
    while (b && b.base + vCnt > 60000) { bIdx++; key = baseKey + '_' + bIdx; b = targetMap.get(key); }
    if (!b) { b = { protoMat: mat, isOutline, pos: [], nrm: [], uv: [], col: [], idx: [], base: 0 }; targetMap.set(key, b); }
    const fastPos = !posA.isInterleavedBufferAttribute && posA.array && posA.itemSize === 3;
    const fastNrm = nrmA && !nrmA.isInterleavedBufferAttribute && nrmA.array && nrmA.itemSize === 3;
    const fastUv = uvA && !uvA.isInterleavedBufferAttribute && uvA.array && uvA.itemSize === 2;
    const fastCol = useVCol && !colA.isInterleavedBufferAttribute && colA.array && colA.itemSize === 3;
    if (fastPos) {
      const me = mw.elements, m0 = me[0], m1 = me[1], m2 = me[2], m4 = me[4], m5 = me[5], m6 = me[6], m8 = me[8], m9 = me[9], m10 = me[10], m12 = me[12], m13 = me[13], m14 = me[14];
      const ne = nMat.elements, n0 = ne[0], n1 = ne[1], n2 = ne[2], n3 = ne[3], n4 = ne[4], n5 = ne[5], n6 = ne[6], n7 = ne[7], n8 = ne[8];
      const pArr = posA.array, nArr = fastNrm ? nrmA.array : null, uArr = fastUv ? uvA.array : null, cArr = fastCol ? colA.array : null;
      const bPos = b.pos, bNrm = b.nrm, bUv = b.uv, bCol = b.col;
      for (let i = 0; i < vCnt; i++) {
        const i3 = i * 3, px = pArr[i3], py = pArr[i3 + 1], pz = pArr[i3 + 2];
        bPos.push(m0 * px + m4 * py + m8 * pz + m12, m1 * px + m5 * py + m9 * pz + m13, m2 * px + m6 * py + m10 * pz + m14);
        if (nArr) {
          const ox = nArr[i3], oy = nArr[i3 + 1], oz = nArr[i3 + 2];
          let nx = n0 * ox + n3 * oy + n6 * oz, ny = n1 * ox + n4 * oy + n7 * oz, nz = n2 * ox + n5 * oy + n8 * oz;
          const nl = Math.hypot(nx, ny, nz) || 1;
          bNrm.push(nx / nl, ny / nl, nz / nl);
        } else bNrm.push(0, 1, 0);
        if (uArr) { const i2 = i * 2; bUv.push(uArr[i2], uArr[i2 + 1]); } else bUv.push(0, 0);
        if (cArr) bCol.push(cr * cArr[i3], cg * cArr[i3 + 1], cb * cArr[i3 + 2]); else bCol.push(cr, cg, cb);
      }
    } else {
      for (let i = 0; i < vCnt; i++) {
        v3.fromBufferAttribute(posA, i).applyMatrix4(mw); b.pos.push(v3.x, v3.y, v3.z);
        if (nrmA) { v3.fromBufferAttribute(nrmA, i).applyMatrix3(nMat).normalize(); b.nrm.push(v3.x, v3.y, v3.z); } else b.nrm.push(0, 1, 0);
        b.uv.push(uvA ? uvA.getX(i) : 0, uvA ? uvA.getY(i) : 0);
        b.col.push(useVCol ? cr * colA.getX(i) : cr, useVCol ? cg * colA.getY(i) : cg, useVCol ? cb * colA.getZ(i) : cb);
      }
    }
    const ix = geo.index;
    if (ix) { for (let t = 0; t < ix.count; t += 3) b.idx.push(b.base + ix.getX(t), b.base + ix.getX(flip ? t + 2 : t + 1), b.base + ix.getX(flip ? t + 1 : t + 2)); }
    else { for (let t = 0; t + 2 < vCnt; t += 3) b.idx.push(b.base + t, b.base + (flip ? t + 2 : t + 1), b.base + (flip ? t + 1 : t + 2)); }
    b.base += vCnt; mergedGeos.add(geo); mergedMats.add(mat);
  });
  keepNodes.forEach((kn) => { if (kn && kn.traverse) kn.traverse((nd) => { if (!nd.isMesh) return; if (nd.geometry) keepGeos.add(nd.geometry); if (Array.isArray(nd.material)) nd.material.forEach((m0) => { if (m0) keepMats.add(m0); }); else if (nd.material) keepMats.add(nd.material); }); });
  for (let i = root.children.length - 1; i >= 0; i--) { if (!keepNodes.has(root.children[i])) root.remove(root.children[i]); }
  mergedGeos.forEach((g) => { if (g && !keepGeos.has(g) && !g.userData?._rsShared && typeof g.dispose === 'function') { try { g.dispose(); } catch (e) {} } });
  const emitBucket = (b) => {
    if (!b.idx.length) return;
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); mg.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
    mg.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); mg.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); mg.setIndex(b.idx); mg.computeBoundingSphere(); mg.userData._rsOwned = true;
    let bMat;
    if (b.isOutline) {
      if (!window._rsSharedBatchedOutlineMat) { window._rsSharedBatchedOutlineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }); window._rsSharedBatchedOutlineMat._rsShared = true; }
      bMat = window._rsSharedBatchedOutlineMat;
    } else if (b.protoMat.isMeshBasicMaterial) {
      if (!window._rsSharedBatchedBasicMats) window._rsSharedBatchedBasicMats = {};
      const bmKey = (b.protoMat.map ? b.protoMat.map.uuid : '0') + '|' + b.protoMat.side + '|' + (b.protoMat.polygonOffset ? '1' : '0');
      bMat = window._rsSharedBatchedBasicMats[bmKey] || (window._rsSharedBatchedBasicMats[bmKey] = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, map: b.protoMat.map || null, side: b.protoMat.side, polygonOffset: Boolean(b.protoMat.polygonOffset), polygonOffsetFactor: b.protoMat.polygonOffsetFactor || 0, polygonOffsetUnits: b.protoMat.polygonOffsetUnits || 0 })); bMat._rsShared = true;
    } else {
      if (b.protoMat.map) b.protoMat.map.anisotropy = 1;
      if (!window._rsSharedBatchedMats) window._rsSharedBatchedMats = {};
      if (!window._rsCanvasBatchedMats) window._rsCanvasBatchedMats = {};
      const smKey = (b.protoMat.map ? b.protoMat.map.uuid : '0') + '|' + b.protoMat.side + '|' + (b.protoMat.polygonOffset ? '1' : '0');
      const isCanvasMap = Boolean(b.protoMat.map && b.protoMat.map.isCanvasTexture && !b.protoMat.map._rsShared);
      bMat = isCanvasMap
        ? (window._rsCanvasBatchedMats[smKey] || (window._rsCanvasBatchedMats[smKey] = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: b.protoMat.map, side: b.protoMat.side, polygonOffset: Boolean(b.protoMat.polygonOffset), polygonOffsetFactor: b.protoMat.polygonOffsetFactor || 0, polygonOffsetUnits: b.protoMat.polygonOffsetUnits || 0 })))
        : (window._rsSharedBatchedMats[smKey] || (window._rsSharedBatchedMats[smKey] = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: b.protoMat.map || null, side: b.protoMat.side, polygonOffset: Boolean(b.protoMat.polygonOffset), polygonOffsetFactor: b.protoMat.polygonOffsetFactor || 0, polygonOffsetUnits: b.protoMat.polygonOffsetUnits || 0 })));
      bMat._rsShared = true;
      if (!bMat._rsShaderApplied) { bMat._rsShaderApplied = true; if (api && typeof api.applyBorderlandsShader === 'function') api.applyBorderlandsShader(bMat, { cel: 0.88, crease: 0.62 }); }
    }
    const m = new THREE.Mesh(mg, bMat); m.position.y = 0.0001; m.castShadow = m.receiveShadow = false; root.add(m);
  };
  stdBuckets.forEach(emitBucket); inkBuckets.forEach(emitBucket);
  mergedMats.forEach((m0) => { if (m0 && !keepMats.has(m0) && !m0._rsShared && !m0.userData?._rsShared && m0 !== api?.outlineMat && typeof m0.dispose === 'function') { try { m0.dispose(); } catch (e) {} } });
  keepMeshes.forEach((k) => { const m = new THREE.Mesh(k.geo, k.mat); m.applyMatrix4(k.mw); m.castShadow = m.receiveShadow = false; root.add(m); }); root.updateMatrixWorld(true);
}
