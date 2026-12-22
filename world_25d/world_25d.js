(function () {
  if (window.RS25D && window.RS25D._v1) return;

  const PROJ_CHAR_H = 1.04;
  const TILE_WORLD_SIZE = 2.0;
const BIOME_PALETTES = {
  calderon:      { bg: 0x2d1d22, fog: 0x4a2f2a, slabs: [0xb8a694, 0xab9988, 0xc2b09e, 0x9c8b7a], trim: 0x5a4c54, hemiSky: 0xd69f84, hemiGnd: 0x5c4146, key: 0xffa24c, rim: 0xc97d98 },
  whitecrag:     { bg: 0x2b1b1e, fog: 0x472c26, slabs: [0x8c828c, 0x7f7680, 0x968c96, 0x726973], trim: 0x6e5a58, hemiSky: 0xdead96, hemiGnd: 0x755450, key: 0xff9a52, rim: 0xe07a52 },
  seerwood:      { bg: 0x25221c, fog: 0x3d3326, slabs: [0x7f8a69, 0x727d5e, 0x8a9673, 0x667054], trim: 0x6e5946, hemiSky: 0xd6a77c, hemiGnd: 0x4c4a3a, key: 0xffad54, rim: 0x99b078 },
  sylva:         { bg: 0x25221c, fog: 0x3d3326, slabs: [0x7f8a69, 0x727d5e, 0x8a9673, 0x667054], trim: 0x6e5946, hemiSky: 0xd6a77c, hemiGnd: 0x4c4a3a, key: 0xffad54, rim: 0x99b078 },
  frosthold:     { bg: 0x222536, fog: 0x3a3b4f, slabs: [0xa6b2c2, 0x99a6b5, 0xb2bed0, 0x8c98a8], trim: 0x667085, hemiSky: 0xc9a8b8, hemiGnd: 0x4a4f66, key: 0xffb478, rim: 0x8fb0d9 },
  duskhollow:    { bg: 0x222536, fog: 0x3a3b4f, slabs: [0xa6b2c2, 0x99a6b5, 0xb2bed0, 0x8c98a8], trim: 0x667085, hemiSky: 0xc9a8b8, hemiGnd: 0x4a4f66, key: 0xffb478, rim: 0x8fb0d9 },
  mariners_port: { bg: 0x26242b, fog: 0x423532, slabs: [0xa8a096, 0x9c948a, 0xb3aba0, 0x8f887f], trim: 0x6e5746, hemiSky: 0xd9a186, hemiGnd: 0x524542, key: 0xffa052, rim: 0x8cb3bf },
  sunspire:      { bg: 0x26242b, fog: 0x423532, slabs: [0xa8a096, 0x9c948a, 0xb3aba0, 0x8f887f], trim: 0x6e5746, hemiSky: 0xd9a186, hemiGnd: 0x524542, key: 0xffa052, rim: 0x8cb3bf },
  riftway:       { bg: 0x261a2c, fog: 0x3e2842, slabs: [0x7e728c, 0x726680, 0x897c99, 0x665b73], trim: 0x6b5356, hemiSky: 0xd6a6ca, hemiGnd: 0x685075, key: 0xff9e66, rim: 0xb878f0 },
  ashveil:       { bg: 0x261a2c, fog: 0x3e2842, slabs: [0x7e728c, 0x726680, 0x897c99, 0x665b73], trim: 0x6b5356, hemiSky: 0xc78fb8, hemiGnd: 0x4a3554, key: 0xff9458, rim: 0xb878f0 },
  cabin:         { bg: 0x291b14, fog: 0x3d281c, slabs: [0xa37c58, 0x96704e, 0xad8660, 0x8a6646], trim: 0x664932, hemiSky: 0xdfb088, hemiGnd: 0x5c3e2c, key: 0xffb86c, rim: 0xe09448 },
  wilds:         { bg: 0x2b1e1a, fog: 0x4a3226, slabs: [0x998978, 0x8c7d6d, 0xa39382, 0x807263], trim: 0x665856, hemiSky: 0xd99d7a, hemiGnd: 0x594038, key: 0xff9a48, rim: 0xc98268 },
  tpl_guild:          { bg: 0x201924, fog: 0x332634, slabs: [0x8c8194, 0x7e7487, 0x988ca0, 0x70667a], trim: 0x54485c, hemiSky: 0xd4a488, hemiGnd: 0x4a3846, key: 0xffb24c, rim: 0x93c5fd },
  tpl_arena:          { bg: 0x2b1a12, fog: 0x4a2c1c, slabs: [0xba956c, 0xab8860, 0xc7a278, 0x9c7b55], trim: 0x6b4c3a, hemiSky: 0xe2a878, hemiGnd: 0x5e3c28, key: 0xffa638, rim: 0xf43f5e },
  tpl_sewers:         { bg: 0x121c16, fog: 0x1d2d22, slabs: [0x67756a, 0x5b695e, 0x728275, 0x4f5c52], trim: 0x3c4a40, hemiSky: 0x96b492, hemiGnd: 0x2c3b2e, key: 0xf5a638, rim: 0x84cc16 },
  tpl_dungeon_crypt:  { bg: 0x151122, fog: 0x241c38, slabs: [0x78708c, 0x6b6380, 0x847c99, 0x5e5773], trim: 0x47405c, hemiSky: 0xb29ad4, hemiGnd: 0x322646, key: 0xe2b8ff, rim: 0xf472b6 },
  tpl_dungeon_cavern: { bg: 0x221310, fog: 0x381d17, slabs: [0x8c7166, 0x7d6359, 0x967a6e, 0x6e564d], trim: 0x543c34, hemiSky: 0xd98f6c, hemiGnd: 0x4a2720, key: 0xff7b29, rim: 0xf43f5e },
  tpl_dungeon_frost:  { bg: 0x141d2e, fog: 0x23314a, slabs: [0x94a8c0, 0x869ab2, 0xa2b6ce, 0x788ca4], trim: 0x566982, hemiSky: 0xb6c8e0, hemiGnd: 0x36465e, key: 0xbfe3ff, rim: 0x38bdf8 },
  tpl_dungeon_abyss:  { bg: 0x1b0e22, fog: 0x2e1438, slabs: [0x7c5a8a, 0x6e4e7c, 0x886496, 0x60436e], trim: 0x4a2c56, hemiSky: 0xc984d4, hemiGnd: 0x3a1c42, key: 0xfb7185, rim: 0xc084fc },
  tpl_cabin:          { bg: 0x291b14, fog: 0x3d281c, slabs: [0xa37c58, 0x96704e, 0xad8660, 0x8a6646], trim: 0x664932, hemiSky: 0xdfb088, hemiGnd: 0x5c3e2c, key: 0xffb86c, rim: 0xe09448 },
  tpl_woodland_grove: { bg: 0x1b2619, fog: 0x2c3c24, slabs: [0x748a62, 0x687d56, 0x82996e, 0x5c704c], trim: 0x4c5e42, hemiSky: 0xc9d9a4, hemiGnd: 0x3b4a30, key: 0xffc66c, rim: 0x86efac }
};

  const api = {
    _v1: true,
    ready: false,
    curLook: 'ink',
    stopMotion: true,
    scene: null,
    camera: null,
    renderer: null,
    worldRoot: null,
    heroGroup: null,
    entityRoot: null,
    _floorMats: [],
    _trimMat: null,
    _hemiLight: null,
    _keyLight: null,
    _rimLight: null,
    _slabGrid: null,
    _propGroup: null,
    _bEmber: null,
    _bCore: null,
    _torchLight: null,
    _runeStone: null,
    _lastBiomeKey: '',
    _lastGridX: 99999,
    _lastGridZ: 99999,
    _lastW: 0,
    _lastH: 0,
    _lastZoom: -1,
    _onRenderHooks: [],
    clayBump: null,
    stoneTexList: [],
    isReady() { return !!(this.ready && this.renderer && this.scene && this.camera); }
  };

function makeSmoothOutlineMesh(srcGeo, width, inkCol) {
  const api = window.RS25D || {};
  const wIn = width ?? 0.015, colIn = inkCol ?? 0x07050a;
  const posAttr = srcGeo?.attributes?.position, nrmAttr = srcGeo?.attributes?.normal;
  if (!posAttr || !nrmAttr) return new THREE.Group();
  if (!srcGeo.boundingBox) srcGeo.computeBoundingBox();
  const bb = srcGeo.boundingBox;
  const minDim = bb ? Math.min(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) : 1;
  const safeW = Math.min(Math.max(0.020, wIn * 2.05), Math.max(0.012, minDim * 0.36)), wKey = safeW.toFixed(4);
  if (!srcGeo._rsOutlineGeoCache) srcGeo._rsOutlineGeoCache = {};
  let oGeo = srcGeo._rsOutlineGeoCache[wKey];
  if (!oGeo) {
    const count = posAttr.count, acc = new Map(), hashes = new Int32Array(count);
    for (let i = 0; i < count; i++) {
      const ix = Math.round(posAttr.getX(i) * 500), iy = Math.round(posAttr.getY(i) * 500), iz = Math.round(posAttr.getZ(i) * 500);
      const h = (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) | 0;
      hashes[i] = h;
      let a = acc.get(h); if (!a) { a = [0, 0, 0]; acc.set(h, a); }
      a[0] += nrmAttr.getX(i); a[1] += nrmAttr.getY(i); a[2] += nrmAttr.getZ(i);
    }
    const outPos = new Float32Array(count * 3), sNorms = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = acc.get(hashes[i]), l = Math.hypot(a[0], a[1], a[2]);
      const nx = l > 1e-4 ? a[0] / l : 0, ny = l > 1e-4 ? a[1] / l : 0, nz = l > 1e-4 ? a[2] / l : 0, j = i * 3;
      sNorms[j] = nx; sNorms[j + 1] = ny; sNorms[j + 2] = nz;
      outPos[j] = posAttr.getX(i) + nx * safeW; outPos[j + 1] = posAttr.getY(i) + ny * safeW; outPos[j + 2] = posAttr.getZ(i) + nz * safeW;
    }
    oGeo = new THREE.BufferGeometry();
    oGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    oGeo.setAttribute('normal', new THREE.BufferAttribute(sNorms, 3));
    if (srcGeo.index) oGeo.setIndex(srcGeo.index);
    oGeo.userData._rsShared = true;
    srcGeo._rsOutlineGeoCache[wKey] = oGeo;
  }
  if (!api._sharedInkMats) api._sharedInkMats = {};
  const mKey = 'ink_' + colIn;
  if (!api._sharedInkMats[mKey]) {
    api._sharedInkMats[mKey] = new THREE.MeshBasicMaterial({ color: colIn, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
    api._sharedInkMats[mKey]._rsShared = true;
  }
  const m = new THREE.Mesh(oGeo, api._sharedInkMats[mKey]);
  m.castShadow = false; m.receiveShadow = false; m.layers.enable(1);
  return m;
}

function applyBorderlandsShader(mat, opts) {
  const o = opts || {}, isInk = api.curLook === 'ink';
  if (isInk) {
    mat.envMapIntensity = 0.0; mat.bumpMap = null; mat.bumpScale = 0.0;
    if (mat.roughness !== undefined) mat.roughness = 0.98;
    if (mat.metalness !== undefined) mat.metalness = 0.0;
    if (mat.reflectivity !== undefined) mat.reflectivity = 0.0;
  }
  const isOverlayOrFace = Boolean(mat.transparent || mat.alphaMap || (mat.emissiveMap && !o.forceInk) || (o.noHatch && !o.forceInk));
  const creaseVal = o.crease ?? 0.55;
  const useInk = Boolean(isInk && (!isOverlayOrFace || o.forceInk) && creaseVal > 0.08);
  const useHatch = Boolean(useInk && !o.noHatch && !mat.emissiveMap);
  const useCrease = Boolean(useInk && creaseVal >= 0.56);
  if (useCrease) mat.extensions = Object.assign({}, mat.extensions || {}, { derivatives: true });
  mat.customProgramCacheKey = () => isInk ? (useCrease ? (useHatch ? 'rs_bl_comic_v25_matte_sculpt' : 'rs_bl_comic_v25_matte_head') : (useInk ? 'rs_bl_comic_v25_matte_cel' : 'rs_bl_comic_v25_matte_flat')) : 'rs_bl_comic_v25_pbr';
  if (!isInk) return mat;
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      vec3 rsTot = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
      float rsAlb = max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 0.04));
      float rsSh = clamp(max(max(rsTot.r, rsTot.g), rsTot.b) / rsAlb, 0.0, 1.35);
      float rsBand = mix(0.42, 0.76, smoothstep(0.275, 0.285, rsSh));
      rsBand = mix(rsBand, 0.97, smoothstep(0.585, 0.596, rsSh));
      vec3 rsComicTint = mix(vec3(0.84, 0.80, 0.90), vec3(1.01, 0.99, 0.96), smoothstep(0.22, 0.82, rsSh));
      float rsStepInk = (smoothstep(0.264, 0.280, rsSh) * (1.0 - smoothstep(0.280, 0.296, rsSh))) * 0.92
                      + (smoothstep(0.574, 0.590, rsSh) * (1.0 - smoothstep(0.590, 0.606, rsSh))) * 0.72;
      ${useInk ? `rsBand *= (1.0 - rsStepInk * 0.78);` : ''}
      ${useHatch ? `
      if (rsSh < 0.58) {
        float rsH1 = step(0.22, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.17));
        float rsPen = (1.0 - rsH1) * smoothstep(0.58, 0.22, rsSh) * 0.46;
        if (rsSh < 0.34) {
          float rsH2 = step(0.24, fract((gl_FragCoord.x - gl_FragCoord.y) * 0.17));
          rsPen += (1.0 - rsH2) * smoothstep(0.34, 0.08, rsSh) * 0.34;
        }
        rsBand *= clamp(1.0 - rsPen, 0.46, 1.0);
      }` : ''}
      reflectedLight.directDiffuse = diffuseColor.rgb * rsBand * rsComicTint;
      reflectedLight.indirectDiffuse = vec3(0.0); reflectedLight.directSpecular = vec3(0.0); reflectedLight.indirectSpecular = vec3(0.0);
    `);
    if (useInk) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <output_fragment>', `
        float rsNdv = abs(dot(normal, normalize(vViewPosition)));
        float rsRim = smoothstep(0.22, 0.34, rsNdv);
        float rsCrease = ${useCrease ? 'smoothstep(0.10, 0.30, length(fwidth(normal))) * 0.94' : '0.0'};
        float rsInk = clamp(mix(1.0, rsRim, 0.95) * (1.0 - rsCrease), 0.02, 1.0);
        outgoingLight = mix(vec3(0.010, 0.007, 0.014), outgoingLight, rsInk);
        #include <output_fragment>`);
    }
  };
  return mat;
}

