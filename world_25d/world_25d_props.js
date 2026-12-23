(function () {
  if (window.RS25D_PROPS && window.RS25D_PROPS._v1) return;

  const props = {
    _v1: true,
    ready: false,
    group: null,
    pool: new Map(),
    seenThisFrame: new Set(),
    animNodes: []
  };

function classifyProp(kind, obj) {
  const k = String(kind || '').toLowerCase(), act = String(obj?.act || '').toLowerCase(), id = String(obj?.id || '').toLowerCase();
  const bType = String(obj?.buildingType || '').toLowerCase(), all = k + ' ' + act + ' ' + id + ' ' + bType;
  if (k === 'building_sign' || k === 'signpost' || all.includes('building_sign')) return 'signpost';
  if (k === 'rooftop_obs' || k === 'agility_obs') return 'rooftop_obs';
  if (k === 'roulette_table' || all.includes('roulette_table')) return 'roulette_table';
  if (k === 'blackjack_table' || all.includes('blackjack_table')) return 'blackjack_table';
  if (k === 'poker_table' || all.includes('poker_table')) return 'poker_table';
  if (k === 'lodge_seat' || all.includes('lodge_seat')) return 'lodge_seat';
  if (k === 'artisan_station' || all.includes('artisan_station')) return 'artisan_station';
  if (k === 'crypt_stairs' || all.includes('crypt_stairs')) return 'crypt_stairs';
  if (bType === 'basilica' || k === 'basilica' || all.includes('basilica')) return 'basilica';
  if (bType === 'pub' || k === 'pub' || all.includes('tavern') || all.includes('pub_hall')) return 'pub';
  if (bType === 'brothel' || k === 'brothel' || all.includes('brothel') || all.includes('velvet')) return 'brothel';
  if (bType === 'bank_hall' || k === 'bank_hall' || (obj?.walkIn && all.includes('bank'))) return 'bank_hall';
  if (k === 'house' || id === 'house') return 'house';
  if (k === 'guild_door' || k === 'guild_hall' || all.includes('guild')) return 'guild_hall';
  if (k.includes('gate') || k === 'arena_gate' || k === 'sewer_sanctuary') return 'gate';
  if (all.includes('wayshrine') || all.includes('siphoning') || all.includes('altar') || all.includes('prayer') || k === 'ge' || id === 'ge') return 'obelisk';
  if (act === 'mining' || k.includes('mining') || k.includes('ore')) return 'mining';
  if (act === 'woodcutting' || k.includes('wood') || k.includes('tree')) return 'woodcutting';
  if (act === 'fishing' || k.includes('fish')) return 'fishing';
  if (act === 'smithing' || act === 'cooking' || act === 'firemaking' || all.includes('forge') || all.includes('anvil') || all.includes('furnace') || all.includes('fire')) return 'forge';
  if (act === 'thieving' || all.includes('berth') || all.includes('bank') || all.includes('chest') || all.includes('vault') || all.includes('crate') || all.includes('stall')) return 'chest';
  if (all.includes('sewer') || all.includes('portal') || all.includes('abyss') || all.includes('dungeon') || all.includes('rift')) return 'portal';
  return 'pedestal';
}

function makePropMesh(arch, hTier, obj = {}) {
  const api = window.RS25D, rig = window.RS25D_RIG, mp = window.RS25D_MAP;
  const g = new THREE.Group();
  g.userData._rsOwner = 'prop:' + String(arch || 'unknown') + (obj && obj.id ? ':' + String(obj.id) : '');
  if (!api || !rig) return g;
  const fgLayers = window._rsForgeManifest && window._rsForgeManifest.layers;
  const isScenic = ['obelisk', 'mining', 'woodcutting', 'fishing', 'forge', 'chest', 'pedestal'].includes(arch);
  const fgProp = fgLayers && (fgLayers['stage_prop_' + arch] || (isScenic ? fgLayers.stage_prop : null));
  if (fgProp && fgProp.path) {
    const loader = props._texLoader || (props._texLoader = new THREE.TextureLoader());
    const cache = props._texCache || (props._texCache = {});
    const url = fgProp.path + '?v=' + (fgProp.updatedAt || 1);
    let tex = cache[url];
    if (!tex) {
      tex = loader.load(url, undefined, undefined, () => { delete cache[url]; });
      tex.encoding = THREE.sRGBEncoding;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex._rsShared = true;
      cache[url] = tex;
    }
    const w = arch === 'obelisk' ? 1.85 : 1.55, h = arch === 'obelisk' ? 2.25 : 1.70;
    const pGeo = new THREE.PlaneGeometry(w, h); pGeo.userData._rsOwned = true;
    const pMat = new THREE.MeshToonMaterial({ map: tex, transparent: true, alphaTest: 0.20, side: THREE.DoubleSide, emissive: new THREE.Color(0x221d2a), emissiveIntensity: 0.24 }); pMat._rsOwnedMat = true;
    const plane = new THREE.Mesh(pGeo, pMat);
    plane.position.set(0, h * 0.5, 0);
    plane.castShadow = false;
    plane.receiveShadow = false;
    if (!props._shadGeo) { props._shadGeo = new THREE.CircleGeometry(1, 16); props._shadGeo.userData._rsShared = true; }
    if (!props._shadMat) { props._shadMat = new THREE.MeshBasicMaterial({ color: 0x07050a, transparent: true, opacity: 0.36, depthWrite: false }); props._shadMat._rsShared = true; }
    const sGeo = props._shadGeo, sMat = props._shadMat;
    const shad = new THREE.Mesh(sGeo, sMat);
    shad.scale.setScalar(w * 0.42);
    shad.rotation.x = -Math.PI * 0.5; shad.position.y = 0.02; shad.renderOrder = 1;
    g.add(shad, plane);
    g.userData._forgeBillboard = plane;
    return g;
  }
  const mk = (col, o = {}) => rig.makeInkMat(Object.assign({ color: col, rough: 1.0, metal: 0.0 }, o));
  const addTo = (p, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, ow = 0.022) => rig.addG(p, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz, ow);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, ow = 0.022) => addTo(g, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz, ow);
  const stTex = Array.isArray(api.stoneTexList) ? api.stoneTexList : [];
  const mStone = mk(0x6c656c, { map: stTex[1] || null, crease: 0.66 }), mAshlar = mk(0x56525c, { map: stTex[2] || null, crease: 0.68 }), mDark = mk(0x1c1822, { crease: 0.66 });
  const mWood = mk(0x7c5434, { map: mp?.dockTex || stTex[3] || null, crease: 0.56 }), mBeam = mk(0x4a311e, { map: mp?.dockTex || stTex[3] || null, crease: 0.62 }), mPlast = mk(0xbfb09a, { map: stTex[0] || null, crease: 0.44 });
  const mRoof = mk(0x6e342c, { map: stTex[2] || null, crease: 0.58 }), mSlate = mk(0x38445a, { map: stTex[1] || null, crease: 0.58 }), mCrimson = mk(0x7c1f32, { map: stTex[0] || null, crease: 0.50 });
  const _rugTex = typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex('woven_rug', { repX: 2, repY: 4 }) : (stTex[0] || null);
  const _feltTex = typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex('felt_cloth', { repX: 3, repY: 3 }) : (stTex[0] || null);
  const mFelt = mk(0x1d5e37, { map: _feltTex, crease: 0.52 }), mTrim = mk(0xd4a446, { crease: 0.52 }), mCyan = mk(0x58d8ff, { rough: 0.96, metal: 0.0, crease: 0.34 }), mAmber = mk(0xffd248, { rough: 0.96, metal: 0.0, crease: 0.34 });
  const mRose = mk(0xff5c98, { rough: 0.96, metal: 0.0, crease: 0.34 }), mViolet = mk(0xc084fc, { rough: 0.96, metal: 0.0, crease: 0.34 }), mEmerald = mk(0x34d399, { rough: 0.96, metal: 0.0, crease: 0.34 });
  const WALKIN_SPECS = {
    guild_hall: { wT: 6.8, dT: 4.4, wH: 3.15, doorW: 2.3, wallM: mStone, roofM: mSlate, rugHex: 0x7c2828, crestHex: 0xffd248 },
    basilica: { wT: 11.2, dT: 7.4, wH: 4.15, doorW: 3.0, wallM: mAshlar, roofM: mSlate, rugHex: 0x6e1a2c, crestHex: 0x7dd3fc },
    pub: { wT: 7.6, dT: 5.0, wH: 3.05, doorW: 2.3, wallM: mPlast, roofM: mRoof, rugHex: 0x6b4423, crestHex: 0xffb840 },
    brothel: { wT: 7.4, dT: 4.8, wH: 3.15, doorW: 2.3, wallM: mPlast, roofM: mCrimson, rugHex: 0x881337, crestHex: 0xff5c98 },
    bank_hall: { wT: 7.2, dT: 4.8, wH: 3.20, doorW: 2.3, wallM: mAshlar, roofM: mSlate, rugHex: 0x1e3a5f, crestHex: 0xfacc15 }
  };
  if (WALKIN_SPECS[arch]) {
    const sp = WALKIN_SPECS[arch], isMega = Number(obj.wTiles) >= 24;
    const W = (Number(obj.wTiles) || sp.wT) * 2.0, D = (Number(obj.dTiles) || sp.dT) * 3.59, H = isMega ? sp.wH * 1.42 : sp.wH;
    const hW = W * 0.5, hD = D * 0.5, th = isMega ? 0.68 : 0.46, dHW = Math.min(hW - 1.4, isMega ? 4.8 : sp.doorW * 1.05);
    const floorG = new THREE.Group(), roofG = new THREE.Group();
    const _walkKey = String(arch || 'walkin') + (obj && obj.id ? ':' + String(obj.id) : '');
    floorG.userData._rsOwner = 'cutaway_floor:' + _walkKey;
    roofG.userData._rsOwner = 'cutaway_roof:' + _walkKey;
    g.add(floorG, roofG);
    addTo(floorG, new THREE.BoxGeometry(W + 0.45, 0.18, D + 0.45), mDark, 0, 0.09, 0, 0, 0, 0, 1, 1, 1, 0.024);
    addTo(floorG, new THREE.BoxGeometry(W - 0.12, 0.08, D - 0.12), (arch === 'pub' || obj.subKind === 'slayer_pub_megahall') ? mWood : mStone, 0, 0.20, 0, 0, 0, 0, 1, 1, 1, 0.016);
    addTo(floorG, new THREE.BoxGeometry(Math.min(W * 0.36, isMega ? 9.6 : 3.6), 0.05, D * 0.78), mk(sp.rugHex, { map: _rugTex, crease: 0.52 }), 0, 0.268, 0.2, 0, 0, 0, 1, 1, 1, 0.012);
    addTo(floorG, new THREE.BoxGeometry(W, H, th), sp.wallM, 0, H * 0.5 + 0.16, -hD + th * 0.5, 0, 0, 0, 1, 1, 1, 0.026);
    addTo(floorG, new THREE.BoxGeometry(W + 0.16, 0.24, th + 0.16), mDark, 0, H + 0.24, -hD + th * 0.5, 0, 0, 0, 1, 1, 1, 0.020);
    [-1, 1].forEach(sx => {
      addTo(floorG, new THREE.BoxGeometry(th, H * 0.82, D), sp.wallM, sx * (hW - th * 0.5), H * 0.41 + 0.16, 0, 0, 0, 0, 1, 1, 1, 0.026);
      addTo(floorG, new THREE.BoxGeometry(th + 0.14, 0.22, D + 0.12), mDark, sx * (hW - th * 0.5), H * 0.82 + 0.24, 0, 0, 0, 0, 1, 1, 1, 0.018);
      const fw = hW - dHW;
      if (fw > 0.35) {
        const fx = sx * (dHW + fw * 0.5);
        addTo(floorG, new THREE.BoxGeometry(fw, 0.92, th), sp.wallM, fx, 0.62, hD - th * 0.5, 0, 0, 0, 1, 1, 1, 0.022);
        addTo(floorG, new THREE.BoxGeometry(fw + 0.10, 0.18, th + 0.12), mDark, fx, 1.10, hD - th * 0.5, 0, 0, 0, 1, 1, 1, 0.016);
        addTo(roofG, new THREE.BoxGeometry(fw, H - 0.88, th), sp.wallM, fx, 1.04 + (H - 0.88) * 0.5, hD - th * 0.5, 0, 0, 0, 1, 1, 1, 0.024);
        addTo(roofG, new THREE.BoxGeometry(Math.min(1.4, fw * 0.48), 0.92, th + 0.14), arch === 'brothel' ? mRose : mAmber, fx, 2.25, hD - th * 0.5, 0, 0, 0, 1, 1, 1, 0.014);
      }
      addTo(floorG, new THREE.BoxGeometry(0.48, 2.75, 0.56), mBeam, sx * dHW, 1.52, hD - th * 0.45, 0, 0, 0, 1, 1, 1, 0.020);
    });
    addTo(roofG, new THREE.BoxGeometry(dHW * 2 + 0.8, 0.76, th + 0.16), mBeam, 0, H - 0.18, hD - th * 0.5, 0, 0, 0, 1, 1, 1, 0.022);
    addTo(roofG, new THREE.OctahedronGeometry(0.42, 0), mk(sp.crestHex, { rough: 0.96, metal: 0.0, crease: 0.34 }), 0, H + 0.28, hD + 0.18, 0, 0, 0, 1, 1.25, 0.55, 0.016);
    const rH = arch === 'basilica' ? (isMega ? 3.85 : 2.85) : (isMega ? 2.95 : 2.05);
    addTo(roofG, new THREE.ConeGeometry(1.0, rH, 4), sp.roofM, 0, H + 0.22 + rH * 0.5, 0, 0, Math.PI * 0.25, 0, W * 0.76, 1, D * 0.76, 0.030);
    addTo(roofG, new THREE.BoxGeometry(W * 0.96, 0.24, 0.36), mBeam, 0, H + 0.18 + rH, 0, 0, 0, 0, 1, 1, 1, 0.020);
    if (arch === 'basilica') {
      [-1, 1].forEach(sx => {
        addTo(roofG, new THREE.BoxGeometry(2.6, 3.0, 2.6), mAshlar, sx * (hW - 1.6), H + 1.5, hD - 1.6, 0, 0, 0, 1, 1, 1, 0.026);
        addTo(roofG, new THREE.ConeGeometry(1.85, 2.8, 4), mSlate, sx * (hW - 1.6), H + 4.4, hD - 1.6, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.026);
        [-0.32, 0.18].forEach(zf => addTo(floorG, new THREE.CylinderGeometry(0.42, 0.52, H * 0.85, 8), mAshlar, sx * (hW * 0.44), H * 0.44, D * zf, 0, 0, 0, 1, 1, 1, 0.020));
        [-0.05, 0.26].forEach(zf => addTo(floorG, new THREE.BoxGeometry(2.8, 0.58, 0.72), mWood, sx * (hW * 0.42), 0.52, D * zf, 0, 0, 0, 1, 1, 1, 0.016));
      });
      addTo(floorG, new THREE.BoxGeometry(3.8, 1.15, 1.6), mStone, 0, 0.80, -hD + 2.4, 0, 0, 0, 1, 1, 1, 0.022);
      addTo(floorG, new THREE.BoxGeometry(4.02, 0.14, 1.82), mTrim, 0, 1.42, -hD + 2.4, 0, 0, 0, 1, 1, 1, 0.014);
      addTo(floorG, new THREE.OctahedronGeometry(0.52, 0), mCyan, 0, 2.12, -hD + 2.4, 0, 0, 0, 0.9, 1.4, 0.9, 0.016);
    } else if (arch === 'pub' || obj.subKind === 'slayer_pub_megahall') {
      addTo(floorG, new THREE.BoxGeometry(W * 0.42, 1.10, 1.25), mBeam, -hW * 0.22, 0.76, -hD + 2.6, 0, 0, 0, 1, 1, 1, 0.020);
      [-1.4, 0, 1.4].forEach(bx => addTo(floorG, new THREE.CylinderGeometry(0.44, 0.48, 1.05, 8), mWood, -hW + 2.2, 0.78, -hD + 2.8 + bx * 1.15, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.016));
      addTo(floorG, new THREE.BoxGeometry(3.4, 1.05, 1.85), mAshlar, hW * 0.28, 0.76, -hD + 2.8, 0, 0, 0, 1, 1, 1, 0.020);
      addTo(floorG, new THREE.BoxGeometry(2.2, 0.48, 0.65), mBeam, hW * 0.28, 0.48, -hD + 4.4, 0, 0, 0, 1, 1, 1, 0.014);
      addTo(floorG, new THREE.CylinderGeometry(0.52, 0.62, 1.45, 8), mCrimson, hW * 0.36, 1.02, 1.6, 0, 0, 0, 1, 1, 1, 0.018);
      addTo(floorG, new THREE.OctahedronGeometry(0.38, 0), mEmerald, hW * 0.36, 2.15, 1.6, 0, 0, 0, 0.9, 1.35, 0.9, 0.014);
      const flm = addTo(floorG, new THREE.ConeGeometry(0.42, 0.92, 7), mAmber, -hW + 1.45, 1.02, -0.4, 0, 0, 0, 1, 1, 1, 0.016);
      g.userData._anim = { kind: 'flame', node: flm };
    } else if (arch === 'brothel') {
      [-1, 1].forEach(sx => {
        addTo(floorG, new THREE.BoxGeometry(2.6, 0.66, 1.45), mCrimson, sx * (hW * 0.54), 0.56, -0.8, 0, 0, 0, 1, 1, 1, 0.018);
        addTo(floorG, new THREE.BoxGeometry(0.20, 2.05, 2.4), mTrim, sx * (hW * 0.42), 1.22, -hD + 2.8, 0, sx * 0.25, 0, 1, 1, 1, 0.016);
      });
      if (isMega) addTo(floorG, new THREE.BoxGeometry(W * 0.34, 0.06, D * 0.42), mFelt, hW * 0.24, 0.26, -hD * 0.18, 0, 0, 0, 1, 1, 1, 0.014);
      addTo(floorG, new THREE.CylinderGeometry(0.48, 0.58, 0.88, 8), mTrim, 0, 0.66, -hD + 2.4, 0, 0, 0, 1, 1, 1, 0.018);
      const rOrb = addTo(floorG, new THREE.OctahedronGeometry(0.38, 0), mRose, 0, 1.48, -hD + 2.4, 0, 0, 0, 1, 1.2, 1, 0.014);
      g.userData._anim = { kind: 'float', node: rOrb, baseY: 1.48 };
    } else if (arch === 'bank_hall') {
      addTo(floorG, new THREE.BoxGeometry(W * 0.72, 1.14, 0.76), mAshlar, 0, 0.78, -0.8, 0, 0, 0, 1, 1, 1, 0.020);
      for (let gxB = -W * 0.30; gxB <= W * 0.30; gxB += 0.95) addTo(floorG, new THREE.CylinderGeometry(0.055, 0.055, 1.18, 6), mDark, gxB, 1.90, -0.8, 0, 0, 0, 1, 1, 1, 0.010);
      addTo(floorG, new THREE.CylinderGeometry(1.18, 1.18, 0.34, 14), mTrim, 0, 1.58, -hD + 0.58, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.022);
      [-1.8, 1.8].forEach(bx => addTo(floorG, new THREE.BoxGeometry(0.98, 0.54, 0.70), mTrim, bx, 0.50, -hD + 1.65, 0, 0.15, 0, 1, 1, 1, 0.016));
    } else {
      addTo(floorG, new THREE.BoxGeometry(2.8, 0.92, 1.35), mBeam, 0, 0.68, -hD + 1.95, 0, 0, 0, 1, 1, 1, 0.020);
      [-1, 1].forEach(sx => {
        addTo(floorG, new THREE.CylinderGeometry(0.30, 0.36, H * 0.80, 8), mAshlar, sx * (hW * 0.52), H * 0.42, -0.2, 0, 0, 0, 1, 1, 1, 0.018);
        addTo(floorG, new THREE.BoxGeometry(0.55, 1.65, 0.12), mk(sp.rugHex), sx * (hW * 0.52), 2.05, -hD + 0.62, 0, 0, 0, 1, 1, 1, 0.014);
      });
    }
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(roofG);
    g.userData._walkIn = { roofG, halfW: hW, halfD: hD, doorHalfW: dHW };
    return g;
  }
  if (arch === 'roulette_table') {
    add(new THREE.BoxGeometry(3.72, 0.14, 2.02), mDark, 0, 0.07, 0, 0, 0, 0, 1, 1, 1, 0.022);
    [-1.18, 1.18].forEach(lx => add(new THREE.CylinderGeometry(0.22, 0.30, 0.72, 8), mBeam, lx, 0.44, 0, 0, 0, 0, 1, 1, 1, 0.018));
    add(new THREE.BoxGeometry(3.60, 0.22, 1.92), mBeam, 0, 0.84, 0, 0, 0, 0, 1, 1, 1, 0.024);
    add(new THREE.BoxGeometry(3.26, 0.05, 1.62), mFelt, 0, 0.96, 0, 0, 0, 0, 1, 1, 1, 0.012);
    add(new THREE.BoxGeometry(0.18, 0.026, 1.02), mEmerald, -0.04, 1.00, 0, 0, 0, 0, 1, 1, 1, 0.006);
    for (let cxG = 0.22; cxG <= 1.38; cxG += 0.28) {
      add(new THREE.BoxGeometry(0.22, 0.026, 0.30), Math.round(cxG * 10) % 2 === 0 ? mCrimson : mDark, cxG, 1.00, -0.34, 0, 0, 0, 1, 1, 1, 0.006);
      add(new THREE.BoxGeometry(0.22, 0.026, 0.30), Math.round(cxG * 10) % 2 === 0 ? mDark : mCrimson, cxG, 1.00, 0.0, 0, 0, 0, 1, 1, 1, 0.006);
      add(new THREE.BoxGeometry(0.22, 0.026, 0.30), Math.round(cxG * 10) % 2 === 0 ? mCrimson : mDark, cxG, 1.00, 0.34, 0, 0, 0, 1, 1, 1, 0.006);
    }
    add(new THREE.BoxGeometry(0.76, 0.08, 0.20), mTrim, 0.80, 1.01, -0.70, 0, 0, 0, 1, 1, 1, 0.010);
    add(new THREE.CylinderGeometry(0.68, 0.72, 0.16, 16), mTrim, -0.96, 1.03, 0, 0, 0, 0, 1, 1, 1, 0.020);
    add(new THREE.CylinderGeometry(0.56, 0.56, 0.18, 16), mDark, -0.96, 1.05, 0, 0, 0, 0, 1, 1, 1, 0.012);
    add(new THREE.ConeGeometry(0.14, 0.24, 8), mTrim, -0.96, 1.24, 0, 0, 0, 0, 1, 1, 1, 0.010);
    [[0.46, 0.62], [0.92, 0.62], [1.28, -0.60], [1.34, 0.62]].forEach(([cxS, czS], si) => add(new THREE.CylinderGeometry(0.09, 0.09, 0.12 + (si % 2) * 0.05, 8), si % 2 === 0 ? mTrim : mCrimson, cxS, 1.05 + (si % 2) * 0.025, czS, 0, 0, 0, 1, 1, 1, 0.008));
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
    const wGeo = new THREE.RingGeometry(0.18, 0.52, 16); wGeo.userData._rsOwned = true;
    const wMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide }); wMat._rsOwnedMat = true;
    const wheel = new THREE.Mesh(wGeo, wMat);
    wheel.userData._noBatch = true;
    wheel.rotation.x = -Math.PI * 0.5; wheel.position.set(-0.96, 1.15, 0); g.add(wheel);
    g.userData._anim = { kind: 'spin', ring: wheel };
  } else if (arch === 'blackjack_table') {
    add(new THREE.BoxGeometry(2.70, 0.14, 1.56), mDark, 0, 0.07, 0.06, 0, 0, 0, 1, 1, 1, 0.022);
    [-0.78, 0.78].forEach(lx => add(new THREE.CylinderGeometry(0.20, 0.28, 0.72, 8), mBeam, lx, 0.44, -0.05, 0, 0, 0, 1, 1, 1, 0.016));
    add(new THREE.CylinderGeometry(1.42, 1.38, 0.20, 16, 1, false, -Math.PI * 0.5, Math.PI), mBeam, 0, 0.84, -0.26, 0, 0, 0, 1, 1, 1, 0.022);
    add(new THREE.BoxGeometry(2.84, 0.20, 0.46), mBeam, 0, 0.84, -0.49, 0, 0, 0, 1, 1, 1, 0.022);
    add(new THREE.CylinderGeometry(1.24, 1.24, 0.05, 16, 1, false, -Math.PI * 0.5, Math.PI), mFelt, 0, 0.96, -0.26, 0, 0, 0, 1, 1, 1, 0.012);
    add(new THREE.BoxGeometry(2.48, 0.05, 0.34), mFelt, 0, 0.96, -0.43, 0, 0, 0, 1, 1, 1, 0.010);
    add(new THREE.BoxGeometry(0.82, 0.09, 0.24), mTrim, 0, 1.01, -0.48, 0, 0, 0, 1, 1, 1, 0.010);
    add(new THREE.BoxGeometry(0.26, 0.16, 0.36), mDark, 0.88, 1.04, -0.38, 0, 0.22, 0, 1, 1, 1, 0.010);
    add(new THREE.BoxGeometry(0.22, 0.12, 0.26), mCrimson, -0.88, 1.02, -0.40, 0, -0.20, 0, 1, 1, 1, 0.008);
    [[-0.78, 0.44], [0, 0.62], [0.78, 0.44]].forEach(([bx, bz], bi) => {
      add(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 12), mTrim, bx, 0.99, bz, 0, 0, 0, 1, 1, 1, 0.008);
      add(new THREE.CylinderGeometry(0.08, 0.08, 0.09 + (bi === 1 ? 0.04 : 0), 8), bi === 1 ? mTrim : mCrimson, bx + 0.16, 1.03, bz - 0.10, 0, 0, 0, 1, 1, 1, 0.008);
      add(new THREE.BoxGeometry(0.16, 0.02, 0.22), mDark, bx - 0.12, 1.00, bz - 0.18, 0, (bi - 1) * 0.22, 0, 1, 1, 1, 0.004);
    });
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
  } else if (arch === 'poker_table') {
    const pTid = Number(obj?.tableId) || 1;
    add(new THREE.CylinderGeometry(0.95, 1.02, 0.14, 8), mDark, 0, 0.07, 0, 0, 0, 0, 1.15, 1, 0.95, 0.020);
    add(new THREE.CylinderGeometry(0.28, 0.36, 0.72, 8), mBeam, 0, 0.44, 0, 0, 0, 0, 1, 1, 1, 0.016);
    add(new THREE.CylinderGeometry(1.18, 1.14, 0.18, 8), mBeam, 0, 0.84, 0, 0, Math.PI / 8, 0, 1.15, 1, 0.95, 0.022);
    add(new THREE.CylinderGeometry(1.02, 1.02, 0.05, 8), mFelt, 0, 0.95, 0, 0, Math.PI / 8, 0, 1.15, 1, 0.95, 0.012);
    add(new THREE.BoxGeometry(0.22, 0.06, 0.16), pTid >= 3 ? mTrim : mCrimson, 0.14, 1.00, 0.05, 0, 0.3, 0, 1, 1, 1, 0.008);
    const stacks = pTid >= 3 ? [[-0.35, 0.25], [0.42, -0.22], [-0.28, -0.26], [0.32, 0.28]] : (pTid === 2 ? [[-0.35, 0.25], [0.42, -0.22], [-0.26, -0.24]] : [[-0.35, 0.25], [0.42, -0.22]]);
    stacks.forEach(([cxS, czS], idx) => add(new THREE.CylinderGeometry(0.08, 0.08, 0.10 + idx * 0.03, 8), idx % 2 === 0 ? mTrim : mCrimson, cxS, 1.01 + idx * 0.015, czS, 0, 0, 0, 1, 1, 1, 0.008));
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
  } else if (arch === 'lodge_seat') {
    if (obj.seatType === 'stool') {
      add(new THREE.CylinderGeometry(0.24, 0.30, 0.68, 8), mBeam, 0, 0.34, 0, 0, 0, 0, 1, 1, 1, 0.014);
      add(new THREE.TorusGeometry(0.24, 0.035, 6, 10), mTrim, 0, 0.22, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.008);
      add(new THREE.CylinderGeometry(0.32, 0.30, 0.11, 10), mCrimson, 0, 0.72, 0, 0, 0, 0, 1, 1, 1, 0.012);
    } else {
      [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].forEach(([lx, lz]) => add(new THREE.BoxGeometry(0.08, 0.46, 0.08), mBeam, lx, 0.23, lz, 0, 0, 0, 1, 1, 1, 0.010));
      add(new THREE.BoxGeometry(0.56, 0.10, 0.54), mCrimson, 0, 0.48, 0, 0, 0, 0, 1, 1, 1, 0.014);
      add(new THREE.BoxGeometry(0.56, 0.54, 0.10), mBeam, 0, 0.78, -0.24, 0, 0, 0, 1, 1, 1, 0.014);
    }
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
  } else if (arch === 'artisan_station') {
    const idLow = String(obj.id || '').toLowerCase();
    add(new THREE.BoxGeometry(2.42, 0.22, 1.82), mAshlar, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.022);
    add(new THREE.BoxGeometry(2.48, 0.07, 1.88), mTrim, 0, 0.24, 0, 0, 0, 0, 1, 1, 1, 0.014);
    if (idLow.includes('seerwood')) {
      add(new THREE.CylinderGeometry(0.68, 0.82, 0.92, 9), mWood, -0.25, 0.56, 0, 0, 0, 0, 1, 1, 1, 0.022);
      add(new THREE.BoxGeometry(1.15, 0.14, 0.48), mPlast, 0.45, 0.96, 0.18, 0, 0.22, 0, 1, 1, 1, 0.016);
      add(new THREE.BoxGeometry(0.56, 0.34, 0.46), mBeam, 0.56, 0.45, -0.34, 0, -0.16, 0, 1, 1, 1, 0.014);
      const sap = add(new THREE.OctahedronGeometry(0.28, 0), mEmerald, -0.25, 1.36, 0, 0, 0, 0, 0.9, 1.35, 0.9, 0.014);
      g.userData._anim = { kind: 'float', node: sap, baseY: 1.36 };
    } else if (idLow.includes('frosthold')) {
      add(new THREE.CylinderGeometry(0.66, 0.86, 0.96, 8), mSlate, 0, 0.58, 0, 0, 0, 0, 1, 1, 1, 0.022);
      add(new THREE.BoxGeometry(0.64, 0.42, 0.52), mDark, 0.68, 0.48, 0.24, 0, 0.28, 0, 1, 1, 1, 0.014);
      const rune = add(new THREE.OctahedronGeometry(0.38, 0), mCyan, 0, 1.52, 0, 0, 0, 0, 0.88, 1.45, 0.88, 0.016);
      g.userData._anim = { kind: 'float', node: rune, baseY: 1.52 };
    } else if (idLow.includes('mariners')) {
      add(new THREE.BoxGeometry(1.86, 0.92, 1.24), mDark, 0, 0.56, 0, 0, 0, 0, 1, 1, 1, 0.022);
      add(new THREE.CylinderGeometry(0.42, 0.36, 0.48, 10), mTrim, -0.35, 1.22, 0, 0, 0, 0, 1, 1, 1, 0.018);
      add(new THREE.BoxGeometry(0.62, 0.38, 0.48), mWood, 0.64, 0.46, -0.28, 0, -0.20, 0, 1, 1, 1, 0.014);
      const flm = add(new THREE.ConeGeometry(0.32, 0.68, 7), mAmber, 0.45, 1.28, 0, 0, 0, 0, 1, 1, 1, 0.014);
      g.userData._anim = { kind: 'flame', node: flm };
    } else if (idLow.includes('riftway')) {
      add(new THREE.BoxGeometry(1.92, 0.88, 1.18), mBeam, 0, 0.55, 0, 0, 0, 0, 1, 1, 1, 0.022);
      add(new THREE.CylinderGeometry(0.32, 0.38, 0.44, 8), mCrimson, -0.45, 1.18, 0, 0, 0, 0, 1, 1, 1, 0.016);
      add(new THREE.BoxGeometry(0.58, 0.40, 0.48), mDark, 0.68, 0.47, -0.26, 0, 0.18, 0, 1, 1, 1, 0.014);
      const orb = add(new THREE.OctahedronGeometry(0.26, 0), mViolet, 0.48, 1.34, 0, 0, 0, 0, 0.9, 1.3, 0.9, 0.014);
      g.userData._anim = { kind: 'float', node: orb, baseY: 1.34 };
    } else {
      add(new THREE.CylinderGeometry(0.72, 0.88, 0.92, 8), mDark, -0.35, 0.56, 0, 0, 0, 0, 1, 1, 1, 0.022);
      add(new THREE.BoxGeometry(0.84, 0.58, 0.44), mDark, 0.58, 0.50, 0.14, 0, 0.22, 0, 1, 1, 1, 0.018);
      add(new THREE.BoxGeometry(0.52, 0.32, 0.44), mWood, 0.62, 0.44, -0.32, 0, -0.14, 0, 1, 1, 1, 0.014);
      const flm = add(new THREE.ConeGeometry(0.42, 0.96, 7), mAmber, -0.35, 1.30, 0, 0, 0, 0, 1, 1, 1, 0.016);
      g.userData._anim = { kind: 'flame', node: flm };
    }
  } else if (arch === 'house') {
    const sc = 1.0 + Math.min(3, Math.max(0, (hTier || 1) - 1)) * 0.12;
    add(new THREE.BoxGeometry(4.4, 0.46, 3.5), mAshlar, 0, 0.23, 0, 0, 0, 0, sc, 1, sc, 0.024);
    add(new THREE.BoxGeometry(3.9, 2.55, 3.05), hTier >= 3 ? mStone : mPlast, 0, 1.72, 0, 0, 0, 0, sc, sc, sc, 0.024);
    [-1.92, 1.92].forEach(sx => add(new THREE.BoxGeometry(0.28, 2.62, 3.16), mBeam, sx * sc, 1.72, 0, 0, 0, 0, 1, sc, sc, 0.016));
    add(new THREE.BoxGeometry(4.05, 0.22, 3.18), mBeam, 0, 2.98 * sc, 0, 0, 0, 0, sc, 1, sc, 0.016);
    add(new THREE.ConeGeometry(3.25, 1.95, 4), hTier >= 3 ? mSlate : mRoof, 0, 3.02 * sc + 0.92, 0, 0, Math.PI * 0.25, 0, sc, sc, sc, 0.026);
    add(new THREE.BoxGeometry(0.62, 1.65, 0.62), mAshlar, 1.25 * sc, 3.55 * sc, -0.62 * sc, 0, 0, 0, 1, 1, 1, 0.018);
    add(new THREE.BoxGeometry(1.12, 1.68, 0.22), mDark, 0, 1.22, 1.54 * sc, 0, 0, 0, sc, sc, 1, 0.016);
    add(new THREE.BoxGeometry(0.88, 1.50, 0.18), mWood, 0, 1.18, 1.60 * sc, 0, 0, 0, sc, sc, 1, 0.012);
    [-1.18, 1.18].forEach(wx => add(new THREE.BoxGeometry(0.62, 0.64, 0.14), mAmber, wx * sc, 1.82 * sc, 1.55 * sc, 0, 0, 0, 1, 1, 1, 0.012));
  } else if (arch === 'crypt_stairs') {
    add(new THREE.BoxGeometry(2.8, 0.34, 3.4), mDark, 0, 0.17, 0, 0, 0, 0, 1, 1, 1, 0.022);
    for (let s = 0; s < 4; s++) add(new THREE.BoxGeometry(1.9, 0.16, 0.62), mAshlar, 0, 0.24 - s * 0.14, 1.1 - s * 0.65, 0, 0, 0, 1, 1, 1, 0.014);
    [-1.2, 1.2].forEach(sx => add(new THREE.BoxGeometry(0.32, 2.25, 0.32), mAshlar, sx, 1.15, -1.35, 0, 0, 0, 1, 1, 1, 0.018));
    add(new THREE.BoxGeometry(2.75, 0.42, 0.42), mAshlar, 0, 2.32, -1.35, 0, 0, 0, 1, 1, 1, 0.018);
    add(new THREE.CylinderGeometry(0.24, 0.30, 0.14, 8), mDark, 0, 2.54, -1.35, 0, 0, 0, 1, 1, 1, 0.014);
    const cr = add(new THREE.OctahedronGeometry(0.30, 0), mViolet, 0, 2.75, -1.35, 0, 0, 0, 0.85, 1.35, 0.85, 0.012);
    g.userData._anim = { kind: 'float', node: cr, baseY: 2.75 };
  } else if (arch === 'rooftop_obs') {
    const lbl = String(obj.obsType || obj.lbl || '').toLowerCase();
    if (lbl.includes('scale') || lbl.includes('climb') || lbl.includes('buttress')) {
      [-0.42, 0.42].forEach(sx => add(new THREE.CylinderGeometry(0.08, 0.09, 2.85, 6), mBeam, sx, 1.42, 0, -0.14, 0, 0, 1, 1, 1, 0.014));
      for (let r = 0.35; r <= 2.55; r += 0.44) add(new THREE.CylinderGeometry(0.05, 0.05, 0.88, 6), mWood, 0, r, (1.42 - r) * 0.14, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.010);
    } else if (lbl.includes('tightrope') || lbl.includes('rope') || lbl.includes('chain') || lbl.includes('swing')) {
      [-1.8, 1.8].forEach(sx => add(new THREE.CylinderGeometry(0.12, 0.15, 1.45, 7), mBeam, sx, 0.72, 0, 0, 0, 0, 1, 1, 1, 0.016));
      add(new THREE.CylinderGeometry(0.045, 0.045, 3.65, 6), mTrim, 0, 1.22, 0, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.010);
    } else {
      add(new THREE.BoxGeometry(2.6, 0.22, 1.35), mWood, 0, 0.14, 0, 0, 0, 0, 1, 1, 1, 0.018);
      add(new THREE.OctahedronGeometry(0.24, 0), mAmber, 0, 0.72, 0, 0, 0, 0, 0.9, 1.2, 0.9, 0.012);
    }
  } else if (arch === 'gate') {
    [-1.85, 1.85].forEach(sx => {
      add(new THREE.BoxGeometry(1.32, 3.85, 1.32), mAshlar, sx, 1.92, 0, 0, 0, 0, 1, 1, 1, 0.026);
      add(new THREE.BoxGeometry(1.54, 0.36, 1.54), mDark, sx, 3.94, 0, 0, 0, 0, 1, 1, 1, 0.022);
      add(new THREE.BoxGeometry(0.30, 0.42, 0.30), mAmber, sx * 0.62, 2.25, 0.72, 0, 0, 0, 1, 1, 1, 0.010);
    });
    add(new THREE.BoxGeometry(4.95, 0.78, 1.22), mAshlar, 0, 3.42, 0, 0, 0, 0, 1, 1, 1, 0.026);
    add(new THREE.OctahedronGeometry(0.34, 0), mCyan, 0, 3.45, 0.68, 0, 0, 0, 1, 1.3, 0.6, 0.012);
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
  } else if (arch === 'obelisk') {
    add(new THREE.CylinderGeometry(0.96, 1.18, 0.38, 8), mAshlar, 0, 0.19, 0, 0, 0, 0, 1, 1, 1, 0.024);
    add(new THREE.CylinderGeometry(0.72, 0.86, 0.34, 8), mDark, 0, 0.53, 0, 0, 0, 0, 1, 1, 1, 0.020);
    [-0.78, 0.78].forEach((bx) => add(new THREE.BoxGeometry(0.22, 0.88, 0.22), mDark, bx, 0.66, 0, 0, 0, bx < 0 ? 0.12 : -0.12, 1, 1, 1, 0.014));
    const crys = add(new THREE.CylinderGeometry(0.26, 0.56, 2.35, 6), mk(0x3a5470), 0, 1.82, 0, 0, 0, 0, 1, 1, 1, 0.024);
    add(new THREE.OctahedronGeometry(0.40, 0), mCyan, 0, 3.25, 0, 0, 0, 0, 0.82, 1.45, 0.82, 0.016);
    g.userData._anim = { kind: 'float', node: crys, baseY: 1.82 };
  } else if (arch === 'mining') {
    add(new THREE.CylinderGeometry(0.98, 1.18, 0.24, 7), mDark, 0, 0.12, 0, 0, 0, 0, 1, 1, 1, 0.020);
    add(new THREE.DodecahedronGeometry(0.88, 0), mStone, -0.1, 0.68, 0, 0.2, 0.4, 0, 1.22, 0.92, 1.08, 0.026);
    add(new THREE.DodecahedronGeometry(0.56, 0), mAshlar, 0.58, 0.42, 0.26, 0, 0.9, 0.3, 1, 0.85, 1, 0.020);
    add(new THREE.BoxGeometry(0.76, 0.38, 0.54), mBeam, -0.56, 0.26, 0.58, 0, 0.34, 0, 1, 1, 1, 0.016);
    [[-0.28, 1.02, 0.32], [0.26, 0.94, -0.20], [0.06, 1.22, 0.06]].forEach(([x, y, z]) => add(new THREE.OctahedronGeometry(0.24, 0), mCyan, x, y, z, 0.3, 0.6, 0.2, 0.82, 1.45, 0.82, 0.014));
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
  } else if (arch === 'woodcutting') {
    const mLeaf = mk(0x3f8242, { map: mp?.leafTex, crease: 0.58 });
    add(new THREE.CylinderGeometry(0.32, 0.54, 1.65, 8), mBeam, 0, 0.82, 0, 0, 0, 0, 1, 1, 1, 0.022);
    add(new THREE.CylinderGeometry(0.24, 0.28, 0.52, 7), mWood, 0.64, 0.26, 0.38, 0, 0.3, 0, 1, 1, 1, 0.016);
    add(new THREE.ConeGeometry(1.48, 1.75, 7), mLeaf, 0, 2.05, 0, 0, 0.2, 0, 1, 1, 1, 0.026);
    add(new THREE.ConeGeometry(1.12, 1.45, 7), mk(0x4a944d, { map: mp?.leafTex, crease: 0.56 }), 0, 3.05, 0, 0, 0.7, 0, 1, 1, 1, 0.024);
    add(new THREE.ConeGeometry(0.76, 1.10, 7), mLeaf, 0, 3.85, 0, 0, 1.2, 0, 1, 1, 1, 0.022);
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
  } else if (arch === 'forge') {
    add(new THREE.BoxGeometry(1.86, 0.28, 1.56), mDark, 0, 0.14, 0, 0, 0, 0, 1, 1, 1, 0.022);
    add(new THREE.BoxGeometry(1.78, 0.14, 1.48), mAshlar, 0, 0.33, 0, 0, 0, 0, 1, 1, 1, 0.018);
    add(new THREE.CylinderGeometry(0.72, 0.86, 0.88, 8), mDark, -0.18, 0.78, 0, 0, 0, 0, 1, 1, 1, 0.022);
    add(new THREE.BoxGeometry(0.62, 0.52, 0.38), mDark, 0.62, 0.66, 0.15, 0, 0.25, 0, 1, 1, 1, 0.018);
    add(new THREE.BoxGeometry(0.70, 0.08, 0.44), mTrim, 0.62, 0.94, 0.15, 0, 0.25, 0, 1, 1, 1, 0.012);
    add(new THREE.BoxGeometry(0.66, 0.34, 0.46), mBeam, 0.46, 0.56, -0.48, 0, -0.18, 0, 1, 1, 1, 0.014);
    const flm = add(new THREE.ConeGeometry(0.40, 0.95, 7), mAmber, -0.18, 1.48, 0, 0, 0, 0, 1, 1, 1, 0.018);
    g.userData._anim = { kind: 'flame', node: flm };
  } else if (arch === 'chest') {
    add(new THREE.BoxGeometry(1.52, 0.88, 1.04), mWood, 0, 0.44, 0, 0, 0, 0, 1, 1, 1, 0.020);
    add(new THREE.BoxGeometry(1.58, 0.18, 1.10), mTrim, 0, 0.88, 0, 0, 0, 0, 1, 1, 1, 0.014);
    add(new THREE.BoxGeometry(0.26, 0.28, 0.14), mTrim, 0, 0.60, 0.54, 0, 0, 0, 1, 1, 1, 0.010);
    add(new THREE.CylinderGeometry(0.30, 0.34, 0.78, 8), mBeam, 1.02, 0.39, -0.18, 0, 0, 0, 1, 1, 1, 0.014);
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
  } else if (arch === 'portal') {
    const pGeo = new THREE.RingGeometry(0.68, 1.14, 24); pGeo.userData._rsOwned = true; const pMat = new THREE.MeshBasicMaterial({ color: 0xc084fc, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }); pMat._rsOwnedMat = true; const ring = new THREE.Mesh(pGeo, pMat);
    ring.rotation.x = -Math.PI * 0.5; ring.position.y = 0.07; g.add(ring);
    add(new THREE.TorusGeometry(1.08, 0.16, 7, 18), mDark, 0, 0.14, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.018);
    add(new THREE.TorusGeometry(0.66, 0.07, 6, 16), mTrim, 0, 0.11, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.012);
    [-1, 1].forEach(sx => add(new THREE.BoxGeometry(0.24, 0.64, 0.24), mDark, sx * 1.18, 0.36, 0, 0, 0, sx * -0.14, 1, 1, 1, 0.014));
    g.userData._anim = { kind: 'spin', ring };
  } else if (arch === 'signpost') {
    const isWallPlaque = !!(obj?.isWallPlaque || String(obj?.id || '').startsWith('sign_calderon') || String(obj?.id || '').startsWith('sign_basilica'));
    g.userData.role = isWallPlaque ? 'trim_wall_plaque' : 'prop_signpost';
    if (isWallPlaque) {
      add(new THREE.BoxGeometry(1.42, 0.88, 0.14), mDark, 0, 1.68, -0.02, 0, 0, 0, 1, 1, 1, 0.020);
      add(new THREE.BoxGeometry(1.30, 0.76, 0.16), mWood, 0, 1.68, 0.02, 0, 0, 0, 1, 1, 1, 0.014);
      add(new THREE.BoxGeometry(1.00, 0.14, 0.18), mTrim, 0, 1.82, 0.04, 0, 0, 0, 1, 1, 1, 0.010);
      add(new THREE.BoxGeometry(0.84, 0.09, 0.18), mPlast, -0.04, 1.56, 0.04, 0, 0, 0, 1, 1, 1, 0.008);
      add(new THREE.CylinderGeometry(0.08, 0.08, 0.19, 8), mCrimson, 0.48, 1.56, 0.05, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.008);
      [[-0.58, 1.98], [0.58, 1.98], [-0.58, 1.38], [0.58, 1.38]].forEach(([rx, ry]) => add(new THREE.BoxGeometry(0.08, 0.08, 0.20), mDark, rx, ry, 0.04, 0, 0, 0, 1, 1, 1, 0.008));
    } else {
      add(new THREE.BoxGeometry(0.76, 0.22, 0.66), mAshlar, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.020);
      add(new THREE.CylinderGeometry(0.11, 0.14, 2.35, 7), mBeam, -0.32, 1.25, 0, 0, 0, 0, 1, 1, 1, 0.018);
      add(new THREE.BoxGeometry(0.30, 0.14, 0.30), mDark, -0.32, 2.45, 0, 0, 0, 0, 1, 1, 1, 0.014);
      add(new THREE.BoxGeometry(1.36, 0.10, 0.12), mDark, 0.28, 2.16, 0, 0, 0, 0, 1, 1, 1, 0.014);
      [0.02, 0.72].forEach(rx => add(new THREE.CylinderGeometry(0.03, 0.03, 0.20, 6), mDark, rx, 2.02, 0, 0, 0, 0, 1, 1, 1, 0.008));
      add(new THREE.BoxGeometry(1.28, 0.74, 0.12), mDark, 0.38, 1.60, 0, 0, 0, 0, 1, 1, 1, 0.020);
      add(new THREE.BoxGeometry(1.18, 0.64, 0.16), mWood, 0.38, 1.60, 0, 0, 0, 0, 1, 1, 1, 0.014);
      add(new THREE.BoxGeometry(0.86, 0.12, 0.18), mTrim, 0.38, 1.72, 0, 0, 0, 0, 1, 1, 1, 0.010);
      add(new THREE.BoxGeometry(0.66, 0.08, 0.18), mPlast, 0.32, 1.50, 0, 0, 0, 0, 1, 1, 1, 0.008);
      add(new THREE.CylinderGeometry(0.08, 0.08, 0.19, 8), mCrimson, 0.78, 1.49, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.008);
      add(new THREE.BoxGeometry(0.16, 0.12, 0.16), mDark, -0.32, 2.56, 0, 0, 0.25, 0, 1, 1, 1, 0.010);
      add(new THREE.OctahedronGeometry(0.11, 0), mAmber, -0.32, 2.70, 0, 0, 0.35, 0, 0.9, 1.2, 0.9, 0.008);
    }
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
  } else if (arch === 'abyssal_shrine') {
    const glowCol = obj?.shrineCol || '#c084fc';
    add(new THREE.CylinderGeometry(0.92, 1.18, 0.34, 8), mDark, 0, 0.17, 0, 0, Math.PI * 0.125, 0, 1, 1, 1, 0.022);
    add(new THREE.BoxGeometry(1.18, 0.12, 0.78), mTrim, 0, 0.36, 0, 0, 0, 0, 1, 1, 1, 0.014);
    add(new THREE.BoxGeometry(1.12, 1.32, 0.72), mAshlar, 0, 0.96, 0, 0, 0, 0, 1, 1, 1, 0.020);
    [-0.56, 0.56].forEach((hx) => add(new THREE.ConeGeometry(0.16, 0.92, 5), mDark, hx, 1.98, 0, 0, 0, hx < 0 ? 0.32 : -0.32, 1, 1, 1, 0.014));
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
    let halo = null;
    if (obj?.isBound) {
      const hGeo = new THREE.RingGeometry(0.95, 1.24, 20); hGeo.userData._rsOwned = true; const hMat = new THREE.MeshBasicMaterial({ color: glowCol, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }); hMat._rsOwnedMat = true; halo = new THREE.Mesh(hGeo, hMat);
      halo.rotation.x = -Math.PI * 0.5; halo.position.y = 0.06; g.add(halo);
    }
    if (!obj?.useInstancedSigil) {
      const mGlow = new THREE.MeshBasicMaterial({ color: glowCol }); mGlow._rsOwnedMat = true;
      const sig = add(new THREE.OctahedronGeometry(0.36, 0), mGlow, 0, 2.18, 0, 0, 0.35, 0, 0.85, 1.45, 0.85, 0.014);
      g.userData._anim = { kind: 'float', node: sig, baseY: 2.18 };
    } else if (halo) {
      g.userData._anim = { kind: 'bound_halo', ring: halo };
    }
  } else if (arch === 'fishing') {
    const fGeo = new THREE.RingGeometry(0.45, 0.85, 20); fGeo.userData._rsOwned = true; const fMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }); fMat._rsOwnedMat = true; const ring = new THREE.Mesh(fGeo, fMat);
    ring.rotation.x = -Math.PI * 0.5; ring.position.y = 0.04; g.add(ring);
    add(new THREE.CylinderGeometry(0.15, 0.18, 1.12, 6), mBeam, 0.72, 0.48, -0.35, 0, 0, 0.08, 1, 1, 1, 0.012);
    g.userData._anim = { kind: 'pulse', ring };
  } else {
    add(new THREE.CylinderGeometry(0.56, 0.72, 0.96, 8), mAshlar, 0, 0.48, 0, 0, 0, 0, 1, 1, 1, 0.020);
    add(new THREE.OctahedronGeometry(0.30, 0), mAmber, 0, 1.32, 0, 0, 0, 0, 1, 1.25, 1, 0.012);
  }
  return g;
}

