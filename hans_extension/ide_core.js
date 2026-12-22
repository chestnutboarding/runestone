(function initHansIdeCore() {
  const DAEMON_BASES = ['http://127.0.0.1:18991', 'http://localhost:18991', 'http://penguin.linux.test:18991', 'http://127.0.0.1:8085', 'http://penguin.linux.test:8085', 'http://127.0.0.1:8888', 'http://penguin.linux.test:8888', 'http://127.0.0.1:8080', 'http://localhost:8080', 'http://penguin.linux.test:8080'];
  const SKIP_DIRS = new Set(['.git', 'node_modules', 'assets', '__pycache__', '.ide_backups', '.hans_ipc', 'hans_backup', 'venv', '.venv']);
  const SYNC_EXT_RE = /\.(js|mjs|cjs|jsx|ts|tsx|html|htm|css|scss|less|json|jsonc|py|md|txt|yml|yaml|toml|ini|cfg|sql|sh|bat|ps1|xml|svg|csv|tsv|rs|go|java|kt|c|cc|cpp|h|hpp|cs|php|rb|vue|svelte|astro|graphql|proto)$/i;
  const IDB_NAME = 'rs_hans_ext_idb_v1', IDB_STORE = 'handles';
  const _live = (window.__hansLiveCoreState && typeof window.__hansLiveCoreState === 'object') ? window.__hansLiveCoreState : (window.__hansLiveCoreState = {});
  let activeBase = _live.activeBase || DAEMON_BASES[0], dirHandle = _live.dirHandle || null, cachedHandle = _live.cachedHandle || null, useFileIpcFirst = Boolean(_live.useFileIpcFirst), httpOfflineUntil = 0, lastIpcOkAt = Number(_live.lastIpcOkAt) || 0, lastAgyOkAt = Number(_live.lastAgyOkAt) || 0, consecAgyMiss = Number(_live.consecAgyMiss) || 0, _bootRestorePromise = null;
  function syncLiveCoreState() {
    _live.activeBase = activeBase; _live.dirHandle = dirHandle; _live.cachedHandle = cachedHandle;
    _live.useFileIpcFirst = useFileIpcFirst; _live.lastIpcOkAt = lastIpcOkAt;
    _live.lastAgyOkAt = lastAgyOkAt; _live.consecAgyMiss = consecAgyMiss;
    if (_live.state && typeof _live.state === 'object') { _live.state.dirHandle = dirHandle; _live.state.cachedHandle = cachedHandle; }
  }
  const needsHardExtReload = (paths) => (paths || []).some(f => /^hans_extension\/(background\.js|manifest\.json)$/i.test(f));
  const isHansProtectedPath = (p) => /^(?:hans_extension\/|hans_runtime\/|runestone_ide\.html$|hans_agy_daemon\.py$|hans_native_host\.py$|install_hans_native_host\.py$)/i.test(String(p || '').replace(/\\/g, '/'));
  if (!(_live.sessionReadFiles instanceof Set)) {
    _live.sessionReadFiles = new Set();
    try {
      const lp = window.HansIdeDiag && typeof window.HansIdeDiag.getLatestPacket === 'function' ? String(window.HansIdeDiag.getLatestPacket() || '') : '';
      for (const m of lp.matchAll(/^\/\/[ \t]*@(?:file|raw-file|slice):[ \t]*([^\s:]+)/gm)) _live.sessionReadFiles.add(m[1].replace(/\\/g, '/'));
    } catch (e) {}
  }
  const markSessionRead = (paths) => { (paths || []).forEach(p => { const n = String(p || '').trim().replace(/\\/g, '/'); if (n) _live.sessionReadFiles.add(n); }); };
  const clearSessionReadFiles = () => { _live.sessionReadFiles.clear(); };
  const getSessionReadFiles = () => _live.sessionReadFiles;
  async function rollbackLastExtPatch() {
    for (let i = state.undoStack.length - 1; i >= 0; i--) {
      const item = state.undoStack[i];
      const keys = Object.keys((item && item.prev) || {});
      if (!keys.some(isHansProtectedPath)) continue;
      const wRes = await writeFilesToDisk(item.prev);
      if (!wRes || !wRes.ok) return { ok: false, error: (wRes && wRes.error) || 'Extension rollback write failed.' };
      state.undoStack.splice(i, 1);
      for (const [k, v] of Object.entries(item.prev)) { state.files[k] = v; state.hashes[k] = fnv1aHash(v); }
      await saveSnapshotToIdb();
      logPatch('↩️ Rolled back extension patch: ' + keys.join(', '));
      triggerExtensionReloadIfNeeded(keys, 'ext_rollback');
      return { ok: true, label: item.label || 'Extension Patch', paths: keys };
    }
    return { ok: false, error: 'No extension patch found on Undo stack.' };
  }
  let sandboxFrame = null, sandboxReady = false, sandboxFailed = false;
  const sandboxPending = new Map();

  function openHandleDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('IndexedDB blocked'));
    });
  }

  async function saveHandleToIdb(handle) {
    let db = null;
    try {
      db = await openHandleDb();
      await new Promise((res, rej) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(handle, 'workspace_dir');
        tx.oncomplete = res; tx.onerror = rej; tx.onabort = rej;
      });
    } catch (e) {} finally {
      try { if (db) db.close(); } catch (e) {}
    }
  }

  async function loadHandleFromIdb() {
    let db = null;
    try {
      db = await openHandleDb();
      return await new Promise((res) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const g = tx.objectStore(IDB_STORE).get('workspace_dir');
        g.onsuccess = () => res(g.result || null);
        g.onerror = () => res(null);
        tx.onabort = () => res(null);
      });
    } catch (e) { return null; } finally {
      try { if (db) db.close(); } catch (e) {}
    }
  }

  async function ipcDaemonCall(method, endpoint, body, timeoutMs) {
    if (!dirHandle && !cachedHandle && _bootRestorePromise) {
      try { await _bootRestorePromise; } catch (e) {}
    }
    const h = dirHandle || cachedHandle;
    if (!h) return null;
    if (!dirHandle) { let okR = false; try { okR = (await h.queryPermission({ mode: 'readwrite' })) === 'granted' || (await h.queryPermission({ mode: 'read' })) === 'granted'; } catch (e) {} if (!okR) return null; }
    try {
      const ipcDir = await h.getDirectoryHandle('.hans_ipc', { create: false });
      let hb = (endpoint !== '/ping' && lastIpcOkAt && (Date.now() - lastIpcOkAt) < 6000) ? { ok: true, cached: true } : null;
      if (!hb) {
        const maxHbTries = endpoint === '/ping' ? 2 : 3;
        for (let attempt = 0; attempt < maxHbTries; attempt++) {
          try {
            const hbFile = await (await ipcDir.getFileHandle('heartbeat.json', { create: false })).getFile();
            const parsedHb = JSON.parse((await hbFile.text()) || '{}');
            const nowHb = Date.now(), tsAge = nowHb - Number(parsedHb.ts_ms || 0);
            const mtimeMs = Number(hbFile && hbFile.lastModified) || 0;
            const mtimeAge = mtimeMs > 0 ? (nowHb - mtimeMs) : Infinity;
            const hbFresh = (tsAge >= -15000 && (Date.now() - Number(parsedHb.ts_ms || 0)) <= 25000) || (mtimeAge >= -15000 && mtimeAge <= 25000);
            if (parsedHb && parsedHb.ok && hbFresh) { hb = parsedHb; break; }
          } catch (e) {
            if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'NotFoundError')) break;
          }
          if (attempt + 1 < maxHbTries) {
            await new Promise(r => setTimeout(r, attempt === 0 ? 120 : 300));
          }
        }
      }
      if (!hb) {
        if (state.agyOnline) recordHealth('ipcRetries', 'heartbeat_retry');
        return null;
      }
      useFileIpcFirst = true;
      lastIpcOkAt = Date.now();
      syncLiveCoreState();
      setAgyState(true);
      if (endpoint === '/ping' && method === 'GET') return hb;
      if (!dirHandle) {
        try {
          if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') {
            dirHandle = h;
            syncLiveCoreState();
          } else {
            useFileIpcFirst = false;
            syncLiveCoreState();
            return null;
          }
        } catch (e) {
          useFileIpcFirst = false;
          syncLiveCoreState();
          return null;
        }
      }
      const reqId = 'ext_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      let wr = null;
      try {
        const reqFh = await ipcDir.getFileHandle('req_' + reqId + '.json', { create: true });
        wr = await reqFh.createWritable();
        await wr.write(JSON.stringify({ id: reqId, method, endpoint, body: body || null }));
        await wr.close();
      } catch (writeErr) {
        try { if (wr) await wr.abort(); } catch (_) {}
        const wMsg = ((writeErr && writeErr.name) || 'Err') + ':' + ((writeErr && writeErr.message) || 'ipc_write');
        const isSoftWrite = endpoint === '/assets_inventory' || endpoint === '/receipt' || endpoint === '/knowledge';
        if (!isSoftWrite) {
          recordHealth('ipcRetries', 'ipc_req_err:' + wMsg);
        }
        return { ok: false, agyAlive: true, error: 'ipc_write_failed:' + wMsg };
      }
      const isLongIpc = endpoint === '/ask' || endpoint === '/gemini_proxy' || endpoint === '/git/sync' || endpoint === '/write' || endpoint === '/files' || endpoint === '/assets_inventory';
      const ipcBudgetMs = endpoint === '/write'
        ? Math.min(Math.max(Number(timeoutMs) || 16000, 8000), 20000)
        : Math.max(Number(timeoutMs) || (endpoint === '/ask' ? 55000 : (isLongIpc ? 20000 : 8000)), 4500);
      const deadline = Date.now() + ipcBudgetMs;
      const pollWait = [45, 80, 140, 220, 320];
      let pollIdx = 0;
      while (Date.now() < deadline) {
        await new Promise(r => setTimeout(r, pollWait[Math.min(pollIdx++, pollWait.length - 1)]));
        try {
          const resFh = await ipcDir.getFileHandle('res_' + reqId + '.json', { create: false });
          const txt = await (await resFh.getFile()).text();
          if (!txt || !txt.trim()) continue;
          const parsed = JSON.parse(txt);
          if (!parsed || typeof parsed !== 'object' || Object.keys(parsed).length === 0) continue;
          try { await ipcDir.removeEntry('res_' + reqId + '.json'); } catch (e) {}
          if (parsed.ok !== undefined) { lastIpcOkAt = Date.now(); syncLiveCoreState(); setAgyState(true); }
          return parsed;
        } catch (e) {}
      }
      try { await ipcDir.removeEntry('req_' + reqId + '.json'); } catch (e) {}
      const isSoftTelemetry = endpoint === '/assets_inventory' || endpoint === '/receipt' || endpoint === '/knowledge';
      if (!isSoftTelemetry) {
        recordHealth('ipcRetries', 'ipc_timeout:' + endpoint);
      }
      return { ok: false, agyAlive: true, error: 'file_ipc timeout:' + endpoint };
    } catch (e) {}
    return null;
  }

  let _savedSess = {};
  try { _savedSess = JSON.parse(sessionStorage.getItem('rs_hans_patch_sess_v1') || '{}'); } catch (e) {}
  const _sh = (_savedSess && _savedSess.health && typeof _savedSess.health === 'object') ? _savedSess.health : {};
  const state = (_live.state && typeof _live.state === 'object') ? _live.state : (_live.state = {
    workspaceName: '', files: {}, hashes: {}, agyOnline: false,
    undoStack: [], redoStack: [], batchSteps: [],
    patchLogs: Array.isArray(_savedSess.patchLogs) ? _savedSess.patchLogs : [],
    lastPatchAudit: _savedSess.lastPatchAudit || 'NONE', lastPatchFns: [], lastSyncAt: 0,
    health: {
      hadAgyEver: Boolean(_sh.hadAgyEver),
      agyFlaps: Number(_sh.agyFlaps) || 0,
      ipcRetries: Number(_sh.ipcRetries) || 0,
      writeErrors: Number(_sh.writeErrors) || 0,
      patchFails: Number(_sh.patchFails) || 0,
      rollbacks: Number(_sh.rollbacks) || 0,
      lastError: String(_sh.lastError || '').slice(0, 90),
      lastFlapAt: Number(_sh.lastFlapAt) || 0
    }
  });

  function fnv1aHash(str) {
    let h = 0x811c9dc5;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function scrubSecrets(raw) {
    return String(raw || '')
      .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_GEMINI_KEY]')
      .replace(/\bgsk_[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_GROQ_KEY]')
      .replace(/\bcsk-[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_CEREBRAS_KEY]')
      .replace(/\bsk-or-v1-[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_OPENROUTER_KEY]')
      .replace(/\bAQ\.[0-9A-Za-z._-]{12,}\b/g, '[REDACTED_AQ_TOKEN]')
      .replace(/\bpsk_[0-9A-Za-z_-]{10,}\b/g, '[REDACTED_PSK_KEY]')
      .replace(/\brs_bridge_[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_BRIDGE_SECRET]')
      .replace(/\b(?:mfa\.[0-9A-Za-z_-]{20,}|[MNO][A-Za-z0-9_-]{22,}\.[A-Za-z0-9_-]{5,8}\.[A-Za-z0-9_-]{25,})\b/g, '[REDACTED_DISCORD_TOKEN]')
      .replace(/(discord(?:app)?\.com\/api\/webhooks\/\d+\/)[A-Za-z0-9_-]+/gi, '$1[REDACTED_WEBHOOK_TOKEN]');
  }

  function persistPatchSession() {
    try { sessionStorage.setItem('rs_hans_patch_sess_v1', JSON.stringify({ patchLogs: state.patchLogs, lastPatchAudit: state.lastPatchAudit, health: state.health })); } catch (e) {}
  }

  function recordHealth(kind, detail) {
    if (!state.health) state.health = { hadAgyEver: false, agyFlaps: 0, ipcRetries: 0, writeErrors: 0, patchFails: 0, rollbacks: 0, lastError: '', lastIpcRetry: '', lastIpcRetryAt: 0, lastFlapAt: 0 };
    if (kind && typeof state.health[kind] === 'number') state.health[kind]++;
    if (kind === 'ipcRetries') state.health.lastIpcRetryAt = Date.now();
    if (detail) {
      const cleanDetail = scrubSecrets(String(detail)).replace(/\s+/g, ' ').slice(0, 90);
      state.health.lastError = cleanDetail;
      if (kind === 'ipcRetries') state.health.lastIpcRetry = cleanDetail;
    }
    persistPatchSession();
  }

// @hans-lock-start: agy_auto_heal
let _agyHealTimer = null, _agyHealStep = 0;
let _lastAgyRestartAt = 0;
async function restartAgyDaemon(opts) {
  const o = opts || {};
  if (!o.force && (Date.now() - _lastAgyRestartAt) < 12000) return { ok: false, throttled: true };
  _lastAgyRestartAt = Date.now();
  if (dirHandle) {
    try {
      const ipcDir = await dirHandle.getDirectoryHandle('.hans_ipc', { create: true });
      const fh = await ipcDir.getFileHandle('restart_requested.json', { create: true });
      const w = await fh.createWritable();
      await w.write(JSON.stringify({ requestedAt: Date.now(), reason: String(o.reason || 'hans_restart') }));
      await w.close();
    } catch (_) {}
  }
  let res = { ok: false, error: 'runtime_unavailable' };
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
    try {
      const msgType = o.startAgy ? 'HANS_START_AGY' : 'HANS_RESTART_AGY';
      res = await chrome.runtime.sendMessage({ type: msgType, action: o.startAgy ? 'start_agy' : 'restart_agy', force: Boolean(o.force), coldOnly: Boolean(o.coldOnly), reason: String(o.reason || (o.startAgy ? 'hans_start_agy' : 'hans_restart')) });
    } catch (e) { res = { ok: false, error: String(e && e.message || e) }; }
  }
  if (res && res.ok) {
    logPatch('🚀 AGY restart triggered (' + (res.method || 'host') + ')');
    await new Promise(r => setTimeout(r, 900));
    httpOfflineUntil = 0;
    const pr = await daemonCall('/ping', 'GET', null, 3000);
    if (pr && pr.ok) { _agyHealStep = 0; return { ok: true, method: res.method, online: true }; }
    await new Promise(r => setTimeout(r, 1100));
    httpOfflineUntil = 0;
    const pr2 = await daemonCall('/ping', 'GET', null, 3500);
    if (pr2 && pr2.ok) { _agyHealStep = 0; return { ok: true, method: res.method, online: true }; }
  } else if (res && res.hostMissing && o.force) {
    const _hmNow = Date.now();
    if (!window._hansLastHostMissingLogAt) {
      window._hansLastHostMissingLogAt = _hmNow || Date.now();
      logPatch('⚠️ Native host com.runestone.hans_host not registered (extId: ' + (res.extId || '') + ') — using AGY daemon/watchdog transport.');
    }
  }
  return res || { ok: false };
}
window._hansRestartAgy = restartAgyDaemon;

function scheduleAgyAutoHeal(delayMs) {
  if (_agyHealTimer || state.agyOnline) return;
  const wait = Math.max(1200, Number(delayMs) || [1800, 4000, 8000, 15000, 30000, 60000][Math.min(_agyHealStep, 5)]);
  _agyHealTimer = setTimeout(async () => {
    _agyHealTimer = null;
    if (state.agyOnline) { _agyHealStep = 0; return; }
    _agyHealStep = Math.min(_agyHealStep + 1, 6);
    try {
      if (!dirHandle && typeof loadHandleFromIdb === 'function') {
        const saved = cachedHandle || await loadHandleFromIdb();
        if (saved) {
          cachedHandle = saved;
          const perm = await saved.queryPermission({ mode: 'readwrite' }).catch(() => 'prompt');
          if (perm === 'granted') { dirHandle = saved; syncLiveCoreState(); }
        }
      }
      httpOfflineUntil = 0;
      const pr = await daemonCall('/ping', 'GET', null, 2500);
      if (pr && pr.ok) { _agyHealStep = 0; setAgyState(true, 'auto_heal_ping_ok'); return; }
      const cold = (_agyHealStep % 2 === 0);
      const rr = await restartAgyDaemon({ force: true, startAgy: cold, coldOnly: cold, reason: 'auto_heal_step_' + _agyHealStep });
      if (rr && rr.online) { _agyHealStep = 0; setAgyState(true, 'auto_heal_restart_ok'); return; }
    } catch (e) {}
    if (!state.agyOnline) scheduleAgyAutoHeal();
  }, wait);
}
// @hans-lock-end: agy_auto_heal
if (typeof window !== 'undefined' && !window.__hansPassiveReconnectBound) {
  window.__hansPassiveReconnectBound = true;
  const onAnyUserGesture = () => {
    const c = window.HansIdeCore;
    if (!c) return;
    if (typeof c.canReconnect === 'function' && c.canReconnect() && typeof c.tryGestureReconnect === 'function') {
      c.tryGestureReconnect().then((ok) => { if (ok && !c.state.agyOnline) c.daemonCall('/ping', 'GET', null, 2000).catch(() => {}); }).catch(() => {});
    } else if (c.state && !c.state.agyOnline) {
      c.daemonCall('/ping', 'GET', null, 2000).catch(() => {});
    }
  };
  window.addEventListener('pointerdown', onAnyUserGesture, { passive: true });
  window.addEventListener('keydown', onAnyUserGesture, { passive: true });
}

function setAgyState(online, reason) {
  const prev = Boolean(state.agyOnline);
  if (online) {
    if (_agyHealTimer) { clearTimeout(_agyHealTimer); _agyHealTimer = null; }
    _agyHealStep = 0;
    lastAgyOkAt = Date.now(); consecAgyMiss = 0; state.agyOnline = true; syncLiveCoreState();
    const staleBridgeErr = /all_transports_failed|http_cooldown|agy_dropped/i.test(state.health.lastError || '');
    if (!state.health.hadAgyEver || staleBridgeErr) { state.health.hadAgyEver = true; if (staleBridgeErr) state.health.lastError = ''; persistPatchSession(); }
    if (!prev || staleBridgeErr) setTimeout(() => { try { window.HansIdeAutopilot?.notifyUi?.(); } catch (e) {} }, 0);
    return;
  }
  if (/^http_cooldown:/i.test(String(reason || '')) && (useFileIpcFirst || dirHandle || cachedHandle)) return;
  if (!prev && !state.health.hadAgyEver) { scheduleAgyAutoHeal(2500); return; }
  consecAgyMiss++; syncLiveCoreState();
  if (prev && (consecAgyMiss < 4 || (Date.now() - lastAgyOkAt) < 30000)) {
    if (consecAgyMiss >= 2) scheduleAgyAutoHeal(1800);
    if (consecAgyMiss >= 3) recordHealth('ipcRetries', 'transient_blip:' + (reason || 'ping'));
    return;
  }
  state.agyOnline = false;
  scheduleAgyAutoHeal(2000);
  if (prev || state.health.hadAgyEver) {
    state.health.lastFlapAt = Date.now();
    if (prev) { recordHealth('agyFlaps', reason || 'agy_dropped'); logPatch('⚠️ AGY bridge dropped (' + (reason || 'unreachable') + ')'); setTimeout(() => { try { window.HansIdeAutopilot?.notifyUi?.(); } catch (e) {} }, 0); } else if (reason) recordHealth(null, reason);
  }
}

  function logPatch(msg) {
    const line = '[' + new Date().toLocaleTimeString() + '] ' + scrubSecrets(msg);
    state.patchLogs.push(line);
    if (state.patchLogs.length > 60) state.patchLogs.splice(0, state.patchLogs.length - 60);
    persistPatchSession();
  }

  async function daemonCall(endpoint, method, body, timeoutMs) {
    const m = String(method || 'GET').toUpperCase();
    if (!dirHandle && !cachedHandle && _bootRestorePromise) {
      try { await _bootRestorePromise; } catch (e) {}
    }
    const isLong = endpoint === '/ask' || endpoint === '/gemini_proxy' || endpoint === '/git/sync' || endpoint === '/write' || endpoint === '/files' || endpoint === '/assets_inventory' || (endpoint === '/knowledge' && m === 'POST');
    const isOptionalTelemetry = endpoint === '/assets_inventory' || endpoint === '/receipt' || endpoint === '/knowledge';
    const isPingGet = endpoint === '/ping' && m === 'GET';
    if (isPingGet && (dirHandle || cachedHandle)) {
      const fastHb = await ipcDaemonCall('GET', '/ping', null, 800);
      if (fastHb && fastHb.ok) return fastHb;
    }
    const waitMs = isLong ? Math.min(Math.max(Number(timeoutMs) || 15000, 5000), 58000) : (isPingGet ? Math.min(Math.max(Number(timeoutMs) || 1600, 900), 2200) : Math.min(Math.max(Number(timeoutMs) || 3000, 2000), 15000));
    const reqBodyWithId = (m !== 'GET' && body && typeof body === 'object' && !Array.isArray(body) && !body._hans_req_id)
      ? Object.assign({ _hans_req_id: 'hreq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) }, body)
      : body;
    const tryHttpNow = Date.now() >= httpOfflineUntil || isPingGet || (endpoint === '/write' && !dirHandle);
    let daemonHttpErr = '';
    if (tryHttpNow) {
      const fetchJson = async (base, ep, reqMethod, reqBody, ms) => {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), ms);
        try {
          const opts = { method: reqMethod, signal: ctrl.signal, headers: { 'Accept': 'application/json' } };
          if (reqBody !== undefined && reqBody !== null && reqMethod !== 'GET') {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(reqBody);
          }
          const resp = await fetch(base + ep, opts);
          let data = null;
          try { data = await resp.json(); } catch (_) {}
          if (!resp.ok) {
            const msg = (data && data.error) ? ('HTTP ' + resp.status + ': ' + data.error) : ('HTTP ' + resp.status);
            if (resp.status >= 400 && resp.status < 500 && data && data.error && !daemonHttpErr && ep === endpoint) {
              daemonHttpErr = msg;
              activeBase = base; syncLiveCoreState();
            }
            throw new Error(msg);
          }
          if (!data || data.ok === undefined) throw new Error('Bad JSON');
          if (!data.ok) {
            const msg = data.error || 'Daemon error';
            if (!daemonHttpErr && ep === endpoint) { daemonHttpErr = msg; activeBase = base; syncLiveCoreState(); }
            throw new Error(msg);
          }
          activeBase = base; httpOfflineUntil = 0; syncLiveCoreState(); setAgyState(true);
          return data;
        } finally { clearTimeout(tid); }
      };
      const rendererProbeMs = isPingGet ? Math.min(waitMs, 950) : waitMs;
      const primaryBase = DAEMON_BASES.includes(activeBase) ? activeBase : DAEMON_BASES[0];
      try {
        return await fetchJson(primaryBase, endpoint, m, reqBodyWithId, rendererProbeMs);
      } catch (_pe) { void _pe; }
      if (daemonHttpErr) {
        httpOfflineUntil = 0; setAgyState(true);
        return { ok: false, agyAlive: true, error: daemonHttpErr };
      }
      const otherBases = DAEMON_BASES.filter(b => b !== primaryBase);
      if (otherBases.length) {
        try {
          if (m === 'GET') {
            return await Promise.any(otherBases.map(b => fetchJson(b, endpoint, 'GET', null, isPingGet ? 950 : Math.min(waitMs, 2600))));
          }
          const winnerBase = await Promise.any(otherBases.map(b => fetchJson(b, '/ping', 'GET', null, 1400).then(() => b)));
          if (winnerBase) return await fetchJson(winnerBase, endpoint, m, reqBodyWithId, waitMs);
        } catch (_oe) { void _oe; }
        if (daemonHttpErr) {
          httpOfflineUntil = 0; setAgyState(true);
          return { ok: false, agyAlive: true, error: daemonHttpErr };
        }
      }
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        let swTid = null;
        try {
          const swEp = m === 'GET' ? endpoint : '/ping';
          const swWait = isPingGet ? 1300 : (m === 'GET' ? waitMs : 2000);
          const swTimeoutMs = isPingGet ? 1900 : Math.max(3500, (Number(swWait) || 2500) + 1800);
          const swRes = await Promise.race([
            chrome.runtime.sendMessage({ type: 'HANS_DAEMON_FETCH', endpoint: swEp, method: 'GET', body: null, timeoutMs: swWait, preferredBase: activeBase }),
            new Promise((_, rej) => { swTid = setTimeout(() => rej(new Error('sw_fetch_timeout')), swTimeoutMs); })
          ]);
          if (swRes && swRes.ok && swRes.data && swRes.data.ok !== undefined) {
            const electedBase = swRes.base || activeBase;
            activeBase = electedBase; httpOfflineUntil = 0; syncLiveCoreState(); setAgyState(true);
            if (m === 'GET') {
              return swRes.data.ok ? swRes.data : { ok: false, agyAlive: true, error: swRes.data.error || 'Daemon error' };
            }
            if (electedBase) {
              try {
                return await fetchJson(electedBase, endpoint, m, reqBodyWithId, waitMs);
              } catch (postErr) {
                if (daemonHttpErr) throw postErr;
                let swPostTid = null;
                try {
                  const swPost = await Promise.race([
                    chrome.runtime.sendMessage({ type: 'HANS_DAEMON_FETCH', endpoint, method: m, body: reqBodyWithId, timeoutMs: waitMs, preferredBase: electedBase }),
                    new Promise((_, rej) => { swPostTid = setTimeout(() => rej(new Error('sw_post_timeout')), Math.max(5000, (Number(waitMs) || 3000) + 2500)); })
                  ]);
                  if (swPost && swPost.ok && swPost.data && swPost.data.ok !== undefined) {
                    activeBase = swPost.base || electedBase; httpOfflineUntil = 0; syncLiveCoreState(); setAgyState(true);
                    return swPost.data.ok ? swPost.data : { ok: false, agyAlive: true, error: swPost.data.error || 'Daemon error' };
                  }
                } finally {
                  if (swPostTid) clearTimeout(swPostTid);
                }
              }
            }
          }
        } catch (_se) {
          if (daemonHttpErr) {
            httpOfflineUntil = 0; setAgyState(true);
            return { ok: false, agyAlive: true, error: daemonHttpErr };
          }
        } finally {
          if (swTid) clearTimeout(swTid);
        }
      }
      if (!isOptionalTelemetry) httpOfflineUntil = Date.now() + 6000;
    }
    let ipcSawAlive = false, ipcErr = '';
    const skipAskIpc = (endpoint === '/ask' && m === 'POST' && state.agyOnline) || (isPingGet && Boolean(dirHandle || cachedHandle));
    if (!skipAskIpc && (dirHandle || cachedHandle || useFileIpcFirst)) {
      const fbIpc = await ipcDaemonCall(m, endpoint, body, endpoint === '/write' ? Math.min(waitMs, 8000) : timeoutMs);
      if (fbIpc && fbIpc.ok !== undefined) {
        lastIpcOkAt = Date.now(); syncLiveCoreState(); setAgyState(true);
        if (fbIpc.ok) return fbIpc;
        if (!fbIpc.agyAlive && !/Unsupported IPC endpoint/i.test(String(fbIpc.error || ''))) return fbIpc;
        ipcSawAlive = true;
        ipcErr = fbIpc.error || '';
      }
    }
    if (ipcSawAlive) {
      httpOfflineUntil = Date.now() + 12000;
      setAgyState(true);
      return { ok: false, agyAlive: true, error: ipcErr || ('ipc_busy:' + endpoint) };
    }
    if (isOptionalTelemetry) {
      return { ok: false, error: (Date.now() < httpOfflineUntil ? 'optional_telemetry_cooldown:' : 'optional_telemetry_timeout:') + endpoint };
    }
    httpOfflineUntil = Date.now() + 4000;
    setAgyState(false, 'all_transports_failed:' + endpoint);
    return { ok: false, error: 'Daemon offline (watchdog auto-healing).' };
  }

  async function walkDirHandle(handle, prefix, out) {
    for await (const [name, entry] of handle.entries()) {
      if (name.startsWith('.')) continue;
      const rel = prefix ? (prefix + '/' + name) : name;
      if (entry.kind === 'directory') {
        if (!SKIP_DIRS.has(name)) await walkDirHandle(entry, rel, out);
      } else if (entry.kind === 'file' && SYNC_EXT_RE.test(name)) {
        try { const f = await entry.getFile(); if (f.size <= 4500000) out[rel] = await f.text(); } catch (e) {}
      }
    }
  }

  async function saveSnapshotToIdb() {
    if (!Object.keys(state.files || {}).length) return;
    let db = null;
    try {
      db = await openHandleDb();
      await new Promise((res) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put({ workspaceName: state.workspaceName || 'RuneStone', files: state.files, hashes: state.hashes, ts: Date.now() }, 'workspace_snapshot_v1');
        tx.oncomplete = res; tx.onerror = res; tx.onabort = res;
      });
    } catch (e) {} finally {
      try { if (db) db.close(); } catch (e) {}
    }
  }

  async function loadSnapshotFromIdb() {
    let db = null;
    try {
      db = await openHandleDb();
      const snap = await new Promise((res) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const g = tx.objectStore(IDB_STORE).get('workspace_snapshot_v1');
        g.onsuccess = () => res(g.result || null); g.onerror = () => res(null); tx.onabort = () => res(null);
      });
      if (snap && snap.files && typeof snap.files === 'object' && Object.keys(state.files).length === 0) {
        const cleanFiles = {};
        for (const [k, v] of Object.entries(snap.files)) {
          if (k && typeof v === 'string') cleanFiles[k] = v;
        }
        if (Object.keys(cleanFiles).length > 0) {
          state.workspaceName = snap.workspaceName || 'RuneStone';
          state.files = cleanFiles;
          state.hashes = {};
          const snapHashes = (snap.hashes && typeof snap.hashes === 'object') ? snap.hashes : {};
          for (const [k, v] of Object.entries(state.files)) { state.hashes[k] = snapHashes[k] || fnv1aHash(v); }
          state.lastSyncAt = Number(snap.ts || Date.now());
          return true;
        }
      }
    } catch (e) {} finally {
      try { if (db) db.close(); } catch (e) {}
    }
    return false;
  }

  async function hydrateFromHandle(handle, readOnly) {
    const loaded = {};
    await walkDirHandle(handle, '', loaded);
    const count = Object.keys(loaded).length;
    if (count === 0) return { ok: false, error: 'No workspace files found in selected folder.' };
    dirHandle = readOnly ? null : handle;
    cachedHandle = handle;
    syncLiveCoreState();
    state.workspaceName = handle.name || 'RuneStone';
    state.files = loaded;
    state.hashes = {};
    for (const [k, v] of Object.entries(loaded)) state.hashes[k] = fnv1aHash(v);
    state.lastSyncAt = Date.now();
    try { await saveSnapshotToIdb(); } catch (e) {}
    try { await ipcDaemonCall('GET', '/ping', null, 800); } catch (e) {}
    return { ok: true, count };
  }