function makeGrainTex(size, base, amp, cracks = false) {
  const seed = typeof cracks === 'number' ? cracks : (cracks ? 1 : 0), S = seed > 0 ? 512 : Math.max(128, size);
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  if (!g) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
  let s = (seed + 1) * 7919 + 1337; const rnd = () => { s = (s * 48271 + 17) % 2147483647; return s / 2147483647; };
  const wrapDraw = (fn) => { for (let oy = -S; oy <= S; oy += S) for (let ox = -S; ox <= S; ox += S) { g.save(); g.translate(ox, oy); fn(); g.restore(); } };
  const inkLine = (x0, y0, x1, y1, w, col = '#464052') => {
    g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) * 0.5 + (rnd() - 0.5) * 1.8, (y0 + y1) * 0.5 + (rnd() - 0.5) * 1.8, x1, y1); g.stroke();
  };
  const drawHatch = (hx, hy, cnt, len, ang = -0.72) => {
    const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len, px = -Math.sin(ang) * 4.5, py = Math.cos(ang) * 4.5;
    g.strokeStyle = 'rgba(36,30,46,0.25)'; g.lineWidth = 1.3;
    for (let i = 0; i < cnt; i++) { g.beginPath(); g.moveTo(hx + px * i, hy + py * i); g.lineTo(hx + px * i + dx, hy + py * i + dy); g.stroke(); }
  };
  if (seed === 0) {
    const im = g.createImageData(S, S);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.max(0, Math.min(255, base + Math.floor((rnd() - 0.5) * amp))); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0);
  } else if (seed === 1 || seed === 2 || seed === 3) {
    const rows = seed === 1 ? 5 : (seed === 2 ? 7 : 6), cols = seed === 1 ? 4 : 5, rh = S / rows, cw = S / cols;
    const tones = ['#c2b8ac', '#b4aa9e', '#ccc2b6', '#a89e92'];
    g.fillStyle = '#16111c'; g.fillRect(0, 0, S, S); g.lineCap = 'round'; g.lineJoin = 'round';
    for (let r = 0; r < rows; r++) {
      const offX = (r % 2) * (cw * 0.5) + (seed === 3 ? (r % 3) * 14 : 0), y = r * rh, xs = [];
      for (let col = 0; col <= cols; col++) xs.push(col === 0 || col === cols ? col * cw : col * cw + (rnd() - 0.5) * (seed === 3 ? 16 : 6));
      for (let col = 0; col < cols; col++) {
        const bx = offX + xs[col], bw = xs[col + 1] - xs[col], pad = 1.6, fill = tones[(r * 3 + col + (rnd() < 0.45 ? 1 : 0)) % tones.length];
        const doHatch = rnd() < 0.65, doCrack = rnd() < 0.36, hCnt = 3 + Math.floor(rnd() * 2);
        wrapDraw(() => {
          g.fillStyle = fill; g.fillRect(bx + pad, y + pad, bw - pad * 2, rh - pad * 2);
          g.fillStyle = 'rgba(255,232,205,0.28)'; g.fillRect(bx + pad, y + pad, bw - pad * 2, 2.2);
          g.fillStyle = 'rgba(18,12,24,0.34)'; g.fillRect(bx + pad, y + rh - pad - 4.0, bw - pad * 2, 4.0);
          inkLine(bx, y, bx + bw, y, 3.0, '#16111c'); inkLine(bx, y, bx, y + rh, 2.8, '#16111c');
          if (doHatch) drawHatch(bx + bw - 20, y + rh - 10, hCnt, 8.5, -2.35);
          if (doCrack) inkLine(bx + bw * 0.25, y + pad, bx + bw * 0.46, y + rh * 0.55, 1.8, '#1b1424');
        });
      }
    }
  } else {
    const planks = 6, ph = S / planks, tones = ['#e5dccf', '#dbd1c2', '#ece4d7', '#d3c8b8'];
    g.fillStyle = '#3a2d28'; g.fillRect(0, 0, S, S); g.lineCap = 'round';
    for (let p = 0; p < planks; p++) {
      const y = p * ph, seamX = ((p * 173 + 64) % (S - 96)) + 48;
      g.fillStyle = tones[p % tones.length]; g.fillRect(0, y + 1.5, S, ph - 3);
      g.fillStyle = 'rgba(255,250,240,0.38)'; g.fillRect(0, y + 2.0, S, 2.2); inkLine(0, y, S, y, 2.4, '#362924');
      wrapDraw(() => {
        inkLine(seamX, y, seamX, y + ph, 2.2, '#362924');
        for (const nx of [seamX - 9, seamX + 9]) { g.fillStyle = '#2e221e'; g.beginPath(); g.arc(nx, y + ph * 0.32, 2.0, 0, Math.PI * 2); g.arc(nx, y + ph * 0.70, 2.0, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = 'rgba(38,26,24,0.22)'; g.lineWidth = 1.3;
        for (let gl = 0; gl < 3; gl++) { const gy = y + 10 + gl * (ph * 0.26); g.beginPath(); g.moveTo(0, gy); g.bezierCurveTo(S * 0.33, gy + (gl % 2 ? 3 : -3), S * 0.66, gy + (gl % 2 ? -3 : 3), S, gy); g.stroke(); }
      });
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t._rsShared = true; t.userData._rsShared = true;
  if (seed > 0) { t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; }
  return t;
}

function hookStageTerrain() {
  if (api.isReady() && !api._inkPostInstalled) {
    api._inkPostInstalled = true;
    const renderer = api.renderer, scene = api.scene;
    renderer.setPixelRatio(1); renderer.toneMapping = THREE.NoToneMapping; renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = false; renderer.shadowMap.autoUpdate = false;
    if (scene.environment) { api._savedEnv = scene.environment; scene.environment = null; }
    scene.fog = new THREE.FogExp2(0x4a2f2a, 0.0038);
    const vig = document.getElementById('rs25dVig');
    if (vig) { vig.style.display = 'block'; vig.style.background = 'radial-gradient(ellipse at center, rgba(0,0,0,0) 64%, rgba(28,14,12,0.34) 100%)'; }
    if (!api.stoneTexList || api.stoneTexList.length === 0) {
      api.stoneTexList = [1, 2, 3, 4].map(n => { const tx = makeGrainTex(128, 136, 26, n); tx.anisotropy = 1; tx._rsShared = true; return tx; });
    } else {
      api.stoneTexList.forEach(tx => { tx.anisotropy = 1; tx._rsShared = true; });
    }
    if (api._hemiLight) { api._hemiLight.color.setHex(0xd69f84); api._hemiLight.groundColor.setHex(0x5c4146); api._hemiLight.intensity = 0.82; }
    if (api._keyLight) { api._keyLight.color.setHex(0xffa24c); api._keyLight.intensity = 2.38; api._keyLight.castShadow = false; }
    if (api._rimLight) { api._rimLight.color.setHex(0xc97d98); api._rimLight.intensity = 0.58; }
    if (api._floorMats) api._floorMats.forEach((m, i) => { const tx = api.stoneTexList[i % api.stoneTexList.length]; m.map = tx; m.bumpMap = null; m.roughness = 1.0; m.metalness = 0.0; m.envMapIntensity = 0.0; m.needsUpdate = true; });
    if (api._trimMat) { api._trimMat.map = api.stoneTexList[1]; api._trimMat.bumpMap = null; api._trimMat.roughness = 1.0; api._trimMat.metalness = 0.0; api._trimMat.envMapIntensity = 0.0; api._trimMat.needsUpdate = true; }
    const origResize = api.resize.bind(api);
    api.resize = function (w, h, zoomVal) {
      if (api.camera && api.camera.layers) api.camera.layers.enableAll();
      return origResize(w, h, zoomVal);
    };
    api.syncBiomePalette = function (st) {
      const mode = st?.stage?.mode || 'home';
      const reachBio = st?.stage?.estateBiome || st?.stage?.kingdomId || st?.identity?.biome || 'whitecrag';
      const resolvedMap = window.RS_THREE_LAYER_MAP_ENGINE?.resolveStageMapId ? window.RS_THREE_LAYER_MAP_ENGINE.resolveStageMapId(mode, reachBio) : '';
      const rawBio = BIOME_PALETTES[resolvedMap] ? resolvedMap : (mode === 'calderon' ? 'calderon' : (mode === 'cabin' ? 'cabin' : (mode === 'wilds' ? 'wilds' : reachBio)));
      const key = BIOME_PALETTES[rawBio] ? rawBio : 'calderon';
      if (key === api._lastBiomeKey) return;
      api._lastBiomeKey = key; const p = BIOME_PALETTES[key];
      if (scene.background?.setHex) scene.background.setHex(p.bg);
      if (scene.fog) { scene.fog.color.setHex(p.fog); scene.fog.density = key === 'cabin' ? 0.0024 : 0.0038; }
      if (api._floorMats) api._floorMats.forEach((m, i) => m.color.setHex(p.slabs[i % p.slabs.length]));
      if (api._trimMat) api._trimMat.color.setHex(p.trim);
      if (api._hemiLight) { api._hemiLight.color.setHex(p.hemiSky); api._hemiLight.groundColor.setHex(p.hemiGnd); api._hemiLight.intensity = key === 'cabin' ? 0.92 : 0.82; }
      if (api._keyLight) { api._keyLight.color.setHex(p.key); api._keyLight.intensity = key === 'cabin' ? 2.12 : 2.38; }
      if (api._rimLight) { api._rimLight.color.setHex(p.rim); api._rimLight.intensity = 0.58; }
    };
    api._lastBiomeKey = '';
    api._archCanvasCache = {};
    api._archTexCache = {};
    api.makeInkArchTex = function (kind, opts = {}) {
      const W = opts.w || 256, H = opts.h || 256;
      const cKey = [kind, W, H, opts.plaster || '', opts.beam || '', opts.colA || '', opts.colB || ''].join('|');
      const tKey = opts.unique ? '' : (cKey + '|' + (opts.repX || 1) + '|' + (opts.repY || 1));
      if (tKey && api._archTexCache[tKey]) return api._archTexCache[tKey];
      let c = api._archCanvasCache[cKey];
      if (!c) {
        c = api._archCanvasCache[cKey] = document.createElement('canvas'); c.width = W; c.height = H;
        const g = c.getContext('2d');
        if (!g) { const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; if (tKey) { tx._rsShared = true; api._archTexCache[tKey] = tx; } return tx; }
        g.lineCap = 'round'; g.lineJoin = 'round';
        if (kind === 'plaster_timber') {
          g.fillStyle = opts.plaster || '#a39381'; g.fillRect(0, 0, W, H);
          const grime = g.createLinearGradient(0, 0, 0, H);
          grime.addColorStop(0, 'rgba(14,10,12,0.34)'); grime.addColorStop(0.22, 'rgba(14,10,12,0.0)');
          grime.addColorStop(0.68, 'rgba(18,12,10,0.06)'); grime.addColorStop(1, 'rgba(12,9,10,0.44)');
          g.fillStyle = grime; g.fillRect(0, 0, W, H);
          g.strokeStyle = 'rgba(12,9,14,0.48)'; g.lineWidth = 1.9;
          for (let i = 0; i < 28; i++) { const hx = ((i * 53) % (W - 36)) + 14, hy = ((i * 89) % (H - 36)) + 14; for (let t = 0; t < 3; t++) { g.beginPath(); g.moveTo(hx + t * 4.5, hy); g.lineTo(hx + t * 4.5 + 10, hy + 10); g.stroke(); } }
          g.strokeStyle = 'rgba(11,8,12,0.78)'; g.lineWidth = 2.0;
          for (let k = 0; k < 5; k++) { const cx = ((k * 67 + 28) % (W - 44)) + 20, cy = ((k * 83 + 22) % (H - 54)) + 18; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 12, cy + 16); g.lineTo(cx + 4, cy + 31); g.lineTo(cx + 18, cy + 44); g.stroke(); }
          const beam = opts.beam || '#3b281c', bw = Math.max(12, Math.round(W * 0.075)); g.fillStyle = beam;
          g.fillRect(0, 0, W, bw); g.fillRect(0, H - bw, W, bw); g.fillRect(0, Math.round(H * 0.5) - Math.round(bw * 0.5), W, bw);
          g.fillRect(0, 0, bw, H); g.fillRect(W - bw, 0, bw, H); g.fillRect(Math.round(W * 0.5) - Math.round(bw * 0.5), 0, bw, H);
          g.strokeStyle = beam; g.lineWidth = bw * 0.85; g.beginPath(); g.moveTo(bw, H * 0.5); g.lineTo(W * 0.5, bw); g.moveTo(W - bw, H * 0.5); g.lineTo(W * 0.5, bw); g.stroke();
          g.strokeStyle = '#0b090c'; g.lineWidth = 3.4;
          g.strokeRect(bw, bw, W * 0.5 - bw * 1.5, H * 0.5 - bw * 1.5); g.strokeRect(W * 0.5 + bw * 0.5, bw, W * 0.5 - bw * 1.5, H * 0.5 - bw * 1.5);
          g.strokeRect(bw, H * 0.5 + bw * 0.5, W * 0.5 - bw * 1.5, H * 0.5 - bw * 1.5); g.strokeRect(W * 0.5 + bw * 0.5, H * 0.5 + bw * 0.5, W * 0.5 - bw * 1.5, H * 0.5 - bw * 1.5);
          g.fillStyle = '#0b090c';
          [[bw * 0.5, bw * 0.5], [W * 0.5, bw * 0.5], [W - bw * 0.5, bw * 0.5], [bw * 0.5, H * 0.5], [W * 0.5, H * 0.5], [W - bw * 0.5, H * 0.5], [bw * 0.5, H - bw * 0.5], [W * 0.5, H - bw * 0.5], [W - bw * 0.5, H - bw * 0.5]].forEach(([rx, ry]) => { g.beginPath(); g.arc(rx, ry, 3.0, 0, Math.PI * 2); g.fill(); });
        } else if (kind === 'shingles') {
          const rows = 8, cols = 6, rw = W / cols, rh = H / rows, cA = opts.colA || '#5c3127', cB = opts.colB || '#4a261f';
          g.fillStyle = '#0b090c'; g.fillRect(0, 0, W, H);
          for (let r = 0; r < rows; r++) { const y = r * rh, off = (r % 2) * (rw * 0.5); for (let col = -1; col <= cols; col++) { const x = off + col * rw, shade = ((r * 5 + col * 3) & 3) === 0 ? '#3d221c' : ((r + col) % 2 === 0 ? cA : cB);
            g.fillStyle = shade; g.fillRect(x + 1.5, y + 1.5, rw - 3, rh - 3);
            g.fillStyle = 'rgba(245,212,176,0.18)'; g.fillRect(x + 2, y + 2, rw - 4, 2.2);
            g.fillStyle = 'rgba(10,7,10,0.34)'; g.fillRect(x + 2, y + rh - 5.5, rw - 4, 3.8);
            g.strokeStyle = '#0b090c'; g.lineWidth = 2.9; g.strokeRect(x + 1, y + 1, rw - 2, rh - 2);
            if (((r * 7 + col * 11) & 3) === 1) { g.strokeStyle = 'rgba(11,9,12,0.58)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x + rw * 0.35, y + rh - 2); g.lineTo(x + rw * 0.48, y + rh * 0.52); g.stroke(); } } }
        } else if (kind === 'awning') {
          const stripes = 8, sw = W / stripes, cA = opts.colA || '#9e3422', cB = opts.colB || '#d1c3ac';
          for (let i = 0; i < stripes; i++) { g.fillStyle = i % 2 === 0 ? cA : cB; g.fillRect(i * sw, 0, sw, H); g.strokeStyle = '#0b090c'; g.lineWidth = 3.0; g.beginPath(); g.moveTo(i * sw, 0); g.lineTo(i * sw, H); g.stroke(); }
          g.fillStyle = 'rgba(12,9,10,0.34)'; g.fillRect(0, H - 22, W, 22);
          g.strokeStyle = 'rgba(11,9,12,0.54)'; g.lineWidth = 1.7;
          for (let i = 0; i < stripes; i++) { g.beginPath(); g.moveTo(i * sw + sw * 0.5, 6); g.lineTo(i * sw + sw * 0.5, H - 16); g.stroke(); }
          g.strokeStyle = 'rgba(11,9,12,0.45)'; g.lineWidth = 1.5;
          for (let i = 0; i < stripes; i++) { const sx = i * sw + 6; g.beginPath(); g.moveTo(sx, H - 20); g.lineTo(sx + 8, H - 8); g.stroke(); }
          g.strokeStyle = '#0b090c'; g.lineWidth = 3.6; g.beginPath(); g.moveTo(0, H - 2); g.lineTo(W, H - 2); g.stroke();
        } else if (kind === 'woven_rug') {
          g.fillStyle = '#ddd5c8'; g.fillRect(0, 0, W, H);
          g.strokeStyle = 'rgba(14,10,16,0.16)'; g.lineWidth = 1.2;
          for (let y = 4; y < H; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
          g.strokeStyle = 'rgba(255,248,236,0.18)'; g.lineWidth = 1.0;
          for (let x = 4; x < W; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
          g.strokeStyle = 'rgba(12,9,14,0.34)'; g.lineWidth = 1.8;
          for (let x = 24; x < W - 16; x += 48) for (let y = 24; y < H - 16; y += 48) {
            g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 14, y); g.lineTo(x, y + 14); g.lineTo(x - 14, y); g.closePath(); g.stroke();
          }
          g.strokeStyle = 'rgba(222,188,116,0.52)'; g.lineWidth = 5.0; g.strokeRect(11, 11, W - 22, H - 22);
          g.strokeStyle = '#0b090c'; g.lineWidth = 3.2; g.strokeRect(4, 4, W - 8, H - 8);
          g.lineWidth = 2.0; g.strokeRect(18, 18, W - 36, H - 36);
          g.strokeStyle = 'rgba(11,8,14,0.44)'; g.lineWidth = 1.5;
          for (let i = 0; i < 20; i++) { const hx = ((i * 59) % (W - 44)) + 22, hy = ((i * 83) % (H - 44)) + 22; for (let t = 0; t < 3; t++) { g.beginPath(); g.moveTo(hx + t * 4, hy); g.lineTo(hx + t * 4 + 7, hy + 7); g.stroke(); } }
          g.strokeStyle = '#0b090c'; g.lineWidth = 2.0;
          [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22]].forEach(([cxR, cyR]) => { g.beginPath(); g.arc(cxR, cyR, 4.2, 0, Math.PI * 2); g.stroke(); });
        } else if (kind === 'felt_cloth') {
          g.fillStyle = '#d6dcd4'; g.fillRect(0, 0, W, H);
          g.strokeStyle = 'rgba(10,16,12,0.14)'; g.lineWidth = 1.1;
          for (let i = 0; i < W; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
          g.strokeStyle = 'rgba(10,8,12,0.42)'; g.lineWidth = 2.4; g.strokeRect(3, 3, W - 6, H - 6);
          g.strokeStyle = 'rgba(222,192,120,0.40)'; g.lineWidth = 2.0; g.strokeRect(10, 10, W - 20, H - 20);
          g.strokeStyle = 'rgba(11,9,14,0.38)'; g.lineWidth = 1.4;
          for (let i = 0; i < 24; i++) { const hx = ((i * 47) % (W - 32)) + 16, hy = ((i * 71) % (H - 32)) + 16; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + 8, hy + 6); g.stroke(); }
        }
      }
      const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 1;
      if (opts.repX || opts.repY) tx.repeat.set(opts.repX || 1, opts.repY || 1);
      if (tKey) { tx._rsShared = true; api._archTexCache[tKey] = tx; }
      return tx;
    };
  }
  if (typeof window.drawSeamlessWorldTerrainLayer === 'function' && !window.drawSeamlessWorldTerrainLayer._rs25dWrapped) {
    const origFn = window.drawSeamlessWorldTerrainLayer;
    const wrapped = function (theme, geo, vMinX, vMaxX, vMinY, vMaxY) {
      if (window.RS25D && window.RS25D.isReady()) {
        const cnv = (wrapped._cnv && wrapped._cnv.isConnected) ? wrapped._cnv : (wrapped._cnv = document.getElementById('stageCanvas'), wrapped._c2d = null, wrapped._cnv); const c2d = cnv ? (wrapped._c2d || (wrapped._c2d = cnv.getContext('2d'))) : null;
        const _tClr0 = performance.now();
        if (c2d && cnv) { c2d.save(); c2d.setTransform(1, 0, 0, 1, 0, 0); c2d.clearRect(0, 0, cnv.width, cnv.height); c2d.restore(); }
        const _tR25d0 = performance.now();
        window.RS25D.renderFrame(typeof state !== 'undefined' ? state : null, theme, geo);
        const _fpW = window._rsFramePhaseMs || (window._rsFramePhaseMs = { stageJsMs: 0, hooksMs: 0, glRenderMs: 0, terrain25dMs: 0, queueMs: 0 });
        _fpW.clr2dMs = +(_tR25d0 - _tClr0).toFixed(2);
        _fpW.r25dMs = +(performance.now() - _tR25d0).toFixed(2);
        _fpW.cnvPx = cnv ? (cnv.width + 'x' + cnv.height) : 'none';
        const trf = wrapped._trf || (wrapped._trf = { tick: 0, groundDrawn: true, groundProps: [], tallProps: [], nextIdx: 0 }); trf.tick = typeof animTick !== 'undefined' ? animTick : 0; trf.groundProps.length = 0; trf.tallProps.length = 0; trf.nextIdx = 0; window._townRenderFrameState = trf; return;
      }
      return origFn.apply(this, arguments);
    };
    wrapped._rs25dWrapped = true; window.drawSeamlessWorldTerrainLayer = wrapped;
  }
}

  api.makeSmoothOutlineMesh = makeSmoothOutlineMesh;
  api.applyBorderlandsShader = applyBorderlandsShader;
  api.makeGrainTex = makeGrainTex;

  api.init = function () {
    if (api.ready || typeof THREE === 'undefined') return api.ready;
    const wrap = document.getElementById('stageCanvasWrap');
    const c2d = document.getElementById('stageCanvas');
    if (!wrap || !c2d) return false;

    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, stencil: false, powerPreference: 'default', preserveDrawingBuffer: false }); } catch (e) { return false; }
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputEncoding = THREE.sRGBEncoding;
    api._rsFastRendererSwapped = true;

    const el = renderer.domElement;
    el.id = 'stage3dCanvas';
    el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block;';
    c2d.style.position = 'relative';
    c2d.style.zIndex = '1';
    c2d.style.background = 'transparent';
    wrap.insertBefore(el, c2d);
    const markContextRestored = () => {
      api._contextLost = false;
      api._lastW = 0;
      api._lastH = 0;
      if (window.RS25D_MAP) { window.RS25D_MAP._lastKey = ''; window.RS25D_MAP._lastFastFloorKey = ''; }
      if (window.RS25D_PROPS) { window.RS25D_PROPS._lastKey = ''; }
      try {
        if (api.renderer && typeof api.renderer.setSize === 'function') {
          const w = api._cachedWrapW || api._lastW || 800, h = api._cachedWrapH || api._lastH || 420;
          api.renderer.setSize(w, h, false);
        }
        if (typeof state !== 'undefined' && state && state.charCreated && typeof renderStageCanvas === 'function') {
          window._rsWarmupFrameDrawn = false;
          renderStageCanvas(performance.now());
        }
      } catch (e) {}
    };
    el.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      api._contextLost = true;
      setTimeout(() => {
        if (api._contextLost && !api._gpuDisposed && api.renderer && typeof api.renderer.getContext === 'function') {
          const gl = api.renderer.getContext();
          if (gl && typeof gl.isContextLost === 'function' && !gl.isContextLost()) {
            markContextRestored();
          }
        }
      }, 1200);
    }, false);
    el.addEventListener('webglcontextrestored', markContextRestored, false);
    api.recoverContext = () => {
      if (api._gpuDisposed) return false;
      if (api.renderer && typeof api.renderer.getContext === 'function') {
        const gl = api.renderer.getContext();
        if (gl && typeof gl.isContextLost === 'function' && !gl.isContextLost()) {
          markContextRestored();
          return true;
        }
      }
      return false;
    };
    api.disposeGpu = function () {
      if (api._gpuDisposed) return;
      api._gpuDisposed = true;
      api._contextLost = true;
      try { if (api._wrapResizeObs) { api._wrapResizeObs.disconnect(); api._wrapResizeObs = null; } } catch (e) {}
      try {
        if (api.scene) {
          api.scene.traverse((obj) => {
            if (obj && obj.geometry && typeof obj.geometry.dispose === 'function') { try { obj.geometry.dispose(); } catch (_) {} }
            const mats = obj && obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
            for (const m of mats) {
              if (!m) continue;
              if (m.map && typeof m.map.dispose === 'function') { try { m.map.dispose(); } catch (_) {} }
              if (m.emissiveMap && typeof m.emissiveMap.dispose === 'function') { try { m.emissiveMap.dispose(); } catch (_) {} }
              if (typeof m.dispose === 'function') { try { m.dispose(); } catch (_) {} }
            }
          });
        }
      } catch (e) {}
      try {
        if (api.renderer) {
          if (typeof api.renderer.forceContextLoss === 'function') api.renderer.forceContextLoss();
          if (typeof api.renderer.dispose === 'function') api.renderer.dispose();
        }
      } catch (e) {}
    };
    if (!api._unloadHookInstalled) {
      api._unloadHookInstalled = true;
      window.addEventListener('pagehide', () => api.disposeGpu(), { once: true });
      window.addEventListener('beforeunload', () => api.disposeGpu(), { once: true });
    }

    if (!document.getElementById('rs25dVig')) {
      const vig = document.createElement('div');
      vig.id = 'rs25dVig';
      vig.style.cssText = 'position:absolute;inset:0;z-index:2;pointer-events:none;background:radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 54%, rgba(3,2,6,0.62) 100%);';
      wrap.appendChild(vig);
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07060b);
    scene.fog = new THREE.FogExp2(0x07060b, 0.024);

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 140);
    api.clayBump = makeGrainTex(128, 128, 44, 0); api.clayBump.repeat.set(2, 2); api.clayBump._rsShared = true;
    api.stoneTexList = [1, 2, 3, 4].map(n => { const tx = makeGrainTex(128, 136, 26, n); tx.anisotropy = 1; tx._rsShared = true; return tx; });

    const hemi = new THREE.HemisphereLight(0x6e85ad, 0x160f0c, 0.45);
    const keyLight = new THREE.DirectionalLight(0xfae6c8, 1.38);
    keyLight.position.set(8, 15, 11); keyLight.castShadow = false;
    const rimLight = new THREE.DirectionalLight(0x5fa6f5, 0.88);
    rimLight.position.set(-10, 7, -11);
    scene.add(hemi, keyLight, keyLight.target, rimLight);

    const worldRoot = new THREE.Group();
    const slabGrid = new THREE.Group();
    const propGroup = new THREE.Group();
    const entityRoot = new THREE.Group();
    const heroGroup = new THREE.Group();
    worldRoot.add(slabGrid, propGroup, entityRoot, heroGroup);
    scene.add(worldRoot);

    const mortar = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x07060b, roughness: 0.98 }));
    mortar.rotation.x = -Math.PI * 0.5; mortar.position.y = -0.04; mortar.receiveShadow = true;
    slabGrid.add(mortar);

    const slabShape = new THREE.Shape();
    slabShape.moveTo(-0.91, -0.91); slabShape.lineTo(0.91, -0.91); slabShape.lineTo(0.91, 0.91); slabShape.lineTo(-0.91, 0.91); slabShape.closePath();
    const slabGeo = new THREE.ExtrudeGeometry(slabShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.036, bevelSize: 0.048, bevelSegments: 2 });
    slabGeo.rotateX(Math.PI * 0.5);
    const floorMats = [0x24222c, 0x2b2834, 0x201e27, 0x2f2c38].map((c, idx) => applyBorderlandsShader(new THREE.MeshStandardMaterial({
      color: c, map: api.stoneTexList[idx], bumpMap: api.stoneTexList[idx], bumpScale: 0.028, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.14
    }), { hatch: 0.55, crease: 0.25, cel: 0.55, rim: 0.12, wrap: 0.06 }));
    const pebbleGeo = new THREE.DodecahedronGeometry(0.055, 0);
    const pebbleMat = applyBorderlandsShader(new THREE.MeshStandardMaterial({ color: 0x3b3746, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.18 }), { hatch: 0.5, crease: 0.5 });

    for (let gx = -9; gx <= 9; gx++) for (let gz = -7; gz <= 7; gz++) {
      const hHash = Math.abs((gx * 37 + gz * 19) ^ (gx * 13 + gz * 7));
      const m = new THREE.Mesh(slabGeo, floorMats[hHash % floorMats.length]);
      m.position.set(gx * TILE_WORLD_SIZE, -(hHash % 3) * 0.008, gz * TILE_WORLD_SIZE);
      m.rotation.y = (hHash % 4) * Math.PI * 0.5;
      m.receiveShadow = true; slabGrid.add(m);
      if ((hHash % 5) === 0 && (Math.abs(gx) + Math.abs(gz) > 1)) {
        const pb = new THREE.Mesh(pebbleGeo, pebbleMat);
        pb.position.set(gx * TILE_WORLD_SIZE + ((hHash % 7) - 3) * 0.24, 0.015, gz * TILE_WORLD_SIZE + (((hHash >> 2) % 7) - 3) * 0.24);
        pb.scale.set(1.3, 0.5, 0.9); pb.rotation.y = hHash; pb.castShadow = pb.receiveShadow = true;
        pb.add(makeSmoothOutlineMesh(pebbleGeo, 0.012)); slabGrid.add(pb);
      }
    }

    const trimStone = applyBorderlandsShader(new THREE.MeshStandardMaterial({ color: 0x34303e, map: api.stoneTexList[1], bumpMap: api.stoneTexList[1], bumpScale: 0.03, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.14 }), { hatch: 0.65, crease: 0.45 });
    const addPillar = (px, pz, h) => {
      const p = new THREE.Group(); p.position.set(px, 0, pz);
      const addPart = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; m.add(makeSmoothOutlineMesh(geo, 0.022)); p.add(m); };
      addPart(new THREE.BoxGeometry(1.32, 0.28, 1.32), trimStone, 0.14);
      addPart(new THREE.BoxGeometry(0.92, h, 0.92), floorMats[1], 0.28 + h * 0.5);
      addPart(new THREE.BoxGeometry(1.22, 0.22, 1.22), trimStone, 0.28 + h + 0.11);
      propGroup.add(p);
    };
    addPillar(-6, -4, 2.0); addPillar(6, -4, 1.7); addPillar(-6, 4, 1.1);

    const brazier = new THREE.Group(); brazier.position.set(3.2, 0, -2.0);
    const bStandGeo = new THREE.LatheGeometry([new THREE.Vector2(0.01,0),new THREE.Vector2(0.46,0),new THREE.Vector2(0.34,0.22),new THREE.Vector2(0.42,0.52),new THREE.Vector2(0.32,0.52),new THREE.Vector2(0.01,0.38)], 12);
    const bStand = new THREE.Mesh(bStandGeo, applyBorderlandsShader(new THREE.MeshStandardMaterial({ color: 0x2a262e, roughness: 0.96, metalness: 0.0 }), { hatch: 0.65, crease: 0.6 }));
    bStand.castShadow = bStand.receiveShadow = true; bStand.add(makeSmoothOutlineMesh(bStandGeo, 0.018));
    const bEmberGeo = new THREE.ConeGeometry(0.24, 0.58, 7);
    const bEmber = new THREE.Mesh(bEmberGeo, new THREE.MeshBasicMaterial({ color: 0xff701a })); bEmber.position.y = 0.72;
    bEmber.add(makeSmoothOutlineMesh(bEmberGeo, 0.016));
    const bCore = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 6), new THREE.MeshBasicMaterial({ color: 0xffe066 })); bCore.position.y = 0.68;
    const torchLight = new THREE.PointLight(0xff842b, 3.2, 12.0, 1.45); torchLight.position.set(3.2, 1.25, -2.0);
    brazier.add(bStand, bEmber, bCore); propGroup.add(brazier, torchLight);

    const obelisk = new THREE.Group(); obelisk.position.set(-3.2, 0, -2.0);
    const obBaseGeo = new THREE.CylinderGeometry(0.46, 0.58, 0.22, 6);
    const obBase = new THREE.Mesh(obBaseGeo, trimStone); obBase.position.y = 0.11; obBase.castShadow = obBase.receiveShadow = true; obBase.add(makeSmoothOutlineMesh(obBaseGeo, 0.018));
    const runeFaceTex = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
      if (!g) { const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding; return tx; }
      g.fillStyle = '#191d28'; g.fillRect(0, 0, 128, 256);
      g.strokeStyle = '#07060a'; g.lineWidth = 8; g.strokeRect(4, 4, 120, 248);
      g.strokeStyle = '#48d4ff'; g.lineWidth = 8; g.lineCap = 'round'; g.shadowColor = '#38bdf8'; g.shadowBlur = 12;
      g.beginPath(); g.moveTo(64, 46); g.lineTo(64, 210); g.moveTo(64, 62); g.lineTo(98, 106); g.lineTo(64, 146); g.moveTo(32, 118); g.lineTo(64, 152); g.stroke();
      const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding; return tx;
    })();
    const runeGeo = new THREE.CylinderGeometry(0.16, 0.34, 1.24, 5);
    const runeStone = new THREE.Mesh(runeGeo, applyBorderlandsShader(new THREE.MeshStandardMaterial({ map: runeFaceTex, emissiveMap: runeFaceTex, emissive: 0x38bdf8, emissiveIntensity: 1.35, roughness: 0.96, metalness: 0.0 }), { hatch: 0.55, crease: 0.5 }));
    runeStone.position.y = 0.84; runeStone.castShadow = true; runeStone.add(makeSmoothOutlineMesh(runeGeo, 0.020));
    const runeLight = new THREE.PointLight(0x38bdf8, 1.85, 8.5, 1.5); runeLight.position.set(-3.2, 1.05, -2.0);
    obelisk.add(obBase, runeStone); propGroup.add(obelisk, runeLight);

    api.scene = scene; api.camera = camera; api.renderer = renderer;
    api.worldRoot = worldRoot; api.heroGroup = heroGroup; api.entityRoot = entityRoot;
    api._floorMats = floorMats; api._trimMat = trimStone;
    api._hemiLight = hemi; api._keyLight = keyLight; api._rimLight = rimLight;
    api._slabGrid = slabGrid; api._propGroup = propGroup;
    api._bEmber = bEmber; api._bCore = bCore; api._torchLight = torchLight; api._runeStone = runeStone;
    api.ready = true;

    const r = wrap.getBoundingClientRect();
    api._cachedWrapW = Math.max(1, Math.round(r.width));
    api._cachedWrapH = Math.max(1, Math.round(r.height));
    if (typeof ResizeObserver !== 'undefined' && !api._wrapResizeObs) {
      api._wrapResizeObs = new ResizeObserver((entries) => {
        const cr = entries[0]?.contentRect;
        if (cr && cr.width > 0 && cr.height > 0) {
          api._cachedWrapW = Math.max(1, Math.round(cr.width));
          api._cachedWrapH = Math.max(1, Math.round(cr.height));
        }
      });
      api._wrapResizeObs.observe(wrap);
    }
    api.resize(api._cachedWrapW, api._cachedWrapH);
    hookStageTerrain();
    return true;
  };

  api.resize = function (w, h, zoomVal) {
    if (!api.isReady()) return;
    const rw = Math.max(1, Math.round(Number(w) || api._lastW || 800));
    const rh = Math.max(1, Math.round(Number(h) || api._lastH || 420));
    const z = (Number.isFinite(zoomVal) && zoomVal > 0) ? zoomVal : (api._lastZoom > 0 ? api._lastZoom : 1.0);
    if (rw !== api._lastW || rh !== api._lastH) {
      const _pxBudget = 380000, _area = Math.max(1, rw * rh);
      const _rsScale = _area > _pxBudget ? Math.max(0.60, Math.min(1, Math.sqrt(_pxBudget / _area))) : 1;
      if (typeof api.renderer.setPixelRatio === 'function') api.renderer.setPixelRatio(_rsScale);
      api.renderer.setSize(rw, rh, false);
      api._lastW = rw; api._lastH = rh;
    }
    if (api.camera.isPerspectiveCamera) {
      api.camera.aspect = rw / rh;
    } else {
      const pxPerUnit = (56 / PROJ_CHAR_H) * z;
      const hw = (rw / pxPerUnit) * 0.5, hh = (rh / pxPerUnit) * 0.5;
      api.camera.left = -hw; api.camera.right = hw; api.camera.top = hh; api.camera.bottom = -hh;
    }
    api.camera.updateProjectionMatrix();
    api._lastZoom = z;
  };

  api.syncBiomePalette = function (st) {
    const mode = st?.stage?.mode || 'home';
    const bio = mode === 'calderon' ? 'calderon' : (st?.stage?.estateBiome || st?.identity?.biome || 'whitecrag');
    const key = BIOME_PALETTES[bio] ? bio : 'calderon';
    if (key === api._lastBiomeKey) return;
    api._lastBiomeKey = key;
    const p = BIOME_PALETTES[key];
    api.scene.background.setHex(p.bg);
    api.scene.fog.color.setHex(p.fog);
    api._floorMats.forEach((m, i) => m.color.setHex(p.slabs[i % p.slabs.length]));
    if (api._trimMat) api._trimMat.color.setHex(p.trim);
    if (api._hemiLight) { api._hemiLight.color.setHex(p.hemiSky); api._hemiLight.groundColor.setHex(p.hemiGnd); }
    if (api._keyLight) api._keyLight.color.setHex(p.key);
    if (api._rimLight) api._rimLight.color.setHex(p.rim);
  };

  api.renderFrame = function (st, theme, geo) {
    if (!api.isReady() || api._gpuDisposed) return;
    if (api._contextLost && typeof api.recoverContext === 'function') api.recoverContext();
    if (api._contextLost) return;
    if (typeof document !== 'undefined' && document.hidden && !window.__hansPlaytestBackup && window._rsWarmupFrameDrawn) return;
    api._lastRenderAt = performance.now();
    hookStageTerrain();
    api.syncBiomePalette(st);

    const rawZ = Number(st?.stage?.zoom || window._stageZoom || 1.0);
    const zoom = Math.max(0.55, Math.min(3.5, Number.isFinite(rawZ) ? rawZ : 1.0));
    const nw = api._cachedWrapW || api._lastW || 800, nh = api._cachedWrapH || api._lastH || 420;
    if (nw !== api._lastW || nh !== api._lastH || Math.abs(zoom - api._lastZoom) > 0.005) api.resize(nw, nh, zoom);

    const pt = st?.stage?.playerTile || { x: 4, y: 3 };
    const ptx = Number(pt.x), ptz = Number(pt.y);
    const wx = (Number.isFinite(ptx) ? ptx : 0) * TILE_WORLD_SIZE;
    const wz = (Number.isFinite(ptz) ? ptz : 0) * TILE_WORLD_SIZE;
    const gx = Math.round(wx / TILE_WORLD_SIZE) * TILE_WORLD_SIZE;
    const gz = Math.round(wz / TILE_WORLD_SIZE) * TILE_WORLD_SIZE;
    if (gx !== api._lastGridX || gz !== api._lastGridZ) {
      api._slabGrid.position.set(gx, 0, gz);
      api._lastGridX = gx; api._lastGridZ = gz;
    }
    api._propGroup.position.set(Math.floor(wx / 16) * 16 + 8, 0, Math.floor(wz / 16) * 16 + 8);
    api.heroGroup.position.set(wx, 0, wz);

    const now = performance.now();
    if (api._propGroup && api._propGroup.visible && api._bEmber && api._bCore && api._torchLight) {
      const flk = 1 + Math.sin(now * 0.017) * 0.14 + Math.cos(now * 0.029) * 0.09;
      api._bEmber.scale.set(1, flk, 1); api._bCore.scale.set(1, flk * 0.95, 1);
      api._torchLight.intensity = 2.9 + Math.sin(now * 0.019) * 0.45;
    }
    if (api._propGroup && api._propGroup.visible && api._runeStone) api._runeStone.position.y = 0.84 + Math.sin(now * 0.0025) * 0.06;

    api._keyLight.position.set(wx + 8, 15, wz + 11);
    api._keyLight.target.position.set(wx, 0, wz);
    api.camera.position.set(wx, 10.6, wz + 15.8);
    api.camera.lookAt(wx, 0.56, wz);

    const _tH0 = performance.now();
    for (let i = 0; i < api._onRenderHooks.length; i++) {
      try { api._onRenderHooks[i](st, now, wx, wz); } catch (e) {}
    }
    const _hOv = window._hansCamOverride;
    let _savedRoofs = null;
    if (_hOv && _hOv.active) {
      const _tw = (_hOv.gx != null && _hOv.gy != null)
        ? (typeof api.tileToWorld === 'function' ? api.tileToWorld(_hOv.gx, _hOv.gy) : { x: _hOv.gx * 2.0, z: _hOv.gy * 3.5901 })
        : { x: wx, z: wz };
      const _lookY = Number.isFinite(_hOv.lookY) ? Number(_hOv.lookY) : 0.2;
      const _alt = Math.max(2, Math.min(260, Number(_hOv.alt) || 95));
      let _offX = Number.isFinite(_hOv.tiltX) ? Number(_hOv.tiltX) : 0;
      let _offZ = Number.isFinite(_hOv.tiltZ) ? Number(_hOv.tiltZ) : 0.6;
      if (Number.isFinite(_hOv.yaw)) {
        const _dist = Math.max(0.4, Number(_hOv.dist) || Math.hypot(_offX, _offZ) || 18);
        const _rad = Number(_hOv.yaw) * (Math.PI / 180);
        _offX = Math.sin(_rad) * _dist;
        _offZ = Math.cos(_rad) * _dist;
      }
      api.camera.position.set(_tw.x + _offX, _alt, _tw.z + _offZ);
      api.camera.lookAt(_tw.x, _lookY, _tw.z);
      if (_hOv.hideRoofs && window.RS25D_MAP && Array.isArray(window.RS25D_MAP._calderonSectorRoofs)) {
        _savedRoofs = window.RS25D_MAP._calderonSectorRoofs.map(sr => [sr, sr?.roofG ? sr.roofG.visible : true]);
        window.RS25D_MAP._calderonSectorRoofs.forEach(sr => { if (sr?.roofG) sr.roofG.visible = false; });
      }
    }
    const _tG0 = performance.now();
    api.renderer.render(api.scene, api.camera);
    if (_savedRoofs) {
      _savedRoofs.forEach(([sr, vis]) => { if (sr?.roofG) sr.roofG.visible = vis; });
    }
    const _tG1 = performance.now();
    const _fp = window._rsFramePhaseMs || (window._rsFramePhaseMs = { stageJsMs: 0, hooksMs: 0, glRenderMs: 0 });
    _fp.hooksMs = +(_tG0 - _tH0).toFixed(2);
    _fp.glRenderMs = +(_tG1 - _tG0).toFixed(2);
  };

  window.RS25D = api;
  api.init();
})();