function wrapInteractiveObjects() {
  if (typeof window.drawInteractiveWorldObject !== 'function') return;
  const orig = window.drawInteractiveWorldObject._rs25dOrigDraw || window.drawInteractiveWorldObject;
  if (window.RS25D_MAP) window.RS25D_MAP._setDressMapId = '';
  if (typeof props !== 'undefined' && props && props.pool) { if (props.group) { while (props.group.children.length) props.group.remove(props.group.children[0]); } props.pool.clear(); }
  const wrapped = function (kind, obj, spos, isFocused, hTier) {
    if (kind === 'arena_gate') return;
    const api = window.RS25D, mp = window.RS25D_MAP;
    if (!api || !api.isReady() || !mp || !mp.ready || !obj || typeof obj.gx !== 'number' || typeof obj.gy !== 'number') return orig.apply(this, arguments);
    const modeNow = typeof state !== 'undefined' ? state?.stage?.mode : '', rId = state?.stage?.estateBiome || state?.stage?.kingdomId || state?.identity?.biome || 'whitecrag';
    if ((modeNow === 'home' || modeNow === 'town' || modeNow === 'town_idle_skip' || modeNow === 'calderon' || modeNow === 'guild' || modeNow === 'crypt') && typeof ctx !== 'undefined' && ctx && typeof tileToScreen === 'function') {
      const fSeq = props._frameSeq || 0;
      if (props._reachOverlayFrameSeq !== fSeq) {
        props._reachOverlayFrameSeq = fSeq;
        if (typeof window.getStageBuildingSignposts === 'function') {
          if (!props.group) { props.group = new THREE.Group(); api.entityRoot.add(props.group); }
          const sgList = window.getStageBuildingSignposts();
          for (let sgi = 0; sgi < sgList.length; sgi++) {
            const sg = sgList[sgi];
            const sKey = 'signpost|' + sg.id + '|' + Math.round(sg.gx * 10) + '|' + Math.round(sg.gy * 10);
            props.seenThisFrame.add(sKey);
            let sEnt = props.pool.get(sKey);
            if (!sEnt) {
              const sMesh = makePropMesh('signpost', 1, sg), wpS = api.tileToWorld ? api.tileToWorld(sg.gx, sg.gy) : { x: sg.gx * 2, z: sg.gy * 3.59 };
              const sY = typeof window.getRS25DSurfaceY === 'function' ? window.getRS25DSurfaceY(sg.gx, sg.gy) : 0;
              sMesh.position.set(wpS.x, sY, wpS.z); sMesh.rotation.y = -0.22; props.group.add(sMesh);
              sEnt = { mesh: sMesh, arch: 'signpost', gx: sg.gx, gy: sg.gy, wx: wpS.x, wz: wpS.z, rotY: 0, walkIn: null };
              props.pool.set(sKey, sEnt);
            }
            if (!props._staticBatchGrp || !sEnt.mesh.userData?._perfCleaned) sEnt.mesh.visible = true;
          }
        }
        const rObs = modeNow === 'calderon' ? window.CALDERON_CAPITAL_LAYOUT?.agilityCourse?.obstacles : ((modeNow === 'home' || modeNow === 'town' || modeNow === 'town_idle_skip') ? window.FIVE_REACHES_LAYOUTS?.[rId]?.rooftops?.obstacles : null);
        if (false && Array.isArray(rObs) && rObs.length > 0) {
          const isOnRoof = Boolean(typeof state !== 'undefined' && state?.stage?.onRooftop);
          const showIdx = isOnRoof ? Math.max(0, Math.min(rObs.length - 1, state.stage.rooftopStep || 0)) : 0;
          const ob = rObs[showIdx];
          if (ob) {
            const op = tileToScreen(ob.gx, ob.gy), tagTxt = isOnRoof ? ('👟 ' + ob.lbl) : '👟 Agility Start';
            const opX = op ? Math.round(op.x) : NaN, opY = op ? Math.round(op.y) : NaN, cnvW = ctx.canvas ? ctx.canvas.width : 1600, cnvH = ctx.canvas ? ctx.canvas.height : 900;
            if (Number.isFinite(opX) && Number.isFinite(opY) && opX > -96 && opX < cnvW + 96 && (opY - 27) > 54 && (opY - 27) < (cnvH - 58)) {
              if (!props._lblWidthCache) props._lblWidthCache = new Map();
              ctx.save(); if ((opY - 27) < 74) ctx.globalAlpha = ((opY - 27) - 54) / 20; ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
              const aKey = 'agi:' + tagTxt;
              let tw = props._lblWidthCache.get(aKey);
              if (tw === undefined) { if (props._lblWidthCache.size > 256) props._lblWidthCache.clear(); tw = (Math.ceil(ctx.measureText(tagTxt).width) + 13) & ~1; props._lblWidthCache.set(aKey, tw); }
              const lx = opX - (tw >> 1);
              ctx.fillStyle = '#07050a'; ctx.fillRect(lx + 2, opY - 25, tw + 1, 16);
              ctx.fillStyle = 'rgba(18, 14, 22, 0.94)'; ctx.fillRect(lx, opY - 27, tw, 15);
              ctx.strokeStyle = '#07050a'; ctx.lineWidth = 2.4; ctx.strokeRect(lx, opY - 27, tw, 15);
              ctx.strokeStyle = '#00ff80'; ctx.lineWidth = 1.5; ctx.strokeRect(lx + 1, opY - 26, tw - 2, 13);
              ctx.fillStyle = '#00ff80'; ctx.textAlign = 'center'; ctx.fillText(tagTxt, opX, opY - 16); ctx.restore();
            }
          }
        }
      }
    }
    const reachCustom = (modeNow === 'home' || modeNow === 'town' || modeNow === 'town_idle_skip') && Boolean(window._rsCustomReachLandmarks && window._rsCustomReachLandmarks[rId]), skipReachNode = reachCustom && (kind === 'calderon_gate' || kind === 'mining' || kind === 'woodcutting' || kind === 'siphoning' || (obj && obj.act === 'thieving'));
    const isCaldSector = modeNow === 'calderon' && Boolean(obj.sectorHall || ['basilica_threshold', 'calderon_slayer_hall', 'calderon_clan_citadel', 'cinder_cask_pub', 'calderon_bank_hall', 'velvet_veil_brothel'].includes(obj.id));
    const skipMesh = skipReachNode || isCaldSector || kind === 'colosseum_stairs' || (modeNow === 'calderon' && (kind === 'reach_gate' || kind === 'ge' || kind === 'dungeon_gate' || kind === 'sewer_grate')) || (modeNow === 'wilds' && (kind === 'calderon_ext_gate' || kind === 'reach_gate'));
    const arch = classifyProp(kind, obj);
    if (!skipMesh) {
      if (!props.group) { props.group = new THREE.Group(); api.entityRoot.add(props.group); }
      const rotY = ((Number(obj.rotDeg) || 0) * Math.PI) / 180, key = arch + '|' + (obj.id || kind || '') + '|' + Math.round(obj.gx * 10) + '|' + Math.round(obj.gy * 10) + '|' + Math.round(rotY * 100) + '|' + (arch === 'house' ? (hTier || 1) : (obj.wTiles || 0));
      props.seenThisFrame.add(key); let entry = props.pool.get(key);
      if (!entry) {
        const useCustom = !['roulette_table', 'blackjack_table', 'poker_table', 'lodge_seat', 'artisan_station', 'signpost'].includes(arch);
        const customHall = useCustom ? ((typeof buildWalkInHallPart1Mesh === 'function' && buildWalkInHallPart1Mesh(arch, kind, obj, api, mp, window.RS25D_RIG)) || (typeof buildWalkInHallPart2Mesh === 'function' && buildWalkInHallPart2Mesh(arch, kind, obj, api, mp, window.RS25D_RIG)) || (typeof buildCustomPropOverride25D === 'function' && buildCustomPropOverride25D(arch, kind, hTier || 1, obj, api, mp, window.RS25D_RIG)) || null) : null;
        const mesh = customHall || makePropMesh(arch, hTier || 1, obj), wpos = api.tileToWorld ? api.tileToWorld(obj.gx, obj.gy) : { x: obj.gx * 2, z: obj.gy * 3.59 };
        const baseSurf = typeof window.getRS25DSurfaceY === 'function' ? window.getRS25DSurfaceY(obj.gx, obj.gy) : 0, surfY = arch === 'rooftop_obs' ? (typeof obj.elevY === 'number' ? obj.elevY : baseSurf) : baseSurf;
        mesh.position.set(wpos.x, surfY, wpos.z); if (rotY) mesh.rotation.y = rotY; else if (arch === 'gate' && (obj.cardinal === 'W' || obj.cardinal === 'E')) mesh.rotation.y = Math.PI * 0.5;
        props.group.add(mesh); entry = { mesh, arch, gx: obj.gx, gy: obj.gy, wx: wpos.x, wz: wpos.z, rotY: mesh.rotation.y, walkIn: mesh.userData._walkIn || null }; props.pool.set(key, entry);
      }
      if (!props._staticBatchGrp || !entry.mesh.userData?._perfCleaned) entry.mesh.visible = true;
    }
    const isWalkInHall = Boolean(isCaldSector || obj.walkIn || arch === 'basilica' || arch === 'guild_hall' || arch === 'pub' || arch === 'brothel' || arch === 'bank_hall' || arch === 'rooftop_obs' || arch === 'signpost' || arch === 'lodge_seat');
    const lbl = isWalkInHall ? '' : (obj.shortLbl || obj.lbl || obj.label || (arch === 'house' ? 'Personal Cabin' : ''));
    if (lbl && typeof ctx !== 'undefined' && ctx && spos) {
      const isBigHall = Boolean(props.pool && (arch === 'basilica' || arch === 'guild_hall' || arch === 'pub' || arch === 'brothel' || arch === 'bank_hall' || arch === 'gate'));
      const yOff = arch === 'basilica' ? -136 : (isBigHall ? -112 : (arch === 'house' ? -96 : (kind === 'colosseum_stairs' ? -36 : (kind === 'woodcutting' ? -118 : -58))));
      const cnvW = ctx.canvas ? ctx.canvas.width : 1600, cnvH = ctx.canvas ? ctx.canvas.height : 900;
      const pillTopY = Math.round(spos.y) + yOff - 10, maxPillY = cnvH - 58;
      if (spos.x > -96 && spos.x < cnvW + 96 && pillTopY > 54 && pillTopY < maxPillY) {
        const effFoc = Boolean(isFocused && (typeof isPlayerInSafeZone !== 'function' || !isPlayerInSafeZone() || (state?.stage?.focusedNodeId && obj?.id === state.stage.focusedNodeId)));
        if (!props._lblWidthCache) props._lblWidthCache = new Map();
        const topA = pillTopY < 74 ? (pillTopY - 54) / 20 : 1, botA = pillTopY > maxPillY - 20 ? (maxPillY - pillTopY) / 20 : 1;
        ctx.save(); if (topA < 1 || botA < 1) ctx.globalAlpha = Math.max(0, Math.min(topA, botA)); ctx.translate(Math.round(spos.x), Math.round(spos.y)); ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
        let w = props._lblWidthCache.get(lbl);
        if (w === undefined) { if (props._lblWidthCache.size > 256) props._lblWidthCache.clear(); w = (Math.ceil(ctx.measureText(lbl).width) + 11) & ~1; props._lblWidthCache.set(lbl, w); }
        const focPulse = effFoc && Math.sin(performance.now() * 0.009) > 0;
        ctx.fillStyle = '#07050a'; ctx.fillRect(-w * 0.5 + 2, yOff - 8, w, 16); ctx.fillStyle = 'rgba(18, 14, 22, 0.95)'; ctx.fillRect(-w * 0.5, yOff - 10, w, 16); ctx.strokeStyle = effFoc ? (focPulse ? '#ffff00' : '#ff981f') : '#d4a446'; ctx.lineWidth = effFoc ? (focPulse ? 2.2 : 1.8) : 1.2; ctx.strokeRect(-w * 0.5 + 1, yOff - 9, w - 2, 14); ctx.strokeStyle = '#07050a'; ctx.lineWidth = 2.0; ctx.strokeRect(-w * 0.5, yOff - 10, w, 16); ctx.fillStyle = effFoc ? '#ffff00' : '#fef08a'; ctx.textAlign = 'center'; ctx.fillText(lbl, 0, yOff + 1); ctx.restore();
      }
    }
  };
  wrapped._rs25dPropWrapped = true; wrapped._rs25dOrigDraw = orig; window.drawInteractiveWorldObject = wrapped;
}

