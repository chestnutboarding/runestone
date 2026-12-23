(function () {
  if (window.RS25D_HERO && window.RS25D_HERO._v1) return;

  function sculptSdfMesh(cage, levels = 2, matOpts = {}) {
    const api = window.RS25D;
    if (!cage || !Array.isArray(cage.verts) || !Array.isArray(cage.faces) || !cage.verts.length || !cage.faces.length) return new THREE.Group();
    const safeLevels = Math.max(0, Math.min(3, Math.floor(Number.isFinite(Number(levels)) ? Number(levels) : 2)));
    const ek = (a, b) => a < b ? (a * 65536 + b) : (b * 65536 + a);
    let verts = cage.verts.map(v => [Number.isFinite(v?.[0]) ? v[0] : 0, Number.isFinite(v?.[1]) ? v[1] : 0, Number.isFinite(v?.[2]) ? v[2] : 0]);
    const vInitLen = verts.length;
    let vCols = (Array.isArray(cage.vCols) && cage.vCols.length === vInitLen) ? cage.vCols.map(c => [Number.isFinite(c?.[0]) ? c[0] : 1, Number.isFinite(c?.[1]) ? c[1] : 1, Number.isFinite(c?.[2]) ? c[2] : 1]) : null;
    let faces = cage.faces.filter(f => Array.isArray(f) && f.length >= 3 && f.every(vi => Number.isInteger(vi) && vi >= 0 && vi < vInitLen)).map(f => f.slice());
    if (!faces.length) return new THREE.Group();
    let creases = new Map();
    if (Array.isArray(cage.creases)) cage.creases.forEach(([a, b, w]) => { if (Number.isInteger(a) && Number.isInteger(b) && Number.isFinite(w)) creases.set(ek(a, b), w); });

    for (let lv = 0; lv < safeLevels && faces.length <= 6000; lv++) {
      const vLen = verts.length, fLen = faces.length;
      const facePts = new Array(fLen), faceCols = vCols ? new Array(fLen) : null;
      const adjFaces = Array.from({ length: vLen }, () => []), adjEdges = Array.from({ length: vLen }, () => []);
      const edges = new Map();

      for (let f = 0; f < fLen; f++) {
        const fv = faces[f], k = fv.length;
        let fx = 0, fy = 0, fz = 0, fr = 0, fg = 0, fb = 0;
        for (let j = 0; j < k; j++) {
          const vi = fv[j];
          fx += verts[vi][0]; fy += verts[vi][1]; fz += verts[vi][2];
          if (vCols) { fr += vCols[vi][0]; fg += vCols[vi][1]; fb += vCols[vi][2]; }
          adjFaces[vi].push(f);
          const vn = fv[(j + 1) % k], key = ek(vi, vn);
          let e = edges.get(key);
          if (!e) { e = { a: Math.min(vi, vn), b: Math.max(vi, vn), faces: [], crease: creases.get(key) || 0, idx: -1, mid: null }; edges.set(key, e); }
          e.faces.push(f);
        }
        facePts[f] = [fx / k, fy / k, fz / k];
        if (faceCols) faceCols[f] = [fr / k, fg / k, fb / k];
      }

      const edgePts = [], edgeCols = vCols ? [] : null;
      let nextEdgeIdx = vLen + fLen;
      edges.forEach(e => {
        const va = verts[e.a], vb = verts[e.b], mid = [(va[0]+vb[0])*0.5, (va[1]+vb[1])*0.5, (va[2]+vb[2])*0.5];
        e.mid = mid; e.idx = nextEdgeIdx++;
        const isBnd = e.faces.length < 2;
        adjEdges[e.a].push({ other: e.b, mid, crease: e.crease, boundary: isBnd });
        adjEdges[e.b].push({ other: e.a, mid, crease: e.crease, boundary: isBnd });
        if (edgeCols) { const ca = vCols[e.a], cb = vCols[e.b]; edgeCols.push([(ca[0]+cb[0])*0.5, (ca[1]+cb[1])*0.5, (ca[2]+cb[2])*0.5]); }
        if (isBnd || e.crease >= 1.0) edgePts.push(mid);
        else {
          const f0 = facePts[e.faces[0]], f1 = facePts[e.faces[1]];
          const sm = [(va[0]+vb[0]+f0[0]+f1[0])*0.25, (va[1]+vb[1]+f0[1]+f1[1])*0.25, (va[2]+vb[2]+f0[2]+f1[2])*0.25];
          if (e.crease > 0) { const t = e.crease; edgePts.push([sm[0]+(mid[0]-sm[0])*t, sm[1]+(mid[1]-sm[1])*t, sm[2]+(mid[2]-sm[2])*t]); }
          else edgePts.push(sm);
        }
      });

      const newVerts = new Array(vLen + fLen + edgePts.length), newCols = vCols ? new Array(vLen + fLen + edgePts.length) : null;
      for (let i = 0; i < vLen; i++) {
        const v = verts[i], ae = adjEdges[i], af = adjFaces[i];
        const bnd = ae.filter(e => e.boundary), shp = ae.filter(e => e.crease > 0);
        const calcSmooth = () => {
          const n = af.length; if (n < 3 || !ae.length) return v.slice();
          let fx = 0, fy = 0, fz = 0, rx = 0, ry = 0, rz = 0;
          for (let k = 0; k < n; k++) { const fp = facePts[af[k]]; fx += fp[0]; fy += fp[1]; fz += fp[2]; }
          for (let k = 0; k < ae.length; k++) { const m = ae[k].mid; rx += m[0]; ry += m[1]; rz += m[2]; }
          fx /= n; fy /= n; fz /= n; rx /= ae.length; ry /= ae.length; rz /= ae.length;
          return [(fx + 2 * rx + (n - 3) * v[0]) / n, (fy + 2 * ry + (n - 3) * v[1]) / n, (fz + 2 * rz + (n - 3) * v[2]) / n];
        };
        if (bnd.length >= 2) {
          if (bnd.length === 2) {
            const o0 = verts[bnd[0].other], o1 = verts[bnd[1].other];
            newVerts[i] = [0.75*v[0]+0.125*(o0[0]+o1[0]), 0.75*v[1]+0.125*(o0[1]+o1[1]), 0.75*v[2]+0.125*(o0[2]+o1[2])];
          } else newVerts[i] = v.slice();
        } else if (shp.length >= 3) newVerts[i] = v.slice();
        else if (shp.length === 2) {
          const o0 = verts[shp[0].other], o1 = verts[shp[1].other];
          const cp = [0.75*v[0]+0.125*(o0[0]+o1[0]), 0.75*v[1]+0.125*(o0[1]+o1[1]), 0.75*v[2]+0.125*(o0[2]+o1[2])];
          const avgC = (shp[0].crease + shp[1].crease) * 0.5;
          if (avgC >= 1.0) newVerts[i] = cp;
          else { const sm = calcSmooth(); newVerts[i] = [sm[0]+(cp[0]-sm[0])*avgC, sm[1]+(cp[1]-sm[1])*avgC, sm[2]+(cp[2]-sm[2])*avgC]; }
        } else newVerts[i] = calcSmooth();

        if (newCols) {
          const c0 = vCols[i]; let ar = 0, ag = 0, ab = 0;
          for (let k = 0; k < ae.length; k++) { const co = vCols[ae[k].other]; ar += co[0]; ag += co[1]; ab += co[2]; }
          const inv = ae.length ? (1 / ae.length) : 1;
          newCols[i] = ae.length ? [c0[0]*0.72 + ar*inv*0.28, c0[1]*0.72 + ag*inv*0.28, c0[2]*0.72 + ab*inv*0.28] : c0.slice();
        }
      }
      for (let f = 0; f < fLen; f++) { newVerts[vLen + f] = facePts[f]; if (newCols) newCols[vLen + f] = faceCols[f]; }
      for (let e = 0; e < edgePts.length; e++) { newVerts[vLen + fLen + e] = edgePts[e]; if (newCols) newCols[vLen + fLen + e] = edgeCols[e]; }

      const nextFaces = [], nextCreases = new Map();
      edges.forEach(e => {
        if (e.crease > 0) {
          const cc = e.crease >= 99 ? 99 : Math.max(0, e.crease - 1);
          if (cc > 0) { nextCreases.set(ek(e.a, e.idx), cc); nextCreases.set(ek(e.b, e.idx), cc); }
        }
      });
      for (let f = 0; f < fLen; f++) {
        const fv = faces[f], k = fv.length, fpIdx = vLen + f;
        for (let j = 0; j < k; j++) {
          const vc = fv[j], vn = fv[(j + 1) % k], vp = fv[(j + k - 1) % k];
          nextFaces.push([vc, edges.get(ek(vc, vn)).idx, fpIdx, edges.get(ek(vp, vc)).idx]);
        }
      }
      verts = newVerts; vCols = newCols; faces = nextFaces; creases = nextCreases;
    }

    const vCount = verts.length, posArr = new Float32Array(vCount * 3), uvArr = new Float32Array(vCount * 2), colArr = new Float32Array(vCount * 3);
    let minY = 1e6, maxY = -1e6;
    for (let i = 0; i < vCount; i++) { const v = verts[i]; posArr[i*3]=v[0]; posArr[i*3+1]=v[1]; posArr[i*3+2]=v[2]; if (v[1]<minY) minY=v[1]; if (v[1]>maxY) maxY=v[1]; }
    const spanY = Math.max(1e-4, maxY - minY), midY = (minY + maxY) * 0.5, uvMode = matOpts.uvMode || 'cyl';
    const cTop = new THREE.Color(matOpts.map ? '#ffffff' : (matOpts.colTop || matOpts.color || '#d8b498')).convertSRGBToLinear();
    const cBot = new THREE.Color(matOpts.map ? '#ece2da' : (matOpts.colBot || matOpts.color || '#b88d74')).convertSRGBToLinear();

    for (let i = 0; i < vCount; i++) {
      const x = posArr[i*3], y = posArr[i*3+1], z = posArr[i*3+2], ty = Math.max(0, Math.min(1, (y - minY) / spanY));
      if (vCols) { colArr[i*3]=Math.min(1,vCols[i][0]); colArr[i*3+1]=Math.min(1,vCols[i][1]); colArr[i*3+2]=Math.min(1,vCols[i][2]); }
      else { colArr[i*3]=cBot.r+(cTop.r-cBot.r)*ty; colArr[i*3+1]=cBot.g+(cTop.g-cBot.g)*ty; colArr[i*3+2]=cBot.b+(cTop.b-cBot.b)*ty; }
      if (uvMode === 'head') { const dy = y - midY, len = Math.hypot(x, dy, z) || 1; uvArr[i*2]=0.5+Math.atan2(x,z)/(Math.PI*2); uvArr[i*2+1]=0.5+Math.asin(Math.max(-1,Math.min(1,dy/len)))/Math.PI; }
      else if (uvMode === 'crown') { const rad = Math.hypot(x, z); uvArr[i*2]=0.5+(x/Math.max(0.42,rad*1.05))*0.48; uvArr[i*2+1]=0.5+(z/Math.max(0.42,rad*1.05))*0.48; }
      else { uvArr[i*2]=0.5+Math.atan2(x,z)/(Math.PI*2); uvArr[i*2+1]=ty; }
    }

    const triIdx = [];
    for (let f = 0; f < faces.length; f++) { const fv = faces[f]; for (let j = 1; j < fv.length - 1; j++) triIdx.push(fv[0], fv[j], fv[j + 1]); }
    const tmpGeo = new THREE.BufferGeometry();
    let weldedNorms;
    try {
      tmpGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3)); tmpGeo.setIndex(triIdx); tmpGeo.computeVertexNormals();
      weldedNorms = new Float32Array(tmpGeo.attributes.normal.array);
    } finally {
      tmpGeo.dispose();
    }
    for (let i = 0; i < weldedNorms.length; i++) if (!Number.isFinite(weldedNorms[i])) weldedNorms[i] = (i % 3 === 1) ? 1 : 0;

    let geo;
    if (matOpts.map && uvMode !== 'crown') {
      const outPos = Array.from(posArr), outNorm = Array.from(weldedNorms), outUv = Array.from(uvArr), outCol = Array.from(colArr);
      const seamClone = new Map();
      const getSeamClone = (vi) => {
        let ci = seamClone.get(vi);
        if (ci === undefined) {
          ci = outPos.length / 3;
          outPos.push(posArr[vi*3], posArr[vi*3+1], posArr[vi*3+2]); outNorm.push(weldedNorms[vi*3], weldedNorms[vi*3+1], weldedNorms[vi*3+2]);
          outCol.push(colArr[vi*3], colArr[vi*3+1], colArr[vi*3+2]); outUv.push(uvArr[vi*2] + 1.0, uvArr[vi*2+1]);
          seamClone.set(vi, ci);
        }
        return ci;
      };
      for (let i = 0; i < triIdx.length; i += 3) {
        const a = triIdx[i], b = triIdx[i+1], c = triIdx[i+2], ua = uvArr[a*2], ub = uvArr[b*2], uc = uvArr[c*2];
        if (Math.max(ua, ub, uc) - Math.min(ua, ub, uc) > 0.5) {
          if (ua < 0.5) triIdx[i] = getSeamClone(a); if (ub < 0.5) triIdx[i+1] = getSeamClone(b); if (uc < 0.5) triIdx[i+2] = getSeamClone(c);
        }
      }
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(outCol, 3)); geo.setIndex(triIdx);
    } else {
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(weldedNorms), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2)); geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3)); geo.setIndex(triIdx);
    }
    const isInkMode = !api || api.curLook === 'ink';
    const matCfg = isInkMode
      ? { vertexColors: true }
      : { vertexColors: true, roughness: Math.max(0.96, matOpts.rough ?? 0.98), metalness: 0.0, envMapIntensity: 0.16 };
    if (matOpts.map) matCfg.map = matOpts.map;
    if (matOpts.emissiveMap) { matCfg.emissiveMap = matOpts.emissiveMap; matCfg.emissive = new THREE.Color(0xffffff); matCfg.emissiveIntensity = matOpts.emissiveIntensity ?? 0.85; }
    const baseMat = isInkMode ? new THREE.MeshLambertMaterial(matCfg) : new THREE.MeshStandardMaterial(matCfg);
    const mat = api ? api.applyBorderlandsShader(baseMat, matOpts) : baseMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = !isInkMode;
    if (api && api.curLook === 'ink' && (matOpts.outline ?? 0.014) > 0 && typeof api.makeSmoothOutlineMesh === 'function') mesh.add(api.makeSmoothOutlineMesh(geo, matOpts.outline ?? 0.014));
    return mesh;
  }

  const TIER_COLORS = {
    1: { arm: '#9c683e', armDk: '#4f321a', trim: '#d6ae72', trimDk: '#785426', aura: 0xd6b07a, boot: '#382519', cloak: '#4a2e1d' },
    2: { arm: '#7a828c', armDk: '#3b4047', trim: '#c4cdd9', trimDk: '#5a6370', aura: 0x94a3b8, boot: '#2c3036', cloak: '#323740' },
    3: { arm: '#a4b0bf', armDk: '#4e5866', trim: '#dce5f0', trimDk: '#6d7b8c', aura: 0x93c5fd, boot: '#303640', cloak: '#344052' },
    4: { arm: '#465e94', armDk: '#223052', trim: '#93b4f0', trimDk: '#334c7d', aura: 0x60a5fa, boot: '#21293d', cloak: '#253559' },
    5: { arm: '#3d6e54', armDk: '#1e3b2c', trim: '#87c4a3', trimDk: '#2c5942', aura: 0x4ade80, boot: '#1e2e25', cloak: '#203d2e' },
    6: { arm: '#3c859c', armDk: '#1c4654', trim: '#9ce2f5', trimDk: '#2b6678', aura: 0x38bdf8, boot: '#1d2f36', cloak: '#1f4554' },
    7: { arm: '#9e2430', armDk: '#4d0e15', trim: '#f0be4a', trimDk: '#8c6118', aura: 0xf43f5e, boot: '#331217', cloak: '#4a121b' }
  };

  const mk = (o) => Object.assign({
    furTop: '#5a5248', furBot: '#29241f', lash: '#0c090e', ears: 'round', snout: false,
    bulk: 1.00, scar: false, beard: false, fur: false, tusks: false, slit: false,
    defHair: 1, defHairFem: 4, defHorn: 0, scale: 1.00, trait: ''
  }, o);

  const RACE_SPECS = {
    nord:       mk({ name: 'Nord',       group: 'Human',     skin: '#f0c8a8', skinDk: '#cf9674', blush: '#d97e68', hairTop: '#f2d38a', hairMid: '#d4ae62', hairRoot: '#7a5926', furTop: '#b8c1cf', furBot: '#464d5c', eyeTop: '#0d4e78', eyeMid: '#44ccff', eyeGlow: '#b8f5ff', brow: '#694c24', bulk: 1.02, scar: true, beard: true, fur: true, defHair: 1, defHairFem: 4 }),
    corsair:    mk({ name: 'Corsair',    group: 'Human',     skin: '#cf9a72', skinDk: '#996745', blush: '#b86852', hairTop: '#3d373d', hairMid: '#1f1c21', hairRoot: '#0d0b0f', eyeTop: '#0d4a44', eyeMid: '#2dd4bf', eyeGlow: '#99f6e4', brow: '#1c181d', defHair: 7, defHairFem: 6, trait: 'corsair' }),
    highelf:    mk({ name: 'High Elf',   group: 'Elf',       skin: '#f2dcb8', skinDk: '#cca878', blush: '#d9987e', hairTop: '#fff6cc', hairMid: '#e8d084', hairRoot: '#9c7e38', eyeTop: '#78500a', eyeMid: '#facc15', eyeGlow: '#fef08a', brow: '#a68942', ears: 'elf', defHair: 2, defHairFem: 4, scale: 1.02, trait: 'highelf' }),
    woodelf:    mk({ name: 'Wood Elf',   group: 'Elf',       skin: '#cfa680', skinDk: '#9c724f', blush: '#ba735c', hairTop: '#8f5530', hairMid: '#5e341b', hairRoot: '#2b1509', eyeTop: '#144a24', eyeMid: '#4ade80', eyeGlow: '#bbf7d0', brow: '#4a2915', ears: 'elf', defHair: 1, defHairFem: 4, scale: 0.98, trait: 'woodelf' }),
    darkelf:    mk({ name: 'Dark Elf',   group: 'Elf',       skin: '#767fa0', skinDk: '#4b5270', blush: '#735785', hairTop: '#f5f8ff', hairMid: '#d1dce9', hairRoot: '#7483a1', furTop: '#4c546e', furBot: '#24293a', eyeTop: '#5e0a1f', eyeMid: '#f43f5e', eyeGlow: '#ff94a8', brow: '#d4deed', ears: 'elf', bulk: 0.94, defHair: 2, defHairFem: 2 }),
    snowelf:    mk({ name: 'Snow Elf',   group: 'Elf',       skin: '#e6ecf5', skinDk: '#b4c2d6', blush: '#a2b2cc', hairTop: '#ffffff', hairMid: '#d4e2f2', hairRoot: '#8da4bf', furTop: '#e8f1fa', furBot: '#8ea3bd', eyeTop: '#0e4d70', eyeMid: '#38bdf8', eyeGlow: '#bae6fd', brow: '#9cb0c9', ears: 'elf', fur: true, defHair: 4, defHairFem: 4, scale: 1.02, trait: 'snowelf' }),
    orc:        mk({ name: 'Orc',        group: 'Beastfolk', skin: '#6e9650', skinDk: '#46662f', blush: '#787b3d', hairTop: '#4d4854', hairMid: '#2a262e', hairRoot: '#121016', furTop: '#736962', furBot: '#2d2724', eyeTop: '#6b2006', eyeMid: '#fb781a', eyeGlow: '#ffd56e', brow: '#14110f', ears: 'orc', bulk: 1.04, scar: true, fur: true, tusks: true, defHair: 6, defHairFem: 5 }),
    saurian:    mk({ name: 'Saurian',    group: 'Beastfolk', skin: '#4a9072', skinDk: '#2b5c47', blush: '#5ca17e', hairTop: '#eb4b4b', hairMid: '#b52626', hairRoot: '#4f0e12', furTop: '#3e755c', furBot: '#1d3f30', eyeTop: '#6e3a04', eyeMid: '#facc15', eyeGlow: '#fff48a', brow: '#183b2c', ears: 'none', snout: true, slit: true, defHair: 8, defHairFem: 8, defHorn: 4 }),
    malkin:     mk({ name: 'Kha’lin',    group: 'Beastfolk', skin: '#c49d72', skinDk: '#8a6642', blush: '#a66d53', hairTop: '#6e4e35', hairMid: '#422c1b', hairRoot: '#1f130b', eyeTop: '#6e3d06', eyeMid: '#f59e0b', eyeGlow: '#fde68a', brow: '#3b2616', ears: 'none', slit: true, defHair: 2, defHairFem: 2, scale: 0.98, trait: 'malkin' }),
    beastren:   mk({ name: 'Leonari',    group: 'Beastfolk', skin: '#cfa05b', skinDk: '#96682c', blush: '#b07246', hairTop: '#a85522', hairMid: '#6b2e0e', hairRoot: '#2e1204', furTop: '#a65421', furBot: '#471f09', eyeTop: '#6e2e06', eyeMid: '#fb923c', eyeGlow: '#fed7aa', brow: '#4d220a', ears: 'none', fur: true, slit: true, defHair: 8, defHairFem: 4, scale: 1.04, trait: 'beastren' }),
    drakekin:   mk({ name: 'Drakari',    group: 'Beastfolk', skin: '#6b3634', skinDk: '#3d1b1b', blush: '#8c2d24', hairTop: '#f97316', hairMid: '#b91c1c', hairRoot: '#450a0a', eyeTop: '#7c2d12', eyeMid: '#facc15', eyeGlow: '#fef08a', brow: '#2b1312', ears: 'none', snout: true, slit: true, defHair: 8, defHairFem: 8, defHorn: 1, scale: 1.03, trait: 'drakekin' }),
    kynari:     mk({ name: 'Kynari',     group: 'Beastfolk', skin: '#8f8880', skinDk: '#59534d', blush: '#7a635c', hairTop: '#ded9cf', hairMid: '#6e6860', hairRoot: '#262320', eyeTop: '#6e4906', eyeMid: '#facc15', eyeGlow: '#fef08a', brow: '#24211f', ears: 'none', defHair: 8, defHairFem: 8, scale: 1.00, trait: 'kynari' }),
    omenborn:   mk({ name: 'Oni',        group: 'Beastfolk', skin: '#a84940', skinDk: '#692620', blush: '#8f2d27', hairTop: '#36323b', hairMid: '#1c1920', hairRoot: '#0a090d', furTop: '#4a3d38', furBot: '#1f1816', eyeTop: '#704406', eyeMid: '#fde047', eyeGlow: '#fef9c3', brow: '#141117', ears: 'orc', fur: true, defHair: 6, defHairFem: 6, defHorn: 2, scale: 1.05, trait: 'omenborn' }),
    redcap:     mk({ name: 'Redcap',     group: 'Beastfolk', skin: '#74805c', skinDk: '#475236', blush: '#6b473e', hairTop: '#3d342c', hairMid: '#211c17', hairRoot: '#0d0b09', eyeTop: '#690d0d', eyeMid: '#ef4444', eyeGlow: '#fca5a5', brow: '#1c1713', ears: 'none', defHair: 8, defHairFem: 8, scale: 0.84, trait: 'redcap' }),
    satyr:      mk({ name: 'Satyr',      group: 'Fae',       skin: '#b88c6a', skinDk: '#805a3e', blush: '#a6654e', hairTop: '#7d5032', hairMid: '#4f2f1a', hairRoot: '#241309', eyeTop: '#6e4608', eyeMid: '#fbbf24', eyeGlow: '#fef08a', brow: '#3d2312', ears: 'elf', defHair: 1, defHairFem: 4, defHorn: 1, scale: 0.98, trait: 'satyr' }),
    pix:        mk({ name: 'Pix',        group: 'Fae',       skin: '#c4bce0', skinDk: '#8a81ad', blush: '#b594d4', hairTop: '#b8dcff', hairMid: '#79a8d9', hairRoot: '#3b5d85', eyeTop: '#0d4e78', eyeMid: '#38bdf8', eyeGlow: '#e0f2fe', brow: '#4d6f96', ears: 'elf', defHair: 5, defHairFem: 5, scale: 0.85, trait: 'pix' }),
    puck:       mk({ name: 'Puck',       group: 'Fae',       skin: '#9e8cb0', skinDk: '#685878', blush: '#9c6ba8', hairTop: '#6e4791', hairMid: '#3e2457', hairRoot: '#1b0e29', eyeTop: '#6b1270', eyeMid: '#e879f9', eyeGlow: '#fae8ff', brow: '#2e1a42', ears: 'elf', defHair: 7, defHairFem: 7, scale: 0.92, trait: 'puck' }),
    boggart:    mk({ name: 'Boggart',    group: 'Fae',       skin: '#6e7d6f', skinDk: '#414d42', blush: '#5d536e', hairTop: '#3d453d', hairMid: '#1f241f', hairRoot: '#0d100d', eyeTop: '#4c1d95', eyeMid: '#a855f7', eyeGlow: '#e9d5ff', brow: '#181c18', ears: 'none', defHair: 2, defHairFem: 4, scale: 0.90, trait: 'boggart' }),
    dryad:      mk({ name: 'Dryad',      group: 'Nymph',     skin: '#8f7c5c', skinDk: '#5c4d35', blush: '#758253', hairTop: '#569c64', hairMid: '#2b6136', hairRoot: '#133019', eyeTop: '#14532d', eyeMid: '#4ade80', eyeGlow: '#dcfce7', brow: '#224a2a', ears: 'elf', defHair: 4, defHairFem: 4, defHorn: 3, scale: 1.00, trait: 'dryad' }),
    naiad:      mk({ name: 'Naiad',      group: 'Nymph',     skin: '#7bb0bf', skinDk: '#477685', blush: '#5d99ad', hairTop: '#d4edf7', hairMid: '#8fb4c4', hairRoot: '#4b6c7a', eyeTop: '#0e586e', eyeMid: '#67e8f9', eyeGlow: '#ecfeff', brow: '#4d7180', ears: 'none', defHair: 4, defHairFem: 4, scale: 1.00, trait: 'naiad' }),
    oread:      mk({ name: 'Oread',      group: 'Nymph',     skin: '#ada79e', skinDk: '#736d65', blush: '#8f8474', hairTop: '#6b655d', hairMid: '#3d3933', hairRoot: '#1c1a17', eyeTop: '#705209', eyeMid: '#fde047', eyeGlow: '#fef9c3', brow: '#332f2a', ears: 'round', defHair: 7, defHairFem: 6, scale: 1.02, trait: 'oread' }),
    dwarven:    mk({ name: 'Dwarf',      group: 'Halfling',  skin: '#dfb190', skinDk: '#ad7a5a', blush: '#c97861', hairTop: '#b56735', hairMid: '#7d3e18', hairRoot: '#3d1b08', furTop: '#8c7e70', furBot: '#3d352d', eyeTop: '#134e6f', eyeMid: '#38bdf8', eyeGlow: '#bae6fd', brow: '#5c2d10', ears: 'round', beard: true, fur: true, defHair: 1, defHairFem: 5, scale: 0.80, trait: 'dwarven' }),
    gnome:      mk({ name: 'Gnome',      group: 'Halfling',  skin: '#cfa086', skinDk: '#996b52', blush: '#c97c6d', hairTop: '#dcdfe8', hairMid: '#9ea3b0', hairRoot: '#585c69', eyeTop: '#0d4e78', eyeMid: '#38bdf8', eyeGlow: '#e0f2fe', brow: '#757985', ears: 'orc', defHair: 1, defHairFem: 5, scale: 0.76, trait: 'gnome' }),
    gremlin:    mk({ name: 'Gremlin',    group: 'Halfling',  skin: '#768c62', skinDk: '#485939', blush: '#687343', hairTop: '#4a4740', hairMid: '#262420', hairRoot: '#11100e', eyeTop: '#3f6212', eyeMid: '#bef264', eyeGlow: '#ecfccb', brow: '#211f1b', ears: 'none', slit: true, defHair: 8, defHairFem: 8, scale: 0.78, trait: 'gremlin' }),
    leprechaun: mk({ name: 'Leprechaun', group: 'Halfling',  skin: '#deb092', skinDk: '#a87859', blush: '#cf7c65', hairTop: '#e86835', hairMid: '#b53f16', hairRoot: '#661e08', eyeTop: '#14532d', eyeMid: '#4ade80', eyeGlow: '#bbf7d0', brow: '#8f3010', ears: 'round', beard: true, defHair: 2, defHairFem: 4, scale: 0.80, trait: 'leprechaun' }),
    tarnished:  mk({ name: 'Jotun',      group: 'Giant',     skin: '#b8c9db', skinDk: '#7a8fa6', blush: '#8295ab', hairTop: '#dce6f2', hairMid: '#9aaec4', hairRoot: '#52657a', furTop: '#c4d2e0', furBot: '#4d5d6e', eyeTop: '#0c4a6e', eyeMid: '#7dd3fc', eyeGlow: '#e0f2fe', brow: '#697e96', ears: 'round', scar: true, beard: true, fur: true, defHair: 1, defHairFem: 4, scale: 1.15, trait: 'tarnished' }),
    firbolg:    mk({ name: 'Firbolg',    group: 'Giant',     skin: '#8ea39f', skinDk: '#5c706c', blush: '#7c8a7a', hairTop: '#7d624a', hairMid: '#4d3a2a', hairRoot: '#241a12', furTop: '#697865', furBot: '#2e382b', eyeTop: '#166534', eyeMid: '#86efac', eyeGlow: '#dcfce7', brow: '#3d2e21', ears: 'none', beard: true, fur: true, defHair: 7, defHairFem: 4, defHorn: 3, scale: 1.14, trait: 'firbolg' }),
    cherufe:    mk({ name: 'Cherufe',    group: 'Giant',     skin: '#423334', skinDk: '#211819', blush: '#7c2d12', hairTop: '#fb923c', hairMid: '#c2410c', hairRoot: '#5c1805', eyeTop: '#713f12', eyeMid: '#fde047', eyeGlow: '#fef9c3', brow: '#2e160d', ears: 'none', slit: true, defHair: 8, defHairFem: 8, defHorn: 1, scale: 1.15, trait: 'cherufe' })
  };

  function getRaceSpec(id) {
    const norm = typeof normalizeRaceId === 'function' ? normalizeRaceId(id) : (id || 'nord');
    return RACE_SPECS[norm] || RACE_SPECS[id] || RACE_SPECS.nord;
  }

  function getTierColors(tier) {
    const t = Math.max(1, Math.min(7, parseInt(tier, 10) || 1));
    return TIER_COLORS[t] || TIER_COLORS[1];
  }

  function getReputationVisualMod(rep) {
  const r = Number.isFinite(rep) ? rep : ((typeof state !== 'undefined' && Number.isFinite(state.reputation)) ? state.reputation : 0);
  if (r <= -55) return { tier: 'infamous', auraHex: 0x7f1d1d, cloakTint: '#2b1419', trimTint: '#b91c1c' };
  if (r <= -15) return { tier: 'shady', auraHex: 0x52525b, cloakTint: '#2f2b36', trimTint: '#94a3b8' };
  if (r >= 55) return { tier: 'renowned', auraHex: 0xfde047, cloakTint: '#d6cbb8', trimTint: '#f59e0b' };
  if (r >= 15) return { tier: 'respected', auraHex: 0x93c5fd, cloakTint: '#3e4d63', trimTint: '#cbd5e1' };
  return { tier: 'unknown', auraHex: 0, cloakTint: null, trimTint: null };
}
window.RS25D_HERO = { _v1: true, sculptSdfMesh, TIER_COLORS, RACE_SPECS, getRaceSpec, getTierColors, getReputationVisualMod };
})();