async function tryAutoRestoreSavedFolder() {
  if (dirHandle && Object.keys(state.files).length > 0) {
    if (!state.agyOnline) await daemonCall('/ping', 'GET', null, 2000).catch(() => null);
    return { ok: true, count: Object.keys(state.files).length };
  }
  try { await loadSnapshotFromIdb(); } catch (e) {}
  const saved = cachedHandle || await loadHandleFromIdb().catch(() => null);
  if (saved) {
    cachedHandle = saved; syncLiveCoreState();
    try {
      if ((await saved.queryPermission({ mode: 'readwrite' })) === 'granted') return await hydrateFromHandle(saved, false);
      if ((await saved.queryPermission({ mode: 'read' })) === 'granted') return await hydrateFromHandle(saved, true);
    } catch (e) {}
  }
  if (!state.agyOnline) await daemonCall('/ping', 'GET', null, 2000).catch(() => null);
  if (!saved) return Object.keys(state.files).length > 0 ? { ok: true, cached: true, count: Object.keys(state.files).length } : { ok: false };
  return Object.keys(state.files).length > 0 ? { ok: true, cached: true, needsReconnect: true, count: Object.keys(state.files).length } : { ok: false, needsReconnect: true };
}

  async function tryGestureReconnect() {
    if (dirHandle) return true;
    const saved = cachedHandle || await loadHandleFromIdb();
    if (!saved) return false;
    cachedHandle = saved;
    try {
      const perm = (await saved.queryPermission({ mode: 'readwrite' })) === 'granted' ? 'granted' : await saved.requestPermission({ mode: 'readwrite' });
      if (perm === 'granted') {
        const r = await hydrateFromHandle(saved, false);
        return Boolean(r && r.ok);
      }
    } catch (e) {}
    return false;
  }

  async function reconnectSavedFolder() {
    const saved = cachedHandle || await loadHandleFromIdb();
    if (!saved) return await mountFolderPicker();
    try {
      const perm = await saved.requestPermission({ mode: 'readwrite' });
      if (perm === 'granted') {
        const r = await hydrateFromHandle(saved);
        if (r && r.ok) logPatch('🔗 Reconnected "' + state.workspaceName + '" (' + r.count + ' files).');
        return r;
      }
    } catch (e) {}
    return await mountFolderPicker();
  }

  async function mountFolderPicker(forceNewPicker) {
    if (!forceNewPicker) {
      const saved = cachedHandle || await loadHandleFromIdb();
      if (saved) {
        cachedHandle = saved;
        try {
          const perm = (await saved.queryPermission({ mode: 'readwrite' })) === 'granted' ? 'granted' : await saved.requestPermission({ mode: 'readwrite' });
          if (perm === 'granted') {
            const r = await hydrateFromHandle(saved);
            if (r && r.ok) logPatch('🔗 Reconnected "' + state.workspaceName + '" (' + r.count + ' files).');
            return r;
          }
        } catch (e) {}
      }
    }
    if (typeof window.showDirectoryPicker !== 'function') return await syncFilesFromDaemon();
    try {
      const picked = await window.showDirectoryPicker({ mode: 'readwrite' });
      const r = await hydrateFromHandle(picked);
      if (r && r.ok) {
        await saveHandleToIdb(picked);
        logPatch('📂 Mounted "' + state.workspaceName + '" (' + r.count + ' files).');
      }
      return r;
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }

  const _hasWarmLiveFiles = Object.keys(state.files || {}).length > 0 && (Date.now() - Number(state.lastSyncAt || 0)) < 60000;
  _bootRestorePromise = (dirHandle || _hasWarmLiveFiles)
    ? Promise.resolve({ ok: true, count: Object.keys(state.files || {}).length })
    : Promise.all([loadSnapshotFromIdb(), loadHandleFromIdb()]).then(async ([, h]) => { if (h) cachedHandle = h; syncLiveCoreState(); return await tryAutoRestoreSavedFolder(); });
  async function queueWatchdogRecycleIfStale(reason) {
    if (!dirHandle) {
      const saved = cachedHandle || await loadHandleFromIdb().catch(() => null);
      if (saved) {
        cachedHandle = saved;
        try { if ((await saved.queryPermission({ mode: 'readwrite' })) === 'granted') dirHandle = saved; } catch (_) {}
      }
    }
    syncLiveCoreState();
    if (!dirHandle || (Date.now() - Number(_live.lastWatchdogRecycleAt || 0)) < 25000) return false;
    try {
      const ipcDir = await dirHandle.getDirectoryHandle('.hans_ipc', { create: true });
      try {
        const hbF = await (await ipcDir.getFileHandle('heartbeat.json', { create: false })).getFile();
        const hbObj = JSON.parse((await hbF.text()) || '{}');
        const nowH = Date.now(), tsA = nowH - Number(hbObj.ts_ms || 0), mtA = hbF.lastModified ? (nowH - hbF.lastModified) : Infinity;
        if (hbObj && hbObj.ok && ((tsA >= -15000 && tsA <= 25000) || (mtA >= -15000 && mtA <= 25000))) return false;
      } catch (_) {}
      try {
        const existingQ = await (await ipcDir.getFileHandle('watchdog_tasks.json', { create: false })).getFile();
        if (existingQ && existingQ.lastModified && (Date.now() - existingQ.lastModified) < 60000) return false;
      } catch (_) {}
      _live.lastWatchdogRecycleAt = Date.now();
      const qFh = await ipcDir.getFileHandle('watchdog_tasks.json', { create: true });
      const qw = await qFh.createWritable();
      await qw.write(JSON.stringify([{ id: 'recycle_' + Date.now(), cmd: 'python3 hans_runtime/hans_watchdog.py --recycle', timeout: 35 }]));
      await qw.close();
      logPatch('🔄 Queued watchdog daemon recycle (' + String(reason || 'auto_heal') + ')');
      return true;
    } catch (_) {
      return false;
    }
  }

  let _agyKeepaliveBusy = false;
  let _agyKeepaliveNextAt = 0;
  let _agyKeepaliveFails = 0;
  if (window.__hansKeepaliveTimer) { try { clearInterval(window.__hansKeepaliveTimer); } catch (e) {} }
  window.__hansKeepaliveTimer = setInterval(async () => {
    const now = Date.now();
    if (_agyKeepaliveBusy || now < _agyKeepaliveNextAt) return;
    _agyKeepaliveBusy = true;
    try {
      if (!dirHandle) {
        const saved = cachedHandle || await loadHandleFromIdb();
        if (saved) {
          cachedHandle = saved;
          try { if ((await saved.queryPermission({ mode: 'readwrite' })) === 'granted') dirHandle = saved; } catch (e) {}
        }
      }
      syncLiveCoreState();
      if (state.agyOnline && (now - (lastIpcOkAt || 0)) < 10000) {
        _agyKeepaliveFails = 0;
        _agyKeepaliveNextAt = now + 12000;
      } else {
        const hb = await ipcDaemonCall('GET', '/ping', null, 1200);
        if (hb && hb.ok) {
          _agyKeepaliveFails = 0;
          _agyKeepaliveNextAt = Date.now() + 12000;
        } else {
          await daemonCall('/ping', 'GET', null, 1800);
          if (!state.agyOnline) await queueWatchdogRecycleIfStale('keepalive_offline');
          _agyKeepaliveFails = state.agyOnline ? 0 : Math.min(4, _agyKeepaliveFails + 1);
          const backoffMs = state.agyOnline ? 10000 : Math.min(30000, 8000 * Math.pow(2, Math.max(0, _agyKeepaliveFails - 1)));
          _agyKeepaliveNextAt = Date.now() + backoffMs;
        }
      }
    } catch (e) {}
    finally { _agyKeepaliveBusy = false; }
  }, 6000);
  setTimeout(async () => {
    syncLiveCoreState();
    if (state.agyOnline) return;
    httpOfflineUntil = 0;
    await daemonCall('/ping', 'GET', null, 1400).catch(() => null);
    if (state.agyOnline) return;
    await queueWatchdogRecycleIfStale('hmr_boot_heal');
    await restartAgyDaemon({ force: true, coldOnly: true, reason: 'hmr_boot_wake' }).catch(() => null);
    for (let i = 0; i < 8 && !state.agyOnline; i++) {
      await new Promise(r => setTimeout(r, 1400));
      httpOfflineUntil = 0;
      await daemonCall('/ping', 'GET', null, 1500).catch(() => null);
    }
  }, 250);

  async function hotReloadSidePanelModules(changedPaths, opts) {
    if (window.__hansHmrRunning) return;
    window.__hansHmrRunning = true;
    const isRollback = Boolean(opts && opts.isRollback);
    const runtimeErrors = [];
    const onHmrErr = (ev) => {
      const msg = (ev && (ev.message || (ev.error && ev.error.message))) ? String(ev.message || ev.error.message) : 'HMR runtime error';
      runtimeErrors.push(msg.slice(0, 160));
    };
    try {
      syncLiveCoreState();
      const paths = (Array.isArray(changedPaths) ? changedPaths : []).map(p => String(p || '').replace(/\\/g, '/'));
      if (paths.some(p => /hans_extension\/sidepanel\.(?:html|js)$/i.test(p))) { location.reload(); return; }
      const order = ['ide_core.js', 'ide_diagnostics.js', 'ide_autopilot.js'];
      const targets = order.filter(m => paths.some(p => p.toLowerCase().endsWith('hans_extension/' + m)));
      if (!targets.length) return;
      const savedAutoHmr = (targets.includes('ide_autopilot.js') && window.HansIdeAutopilot && typeof window.HansIdeAutopilot._exportHmrState === 'function')
        ? window.HansIdeAutopilot._exportHmrState() : null;
      const failed = [];
      const exportCheck = {
        'ide_core.js': () => Boolean(window.HansIdeCore && typeof window.HansIdeCore.applySmartPatch === 'function' && typeof window.HansIdeCore.recordHealth === 'function'),
        'ide_diagnostics.js': () => Boolean(window.HansIdeDiag && typeof window.HansIdeDiag.runHansSelfTest === 'function' && typeof window.HansIdeDiag.verifyStaticWorkspaceGates === 'function'),
        'ide_autopilot.js': () => Boolean(window.HansIdeAutopilot && typeof window.HansIdeAutopilot.handleAutopilotTurn === 'function')
      };
      window.addEventListener('error', onHmrErr);
      try {
        for (const mod of targets) {
          const prevErrCount = runtimeErrors.length;
          const ok = await new Promise((resolve) => {
            let done = false;
            const s = document.createElement('script');
            const finish = (v) => { if (done) return; done = true; clearTimeout(tid); s.remove(); resolve(v); };
            const tid = setTimeout(() => finish(false), 8000);
            s.src = mod + '?hmr=' + Date.now();
            s.onload = () => finish(true);
            s.onerror = () => finish(false);
            document.head.appendChild(s);
          });
          const expOk = !exportCheck[mod] || exportCheck[mod]();
          if (!ok || !expOk || runtimeErrors.length > prevErrCount) {
            failed.push(mod + (!ok ? '(load)' : (!expOk ? '(export)' : '(runtime)')));
          }
        }
      } finally {
        window.removeEventListener('error', onHmrErr);
      }
      if (savedAutoHmr && window.HansIdeAutopilot && typeof window.HansIdeAutopilot._importHmrState === 'function') {
        try { window.HansIdeAutopilot._importHmrState(savedAutoHmr); } catch (e) { runtimeErrors.push('hmr_import:' + (e && e.message || e)); }
      }
      if (targets.includes('ide_core.js') && window.HansIdeCore && typeof window.HansIdeCore.ensureFilesLoaded === 'function') {
        const hasFreshMem = Boolean(window.HansIdeCore.state && Object.keys(window.HansIdeCore.state.files || {}).length > 0 && (Date.now() - Number(window.HansIdeCore.state.lastSyncAt || 0)) < 30000);
        if (!hasFreshMem || isRollback) await window.HansIdeCore.ensureFilesLoaded(true).catch(() => null);
      }
      let postSt = null;
      if (!failed.length && !runtimeErrors.length && window.HansIdeDiag && typeof window.HansIdeDiag.runHansSelfTest === 'function') {
        try { postSt = window.HansIdeDiag.runHansSelfTest(); } catch (e) { runtimeErrors.push('post_selftest:' + (e && e.message || e)); }
      }
      const _logFn = (window.HansIdeCore && typeof window.HansIdeCore.logPatch === 'function') ? window.HansIdeCore.logPatch : logPatch;
      const hmrBroken = failed.length > 0 || runtimeErrors.length > 0 || Boolean(postSt && !postSt.ok);
      if (hmrBroken) {
        const why = [failed.length ? ('mods=' + failed.join(',')) : '', runtimeErrors.length ? ('err=' + runtimeErrors[0]) : '', (postSt && !postSt.ok) ? ('selftest=' + postSt.summary) : ''].filter(Boolean).join(' | ');
        recordHealth('rollbacks', 'hmr_guard:' + why.slice(0, 80));
        _logFn('🛑 In-place HMR guard tripped (' + why + ')' + (isRollback ? '.' : ' — auto-rolling back to last verified module!'));
        if (!isRollback) {
          const uRes = await undo().catch(() => null);
          window.__hansHmrRunning = false;
          if (uRes && uRes.ok) {
            await hotReloadSidePanelModules(targets.map(m => 'hans_extension/' + m), { isRollback: true });
          }
          return;
        }
      } else {
        const _canaryTargets = targets.slice();
        const _canaryErrs = [];
        const _onCanaryErr = (ev) => {
          const m = (ev && (ev.message || (ev.error && ev.error.message))) ? String(ev.message || ev.error.message) : 'HMR canary error';
          _canaryErrs.push(m.slice(0, 140));
        };
        if (window.__hansHmrCanaryTimer) clearTimeout(window.__hansHmrCanaryTimer);
        if (window.__hansHmrCanaryErrHandler) window.removeEventListener('error', window.__hansHmrCanaryErrHandler);
        window.__hansHmrCanaryErrHandler = _onCanaryErr;
        window.addEventListener('error', _onCanaryErr);
        window.__hansHmrCanaryTimer = setTimeout(() => {
          window.removeEventListener('error', _onCanaryErr);
          window.__hansHmrCanaryErrHandler = null;
          window.__hansHmrCanaryTimer = null;
          if (_canaryErrs.length) {
            recordHealth('lastError', 'hmr_canary:' + _canaryErrs[0].slice(0, 72));
            _logFn('⚠️ Post-HMR 5s canary caught late error (' + _canaryTargets.join(', ') + '): ' + _canaryErrs[0]);
          } else {
            const lkg = { ts: Date.now(), targets: _canaryTargets, hashes: {} };
            for (const mod of _canaryTargets) {
              const key = 'hans_extension/' + mod;
              if (state.hashes && state.hashes[key]) lkg.hashes[key] = state.hashes[key];
            }
            window.__hansLastKnownGoodHmr = lkg;
            try {
              sessionStorage.setItem('rs_hans_lkg_hmr_v1', JSON.stringify(lkg));
            } catch (e) {
              _logFn('⚠️ Failed to persist last_known_good HMR snapshot: ' + String(e && e.message || e).slice(0, 80));
            }
          }
        }, 5000);
        _logFn('⚡ In-place HMR reloaded & verified (' + targets.join(', ') + ') — dirHandle, autopilot & AGY preserved (5s canary armed).');
      }
    } finally {
      window.__hansHmrRunning = false;
    }
  }

  async function writeFilesToDisk(writeMap) {
    const writeEntries = Object.entries(writeMap || {});
    if (!writeEntries.length) return { ok: true };
    const wroteDaemon = writeEntries.some(([rel]) => { const _r = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase(); return _r === 'hans_runtime/hans_agy_daemon.py' || _r === 'hans_agy_daemon.py'; });
    const maybeReloadDaemon = async () => {
      if (!wroteDaemon) return;
      try {
        if (dirHandle) {
          try {
            const ipcDir = await dirHandle.getDirectoryHandle('.hans_ipc', { create: true });
            const rFh = await ipcDir.getFileHandle('restart_requested.json', { create: true });
            const rw = await rFh.createWritable();
            await rw.write(JSON.stringify({ requestedAt: Date.now(), reason: 'daemon_script_updated' }));
            await rw.close();
          } catch (_ie) { void _ie; }
        }
        if (state.agyOnline) {
          httpOfflineUntil = 0;
          await daemonCall('/reload', 'POST', { force_cancel: true }, 2500);
        }
        await new Promise(r => setTimeout(r, 900));
        for (let pi = 0; pi < 4; pi++) {
          httpOfflineUntil = 0;
          const pr = await daemonCall('/ping', 'GET', null, 1500);
          if (pr && pr.ok) break;
          await new Promise(r => setTimeout(r, 700));
        }
        if (!state.agyOnline && await queueWatchdogRecycleIfStale('daemon_write_reload')) {
          await new Promise(r => setTimeout(r, 2600));
          httpOfflineUntil = 0;
          await daemonCall('/ping', 'GET', null, 1800);
        }
      } catch (_re) { void _re; }
    };
    for (const [rel, content] of writeEntries) {
      const parts = String(rel || '').replace(/\\/g, '/').split('/').filter(Boolean);
      if (!parts.length || parts.some(p => p === '.' || p === '..')) return { ok: false, error: 'Invalid write path: ' + rel };
      if (typeof content !== 'string') return { ok: false, error: 'Invalid non-string content for: ' + rel };
    }
    if (!dirHandle) {
      const saved = cachedHandle || await loadHandleFromIdb();
      if (saved) {
        cachedHandle = saved;
        try {
          if ((await saved.queryPermission({ mode: 'readwrite' })) === 'granted') {
            dirHandle = saved;
            syncLiveCoreState();
          } else if (typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.isActive) {
            await tryGestureReconnect();
          }
        } catch (e) {}
      }
    }
    let folderErr = '';
    if (dirHandle) {
      try {
        for (const [rel, content] of writeEntries) {
          const parts = String(rel || '').replace(/\\/g, '/').split('/').filter(Boolean);
          let cur = dirHandle;
          for (let i = 0; i < parts.length - 1; i++) cur = await cur.getDirectoryHandle(parts[i], { create: true });
          const fh = await cur.getFileHandle(parts[parts.length - 1], { create: true });
          const wr = await fh.createWritable();
          try {
            await wr.write(content);
            await wr.close();
          } catch (we) {
            await wr.abort().catch(() => {});
            throw we;
          }
        }
        await maybeReloadDaemon();
        return { ok: true };
      } catch (e) {
        const _feMsg = String((e && e.message) || e || '');
        folderErr = 'Folder write failed: ' + _feMsg;
        if ((e && e.name === 'NotAllowedError') || /not allowed by the user agent/i.test(_feMsg)) {
          dirHandle = null;
          syncLiveCoreState();
        }
      }
    }
    const totalBytes = writeEntries.reduce((sum, [, c]) => sum + c.length, 0);
    const batches = (writeEntries.length > 1 && totalBytes > 450000)
      ? writeEntries.map(([rel, content]) => ({ [rel]: content }))
      : [writeMap];
    const hasNativeWrite = typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendNativeMessage === 'function';
    const isHardWriteReject = (msg) => /invalid path|invalid binary|invalid delete|invalid base64|invalid json|python syntax error|payload too large|empty files|refusing|unsafe/i.test(String(msg || ''));
    const tryNativeBatchWrite = async (batch) => {
      if (!hasNativeWrite) return null;
      try {
        return await new Promise((resolve) => {
          let done = false;
          const finish = (v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
          const t = setTimeout(() => finish({ ok: false, error: 'native_write_timeout' }), 12000);
          chrome.runtime.sendNativeMessage('com.runestone.hans_host', { action: 'write_files', files: batch }, (resp) => {
            if (chrome.runtime.lastError) finish({ ok: false, error: chrome.runtime.lastError.message });
            else finish(resp || { ok: false, error: 'native_empty_response' });
          });
        });
      } catch (ne) {
        return { ok: false, error: String((ne && ne.message) || ne) };
      }
    };
    if (!state.agyOnline) {
      httpOfflineUntil = 0;
      await daemonCall('/ping', 'GET', null, 2500);
      if (!state.agyOnline && !hasNativeWrite) {
        await restartAgyDaemon({ reason: 'write_wake_agy' }).catch(() => null);
        httpOfflineUntil = 0;
        await daemonCall('/ping', 'GET', null, 2500);
      }
      if (!state.agyOnline && !hasNativeWrite) {
        return { ok: false, error: folderErr || 'Daemon offline (watchdog auto-healing).' };
      }
    }
    const retryDelays = [900, 2000];
    for (const batch of batches) {
      httpOfflineUntil = 0;
      let wRes = await daemonCall('/write', 'POST', { files: batch }, 20000);
      let daemonErr = String((wRes && wRes.error) || '');
      let nativeHostMissing = false;
      if ((!wRes || !wRes.ok) && !isHardWriteReject(daemonErr) && hasNativeWrite) {
        const nRes = await tryNativeBatchWrite(batch);
        if (nRes && nRes.ok) {
          wRes = nRes;
        } else {
          const nErr = String((nRes && nRes.error) || '');
          nativeHostMissing = /specified native messaging host not found/i.test(nErr);
          if (!nativeHostMissing && !daemonErr) daemonErr = nErr;
        }
      }
      for (let ri = 0; (!wRes || !wRes.ok) && !isHardWriteReject(wRes && wRes.error) && ri < retryDelays.length; ri++) {
        const wErr = String((wRes && wRes.error) || '');
        if (ri === 0 && (!dirHandle || folderErr) && !(wRes && wRes.agyAlive) && !state.agyOnline && /ipc_readonly_handle|daemon|offline|unreachable|timeout/i.test(wErr || 'offline')) {
          await restartAgyDaemon({ reason: 'write_http_fallback' }).catch(() => null);
        }
        httpOfflineUntil = 0;
        await new Promise(r => setTimeout(r, retryDelays[ri]));
        await daemonCall('/ping', 'GET', null, 2500);
        httpOfflineUntil = 0;
        wRes = await daemonCall('/write', 'POST', { files: batch }, 20000);
        if ((!wRes || !wRes.ok) && !isHardWriteReject(wRes && wRes.error) && hasNativeWrite && !nativeHostMissing) {
          const nRes2 = await tryNativeBatchWrite(batch);
          if (nRes2 && nRes2.ok) wRes = nRes2;
        }
      }
      if (!wRes || !wRes.ok) {
        return { ok: false, error: folderErr || String((wRes && wRes.error) || '') || daemonErr || 'Disk write transport unavailable (AGY offline; watchdog auto-healing).' };
      }
    }
    await maybeReloadDaemon();
    return { ok: true };
  }

  async function syncFilesFromDaemon() {
    const res = await daemonCall('/files', 'GET', null, 12000);
    if (!res || !res.ok || !res.files || typeof res.files !== 'object') return { ok: false, error: (res && res.error) || 'Could not load files from daemon.' };
    const cleanFiles = {};
    for (const [k, v] of Object.entries(res.files)) {
      if (k && typeof v === 'string') cleanFiles[k] = v;
    }
    const count = Object.keys(cleanFiles).length;
    if (count === 0) return { ok: false, error: 'Daemon returned empty workspace file list.' };
    state.workspaceName = res.workspaceName || 'RuneStone';
    state.files = cleanFiles;
    state.hashes = {};
    for (const [k, v] of Object.entries(state.files)) state.hashes[k] = fnv1aHash(v);
    state.lastSyncAt = Date.now();
    try { await saveSnapshotToIdb(); } catch (e) {}
    return { ok: true, count };
  }

  async function ensureFilesLoaded(force) {
    if (!force && dirHandle && Object.keys(state.files).length > 0) {
      if (!state.agyOnline || !lastIpcOkAt || (Date.now() - lastIpcOkAt) >= 8000) {
        await ipcDaemonCall('GET', '/ping', null, 800);
      }
      return { ok: true, count: Object.keys(state.files).length };
    }
    if (force && dirHandle) {
      try {
        if ((await dirHandle.queryPermission({ mode: 'readwrite' })) === 'granted') {
          const hyd = await hydrateFromHandle(dirHandle, false);
          if (hyd && hyd.ok) return hyd;
        }
      } catch (e) {}
    }
    if (!force) {
      const auto = await tryAutoRestoreSavedFolder();
      if (auto && auto.ok) return auto;
    } else if (state.agyOnline) {
      const dSync = await syncFilesFromDaemon();
      if (dSync && dSync.ok) return dSync;
    }
    const auto = await tryAutoRestoreSavedFolder();
    if (auto && auto.ok && !auto.cached) return auto;
    if (force || Object.keys(state.files).length === 0 || (Date.now() - state.lastSyncAt) > 15000) {
      return await syncFilesFromDaemon();
    }
    return { ok: true, count: Object.keys(state.files).length };
  }

  function ensureSandbox() {
    if (sandboxFrame) return sandboxFrame;
    sandboxFrame = document.createElement('iframe');
    sandboxFrame.src = chrome.runtime.getURL('ide_sandbox.html');
    sandboxFrame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden;pointer-events:none;';
    sandboxFrame.onload = () => { sandboxReady = true; };
    document.body.appendChild(sandboxFrame);
    window.addEventListener('message', (ev) => {
      const d = ev.data;
      if (!d || d.type !== 'HANS_SANDBOX_SYNTAX_RES' || !d.reqId) return;
      const fn = sandboxPending.get(d.reqId);
      if (fn) { sandboxPending.delete(d.reqId); fn({ ok: Boolean(d.ok), error: d.error || '' }); }
    });
    return sandboxFrame;
  }

  async function validateSyntax(src, filename, mode) {
    if (/\.json$/i.test(filename || '')) {
      try { JSON.parse(String(src || '')); return { ok: true, error: '' }; }
      catch (e) { return { ok: false, error: 'SYNTAX ERROR in ' + filename + ': ' + (e && e.message || e) }; }
    }
    if (mode !== 'combined' && !/\.(js|mjs|html)$/i.test(filename || '')) return { ok: true, error: '' };
    const runFastFallback = () => {
      const fsc = window.HansIdeDiag && typeof window.HansIdeDiag.fastSyntaxCheck === 'function' ? window.HansIdeDiag.fastSyntaxCheck : null;
      if (!fsc) return { ok: true, error: '' };
      const fc = fsc(src, mode === 'combined' ? 'combined.js' : filename);
      return fc && !fc.ok ? { ok: false, error: 'SYNTAX ERROR in ' + filename + ': ' + fc.error } : { ok: true, error: '' };
    };
    if (sandboxFailed && sandboxFrame && !sandboxReady) {
      try { sandboxFrame.remove(); } catch (e) {}
      sandboxFrame = null;
      sandboxFailed = false;
    }
    if (sandboxReady && sandboxFailed) sandboxFailed = false;
    const fr = ensureSandbox();
    if (!sandboxReady) {
      await new Promise(r => {
        let to = null;
        const iv = setInterval(() => { if (sandboxReady) { clearInterval(iv); if (to) clearTimeout(to); r(); } }, 25);
        to = setTimeout(() => { clearInterval(iv); r(); }, 1600);
      });
    }
    if (!fr || !fr.contentWindow || !sandboxReady) { sandboxFailed = true; return runFastFallback(); }
    const reqId = 'syn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const timeoutMs = mode === 'combined' ? 5000 : 2200;
    return await new Promise(resolve => {
      const to = setTimeout(() => { sandboxPending.delete(reqId); resolve(runFastFallback()); }, timeoutMs);
      sandboxPending.set(reqId, (res) => { clearTimeout(to); resolve(res); });
      try {
        fr.contentWindow.postMessage({ type: 'HANS_SANDBOX_SYNTAX_CHECK', reqId, src, filename, mode: mode || 'single' }, '*');
      } catch (_) {
        clearTimeout(to);
        sandboxPending.delete(reqId);
        resolve(runFastFallback());
      }
    });
  }

  function findMatchingCloseBrace(src, openIdx) {
    let depth = 0, inS = false, inD = false, inT = false, inLine = false, inBlk = false;
    const tplStack = [];
    for (let i = openIdx; i < src.length; i++) {
      const c = src[i], n = src[i + 1];
      if (inLine) { if (c === '\n') inLine = false; continue; }
      if (inBlk) { if (c === '*' && n === '/') { inBlk = false; i++; } continue; }
      if (inS) { if (c === '\\') { i++; continue; } if (c === "'") inS = false; continue; }
      if (inD) { if (c === '\\') { i++; continue; } if (c === '"') inD = false; continue; }
      if (inT) {
        if (c === '\\') { i++; continue; }
        if (c === '$' && n === '{') { tplStack.push(depth); depth++; inT = false; i++; continue; }
        if (c === '`') inT = false;
        continue;
      }
      if (c === '/' && n === '/') { inLine = true; i++; continue; }
      if (c === '/' && n === '*') { inBlk = true; i++; continue; }
      if (c === '/') {
        let j = i - 1;
        while (j >= 0 && (src[j] === ' ' || src[j] === '\t' || src[j] === '\r' || src[j] === '\n')) j--;
        const p = j >= 0 ? src[j] : '';
        let isReStart = j < 0 || '([,{;:=!?&|^~*%'.includes(p) || (p === '>' && src[j - 1] === '=') || ((p === '+' || p === '-') && src[j - 1] !== p);
        if (!isReStart && /[a-zA-Z0-9_$]/.test(p)) {
          let w = j;
          while (w >= 0 && /[a-zA-Z0-9_$]/.test(src[w])) w--;
          isReStart = /^(?:return|case|throw|in|of|typeof|void|delete|new|else|do|yield|await)$/.test(src.slice(w + 1, j + 1));
        }
        if (isReStart) {
          let k = i + 1, inCls = false;
          while (k < src.length && src[k] !== '\n' && src[k] !== '\r') {
            if (src[k] === '\\') { k += 2; continue; }
            if (src[k] === '[') inCls = true;
            else if (src[k] === ']' && inCls) inCls = false;
            else if (src[k] === '/' && !inCls) { i = k; break; }
            k++;
          }
          if (i === k) continue;
        }
      }
      if (c === "'") { inS = true; continue; }
      if (c === '"') { inD = true; continue; }
      if (c === '`') { inT = true; continue; }
      if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (tplStack.length > 0 && depth === tplStack[tplStack.length - 1]) { tplStack.pop(); inT = true; continue; }
        if (depth === 0) return i + 1;
      }
    }
    return -1;
  }

  function extractFunctionsFromSnippet(snippet) {
    const out = [], src = String(snippet || '');
    const re = /^[ \t]*(?:\/\/[ \t]*@file:[ \t]*([^\s]+)[ \t]*\r?\n)?[ \t]*(?:export[ \t]+)?(?:(?:async[ \t]+)?function\*?|class)[ \t]+([a-zA-Z_$][a-zA-Z0-9_$]*)(?=[ \t]*[({\s])/gm;
    let curHint = '', m;
    const hintRe = /^[ \t]*\/\/[ \t]*@file:[ \t]*([^\s]+)/gm;
    const hints = [];
    while ((m = hintRe.exec(src)) !== null) hints.push({ idx: m.index, file: m[1].trim().replace(/^[./\\]+/, '').replace(/\\/g, '/') });
    const skipParamList = (text, startIdx) => {
      const openP = text.indexOf('(', startIdx);
      if (openP === -1) return startIdx;
      let depth = 0, q = '', esc = false, inLine = false, inBlock = false;
      for (let i = openP; i < text.length; i++) {
        const ch = text[i], nx = text[i + 1];
        if (inLine) { if (ch === '\n') inLine = false; continue; }
        if (inBlock) { if (ch === '*' && nx === '/') { inBlock = false; i++; } continue; }
        if (q) { if (esc) { esc = false; } else if (ch === '\\') { esc = true; } else if (ch === q) { q = ''; } continue; }
        if (ch === '/' && nx === '/') { inLine = true; i++; continue; }
        if (ch === '/' && nx === '*') { inBlock = true; i++; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
        if (ch === '(') depth++;
        else if (ch === ')') { depth--; if (depth === 0) return i + 1; }
      }
      return -1;
    };
    while ((m = re.exec(src)) !== null) {
      const declHead = m[0].replace(/^[ \t]*\/\/[^\n]*\r?\n/, '');
      const isClass = /\bclass\s+$/.test(declHead.slice(0, declHead.lastIndexOf(m[2])));
      const bodySearchFrom = isClass ? (m.index + m[0].length) : skipParamList(src, m.index + m[0].length);
      if (bodySearchFrom === -1) continue;
      const openPos = src.indexOf('{', bodySearchFrom);
      if (openPos === -1) continue;
      const between = src.slice(bodySearchFrom, openPos);
      if (isClass ? (between.length > 160 || /[;{}]/.test(between)) : /\S/.test(between)) continue;
      const endPos = findMatchingCloseBrace(src, openPos);
      if (endPos === -1) continue;
      for (const h of hints) { if (h.idx <= m.index) curHint = h.file; }
      const declStart = src.indexOf(declHead, m.index);
      out.push({ name: m[2], fileHint: m[1] ? m[1].trim().replace(/^[./\\]+/, '').replace(/\\/g, '/') : curHint, fullText: src.slice(declStart, endPos).trim() });
      re.lastIndex = endPos;
    }
    return out;
  }

  function replaceFunctionInFileSource(fileSrc, fnName, newBlock) {
    const esc = fnName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('^[ \\t]{0,4}(?:export[ \\t]+)?(?:(?:async[ \\t]+)?function\\*?|class)[ \\t]+' + esc + '(?=[ \\t]*[({\\s])', 'gm');
    let m;
    while ((m = re.exec(fileSrc)) !== null) {
      const isClass = /\bclass\s+$/.test(m[0].slice(0, m[0].lastIndexOf(fnName)));
      let bodySearchFrom = m.index + m[0].length;
      if (!isClass) {
        const openP = fileSrc.indexOf('(', bodySearchFrom);
        if (openP === -1 || /\S/.test(fileSrc.slice(bodySearchFrom, openP))) continue;
        let depth = 0, q = '', escCh = false, inLine = false, inBlock = false, closed = -1;
        for (let i = openP; i < fileSrc.length; i++) {
          const ch = fileSrc[i], nx = fileSrc[i + 1];
          if (inLine) { if (ch === '\n') inLine = false; continue; }
          if (inBlock) { if (ch === '*' && nx === '/') { inBlock = false; i++; } continue; }
          if (q) { if (escCh) { escCh = false; } else if (ch === '\\') { escCh = true; } else if (ch === q) { q = ''; } continue; }
          if (ch === '/' && nx === '/') { inLine = true; i++; continue; }
          if (ch === '/' && nx === '*') { inBlock = true; i++; continue; }
          if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
          if (ch === '(') depth++;
          else if (ch === ')') { depth--; if (depth === 0) { closed = i + 1; break; } }
        }
        if (closed === -1) continue;
        bodySearchFrom = closed;
      }
      const openPos = fileSrc.indexOf('{', bodySearchFrom);
      if (openPos === -1) continue;
      const between = fileSrc.slice(bodySearchFrom, openPos);
      if (isClass ? (between.length > 160 || /[;{}]/.test(between)) : /\S/.test(between)) continue;
      const endPos = findMatchingCloseBrace(fileSrc, openPos);
      if (endPos === -1) continue;
      return { replaced: true, updatedSrc: fileSrc.slice(0, m.index) + newBlock + fileSrc.slice(endPos) };
    }
    return { replaced: false, updatedSrc: fileSrc };
  }

  function verifyDeletionAndLockGuards(oldSrc, newSrc, fname, allowedRemoveSet, allowAnyRemove, unlockIds) {
    if (!oldSrc || typeof oldSrc !== 'string') return { ok: true };
    const oldNorm = oldSrc.replace(/\r\n/g, '\n'), newNorm = String(newSrc || '').replace(/\r\n/g, '\n');
    const lockRe = /\/\/[ \t]*@hans-lock-start:[ \t]*([a-zA-Z0-9_.-]+)[\s\S]*?\/\/[ \t]*@hans-lock-end:[ \t]*\1/g;
    let lm;
    while ((lm = lockRe.exec(oldNorm)) !== null) {
      const lockId = lm[1];
      if (!unlockIds.has(lockId) && !newNorm.includes(lm[0])) {
        return { ok: false, error: 'LOCKED BLOCK PROTECTED in ' + fname + ': "' + lockId + '" (add // @unlock-hans-lock: ' + lockId + ').' };
      }
    }
    if (!allowAnyRemove && /\.(js|mjs|html|py)$/i.test(fname)) {
      const topRe = /\.py$/i.test(fname)
        ? /^(?:async[ \t]+)?(?:def|class)[ \t]+([a-zA-Z_][a-zA-Z0-9_]*)(?=[ \t]*[(:])/gm
        : /^[ \t]{0,4}(?:export[ \t]+)?(?:(?:async[ \t]+)?function\*?|class)[ \t]+([a-zA-Z_$][a-zA-Z0-9_$]*)(?=[ \t]*[({\s])/gm;
      const oldFns = new Set(), newFns = new Set();
      let fm;
      while ((fm = topRe.exec(oldNorm)) !== null) oldFns.add(fm[1]);
      topRe.lastIndex = 0;
      while ((fm = topRe.exec(newNorm)) !== null) newFns.add(fm[1]);
      const lost = [...oldFns].filter(n => !newFns.has(n) && !allowedRemoveSet.has(n));
      if (lost.length > 0) return { ok: false, error: 'BLOCKED FUNCTION REMOVAL in ' + fname + ': ' + lost.slice(0, 6).join(', ') + ' (requires // @allow-remove).' };
    }
    return { ok: true };
  }

function applyStepToVirtualWorkspace(rawPatch, baseFiles, stepOpts) {
    const opts = stepOpts || {}, srcMap = baseFiles || state.files;
    const raw = String(rawPatch || '').replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff]/g, '');
    if (!raw.trim()) return { ok: false, error: 'Empty patch step.' };
    const allowShrink = Boolean(opts.allowShrink) || /\/\/[ \t]*@allow-shrink\b/i.test(raw);
    const allowedRemoveSet = new Set(), unlockIds = new Set();
    let allowAnyRemove = Boolean(opts.allowRemove);
    const allowRemRe = /^[ \t]*\/\/[ \t]*@allow-remove(?::[ \t]*([^\n]*))?[ \t]*$/gim;
    let m;
    while ((m = allowRemRe.exec(raw)) !== null) {
      const toks = (m[1] || '').split(/[,\s;]+/).map(s => s.trim()).filter(Boolean);
      if (toks.length) toks.forEach(t => allowedRemoveSet.add(t.split('@')[0])); else allowAnyRemove = true;
    }
    const unlockRe = /^[ \t]*\/\/[ \t]*@unlock-hans-lock:[ \t]*([^\n]+)[ \t]*$/gim;
    while ((m = unlockRe.exec(raw)) !== null) m[1].split(/[,\s;]+/).map(s => s.trim()).filter(Boolean).forEach(id => unlockIds.add(id));
    const fenceOpen = new RegExp('^\\s*`' + '`' + '`[a-zA-Z0-9_-]*\\s*\\n'), fenceClose = new RegExp('\\n\\s*`' + '`' + '`\\s*$');
    const norm = raw.replace(/\r\n/g, '\n').replace(fenceOpen, '').replace(fenceClose, '');
    const rawFileBlocks = [], rawHeaders = [], rawRe = /^[ \t]*\/\/[ \t]*@raw-file:[ \t]*([^\n]+)[ \t]*$/gm;
    while ((m = rawRe.exec(norm)) !== null) {
      rawHeaders.push({ relPath: m[1].trim().replace(/^[./\\]+/, '').replace(/\\/g, '/'), headerStart: m.index, bodyStart: m.index + m[0].length + (norm[m.index + m[0].length] === '\n' ? 1 : 0) });
    }
    let rem = norm;
    if (rawHeaders.length) {
      const pre = norm.slice(0, rawHeaders[0].headerStart).trim(), resParts = pre ? [pre] : [];
      for (let i = 0; i < rawHeaders.length; i++) {
        const cur = rawHeaders[i], nxt = (i + 1 < rawHeaders.length) ? rawHeaders[i + 1].headerStart : norm.length;
        let body = norm.slice(cur.bodyStart, nxt);
        const endM = /^[ \t]*\/\/[ \t]*@end-raw-file[ \t]*$/m.exec(body);
        if (endM) { const after = body.slice(endM.index + endM[0].length).trim(); if (after) resParts.push(after); body = body.slice(0, endM.index); }
        body = body.replace(fenceOpen, '').replace(fenceClose, '').replace(/\s+$/, '') + '\n';
        if (!cur.relPath || cur.relPath.includes('..')) return { ok: false, error: 'Invalid @raw-file path: ' + cur.relPath };
        rawFileBlocks.push({ relPath: cur.relPath, content: body });
      }
      rem = resParts.join('\n\n');
    }
    const patchBlocks = [];
    const pbRe = /^[ \t]*\/\/[ \t]*@patch-block:[ \t]*([^\r\n]+)\r?\n(?:[ \t]*\r?\n)*[ \t]*\/\/[ \t]*<<<OLD[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*\/\/[ \t]*===[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?[ \t]*\/\/[ \t]*>>>NEW[ \t]*$/gm;
    rem = rem.replace(pbRe, (_a, pPath, oldT, newT) => {
      patchBlocks.push({ relPath: String(pPath || '').trim().replace(/^[./\\]+/, '').replace(/\\/g, '/'), oldText: oldT, newText: newT == null ? '' : newT });
      return '';
    });
    if (/^[ \t]*\/\/[ \t]*@patch-block:/m.test(rem)) {
      return { ok: false, error: 'MALFORMED @patch-block DIRECTIVE (must use exact // <<<OLD, // ===, // >>>NEW delimiters with one hunk per header).' };
    }
    const removeSpecs = [], keptLines = [];
    let activeHint = '';
    for (const ln of rem.split('\n')) {
      const fm = /^[ \t]*\/\/[ \t]*@file:[ \t]*([^\s]+)/i.exec(ln);
      if (fm) { activeHint = fm[1].trim().replace(/^[./\\]+/, '').replace(/\\/g, '/'); keptLines.push(ln); continue; }
      const rm = /^[ \t]*\/\/[ \t]*@remove:[ \t]*([^\n]+)/i.exec(ln);
      if (rm) {
        rm[1].split(/[,\s;]+/).map(s => s.trim()).filter(Boolean).forEach(tok => {
          const [fnNm, fPart] = tok.split('@');
          if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(fnNm || '')) removeSpecs.push({ name: fnNm.trim(), fileHint: fPart ? fPart.trim().replace(/^[./\\]+/, '').replace(/\\/g, '/') : activeHint });
        });
        continue;
      }
      keptLines.push(ln);
    }
    const delLineSpecs = [];
    const keptClean = [];
    for (const ln of keptLines) {
      const dl = /^[ \t]*\/\/[ \t]*@delete-lines:[ \t]*([^\s:]+):L?(\d+)-L?(\d+)[ \t]*$/i.exec(ln);
      if (dl) {
        const dp = dl[1].trim().replace(/^[./\\]+/, '').replace(/\\/g, '/');
        const sLn = parseInt(dl[2], 10), eLn = parseInt(dl[3], 10);
        if (dp && !dp.includes('..') && sLn >= 1 && eLn >= sLn) delLineSpecs.push({ relPath: dp, start: sLn, end: eLn });
        continue;
      }
      keptClean.push(ln);
    }
    const fns = keptClean.join('\n').trim() ? extractFunctionsFromSnippet(keptClean.join('\n')) : [];
    if (!rawFileBlocks.length && !patchBlocks.length && !fns.length && !removeSpecs.length && !delLineSpecs.length) {
      return { ok: false, error: 'No valid patch directives or function blocks found.' };
    }
    const knownFiles = Object.keys(srcMap);
    const patchableFiles = knownFiles.filter(f => /\.(js|mjs|html)$/i.test(f) && !/^hans_extension\//i.test(f));
    const staged = Object.assign({}, srcMap), changed = new Set(), diffAudit = [], gameFns = [];
    if (delLineSpecs.length) {
      delLineSpecs.sort((a, b) => b.start - a.start);
      for (const ds of delLineSpecs) {
        if (typeof staged[ds.relPath] !== 'string') return { ok: false, error: 'Target file not found for @delete-lines: ' + ds.relPath };
        const arr = staged[ds.relPath].replace(/\r\n/g, '\n').split('\n');
        if (ds.end > arr.length) return { ok: false, error: '@delete-lines out of range: ' + ds.relPath };
        arr.splice(ds.start - 1, ds.end - ds.start + 1);
        staged[ds.relPath] = arr.join('\n');
        changed.add(ds.relPath);
        diffAudit.push('DELETE_LINES:' + ds.relPath + ':L' + ds.start + '-L' + ds.end);
      }
    }
    for (const rf of rawFileBlocks) {
      const prevLen = (staged[rf.relPath] || '').length;
      staged[rf.relPath] = rf.content; changed.add(rf.relPath);
      diffAudit.push('RAW_FILE:' + rf.relPath + '(delta=' + (rf.content.length - prevLen) + ')');
    }
    for (const pb of patchBlocks) {
      if (!pb.relPath || pb.relPath.includes('..')) return { ok: false, error: 'Invalid @patch-block path: ' + pb.relPath };
      if (staged[pb.relPath] === undefined) return { ok: false, error: 'UNKNOWN @patch-block TARGET: "' + pb.relPath + '"' };
      const cur = staged[pb.relPath], hasCrlf = cur.includes('\r\n');
      const curNorm = hasCrlf ? cur.replace(/\r\n/g, '\n') : cur;
      const oldNorm = pb.oldText.replace(/\r\n/g, '\n'), newNorm = pb.newText.replace(/\r\n/g, '\n');
      const hunkHint = oldNorm.split('\n')[0].trim().slice(0, 72);
      let startIdx = curNorm.indexOf(oldNorm), endIdx = startIdx !== -1 ? startIdx + oldNorm.length : -1;
      if (startIdx !== -1) {
        if (curNorm.indexOf(oldNorm, startIdx + 1) !== -1) return { ok: false, error: 'PATCH-BLOCK OLD SNIPPET AMBIGUOUS IN ' + pb.relPath + ' (near: "' + hunkHint + '")' };
      } else {
        const oldLines = oldNorm.split('\n').map(l => l.trim());
        const curLines = curNorm.split('\n');
        const lineStarts = [];
        let pos = 0;
        for (let i = 0; i < curLines.length; i++) { lineStarts.push(pos); pos += curLines[i].length + 1; }
        const lineEq = (diskLn, patLn) => {
          const d = diskLn.trim();
          if (d === patLn) return true;
          if (!patLn.includes('[REDACTED') && !patLn.includes('[BLOCKED_WEBHOOK]')) return false;
          const esc = patLn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\[(?:REDACTED_[A-Z0-9_]+|REDACTED|BLOCKED_WEBHOOK)\\\]/g, '[^"\\n]+');
          return new RegExp('^' + esc + '$').test(d);
        };
        const hits = [];
        for (let k = 0; k <= curLines.length - oldLines.length; k++) {
          let ok = true;
          for (let j = 0; j < oldLines.length; j++) { if (!lineEq(curLines[k + j], oldLines[j])) { ok = false; break; } }
          if (ok) hits.push(k);
          if (hits.length > 1) break;
        }
        if (hits.length === 1) {
          const h0 = hits[0], hEnd = h0 + oldLines.length - 1;
          startIdx = lineStarts[h0];
          endIdx = lineStarts[hEnd] + curLines[hEnd].length;
        } else if (hits.length > 1) {
          return { ok: false, error: 'PATCH-BLOCK OLD SNIPPET AMBIGUOUS IN ' + pb.relPath + ' (near: "' + hunkHint + '")' };
        } else {
          if (newNorm.trim() && curNorm.includes(newNorm)) {
            diffAudit.push('SKIPPED_ALREADY_APPLIED:' + pb.relPath);
            continue;
          }
          const probeLn = oldLines.find(l => l.length >= 12) || '';
          const matchIdx = probeLn ? curLines.findIndex(l => l.trim().includes(probeLn)) : -1;
          const locHint = matchIdx !== -1 ? (' — closest line L' + (matchIdx + 1)) : '';
          return { ok: false, error: 'PATCH-BLOCK OLD SNIPPET NOT FOUND IN ' + pb.relPath + ' (near: "' + hunkHint + '"' + locHint + ')' };
        }
      }
      if (newNorm === '' && curNorm[endIdx] === '\n' && (startIdx === 0 || curNorm[startIdx - 1] === '\n')) endIdx++;
      const updatedNorm = curNorm.slice(0, startIdx) + newNorm + curNorm.slice(endIdx);
      staged[pb.relPath] = hasCrlf ? updatedNorm.replace(/\n/g, '\r\n') : updatedNorm;
      changed.add(pb.relPath);
      diffAudit.push('PATCH_BLOCK:' + pb.relPath + '(delta=' + (newNorm.length - (endIdx - startIdx)) + ')');
    }
    const skipRemoveParams = (text, startIdx) => {
      const openP = text.indexOf('(', startIdx);
      if (openP === -1) return -1;
      let depth = 0, q = '', esc = false, inLine = false, inBlock = false;
      for (let i = openP; i < text.length; i++) {
        const ch = text[i], nx = text[i + 1];
        if (inLine) { if (ch === '\n') inLine = false; continue; }
        if (inBlock) { if (ch === '*' && nx === '/') { inBlock = false; i++; } continue; }
        if (q) { if (esc) { esc = false; } else if (ch === '\\') { esc = true; } else if (ch === q) { q = ''; } continue; }
        if (ch === '/' && nx === '/') { inLine = true; i++; continue; }
        if (ch === '/' && nx === '*') { inBlock = true; i++; continue; }
        if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
        if (ch === '(') depth++;
        else if (ch === ')') { depth--; if (depth === 0) return i + 1; }
      }
      return -1;
    };
    for (const rSpec of removeSpecs) {
      if (!allowAnyRemove && !allowedRemoveSet.has(rSpec.name)) return { ok: false, error: 'BLOCKED UNAUTHORIZED @remove: ' + rSpec.name };
      const order = (rSpec.fileHint && staged[rSpec.fileHint] !== undefined) ? [rSpec.fileHint] : patchableFiles;
      const esc = rSpec.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rRe = new RegExp('^([ \\t]{0,4})(?:export[ \\t]+)?(?:(?:async[ \\t]+)?function\\*?|class)[ \\t]+' + esc + '(?=[ \\t]*[({\\s])', 'gm');
      for (const fn of order) {
        const srcTxt = staged[fn] || '';
        rRe.lastIndex = 0;
        const hit = rRe.exec(srcTxt);
        if (!hit) continue;
        const isCls = /\bclass[ \t]+$/.test(hit[0].slice(0, hit[0].lastIndexOf(rSpec.name)));
        const searchFrom = isCls ? (hit.index + hit[0].length) : skipRemoveParams(srcTxt, hit.index + hit[0].length);
        if (searchFrom === -1) continue;
        const op = srcTxt.indexOf('{', searchFrom), ep = op !== -1 ? findMatchingCloseBrace(srcTxt, op) : -1;
        if (ep === -1) continue;
        staged[fn] = srcTxt.slice(0, hit.index) + srcTxt.slice(ep);
        changed.add(fn); diffAudit.push('REMOVED:' + rSpec.name + '@' + fn); break;
      }
    }
    for (const fn of fns) {
      if (fn.fileHint && staged[fn.fileHint] === undefined) return { ok: false, error: 'UNKNOWN @file TARGET: "' + fn.fileHint + '"' };
      let hit = false;
      const order = (fn.fileHint && staged[fn.fileHint] !== undefined) ? [fn.fileHint] : patchableFiles;
      for (const fname of order) {
        if (!staged[fname] || (/ide\.html$/i.test(fname) && fn.fileHint !== fname)) continue;
        const bLen = staged[fname].length, rep = replaceFunctionInFileSource(staged[fname], fn.name, fn.fullText);
        if (rep.replaced) {
          staged[fname] = rep.updatedSrc; changed.add(fname); hit = true; gameFns.push(fn.name);
          diffAudit.push('REPLACED:' + fn.name + '@' + fname + '(delta=' + (rep.updatedSrc.length - bLen) + ')'); break;
        }
      }
      if (!hit) {
        const tf = fn.fileHint || (staged['engine_core.js'] ? 'engine_core.js' : patchableFiles[0]);
        if (!tf) return { ok: false, error: 'NO TARGET FILE FOR FUNCTION: ' + fn.name };
        staged[tf] = (staged[tf] || '').trimEnd() + '\n\n' + fn.fullText + '\n';
        changed.add(tf); gameFns.push(fn.name); diffAudit.push('ADDED:' + fn.name + '@' + tf);
      }
    }
    if (changed.size === 0 && diffAudit.some(d => d.startsWith('SKIPPED_ALREADY_APPLIED:'))) {
      return { ok: false, alreadyApplied: true, error: 'ALREADY_APPLIED (' + diffAudit.join(', ') + ' — do NOT resend; verify live receipt).' };
    }
    for (const fname of changed) {
      const oldS = srcMap[fname] || '', newS = staged[fname] || '';
      if (!allowShrink && oldS.length > 0 && (oldS.length - newS.length) > 2500) {
        return { ok: false, error: 'LARGE SHRINK BLOCKED in ' + fname + ' (' + (newS.length - oldS.length) + 'B; add // @allow-shrink if intended).' };
      }
      const guard = verifyDeletionAndLockGuards(oldS, newS, fname, allowedRemoveSet, allowAnyRemove, unlockIds);
      if (!guard.ok) return guard;
    }
    return { ok: true, stagedFiles: staged, changedPaths: [...changed], diffAudit, gameIframeFns: gameFns, allowShrink };
  }

  async function validateStagedSyntax(stagedFiles, changedPaths) {
    if (!Array.isArray(changedPaths) || !changedPaths.length) return { ok: true };
    const fsc = window.HansIdeDiag && typeof window.HansIdeDiag.fastSyntaxCheck === 'function' ? window.HansIdeDiag.fastSyntaxCheck : null;
    for (const fname of changedPaths) {
      const src = stagedFiles[fname] || '';
      if (/\.json$/i.test(fname)) {
        try { JSON.parse(src); } catch (e) { return { ok: false, error: 'JSON SYNTAX GUARD (' + fname + '): ' + (e && e.message ? e.message : String(e)) }; }
        continue;
      }
      if (/\.py$/i.test(fname)) {
        let pyCheckedByDaemon = false;
        if (state.agyOnline || dirHandle || cachedHandle) {
          const pyRes = await daemonCall('/validate_py', 'POST', { files: { [fname]: src } }, 3500);
          if (pyRes && pyRes.ok) { pyCheckedByDaemon = true; }
          else if (pyRes && !pyRes.ok && /PYTHON SYNTAX ERROR/i.test(String(pyRes.error || ''))) {
            return { ok: false, error: String(pyRes.error).replace(/^HTTP \d+:\s*/i, '') };
          }
        }
        if (!pyCheckedByDaemon) {
          if (/^[ \t]*\/\/[ \t]*(?:<<<OLD|>>>NEW)[ \t]*$/m.test(src)) {
            return { ok: false, error: 'PYTHON STRUCTURAL GUARD (' + fname + '): Stray patch marker found.' };
          }
          let depthP = 0, depthB = 0, depthC = 0, q = '', triple = '', esc = false, inCom = false;
          for (let pi = 0; pi < src.length; pi++) {
            const ch = src[pi], nx = src[pi + 1], n2 = src[pi + 2];
            if (inCom) { if (ch === '\n') inCom = false; continue; }
            if (triple) { if (ch === triple[0] && nx === triple[0] && n2 === triple[0]) { triple = ''; pi += 2; } continue; }
            if (q) { if (esc) { esc = false; } else if (ch === '\\') { esc = true; } else if (ch === q) { q = ''; } else if (ch === '\n') { q = ''; } continue; }
            if (ch === '#') { inCom = true; continue; }
            if ((ch === '"' || ch === "'") && nx === ch && n2 === ch) { triple = ch + ch + ch; pi += 2; continue; }
            if (ch === '"' || ch === "'") { q = ch; continue; }
            if (ch === '(') depthP++; else if (ch === ')') depthP--;
            else if (ch === '[') depthB++; else if (ch === ']') depthB--;
            else if (ch === '{') depthC++; else if (ch === '}') depthC--;
            if (depthP < 0 || depthB < 0 || depthC < 0) return { ok: false, error: 'PYTHON STRUCTURAL GUARD (' + fname + '): Unmatched closing delimiter.' };
          }
          if (triple || depthP !== 0 || depthB !== 0 || depthC !== 0) {
            return { ok: false, error: 'PYTHON STRUCTURAL GUARD (' + fname + '): Unclosed delimiter or triple-quoted string (p=' + depthP + ',b=' + depthB + ',c=' + depthC + ').' };
          }
          const pyLines = src.replace(/\r\n/g, '\n').split('\n');
          let needIndentAfter = 0, needIndentLine = 0, openDelims = 0, inTripleStr = '';
          for (let li = 0; li < pyLines.length; li++) {
            const rawLn = pyLines[li];
            let codeLn = '';
            for (let ci = 0; ci < rawLn.length; ci++) {
              const c0 = rawLn[ci], c1 = rawLn[ci + 1], c2 = rawLn[ci + 2];
              if (inTripleStr) {
                if (c0 === inTripleStr[0] && c1 === inTripleStr[0] && c2 === inTripleStr[0]) { inTripleStr = ''; ci += 2; }
                continue;
              }
              if (c0 === '#') break;
              if ((c0 === '"' || c0 === "'") && c1 === c0 && c2 === c0) { inTripleStr = c0 + c0 + c0; ci += 2; continue; }
              if (c0 === '"' || c0 === "'") {
                const qCh = c0; ci++;
                while (ci < rawLn.length) {
                  if (rawLn[ci] === '\\') { ci += 2; continue; }
                  if (rawLn[ci] === qCh) break;
                  ci++;
                }
                continue;
              }
              if (c0 === '(' || c0 === '[' || c0 === '{') openDelims++;
              else if (c0 === ')' || c0 === ']' || c0 === '}') openDelims = Math.max(0, openDelims - 1);
              codeLn += c0;
            }
            const trimmed = codeLn.trim();
            if (!trimmed || inTripleStr) continue;
            const curInd = (rawLn.match(/^[ \t]*/) || [''])[0].replace(/\t/g, '    ').length;
            if (needIndentLine > 0) {
              if (curInd <= needIndentAfter) {
                return { ok: false, error: 'PYTHON STRUCTURAL GUARD (' + fname + ':L' + (li + 1) + '): IndentationError expected indented block after L' + needIndentLine + '.' };
              }
              needIndentLine = 0;
            }
            if (openDelims === 0 && /^(?:(?:async\s+)?def|class|if|elif|else|for|while|try|except|finally|with)\b/.test(trimmed) && /:\s*$/.test(trimmed)) {
              needIndentAfter = curInd;
              needIndentLine = li + 1;
            }
          }
          if (needIndentLine > 0) {
            return { ok: false, error: 'PYTHON STRUCTURAL GUARD (' + fname + ':L' + needIndentLine + '): IndentationError expected indented block at EOF.' };
          }
        }
        continue;
      }
      const syn = await validateSyntax(src, fname, 'single');
      if (!syn.ok) return syn;
      if (fsc && /\.(js|mjs|html)$/i.test(fname)) {
        const fast = fsc(src, fname);
        if (!fast.ok) return { ok: false, error: 'SCANNER GUARD (' + fname + '): ' + fast.error };
      }
    }
    const coreGameFiles = ['data_catalogs.js', 'wiki_codex.js', 'engine_core.js', 'ui_renderer.js'];
    if (changedPaths.some(f => coreGameFiles.includes(f))) {
      const combined = coreGameFiles.map(f => stagedFiles[f] || '').join('\n;\n');
      const cSyn = await validateSyntax(combined, 'combined_game_js', 'combined');
      if (!cSyn.ok) return { ok: false, error: 'CROSS-FILE COLLISION: ' + cSyn.error };
    }
    const world25dFiles = Object.keys(stagedFiles).filter(f => /^world_25d\/[^/]+\.js$/i.test(f)).sort();
    if (world25dFiles.length > 1 && changedPaths.some(f => world25dFiles.includes(f))) {
      const combined25d = world25dFiles.map(f => stagedFiles[f] || '').join('\n;\n');
      const c25d = await validateSyntax(combined25d, 'combined_world_25d_js', 'combined');
      if (!c25d.ok) return { ok: false, error: 'CROSS-FILE COLLISION (world_25d): ' + c25d.error };
    }
    return { ok: true };
  }

  async function applySmartPatch(rawPatch, opts) {
    const o = opts || {};
    const patchSig = fnv1aHash(String(rawPatch || '').trim());
    if (_live.applyInFlightSig === patchSig && (Date.now() - Number(_live.applyInFlightAt || 0)) < 25000) {
      return { ok: false, alreadyApplied: true, error: 'ALREADY_APPLIED (concurrent duplicate patch in flight — do NOT resend).' };
    }
    if (_live.lastAppliedPatchSig === patchSig && (Date.now() - Number(_live.lastAppliedPatchAt || 0)) < 25000 && _live.lastAppliedHashes) {
      const stillMatches = Object.entries(_live.lastAppliedHashes).every(([fp, h]) => state.hashes[fp] === h);
      if (stillMatches) {
        return { ok: false, alreadyApplied: true, error: 'ALREADY_APPLIED (verified live hash match — do NOT resend).' };
      }
    }
    _live.applyInFlightSig = patchSig;
    _live.applyInFlightAt = Date.now();
    try {
    if (!dirHandle && typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.isActive) {
      await tryGestureReconnect().catch(() => false);
    }
    const loadRes = await ensureFilesLoaded(false);
    if (!loadRes.ok) return { ok: false, error: loadRes.error };
    const dry = applyStepToVirtualWorkspace(rawPatch, state.files, o);
    if (!dry.ok) {
      if (!dry.alreadyApplied) logPatch('❌ ' + dry.error);
      return dry;
    }
    if (!Array.isArray(dry.changedPaths) || !dry.changedPaths.length) {
      logPatch('❌ Patch produced no file changes.');
      return { ok: false, error: 'Patch produced no file changes.' };
    }
    const freezeOn = !o.bypassFreeze && Boolean(window.HansIdeAutopilot && typeof window.HansIdeAutopilot.getConfig === 'function' && window.HansIdeAutopilot.getConfig().freezeHans);
    const frozenHits = freezeOn ? dry.changedPaths.filter(isHansProtectedPath) : [];
    if (frozenHits.length) {
      const msg = '🔒 Hans is FROZEN (🔒 Freeze Hans is ON). Uncheck "🔒 Freeze" in the Side Panel to permit edits to: ' + frozenHits.join(', ');
      logPatch(msg);
      return { ok: false, error: msg, blockedByFreeze: true };
    }
    const syn = await validateStagedSyntax(dry.stagedFiles, dry.changedPaths);
    if (!syn.ok) { logPatch('❌ ' + syn.error); return syn; }
    const prevSnap = {};
    const writeMap = {};
    for (const f of dry.changedPaths) { prevSnap[f] = state.files[f]; writeMap[f] = dry.stagedFiles[f]; }
    const wRes = await writeFilesToDisk(writeMap);
    if (!wRes || !wRes.ok) {
      await ensureFilesLoaded(true).catch(() => {});
      const err = (wRes && wRes.error) || 'Disk write failed.';
      logPatch('❌ ' + err);
      return { ok: false, error: err };
    }
    state.undoStack.push({ label: o.historyLabel || 'Patch', prev: prevSnap, next: writeMap });
    if (state.undoStack.length > 25) state.undoStack.shift();
    state.redoStack.length = 0;
    const appliedHashes = {};
    for (const [k, v] of Object.entries(writeMap)) { const h = fnv1aHash(v); state.files[k] = v; state.hashes[k] = h; appliedHashes[k] = h; }
    _live.lastAppliedPatchSig = patchSig;
    _live.lastAppliedPatchAt = Date.now();
    _live.lastAppliedHashes = appliedHashes;
    state.lastSyncAt = Date.now();
    await saveSnapshotToIdb();
    state.lastPatchAudit = dry.diffAudit.join(' ; ');
    state.lastPatchFns = dry.gameIframeFns || [];
    logPatch('✅ Applied: ' + dry.diffAudit.slice(0, 4).join(' ; '));
    const hasExt = dry.changedPaths.some(f => /^hans_extension[\\/]/i.test(f));
    const hardExt = needsHardExtReload(dry.changedPaths);
    if (!o.deferExtReload && hasExt) {
      if (hardExt) chrome.runtime.sendMessage({ type: 'HANS_RELOAD_EXTENSION', reason: o.reloadReason || 'standalone_patch', resumeMessage: o.resumeMessage || '' }).catch(() => {});
      else {
        if (dry.changedPaths.some(p => /hans_extension[\\/]content_bridge\.js$/i.test(p))) chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
        const needsPanelReload = dry.changedPaths.some(p => /hans_extension[\\/]sidepanel\.(?:js|html)$/i.test(p));
        setTimeout(() => (needsPanelReload ? location.reload() : hotReloadSidePanelModules(dry.changedPaths)), 120);
      }
    }
    return { ok: true, changedFiles: dry.changedPaths, diffAudit: dry.diffAudit, hasExt, hardExt };
    } finally {
      if (_live.applyInFlightSig === patchSig) _live.applyInFlightSig = '';
    }
  }

  function triggerExtensionReloadIfNeeded(paths, reason) {
    const list = Array.isArray(paths) ? paths : [];
    const hasExt = list.some(f => /^hans_extension\//i.test(String(f || '').replace(/\\/g, '/')));
    if (!hasExt) return { hasExt: false, hardExt: false };
    const hardExt = needsHardExtReload(list);
    if (hardExt) chrome.runtime.sendMessage({ type: 'HANS_RELOAD_EXTENSION', reason: reason || 'standalone_patch' }).catch(() => {});
    else {
      if (list.some(p => /^hans_extension\/content_bridge\.js$/i.test(String(p || '').replace(/\\/g, '/')))) {
        chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
      }
      const needsPanelReload = list.some(p => /^hans_extension\/sidepanel\.(?:js|html)$/i.test(String(p || '').replace(/\\/g, '/')));
      setTimeout(() => (needsPanelReload ? location.reload() : hotReloadSidePanelModules(list)), 120);
    }
    return { hasExt, hardExt };
  }

  async function undo() {
    const entry = state.undoStack.pop();
    if (!entry) return { ok: false, error: 'Nothing to undo.' };
    const toWrite = {};
    for (const [k, v] of Object.entries(entry.prev || {})) { if (typeof v === 'string') toWrite[k] = v; }
    const restoredPaths = Object.keys(toWrite);
    if (restoredPaths.length) {
      const r = await writeFilesToDisk(toWrite);
      if (!r || !r.ok) {
        state.undoStack.push(entry);
        await ensureFilesLoaded(true).catch(() => {});
        return { ok: false, error: (r && r.error) || 'Undo write failed.' };
      }
    }
    state.redoStack.push(entry);
    if (state.redoStack.length > 25) state.redoStack.shift();
    for (const [k, v] of Object.entries(toWrite)) { state.files[k] = v; state.hashes[k] = fnv1aHash(v); }
    state.lastSyncAt = Date.now();
    await saveSnapshotToIdb();
    logPatch('↩ Undid: ' + entry.label);
    triggerExtensionReloadIfNeeded(restoredPaths, 'standalone_undo');
    return { ok: true, paths: restoredPaths };
  }

  async function redo() {
    const entry = state.redoStack.pop();
    if (!entry) return { ok: false, error: 'Nothing to redo.' };
    const toWrite = {};
    for (const [k, v] of Object.entries(entry.next || {})) { if (typeof v === 'string') toWrite[k] = v; }
    const restoredPaths = Object.keys(toWrite);
    if (restoredPaths.length) {
      const r = await writeFilesToDisk(toWrite);
      if (!r || !r.ok) {
        state.redoStack.push(entry);
        await ensureFilesLoaded(true).catch(() => {});
        return { ok: false, error: (r && r.error) || 'Redo write failed.' };
      }
    }
    state.undoStack.push(entry);
    if (state.undoStack.length > 25) state.undoStack.shift();
    for (const [k, v] of Object.entries(toWrite)) { state.files[k] = v; state.hashes[k] = fnv1aHash(v); }
    state.lastSyncAt = Date.now();
    await saveSnapshotToIdb();
    logPatch('↪ Redid: ' + entry.label);
    triggerExtensionReloadIfNeeded(restoredPaths, 'standalone_redo');
    return { ok: true, paths: restoredPaths };
  }

  async function stageStep(rawPatch) {
    const loadRes = await ensureFilesLoaded(false);
    if (!loadRes.ok) return { ok: false, error: loadRes.error };
    const virtualBase = state.batchSteps.length ? state.batchSteps[state.batchSteps.length - 1].stagedFiles : state.files;
    const dry = applyStepToVirtualWorkspace(rawPatch, virtualBase);
    if (!dry.ok) { logPatch('❌ Stage blocked: ' + dry.error); return dry; }
    if (!dry.changedPaths || !dry.changedPaths.length) return { ok: false, error: 'Patch produced no file changes.' };
    const syn = await validateStagedSyntax(dry.stagedFiles, dry.changedPaths);
    if (!syn.ok) { logPatch('❌ Stage syntax: ' + syn.error); return syn; }
    state.batchSteps.push({ rawPatch, files: dry.changedPaths, opCount: dry.diffAudit.length, lineCount: String(rawPatch).split('\n').length, stagedFiles: dry.stagedFiles, diffAudit: dry.diffAudit });
    logPatch('➕ Staged step #' + state.batchSteps.length + ' (' + dry.changedPaths.join(', ') + ')');
    return { ok: true, count: state.batchSteps.length };
  }

  async function commitBatch(extraRawPatch) {
    if (extraRawPatch && String(extraRawPatch).trim()) {
      const st = await stageStep(extraRawPatch);
      if (!st.ok) return st;
    }
    if (!state.batchSteps.length) return { ok: false, error: 'Batch queue is empty.' };
    const finalStaged = state.batchSteps[state.batchSteps.length - 1].stagedFiles;
    const allChanged = [...new Set(state.batchSteps.flatMap(s => s.files))];
    if (!allChanged.length) return { ok: false, error: 'Batch has no file changes.' };
    const prevSnap = {}, writeMap = {};
    for (const f of allChanged) { prevSnap[f] = state.files[f]; writeMap[f] = finalStaged[f]; }
    const r = await writeFilesToDisk(writeMap);
    if (!r || !r.ok) {
      await ensureFilesLoaded(true).catch(() => {});
      return { ok: false, error: (r && r.error) || 'Batch write failed.' };
    }
    state.undoStack.push({ label: 'Batch (' + state.batchSteps.length + ' steps)', prev: prevSnap, next: writeMap });
    if (state.undoStack.length > 25) state.undoStack.shift();
    state.redoStack.length = 0;
    const audits = state.batchSteps.flatMap(s => s.diffAudit);
    state.batchSteps.length = 0;
    for (const [k, v] of Object.entries(writeMap)) { state.files[k] = v; state.hashes[k] = fnv1aHash(v); }
    state.lastSyncAt = Date.now();
    await saveSnapshotToIdb();
    state.lastPatchAudit = audits.join(' ; ');
    logPatch('🚀 Committed batch (' + allChanged.join(', ') + ')');
    triggerExtensionReloadIfNeeded(allChanged, 'standalone_batch');
    return { ok: true, changedFiles: allChanged, diffAudit: audits };
  }

  const isHansBackupTargetPath = (p) => /^(?:hans_extension\/|(?:hans_agy_daemon|hans_native_host|install_hans_native_host)\.py$|runestone_ide\.html$|rs_hans_ui_rules\.json$)/i.test(String(p || '').replace(/\\/g, '/'));
  async function syncHansBackup(action) {
    const act = String(action || 'status').trim().toLowerCase();
    const dRes = await daemonCall('/hans_backup', 'POST', { action: act }, 20000);
    if (dRes && dRes.ok) {
      if (act === 'restore') await ensureFilesLoaded(true).catch(() => {});
      return dRes;
    }
    if (!dirHandle) return dRes || { ok: false, error: 'Daemon offline and folder not mounted.' };
    if (act === 'update' || act === 'seed') {
      await ensureFilesLoaded(false);
      if (act === 'seed') {
        try {
          const bDir = await dirHandle.getDirectoryHandle('hans_backup');
          await bDir.getFileHandle('BACKUP_MANIFEST.json');
          return { ok: true, seeded: false, already_exists: true, dir: 'hans_backup' };
        } catch (e) {}
      }
      const writeMap = {}, manifestFiles = {}, copied = [];
      for (const [rel, content] of Object.entries(state.files || {})) {
        if (!isHansBackupTargetPath(rel)) continue;
        writeMap['hans_backup/' + rel] = String(content ?? '');
        manifestFiles[rel] = { bytes: String(content ?? '').length, hash: fnv1aHash(String(content ?? '')) };
        copied.push(rel);
      }
      if (!copied.length) return { ok: false, error: 'No Hans files loaded in workspace.' };
      const tsNow = new Date().toISOString();
      writeMap['hans_backup/BACKUP_MANIFEST.json'] = JSON.stringify({ updated_at: tsNow, count: copied.length, files: manifestFiles }, null, 2);
      const wRes = await writeFilesToDisk(writeMap);
      return wRes && wRes.ok ? { ok: true, action: act, dir: 'hans_backup', count: copied.length, files: copied, updated_at: tsNow } : (wRes || { ok: false, error: 'Backup write failed.' });
    }
    if (act === 'restore') {
      const bOut = {};
      try {
        const bDir = await dirHandle.getDirectoryHandle('hans_backup');
        await walkDirHandle(bDir, '', bOut);
      } catch (e) {
        return { ok: false, error: 'hans_backup/ folder not found. Run /backup-hans first.' };
      }
      delete bOut['BACKUP_MANIFEST.json'];
      const keys = Object.keys(bOut);
      if (!keys.length) return { ok: false, error: 'hans_backup/ is empty.' };
      const wRes = await writeFilesToDisk(bOut);
      if (wRes && wRes.ok) await ensureFilesLoaded(true).catch(() => {});
      return wRes && wRes.ok ? { ok: true, action: 'restore', dir: 'hans_backup', count: keys.length, files: keys } : (wRes || { ok: false, error: 'Restore write failed.' });
    }
    try {
      const bDir = await dirHandle.getDirectoryHandle('hans_backup');
      const bOut = {};
      await walkDirHandle(bDir, '', bOut);
      let updatedAt = '';
      if (bOut['BACKUP_MANIFEST.json']) { try { updatedAt = JSON.parse(bOut['BACKUP_MANIFEST.json']).updated_at || ''; } catch (e) {} delete bOut['BACKUP_MANIFEST.json']; }
      const files = Object.keys(bOut);
      return { ok: true, exists: true, dir: 'hans_backup', count: files.length, files, updated_at: updatedAt };
    } catch (e) {
      return { ok: true, exists: false, dir: 'hans_backup', count: 0, files: [], updated_at: '' };
    }
  }
  async function getDesktopStatus() {
    try {
      return await daemonCall('/desktop/status', 'GET', null, 5000);
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
  }

  async function runDesktopAction(payload) {
    try {
      const body = (payload && typeof payload === 'object') ? payload : {};
      return await daemonCall('/desktop/action', 'POST', body, 15000);
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
  }

  async function readHansIpcDiagnostics(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const compact = Boolean(o.compact);
    if (!dirHandle && !cachedHandle && _bootRestorePromise) {
      try { await _bootRestorePromise; } catch (_) {}
    }
    const h = dirHandle || cachedHandle;
    if (!h || typeof h.getDirectoryHandle !== 'function') {
      return { ok: false, compactSummary: 'ipc_unmounted', formatted: '[HANS IPC DIAGNOSTICS]\nSTATUS: No workspace directory handle mounted.' };
    }
    if (!dirHandle) {
      let okPerm = false;
      try {
        okPerm = (await h.queryPermission({ mode: 'readwrite' })) === 'granted' || (await h.queryPermission({ mode: 'read' })) === 'granted';
      } catch (_) {}
      if (!okPerm) {
        return { ok: false, compactSummary: 'ipc_perm_needed', formatted: '[HANS IPC DIAGNOSTICS]\nSTATUS: Saved directory handle requires read permission.' };
      }
    }
    let ipcDir = null;
    try {
      ipcDir = await h.getDirectoryHandle('.hans_ipc', { create: false });
    } catch (_) {
      return { ok: false, compactSummary: 'no_hans_ipc_dir', formatted: '[HANS IPC DIAGNOSTICS]\nSTATUS: .hans_ipc directory not found in workspace.' };
    }
    const now = Date.now();
    const readTail = async (fname, maxBytes) => {
      try {
        const fh = await ipcDir.getFileHandle(fname, { create: false });
        const f = await fh.getFile();
        const sliceStart = Math.max(0, f.size - maxBytes);
        const txt = await f.slice(sliceStart).text();
        return { exists: true, size: f.size, mtime: Number(f.lastModified) || 0, ageSec: f.lastModified ? Math.round((now - f.lastModified) / 1000) : -1, text: scrubSecrets(txt.trim()) };
      } catch (_) {
        return { exists: false, size: 0, mtime: 0, ageSec: -1, text: '' };
      }
    };
    let reqCount = 0, resCount = 0;
    const entryList = [];
    try {
      for await (const [nm, ent] of ipcDir.entries()) {
        if (ent.kind !== 'file') continue;
        if (nm.startsWith('req_') && nm.endsWith('.json')) reqCount++;
        else if (nm.startsWith('res_') && nm.endsWith('.json')) resCount++;
        entryList.push(nm);
      }
    } catch (_) {}
    const hbInfo = await readTail('heartbeat.json', 4096);
    let hbSummary = 'hb:missing';
    if (hbInfo.exists) {
      let hbTsAge = -1, hbPort = '';
      try {
        const p = JSON.parse(hbInfo.text || '{}');
        if (p && p.ts_ms) hbTsAge = Math.round((now - Number(p.ts_ms)) / 1000);
        if (p && p.port) hbPort = ':' + p.port;
      } catch (_) {}
      hbSummary = 'hb' + hbPort + '(tsAge=' + hbTsAge + 's,mtimeAge=' + hbInfo.ageSec + 's)';
    }
    const [dPid, wPid, cPid, rReq, wTask, wStat] = await Promise.all([
      readTail('daemon.pid', 128),
      readTail('watchdog.pid', 128),
      readTail('control_supervisor.pid', 128),
      readTail('restart_requested.json', 512),
      readTail('watchdog_tasks.json', 512),
      readTail('watchdog_status.json', 512)
    ]);
    const runtimeIdle = Boolean(wTask.exists && wTask.ageSec >= 12 && (!hbInfo.exists || hbInfo.ageSec >= 120) && (!wStat.exists || wStat.ageSec >= 120));
    const pidSummary = 'pids(d=' + (dPid.text || 'none') + ',w=' + (wPid.text || 'none') + (cPid.text ? (',sup=' + cPid.text) : '') + ')' + (rReq.exists ? ',restartFlagAge=' + rReq.ageSec + 's' : '') + (wTask.exists ? ',wdTaskAge=' + wTask.ageSec + 's' : '') + (runtimeIdle ? ',CROSTINI_IDLE' : '') + (reqCount || resCount ? (',q=' + reqCount + '/' + resCount) : '');
    const logTargets = compact
      ? ['daemon_crash.log', 'daemon_watchdog.log', 'watchdog.log']
      : ['watchdog.log', 'daemon_watchdog.log', 'daemon_crash.log', 'daemon_app.log', 'control_app.log', 'daemon_host.log', 'watchdog_status.json'];
    const logBytes = compact ? 520 : 2200;
    const logs = await Promise.all(logTargets.map(async (fn) => Object.assign({ name: fn }, await readTail(fn, logBytes))));
    let lastLogHint = '';
    for (const lg of logs) {
      if (lg.exists && lg.text) {
        const lastLn = lg.text.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(-1)[0] || '';
        if (lastLn) { lastLogHint = lg.name + '(' + lg.ageSec + 's):' + lastLn.slice(0, 70); break; }
      }
    }
    const compactSummary = [hbSummary, pidSummary, lastLogHint].filter(Boolean).join(';');
    if (compact) return { ok: true, compactSummary, formatted: compactSummary, filesFound: entryList };
    const out = [
      '[HANS IPC & WATCHDOG OFFLINE DIAGNOSTICS]',
      'SUMMARY: ' + hbSummary + ' | ' + pidSummary + ' | entries=' + entryList.length,
      rReq.exists ? ('RESTART_REQUESTED (' + rReq.ageSec + 's ago): ' + rReq.text) : '',
      hbInfo.exists ? ('HEARTBEAT_RAW: ' + hbInfo.text.slice(0, 420)) : 'HEARTBEAT_RAW: missing'
    ].filter(Boolean);
    for (const lg of logs) {
      if (!lg.exists) continue;
      out.push('--- .hans_ipc/' + lg.name + ' (' + lg.size + 'B, age=' + lg.ageSec + 's) ---\n' + (lg.text || '(empty)'));
    }
    const recentPatchLogs = Array.isArray(state.patchLogs) ? state.patchLogs.slice(-12) : [];
    if (recentPatchLogs.length) out.push('--- Hans SidePanel PatchLogs (last ' + recentPatchLogs.length + ') ---\n' + recentPatchLogs.join('\n'));
    return { ok: true, compactSummary, formatted: out.join('\n'), filesFound: entryList };
  }

  setTimeout(() => { syncHansBackup('seed').catch(() => {}); }, 450);

  window.HansIdeCore = {
    state, fnv1aHash, scrubSecrets, recordHealth, logPatch, daemonCall, mountFolderPicker, reconnectSavedFolder, tryGestureReconnect, needsHardExtReload, isHansProtectedPath, hotReloadSidePanelModules,
    markSessionRead, clearSessionReadFiles, getSessionReadFiles, rollbackLastExtPatch, syncHansBackup, getDesktopStatus, runDesktopAction, readHansIpcDiagnostics,
    canReconnect: () => Boolean(!dirHandle && cachedHandle),
    writeFilesToDisk, syncFilesFromDaemon, ensureFilesLoaded,
    validateSyntax, validateStagedSyntax, findMatchingCloseBrace, applyStepToVirtualWorkspace,
    applySmartPatch, undo, redo, stageStep, commitBatch,
    popStep: () => { if (!state.batchSteps.length) return; state.batchSteps.pop(); logPatch('↩ Dropped last staged step.'); },
    clearBatch: () => { state.batchSteps.length = 0; logPatch('🧹 Cleared batch queue.'); }
  };
})();