function animatePropsFrame(st, now, pwx, pwz, geo) {
  const api = window.RS25D, mp = window.RS25D_MAP, rig = window.RS25D_RIG, onRoof = Boolean(st?.stage?.onRooftop), mapId = geo?.mapId || '', rigTag = rig ? 'r1' : 'r0';
  if (!props._cryptHookDone) {
    const c2d = document.getElementById('stageCanvas')?.getContext?.('2d');
    if (c2d) {
      props._cryptHookDone = true;
      if (!c2d._rsCryptExitTxtHooked) {
        c2d._rsCryptExitTxtHooked = true; const origFT = c2d.fillText.bind(c2d);
        c2d.fillText = function (txt, x, y, mw) { const out = (typeof txt === 'string' && txt.includes('Exit Sanctuary -> Sewers')) ? '🏛️ Ascend -> Grand Basilica' : txt; return mw !== undefined ? origFT(out, x, y, mw) : origFT(out, x, y); };
      }
    }
  }
  if (!props._lastSubCheckMs || (now - props._lastSubCheckMs) > 400) {
    props._lastSubCheckMs = now;
    const subEl = props._subEl || (props._subEl = document.getElementById('stageSubTitle'));
    if (subEl && typeof window.isPlayerAtBankZone === 'function' && subEl.textContent.includes('BANK UNLOCKED') && !window.isPlayerAtBankZone()) {
      const isDarkBrethren = typeof state !== 'undefined' && state?.stage?.mode === 'guild' && state?.stage?.guildId === 'dark_brethren';
      const isGuildHall = typeof state !== 'undefined' && state?.stage?.mode === 'guild';
      subEl.textContent = subEl.textContent.replace('BANK UNLOCKED', isDarkBrethren ? '16 ABYSSAL SHRINES & BOUNTIES' : isGuildHall ? 'GUILD SANCTUARY' : 'WALK TO BANK / MARKET RING');
    }
  }
  if (mapId === 'calderon' && mp && Array.isArray(mp._calderonSectorRoofs)) {
    const px = (pwx || 0) / (mp.TILE_W || 2.0), py = (pwz || 0) / (mp.TILE_Z || 3.5901), rP = Math.hypot(px - 66, py - 66);
    const sRoofs = mp._calderonSectorRoofs; let anyHid = false;
    for (let sri = 0; sri < sRoofs.length; sri++) {
      const sr = sRoofs[sri];
      if (sr && sr.roofG) { const v = !(!onRoof && sr.sx * (px - 66) >= 6.8 && sr.sy * (py - 66) >= 6.8 && rP >= 24.8 && rP <= 54.6); sr.roofG.visible = v; if (!v) anyHid = true; }
    }
    if (mp._calderonAllRoofsBatch && mp._calderonIndRoofsGrp) { mp._calderonAllRoofsBatch.visible = !anyHid; mp._calderonIndRoofsGrp.visible = anyHid; }
  }
  const batchFn = window.batchRS25DStaticGroup;
  const prepPropMesh = props._prepPropMesh || (props._prepPropMesh = (m) => {
    if (!m || m.userData?._perfCleaned) return;
    m.userData._perfCleaned = true; const rm = [];
    m.traverse((c) => { if (c.isLight) rm.push(c); else if (c.isMesh) { c.castShadow = false; c.receiveShadow = false; } });
    for (let li = 0; li < rm.length; li++) { if (rm[li].parent) rm[li].parent.remove(rm[li]); }
    const animD = m.userData._anim; if (animD) { if (animD.node) animD.node.userData._noBatch = true; if (animD.ring) animD.ring.userData._noBatch = true; }
    const wi = m.userData._walkIn, bFn = window.batchRS25DStaticGroup;
    if (wi && wi.roofG) {
      for (let ci = m.children.length - 1; ci >= 0; ci--) {
        const ch = m.children[ci]; if (ch === wi.roofG || ch.isLight) continue;
        if ((Math.abs(ch.position.x) < 0.05 && Math.abs(ch.position.z) < 0.05 && ch.position.y > 3.2) || (ch.position.z > wi.halfD - 1.45 && ch.position.y > 1.35)) wi.roofG.add(ch);
      }
      wi._cutawaySynced = true;
      if (typeof bFn === 'function') { m.remove(wi.roofG); bFn(m); bFn(wi.roofG); m.add(wi.roofG); }
    } else if (typeof bFn === 'function') bFn(m);
  });
  if (api && (st?.stage?.mode === 'crypt' || (st?.stage?.mode === 'guild' && st?.stage?.guildId === 'dark_brethren'))) {
    if (!props.group) { props.group = new THREE.Group(); api.entityRoot.add(props.group); }
    const baseDb = props._baseDbCryptProps || (props._baseDbCryptProps = [['crypt_stairs', 'db_crypt_exit', 10.5, 14.5, 1.0], ['obelisk', 'db_ossuary_altar', 18.0, 5.8, 1.05]]);
    const princeShrines = props._cachedPrinceShrines || (typeof window.getDarkBrethrenPrinceShrines === 'function' ? (props._cachedPrinceShrines = window.getDarkBrethrenPrinceShrines()) : null);
    const boundCovId = st?.abyssalState?.boundId || null;
    const totalDb = baseDb.length + (princeShrines ? princeShrines.length : 0);
    const shCnt = princeShrines ? princeShrines.length : 0;
    if (shCnt > 0 && typeof THREE !== 'undefined') {
      if (!props._dbSigilInst) {
        const sGeo = new THREE.OctahedronGeometry(0.36, 0); sGeo.userData._rsShared = true;
        const sMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); sMat._rsShared = true;
        const sInk = new THREE.MeshBasicMaterial({ color: 0x0e0c14, side: THREE.BackSide }); sInk._rsShared = true;
        props._dbSigilInst = new THREE.InstancedMesh(sGeo, sMat, shCnt);
        props._dbSigilInkInst = new THREE.InstancedMesh(sGeo, sInk, shCnt);
        props._dbSigilInst.frustumCulled = props._dbSigilInkInst.frustumCulled = false;
        props._dbSigilDummy = new THREE.Object3D();
        props._dbSigilCol = new THREE.Color();
      }
      if (props._dbSigilInst.parent !== props.group) props.group.add(props._dbSigilInst);
      if (props._dbSigilInkInst.parent !== props.group) props.group.add(props._dbSigilInkInst);
      props._dbSigilInst.visible = props._dbSigilInkInst.visible = true;
    }
    const sigFloatY = 2.18 + Math.sin(now * 0.0028) * 0.08, sigRotY = 0.35 + (now * 0.00072);
    for (let di = 0; di < totalDb; di++) {
      let archK, pId, gx, gy, sc, sCol = null, isBnd = false;
      if (di < baseDb.length) {
        const bp = baseDb[di]; archK = bp[0]; pId = bp[1]; gx = bp[2]; gy = bp[3]; sc = bp[4];
      } else {
        const sh = princeShrines[di - baseDb.length];
        archK = 'abyssal_shrine'; pId = 'db_shrine_' + sh.covId; gx = sh.gx; gy = sh.gy;
        isBnd = boundCovId === sh.covId; sc = isBnd ? 0.92 : 0.76; sCol = sh.col || '#c084fc';
      }
      const key = 'dbcrypt|' + pId + '|' + rigTag + (isBnd ? '|B' : ''); props.seenThisFrame.add(key);
      let entry = props.pool.get(key); if (!entry) {
        const mesh = makePropMesh(archK, 1, { id: pId, shrineCol: sCol, isBound: isBnd, useInstancedSigil: archK === 'abyssal_shrine' }), wpos = api.tileToWorld ? api.tileToWorld(gx, gy) : { x: gx * 2, z: gy * 3.59 };
        mesh.position.set(wpos.x, 0, wpos.z); if (sc && sc !== 1) mesh.scale.setScalar(sc);
        prepPropMesh(mesh); props.group.add(mesh);
        entry = { mesh, arch: archK, gx, gy, wx: wpos.x, wz: wpos.z, rotY: 0, walkIn: null }; props.pool.set(key, entry);
      }
      if (sc && entry.mesh) entry.mesh.scale.setScalar(sc);
      entry.mesh.visible = true;
      if (di >= baseDb.length && props._dbSigilInst) {
        const si = di - baseDb.length, dm = props._dbSigilDummy;
        dm.position.set(entry.wx, sigFloatY * sc, entry.wz);
        dm.rotation.set(0, sigRotY, 0);
        dm.scale.set(0.85 * sc, 1.45 * sc, 0.85 * sc); dm.updateMatrix();
        props._dbSigilInst.setMatrixAt(si, dm.matrix);
        dm.scale.set(0.95 * sc, 1.56 * sc, 0.95 * sc); dm.updateMatrix();
        props._dbSigilInkInst.setMatrixAt(si, dm.matrix);
        if (props._dbSigilColored !== shCnt) { props._dbSigilCol.set(sCol || '#c084fc'); props._dbSigilInst.setColorAt(si, props._dbSigilCol); }
      }
    }
    if (shCnt > 0 && props._dbSigilInst) {
      props._dbSigilInst.instanceMatrix.needsUpdate = true;
      props._dbSigilInkInst.instanceMatrix.needsUpdate = true;
      if (props._dbSigilColored !== shCnt && props._dbSigilInst.instanceColor) { props._dbSigilInst.instanceColor.needsUpdate = true; props._dbSigilColored = shCnt; }
    }
    if (typeof window.getStageBuildingSignposts === 'function') {
      const cryptSigns = window.getStageBuildingSignposts();
      for (let csi = 0; csi < cryptSigns.length; csi++) {
        const sg = cryptSigns[csi];
        const sKey = 'signpost|' + sg.id + '|' + Math.round(sg.gx * 10) + '|' + Math.round(sg.gy * 10);
        props.seenThisFrame.add(sKey);
        let sEnt = props.pool.get(sKey);
        if (!sEnt) {
          const sMesh = makePropMesh('signpost', 1, sg), wpS = api.tileToWorld ? api.tileToWorld(sg.gx, sg.gy) : { x: sg.gx * 2, z: sg.gy * 3.59 };
          sMesh.position.set(wpS.x, 0, wpS.z); sMesh.rotation.y = -0.22; prepPropMesh(sMesh); props.group.add(sMesh);
          sEnt = { mesh: sMesh, arch: 'signpost', gx: sg.gx, gy: sg.gy, wx: wpS.x, wz: wpS.z, rotY: 0, walkIn: null };
          props.pool.set(sKey, sEnt);
        }
        sEnt.mesh.visible = true;
      }
    }
  } else if (props._dbSigilInst) {
    props._dbSigilInst.visible = false;
    if (props._dbSigilInkInst) props._dbSigilInkInst.visible = false;
  }
  const courseObs = mapId === 'calderon' ? window.CALDERON_CAPITAL_LAYOUT?.agilityCourse?.obstacles : window.FIVE_REACHES_LAYOUTS?.[mapId]?.rooftops?.obstacles;
  if (false && api && Array.isArray(courseObs)) {
    if (!props.group) { props.group = new THREE.Group(); api.entityRoot.add(props.group); }
    const caldRoofs = mapId === 'calderon' && !onRoof ? (window.RS25D_MAP?._calderonSectorRoofs || null) : null;
    for (let idx = 0; idx < courseObs.length; idx++) {
      if (!onRoof && idx > 0) continue;
      const ob = courseObs[idx];
      if (caldRoofs && (ob.elevY || 0) > 1.5) {
        const dxO = ob.gx - 66, dyO = ob.gy - 66, rO = Math.hypot(dxO, dyO);
        if (Math.abs(dxO) >= 6.8 && Math.abs(dyO) >= 6.8 && rO >= 24.5 && rO <= 55.0) {
          const sxO = dxO < 0 ? -1 : 1, syO = dyO < 0 ? -1 : 1;
          if (caldRoofs.some((sr) => sr && sr.sx === sxO && sr.sy === syO && sr.roofG && sr.roofG.visible === false)) continue;
        }
      }
      const key = 'rooftop_obs|' + mapId + '_' + idx + '|' + rigTag + '|' + Math.round(ob.gx * 10) + '|' + Math.round(ob.gy * 10); props.seenThisFrame.add(key);
      let entry = props.pool.get(key); if (!entry) {
        const cust = typeof buildCustomPropOverride25D === 'function' ? buildCustomPropOverride25D('rooftop_obs', 'rooftop_obs', 1, ob, api, mp, rig) : null;
        const mesh = cust || makePropMesh('rooftop_obs', 1, ob), wpos = api.tileToWorld ? api.tileToWorld(ob.gx, ob.gy) : { x: ob.gx * 2, z: ob.gy * 3.59 };
        mesh.position.set(wpos.x, typeof ob.elevY === 'number' ? ob.elevY : 0, wpos.z); prepPropMesh(mesh);
        props.group.add(mesh); entry = { mesh, arch: 'rooftop_obs', gx: ob.gx, gy: ob.gy, wx: wpos.x, wz: wpos.z, rotY: 0, walkIn: null }; props.pool.set(key, entry);
      }
      entry.mesh.visible = true;
    }
  }
  const KIT_BLDG_ARCH = props._kitBldgArch || (props._kitBldgArch = { kit_bldg_basilica: 'basilica', kit_bldg_guild: 'guild_hall', kit_bldg_pub: 'pub', kit_bldg_brothel: 'brothel', kit_bldg_bank: 'bank_hall', kit_prop_crypt_stairs: 'crypt_stairs' });
  const l2 = window.RS_THREE_LAYER_MAP_ENGINE?.maps?.[mapId]?.layer2; if (api && l2) {
    if (!props.group) { props.group = new THREE.Group(); api.entityRoot.add(props.group); }
    if (!l2._rsCachedKitBldgs) {
      l2._rsCachedKitBldgs = [];
      for (const [k2, stp] of Object.entries(l2)) {
        if (k2 === '_rsCachedKitBldgs') continue;
        const arch = Array.isArray(stp) && stp[0] === '@img' ? KIT_BLDG_ARCH[stp[1]] : null;
        if (!arch || (mapId === 'calderon' && arch !== 'crypt_stairs')) continue;
        const gx = Number(stp[2]) || 0, gy = Number(stp[3]) || 0, wT = Number(stp[4]) || 8.8, dT = Number(stp[5]) || 5.4, rotY = -((parseFloat(stp[7]) || 0) * Math.PI) / 180;
        l2._rsCachedKitBldgs.push([k2, arch, gx, gy, wT, dT, rotY, 'wb|' + mapId + '|' + k2 + '|' + arch + '|' + Math.round(gx * 10) + '|' + Math.round(gy * 10) + '|' + Math.round(wT * 10) + '|' + Math.round(rotY * 100)]);
      }
    }
    for (let bi = 0; bi < l2._rsCachedKitBldgs.length; bi++) {
      const [, arch, gx, gy, wT, dT, rotY, baseKey] = l2._rsCachedKitBldgs[bi];
      const key = baseKey + '|' + rigTag;
      props.seenThisFrame.add(key); let entry = props.pool.get(key);
      if (!entry) {
        const bObj = { wTiles: wT, dTiles: dT, buildingType: arch };
        const cust = (typeof buildWalkInHallPart1Mesh === 'function' && buildWalkInHallPart1Mesh(arch, arch, bObj, api, mp, rig)) || (typeof buildWalkInHallPart2Mesh === 'function' && buildWalkInHallPart2Mesh(arch, arch, bObj, api, mp, rig)) || null;
        const mesh = cust || makePropMesh(arch, 1, bObj), wpos = api.tileToWorld ? api.tileToWorld(gx, gy) : { x: gx * 2, z: gy * 3.59 };
        mesh.position.set(wpos.x, typeof window.getRS25DSurfaceY === 'function' ? window.getRS25DSurfaceY(gx, gy) : 0, wpos.z); mesh.rotation.y = rotY; prepPropMesh(mesh);
        props.group.add(mesh); entry = { mesh, arch, gx, gy, wx: wpos.x, wz: wpos.z, rotY, walkIn: mesh.userData._walkIn || null }; props.pool.set(key, entry);
      }
      entry.mesh.visible = true;
    }
  }
  const stKeys = props._stKeysBuf || (props._stKeysBuf = []); stKeys.length = 0;
  for (const [k, en] of props.pool) {
    if (!props.seenThisFrame.has(k) || !en.mesh) continue;
    if (!en.mesh.userData?._perfCleaned) prepPropMesh(en.mesh);
    stKeys.push(k);
  }
  const stSig = mapId + '|' + stKeys.join(',');
  if (stSig !== props._staticBatchSig) {
    props._staticBatchSig = stSig;
    if (props._staticBatchGrp) {
      if (props.group && props._staticBatchGrp.parent === props.group) props.group.remove(props._staticBatchGrp);
      props._staticBatchGrp.traverse((ch) => { if (ch.isMesh) { if (ch.geometry?.userData?._rsOwned && !ch.geometry.userData._rsShared) { try { ch.geometry.dispose(); } catch (e) {} } if (ch.material?._rsOwnedMat && !ch.material._rsShared) { try { ch.material.dispose(); } catch (e) {} } } });
      props._staticBatchGrp = null;
    }
    if (props._allRoofsBatchGrp) {
      if (props.group && props._allRoofsBatchGrp.parent === props.group) props.group.remove(props._allRoofsBatchGrp);
      props._allRoofsBatchGrp.traverse((ch) => { if (ch.isMesh) { if (ch.geometry?.userData?._rsOwned && !ch.geometry.userData._rsShared) { try { ch.geometry.dispose(); } catch (e) {} } if (ch.material?._rsOwnedMat && !ch.material._rsShared) { try { ch.material.dispose(); } catch (e) {} } } });
      props._allRoofsBatchGrp = null;
    }
    for (const en0 of props.pool.values()) en0._inAllRoofsBatch = false;
    if (stKeys.length > 1 && typeof batchFn === 'function' && props.group) {
      const bg = new THREE.Group(), rbg = new THREE.Group(); let roofBatchCnt = 0;
      for (let si = 0; si < stKeys.length; si++) {
        const en = props.pool.get(stKeys[si]);
        if (!en || !en.mesh) continue;
        const dynList = [], an = en.mesh.userData?._anim, wiRf = en.walkIn?.roofG || null;
        if (wiRf) {
          wiRf.traverse((ch) => { if (ch.isMesh && ch.geometry) ch.geometry.userData._rsShared = true; });
          const rw = new THREE.Group(); rw.position.copy(en.mesh.position); rw.rotation.copy(en.mesh.rotation); rw.scale.copy(en.mesh.scale);
          const rcl = wiRf.clone(true); rcl.traverse((c) => { c.visible = true; });
          rw.add(rcl); rbg.add(rw); en._inAllRoofsBatch = true; roofBatchCnt++;
        }
        const detachDyn = (node) => { if (node && node.parent) { dynList.push([node.parent, node]); node.parent.remove(node); } };
        detachDyn(wiRf);
        if (an) { detachDyn(an.node); detachDyn(an.ring); }
        if (en.mesh.userData?._forgeBillboard) detachDyn(en.mesh.userData._forgeBillboard);
        if (en.mesh.children.length) {
          en.mesh.traverse((ch) => { if (ch.isMesh && ch.geometry) ch.geometry.userData._rsShared = true; });
          const cl = en.mesh.clone(true);
          cl.traverse((c) => { c.visible = true; });
          bg.add(cl);
        }
        for (let di = dynList.length - 1; di >= 0; di--) dynList[di][0].add(dynList[di][1]);
      }
bg.userData._rsOwner = 'prop_static_batch';
batchFn(bg); props.group.add(bg); props._staticBatchGrp = bg;
if (roofBatchCnt >= 2) { rbg.userData._rsOwner = 'cutaway_roofs_batch'; batchFn(rbg); props.group.add(rbg); props._allRoofsBatchGrp = rbg; }
      else { for (let si = 0; si < stKeys.length; si++) { const e2 = props.pool.get(stKeys[si]); if (e2) e2._inAllRoofsBatch = false; } }
    }
  }
  const useBatch = Boolean(props._staticBatchGrp && stKeys.length > 1);
  if (props._staticBatchGrp) props._staticBatchGrp.visible = useBatch;
  for (let si = 0; si < stKeys.length; si++) {
    const en = props.pool.get(stKeys[si]);
    if (!en || !en.mesh) continue;
    const rf = en.walkIn?.roofG, an = en.mesh.userData?._anim, aNode = an?.node || null, aRing = an?.ring || null, aBb = en.mesh.userData?._forgeBillboard || null;
    if (rf || aNode || aRing || aBb) {
      en.mesh.visible = true;
      if (en._batchChildVis !== useBatch) {
        en._batchChildVis = useBatch;
        for (let ci = 0; ci < en.mesh.children.length; ci++) {
          const ch = en.mesh.children[ci];
          let keep = ch.userData._rsKeepDyn;
          if (keep === undefined) {
            keep = ch === rf || ch === aBb || Boolean(aNode && (ch === aNode || ch.getObjectById?.(aNode.id))) || Boolean(aRing && (ch === aRing || ch.getObjectById?.(aRing.id)));
            ch.userData._rsKeepDyn = keep;
          }
          if (!keep) ch.visible = !useBatch;
        }
      }
    } else if (useBatch) {
      en.mesh.visible = false;
    }
  }
  let sigCnt = 0;
  for (const [key, entry] of props.pool) {
    if (!props.seenThisFrame.has(key)) {
      if (entry.mesh) entry.mesh.visible = false;
      if (!entry.lastSeenMs) entry.lastSeenMs = now;
      if (props.pool.size > 72 && (now - entry.lastSeenMs) > 45000) {
        if (props.group && entry.mesh && entry.mesh.parent === props.group) props.group.remove(entry.mesh);
        if (entry.mesh) entry.mesh.traverse((ch) => { if (ch.isMesh) { if (ch.geometry?.userData?._rsOwned && !ch.geometry.userData._rsShared) { try { ch.geometry.dispose(); } catch (e) {} } if (ch.material?._rsOwnedMat && !ch.material._rsShared) { try { if (ch.material.map && ch.material.map.isCanvasTexture && !ch.material.map._rsShared && !ch.material.map.userData?._rsShared && typeof ch.material.map.dispose === 'function') ch.material.map.dispose(); ch.material.dispose(); } catch (e) {} } } });
        props.pool.delete(key);
      }
      continue;
    }
    entry.lastSeenMs = now;
    if (entry.mesh && !entry.mesh.userData?._perfCleaned) prepPropMesh(entry.mesh);
    sigCnt++;
    if (entry.walkIn && entry.walkIn.roofG) {
      const wi = entry.walkIn;
      if (entry._cosR === undefined) { entry._cosR = Math.cos(entry.rotY || 0); entry._sinR = Math.sin(entry.rotY || 0); }
      const c = entry._cosR, s = entry._sinR, dwx = (pwx || 0) - entry.wx, dwz = (pwz || 0) - entry.wz;
      const lx = dwx * c - dwz * s, lz = dwx * s + dwz * c;
      wi.roofG.visible = !(!onRoof && Math.abs(lx) < wi.halfW - 0.10 && lz > -wi.halfD + 0.10 && lz < wi.halfD + 0.65);
    }
    const a = entry.mesh?.userData?._anim; if (!a) continue;
    if (a.kind === 'float' && a.node) { a.node.position.y = a.baseY + Math.sin(now * 0.0028) * 0.08; a.node.rotation.y += 0.012; if (a.ring) a.ring.rotation.z += 0.018; }
    else if (a.kind === 'flame' && a.node) { const flk = 1 + Math.sin(now * 0.017) * 0.15 + Math.cos(now * 0.029) * 0.10; a.node.scale.set(1, flk, 1); }
    else if (a.kind === 'spin' && a.ring) a.ring.rotation.z -= 0.028;
    else if (a.kind === 'pulse' && a.ring) { const sc = 0.85 + Math.sin(now * 0.005) * 0.22; a.ring.scale.set(sc, sc, 1); }
  }
  if (props._allRoofsBatchGrp) {
    let anyWalkInHid = false;
    for (let si = 0; si < stKeys.length; si++) { const e3 = props.pool.get(stKeys[si]); if (e3 && e3._inAllRoofsBatch && e3.walkIn?.roofG && e3.walkIn.roofG.visible === false) { anyWalkInHid = true; break; } }
    const useRoofBatch = useBatch && !anyWalkInHid;
    props._allRoofsBatchGrp.visible = useRoofBatch;
    for (let si = 0; si < stKeys.length; si++) { const e3 = props.pool.get(stKeys[si]); if (!e3 || !e3._inAllRoofsBatch || !e3.mesh) continue; if (e3.mesh.userData?._anim || e3.mesh.userData?._forgeBillboard) { if (useRoofBatch && e3.walkIn?.roofG) e3.walkIn.roofG.visible = false; } else { e3.mesh.visible = !useRoofBatch; } }
  }
  if (mapId && mapId !== 'wilds' && typeof window.register25DObstacleList === 'function') {
    const sig = stSig + ':' + sigCnt; if (props._lastObsSig !== sig) {
      props._lastObsSig = sig; const obs = []; props.pool.forEach((entry, key) => {
        if (!props.seenThisFrame.has(key)) return;
        if (entry.arch === 'roulette_table' || entry.arch === 'blackjack_table' || entry.arch === 'poker_table') {
          obs.push({ shape: 'box', gx: entry.gx, gy: entry.gy, hw: 0.48, hh: 0.34 });
          return;
        }
        if (entry.walkIn) {
          const wi = entry.walkIn, isMega = wi.halfW >= 20, doorGap = isMega ? Math.max(wi.doorHalfW + 0.85, 5.4) : (wi.doorHalfW + 0.45);
          const rotY = entry.rotY || 0;
        if (Math.abs(rotY) < 0.05) {
          const tW = mp?.TILE_W || 2.0, tZ = mp?.TILE_Z || 3.5901;
          const cxT = entry.wx / tW, cyT = entry.wz / tZ, hwT = wi.halfW / tW, hdT = wi.halfD / tZ;
            const dgX = doorGap / 2.0, dgY = (doorGap * 1.45) / 3.5901;
            const pushSlab = (x0, y0, x1, y1) => {
              if (x1 <= x0 + 0.05 || y1 <= y0 + 0.05) return;
              obs.push({ shape: 'box', gx: (x0 + x1) * 0.5, gy: (y0 + y1) * 0.5, hw: Math.max(0.22, (x1 - x0) * 0.5), hh: Math.max(0.20, (y1 - y0) * 0.5) });
            };
            if (isMega) {
              pushSlab(cxT - hwT, cyT - hdT - 0.16, cxT - dgX, cyT - hdT + 0.28);
              pushSlab(cxT + dgX, cyT - hdT - 0.16, cxT + hwT, cyT - hdT + 0.28);
            } else {
              pushSlab(cxT - hwT, cyT - hdT - 0.16, cxT + hwT, cyT - hdT + 0.28);
            }
            pushSlab(cxT - hwT, cyT + hdT - 0.28, cxT - dgX, cyT + hdT + 0.16);
            pushSlab(cxT + dgX, cyT + hdT - 0.28, cxT + hwT, cyT + hdT + 0.16);
            if (isMega) {
              pushSlab(cxT - hwT - 0.18, cyT - hdT, cxT - hwT + 0.28, cyT - dgY);
              pushSlab(cxT - hwT - 0.18, cyT + dgY, cxT - hwT + 0.28, cyT + hdT);
              pushSlab(cxT + hwT - 0.28, cyT - hdT, cxT + hwT + 0.18, cyT - dgY);
              pushSlab(cxT + hwT - 0.28, cyT + dgY, cxT + hwT + 0.18, cyT + hdT);
            } else {
              pushSlab(cxT - hwT - 0.18, cyT - hdT, cxT - hwT + 0.28, cyT + hdT);
              pushSlab(cxT + hwT - 0.28, cyT - hdT, cxT + hwT + 0.18, cyT + hdT);
            }
          } else {
            const c = Math.cos(rotY), s = Math.sin(rotY);
            const tW = mp?.TILE_W || 2.0, tZ = mp?.TILE_Z || 3.5901;
            const pushLocal = (lx, lz, r = 0.48) => { obs.push({ gx: (entry.wx + lx * c + lz * s) / tW, gy: (entry.wz - lx * s + lz * c) / tZ, r }); };
            for (let lx = -wi.halfW; lx <= wi.halfW; lx += 0.65) { if (!isMega || Math.abs(lx) > doorGap) pushLocal(lx, -wi.halfD + 0.22); if (Math.abs(lx) > doorGap) pushLocal(lx, wi.halfD - 0.22, 0.46); }
            for (let lz = -wi.halfD; lz <= wi.halfD; lz += 0.85) { if (!isMega || Math.abs(lz) > doorGap * 1.45) { pushLocal(-wi.halfW + 0.22, lz); pushLocal(wi.halfW - 0.22, lz); } }
          }
        } else if (entry.arch === 'house') obs.push({ shape: 'box', gx: entry.gx, gy: entry.gy - 0.18, hw: 1.75, hh: 0.82 });
        else if (['mining', 'woodcutting', 'obelisk', 'forge', 'chest', 'artisan_station'].includes(entry.arch)) obs.push({ gx: entry.gx, gy: entry.gy, r: 0.62 });
      }); window.register25DObstacleList(mapId, obs);
    }
  }
  props.seenThisFrame.clear();
  props._frameSeq = (props._frameSeq || 0) + 1;
}

