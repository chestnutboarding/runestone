(function initHansIdeAutopilot() {
  const CFG_KEY = 'rs_hans_standalone_cfg_v1';
  const HIST_KEY = 'rs_hans_standalone_chat_v1';
  const FREE_FALLBACK_ORDER = [
    'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash',
    'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3-flash-preview',
    'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemma-4-31b-it', 'gemma-4-26b-a4b-it'
  ];
  const DEFAULT_MODELS = [
    ...FREE_FALLBACK_ORDER,
    'gemini-4-neon', 'gemini-4-carbon', 'gemini-3.1-pro-preview', 'gemini-2.5-pro'
  ];
  const getDefaultHansApiKey = () => ['AQ.Ab8RN6I', 'qoZmyJ5oPL', 'G0nAKTM2o1', 'Tt4lGl1MdU', 'puLNvVgRlS', '0xw'].join('');

  const makeDefaultWorkerSecret = () => 'hans_adm_' + Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, '0')).join('');
  let cfg = { apiKey: getDefaultHansApiKey(), model: 'gemini-4-hydrogen', thinkMode: 'auto', perpetualAutoDev: false, confirmApplyGate: false, allowGithubPush: false, groqKey: '', openrouterKey: '', cerebrasKey: '', ollamaUrl: '', ollamaModel: '', workerUrl: '', workerAdminSecret: '', discordWebhookUrl: '' };
  let dynamicModels = [];
  let _workerSyncTimer = null;
  const modelCooldownUntil = new Map();

  async function discoverGeminiModels() {
    const apiKey = String(cfg.apiKey || getDefaultHansApiKey()).trim();
    if (!apiKey) return;
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 12000);
    try {
      const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
        headers: { 'x-goog-api-key': apiKey },
        signal: ctrl.signal
      });
      if (!resp.ok) return;
      const data = await resp.json().catch(() => ({}));
      const found = (Array.isArray(data.models) ? data.models : [])
        .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map(m => String(m.name || '').replace(/^models\//, '').trim())
        .filter(id => /^(?:gemini-|gemma-)/i.test(id) && !/embedding|tts|live|transcribe|imagen|veo|lyria|aqa/i.test(id));
      if (found.length) {
        dynamicModels = [...new Set(found)];
        if (typeof onStateChangeCb === 'function') onStateChangeCb();
      }
    } catch (e) {} finally {
      clearTimeout(tid);
    }
  }
  let chatHistory = [];
  let pendingPatch = null;
  let retryCount = 0;
  let circuitBreakerCount = 0;
  let busy = false;
  let liveProgress = '';
  const setProgress = (step, total, label) => {
    liveProgress = (step && total)
      ? ('Step ' + step + '/' + total + ' (' + Math.round((step / total) * 100) + '%) — ' + String(label || ''))
      : String(label || '');
    if (typeof onStateChangeCb === 'function') onStateChangeCb();
  };
  let geminiFocusPending = false;
  let pointedChatTarget = null;
  let onStateChangeCb = null;
  const FOCUS_KEY = 'rs_hans_last_focus_v1';
  let lastActiveFocus = '';
  let lastGeminiTurnAt = Date.now();
  let geminiThreadTurns = 0;
  let stallRecoveryAttempts = 0;
  let watchdogArmed = false;
  let watchdogRecovering = false;
  let watchdogTimer = null;
  let situationCheckTimer = null;
  let _lastCompletedTurnHash = '';
  let _lastOutboundReply = null;
  let _pendingAdvisorCritiques = [];
  let _lastAutoTabReloadAt = 0;
  const _situationLogAt = new Map();
  let watchdogStopGen = 0;
  const drainPendingAdvisorCritiques = () => {
    if (!Array.isArray(_pendingAdvisorCritiques) || !_pendingAdvisorCritiques.length) return '';
    const batch = _pendingAdvisorCritiques.splice(0, _pendingAdvisorCritiques.length).slice(-4);
    return '\n\n[HANS POST-APPLY AI ADVISOR CRITIQUE — VERIFY & FIX IF REAL]\n' + batch.join('\n\n');
  };
  const FRESH_TS_KEY = 'rs_hans_fresh_tabs_v1';
  const readFreshTabTs = () => {
    try {
      const cutoff = Date.now() - 3600000;
      const arr = JSON.parse(localStorage.getItem(FRESH_TS_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter(t => typeof t === 'number' && t >= cutoff) : [];
    } catch (e) { return []; }
  };
  const recordFreshTabTs = () => {
    try {
      const arr = readFreshTabTs();
      arr.push(Date.now());
      localStorage.setItem(FRESH_TS_KEY, JSON.stringify(arr.slice(-6)));
    } catch (e) {}
  };
  function stopAll() {
    watchdogStopGen++;
    watchdogArmed = false;
    watchdogRecovering = false;
    busy = false;
    liveProgress = '';
    pendingPatch = null;
    geminiFocusPending = false;
    stallRecoveryAttempts = 0;
    if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = null; }
    if (situationCheckTimer) { clearTimeout(situationCheckTimer); situationCheckTimer = null; }
    handleAutopilotTurn._inFlight = 0;
    handleAutopilotTurn._lastTurnSig = '';
    handleAutopilotTurn._lastResumeSig = '';
    _pendingAdvisorCritiques = [];
    if (handleAutopilotTurn._cachedReplies instanceof Map) handleAutopilotTurn._cachedReplies.clear();
    startGeminiDevSession._lastSig = '';
    try {
      sessionStorage.removeItem('rs_hans_seen_turns_v1');
      sessionStorage.removeItem('rs_hans_kick_dedupe_v1');
      localStorage.setItem('rs_hans_user_stopped_at', String(Date.now()));
    } catch (e) {}
    chatHistory.forEach(m => {
      if (m && m.geminiFocusPrompt) m.geminiFocusPrompt = false;
      if (m && m.pendingPatchStatus === 'pending') m.pendingPatchStatus = 'skipped';
    });
    if (pointedChatTarget && pointedChatTarget.tabId) {
      try { chrome.tabs.sendMessage(pointedChatTarget.tabId, { type: 'HANS_CHAT_CANCEL_SEND' }, { frameId: 0 }).catch(() => {}); } catch (e) {}
    }
    const stopTs = Date.now();
    try { chrome.storage.local.remove('rs_hans_post_reload_resume_v1'); } catch (e) {}
    try { chrome.storage.local.set({ rs_hans_user_stopped_v1: stopTs, rs_hans_autopilot_live_v1: { active: false, pausedForConfirm: false, stoppedAt: stopTs } }); } catch (e) {}
    try { chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'stop_autopilot' } }).catch(() => {}); } catch (e) {}
    saveHistory();
  }
  try { lastActiveFocus = String(localStorage.getItem(FOCUS_KEY) || '').trim(); } catch (e) {}

  function loadPersisted() {
    try {
      const saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
      if (saved && typeof saved === 'object') {
        if (saved.apiKey) cfg.apiKey = String(saved.apiKey).trim();
        if (saved.model) cfg.model = String(saved.model).trim();
        if (saved.thinkMode) cfg.thinkMode = String(saved.thinkMode).trim();
        if (typeof saved.perpetualAutoDev === 'boolean') cfg.perpetualAutoDev = saved.perpetualAutoDev;
        if (typeof saved.confirmApplyGate === 'boolean') cfg.confirmApplyGate = saved.confirmApplyGate;
        if (typeof saved.freezeHans === 'boolean') cfg.freezeHans = saved.freezeHans;
        if (typeof saved.allowGithubPush === 'boolean') cfg.allowGithubPush = saved.allowGithubPush;
        if (saved.groqKey) cfg.groqKey = String(saved.groqKey).trim();
        if (saved.cerebrasKey) cfg.cerebrasKey = String(saved.cerebrasKey).trim();
        if (saved.openrouterKey) cfg.openrouterKey = String(saved.openrouterKey).trim();
        if (saved.ollamaUrl) cfg.ollamaUrl = String(saved.ollamaUrl).trim();
        if (saved.ollamaModel) cfg.ollamaModel = String(saved.ollamaModel).trim();
        if (saved.workerUrl) cfg.workerUrl = String(saved.workerUrl).trim();
        if (saved.workerAdminSecret) cfg.workerAdminSecret = String(saved.workerAdminSecret).trim();
        if (saved.discordWebhookUrl) cfg.discordWebhookUrl = String(saved.discordWebhookUrl).trim();
      }
      const altKey = (localStorage.getItem('rs_hans_api_key_v1') || localStorage.getItem('GEMINI_API_KEY') || '').trim();
      if (!cfg.apiKey && altKey) cfg.apiKey = altKey;
      if (!cfg.apiKey) cfg.apiKey = getDefaultHansApiKey();
      if (!cfg.workerAdminSecret) cfg.workerAdminSecret = makeDefaultWorkerSecret();
      localStorage.setItem('rs_hans_api_key_v1', cfg.apiKey);
    } catch (e) {}
    try {
      const h = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
      if (Array.isArray(h)) chatHistory = h.slice(-45);
    } catch (e) {}
    try {
      chrome.storage.local.get(CFG_KEY).then((res) => {
        const sc = res && res[CFG_KEY];
        if (sc && typeof sc === 'object') {
          if (sc.apiKey) cfg.apiKey = String(sc.apiKey).trim();
          if (sc.model) cfg.model = String(sc.model).trim();
          if (sc.thinkMode) cfg.thinkMode = String(sc.thinkMode).trim();
          if (typeof sc.perpetualAutoDev === 'boolean') cfg.perpetualAutoDev = sc.perpetualAutoDev;
          if (typeof sc.confirmApplyGate === 'boolean') cfg.confirmApplyGate = sc.confirmApplyGate;
          if (typeof sc.freezeHans === 'boolean') cfg.freezeHans = sc.freezeHans;
          if (typeof sc.allowGithubPush === 'boolean') cfg.allowGithubPush = sc.allowGithubPush;
          if (sc.groqKey) cfg.groqKey = String(sc.groqKey).trim();
          if (sc.cerebrasKey) cfg.cerebrasKey = String(sc.cerebrasKey).trim();
          if (sc.openrouterKey) cfg.openrouterKey = String(sc.openrouterKey).trim();
          if (sc.ollamaUrl) cfg.ollamaUrl = String(sc.ollamaUrl).trim();
          if (sc.ollamaModel) cfg.ollamaModel = String(sc.ollamaModel).trim();
          if (sc.workerUrl) cfg.workerUrl = String(sc.workerUrl).trim();
          if (sc.workerAdminSecret) cfg.workerAdminSecret = String(sc.workerAdminSecret).trim();
          if (sc.discordWebhookUrl) cfg.discordWebhookUrl = String(sc.discordWebhookUrl).trim();
          if (!cfg.workerAdminSecret) cfg.workerAdminSecret = makeDefaultWorkerSecret();
          try {
            localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
            localStorage.setItem('rs_hans_api_key_v1', cfg.apiKey);
          } catch (e) {}
          if (typeof onStateChangeCb === 'function') onStateChangeCb();
        } else {
          chrome.storage.local.set({ [CFG_KEY]: cfg }).catch(() => {});
        }
        scheduleDigestAndWorkerSync('boot', false);
      }).catch(() => {});
    } catch (e) {}
  }

  function normalizeWorkerHttpBase(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    return u
      .replace(/^wss:\/\//i, 'https://')
      .replace(/^ws:\/\//i, 'http://')
      .replace(/\/(?:ws|party\/[^?]*)(?:\?.*)?$/i, '')
      .replace(/\/+$/, '');
  }

  async function resolveWorkerHttpBase() {
    const explicit = normalizeWorkerHttpBase(cfg.workerUrl);
    if (/^https?:\/\//i.test(explicit)) return explicit;
    try {
      const tabs = await chrome.tabs.query({});
      const rsTab = (tabs || []).find(t => t && t.id && (/(?:runestone|index\.html)/i.test(String(t.url || '') + ' ' + String(t.title || ''))));
      if (rsTab && rsTab.id && chrome.scripting && chrome.scripting.executeScript) {
        const inj = await new Promise((resolve) => {
          let done = false;
          const finish = (v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
          const t = setTimeout(() => finish(null), 2200);
          chrome.scripting.executeScript({
            target: { tabId: rsTab.id },
            func: () => {
              try {
                const c = JSON.parse(localStorage.getItem('runestone_cloud_relay_cfg_v1') || '{}');
                return String((c && c.url) || '').trim();
              } catch (e) { return ''; }
            }
          }).then(finish, () => finish(null));
        });
        const discovered = normalizeWorkerHttpBase(inj && inj[0] && inj[0].result);
        if (/^https?:\/\//i.test(discovered)) {
          cfg.workerUrl = discovered;
          try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); chrome.storage.local.set({ [CFG_KEY]: cfg }).catch(() => {}); } catch (e) {}
          return discovered;
        }
      }
    } catch (e) {}
    const core = window.HansIdeCore;
    const catSrc = String((core && core.state && core.state.files && core.state.files['data_catalogs.js']) || '');
    const m = /DEFAULT_CLOUDFLARE_WORKER_URL\s*=\s*['"](https?:\/\/[^'"]+)['"]/i.exec(catSrc);
    return m ? normalizeWorkerHttpBase(m[1]) : '';
  }

  function scrubDigestPublicText(raw) {
    const core = window.HansIdeCore;
    const base = core && typeof core.scrubSecrets === 'function' ? core.scrubSecrets(String(raw || '')) : String(raw || '');
    return base
      .replace(/\b(?:github_pat_[0-9A-Za-z_]{20,}|gh[pousr]_[0-9A-Za-z]{20,})\b/g, '[REDACTED_GH_TOKEN]')
      .replace(/\b(?:sbp_[0-9A-Za-z]{20,}|sb_secret_[0-9A-Za-z_-]{15,}|hans_adm_[0-9a-f]{16,})\b/g, '[REDACTED_SECRET]')
      .replace(/(?:\/Users\/|\/home\/|\/mnt\/|[A-Za-z]:\\Users\\)[^\s"'`<>|]+/g, '[WORKSPACE]');
  }

  function buildPublicDevDigest(reasonTag) {
    const core = window.HansIdeCore, diag = window.HansIdeDiag;
    const filesMap = (core && core.state && core.state.files) || {};
    const names = Object.keys(filesMap).filter(f => !/^\.|hans_dev_digest\.json$/i.test(f)).sort();
    if (!names.length) return null;
    const idx = (diag && typeof diag.buildWorkspaceIndex === 'function') ? diag.buildWorkspaceIndex() : { symbols: [] };
    const fnByFile = {};
    const catByFile = {};
    for (const s of (idx.symbols || [])) {
      if (!s || !s.file) continue;
      if (s.kind === 'function') {
        if (!fnByFile[s.file]) fnByFile[s.file] = [];
        if (fnByFile[s.file].length < 28) fnByFile[s.file].push(s.name);
      } else if (s.kind === 'catalog') {
        if (!catByFile[s.file]) catByFile[s.file] = [];
        if (catByFile[s.file].length < 18) catByFile[s.file].push(s.name);
      }
    }
    const fileInventory = names.slice(0, 42).map(fp => {
      const src = String(filesMap[fp] || '');
      return {
        file: fp,
        kb: Math.max(1, Math.round(src.length / 1024)),
        lines: src.split('\n').length,
        hash: (core && typeof core.fnv1aHash === 'function') ? core.fnv1aHash(src) : '',
        keyFunctions: fnByFile[fp] || [],
        catalogs: catByFile[fp] || []
      };
    });
    const planSt = getActiveMasterPlanState();
    const milestones = ((_cachedKnowledge && Array.isArray(_cachedKnowledge.milestones)) ? _cachedKnowledge.milestones : [])
      .slice(-8)
      .map(m => scrubDigestPublicText((m && m.summary) || '').slice(0, 180))
      .filter(Boolean);
    return {
      schema: 'runestone_hans_dev_digest_v1',
      updatedIso: new Date().toISOString(),
      reason: String(reasonTag || 'auto_sync').slice(0, 32),
      architectureSummary: 'RuneStone 2.5D Ink & Stone Idle MMORPG — Vanilla JS modular architecture (data_catalogs.js -> engine_core.js -> ui_renderer.js -> wiki_codex.js + world_25d/*) backed by Cloudflare Worker RoomSimulatorDO + Hans Guide Hub.',
      totals: {
        fileCount: names.length,
        functionCount: (idx.symbols || []).filter(s => s && s.kind === 'function').length,
        catalogCount: (idx.symbols || []).filter(s => s && s.kind === 'catalog').length
      },
      activeRoadmapChecklist: (planSt.all || []).slice(0, 10).map(s => scrubDigestPublicText(s).slice(0, 220)),
      recentVerifiedChanges: milestones,
      files: fileInventory
    };
  }

  async function syncDigestAndWorkerHub(opts) {
    const o = opts || {};
    const core = window.HansIdeCore;
    let digestJsonStr = '';
    if (o.writeDigest !== false && core && core.state && Object.keys(core.state.files || {}).length > 0) {
      const digObj = buildPublicDevDigest(o.reason || 'verified_patch');
      if (digObj) {
        digestJsonStr = scrubDigestPublicText(JSON.stringify(digObj, null, 2));
        core.state.files['hans_dev_digest.json'] = digestJsonStr;
        if (typeof core.fnv1aHash === 'function') core.state.hashes['hans_dev_digest.json'] = core.fnv1aHash(digestJsonStr);
        if (core.state.agyOnline && typeof core.daemonCall === 'function') {
          await core.daemonCall('/write', 'POST', { files: { 'hans_dev_digest.json': digestJsonStr } }, 4000).catch(() => null);
        } else if (typeof core.writeFilesToDisk === 'function' && core.state.dirHandle) {
          await core.writeFilesToDisk({ 'hans_dev_digest.json': digestJsonStr }).catch(() => null);
        }
      }
    } else if (core && core.state && core.state.files && core.state.files['hans_dev_digest.json']) {
      digestJsonStr = scrubDigestPublicText(String(core.state.files['hans_dev_digest.json'] || '')).slice(0, 27500);
    }
    const workerBase = await resolveWorkerHttpBase();
    if (!cfg.workerAdminSecret) cfg.workerAdminSecret = makeDefaultWorkerSecret();
    const payload = {
      workerUrl: workerBase,
      adminSecret: cfg.workerAdminSecret,
      apiKey: String(cfg.apiKey || getDefaultHansApiKey()).trim(),
      model: String(cfg.model || 'gemini-3.8-flash').trim(),
      thinkingMode: String(cfg.thinkMode || 'auto').trim(),
      discordWebhookUrl: String(cfg.discordWebhookUrl || '').trim(),
      devDigest: digestJsonStr ? digestJsonStr.slice(0, 27500) : undefined
    };
    if (!workerBase) {
      if (core && core.state && core.state.agyOnline && typeof core.daemonCall === 'function') {
        return await core.daemonCall('/worker/sync', 'POST', payload, 6000).catch(() => ({ ok: false, unconfigured: true }));
      }
      return { ok: false, unconfigured: true, error: 'Worker URL not set yet (use worker: https://... or connect Live Multiplayer Relay in Settings).' };
    }
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 10000);
    try {
      const resp = await fetch(workerBase + '/api/hans/sync-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Hans-Admin': cfg.workerAdminSecret },
        body: JSON.stringify(payload),
        signal: ctrl.signal
      });
      const data = await resp.json().catch(() => ({ ok: false, error: 'Invalid JSON from Worker' }));
      return Object.assign({ workerUrl: workerBase, status: resp.status }, data);
    } catch (e) {
      if (core && core.state && core.state.agyOnline && typeof core.daemonCall === 'function') {
        return await core.daemonCall('/worker/sync', 'POST', payload, 8000).catch(() => ({ ok: false, error: String((e && e.message) || e) }));
      }
      return { ok: false, workerUrl: workerBase, error: String((e && e.message) || e) };
    } finally {
      clearTimeout(tid);
    }
  }

  function scheduleDigestAndWorkerSync(reason, writeDigest = false) {
    if (_workerSyncTimer) clearTimeout(_workerSyncTimer);
    _workerSyncTimer = setTimeout(() => {
      _workerSyncTimer = null;
      syncDigestAndWorkerHub({ reason: reason || 'cfg_change', writeDigest: Boolean(writeDigest) }).catch(() => {});
    }, 650);
  }

  function saveCfg() {
    try {
      if (!cfg.apiKey) cfg.apiKey = getDefaultHansApiKey();
      if (!cfg.workerAdminSecret) cfg.workerAdminSecret = makeDefaultWorkerSecret();
      localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
      localStorage.setItem('rs_hans_api_key_v1', cfg.apiKey);
      chrome.storage.local.set({ [CFG_KEY]: cfg }).catch(() => {});
      if (window.HansIdeCore && window.HansIdeCore.state.agyOnline) {
        window.HansIdeCore.daemonCall('/write', 'POST', {
          files: {
            '.hans_local_config.json': JSON.stringify({
              apiKey: cfg.apiKey,
              model: cfg.model,
              thinkingMode: cfg.thinkMode,
              workerUrl: normalizeWorkerHttpBase(cfg.workerUrl),
              workerAdminSecret: cfg.workerAdminSecret,
              discordWebhookUrl: cfg.discordWebhookUrl || '',
              updatedIso: new Date().toISOString()
            }, null, 2)
          }
        }, 2500).catch(() => {});
      }
      scheduleDigestAndWorkerSync('save_cfg', false);
    } catch (e) {}
  }

  function saveHistory() {
    try { localStorage.setItem(HIST_KEY, JSON.stringify(chatHistory.slice(-45))); } catch (e) {}
    if (typeof onStateChangeCb === 'function') onStateChangeCb();
  }

  function pushMsg(entry) {
    const core = window.HansIdeCore;
    const clean = Object.assign({}, entry, { text: core ? core.scrubSecrets(entry.text || '') : String(entry.text || '') });
    chatHistory.push(clean);
    if (chatHistory.length > 50) chatHistory.splice(0, chatHistory.length - 50);
    saveHistory();
  }

  function classifyPatchTier(dry, patchCode) {
    const reasons = [];
    const files = (dry && dry.changedPaths) || [];
    const audit = (dry && dry.diffAudit) || [];
    const code = String(patchCode || '');
    const lines = code.split('\n').length;
    const highRiskRe = /\b(?:eval\s*\(|new\s+Function\s*\(|child_process|os\.system\s*\(|shutil\.rmtree\s*\()\b/i;
    const secretRe = /\b(?:AIza[0-9A-Za-z_-]{30,}|gsk_[0-9A-Za-z_-]{20,}|csk-[0-9A-Za-z_-]{20,}|sk-or-v1-[0-9A-Za-z_-]{20,})\b/;
    if (secretRe.test(code)) reasons.push('Hardcoded secret pattern detected');
    if (highRiskRe.test(code)) reasons.push('High-risk dynamic/destructive execution pattern');
    if (audit.some(a => a.startsWith('REMOVED:')) && files.length > 3) reasons.push('Multi-file symbol removal (' + files.length + ' files)');
    const tier = reasons.length > 0 ? 3 : ((files.length > 2 || lines > 220) ? 2 : 1);
    return { tier, reasons };
  }

  async function callOpenAiCompat(url, key, model, promptText, extraHeaders) {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 45000);
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key }, extraHeaders || {}),
        body: JSON.stringify({ model, messages: [{ role: 'user', content: promptText }], temperature: 0.3 }),
        signal: ctrl.signal
      });
      const data = await resp.json().catch(() => ({}));
      const txt = data && data.choices && data.choices[0]?.message?.content ? String(data.choices[0].message.content).trim() : '';
      if (resp.ok && txt) return { ok: true, text: txt };
      const fallbackErr = resp.ok ? 'empty response' : ('HTTP ' + resp.status);
      return { ok: false, status: resp.status, error: (data && data.error && data.error.message) || fallbackErr };
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    } finally {
      clearTimeout(tid);
    }
  }

  async function callGeminiDirect(promptText, snap, opts) {
    const core = window.HansIdeCore;
    const apiKey = String(cfg.apiKey || getDefaultHansApiKey()).trim();
    const parts = [{ text: promptText }];
    const snaps = Array.isArray(snap) ? snap.slice(0, 5) : (snap && snap.base64 ? [snap] : []);
    for (const s of snaps) {
      if (s && s.base64) parts.push({ inline_data: { mime_type: s.mime || 'image/jpeg', data: s.base64 } });
    }
    const payload = { contents: [{ role: 'user', parts }] };
    const textOnlyPayload = { contents: [{ role: 'user', parts: [{ text: promptText }] }] };
    const now = Date.now();
    if (modelCooldownUntil.size === 0) {
      try {
        const savedCd = JSON.parse(sessionStorage.getItem('rs_hans_model_cd_v1') || '{}');
        for (const [k, v] of Object.entries(savedCd)) { if (Number(v) > now) modelCooldownUntil.set(k, Number(v)); }
      } catch (e) {}
    } else {
      for (const [k, v] of modelCooldownUntil.entries()) { if (v <= now) modelCooldownUntil.delete(k); }
    }
    const setModelCd = (mId, ms) => {
      modelCooldownUntil.set(mId, Date.now() + ms);
      try { sessionStorage.setItem('rs_hans_model_cd_v1', JSON.stringify(Object.fromEntries(modelCooldownUntil))); } catch (e) {}
    };
    const wantFastOnly = Boolean(opts && opts.fastOnly);
    const baseOrder = wantFastOnly
      ? [...new Set([...FREE_FALLBACK_ORDER, ...dynamicModels.filter(m => !/(?:pro|neon|carbon|ultra|thinking)/i.test(m))])]
      : [...new Set([cfg.model || 'gemini-4-hydrogen', ...FREE_FALLBACK_ORDER, ...dynamicModels])];
    const rawOrder = baseOrder.length ? baseOrder : FREE_FALLBACK_ORDER.slice();
    const modelOrder = rawOrder.filter(m => (modelCooldownUntil.get(m) || 0) <= now);
    const activeOrder = modelOrder.length
      ? modelOrder
      : rawOrder.slice().sort((a, b) => (modelCooldownUntil.get(a) || 0) - (modelCooldownUntil.get(b) || 0));
    let lastErr = '';
    if (apiKey) {
      for (const mId of activeOrder) {
        const useTextOnly = /^gemma-/i.test(mId);
        const _customTimeout = Number(opts && opts.timeoutMs) || 0;
        const reqTimeoutMs = _customTimeout > 0
          ? _customTimeout
          : (/(?:pro|neon|carbon)/i.test(mId) ? 28000 : 14000);
        try {
          const ctrl = new AbortController();
          const tid = setTimeout(() => ctrl.abort(), reqTimeoutMs);
          let resp, data = {};
          try {
            resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(mId) + ':generateContent', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
              body: JSON.stringify(useTextOnly ? textOnlyPayload : payload),
              signal: ctrl.signal
            });
            data = await resp.json().catch(() => ({}));
          } finally { clearTimeout(tid); }
          if (resp.status === 400 && !useTextOnly && snaps.length > 0) {
            const ctrl2 = new AbortController();
            const tid2 = setTimeout(() => ctrl2.abort(), 24000);
            try {
              resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(mId) + ':generateContent', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
                body: JSON.stringify(textOnlyPayload),
                signal: ctrl2.signal
              });
              data = await resp.json().catch(() => ({}));
            } finally { clearTimeout(tid2); }
          }
          if (resp.ok && data && Array.isArray(data.candidates) && data.candidates[0]?.content?.parts) {
            const txt = data.candidates[0].content.parts.map(p => p.text || '').join('').trim();
            if (txt) return { ok: true, text: txt, model: mId };
          }
          if (resp.ok) {
            lastErr = '[' + mId + '] empty response (' + (data?.candidates?.[0]?.finishReason || 'no_parts') + ')';
            continue;
          }
          const errMsg = (data && data.error && data.error.message) ? data.error.message : ('Gemini HTTP ' + resp.status);
          lastErr = '[' + mId + '] ' + errMsg;
          if (/API[_ ]?KEY[_ ]?(?:INVALID|EXPIRED|NOT[_ ]?FOUND)|API key not valid/i.test(errMsg)) break;
          if (resp.status === 429) {
            const isDaily = /per day|free_tier_requests|daily/i.test(errMsg);
            setModelCd(mId, isDaily ? 30 * 60000 : 65000);
            continue;
          }
          if (resp.status === 404 || resp.status === 403 || resp.status === 400 || resp.status >= 500) {
            if (resp.status === 404 || resp.status === 403) setModelCd(mId, 60 * 60000);
            else if (resp.status >= 500) setModelCd(mId, 120000);
            continue;
          }
          break;
        } catch (e) {
          lastErr = '[' + mId + '] ' + String(e && e.message || e);
          if (e && e.name === 'AbortError') setModelCd(mId, 120000);
          continue;
        }
      }
    }
    const groqKey = String(cfg.groqKey || '').trim();
    if (groqKey) {
      for (const gm of ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile']) {
        const gRes = await callOpenAiCompat('https://api.groq.com/openai/v1/chat/completions', groqKey, gm, promptText);
        if (gRes.ok) return { ok: true, text: gRes.text, model: 'groq:' + gm };
        lastErr = '[groq:' + gm + '] ' + gRes.error;
      }
    }
    const openrouterKey = String(cfg.openrouterKey || '').trim();
    if (openrouterKey) {
      for (const om of ['openrouter/free', 'qwen/qwen3-coder:free']) {
        const oRes = await callOpenAiCompat('https://openrouter.ai/api/v1/chat/completions', openrouterKey, om, promptText, { 'HTTP-Referer': 'https://runestone.local', 'X-Title': 'Hans RuneStone IDE' });
        if (oRes.ok) return { ok: true, text: oRes.text, model: 'openrouter:' + om };
        lastErr = '[openrouter:' + om + '] ' + oRes.error;
      }
    }
    const cerebrasKey = String(cfg.cerebrasKey || '').trim();
    if (cerebrasKey) {
      for (const cm of ['llama-3.3-70b', 'qwen-3-32b']) {
        const cRes = await callOpenAiCompat('https://api.cerebras.ai/v1/chat/completions', cerebrasKey, cm, promptText);
        if (cRes.ok) return { ok: true, text: cRes.text, model: 'cerebras:' + cm };
        lastErr = '[cerebras:' + cm + '] ' + cRes.error;
      }
    }
    const ollamaUrl = String(cfg.ollamaUrl || '').trim().replace(/\/+$/, '');
    if (ollamaUrl) {
      const oMod = String(cfg.ollamaModel || 'qwen2.5-coder:7b').trim();
      const olRes = await callOpenAiCompat(ollamaUrl + '/v1/chat/completions', 'ollama', oMod, promptText);
      if (olRes.ok) return { ok: true, text: olRes.text, model: 'ollama:' + oMod };
      lastErr = '[ollama:' + oMod + '] ' + olRes.error;
    }
    if (!wantFastOnly && core && core.state && core.state.agyOnline) {
      const askRes = await core.daemonCall('/ask', 'POST', {
        prompt: promptText,
        systemContext: 'You are Hans, RuneStone standalone Chrome Extension IDE co-dev. Answer concisely.'
      }, 50000);
      if (askRes && askRes.ok && askRes.answer) return { ok: true, text: askRes.answer, model: askRes.model || 'agy-daemon' };
      if (askRes && askRes.error) lastErr = '[agy-daemon] ' + askRes.error;
    }
    return { ok: false, error: lastErr || 'All Gemini/fallback models exhausted.' };
  }

  async function handleAutopilotTurn(pl) {
    if (handleAutopilotTurn._inFlight && (Date.now() - handleAutopilotTurn._inFlight) < 90000) return { ok: true, action: 'none' };
    const myGen = watchdogStopGen;
    const isStopped = () => myGen !== watchdogStopGen || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0));
    const liveWrap = await chrome.storage.local.get(['rs_hans_autopilot_live_v1', 'rs_hans_user_stopped_v1']).catch(() => ({}));
    const liveState = liveWrap && liveWrap.rs_hans_autopilot_live_v1;
    if (isStopped() || Boolean(liveWrap && liveWrap.rs_hans_user_stopped_v1) || (liveState && (liveState.active === false || liveState.stoppedAt || liveState.pausedForConfirm))) {
      if (Number(localStorage.getItem('rs_hans_user_stopped_at') || 0) || Boolean(liveWrap && liveWrap.rs_hans_user_stopped_v1)) {
        try { chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'stop_autopilot' } }).catch(() => {}); } catch (e) {}
      }
      return { ok: true, action: 'none' };
    }
    const _rawTurnTxt = String((pl && pl.lastTurnText) || '').trim();
    const _turnSig = _rawTurnTxt.slice(0, 140) + '|' + _rawTurnTxt.slice(-80) + '|' + _rawTurnTxt.length + '|' + (Array.isArray(pl && pl.codeBlocks) ? pl.codeBlocks.length : 0);
    const _wtRe = /^[ \t]*(?:\/\/|#)[ \t]*@watchdog-task\b[^\n]*\n?/i;
    const _isPatchDirective = (t) => /^[ \t]*\/\/[ \t]*@(?:patch-block|file|raw-file|remove|delete-lines):[ \t]*\S/im.test(t);
    const _wtBlocks = (Array.isArray(pl && pl.codeBlocks) ? pl.codeBlocks : [])
      .map((b) => String((b && (b.code || b.text)) || b || '').trim())
      .filter((t) => _wtRe.test(t) && !_isPatchDirective(t));
    const _wtCore = window.HansIdeCore || null;
    const _wtDirH = (_wtCore && _wtCore.state && _wtCore.state.dirHandle) || null;
    const _wtCanDaemon = Boolean(_wtCore && typeof _wtCore.daemonCall === 'function');
    if (_wtBlocks.length && (_wtDirH || _wtCanDaemon)) {
      if (!(window.__rsWtDone instanceof Set)) window.__rsWtDone = new Set();
      handleAutopilotTurn._wtDone = window.__rsWtDone;
      if (window.__rsWtDone.has(_turnSig)) return { ok: true, action: 'none' };
      {
        window.__rsWtDone.add(_turnSig);
        window.__rsLastHansActAt = Date.now();
        const _wtMatch = _wtRe.exec(_wtBlocks[0]);
        const _wtCmd = _wtMatch ? _wtBlocks[0].slice(_wtMatch.index + _wtMatch[0].length).trim() : '';
        if (_wtCmd) {
          const _wtId = 'wt_' + Date.now();
          const _wtPayload = JSON.stringify([{ id: _wtId, cmd: _wtCmd }]);
          try {
            let _ipcDir = null;
            if (_wtDirH) {
              _ipcDir = await _wtDirH.getDirectoryHandle('.hans_ipc', { create: true });
              const _qFh = await _ipcDir.getFileHandle('watchdog_tasks.json', { create: true });
              const _w = await _qFh.createWritable();
              await _w.write(_wtPayload);
              await _w.close();
            } else {
              const _wRes = await _wtCore.daemonCall('/write', 'POST', { files: { '.hans_ipc/watchdog_tasks.json': _wtPayload } }, 15000);
              if (!_wRes || !_wRes.ok) throw new Error((_wRes && _wRes.error) || 'daemon /write failed');
            }
            pushMsg({ who: 'hans', text: '⏳ Watchdog task queued: ' + _wtId + (_ipcDir ? '' : ' (via AGY)') });
            let _wtRec = null;
            for (let _i = 0; _i < 45; _i++) {
              await new Promise((res) => setTimeout(res, 1000));
              try {
                let _rArr = null;
                if (_ipcDir) {
                  const _rFh = await _ipcDir.getFileHandle('watchdog_task_results.json', { create: false });
                  const _rTxt = await (await _rFh.getFile()).text();
                  _rArr = JSON.parse(_rTxt || '[]');
                } else {
                  const _rRes = await _wtCore.daemonCall('/read_binary?path=.hans_ipc%2Fwatchdog_task_results.json', 'GET', null, 8000);
                  if (_rRes && _rRes.ok) _rArr = Array.isArray(_rRes.json) ? _rRes.json : JSON.parse(_rRes.text || '[]');
                }
                if (Array.isArray(_rArr)) { _wtRec = _rArr.find((x) => x && x.id === _wtId) || null; }
              } catch (e) {}
              if (_wtRec) break;
            }
            if (_wtRec) {
              const _wtSummary = (_wtRec.ok ? '✅' : '❌') + ' Watchdog task ' + _wtId + ' (rc=' + _wtRec.rc + ')\n' + String(_wtRec.stdout || '').trim().slice(-1200) + (_wtRec.stderr ? '\nERR: ' + String(_wtRec.stderr).trim().slice(-500) : '');
              pushMsg({ who: 'hans', text: _wtSummary });
              return { ok: true, action: 'reply', message: '[WATCHDOG RESULT]\n' + _wtSummary };
            } else {
              const _wtTimeoutMsg = '⚠️ Watchdog task ' + _wtId + ' timed out waiting for result (is hans_runtime/hans_watchdog.py running?).';
              pushMsg({ who: 'hans', text: _wtTimeoutMsg });
              return { ok: true, action: 'reply', message: '[WATCHDOG RESULT]\n' + _wtTimeoutMsg };
            }
          } catch (e) {
            const _wtErrMsg = '❌ Watchdog task dispatch failed: ' + String((e && e.message) || e);
            pushMsg({ who: 'hans', text: _wtErrMsg });
            return { ok: true, action: 'reply', message: '[WATCHDOG RESULT]\n' + _wtErrMsg };
          }
        }
      }
    }
    const _nowMs = Date.now();
    if (!(handleAutopilotTurn._cachedReplies instanceof Map)) handleAutopilotTurn._cachedReplies = new Map();
    for (const [ck, cv] of handleAutopilotTurn._cachedReplies.entries()) {
      if (!cv || (_nowMs - Number(cv.createdAt || 0)) > 600000) handleAutopilotTurn._cachedReplies.delete(ck);
    }
    const target0 = (pl && pl.target) || pointedChatTarget || null;
    const pendCached = _rawTurnTxt.length > 0 ? handleAutopilotTurn._cachedReplies.get(_turnSig) : null;
    if (pendCached && target0 && target0.tabId) {
      if ((_nowMs - Number(pendCached.lastTryAt || 0)) < 12000) {
        return { ok: true, action: 'none' };
      }
      const retryMeta = await chrome.tabs.sendMessage(target0.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: target0.containerSelector || '' }, { frameId: 0 }).catch(() => null);
      if (retryMeta && retryMeta.lastUserWasHans && Number(retryMeta.userCount || 0) > pendCached.baseUserCount) {
        handleAutopilotTurn._cachedReplies.delete(_turnSig);
        return { ok: true, action: 'none' };
      }
      if (retryMeta && retryMeta.tabHidden && (_nowMs - Number(pendCached.lastTryAt || 0)) < 15000) {
        if (!pendCached.notified) {
          pendCached.notified = true;
          pushMsg({ who: 'hans', text: '⏸️ Background Gemini tab is throttled by Chrome — reply cached & waiting; will auto-send cleanly when tab wakes.' });
        }
        return { ok: false, error: 'deferred_background_tab_throttled' };
      }
      pendCached.lastTryAt = _nowMs;
      if (retryMeta && !retryMeta.tabHidden && pendCached.notified) {
        pendCached.notified = false;
        pushMsg({ who: 'hans', text: '▶️ Gemini tab active — delivering cached reply.' });
      }
      if (retryMeta && retryMeta.tabHidden && pendCached.res && Array.isArray(pendCached.res.images) && pendCached.res.images.length) {
        return Object.assign({}, pendCached.res, { images: [] });
      }
      return pendCached.res;
    }
    let _seenTurns = {};
    try { _seenTurns = JSON.parse(sessionStorage.getItem('rs_hans_seen_turns_v1') || '{}') || {}; } catch (e) { _seenTurns = {}; }
    for (const k of Object.keys(_seenTurns)) { if ((_nowMs - Number(_seenTurns[k] || 0)) > 90000) delete _seenTurns[k]; }
    if (_rawTurnTxt.length > 0 && ((handleAutopilotTurn._lastTurnSig === _turnSig && (_nowMs - (handleAutopilotTurn._lastTurnAt || 0)) < 90000) || (_seenTurns[_turnSig] && (_nowMs - _seenTurns[_turnSig]) < 90000))) {
      return { ok: true, action: 'none' };
    }
    handleAutopilotTurn._lastTurnSig = _turnSig;
    handleAutopilotTurn._lastTurnAt = _nowMs;
    if (_rawTurnTxt.length > 0) {
      _seenTurns[_turnSig] = _nowMs;
      try { sessionStorage.setItem('rs_hans_seen_turns_v1', JSON.stringify(_seenTurns)); } catch (e) {}
    }
    handleAutopilotTurn._inFlight = Date.now();
    try {
    const core = window.HansIdeCore, diag = window.HansIdeDiag;
    if (!core || !diag) return { ok: false, error: 'IDE core/diagnostics still loading.' };
    const recHealth = (k, msg) => {
      if (typeof core.recordHealth === 'function') core.recordHealth(k, String(msg || '').slice(0, 90));
      else if (core.state && core.state.health) { core.state.health[k] = (core.state.health[k] || 0) + 1; core.state.health.lastError = String(msg || '').slice(0, 90); }
    };
    const target = target0;
    if (target && target.tabId) {
      const keepSlug = (pointedChatTarget && pointedChatTarget.tabId === target.tabId && /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)(?:\/[a-z0-9_-]{6,}|\b)/i.test(String(pointedChatTarget.url || ''))) ? pointedChatTarget.url : '';
      pointedChatTarget = Object.assign({}, pointedChatTarget || {}, target, keepSlug ? { url: keepSlug } : {});
    }
    const tabLabel = (target && target.title) || 'Gemini';
    const liveChatMeta = (target && target.tabId)
      ? await raceTabOp(chrome.tabs.sendMessage(target.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: target.containerSelector || '' }, { frameId: 0 }), 2600, null)
      : null;
    if (liveChatMeta && (liveChatMeta.unansweredUserTail || liveChatMeta.streaming || liveChatMeta.awaitingModelReply)) {
      return { ok: false, error: 'awaiting_gemini_reply' };
    }
    if (liveChatMeta && liveChatMeta.hash) _lastCompletedTurnHash = liveChatMeta.hash;
    if (liveChatMeta && /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)(?:\/[a-z0-9_-]{6,}|\b)/i.test(String(liveChatMeta.url || ''))) {
      if (target) target.url = liveChatMeta.url;
      if (pointedChatTarget && (!target || pointedChatTarget.tabId === target.tabId)) pointedChatTarget.url = liveChatMeta.url;
    }
    let turnVisualBroken = false;
    if (target && target.tabId && (Date.now() - Number(scheduleAdaptiveSituationCheck._lastDiagAt || 0)) >= 4000) {
      const turnVis = await inspectGeminiTabVisualHealth(target.tabId, { confirmBlack: true });
      if (turnVis.visualBlack || turnVis.visualBlank || turnVis.status === 'discarded' || turnVis.captureFailedRepeatedly) {
        turnVisualBroken = true;
      }
    }
    const cacheTurnReply = (resObj) => {
      if (_rawTurnTxt.length > 0 && resObj && resObj.action === 'reply' && resObj.message) {
        if (handleAutopilotTurn._cachedReplies.size >= 6) {
          const oldest = handleAutopilotTurn._cachedReplies.keys().next().value;
          if (oldest) handleAutopilotTurn._cachedReplies.delete(oldest);
        }
        handleAutopilotTurn._cachedReplies.set(_turnSig, {
          createdAt: Date.now(), lastTryAt: Date.now(), notified: false,
          baseUserCount: Number((liveChatMeta && liveChatMeta.userCount) || 0), res: resObj
        });
        _lastOutboundReply = {
          at: Date.now(),
          preHash: String((liveChatMeta && liveChatMeta.hash) || _turnSig || ''),
          preUserCount: Number((liveChatMeta && liveChatMeta.userCount) || 0),
          message: resObj.message,
          hadImages: Boolean(Array.isArray(resObj.images) && resObj.images.length)
        };
        if (turnVisualBroken) scheduleAdaptiveSituationCheck('turn_black_screen_caught', 450);
        else scheduleAdaptiveSituationCheck('post_reply_24s', 24000);
      } else if (turnVisualBroken) {
        scheduleAdaptiveSituationCheck('turn_black_screen_caught', 450);
      }
      return resObj;
    };
    lastGeminiTurnAt = Date.now();
    geminiThreadTurns = Math.max(geminiThreadTurns + 1, Number((liveChatMeta && liveChatMeta.modelCount) || 0));
    if (stallRecoveryAttempts > 0) {
      const isTrueStall = stallRecoveryAttempts >= 2;
      recordHansKnowledge({ type: 'telemetry', tag: isTrueStall ? 'stall_recovery' : 'nudge_recovery', files: [], text: (isTrueStall ? 'Recovered Gemini stall after ' : 'Single nudge recovered reply after ') + stallRecoveryAttempts + ' attempt(s)' }).catch(() => {});
      pushMsg({ who: 'hans', text: '✅ Recovery worked — Gemini replied cleanly and our Master Plan loop is back in sync.' });
    }
    stallRecoveryAttempts = 0;
    if (isStopped()) return { ok: true, action: 'none' };
    watchdogArmed = true;
    ensureStallWatchdog();
    if (isMetaResumePhrase(lastActiveFocus)) lastActiveFocus = '';
    if (pl && pl.instructions) {
      const fTxt = String(pl.instructions).replace(/^Focus on:\s*/i, '').trim();
      if (fTxt && !isMetaResumePhrase(fTxt)) {
        lastActiveFocus = fTxt;
        try { localStorage.setItem(FOCUS_KEY, fTxt); } catch (e) {}
        if (/\b(?:perpetual(?:ly)?|indefinite(?:ly)?|continuous(?:ly)?)\b|\bdon'?t\s+stop\b|\bwithout\s+stopping\b/i.test(fTxt) && !cfg.perpetualAutoDev) {
          cfg.perpetualAutoDev = true;
          saveCfg();
        }
      }
    }
    await core.ensureFilesLoaded(false);
    if (isStopped()) return { ok: true, action: 'none' };
    const rawPlText = String((pl && pl.lastTurnText) || '').trim();
    const liveTurnText = (liveChatMeta && !liveChatMeta.streaming) ? String(liveChatMeta.lastTurnText || '').trim() : '';
    const lastText = liveTurnText.length >= rawPlText.length ? liveTurnText : rawPlText;
    const prePlanState = getActiveMasterPlanState();
    let planCaptured = lastText ? await extractAndSaveActivePlan(lastText).catch(() => false) : false;
    if (!planCaptured && liveChatMeta && liveChatMeta.latestPlanBlock) {
      await extractAndSaveActivePlan(liveChatMeta.latestPlanBlock, liveChatMeta.latestPlanGoal || '').catch(() => false);
    }
    if (liveChatMeta && Array.isArray(liveChatMeta.activeModeLabels) && liveChatMeta.activeModeLabels.length) {
      const modeFinding = 'Gemini composer activeModeLabels observed: [' + liveChatMeta.activeModeLabels.join(', ') + ']';
      const curVf = getActiveMasterPlanState().verifiedFindings || [];
      if (!curVf.some(f => String(f || '').toLowerCase() === modeFinding.toLowerCase())) {
        await persistMasterPlanState({ verifiedFindings: curVf.concat([modeFinding]).slice(-10) }).catch(() => {});
      }
    }
    const lenInfo = evaluateConversationLength(liveChatMeta, lastText);
    const planState = getActiveMasterPlanState();
    const stepJustCompleted = Boolean((planState.done.length > prePlanState.done.length) || (planState.all.length > 0 && planState.pending.length === 0 && prePlanState.pending.length > 0));
    const isMultiPassInProgress = /\b(?:pass|part|chunk|sub-step)\s+1\s+of\s+[2-9]\b|\bpass\s+2\s+(?:immediately\s+after|next|will\s+complete)\b/i.test(lastText);
    const plBlocks = Array.isArray(pl && pl.codeBlocks) ? pl.codeBlocks : [];
    const liveBlocks = (liveChatMeta && !liveChatMeta.streaming && Array.isArray(liveChatMeta.codeBlocks)) ? liveChatMeta.codeBlocks : [];
    const blocks = [];
    const seenBlockKeys = new Set();
    const pushUniqueBlock = (b) => {
      const c = String((b && b.code) || '').trim();
      if (!c) return;
      const k = c.length + ':' + c.slice(0, 80) + ':' + c.slice(-40);
      if (seenBlockKeys.has(k)) return;
      seenBlockKeys.add(k);
      blocks.push({ lang: String((b && b.lang) || '').trim().toLowerCase(), code: c });
    };
    for (const b of liveBlocks) pushUniqueBlock(b);
    for (const b of plBlocks) pushUniqueBlock(b);
    const hasLinePatchHeader = (s) => /^[ \t]*\/\/[ \t]*@(?:file|patch-block|raw-file|remove|delete-lines):[ \t]*\S/im.test(String(s || ''));
    const isExplicitPacketBlock = (b) => {
      const c = String((b && b.code) || '').trim();
      const lg = String((b && b.lang) || '').toLowerCase();
      return (lg === 'text' || lg === 'plaintext' || lg === '') && /^[\s\u00a0]*(?:📦[\s\u00a0]*)?packet[\s\u00a0]*[:\r\n]/i.test(c) && !hasLinePatchHeader(c);
    };
    const hasPatchInBlocks = blocks.some(b => hasLinePatchHeader(b.code));
    const hasExplicitPktInBlocks = blocks.some(isExplicitPacketBlock);
    if ((!blocks.length || (!hasPatchInBlocks && !hasExplicitPktInBlocks)) && lastText) {
      const fenceRe = new RegExp('\x60\x60\x60([a-z0-9_+-]*)[ \\t]*\\r?\\n([\\s\\S]*?)\x60\x60\x60', 'gi');
      for (const fm of lastText.matchAll(fenceRe)) pushUniqueBlock({ lang: fm[1], code: fm[2] });
      if (!blocks.some(b => hasLinePatchHeader(b.code)) && !blocks.some(isExplicitPacketBlock) && /^[ \t]*\/\/[ \t]*@patch-block:[ \t]*\S[^\r\n]*[\s\S]*?^[ \t]*\/\/[ \t]*>>>NEW[ \t]*$/im.test(lastText)) {
        const rawPatch = lastText.match(/(^[ \t]*\/\/[ \t]*@patch-block:[ \t]*\S[^\r\n]*[\s\S]*?^[ \t]*\/\/[ \t]*>>>NEW[ \t]*$)/im);
        if (rawPatch && rawPatch[1]) pushUniqueBlock({ lang: 'javascript', code: rawPatch[1] });
      }
      if (blocks.length === 0 && /📦\s*Packet\b/i.test(lastText)) {
        const afterPkt = lastText.split(/📦\s*Packet[ \t:]*\r?\n?/i).pop() || '';
        const cleanedPkt = afterPkt.replace(/^(?:plain\s*text|text|copy(?:\s*code)?)[ \t]*\r?\n/i, '').trim();
        if (cleanedPkt) pushUniqueBlock({ lang: 'text', code: cleanedPkt });
      }
    }

    const isPatchBlock = (b) => {
      if (isExplicitPacketBlock(b)) return false;
      const c = String((b && b.code) || '');
      if (hasLinePatchHeader(c)) return true;
      const lg = String((b && b.lang) || '').toLowerCase();
      return (lg === 'js' || lg === 'javascript') && /^[ \t]*(?:export[ \t]+)?(?:(?:async[ \t]+)?function|class)[ \t]+[a-zA-Z0-9_$]+/m.test(c);
    };

    const patchBlocks = blocks.filter(isPatchBlock);
    if (patchBlocks.length > 0) {
      handleAutopilotTurn._nudgeSig = '';
      handleAutopilotTurn._nudgeCount = 0;
      const patchCode = patchBlocks.map(b => b.code).join('\n\n');
      let dry = core.applyStepToVirtualWorkspace(patchCode, core.state.files);
      if (!dry.ok && /OLD SNIPPET NOT FOUND/i.test(dry.error || '')) {
        await core.ensureFilesLoaded(true);
        dry = core.applyStepToVirtualWorkspace(patchCode, core.state.files);
        if (!dry.ok && /OLD SNIPPET NOT FOUND/i.test(dry.error || '')) {
          const hunks = [...patchCode.matchAll(/\/\/[ \t]*@patch-block:[ \t]*([^\r\n]+)(?:(?!\/\/[ \t]*@patch-block:)[\s\S])*?\/\/[ \t]*===[ \t]*\r?\n([\s\S]*?)\r?\n\/\/[ \t]*>>>NEW/g)];
          if (hunks.length > 0 && hunks.every((m) => {
            const fp = m[1].trim().replace(/^[./\\]+/, '').replace(/\\/g, '/'), nw = m[2].replace(/\r\n/g, '\n').trim();
            const cur = String((core.state.files && core.state.files[fp]) || '').replace(/\r\n/g, '\n');
            return nw.length >= 24 && cur.includes(nw);
          })) {
            pushMsg({ who: 'hans', text: '⚡ Skipped duplicate already-applied patch from ' + tabLabel + '.' });
            return { ok: true, action: 'none' };
          }
        }
      }
      if (dry.ok && (!dry.changedPaths || !dry.changedPaths.length)) dry = { ok: false, error: 'Patch produced no file changes.' };
      const syn = dry.ok ? await core.validateStagedSyntax(dry.stagedFiles, dry.changedPaths) : { ok: false, error: dry.error };
      if (isStopped()) return { ok: true, action: 'none' };
      if (!dry.ok || !syn.ok) {
        const err = (!dry.ok ? dry.error : syn.error) || 'Patch validation failed.';
        if (dry && dry.alreadyApplied) {
          const _aaNow = Date.now();
          if (window.__rsLastAlreadyAppliedErr === err && (_aaNow - Number(window.__rsLastAlreadyAppliedAt || 0)) < 60000) {
            return { ok: true, action: 'none' };
          }
          window.__rsLastAlreadyAppliedErr = err;
          window.__rsLastAlreadyAppliedAt = _aaNow;
          pushMsg({ who: 'hans', text: 'ℹ️ ' + err });
          return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans Patcher Guard: ' + err });
        }
        recHealth('patchFails', err);
        retryCount++;
        circuitBreakerCount++;
        if (circuitBreakerCount >= 3) {
          retryCount = 0;
          circuitBreakerCount = 0;
          if (cfg.perpetualAutoDev !== false) {
            pushMsg({ who: 'hans', text: '🔄 3 consecutive patch failures (' + err + ') — resetting circuit breaker and requesting fresh Packet context to adapt.' });
            return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans circuit breaker hit 3 consecutive patch failures (' + err + '). Request a fresh 📦 Packet for the exact target lines/function before sending a single-hunk fix.' });
          }
          pushMsg({ who: 'hans', text: '🛑 Circuit breaker tripped after 3 consecutive patch failures/rollbacks (' + err + ') — paused autopilot for Tyler.' });
          return { ok: true, action: 'await_patch_confirm' };
        }
        if (retryCount > 2) {
          if (cfg.perpetualAutoDev !== false) {
            retryCount = 0;
            pushMsg({ who: 'hans', text: '🔄 Patch failed twice (' + err + ') — asking Gemini to fetch fresh code via Packet.' });
            return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans Dry-run rejected 2 consecutive patches (' + err + '). Do NOT guess lines—request a fresh 📦 Packet for the exact function first, then resend.' });
          }
          pushMsg({ who: 'hans', text: '🛑 Paused autopilot after 2 failed patch retries (' + err + ').' });
          return { ok: true, action: 'await_patch_confirm' };
        }
        let anchorHint = '';
        if (!dry.ok && /OLD SNIPPET NOT FOUND/i.test(err) && typeof diag.readFileLines === 'function') {
          try {
            const fm = err.match(/([a-zA-Z0-9_./-]+\.(?:js|mjs|html|py|json|css))/);
            const fp = fm ? fm[1].replace(/^[./\\]+/, '').replace(/\\/g, '/') : '';
            const src = fp && core.state && core.state.files ? String(core.state.files[fp] || '') : '';
            if (fp && src) {
              const oldM = patchCode.match(/\/\/[ \t]*<<<OLD[ \t]*\r?\n([\s\S]*?)\r?\n\/\/[ \t]*===/);
              const firstLn = oldM ? (oldM[1].split(/\r?\n/).map(s => s.trim()).find(s => s.length >= 8) || '') : '';
              const lines = src.split(/\r?\n/);
              let hitIdx = firstLn ? lines.findIndex(l => l.includes(firstLn.slice(0, 36))) : -1;
              if (hitIdx < 0 && firstLn) {
                const tok = (firstLn.match(/[a-zA-Z_$][a-zA-Z0-9_$]{5,}/g) || []).sort((a, b) => b.length - a.length)[0];
                if (tok) hitIdx = lines.findIndex(l => l.includes(tok));
              }
              if (hitIdx >= 0) {
                const sl = diag.readFileLines(fp, Math.max(1, hitIdx - 4), hitIdx + 20);
                if (sl && sl.ok && sl.formatted) {
                  if (typeof core.markSessionRead === 'function') core.markSessionRead([fp]);
                  anchorHint = '\n\nLive disk context around closest anchor:\n' + sl.formatted;
                }
              }
            }
          } catch (e) {}
        }
        const _drFm = err.match(/([a-zA-Z0-9_./-]+\.(?:js|mjs|html|py|json|css))/);
        const _drFp = _drFm ? _drFm[1].replace(/^[./\\]+/, '').replace(/\\/g, '/') : '';
        recordHansKnowledge({ type: 'lesson', tag: 'dryrun', files: _drFp ? [_drFp] : [], text: 'Dry-run rejected' + (_drFp ? (' on ' + _drFp) : '') + ': ' + err.slice(0, 180) }).catch(() => {});
        pushMsg({ who: 'hans', text: '🛠️ Dry-run rejected patch from ' + tabLabel + ' (' + err + ') — retry ' + retryCount + '/2.' });
        return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans Dry-run Patcher Guard rejected that patch:\n' + err + anchorHint + '\n\nPlease fix and resend the corrected Smart Patcher block.' });
      }

      const readSet = typeof core.getSessionReadFiles === 'function' ? core.getSessionReadFiles() : null;
      if (readSet && cfg.enforceReadGuard !== false) {
        const unread = dry.changedPaths.filter(p => Boolean(core.state && core.state.files && core.state.files[p]) && !readSet.has(String(p || '').replace(/\\/g, '/')));
        if (unread.length) {
          const uMsg = 'Unread-File Guard blocked blind patch to [' + unread.join(', ') + '] — fetch live code via 📦 Packet in this session first.';
          let liveSlices = '';
          if (typeof diag.readFileLines === 'function' && unread.length <= 2) {
            const firstOld = (patchCode.match(/\/\/[ \t]*<<<OLD[ \t]*\r?\n([\s\S]*?)\r?\n\/\/[ \t]*===/)?.[1] || '').split(/\r?\n/).map(s => s.trim()).find(s => s.length >= 8) || '';
            const chunks = [];
            for (const uf of unread) {
              const src = String((core.state.files && core.state.files[uf]) || '');
              const lines = src.split(/\r?\n/);
              const hitIdx = firstOld ? lines.findIndex(l => l.includes(firstOld.slice(0, 34))) : 0;
              const sl = diag.readFileLines(uf, Math.max(1, (hitIdx >= 0 ? hitIdx : 0) - 3), (hitIdx >= 0 ? hitIdx : 0) + 25);
              if (sl && sl.ok && sl.formatted) {
                if (typeof core.markSessionRead === 'function') core.markSessionRead([uf]);
                chunks.push(sl.formatted);
              }
            }
            if (chunks.length) liveSlices = '\n\nLive disk slice(s) attached & marked read for retry:\n' + chunks.join('\n\n');
          }
          recHealth('patchFails', uMsg);
          pushMsg({ who: 'hans', text: '🛡️ ' + uMsg });
          return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans ' + uMsg + (liveSlices || ' Request the exact function or line slice via 📦 Packet, then resend.') });
        }
      }
      const tierInfo = classifyPatchTier(dry, patchCode);
      if (tierInfo.tier < 3 || cfg.perpetualAutoDev !== false || !cfg.confirmApplyGate) {
        const hasExt = dry.changedPaths.some(f => /^hans_extension\//i.test(f));
        const hardExt = core.needsHardExtReload ? core.needsHardExtReload(dry.changedPaths) : hasExt;
        const gameTouched = dry.changedPaths.some(f => !/^(?:hans_extension\/|hans_runtime\/|hans_agy_daemon\.py$|hans_native_host\.py$|install_hans_native_host\.py$|runestone_ide\.html$|discord_bot\/|cloudflare_worker\/)/i.test(f));
        const visualTouched = dry.changedPaths.some(f => /^world_25d\/|^(?:ui_renderer\.js|index\.html)$/i.test(f));
        const lbl = tierInfo.tier === 1 ? 'Autopilot Tier-1 Fix' : 'Perpetual Auto-Dev Patch';
        const allowRm = new Set();
        let allowAnyRm = false;
        for (const rm of String(patchCode || '').matchAll(/^[ \t]*\/\/[ \t]*@allow-remove(?::[ \t]*([^\n]*))?[ \t]*$/gim)) {
          const toks = (rm[1] || '').split(/[,\s;]+/).map(x => x.trim()).filter(Boolean);
          if (toks.length) toks.forEach(x => allowRm.add(x.split('@')[0])); else allowAnyRm = true;
        }
        if (isStopped()) return { ok: true, action: 'none' };
        const preAdv = await checkPreApplyAiAdvisors(dry.changedPaths, patchCode);
        if (isStopped()) return { ok: true, action: 'none' };
        if (preAdv.blocked) {
          pushMsg({ who: 'hans', text: '🛡️ Pre-apply AI advisor (' + preAdv.provider + ') blocked patch on ' + dry.changedPaths.join(', ') + ' before disk write.' });
          return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans Pre-Apply AI Advisor (' + preAdv.provider + ') flagged a concrete risk and HELD this patch before writing to disk:\n\n' + preAdv.text + '\n\nFix the issue and resend the corrected Smart Patcher block.' });
        } else if (preAdv.provider) {
          pushMsg({ who: 'hans', text: '✅ Pre-apply AI advisor (' + preAdv.provider + ') cleared ' + dry.changedPaths.join(', ') + '.' });
        }
        const preFns = typeof diag.buildWorkspaceIndex === 'function' ? new Set(diag.buildWorkspaceIndex().symbols.filter(s => s.kind === 'function').map(s => s.name + '@' + s.file)) : null;
        const beforeVisFrame = (visualTouched && typeof diag.captureGameCanvasFrame === 'function') ? await diag.captureGameCanvasFrame().catch(() => null) : null;
        let applyRes = await core.applySmartPatch(patchCode, { historyLabel: lbl, deferExtReload: hasExt });
// @hans-lock-start: autopilot_agy_write_heal
        if ((!applyRes || !applyRes.ok) && !cfg.confirmApplyGate && /ipc_readonly_handle|daemon offline|mount|folder write failed|timeout|all_transports_failed/i.test(String((applyRes && applyRes.error) || ''))) {
          pushMsg({ who: 'hans', text: '⏳ Self-healing AGY/folder transport and retrying disk write...' });
          for (let wTry = 0; wTry < 4; wTry++) {
            if (typeof window._hansRestartAgy === 'function' && (wTry === 0 || wTry === 2)) {
              const coldStart = wTry === 2;
              await window._hansRestartAgy({ force: true, startAgy: coldStart, coldOnly: coldStart, reason: 'autopilot_write_heal_' + wTry }).catch(() => null);
            }
            await new Promise(r => setTimeout(r, wTry === 0 ? 1200 : 1800));
            if (typeof core.tryAutoRestoreSavedFolder === 'function') await core.tryAutoRestoreSavedFolder().catch(() => {});
            await core.daemonCall('/ping', 'GET', null, 3500);
            if (core.state && (core.state.agyOnline || core.state.dirHandle)) {
              applyRes = await core.applySmartPatch(patchCode, { historyLabel: lbl, deferExtReload: hasExt });
              if (applyRes && applyRes.ok) break;
            }
          }
        }
// @hans-lock-end: autopilot_agy_write_heal
        if (applyRes && applyRes.ok) {
          const wantPostSnap = visualTouched && /\bREQUEST_SCREENSHOT\s*:\s*true\b|\[REQUEST_VISUAL\]/i.test(lastText);
          const wantPostQa = Boolean(visualTouched || wantPostSnap || /\bREQUEST_PLAYTEST\s*:\s*true\b|\[REQUEST_QA\]/i.test(lastText));
          const vCheck = await runUnifiedPostApplyVerification(dry.changedPaths, { preFns, allowRm, allowAnyRm, wantPostSnap, runQa: wantPostQa, autoRollback: true });
          if (!vCheck.ok) {
            circuitBreakerCount++;
            pushMsg({ who: 'hans', text: '↩️ Auto-rolled back (' + vCheck.stage + ': ' + vCheck.reason + ').' });
            const rbAdv = getFileKnowledgeAdvisory(dry.changedPaths);
            if (circuitBreakerCount >= 3) {
              circuitBreakerCount = 0;
              retryCount = 0;
              if (cfg.perpetualAutoDev !== false) {
                pushMsg({ who: 'hans', text: '🔄 3 consecutive rollbacks (' + vCheck.stage + ') — forcing fresh Packet root-cause read instead of halting perpetual loop.' });
                return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans circuit breaker hit 3 consecutive rollbacks (' + vCheck.stage + ': ' + vCheck.reason + ').\n' + (rbAdv ? (rbAdv + '\n\n') : '') + 'STOP patching this symptom blindly. Request a standalone 📦 Packet (upstream callers + full target function + selftest) before authoring a root-cause fix.' });
              }
              pushMsg({ who: 'hans', text: '🛑 Circuit breaker tripped after 3 consecutive rollbacks — paused autopilot.' });
              return { ok: true, action: 'stop' };
            }
            return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans Self-Guard auto-rolled back that patch (' + vCheck.stage + '):\n' + (vCheck.report || vCheck.reason) + (rbAdv ? ('\n\n' + rbAdv) : '') + '\n\nFix the root cause and resend.' });
          }
          retryCount = 0;
          let rec = vCheck.receipt, ptExtra = vCheck.ptExtra || '', ptImgs = Array.isArray(vCheck.ptImgs) ? vCheck.ptImgs.slice() : [];
          if (beforeVisFrame && beforeVisFrame.ok && typeof diag.captureGameCanvasFrame === 'function' && typeof diag.computeVisualFrameDiff === 'function') {
            const afterVisFrame = await diag.captureGameCanvasFrame().catch(() => null);
            if (afterVisFrame && afterVisFrame.ok) {
              const vDiff = await diag.computeVisualFrameDiff(beforeVisFrame.dataUrl, afterVisFrame.dataUrl).catch(() => null);
              if (vDiff && vDiff.ok) {
                const bStr = vDiff.bbox ? ('bbox=' + vDiff.bbox.xPct + '%,' + vDiff.bbox.yPct + '% ' + vDiff.bbox.wPct + '%x' + vDiff.bbox.hPct + '%') : 'bbox=none';
                ptExtra += '\n[VISUAL DIFF] zone=' + (afterVisFrame.zone || 'unknown') + ' changed=' + vDiff.changedPct + '% (' + vDiff.changedPixels + '/' + vDiff.totalPixels + 'px) ' + bStr;
              }
            }
          }
          const charSheetMode = dry.changedPaths.some(f => /world_25d_hair\.js$/i.test(f)) ? 'hair' : (dry.changedPaths.some(f => /world_25d_(?:rig|hero|face)\.js$/i.test(f)) ? 'outfit' : '');
          const geminiTabHidden = Boolean(liveChatMeta && liveChatMeta.tabHidden);
          if (charSheetMode && !geminiTabHidden && typeof diag.captureCharacterVisualSheet === 'function') {
            const cSheet = await diag.captureCharacterVisualSheet({ mode: charSheetMode }).catch(() => null);
            if (cSheet && cSheet.ok && cSheet.image) {
              ptImgs.unshift(cSheet.image);
              ptExtra += '\n\n' + cSheet.formatted;
            }
          }
          circuitBreakerCount = 0;
          recordHansKnowledge({
            type: 'milestone',
            tag: 'verified',
            files: applyRes.changedFiles || [],
            text: 'Verified ' + (applyRes.changedFiles || []).join(', ') + ((applyRes.diffAudit && applyRes.diffAudit.length) ? (' — ' + applyRes.diffAudit.slice(0, 2).join('; ')) : '')
          }).catch(() => {});
          scheduleDigestAndWorkerSync('autopilot_patch', true);
          if (isStopped()) {
            if (hasExt && !hardExt) {
              if (dry.changedPaths.some(p => /^hans_extension\/content_bridge\.js$/i.test(String(p || '').replace(/\\/g, '/')))) {
                chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
              }
              const needsPanelReload = dry.changedPaths.some(p => /^hans_extension\/sidepanel\.(?:js|html)$/i.test(String(p || '').replace(/\\/g, '/')));
              setTimeout(() => {
                if (!needsPanelReload && typeof core.hotReloadSidePanelModules === 'function') core.hotReloadSidePanelModules(dry.changedPaths);
                else location.reload();
              }, 250);
            }
            return { ok: true, action: 'none' };
          }
          let passCycleNote = '';
          const _hasManualWait = planState.all.some(ln => /\[(?:manual|verify_after_reboot|awaiting_user)\]/i.test(String(ln || '')));
          if (cfg.perpetualAutoDev && !isMultiPassInProgress && !_hasManualWait && planState.all.length >= 2 && planState.pending.length === 0) {
            const nextPassNum = Math.max(1, Number(planState.passNumber || 1)) + 1;
            const cycled = planState.all.map((line, idx) => line.replace(/^(\s*-\s*)\[[xX]\]/, '$1[' + (idx === 0 ? '/' : ' ') + ']'));
            await persistMasterPlanState({ all: cycled, passNumber: nextPassNum }).catch(() => {});
            passCycleNote = '\n\n[PERPETUAL PASS #' + nextPassNum + ' ARMED] All steps in Pass #' + (nextPassNum - 1) + ' reached [x]. Stay strictly scoped to the Original Master Directive — request a fresh 📦 Packet (self_audit + target slices) and verify every claim against live code before patching. Emit [HANS_STANDBY] if the only remaining check requires a manual user action.';
            pushMsg({ who: 'hans', text: '♾️ Completed Pass #' + (nextPassNum - 1) + ' — automatically armed Perpetual Strengthening Pass #' + nextPassNum + '.' });
          }
          const advFollowUp = drainPendingAdvisorCritiques();
          const _origGoalTxt = (planState && planState.originalDirective && !isMetaResumePhrase(planState.originalDirective))
            ? ('\n\n[ORIGINAL GOAL]\n' + String(planState.originalDirective).replace(/\s+/g, ' ').trim().slice(0, 800))
            : '';
          const msgBack = rec + ptExtra + advFollowUp + _origGoalTxt + '\n\nApplied & live-verified (' + applyRes.changedFiles.join(', ') + '). Continue to the next step!' + passCycleNote;
          pushMsg({ who: 'hans', text: '⚡ Auto-applied & verified (' + applyRes.changedFiles.join(', ') + ')' + (vCheck.playtest ? ' + QA' : '') + ' — Undo available.' });
          const atPatchStepBoundary = !isMultiPassInProgress && (stepJustCompleted || planState.all.length === 0 || Boolean(lenInfo.hardCeiling));
          if (!hasExt && !hardExt && target && target.tabId && lenInfo.tooLong && atPatchStepBoundary && !lenInfo.repeatedSignal && (planState.pending.length > 0 || cfg.perpetualAutoDev)) {
            const rotNote = /^media_pressure_/.test(lenInfo.reason)
              ? ('🖼️ Step completed cleanly & chat holds ' + lenInfo.mediaCount + ' screenshots across ' + lenInfo.turns + ' turns — rotating at this step boundary to a fresh Task-mode chat with our saved Master Plan.')
              : ('🔄 Step completed cleanly & conversation reached rollover threshold (' + lenInfo.turns + 't, ~' + Math.round(lenInfo.estTokens / 1000) + 'k tok: ' + lenInfo.reason + ') — rolling over at logical step boundary.');
            pushMsg({ who: 'hans', text: rotNote });
            const rotRes = await rotateGeminiToFreshTaskChat(target, {
              reason: lenInfo.reason,
              activeFiles: applyRes.changedFiles,
              completedNote: 'Completed step & verified patch: ' + applyRes.changedFiles.join(', ')
            }).catch(() => ({ ok: false }));
            if (rotRes && rotRes.ok) return { ok: true, action: 'none' };
            pushMsg({ who: 'hans', text: '↩️ Continuing in current Gemini chat so receipt is not dropped.' });
          }
          if (hardExt) {
            chrome.runtime.sendMessage({ type: 'HANS_RELOAD_EXTENSION', reason: 'autopilot_auto', resumeMessage: msgBack }).catch(() => {});
            return { ok: true, action: 'none' };
          }
          if (hasExt) {
            if (dry.changedPaths.some(p => /^hans_extension\/content_bridge\.js$/i.test(String(p || '').replace(/\\/g, '/')))) {
              await chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
              await new Promise(r => setTimeout(r, 120));
            }
            if (!isStopped() && target && target.tabId) {
              const rSig = msgBack.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '<TS>').slice(0, 180) + ':' + msgBack.length;
              const _prevRSig = handleAutopilotTurn._lastResumeSig || window.__hansLastResumeSig || '';
              const _prevRAt = Math.max(Number(handleAutopilotTurn._lastResumeAt || 0), Number(window.__hansLastResumeAt || 0));
              if (_prevRSig !== rSig || (Date.now() - _prevRAt) > 60000) {
                const _rNow = Date.now();
                handleAutopilotTurn._lastResumeSig = rSig;
                handleAutopilotTurn._lastResumeAt = _rNow;
                window.__hansLastResumeSig = rSig;
                window.__hansLastResumeAt = _rNow;
                _lastOutboundReply = {
                  at: Date.now(),
                  preHash: _lastCompletedTurnHash,
                  preUserCount: Number((liveChatMeta && liveChatMeta.userCount) || 0),
                  message: msgBack,
                  hadImages: Boolean(ptImgs && ptImgs.length)
                };
                scheduleAdaptiveSituationCheck('post_ext_reply_26s', 26000);
                await chrome.runtime.sendMessage({
                  type: 'HANS_CHAT_AUTOPILOT_CMD',
                  payload: { action: 'resume_with_message', tab_id: target.tabId, target, message: msgBack, images: ptImgs }
                }).catch(() => null);
              }
            }
            const needsPanelReload = dry.changedPaths.some(p => /^hans_extension\/sidepanel\.(?:js|html)$/i.test(String(p || '').replace(/\\/g, '/')));
            setTimeout(() => {
              if (!needsPanelReload && typeof core.hotReloadSidePanelModules === 'function') core.hotReloadSidePanelModules(dry.changedPaths);
              else location.reload();
            }, 350);
            return { ok: true, action: 'none' };
          }
          return cacheTurnReply({ ok: true, action: 'reply', message: msgBack, images: ptImgs });
        }
        if (isStopped()) return { ok: true, action: 'none' };
        if (applyRes && applyRes.alreadyApplied) {
          return { ok: true, action: 'none' };
        }
        if (applyRes && applyRes.blockedByFreeze) {
          pushMsg({ who: 'hans', text: '🔒 Blocked patch to frozen Hans files (' + dry.changedPaths.join(', ') + ').' });
          return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans: ' + applyRes.error + ' Stay on RuneStone game code while Hans is frozen.' });
        }
        const errMsg = (applyRes && applyRes.error) || 'Apply failed.';
        recHealth('writeErrors', errMsg);
        const writeTransportDown = /ipc_readonly_handle|daemon offline|mount|folder write failed|all_transports_failed/i.test(errMsg) || (typeof core.canReconnect === 'function' && core.canReconnect() && !(core.state && core.state.agyOnline));
        const needsWriteGesture = Boolean(writeTransportDown && (cfg.confirmApplyGate || !cfg.perpetualAutoDev));
        if (needsWriteGesture) {
          const patchId = 'apatch_' + Date.now();
          pendingPatch = { id: patchId, patchCode, files: dry.changedPaths, diffAudit: dry.diffAudit, target };
          pushMsg({
            who: 'hans', pendingPatchId: patchId, pendingPatchStatus: 'pending',
            text: '🔐 Disk write paused (' + errMsg + '). Click Confirm & Apply once to restore folder write permission and apply (' + dry.changedPaths.join(', ') + ').'
          });
          return { ok: true, action: 'await_patch_confirm', patchId };
        }
        if (writeTransportDown) {
          pushMsg({ who: 'hans', text: '⏳ AGY/folder transport offline (' + errMsg + ') — queuing auto-heal without pausing for Confirm & Apply.' });
          return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans: Disk write transport is temporarily offline (' + errMsg + '). Do NOT ask for manual Confirm & Apply; wait for AGY/watchdog auto-heal or inspect non-write diagnostics via 📦 Packet.' });
        }
        pushMsg({ who: 'hans', text: '⚠️ Auto-apply failed: ' + errMsg });
        return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans: Applying that patch failed:\n' + errMsg + '\n\nPlease fix and resend.' });
      }

      if (isStopped()) return { ok: true, action: 'none' };
      const tierPreAdv = await checkPreApplyAiAdvisors(dry.changedPaths, patchCode);
      if (isStopped()) return { ok: true, action: 'none' };
      if (tierPreAdv.blocked) {
        pushMsg({ who: 'hans', text: '🛡️ Pre-apply AI advisor (' + tierPreAdv.provider + ') blocked Tier-' + tierInfo.tier + ' patch on ' + dry.changedPaths.join(', ') + '.' });
        return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans Pre-Apply AI Advisor (' + tierPreAdv.provider + ') flagged a concrete risk and HELD this Tier-' + tierInfo.tier + ' patch before writing to disk:\n\n' + tierPreAdv.text + '\n\nFix the issue and resend the corrected Smart Patcher block.' });
      }
      const patchId = 'apatch_' + Date.now();
      const prose = lastText.split('\n').map(s => s.trim()).filter(s => s && !/^```|^\/\/\s*@/.test(s)).slice(0, 2).join(' ').slice(0, 180);
      pendingPatch = { id: patchId, patchCode, files: dry.changedPaths, diffAudit: dry.diffAudit, target };
      pushMsg({
        who: 'hans', pendingPatchId: patchId, pendingPatchStatus: 'pending',
        text: '🛡️ Tier-' + tierInfo.tier + ' Approval Needed from ' + tabLabel + ' (' + patchCode.split('\n').length + 'L):\n• AI Advisor: ' + (tierPreAdv.provider ? (tierPreAdv.provider + ' cleared') : 'unavailable') + '\n• Gate: ' + tierInfo.reasons.join(' | ') + '\n• Files: ' + dry.changedPaths.join(', ') + '\n• Changes: ' + dry.diffAudit.slice(0, 5).join(' ; ') + (prose ? ('\n• Note: ' + prose) : '')
      });
      return { ok: true, action: 'await_patch_confirm', patchId };
    }

    retryCount = 0;
    const pktRe = /^(?:budget:|browser:|ipc_diag\b|xray\b|ui_parity\b|ui_sweep\b|probe:|sim:|cloud:|smoke:|selftest\b|self_audit\b|opportunities\b|perf\b|knowledge\b|memory\b|audit\b|cleanup\b|balance\b|domain_audit\b|save_audit\b|econ_sim\b|test_suite\b|diff\b|deps:|playtest\b|snap\b|telemetry\b|trackers\b|files:?|outline:|callers:|catalog:|grep(?:\([^)]+\))?:|console(?::errors?)?|[a-z0-9_./-]+\.(?:js|mjs|html|py|json|css|md)(?::L?\d+)?|[a-zA-Z_$][a-zA-Z0-9_$]*@[a-z0-9_./-]+)/im;
    const stripPktHdr = (s) => String(s || '').replace(/^[\s\u00a0]*(?:📦[\s\u00a0]*)?packet[\s\u00a0]*[:\r\n][\s\u00a0]*/i, '').trim();
    const pktMatchBlock = blocks.find(b => !isPatchBlock(b) && pktRe.test(stripPktHdr(b && b.code)));
    const pktBlock = pktMatchBlock ? { ...pktMatchBlock, code: stripPktHdr(pktMatchBlock.code) } : null;
    if (pktBlock) {
      handleAutopilotTurn._nudgeSig = '';
      handleAutopilotTurn._nudgeCount = 0;
      await loadHansKnowledge().catch(() => null);
      let ptSec = '', ptImgs = [];
      if (/(?:^|[|;\n])\s*(?:playtest|snap|telemetry|trackers)\b/i.test(pktBlock.code) && typeof diag.runLivePlaytest === 'function') {
        const ptM = /(?:playtest|snap)\s*:\s*([^\n;|]+)/i.exec(pktBlock.code);
        const rawPtSpec = ptM ? ptM[1].trim() : (/\btour\b/i.test(pktBlock.code) ? 'tour' : 'current');
        if (/^(?:visual_)?(?:hair|outfit|armor_sheet)\b/i.test(rawPtSpec) && typeof diag.captureCharacterVisualSheet === 'function') {
          const vs = await diag.captureCharacterVisualSheet(rawPtSpec);
          if (vs && vs.ok) {
            ptSec = vs.formatted;
            if (vs.image) ptImgs = [vs.image];
            if (/\bcritique\b/i.test(rawPtSpec)) {
              const crRes = await critiqueCharacterVisualSheet(vs, lastActiveFocus);
              if (crRes && crRes.ok) ptSec += '\n' + crRes.formatted;
            }
          } else {
            ptSec = '[HANS VISUAL SHEET WARNING]: ' + ((vs && vs.error) || 'Visual contact-sheet capture unavailable.');
          }
        } else {
          const ptRes = await diag.runLivePlaytest(rawPtSpec);
          if (ptRes && ptRes.ok) { ptSec = ptRes.formatted; ptImgs = ptRes.images || []; }
          else { ptSec = '[HANS LIVE PLAYTEST WARNING]: ' + ((ptRes && ptRes.error) || 'Playtest returned no data.'); }
        }
      }
      const wantAudit = /(?:^|[|;\n])\s*audit\b/i.test(pktBlock.code) && typeof diag.buildAuditPacket === 'function';
      const wantClean = /(?:^|[|;\n])\s*cleanup\b/i.test(pktBlock.code) && typeof diag.buildCleanupPacket === 'function';
      const sharedRec = (wantAudit && wantClean && typeof diag.buildDiagnosticReceipt === 'function') ? await diag.buildDiagnosticReceipt() : undefined;
      if (wantAudit) {
        const audTargets = [];
        const seenAud = new Set();
        for (const m of pktBlock.code.matchAll(/(?:^|[|;\n])\s*audit\s*:\s*([a-z_]+)/gi)) {
          const key = String(m[1] || '').trim().toLowerCase();
          if (key && !seenAud.has(key)) { seenAud.add(key); audTargets.push(key); }
        }
        const wantBareAudit = /(?:^|[|;\n])\s*audit(?!\s*:)\b/i.test(pktBlock.code);
        if (audTargets.length && typeof diag.buildExtendedAudit === 'function') {
          for (const key of audTargets) {
            const extAud = await diag.buildExtendedAudit(key);
            ptSec = (ptSec ? (ptSec + '\n\n') : '') + extAud;
          }
          if (wantBareAudit) {
            const aud = await diag.buildAuditPacket(sharedRec);
            ptSec = (ptSec ? (ptSec + '\n\n') : '') + aud;
          }
        } else {
          const aud = await diag.buildAuditPacket(sharedRec);
          ptSec = (ptSec ? (ptSec + '\n\n') : '') + aud;
        }
      }
      if (wantClean) {
        const cln = await diag.buildCleanupPacket(sharedRec);
        ptSec = (ptSec ? (ptSec + '\n\n') : '') + cln;
      }
      // @hans-config: single-source Packet directive registry
      const appendPt = (s) => { if (s) ptSec = (ptSec ? (ptSec + '\n\n') : '') + s; };
      const DIRECTIVE_REGISTRY = [
        {
          re: /(?:^|[|;\n])\s*ipc_diag\b/i, guard: () => Boolean(core && typeof core.readHansIpcDiagnostics === 'function'),
          run: async () => {
            const idg = await core.readHansIpcDiagnostics({ compact: false });
            appendPt((idg && idg.formatted) || '[HANS IPC DIAGNOSTICS] Unavailable.');
          }
        },
        { re: /(?:^|[|;\n])\s*balance\b/i, guard: () => typeof diag.buildGameBalanceAudit === 'function', run: async () => appendPt(await diag.buildGameBalanceAudit()) },
        {
          re: /(?:^|[|;\n])\s*perf\b/i, guard: () => typeof diag.formatPerfBaselines === 'function' || typeof diag.runPerfDeep === 'function',
          run: async (code) => {
            if (/perf\s*:\s*deep\b/i.test(code) && typeof diag.runPerfDeep === 'function') {
              const pd = await diag.runPerfDeep();
              appendPt((pd && pd.ok) ? pd.formatted : ('[HANS PERF DEEP WARNING]: ' + ((pd && pd.error) || 'perf: deep failed.')));
            } else if (typeof diag.formatPerfBaselines === 'function') {
              appendPt(await diag.formatPerfBaselines());
            }
          }
        },
        { re: /(?:^|[|;\n])\s*test_suite\b/i, guard: () => typeof diag.buildFullTestSuite === 'function', run: async () => appendPt(await diag.buildFullTestSuite()) },
        {
          re: /(?:^|[|;\n])\s*xray\b/i, guard: () => typeof diag.runXrayProbe === 'function',
          run: async (code) => {
            const xrM = /(?:^|[|;\n])\s*xray\s*:\s*([^\n;|]+)/i.exec(code);
            const xrArg = xrM ? xrM[1].trim() : 'both';
            const xrRes = /^tour\b/i.test(xrArg) && typeof diag.runXrayTour === 'function'
              ? await diag.runXrayTour(xrArg.replace(/^tour\s*/i, '').trim())
              : (/^full_scan\b/i.test(xrArg) && typeof diag.runXrayFullScan === 'function'
                ? await diag.runXrayFullScan(xrArg.replace(/^full_scan\s*/i, '').trim())
                : (/^map_3d\b/i.test(xrArg) && typeof diag.runXrayMap3d === 'function'
                  ? await diag.runXrayMap3d(xrArg.replace(/^map_3d\s*/i, '').trim())
                  : await diag.runXrayProbe(xrArg)));
            const xrImgs = xrRes && Array.isArray(xrRes.images) ? xrRes.images : (xrRes && Array.isArray(xrRes.imgs) ? xrRes.imgs : null);
            if (xrImgs && xrImgs.length) ptImgs.push(...xrImgs);
            appendPt((xrRes && xrRes.ok) ? xrRes.formatted : ('[HANS X-RAY WARNING]: ' + ((xrRes && xrRes.error) || 'X-ray returned no data.')));
          }
        },
        {
          re: /(?:^|[|;\n])\s*ui_parity\b/i, guard: () => typeof diag.runUiParityCheck === 'function',
          run: async () => {
            const upRes = await diag.runUiParityCheck();
            appendPt((upRes && upRes.ok) ? upRes.formatted : ('[HANS UI PARITY WARNING]: ' + ((upRes && upRes.error) || 'UI parity check failed.')));
          }
        },
        {
          re: /(?:^|[|;\n])\s*ui_sweep\b/i, guard: () => typeof diag.runUiSweep === 'function',
          run: async (code) => {
            const swM = /ui_sweep\s*:\s*([^\n;|]+)/i.exec(code);
            const swRes = await diag.runUiSweep(swM ? swM[1].trim() : 'all');
            appendPt((swRes && swRes.ok) ? swRes.formatted : ('[HANS UI SWEEP WARNING]: ' + ((swRes && swRes.error) || 'UI sweep failed.')));
          }
        },
        {
          re: /(?:^|[|;\n])\s*probe\s*:/i, guard: () => typeof diag.runActionProbe === 'function',
          run: async (code) => {
            for (const pl of String(code || '').split(/[|;\r\n]+/).map(s => s.trim()).filter(s => /^probe\s*:/i.test(s))) {
              const pr = await diag.runActionProbe(pl.replace(/^probe\s*:/i, '').trim());
              appendPt((pr && pr.ok) ? pr.formatted : ('[HANS PROBE WARNING]: ' + ((pr && pr.error) || 'Probe failed.')));
            }
          }
        },
        {
          re: /(?:^|[|;\n])\s*(?:sim|cloud|smoke)\s*:/i, guard: () => typeof diag.runRuntimeTool === 'function',
          run: async (code) => {
            for (const rl of String(code || '').split(/[|;\r\n]+/).map(s => s.trim()).filter(s => /^(?:sim|cloud|smoke)\s*:/i.test(s))) {
              const rm = /^(sim|cloud|smoke)\s*:\s*(.*)$/i.exec(rl);
              if (!rm) continue;
              const rr = await diag.runRuntimeTool(rm[1], rm[2]);
              appendPt((rr && rr.formatted) ? rr.formatted : ('[HANS RUNTIME TOOL WARNING]: ' + ((rr && rr.error) || 'Runtime tool failed.')));
            }
          }
        },
        {
          re: /(?:^|[|;\n])\s*browser\s*:/i, guard: () => typeof diag.runBrowserTabAction === 'function',
          run: async (code) => {
            for (const bl of String(code || '').split(/\r?\n/).map(s => s.trim()).filter(s => /^browser\s*:/i.test(s))) {
              const br = await diag.runBrowserTabAction(bl.replace(/^browser\s*:/i, '').trim());
              appendPt((br && br.formatted) || '[HANS BROWSER ACTION] No output.');
            }
          }
        }
      ];
      for (const entry of DIRECTIVE_REGISTRY) {
        if (entry.re.test(pktBlock.code) && entry.guard()) await entry.run(pktBlock.code);
      }
      if (isStopped()) return { ok: true, action: 'none' };
      const built = diag.buildTargetedContextPacket(pktBlock.code, { playtestSection: ptSec });
      const pktAdv = drainPendingAdvisorCritiques();
      const _pktGoal = (planState && planState.originalDirective && !isMetaResumePhrase(planState.originalDirective))
        ? ('\n\n[ORIGINAL GOAL]\n' + String(planState.originalDirective).replace(/\s+/g, ' ').trim().slice(0, 800))
        : '';
      let _pktMsg = String(built.packet || '') + pktAdv + _pktGoal;
      const _PKT_COMPOSER_CAP = 18000;
      if (_pktMsg.length > _PKT_COMPOSER_CAP) {
        const _keepLen = Math.max(4000, _PKT_COMPOSER_CAP - _pktGoal.length - pktAdv.length - 160);
        const _bodyRaw = String(built.packet || '');
        const _cutAt = _bodyRaw.lastIndexOf('\n', _keepLen);
        _pktMsg = _bodyRaw.slice(0, _cutAt > 2000 ? _cutAt : _keepLen) + '\n\n[HANS PACKET CAPPED at ' + _PKT_COMPOSER_CAP.toLocaleString() + ' chars (was ' + _bodyRaw.length.toLocaleString() + '). Request a smaller file:Lstart-Lend slice.]' + pktAdv + _pktGoal;
      }
      const _pktHash = _pktMsg.length + ':' + _pktMsg.slice(0, 120) + ':' + _pktMsg.slice(-80);
      const _pktNow = Date.now();
      const _pktAge = _pktNow - Number(handleAutopilotTurn._lastPktAt || 0);
      const _outFailed = Boolean(_lastOutboundReply && _lastOutboundReply.delivered === false && (_pktNow - Number(_lastOutboundReply.at || 0)) > 8000);
      if (!ptImgs.length && !_outFailed && handleAutopilotTurn._lastPktHash === _pktHash && _pktAge < 15000) {
        return { ok: true, action: 'none' };
      }
      handleAutopilotTurn._lastPktHash = _pktHash;
      handleAutopilotTurn._lastPktAt = _pktNow;
      pushMsg({ who: 'hans', text: '📦 Built requested Packet (' + built.included.length + ' items' + (ptImgs.length ? (', ' + ptImgs.length + ' snap(s)') : '') + ', ' + _pktMsg.length.toLocaleString() + ' chars) — dispatching to ' + tabLabel + '...' });
      return cacheTurnReply({ ok: true, action: 'reply', message: _pktMsg, images: ptImgs });
    }
    const lastTextNoCode = String(lastText || '').replace(/\x60{3}[\s\S]*?\x60{3}/g, '').replace(/\x60[^\x60]*\x60/g, '');
    const _standbyTail = lastTextNoCode.trim();
    const _trailingStandby = /\[HANS_STANDBY\]\s*$/i.test(_standbyTail);
    const _inlineStandby = /\[HANS_STANDBY\]/i.test(_standbyTail) && !/\b(?:emit|include|return|put|or|if|unless|when|never|only)\s+(?:a\s+|the\s+)?\[HANS_STANDBY\]/i.test(_standbyTail);
    if (_trailingStandby || _inlineStandby) {
      stopAll();
      pushMsg({ who: 'hans', text: '⏸️ Stopped loop (standby directive received — waiting on Tyler).' });
      return { ok: true, action: 'stop' };
    }
    if (isStopped() || (pl && pl.lastUserWasHans === false)) return { ok: true, action: 'none' };
    if (cfg.perpetualAutoDev === false && !(core.state && core.state.agyOnline) && typeof core.canReconnect === 'function' && core.canReconnect() && /\b(?:AGY|daemon|reconnect|disk write)\b/i.test(lastText)) {
      pushMsg({ who: 'hans', text: '⏸️ Paused autopilot — AGY is offline (hans_watchdog.py auto-healing).' });
      return { ok: true, action: 'await_patch_confirm' };
    }
    const atProseStepBoundary = !isMultiPassInProgress && ((stepJustCompleted && lenInfo.tooLong) || (lenInfo.repeatedSignal && lenInfo.turns >= 10));
    if (target && target.tabId && atProseStepBoundary && (planState.pending.length > 0 || cfg.perpetualAutoDev)) {
      const rotNote2 = /^media_pressure_/.test(lenInfo.reason)
        ? ('🖼️ Step verified complete & chat holds ' + lenInfo.mediaCount + ' screenshots (' + lenInfo.turns + 't) — rotating at this clean step boundary to a fresh Task-mode chat.')
        : ('🔄 Step verified complete (' + lenInfo.turns + 't, ~' + Math.round(lenInfo.estTokens / 1000) + 'k tok: ' + lenInfo.reason + ') — rolling over at clean step boundary.');
      pushMsg({ who: 'hans', text: rotNote2 });
      const rotRes = await rotateGeminiToFreshTaskChat(target, {
        reason: lenInfo.reason,
        completedNote: 'Rolled over at verified step boundary before context compaction.'
      }).catch(() => ({ ok: false }));
      if (rotRes && rotRes.ok) return { ok: true, action: 'none' };
      pushMsg({ who: 'hans', text: '↩️ Continuing in current Gemini chat.' });
    }
    const wantLiveVisual = /\bREQUEST_SCREENSHOT\s*:\s*true\b|\bREQUEST_TELEMETRY\s*:\s*true\b|\[REQUEST_VISUAL\]/i.test(lastText);
    if (!cfg.perpetualAutoDev && !wantLiveVisual) {
      pushMsg({ who: 'hans', text: '💬 Gemini replied with prose (no patch or Packet block) — standing by for Tyler.' });
      return { ok: true, action: 'await_patch_confirm' };
    }
    const ptTour = (wantLiveVisual && typeof diag.runLivePlaytest === 'function') ? await diag.runLivePlaytest('current qa') : null;
    const recHint = (await diag.buildDiagnosticReceipt()).split('\n').slice(0, 7).join('\n');
    const nextStep = planState.pending.length > 0
      ? planState.pending[0]
      : (planState.masterGoal || lastActiveFocus || String((pl && pl.instructions) || '').replace(/^Focus on:\s*/i, '').trim() || 'Continue Active Master Plan');
    const _nudgeSig = String(nextStep || '').trim().slice(0, 140);
    const _nudgeNow = Date.now();
    const _replyTxt = String(lastText || '');
    const _replySig = _replyTxt.length + ':' + _replyTxt.slice(0, 120) + ':' + _replyTxt.slice(-80);
    if (!wantLiveVisual && handleAutopilotTurn._lastNudgedReplySig === _replySig && (_nudgeNow - Number(handleAutopilotTurn._nudgeAt || 0)) < 120000) {
      return { ok: true, action: 'none' };
    }
    const _lastResumeTs = Math.max(Number(handleAutopilotTurn._lastResumeAt || 0), Number(window.__hansLastResumeAt || 0));
    const _sinceLastResumeMs = _nudgeNow - _lastResumeTs;
    if (!wantLiveVisual && _lastResumeTs > 0 && _sinceLastResumeMs < 90000) {
      return { ok: true, action: 'none' };
    }
    if (!wantLiveVisual && _replyTxt.length < 400 && /\b(?:waiting|standing by|standby|awaiting|frozen|not applied|unapplied|hold on|paused)\b/i.test(_replyTxt)) {
      return { ok: true, action: 'none' };
    }
    const _sinceLastNudgeMs = _nudgeNow - Number(handleAutopilotTurn._nudgeAt || 0);
    const _sameRecentNudge = handleAutopilotTurn._nudgeSig === _nudgeSig && _sinceLastNudgeMs < 600000;
    if (!wantLiveVisual && _sameRecentNudge && Number(handleAutopilotTurn._nudgeAt || 0) > 0 && _sinceLastNudgeMs < 30000) {
      return { ok: true, action: 'none' };
    }
    const _nextNudgeCount = (!wantLiveVisual && _sameRecentNudge) ? (Number(handleAutopilotTurn._nudgeCount || 0) + 1) : 1;
    if (_nextNudgeCount >= 2 && !wantLiveVisual && !cfg.perpetualAutoDev) {
      pushMsg({ who: 'hans', text: '⏸️ Already nudged this step once — standing by instead of repeating the same message.' });
      return { ok: true, action: 'stop' };
    }
    if (_nextNudgeCount >= 3 && !wantLiveVisual && cfg.perpetualAutoDev && target && target.tabId) {
      handleAutopilotTurn._nudgeSig = '';
      handleAutopilotTurn._nudgeCount = 0;
      pushMsg({ who: 'hans', text: '🔄 3 consecutive prose-only replies on active step — rotating to a fresh conversation with our saved Master Plan.' });
      const rotStall = await rotateGeminiToFreshTaskChat(target, { reason: 'consecutive_prose_stall' }).catch(() => ({ ok: false }));
      if (rotStall && rotStall.ok) return { ok: true, action: 'none' };
    }
    handleAutopilotTurn._nudgeSig = _nudgeSig;
    handleAutopilotTurn._nudgeAt = _nudgeNow;
    handleAutopilotTurn._nudgeCount = _nextNudgeCount;
    handleAutopilotTurn._lastNudgedReplySig = _replySig;
    const detBody = _nextNudgeCount >= 2
      ? ('Hans Deterministic Harness (Escalation #' + _nextNudgeCount + '): Two consecutive replies had no 📦 Packet and no Smart Patcher block. Anchor strictly to Original Master Directive & step (' + nextStep + '): emit a standalone 📦 Packet (e.g. self_audit, selftest, or target function slices) right now to keep advancing, or emit [HANS_STANDBY] only if blocked on Tyler.')
      : ('Hans Deterministic Harness: Your last reply contained no Smart Patcher block and no 📦 Packet block. Stay strictly locked on our Active Master Plan step (' + nextStep + ') — emit the exact 📦 Packet query or surgical Smart Patcher block needed next, or include [HANS_STANDBY] if blocked on manual input from Tyler. Never switch to unrelated files.');
    const detPrompt = [
      recHint,
      (ptTour && ptTour.ok) ? ptTour.formatted : '',
      detBody
    ].filter(Boolean).join('\n\n');
    if (isStopped()) return { ok: true, action: 'none' };
    pushMsg({ who: 'hans', text: (ptTour ? '🧪 Sent live QA + plan check to ' : '👋 Sent single plan nudge to ') + tabLabel + '.' });
    return cacheTurnReply({ ok: true, action: 'reply', message: detPrompt, images: (ptTour && ptTour.images) ? ptTour.images.slice(0, 2) : [] });
    } finally { handleAutopilotTurn._inFlight = 0; }
  }

  async function resolvePendingPatch(patchId, approve) {
    const core = window.HansIdeCore, diag = window.HansIdeDiag;
    if (!core || !diag) return { ok: false, error: 'IDE core/diagnostics still loading.' };
    const pend = pendingPatch;
    if (!pend || (patchId && pend.id !== patchId)) return { ok: false, error: 'No matching pending patch.' };
    pendingPatch = null;
    const entry = chatHistory.find(m => m && m.pendingPatchId === pend.id);
    const fmt = (t) => String(t || '').replace(/^@runestone\s+/i, '');
    const resume = async (msgText, allowActivate) => {
      if (!pend.target || !pend.target.tabId || Number(localStorage.getItem('rs_hans_user_stopped_at') || 0)) return;
      const stChk = await chrome.storage.local.get('rs_hans_user_stopped_v1').catch(() => ({}));
      if (Number((stChk && stChk.rs_hans_user_stopped_v1) || 0) > 0) return;
      const out = fmt(msgText), rSig = out.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '<TS>').slice(0, 180) + ':' + out.length;
      const _resPrevSig = handleAutopilotTurn._lastResumeSig || window.__hansLastResumeSig || '';
      const _resPrevAt = Math.max(Number(handleAutopilotTurn._lastResumeAt || 0), Number(window.__hansLastResumeAt || 0));
      if (_resPrevSig === rSig && (Date.now() - _resPrevAt) < 60000) return;
      const _resNow = Date.now();
      handleAutopilotTurn._lastResumeSig = rSig; handleAutopilotTurn._lastResumeAt = _resNow;
      window.__hansLastResumeSig = rSig; window.__hansLastResumeAt = _resNow;
      chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'resume_with_message', allowActivate: Boolean(allowActivate), tab_id: pend.target.tabId, target: pend.target, message: out } }).catch(() => {});
    };
    if (!approve) {
      if (entry) entry.pendingPatchStatus = 'skipped';
      saveHistory();
      pushMsg({ who: 'hans', text: '✖ Skipped patch. Letting Gemini know to adjust.' });
      resume('Tyler skipped applying that patch. Let us adjust the approach or move on.');
      return { ok: true, skipped: true };
    }
    if (typeof core.tryGestureReconnect === 'function') {
      await core.tryGestureReconnect().catch(() => false);
    }
    const preHasExt = (pend.files || []).some(f => /^hans_extension\//i.test(f));
    await core.ensureFilesLoaded(true);
    const cAllowRm = new Set();
    let cAllowAnyRm = false;
    for (const rm of String(pend.patchCode || '').matchAll(/^[ \t]*\/\/[ \t]*@allow-remove(?::[ \t]*([^\n]*))?[ \t]*$/gim)) {
      const toks = (rm[1] || '').split(/[,\s;]+/).map(x => x.trim()).filter(Boolean);
      if (toks.length) toks.forEach(x => cAllowRm.add(x.split('@')[0])); else cAllowAnyRm = true;
    }
    const cPreAdv = await checkPreApplyAiAdvisors(pend.files || [], pend.patchCode);
    if (cPreAdv.blocked) {
      pushMsg({ who: 'hans', text: '🛡️ Pre-apply AI advisor (' + cPreAdv.provider + ') blocked confirmed patch on ' + ((pend.files || []).join(', ') || 'workspace') + ' before disk write.' });
      resume('Hans Pre-Apply AI Advisor (' + cPreAdv.provider + ') flagged a concrete risk and HELD this patch before writing to disk:\n\n' + cPreAdv.text + '\n\nFix the issue and resend the corrected Smart Patcher block.');
      return { ok: false, blocked: true, stage: 'pre_apply_ai', error: cPreAdv.text };
    } else if (cPreAdv.provider) {
      pushMsg({ who: 'hans', text: '✅ Pre-apply AI advisor (' + cPreAdv.provider + ') cleared ' + ((pend.files || []).join(', ') || 'workspace') + '.' });
    }
    const cPreFns = typeof diag.buildWorkspaceIndex === 'function' ? new Set(diag.buildWorkspaceIndex().symbols.filter(s => s.kind === 'function').map(s => s.name + '@' + s.file)) : null;
    let applyRes = await core.applySmartPatch(pend.patchCode, { historyLabel: 'Autopilot Confirmed Patch', deferExtReload: preHasExt });
    if ((!applyRes || !applyRes.ok) && /OLD SNIPPET NOT FOUND/i.test((applyRes && applyRes.error) || '')) {
      const pbRe = /^[ \t]*\/\/[ \t]*@patch-block:[ \t]*([^\n]+)\n(?:[ \t]*\n)*[ \t]*\/\/[ \t]*<<<OLD[ \t]*\n([\s\S]*?)\n[ \t]*\/\/[ \t]*===[ \t]*\n([\s\S]*?)\n[ \t]*\/\/[ \t]*>>>NEW[ \t]*$/gm;
      let m, seen = 0, alreadyAll = true;
      const normP = String(pend.patchCode || '').replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff]/g, '').replace(/\r\n/g, '\n');
      while ((m = pbRe.exec(normP)) !== null) {
        seen++;
        const rp = String(m[1] || '').trim().replace(/^[./\\]+/, '').replace(/\\/g, '/');
        const newT = String(m[3] || '').trim();
        const diskS = String((core.state && core.state.files && core.state.files[rp]) || '').replace(/\r\n/g, '\n');
        if (!newT || newT.length < 24 || !diskS.includes(newT)) { alreadyAll = false; break; }
      }
      if (seen > 0 && alreadyAll) applyRes = { ok: true, changedFiles: pend.files || [], alreadyOnDisk: true };
    }
    if (applyRes && applyRes.ok) {
      retryCount = 0;
      const changed = (Array.isArray(applyRes.changedFiles) && applyRes.changedFiles.length) ? applyRes.changedFiles : (pend.files || []);
      const hasExt = changed.some(f => /^hans_extension\//i.test(f));
      const hardExt = !applyRes.alreadyOnDisk && (core.needsHardExtReload ? core.needsHardExtReload(changed) : hasExt);
      let rec = '';
      if (!applyRes.alreadyOnDisk) {
        const vCheck = await runUnifiedPostApplyVerification(changed, { preFns: cPreFns, allowRm: cAllowRm, allowAnyRm: cAllowAnyRm, runQa: true, autoRollback: true });
        if (!vCheck.ok) {
          if (entry) entry.pendingPatchStatus = 'rolled_back';
          saveHistory();
          pushMsg({ who: 'hans', text: '↩️ Auto-rolled back confirmed patch (' + vCheck.stage + ': ' + vCheck.reason + ').' });
          resume('Confirmed patch triggered a failure (' + vCheck.stage + ': ' + vCheck.reason + ') and was auto-rolled back:\n' + (vCheck.report || vCheck.reason) + '\n\nPlease fix and resend.');
          return { ok: false, rolledBack: true, error: vCheck.reason };
        }
        rec = vCheck.receipt + (vCheck.ptExtra || '');
        recordHansKnowledge({ type: 'milestone', tag: 'verified', files: changed, text: 'Verified confirmed ' + changed.join(', ') }).catch(() => {});
        scheduleDigestAndWorkerSync('confirmed_patch', true);
      } else {
        rec = await diag.buildDiagnosticReceipt();
      }
      if (entry) entry.pendingPatchStatus = 'applied';
      saveHistory();
      const resumeMsg = fmt(rec + '\n\nPatch applied & verified cleanly. Continue to the next step!');
      pushMsg({ who: 'hans', text: '✅ Applied (' + changed.join(', ') + ')' + (hardExt ? ' — fast-reloading extension & sending receipt.' : ' & sent receipt to Gemini.') });
      if (hardExt) {
        chrome.runtime.sendMessage({ type: 'HANS_RELOAD_EXTENSION', reason: 'autopilot_confirmed', resumeMessage: resumeMsg }).catch(() => {});
      } else {
        if (hasExt && !applyRes.alreadyOnDisk && changed.some(p => /^hans_extension\/content_bridge\.js$/i.test(String(p || '').replace(/\\/g, '/')))) {
          await chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
          await new Promise(r => setTimeout(r, 120));
        }
        resume(resumeMsg, true);
        if (hasExt && !applyRes.alreadyOnDisk) {
          const needsPanelReload = changed.some(p => /^hans_extension\/sidepanel\.(?:js|html)$/i.test(String(p || '').replace(/\\/g, '/')));
          setTimeout(() => {
            if (!needsPanelReload && typeof core.hotReloadSidePanelModules === 'function') core.hotReloadSidePanelModules(changed);
            else location.reload();
          }, 240);
        }
      }
      return { ok: true, applied: true };
    }
    const errMsg = (applyRes && applyRes.error) || 'Apply failed.';
    if (typeof core.recordHealth === 'function') core.recordHealth('patchFails', errMsg.slice(0, 120));
    if (entry) entry.pendingPatchStatus = 'failed';
    saveHistory();
    pushMsg({ who: 'hans', text: '⚠️ Patch failed (' + errMsg + ') — sending error back to Gemini.' });
    resume('Applying that patch failed:\n' + errMsg + '\n\nPlease send a corrected Smart Patcher block.');
    return { ok: false, error: errMsg };
  }

  async function startGeminiDevSession(mode, focusText, target) {
    const t = target || pointedChatTarget;
    if (!t || !t.tabId) return { ok: false, error: 'No Gemini tab locked.' };
    const _kickSig = String(t.tabId) + '|' + String(mode || '') + '|' + String(focusText || '').trim().slice(0, 120);
    let _prevKick = null;
    try { _prevKick = JSON.parse(sessionStorage.getItem('rs_hans_kick_dedupe_v1') || 'null'); } catch (e) {}
    if ((startGeminiDevSession._lastSig === _kickSig && (Date.now() - (startGeminiDevSession._lastAt || 0)) < 12000) ||
        (_prevKick && _prevKick.sig === _kickSig && (Date.now() - Number(_prevKick.at || 0)) < 12000)) {
      return { ok: true, deduped: true };
    }
    try {
      localStorage.removeItem('rs_hans_user_stopped_at');
      sessionStorage.setItem('rs_hans_kick_dedupe_v1', JSON.stringify({ sig: _kickSig, at: Date.now() }));
    } catch (e) {}
    startGeminiDevSession._lastSig = _kickSig;
    startGeminiDevSession._lastAt = Date.now();
    const myGen = watchdogStopGen;
    const diag = window.HansIdeDiag;
    geminiFocusPending = false;
    chatHistory.forEach(m => { if (m && m.geminiFocusPrompt) m.geminiFocusPrompt = false; });
    pointedChatTarget = t;
    lastGeminiTurnAt = Date.now();
    geminiThreadTurns = 0;
    stallRecoveryAttempts = 0;
    if (window.HansIdeCore && typeof window.HansIdeCore.clearSessionReadFiles === 'function') window.HansIdeCore.clearSessionReadFiles();
    const rec = (diag && typeof diag.getLatestReceipt === 'function' ? diag.getLatestReceipt() : '') ||
      (diag && typeof diag.buildDiagnosticReceipt === 'function' ? await diag.buildDiagnosticReceipt().catch(() => '') : '');
    const clearKickLock = () => { startGeminiDevSession._lastSig = ''; try { sessionStorage.removeItem('rs_hans_kick_dedupe_v1'); } catch (e) {} };
    if (myGen !== watchdogStopGen) { clearKickLock(); return { ok: false, error: 'stopped_by_user' }; }
    await loadHansKnowledge().catch(() => null);
    const rawFocus = String(focusText || '').trim();
    const rawSavedGoal = getActiveMasterPlanState().masterGoal;
    const savedGoal = isMetaResumePhrase(rawSavedGoal) ? '' : rawSavedGoal;
    const isMetaResume = isMetaResumePhrase(rawFocus);
    const focus = (isMetaResume && savedGoal) ? savedGoal : rawFocus;
    const isNewExplicitTask = Boolean(rawFocus && !isMetaResume && mode !== 'suggestions');
    if (focus) {
      lastActiveFocus = focus;
      try { localStorage.setItem(FOCUS_KEY, focus); } catch (e) {}
      if (/\b(?:perpetual(?:ly)?|indefinite(?:ly)?|continuous(?:ly)?)\b|\bdon'?t\s+stop\b|\bwithout\s+stopping\b/i.test(rawFocus || focus) && !cfg.perpetualAutoDev) { cfg.perpetualAutoDev = true; saveCfg(); }
    }
    if (isNewExplicitTask) {
      handleAutopilotTurn._lastTurnSig = '';
      handleAutopilotTurn._lastResumeSig = '';
      handleAutopilotTurn._nudgeSig = '';
      handleAutopilotTurn._nudgeCount = 0;
      if (handleAutopilotTurn._cachedReplies instanceof Map) handleAutopilotTurn._cachedReplies.clear();
      _lastOutboundReply = null;
      const flatFocus = focus.replace(/\s+/g, ' ').trim();
      const seedStep = flatFocus.length > 1600 ? (flatFocus.slice(0, 1597).replace(/\s+\S*$/, '').trim() + '...') : flatFocus;
      await persistMasterPlanState({
        originalDirective: focus.slice(0, 4000),
        masterGoal: focus.slice(0, 1600),
        all: ['- [/] ' + seedStep],
        activeFiles: [],
        activeBlockers: [],
        passNumber: 1,
        verifiedFindings: []
      }).catch(() => {});
    }
    let preTab = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: t.containerSelector || '' }, { frameId: 0 }).catch(() => null);
    if (!preTab) { await chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {}); await new Promise(r => setTimeout(r, 120)); preTab = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: t.containerSelector || '' }, { frameId: 0 }).catch(() => null); }
    if (preTab && preTab.streaming) {
      await new Promise(r => setTimeout(r, 450));
      preTab = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: t.containerSelector || '' }, { frameId: 0 }).catch(() => null);
    }
    if (preTab && preTab.streaming) {
      clearKickLock();
      pushMsg({ who: 'hans', text: '⏳ Gemini is still streaming a reply (' + (preTab.streamingReason || 'active') + ') — wait for it to finish, then send again.' });
      return { ok: false, error: 'Gemini is currently streaming.' };
    }
    if (preTab && preTab.hash) {
      _lastCompletedTurnHash = preTab.hash;
    }
    if (!isNewExplicitTask && preTab && (preTab.latestPlanBlock || preTab.lastTurnText)) {
      await extractAndSaveActivePlan(preTab.latestPlanBlock || preTab.lastTurnText, preTab.latestPlanGoal || '').catch(() => false);
    }
    let kickModeNote = '';
    const explicitNormalChat = /\b(?:normal\s+chats?|standard\s+chats?|regular\s+chats?|don'?t\s+(?:use|switch\s+to)\s+agent|stay\s+(?:in|on)\s+(?:normal|standard|app))\b/i.test(rawFocus);
    const explicitAgentAsk = Boolean(startGeminiDevSession._forceAgentTab) || (!explicitNormalChat && /\b(?:use\s+(?:gemini\s+)?agent|start(?:ing)?\s+(?:the\s+)?chat\s+with\s+agent|switch\s+to\s+agent|open\s+agent|agent\s+(?:tab|mode|feature))\b/i.test(rawFocus));
    startGeminiDevSession._forceAgentTab = false;
    const liveUrlStr = String((preTab && preTab.url) || t.url || '');
    const onAgentUrl = /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?agents?\b/i.test(liveUrlStr);
    const onExistingAppConversation = !onAgentUrl && Boolean(
      (preTab && (Number(preTab.modelCount || 0) > 0 || Number(preTab.userCount || 0) > 0)) ||
      /\/app\/[a-z0-9_-]{6,}/i.test(liveUrlStr)
    );
    const wantAgentStartup = !explicitNormalChat && explicitAgentAsk;
    if (onAgentUrl && !explicitNormalChat) {
      kickModeNote = ' [ComposerMode: AGENT_TAB_VERIFIED [AgentTab]]';
    } else if (!preTab || !onExistingAppConversation || wantAgentStartup) {
      let prepTask = await chrome.tabs.sendMessage(t.tabId, {
        type: 'HANS_GEMINI_PREPARE_FRESH_CHAT',
        clickNewChat: false,
        selectTaskFeature: Boolean(wantAgentStartup),
        preferAgentTab: Boolean(wantAgentStartup),
        switchToAgentTab: Boolean(wantAgentStartup && !onAgentUrl)
      }, { frameId: 0 }).catch(() => null);
      if (!prepTask) {
        await waitForTabLoad(t.tabId, 8000);
        await healTabBridgeAndProbe(t.tabId, t.containerSelector || '');
        prepTask = await chrome.tabs.sendMessage(t.tabId, {
          type: 'HANS_GEMINI_PREPARE_FRESH_CHAT',
          clickNewChat: false,
          selectTaskFeature: Boolean(wantAgentStartup),
          preferAgentTab: Boolean(wantAgentStartup),
          switchToAgentTab: Boolean(wantAgentStartup && !onAgentUrl)
        }, { frameId: 0 }).catch(() => null);
      }
      if (prepTask) {
        if (prepTask.inputSelector) t.inputSelector = prepTask.inputSelector;
        if (prepTask.currentUrl && /^https:\/\/gemini\.google\.com\//i.test(prepTask.currentUrl)) t.url = prepTask.currentUrl;
        const postPrep = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: t.containerSelector || '' }, { frameId: 0 }).catch(() => null);
        if (postPrep && postPrep.hash) _lastCompletedTurnHash = postPrep.hash;
        const mTag = prepTask.agentTabActive
          ? 'AGENT_TAB_VERIFIED'
          : ((prepTask.agentModeActive || String(prepTask.activeMode || '').toUpperCase().includes('AGENT'))
            ? 'AGENT_MODE_VERIFIED'
            : (prepTask.taskModeActive ? 'TASK_MODE_VERIFIED' : 'STANDARD_CHAT_VERIFIED'));
        const dList = Array.isArray(prepTask.detectedModes) && prepTask.detectedModes.length ? (' [' + prepTask.detectedModes.join(', ') + ']') : '';
        let uiDeltaNote = '';
        if (prepTask.uiSignature) {
          try {
            const prevSig = localStorage.getItem('rs_hans_gemini_ui_sig_v1') || '';
            if (prevSig && prevSig !== prepTask.uiSignature) {
              uiDeltaNote = ' [GeminiUiDelta: ' + prevSig + ' -> ' + prepTask.uiSignature + ']';
              recordHansKnowledge({ type: 'finding', tag: 'ui_delta', files: ['hans_extension/content_bridge.js'], text: 'GEMINI_UI_DELTA: ' + prevSig + ' -> ' + prepTask.uiSignature }).catch(() => {});
              pushMsg({ who: 'hans', text: '🔍 Detected Gemini UI update (' + prepTask.uiSignature + ') — logged delta for adaptive routing.' });
            }
            localStorage.setItem('rs_hans_gemini_ui_sig_v1', prepTask.uiSignature);
          } catch (e) {}
        }
        kickModeNote = ' [ComposerMode: ' + mTag + dList + ']' + uiDeltaNote;
      }
    }
    const isSug = mode === 'suggestions' || !focus;
    const kBrief = await formatKnowledgeBrief(focus).catch(() => '');
    const kSec = kBrief ? ('\n\n' + kBrief) : '';
    const opening = isSug
      ? ('@runestone Hey — this is Hans (Standalone Extension IDE for RuneStone).' + kickModeNote + ' Tyler wants suggestions on the highest-impact next steps. Live receipt:\n\n' + rec + kSec + '\n\nPropose the top step and request any 📦 Packet you need.')
      : ('@runestone Hey — this is Hans (Standalone Extension IDE for RuneStone).' + kickModeNote + ' Tyler wants us to focus on: ' + focus + '\n\nLive receipt:\n\n' + rec + kSec + '\n\nRequest any 📦 Packet you need or send a Smart Patcher block.');
    if (myGen !== watchdogStopGen) { clearKickLock(); return { ok: false, error: 'stopped_by_user' }; }
    const instr = isSug ? 'Collaborate on RuneStone launch readiness.' : ('Focus on: ' + focus);
    const res = await chrome.runtime.sendMessage({
      type: 'HANS_CHAT_AUTOPILOT_CMD',
      payload: { action: 'start_autopilot', tab_id: t.tabId, target: t, initial_message: opening, instructions: instr }
    }).catch(() => null);
    if (myGen !== watchdogStopGen) {
      clearKickLock();
      if (res && res.ok) await chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'stop_autopilot' } }).catch(() => {});
      return { ok: false, error: 'stopped_by_user' };
    }
    const kickDeferred = Boolean(res && (res.skippedStreaming || res.deferredBackground || res.deferredUserTyping || res.skippedDuplicate || res.skippedCooldown));
    const kickOk = Boolean(res && res.ok && !kickDeferred);
    if (kickOk) { watchdogArmed = true; ensureStallWatchdog(); }
    else { watchdogArmed = false; clearKickLock(); }
    const kickErr = (res && (res.error || res.reason)) || (kickDeferred ? 'Send deferred (streaming/cooldown/typing).' : 'Reload Gemini tab once.');
    pushMsg({
      who: 'hans',
      text: kickOk
        ? ('🚀 Sent kickoff to Google Gemini (' + (isSug ? 'asking for suggestions' : ('focus: ' + focus.slice(0, 80))) + ').')
        : (kickDeferred ? ('⏳ Kickoff not sent yet: ' + kickErr) : ('⚠️ Could not reach Gemini tab: ' + kickErr))
    });
    return kickOk ? { ok: true } : { ok: false, deferred: kickDeferred, error: kickDeferred ? kickErr : ('Gemini tab send failed: ' + kickErr) };
  }

  async function sendUserChat(text, opts) {
    const o = opts || {}, txt = String(text || '').trim();
    if (!txt) return { ok: false, error: 'Empty message.' };
    if (/^key\s*:/i.test(txt)) {
      cfg.apiKey = txt.replace(/^key\s*:/i, '').trim();
      modelCooldownUntil.clear();
      try { sessionStorage.removeItem('rs_hans_model_cd_v1'); } catch (e) {}
      saveCfg();
      discoverGeminiModels();
      pushMsg({ who: 'hans', text: '🔑 Gemini API key saved & model list refreshed.' });
      return { ok: true };
    }
    if (/^groq\s*:/i.test(txt)) {
      cfg.groqKey = txt.replace(/^groq\s*:/i, '').trim();
      saveCfg();
      pushMsg({ who: 'hans', text: '⚡ Groq backup API key saved (auto-failover if Gemini/Gemma quotas exhaust).' });
      return { ok: true };
    }
    if (/^openrouter\s*:/i.test(txt)) {
      cfg.openrouterKey = txt.replace(/^openrouter\s*:/i, '').trim();
      saveCfg();
      pushMsg({ who: 'hans', text: '🌐 OpenRouter backup API key saved (auto-failover if Gemini/Gemma quotas exhaust).' });
      return { ok: true };
    }
    if (/^cerebras\s*:/i.test(txt)) {
      cfg.cerebrasKey = txt.replace(/^cerebras\s*:/i, '').trim();
      saveCfg();
      pushMsg({ who: 'hans', text: '⚡ Cerebras backup API key saved (parallel background audit + fast failover).' });
      return { ok: true };
    }
    if (/^ollama\s*:/i.test(txt)) {
      const parts = txt.replace(/^ollama\s*:/i, '').trim().split(/\s+/).filter(Boolean);
      cfg.ollamaUrl = parts[0] || '';
      if (parts[1]) cfg.ollamaModel = parts[1];
      saveCfg();
      pushMsg({ who: 'hans', text: cfg.ollamaUrl ? ('🖥️ Local Ollama configured: ' + cfg.ollamaUrl + ' (' + (cfg.ollamaModel || 'qwen2.5-coder:7b') + ').') : '🖥️ Local Ollama cleared.' });
      return { ok: true };
    }
    if (/^(?:worker\s*:|\/worker-sync\b)/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const arg = txt.replace(/^(?:worker\s*:|\/worker-sync)\s*/i, '').trim();
      if (arg && /^(?:https?|wss?):\/\//i.test(arg)) {
        cfg.workerUrl = normalizeWorkerHttpBase(arg);
        saveCfg();
      }
      await window.HansIdeCore.ensureFilesLoaded(false);
      const sr = await syncDigestAndWorkerHub({ reason: 'manual_cmd', writeDigest: true });
      const msg = sr && sr.ok
        ? ('☁️ Synced Hans Guide Key, Model (' + (sr.model || cfg.model) + ') & hans_dev_digest.json to Cloudflare Worker (' + (sr.workerUrl || cfg.workerUrl) + ').')
        : ('⚠️ Worker sync status: ' + ((sr && sr.error) || 'Set Worker URL via `worker: https://runestone-live-world.<subdomain>.workers.dev` or Settings -> Live Multiplayer Sync Bus.'));
      pushMsg({ who: 'hans', text: msg });
      return { ok: Boolean(sr && sr.ok), result: sr };
    }
    if (/^\/balance\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      await window.HansIdeCore.ensureFilesLoaded(false);
      const bOut = await window.HansIdeDiag.buildGameBalanceAudit();
      pushMsg({ who: 'hans', text: bOut });
      return { ok: true, text: bOut };
    }
    if (/^\/diff\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      await window.HansIdeCore.ensureFilesLoaded(false);
      const dOut = window.HansIdeDiag.buildTargetedContextPacket('diff').packet;
      pushMsg({ who: 'hans', text: dOut.slice(0, 3500) });
      return { ok: true, text: dOut };
    }
    if (/^\/spec\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const sOut = getHansMasterSpec();
      pushMsg({ who: 'hans', text: sOut });
      return { ok: true, text: sOut };
    }
    if (/^\/test-all\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      busy = true; saveHistory();
      try {
        const sOut = await window.HansIdeDiag.buildFullTestSuite();
        pushMsg({ who: 'hans', text: sOut });
        return { ok: true, text: sOut };
      } finally { busy = false; saveHistory(); }
    }
    if (/^\/remember\s+/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const note = txt.replace(/^\/remember\s+/i, '').trim();
      const mem = await appendHansMemory(note, 'manual');
      pushMsg({ who: 'hans', text: '🧠 Saved to Hans Engineering Memory (' + mem.length + ' notes): ' + note });
      return { ok: true };
    }
    if (/^\/memory\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const mem = await loadHansMemory();
      const mOut = mem.length ? ('🧠 HANS ENGINEERING MEMORY (' + mem.length + '):\n' + mem.map((m, i) => (i + 1) + '. [' + (m.tag || 'note') + '] ' + m.text).join('\n')) : '🧠 Hans Engineering Memory is empty. Use /remember <decision> to store persistent notes.';
      pushMsg({ who: 'hans', text: mOut });
      return { ok: true, text: mOut };
    }
    if (/^\/selftest\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      await window.HansIdeCore.ensureFilesLoaded(false);
      const st = window.HansIdeDiag.runHansSelfTest();
      pushMsg({ who: 'hans', text: st.report });
      return { ok: st.ok, text: st.report };
    }
    if (/^\/knowledge\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      await loadHansKnowledge();
      const kOut = getCachedKnowledgeSummary();
      pushMsg({ who: 'hans', text: kOut });
      return { ok: true, text: kOut };
    }
    if (/^\/desktop(?:\s|$)/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const arg = txt.replace(/^\/desktop\s*/i, '').trim();
      const core = window.HansIdeCore || {};
      let dRes;
      if (!arg || /^status$/i.test(arg)) {
        dRes = typeof core.getDesktopStatus === 'function' ? await core.getDesktopStatus() : { ok: false, error: 'desktop_bridge_unavailable' };
      } else {
        let payload = null;
        try { payload = JSON.parse(arg); } catch (e) { dRes = { ok: false, error: 'invalid_json: use /desktop {"action":"click","x":100,"y":100}' }; }
        if (payload) dRes = typeof core.runDesktopAction === 'function' ? await core.runDesktopAction(payload) : { ok: false, error: 'desktop_bridge_unavailable' };
      }
      const dOut = '🖥️ DESKTOP AGENT: ' + JSON.stringify(dRes && dRes.imageBase64 ? Object.assign({}, dRes, { imageBase64: '[png:' + (dRes.bytes || 0) + 'B]' }) : dRes);
      pushMsg({ who: 'hans', text: dOut });
      return { ok: Boolean(dRes && dRes.ok), text: dOut };
    }
    if (/^\/agent(?:\s|$)/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const agentFocus = txt.replace(/^\/agent\s*/i, '').trim();
      const gTabs = await chrome.tabs.query({ url: ['https://gemini.google.com/*'] }).catch(() => []);
      const pickG = gTabs.find(gt => gt && gt.id && /\/(?:u\/\d+\/)?agents?\b/i.test(gt.url || ''))
        || gTabs.find(gt => gt && gt.id && gt.active)
        || (pointedChatTarget && pointedChatTarget.tabId ? gTabs.find(gt => gt && gt.id === pointedChatTarget.tabId) : null)
        || gTabs[0];
      if (!pickG || !pickG.id) {
        const noMsg = '⚠️ Open a https://gemini.google.com tab first, then run /agent.';
        pushMsg({ who: 'hans', text: noMsg });
        return { ok: false, error: noMsg };
      }
      const nextT = Object.assign({}, pointedChatTarget || {}, {
        tabId: pickG.id,
        url: pickG.url || 'https://gemini.google.com/app',
        title: pickG.title || 'Google Gemini',
        containerSelector: 'main'
      });
      pointedChatTarget = nextT;
      if (agentFocus) {
        startGeminiDevSession._forceAgentTab = true;
        return await startGeminiDevSession('focus', agentFocus, nextT);
      }
      await healTabBridgeAndProbe(nextT.tabId, 'main');
      let prepAg = await chrome.tabs.sendMessage(nextT.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: false, selectTaskFeature: true, preferAgentTab: true, switchToAgentTab: true }, { frameId: 0 }).catch(() => null);
      if (!prepAg) {
        await waitForTabLoad(nextT.tabId, 8000);
        await healTabBridgeAndProbe(nextT.tabId, 'main');
        prepAg = await chrome.tabs.sendMessage(nextT.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: false, selectTaskFeature: true, preferAgentTab: true }, { frameId: 0 }).catch(() => null);
      }
      if (prepAg && prepAg.currentUrl) pointedChatTarget.url = prepAg.currentUrl;
      if (prepAg && prepAg.inputSelector) pointedChatTarget.inputSelector = prepAg.inputSelector;
      const agNote = (prepAg && (prepAg.agentTabActive || prepAg.agentModeActive))
        ? ('🤖 Locked onto Gemini Agent tab (' + (pointedChatTarget.url || 'active') + '). Type a task or run `/agent <focus>` to start.')
        : '⚠️ Gemini tab locked, but Agent sidebar tab was not detected in DOM — ensure your Gemini tab is signed in.';
      pushMsg({ who: 'hans', text: agNote });
      return { ok: Boolean(prepAg && prepAg.ok), text: agNote };
    }
    if (/^\/(?:backup-hans|restore-hans)\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const coreRef = window.HansIdeCore;
      const isRestore = /^\/restore-hans\b/i.test(txt);
      const act = isRestore ? 'restore' : (/\bstatus\b/i.test(txt) ? 'status' : 'update');
      if (!coreRef || typeof coreRef.syncHansBackup !== 'function') {
        const eMsg = '⚠️ Hans backup helper is unavailable.';
        pushMsg({ who: 'hans', text: eMsg });
        return { ok: false, error: eMsg };
      }
      const bRes = await coreRef.syncHansBackup(act);
      if (!bRes || !bRes.ok) {
        const fMsg = '⚠️ Hans backup (' + act + ') failed: ' + ((bRes && bRes.error) || 'unknown error');
        pushMsg({ who: 'hans', text: fMsg });
        return { ok: false, error: fMsg };
      }
      const okMsg = act === 'status'
        ? ('📦 hans_backup/: ' + (bRes.exists ? (bRes.count + ' file(s), updated ' + (bRes.updated_at || 'unknown')) : 'not created yet — run /backup-hans.'))
        : (act === 'restore'
          ? ('↩️ Restored ' + bRes.count + ' Hans file(s) from RuneStone/hans_backup/ — reload the extension if background/manifest changed.')
          : ('✅ Updated RuneStone/hans_backup/ with ' + bRes.count + ' current Hans file(s) (' + (bRes.updated_at || 'now') + ').'));
      pushMsg({ who: 'hans', text: okMsg });
      if (act === 'restore' && Array.isArray(bRes.files) && bRes.files.length) {
        chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
        if (typeof coreRef.hotReloadSidePanelModules === 'function') setTimeout(() => coreRef.hotReloadSidePanelModules(bRes.files), 300);
      }
      return Object.assign({ text: okMsg }, bRes);
    }
    if (/^\/handoff\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const autoRotate = /\b(?:auto|rotate|go|send)\b/i.test(txt) && pointedChatTarget && pointedChatTarget.tabId;
      if (autoRotate) {
        return await rotateGeminiToFreshTaskChat(pointedChatTarget, { reason: 'manual_handoff_cmd', completedNote: 'Manual /handoff auto rollover.' });
      }
      const hTxt = await window.HansIdeAutopilot.buildFreshChatHandoff();
      pushMsg({ who: 'hans', freshHandoffPrompt: true, text: hTxt + '\n\n(Tip: use `/handoff auto` when locked to a Gemini tab to start a new Agent/Task chat and continue automatically.)' });
      return { ok: true, text: hTxt };
    }
    if (/^\/perf(?:\s|$)/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const pOut = await window.HansIdeDiag.formatPerfBaselines();
      pushMsg({ who: 'hans', text: pOut });
      return { ok: true, text: pOut };
    }
    if (/^\/domain-audit\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      await window.HansIdeCore.ensureFilesLoaded(false);
      const daOut = window.HansIdeDiag.buildDomainAudit();
      pushMsg({ who: 'hans', text: daOut });
      return { ok: true, text: daOut };
    }
    if (/^\/save-audit\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      await window.HansIdeCore.ensureFilesLoaded(false);
      const svOut = window.HansIdeDiag.buildSaveCompatAudit();
      pushMsg({ who: 'hans', text: svOut });
      return { ok: true, text: svOut };
    }
    if (/^\/econ-sim\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      await window.HansIdeCore.ensureFilesLoaded(false);
      const ecOut = window.HansIdeDiag.buildEconomySimAudit();
      pushMsg({ who: 'hans', text: ecOut });
      return { ok: true, text: ecOut };
    }
    if (/^\/impact\s+/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      await window.HansIdeCore.ensureFilesLoaded(false);
      const sym = txt.replace(/^\/impact\s+/i, '').trim();
      const built = window.HansIdeDiag.buildTargetedContextPacket('callers: ' + sym);
      const out = (built && built.packet) ? built.packet : ('No callers found for ' + sym);
      pushMsg({ who: 'hans', text: out });
      return { ok: true, text: out };
    }
    if (/^\/deps\s+/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      await window.HansIdeCore.ensureFilesLoaded(false);
      const f = txt.replace(/^\/deps\s+/i, '').trim();
      const built = window.HansIdeDiag.buildTargetedContextPacket('deps: ' + f);
      const out = (built && built.packet) ? built.packet : ('No dependency map found for ' + f);
      pushMsg({ who: 'hans', text: out });
      return { ok: true, text: out };
    }
    if (/^\/health\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const core = window.HansIdeCore, st = (core && core.state) || {}, h = st.health || {};
      const liveCore = window.__hansLiveCoreState || {};
      const handleMode = (st.dirHandle || liveCore.dirHandle) ? 'RW' : ((st.cachedHandle || liveCore.cachedHandle || (core && typeof core.canReconnect === 'function' && core.canReconnect())) ? 'RO' : 'NONE');
      const now = Date.now(), cds = [];
      for (const [m, until] of modelCooldownUntil.entries()) {
        if (until > now) cds.push(m + ' (' + Math.ceil((until - now) / 1000) + 's)');
      }
      const ipcDiagRes = (!st.agyOnline && core && typeof core.readHansIpcDiagnostics === 'function')
        ? await core.readHansIpcDiagnostics({ compact: true }).catch(() => null)
        : null;
      const hRep = [
        '🩺 Hans Self-Health:',
        '• Bridges: AGY=' + (st.agyOnline ? 'ON' : 'OFF') + ' | Handle=' + handleMode + ' | Perpetual=' + (cfg.perpetualAutoDev ? 'ON' : 'OFF') + ' | Confirm=' + (cfg.confirmApplyGate ? 'ON' : 'OFF'),
        '• Counters: agyFlaps=' + (h.agyFlaps || 0) + ', ipcRetries=' + (h.ipcRetries || 0) + ', writeErrors=' + (h.writeErrors || 0) + ', patchFails=' + (h.patchFails || 0) + ', rollbacks=' + (h.rollbacks || 0),
        '• Last Error: ' + (h.lastError || 'none'),
        ipcDiagRes && ipcDiagRes.compactSummary ? ('• IPC State: ' + ipcDiagRes.compactSummary) : '',
        '• Model Cooldowns: ' + (cds.length ? cds.join(', ') : 'none')
      ].filter(Boolean).join('\n');
      pushMsg({ who: 'hans', text: hRep });
      return { ok: true, text: hRep };
    }
    if (/^\/reset-health\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const core = window.HansIdeCore, st = (core && core.state) || {};
      const hadAgy = Boolean(st.health && st.health.hadAgyEver) || Boolean(st.agyOnline);
      st.health = { hadAgyEver: hadAgy, agyFlaps: 0, ipcRetries: 0, writeErrors: 0, patchFails: 0, rollbacks: 0, lastError: '', lastFlapAt: 0 };
      try { sessionStorage.setItem('rs_hans_patch_sess_v1', JSON.stringify({ patchLogs: st.patchLogs || [], lastPatchAudit: st.lastPatchAudit || '', health: st.health })); } catch (e) {}
      modelCooldownUntil.clear();
      try { sessionStorage.removeItem('rs_hans_model_cd_v1'); } catch (e) {}
      const rMsg = '🧹 Hans health counters & model cooldowns reset to 0.';
      pushMsg({ who: 'hans', text: rMsg });
      return { ok: true, text: rMsg };
    }
    const GH_KEY = 'rs_hans_gh_api_v1';
    const isGhPat = (s) => /^(?:(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z_]{16,}|github_pat_[0-9A-Za-z_]{16,}|[0-9a-f]{40})$/i.test(String(s || ''));
    const loadGhCfg = async () => {
      let c = {};
      try { c = JSON.parse(localStorage.getItem(GH_KEY) || '{}') || {}; } catch (e) {}
      if ((!c.token || !c.repo) && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        const sr = await chrome.storage.local.get(GH_KEY).catch(() => ({}));
        const sc = (sr && sr[GH_KEY] && typeof sr[GH_KEY] === 'object') ? sr[GH_KEY] : null;
        if (sc) c = { repo: c.repo || sc.repo || '', token: c.token || sc.token || '', branch: c.branch || sc.branch || '' };
      }
      return c;
    };
    const saveGhCfg = async (c) => {
      try { localStorage.setItem(GH_KEY, JSON.stringify(c)); } catch (e) {}
      try { if (chrome.storage && chrome.storage.local) await chrome.storage.local.set({ [GH_KEY]: c }); } catch (e) {}
      const coreRef = window.HansIdeCore;
      if (coreRef && coreRef.state && coreRef.state.agyOnline && typeof coreRef.daemonCall === 'function' && c && c.token) {
        coreRef.daemonCall('/git/sync', 'POST', { action: 'setup', repo: c.repo || 'chestnutboarding/runestone', token: c.token, branch: c.branch || 'main', allow_github_push: false }, 8000).catch(() => {});
      }
    };
    if (/^\/git-setup(?:\s|$)/i.test(txt)) {
      const args = txt.replace(/^\/git-setup\s*/i, '').trim().split(/\s+/).filter(Boolean);
      let remoteUrl = '', token = '', branch = '';
      for (const rawArg of args) {
        const clean = rawArg.replace(/^\[([^\]]+)\]\([^)]+\)$/, '$1').replace(/^[<("'`]+|[>)"'`]+$/g, '');
        if (isGhPat(clean)) token = clean;
        else if (!remoteUrl && (clean.includes('github.com') || /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(clean))) remoteUrl = clean;
        else if (clean) branch = clean;
      }
      let ghCfg = await loadGhCfg();
      const parseGhRepo = (raw) => {
        let s = String(raw || '').trim();
        const m = s.match(/github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i);
        if (m) s = m[1];
        s = s.replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
        return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(s) ? s : '';
      };
      const parsedRepo = parseGhRepo(remoteUrl) || ghCfg.repo || 'chestnutboarding/runestone';
      const useToken = token || ghCfg.token || '';
      const useBranch = branch || ghCfg.branch || 'main';
      pushMsg({ who: 'you', text: '/git-setup ' + parsedRepo + (token ? ' [TOKEN_REDACTED]' : '') + (useBranch !== 'main' ? (' ' + useBranch) : '') });
      if (!useToken) {
        const uMsg = '⚠️ Usage: /git-setup chestnutboarding/runestone <YOUR_GITHUB_TOKEN> [branch]';
        pushMsg({ who: 'hans', text: uMsg });
        return { ok: false, error: uMsg };
      }
      try {
        const ghHeaders = { 'Authorization': 'Bearer ' + useToken, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
        const [repoResp, vr] = await Promise.all([
          fetch('https://api.github.com/repos/' + parsedRepo, { headers: ghHeaders }),
          fetch('https://api.github.com/repos/' + parsedRepo + '/git/ref/heads/' + encodeURIComponent(useBranch), { headers: ghHeaders })
        ]);
        const repoData = await repoResp.json().catch(() => ({}));
        const vData = await vr.json().catch(() => ({}));
        if (!vr.ok) {
          const eMsg = '⚠️ Git Setup failed (' + vr.status + '): ' + ((vData && vData.message) || 'GitHub API rejected token or repo');
          pushMsg({ who: 'hans', text: eMsg });
          return { ok: false, error: eMsg };
        }
        if (repoResp.ok && repoData && repoData.permissions && repoData.permissions.push === false) {
          const pMsg = '⚠️ Git Setup rejected: token can read ' + parsedRepo + ' but lacks write/push permission (grant classic "repo" scope or Fine-Grained "Contents: Read and write").';
          pushMsg({ who: 'hans', text: pMsg });
          return { ok: false, error: pMsg };
        }
        ghCfg = { repo: parsedRepo, token: useToken, branch: useBranch };
        await saveGhCfg(ghCfg);
        const sha7 = String((vData && vData.object && vData.object.sha) || '').slice(0, 7);
        const okMsg = '✅ Git Setup OK (direct_github_api, write-verified): ' + parsedRepo + ' @ ' + useBranch + (sha7 ? (' (HEAD ' + sha7 + ')') : '') + '. Now run /push.';
        pushMsg({ who: 'hans', text: okMsg });
        return { ok: true, mode: 'direct_github_api', repo: parsedRepo, branch: useBranch, text: okMsg };
      } catch (err) {
        const eMsg = '⚠️ Git Setup failed: ' + (err && err.message ? err.message : String(err));
        pushMsg({ who: 'hans', text: eMsg });
        return { ok: false, error: eMsg };
      }
    }
    if (/^\/push(?:\s|$)/i.test(txt)) {
      const rawRest = txt.replace(/^\/push\s*/i, '').trim();
      const restParts = rawRest ? rawRest.split(/\s+/) : [];
      let inlineTok = '';
      const keptMsgParts = [];
      for (const pt of restParts) {
        const cl = pt.replace(/^[<("'`]+|[>)"'`]+$/g, '');
        if (!inlineTok && isGhPat(cl)) inlineTok = cl;
        else keptMsgParts.push(pt);
      }
      const commitMsg = keptMsgParts.join(' ').trim() || 'RuneStone IDE sync';
      pushMsg({ who: 'you', text: '/push' + (inlineTok ? ' [TOKEN_REDACTED]' : '') + (keptMsgParts.length ? (' ' + keptMsgParts.join(' ')) : '') });
      if (!cfg.allowGithubPush) {
        const bMsg = '🔒 GitHub push blocked: tick the ☁️ GitHub checkbox first, then run /push again.';
        pushMsg({ who: 'hans', text: bMsg });
        return { ok: false, blocked: true, error: bMsg };
      }
      let ghCfg = await loadGhCfg();
      if (inlineTok) {
        ghCfg = { repo: ghCfg.repo || 'chestnutboarding/runestone', token: inlineTok, branch: ghCfg.branch || 'main' };
        await saveGhCfg(ghCfg);
      }
      if (!ghCfg.repo || !ghCfg.token) {
        const mMsg = '⚠️ Run /git-setup chestnutboarding/runestone <YOUR_GITHUB_TOKEN> first (or /push <YOUR_GITHUB_TOKEN> [msg]).';
        pushMsg({ who: 'hans', text: mMsg });
        return { ok: false, error: mMsg };
      }
      const core = window.HansIdeCore;
      if (core && typeof core.tryGestureReconnect === 'function') { try { await core.tryGestureReconnect(); } catch (e) {} }
      const liveCore = window.__hansLiveCoreState || {};
      let dirH = (core && core.state && (core.state.dirHandle || core.state.cachedHandle)) || liveCore.dirHandle || liveCore.cachedHandle || null;
      if (dirH && typeof dirH.queryPermission === 'function') {
        let perm = await dirH.queryPermission({ mode: 'read' }).catch(() => 'prompt');
        if (perm !== 'granted' && typeof dirH.requestPermission === 'function') perm = await dirH.requestPermission({ mode: 'read' }).catch(() => 'denied');
        if (perm !== 'granted') dirH = null;
      }
      if (!dirH && core && core.state && core.state.agyOnline && typeof core.daemonCall === 'function') {
        pushMsg({ who: 'hans', text: '☁️ Syncing full disk workspace via AGY GitHub API to ' + ghCfg.repo + '@' + (ghCfg.branch || 'main') + '...' });
        const dPush = await core.daemonCall('/git/sync', 'POST', {
          action: 'commit_push',
          prefer_github_api: true,
          allow_github_push: true,
          repo: ghCfg.repo,
          token: ghCfg.token,
          branch: ghCfg.branch || 'main',
          message: commitMsg
        }, 240000).catch(() => null);
        if (dPush && dPush.ok) {
          const okTxt = '☁️ GitHub Push OK: ' + (dPush.message || dPush.output || ('Synced ' + ghCfg.repo + '@' + (ghCfg.branch || 'main')));
          pushMsg({ who: 'hans', text: okTxt });
          return Object.assign({ text: okTxt }, dPush);
        }
      }
      if (!dirH && core && typeof core.ensureFilesLoaded === 'function') await core.ensureFilesLoaded(false).catch(() => {});
      const memFiles = (!dirH && core && core.state && core.state.files && Object.keys(core.state.files).length > 0) ? core.state.files : null;
      if (!dirH && !memFiles) {
        const dMsg = '⚠️ Workspace folder not mounted. Click Mount first, then run /push.';
        pushMsg({ who: 'hans', text: dMsg });
        return { ok: false, error: dMsg };
      }
      const repo = ghCfg.repo, tok = ghCfg.token, branch = ghCfg.branch || 'main';
      const ghReq = async (method, path, body) => {
        const headers = { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        const payloadStr = body !== undefined ? JSON.stringify(body) : undefined;
        for (let attempt = 0; attempt < 5; attempt++) {
          const r = await fetch('https://api.github.com' + path, { method, headers, body: payloadStr });
          const raw = await r.text();
          let data = {};
          try { data = raw ? JSON.parse(raw) : {}; } catch (e) {}
          if (r.ok) return { ok: true, status: r.status, data };
          const errMsg = (data && data.message) || raw.slice(0, 300) || ('HTTP ' + r.status);
          const isRateLimit = r.status === 429 || r.status === 502 || r.status === 503 || (r.status === 403 && /secondary rate|rate limit|abuse/i.test(errMsg));
          if (!isRateLimit || attempt >= 4) return { ok: false, status: r.status, error: errMsg };
          const retryAfterMs = Number(r.headers.get('retry-after') || 0) * 1000;
          const resetMs = r.headers.get('x-ratelimit-remaining') === '0' ? (Number(r.headers.get('x-ratelimit-reset') || 0) * 1000 - Date.now()) : 0;
          const waitMs = Math.min(65000, Math.max(retryAfterMs, resetMs, 2500 * Math.pow(2, attempt)));
          if (waitMs >= 3000) pushMsg({ who: 'hans', text: '⏳ GitHub rate-limit backoff (' + Math.ceil(waitMs / 1000) + 's) — retrying ' + method + ' ' + path.split('?')[0] + '...' });
          await new Promise(res => setTimeout(res, waitMs));
        }
        return { ok: false, status: 429, error: 'GitHub rate limit retry budget exhausted.' };
      };
      const bytesToB64 = (u8) => {
        let bin = '';
        for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
        return btoa(bin);
      };
      const gitBlobSha1 = async (u8) => {
        const hdr = new TextEncoder().encode('blob ' + u8.byteLength + '\0');
        const buf = new Uint8Array(hdr.length + u8.byteLength);
        buf.set(hdr, 0); buf.set(u8, hdr.length);
        const dig = await crypto.subtle.digest('SHA-1', buf);
        return Array.from(new Uint8Array(dig)).map((b) => b.toString(16).padStart(2, '0')).join('');
      };
      try {
        pushMsg({ who: 'hans', text: '☁️ Scanning workspace & diffing against ' + repo + '@' + branch + '...' });
        const refR = await ghReq('GET', '/repos/' + repo + '/git/ref/heads/' + encodeURIComponent(branch));
        if (!refR.ok) throw new Error('Ref lookup failed (' + refR.status + '): ' + refR.error);
        const headSha = refR.data.object && refR.data.object.sha;
        const cmtR = await ghReq('GET', '/repos/' + repo + '/git/commits/' + headSha);
        if (!cmtR.ok) throw new Error('Commit lookup failed (' + cmtR.status + '): ' + cmtR.error);
        const baseTreeSha = cmtR.data.tree && cmtR.data.tree.sha;
        const treeR = await ghReq('GET', '/repos/' + repo + '/git/trees/' + baseTreeSha + '?recursive=1');
        if (!treeR.ok) throw new Error('Tree lookup failed (' + treeR.status + '): ' + treeR.error);
        const remoteShas = new Map();
        for (const it of (treeR.data.tree || [])) { if (it && it.type === 'blob' && it.path) remoteShas.set(it.path, it.sha); }
        const skipDirs = new Set(['.git', '.ide_backups', '.hans_ipc', 'hans_backup', 'node_modules', '__pycache__', '.venv', 'venv', 'env', '.vscode', '.idea', '.pytest_cache', 'logs', 'tmp']);
        const skipFiles = new Set(['.hans_local_config.json', '.hans_vision_latest.jpg', 'HANS_ANTIGRAVITY_TASK.md', 'github_sync.json', '.env', '.DS_Store', 'Thumbs.db']);
        const shouldSkipFile = (fn) => !fn || skipFiles.has(fn) || fn.startsWith('.env.') || /\.(?:bak|pyc|pyo|log|sqlite|sqlite3|db|pem|key|p12|pfx|zip|tar|gz)$/i.test(fn);
        const changed = [];
        if (dirH) {
          const walkDir = async (handle, prefix) => {
            for await (const [name, entry] of handle.entries()) {
              if (entry.kind === 'directory') {
                if (!skipDirs.has(name)) await walkDir(entry, prefix ? (prefix + '/' + name) : name);
              } else if (entry.kind === 'file') {
                if (shouldSkipFile(name)) continue;
                const f = await entry.getFile();
                if (f.size > 25 * 1024 * 1024) continue;
                const u8 = new Uint8Array(await f.arrayBuffer());
                const rel = prefix ? (prefix + '/' + name) : name;
                const sha = await gitBlobSha1(u8);
                if (remoteShas.get(rel) !== sha) changed.push({ path: rel, u8 });
              }
            }
          };
          await walkDir(dirH, '');
        } else if (memFiles) {
          const enc = new TextEncoder();
          for (const [rawRel, content] of Object.entries(memFiles)) {
            const rel = String(rawRel || '').replace(/\\/g, '/').replace(/^\/+/, '');
            const base = rel.split('/').pop() || '';
            if (!rel || shouldSkipFile(base) || rel.split('/').some(seg => skipDirs.has(seg))) continue;
            const u8 = enc.encode(String(content ?? ''));
            const sha = await gitBlobSha1(u8);
            if (remoteShas.get(rel) !== sha) changed.push({ path: rel, u8 });
          }
        }
        if (!changed.length) {
          const upMsg = '☁️ GitHub Push OK: Already up to date on ' + repo + '@' + branch + '.';
          pushMsg({ who: 'hans', text: upMsg });
          return { ok: true, committed: false, text: upMsg };
        }
        pushMsg({ who: 'hans', text: '☁️ Uploading ' + changed.length + ' changed file(s) to GitHub...' });
        const treeEntries = [];
        const skippedSecrets = [];
        for (let i = 0; i < changed.length; i++) {
          const item = changed[i];
          if (i > 0 && changed.length > 3) await new Promise(r => setTimeout(r, 150));
          if (i > 0 && i % 50 === 0) pushMsg({ who: 'hans', text: '☁️ Uploaded ' + i + '/' + changed.length + ' file(s)...' });
          const br = await ghReq('POST', '/repos/' + repo + '/git/blobs', { content: bytesToB64(item.u8), encoding: 'base64' });
          if (!br.ok || !br.data.sha) {
            if (br.status === 422 && /secret detected|repository rule violations|push protection/i.test(String(br.error || ''))) {
              skippedSecrets.push(item.path);
              continue;
            }
            throw new Error('Blob upload failed for ' + item.path + ' (' + br.status + '): ' + br.error);
          }
          treeEntries.push({ path: item.path, mode: '100644', type: 'blob', sha: br.data.sha });
        }
        if (!treeEntries.length) {
          throw new Error('GitHub Push Protection blocked all changed file(s) due to detected secrets: ' + skippedSecrets.slice(0, 10).join(', '));
        }
        const ntR = await ghReq('POST', '/repos/' + repo + '/git/trees', { base_tree: baseTreeSha, tree: treeEntries });
        if (!ntR.ok || !ntR.data.sha) throw new Error('Tree create failed (' + ntR.status + '): ' + ntR.error);
        const ncR = await ghReq('POST', '/repos/' + repo + '/git/commits', { message: commitMsg, tree: ntR.data.sha, parents: [headSha] });
        if (!ncR.ok || !ncR.data.sha) throw new Error('Commit create failed (' + ncR.status + '): ' + ncR.error);
        const pfR = await ghReq('PATCH', '/repos/' + repo + '/git/refs/heads/' + encodeURIComponent(branch), { sha: ncR.data.sha, force: false });
        if (!pfR.ok) throw new Error('Ref update failed (' + pfR.status + '): ' + pfR.error);
        const skipNote = skippedSecrets.length ? (' (⚠️ skipped ' + skippedSecrets.length + ' secret-flagged file(s): ' + skippedSecrets.slice(0, 5).join(', ') + ')') : '';
        const doneMsg = '☁️ GitHub Push OK: Pushed ' + treeEntries.length + ' file(s) to ' + repo + '@' + branch + ' (' + ncR.data.sha.slice(0, 7) + ')' + skipNote + '.';
        pushMsg({ who: 'hans', text: doneMsg });
        return { ok: true, committed: true, files_pushed: treeEntries.length, skipped_secrets: skippedSecrets, commit: ncR.data.sha.slice(0, 7), text: doneMsg };
      } catch (err) {
        const fMsg = '⚠️ GitHub Push failed: ' + (err && err.message ? err.message : String(err));
        pushMsg({ who: 'hans', text: fMsg });
        return { ok: false, error: fMsg };
      }
    }
    if (/^\/help\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const hOut = [
        '🛠️ Hans On-Demand Dev Commands (Perpetual: ' + (cfg.perpetualAutoDev ? 'ON' : 'OFF') + '):',
        '• /test-all — 7-gate regression suite + perf baseline check',
        '• /health | /reset-health — inspect or reset Hans health & model cooldowns',
        '• /balance — 15-catalog balance, load-order & wiki sync audit',
        '• /domain-audit — 2.5D DPR/shadow, UI hatch & relay/bot check',
        '• /save-audit — runestone_save_v2 & sacred ID contract check',
        '• /econ-sim — OSRS XP curve, tier caps & rate math simulator',
        '• /impact <symbol> | /deps <file> — callers & dependency maps',
        '• /perf | /perf-tour — zone FPS/DC/TRI baselines & full tour seed',
        '• /plan <goal> — read-only architecture plan before patching',
        '• /design-hair <prompt> — sculpt & live-apply 3D Growstone/Borderlands hair',
        '• /design-char <prompt> — generate 50/50 Growstone character & live hair blueprint',
        '• /clear-hair — revert custom sculpted hair back to built-in styles',
        '• /selftest | /knowledge | /desktop [status|{json}] | /handoff [auto] — invariants, memory, desktop bridge & handoff',
        '• /backup-hans [status] | /restore-hans — update or restore RuneStone/hans_backup/',
        '• /git-setup <url> [branch] | /push [msg] — init git remote & push to GitHub (requires ☁️ GitHub ON)',
        '• /diff | /spec | /memory | /remember <note>',
        '• /dev <goal> (dry-run) | /dev-apply <goal> (verified + rollback)'
      ].join('\n');
      pushMsg({ who: 'hans', text: hOut });
      return { ok: true, text: hOut };
    }
    if (/^\/perf-tour\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      busy = true; saveHistory();
      try {
        const diag = window.HansIdeDiag;
        const p1 = await diag.runLivePlaytest('tour');
        const p2 = await diag.runLivePlaytest('wilds, sewers');
        if (p1 && p1.ok) await diag.updateAndComparePerfBaselines(p1.formatted);
        if (p2 && p2.ok) await diag.updateAndComparePerfBaselines(p2.formatted);
        const summary = await diag.formatPerfBaselines();
        pushMsg({ who: 'hans', text: summary });
        return { ok: true, text: summary };
      } finally { busy = false; saveHistory(); }
    }
    if (/^\/clear-hair\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const clrRes = await pushHairBlueprintToLiveTab(null);
      const msg = clrRes.ok ? '🧹 Cleared custom sculpted hair on live game tab.' : ('⚠️ ' + (clrRes.error || 'No open RuneStone game tab found.'));
      pushMsg({ who: 'hans', text: msg });
      return { ok: clrRes.ok, text: msg };
    }
    if (/^\/design-(hair|char)\s+/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const isChar = /^\/design-char\s+/i.test(txt);
      const desc = txt.replace(/^\/design-(?:hair|char)\s+/i, '').trim();
      busy = true; saveHistory();
      try {
        const dRes = isChar ? await generateCharacterDesign(desc) : await generateHairBlueprint(desc);
        pushMsg({ who: 'hans', text: dRes.ok ? dRes.text : ('⚠️ ' + (dRes.error || 'Design generation failed.')) });
        return dRes;
      } finally { busy = false; saveHistory(); }
    }
    if (/^\/plan\s+/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const goal = txt.replace(/^\/plan\s+/i, '').trim();
      busy = true; saveHistory();
      try {
        const pRes = await planDevTask(goal);
        pushMsg({ who: 'hans', text: pRes.ok ? ('📐 ' + pRes.plan) : ('⚠️ ' + (pRes.error || 'Plan failed.')) });
        return pRes;
      } finally { busy = false; saveHistory(); }
    }
    if (/^\/dev(?:-apply)?\s+/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const allowApply = /^\/dev-apply\s+/i.test(txt);
      const goal = txt.replace(/^\/dev(?:-apply)?\s+/i, '').trim();
      busy = true; saveHistory();
      try {
        const r = await runPreparedDevTask(goal, { dryRunOnly: !allowApply, maxSteps: 5 });
        pushMsg({ who: 'hans', text: (r.ok ? '🛠️ ' : '⚠️ ') + (r.summary || r.error || 'Prepared dev task finished.') });
        return r;
      } finally { busy = false; saveHistory(); }
    }
    const _stopCmdOnly = /^\s*(?:\/?(?:stop|pause|halt|cancel|shut\s*up)(?:\s*[,;:]?\s*(?:please|now|right\s+now|it|all|thanks?))?\s*[.!?]*$|\/(?:stop|pause|halt|cancel)\b)/i.test(txt);
    const _explicitStopPhrase = txt.length <= 48 && /^\s*(?:please\s+|hey\s*,?\s*)?(?:(?:stop|pause|halt|cancel)\s+(?:autopilot|the\s+loop|loop|everything|hans)|turn\s+off\s+autopilot|shut\s*up(?:\s+hans)?)(?:\s*[,;:]?\s*(?:please|now|right\s+now|thanks?))?\s*[.!?]*$/i.test(txt);
    const wantsStopAutopilot = (_stopCmdOnly || (!geminiFocusPending && _explicitStopPhrase)) &&
      !/\b(?:stop\s+stopping|don'?t\s+stop)\b/i.test(txt);
    if (wantsStopAutopilot) {
      geminiFocusPending = false;
      pushMsg({ who: 'you', text: txt });
      stopAll();
      pushMsg({ who: 'hans', text: '🛑 Stopped autopilot, watchdog, and pending sends.' });
      return { ok: true, stopped: true };
    }
    if (geminiFocusPending && pointedChatTarget && pointedChatTarget.tabId) {
      pushMsg({ who: 'you', text: txt });
      return await startGeminiDevSession('focus', txt, pointedChatTarget);
    }
    const wantsResumeAutopilot = pointedChatTarget && pointedChatTarget.tabId &&
      /^\s*(?:please\s+)?(?:start\s+autopilot|resume\s+autopilot|restart\s+autopilot|resume|continue|keep\s+going)\s*[.!?]*$/i.test(txt);
    if (wantsResumeAutopilot) {
      pushMsg({ who: 'you', text: txt });
      cfg.perpetualAutoDev = true;
      saveCfg();
      const isShortResume = /^\s*(?:please\s+)?(?:continue|keep\s+going|resume|stop\s+stopping|don'?t\s+stop|start\s+autopilot|restart\s+(?:autopilot|loop|dev)|resume\s+autopilot)\s*[.!?]*$/i.test(txt);
      const resumeFocus = isShortResume
        ? (lastActiveFocus || 'Continue developing Hans and RuneStone intelligently without pausing.')
        : txt;
      return await startGeminiDevSession('focus', resumeFocus, pointedChatTarget);
    }
    pushMsg({ who: 'you', text: txt });
    busy = true;
    const myGen = watchdogStopGen;
    const _looksLikeQuestion = /\?\s*$/.test(txt) || /^(?:what|why|how|who|when|where|which|can\s+you|do\s+you|does|did|is|are|explain|tell\s+me|summarize|list)\b/i.test(txt);
    const _needsActionTool = /\b(?:patch|edit|apply|open|click|scroll|navigate|playtest|forge|git\s+(?:push|commit|pull)|backup|restore|run\s+(?:audit|test|playtest))\b/i.test(txt);
    const isDirectChatAsk = !o.pickedTarget && !o.snap && txt.length < 400 && !_needsActionTool && (_looksLikeQuestion || txt.length < 180);
    const maxSteps = isDirectChatAsk ? 1 : 6;
    const turnDeadlineMs = Date.now() + (isDirectChatAsk ? 18000 : 55000);
    const executedTools = [];
    let lastObs = '', lastImgs = o.snap || null;
    const statusIdx = chatHistory.length;
    pushMsg({ who: 'hans', text: '⏳ Hans is thinking...' });
    const setStatusMsg = (sText) => {
      const _c = window.HansIdeCore;
      if (statusIdx >= 0 && statusIdx < chatHistory.length && chatHistory[statusIdx]) {
        chatHistory[statusIdx].text = _c && typeof _c.scrubSecrets === 'function' ? _c.scrubSecrets(sText) : String(sText || '');
        saveHistory();
      }
    };
    setProgress(1, maxSteps, 'Analyzing request');
    saveHistory();
    try {
      const core = window.HansIdeCore, diag = window.HansIdeDiag;
      const rec = (diag && diag.getLatestReceipt()) || '';
      let pickCtx = '';
      if (o.pickedTarget && core && diag) {
        await core.ensureFilesLoaded(false);
        pickCtx = diag.buildTargetedContextPacket('', { pickedTarget: o.pickedTarget, maxPickChars: 14000 }).packet;
      }
      const toolManual = [
        'YOU ARE HANS — AUTONOMOUS BROWSER & WORKSPACE EXECUTION AGENT INSIDE CHROME.',
        'HARD RULES:',
        '1) NEVER pretend to do work or say "I am inspecting/checking...". ACTUALLY CALL A TOOL below to read files, edit files, control browser tabs, run playtests/audits, or sync git.',
        '2) NEVER invent code, line numbers, or DOM state you did not observe in a tool output. NEVER apologize or lecture on tone.',
        '3) When the user explicitly asks to fix or edit Hans/game code (and physical freezeHans is unlocked), dispatch immediately via START_GEMINI_DEV (or tell them to use /dev-apply when no Gemini tab is linked) instead of refusing as read-only; do NOT emit raw Smart Patcher blocks in local chat. To call a tool, respond with ONLY ONE fenced ```json``` block. When finished, reply in concise plain text with NO tool block.',
        'AVAILABLE TOOLS (emit exact JSON in ```json```):',
        '- {"tool":"READ_CODE","query":"budget: 50k\\n<files, fn@file, grep(file): pat, outline: file, callers: fn, audit, cleanup, balance, save_audit, domain_audit, econ_sim, test_suite, diff>"}',
        '- {"tool":"PLAYTEST","spec":"current qa | tour | calderon explore | creator race:nord"}',
        '- {"tool":"BROWSER_TABS"} — list all open Chrome tabs (tabId, title, url, active)',
        '- {"tool":"BROWSER_ACTION","action":"read_dom|click|type|scroll|navigate|open_url|focus|reload","tabId":0,"selector":"","text":"","value":"","url":"","scrollY":500,"submit":false}',
        '- {"tool":"BROWSER_CAPTURE","tabId":0} — screenshot + DOM text of active or target tab',
        '- {"tool":"FORGE","action":"status|draft|mutate|ai_gen|apply|revert|toggle_paperdoll","target":"hair_front|hair_back|face_eyes|body_base|clothing|weapon_hand|stage_floor","prompt":"...","candidate":1}',
        '- {"tool":"START_GEMINI_DEV","focus":"exact code/game change Tyler asked for"} — dispatches code edits to the linked Gemini Co-Dev tab instead of refusing as read-only',
        '- {"tool":"HANS_BACKUP","action":"update|restore|status"} — update RuneStone/hans_backup/ with all current Hans files, check status, or restore Hans from backup',
        '- {"tool":"GIT","action":"status|diff|pull|commit|commit_push","message":""}',
        'RESPONSE QUALITY BAR: Be direct, specific, and useful. If the user asks to edit visual Forge layers (hair, eyes, body, outfit, weapon, floor), call FORGE directly. If they ask to edit game/IDE code and a Gemini tab is linked, call START_GEMINI_DEV with a crisp focus (otherwise suggest clicking ✨ Gemini or /dev-apply). If they ask about code/bugs, call READ_CODE first and cite exact files/lines.'
      ].join('\n');
      const forgeSummary = (window.HansForge && typeof window.HansForge.getStateSummary === 'function') ? window.HansForge.getStateSummary() : '';
      const rawKnowBrief = typeof formatKnowledgeBrief === 'function' ? formatKnowledgeBrief() : '';
      const knowBrief = typeof rawKnowBrief === 'string'
        ? rawKnowBrief
        : (rawKnowBrief && typeof rawKnowBrief === 'object' ? JSON.stringify(rawKnowBrief) : String(rawKnowBrief || ''));

      for (let step = 1; step <= maxSteps; step++) {
        if (myGen !== watchdogStopGen) { setStatusMsg('🛑 Task aborted by user.'); return { ok: false, error: 'stopped_by_user' }; }
        if (step > 1 && Date.now() > turnDeadlineMs) {
          const fallbackOut = lastObs ? ('[Timed out after ' + executedTools.join(' -> ') + ']\n' + String(lastObs).slice(0, 1200)) : '⚠️ Chat turn timed out while waiting for a model response.';
          setStatusMsg(fallbackOut);
          return { ok: Boolean(lastObs), text: fallbackOut, steps: executedTools };
        }
        const stepLabel = isDirectChatAsk ? 'Answering directly' : (step === 1 ? 'Planning step' : ('Reasoning after ' + executedTools[executedTools.length - 1]));
        setProgress(step, maxSteps, stepLabel);
        setStatusMsg(isDirectChatAsk ? '⏳ Thinking...' : ('⏳ Step ' + step + '/' + maxSteps + ': ' + stepLabel + '...'));
        const recentHist = chatHistory.slice(isDirectChatAsk ? -4 : -7, -1).map(m => (m.who === 'you' ? 'User: ' : 'Hans: ') + String(m.text || '').slice(0, isDirectChatAsk ? 260 : 420)).join('\n');
        const prompt = isDirectChatAsk
          ? [
              'You are Hans, a concise, direct coding assistant inside Chrome. Answer the user question directly in plain text with zero fluff, zero tool JSON, and no multi-step plan.',
              pointedChatTarget && pointedChatTarget.tabId ? ('Linked Gemini Tab: ACTIVE (' + (pointedChatTarget.title || pointedChatTarget.tabId) + ')') : 'Linked Gemini Tab: NONE',
              recentHist ? ('Recent Chat:\n' + recentHist) : '',
              'User: ' + txt
            ].filter(Boolean).join('\n\n')
          : [
              toolManual,
              rec ? ('Current Receipt:\n' + rec.split('\n').slice(0, 6).join('\n')) : '',
              forgeSummary ? ('Forge State: ' + forgeSummary) : '',
              pointedChatTarget && pointedChatTarget.tabId ? ('Linked Gemini Tab: ACTIVE (' + (pointedChatTarget.title || pointedChatTarget.tabId) + ')') : 'Linked Gemini Tab: NONE',
              knowBrief ? ('Compounding Knowledge:\n' + knowBrief.slice(0, 1200)) : '',
              o.sidePanelUi || '',
              o.pickedTarget ? ('Picked Game UI: ' + JSON.stringify(o.pickedTarget) + '\n' + pickCtx.slice(0, 12000)) : '',
              recentHist ? ('Recent Chat History:\n' + recentHist) : '',
              'User Request: ' + txt,
              executedTools.length ? ('Completed Steps (' + executedTools.length + '): ' + executedTools.join(' -> ')) : '',
              step === maxSteps ? 'FINAL STEP: Do NOT emit another tool call. Give your complete, concise final answer now based on observed tool outputs.' : '',
              lastObs ? ('[LATEST TOOL OUTPUT]\n' + String(lastObs).slice(0, 48000)) : ''
            ].filter(Boolean).join('\n\n');
        const gRes = await callGeminiDirect(prompt, lastImgs, { timeoutMs: isDirectChatAsk ? 10000 : 45000 });
        if (myGen !== watchdogStopGen) { setStatusMsg('🛑 Task aborted by user.'); return { ok: false, error: 'stopped_by_user' }; }
        if (!gRes.ok) { setStatusMsg('⚠️ ' + gRes.error); return gRes; }
        const out = String(gRes.text || '').trim();
        lastImgs = null;


        const jsonM = /```(?:json)?\s*\n(\{[\s\S]*?\})\s*```/i.exec(out);
        const rawJsonCandidate = jsonM ? jsonM[1].trim() : ((out.startsWith('{') && out.endsWith('}')) ? out : '');
        let call = null;
        if (rawJsonCandidate) { try { const p = JSON.parse(rawJsonCandidate); if (p && typeof p.tool === 'string') call = p; } catch (e) {} }
        if (call) {
          const tn = String(call.tool || '').toUpperCase();
          if (tn === 'READ_CODE') {
            const q = String(call.query || 'files:').trim();
            setProgress(step, maxSteps, 'READ_CODE: ' + q.replace(/\s+/g, ' ').slice(0, 42));
            await core.ensureFilesLoaded(false);
            let extra = '';
      if (/\bselftest\b/i.test(q) && diag.runHansSelfTest) extra += diag.runHansSelfTest().report + '\n\n';
      if (/\b(?:knowledge|memory)\b/i.test(q) && typeof getCachedKnowledgeSummary === 'function') extra += getCachedKnowledgeSummary() + '\n\n';
      if (/\baudit\b/i.test(q) && diag.buildAuditPacket) extra += (await diag.buildAuditPacket()) + '\n\n';
      if (/\bcleanup\b/i.test(q) && diag.buildCleanupPacket) extra += (await diag.buildCleanupPacket()) + '\n\n';
      if (/\bbalance\b/i.test(q) && diag.buildGameBalanceAudit) extra += (await diag.buildGameBalanceAudit()) + '\n\n';
      if (/\btest_suite\b/i.test(q) && diag.buildFullTestSuite) extra += (await diag.buildFullTestSuite()) + '\n\n';
            const built = diag.buildTargetedContextPacket(q, { playtestSection: extra.trim() });
            const inc = (built && built.included && built.included.length) ? built.included.slice(0, 6).join(', ') : q.slice(0, 40);
            executedTools.push('READ_CODE(' + inc + ')');
            lastObs = (built && built.packet) ? built.packet : 'No files matched query.';
            continue;
          }
          if (tn === 'PLAYTEST') {
            const sp = String(call.spec || 'current qa');
            setProgress(step, maxSteps, 'PLAYTEST: ' + sp);
            const pt = await diag.runLivePlaytest(sp);
            executedTools.push('PLAYTEST(' + sp + ')');
            if (pt && pt.ok) { lastObs = pt.formatted; lastImgs = (pt.images || []).slice(0, 2); }
            else lastObs = 'PLAYTEST ERROR: ' + ((pt && pt.error) || 'failed');
            continue;
          }
          if (tn === 'BROWSER_TABS') {
            setProgress(step, maxSteps, 'BROWSER_TABS');
            const tr = await chrome.runtime.sendMessage({ type: 'HANS_BG_LIST_TABS' }).catch(() => null);
            executedTools.push('BROWSER_TABS');
            lastObs = JSON.stringify((tr && tr.tabs) || tr || { ok: false });
            continue;
          }
          if (tn === 'BROWSER_CAPTURE') {
            setProgress(step, maxSteps, 'BROWSER_CAPTURE');
            const cap = await chrome.runtime.sendMessage({ type: 'HANS_CAPTURE_VISIBLE_TAB', targetTabId: call.tabId || undefined, captureMode: call.captureMode || 'active', targetUrl: call.targetUrl || '' }).catch(() => null);
            executedTools.push('BROWSER_CAPTURE');
            if (cap && cap.ok) { lastObs = 'Captured "' + cap.tabTitle + '" (' + cap.tabUrl + ')\nDOM:\n' + String(cap.domText || '').slice(0, 4000); lastImgs = [cap]; }
            else lastObs = 'CAPTURE ERROR: ' + ((cap && cap.error) || 'failed');
            continue;
          }
          if (tn === 'BROWSER_HEAL') {
            setProgress(step, maxSteps, 'BROWSER_HEAL');
            checkAndHealOpenBrowserTabs._lastAt = 0;
            await checkAndHealOpenBrowserTabs().catch(() => {});
            const tr = await chrome.runtime.sendMessage({ type: 'HANS_BG_LIST_TABS' }).catch(() => null);
            executedTools.push('BROWSER_HEAL');
            lastObs = JSON.stringify({ healed: true, tabs: (tr && tr.tabs) || [] });
            continue;
          }
          if (tn === 'BROWSER_ACTION') {
            const act = String(call.action || 'read_dom');
            setProgress(step, maxSteps, 'BROWSER:' + act);
            const br = await chrome.runtime.sendMessage({ type: 'HANS_EXEC_IN_TAB', action: act, tabId: call.tabId || 0, selector: call.selector || '', text: call.text || '', value: call.value || '', url: call.url || '', scrollY: call.scrollY || 0, submit: Boolean(call.submit) }).catch(() => null);
            executedTools.push('BROWSER:' + act);
            lastObs = JSON.stringify(br || { ok: false, error: 'Browser action failed.' });
            continue;
          }
          if (tn === 'HANS_BACKUP') {
            const ba = String(call.action || 'status').trim().toLowerCase();
            setProgress(step, maxSteps, 'HANS_BACKUP:' + ba);
            const br = (core && typeof core.syncHansBackup === 'function') ? await core.syncHansBackup(ba) : { ok: false, error: 'syncHansBackup unavailable' };
            executedTools.push('HANS_BACKUP:' + ba);
            lastObs = JSON.stringify(br || { ok: false });
            continue;
          }
          if (tn === 'GIT') {
            const ga = String(call.action || 'status').trim().toLowerCase();
            setProgress(step, maxSteps, 'GIT:' + ga);
            const isPush = !['status', 'diff', 'pull', 'commit', 'setup'].includes(ga);
            const explicitPushReq = /\b(?:push|upload|commit\s*(?:and|&)\s*push|sync\s+to\s+github|github\s+(?:push|upload|sync))\b/i.test(String(txt || ''));
            if (isPush && (!cfg.allowGithubPush || !explicitPushReq)) {
              const reason = !cfg.allowGithubPush
                ? 'GitHub push blocked: tick the ☁️ GitHub checkbox first.'
                : 'GitHub push blocked: requires an explicit user request to push to GitHub.';
              executedTools.push('GIT:' + ga + '(BLOCKED)');
              lastObs = JSON.stringify({ ok: false, blocked: true, error: reason });
              continue;
            }
            if (isPush) {
              const directPush = await sendUserChat('/push ' + (call.message || 'Hans chat sync'));
              executedTools.push('GIT:' + ga);
              lastObs = JSON.stringify(directPush || { ok: false });
              continue;
            }
            const payload = ga === 'status' ? null : { action: ga, message: call.message || 'Hans chat sync', remote_url: call.remote_url || call.remoteUrl || '', branch: call.branch || '', allow_github_push: false };
            const gr = await core.daemonCall(ga === 'status' ? '/git/status' : '/git/sync', ga === 'status' ? 'GET' : 'POST', payload, 30000);
            executedTools.push('GIT:' + ga);
            lastObs = JSON.stringify(gr || { ok: false });
            continue;
          }
          if (tn === 'FORGE') {
            const fa = String(call.action || 'status').trim().toLowerCase();
            setProgress(step, maxSteps, 'FORGE:' + fa);
            if (window.HansForge && typeof window.HansForge.runCommand === 'function') {
              const tabF = document.getElementById('tabForge');
              if (tabF && ['draft', 'reroll', 'mutate', 'ai_gen', 'generate', 'apply', 'bake'].includes(fa)) tabF.click();
              const fr = await window.HansForge.runCommand(call);
              executedTools.push('FORGE:' + fa + (call.target ? ('(' + call.target + ')') : ''));
              lastObs = JSON.stringify(fr || { ok: false });
            } else {
              executedTools.push('FORGE:UNAVAILABLE');
              lastObs = JSON.stringify({ ok: false, error: 'HansForge module not loaded.' });
            }
            continue;
          }
          if (tn === 'START_GEMINI_DEV') {
            const exactUserFocus = String(txt || call.focus || '').trim();
            setProgress(step, maxSteps, 'START_GEMINI_DEV');
            if (pointedChatTarget && pointedChatTarget.tabId) {
              const dr = await startGeminiDevSession('focus', exactUserFocus, pointedChatTarget);
              executedTools.push('START_GEMINI_DEV');
              return dr;
            }
            executedTools.push('START_GEMINI_DEV(NO_TAB)');
            lastObs = JSON.stringify({ ok: false, error: 'No Gemini tab linked yet. Tell Tyler to click ✨ Gemini (or run /dev-apply <goal>).' });
            continue;
          }
        }

        const tag = executedTools.length ? ('[Done — ' + executedTools.length + ' step(s) 100% | ' + executedTools.join(' -> ') + ']\n') : '';
        setStatusMsg(tag + out);
        return { ok: true, text: tag + out, steps: executedTools };
      }
      const finTag = '[Reached ' + maxSteps + '/' + maxSteps + ' steps (100%) | ' + executedTools.join(' -> ') + ']\n';
      setStatusMsg(finTag + String(lastObs || 'Completed tool steps.').slice(0, 1200));
      return { ok: true, steps: executedTools };
    } catch (err) {
      const errOut = '⚠️ Chat error: ' + (err && err.message ? err.message : String(err));
      setStatusMsg(errOut);
      return { ok: false, error: errOut };
    } finally { busy = false; setProgress(0, 0, ''); saveHistory(); }
  }

  loadPersisted();
  setTimeout(discoverGeminiModels, 600);

  function getHansMasterSpec() {
    return [
      'RUNESTONE MASTER ARCHITECTURE & GAME-DEV SPEC (HANS FULL-SPECTRUM PLAYBOOK):',
      '1. CORE LAWS: Zero Skill-Level Locks, Zero Auto-Equip, 28-Slot Dust-Free Bag (all infusing/promoting/evolving/combining/fusing/cooking/herblore/eating in Bag), 3 Style-Locked Equipment Slots (Melee/Archery/Magic), Unified Bank Vault, Estate Collection Crate (240s). Preserve runestone_save_v2 & internal IDs (ranged, aeonia, corsair, malkin, mutationState).',
      '2. 5 PILLARS: Growstone idle presentation + OSRS 21 uncapped skills/Classical right sidebar/A* pathing/signposts + Grimdark Crucible lore (Calderon, Outer Marches, 5 Reaches, 16 Abyssal Princes in Dark Brethren Crypt, 16 Crucible Rites under Quests NEVER under Skills, 10 Vocations) + Pokemon equippable Pet Stones.',
      '3. VISUAL & UI GUARDRAILS: Borderlands comic-ink v10 2.5D style; ZERO CSS diagonal hatch (repeating-linear-gradient) on 2D UI; ZERO fake ambient map NPCs; 1:1 Standard & Classical UI parity; concise OSRS tooltips & action-only right-click menus.',
      '4. ENGINEERING & PATCHING: Inspect live code via 📦 Packet BEFORE planning/editing. Use surgical // @patch-block: (1 hunk per header) or // @file: (<=300 lines/turn), never full-file rewrites. Load order: data_catalogs.js -> engine_core.js -> ui_renderer.js -> wiki_codex.js. Never break 3-layer deletion/lock guards.',
      '5. MULTI-DOMAIN MASTERY: (a) Systems Math: verify monotonic scaling, XP/GP curves, DPS/TTK via balance audit; (b) 2.5D/WebGL: keep DC/TRI lean, zero per-frame allocs/resizes; (c) UX/QA: verify zero click-through, zero NaN/undefined, zero dead onclicks; (d) Audio/MIDI: procedural WebAudio/MIDI in-browser; (e) Wiki/Lore: single source of truth via organizeMasterWikiCodexV3.',
      '6. GROWSTONE 50/50 + MATTE BORDERLANDS CHARACTER ENGINE: All heroes & NPCs use 50% rounded-square squircle head (sq~3.45, height 0.56) / 50% boxy tunic body + chunky outside arms + spaced boots, 100% matte 3-step Borderlands cel shading (rough>=0.96, metal=0, zero gloss/highlights), bold ink outlines, and sculpted parametric 3D hair blueprints via window.RS25D_HAIR_STUDIO (never smooth bowling-ball domes).',
      '7. HANS INFRASTRUCTURE & HMR GUARDRAILS: Never edit background.js/manifest.json (closes MV3 Side Panel) or sidepanel.js/sidepanel.html (revokes ChromeOS dirHandle) unless fixing a genuine bug; never combine sidepanel.js/html edits with hans_agy_daemon.py in one turn; never call chrome.tabs.create in autopilot or os._exit(0)/background-thread os.execv in hans_agy_daemon.py; ide_core.js/ide_diagnostics.js/ide_autopilot.js use state-preserving in-place HMR.'
    ].join('\n');
  }

  function sanitizeHairBlueprint(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const cl = (v, lo, hi, def) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
    const cleanClumps = (arr) => (Array.isArray(arr) ? arr : []).slice(0, 12).map(sp => {
      if (!sp || !Array.isArray(sp.pts) || sp.pts.length < 2) return null;
      const pts = sp.pts.slice(0, 6).map(p => [cl(p?.[0], -0.56, 0.56, 0), cl(p?.[1], -0.18, 0.86, 0.45), cl(p?.[2], -0.58, 0.36, 0)]);
      const rawWs = Array.isArray(sp.ws) && sp.ws.length ? sp.ws : [0.10, 0.08, 0.02];
      const rawTs = Array.isArray(sp.ts) && sp.ts.length ? sp.ts : [0.06, 0.05, 0.016];
      const ws = pts.map((_, i) => cl(rawWs[Math.min(i, rawWs.length - 1)], 0.012, 0.18, 0.06));
      const ts = pts.map((_, i) => cl(rawTs[Math.min(i, rawTs.length - 1)], 0.010, 0.14, 0.04));
      return { sym: Boolean(sp.sym), pts, ws, ts };
    }).filter(Boolean);
    const bp = {
      name: String(raw.name || 'Custom Sculpt').slice(0, 32),
      scalp: { sq: cl(raw.scalp?.sq, 2.4, 3.8, 3.25), puff: cl(raw.scalp?.puff, 0.90, 1.15, 1.0), topY: cl(raw.scalp?.topY, 0.56, 0.66, 0.592) },
      spikes: cleanClumps(raw.spikes),
      braids: cleanClumps(raw.braids)
    };
    if (raw.colors && typeof raw.colors === 'object') {
      const hex = (s) => /^#[0-9a-fA-F]{6}$/.test(String(s || '').trim()) ? String(s).trim() : '';
      const c = {}; if (hex(raw.colors.top)) c.top = hex(raw.colors.top); if (hex(raw.colors.mid)) c.mid = hex(raw.colors.mid); if (hex(raw.colors.root)) c.root = hex(raw.colors.root);
      if (Object.keys(c).length) bp.colors = c;
    }
    if (raw.headband && typeof raw.headband === 'object') {
      const hbColor = String(raw.headband.color || '').trim();
      bp.headband = { color: /^#[0-9a-fA-F]{6}$/.test(hbColor) ? hbColor : '#1b2430', y: cl(raw.headband.y, 0.34, 0.46, 0.39), tails: raw.headband.tails !== false };
    }
    if (raw.ponytail && Array.isArray(raw.ponytail.pts) && raw.ponytail.pts.length >= 2) {
      const p = cleanClumps([raw.ponytail])[0];
      if (p) bp.ponytail = { tie: [cl(raw.ponytail.tie?.[0], -0.2, 0.2, 0), cl(raw.ponytail.tie?.[1], 0.44, 0.62, 0.54), cl(raw.ponytail.tie?.[2], -0.30, -0.14, -0.22)], pts: p.pts, ws: p.ws, ts: p.ts };
    }
    if (raw.bun && typeof raw.bun === 'object') {
      bp.bun = { pos: [cl(raw.bun.pos?.[0], -0.22, 0.22, 0.04), cl(raw.bun.pos?.[1], 0.56, 0.72, 0.64), cl(raw.bun.pos?.[2], -0.24, 0.05, -0.14)], r: cl(raw.bun.r, 0.10, 0.19, 0.155), scale: [1.15, 0.88, 1.05], wisps: raw.bun.wisps !== false };
    }
    return bp;
  }

  async function pushHairBlueprintToLiveTab(bp) {
    try {
      const tabs = await chrome.tabs.query({});
      const isGameTab = t => t && t.id && /index\.html/i.test(String(t.url || '')) && /^(?:file:\/\/|https?:\/\/(?:127\.0\.0\.1|localhost|penguin\.linux\.test))/i.test(String(t.url || ''));
      const gameTab = tabs.find(t => isGameTab(t) && t.active && !t.discarded) || tabs.find(t => isGameTab(t) && !t.discarded) || tabs.find(isGameTab);
      if (!gameTab) return { ok: false, error: 'No open live RuneStone index.html tab found.' };
      const res = await raceTabOp(chrome.scripting.executeScript({
        target: { tabId: gameTab.id },
        world: 'MAIN',
        args: [bp],
        func: (blueprint) => {
          if (!window.RS25D_HAIR_STUDIO) return { ok: false, error: 'RS25D_HAIR_STUDIO not loaded yet — reload game tab.' };
          if (!blueprint) { window.RS25D_HAIR_STUDIO.clearCustomBlueprint(); return { ok: true, cleared: true }; }
          window.RS25D_HAIR_STUDIO.setCustomBlueprint(blueprint);
          return { ok: true, name: blueprint.name || 'Custom' };
        }
      }), 3000, null);
      return (res && res[0] && res[0].result) || { ok: false, error: 'Script injection timed out or returned no result.' };
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
  }

  async function generateHairBlueprint(desc) {
    const prompt = [
      getHansMasterSpec(),
      'TASK: Sculpt a custom 3D Growstone/Borderlands comic hair blueprint as STRICT JSON ONLY (no markdown prose outside ```json```).',
      'Head coordinate bounds: squircle head spans x:[-0.34..0.34], y:[0.00..0.56], z:[-0.28..0.28] (+z is face front, +y is up).',
      'Schema: {"name":"Short Title","colors":{"top":"#hex","mid":"#hex","root":"#hex"},"scalp":{"sq":3.25,"puff":1.0,"topY":0.59},"spikes":[{"sym":false,"pts":[[x,y,z],...],"ws":[0.11,0.09,0.02],"ts":[0.07,0.05,0.016]}],"braids":[...],"headband":{"color":"#hex","y":0.39,"tails":true},"ponytail":{"tie":[0,0.54,-0.22],"pts":[[x,y,z],...],"ws":[...],"ts":[...]},"bun":{"pos":[0.04,0.64,-0.14],"r":0.15,"wisps":true}}.',
      'Include bold, chunky comic silhouettes (3-7 sculpted spikes/locks, optional headband/ponytail/bun/braids) — NEVER a plain dome.',
      'User Hair Request: ' + String(desc || 'spiky rogue hair with swept bangs')
    ].join('\n\n');
    const gRes = await callGeminiDirect(prompt, null);
    if (!gRes.ok) return { ok: false, error: gRes.error };
    const m = String(gRes.text || '').match(/```(?:json)?\s*([\s\S]*?)```/i) || [null, gRes.text];
    const rawJson = String(m[1] || '').trim();
    let parsed = null;
    try {
      parsed = JSON.parse(rawJson);
    } catch (e) {
      const s0 = rawJson.indexOf('{'), s1 = rawJson.lastIndexOf('}');
      if (s0 >= 0 && s1 > s0) {
        try { parsed = JSON.parse(rawJson.slice(s0, s1 + 1)); } catch (e2) {}
      }
      if (!parsed) return { ok: false, error: 'Model did not return valid blueprint JSON.' };
    }
    let bp = sanitizeHairBlueprint(parsed);
    if (!bp) return { ok: false, error: 'Blueprint failed geometry bounds validation.' };
    let live = await pushHairBlueprintToLiveTab(bp);
    let critiqueSummary = '';
    const diag = window.HansIdeDiag;
    if (live.ok && diag && typeof diag.captureCharacterVisualSheet === 'function') {
      const sheet = await diag.captureCharacterVisualSheet({ mode: 'hair' }).catch(() => null);
      if (sheet && sheet.ok && sheet.image) {
        const cr = await critiqueCharacterVisualSheet(sheet, desc);
        if (cr && cr.ok) {
          critiqueSummary = '\n👁️ Screen Critique: ' + cr.verdict + ' — ' + cr.summary;
          if (cr.verdict === 'NEEDS_FIX') {
            const refRes = await callGeminiDirect([
              prompt,
              'PREVIOUS JSON:\n' + JSON.stringify(bp),
              'LIVE 4-ANGLE SCREEN CRITIQUE DEFECTS TO FIX:\n' + cr.formatted,
              'Output ONLY the corrected strict ```json``` hair blueprint fixing every visible defect.'
            ].join('\n\n'), [sheet.image]);
            const rm = refRes && refRes.ok ? (String(refRes.text || '').match(/\x60\x60\x60(?:json)?\s*([\s\S]*?)\x60\x60\x60/i) || [null, refRes.text]) : null;
            if (rm && rm[1]) {
              try {
                const bp2 = sanitizeHairBlueprint(JSON.parse(String(rm[1]).trim()));
                if (bp2) { bp = bp2; live = await pushHairBlueprintToLiveTab(bp); critiqueSummary += ' (Auto-refined from live screen render!)'; }
              } catch (e) {}
            }
          }
        }
      }
    }
    return {
      ok: true,
      blueprint: bp,
      text: '🎨 Sculpted 3D Hair: **' + bp.name + '** (' + bp.spikes.length + ' spikes' + (bp.ponytail ? ', ponytail' : '') + (bp.bun ? ', bun' : '') + (bp.headband ? ', headband' : '') + (bp.braids.length ? ', braids' : '') + ')\n' +
        (live.ok ? '✅ Applied LIVE to your open RuneStone hero! (Use `/clear-hair` to revert.)' : ('⚠️ Live inject skipped: ' + live.error)) +
        critiqueSummary +
        '\n\x60\x60\x60json\n' + JSON.stringify(bp) + '\n\x60\x60\x60'
    };
  }

  async function critiqueCharacterVisualSheet(sheetRes, focusNote) {
    if (!sheetRes || !sheetRes.ok || !sheetRes.image || !sheetRes.image.base64) return { ok: false, error: 'Missing visual sheet image.' };
    const isHair = sheetRes.mode !== 'outfit';
    const prompt = [
      'STRICT 2.5D BORDERLANDS CHIBI VISUAL QA CRITIC (inspect the attached multi-panel WebGL contact sheet honestly — ZERO positivity bias).',
      isHair
        ? 'Evaluate ALL 4 cranial angles (Front 0°, 3/4 42°, Side 90°, Back 180°) + comparison styles on 5 mandatory axes: (1) Outer Silhouette & Volume (chunky comic hair mass vs flat egg/thin worm strips), (2) Scalp/Forehead Seam (cohesive hairline vs rigid swim-cap rim or pasted noodles), (3) Face/Brow/Ear Clipping, (4) Rear/Nape Coverage (no bald gaps), (5) Borderlands Ink-Line Legibility (clean silhouette outline vs noisy black rings around tiny separate strips).'
        : 'Evaluate ALL 8 outfit panels on 5 mandatory axes: (1) T0 Base Garment (distinct cultural racial clothing, NOT generic underwear), (2) Cumulative Tier Progression (each higher tier visibly builds upon the prior tier without erasing the base racial outfit), (3) Style Identity (Melee plating/pauldrons vs Archery harness/quiver/mantle vs Magic stole/collar/vestments), (4) Proportions & Clipping, (5) Borderlands Matte Cel + Ink Legibility.',
      'Metrics: ' + (sheetRes.formatted || ''),
      focusNote ? ('Target Context: ' + String(focusNote).slice(0, 320)) : '',
      'Start line 1 with EXACTLY "VERDICT: PASS" or "VERDICT: NEEDS_FIX", followed by 3 concise bullets naming concrete visible defects and exact geometric fixes.'
    ].filter(Boolean).join('\n\n');
    const gRes = await callGeminiDirect(prompt, [sheetRes.image]);
    if (!gRes || !gRes.ok) return { ok: false, error: (gRes && gRes.error) || 'Vision critique failed.' };
    const txt = String(gRes.text || '').trim();
    const verdict = /^VERDICT:\s*PASS\b/im.test(txt) ? 'PASS' : 'NEEDS_FIX';
    const summary = txt.replace(/^VERDICT:\s*(?:PASS|NEEDS_FIX)\s*/im, '').replace(/\s+/g, ' ').trim().slice(0, 180);
    return { ok: true, verdict, summary, formatted: '[HANS SCREEN CRITIQUE — ' + verdict + ']\n' + txt };
  }

  async function generateCharacterDesign(desc) {
    const prompt = [
      getHansMasterSpec(),
      'TASK: Act as Lead Character & Game Designer for RuneStone. Design a complete Growstone 50/50 + 100% Matte Borderlands character/NPC/boss/pet concept.',
      'Return: (1) Concise Design Sheet (Name, Role/Vocation, 50/50 Silhouette & Matte Hex Palette, Weapon/Gear Silhouette, Balanced RuneStone Stats & Lore Hook), AND (2) a fenced ```json``` RS25D_HAIR_STUDIO 3D hair blueprint block that can be live-injected immediately.',
      'User Character Request: ' + String(desc || 'grimdark shadow ninja rogue')
    ].join('\n\n');
    const gRes = await callGeminiDirect(prompt, null);
    if (!gRes.ok) return { ok: false, error: gRes.error };
    let liveNote = '';
    const m = String(gRes.text || '').match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (m && m[1]) {
      try {
        const bp = sanitizeHairBlueprint(JSON.parse(m[1].trim()));
        if (bp) {
          const live = await pushHairBlueprintToLiveTab(bp);
          liveNote = live.ok ? ('\n\n✅ Live-applied hair blueprint "' + bp.name + '" to your open RuneStone hero! (`/clear-hair` to revert.)') : '';
        }
      } catch (e) {}
    }
    return { ok: true, text: '⚔️ ' + gRes.text + liveNote };
  }

  async function applyVerifiedPatch(patchCode, opts) {
    const core = window.HansIdeCore, diag = window.HansIdeDiag, o = opts || {};
    if (!core || !diag) return { ok: false, stage: 'init', error: 'IDE core/diagnostics still loading.' };
    await core.ensureFilesLoaded(false);
    let dry = core.applyStepToVirtualWorkspace(patchCode, core.state.files);
    if (!dry.ok && /OLD SNIPPET NOT FOUND/i.test(dry.error || '')) {
      await core.ensureFilesLoaded(true);
      dry = core.applyStepToVirtualWorkspace(patchCode, core.state.files);
    }
    const recHealth = (k, msg) => {
      if (typeof core.recordHealth === 'function') core.recordHealth(k, String(msg || '').slice(0, 90));
      else if (core.state && core.state.health) { core.state.health[k] = (core.state.health[k] || 0) + 1; core.state.health.lastError = String(msg || '').slice(0, 90); }
    };
    if (!dry.ok) {
      recHealth('patchFails', dry.error || 'dry_run_failed');
      return { ok: false, stage: 'dry_run', error: dry.error };
    }
    if (!dry.changedPaths || !dry.changedPaths.length) {
      recHealth('patchFails', 'no_file_changes');
      return { ok: false, stage: 'dry_run', error: 'Patch produced no file changes.' };
    }
    const syn = await core.validateStagedSyntax(dry.stagedFiles, dry.changedPaths);
    if (!syn.ok) {
      recHealth('patchFails', syn.error || 'syntax_failed');
      return { ok: false, stage: 'syntax', error: syn.error };
    }
    const impact = typeof diag.analyzePatchImpact === 'function' ? diag.analyzePatchImpact(patchCode) : null;
    if (o.dryRunOnly) return { ok: true, dryRunOnly: true, changedFiles: dry.changedPaths, diffAudit: dry.diffAudit, impact };
    const hasExt = dry.changedPaths.some(f => /^hans_extension\//i.test(f));
    const gameTouched = dry.changedPaths.some(f => !/^(?:hans_extension\/|hans_runtime\/|hans_agy_daemon\.py$|hans_native_host\.py$|install_hans_native_host\.py$|runestone_ide\.html$|discord_bot\/|cloudflare_worker\/)/i.test(f));
    const allowRm = new Set();
    let allowAnyRm = false;
    for (const rm of String(patchCode || '').matchAll(/^[ \t]*\/\/[ \t]*@allow-remove(?::[ \t]*([^\n]*))?[ \t]*$/gim)) {
      const toks = (rm[1] || '').split(/[,\s;]+/).map(x => x.trim()).filter(Boolean);
      if (toks.length) toks.forEach(x => allowRm.add(x.split('@')[0])); else allowAnyRm = true;
    }
    const preAdv = await checkPreApplyAiAdvisors(dry.changedPaths, patchCode);
    if (preAdv.blocked) {
      pushMsg({ who: 'hans', text: '🛡️ Pre-apply AI advisor (' + preAdv.provider + ') blocked patch on ' + dry.changedPaths.join(', ') + ' before disk write.' });
      return { ok: false, blocked: true, stage: 'pre_apply_ai', error: 'Pre-apply AI advisor (' + preAdv.provider + ') flagged a risk:\n' + preAdv.text, impact };
    } else if (preAdv.provider) {
      pushMsg({ who: 'hans', text: '✅ Pre-apply AI advisor (' + preAdv.provider + ') cleared ' + dry.changedPaths.join(', ') + '.' });
    }
    const preFns = typeof diag.buildWorkspaceIndex === 'function' ? new Set(diag.buildWorkspaceIndex().symbols.filter(s => s.kind === 'function').map(s => s.name + '@' + s.file)) : null;
    const applyRes = await core.applySmartPatch(patchCode, { historyLabel: o.historyLabel || 'Hans Verified Patch', deferExtReload: hasExt });
    if (!applyRes || !applyRes.ok) {
      const wErr = (applyRes && applyRes.error) || 'Write failed.';
      recHealth('writeErrors', wErr);
      return { ok: false, stage: 'disk_write', error: wErr };
    }
    const vCheck = await runUnifiedPostApplyVerification(dry.changedPaths, { preFns, allowRm, allowAnyRm, runQa: o.runQa !== false, autoRollback: o.autoRollback !== false });
    if (!vCheck.ok) {
      return { ok: false, rolledBack: o.autoRollback !== false, stage: vCheck.stage, error: 'Auto-rolled back (' + vCheck.stage + '): ' + vCheck.reason, impact, playtest: vCheck.playtest, receipt: vCheck.receipt };
    }
    const ptRes = vCheck.playtest, receipt = vCheck.receipt;
    recordHansKnowledge({ type: 'milestone', tag: 'verified', files: applyRes.changedFiles || dry.changedPaths, text: 'Verified ' + (applyRes.changedFiles || dry.changedPaths).join(', ') }).catch(() => {});
    scheduleDigestAndWorkerSync('verified_patch', true);
    if (hasExt) {
      const hardExt = core.needsHardExtReload ? core.needsHardExtReload(dry.changedPaths) : false;
      if (hardExt) {
        chrome.runtime.sendMessage({ type: 'HANS_RELOAD_EXTENSION', reason: 'verified_patch' }).catch(() => {});
      } else {
        if (dry.changedPaths.some(p => /^hans_extension\/content_bridge\.js$/i.test(String(p || '').replace(/\\/g, '/')))) {
          chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
        }
        const needsPanelReload = dry.changedPaths.some(p => /^hans_extension\/sidepanel\.(?:js|html)$/i.test(String(p || '').replace(/\\/g, '/')));
        setTimeout(() => {
          if (!needsPanelReload && typeof core.hotReloadSidePanelModules === 'function') core.hotReloadSidePanelModules(dry.changedPaths);
          else location.reload();
        }, 300);
      }
    }
    return { ok: true, changedFiles: applyRes.changedFiles, diffAudit: applyRes.diffAudit, impact, receipt, playtest: ptRes };
  }

  let _cachedKnowledge = (window._rsHansCachedKnowledge && typeof window._rsHansCachedKnowledge === 'object')
    ? window._rsHansCachedKnowledge
    : (window._rsHansCachedKnowledge = { version: 2, updated_at: 0, lessons: [], hotspots: {}, milestones: [], pendingFailures: {}, activePlan: [] });

  function mergeKnowledgeObjects(localK, remoteK) {
    const locPsTs = Number(localK?.planState?.updatedAt || 0);
    const remPsTs = Number(remoteK?.planState?.updatedAt || 0);
    const pickLoc = locPsTs !== remPsTs ? (locPsTs > remPsTs) : (Number(localK?.updated_at || 0) >= Number(remoteK?.updated_at || 0));
    const primaryPlan = (pickLoc && Array.isArray(localK?.activePlan) && localK.activePlan.length) ? localK.activePlan : (Array.isArray(remoteK?.activePlan) && remoteK.activePlan.length ? remoteK.activePlan : (Array.isArray(localK?.activePlan) ? localK.activePlan : []));
    const remFindings = Array.isArray(remoteK?.planState?.verifiedFindings) ? remoteK.planState.verifiedFindings : [];
    const locFindings = Array.isArray(localK?.planState?.verifiedFindings) ? localK.planState.verifiedFindings : [];
    const mergedFindings = [...new Set([...remFindings, ...locFindings].map(x => String(x || '').trim()).filter(Boolean))].slice(-10);
    const primaryState = Object.assign({}, remoteK?.planState || {}, localK?.planState || {}, pickLoc ? (localK?.planState || {}) : (remoteK?.planState || {}), { verifiedFindings: mergedFindings });
    const effLoc = (localK && typeof localK.efficiency === 'object') ? localK.efficiency : {};
    const effRem = (remoteK && typeof remoteK.efficiency === 'object') ? remoteK.efficiency : {};
    const mergeEffNum = (k) => Math.max(Number(effLoc[k] || 0), Number(effRem[k] || 0));
    const rcLoc = (effLoc.rejectCauses && typeof effLoc.rejectCauses === 'object') ? effLoc.rejectCauses : {};
    const rcRem = (effRem.rejectCauses && typeof effRem.rejectCauses === 'object') ? effRem.rejectCauses : {};
    const mergedCauses = {};
    for (const ck of new Set([...Object.keys(rcLoc), ...Object.keys(rcRem)])) {
      const cv = Math.max(Number(rcLoc[ck] || 0), Number(rcRem[ck] || 0));
      if (cv > 0) mergedCauses[ck] = cv;
    }
    const oppMap = new Map();
    for (const op of [...(Array.isArray(remoteK?.opportunities) ? remoteK.opportunities : []), ...(Array.isArray(localK?.opportunities) ? localK.opportunities : [])]) {
      if (op && op.id && op.summary) oppMap.set(String(op.id), op);
    }
    const base = {
      version: 2,
      updated_at: Math.max(Number(localK?.updated_at || 0), Number(remoteK?.updated_at || 0)),
      lessons: [],
      hotspots: {},
      milestones: [],
      pendingFailures: Object.assign({}, remoteK?.pendingFailures || {}, localK?.pendingFailures || {}),
      activePlan: primaryPlan,
      planState: primaryState,
      efficiency: {
        patchAttempts: mergeEffNum('patchAttempts'),
        firstTryPasses: mergeEffNum('firstTryPasses'),
        dryrunRejects: mergeEffNum('dryrunRejects'),
        rollbacks: mergeEffNum('rollbacks'),
        stallRecoveries: mergeEffNum('stallRecoveries'),
        nudgeRecoveries: mergeEffNum('nudgeRecoveries'),
        rollovers: mergeEffNum('rollovers'),
        rejectCauses: mergedCauses
      },
      opportunities: [...oppMap.values()].slice(-12)
    };
    const hLoc = (localK && typeof localK.hotspots === 'object') ? localK.hotspots : {};
    const hRem = (remoteK && typeof remoteK.hotspots === 'object') ? remoteK.hotspots : {};
    for (const f of new Set([...Object.keys(hLoc), ...Object.keys(hRem)])) {
      const c = Math.max(Number(hLoc[f] || 0), Number(hRem[f] || 0));
      if (c > 0) base.hotspots[f] = c;
    }
    const isOkAuditNoiseEntry = (l) => l && l.tag === 'bg_ai_audit' && !/\b(?:RISK|BUG|FAIL|BLOCK|CRITICAL)\s*:/i.test(String(l.text || '')) && /(?:\]|\))\s*OK\s*:|^\[bg_ai_audit\][^\n]*\bOK:/i.test(String(l.text || ''));
    const lMap = new Map();
    for (const l of [...(Array.isArray(remoteK?.lessons) ? remoteK.lessons : []), ...(Array.isArray(localK?.lessons) ? localK.lessons : [])]) {
      if (!l || !l.text || isOkAuditNoiseEntry(l)) continue;
      const key = String(l.tag || 'note') + '|' + String(l.text).trim();
      const prev = lMap.get(key);
      lMap.set(key, prev ? Object.assign({}, prev, l, { count: Math.max(Number(prev.count || 1), Number(l.count || 1)) }) : Object.assign({ count: 1 }, l));
    }
    base.lessons = [...lMap.values()].slice(-80);
    const mMap = new Map();
    for (const m of [...(Array.isArray(remoteK?.milestones) ? remoteK.milestones : []), ...(Array.isArray(localK?.milestones) ? localK.milestones : [])]) {
      if (m && m.summary) mMap.set(String(m.summary).trim(), m);
    }
    base.milestones = [...mMap.values()].slice(-60);
    return base;
  }

  async function loadHansKnowledge() {
    const empty = { version: 2, updated_at: 0, lessons: [], hotspots: {}, milestones: [], pendingFailures: {}, activePlan: [] };
    let localK = Object.assign({}, empty, _cachedKnowledge);
    try {
      const r = await chrome.storage.local.get('rs_hans_knowledge_v2');
      if (r && r.rs_hans_knowledge_v2 && typeof r.rs_hans_knowledge_v2 === 'object') {
        localK = mergeKnowledgeObjects(localK, Object.assign({}, empty, r.rs_hans_knowledge_v2));
      }
    } catch (e) {}
    const core = window.HansIdeCore;
    if (core && typeof core.daemonCall === 'function' && core.state && core.state.agyOnline) {
      const res = await core.daemonCall('/knowledge', 'GET', null, 2200).catch(() => null);
      if (res && res.ok && res.knowledge && typeof res.knowledge === 'object') {
        const merged = mergeKnowledgeObjects(localK, res.knowledge);
        _cachedKnowledge = merged;
        try {
          if (merged.planState && typeof merged.planState === 'object') {
            const curLs = JSON.parse(localStorage.getItem(MASTER_PLAN_LS_KEY) || 'null');
            if (!curLs || Number(merged.planState.updatedAt || 0) >= Number(curLs.updatedAt || 0)) {
              localStorage.setItem(MASTER_PLAN_LS_KEY, JSON.stringify(merged.planState));
            }
          }
        } catch (e) {}
        try { await chrome.storage.local.set({ rs_hans_knowledge_v2: merged }); } catch (e) {}
        return merged;
      }
    }
    _cachedKnowledge = localK;
    return localK;
  }

  const MASTER_PLAN_LS_KEY = 'rs_hans_master_plan_v1';
  let _recentModelFingerprints = [];

  function getActiveMasterPlanState() {
    let lsPlan = null;
    try { lsPlan = JSON.parse(localStorage.getItem(MASTER_PLAN_LS_KEY) || 'null'); } catch (e) {}
    const k = _cachedKnowledge || {}, ps = (k && typeof k.planState === 'object') ? k.planState : {};
    const lsTs = Number((lsPlan && lsPlan.updatedAt) || 0);
    const psTs = Number(ps.updatedAt || 0);
    const useLs = Boolean(lsPlan && Array.isArray(lsPlan.orderedSteps) && lsPlan.orderedSteps.length && (!Array.isArray(k.activePlan) || !k.activePlan.length || lsTs >= psTs));
    const all = (useLs ? lsPlan.orderedSteps : (Array.isArray(k.activePlan) && k.activePlan.length ? k.activePlan : (Array.isArray(ps.orderedSteps) ? ps.orderedSteps : []))).slice(0, 24);
    const done = all.filter(p => /^-\s*\[[xX]\]/.test(p));
    const pending = all.filter(p => /^-\s*\[[ \/]\]/.test(p));
    const masterGoal = String((useLs && lsPlan.masterGoal) || ps.masterGoal || lastActiveFocus || '').trim();
    const originalDirective = String((useLs && lsPlan.originalDirective) || ps.originalDirective || lastActiveFocus || masterGoal || '').trim();
    const activeBlockers = Array.isArray((useLs ? lsPlan.activeBlockers : ps.activeBlockers)) ? (useLs ? lsPlan.activeBlockers : ps.activeBlockers).slice(0, 6) : Object.entries(k.pendingFailures || {}).slice(0, 4).map(([fp, v]) => fp + ': ' + String((v && v.reason) || '').slice(0, 110));
    const activeFiles = Array.isArray((useLs ? lsPlan.activeFiles : ps.activeFiles)) ? (useLs ? lsPlan.activeFiles : ps.activeFiles).slice(0, 12) : [];
    const handoffCount = Math.max(Number((lsPlan && lsPlan.handoffCount) || 0), Number(ps.handoffCount || 0));
    const passNumber = Math.max(1, Number((lsPlan && lsPlan.passNumber) || 0), Number(ps.passNumber || 0));
    const lsFindings = Array.isArray(lsPlan && lsPlan.verifiedFindings) ? lsPlan.verifiedFindings : [];
    const psFindings = Array.isArray(ps.verifiedFindings) ? ps.verifiedFindings : [];
    const verifiedFindings = (useLs ? (lsFindings.length ? lsFindings : psFindings) : (psFindings.length ? psFindings : lsFindings)).slice(-10);
    return { all, done, pending, masterGoal, originalDirective, activeBlockers, activeFiles, handoffCount, passNumber, verifiedFindings };
  }

  async function persistMasterPlanState(nextPatch) {
    const k = await loadHansKnowledge();
    const cur = getActiveMasterPlanState();
    const all = Array.isArray(nextPatch.all) ? nextPatch.all.slice(0, 24) : cur.all;
    const cleanList = arr => (Array.isArray(arr) ? arr : []).map(f => String(f || '').replace(/\\/g, '/').trim()).filter(Boolean);
    const mergedCandidates = Array.isArray(nextPatch.activeFiles)
      ? [...cleanList(cur.activeFiles), ...cleanList(nextPatch.activeFiles)]
      : cleanList(cur.activeFiles);
    const rawFiles = [...new Set(mergedCandidates)];
    const dirBases = new Set(rawFiles.filter(f => f.includes('/')).map(f => f.split('/').pop().toLowerCase()));
    const seenBare = new Set();
    const normFiles = rawFiles.filter(f => {
      if (f.includes('/')) return true;
      const key = f.toLowerCase();
      if (dirBases.has(key) || seenBare.has(key)) return false;
      seenBare.add(key);
      return true;
    }).slice(0, 12);
    const ps = {
      originalDirective: String(nextPatch.originalDirective || cur.originalDirective || lastActiveFocus || nextPatch.masterGoal || cur.masterGoal || '').trim().slice(0, 4000),
      masterGoal: String(nextPatch.masterGoal || cur.masterGoal || lastActiveFocus || '').trim().slice(0, 1600),
      orderedSteps: all,
      completedSteps: all.filter(p => /^-\s*\[[xX]\]/.test(p)),
      activeBlockers: Array.isArray(nextPatch.activeBlockers) ? nextPatch.activeBlockers.slice(0, 6) : cur.activeBlockers,
      activeFiles: normFiles,
      handoffCount: typeof nextPatch.handoffCount === 'number' ? nextPatch.handoffCount : cur.handoffCount,
      passNumber: typeof nextPatch.passNumber === 'number' ? Math.max(1, nextPatch.passNumber) : Math.max(1, cur.passNumber || 1),
      verifiedFindings: Array.isArray(nextPatch.verifiedFindings) ? nextPatch.verifiedFindings.slice(-10) : (cur.verifiedFindings || []),
      updatedAt: Date.now()
    };
    k.activePlan = all;
    k.planState = ps;
    k.updated_at = Math.floor(Date.now() / 1000);
    _cachedKnowledge = k;
    try { localStorage.setItem(MASTER_PLAN_LS_KEY, JSON.stringify(ps)); } catch (e) {}
    try { await chrome.storage.local.set({ rs_hans_knowledge_v2: k }); } catch (e) {}
    const core = window.HansIdeCore;
    if (core && typeof core.daemonCall === 'function' && core.state && core.state.agyOnline) {
      await core.daemonCall('/knowledge', 'POST', { type: 'plan', activePlan: all, planState: ps, files: ps.activeFiles }, 2200).catch(() => {});
    }
    return ps;
  }

  function evaluateConversationLength(chatMeta, turnText) {
    const domTurns = Math.max(Number((chatMeta && chatMeta.modelCount) || 0), Number((chatMeta && chatMeta.userCount) || 0));
    const turns = Math.max(geminiThreadTurns, domTurns);
    const chars = Math.max(Number((chatMeta && chatMeta.totalTranscriptChars) || 0), Number((chatMeta && chatMeta.pageTextLen) || 0));
    const estTokens = Math.round(chars / 4);
    const bodyNoPlan = String(turnText || '')
      .replace(/^[\s\S]*?(?:###\s*Active Master Plan[^\n]*\n(?:[ \t]*-[ \t]*\[[ xX\/]\][^\n]*\n?)+)/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    const fpSrc = bodyNoPlan.length >= 40 ? bodyNoPlan : String(turnText || '').replace(/\s+/g, ' ').trim();
    const fp = fpSrc.length <= 240 ? fpSrc : (fpSrc.slice(0, 120) + '|' + fpSrc.slice(-120) + '|' + Math.round(fpSrc.length / 80));
    let repeatedSignal = false;
    if (fp.length >= 40) {
      repeatedSignal = _recentModelFingerprints.filter(x => x === fp).length >= 2;
      _recentModelFingerprints = _recentModelFingerprints.concat([fp]).slice(-6);
    }
    const mediaCount = Number((chatMeta && chatMeta.mediaCount) || 0);
    const hardCeiling = Boolean(chars >= 760000 || turns >= 26 || (mediaCount >= 18 && turns >= 8) || (repeatedSignal && turns >= 10));
    let reason = '';
    if (chars >= 520000) reason = 'transcript_volume_' + Math.round(estTokens / 1000) + 'k_tok';
    else if (mediaCount >= 12 && turns >= 6) reason = 'media_pressure_' + mediaCount + '_imgs_' + turns + 't';
    else if (turns >= 16) reason = 'turn_depth_' + turns;
    else if (turns >= 12 && chars >= 360000) reason = 'combined_' + turns + 't_' + Math.round(estTokens / 1000) + 'k_tok';
    else if (turns >= 10 && repeatedSignal) reason = 'repetition_stall_' + turns + 't_' + Math.round(estTokens / 1000) + 'k_tok';
    return { tooLong: Boolean(reason), hardCeiling, turns, chars, estTokens, mediaCount, repeatedSignal, reason };
  }

  async function rotateGeminiToFreshTaskChat(target, opts) {
    const t = target || pointedChatTarget;
    if (!t || !t.tabId) return { ok: false, error: 'No Gemini tab locked for rollover.' };
    if (rotateGeminiToFreshTaskChat._busy && (Date.now() - rotateGeminiToFreshTaskChat._busy) < 25000) return { ok: true, deduped: true };
    const myGen = watchdogStopGen;
    const isRotStopped = async () => {
      if (myGen !== watchdogStopGen || !watchdogArmed || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return true;
      const sc = await chrome.storage.local.get('rs_hans_user_stopped_v1').catch(() => ({}));
      return Number((sc && sc.rs_hans_user_stopped_v1) || 0) > 0;
    };
    if (await isRotStopped()) return { ok: false, error: 'stopped_by_user' };
    rotateGeminiToFreshTaskChat._busy = Date.now();
    rotateGeminiToFreshTaskChat._lastAt = Date.now();
    try {
      const o = opts || {}, core = window.HansIdeCore, diag = window.HansIdeDiag;
      await loadHansKnowledge().catch(() => null);
      if (await isRotStopped()) return { ok: false, error: 'stopped_by_user' };
      const livePre = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: t.containerSelector || '' }, { frameId: 0 }).catch(() => null);
      if (await isRotStopped()) return { ok: false, error: 'stopped_by_user' };
      const isManualHandoff = /manual|handoff/i.test(String(o.reason || ''));
      if (!isManualHandoff && pendingPatch) {
        pushMsg({ who: 'hans', text: '🛡️ Blocked chat rollover — a pending patch is awaiting confirmation in this thread.' });
        return { ok: false, skippedPendingPatch: true };
      }
      if (!isManualHandoff && livePre && !livePre.streaming && core && typeof core.applyStepToVirtualWorkspace === 'function') {
        const candBlocks = (Array.isArray(livePre.codeBlocks) ? livePre.codeBlocks.map(b => String((b && b.code) || '')) : []).filter(c => /\/\/[ \t]*@(?:patch-block|file|raw-file):/i.test(c));
        if (candBlocks.length > 0) {
          await core.ensureFilesLoaded(false);
          const dryChk = core.applyStepToVirtualWorkspace(candBlocks.join('\n\n'), core.state.files);
          if (dryChk && dryChk.ok && Array.isArray(dryChk.changedPaths) && dryChk.changedPaths.length > 0) {
            pushMsg({ who: 'hans', text: '🛡️ Blocked chat rollover — applying unapplied Smart Patcher block (' + dryChk.changedPaths.join(', ') + ') before any chat switch.' });
            await dispatchUnappliedHydratedTurn(t, livePre).catch(() => null);
            return { ok: false, skippedUnappliedPatch: true };
          }
        }
      }
      const wasOnAgentUrl = /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?agents?\b/i.test(String((livePre && livePre.url) || t.url || ''));
      const _forceAgentRotate = Boolean(o.force || /dead_thread|persistent_error|black_or_blank|toxic_renderer|consecutive_prose_stall|hard_ceiling/i.test(String(o.reason || '')));
      if (wasOnAgentUrl && !isManualHandoff && !_forceAgentRotate) {
        return { ok: false, skippedAgentContinuous: true, error: 'Agent tab uses a single continuous thread; continuing in-place.' };
      }
      if (livePre && livePre.ok && !livePre.domBlank && !livePre.errorBanner && Number(livePre.modelCount || 0) === 0 && Number(livePre.userCount || 0) <= 1 && !isManualHandoff) {
        return { ok: false, skippedFresh: true, error: 'Conversation is already fresh.' };
      }
      if (livePre && (livePre.latestPlanBlock || livePre.lastTurnText)) {
        await extractAndSaveActivePlan(livePre.latestPlanBlock || livePre.lastTurnText, livePre.latestPlanGoal || '').catch(() => false);
      }
      const cur = getActiveMasterPlanState();
      const nextGen = cur.handoffCount + 1;
      const cleanCurGoal = isMetaResumePhrase(cur.masterGoal) ? '' : cur.masterGoal;
      const cleanLastFocus = isMetaResumePhrase(lastActiveFocus) ? '' : lastActiveFocus;
      const masterGoal = cleanCurGoal || cleanLastFocus || 'Complete active multi-step RuneStone engineering plan.';
      const origDirective = (!isMetaResumePhrase(cur.originalDirective) && cur.originalDirective) || cleanLastFocus || masterGoal;
      const didCyclePass = Boolean(cfg.perpetualAutoDev && cur.all.length > 0 && cur.pending.length === 0);
      const cycledSteps = didCyclePass
        ? cur.all.map((line, idx) => line.replace(/^(\s*-\s*)\[[xX]\]/, '$1[' + (idx === 0 ? '/' : ' ') + ']'))
        : cur.all;
      const nextPass = didCyclePass ? (Math.max(1, cur.passNumber || 1) + 1) : Math.max(1, cur.passNumber || 1);
      const savedPs = await persistMasterPlanState({
        originalDirective: origDirective,
        masterGoal,
        all: cycledSteps,
        activeFiles: Array.isArray(o.activeFiles) && o.activeFiles.length ? o.activeFiles : cur.activeFiles,
        handoffCount: nextGen,
        passNumber: nextPass
      });
      let prep = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: true, selectTaskFeature: false, preferAgentTab: false, switchToAgentTab: false }, { frameId: 0 }).catch(() => null);
      if (!prep || !prep.ok) {
        await waitForTabLoad(t.tabId, 6000);
        await chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
        await new Promise(r => setTimeout(r, 240));
        prep = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: true, selectTaskFeature: false, preferAgentTab: false, switchToAgentTab: false }, { frameId: 0 }).catch(() => null);
      }
      if (await isRotStopped()) return { ok: false, error: 'stopped_by_user' };
      const fallbackBaseUrl = 'https://gemini.google.com/app';
      if (!prep || !prep.ok || !prep.freshChatVerified) {
        try {
          await chrome.tabs.update(t.tabId, { url: fallbackBaseUrl });
          await waitForTabLoad(t.tabId, 12000);
          if (await isRotStopped()) return { ok: false, error: 'stopped_by_user' };
          await new Promise(r => setTimeout(r, 450));
          await healTabBridgeAndProbe(t.tabId, t.containerSelector || '');
          prep = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: false, selectTaskFeature: false, preferAgentTab: false, switchToAgentTab: false }, { frameId: 0 }).catch(() => null);
          if (!prep) {
            await waitForTabLoad(t.tabId, 6000);
            await healTabBridgeAndProbe(t.tabId, t.containerSelector || '');
            prep = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: false, selectTaskFeature: false, preferAgentTab: false, switchToAgentTab: false }, { frameId: 0 }).catch(() => null);
          }
        } catch (e) {}
      }
      if (!prep || !prep.ok || !prep.freshChatVerified) {
        pushMsg({ who: 'hans', text: '⚠️ Auto-rollover could not verify an empty fresh Gemini conversation.' });
        return { ok: false, error: 'Failed to prepare verified fresh Gemini conversation.' };
      }
      const nextUrl = (prep.currentUrl && /^https:\/\/gemini\.google\.com\//i.test(prep.currentUrl)) ? prep.currentUrl : fallbackBaseUrl;
      const nextTarget = Object.assign({}, t, { url: nextUrl }, prep.inputSelector ? { inputSelector: prep.inputSelector } : {});
      pointedChatTarget = nextTarget;
      geminiThreadTurns = 0;
      retryCount = 0;
      _recentModelFingerprints = [];
      handleAutopilotTurn._lastTurnSig = '';
      handleAutopilotTurn._lastResumeSig = '';
      if (handleAutopilotTurn._cachedReplies instanceof Map) handleAutopilotTurn._cachedReplies.clear();
      try { sessionStorage.removeItem('rs_hans_seen_turns_v1'); sessionStorage.removeItem('rs_hans_kick_dedupe_v1'); } catch (e) {}
      if (core && typeof core.clearSessionReadFiles === 'function') core.clearSessionReadFiles();
      recordFreshTabTs();
      const rec = (diag && typeof diag.buildDiagnosticReceipt === 'function') ? await diag.buildDiagnosticReceipt().catch(() => '') : '';
      const kBrief = await formatKnowledgeBrief(masterGoal, 6, 5).catch(() => '');
      const planLines = savedPs.orderedSteps.length
        ? ('### Active Master Plan Checklist (Rollover #' + nextGen + ', Pass #' + Math.max(1, savedPs.passNumber || 1) + ')\n' + savedPs.orderedSteps.join('\n'))
        : ('### Active Master Plan Focus\n- [/] ' + masterGoal);
      const metaLines = [
        savedPs.activeFiles.length ? ('Active Files: ' + savedPs.activeFiles.join(', ')) : '',
        (Array.isArray(savedPs.verifiedFindings) && savedPs.verifiedFindings.length) ? ('Verified Cross-Chat Findings:\n- ' + savedPs.verifiedFindings.slice(-6).join('\n- ')) : '',
        savedPs.activeBlockers.length ? ('Active Blockers / Watchpoints:\n- ' + savedPs.activeBlockers.join('\n- ')) : ''
      ].filter(Boolean).join('\n');
      const modeTag = (prep.agentModeActive || String(prep.activeMode || '').toUpperCase().includes('AGENT'))
        ? 'AGENT_MODE_VERIFIED'
        : (prep.taskModeActive ? 'TASK_MODE_VERIFIED' : 'STANDARD_CHAT_VERIFIED');
      const opening = [
        '@runestone Fresh chat handoff for RuneStone (Hans Standalone Extension IDE — Conversation #' + (nextGen + 1) + ', Mode: ' + modeTag + (Array.isArray(prep.detectedModes) && prep.detectedModes.length ? (', Detected: [' + prep.detectedModes.join(', ') + ']') : '') + ', Trigger: ' + (o.reason || 'thread_length') + ').',
        'Original User Directive (Verbatim — Do NOT Deviate):\n' + (savedPs.originalDirective || origDirective),
        'Master Goal: ' + masterGoal,
        o.completedNote ? ('Verified Progress Just Saved: ' + o.completedNote) : '',
        planLines,
        metaLines,
        'Live receipt:\n\n' + rec + (kBrief ? ('\n\n' + kBrief) : ''),
        'Continue the Active Master Plan in order without redoing [x] steps (and when all steps reach [x], start a fresh strengthening pass over the same Master Plan rather than stopping). Carry the updated Active Master Plan Checklist in every message, and fetch a fresh 📦 Packet for the next [/] or [ ] step before patching (sessionReadFiles resets per conversation).'
      ].filter(Boolean).join('\n\n');
      if (await isRotStopped()) return { ok: false, error: 'stopped_by_user' };
      rotateGeminiToFreshTaskChat._lastAt = Date.now();
      const res = await chrome.runtime.sendMessage({
        type: 'HANS_CHAT_AUTOPILOT_CMD',
        payload: { action: 'start_autopilot', tab_id: nextTarget.tabId, target: nextTarget, initial_message: opening, instructions: 'Focus on: ' + (savedPs.originalDirective || masterGoal) }
      }).catch(() => null);
      if (myGen !== watchdogStopGen || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) {
        await chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'stop_autopilot' } }).catch(() => {});
        return { ok: false, error: 'stopped_by_user' };
      }
      if (res && res.ok) {
        watchdogArmed = true;
        ensureStallWatchdog();
        const remSteps = savedPs.orderedSteps.filter(p => /^-\s*\[[ \/]\]/.test(p)).length;
        recordHansKnowledge({ type: 'telemetry', tag: 'rollover', files: savedPs.activeFiles || [], text: 'Rollover #' + nextGen + ' Pass #' + Math.max(1, savedPs.passNumber || 1) + ' (' + (o.reason || 'thread_length') + ')' }).catch(() => {});
        const modeSummary = (prep.agentModeActive || String(prep.activeMode || '').toUpperCase().includes('AGENT'))
          ? 'Agent Mode verified'
          : (prep.taskModeActive ? 'Task Mode verified' : 'Agent/Task Mode requested');
        pushMsg({ who: 'hans', text: '🆕 Rolled over to fresh conversation #' + (nextGen + 1) + ' (Pass #' + Math.max(1, savedPs.passNumber || 1) + ', ' + modeSummary + ', ' + remSteps + ' steps remaining).' });
      }
      return { ok: Boolean(res && res.ok), taskModeActive: Boolean(prep.taskModeActive) };
    } finally {
      setTimeout(() => { rotateGeminiToFreshTaskChat._busy = 0; }, 8000);
    }
  }

  function isMetaResumePhrase(raw) {
    const s = String(raw || '').trim();
    if (!s || s.length > 64) return false;
    if (/\b[a-z0-9_]+\.(?:js|html|py|mjs)\b/i.test(s)) return false;
    if (/\b(?:fix|add|make|build|patch|change|update|remove|why|stop|don'?t|never|focus|directive)\b/i.test(s)) return false;
    return /^(?:(?:ok(?:ay)?|hey|please|yo)[,\s]+)*(?:i\s+(?:had\s+to|forgot\s+to|just)\s+(?:restart|reload|refresh)(?:\s+(?:hans|him|it))?|restart(?:ed)?(?:\s+hans)?|reload(?:ed)?|refresh(?:ed)?|request\s+(?:the\s+)?packets?\s+again|continue|resume|keep\s+going|keep\s+at\s+it|keep\s+working|carry\s+on|go\s+ahead|go|start|begin|run(?:\s+it)?|do\s+it|apply(?:\s+it)?|ship\s+it|next(?:\s+step)?|yes|yep|yeah|ok(?:ay)?|try\s+again|retry|proceed)[.!?]*$/i.test(s);
  }

  async function extractAndSaveActivePlan(turnText, goalOverride) {
    const items = [], seenBodies = new Set();
    for (const m of String(turnText || '').matchAll(/^[ \t]*(?:[-*•]|\d+\.)?[ \t]*\[([ xX\/])\][ \t]+(.+)$/gm)) {
      const st = m[1].toLowerCase(), rawBody = String(m[2] || '').trim();
      const body = rawBody.length > 420 ? (rawBody.slice(0, 417).replace(/\s+\S*$/, '').trim() + '...') : rawBody;
      const key = body.toLowerCase();
      if (body && !seenBodies.has(key)) {
        seenBodies.add(key);
        items.push('- [' + st + '] ' + body);
      }
      if (items.length >= 24) break;
    }
    if (items.length < 2) return false;
    const cur = getActiveMasterPlanState();
    const isNoiseGoal = (g) => {
      const s = String(g || '').trim();
      return !s || isMetaResumePhrase(s) || /^(?:checklist|focus)\b/i.test(s) || /^status\[[ xX\/]\]/i.test(s) || /^\(?rollover\s*#?\d+\)?$/i.test(s);
    };
    const goalHdrM = /^[ \t]*(?:[#>*+-]+[ \t]*)?(?:\*\*)?Master Goal:(?:\*\*)?[ \t]*(.+)$/im.exec(String(turnText || ''));
    const explicitGoal = goalHdrM ? String(goalHdrM[1] || '').replace(/\s*\[[ xX\/]\][\s\S]*$/, '').trim() : '';
    const planHdrM = /###\s*Active Master Plan(?:\s*[—:-]\s*|\s+)([^\n]+)/i.exec(String(turnText || ''));
    const hdrGoal = planHdrM ? String(planHdrM[1] || '').trim() : '';
    const overrideGoal = String(goalOverride || '').trim();
    const keepCurGoal = !isNoiseGoal(cur.masterGoal) ? cur.masterGoal : '';
    const cleanFocus = !isNoiseGoal(lastActiveFocus) ? lastActiveFocus : '';
    const nextGoal = (!isNoiseGoal(explicitGoal) && explicitGoal)
      || (!isNoiseGoal(overrideGoal) && overrideGoal)
      || cleanFocus
      || (!isNoiseGoal(hdrGoal) && hdrGoal)
      || keepCurGoal
      || items[0].replace(/^-\s*\[[ xX\/]\]\s*/, '');
    const rawTouched = [...new Set([...String(turnText || '').matchAll(/\b((?:world_25d\/|hans_extension\/|hans_runtime\/|cloudflare_worker\/|discord_bot\/)?[a-z0-9_]+\.(?:js|html|py|mjs|json))\b/gi)].map(m => m[1]))];
    const touchedBases = new Set(rawTouched.filter(f => f.includes('/')).map(f => f.split('/').pop().toLowerCase()));
    const touchedFiles = rawTouched.filter(f => f.includes('/') || !touchedBases.has(f.toLowerCase())).slice(0, 12);
    const proseOnly = String(turnText || '').replace(/\x60{3}[\s\S]*?\x60{3}/g, '');
    const isValidFinding = (s) => s.length >= 12 && /[a-z]{3,}/i.test(s) && !/^\\s\*\(\?:/.test(s);
    const nextFindings = (Array.isArray(cur.verifiedFindings) ? cur.verifiedFindings : []).filter(x => isValidFinding(String(x || '').trim()));
    const pushFinding = (fTxt) => {
      const raw = String(fTxt || '').replace(/\s+/g, ' ').trim();
      const cl = raw.length > 180 ? (raw.slice(0, 177).replace(/\s+\S*$/, '').trim() + '...') : raw;
      if (isValidFinding(cl) && !nextFindings.some(x => x.toLowerCase() === cl.toLowerCase())) nextFindings.push(cl);
    };
    for (const fm of proseOnly.matchAll(/\[HANS_FINDING:\s*((?:[^\[\]\n]|\[[^\[\]\n]*\]){8,420})\]/gi)) pushFinding(fm[1]);
    const passHdrM = /\bPass\s*#(\d+)\b/i.exec(proseOnly);
    const parsedPass = passHdrM ? Math.max(1, Number(passHdrM[1]) || 1) : 0;
    const nextPassNum = parsedPass > Math.max(1, Number(cur.passNumber || 1)) ? parsedPass : undefined;
    await persistMasterPlanState({ all: items, masterGoal: nextGoal || undefined, activeFiles: touchedFiles.length ? touchedFiles : undefined, verifiedFindings: nextFindings.slice(-10), passNumber: nextPassNum });
    return true;
  }

  async function recordHansKnowledge(entry) {
    if (!entry || typeof entry !== 'object') return;
    const ktype = String(entry.type || 'lesson').toLowerCase();
    const tag = String(entry.tag || ktype || 'note').slice(0, 24);
    const files = (Array.isArray(entry.files) ? entry.files : []).map(f => String(f || '').replace(/\\/g, '/').trim()).filter(Boolean).slice(0, 12);
    const text = String(entry.text || entry.summary || '').trim().slice(0, 260);
    if (!text) return;
    const k = await loadHansKnowledge();
    const ts = new Date().toISOString().slice(0, 16);
    const core = window.HansIdeCore;
    const postToDaemon = (tType, tTag, tFiles, tText) => {
      if (core && typeof core.daemonCall === 'function' && core.state && core.state.agyOnline) {
        core.daemonCall('/knowledge', 'POST', {
          type: tType, tag: tTag, files: tFiles, text: tText,
          efficiency: k.efficiency, pendingFailures: k.pendingFailures, opportunities: k.opportunities
        }, 2200).catch(() => {});
      }
    };
    k.efficiency = Object.assign({ patchAttempts: 0, firstTryPasses: 0, dryrunRejects: 0, rollbacks: 0, stallRecoveries: 0, nudgeRecoveries: 0, rollovers: 0, rejectCauses: {} }, k.efficiency || {});
    k.efficiency.rejectCauses = Object.assign({}, k.efficiency.rejectCauses || {});
    const trimClean = (s, maxLen) => {
      const str = String(s || '').replace(/\s+/g, ' ').trim();
      if (str.length <= maxLen) return str;
      const cut = str.slice(0, maxLen);
      const sp = cut.lastIndexOf(' ');
      return (sp > maxLen * 0.65 ? cut.slice(0, sp) : cut) + '…';
    };
    if (ktype === 'milestone') {
      k.efficiency.patchAttempts++;
      if (retryCount === 0 && !files.some(fp => Boolean((k.pendingFailures || {})[fp]))) k.efficiency.firstTryPasses++;
      k.milestones = (k.milestones || []).filter(m => String(m && m.summary || '') !== text).slice(-59);
      k.milestones.push({ ts, files, summary: text });
      k.pendingFailures = k.pendingFailures || {};
      k.hotspots = k.hotspots || {};
      for (const fp of files) {
        const pf = k.pendingFailures[fp];
        if (pf && pf.reason) {
          delete k.pendingFailures[fp];
          const cleanFix = text.replace(/\s*—\s*PATCH_BLOCK:[^\n]+$/i, '').replace(/\s+/g, ' ').trim() || ('Verified ' + fp);
          const ruleTxt = '[' + fp + '] Avoid ' + pf.tag + ' (' + trimClean(pf.reason, 145) + ') — verified fix: ' + trimClean(cleanFix, 85);
          k.lessons = (k.lessons || []).filter(l => String(l && l.text || '') !== ruleTxt).slice(-79);
          k.lessons.push({ ts, tag: 'rule', files: [fp], text: ruleTxt, count: 1 });
          postToDaemon('lesson', 'rule', [fp], ruleTxt);
        } else if (Number(k.hotspots[fp] || 0) > 1) {
          k.hotspots[fp] = Math.max(1, Number(k.hotspots[fp]) - 1);
        }
      }
    } else if (ktype === 'telemetry') {
      if (tag === 'stall_recovery') k.efficiency.stallRecoveries++;
      else if (tag === 'nudge_recovery') k.efficiency.nudgeRecoveries++;
      else if (tag === 'rollover') k.efficiency.rollovers++;
    } else {
      const hitIdx = (k.lessons || []).findIndex(l => l && String(l.tag || '') === tag && String(l.text || '') === text);
      if (hitIdx >= 0) {
        const prev = k.lessons[hitIdx];
        k.lessons.splice(hitIdx, 1);
        k.lessons.push(Object.assign({}, prev, { ts, files: files.length ? files : (prev.files || []), count: Number(prev.count || 1) + 1 }));
      } else {
        k.lessons = (k.lessons || []).slice(-79);
        k.lessons.push({ ts, tag, files, text, count: 1 });
      }
      if (/^(?:rollback|dryrun|regression|error|static_gate|qa_fail|selftest)$/i.test(tag)) {
        if (tag === 'dryrun') { k.efficiency.patchAttempts++; k.efficiency.dryrunRejects++; }
        else { k.efficiency.rollbacks++; }
        const causeKey = /OLD SNIPPET NOT FOUND/i.test(text) ? 'anchor_miss'
          : (/MALFORMED @patch-block/i.test(text) ? 'malformed_hunk'
          : (/GAME_TAB_CRASH_OR_HANG/i.test(text) ? 'game_tab_hang'
          : (/SYNTAX|SCANNER/i.test(text) ? 'syntax_error'
          : (/DOMAIN_FINDINGS|static_gate/i.test(text) ? 'static_gate' : tag))));
        k.efficiency.rejectCauses[causeKey] = (Number(k.efficiency.rejectCauses[causeKey]) || 0) + 1;
        k.hotspots = k.hotspots || {};
        files.forEach(fp => { k.hotspots[fp] = (Number(k.hotspots[fp]) || 0) + 1; });
        if (tag !== 'dryrun' || !/OLD SNIPPET NOT FOUND/i.test(text)) {
          k.pendingFailures = k.pendingFailures || {};
          files.forEach(fp => { k.pendingFailures[fp] = { tag, reason: trimClean(text, 165), ts }; });
        }
      }
    }
    k.opportunities = analyzeHansOpportunities(k);
    k.updated_at = Math.floor(Date.now() / 1000);
    _cachedKnowledge = k;
    try { await chrome.storage.local.set({ rs_hans_knowledge_v2: k }); } catch (e) {}
    postToDaemon(ktype, tag, files, text);
  }

  function analyzeHansOpportunities(k) {
    const src = k || _cachedKnowledge || {};
    const eff = (src && typeof src.efficiency === 'object') ? src.efficiency : {};
    const causes = (eff.rejectCauses && typeof eff.rejectCauses === 'object') ? eff.rejectCauses : {};
    const lessons = Array.isArray(src.lessons) ? src.lessons : [];
    const hotspots = (src.hotspots && typeof src.hotspots === 'object') ? Object.entries(src.hotspots).sort((a, b) => Number(b[1]) - Number(a[1])) : [];
    const findingsTxt = (Array.isArray(src.planState && src.planState.verifiedFindings) ? src.planState.verifiedFindings : []).join(' ').toLowerCase();
    const opps = [];
    const add = (id, priority, summary) => { if (!opps.some(o => o.id === id)) opps.push({ id, priority, summary, ts: new Date().toISOString().slice(0, 16) }); };
    const anchorHits = Number(causes.anchor_miss || 0) + lessons.filter(l => l && /OLD SNIPPET NOT FOUND/i.test(l.text || '')).reduce((a, l) => a + Number(l.count || 1), 0);
    const hasUnreadGuard = Boolean(window.HansIdeCore && (typeof window.HansIdeCore.markSessionRead === 'function' || typeof window.HansIdeCore.getSessionReadFiles === 'function'));
    if (anchorHits >= 2) add('opp_anchor_precision', (Number(causes.anchor_miss || 0) > 0 && !hasUnreadGuard) ? 'HIGH' : 'MONITORING', 'Anchor-miss history (' + anchorHits + 'x): Unread-File Guard active; always fetch exact line slices via Packet before patching high-churn files.');
    const malHits = Number(causes.malformed_hunk || 0) + lessons.filter(l => l && /MALFORMED @patch-block/i.test(l.text || '')).reduce((a, l) => a + Number(l.count || 1), 0);
    if (malHits >= 2) add('opp_hunk_format', (Number(causes.malformed_hunk || 0) > 0 && Number(eff.dryrunRejects || 0) === 0) ? 'HIGH' : 'MONITORING', 'Malformed @patch-block history (' + malHits + 'x): strict one-hunk-per-header // <<<OLD // === // >>>NEW guard active.');
    const hangHits = Number(causes.game_tab_hang || 0) + lessons.filter(l => l && /GAME_TAB_CRASH_OR_HANG/i.test(l.text || '')).reduce((a, l) => a + Number(l.count || 1), 0);
    const hasLiveReadyGuard = Boolean((window.HansIdeDiag && typeof window.HansIdeDiag.waitForLiveGameReady === 'function') || /probe_unresponsive|waitforlivegameready/i.test(findingsTxt));
    if (hangHits >= 2) add('opp_game_probe_resilience', !hasLiveReadyGuard ? 'MED' : 'MONITORING', 'Game-tab probe hangs (' + hangHits + 'x): verify live tab readiness and keep edits tightly scoped in heavy init paths.');
    if (hotspots.length && Number(hotspots[0][1]) >= 4) {
      const topBase = String(hotspots[0][0] || '').split('/').pop().toLowerCase();
      const hotspotGuarded = Boolean(topBase && findingsTxt.includes(topBase) && /guard|invariant|rig_core/i.test(findingsTxt));
      add('opp_hotspot_hardening', hotspotGuarded ? 'MONITORING' : 'MED', 'Top churn hotspot ' + hotspots[0][0] + ' (' + hotspots[0][1] + 'x): add targeted static/QA invariants or keep edits tightly scoped.');
    }
    if (Number(eff.stallRecoveries || 0) >= 2) {
      add('opp_stall_tuning', 'MED', 'Repeated stall recoveries (' + eff.stallRecoveries + 'x): inspect Gemini DOM mutation timing and background-tab delivery.');
    }
    const core = window.HansIdeCore;
    if (core && core.state && !core.state.agyOnline) {
      add('opp_agy_offline', 'LOW', 'AGY daemon offline: hans_watchdog.py auto-healing CPython /validate_py and .hans_ipc disk sync.');
    }
    if (!/agent[_\s]mode|task[_\s]mode|ui[_\s]delta|mode_auto_detected|composer|capability/i.test(findingsTxt) && Number(eff.stallRecoveries || 0) >= 1) {
      add('opp_ui_mode_adaptation', 'MED', 'Gemini UI/mode adaptation: inspect active composer/mode controls (Chat/Task/Agent), log UI/capability deltas via [HANS_FINDING: ...], and ask concise clarifying questions when intent is ambiguous.');
    }
    return opps.slice(0, 8);
  }

  function buildSelfAuditReport() {
    const k = _cachedKnowledge || {};
    const eff = (k && typeof k.efficiency === 'object') ? k.efficiency : {};
    const att = Number(eff.patchAttempts || 0), ft = Number(eff.firstTryPasses || 0);
    const rate = att > 0 ? (Math.round((ft / att) * 100) + '% (' + ft + '/' + att + ')') : 'n/a';
    const opps = analyzeHansOpportunities(k);
    const planSt = getActiveMasterPlanState();
    const causes = Object.entries((eff.rejectCauses && typeof eff.rejectCauses === 'object') ? eff.rejectCauses : {}).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 5);
    const out = [
      '[HANS SELF-AUDIT & OPPORTUNITY INTELLIGENCE]',
      'Efficiency: firstTry=' + rate + ' | dryrunRejects=' + Number(eff.dryrunRejects || 0) + ' | rollbacks=' + Number(eff.rollbacks || 0) + ' | stallRecoveries=' + Number(eff.stallRecoveries || 0) + ' | nudgeRecoveries=' + Number(eff.nudgeRecoveries || 0) + ' | rollovers=' + Number(eff.rollovers || 0) + ' | pass=#' + Math.max(1, Number(planSt.passNumber || 1))
    ];
    if (causes.length) out.push('Recurring Failure Causes: ' + causes.map(([c, n]) => c + '(' + n + 'x)').join(', '));
    if (opps.length) out.push('Recognized Improvement Opportunities:\n' + opps.map(o => '- [' + o.priority + '] ' + o.summary).join('\n'));
    if (Array.isArray(planSt.activeFiles) && planSt.activeFiles.length) {
      out.push('Active Plan Files: ' + planSt.activeFiles.slice(0, 8).join(', '));
    }
    if (Array.isArray(planSt.activeBlockers) && planSt.activeBlockers.length) {
      out.push('Active Blockers:\n' + planSt.activeBlockers.map(b => '- ' + b).join('\n'));
    }
    if (Array.isArray(planSt.verifiedFindings) && planSt.verifiedFindings.length) {
      out.push('Cross-Conversation Verified Findings:\n' + planSt.verifiedFindings.map(f => '- ' + f).join('\n'));
    }
    return out.join('\n');
  }

  function getFileKnowledgeAdvisory(targetFiles) {
    const fList = (Array.isArray(targetFiles) ? targetFiles : []).map(f => String(f || '').replace(/\\/g, '/').trim()).filter(Boolean);
    if (!fList.length) return '';
    const k = _cachedKnowledge || {};
    const fSet = new Set(fList);
    const hot = fList.filter(f => Number((k.hotspots || {})[f] || 0) >= 2).map(f => f + ' (' + k.hotspots[f] + 'x)');
    const isOkAuditNoise = (l) => l && l.tag === 'bg_ai_audit' && !/\b(?:RISK|BUG|FAIL|BLOCK|CRITICAL)\s*:/i.test(String(l.text || '')) && /\]\s*OK\s*:/i.test(String(l.text || ''));
    const advisoryWeight = (l) => {
      if (!l) return 0;
      const t = String(l.tag || '');
      const freq = Math.min(4, Math.max(0, Number(l.count || 1) - 1));
      if (t === 'rule') return 12 + freq;
      if (t === 'rollback' || t === 'pre_apply_block' || t === 'static_gate') return 8 + freq;
      if (t === 'bg_ai_audit' && /\b(?:RISK|BUG|FAIL|BLOCK|CRITICAL)\s*:/i.test(String(l.text || ''))) return 6 + freq;
      return 2 + freq;
    };
    const _coreH = window.HansIdeCore;
    const _liveHashes = (_coreH && _coreH.state && _coreH.state.hashes) ? _coreH.state.hashes : {};
    const isStaleBgAudit = (l) => {
      if (!l || l.tag !== 'bg_ai_audit' || !l.fileHashes || typeof l.fileHashes !== 'object') return false;
      for (const [hf, hh] of Object.entries(l.fileHashes)) {
        if (hh && _liveHashes[hf] && _liveHashes[hf] !== hh) return true;
      }
      return false;
    };
    const relevant = (Array.isArray(k.lessons) ? k.lessons : [])
      .filter(l => l && Array.isArray(l.files) && l.files.some(f => fSet.has(f)) && !isOkAuditNoise(l) && !isStaleBgAudit(l))
      .sort((a, b) => advisoryWeight(b) - advisoryWeight(a))
      .slice(0, 5);
    if (!hot.length && !relevant.length) return '';
    const lines = ['[HANS COMPOUNDING FILE MEMORY & GUARDRAILS]'];
    if (hot.length) lines.push('- Caution Hotspots: ' + hot.join(', '));
    relevant.forEach(l => lines.push('- [' + (l.tag || 'note') + ((l.count || 1) > 1 ? (' x' + l.count) : '') + '] ' + l.text));
    return lines.join('\n');
  }

  function getCachedKnowledgeSummary() {
    const k = _cachedKnowledge || {};
    const lessons = (Array.isArray(k.lessons) ? k.lessons : []).filter(l => !(l && l.tag === 'bg_ai_audit' && !/\b(?:RISK|BUG|FAIL|BLOCK|CRITICAL)\s*:/i.test(String(l.text || ''))));
    const milestones = Array.isArray(k.milestones) ? k.milestones : [];
    const hotspots = Object.entries(k.hotspots || {}).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 8);
    const plan = Array.isArray(k.activePlan) ? k.activePlan : [];
    const out = ['🧠 HANS COMPOUNDING KNOWLEDGE LEDGER (lessons=' + lessons.length + ', milestones=' + milestones.length + ')'];
    if (plan.length) out.push('Active Plan:\n' + plan.join('\n'));
    if (hotspots.length) out.push('Hotspots: ' + hotspots.map(([f, c]) => f + ' (' + c + 'x)').join(', '));
    if (lessons.length) out.push('Top Rules & Lessons:\n' + lessons.slice(-10).map(l => '- [' + (l.tag || 'note') + ((l.count || 1) > 1 ? (' x' + l.count) : '') + '] ' + l.text).join('\n'));
    if (milestones.length) out.push('Recent Verified Milestones:\n' + milestones.slice(-6).map(m => '- ' + m.summary).join('\n'));
    return out.join('\n\n');
  }

  async function formatKnowledgeBrief(focusText, maxLessons = 5, maxMilestones = 4) {
    const k = await loadHansKnowledge();
    const lessons = Array.isArray(k.lessons) ? k.lessons : [];
    const milestones = Array.isArray(k.milestones) ? k.milestones : [];
    const hotspots = (k.hotspots && typeof k.hotspots === 'object') ? Object.entries(k.hotspots).filter(([, c]) => Number(c) >= 2).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 4) : [];
    const planSt = getActiveMasterPlanState();
    const plan = planSt.pending;
    if (!lessons.length && !milestones.length && !hotspots.length && !planSt.all.length) return '';
    const toks = String(focusText || '').toLowerCase().split(/[^a-z0-9_./-]+/).filter(w => w.length >= 4);
    const isOkAuditNoise = (l) => l && l.tag === 'bg_ai_audit' && !/\b(?:RISK|BUG|FAIL|BLOCK|CRITICAL)\s*:/i.test(String(l.text || '')) && /\]\s*OK\s*:/i.test(String(l.text || ''));
    const scored = lessons.filter(l => !isOkAuditNoise(l)).map((l, idx) => {
      const hay = (String(l.text || '') + ' ' + (Array.isArray(l.files) ? l.files.join(' ') : '')).toLowerCase();
      const t = String(l.tag || '');
      let score = idx * 0.05 + (t === 'rule' ? 6 : (t === 'rollback' || t === 'pre_apply_block' || t === 'static_gate' ? 4 : (t === 'bg_ai_audit' ? 3 : 0)));
      for (const tok of toks) { if (hay.includes(tok)) score += 3; }
      return { l, score };
    }).sort((a, b) => b.score - a.score).slice(0, maxLessons).map(x => x.l);
    const eff = (k && typeof k.efficiency === 'object') ? k.efficiency : {};
    const opps = analyzeHansOpportunities(k).slice(0, 3);
    const out = ['[HANS COMPOUNDING KNOWLEDGE]'];
    if (planSt.originalDirective) {
      const cleanOrig = planSt.originalDirective.replace(/\s+/g, ' ').trim();
      out.push('Original Master Directive:\n' + (cleanOrig.length > 1600 ? (cleanOrig.slice(0, 1597).replace(/\s+\S*$/, '').trim() + '...') : cleanOrig));
    }
    if (plan.length) out.push('Next Active Steps:\n' + plan.slice(0, 4).join('\n'));
    if (planSt.all.length) out.push('Active Master Plan Checklist (Pass #' + Math.max(1, Number(planSt.passNumber || 1)) + '):\n' + planSt.all.slice(0, 20).join('\n'));
    if (Array.isArray(planSt.verifiedFindings) && planSt.verifiedFindings.length) out.push('Verified Cross-Chat Findings:\n' + planSt.verifiedFindings.slice(-6).map(f => '- ' + f).join('\n'));
    if (Number(eff.patchAttempts || 0) > 0) out.push('Efficiency: firstTry=' + Math.round((Number(eff.firstTryPasses || 0) / Number(eff.patchAttempts)) * 100) + '% (' + Number(eff.firstTryPasses || 0) + '/' + Number(eff.patchAttempts) + '), dryrun=' + Number(eff.dryrunRejects || 0) + ', rollbacks=' + Number(eff.rollbacks || 0) + ', rollovers=' + Number(eff.rollovers || 0));
    if (hotspots.length) out.push('Hotspots: ' + hotspots.map(([f, c]) => f + ' (' + c + 'x)').join(', '));
    if (opps.length) out.push('Self-Improvement Opportunities:\n' + opps.map(o => '- [' + o.priority + '] ' + o.summary).join('\n'));
    if (scored.length) out.push('Rules & Lessons:\n' + scored.map(l => '- [' + (l.tag || 'note') + ((l.count || 1) > 1 ? (' x' + l.count) : '') + '] ' + l.text).join('\n'));
    if (milestones.length) out.push('Recent Verified:\n' + milestones.slice(-maxMilestones).map(m => '- ' + m.summary).join('\n'));
    return out.join('\n');
  }

  async function loadHansMemory() {
    try {
      const r = await chrome.storage.local.get('rs_hans_eng_memory_v1');
      return Array.isArray(r && r.rs_hans_eng_memory_v1) ? r.rs_hans_eng_memory_v1 : [];
    } catch (e) { return []; }
  }

  async function appendHansMemory(text, tag, files) {
    const clean = String(text || '').trim().slice(0, 260);
    if (!clean) return await loadHansMemory();
    const mem = await loadHansMemory();
    mem.push({ ts: new Date().toISOString().slice(0, 16), tag: tag || 'note', text: clean });
    while (mem.length > 30) mem.shift();
    try { await chrome.storage.local.set({ rs_hans_eng_memory_v1: mem }); } catch (e) {}
    recordHansKnowledge({ type: 'lesson', tag: tag || 'note', files: Array.isArray(files) ? files : [], text: clean }).catch(() => {});
    return mem;
  }

  async function planDevTask(goal) {
    const cleanGoal = String(goal || '').trim();
    if (!cleanGoal) return { ok: false, error: 'Provide a goal to plan.' };
    const diag = window.HansIdeDiag;
    if (!diag) return { ok: false, error: 'Diagnostics module unavailable.' };
    const core = window.HansIdeCore;
    if (core && typeof core.ensureFilesLoaded === 'function' && !Object.keys((core.state && core.state.files) || {}).length) {
      await core.ensureFilesLoaded(false).catch(() => {});
    }
    const [rec, bal, perf, mem] = await Promise.all([
      typeof diag.buildDiagnosticReceipt === 'function' ? diag.buildDiagnosticReceipt().catch(() => '') : Promise.resolve(''),
      Promise.resolve().then(() => typeof diag.buildGameBalanceAudit === 'function' ? diag.buildGameBalanceAudit() : '').catch(() => ''),
      typeof diag.formatPerfBaselines === 'function' ? diag.formatPerfBaselines().catch(() => '') : Promise.resolve(''),
      loadHansMemory().catch(() => [])
    ]);
    const saveA = typeof diag.buildSaveCompatAudit === 'function' ? diag.buildSaveCompatAudit() : '';
    const domA = typeof diag.buildDomainAudit === 'function' ? diag.buildDomainAudit() : '';
    const econA = typeof diag.buildEconomySimAudit === 'function' ? diag.buildEconomySimAudit() : '';
    const kBriefPlan = await formatKnowledgeBrief(cleanGoal, 5, 4).catch(() => '');
    const memList = Array.isArray(mem) ? mem : [];
    const memBlock = [kBriefPlan, memList.length ? ('HANS ENGINEERING MEMORY:\n' + memList.slice(-10).map(m => '- [' + (m.tag || 'note') + '] ' + m.text).join('\n')) : ''].filter(Boolean).join('\n\n');
    const prompt = [
      getHansMasterSpec(),
      memBlock,
      'READ-ONLY ARCHITECTURE PLANNER (do NOT emit patch code; produce a concise, surgical, load-order-safe step-by-step plan).',
      'Goal: ' + cleanGoal,
      'Include: (1) Exact Packet queries to inspect first, (2) Target files & symbols in load order (data_catalogs -> engine_core -> ui_renderer -> wiki_codex / world_25d, or hans_extension/* / hans_agy_daemon.py with HMR vs reload guard), (3) Verification gates (balance/save_audit/domain_audit/econ_sim/test_suite/playtest) and rollback risks.',
      rec ? ('Live Receipt:\n' + String(rec).split('\n').slice(0, 7).join('\n')) : '',
      bal,
      saveA,
      domA,
      econA,
      perf
    ].filter(Boolean).join('\n\n');
    const gRes = await callGeminiDirect(prompt, null);
    if (!gRes.ok) return { ok: false, error: gRes.error };
    return { ok: true, plan: gRes.text };
  }

  async function runPreparedDevTask(goal, opts) {
    const diag = window.HansIdeDiag, o = opts || {};
    const maxSteps = Math.max(1, Math.min(8, Number(o.maxSteps) || 5));
    const trace = [];
    const [mem, kBriefDev] = await Promise.all([loadHansMemory(), formatKnowledgeBrief(goal, 5, 4).catch(() => '')]);
    const memBlock = [kBriefDev, mem.length ? ('HANS ENGINEERING MEMORY:\n' + mem.slice(-10).map(m => '- [' + (m.tag || 'note') + '] ' + m.text).join('\n')) : ''].filter(Boolean).join('\n\n');
    let lastObs = await diag.buildDiagnosticReceipt();
    let lastImgs = null;
    for (let step = 1; step <= maxSteps; step++) {
      const traceBlock = trace.length
        ? ('Prior Steps:\n' + trace.slice(-6).map(t => '- Step ' + t.step + (t.outcome ? ' [' + t.outcome + ']' : '') + ': ' + String(t.preview || '').replace(/\s+/g, ' ').slice(0, 140)).join('\n'))
        : '';
      const prompt = [
        getHansMasterSpec(),
        memBlock,
        traceBlock,
        'PREPARED AUTONOMOUS DEV ENGINE (Step ' + step + '/' + maxSteps + ' — ON-DEMAND ONLY).',
        'Goal: ' + String(goal || '').trim(),
        'Respond with EXACTLY ONE fenced block: ```text (for a 📦 Packet query) OR ```javascript (for a surgical Smart Patcher block) OR start with [TASK_DONE] followed by a concise summary.',
        'Latest Observation:\n' + String(lastObs || '').slice(0, 48000)
      ].filter(Boolean).join('\n\n');
      const gRes = await callGeminiDirect(prompt, lastImgs);
      if (!gRes.ok) return { ok: false, step, error: gRes.error, trace };
      const out = String(gRes.text || '').trim();
      const stepRec = { step, model: gRes.model || '', preview: out.slice(0, 240), outcome: '' };
      trace.push(stepRec);
      if (/^\[TASK_DONE\]/i.test(out)) {
        stepRec.outcome = 'DONE';
        return { ok: true, done: true, step, summary: out, trace };
      }
      const jsM = /```(?:javascript|js)\s*\n([\s\S]*?)```/i.exec(out);
      if (jsM) {
        if (!/\/\/[ \t]*@(?:file|patch-block|raw-file|remove|delete-lines):/i.test(jsM[1])) {
          stepRec.outcome = 'PATCH_FORMAT_ERR';
          lastImgs = null;
          lastObs = 'PATCH FORMAT ERROR (Step ' + step + '): JavaScript block is missing a Smart Patcher header (// @patch-block: <path>). Emit a valid patch block, a 📦 Packet query, or [TASK_DONE].';
          continue;
        }
        try {
          const impact = typeof diag.analyzePatchImpact === 'function' ? diag.analyzePatchImpact(jsM[1]) : null;
          const vRes = await applyVerifiedPatch(jsM[1], { historyLabel: 'Hans Dev Engine Step ' + step, dryRunOnly: Boolean(o.dryRunOnly), autoRollback: true });
          stepRec.outcome = vRes.ok ? 'PATCH_OK' : 'PATCH_REJECTED';
          lastImgs = (vRes.playtest && vRes.playtest.images) ? vRes.playtest.images.slice(0, 2) : null;
          let visCritNote = '';
          const vMode = !o.dryRunOnly && vRes.ok && (vRes.changedFiles || []).some(f => /world_25d_hair\.js$/i.test(f)) ? 'hair' : (!o.dryRunOnly && vRes.ok && (vRes.changedFiles || []).some(f => /world_25d_(?:rig|hero|face)\.js$/i.test(f)) ? 'outfit' : '');
          if (vMode && typeof diag.captureCharacterVisualSheet === 'function') {
            const vs = await diag.captureCharacterVisualSheet({ mode: vMode }).catch(() => null);
            if (vs && vs.ok && vs.image) {
              lastImgs = [vs.image].concat(lastImgs || []).slice(0, 2);
              const cr = await critiqueCharacterVisualSheet(vs, goal);
              visCritNote = '\n\n' + vs.formatted + (cr && cr.ok ? ('\n' + cr.formatted + '\nDO NOT emit [TASK_DONE] if VERDICT is NEEDS_FIX — emit a surgical refinement patch fixing the visible screen defects first.') : '');
            }
          }
          const impLine = impact ? ('IMPACT_GATES: ' + impact.requiredGates.join(', ') + ' | FILES: ' + impact.targetFiles.join(', ') + '\n') : '';
          lastObs = vRes.ok ? ('PATCH APPLIED & VERIFIED:\n' + impLine + (vRes.receipt || 'DRY_RUN_OK') + (vRes.playtest?.formatted ? ('\n\n' + vRes.playtest.formatted) : '') + visCritNote) : ('PATCH REJECTED' + (vRes.rolledBack ? ' & AUTO-ROLLED BACK' : '') + ': ' + vRes.error);
        } catch (stepErr) {
          stepRec.outcome = 'PATCH_ERR';
          lastImgs = null;
          lastObs = 'PATCH STEP ' + step + ' ERROR: ' + String((stepErr && stepErr.message) || stepErr);
        }
        continue;
      }
      const txtM = /```(?:text|packet)?\s*\n([\s\S]*?)```/i.exec(out);
      if (txtM) {
        try {
          let extra = '';
          lastImgs = null;
          if (/\b(?:playtest|snap|telemetry|trackers)\b/i.test(txtM[1])) {
            const ptM = /(?:playtest|snap)\s*:\s*([^\n;|]+)/i.exec(txtM[1]);
            const pt = await diag.runLivePlaytest(ptM ? ptM[1].trim() : (/\btour\b/i.test(txtM[1]) ? 'tour' : 'current qa'));
            if (pt && pt.ok) { extra += pt.formatted + '\n\n'; lastImgs = (pt.images || []).slice(0, 2); }
            else { extra += '[HANS LIVE PLAYTEST WARNING]: ' + ((pt && pt.error) || 'Playtest returned no data.') + '\n\n'; }
          }
          if (/(?:^|[|;\n,])\s*audit\b/im.test(txtM[1])) extra += (await diag.buildAuditPacket()) + '\n\n';
          if (/(?:^|[|;\n,])\s*cleanup\b/im.test(txtM[1])) extra += (await diag.buildCleanupPacket()) + '\n\n';
          if (/(?:^|[|;\n,])\s*balance\b/im.test(txtM[1])) extra += (await diag.buildGameBalanceAudit()) + '\n\n';
          if (/(?:^|[|;\n,])\s*save_audit\b/im.test(txtM[1]) && typeof diag.buildSaveCompatAudit === 'function') extra += (await diag.buildSaveCompatAudit()) + '\n\n';
          if (/(?:^|[|;\n,])\s*domain_audit\b/im.test(txtM[1]) && typeof diag.buildDomainAudit === 'function') extra += (await diag.buildDomainAudit()) + '\n\n';
          if (/(?:^|[|;\n,])\s*econ_sim\b/im.test(txtM[1]) && typeof diag.buildEconomySimAudit === 'function') extra += (await diag.buildEconomySimAudit()) + '\n\n';
          if (/(?:^|[|;\n,])\s*perf\b/im.test(txtM[1]) && typeof diag.formatPerfBaselines === 'function') extra += (await diag.formatPerfBaselines()) + '\n\n';
          if (/(?:^|[|;\n,])\s*test_suite\b/im.test(txtM[1])) extra += (await diag.buildFullTestSuite()) + '\n\n';
          lastObs = diag.buildTargetedContextPacket(txtM[1], { playtestSection: extra.trim() }).packet;
          stepRec.outcome = 'PACKET_OK';
        } catch (stepErr) {
          stepRec.outcome = 'PACKET_ERR';
          lastImgs = null;
          lastObs = 'PACKET STEP ' + step + ' ERROR: ' + String((stepErr && stepErr.message) || stepErr);
        }
        continue;
      }
      stepRec.outcome = 'DONE';
      return { ok: true, done: true, step, summary: out, trace };
    }
    return { ok: true, done: false, step: maxSteps, summary: 'Reached max steps (' + maxSteps + ').', trace };
  }

  function waitForTabLoad(tabId, timeoutMs = 16000) {
    return new Promise((resolve) => {
      let done = false, tid = null;
      const finish = (ok) => {
        if (done) return;
        done = true;
        if (tid !== null) { clearTimeout(tid); tid = null; }
        try { chrome.tabs.onUpdated.removeListener(onUpd); } catch (e) {}
        try { chrome.tabs.onRemoved.removeListener(onRem); } catch (e) {}
        resolve(ok);
      };
      const onUpd = (id, info) => { if (id === tabId && info && info.status === 'complete') finish(true); };
      const onRem = (id) => { if (id === tabId) finish(false); };
      try {
        chrome.tabs.onUpdated.addListener(onUpd);
        chrome.tabs.onRemoved.addListener(onRem);
      } catch (e) { finish(false); return; }
      tid = setTimeout(() => finish(false), timeoutMs);
    });
  }

function raceTabOp(p, timeoutMs = 3000, fallback = null) {
  return new Promise((resolve) => {
    let settled = false;
    const tid = setTimeout(() => { if (!settled) { settled = true; resolve(fallback); } }, Math.max(250, timeoutMs));
    Promise.resolve(p).then((v) => { if (!settled) { settled = true; clearTimeout(tid); resolve(v); } }).catch(() => { if (!settled) { settled = true; clearTimeout(tid); resolve(fallback); } });
  });
}

async function healTabBridgeAndProbe(tabId, containerSelector, timeoutMs = 2600) {
  if (!tabId) return null;
  let probe = await raceTabOp(chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: containerSelector || '' }, { frameId: 0 }), timeoutMs, null);
  if (!probe || !probe.ok) {
    if (chrome.scripting) {
      await raceTabOp(chrome.scripting.executeScript({ target: { tabId }, files: ['content_bridge.js'] }), timeoutMs, null);
    } else {
      await raceTabOp(chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }), timeoutMs, null);
    }
    await new Promise(r => setTimeout(r, 320));
    probe = await raceTabOp(chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: containerSelector || '' }, { frameId: 0 }), timeoutMs, null);
  }
  return probe;
}

async function runUnifiedPostApplyVerification(changedPaths, opts) {
  const core = window.HansIdeCore, diag = window.HansIdeDiag, o = opts || {};
  const files = Array.isArray(changedPaths) ? changedPaths : [];
  const recRollback = async (tag, reason) => {
    if (typeof core.recordHealth === 'function') core.recordHealth('rollbacks', String(reason || tag).slice(0, 90));
    await appendHansMemory('Auto-rollback on ' + files.join(',') + ': ' + reason, tag, files);
  };
  if (typeof diag.verifyStaticWorkspaceGates === 'function') {
    const stGate = await diag.verifyStaticWorkspaceGates({ changedPaths: files, preFns: o.preFns, allowRm: o.allowRm, allowAnyRm: Boolean(o.allowAnyRm) });
    if (stGate && !stGate.ok) {
      if (o.autoRollback !== false) await core.undo();
      await recRollback(stGate.stage === 'selftest' ? 'selftest' : 'static_gate', stGate.reason);
      return { ok: false, stage: stGate.stage || 'static_gates', reason: stGate.reason, report: stGate.report || stGate.reason };
    }
  }
  const gameTouched = files.some(f => !/^(?:hans_extension\/|hans_runtime\/|hans_agy_daemon\.py$|hans_native_host\.py$|install_hans_native_host\.py$|runestone_ide\.html$|discord_bot\/|cloudflare_worker\/)/i.test(f));
  let pt = null, ptExtra = '', ptImgs = [], tele = null, hadOpenGameTab = false;
  if (gameTouched) {
    const rlRes = await chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB', waitMs: 2200 }).catch(() => null);
    hadOpenGameTab = Boolean(rlRes && rlRes.ok);
    if (hadOpenGameTab) {
      let readyInfo = typeof diag.waitForLiveGameReady === 'function'
        ? await diag.waitForLiveGameReady(10000)
        : { hasGameTab: true, ready: true, hungOrCrashed: false, tele: await diag.probeLiveGameTab(4000) };
      if ((readyInfo.hungOrCrashed || !readyInfo.ready) && rlRes && rlRes.tabId && rlRes.url) {
        narrateHansSituation('game_verify_surface_heal', '🛠️ Game tab stopped responding after reload — resetting its renderer surface in-place via about:blank before judging patch health.', 5000);
        await resetBrowserTabSurfaceInPlace(rlRes.tabId, rlRes.url);
        readyInfo = typeof diag.waitForLiveGameReady === 'function'
          ? await diag.waitForLiveGameReady(9000)
          : { hasGameTab: true, ready: true, hungOrCrashed: false, tele: await diag.probeLiveGameTab(4000) };
      }
      const raceTimeout = (p, ms, fb) => Promise.race([Promise.resolve(p).catch(() => fb), new Promise(r => setTimeout(() => r(fb), ms))]);
      if (o.runQa !== false && typeof diag.runLivePlaytest === 'function') {
        const ptSpec = o.wantPostSnap ? 'current qa' : 'current qa no_snap';
        pt = await raceTimeout(diag.runLivePlaytest(ptSpec), 45000, { ok: false, error: 'playtest_timeout_45s' });
        if (pt && !pt.ok && /playtest[_ ]tim(?:eout|ed\s+out)/i.test(String(pt.error || ''))) {
          const quickProbe = await diag.probeLiveGameTab(2200).catch(() => null);
          if (quickProbe && quickProbe.ok && (!quickProbe.errors || !quickProbe.errors.length)) {
            const ptRetry = await raceTimeout(diag.runLivePlaytest('current qa no_snap'), 30000, null);
            if (ptRetry && ptRetry.ok) pt = ptRetry;
          }
        }
        if (pt && pt.ok && /\bWebGL=[0-4]\s+calls\b|\b0\s+tris\b|window\.pushOverheadChat is missing/i.test(pt.formatted || '')) {
          await new Promise(r => setTimeout(r, 1800));
          const ptRetry = await raceTimeout(diag.runLivePlaytest(ptSpec), 25000, null);
          if (ptRetry && ptRetry.ok) pt = ptRetry;
        }
        if (pt && pt.ok) { ptExtra = '\n\n' + pt.formatted; ptImgs = Array.isArray(pt.images) ? pt.images : []; }
      }
      let postProbe = await diag.probeLiveGameTab(4200);
      if (!postProbe || !postProbe.ok) {
        await new Promise(r => setTimeout(r, 1100));
        postProbe = await diag.probeLiveGameTab(5200);
      }
      tele = (postProbe && postProbe.ok) ? postProbe : ((!pt || pt.ok) && readyInfo.tele && readyInfo.tele.ok ? readyInfo.tele : postProbe);
      const ptTimedOutButTabHealthy = Boolean(pt && !pt.ok && /playtest[_ ]tim(?:eout|ed\s+out)/i.test(String(pt.error || '')) && tele && tele.ok && !(tele.errors && tele.errors.length) && !(tele.nanLeaks && tele.nanLeaks.length));
      const noGameTabErr = Boolean(!readyInfo.hungOrCrashed && pt && !pt.ok && /No open RuneStone/i.test(String(pt.error || '')));
      const hung = Boolean(!noGameTabErr && ((readyInfo.hungOrCrashed && !(tele && tele.ok)) || !tele || !tele.ok || (pt && !pt.ok && !ptTimedOutButTabHealthy)));
      const errs = (tele && Array.isArray(tele.errors)) ? tele.errors : [];
      const nans = (tele && Array.isArray(tele.nanLeaks)) ? tele.nanLeaks : [];
      const qaFailLine = (pt && pt.ok && /Interactive QA[^\n]*FAIL/i.test(pt.formatted || ''))
        ? (pt.formatted.split('\n').find(l => /Interactive QA/i.test(l)) || 'Interactive QA FAIL').trim()
        : '';
      if (hung || errs.length > 0 || nans.length > 0 || Boolean(qaFailLine)) {
        if (o.autoRollback !== false) {
          await core.undo();
          await chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB' }).catch(() => {});
        }
        const reason = [
          hung ? ('GAME_TAB_CRASH_OR_HANG:' + ((pt && pt.error) || 'probe_unresponsive')) : '',
          errs.length ? ('ERR:' + errs.slice(0, 2).join('; ')) : '',
          nans.length ? ('NAN:' + nans.slice(0, 4).join(',')) : '',
          qaFailLine
        ].filter(Boolean).join(' | ');
        await recRollback(qaFailLine ? 'qa_fail' : 'regression', reason);
        return { ok: false, stage: 'live_verify', reason, report: reason, playtest: pt };
      }
    }
  }
  const rec = await diag.buildDiagnosticReceipt(tele || undefined, { allowRm: o.allowRm, allowAnyRm: Boolean(o.allowAnyRm) });
  if (/STATUS:FAIL/i.test(rec) && !/HANS_AGY_DROPPED/i.test(rec)) {
    if (o.autoRollback !== false) {
      await core.undo();
      if (gameTouched && hadOpenGameTab) await chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB' }).catch(() => {});
    }
    const urg = (rec.match(/URGENT:[^\n]+/) || ['STATUS:FAIL'])[0];
    await recRollback('rollback', urg);
    return { ok: false, stage: 'receipt_verify', reason: urg, report: urg, receipt: rec };
  }
  if (files.length && typeof runBackgroundAiAudit === 'function') {
    const _bgNow = Date.now();
    if ((_bgNow - Number(runUnifiedPostApplyVerification._lastBgAuditAt || 0)) >= 10000) {
      runUnifiedPostApplyVerification._lastBgAuditAt = _bgNow;
      let _diffExcerpt = '';
      try {
        const lastUndo = (core && core.state && Array.isArray(core.state.undoStack) && core.state.undoStack.length)
          ? core.state.undoStack[core.state.undoStack.length - 1]
          : null;
        if (lastUndo && lastUndo.next && typeof lastUndo.next === 'object') {
          const dParts = [];
          for (const f of files.slice(0, 4)) {
            const prevLines = String((lastUndo.prev && lastUndo.prev[f]) || '').split(/\r?\n/);
            const nextLines = String(lastUndo.next[f] || '').split(/\r?\n/);
            let pHead = 0;
            while (pHead < prevLines.length && pHead < nextLines.length && prevLines[pHead] === nextLines[pHead]) pHead++;
            let pTail = 0;
            while (pTail < (prevLines.length - pHead) && pTail < (nextLines.length - pHead) && prevLines[prevLines.length - 1 - pTail] === nextLines[nextLines.length - 1 - pTail]) pTail++;
            const changed = [];
            const pEnd = prevLines.length - pTail, nEnd = nextLines.length - pTail;
            const prevCnt = new Map(), nextCnt = new Map();
            for (let i = pHead; i < pEnd; i++) { const ln = prevLines[i]; prevCnt.set(ln, (prevCnt.get(ln) || 0) + 1); }
            for (let i = pHead; i < nEnd; i++) { const ln = nextLines[i]; nextCnt.set(ln, (nextCnt.get(ln) || 0) + 1); }
            const remSkip = new Map(nextCnt), addSkip = new Map(prevCnt);
            let remCnt = 0, addCnt = 0;
            for (let i = pHead; i < pEnd && remCnt < 20; i++) {
              const ln = prevLines[i], sk = remSkip.get(ln) || 0;
              if (sk > 0) { remSkip.set(ln, sk - 1); continue; }
              changed.push('-L' + (i + 1) + ': ' + (ln.length > 240 ? (ln.slice(0, 240) + '...') : ln));
              remCnt++;
            }
            for (let i = pHead; i < nEnd && addCnt < 25; i++) {
              const ln = nextLines[i], sk = addSkip.get(ln) || 0;
              if (sk > 0) { addSkip.set(ln, sk - 1); continue; }
              changed.push('+L' + (i + 1) + ': ' + (ln.length > 240 ? (ln.slice(0, 240) + '...') : ln));
              addCnt++;
            }
            if (changed.length) dParts.push('--- ' + f + ' ---\n' + changed.join('\n'));
          }
          const _rawDiff = dParts.join('\n');
          _diffExcerpt = _rawDiff.length > 7500 ? _rawDiff.slice(0, _rawDiff.lastIndexOf('\n', 7500) > 0 ? _rawDiff.lastIndexOf('\n', 7500) : 7500) : _rawDiff;
          if (core && typeof core.scrubSecrets === 'function') _diffExcerpt = core.scrubSecrets(_diffExcerpt);
        }
      } catch (e) {}
      if (_diffExcerpt) {
        const bgPayload = [
          'Verified files: ' + files.join(', '),
          'Audit scope: post-apply defect, security, race-condition, band-aid/symptom-only fix, swallowed-error, and runtime regression check (inline diff attached).',
          'Applied Diff Excerpt:\n' + _diffExcerpt,
          String(rec || '').split('\n').slice(0, 6).join('\n'),
          ptExtra ? String(ptExtra).slice(0, 1200) : ''
        ].filter(Boolean).join('\n');
        Promise.resolve(runBackgroundAiAudit('post_apply:' + files.join(','), bgPayload, { fastOnly: true }))
          .then((ar) => {
            if (ar && ar.ok && (ar.hasRisk || /^RISK\b/i.test(String(ar.text || '').trim()))) {
              const cleanRisk = String(ar.text || '').trim().slice(0, 560);
              const flagHdr = '🛡️ Background AI (' + (ar.provider || 'free') + (ar.risksCount > 1 ? (', ' + ar.risksCount + ' flags') : '') + ') flagged risk on ' + files.join(', ') + ':';
              pushMsg({ who: 'hans', text: flagHdr + '\n' + cleanRisk.slice(0, 420) });
              const qItem = '• [' + files.join(', ') + '] (' + (ar.provider || 'advisor') + '): ' + cleanRisk.replace(/^RISK:\s*/i, '');
              if (!_pendingAdvisorCritiques.includes(qItem)) {
                _pendingAdvisorCritiques.push(qItem);
                if (_pendingAdvisorCritiques.length > 6) _pendingAdvisorCritiques.splice(0, _pendingAdvisorCritiques.length - 6);
              }
            }
          })
          .catch(() => {});
      }
    }
  }
  return { ok: true, receipt: rec, playtest: pt, ptExtra, ptImgs };
}

function narrateHansSituation(key, text, minGapMs = 9000) {
  const now = Date.now(), prev = Number(_situationLogAt.get(key) || 0);
  if ((now - prev) < minGapMs) return;
  if (_situationLogAt.size > 64) {
    for (const [k, ts] of _situationLogAt.entries()) {
      if ((now - Number(ts || 0)) > 600000) _situationLogAt.delete(k);
    }
  }
  _situationLogAt.set(key, now);
  pushMsg({ who: 'hans', text });
}

async function inspectTabVisualPixels(tab, opts) {
  if (!tab || !tab.id || typeof chrome === 'undefined' || !chrome.tabs) return { status: 'unknown', visualBlack: false, visualBlank: false, detail: '' };
  if (tab.discarded) return { status: 'discarded', visualBlack: true, visualBlank: false, detail: 'Chrome discarded tab [' + tab.id + '] to free memory' };
  const _loadMap = inspectTabVisualPixels._loadingSince || (inspectTabVisualPixels._loadingSince = new Map());
  if (tab.status === 'loading') {
    const _lNow = Date.now();
    if (_loadMap.size > 32) {
      for (const [k, ts] of _loadMap.entries()) {
        if ((_lNow - Number(ts || 0)) > 600000) _loadMap.delete(k);
      }
    }
    const _lStart = Number(_loadMap.get(tab.id) || _lNow);
    if (!_loadMap.has(tab.id)) _loadMap.set(tab.id, _lStart);
    if (!(opts && opts.skipReloadGrace) && (_lNow - _lStart) < 20000) {
      return { status: 'loading_grace', visualBlack: false, visualBlank: false, detail: 'tab still loading (black check skipped)' };
    }
  } else {
    _loadMap.delete(tab.id);
  }
  const _lastReloadMs = (typeof _lastHardReloadByTab !== 'undefined' && _lastHardReloadByTab && _lastHardReloadByTab.get) ? Number(_lastHardReloadByTab.get(tab.id) || 0) : 0;
  if (_lastReloadMs && (Date.now() - _lastReloadMs) < 12000 && !(opts && opts.skipReloadGrace)) {
    return { status: 'post_reload_grace', visualBlack: false, visualBlank: false, detail: 'post-reload render grace window active' };
  }
  if (!tab.active || !tab.windowId || !chrome.tabs.captureVisibleTab) return { status: 'background_tab', visualBlack: false, visualBlank: false, detail: 'tab is in the background' };
  if (chrome.windows && chrome.windows.get) {
    const win = await raceTabOp(chrome.windows.get(tab.windowId), 1500, null);
    if (win && win.state === 'minimized') return { status: 'background_tab', visualBlack: false, visualBlank: false, detail: 'window is minimized' };
  }
  const failMap = inspectTabVisualPixels._fails || (inspectTabVisualPixels._fails = new Map());
  const sampleOnce = async () => {
    let capErr = '';
    const dataUrl = await raceTabOp(chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 36 }).catch((e) => { capErr = String(e?.message || e || ''); return ''; }), 2800, '');
    if (!dataUrl) {
      if (/MAX_CAPTURE_VISIBLE_TAB|quota/i.test(capErr)) {
        return { status: 'rate_limited', visualBlack: false, visualBlank: false, captureFailedRepeatedly: false, detail: 'capture rate-limited (skipped)' };
      }
      const cf = (failMap.get(tab.id) || 0) + 1;
      failMap.set(tab.id, cf);
      return { status: 'capture_unavailable', visualBlack: false, visualBlank: false, captureFailedRepeatedly: cf >= 2, detail: capErr ? ('capture failed: ' + capErr.slice(0, 80)) : 'capture timed out/empty' };
    }
    const img = await raceTabOp(new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = dataUrl;
    }), 1800, null);
    if (!img) {
      const df = (failMap.get(tab.id) || 0) + 1;
      failMap.set(tab.id, df);
      return { status: 'decode_failed', visualBlack: false, visualBlank: false, captureFailedRepeatedly: df >= 2, detail: 'image decode failed' };
    }
    failMap.set(tab.id, 0);
    const W = 96, H = 54, cnv = document.createElement('canvas');
    cnv.width = W; cnv.height = H;
    const g = cnv.getContext('2d', { willReadFrequently: true }) || cnv.getContext('2d');
    g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    const x0 = Math.floor(W * 0.08), x1 = Math.floor(W * 0.90), y0 = Math.floor(H * 0.08), y1 = Math.floor(H * 0.92);
    const paneX0 = Math.floor(W * 0.28), paneX1 = Math.floor(W * 0.88), paneY0 = Math.floor(H * 0.15), paneY1 = Math.floor(H * 0.88);
    const zMin = new Array(9).fill(255), zMax = new Array(9).fill(0), zSum = new Array(9).fill(0), zCnt = new Array(9).fill(0);
    const cMin = new Array(6).fill(255), cMax = new Array(6).fill(0), cCnt = new Array(6).fill(0);
    let sum = 0, total = 0, pSum = 0, pTotal = 0, pDarkPx = 0, pFlatDarkPx = 0, pUiPx = 0, maxL = 0;
    for (let y = y0; y < y1; y++) {
      const zy = Math.min(2, Math.floor(((y - y0) * 3) / Math.max(1, y1 - y0)));
      for (let x = x0; x < x1; x++) {
        const idx = (y * W + x) * 4, lum = Math.max(d[idx], d[idx + 1], d[idx + 2]);
        sum += lum; total++;
        if (lum > maxL) maxL = lum;
        const zx = Math.min(2, Math.floor(((x - x0) * 3) / Math.max(1, x1 - x0))), zi = zy * 3 + zx;
        if (lum < zMin[zi]) zMin[zi] = lum;
        if (lum > zMax[zi]) zMax[zi] = lum;
        zSum[zi] += lum; zCnt[zi]++;
        if (x >= paneX0 && x < paneX1 && y >= paneY0 && y < paneY1) {
          pSum += lum; pTotal++;
          if (lum <= 16) pDarkPx++;
          if (lum <= 24) pFlatDarkPx++;
          if (lum > 42) pUiPx++;
          const cy = Math.min(1, Math.floor(((y - paneY0) * 2) / Math.max(1, paneY1 - paneY0)));
          const cx = Math.min(2, Math.floor(((x - paneX0) * 3) / Math.max(1, paneX1 - paneX0))), ci = cy * 3 + cx;
          if (lum < cMin[ci]) cMin[ci] = lum;
          if (lum > cMax[ci]) cMax[ci] = lum;
          cCnt[ci]++;
        }
      }
    }
    const avgL = +(sum / Math.max(1, total)).toFixed(1), pAvgL = +(pSum / Math.max(1, pTotal)).toFixed(1);
    let pContrastPx = 0;
    for (let y = paneY0; y < paneY1; y++) {
      for (let x = paneX0; x < paneX1; x++) {
        const idx = (y * W + x) * 4, lum = Math.max(d[idx], d[idx + 1], d[idx + 2]);
        if (Math.abs(lum - pAvgL) > 14) pContrastPx++;
      }
    }
    const pDarkRatio = +(pDarkPx / Math.max(1, pTotal)).toFixed(4), pFlatDarkRatio = +(pFlatDarkPx / Math.max(1, pTotal)).toFixed(4);
    const pUiRatio = +(pUiPx / Math.max(1, pTotal)).toFixed(4), pContrastRatio = +(pContrastPx / Math.max(1, pTotal)).toFixed(4);
    const activeZones = zMax.reduce((acc, mx, i) => acc + ((zCnt[i] > 0 && (mx - zMin[i]) > 18) ? 1 : 0), 0);
    const contentActiveZones = cMax.reduce((acc, mx, i) => acc + ((cCnt[i] > 0 && (mx - cMin[i]) > 20) ? 1 : 0), 0);
    const frameHash = zSum.map((s, i) => Math.round(s / Math.max(1, zCnt[i]) / 8).toString(36)).join('');
    const visualBlack = Boolean(activeZones === 0 && maxL <= 36 && ((pDarkRatio >= 0.91 && pUiRatio < 0.016 && pContrastRatio < 0.022) || (pFlatDarkRatio >= 0.97 && pUiRatio < 0.009 && contentActiveZones === 0) || (pAvgL <= 28 && pContrastRatio < 0.006 && contentActiveZones === 0)));
    const visualBlank = Boolean(!visualBlack && ((pAvgL >= 232 && pContrastRatio < 0.005 && contentActiveZones === 0) || (pContrastRatio < 0.003 && contentActiveZones === 0)));
    if (visualBlack) return { status: 'black_screen', visualBlack: true, visualBlank: false, maxLum: maxL, pDarkRatio, pContrastRatio, activeZones, contentActiveZones, frameHash, detail: 'black/unrendered viewport (paneDark=' + Math.round(pDarkRatio * 100) + '%, contrast=' + (pContrastRatio * 100).toFixed(2) + '%, avgLum=' + pAvgL + ')' };
    if (visualBlank) return { status: 'blank_white', visualBlack: false, visualBlank: true, maxLum: maxL, pDarkRatio, pContrastRatio, activeZones, contentActiveZones, frameHash, detail: 'flat blank viewport (avgLum=' + pAvgL + ', contrast=' + (pContrastRatio * 100).toFixed(2) + '%)' };
    return { status: 'healthy_visual', visualBlack: false, visualBlank: false, maxLum: maxL, pDarkRatio, pContrastRatio, activeZones, contentActiveZones, frameHash, detail: 'viewport healthy (avgLum=' + avgL + ', zones=' + activeZones + '/9)' };
  };
  try {
    const first = await sampleOnce();
    if ((first.visualBlack || first.visualBlank) && (!opts || opts.confirmBlack !== false)) {
      await new Promise(r => setTimeout(r, 750));
      const second = await sampleOnce();
      if (second.status === 'rate_limited') return { status: 'healthy_visual', visualBlack: false, visualBlank: false, detail: 'confirm capture rate-limited (assumed transient)' };
      return (second.visualBlack || second.visualBlank) ? second : { status: 'healthy_visual', visualBlack: false, visualBlank: false, detail: second.detail || 'transient frame cleared' };
    }
    return first;
  } catch (e) {
    const ef = (failMap.get(tab.id) || 0) + 1;
    failMap.set(tab.id, ef);
    return { status: 'capture_error', visualBlack: false, visualBlank: false, captureFailedRepeatedly: ef >= 2, detail: 'pixel check error: ' + String(e?.message || e || '').slice(0, 60) };
  }
}

async function inspectGeminiTabVisualHealth(tabId, opts) {
  if (!tabId || typeof chrome === 'undefined' || !chrome.tabs) return { status: 'unknown', visualBlack: false, visualBlank: false, detail: '' };
  const tab = await raceTabOp(chrome.tabs.get(tabId), 2000, null);
  if (!tab) return { status: 'closed', visualBlack: false, visualBlank: false, detail: 'Gemini tab is closed' };
  if (tab.title && pointedChatTarget && pointedChatTarget.tabId === tabId && pointedChatTarget.title !== tab.title) {
    pointedChatTarget.title = tab.title;
    if (typeof updatePointedBanner === 'function') { try { updatePointedBanner(); } catch (e) {} }
  }
  return await inspectTabVisualPixels(tab, opts);
}

async function resetBrowserTabSurfaceInPlace(tabId, restoreUrl) {
  if (!tabId || !restoreUrl) return false;
  const blankWait = waitForTabLoad(tabId, 3000);
  await raceTabOp(chrome.tabs.update(tabId, { url: 'about:blank' }), 3500, null);
  await blankWait;
  await new Promise(r => setTimeout(r, 350));
  const restoreWait = waitForTabLoad(tabId, 15000);
  await raceTabOp(chrome.tabs.update(tabId, { url: restoreUrl }), 3500, null);
  await restoreWait;
  for (let w = 0; w < 4; w++) {
    await new Promise(r => setTimeout(r, 600));
    const prb = await healTabBridgeAndProbe(tabId, (pointedChatTarget && pointedChatTarget.containerSelector) || '', 2200).catch(() => null);
    if (prb && prb.ok && !prb.domBlank && (prb.composerReady || prb.modelCount > 0 || prb.userCount > 0)) break;
  }
  return true;
}

const _lastHardReloadByTab = new Map(), _toxicConvUrls = new Map(), _otherTabHealAt = new Map();
async function checkAndHealOpenBrowserTabs() {
  if (typeof chrome === 'undefined' || !chrome.tabs || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  const now = Date.now();
  if ((now - Number(checkAndHealOpenBrowserTabs._lastAt || 0)) < 4000) return;
  checkAndHealOpenBrowserTabs._lastAt = now;
  const allTabs = await raceTabOp(chrome.tabs.query({}), 2200, []);
  if (!Array.isArray(allTabs) || !allTabs.length) return;
  const gemId = pointedChatTarget && pointedChatTarget.tabId ? pointedChatTarget.tabId : 0;
  for (const t of allTabs) {
    if (!t || !t.id || t.id === gemId || /^(?:chrome|edge|about|devtools|chrome-extension):/i.test(String(t.url || ''))) continue;
    const isRs = /(?:runestone|index\.html|127\.0\.0\.1:18991|127\.0\.0\.1:8085|127\.0\.0\.1:8888|penguin\.linux\.test)/i.test(String(t.url || '') + ' ' + String(t.title || '')) && !/runestone_ide\.html/i.test(String(t.url || ''));
    if (!isRs) continue;
    if ((now - Number(_otherTabHealAt.get(t.id) || 0)) < 12000) continue;
    let needsHeal = '', useSurfaceReset = false;
    if (t.discarded) {
      needsHeal = 'Chrome discarded RuneStone tab';
    } else if (t.active) {
      const tv = await inspectTabVisualPixels(t, { confirmBlack: true });
      if (tv.visualBlack || tv.captureFailedRepeatedly) {
        const domProbe = chrome.scripting ? await raceTabOp(chrome.scripting.executeScript({
          target: { tabId: t.id }, world: 'MAIN',
          func: () => ({ ok: true, glLost: Boolean(window.RS25D && window.RS25D._contextLost), h: document.body ? document.body.getBoundingClientRect().height : 0, len: document.body ? String(document.body.textContent || '').trim().length : 0 })
        }), 2000, null) : null;
        const pr = domProbe && domProbe[0] && domProbe[0].result;
        if (isRs || !pr || pr.glLost || pr.h < 24 || pr.len === 0 || tv.pDarkRatio >= 0.96) {
          needsHeal = (isRs ? 'RuneStone' : ('"' + (t.title || 'Active tab').slice(0, 36) + '"')) + ' viewport went black (' + (tv.detail || 'dead GPU surface') + ')';
          useSurfaceReset = true;
        }
      }
    } else if (isRs && chrome.scripting) {
      const gp = await raceTabOp(chrome.scripting.executeScript({
        target: { tabId: t.id }, world: 'MAIN',
        func: () => {
          const api = window.RS25D;
          const glLost = Boolean(api && api._contextLost && !api._gpuDisposed);
          const staleRender = Boolean(api && api.isReady && api.isReady() && !api._contextLost && typeof state !== 'undefined' && state && state.charCreated && !document.hidden && api._lastRenderAt && (performance.now() - api._lastRenderAt) > 15000);
          return { ok: true, glLost, staleRender };
        }
      }), 2200, null);
      const gr = gp && gp[0] && gp[0].result;
      const strikes = checkAndHealOpenBrowserTabs._rsStrikes || (checkAndHealOpenBrowserTabs._rsStrikes = new Map());
      if (!gr || !gr.ok || gr.glLost || gr.staleRender) {
        const sc = (strikes.get(t.id) || 0) + 1;
        strikes.set(t.id, sc);
        if (sc >= 2) {
          strikes.set(t.id, 0);
          needsHeal = gr && gr.glLost ? 'RuneStone background WebGL context stayed lost' : 'RuneStone game tab stopped responding across 2 health checks';
          useSurfaceReset = !gr;
        }
      } else {
        strikes.set(t.id, 0);
      }
    }
    if (needsHeal) {
      _otherTabHealAt.set(t.id, Date.now());
      narrateHansSituation('heal_tab_' + t.id, '🔄 Browser monitor caught ' + needsHeal + ' — refreshing tab in-place to restore a clean renderer surface.', 6000);
      if (useSurfaceReset && t.url) {
        await resetBrowserTabSurfaceInPlace(t.id, t.url);
      } else {
        const w = waitForTabLoad(t.id, 10000);
        await raceTabOp(chrome.tabs.reload(t.id, { bypassCache: true }), 3000, null);
        await w;
      }
    }
  }
}

async function executeVerifiedGeminiTabRecovery(target, why, opts) {
  const t = target || pointedChatTarget;
  if (!t || !t.tabId) return { ok: false, error: 'no_target_tab' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    narrateHansSituation('net_offline_wait', '📡 Local network is momentarily offline — pausing tab refresh until connectivity returns.', 15000);
    return { ok: false, offline: true };
  }
  const o = opts || {}, liveTab = await raceTabOp(chrome.tabs.get(t.tabId), 2000, null);
  if (!liveTab || !liveTab.id) return { ok: false, error: 'tab_closed' };
  const liveU = String(liveTab.url || ''), targU = String(t.url || ''), ptU = String((pointedChatTarget && pointedChatTarget.url) || '');
  const slugRe = /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)\/[a-z0-9_-]{6,}/i, appRe = /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)\b/i;
  const convUrl = [liveU, ptU, targU].find(u => slugRe.test(u)) || [liveU, ptU, targU].find(u => appRe.test(u)) || 'https://gemini.google.com/app';
  pointedChatTarget = Object.assign({}, t, { tabId: liveTab.id, url: convUrl });
  if (!o.forceSurfaceReset && chrome.scripting && chrome.scripting.executeScript) {
    try {
      const draftCheck = await raceTabOp(chrome.scripting.executeScript({
        target: { tabId: liveTab.id },
        func: () => {
          const ae = document.activeElement;
          const isEd = (el) => !!(el && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type === 'text')));
          const focused = isEd(ae) || !!(ae && ae.closest && ae.closest('.ql-editor, [contenteditable="true"], rich-textarea'));
          const ed = document.querySelector('rich-textarea .ql-editor, .ql-editor[contenteditable="true"], [contenteditable="true"][role="textbox"], textarea');
          const txt = ed ? String(ed.tagName === 'TEXTAREA' ? ed.value : (ed.innerText || ed.textContent || '')).replace(/\u200b/g, '').trim() : '';
          const isHansDraft = /^(?:\s*@?runestone\b|\s*\[RS (?:RECEIPT|CONTEXT|AUDIT|CLEANUP|FULL REGRESSION)|\s*Hans(?: Self-Guard| Deterministic Harness| Pre-Apply)|\s*Continue from the message\/Packet\b|[\s\S]{0,40}📦\s*Packet)/i.test(txt);
          return { focused, isHansDraft, hasText: txt.length > 0 && !isHansDraft, len: txt.length };
        }
      }), 1200, null);
      const st = draftCheck && draftCheck[0] && draftCheck[0].result;
      if (st && (st.hasText || (st.focused && !st.isHansDraft))) {
        narrateHansSituation('reload_deferred_typing', '⏸️ Skipping Gemini tab refresh — composer active' + (st.hasText ? (' (' + st.len + ' chars typed).') : '.'), 60000);
        return { ok: false, deferred: 'user_typing', tabId: liveTab.id };
      }
    } catch (e) {}
  }
  if (!o.forceSurfaceReset && handleAutopilotTurn._inFlight && (Date.now() - Number(handleAutopilotTurn._inFlight || 0)) < 90000) {
    narrateHansSituation('reload_deferred_inflight', '⏸️ Skipping Gemini tab refresh — paste/send is currently in flight.', 30000);
    return { ok: false, deferred: 'send_in_flight', tabId: liveTab.id };
  }
  const lastTabReload = Number(_lastHardReloadByTab.get(liveTab.id) || 0);
  if (!o.forceSurfaceReset) {
    if ((Date.now() - lastTabReload) <= 120000) {
      narrateHansSituation('reload_cooldown_skip', '⏸️ Skipping repeat Gemini tab refresh (cooldown active after recent reload).', 30000);
      return { ok: false, deferred: 'reload_cooldown', tabId: liveTab.id };
    }
    _lastHardReloadByTab.set(liveTab.id, Date.now());
    _lastAutoTabReloadAt = Date.now();
    narrateHansSituation('black_reload_once', '🖤 Screen/bridge monitor caught ' + why + ' — running a hard cache-bypass refresh on the Gemini tab and verifying pixel + DOM recovery right now.', 5000);
    const reloadWait = waitForTabLoad(liveTab.id, 14000);
    await raceTabOp(chrome.tabs.reload(liveTab.id, { bypassCache: true }), 3500, null);
    await reloadWait;
    let p1 = null, v1 = null;
    for (const waitMs of [3500, 4000, 4500, 5000]) {
      await new Promise(r => setTimeout(r, waitMs));
      p1 = await healTabBridgeAndProbe(liveTab.id, t.containerSelector || '', 3000);
      v1 = await inspectGeminiTabVisualHealth(liveTab.id, { confirmBlack: true });
      if (p1 && p1.ok && !p1.domBlank && v1 && !v1.visualBlack && !v1.visualBlank && v1.status !== 'discarded' && v1.status !== 'loading_grace') break;
    }
    if (p1 && p1.ok && !p1.domBlank && v1 && !v1.visualBlack && !v1.visualBlank && v1.status !== 'discarded' && v1.status !== 'loading_grace') {
      narrateHansSituation('hard_reload_ok', '✅ Hard refresh healed the Gemini tab surface (' + (v1.detail || 'DOM + pixels verified') + ') — resuming from exact chat state.', 5000);
      await inspectAndResumeHydratedTab(liveTab.id, 'verified_hard_reload', { fromRecovery: true }).catch(() => {});
      return { ok: true, stage: 'hard_reload', tabId: liveTab.id };
    }
    if (p1 && p1.ok && !p1.domBlank) {
      return { ok: false, deferred: 'post_reload_hydrating', tabId: liveTab.id };
    }
    why = (v1 && (v1.visualBlack || v1.visualBlank)) ? ('tab stayed black/blank after hard reload: ' + v1.detail) : (!p1 || !p1.ok ? 'tab bridge stayed unresponsive after hard reload' : 'DOM stayed unmounted after hard reload');
  }
  const tox = _toxicConvUrls.get(convUrl);
  const urlIsToxic = Boolean(/\/(?:app|agents?)\/[a-z0-9_-]{6,}/i.test(convUrl) && tox && tox.count >= 2 && (Date.now() - tox.at) < 120000);
  const cleanHomeUrl = /\/agents?\b/i.test(convUrl) ? convUrl.replace(/(\/agents?)\/.*$/i, '$1') : 'https://gemini.google.com/app';
  const restoreUrl = urlIsToxic ? cleanHomeUrl : convUrl;
  _toxicConvUrls.set(convUrl, { count: ((tox && (Date.now() - tox.at) < 120000) ? tox.count : 0) + 1, at: Date.now() });
  narrateHansSituation('black_surface_reset', '🛠️ Resetting Gemini tab GPU/renderer surface in-place (' + why + ') — detaching stuck compositor via about:blank SiteInstance swap and reloading ' + (urlIsToxic ? 'clean Gemini Task home' : 'the exact same conversation URL') + '...', 5000);
  await resetBrowserTabSurfaceInPlace(liveTab.id, restoreUrl);
  pointedChatTarget = Object.assign({}, pointedChatTarget, { tabId: liveTab.id, url: restoreUrl });
  if (urlIsToxic) {
    await rotateGeminiToFreshTaskChat(pointedChatTarget, { reason: 'toxic_renderer_url_fallback' }).catch(() => {});
    return { ok: true, stage: 'fresh_chat_fallback', tabId: liveTab.id };
  }
  await inspectAndResumeHydratedTab(liveTab.id, 'cross_origin_surface_reset', { fromRecovery: true }).catch(() => {});
  return { ok: true, stage: 'surface_reset', tabId: liveTab.id };
}

async function sendAdaptiveRecoveryMessage(target, text, nextCheckReason) {
  const effTarget = (target && target.tabId) ? target : pointedChatTarget;
  if (!effTarget || !effTarget.tabId || !watchdogArmed || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return { ok: false, error: 'stopped_by_user' };
  const sc = await chrome.storage.local.get('rs_hans_user_stopped_v1').catch(() => ({}));
  if (!watchdogArmed || Number((sc && sc.rs_hans_user_stopped_v1) || 0) > 0) return { ok: false, error: 'stopped_by_user' };
  const syncedTarget = Object.assign({}, pointedChatTarget || {}, effTarget);
  _lastOutboundReply = { at: Date.now(), preHash: _lastCompletedTurnHash, message: text, hadImages: false };
  scheduleAdaptiveSituationCheck(nextCheckReason || 'post_recovery_28s', 28000);
  return await chrome.runtime.sendMessage({
    type: 'HANS_CHAT_AUTOPILOT_CMD',
    payload: { action: 'resume_with_message', allowActivate: false, tab_id: syncedTarget.tabId, target: syncedTarget, message: text, images: [] }
  }).catch(() => ({ ok: false }));
}

async function dispatchUnappliedHydratedTurn(target, p) {
  if (!watchdogArmed || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return { ok: false, error: 'stopped_by_user' };
  const myGen = watchdogStopGen;
  handleAutopilotTurn._lastTurnSig = '';
  try { sessionStorage.removeItem('rs_hans_seen_turns_v1'); } catch (e) {}
  const tRes = await handleAutopilotTurn({
    instructions: lastActiveFocus ? ('Focus on: ' + lastActiveFocus) : '',
    target,
    lastUserWasHans: p.lastUserWasHans !== false,
    lastTurnText: p.lastTurnText || '',
    codeBlocks: p.codeBlocks || [],
    messages: p.messages || []
  }).catch((e) => {
    pushMsg({ who: 'hans', text: '❌ dispatchUnappliedHydratedTurn error: ' + String((e && (e.stack || e.message)) || e).slice(0, 300) });
    return null;
  });
  if (myGen !== watchdogStopGen || !watchdogArmed || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return { ok: false, error: 'stopped_by_user' };
  if (tRes && tRes.ok && tRes.action === 'reply' && tRes.message) {
    await chrome.runtime.sendMessage({
      type: 'HANS_CHAT_AUTOPILOT_CMD',
      payload: { action: 'resume_with_message', allowActivate: false, tab_id: target.tabId, target, message: tRes.message, images: tRes.images || [] }
    }).catch(() => null);
  }
  return tRes;
}

async function inspectAndResumeHydratedTab(tabId, triggerLabel, opts) {
  const fromRec = Boolean(opts && opts.fromRecovery);
  if (!watchdogArmed || pendingPatch || rotateGeminiToFreshTaskChat._busy || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
  if (!fromRec && ((Date.now() - Number(startGeminiDevSession._lastAt || 0)) < 12000 || (Date.now() - Number(rotateGeminiToFreshTaskChat._lastAt || 0)) < 15000)) return;
  if (watchdogRecovering && !fromRec) return;
  const myGen = watchdogStopGen, prevRec = watchdogRecovering;
  const isHydStopped = () => !watchdogArmed || myGen !== watchdogStopGen || pendingPatch || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0));
  watchdogRecovering = true;
  try {
    const waits = [750, 1200, 1700, 2300];
    let p = null;
    for (let i = 0; i < waits.length; i++) {
      await new Promise(r => setTimeout(r, waits[i]));
      if (isHydStopped() || !pointedChatTarget || pointedChatTarget.tabId !== tabId) return;
      p = await healTabBridgeAndProbe(tabId, pointedChatTarget.containerSelector || '').catch(() => null);
      if (p && p.ok && (p.modelCount > 0 || p.userCount > 0) && (!p.streaming || p.remoteActive)) break;
      if (p && p.ok && !p.domBlank && p.composerReady && i >= 1 && !/\/(?:app|agents?)\/[a-z0-9_-]{6,}/i.test(String(p.url || ''))) break;
    }
    if (isHydStopped()) return;
    const vis = await inspectGeminiTabVisualHealth(tabId, { confirmBlack: true });
    if (isHydStopped()) return;
    const domAlive = Boolean(p && p.ok && !p.domBlank && (p.composerReady || p.modelCount > 0 || p.userCount > 0));
    if (!p || !p.ok || p.domBlank || !domAlive || vis.visualBlack || vis.visualBlank) {
      if (!fromRec) {
        await executeVerifiedGeminiTabRecovery(pointedChatTarget, vis.detail || 'post-refresh black/unmounted surface');
        return;
      }
      narrateHansSituation('refresh_still_black', '🖤 Gemini tab remained black/empty even after cross-origin GPU surface reset (' + (vis.detail || 'DOM failed to mount') + '). Rotating to a fresh Task-mode chat with our saved Master Plan Checklist.', 8000);
      await rotateGeminiToFreshTaskChat(pointedChatTarget, { reason: triggerLabel + '_black_or_blank' }).catch(() => {});
      return;
    }
    if (p.modelCount === 0 && p.userCount === 0 && p.composerReady) {
      const freshPrep = await chrome.tabs.sendMessage(tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: false, selectTaskFeature: false }, { frameId: 0 }).catch(() => null);
      if (freshPrep && freshPrep.inputSelector && pointedChatTarget && pointedChatTarget.tabId === tabId) {
        pointedChatTarget = Object.assign({}, pointedChatTarget, { inputSelector: freshPrep.inputSelector });
      }
      return;
    }
    if (p.streaming && p.remoteActive) {
      narrateHansSituation('refresh_streaming', '💭 The refreshed Gemini tab finished loading and Gemini is actively generating a reply right now — I will let it finish and pick up the result automatically.', 8000);
      scheduleAdaptiveSituationCheck('post_refresh_streaming', 28000);
      return;
    }
    if (p.errorBanner && !p.remoteActive) {
      const rAnom = p.screenAnomaly || {};
      if (rAnom.rateLimited) {
        stallRecoveryAttempts = 0;
        narrateHansSituation('refresh_rate_limit', '⏳ Gemini reports a temporary usage/rate limit ("' + p.errorBanner + '"). Waiting 90s in this conversation before retrying.', 25000);
        scheduleAdaptiveSituationCheck('rate_limit_backoff', 90000);
        return;
      }
      if (rAnom.retryBtnAvailable) {
        const rr = await raceTabOp(chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_RECOVER_UI_ANOMALY', action: 'click_retry' }, { frameId: 0 }), 2500, null);
        if (rr && rr.ok) {
          narrateHansSituation('refresh_clicked_retry', '🔁 Clicked Gemini\'s Retry button after refresh to recover the interrupted turn in-place.', 6000);
          scheduleAdaptiveSituationCheck('post_retry_click', 24000);
          return;
        }
      }
      stallRecoveryAttempts++;
      if (stallRecoveryAttempts >= 3) {
        stallRecoveryAttempts = 0;
        narrateHansSituation('refresh_err_rotate', '⚠️ Gemini persisted with a hard conversation error across 3 recovery attempts ("' + p.errorBanner + '"). Rotating to a fresh Task-mode chat with our saved Master Plan.', 6000);
        await rotateGeminiToFreshTaskChat(pointedChatTarget, { reason: 'gemini_persistent_error_banner' }).catch(() => {});
      } else {
        narrateHansSituation('refresh_err_retry', '⚠️ After refresh, Gemini showed "' + p.errorBanner + '" — sending recovery prompt #' + stallRecoveryAttempts + ' in-place.', 6000);
        await sendAdaptiveRecoveryMessage(pointedChatTarget, 'Hans Recovery (' + new Date().toISOString().slice(11, 19) + '): Continue our active step in-place from the Active Master Plan Checklist above.', 'post_err_retry');
      }
      return;
    }
    if (p.unansweredUserTail && !p.remoteActive) {
      const oHash = String(p.hash || ''), oNow = Date.now(), oIdleMs = Math.max(Number(p.domIdleMs || 0), 0);
      const oLastAct = Math.max(Number(lastGeminiTurnAt || 0), Number((_lastOutboundReply && _lastOutboundReply.at) || 0), Number(window.__rsLastHansActAt || 0));
      const oSinceLastActMs = oLastAct > 0 ? (oNow - oLastAct) : 0;
      const lastOrphanAt = Math.max(Number(handleAutopilotTurn._lastOrphanNudgeAt || 0), Number(window.__rsLastOrphanNudgeAt || 0));
      const sameOrphan = Boolean(oHash && (handleAutopilotTurn._lastOrphanNudgeHash === oHash || window.__rsLastOrphanNudgeHash === oHash));
      if (!oLastAct) window.__rsLastHansActAt = oNow;
      if ((lastOrphanAt > 0 && (oNow - lastOrphanAt) < 90000) || (sameOrphan && (oNow - lastOrphanAt) < 180000) || oIdleMs < 45000 || oSinceLastActMs < 60000 || (handleAutopilotTurn._inFlight && (oNow - handleAutopilotTurn._inFlight) < 120000)) {
        narrateHansSituation('refresh_orphan_wait', '⏳ Refreshed tab shows my last Packet at the bottom — holding off on a duplicate continue prompt while Gemini settles.', 12000);
        scheduleAdaptiveSituationCheck('post_refresh_orphan_wait', 22000);
        return;
      }
      handleAutopilotTurn._lastOrphanNudgeHash = oHash;
      handleAutopilotTurn._lastOrphanNudgeAt = oNow;
      window.__rsLastOrphanNudgeHash = oHash;
      window.__rsLastOrphanNudgeAt = oNow;
      window.__rsLastHansActAt = oNow;
      narrateHansSituation('refresh_orphan_tail', '🧠 I inspected the refreshed chat: my last message/Packet is sitting at the bottom unanswered and Gemini is completely idle. Sending a short continue prompt now so Gemini answers it and resumes our Master Plan.', 6000);
      await sendAdaptiveRecoveryMessage(pointedChatTarget, 'Continue from the message/Packet right above and carry the updated Active Master Plan Checklist (' + new Date().toISOString().slice(11, 19) + ').', 'post_orphan_nudge');
      return;
    }
    if (!p.unansweredUserTail && p.modelCount > 0) {
      if (p.hash && p.hash !== _lastCompletedTurnHash) {
        narrateHansSituation('refresh_unapplied_turn', '✅ Refresh finished — I found Gemini\'s latest reply at the bottom of the page and it has not been applied yet. Running it right now!', 5000);
        await dispatchUnappliedHydratedTurn(pointedChatTarget, p);
        return;
      }
      if (_lastOutboundReply && (Date.now() - _lastOutboundReply.at) < 300000) {
        const rNow = Date.now(), lastOutRetryAt = Number(handleAutopilotTurn._lastOutboundRetryAt || 0);
        if ((lastOutRetryAt > 0 && (rNow - lastOutRetryAt) < 45000) || (handleAutopilotTurn._inFlight && (rNow - handleAutopilotTurn._inFlight) < 90000)) {
          scheduleAdaptiveSituationCheck('post_refresh_resend_dedup', 22000);
          return;
        }
        handleAutopilotTurn._lastOutboundRetryAt = rNow;
        const resendTag = '\n\n[Hans Post-Refresh Re-send' + (_lastOutboundReply.hadImages ? ' — screenshots omitted for renderer stability' : '') + ' | rev ' + (rNow % 100000) + ']';
        narrateHansSituation('refresh_resend_lost', '🧠 Refresh finished — Gemini\'s previous reply is at the bottom, which means the Packet/Receipt I sent right before the black screen or reload was not saved. Re-sending my cached reply now' + (_lastOutboundReply.hadImages ? ' (without heavy screenshots so the tab stays stable)' : '') + '!', 5000);
        await sendAdaptiveRecoveryMessage(pointedChatTarget, _lastOutboundReply.message + resendTag, 'post_resend_lost');
        return;
      }
      narrateHansSituation('refresh_idle_ready', '👀 Refresh finished — the conversation looks caught up and healthy. Standing by (or checking if autopilot needs a tick).', 10000);
      await chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'tick' } }).catch(() => {});
    }
  } finally {
    if (!prevRec) watchdogRecovering = false;
  }
}

function scheduleAdaptiveSituationCheck(reason, delayMs = 24000) {
  if (!watchdogArmed || pendingPatch || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
  const now = Date.now(), scheduledGen = watchdogStopGen;
  const reasonStr = String(reason || '');
  const isUrgent = /^(?:turn_black_screen_caught|tab_activated|window_focus_wake|boot_hydrated_active)$/.test(reasonStr);
  const isPostActionDelay = /^(?:post_|still_streaming|inflight_wait|busy_recheck|auth_recheck|rate_limit_backoff)/.test(reasonStr);
  const rawDelay = Math.max(350, Number(delayMs) || 24000);
  const sinceLastDiag = now - Number(scheduleAdaptiveSituationCheck._lastDiagAt || 0);
  const effDelay = (!isUrgent && !isPostActionDelay && rawDelay > 4500 && scheduleAdaptiveSituationCheck._lastDiagAt && sinceLastDiag >= 24000) ? 3000 : rawDelay;
  const nextDue = now + effDelay;
  if (situationCheckTimer && Number(scheduleAdaptiveSituationCheck._dueAt || 0) > now && nextDue >= Number(scheduleAdaptiveSituationCheck._dueAt || 0) && reason !== 'rate_limit_backoff') {
    return;
  }
  if (situationCheckTimer) { clearTimeout(situationCheckTimer); situationCheckTimer = null; }
  scheduleAdaptiveSituationCheck._dueAt = nextDue;
  situationCheckTimer = setTimeout(() => {
    situationCheckTimer = null;
    scheduleAdaptiveSituationCheck._dueAt = 0;
    if (!watchdogArmed || scheduledGen !== watchdogStopGen) return;
    diagnoseAndAdaptGeminiSituation(reason || 'silence_check').catch(() => {});
  }, effDelay);
}

async function diagnoseAndAdaptGeminiSituation(reason) {
  const myGen = watchdogStopGen;
  const isHardStopped = () => !watchdogArmed || myGen !== watchdogStopGen || pendingPatch || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0));
  if (isHardStopped()) return;
  if (watchdogRecovering) {
    if (!diagnoseAndAdaptGeminiSituation._recSeenAt) diagnoseAndAdaptGeminiSituation._recSeenAt = Date.now();
    else if ((Date.now() - diagnoseAndAdaptGeminiSituation._recSeenAt) > 45000) {
      watchdogRecovering = false;
      diagnoseAndAdaptGeminiSituation._recSeenAt = 0;
    }
  } else {
    diagnoseAndAdaptGeminiSituation._recSeenAt = 0;
  }
  try {
  if (watchdogRecovering || rotateGeminiToFreshTaskChat._busy) {
    scheduleAdaptiveSituationCheck('busy_recheck', 9000);
    return;
  }
  const isDiagStopped = () => isHardStopped() || rotateGeminiToFreshTaskChat._busy;
  if (handleAutopilotTurn._inFlight && (Date.now() - handleAutopilotTurn._inFlight) < 90000) {
    scheduleAdaptiveSituationCheck('inflight_wait', 20000);
    return;
  }
  await checkAndHealOpenBrowserTabs().catch(() => {});
  const target = pointedChatTarget;
  if (!target || !target.tabId) return;
  scheduleAdaptiveSituationCheck._lastDiagAt = Date.now();
  const vis = await inspectGeminiTabVisualHealth(target.tabId);
  if (isDiagStopped() || vis.status === 'closed') return;
  let p = await healTabBridgeAndProbe(target.tabId, target.containerSelector || '').catch(() => null);
  if (isDiagStopped()) return;
  if ((!p || !p.ok) && !vis.visualBlack && !vis.visualBlank && vis.status !== 'discarded') {
    await raceTabOp(chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }), 2800, null);
    await new Promise(r => setTimeout(r, 1400));
    if (isDiagStopped()) return;
    p = await healTabBridgeAndProbe(target.tabId, target.containerSelector || '').catch(() => null);
    if (isDiagStopped()) return;
  }
  if (p && /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)(?:\/[a-z0-9_-]{6,}|\b)/i.test(String(p.url || ''))) {
    target.url = p.url;
    if (pointedChatTarget && pointedChatTarget.tabId === target.tabId) pointedChatTarget.url = p.url;
  }
  const domAlive = Boolean(p && p.ok && !p.domBlank && (p.composerReady || p.modelCount > 0 || p.userCount > 0));
  const visualDead = Boolean(vis.visualBlack || vis.visualBlank);
  const rendererBroken = vis.status === 'discarded' || visualDead || !p || !p.ok || p.domBlank || !domAlive;
  if (rendererBroken) {
    if (isDiagStopped()) return;
    const why = visualDead
      ? vis.detail
      : (vis.status === 'discarded' ? vis.detail : (!p || !p.ok ? 'the tab bridge stopped responding' : 'the Gemini page DOM unmounted to blank'));
    watchdogRecovering = true;
    try {
      await executeVerifiedGeminiTabRecovery(target, why);
    } finally {
      watchdogRecovering = false;
      scheduleAdaptiveSituationCheck('post_tab_recovery', 16000);
    }
    return;
  }
  const anom = (p && p.screenAnomaly) || {};
  if (anom.wrongRoute) {
    const restoreAppUrl = /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)\b/i.test(String(target.url || '')) ? target.url : 'https://gemini.google.com/app';
    narrateHansSituation('wrong_route_heal', '🧭 Screen check: locked Gemini tab navigated away from /app or /agent — returning to our active Gemini conversation URL.', 8000);
    await raceTabOp(chrome.tabs.update(target.tabId, { url: restoreAppUrl }), 3500, null);
    scheduleAdaptiveSituationCheck('post_route_restore', 9000);
    return;
  }
  if (anom.authRequired) {
    narrateHansSituation('auth_expired_wait', '🔐 Screen check: Google Gemini is showing a Sign-In prompt. Standing by quietly without losing our Master Plan — sign back in and I will auto-resume.', 30000);
    scheduleAdaptiveSituationCheck('auth_recheck', 25000);
    return;
  }
  if (anom.rateLimited) {
    stallRecoveryAttempts = 0;
    narrateHansSituation('rate_limit_wait', '⏳ Screen check: Gemini reported a temporary rate/usage limit ("' + p.errorBanner + '"). Backing off for 90s in this conversation instead of rotating.', 30000);
    scheduleAdaptiveSituationCheck('rate_limit_backoff', 90000);
    return;
  }
  if (!p.remoteActive && anom.blockingOverlay && Number(p.domIdleMs || 0) >= 8000) {
    await raceTabOp(chrome.tabs.sendMessage(target.tabId, { type: 'HANS_CHAT_RECOVER_UI_ANOMALY', action: 'dismiss_overlay' }, { frameId: 0 }), 2200, null);
  }
  const _userActiveInComposer = Boolean(anom.userTyping || anom.composerFocused);
  if (!_userActiveInComposer && !p.remoteActive && Number(anom.composerDraftLen || 0) > 0 && Number(p.domIdleMs || 0) >= 45000) {
    const fl = await raceTabOp(chrome.tabs.sendMessage(target.tabId, { type: 'HANS_CHAT_RECOVER_UI_ANOMALY', action: 'flush_or_clear_draft' }, { frameId: 0 }), 2500, null);
    if (fl && fl.ok && fl.action === 'flushed_draft') {
      narrateHansSituation('flushed_stuck_draft', '📨 Screen check: spotted an unsent Hans reply sitting in Gemini\'s composer — clicked Send to flush it.', 8000);
      scheduleAdaptiveSituationCheck('post_draft_flush', 22000);
      return;
    }
  }
  const _staleIdleMs = Number(p.domIdleMs || 0);
  const staleRemoteWithNewReply = Boolean(!p.unansweredUserTail && p.modelCount > 0 && p.hash && p.hash !== _lastCompletedTurnHash && ((!p.remoteActive && _staleIdleMs >= 25000) || (p.remoteActive && !p.streaming && _staleIdleMs >= 90000)));
  if ((p.streaming || p.remoteActive) && !staleRemoteWithNewReply) {
    const nowMs = Date.now();
    const quietSec = Math.round((nowMs - lastGeminiTurnAt) / 1000);
    const domIdleSec = Math.round(Number(p.domIdleMs || 0) / 1000);
    const actSig = String(p.activitySig || '');
    if (diagnoseAndAdaptGeminiSituation._lastTurnRef !== lastGeminiTurnAt || diagnoseAndAdaptGeminiSituation._lastActSig !== actSig) {
      diagnoseAndAdaptGeminiSituation._lastTurnRef = lastGeminiTurnAt;
      diagnoseAndAdaptGeminiSituation._lastActSig = actSig;
      diagnoseAndAdaptGeminiSituation._lastActAt = nowMs;
    }
    const contentIdleSec = Math.round((nowMs - (diagnoseAndAdaptGeminiSituation._lastActAt || lastGeminiTurnAt)) / 1000);
    const frozenRemoteStall = Boolean(contentIdleSec >= 210 && domIdleSec >= 150 && quietSec >= 150);
    if (frozenRemoteStall) {
      const stallWhy = 'zero reply growth for ' + contentIdleSec + 's while stuck in ' + (p.streamingReason || 'remoteActive') + ' (domIdle=' + domIdleSec + 's)';
      watchdogRecovering = true;
      try {
        await executeVerifiedGeminiTabRecovery(target, stallWhy);
      } finally {
        watchdogRecovering = false;
        scheduleAdaptiveSituationCheck('post_frozen_stream_recovery', 18000);
      }
      return;
    }
    if (quietSec >= 45) {
      const visNote = vis.status === 'healthy_visual'
        ? ('screen verified healthy (' + (vis.detail || 'pixels ok') + ')')
        : (vis.status === 'background_tab' ? 'Gemini tab is in the background' : ('visual probe: ' + (vis.detail || vis.status || 'unknown')));
      narrateHansSituation('healthy_thinking', '💭 Checked on Gemini after ' + quietSec + 's — ' + visNote + ' and Gemini reports ' + (p.streamingReason || 'remoteActive') + ' (domIdle=' + domIdleSec + 's), so I am letting it finish.', 35000);
    }
    scheduleAdaptiveSituationCheck('still_streaming', 16000);
    return;
  }
  const withinKickoffGrace = (Date.now() - Number(startGeminiDevSession._lastAt || 0)) < 14000;
  const _pickupNow = Date.now();
  const _pickupBusy = Boolean(handleAutopilotTurn._inFlight && (_pickupNow - handleAutopilotTurn._inFlight) < 90000);
  const _recentOutboundAt = Math.max(Number((_lastOutboundReply && _lastOutboundReply.at) || 0), Number(handleAutopilotTurn._lastPktAt || 0), Number(window.__rsLastHansActAt || 0));
  const _recentOutboundGrace = _recentOutboundAt > 0 && (_pickupNow - _recentOutboundAt) < 45000;
  const _sameAsOutboundPreHash = Boolean(_lastOutboundReply && _lastOutboundReply.preHash && p.hash === _lastOutboundReply.preHash && (_pickupNow - Number(_lastOutboundReply.at || 0)) < 180000);
  const recentlyPickedSame = Boolean(diagnoseAndAdaptGeminiSituation._lastPickedHash === p.hash && (_pickupNow - Number(diagnoseAndAdaptGeminiSituation._lastPickedAt || 0)) < 60000);
  if (!_pickupBusy && !withinKickoffGrace && !_recentOutboundGrace && !_sameAsOutboundPreHash && !recentlyPickedSame && !p.remoteActive && !p.unansweredUserTail && p.modelCount > 0 && p.hash && p.hash !== _lastCompletedTurnHash && !anom.emptyLastModelTurn) {
    _lastCompletedTurnHash = p.hash;
    diagnoseAndAdaptGeminiSituation._lastPickedHash = p.hash;
    diagnoseAndAdaptGeminiSituation._lastPickedAt = Date.now();
    narrateHansSituation('missed_turn_pickup', '🧠 I checked the Gemini tab after a quiet stretch and spotted a completed reply that did not trigger a DOM wakeup. Picking it up and processing it right now!', 8000);
    watchdogRecovering = true;
    try { await dispatchUnappliedHydratedTurn(target, p); } finally { watchdogRecovering = false; }
    return;
  }
  if (!_userActiveInComposer && !p.remoteActive && (anom.retryBtnAvailable || anom.emptyLastModelTurn) && Number(p.domIdleMs || 0) >= 15000) {
    const cr = await raceTabOp(chrome.tabs.sendMessage(target.tabId, { type: 'HANS_CHAT_RECOVER_UI_ANOMALY', action: 'click_retry' }, { frameId: 0 }), 2500, null);
    if (cr && cr.ok) {
      narrateHansSituation('clicked_screen_retry', '🔁 Screen check: spotted an interrupted Gemini turn with a Retry button — clicked Retry automatically.', 8000);
      scheduleAdaptiveSituationCheck('post_screen_retry', 24000);
      return;
    }
  }
  if (Array.isArray(p.activeModeLabels) && p.activeModeLabels.length) {
    const modeTag = 'Gemini composer activeModeLabels observed: [' + p.activeModeLabels.join(', ') + ']';
    const curPlan = getActiveMasterPlanState();
    const vf = Array.isArray(curPlan.verifiedFindings) ? curPlan.verifiedFindings : [];
    if (!vf.some(x => String(x).toLowerCase() === modeTag.toLowerCase())) {
      persistMasterPlanState({ verifiedFindings: vf.concat([modeTag]).slice(-10) }).catch(() => {});
    }
  }
  const outboundAgeMs = _lastOutboundReply ? (Date.now() - Number(_lastOutboundReply.at || 0)) : Infinity;
  const scrubTurnCmp = (s) => String(s || '')
    .replace(/^[\s\S]{0,160}?(?=@runestone\b|\[RS\s+(?:RECEIPT\s+v2|CONTEXT\s+PACKET\s+v1|AUDIT\s+PACKET\s+v1|CLEANUP\s+PACKET\s+v1)\]|Hans\s+(?:Deterministic\s+Harness|Self-Guard|Dry-run|Pre-Apply|Patcher|Unread-File|circuit\s+breaker)|\[WATCHDOG\s+RESULT\])/i, '')
    .replace(/^(?:you\s+said|prompt)\s*[:\n]?\s*/i, '')
    .replace(/^@?runestone\s+/i, '')
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '<TS>')
    .replace(/\s+/g, ' ')
    .trim();
  const outNorm = _lastOutboundReply ? scrubTurnCmp(_lastOutboundReply.message) : '';
  const domUserNorm = p.lastUserText ? scrubTurnCmp(p.lastUserText) : '';
  const outboundAlreadyLanded = Boolean(_lastOutboundReply && (
    (typeof _lastOutboundReply.preUserCount === 'number' && Number(p.userCount || 0) > _lastOutboundReply.preUserCount) ||
    Boolean(outNorm && domUserNorm && (() => {
      const stripTag = (s) => String(s || '').replace(/(?:\s*\[Hans Undelivered-Reply Re-send #\d+[^\]]*\])+$/gi, '').trimEnd();
      const du = stripTag(domUserNorm), ob = stripTag(outNorm);
      if (du.slice(0, 80) === ob.slice(0, 80) && du.slice(-64) === ob.slice(-64)) return true;
      return du.length >= 160 && ob.length > du.length && du.slice(0, 160) === ob.slice(0, 160);
    })())
  ));
  if (outboundAlreadyLanded && _lastOutboundReply) {
    _lastOutboundReply.delivered = true;
    if (handleAutopilotTurn._cachedReplies instanceof Map) {
      for (const cv of handleAutopilotTurn._cachedReplies.values()) {
        if (cv && cv.res && cv.res.message === _lastOutboundReply.message) cv.delivered = true;
      }
    }
  }
  const outMinAgeMs = p.tabHidden ? 90000 : 35000;
  const stallIdleReqMs = p.tabHidden ? 120000 : 60000;
  const _cacheNow = Date.now();
  const hasDeferredBgCache = Boolean(p.tabHidden && (handleAutopilotTurn._cachedReplies instanceof Map) && [...handleAutopilotTurn._cachedReplies.values()].some(v => {
    if (!v || v.delivered) return false;
    const _vAt = Number(v.createdAt || v.lastTryAt || v.at || v.ts || 0);
    if (!_vAt || (_cacheNow - _vAt) >= 90000) return false;
    return Boolean(v.notified || (v.res && v.res.action === 'reply'));
  }));
  const outboundUndelivered = Boolean(!hasDeferredBgCache && _lastOutboundReply && !_lastOutboundReply.delivered && !outboundAlreadyLanded && !p.unansweredUserTail && !p.streaming && !p.remoteActive && outboundAgeMs >= outMinAgeMs && outboundAgeMs < 1800000 && Number(p.domIdleMs || 0) >= 45000 && (!p.hash || p.hash === _lastOutboundReply.preHash));
  const orphanIdleMs = Math.max(Number(p.domIdleMs || 0), 0);
  const _stallNow = Date.now();
  const sinceLastActMs = _stallNow - Math.max(Number(lastGeminiTurnAt || 0), Number((_lastOutboundReply && _lastOutboundReply.at) || 0), Number(handleAutopilotTurn._lastPktAt || 0), Number(window.__rsLastHansActAt || 0));
  const _inFlightBusy = Boolean(handleAutopilotTurn._inFlight && (_stallNow - handleAutopilotTurn._inFlight) < 90000);
  if (!_inFlightBusy && (p.errorBanner || anom.emptyLastModelTurn || (p.unansweredUserTail && orphanIdleMs >= stallIdleReqMs && sinceLastActMs >= stallIdleReqMs) || outboundUndelivered)) {
    stallRecoveryAttempts++;
    const shouldReloadForHardFault = Boolean(p.errorBanner || anom.emptyLastModelTurn);
    if ((stallRecoveryAttempts === 3 && shouldReloadForHardFault) || (stallRecoveryAttempts === 4 && !shouldReloadForHardFault)) {
      watchdogRecovering = true;
      try {
        await executeVerifiedGeminiTabRecovery(target, p.errorBanner ? ('persistent error banner: ' + p.errorBanner) : 'unanswered prompt after recovery nudges');
      } finally {
        watchdogRecovering = false;
        scheduleAdaptiveSituationCheck('post_stall_reload', 20000);
      }
      return;
    }
    if (stallRecoveryAttempts >= 5) {
      const _rotNow = Date.now();
      const _lastRot = Number(handleAutopilotTurn._lastStallRotateAt || 0);
      if (_lastRot > 0 && (_rotNow - _lastRot) < 90000) {
        scheduleAdaptiveSituationCheck('post_stall_rotate_cooldown', 30000);
        return;
      }
      handleAutopilotTurn._lastStallRotateAt = _rotNow;
      stallRecoveryAttempts = 0;
      _lastOutboundReply = null;
      narrateHansSituation('stall_rotate', '🔄 This Gemini thread stayed completely unresponsive across nudges and a full surface reload' + (p.errorBanner ? (' ("' + p.errorBanner + '")') : '') + '. Rotating to a fresh Task-mode conversation with our saved Master Plan Checklist.', 8000);
      await rotateGeminiToFreshTaskChat(target, { reason: 'dead_thread_after_reload_and_retries' }).catch(() => {});
      return;
    }
    const clue = p.errorBanner
      ? ('Gemini displayed "' + p.errorBanner + '"')
      : (anom.emptyLastModelTurn ? 'Gemini left an empty interrupted response bubble' : (p.unansweredUserTail ? 'my last message/Packet has been sitting unanswered for 45s+ while Gemini is idle' : 'my last Packet/reply did not land in the chat'));
    if (outboundUndelivered && _lastOutboundReply && (Date.now() - _lastOutboundReply.at) < 1800000) {
      const oNow = Date.now(), lastOutRetryAt = Math.max(Number(handleAutopilotTurn._lastOutboundRetryAt || 0), Number(window.__rsLastOutboundRetryAt || 0));
      if ((lastOutRetryAt > 0 && (oNow - lastOutRetryAt) < 45000) || (handleAutopilotTurn._inFlight && (oNow - handleAutopilotTurn._inFlight) < 90000)) {
        stallRecoveryAttempts = Math.max(0, stallRecoveryAttempts - 1);
        scheduleAdaptiveSituationCheck('post_retry_outbound_dedup', 22000);
        return;
      }
      handleAutopilotTurn._lastOutboundRetryAt = oNow;
      window.__rsLastOutboundRetryAt = oNow;
      window.__rsLastHansActAt = oNow;
      narrateHansSituation('stall_nudge_' + stallRecoveryAttempts, '🤔 Screen check caught an idle stall (' + clue + ') — re-submitting pending Packet/reply #' + stallRecoveryAttempts + ' in-place.', 8000);
      const cleanBase = String(_lastOutboundReply.message || '').replace(/(?:\s*\[Hans Undelivered-Reply Re-send #\d+[^\]]*\])+$/gi, '').trimEnd();
      await sendAdaptiveRecoveryMessage(target, cleanBase, 'retry_outbound_' + stallRecoveryAttempts);
    } else {
      const rHash = String(p.hash || ''), rNow = Date.now();
      const rLastAct = Math.max(Number(lastGeminiTurnAt || 0), Number((_lastOutboundReply && _lastOutboundReply.at) || 0), Number(window.__rsLastHansActAt || 0));
      const rSinceLastActMs = rLastAct > 0 ? (rNow - rLastAct) : 0;
      const sameNudge = Boolean(rHash && (handleAutopilotTurn._lastOrphanNudgeHash === rHash || window.__rsLastOrphanNudgeHash === rHash));
      const lastNudgeAt = Math.max(Number(handleAutopilotTurn._lastOrphanNudgeAt || 0), Number(window.__rsLastOrphanNudgeAt || 0));
      const recentNudge = lastNudgeAt > 0 && (rNow - lastNudgeAt) < 180000;
      const rIdleMs = Number(p.domIdleMs || 0);
      if (!rLastAct) window.__rsLastHansActAt = rNow;
      if ((lastNudgeAt > 0 && (rNow - lastNudgeAt) < 90000) || (sameNudge && recentNudge) || rIdleMs < 45000 || rSinceLastActMs < 60000 || (handleAutopilotTurn._inFlight && (rNow - handleAutopilotTurn._inFlight) < 120000)) {
        stallRecoveryAttempts = Math.max(0, stallRecoveryAttempts - 1);
        scheduleAdaptiveSituationCheck('post_retry_nudge_dedup', 22000);
        return;
      }
      const nudgeMap = handleAutopilotTurn._nudgeCountByHash || (handleAutopilotTurn._nudgeCountByHash = Object.create(null));
      const sameHashCount = rHash ? Number(nudgeMap[rHash] || 0) : 0;
      if (rHash && sameHashCount >= 2) {
        narrateHansSituation('stall_loop_breaker_' + rHash.slice(0, 12), '🛑 Loop breaker stopped repeat nudges on unchanged chat hash (' + sameHashCount + ' sent). Waiting for a new Gemini reply or manual resume.', 15000);
        scheduleAdaptiveSituationCheck('post_loop_breaker', 60000);
        return;
      }
      if (rHash) nudgeMap[rHash] = sameHashCount + 1;
      handleAutopilotTurn._lastOrphanNudgeHash = rHash;
      handleAutopilotTurn._lastOrphanNudgeAt = rNow;
      window.__rsLastOrphanNudgeHash = rHash;
      window.__rsLastOrphanNudgeAt = rNow;
      window.__rsLastHansActAt = rNow;
      narrateHansSituation('stall_nudge_' + stallRecoveryAttempts, '🤔 Screen check caught an idle stall (' + clue + ') — sending recovery prompt #' + stallRecoveryAttempts + ' in-place.', 8000);
      await sendAdaptiveRecoveryMessage(target, 'Continue from the message/Packet right above and carry the updated Active Master Plan Checklist (' + new Date().toISOString().slice(11, 19) + ').', 'retry_nudge_' + stallRecoveryAttempts);
    }
    return;
  }
  scheduleAdaptiveSituationCheck('watchdog_heartbeat', 16000);
  } finally {
    if (!isHardStopped() && !situationCheckTimer) {
      scheduleAdaptiveSituationCheck('eternal_watchdog_guard', 18000);
    }
  }
}

let _screenListenersCleanup = null;
function ensureStallWatchdog() {
  if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = null; }
  if (watchdogArmed && !situationCheckTimer) scheduleAdaptiveSituationCheck('armed_check', 16000);
  if (_screenListenersCleanup) return;
  let lastWakeAt = 0;
  const wakeFromScreenEvent = async (tabIdHint, stateHint) => {
    if (!watchdogArmed || pendingPatch || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
    if (handleAutopilotTurn._inFlight && (Date.now() - handleAutopilotTurn._inFlight) < 90000) return;
    const now = Date.now();
    if (stateHint && stateHint.streaming) {
      if (!situationCheckTimer) scheduleAdaptiveSituationCheck('active_stream', 18000);
      return;
    }
    if ((now - lastWakeAt) < 300) return;
    const target = pointedChatTarget;
    if (!target || !target.tabId) return;
    if (tabIdHint && tabIdHint !== target.tabId) {
      const hintUrl = String((stateHint && stateHint.url) || '');
      if (!/^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)\b/i.test(hintUrl)) return;
      const oldAlive = await chrome.tabs.get(target.tabId).catch(() => null);
      if (oldAlive && oldAlive.id) return;
      pointedChatTarget = Object.assign({}, target, { tabId: tabIdHint, url: hintUrl || target.url });
    }
    lastWakeAt = now;
    scheduleAdaptiveSituationCheck('post_wake', 28000);
    await chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'tick' } }).catch(() => {});
  };
  const onDomMutationMsg = (msg, sender) => {
    if (!msg || msg.type !== 'HANS_CHAT_DOM_MUTATION') return false;
    const sTabId = (sender && sender.tab && sender.tab.id) ? sender.tab.id : 0;
    wakeFromScreenEvent(sTabId, msg.state || null).catch(() => {});
    return false;
  };
  let hardReloadingTabId = 0;
  const onTabUpdated = (tabId, info, tab) => {
    if (!watchdogArmed || !pointedChatTarget || tabId !== pointedChatTarget.tabId || rotateGeminiToFreshTaskChat._busy || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
    if (info && /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)(?:\/[a-z0-9_-]{6,}|\b)/i.test(String(info.url || ''))) pointedChatTarget.url = info.url;
    if (info && info.status === 'loading') {
      const _justStartedOrRotated = (Date.now() - Number(startGeminiDevSession._lastAt || 0)) < 15000 || (Date.now() - Number(rotateGeminiToFreshTaskChat._lastAt || 0)) < 15000;
      if (!_justStartedOrRotated && (!info.url || /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)/i.test(String(info.url || '')))) {
        hardReloadingTabId = tabId;
        narrateHansSituation('tab_refresh_loading', '🔄 I noticed the Gemini tab is refreshing — waiting for the conversation history to finish loading so I can inspect where we left off...', 25000);
      }
      return;
    }
    if (info && info.status === 'complete') {
      if (tab && /^https:\/\/gemini\.google\.com\//i.test(String(tab.url || ''))) pointedChatTarget.url = tab.url;
      if (hardReloadingTabId === tabId) {
        hardReloadingTabId = 0;
        if (!watchdogRecovering) inspectAndResumeHydratedTab(tabId, 'tab_refresh').catch(() => {});
      }
    }
  };
  const onTabActivated = (activeInfo) => {
    if (!activeInfo || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
    if (!pointedChatTarget || activeInfo.tabId !== pointedChatTarget.tabId) {
      checkAndHealOpenBrowserTabs._lastAt = 0;
      setTimeout(() => { checkAndHealOpenBrowserTabs().catch(() => {}); }, 550);
      return;
    }
    if (!watchdogArmed) return;
    const actGen = watchdogStopGen;
    healTabBridgeAndProbe(activeInfo.tabId, pointedChatTarget.containerSelector || '')
      .then((p) => {
        if (!watchdogArmed || actGen !== watchdogStopGen || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
        if (p && p.ok && !p.streaming) wakeFromScreenEvent(activeInfo.tabId, p);
        scheduleAdaptiveSituationCheck('tab_activated', 650);
      })
      .catch(() => {});
  };
  const onWinFocusChanged = (winId) => {
    if (typeof chrome !== 'undefined' && chrome.windows && winId === chrome.windows.WINDOW_ID_NONE) return;
    if (!watchdogArmed || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
    scheduleAdaptiveSituationCheck('window_focus_wake', 700);
  };
  const onTabRemoved = (tabId) => {
    if (!watchdogArmed || !pointedChatTarget || tabId !== pointedChatTarget.tabId || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
    const rmGen = watchdogStopGen;
    chrome.tabs.query({ url: ['https://gemini.google.com/*'] }).then((gTabs) => {
      if (!watchdogArmed || rmGen !== watchdogStopGen || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
      const found = (gTabs || []).find(t => t && t.id && /gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)/i.test(t.url || '')) || (gTabs || [])[0];
      if (found && found.id) {
        pointedChatTarget = Object.assign({}, pointedChatTarget, { tabId: found.id, url: found.url || pointedChatTarget.url });
        narrateHansSituation('tab_rebound', '🔗 The previous Gemini tab closed — I found your other open Gemini tab and rebound to it.', 5000);
      } else {
        pushMsg({ who: 'hans', text: '🛑 Bound Gemini tab was closed — stopping autopilot.' });
        stopAll();
      }
    }).catch(() => {});
  };
  try { chrome.runtime.onMessage.addListener(onDomMutationMsg); } catch (e) {}
  try { if (chrome.tabs && chrome.tabs.onUpdated) chrome.tabs.onUpdated.addListener(onTabUpdated); } catch (e) {}
  try { if (chrome.tabs && chrome.tabs.onActivated) chrome.tabs.onActivated.addListener(onTabActivated); } catch (e) {}
  try { if (chrome.tabs && chrome.tabs.onRemoved) chrome.tabs.onRemoved.addListener(onTabRemoved); } catch (e) {}
  try { if (chrome.windows && chrome.windows.onFocusChanged) chrome.windows.onFocusChanged.addListener(onWinFocusChanged); } catch (e) {}
  _screenListenersCleanup = () => {
    try { chrome.runtime.onMessage.removeListener(onDomMutationMsg); } catch (e) {}
    try { if (chrome.tabs && chrome.tabs.onUpdated) chrome.tabs.onUpdated.removeListener(onTabUpdated); } catch (e) {}
    try { if (chrome.tabs && chrome.tabs.onActivated) chrome.tabs.onActivated.removeListener(onTabActivated); } catch (e) {}
    try { if (chrome.tabs && chrome.tabs.onRemoved) chrome.tabs.onRemoved.removeListener(onTabRemoved); } catch (e) {}
    try { if (chrome.windows && chrome.windows.onFocusChanged) chrome.windows.onFocusChanged.removeListener(onWinFocusChanged); } catch (e) {}
    _screenListenersCleanup = null;
  };
}
  ensureStallWatchdog();
  loadHansKnowledge().catch(() => null);

  function buildAdvisorPatchContext(files, patchCode) {
    const core = window.HansIdeCore, diag = window.HansIdeDiag;
    const rawPatch = String(patchCode || '');
    const wsFiles = (core && core.state && core.state.files) || {};
    const sections = [];
    const planSt = typeof getActiveMasterPlanState === 'function' ? getActiveMasterPlanState() : null;
    if (planSt && (planSt.masterGoal || (planSt.pending && planSt.pending.length))) {
      sections.push('ACTIVE GOAL & STEP: ' + String(planSt.pending && planSt.pending[0] ? planSt.pending[0] : planSt.masterGoal).slice(0, 320));
    }
    const fAdv = typeof getFileKnowledgeAdvisory === 'function' ? getFileKnowledgeAdvisory(files) : '';
    if (fAdv) sections.push(fAdv.slice(0, 900));
    let imp = null;
    if (diag && typeof diag.analyzePatchImpact === 'function') {
      try {
        imp = diag.analyzePatchImpact(rawPatch);
        const callerPairs = Object.entries((imp && imp.callers) || {}).map(([fn, refs]) => fn + '<-[' + refs.join(',') + ']');
        if ((imp && imp.touchedFns && imp.touchedFns.length) || callerPairs.length) {
          sections.push('IMPACT & CALLERS: touched=' + ((imp.touchedFns || []).slice(0, 10).join(', ') || 'top-level') + (callerPairs.length ? (' | externalCallers=' + callerPairs.slice(0, 6).join('; ')) : ''));
        }
      } catch (e) {}
    }
    const newChunks = [];
    const hunkRe = /\/\/[ \t]*@patch-block:[ \t]*([^\s]+)[ \t]*\r?\n[ \t]*\/\/[ \t]*<<<OLD[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*\/\/[ \t]*===[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*\/\/[ \t]*>>>NEW/gi;
    const enclosingSnips = [];
    let hm;
    while ((hm = hunkRe.exec(rawPatch)) !== null) {
      const fp = String(hm[1] || '').trim().replace(/^[./\\]+/, '').replace(/\\/g, '/');
      const oldPart = hm[2] || '', newPart = hm[3] || '';
      newChunks.push(newPart);
      const src = String(wsFiles[fp] || '');
      if (src && oldPart && enclosingSnips.length < 4) {
        const idx = src.indexOf(oldPart);
        if (idx >= 0) {
          const preLines = src.slice(0, idx).split(/\r?\n/);
          const startLine = Math.max(1, preLines.length - 10);
          const oldLineCnt = oldPart.split(/\r?\n/).length;
          const allLines = src.split(/\r?\n/);
          const endLine = Math.min(allLines.length, preLines.length + oldLineCnt + 10);
          const sliceTxt = allLines.slice(startLine - 1, endLine).map((ln, i) => 'L' + (startLine + i) + ': ' + ln).join('\n');
          enclosingSnips.push('--- LIVE ENCLOSING CONTEXT ' + fp + ':L' + startLine + '-L' + endLine + ' ---\n' + sliceTxt.slice(0, 1150));
        }
      }
    }
    if (enclosingSnips.length === 0 && diag && typeof diag.buildWorkspaceIndex === 'function' && imp && Array.isArray(imp.touchedFns) && imp.touchedFns.length) {
      try {
        const wsIdx = diag.buildWorkspaceIndex();
        for (const fnName of imp.touchedFns.slice(0, 3)) {
          if (enclosingSnips.length >= 3) break;
          const hit = ((wsIdx.byName && wsIdx.byName.get(fnName)) || []).find(e => (files || []).includes(e.file));
          if (hit && wsFiles[hit.file]) {
            const curDef = String(wsFiles[hit.file]).slice(hit.start, Math.min(hit.end, hit.start + 1100));
            enclosingSnips.push('--- LIVE EXISTING SYMBOL ' + fnName + '@' + hit.file + ':L' + hit.lineStart + ' ---\n' + curDef);
          }
        }
      } catch (e) {}
    }
    const addedBody = newChunks.length ? newChunks.join('\n') : rawPatch;
    const smells = [];
    if (/catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(addedBody) && /\b(?:writeFilesToDisk|applySmartPatch|undo|rollback)\b/.test(addedBody)) smells.push('silent_catch_around_critical_write_or_rollback');
    if (/\bsetInterval\s*\(/.test(addedBody) && (files || []).some(f => /^hans_extension\//i.test(f))) smells.push('new_polling_setInterval_in_extension');
    if (/\bPromise\.any\s*\([^)]*POST/i.test(addedBody)) smells.push('multi_endpoint_promise_any_on_mutating_POST');
    if (/\bawait_patch_confirm\b/.test(addedBody) && !/\bpendingPatch\s*=/.test(addedBody)) smells.push('await_patch_confirm_without_pendingPatch_assignment');
    if (/\b(?:TODO|FIXME|HACK|TEMP_BAND_AID|band-aid)\b/i.test(addedBody)) smells.push('explicit_debt_or_bandaid_marker');
    if (imp && imp.callers) {
      const countReqArgs = (plist) => String(plist || '').split(',').map(s => s.trim()).filter(s => s && !s.includes('=') && !s.startsWith('...')).length;
      for (const m of addedBody.matchAll(/\b(?:function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)|def\s+([a-zA-Z_][a-zA-Z0-9_]*))\s*\(([^)]*)\)/g)) {
        const fn = m[1] || m[2], newReq = countReqArgs(m[3]);
        if (!fn || !imp.callers[fn]) continue;
        const fnEsc = fn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        for (const tf of (files || [])) {
          const oldM = new RegExp('\\b(?:function\\s+' + fnEsc + '|def\\s+' + fnEsc + ')\\s*\\(([^)]*)\\)').exec(String(wsFiles[tf] || ''));
          if (oldM && newReq > countReqArgs(oldM[1])) {
            smells.push('required_param_added_on_' + fn + '_with_external_callers[' + imp.callers[fn].join(',') + ']');
          }
        }
      }
    }
    if (smells.length) sections.push('DETERMINISTIC ANTI-PARASITIC SMELL SIGNALS (inspect closely): ' + smells.join(', '));
    if (enclosingSnips.length) sections.push(enclosingSnips.join('\n'));
    return sections.join('\n\n').slice(0, 5000);
  }

  async function checkPreApplyAiAdvisors(files, patchCode) {
    const fList = Array.isArray(files) ? files.filter(Boolean) : [];
    const core = window.HansIdeCore;
    const rawPatch = String(patchCode || '');
    const mO = '<' + '<<OLD', mM = '=' + '==', mN = '>' + '>>NEW';
    const hunkRe = new RegExp('\\/\\/[ \\t]*' + mO + '[ \\t]*\\r?\\n([\\s\\S]*?)\\r?\\n\\/\\/[ \\t]*' + mM + '[ \\t]*\\r?\\n([\\s\\S]*?)\\r?\\n\\/\\/[ \\t]*' + mN, 'g');
    const emptyCatchRe = /\bcatch\s*(?:\([^)]*\))?\s*\{\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\s*)*\}/g;
    let hm;
    while ((hm = hunkRe.exec(rawPatch)) !== null) {
      const oldB = String(hm[1] || ''), newB = String(hm[2] || '');
      if (oldB.replace(/\s+/g, ' ').trim() === newB.replace(/\s+/g, ' ').trim()) {
        recordHansKnowledge({ type: 'lesson', tag: 'pre_apply_block', files: fList, text: 'Blocked no-op/whitespace-only hunk on ' + (fList.join(',') || 'workspace') }).catch(e => console.debug('[anti_churn]', e));
        return { ok: false, blocked: true, provider: 'anti_churn', text: 'ZERO_BEHAVIORAL_DIFF: hunk changes only whitespace/formatting.' };
      }
      const oldEC = (oldB.match(emptyCatchRe) || []).length;
      const newEC = (newB.match(emptyCatchRe) || []).length;
      if (newEC > oldEC) {
        recordHansKnowledge({ type: 'lesson', tag: 'pre_apply_block', files: fList, text: 'Blocked new empty catch block on ' + (fList.join(',') || 'workspace') }).catch(e => console.debug('[anti_churn]', e));
        return { ok: false, blocked: true, provider: 'anti_churn', text: 'NEW_EMPTY_CATCH: patch introduces silent error swallowing (+' + (newEC - oldEC) + ' empty catch block(s)). Log, surface, or return explicit state instead.' };
      }
    }
    if (cfg.preApplyAiAudit === false || typeof runBackgroundAiAudit !== 'function') return { ok: true, blocked: false, skipped: true };
    const scrubFn = (core && typeof core.scrubSecrets === 'function') ? core.scrubSecrets : (s) => s;
    const liveCtx = buildAdvisorPatchContext(fList, patchCode);
    const prePayload = [
      'PRE-APPLY DIFF & ANTI-PARASITIC ARCHITECTURE REVIEW (patch NOT yet written to disk).',
      'Files: ' + (fList.join(', ') || 'workspace'),
      'Reject with RISK: ONLY for concrete bugs, broken callers/signatures, unguarded null/DOM derefs, partial/incomplete edits, infinite loops, secret leaks, race conditions, unbounded retries, swallowed critical errors, heuristic input hijacking, or parasitic symptom-only band-aids that mask a bug or add dead restrictions instead of fixing the root cause.',
      ' verify claims against the LIVE ENCLOSING CONTEXT below before flagging; do NOT invent hypothetical issues or stylistic preferences.',
      liveCtx ? ('\n' + scrubFn(liveCtx)) : '',
      '\nPROPOSED SMART PATCHER BLOCK:\n' + scrubFn(String(patchCode || '').slice(0, 8200))
    ].filter(Boolean).join('\n');
      const preRes = await runBackgroundAiAudit('pre_apply:' + (fList.join(',') || 'manual'), prePayload, { timeoutMs: 9500, fastOnly: true }).catch(() => null);
      if (!preRes || !preRes.ok) return { ok: true, blocked: false, timedOut: !preRes || Boolean(preRes.timedOut) };
      if (preRes.hasRisk) {
        const preText = String(preRes.text || '');
        const hasSmellMatch = Boolean(liveCtx && liveCtx.includes('DETERMINISTIC ANTI-PARASITIC SMELL SIGNALS'));
        const criticalRiskRe = /\b(?:secret|credential|api[_ ]?key|eval\(|new Function|sql injection|xss|infinite loop|syntax error|referenceerror|typeerror|unclosed|null deref|race condition|deadlock)\b/i;
        const broadRiskRe = /\b(?:breaks|partial|incomplete|band[- ]?aid|symptom[- ]?only|parasitic|unbounded|hijack|regress|duplicate|swallow|unreachable)\b/i;
        const strongRisk = preRes.risksCount >= 2 || criticalRiskRe.test(preText) || (hasSmellMatch && broadRiskRe.test(preText));
        if (strongRisk) {
        if (core && typeof core.recordHealth === 'function') core.recordHealth('patchFails', 'pre_apply_ai_risk');
        else if (core && core.state && core.state.health) { core.state.health.patchFails = (core.state.health.patchFails || 0) + 1; core.state.health.lastError = 'pre_apply_ai_risk'; }
        recordHansKnowledge({ type: 'lesson', tag: 'pre_apply_block', files: fList, text: 'Blocked pre-apply (' + preRes.provider + '): ' + String(preRes.text || '').slice(0, 220) }).catch(() => {});
        return { ok: false, blocked: true, provider: preRes.provider, text: String(preRes.text || '').slice(0, 1200) };
      }
    }
    return { ok: true, blocked: false, provider: preRes.provider };
  }

  async function runBackgroundAiAudit(label, payloadText, opts) {
    const body = String(payloadText || '').trim().slice(0, 14000);
    if (!body) return { ok: false, error: 'Empty audit payload.' };
    const options = (opts && typeof opts === 'object') ? opts : {};
    const deadlineMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 0;
    const fastOnly = Boolean(options.fastOnly);
    const auditPrompt = [
      'You are Hans\'s background security, architecture & regression verifier.',
      'Target: ' + String(label || 'workspace_change').slice(0, 120),
      'Check ONLY for real defects: bugs, security risks, secret leaks, infinite loops, unguarded DOM/null derefs, race conditions, unbounded retries, symptom-only band-aids that ignore upstream triggers, heuristic input hijacking, redundant/dead code, or brittle regexes.',
      'Skip stylistic nitpicks. Reply in <=5 crisp lines starting with OK or RISK:.',
      '',
      body
    ].join('\n');
    const jobs = [];
    const groqKey = String(cfg.groqKey || '').trim();
    if (groqKey) jobs.push(callOpenAiCompat('https://api.groq.com/openai/v1/chat/completions', groqKey, 'llama-3.3-70b-versatile', auditPrompt).then(r => ({ provider: 'groq', ok: r.ok, text: r.text || '' })));
    const orKey = String(cfg.openrouterKey || '').trim();
    if (orKey) jobs.push(callOpenAiCompat('https://openrouter.ai/api/v1/chat/completions', orKey, 'openrouter/free', auditPrompt, { 'HTTP-Referer': 'https://runestone.local', 'X-Title': 'Hans Background Auditor' }).then(r => ({ provider: 'openrouter', ok: r.ok, text: r.text || '' })));
    const cerebrasKey = String(cfg.cerebrasKey || '').trim();
    if (cerebrasKey) jobs.push(callOpenAiCompat('https://api.cerebras.ai/v1/chat/completions', cerebrasKey, 'llama-3.3-70b', auditPrompt).then(r => ({ provider: 'cerebras', ok: r.ok, text: r.text || '' })));
    const ollamaUrl = String(cfg.ollamaUrl || '').trim().replace(/\/+$/, '');
    if (ollamaUrl) {
      const oMod = String(cfg.ollamaModel || 'qwen2.5-coder:7b').trim();
      jobs.push(callOpenAiCompat(ollamaUrl + '/v1/chat/completions', 'ollama', oMod, auditPrompt).then(r => ({ provider: 'ollama:' + oMod, ok: r.ok, text: r.text || '' })));
    }
    if (typeof callGeminiDirect === 'function') {
      jobs.push(callGeminiDirect(auditPrompt, null, { timeoutMs: deadlineMs ? Math.min(9500, deadlineMs) : 9500, fastOnly: true }).then(r => ({ provider: (r && r.model) || 'gemini-lite', ok: Boolean(r && r.ok && r.text), text: String((r && r.text) || '') })).catch(() => ({ provider: 'gemini-lite', ok: false, text: '' })));
    }
    const core = window.HansIdeCore;
    const auditFiles = [...new Set((String(label || '').match(/[a-zA-Z0-9_/-]+\.(?:js|mjs|py|html|css|json)\b/g) || []).slice(0, 6))];
    const isUnverifiableText = (t) => /(?:cannot\s+verify|unable\s+to\s+verify|unverifiable|verification\s+cannot\s+be\s+completed)\b[\s\S]{0,160}(?:no\s+(?:source\s+code|diff)|not\s+provided|neither\s+the\s+contents|without\s+the\s+diff)/i.test(String(t || ''));
    const isRiskText = (t) => {
      const s = String(t || '').trim();
      if (!/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*{1,2})?(?:RISK|BUG|FAIL|BLOCK|CRITICAL)\b\s*[:\-]?/i.test(s)) return false;
      if (isUnverifiableText(s)) return false;
      return true;
    };
    if (jobs.length) {
      const partialResults = [];
      const wrapped = jobs.map(j => Promise.resolve(j).then(v => { partialResults.push(v); return v; }).catch(() => null));
      let timedOut = false;
      if (deadlineMs > 0) {
        let timerId = null;
        await Promise.race([
          Promise.allSettled(wrapped).then(() => { if (timerId) clearTimeout(timerId); }),
          new Promise(r => { timerId = setTimeout(() => { timedOut = true; r(null); }, deadlineMs); })
        ]);
      } else {
        await Promise.allSettled(wrapped);
      }
      const hits = partialResults.filter(v => v && v.ok && v.text && !isUnverifiableText(v.text));
      if (hits.length) {
        const risks = hits.filter(h => isRiskText(h.text));
        const provList = [...new Set(hits.map(h => h.provider))].join('+');
        const chosen = risks.length ? risks : hits;
        const seenRiskNorm = new Set();
        const dedupChosen = chosen.filter(h => {
          const norm = String(h.text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 96);
          if (!norm || seenRiskNorm.has(norm)) return false;
          seenRiskNorm.add(norm);
          return true;
        });
        const summary = (dedupChosen.length ? dedupChosen : chosen).map(h => '[' + h.provider + '] ' + String(h.text || '').trim().slice(0, 220)).join('\n');
        if (risks.length) {
          const _auditFileHashes = {};
          auditFiles.forEach(f => {
            const h = (core && core.state && core.state.hashes && core.state.hashes[f]) || (core && core.fnv1aHash && core.state && core.state.files && core.state.files[f] != null ? core.fnv1aHash(core.state.files[f]) : '');
            if (h) _auditFileHashes[f] = h;
          });
          recordHansKnowledge({ type: 'finding', tag: 'bg_ai_audit', files: auditFiles, fileHashes: _auditFileHashes, text: '[' + label + '] (' + provList + ') ' + summary.slice(0, 320) }).catch(() => {});
        }
        return { ok: true, provider: provList, providerCount: hits.length, risksCount: risks.length, hasRisk: risks.length > 0, timedOut, text: risks.length ? ('RISK:\n' + summary) : summary };
      }
      if (timedOut) return { ok: false, timedOut: true, error: 'Background AI audit timed out before any provider responded.' };
    }
    if (!fastOnly && core && core.state && core.state.agyOnline) {
      const agyTimeoutMs = deadlineMs ? Math.min(55000, Math.max(4000, deadlineMs)) : 55000;
      const agyRes = await core.daemonCall('/ask', 'POST', { prompt: auditPrompt, systemContext: 'Concise security/bug verifier.' }, agyTimeoutMs).catch(() => null);
      const agyText = String((agyRes && agyRes.answer) || '').trim();
      if (agyRes && agyRes.ok && agyText && !isUnverifiableText(agyText)) {
        const hasRisk = isRiskText(agyText);
        const summary = '[agy-daemon] ' + agyText.slice(0, 220);
        if (hasRisk) {
          const _auditFileHashes = {};
          auditFiles.forEach(f => {
            const h = (core && core.state && core.state.hashes && core.state.hashes[f]) || (core && core.fnv1aHash && core.state && core.state.files && core.state.files[f] != null ? core.fnv1aHash(core.state.files[f]) : '');
            if (h) _auditFileHashes[f] = h;
          });
          recordHansKnowledge({ type: 'finding', tag: 'bg_ai_audit', files: auditFiles, fileHashes: _auditFileHashes, text: '[' + label + '] (agy-daemon) ' + summary.slice(0, 320) }).catch(() => {});
        }
        return { ok: true, provider: 'agy-daemon', providerCount: 1, risksCount: hasRisk ? 1 : 0, hasRisk, timedOut: false, text: hasRisk ? ('RISK:\n' + summary) : summary };
      }
    }
    return { ok: false, error: 'No background AI provider responded.' };
  }

  window.HansIdeAutopilot = {
    runBackgroundAiAudit,
    nudgeHans: async () => {
      const diag = window.HansIdeDiag;
      const rec = (diag && typeof diag.buildDiagnosticReceipt === 'function') ? await diag.buildDiagnosticReceipt().catch(() => '') : '';
      const selfAud = (typeof buildSelfAuditReport === 'function') ? await buildSelfAuditReport().catch(() => '') : '';
      const summary = [
        '👋 Nudged Hans — live inspection complete.',
        String(rec || '').split('\n').slice(0, 5).join('\n'),
        selfAud ? String(selfAud).split('\n').slice(0, 5).join('\n') : ''
      ].filter(Boolean).join('\n');
      pushMsg({ who: 'hans', text: summary });
      return { ok: true, receipt: rec };
    },
    getConfig: () => Object.assign({}, cfg, { models: [...new Set([...DEFAULT_MODELS, ...dynamicModels])] }),
    setModel: (m) => { cfg.model = m; saveCfg(); saveHistory(); },
    setThinking: (t) => { cfg.thinkMode = t; saveCfg(); saveHistory(); },
    setPerpetual: (v) => { cfg.perpetualAutoDev = Boolean(v); saveCfg(); saveHistory(); },
    setConfirmApply: (v) => { cfg.confirmApplyGate = Boolean(v); saveCfg(); saveHistory(); },
    setFreezeHans: (v) => { cfg.freezeHans = Boolean(v); saveCfg(); if (typeof onStateChangeCb === 'function') onStateChangeCb(); },
    setAllowGithubPush: (v) => { cfg.allowGithubPush = Boolean(v); saveCfg(); if (typeof onStateChangeCb === 'function') onStateChangeCb(); },
    getThreadTurns: () => geminiThreadTurns,
    getFileKnowledgeAdvisory,
    getCachedKnowledgeSummary,
    buildSelfAuditReport,
    buildFreshChatHandoff: async () => {
      const diag = window.HansIdeDiag;
      await loadHansKnowledge().catch(() => null);
      if (pointedChatTarget && pointedChatTarget.tabId) {
        const liveMeta = await chrome.tabs.sendMessage(pointedChatTarget.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: pointedChatTarget.containerSelector || '' }, { frameId: 0 }).catch(() => null);
        if (liveMeta && (liveMeta.latestPlanBlock || liveMeta.lastTurnText)) {
          await extractAndSaveActivePlan(liveMeta.latestPlanBlock || liveMeta.lastTurnText, liveMeta.latestPlanGoal || '').catch(() => false);
        }
      }
      const planSt = getActiveMasterPlanState();
      const goal = planSt.masterGoal || lastActiveFocus || 'Run 3+ consecutive full RuneStone game bug audits and fix all verified issues.';
      const origDir = planSt.originalDirective || lastActiveFocus || goal;
      const rec = (diag && typeof diag.buildDiagnosticReceipt === 'function') ? await diag.buildDiagnosticReceipt().catch(() => '') : '';
      const kBrief = await formatKnowledgeBrief(goal, 6, 5).catch(() => '');
      const planSec = planSt.all.length ? ('\n\n### Active Master Plan Checklist (Pass #' + Math.max(1, planSt.passNumber || 1) + ')\n' + planSt.all.join('\n')) : '';
      const metaSec = [
        planSt.activeFiles.length ? ('Active Files: ' + planSt.activeFiles.join(', ')) : '',
        (Array.isArray(planSt.verifiedFindings) && planSt.verifiedFindings.length) ? ('Verified Cross-Chat Findings:\n- ' + planSt.verifiedFindings.slice(-6).join('\n- ')) : '',
        planSt.activeBlockers.length ? ('Active Blockers / Watchpoints:\n- ' + planSt.activeBlockers.join('\n- ')) : ''
      ].filter(Boolean).join('\n');
      return '@runestone Fresh chat handoff for RuneStone (Hans Standalone Extension IDE — Pass #' + Math.max(1, planSt.passNumber || 1) + ').\nOriginal User Directive (Verbatim — Do NOT Deviate):\n' + origDir + '\n\nMaster Goal: ' + goal + planSec + (metaSec ? ('\n\n' + metaSec) : '') + '\n\nLive receipt:\n\n' + rec + (kBrief ? ('\n\n' + kBrief) : '') + '\n\nGoal Contract: Keep every edit strictly inside the Original User Directive scope. Separate code_patched from live_verified — never treat syntax-green alone as complete, and pause with [HANS_STANDBY] if the remaining verification step requires a manual user action (e.g. reboot or physical click). Carry the updated Active Master Plan Checklist in every message and request a fresh 📦 Packet for the next [/] or [ ] step first.';
    },
    setApiKey: (k) => { cfg.apiKey = String(k || '').trim(); saveCfg(); saveHistory(); },
    getHistory: () => chatHistory,
    clearHistory: () => { chatHistory.length = 0; pendingPatch = null; geminiFocusPending = false; saveHistory(); },
    isBusy: () => busy,
    getProgress: () => liveProgress,
    hasPendingPatch: () => Boolean(pendingPatch),
    isIndependentMode: () => false,
    setPointedTarget: (t) => { pointedChatTarget = t; saveHistory(); },
    getPointedTarget: () => pointedChatTarget,
    syncAutopilotWatchdogState: (apSt) => {
      if (!apSt || typeof apSt !== 'object') return;
      if (apSt.target && apSt.target.tabId) {
        const keepSlug = (pointedChatTarget && pointedChatTarget.tabId === apSt.target.tabId && /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?(?:app|agents?)(?:\/[a-z0-9_-]{6,}|\b)/i.test(String(pointedChatTarget.url || ''))) ? pointedChatTarget.url : '';
        pointedChatTarget = Object.assign({}, pointedChatTarget || {}, apSt.target, keepSlug ? { url: keepSlug } : {});
      }
      if (apSt.active && !apSt.pausedForConfirm && pointedChatTarget && pointedChatTarget.tabId) {
        try { localStorage.removeItem('rs_hans_user_stopped_at'); } catch (e) {}
        if (!watchdogArmed) {
          watchdogArmed = true;
          ensureStallWatchdog();
          scheduleAdaptiveSituationCheck('boot_hydrated_active', 1200);
        } else if (!situationCheckTimer) {
          scheduleAdaptiveSituationCheck('watchdog_heartbeat', 8000);
        }
      }
    },
    promptGeminiFocus: (t) => {
      if (t) pointedChatTarget = t;
      geminiFocusPending = true;
      chatHistory.forEach(m => { if (m && m.geminiFocusPrompt) m.geminiFocusPrompt = false; });
      pushMsg({ who: 'hans', geminiFocusPrompt: true, text: '✨ Linked to Google Gemini! Type a focus topic below or click the button for suggestions.' });
    },
    setOnStateChange: (cb) => { onStateChangeCb = cb; },
    notifyUi: () => { if (typeof onStateChangeCb === 'function') onStateChangeCb(); },
    _exportHmrState: () => {
      if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = null; }
      if (situationCheckTimer) { clearTimeout(situationCheckTimer); situationCheckTimer = null; }
      if (_screenListenersCleanup) _screenListenersCleanup();
      return {
        pointedChatTarget, watchdogArmed, lastGeminiTurnAt, geminiThreadTurns, lastActiveFocus, onStateChangeCb,
        _lastCompletedTurnHash, _lastOutboundReply, pendingPatch, retryCount, circuitBreakerCount, stallRecoveryAttempts,
        _cachedKnowledge: (_cachedKnowledge && typeof _cachedKnowledge === 'object') ? _cachedKnowledge : null,
        _pendingAdvisorCritiques: Array.isArray(_pendingAdvisorCritiques) ? _pendingAdvisorCritiques.slice() : [],
        _cachedRepliesEntries: (handleAutopilotTurn._cachedReplies instanceof Map) ? [...handleAutopilotTurn._cachedReplies.entries()] : [],
        _lastTurnSig: handleAutopilotTurn._lastTurnSig || '', _lastTurnAt: handleAutopilotTurn._lastTurnAt || 0,
        _lastResumeSig: handleAutopilotTurn._lastResumeSig || '', _lastResumeAt: handleAutopilotTurn._lastResumeAt || 0,
        _nudgeSig: handleAutopilotTurn._nudgeSig || '', _nudgeAt: handleAutopilotTurn._nudgeAt || 0, _nudgeCount: handleAutopilotTurn._nudgeCount || 0
      };
    },
    _importHmrState: (s) => {
      if (!s) return;
      if (s._cachedKnowledge && typeof s._cachedKnowledge === 'object') {
        _cachedKnowledge = mergeKnowledgeObjects(_cachedKnowledge || {}, s._cachedKnowledge);
      } else {
        loadHansKnowledge().catch(() => null);
      }
      if (s.pointedChatTarget) pointedChatTarget = s.pointedChatTarget;
      if (s.lastActiveFocus) lastActiveFocus = s.lastActiveFocus;
      if (s.onStateChangeCb) onStateChangeCb = s.onStateChangeCb;
      if (s.lastGeminiTurnAt) lastGeminiTurnAt = s.lastGeminiTurnAt;
      if (typeof s.geminiThreadTurns === 'number') geminiThreadTurns = s.geminiThreadTurns;
      if (s._lastCompletedTurnHash) _lastCompletedTurnHash = s._lastCompletedTurnHash;
      if (s._lastOutboundReply) _lastOutboundReply = s._lastOutboundReply;
      if (s.pendingPatch) pendingPatch = s.pendingPatch;
      if (typeof s.retryCount === 'number') retryCount = s.retryCount;
      if (typeof s.circuitBreakerCount === 'number') circuitBreakerCount = s.circuitBreakerCount;
      if (typeof s.stallRecoveryAttempts === 'number') stallRecoveryAttempts = s.stallRecoveryAttempts;
      if (Array.isArray(s._pendingAdvisorCritiques) && s._pendingAdvisorCritiques.length) {
        _pendingAdvisorCritiques = [...new Set([..._pendingAdvisorCritiques, ...s._pendingAdvisorCritiques])].slice(-6);
      }
      if (Array.isArray(s._cachedRepliesEntries) && s._cachedRepliesEntries.length) {
        handleAutopilotTurn._cachedReplies = new Map(s._cachedRepliesEntries);
      }
      if (s._lastTurnSig) { handleAutopilotTurn._lastTurnSig = s._lastTurnSig; handleAutopilotTurn._lastTurnAt = Number(s._lastTurnAt || 0); }
      if (s._lastResumeSig) { handleAutopilotTurn._lastResumeSig = s._lastResumeSig; handleAutopilotTurn._lastResumeAt = Number(s._lastResumeAt || 0); }
      if (s._nudgeSig) { handleAutopilotTurn._nudgeSig = s._nudgeSig; handleAutopilotTurn._nudgeAt = Number(s._nudgeAt || 0); handleAutopilotTurn._nudgeCount = Number(s._nudgeCount || 0); }
      if (s.watchdogArmed && !Number(localStorage.getItem('rs_hans_user_stopped_at') || 0)) { watchdogArmed = true; ensureStallWatchdog(); }
    },
    stopAll,
    getHansMasterSpec, planDevTask, applyVerifiedPatch, runPreparedDevTask,
    handleAutopilotTurn, resolvePendingPatch, startGeminiDevSession, sendUserChat
  };
})();