function initProps() {
  const api = window.RS25D;
  if (!api || !api.isReady()) return;
  if (!api._onRenderHooks.includes(animatePropsFrame)) api._onRenderHooks.push(animatePropsFrame);
  wrapInteractiveObjects();
  props.ready = true;
}

  window.RS25D_PROPS = props;
  props.init = initProps;
  initProps();
})();

function buildWalkInHallPart1Mesh(arch, kind, obj, api, mp, rig) { if (!api || !rig) return null; const bType = (obj && obj.buildingType) || arch || kind;
  const isCrypt = kind === 'crypt_stairs' || arch === 'crypt_stairs', isBas = bType === 'basilica' || arch === 'basilica', isBank = bType === 'bank_hall' || arch === 'bank_hall';
  const isClanCitadel = bType === 'clan_citadel' || arch === 'clan_citadel';
  const isMegaBrothel = (bType === 'brothel' || arch === 'brothel') && Number(obj?.wTiles) >= 24, isGuild = !isBas && !isClanCitadel && (bType === 'guild_hall' || arch === 'guild_hall' || kind === 'guild_door');
  if (!isCrypt && !isBas && !isBank && !isGuild && !isMegaBrothel && !isClanCitadel) return null; const TILE_W = (mp && mp.TILE_W) || 2.0, TILE_Z = (mp && mp.TILE_Z) || 3.5901; if (!api._hallMatsP1 || !api._hallMatsP1.rugFelt) {
  const stTex = Array.isArray(api.stoneTexList) ? api.stoneTexList : [];
  const mkM = (c, o) => rig.makeInkMat(Object.assign({ color: c, rough: 1.0, metal: 0.0 }, o || {})), mkA = (k, o) => (typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex(k, o) : (stTex[0] || null)), dk = (mp && mp.dockTex) || stTex[3] || null;
  api._hallMatsP1 = { ashlar: mkM(0x83776a, { map: stTex[1] || null, crease: 0.70 }), paleStone: mkM(0x91867a, { map: stTex[1] || null, crease: 0.68 }), frostStone: mkM(0x7a899c, { map: stTex[1] || null, crease: 0.68 }),
  darkStone: mkM(0x4e4e5c, { map: stTex[2] || null, crease: 0.66 }), obsidian: mkM(0x1e1a28, { map: stTex[2] || null, crease: 0.70 }), floorFlag: mkM(0x8f8578, { map: stTex[0] || null, crease: 0.56 }),
  floorFrost: mkM(0x7c8ca2, { map: stTex[0] || null, crease: 0.56 }), floorWood: mkM(0x6e4c30, { map: dk, crease: 0.58 }), floorParlor: mkM(0x522a2a, { map: dk, crease: 0.56 }),
  timber: mkM(0xbeb2a2, { map: mkA('plaster_timber', { plaster: '#b2a08a', beam: '#322014' }), crease: 0.60 }), timberRose: mkM(0xbcaeb2, { map: mkA('plaster_timber', { plaster: '#b49aa2', beam: '#361722' }), crease: 0.60 }),
  beam: mkM(0x362418, { map: dk, crease: 0.66 }), oak: mkM(0x5c3d24, { map: dk, crease: 0.62 }), mahogany: mkM(0x46221a, { map: dk, crease: 0.62 }),
  iron: mkM(0x1c1a24, { crease: 0.68 }), steel: mkM(0x667080, { crease: 0.60 }), brass: mkM(0xb0822e, { crease: 0.56 }), gold: mkM(0xc49834, { crease: 0.54 }), ivory: mkM(0xb2a696, { crease: 0.52 }),
  rugRoyal: mkM(0x2b4d88, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.54 }), rugCrimson: mkM(0x882433, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.54 }), rugRose: mkM(0xa6395c, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.54 }), rugCrypt: mkM(0x4c206e, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.54 }),
  rugMoss: mkM(0x2d623f, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.54 }), rugTeal: mkM(0x22606c, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.54 }), rugFelt: mkM(0x1b5432, { map: mkA('felt_cloth', { repX: 3, repY: 3 }), crease: 0.54 }),
  rfSlate: mkM(0x465268, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.64 }), rfMage: mkM(0x3f3c76, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.64 }),
  rfBank: mkM(0x3a5e56, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.64 }), rfCrimson: mkM(0x882c3c, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.64 }),
  rfTerra: mkM(0x924634, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.64 }), rfMoss: mkM(0x4c6a44, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.64 }),
  rfPlum: mkM(0x5c3872, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.64 }),
  glGold: mkM(0xffe074, { rough: 0.96, metal: 0.0, crease: 0.34 }), glCyan: mkM(0x67e8f9, { rough: 0.96, metal: 0.0, crease: 0.34 }), glViolet: mkM(0xc084fc, { rough: 0.96, metal: 0.0, crease: 0.34 }),
  glFire: mkM(0xff7b29, { rough: 0.96, metal: 0.0, crease: 0.36 }), glRuby: mkM(0xfb7185, { rough: 0.96, metal: 0.0, crease: 0.34 }), glEmerald: mkM(0x34d399, { rough: 0.96, metal: 0.0, crease: 0.34 })
  }; } const M = api._hallMatsP1, g = new THREE.Group(); const boxW = (p, w, h, d, mat, x, y, z, rx, ry, rz, ink, uS) => { const geo = new THREE.BoxGeometry(w, h, d), nrm = geo.attributes.normal, uv = geo.attributes.uv, s = uS || 0.22;
  for (let i = 0; i < uv.count; i++) { const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), u = uv.getX(i), v = uv.getY(i);
  if (ny > 0.6) uv.setXY(i, u * w * s, v * d * s); else if (nx > 0.6) uv.setXY(i, u * d * s, v * h * s); else uv.setXY(i, u * w * s, v * h * s); } return rig.addG(p, geo, mat, x || 0, y || 0, z || 0, rx || 0, ry || 0, rz || 0, 1, 1, 1, ink || 0.020); };
  if (isCrypt) { boxW(g, 3.3, 0.22, 4.4, M.darkStone, 0, 0.11, 0, 0, 0, 0, 0.022); boxW(g, 2.3, 0.10, 3.4, M.glViolet, 0, 0.06, -0.15, 0, 0, 0, 0.010);
  [[-1.42, 0, 0.36, 1.05, 4.1], [1.42, 0, 0.36, 1.05, 4.1], [0, -1.92, 3.2, 1.35, 0.42]].forEach(([px, pz, pw, ph, pd]) => { boxW(g, pw, ph, pd, M.obsidian, px, ph * 0.5 + 0.12, pz, 0, 0, 0, 0.020); boxW(g, pw + 0.10, 0.14, pd + 0.10, M.iron, px, ph + 0.18, pz, 0, 0, 0, 0.016); });
  boxW(g, 2.6, 2.15, 0.48, M.obsidian, 0, 1.18, -1.85, 0, 0, 0, 0.022); boxW(g, 2.76, 0.16, 0.56, M.gold, 0, 2.30, -1.85, 0, 0, 0, 0.014); boxW(g, 1.7, 1.45, 0.24, M.glViolet, 0, 0.92, -1.68, 0, 0, 0, 0.014);
  for (let s = 0; s < 6; s++) boxW(g, 2.15, 0.16, 0.46, s % 2 ? M.darkStone : M.obsidian, 0, Math.max(0.08, 0.30 - s * 0.04), 1.45 - s * 0.50, 0, 0, 0, 0.014);
  [-1.42, 1.42].forEach(sx => { rig.addG(g, new THREE.CylinderGeometry(0.14, 0.18, 0.85, 6), M.iron, sx, 1.55, 1.85, 0, 0, 0, 1, 1, 1, 0.014); rig.addG(g, new THREE.OctahedronGeometry(0.22, 0), M.glViolet, sx, 2.12, 1.85, 0, 0, 0, 0.9, 1.35, 0.9, 0.014); });
  return g; } const defW = isBas ? 13.0 : (isBank ? 8.4 : 9.6), defD = isBas ? 8.0 : (isBank ? 5.2 : 5.8), wT = Number(obj.wTiles) || defW, dT = Number(obj.dTiles) || defD, isMega = wT >= 24;
  const W = wT * TILE_W, D = dT * TILE_Z, hW = W * 0.5, hD = D * 0.5, wallT = isMega ? 0.68 : 0.52; const wallH = isBas ? (isMega ? 5.20 : 4.20) : (isMega ? 4.55 : (isBank ? 3.55 : 3.45)), dHW = isMega ? 4.80 : (isBas ? 2.60 : (isBank ? 2.25 : 2.35));
  const roofG = new THREE.Group(); const buildShell = (mWall, mFloor, mTrim, mRoof, rH, mWainscot) => { boxW(g, W + 0.72, 0.18, D + 0.72, mTrim, 0, 0.09, 0, 0, 0, 0, 0.022); boxW(g, W - 0.16, 0.08, D - 0.16, mFloor, 0, 0.19, 0, 0, 0, 0, 0.014, 0.26);
  const segW = Math.max(1.2, hW - dHW), sideGap = dHW * 1.35, segD = Math.max(1.4, hD - sideGap); if (isMega) { [-1, 1].forEach(s => { const cx = s * (dHW + segW * 0.5), cz = s * (sideGap + segD * 0.5);
  boxW(g, segW, wallH, wallT, mWall, cx, 0.18 + wallH * 0.5, -hD + wallT * 0.5, 0, 0, 0, 0.024); boxW(g, wallT, wallH, segD, mWall, -hW + wallT * 0.5, 0.18 + wallH * 0.5, cz, 0, 0, 0, 0.024);
  boxW(g, wallT, wallH, segD, mWall, hW - wallT * 0.5, 0.18 + wallH * 0.5, cz, 0, 0, 0, 0.024); boxW(g, 0.72, wallH + 0.34, 0.82, mTrim, s * (dHW + 0.24), 0.18 + (wallH + 0.34) * 0.5, -hD + 0.18, 0, 0, 0, 0.020); });
  boxW(g, dHW * 2 + 1.2, 0.78, 0.86, mTrim, 0, 0.18 + wallH - 0.18, -hD + 0.16, 0, 0, 0, 0.022); [-hW + 0.18, hW - 0.18].forEach(sx => boxW(g, 0.86, 0.78, sideGap * 2 + 1.2, mTrim, sx, 0.18 + wallH - 0.18, 0, 0, 0, 0.022)); } else {
  boxW(g, W, wallH, wallT, mWall, 0, 0.18 + wallH * 0.5, -hD + wallT * 0.5, 0, 0, 0, 0.024); boxW(g, wallT, wallH, D - wallT * 2, mWall, -hW + wallT * 0.5, 0.18 + wallH * 0.5, 0, 0, 0, 0, 0.024);
  boxW(g, wallT, wallH, D - wallT * 2, mWall, hW - wallT * 0.5, 0.18 + wallH * 0.5, 0, 0, 0, 0, 0.024); } if (mWainscot && !isMega) { boxW(g, W + 0.16, 1.22, wallT + 0.14, mWainscot, 0, 0.78, -hD + wallT * 0.5, 0, 0, 0, 0.016);
  [-1, 1].forEach(s => { boxW(g, wallT + 0.14, 1.22, D - wallT * 2, mWainscot, s * (hW - wallT * 0.5), 0.78, 0, 0, 0, 0, 0.016); boxW(g, segW + 0.08, 1.22, wallT + 0.14, mWainscot, s * (dHW + segW * 0.5), 0.78, hD - wallT * 0.5, 0, 0, 0, 0.016); }); }
  [-1, 1].forEach(s => { boxW(g, segW, wallH, wallT, mWall, s * (dHW + segW * 0.5), 0.18 + wallH * 0.5, hD - wallT * 0.5, 0, 0, 0, 0.024); boxW(g, 0.72, wallH + 0.34, 0.80, mTrim, s * (dHW + 0.22), 0.18 + (wallH + 0.34) * 0.5, hD - 0.16, 0, 0, 0, 0.020); });
  boxW(g, dHW * 2 + 1.2, 0.76, 0.84, mTrim, 0, 0.18 + wallH - 0.18, hD - 0.14, 0, 0, 0, 0.022); boxW(g, W + 0.36, 0.22, D + 0.36, M.iron, 0, 0.18 + wallH + 0.08, 0, 0, 0, 0, 0.020);
  const halfSpan = hW + 0.65, slopeLen = Math.hypot(halfSpan, rH) * 0.985, ang = Math.atan2(rH, halfSpan); boxW(roofG, slopeLen, 0.24, D + 1.05, mRoof, -halfSpan * 0.5, 0.38 + wallH + rH * 0.5, 0, 0, 0, ang, 0.026, 0.24);
  boxW(roofG, slopeLen, 0.24, D + 1.05, mRoof, halfSpan * 0.5, 0.38 + wallH + rH * 0.5, 0, 0, 0, -ang, 0.026, 0.24); boxW(roofG, 0.44, 0.36, D + 1.25, M.beam, 0, 0.42 + wallH + rH + 0.06, 0, 0, 0, 0, 0.020);
  const gSh = new THREE.Shape(); gSh.moveTo(-hW + 0.16, 0); gSh.lineTo(hW - 0.16, 0); gSh.lineTo(0, Math.max(0.4, rH - 0.16)); gSh.closePath(); const gGeo = new THREE.ExtrudeGeometry(gSh, { depth: 0.36, bevelEnabled: false }), gUv = gGeo.attributes.uv; if (gUv) { for (let i = 0; i < gUv.count; i++) gUv.setXY(i, (gUv.getX(i) + hW) / Math.max(1, W), gUv.getY(i) / Math.max(0.5, rH)); gUv.needsUpdate = true; } [-hD + 0.18, hD - 0.18].forEach(gz => rig.addG(roofG, gGeo, mWall, 0, 0.38 + wallH, gz - 0.18, 0, 0, 0, 1, 1, 1, 0.018));
  }; if (isBas) { const isMage = obj && obj.guildId === 'mages'; buildShell(isMage ? M.frostStone : M.paleStone, isMage ? M.floorFrost : M.floorFlag, M.darkStone, isMage ? M.rfMage : M.rfSlate, isMega ? 5.6 : (isMage ? 2.95 : 3.25), null);
  const lancetMat = isMage ? M.glCyan : M.glGold;
  [-0.66, -0.32, 0.32, 0.66].forEach(fz => { const lz = fz * (D - 4.2); [-1, 1].forEach(s => { boxW(g, 1.15, 3.6, 0.96, M.darkStone, s * (hW + 0.52), 1.95, lz, 0, 0, 0, 0.020); boxW(g, 0.92, 0.42, 0.80, M.paleStone, s * (hW + 0.15), 4.15, lz, 0, 0, s * -0.58, 0.016); boxW(g, wallT + 0.14, 2.35, 1.15, lancetMat, s * (hW - wallT * 0.5), 2.65, lz, 0, 0, 0, 0.014); }); });
  if (!isMage) { const az = isMega ? 34.0 : (-hD + 2.8);
  // Framed South Rose Window
  rig.addG(roofG, new THREE.CylinderGeometry(isMega ? 2.8 : 1.55, isMega ? 2.8 : 1.55, 0.44, 16), M.darkStone, 0, wallH + (isMega ? 2.55 : 1.45), hD - 0.14, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.020);
  rig.addG(roofG, new THREE.CylinderGeometry(isMega ? 2.25 : 1.25, isMega ? 2.25 : 1.25, 0.58, 16), M.glCyan, 0, wallH + (isMega ? 2.55 : 1.45), hD - 0.16, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.016);
  rig.addG(roofG, new THREE.TorusGeometry(isMega ? 1.25 : 0.65, 0.14, 6, 12), M.gold, 0, wallH + (isMega ? 2.55 : 1.45), hD + 0.14, 0, 0, 0, 1, 1, 1, 0.012);
  if (isMega) {
    // Basilica Cross-Transept Roof + Central Octagonal Drum, Ribbed Dome, Lantern & Finial
    const trSpan = D * 0.24, trSlope = Math.hypot(trSpan, 5.2), trAng = Math.atan2(5.2, trSpan);
    boxW(roofG, W + 2.4, 0.26, trSlope, M.rfSlate, 0, wallH + 3.0, -trSpan * 0.5, -trAng, 0, 0, 0.024, 0.24);
    boxW(roofG, W + 2.4, 0.26, trSlope, M.rfSlate, 0, wallH + 3.0, trSpan * 0.5, trAng, 0, 0, 0.024, 0.24);
    boxW(roofG, W + 2.6, 0.42, 0.46, M.gold, 0, wallH + 5.75, 0, 0, 0, 0, 0.020);
    rig.addG(roofG, new THREE.CylinderGeometry(7.2, 7.6, 3.6, 8), M.paleStone, 0, wallH + 6.4, 0, 0, Math.PI / 8, 0, 1, 1, 1, 0.026);
    rig.addG(roofG, new THREE.CylinderGeometry(7.7, 7.7, 0.48, 8), M.darkStone, 0, wallH + 8.3, 0, 0, Math.PI / 8, 0, 1, 1, 1, 0.020);
    for (let di = 0; di < 8; di++) { const da = (di / 8) * Math.PI * 2; boxW(roofG, 1.25, 1.9, 0.28, M.glGold, Math.sin(da) * 7.35, wallH + 6.5, Math.cos(da) * 7.35, 0, da, 0, 0.012); }
    rig.addG(roofG, new THREE.SphereGeometry(7.0, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), M.rfSlate, 0, wallH + 8.2, 0, 0, 0, 0, 1, 0.85, 1, 0.026);
    rig.addG(roofG, new THREE.CylinderGeometry(1.75, 1.95, 2.6, 8), M.paleStone, 0, wallH + 14.8, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(roofG, new THREE.CylinderGeometry(1.35, 1.35, 1.6, 8), M.glGold, 0, wallH + 14.9, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(roofG, new THREE.ConeGeometry(1.95, 4.6, 8), M.gold, 0, wallH + 18.2, 0, 0, 0, 0, 1, 1, 1, 0.022);
    // Twin Gothic Front Belfry Spires + Rear Apse Cupola
    [[-hW + 4.4, hD - 4.8], [hW - 4.4, hD - 4.8]].forEach(([tx, tz]) => {
      boxW(roofG, 5.2, 6.2, 5.2, M.paleStone, tx, wallH + 3.1, tz, 0, 0, 0, 0.024);
      boxW(roofG, 5.6, 0.52, 5.6, M.darkStone, tx, wallH + 6.3, tz, 0, 0, 0, 0.020);
      boxW(roofG, 1.6, 2.4, 5.4, M.glGold, tx, wallH + 4.1, tz, 0, 0, 0, 0.014);
      boxW(roofG, 5.4, 2.4, 1.6, M.glGold, tx, wallH + 4.1, tz, 0, 0, 0, 0.014);
      rig.addG(roofG, new THREE.ConeGeometry(3.4, 7.2, 8), M.rfSlate, tx, wallH + 10.1, tz, 0, 0, 0, 1, 1, 1, 0.024);
      rig.addG(roofG, new THREE.OctahedronGeometry(0.65, 0), M.gold, tx, wallH + 14.0, tz, 0, 0, 0, 0.9, 1.6, 0.9, 0.016);
    });
    // Nave Clerestory Spine Finials
    [-26, -15, 15, 26].forEach(cz => { boxW(roofG, 1.8, 1.4, 2.4, M.paleStone, 0, wallH + 6.3, cz, 0, 0, 0, 0.016); rig.addG(roofG, new THREE.ConeGeometry(0.85, 2.2, 6), M.gold, 0, wallH + 8.0, cz, 0, 0, 0, 1, 1, 1, 0.014); });
  } else {
    const bx = -hW + 3.6, bz = -hD + 6.2;
    boxW(roofG, 4.2, 3.6, 4.2, M.paleStone, bx, wallH + 2.1, bz, 0, 0, 0, 0.024); rig.addG(roofG, new THREE.ConeGeometry(2.8, 3.6, 8), M.rfSlate, bx, wallH + 5.7, bz, 0, 0, 0, 1, 1, 1, 0.024);
  }
  boxW(g, isMega ? 7.2 : 3.4, 0.06, D * 0.72, M.rugRoyal, 0, 0.24, 0, 0, 0, 0, 0.012); boxW(g, 7.6, 0.06, 6.4, M.rugCrypt, 11.0, 0.24, 16.1, 0, 0, 0, 0.012);
  [-hW * 0.38, hW * 0.38].forEach(cx => [-0.32, -0.12, 0.12, 0.32].forEach(fz => { rig.addG(g, new THREE.CylinderGeometry(0.42, 0.52, wallH - 0.25, 10), M.ivory, cx, wallH * 0.5, D * fz, 0, 0, 0, 1, 1, 1, 0.020); boxW(g, 4.2, 0.58, 0.84, M.oak, cx * 0.65, 0.54, D * fz + 2.2, 0, 0, 0, 0.016); }));
  boxW(g, 9.6, 0.28, 5.2, M.ivory, 20.0, 0.34, az, 0, 0, 0, 0.020); boxW(g, 4.2, 1.18, 1.65, M.ivory, 20.0, 1.24, az, 0, 0, 0, 0.020);
  boxW(g, 4.4, 0.18, 1.8, M.gold, 20.0, 1.88, az, 0, 0, 0, 0.016); rig.addG(g, new THREE.OctahedronGeometry(0.55, 0), M.glCyan, 20.0, 2.75, az, 0, 0, 0, 1, 1.45, 1, 0.016); } else {
  rig.addG(roofG, new THREE.CylinderGeometry(1.35, 1.35, 0.56, 12), M.glViolet, 0, wallH + 1.45, hD - 0.16, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.018);
  rig.addG(roofG, new THREE.ConeGeometry(1.85, 3.4, 8), M.rfMage, 0, wallH + 4.45, 0, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(g, new THREE.CylinderGeometry(3.2, 3.2, 0.06, 16), M.rugCrypt, 0, 0.24, -0.4, 0, 0, 0, 1, 1, 1.15, 0.012);
  boxW(g, 6.2, 0.34, 3.4, M.frostStone, 0, 0.36, -hD + 2.5, 0, 0, 0, 0.016); rig.addG(g, new THREE.OctahedronGeometry(0.42, 0), M.glViolet, 0, 2.05, -hD + 2.4, 0, 0, 0, 1, 1.35, 1, 0.014); } } else if (isClanCitadel) {
  buildShell(M.ashlar, M.floorFlag, M.darkStone, M.rfSlate, 3.6, null);
  // 4 Crenellated Corner Watchtowers & Battlements
  [[-hW + 3.2, -hD + 3.2], [hW - 3.2, -hD + 3.2], [-hW + 3.2, hD - 3.2], [hW - 3.2, hD - 3.2]].forEach(([tx, tz]) => {
    boxW(roofG, 6.2, 5.4, 6.2, M.darkStone, tx, wallH + 2.7, tz, 0, 0, 0, 0.024);
    boxW(roofG, 6.8, 0.75, 6.8, M.ashlar, tx, wallH + 5.6, tz, 0, 0, 0, 0.020);
    [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]].forEach(([mx, mz]) => boxW(roofG, 1.4, 1.25, 1.4, M.darkStone, tx + mx, wallH + 6.55, tz + mz, 0, 0, 0, 0.016));
    rig.addG(roofG, new THREE.CylinderGeometry(0.42, 0.56, 1.1, 8), M.iron, tx, wallH + 6.45, tz, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(roofG, new THREE.OctahedronGeometry(0.68, 0), M.glFire, tx, wallH + 7.55, tz, 0, 0, 0, 1, 1.35, 1, 0.014);
  });
  // Central Keep Crown & Clan Standard Spire
  boxW(roofG, 14.5, 3.8, 14.5, M.ashlar, 0, wallH + 4.8, 0, 0, 0, 0, 0.026);
  boxW(roofG, 15.2, 0.72, 15.2, M.darkStone, 0, wallH + 6.95, 0, 0, 0, 0, 0.022);
  [-5.8, -1.9, 1.9, 5.8].forEach(mp2 => { boxW(roofG, 1.5, 1.15, 1.2, M.darkStone, mp2, wallH + 7.8, 7.0, 0, 0, 0, 0.014); boxW(roofG, 1.5, 1.15, 1.2, M.darkStone, mp2, wallH + 7.8, -7.0, 0, 0, 0, 0.014); });
  rig.addG(roofG, new THREE.CylinderGeometry(0.24, 0.30, 7.6, 8), M.gold, 0, wallH + 10.6, 0, 0, 0, 0, 1, 1, 1, 0.016);
  boxW(roofG, 4.8, 2.4, 0.18, M.rugRoyal, 2.5, wallH + 12.6, 0, 0, 0, 0, 0.014);
  // Great Hall Interior: Royal Carpet, Clan Throne Dais, Tribute Vaults & War Table
  boxW(g, 9.2, 0.06, D * 0.76, M.rugRoyal, 0, 0.24, 0, 0, 0, 0, 0.014);
  boxW(g, 14.0, 0.48, 7.2, M.darkStone, 0, 0.44, -hD + 9.0, 0, 0, 0, 0.020);
  boxW(g, 4.2, 2.6, 1.8, M.mahogany, 0, 1.95, -hD + 7.4, 0, 0, 0, 0.018);
  boxW(g, 4.5, 0.24, 2.0, M.gold, 0, 3.35, -hD + 7.4, 0, 0, 0, 0.016);
  [-8.5, 8.5].forEach(vx => { boxW(g, 3.2, 1.45, 2.1, M.iron, vx, 0.95, -hD + 10.2, 0, 0, 0, 0.018); boxW(g, 3.35, 0.22, 2.25, M.gold, vx, 1.72, -hD + 10.2, 0, 0, 0, 0.014); });
  boxW(g, 8.1, 0.16, 4.9, M.iron, 0, 0.26, 4.0, 0, 0, 0, 0.018);
  boxW(g, 7.8, 1.08, 4.6, M.oak, 0, 0.84, 4.0, 0, 0, 0, 0.024);
  rig.addG(g, new THREE.CylinderGeometry(2.02, 2.08, 0.14, 10), M.obsidian, 0, 1.44, 4.0, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(g, new THREE.CylinderGeometry(1.8, 1.95, 0.16, 10), M.glCyan, 0, 1.47, 4.0, 0, 0, 0, 1, 1, 1, 0.016);
  [-18.5, 18.5].forEach((rx, ri) => [-12.0, 18.0].forEach((rz, zi) => {
    boxW(g, 2.4, 0.20, 0.72, M.beam, rx, 0.28, rz, 0, 0, 0, 0.016);
    boxW(g, 0.16, 2.25, 0.18, M.iron, rx - 0.85, 1.32, rz, 0, 0, 0, 0.014);
    boxW(g, 0.16, 2.25, 0.18, M.iron, rx + 0.85, 1.32, rz, 0, 0, 0, 0.014);
    boxW(g, 0.18, 1.75, 0.12, (ri + zi) % 2 ? M.gold : M.steel, rx - 0.28, 1.24, rz + 0.08, 0.08, 0, 0.05, 0.012);
    boxW(g, 0.18, 1.75, 0.12, (ri + zi) % 2 ? M.steel : M.gold, rx + 0.28, 1.24, rz + 0.08, 0.08, 0, -0.05, 0.012);
  }));
  [-12.5, 12.5].forEach(px => [-28, -10, 10, 28].forEach(pz => { rig.addG(g, new THREE.CylinderGeometry(0.55, 0.68, wallH - 0.2, 8), M.darkStone, px, wallH * 0.5, pz, 0, 0, 0, 1, 1, 1, 0.020); boxW(g, 1.35, 2.4, 0.16, M.rugRoyal, px, wallH * 0.62, pz + 0.62, 0, 0, 0, 0.012); }));
  } else if (isMegaBrothel) {
  buildShell(M.timberRose, M.floorParlor, M.obsidian, M.rfCrimson, 4.10, null); boxW(g, W * 0.42, 0.06, D * 0.78, M.rugCrimson, -17.0, 0.24, 0, 0, 0, 0, 0.014); boxW(g, W * 0.46, 0.07, D * 0.78, M.rugFelt, 9.0, 0.25, 0, 0, 0, 0, 0.016);
  [[-27, -53], [-18, -50], [-25, -33]].forEach(([bx, bz]) => { boxW(g, 4.8, 0.52, 3.2, M.rugRose, bx, 0.48, bz, 0, 0, 0, 0.018); boxW(g, 5.0, 2.45, 0.28, M.mahogany, bx, 1.42, bz - 1.55, 0, 0, 0, 0.016); rig.addG(g, new THREE.OctahedronGeometry(0.34, 0), M.glRuby, bx, 2.35, bz - 1.35, 0, 0, 0, 1, 1.3, 1, 0.014); });
  boxW(g, 5.4, 1.08, 1.25, M.mahogany, 6.0, 0.76, -34.0, 0, 0, 0, 0.020); boxW(g, 5.6, 0.16, 1.42, M.gold, 6.0, 1.36, -34.0, 0, 0, 0, 0.016);
  [-42, -26, -12].forEach(rz => { rig.addG(g, new THREE.CylinderGeometry(0.10, 0.16, 1.15, 7), M.gold, -5.5, 0.78, rz, 0, 0, 0, 1, 1, 1, 0.012); rig.addG(g, new THREE.OctahedronGeometry(0.24, 0), M.glGold, -5.5, 1.52, rz, 0, 0, 0, 1, 1.25, 1, 0.012); });
  } else if (isBank) { buildShell(M.ashlar, M.ivory, M.darkStone, M.rfBank, 2.35, null); boxW(g, 3.2, 0.04, hD + 1.2, M.rugCrimson, 0, 0.285, hD * 0.42, 0, 0, 0, 0.010);
  boxW(g, 3.44, 0.04, hD + 1.44, M.gold, 0, 0.262, hD * 0.42, 0, 0, 0, 0.008);
  const cntW = W - 4.4; boxW(g, cntW, 1.12, 0.92, M.mahogany, 0.75, 0.76, -1.55, 0, 0, 0, 0.018); boxW(g, cntW + 0.24, 0.14, 1.12, M.ivory, 0.75, 1.38, -1.55, 0, 0, 0, 0.014);
  for (let b = -cntW * 0.44; b <= cntW * 0.45; b += 0.62) rig.addG(g, new THREE.CylinderGeometry(0.04, 0.04, 1.35, 6), M.brass, 0.75 + b, 2.12, -1.55, 0, 0, 0, 1, 1, 1, 0.008);
  rig.addG(g, new THREE.CylinderGeometry(1.52, 1.52, 0.62, 16), M.iron, 0, 1.88, -hD + 0.62, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.022); rig.addG(g, new THREE.CylinderGeometry(1.22, 1.22, 0.68, 16), M.steel, 0, 1.88, -hD + 0.68, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.018);
  [-1, 1].forEach(s => {
    const bx = s * Math.max(1.8, hW - 1.65), bz = hD * 0.45;
    boxW(g, 1.18, 0.72, 0.82, M.iron, bx, 0.54, bz, 0, s * -0.14, 0, 0.018);
    boxW(g, 1.24, 0.12, 0.88, M.brass, bx, 0.94, bz, 0, s * -0.14, 0, 0.014);
    rig.addG(g, new THREE.CylinderGeometry(0.10, 0.14, 1.48, 6), M.brass, bx + s * 0.42, 0.92, bz - 0.24, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(g, new THREE.OctahedronGeometry(0.20, 0), M.glGold, bx + s * 0.42, 1.76, bz - 0.24, 0, 0, 0, 0.85, 1.35, 0.85, 0.010);
  });
  } else if (isGuild) { const gId = (obj && obj.guildId) || 'slayers', isSlayerHall = gId === 'slayers' || gId === 'slayer';
  const rfMap = { slayers: M.rfTerra, slayer: M.rfTerra, fighters: M.rfTerra, archers: M.rfMoss, anglers: M.rfSlate, thieves: M.rfPlum };
  const rgMap = { slayers: M.rugCrimson, slayer: M.rugCrimson, fighters: M.rugCrimson, archers: M.rugMoss, anglers: M.rugTeal, thieves: M.rugCrypt };
  buildShell((isSlayerHall && isMega) ? M.oak : M.timber, M.floorWood, (isSlayerHall && isMega) ? M.beam : M.ashlar, rfMap[gId] || M.rfCrimson, (isSlayerHall && isMega) ? 5.65 : (isMega ? 3.95 : 2.45), M.ashlar);
  boxW(g, isMega ? 8.4 : 4.2, 0.06, D * 0.68, rgMap[gId] || M.rugCrimson, 0, 0.25, 0, 0, 0, 0, 0.012); if (isSlayerHall && isMega) {
  // Hunting Lodge Exterior: Corner Log Quoins, Exposed Timber A-Frame Rafters, Stone Hearth Chimney & Warm Dormers
  [[-hW + 0.35, -hD + 0.35], [hW - 0.35, -hD + 0.35], [-hW + 0.35, hD - 0.35], [hW - 0.35, hD - 0.35]].forEach(([lx, lz]) => { boxW(g, 1.35, wallH + 0.55, 1.35, M.beam, lx, wallH * 0.5 + 0.25, lz, 0, 0, 0, 0.022); boxW(g, 1.65, 1.45, 1.65, M.ashlar, lx, 0.90, lz, 0, 0, 0, 0.018); });
  [-44, -22, 0, 22, 44].forEach(rz => { boxW(roofG, W + 2.8, 0.42, 0.58, M.beam, 0, wallH + 0.62, rz, 0, 0, 0, 0.018); boxW(roofG, 0.68, 0.62, 0.72, M.beam, 0, wallH + 6.18, rz, 0, 0, 0, 0.016); });
  // Massive Stone Hunting-Lodge Chimney Stack + Roaring Interior Hearth
  boxW(roofG, 5.2, 10.6, 4.6, M.ashlar, -10.5, wallH + 4.4, -8.0, 0, 0, 0, 0.024);
  boxW(roofG, 5.8, 0.72, 5.2, M.darkStone, -10.5, wallH + 9.9, -8.0, 0, 0, 0, 0.020);
  boxW(g, 5.8, 3.6, 3.2, M.ashlar, -10.5, 1.95, -8.0, 0, 0, 0, 0.022);
  boxW(g, 3.4, 1.75, 1.45, M.glFire, -10.5, 1.15, -6.95, 0, 0, 0, 0.014);
  // Warm Lodge Roof Dormers & Front Crossed-Beam Trophy Crest
  [-24, 24].forEach(dz => [-1, 1].forEach(s => { boxW(roofG, 4.6, 2.8, 4.2, M.oak, s * (hW * 0.48), wallH + 3.6, dz, 0, 0, 0, 0.020); boxW(roofG, 0.28, 1.65, 2.4, M.glGold, s * (hW * 0.48 + 2.25), wallH + 3.5, dz, 0, 0, 0, 0.014); }));
  boxW(roofG, 5.2, 0.34, 0.34, M.gold, 0, wallH + 4.4, hD + 0.18, 0, 0, 0.62, 0.016); boxW(roofG, 5.2, 0.34, 0.34, M.gold, 0, wallH + 4.4, hD + 0.18, 0, 0, -0.62, 0.016);
  // North-Center Pub Bar, Casks, Slayer War Table & Crucible Vat
  boxW(g, 11.5, 1.16, 1.25, M.oak, 8.5, 0.78, -46.5, 0, 0, 0, 0.020); boxW(g, 11.8, 0.16, 1.45, M.mahogany, 8.5, 1.42, -46.5, 0, 0, 0, 0.016);
  [4.0, 8.5, 13.0].forEach(cx => rig.addG(g, new THREE.CylinderGeometry(0.66, 0.74, 1.55, 10), M.oak, cx, 1.18, -51.5, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.018));
  [[-4, -34], [6, -24], [-6, -20]].forEach(([tx, tz]) => { rig.addG(g, new THREE.CylinderGeometry(1.35, 1.35, 0.16, 12), M.oak, tx, 0.94, tz, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(g, new THREE.CylinderGeometry(0.28, 0.42, 0.76, 8), M.beam, tx, 0.54, tz, 0, 0, 0, 1, 1, 1, 0.014); });
  boxW(g, 5.6, 1.05, 3.2, M.oak, 23.0, 0.72, -44.5, 0, 0, 0, 0.020); rig.addG(g, new THREE.CylinderGeometry(1.35, 1.48, 0.16, 12), M.glRuby, 23.0, 1.32, -44.5, 0, 0, 0, 1, 1, 1, 0.016);
  rig.addG(g, new THREE.CylinderGeometry(1.05, 1.25, 2.35, 10), M.obsidian, 31.5, 1.36, -35.9, 0, 0, 0, 1, 1, 1, 0.022); rig.addG(g, new THREE.CylinderGeometry(0.78, 0.78, 1.95, 10), M.glEmerald, 31.5, 1.56, -35.9, 0, 0, 0, 1, 1, 1, 0.014); rig.addG(g, new THREE.OctahedronGeometry(0.52, 0), M.glRuby, 31.5, 3.15, -35.9, 0, 0, 0, 1, 1.4, 1, 0.016);
  // West Wing Velvet Suites (Moved from Former Hotel)
  boxW(g, 19.0, 0.06, 38.0, M.rugCrimson, -22.5, 0.24, -31.0, 0, 0, 0, 0.014);
  [[-26, -42], [-17, -38], [-23, -20]].forEach(([bx, bz]) => { boxW(g, 4.6, 0.52, 3.1, M.rugRose, bx, 0.48, bz, 0, 0, 0, 0.018); boxW(g, 4.8, 2.35, 0.28, M.mahogany, bx, 1.38, bz - 1.5, 0, 0, 0, 0.016); rig.addG(g, new THREE.OctahedronGeometry(0.32, 0), M.glRuby, bx, 2.28, bz - 1.3, 0, 0, 0, 1, 1.3, 1, 0.014); });
  // South-East Gambling Floor for Roulette Tables #1 & #2
  boxW(g, 24.0, 0.07, 34.0, M.rugFelt, 18.0, 0.25, 28.0, 0, 0, 0, 0.016);
  [[8.0, 16.0], [28.0, 16.0], [8.0, 40.0], [28.0, 40.0]].forEach(([lx, lz]) => { rig.addG(g, new THREE.CylinderGeometry(0.11, 0.16, 1.2, 7), M.gold, lx, 0.80, lz, 0, 0, 0, 1, 1, 1, 0.012); rig.addG(g, new THREE.OctahedronGeometry(0.24, 0), M.glGold, lx, 1.56, lz, 0, 0, 0, 1, 1.25, 1, 0.012); });
  } else if (isSlayerHall || gId === 'fighters') { boxW(g, 3.2, 0.92, 2.0, M.oak, 0, 0.68, 1.45, 0, 0, 0, 0.016); rig.addG(g, new THREE.CylinderGeometry(0.92, 1.02, 0.14, 10), isSlayerHall ? M.glRuby : M.brass, 0, 1.20, 1.45, 0, 0, 0, 1, 1, 1, 0.012);
  if (gId === 'fighters') boxW(g, 1.25, 0.88, 0.72, M.iron, hW - 2.2, 0.64, -4.6, 0, 0, 0, 0.016); } else if (gId === 'archers') {
  [-4.2, 4.2].forEach(tx => { rig.addG(g, new THREE.CylinderGeometry(0.78, 0.78, 0.28, 12), M.brass, tx, 1.45, -hD + 1.35, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.016); rig.addG(g, new THREE.CylinderGeometry(0.32, 0.32, 0.32, 10), M.glRuby, tx, 1.45, -hD + 1.38, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.012); });
  } else if (gId === 'anglers') { rig.addG(g, new THREE.ConeGeometry(0.48, 2.6, 8), M.glCyan, 0, 2.65, -hD + 0.92, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.016); boxW(g, 2.8, 0.92, 1.55, M.oak, -hW + 2.5, 0.68, 4.0, 0, 0, 0, 0.016); } else {
  boxW(g, 3.0, 0.92, 1.65, M.mahogany, 0, 0.68, 4.2, 0, 0, 0, 0.016); boxW(g, 0.95, 0.36, 0.65, M.gold, -0.45, 1.30, 4.2, 0, 0.2, 0, 0.012); } } g.add(roofG); g.userData._walkIn = { roofG, halfW: hW, halfD: hD, doorHalfW: dHW }; return g; }

function buildWalkInHallPart2Mesh(arch, kind, obj, api, mp, rig) { if (!api || !rig) return null; const bType = (obj && obj.buildingType) || arch || kind; const isPub = bType === 'pub' || arch === 'pub';
  const isBrothel = bType === 'brothel' || arch === 'brothel'; if (!isPub && !isBrothel) return null; const TILE_W = (mp && mp.TILE_W) || 2.0, TILE_Z = (mp && mp.TILE_Z) || 3.5901; if (!api._hallMatsP2) {
  const stTex = Array.isArray(api.stoneTexList) ? api.stoneTexList : [];
  const mkM = (c, o) => rig.makeInkMat(Object.assign({ color: c, rough: 1.0, metal: 0.0 }, o || {})); const mkA = (k, o) => (typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex(k, o) : (stTex[0] || null));
  const dk = (mp && mp.dockTex) || stTex[3] || null; api._hallMatsP2 = { stone: mkM(0x70685f, { map: stTex[1] || null, crease: 0.68 }), creamStone: mkM(0x90857a, { map: stTex[1] || null, crease: 0.66 }),
  darkStone: mkM(0x4b4e5a, { map: stTex[2] || null, crease: 0.64 }), obsidian: mkM(0x221d2b, { map: stTex[2] || null, crease: 0.68 }), floorOak: mkM(0x6b492c, { map: dk, crease: 0.56 }), floorParlor: mkM(0x522a2a, { map: dk, crease: 0.54 }),
  timberWarm: mkM(0xbcb09e, { map: mkA('plaster_timber', { plaster: '#b09c84', beam: '#322014' }), crease: 0.58 }), timberRose: mkM(0xbcaeb2, { map: mkA('plaster_timber', { plaster: '#b49aa2', beam: '#361722' }), crease: 0.58 }),
  beam: mkM(0x342216, { map: dk, crease: 0.64 }), oak: mkM(0x5c3c24, { map: dk, crease: 0.58 }), cask: mkM(0x6b4426, { map: dk, crease: 0.60 }), mahogany: mkM(0x421e19, { map: dk, crease: 0.60 }), iron: mkM(0x1d1b26, { crease: 0.66 }),
  brass: mkM(0xb0802c, { crease: 0.54 }), gold: mkM(0xc49a34, { crease: 0.50 }), ivory: mkM(0xb2a696, { crease: 0.50 }), pelt: mkM(0x695440, { crease: 0.56 }), velvetCrim: mkM(0x78182b, { crease: 0.50 }), velvetRose: mkM(0x962e50, { crease: 0.48 }),
  velvetPlum: mkM(0x552468, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.52 }), rugAmber: mkM(0x8c4c24, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.52 }), rugMoss: mkM(0x2e623d, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.52 }), rugSapph: mkM(0x285185, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.52 }), rugTeal: mkM(0x21626c, { map: mkA('woven_rug', { repX: 2, repY: 4 }), crease: 0.52 }),
  rfTerra: mkM(0x924634, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.62 }), rfSlate: mkM(0x465268, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.62 }),
  rfMoss: mkM(0x4c6a44, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.62 }), rfCrim: mkM(0x882a3c, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.62 }),
  rfPlum: mkM(0x5c3472, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.62 }), awnAmber: mkM(0xb8b0a4, { map: mkA('awning', { colA: '#94581a', colB: '#b4a690' }), crease: 0.52 }),
  awnMoss: mkM(0xb8b0a4, { map: mkA('awning', { colA: '#245836', colB: '#b4a690' }), crease: 0.52 }), awnSapph: mkM(0xb8b0a4, { map: mkA('awning', { colA: '#224270', colB: '#b4a690' }), crease: 0.52 }),
  awnTeal: mkM(0xb8b0a4, { map: mkA('awning', { colA: '#18565a', colB: '#b4a690' }), crease: 0.52 }), awnCrim: mkM(0xb8aeb2, { map: mkA('awning', { colA: '#781a30', colB: '#b6a2a8' }), crease: 0.52 }), glWarm: mkM(0xffc864, { rough: 0.96, metal: 0.0, crease: 0.32 }),
  glFire: mkM(0xff7726, { rough: 0.96, metal: 0.0, crease: 0.36 }), glRose: mkM(0xff85b8, { rough: 0.96, metal: 0.0, crease: 0.34 }), glEmerald: mkM(0x4ade80, { rough: 0.96, metal: 0.0, crease: 0.34 }), glCyan: mkM(0x67e8f9, { rough: 0.96, metal: 0.0, crease: 0.34 }),
  glViolet: mkM(0xc084fc, { rough: 0.96, metal: 0.0, crease: 0.34 })
  }; } const M = api._hallMatsP2, g = new THREE.Group(), roofG = new THREE.Group(); const id = (obj && obj.id) || ''; const wT = Number(obj && obj.wTiles) || 9.0, dT = Number(obj && obj.dTiles) || 5.6;
  const W = wT * TILE_W, D = dT * TILE_Z, hW = W * 0.5, hD = D * 0.5, wallT = 0.50, dHW = 2.35; const wallH = isPub ? 3.45 : 3.55, segW = Math.max(1.2, hW - dHW); const boxW = (p, w, h, d, mat, x, y, z, rx, ry, rz, ink, uS) => {
  const geo = new THREE.BoxGeometry(w, h, d), nrm = geo.attributes.normal, uv = geo.attributes.uv, s = uS || 0.22; for (let i = 0; i < uv.count; i++) { const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), u = uv.getX(i), v = uv.getY(i);
  if (ny > 0.6) uv.setXY(i, u * w * s, v * d * s); else if (nx > 0.6) uv.setXY(i, u * d * s, v * h * s); else uv.setXY(i, u * w * s, v * h * s); } return rig.addG(p, geo, mat, x || 0, y || 0, z || 0, rx || 0, ry || 0, rz || 0, 1, 1, 1, ink || 0.018); };
  if (isPub) { const isSeer = id.indexOf('seerwood') >= 0, isFrost = id.indexOf('frosthold') >= 0, isPort = id.indexOf('mariners') >= 0, isCrag = id.indexOf('whitecrag') >= 0; const mRf = isSeer ? M.rfMoss : ((isFrost || isPort) ? M.rfSlate : M.rfTerra);
  const mAwn = isSeer ? M.awnMoss : (isFrost ? M.awnSapph : (isPort ? M.awnTeal : M.awnAmber)); const mRug = isSeer ? M.rugMoss : (isFrost ? M.rugSapph : (isPort ? M.rugTeal : M.rugAmber)); const mFlame = isFrost ? M.glCyan : M.glFire;
  boxW(g, W + 0.68, 0.18, D + 0.68, M.darkStone, 0, 0.09, 0, 0, 0, 0, 0.020); boxW(g, W - 0.16, 0.08, D - 0.16, M.floorOak, 0, 0.19, 0, 0, 0, 0, 0.012, 0.28); boxW(g, W, wallH, wallT, M.timberWarm, 0, 0.18 + wallH * 0.5, -hD + wallT * 0.5, 0, 0, 0, 0.022);
  boxW(g, W + 0.14, 1.18, wallT + 0.12, M.stone, 0, 0.77, -hD + wallT * 0.5, 0, 0, 0, 0.016); [-1, 1].forEach(s => { boxW(g, wallT, wallH, D - wallT * 2, M.timberWarm, s * (hW - wallT * 0.5), 0.18 + wallH * 0.5, 0, 0, 0, 0, 0.022);
  boxW(g, wallT + 0.12, 1.18, D - wallT * 2, M.stone, s * (hW - wallT * 0.5), 0.77, 0, 0, 0, 0, 0.016); const cx = s * (dHW + segW * 0.5); boxW(g, segW, wallH, wallT, M.timberWarm, cx, 0.18 + wallH * 0.5, hD - wallT * 0.5, 0, 0, 0, 0.022);
  boxW(g, segW + 0.08, 1.18, wallT + 0.12, M.stone, cx, 0.77, hD - wallT * 0.5, 0, 0, 0, 0.016); boxW(g, 0.62, wallH + 0.26, 0.68, M.beam, s * (dHW + 0.20), 0.18 + (wallH + 0.26) * 0.5, hD - 0.14, 0, 0, 0, 0.018);
  boxW(g, 1.45, 1.12, 0.62, M.glWarm, cx, 2.05, hD - wallT * 0.5, 0, 0, 0, 0.012); boxW(g, 1.62, 0.28, 0.44, M.oak, cx, 1.38, hD + 0.18, 0, 0, 0, 0.012); boxW(g, 1.46, 0.22, 0.30, M.rugMoss, cx, 1.56, hD + 0.18, 0, 0, 0, 0.010);
  boxW(g, 0.32, 0.44, 0.32, M.glWarm, s * (dHW + 0.75), 2.45, hD + 0.38, 0, 0, 0, 0.012); [-3.8, 3.8].forEach(wz => boxW(g, 0.62, 1.15, 1.35, M.glWarm, s * (hW - wallT * 0.5), 2.08, wz, 0, 0, 0, 0.012)); });
  boxW(g, dHW * 2 + 1.0, 0.68, 0.76, M.beam, 0, 0.18 + wallH - 0.16, hD - 0.14, 0, 0, 0, 0.018); boxW(g, dHW * 2 + 2.4, 0.22, 1.65, mAwn, 0, 2.98, hD + 0.72, 0.20, 0, 0, 0.018); boxW(g, 1.35, 0.12, 0.12, M.iron, dHW + 1.65, 2.88, hD + 0.55, 0, 0, 0, 0.012);
  rig.addG(g, new THREE.CylinderGeometry(0.36, 0.42, 0.68, 9), M.cask, dHW + 2.05, 2.38, hD + 0.55, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.014);
  rig.addG(g, new THREE.CylinderGeometry(0.42, 0.48, 0.96, 9), M.cask, -dHW - 1.15, 0.66, hD + 0.58, 0, 0, 0, 1, 1, 1, 0.014); boxW(g, 1.05, 0.82, 0.12, M.oak, -dHW - 2.35, 2.05, hD + 0.08, 0, 0, 0, 0.012);
  boxW(g, 0.82, 0.58, 0.14, M.ivory, -dHW - 2.35, 2.05, hD + 0.10, 0, 0, 0, 0.008); boxW(g, 1.65, 5.45, 2.55, M.darkStone, -hW - 0.22, 2.90, 1.65, 0, 0, 0, 0.022);
  [-0.4, 0, 0.4].forEach((ly, li) => rig.addG(g, new THREE.CylinderGeometry(0.16, 0.16, 1.15, 7), M.beam, -hW - 0.72, 0.34 + li * 0.26, 3.55 + ly * 0.2, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.010));
  boxW(g, 1.25, 1.55, 2.15, M.obsidian, -hW + 0.74, 0.96, 1.65, 0, 0, 0, 0.016); boxW(g, 1.45, 0.24, 2.45, M.beam, -hW + 0.78, 1.82, 1.65, 0, 0, 0, 0.014);
  rig.addG(g, new THREE.ConeGeometry(0.46, 1.02, 7), mFlame, -hW + 0.88, 0.74, 1.65, 0, 0, 0, 1, 1, 1, 0.012); boxW(g, 4.6, 0.06, 3.8, mRug, -3.6, 0.24, 1.65, 0, 0, 0, 0.010);
  rig.addG(g, new THREE.CylinderGeometry(1.55, 1.55, 0.05, 10), M.pelt, 3.55, 0.24, 1.45, 0, 0.3, 0, 1.25, 1, 0.9, 0.010); rig.addG(g, new THREE.CylinderGeometry(0.56, 0.56, 0.12, 12), M.velvetCrim, hW - 0.32, 2.05, -0.2, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.012);
  boxW(g, 7.6, 1.10, 0.92, M.oak, -1.75, 0.75, -2.15, 0, 0, 0, 0.020); boxW(g, 7.85, 0.14, 1.14, M.mahogany, -1.75, 1.36, -2.15, 0, 0, 0, 0.016); boxW(g, 7.45, 0.10, 0.14, M.iron, -1.75, 0.32, -1.66, 0, 0, 0, 0.012); boxW(g, 0.92, 1.10, 2.85, M.oak, -5.25, 0.75, -3.55, 0, 0, 0, 0.016);
  boxW(g, 1.12, 0.14, 3.05, M.mahogany, -5.25, 1.36, -3.55, 0, 0, 0, 0.014); [-3.8, -2.1, -0.4, 1.2].forEach((sx, si) => { rig.addG(g, new THREE.CylinderGeometry(0.28, 0.24, 0.68, 8), M.beam, sx, 0.54, -1.25, 0, 0, 0, 1, 1, 1, 0.012);
  rig.addG(g, new THREE.CylinderGeometry(0.14, 0.16, 0.32, 7), si % 2 ? M.brass : M.oak, sx + 0.15, 1.58, -2.10, 0, 0, 0, 1, 1, 1, 0.010); }); boxW(g, 5.8, 2.45, 0.68, M.mahogany, -2.0, 1.42, -hD + 0.68, 0, 0, 0, 0.018);
  [-1.9, -0.9, 0.1, 1.1].forEach((bx, bi) => { rig.addG(g, new THREE.CylinderGeometry(0.11, 0.13, 0.38, 7), bi % 2 ? M.glEmerald : M.glWarm, -2.0 + bx, 1.52, -hD + 0.92, 0, 0, 0, 1, 1, 1, 0.010);
  rig.addG(g, new THREE.CylinderGeometry(0.11, 0.13, 0.38, 7), bi % 2 ? M.glFire : M.glCyan, -2.0 + bx, 2.18, -hD + 0.92, 0, 0, 0, 1, 1, 1, 0.010); }); [3.1, 4.9, 6.7].forEach(cx => { if (cx > hW - 1.25) return;
  boxW(g, 1.22, 0.50, 1.28, M.obsidian, cx, 0.44, -hD + 1.48, 0, 0, 0, 0.018); rig.addG(g, new THREE.CylinderGeometry(0.58, 0.64, 1.38, 9), M.cask, cx, 1.12, -hD + 1.48, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.022);
  rig.addG(g, new THREE.CylinderGeometry(0.08, 0.08, 0.28, 6), M.brass, cx, 1.02, -hD + 2.24, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.010); }); [[-4.6, 5.3], [0.0, 4.9], [5.2, 5.4]].forEach(([tx, tz], ti) => { if (Math.abs(tx) > hW - 1.6 || tz > hD - 1.6) return;
  rig.addG(g, new THREE.CylinderGeometry(1.12, 1.12, 0.14, 12), M.oak, tx, 0.92, tz, 0, 0, 0, 1, 1, 1, 0.016); rig.addG(g, new THREE.CylinderGeometry(0.22, 0.36, 0.72, 8), M.beam, tx, 0.54, tz, 0, 0, 0, 1, 1, 1, 0.014);
  rig.addG(g, new THREE.CylinderGeometry(0.11, 0.14, 0.28, 7), ti === 1 ? M.glWarm : M.brass, tx - 0.22, 1.12, tz, 0, 0, 0, 1, 1, 1, 0.010);
  [0, 2.1, 4.2].forEach(a => rig.addG(g, new THREE.CylinderGeometry(0.26, 0.22, 0.52, 8), M.mahogany, tx + Math.cos(a) * 1.42, 0.46, tz + Math.sin(a) * 1.42, 0, 0, 0, 1, 1, 1, 0.012)); });
  if (isPort) rig.addG(g, new THREE.TorusGeometry(0.75, 0.09, 7, 12), M.brass, 2.2, 2.45, -hD + 0.62, 0, 0, 0, 1, 1, 1, 0.014); else if (isCrag) boxW(g, 1.15, 0.78, 0.68, M.iron, hW - 1.45, 0.58, 0.8, 0, 0, 0, 0.014);
  [-2.6, 1.8].forEach((bx, bi) => {
    rig.addG(g, new THREE.CylinderGeometry(0.24, 0.28, 0.54, 8), M.beam, bx, 0.46, -1.25, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(g, new THREE.CylinderGeometry(0.26, 0.25, 0.09, 8), bi === 0 ? M.velvetCrim : M.brass, bx, 0.75, -1.25, 0, 0, 0, 1, 1, 1, 0.010);
  });
  const rH = 2.55, halfSpan = hW + 0.72, slopeLen = Math.hypot(halfSpan, rH) * 0.985, ang = Math.atan2(rH, halfSpan); boxW(g, W + 0.38, 0.20, D + 0.38, M.beam, 0, 0.18 + wallH + 0.08, 0, 0, 0, 0, 0.018);
  boxW(roofG, slopeLen, 0.22, D + 1.15, mRf, -halfSpan * 0.5, 0.38 + wallH + rH * 0.5, 0, 0, 0, ang, 0.024, 0.24); boxW(roofG, slopeLen, 0.22, D + 1.15, mRf, halfSpan * 0.5, 0.38 + wallH + rH * 0.5, 0, 0, 0, -ang, 0.024, 0.24);
  boxW(roofG, 0.42, 0.34, D + 1.32, M.beam, 0, 0.42 + wallH + rH + 0.06, 0, 0, 0, 0, 0.018); const gSh = new THREE.Shape(); gSh.moveTo(-hW + 0.16, 0); gSh.lineTo(hW - 0.16, 0); gSh.lineTo(0, Math.max(0.4, rH - 0.16)); gSh.closePath();
  const gGeo = new THREE.ExtrudeGeometry(gSh, { depth: 0.36, bevelEnabled: false }), gUv = gGeo.attributes.uv; if (gUv) { for (let i = 0; i < gUv.count; i++) gUv.setXY(i, (gUv.getX(i) + hW) / Math.max(1, W), gUv.getY(i) / Math.max(0.5, rH)); gUv.needsUpdate = true; } [-hD + 0.18, hD - 0.18].forEach(gz => rig.addG(roofG, gGeo, M.timberWarm, 0, 0.38 + wallH, gz - 0.18, 0, 0, 0, 1, 1, 1, 0.016));
  rig.addG(roofG, new THREE.TorusGeometry(0.95, 0.09, 7, 12), M.iron, 0, wallH - 0.15, 1.5, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.014);
  } else { const isDen = id.indexOf('riftway') >= 0; const mWall = isDen ? M.timberWarm : M.timberRose, mRf = isDen ? M.rfPlum : M.rfCrim, mVelv = isDen ? M.velvetPlum : M.velvetCrim; boxW(g, W + 0.72, 0.18, D + 0.72, M.obsidian, 0, 0.09, 0, 0, 0, 0, 0.020);
  boxW(g, W - 0.16, 0.08, D - 0.16, M.floorParlor, 0, 0.19, 0, 0, 0, 0, 0.012, 0.28); boxW(g, W, wallH, wallT, mWall, 0, 0.18 + wallH * 0.5, -hD + wallT * 0.5, 0, 0, 0, 0.022);
  boxW(g, W + 0.14, 1.12, wallT + 0.12, M.creamStone, 0, 0.74, -hD + wallT * 0.5, 0, 0, 0, 0.016); [-1, 1].forEach(s => { boxW(g, wallT, wallH, D - wallT * 2, mWall, s * (hW - wallT * 0.5), 0.18 + wallH * 0.5, 0, 0, 0, 0, 0.022);
  boxW(g, wallT + 0.12, 1.12, D - wallT * 2, M.creamStone, s * (hW - wallT * 0.5), 0.74, 0, 0, 0, 0, 0.016); const cx = s * (dHW + segW * 0.5); boxW(g, segW, wallH, wallT, mWall, cx, 0.18 + wallH * 0.5, hD - wallT * 0.5, 0, 0, 0, 0.022);
  boxW(g, segW + 0.08, 1.12, wallT + 0.12, M.creamStone, cx, 0.74, hD - wallT * 0.5, 0, 0, 0, 0.016); rig.addG(g, new THREE.CylinderGeometry(0.28, 0.34, wallH, 10), M.ivory, s * (dHW + 0.36), 0.18 + wallH * 0.5, hD + 0.22, 0, 0, 0, 1, 1, 1, 0.016);
  boxW(g, 1.38, 1.32, 0.62, isDen ? M.glViolet : M.glRose, cx, 2.12, hD - wallT * 0.5, 0, 0, 0, 0.012); rig.addG(g, new THREE.OctahedronGeometry(0.32, 0), isDen ? M.glViolet : M.glRose, s * (dHW + 0.92), 2.48, hD + 0.58, 0, 0, 0, 0.95, 1.35, 0.95, 0.012);
  [-3.8, 3.8].forEach(wz => { boxW(g, 0.62, 1.35, 1.35, isDen ? M.glViolet : M.glRose, s * (hW - wallT * 0.5), 2.15, wz, 0, 0, 0, 0.012); boxW(g, 0.24, 2.85, 1.95, mVelv, s * (hW - 0.68), 1.65, wz, 0, 0, 0, 0.012); }); });
  boxW(g, dHW * 2 + 1.2, 0.66, 0.82, M.obsidian, 0, 0.18 + wallH - 0.15, hD - 0.12, 0, 0, 0, 0.018); boxW(g, dHW * 2 + 2.6, 0.18, 1.45, M.awnCrim, 0, 3.05, hD + 0.68, 0.14, 0, 0, 0.016);
  boxW(g, dHW * 2 + 2.2, 0.62, 0.12, M.iron, 0, 3.48, hD + 1.28, 0, 0, 0, 0.014); [-1.8, 1.8].forEach(bx => boxW(g, 0.12, 0.62, 1.15, M.iron, bx, 3.48, hD + 0.72, 0, 0, 0, 0.012)); boxW(g, W - 3.6, 0.06, D - 3.8, mVelv, 0, 0.24, 0.4, 0, 0, 0, 0.010);
  rig.addG(g, new THREE.CylinderGeometry(2.35, 2.55, 0.06, 16), M.velvetRose, 0, 0.26, 0.6, 0, 0, 0, 1.15, 1, 1, 0.010); [-2.4, 2.4].forEach(cx => rig.addG(g, new THREE.CylinderGeometry(0.46, 0.50, 0.18, 10), M.gold, cx, 0.30, 3.2, 0, 0, 0, 1, 1, 1, 0.010));
  boxW(g, 5.2, 0.34, 2.35, M.mahogany, 0, 0.37, -hD + 1.75, 0, 0, 0, 0.018); boxW(g, 5.4, 0.10, 2.50, M.gold, 0, 0.56, -hD + 1.75, 0, 0, 0, 0.014); boxW(g, 5.6, 2.95, 0.28, mVelv, 0, 1.72, -hD + 0.72, 0, 0, 0, 0.014);
  [-2.5, 2.5].forEach(cx => boxW(g, 0.65, 2.95, 0.34, M.velvetRose, cx, 1.72, -hD + 0.85, 0, 0, 0, 0.012)); boxW(g, 0.18, 1.75, 0.82, M.gold, -1.35, 1.46, -hD + 1.65, 0.15, 0.35, 0, 0.012);
  [-1.8, 0, 1.8].forEach(fx => rig.addG(g, new THREE.OctahedronGeometry(0.18, 0), M.glWarm, fx, 0.72, -hD + 2.82, 0, 0, 0, 1, 1.2, 1, 0.010));
  [[-hW + 1.85, -3.5, 1], [-hW + 1.85, 5.2, 1], [hW - 1.85, -3.5, -1], [hW - 1.85, 4.9, -1]].forEach(([dx, dz, dir]) => { if (Math.abs(dz) > hD - 1.8) return; boxW(g, 1.65, 0.56, 3.05, M.velvetRose, dx, 0.50, dz, 0, 0, 0, 0.016);
  boxW(g, 0.38, 0.92, 3.05, mVelv, dx - dir * 0.66, 0.76, dz, 0, 0, 0, 0.014); rig.addG(g, new THREE.CylinderGeometry(0.22, 0.22, 1.35, 8), M.gold, dx, 0.84, dz - 1.22, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.012);
  rig.addG(g, new THREE.CylinderGeometry(0.58, 0.58, 0.12, 10), M.brass, dx + dir * 1.45, 0.72, dz, 0, 0, 0, 1, 1, 1, 0.012); rig.addG(g, new THREE.CylinderGeometry(0.14, 0.24, 0.52, 8), M.mahogany, dx + dir * 1.45, 0.44, dz, 0, 0, 0, 1, 1, 1, 0.010);
  rig.addG(g, new THREE.CylinderGeometry(0.10, 0.14, 0.34, 7), M.glRose, dx + dir * 1.45, 0.94, dz, 0, 0, 0, 1, 1, 1, 0.008); }); [-1, 1].forEach(s => {
  [-0.55, 0, 0.55].forEach((px, pi) => boxW(g, 0.58, 1.95, 0.10, pi === 1 ? M.ivory : M.mahogany, s * (hW - 2.65) + px, 1.18, -hD + 2.35, 0, (pi - 1) * 0.28, 0, 0.012)); }); if (isDen) { boxW(g, 3.1, 1.05, 0.92, M.mahogany, 3.85, 0.74, -2.05, 0, 0, 0, 0.016);
  boxW(g, 0.92, 0.34, 0.58, M.gold, 3.55, 1.42, -2.05, 0, 0.18, 0, 0.012); rig.addG(g, new THREE.CylinderGeometry(0.42, 0.48, 0.92, 9), M.cask, 5.85, 0.66, -2.05, 0, 0, 0, 1, 1, 1, 0.014); } else {
  rig.addG(g, new THREE.CylinderGeometry(0.66, 0.66, 0.12, 12), M.gold, -6.75, 0.74, 1.44, 0, 0, 0, 1, 1, 1, 0.012); rig.addG(g, new THREE.CylinderGeometry(0.16, 0.28, 0.54, 8), M.mahogany, -6.75, 0.44, 1.44, 0, 0, 0, 1, 1, 1, 0.010);
  rig.addG(g, new THREE.OctahedronGeometry(0.20, 0), M.glRose, -6.75, 1.02, 1.44, 0, 0, 0, 0.85, 1.35, 0.85, 0.010); } const mH = 1.95; boxW(g, W + 0.42, 0.22, D + 0.42, M.obsidian, 0, 0.18 + wallH + 0.08, 0, 0, 0, 0, 0.018); [-1, 1].forEach(s => {
  boxW(roofG, 1.35, mH + 0.12, D - 0.15, mRf, s * (hW - 0.38), 0.36 + wallH + mH * 0.5, 0, 0, 0, -s * 0.40, 0.022, 0.24); boxW(roofG, W - 0.15, mH + 0.12, 1.35, mRf, 0, 0.36 + wallH + mH * 0.5, s * (hD - 0.38), s * 0.40, 0, 0, 0.022, 0.24); });
  boxW(roofG, W - 1.45, 0.28, D - 1.45, M.obsidian, 0, 0.44 + wallH + mH, 0, 0, 0, 0, 0.020); boxW(roofG, W - 1.85, 0.42, 0.12, M.gold, 0, 0.68 + wallH + mH, (D - 1.85) * 0.5, 0, 0, 0, 0.012);
  boxW(roofG, W - 1.85, 0.42, 0.12, M.gold, 0, 0.56 + wallH + mH, -(D - 1.85) * 0.5, 0, 0, 0, 0.012); } g.add(roofG);
  g.userData._walkIn = { roofG, halfW: hW, halfD: hD, doorHalfW: dHW }; return g; }

function buildCustomPropOverride25D(arch, kind, hTier, obj, api, mp, rig) {
  if (!api || !rig) return null;
  if (!api._custPropMatsV1) {
    const stTex = Array.isArray(api.stoneTexList) ? api.stoneTexList : [];
    const mkM = (c, o) => rig.makeInkMat(Object.assign({ color: c, rough: 1.0, metal: 0.0 }, o || {}));
    const mkA = (k, o) => (typeof api.makeInkArchTex === 'function' ? api.makeInkArchTex(k, o) : (stTex[0] || null));
    const dk = (mp && mp.dockTex) || stTex[3] || null, lf = (mp && mp.leafTex) || stTex[0] || null;
    api._custPropMatsV1 = {
      stone: mkM(0x847c72, { map: stTex[1] || null, crease: 0.62 }),
      paleStone: mkM(0xa4998a, { map: stTex[0] || null, crease: 0.56 }),
      darkStone: mkM(0x3a3746, { map: stTex[2] || null, crease: 0.66 }),
      obsidian: mkM(0x1e1a28, { map: stTex[2] || null, crease: 0.68 }),
      timber: mkM(0xbab0a0, { map: mkA('plaster_timber', { plaster: '#b09e88', beam: '#342216' }), crease: 0.58 }),
      beam: mkM(0x362418, { map: dk, crease: 0.64 }),
      oak: mkM(0x624228, { map: dk, crease: 0.58 }),
      crate: mkM(0x7c5a3a, { map: dk, crease: 0.58 }),
      iron: mkM(0x252432, { crease: 0.54 }),
      brass: mkM(0xdca83e, { crease: 0.42 }),
      gold: mkM(0xf5c846, { crease: 0.38 }),
      crim: mkM(0x9c2034, { crease: 0.40 }),
      leaf: mkM(0x428c48, { map: lf, crease: 0.48 }),
      rfTerra: mkM(0x924634, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.50 }),
      rfSlate: mkM(0x465268, { map: mkA('shingles', { colA: '#d8dce2', colB: '#a4aab4' }), crease: 0.50 }),
      awn: mkM(0xffffff, { map: mkA('awning', { colA: '#b86c22', colB: '#f5ecdc' }), crease: 0.36 }),
      glWarm: new THREE.MeshBasicMaterial({ color: 0xffe07d }),
      glGold: new THREE.MeshBasicMaterial({ color: 0xfde047 }),
      glCyan: new THREE.MeshBasicMaterial({ color: 0x5eead4 }),
      glEm: new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      glRuby: new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
      glFoam: new THREE.MeshBasicMaterial({ color: 0xe0f7ff })
    };
  }
  const M = api._custPropMatsV1;

  if (arch === 'house' || kind === 'house' || (obj && obj.id === 'house')) {
    const t = Math.max(1, Math.min(5, hTier || 1)), g = new THREE.Group();
    const W = 5.4 + (t >= 3 ? 1.1 : 0), D = 5.2, cz = -2.15, h1 = 2.05, h2 = t >= 2 ? 1.55 : 0, totH = h1 + h2, rH = 1.95;
    const hs = W * 0.5 + 0.58, sl = Math.hypot(hs, rH), ang = Math.atan2(rH, hs), mRf = t >= 4 ? M.rfSlate : M.rfTerra;
    rig.addG(g, new THREE.BoxGeometry(W + 0.42, 0.26, D + 0.42), M.darkStone, 0, 0.13, cz, 0, 0, 0, 1, 1, 1, 0.018);
    rig.addG(g, new THREE.BoxGeometry(W, h1, D), t === 1 ? M.timber : M.stone, 0, 0.24 + h1 * 0.5, cz, 0, 0, 0, 1, 1, 1, 0.022);
    if (t === 1) rig.addG(g, new THREE.BoxGeometry(W + 0.12, 0.85, D + 0.12), M.stone, 0, 0.64, cz, 0, 0, 0, 1, 1, 1, 0.016);
    if (h2 > 0) {
      rig.addG(g, new THREE.BoxGeometry(W + 0.34, 0.20, D + 0.34), M.beam, 0, 0.24 + h1, cz, 0, 0, 0, 1, 1, 1, 0.016);
      rig.addG(g, new THREE.BoxGeometry(W + 0.24, h2, D + 0.24), M.timber, 0, 0.32 + h1 + h2 * 0.5, cz, 0, 0, 0, 1, 1, 1, 0.022);
    }
    rig.addG(g, new THREE.BoxGeometry(sl, 0.22, D + 0.92), mRf, -hs * 0.5, 0.28 + totH + rH * 0.5, cz, 0, 0, ang, 1, 1, 1, 0.022);
    rig.addG(g, new THREE.BoxGeometry(sl, 0.22, D + 0.92), mRf, hs * 0.5, 0.28 + totH + rH * 0.5, cz, 0, 0, -ang, 1, 1, 1, 0.022);
    rig.addG(g, new THREE.BoxGeometry(0.34, 0.28, D + 1.06), M.beam, 0, 0.30 + totH + rH, cz, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(g, new THREE.BoxGeometry(0.95, totH + rH + 1.05, 0.95), M.stone, -W * 0.34, (totH + rH + 1.05) * 0.5, cz - 0.8, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(g, new THREE.BoxGeometry(1.18, 1.82, 0.22), M.beam, 0, 1.12, cz + D * 0.5 + 0.08, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(g, new THREE.BoxGeometry(2.35, 0.18, 1.15), M.awn, 0, 2.18, cz + D * 0.5 + 0.52, 0.20, 0, 0, 1, 1, 1, 0.014);
    rig.addG(g, new THREE.BoxGeometry(0.28, 0.38, 0.28), M.glWarm, 1.35, 1.92, cz + D * 0.5 + 0.24, 0, 0, 0, 1, 1, 1, 0.010);
    [-W * 0.30, W * 0.30].forEach(wx => {
      rig.addG(g, new THREE.BoxGeometry(0.92, 0.84, 0.16), M.glWarm, wx, 1.38, cz + D * 0.5 + 0.06, 0, 0, 0, 1, 1, 1, 0.012);
      if (h2 > 0) rig.addG(g, new THREE.BoxGeometry(0.92, 0.82, 0.16), M.glWarm, wx, 0.32 + h1 + 0.78, cz + D * 0.5 + 0.16, 0, 0, 0, 1, 1, 1, 0.012);
    });
    if (t >= 3) {
      rig.addG(g, new THREE.BoxGeometry(2.15, 2.15, 2.65), M.timber, W * 0.5 + 0.95, 1.18, cz + 0.2, 0, 0, 0, 1, 1, 1, 0.018);
      rig.addG(g, new THREE.ConeGeometry(1.85, 1.35, 4), mRf, W * 0.5 + 0.95, 2.92, cz + 0.2, 0, Math.PI * 0.25, 0, 1, 1, 1, 0.018);
      rig.addG(g, new THREE.BoxGeometry(1.05, 0.72, 0.78), M.crate, 1.85, 0.36, cz + D * 0.5 + 0.65, 0, 0, 0, 1, 1, 1, 0.012);
    }
    if (t >= 4) {
      rig.addG(g, new THREE.CylinderGeometry(1.12, 1.24, totH + 1.35, 8), M.paleStone, -W * 0.5 - 0.65, (totH + 1.35) * 0.5, cz + 0.6, 0, 0, 0, 1, 1, 1, 0.020);
      rig.addG(g, new THREE.ConeGeometry(1.42, 1.85, 8), M.rfSlate, -W * 0.5 - 0.65, totH + 2.25, cz + 0.6, 0, 0, 0, 1, 1, 1, 0.020);
    }
    if (t >= 5) {
      rig.addG(g, new THREE.CylinderGeometry(0.68, 0.78, 1.25, 6), M.paleStone, 0, 0.32 + totH + rH + 0.52, cz, 0, 0, 0, 1, 1, 1, 0.016);
      rig.addG(g, new THREE.ConeGeometry(0.92, 1.05, 6), M.gold, 0, 0.32 + totH + rH + 1.62, cz, 0, 0, 0, 1, 1, 1, 0.016);
    }

    const fX = 5.2, fZN = -5.45, fZS = 2.65;
    [0.0, 0.95, 1.90, 2.85].forEach(sz => rig.addG(g, new THREE.BoxGeometry(1.65, 0.07, 0.68), M.paleStone, 0, 0.035, 0.80 + sz, 0, 0, 0, 1, 1, 1, 0.010));
    [[-fX, fZS, -1.75, fZS], [1.75, fZS, fX, fZS], [-fX, fZN, -fX, fZS], [fX, fZN, fX, fZS]].forEach(([x0, z0, x1, z1]) => {
      const len = Math.hypot(x1 - x0, z1 - z0), mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5, ry = Math.atan2(x1 - x0, z1 - z0);
      [0.42, 0.82].forEach(ryH => rig.addG(g, new THREE.BoxGeometry(0.10, 0.10, len), M.oak, mx, ryH, mz, 0, ry, 0, 1, 1, 1, 0.010));
    });
    [[-fX, fZS], [-1.75, fZS], [1.75, fZS], [fX, fZS], [-fX, -1.4], [fX, -1.4], [-fX, fZN], [fX, fZN]].forEach(([px, pz], pi) => {
      rig.addG(g, new THREE.BoxGeometry(0.24, 1.12, 0.24), t >= 4 && (pi === 1 || pi === 2) ? M.paleStone : M.beam, px, 0.56, pz, 0, 0, 0, 1, 1, 1, 0.012);
      if (t >= 4 && (pi === 1 || pi === 2)) rig.addG(g, new THREE.OctahedronGeometry(0.18, 0), M.glGold, px, 1.28, pz, 0, 0, 0, 1, 1.25, 1, 0.010);
    });
    rig.addG(g, new THREE.BoxGeometry(1.85, 0.34, 1.25), M.oak, 3.35, 0.17, 1.35, 0, 0, 0, 1, 1, 1, 0.014);
    [-0.52, 0, 0.52].forEach(cx2 => rig.addG(g, new THREE.DodecahedronGeometry(0.26, 0), M.leaf, 3.35 + cx2, 0.48, 1.35, 0, 0, 0, 1, 0.85, 1, 0.010));
    [-0.22, 0.22].forEach((ly, li) => rig.addG(g, new THREE.CylinderGeometry(0.16, 0.16, 1.25, 6), M.oak, -3.45, 0.22 + li * 0.26, 1.35 + ly * 0.4, 0, 0, Math.PI * 0.5, 1, 1, 1, 0.010));
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
    return g;
  }

  if (kind === 'fishing' || (obj && obj.act === 'fishing') || String(kind).startsWith('fishing_spot_')) {
    const g = new THREE.Group();
    rig.addG(g, new THREE.TorusGeometry(1.15, 0.06, 6, 16), M.glFoam, 0, 0.04, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.008);
    rig.addG(g, new THREE.TorusGeometry(0.62, 0.05, 6, 12), M.glCyan, 0, 0.05, 0, Math.PI * 0.5, 0, 0, 1, 1, 1, 0.008);
    rig.addG(g, new THREE.SphereGeometry(0.24, 8, 6), M.crim, 0, 0.18, 0, 0, 0, 0, 1, 1.15, 1, 0.012);
    rig.addG(g, new THREE.CylinderGeometry(0.04, 0.04, 0.48, 5), M.brass, 0, 0.44, 0, 0, 0, 0, 1, 1, 1, 0.008);
    rig.addG(g, new THREE.CylinderGeometry(0.46, 0.50, 0.10, 7), M.iron, -0.72, 0.05, -0.25, 0.18, 0.3, 0, 1, 1, 1, 0.014);
    rig.addG(g, new THREE.CylinderGeometry(0.42, 0.48, 0.38, 7), M.crate, -0.72, 0.16, -0.25, 0.18, 0.3, 0, 1, 1, 1, 0.012);
    [[-0.45, 0.28, 0.5], [0.52, 0.18, -0.4]].forEach(([fx, fz, rz]) => rig.addG(g, new THREE.ConeGeometry(0.14, 0.54, 6), M.glCyan, fx, 0.32, fz, 0.3, 0, rz, 1, 1, 0.55, 0.010));
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
    return g;
  }

  if (arch === 'wayshrine' || kind === 'wayshrine' || kind === 'wayshrine_wild') {
    const disc = !obj || obj.discovered !== false, g = new THREE.Group();
    rig.addG(g, new THREE.CylinderGeometry(2.08, 2.40, 0.34, 8), M.stone, 0, 0.17, 0, 0, 0, 0, 1, 1, 1.15, 0.022);
    rig.addG(g, new THREE.CylinderGeometry(1.56, 1.78, 0.28, 8), M.paleStone, 0, 0.46, 0, 0, 0, 0, 1, 1, 1.15, 0.020);
    for (let k = 0; k < 4; k++) {
      const a = (k + 0.5) * Math.PI * 0.5, px = Math.cos(a) * 1.38, pz = Math.sin(a) * 1.52;
      rig.addG(g, new THREE.CylinderGeometry(0.18, 0.24, 2.65, 8), M.paleStone, px, 1.88, pz, 0, 0, 0, 1, 1, 1, 0.018);
      rig.addG(g, new THREE.BoxGeometry(0.46, 0.12, 0.46), M.iron, px, 0.66, pz, 0, 0, 0, 1, 1, 1, 0.012);
      if (disc) rig.addG(g, new THREE.ConeGeometry(0.16, 0.38, 6), M.glWarm, px, 3.38, pz, 0, 0, 0, 1, 1, 1, 0.012);
    }
    rig.addG(g, new THREE.TorusGeometry(1.42, 0.19, 7, 16), M.brass, 0, 3.18, 0, Math.PI * 0.5, 0, 0, 1, 1.1, 1, 0.018);
    rig.addG(g, new THREE.CylinderGeometry(0.46, 0.58, 1.05, 8), M.darkStone, 0, 1.08, 0, 0, 0, 0, 1, 1, 1, 0.018);
    if (disc) rig.addG(g, new THREE.CylinderGeometry(0.54, 0.54, 0.12, 8), M.brass, 0, 1.62, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(g, new THREE.OctahedronGeometry(0.52, 0), disc ? M.glGold : M.darkStone, 0, 2.25, 0, 0, 0.4, 0, 0.88, 1.45, 0.88, 0.018);
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
    return g;
  }

  if (kind === 'sewer_sanctuary') {
    const g = new THREE.Group();
    rig.addG(g, new THREE.BoxGeometry(3.96, 0.30, 1.68), M.obsidian, 0, 0.15, 0, 0, 0, 0, 1, 1, 1, 0.024);
    rig.addG(g, new THREE.BoxGeometry(3.92, 0.12, 1.66), M.brass, 0, 0.32, 0, 0, 0, 0, 1, 1, 1, 0.016);
    [-1.42, 1.42].forEach(px => {
      rig.addG(g, new THREE.BoxGeometry(0.68, 3.35, 0.78), M.obsidian, px, 1.78, 0, 0, 0, 0, 1, 1, 1, 0.020);
      rig.addG(g, new THREE.BoxGeometry(0.62, 1.65, 0.14), M.crim, px, 2.05, 0.44, 0, 0, 0, 1, 1, 1, 0.012);
      rig.addG(g, new THREE.ConeGeometry(0.24, 0.54, 6), M.glRuby, px, 3.68, 0, 0, 0, 0, 1, 1, 1, 0.012);
    });
    rig.addG(g, new THREE.BoxGeometry(3.65, 0.58, 0.88), M.obsidian, 0, 3.42, 0, 0, 0, 0, 1, 1, 1, 0.020);
    rig.addG(g, new THREE.BoxGeometry(2.15, 2.85, 0.34), M.iron, 0, 1.62, -0.08, 0, 0, 0, 1, 1, 1, 0.016);
    rig.addG(g, new THREE.OctahedronGeometry(0.32, 0), M.glRuby, 0, 2.45, 0.16, 0, 0, 0, 0.9, 1.35, 0.6, 0.012);
    [-1.42, 1.42].forEach(px => {
      rig.addG(g, new THREE.BoxGeometry(0.28, 0.24, 0.28), M.iron, px, 1.12, 0.46, 0, 0.3, 0, 1, 1, 1, 0.012);
      rig.addG(g, new THREE.OctahedronGeometry(0.16, 0), M.glWarm, px, 1.38, 0.46, 0, 0, 0, 0.85, 1.25, 0.85, 0.010);
    });
    rig.addG(g, new THREE.BoxGeometry(2.38, 0.08, 0.56), M.iron, 0, 0.38, 0.96, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(g, new THREE.BoxGeometry(0.42, 0.22, 0.16), M.brass, 0, 3.42, 0.44, 0, 0, 0, 1, 1, 1, 0.010);
    if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
    return g;
  }

  if (arch === 'rooftop_obs' || kind === 'rooftop_obs' || kind === 'agility_obs') {
    const g = new THREE.Group(), oType = (obj && obj.obsType) || 'leap';
    rig.addG(g, new THREE.CylinderGeometry(0.76, 0.84, 0.08, 8), M.obsidian, 0, 0.04, 0, 0, 0, 0, 1, 1, 1, 0.014);
    rig.addG(g, new THREE.CylinderGeometry(0.68, 0.76, 0.10, 8), M.iron, 0, 0.11, 0, 0, 0, 0, 1, 1, 1, 0.012);
    rig.addG(g, new THREE.CylinderGeometry(0.50, 0.56, 0.06, 8), M.brass, 0, 0.17, 0, 0, 0, 0, 1, 1, 1, 0.010);
    rig.addG(g, new THREE.OctahedronGeometry(0.24, 0), M.glEm, 0, 0.52, 0, 0, 0, 0, 0.95, 1.25, 0.95, 0.012);
    if (oType !== 'overlook' && typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
    if (oType === 'overlook') {
      [-0.78, 0.78].forEach(px => rig.addG(g, new THREE.BoxGeometry(0.12, 0.82, 0.12), M.beam, px, 0.48, 0.82, 0, 0, 0, 1, 1, 1, 0.010));
      rig.addG(g, new THREE.BoxGeometry(1.68, 0.10, 0.12), M.brass, 0, 0.86, 0.82, 0, 0, 0, 1, 1, 1, 0.010);
      if (typeof window.batchRS25DStaticGroup === 'function') window.batchRS25DStaticGroup(g);
    }
    return g;
  }

  return null;
}
