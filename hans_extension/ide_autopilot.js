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

  let cfg = { apiKey: getDefaultHansApiKey(), model: 'gemini-4-hydrogen', thinkMode: 'auto', perpetualAutoDev: false, confirmApplyGate: false, allowGithubPush: false, groqKey: '', openrouterKey: '' };
  let dynamicModels = [];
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
  let _lastAutoTabReloadAt = 0;
  const _situationLogAt = new Map();
  let watchdogStopGen = 0;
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
        if (saved.openrouterKey) cfg.openrouterKey = String(saved.openrouterKey).trim();
      }
      const altKey = (localStorage.getItem('rs_hans_api_key_v1') || localStorage.getItem('GEMINI_API_KEY') || '').trim();
      if (!cfg.apiKey && altKey) cfg.apiKey = altKey;
      if (!cfg.apiKey) cfg.apiKey = getDefaultHansApiKey();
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
          if (sc.openrouterKey) cfg.openrouterKey = String(sc.openrouterKey).trim();
          try {
            localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
            localStorage.setItem('rs_hans_api_key_v1', cfg.apiKey);
          } catch (e) {}
          if (typeof onStateChangeCb === 'function') onStateChangeCb();
        } else {
          chrome.storage.local.set({ [CFG_KEY]: cfg }).catch(() => {});
        }
      }).catch(() => {});
    } catch (e) {}
  }

  function saveCfg() {
    try {
      if (!cfg.apiKey) cfg.apiKey = getDefaultHansApiKey();
      localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
      localStorage.setItem('rs_hans_api_key_v1', cfg.apiKey);
      chrome.storage.local.set({ [CFG_KEY]: cfg }).catch(() => {});
      if (window.HansIdeCore && window.HansIdeCore.state.agyOnline) {
        window.HansIdeCore.daemonCall('/write', 'POST', {
          files: { '.hans_local_config.json': JSON.stringify({ apiKey: cfg.apiKey, model: cfg.model, thinkingMode: cfg.thinkMode, updatedIso: new Date().toISOString() }, null, 2) }
        }, 2500).catch(() => {});
      }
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
    const lines = String(patchCode || '').split('\n').length;
    if (files.length > 2) reasons.push('Multi-file (' + files.length + ' files)');
    if (lines > 180) reasons.push('Large patch (' + lines + 'L)');
    if (audit.some(a => a.startsWith('RAW_FILE:'))) reasons.push('New/raw file write');
    if (audit.some(a => a.startsWith('ADDED:') || a.startsWith('REMOVED:'))) reasons.push('Adds/removes symbols');
    if (files.some(f => ['index.html', 'data_catalogs.js', 'wiki_codex.js', 'ui_renderer.js'].includes(f))) {
      reasons.push('Core UI/catalog/wiki file');
    }
    return { tier: reasons.length > 0 ? 2 : 1, reasons };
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

  async function callGeminiDirect(promptText, snap) {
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
    const rawOrder = [...new Set([cfg.model || 'gemini-4-hydrogen', ...FREE_FALLBACK_ORDER, ...dynamicModels])];
    const modelOrder = rawOrder.filter(m => (modelCooldownUntil.get(m) || 0) <= now);
    const activeOrder = modelOrder.length
      ? modelOrder
      : rawOrder.slice().sort((a, b) => (modelCooldownUntil.get(a) || 0) - (modelCooldownUntil.get(b) || 0));
    let lastErr = '';
    if (apiKey) {
      for (const mId of activeOrder) {
        const useTextOnly = /^gemma-/i.test(mId);
        const reqTimeoutMs = /(?:pro|neon|carbon)/i.test(mId) ? 45000 : 24000;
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
    if (core && core.state && core.state.agyOnline) {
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
    const _nowMs = Date.now();
    if (!(handleAutopilotTurn._cachedReplies instanceof Map)) handleAutopilotTurn._cachedReplies = new Map();
    for (const [ck, cv] of handleAutopilotTurn._cachedReplies.entries()) {
      if (!cv || (_nowMs - Number(cv.createdAt || 0)) > 600000) handleAutopilotTurn._cachedReplies.delete(ck);
    }
    const target0 = (pl && pl.target) || pointedChatTarget || null;
    const pendCached = _rawTurnTxt.length > 0 ? handleAutopilotTurn._cachedReplies.get(_turnSig) : null;
    if (pendCached && target0 && target0.tabId) {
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
    const tabLabel = (target && target.title) || 'Gemini';
    const liveChatMeta = (target && target.tabId)
      ? await chrome.tabs.sendMessage(target.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: target.containerSelector || '' }, { frameId: 0 }).catch(() => null)
      : null;
    if (liveChatMeta && (liveChatMeta.unansweredUserTail || liveChatMeta.streaming || liveChatMeta.awaitingModelReply)) {
      if (handleAutopilotTurn._lastTurnSig === _turnSig) handleAutopilotTurn._lastTurnSig = '';
      try {
        const curSeen = JSON.parse(sessionStorage.getItem('rs_hans_seen_turns_v1') || '{}') || {};
        delete curSeen[_turnSig];
        sessionStorage.setItem('rs_hans_seen_turns_v1', JSON.stringify(curSeen));
      } catch (e) {}
      return { ok: false, error: 'awaiting_gemini_reply' };
    }
    if (liveChatMeta && liveChatMeta.hash) _lastCompletedTurnHash = liveChatMeta.hash;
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
          message: resObj.message,
          hadImages: Boolean(Array.isArray(resObj.images) && resObj.images.length)
        };
        scheduleAdaptiveSituationCheck('post_reply_24s', 24000);
      }
      return resObj;
    };
    lastGeminiTurnAt = Date.now();
    geminiThreadTurns = Math.max(geminiThreadTurns + 1, Number((liveChatMeta && liveChatMeta.modelCount) || 0));
    if (stallRecoveryAttempts > 0) {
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
      }
    }
    await core.ensureFilesLoaded(false);
    if (isStopped()) return { ok: true, action: 'none' };
    const rawPlText = String((pl && pl.lastTurnText) || '').trim();
    const liveTurnText = (liveChatMeta && !liveChatMeta.streaming) ? String(liveChatMeta.lastTurnText || '').trim() : '';
    const lastText = liveTurnText.length >= rawPlText.length ? liveTurnText : rawPlText;
    let planCaptured = lastText ? await extractAndSaveActivePlan(lastText).catch(() => false) : false;
    if (!planCaptured && liveChatMeta && liveChatMeta.latestPlanBlock) {
      await extractAndSaveActivePlan(liveChatMeta.latestPlanBlock, liveChatMeta.latestPlanGoal || '').catch(() => false);
    }
    const lenInfo = evaluateConversationLength(liveChatMeta, lastText);
    const planState = getActiveMasterPlanState();
    const plBlocks = Array.isArray(pl && pl.codeBlocks) ? pl.codeBlocks : [];
    const liveBlocks = (liveChatMeta && !liveChatMeta.streaming && Array.isArray(liveChatMeta.codeBlocks)) ? liveChatMeta.codeBlocks : [];
    const blocks = (liveBlocks.length >= plBlocks.length ? liveBlocks : plBlocks).slice();
    if (blocks.length === 0 && lastText) {
      const fenceRe = new RegExp('\x60\x60\x60([a-z0-9_+-]*)[ \\t]*\\r?\\n([\\s\\S]*?)\x60\x60\x60', 'gi');
      for (const fm of lastText.matchAll(fenceRe)) {
        const fc = String(fm[2] || '').trim();
        if (fc) blocks.push({ lang: String(fm[1] || '').trim().toLowerCase(), code: fc });
      }
      if (blocks.length === 0 && /📦\s*Packet\b/i.test(lastText)) {
        const afterPkt = lastText.split(/📦\s*Packet[ \t:]*\r?\n?/i).pop() || '';
        const cleanedPkt = afterPkt.replace(/^(?:plain\s*text|text|copy(?:\s*code)?)[ \t]*\r?\n/i, '').trim();
        if (cleanedPkt) blocks.push({ lang: 'text', code: cleanedPkt });
      }
    }

    const isPatchBlock = (b) => {
      const c = String((b && b.code) || '');
      if (/\/\/[ \t]*@(?:file|patch-block|raw-file|remove):/i.test(c)) return true;
      const lg = String((b && b.lang) || '').toLowerCase();
      return (lg === 'js' || lg === 'javascript') && /^[ \t]*(?:export[ \t]+)?(?:(?:async[ \t]+)?function|class)[ \t]+[a-zA-Z0-9_$]+/m.test(c);
    };

    const patchBlocks = blocks.filter(isPatchBlock);
    if (patchBlocks.length > 0) {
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
        recHealth('patchFails', err);
        if (dry && dry.alreadyApplied) {
          pushMsg({ who: 'hans', text: 'ℹ️ ' + err });
          return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans Patcher Guard: ' + err });
        }
        retryCount++;
        circuitBreakerCount++;
        if (circuitBreakerCount >= 3) {
          retryCount = 0;
          circuitBreakerCount = 0;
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
      if (tierInfo.tier === 1 || cfg.perpetualAutoDev !== false || !cfg.confirmApplyGate) {
        const hasExt = dry.changedPaths.some(f => /^hans_extension\//i.test(f));
        const hardExt = core.needsHardExtReload ? core.needsHardExtReload(dry.changedPaths) : hasExt;
        const gameTouched = dry.changedPaths.some(f => !/^(?:hans_extension\/|hans_agy_daemon\.py$|runestone_ide\.html$|discord_bot\/|cloudflare_worker\/)/i.test(f));
        const visualTouched = dry.changedPaths.some(f => /^world_25d\/|^(?:ui_renderer\.js|index\.html)$/i.test(f));
        const lbl = tierInfo.tier === 1 ? 'Autopilot Tier-1 Fix' : 'Perpetual Auto-Dev Patch';
        const allowRm = new Set();
        let allowAnyRm = false;
        for (const rm of String(patchCode || '').matchAll(/^[ \t]*\/\/[ \t]*@allow-remove(?::[ \t]*([^\n]*))?[ \t]*$/gim)) {
          const toks = (rm[1] || '').split(/[,\s;]+/).map(x => x.trim()).filter(Boolean);
          if (toks.length) toks.forEach(x => allowRm.add(x.split('@')[0])); else allowAnyRm = true;
        }
        if (isStopped()) return { ok: true, action: 'none' };
        const preFns = typeof diag.buildWorkspaceIndex === 'function' ? new Set(diag.buildWorkspaceIndex().symbols.filter(s => s.kind === 'function').map(s => s.name + '@' + s.file)) : null;
        let applyRes = await core.applySmartPatch(patchCode, { historyLabel: lbl, deferExtReload: hasExt });
        if ((!applyRes || !applyRes.ok) && !cfg.confirmApplyGate && /ipc_readonly_handle|daemon offline|mount|folder write failed|timeout|all_transports_failed/i.test(String((applyRes && applyRes.error) || ''))) {
          pushMsg({ who: 'hans', text: '⏳ Self-healing AGY/folder transport and retrying disk write...' });
          for (let wTry = 0; wTry < 3; wTry++) {
            if (wTry === 0 && typeof window._hansRestartAgy === 'function') {
              await window._hansRestartAgy({ reason: 'autopilot_write_heal' }).catch(() => null);
            }
            await new Promise(r => setTimeout(r, 1200));
            if (typeof core.tryAutoRestoreSavedFolder === 'function') await core.tryAutoRestoreSavedFolder().catch(() => {});
            await core.daemonCall('/ping', 'GET', null, 3500);
            if (core.state && (core.state.agyOnline || core.state.dirHandle)) {
              applyRes = await core.applySmartPatch(patchCode, { historyLabel: lbl, deferExtReload: hasExt });
              if (applyRes && applyRes.ok) break;
            }
          }
        }
        if (applyRes && applyRes.ok) {
          const wantPostSnap = visualTouched && /\bREQUEST_SCREENSHOT\s*:\s*true\b|\[REQUEST_VISUAL\]/i.test(lastText);
          const wantPostQa = Boolean(wantPostSnap || /\bREQUEST_PLAYTEST\s*:\s*true\b|\[REQUEST_QA\]/i.test(lastText));
          const vCheck = await runUnifiedPostApplyVerification(dry.changedPaths, { preFns, allowRm, allowAnyRm, wantPostSnap, runQa: wantPostQa, autoRollback: true });
          if (!vCheck.ok) {
            circuitBreakerCount++;
            pushMsg({ who: 'hans', text: '↩️ Auto-rolled back (' + vCheck.stage + ': ' + vCheck.reason + ').' });
            if (circuitBreakerCount >= 3) { circuitBreakerCount = 0; pushMsg({ who: 'hans', text: '🛑 Circuit breaker tripped after 3 consecutive rollbacks — paused autopilot.' }); return { ok: true, action: 'await_patch_confirm' }; }
            return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans Self-Guard auto-rolled back that patch (' + vCheck.stage + '):\n' + (vCheck.report || vCheck.reason) + '\n\nFix the root cause and resend.' });
          }
          retryCount = 0;
          let rec = vCheck.receipt, ptExtra = vCheck.ptExtra || '', ptImgs = Array.isArray(vCheck.ptImgs) ? vCheck.ptImgs.slice() : [];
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
          const msgBack = rec + ptExtra + '\n\nApplied & live-verified (' + applyRes.changedFiles.join(', ') + '). Continue to the next step!';
          pushMsg({ who: 'hans', text: '⚡ Auto-applied & verified (' + applyRes.changedFiles.join(', ') + ')' + (vCheck.playtest ? ' + QA' : '') + ' — Undo available.' });
          if (!hasExt && !hardExt && target && target.tabId && lenInfo.tooLong && !lenInfo.repeatedSignal && (planState.pending.length > 0 || cfg.perpetualAutoDev)) {
            const rotNote = /^media_pressure_/.test(lenInfo.reason)
              ? ('🖼️ This chat has accumulated ' + lenInfo.mediaCount + ' screenshots across ' + lenInfo.turns + ' turns, which can overload Chrome\'s GPU renderer and black out the tab — rotating proactively to a fresh Task-mode chat with our saved Master Plan.')
              : ('🔄 Conversation too long (' + lenInfo.turns + 't, ~' + Math.round(lenInfo.estTokens / 1000) + 'k tok: ' + lenInfo.reason + ') — rolling over to fresh Task-mode chat with saved Master Plan.');
            pushMsg({ who: 'hans', text: rotNote });
            const rotRes = await rotateGeminiToFreshTaskChat(target, {
              reason: lenInfo.reason,
              activeFiles: applyRes.changedFiles,
              completedNote: 'Verified & applied: ' + applyRes.changedFiles.join(', ')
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
              if (handleAutopilotTurn._lastResumeSig !== rSig || (Date.now() - (handleAutopilotTurn._lastResumeAt || 0)) > 60000) {
                handleAutopilotTurn._lastResumeSig = rSig;
                handleAutopilotTurn._lastResumeAt = Date.now();
                _lastOutboundReply = { at: Date.now(), preHash: _lastCompletedTurnHash, message: msgBack, hadImages: Boolean(ptImgs && ptImgs.length) };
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
        if (applyRes && applyRes.blockedByFreeze) {
          pushMsg({ who: 'hans', text: '🔒 Blocked patch to frozen Hans files (' + dry.changedPaths.join(', ') + ').' });
          return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans: ' + applyRes.error + ' Stay on RuneStone game code while Hans is frozen.' });
        }
        const errMsg = (applyRes && applyRes.error) || 'Apply failed.';
        recHealth('writeErrors', errMsg);
        const writeTransportDown = /ipc_readonly_handle|daemon offline|mount|folder write failed|all_transports_failed/i.test(errMsg) || (typeof core.canReconnect === 'function' && core.canReconnect() && !(core.state && core.state.agyOnline));
        const needsWriteGesture = Boolean(writeTransportDown);
        if (needsWriteGesture) {
          const patchId = 'apatch_' + Date.now();
          pendingPatch = { id: patchId, patchCode, files: dry.changedPaths, diffAudit: dry.diffAudit, target };
          pushMsg({
            who: 'hans', pendingPatchId: patchId, pendingPatchStatus: 'pending',
            text: '🔐 Disk write paused (' + errMsg + '). Click Confirm & Apply once to restore folder write permission and apply (' + dry.changedPaths.join(', ') + ').'
          });
          return { ok: true, action: 'await_patch_confirm', patchId };
        }
        pushMsg({ who: 'hans', text: '⚠️ Auto-apply failed: ' + errMsg });
        return cacheTurnReply({ ok: true, action: 'reply', message: 'Hans: Applying that patch failed:\n' + errMsg + '\n\nPlease fix and resend.' });
      }

      if (isStopped()) return { ok: true, action: 'none' };
      const patchId = 'apatch_' + Date.now();
      const prose = lastText.split('\n').map(s => s.trim()).filter(s => s && !/^```|^\/\/\s*@/.test(s)).slice(0, 2).join(' ').slice(0, 180);
      pendingPatch = { id: patchId, patchCode, files: dry.changedPaths, diffAudit: dry.diffAudit, target };
      pushMsg({
        who: 'hans', pendingPatchId: patchId, pendingPatchStatus: 'pending',
        text: '🛡️ Tier-2 Approval Needed from ' + tabLabel + ' (' + patchCode.split('\n').length + 'L):\n• Gate: ' + tierInfo.reasons.join(' | ') + '\n• Files: ' + dry.changedPaths.join(', ') + '\n• Changes: ' + dry.diffAudit.slice(0, 5).join(' ; ') + (prose ? ('\n• Note: ' + prose) : '')
      });
      return { ok: true, action: 'await_patch_confirm', patchId };
    }

    retryCount = 0;
    const pktRe = /^(?:budget:|browser:|selftest\b|perf\b|knowledge\b|memory\b|audit\b|cleanup\b|balance\b|domain_audit\b|save_audit\b|econ_sim\b|test_suite\b|diff\b|deps:|playtest\b|snap\b|telemetry\b|trackers\b|files:?|outline:|callers:|catalog:|grep(?:\([^)]+\))?:|console(?::errors?)?|[a-z0-9_./-]+\.(?:js|mjs|html|py|json|css|md)(?::L?\d+)?|[a-zA-Z_$][a-zA-Z0-9_$]*@[a-z0-9_./-]+)/im;
    const pktBlock = blocks.find(b => !isPatchBlock(b) && pktRe.test(String((b && b.code) || '')));
    if (pktBlock) {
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
        const aud = await diag.buildAuditPacket(sharedRec);
        ptSec = (ptSec ? (ptSec + '\n\n') : '') + aud;
      }
      if (wantClean) {
        const cln = await diag.buildCleanupPacket(sharedRec);
        ptSec = (ptSec ? (ptSec + '\n\n') : '') + cln;
      }
      if (/(?:^|[|;\n])\s*balance\b/i.test(pktBlock.code) && typeof diag.buildGameBalanceAudit === 'function') {
        const bal = await diag.buildGameBalanceAudit();
        ptSec = (ptSec ? (ptSec + '\n\n') : '') + bal;
      }
      if (/(?:^|[|;\n])\s*perf\b/i.test(pktBlock.code) && typeof diag.formatPerfBaselines === 'function') {
        const pf = await diag.formatPerfBaselines();
        ptSec = (ptSec ? (ptSec + '\n\n') : '') + pf;
      }
      if (/(?:^|[|;\n])\s*test_suite\b/i.test(pktBlock.code) && typeof diag.buildFullTestSuite === 'function') {
        const ts = await diag.buildFullTestSuite();
        ptSec = (ptSec ? (ptSec + '\n\n') : '') + ts;
      }
      if (/(?:^|[|;\n])\s*browser\s*:/i.test(pktBlock.code) && typeof diag.runBrowserTabAction === 'function') {
        const bLines = String(pktBlock.code || '').split(/\r?\n/).map(s => s.trim()).filter(s => /^browser\s*:/i.test(s));
        for (const bl of bLines) {
          const br = await diag.runBrowserTabAction(bl.replace(/^browser\s*:/i, '').trim());
          ptSec = (ptSec ? (ptSec + '\n\n') : '') + ((br && br.formatted) || '[HANS BROWSER ACTION] No output.');
        }
      }
      if (isStopped()) return { ok: true, action: 'none' };
      const built = diag.buildTargetedContextPacket(pktBlock.code, { playtestSection: ptSec });
      pushMsg({ who: 'hans', text: '📦 Auto-sent requested Packet (' + built.included.length + ' items' + (ptImgs.length ? (', ' + ptImgs.length + ' snap(s)') : '') + ', ' + built.packet.length.toLocaleString() + ' chars) to ' + tabLabel + '.' });
      return cacheTurnReply({ ok: true, action: 'reply', message: built.packet, images: ptImgs });
    }
    if (/\[HANS_STANDBY\]/i.test(lastText)) {
      pushMsg({ who: 'hans', text: '⏸️ Paused loop ([HANS_STANDBY] received — waiting on Tyler).' });
      return { ok: true, action: 'await_patch_confirm' };
    }
    if (isStopped() || (pl && pl.lastUserWasHans === false)) return { ok: true, action: 'none' };
    if (cfg.perpetualAutoDev === false && !(core.state && core.state.agyOnline) && typeof core.canReconnect === 'function' && core.canReconnect() && /\b(?:AGY|daemon|reconnect|disk write)\b/i.test(lastText)) {
      pushMsg({ who: 'hans', text: '⏸️ Paused autopilot — AGY is offline and folder write permission needs a click. Click 📂 Reconnect or start python3 hans_agy_daemon.py.' });
      return { ok: true, action: 'await_patch_confirm' };
    }
    if (target && target.tabId && lenInfo.tooLong && (planState.pending.length > 0 || cfg.perpetualAutoDev)) {
      const rotNote2 = /^media_pressure_/.test(lenInfo.reason)
        ? ('🖼️ This chat has accumulated ' + lenInfo.mediaCount + ' screenshots across ' + lenInfo.turns + ' turns, which can overload Chrome\'s GPU renderer and black out the tab — rotating proactively to a fresh Task-mode chat with our saved Master Plan.')
        : ('🔄 Conversation too long (' + lenInfo.turns + 't, ~' + Math.round(lenInfo.estTokens / 1000) + 'k tok: ' + lenInfo.reason + ') — rolling over to fresh Task-mode chat with saved Master Plan.');
      pushMsg({ who: 'hans', text: rotNote2 });
      const rotRes = await rotateGeminiToFreshTaskChat(target, {
        reason: lenInfo.reason,
        completedNote: 'Rolled over at clean turn boundary before context compaction.'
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
    const detPrompt = [
      recHint,
      (ptTour && ptTour.ok) ? ptTour.formatted : '',
      'Hans Deterministic Harness: Your last reply contained no Smart Patcher block and no 📦 Packet block. Stay strictly locked on our Active Master Plan step (' + nextStep + ') — emit the exact 📦 Packet query or surgical Smart Patcher block needed next, or include [HANS_STANDBY] if blocked on manual input from Tyler. Never switch to unrelated files.'
    ].filter(Boolean).join('\n\n');
    if (isStopped()) return { ok: true, action: 'none' };
    pushMsg({ who: 'hans', text: (ptTour ? '🧪 Sent live QA + deterministic plan nudge to ' : '🎯 Sent deterministic plan nudge to ') + tabLabel + '.' });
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
      if (handleAutopilotTurn._lastResumeSig === rSig && (Date.now() - (handleAutopilotTurn._lastResumeAt || 0)) < 60000) return;
      handleAutopilotTurn._lastResumeSig = rSig; handleAutopilotTurn._lastResumeAt = Date.now();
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
    const cPreFns = typeof diag.buildWorkspaceIndex === 'function' ? new Set(diag.buildWorkspaceIndex().symbols.filter(s => s.kind === 'function').map(s => s.name + '@' + s.file)) : null;
    let applyRes = await core.applySmartPatch(pend.patchCode, { historyLabel: 'Autopilot Confirmed Patch', deferExtReload: preHasExt });
    if ((!applyRes || !applyRes.ok) && /OLD SNIPPET NOT FOUND/i.test((applyRes && applyRes.error) || '')) {
      const pbRe = /^[ \t]*\/\/[ \t]*@patch-block:[ \t]*([^\n]+)\n[ \t]*\/\/[ \t]*<<<OLD[ \t]*\n([\s\S]*?)\n[ \t]*\/\/[ \t]*===[ \t]*\n([\s\S]*?)\n[ \t]*\/\/[ \t]*>>>NEW[ \t]*$/gm;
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
      if (/\bperpetual(?:ly)?\b|\bdon'?t\s+stop\b|\bwithout\s+stopping\b/i.test(rawFocus || focus) && !cfg.perpetualAutoDev) { cfg.perpetualAutoDev = true; saveCfg(); }
    }
    if (isNewExplicitTask) {
      const compactGoal = focus.replace(/\s+/g, ' ').trim();
      await persistMasterPlanState({
        masterGoal: compactGoal,
        all: ['- [/] ' + compactGoal.slice(0, 420)],
        activeFiles: [],
        activeBlockers: []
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
    if (!isNewExplicitTask && preTab && (preTab.latestPlanBlock || preTab.lastTurnText)) {
      await extractAndSaveActivePlan(preTab.latestPlanBlock || preTab.lastTurnText, preTab.latestPlanGoal || '').catch(() => false);
    }
    if (!preTab || Number(preTab.modelCount || 0) === 0) {
      const prepTask = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: false, selectTaskFeature: true }, { frameId: 0 }).catch(() => null);
      if (prepTask && prepTask.inputSelector) t.inputSelector = prepTask.inputSelector;
    }
    const isSug = mode === 'suggestions' || !focus;
    const kBrief = await formatKnowledgeBrief(focus).catch(() => '');
    const kSec = kBrief ? ('\n\n' + kBrief) : '';
    const opening = isSug
      ? ('@runestone Hey — this is Hans (Standalone Extension IDE for RuneStone). Tyler wants suggestions on the highest-impact next steps. Live receipt:\n\n' + rec + kSec + '\n\nPropose the top step and request any 📦 Packet you need.')
      : ('@runestone Hey — this is Hans (Standalone Extension IDE for RuneStone). Tyler wants us to focus on: ' + focus + '\n\nLive receipt:\n\n' + rec + kSec + '\n\nRequest any 📦 Packet you need or send a Smart Patcher block.');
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
    if (res && res.ok) { watchdogArmed = true; ensureStallWatchdog(); }
    else { watchdogArmed = false; clearKickLock(); }
    pushMsg({
      who: 'hans',
      text: (res && res.ok)
        ? ('🚀 Sent kickoff to Google Gemini (' + (isSug ? 'asking for suggestions' : ('focus: ' + focus.slice(0, 80))) + ').')
        : ('⚠️ Could not reach Gemini tab: ' + ((res && res.error) || 'Reload Gemini tab once.'))
    });
    return { ok: Boolean(res && res.ok) };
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
    if (/^\/handoff\b/i.test(txt)) {
      pushMsg({ who: 'you', text: txt });
      const autoRotate = /\b(?:auto|rotate|go|send)\b/i.test(txt) && pointedChatTarget && pointedChatTarget.tabId;
      if (autoRotate) {
        return await rotateGeminiToFreshTaskChat(pointedChatTarget, { reason: 'manual_handoff_cmd', completedNote: 'Manual /handoff auto rollover.' });
      }
      const hTxt = await window.HansIdeAutopilot.buildFreshChatHandoff();
      pushMsg({ who: 'hans', freshHandoffPrompt: true, text: hTxt + '\n\n(Tip: use `/handoff auto` when locked to a Gemini tab to start a new Task-mode chat and continue automatically.)' });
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
      const hRep = [
        '🩺 Hans Self-Health:',
        '• Bridges: AGY=' + (st.agyOnline ? 'ON' : 'OFF') + ' | Handle=' + handleMode + ' | Perpetual=' + (cfg.perpetualAutoDev ? 'ON' : 'OFF') + ' | Confirm=' + (cfg.confirmApplyGate ? 'ON' : 'OFF'),
        '• Counters: agyFlaps=' + (h.agyFlaps || 0) + ', ipcRetries=' + (h.ipcRetries || 0) + ', writeErrors=' + (h.writeErrors || 0) + ', patchFails=' + (h.patchFails || 0) + ', rollbacks=' + (h.rollbacks || 0),
        '• Last Error: ' + (h.lastError || 'none'),
        '• Model Cooldowns: ' + (cds.length ? cds.join(', ') : 'none')
      ].join('\n');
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
        const skipDirs = new Set(['.git', '.ide_backups', '.hans_ipc', 'node_modules', '__pycache__', '.venv', 'venv', 'env', '.vscode', '.idea', '.pytest_cache', 'logs', 'tmp']);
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
        '• /selftest | /knowledge | /handoff [auto] — invariants, compounding memory & fresh-chat handoff',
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
    const wantsStopAutopilot = (/^\s*(?:stop|pause|halt|cancel|shut\s*up)\b/i.test(txt) ||
      /\b(?:stop\s+(?:autopilot|sending|double|messaging|now|it|everything)|pause\s+autopilot|turn\s+off\s+autopilot)\b/i.test(txt)) &&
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
    const maxSteps = 6;
    const executedTools = [];
    let lastObs = '', lastImgs = o.snap || null;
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
        '3) Local chat is READ-ONLY (do NOT emit Smart Patcher blocks; file edits belong to Gemini autopilot or /dev-apply). To call a tool, respond with ONLY ONE fenced ```json``` block. When finished, reply in concise plain text with NO tool block.',
        'AVAILABLE TOOLS (emit exact JSON in ```json```):',
        '- {"tool":"READ_CODE","query":"budget: 50k\\n<files, fn@file, grep(file): pat, outline: file, callers: fn, audit, cleanup, balance, save_audit, domain_audit, econ_sim, test_suite, diff>"}',
        '- {"tool":"PLAYTEST","spec":"current qa | tour | calderon explore | creator race:nord"}',
        '- {"tool":"BROWSER_TABS"} — list all open Chrome tabs (tabId, title, url, active)',
        '- {"tool":"BROWSER_ACTION","action":"read_dom|click|type|scroll|navigate|open_url|focus|reload","tabId":0,"selector":"","text":"","value":"","url":"","scrollY":500,"submit":false}',
        '- {"tool":"BROWSER_CAPTURE","tabId":0} — screenshot + DOM text of active or target tab',
        '- {"tool":"FORGE","action":"status|draft|mutate|ai_gen|apply|revert|toggle_paperdoll","target":"hair_front|hair_back|face_eyes|body_base|clothing|weapon_hand|stage_floor","prompt":"...","candidate":1}',
        '- {"tool":"START_GEMINI_DEV","focus":"exact code/game change Tyler asked for"} — dispatches code edits to the linked Gemini Co-Dev tab instead of refusing as read-only',
        '- {"tool":"GIT","action":"status|diff|pull|commit|commit_push","message":""}',
        'RESPONSE QUALITY BAR: Be direct, specific, and useful. If the user asks to edit visual Forge layers (hair, eyes, body, outfit, weapon, floor), call FORGE directly. If they ask to edit game/IDE code and a Gemini tab is linked, call START_GEMINI_DEV with a crisp focus (otherwise suggest clicking ✨ Gemini or /dev-apply). If they ask about code/bugs, call READ_CODE first and cite exact files/lines.'
      ].join('\n');
      const forgeSummary = (window.HansForge && typeof window.HansForge.getStateSummary === 'function') ? window.HansForge.getStateSummary() : '';
      const knowBrief = typeof formatKnowledgeBrief === 'function' ? formatKnowledgeBrief() : '';

      for (let step = 1; step <= maxSteps; step++) {
        if (myGen !== watchdogStopGen) { pushMsg({ who: 'hans', text: '🛑 Task aborted by user.' }); return { ok: false, error: 'stopped_by_user' }; }
        setProgress(step, maxSteps, step === 1 ? 'Planning step' : ('Reasoning after ' + executedTools[executedTools.length - 1]));
        const recentHist = chatHistory.slice(-7, -1).map(m => (m.who === 'you' ? 'User: ' : 'Hans: ') + String(m.text || '').slice(0, 420)).join('\n');
        const prompt = [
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
        const gRes = await callGeminiDirect(prompt, lastImgs);
        if (myGen !== watchdogStopGen) { pushMsg({ who: 'hans', text: '🛑 Task aborted by user.' }); return { ok: false, error: 'stopped_by_user' }; }
        if (!gRes.ok) { pushMsg({ who: 'hans', text: '⚠️ ' + gRes.error }); return gRes; }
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
            const cap = await chrome.runtime.sendMessage({ type: 'HANS_CAPTURE_VISIBLE_TAB', targetTabId: call.tabId || undefined, captureMode: 'active' }).catch(() => null);
            executedTools.push('BROWSER_CAPTURE');
            if (cap && cap.ok) { lastObs = 'Captured "' + cap.tabTitle + '" (' + cap.tabUrl + ')\nDOM:\n' + String(cap.domText || '').slice(0, 4000); lastImgs = [cap]; }
            else lastObs = 'CAPTURE ERROR: ' + ((cap && cap.error) || 'failed');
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
            const focus = String(call.focus || txt).trim();
            setProgress(step, maxSteps, 'START_GEMINI_DEV');
            if (pointedChatTarget && pointedChatTarget.tabId) {
              const dr = await startGeminiDevSession('focus', focus, pointedChatTarget);
              executedTools.push('START_GEMINI_DEV');
              return dr;
            }
            executedTools.push('START_GEMINI_DEV(NO_TAB)');
            lastObs = JSON.stringify({ ok: false, error: 'No Gemini tab linked yet. Tell Tyler to click ✨ Gemini (or run /dev-apply <goal>).' });
            continue;
          }
        }

        const tag = executedTools.length ? ('[Done — ' + executedTools.length + ' step(s) 100% | ' + executedTools.join(' -> ') + ']\n') : '';
        pushMsg({ who: 'hans', text: tag + out });
        return { ok: true, text: tag + out, steps: executedTools };
      }
      const finTag = '[Reached ' + maxSteps + '/' + maxSteps + ' steps (100%) | ' + executedTools.join(' -> ') + ']\n';
      pushMsg({ who: 'hans', text: finTag + String(lastObs || 'Completed tool steps.').slice(0, 1200) });
      return { ok: true, steps: executedTools };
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
      const res = await chrome.scripting.executeScript({
        target: { tabId: gameTab.id },
        world: 'MAIN',
        args: [bp],
        func: (blueprint) => {
          if (!window.RS25D_HAIR_STUDIO) return { ok: false, error: 'RS25D_HAIR_STUDIO not loaded yet — reload game tab.' };
          if (!blueprint) { window.RS25D_HAIR_STUDIO.clearCustomBlueprint(); return { ok: true, cleared: true }; }
          window.RS25D_HAIR_STUDIO.setCustomBlueprint(blueprint);
          return { ok: true, name: blueprint.name || 'Custom' };
        }
      });
      return (res && res[0] && res[0].result) || { ok: false, error: 'Script injection returned no result.' };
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
    const gameTouched = dry.changedPaths.some(f => !/^(?:hans_extension\/|hans_agy_daemon\.py$|runestone_ide\.html$|discord_bot\/|cloudflare_worker\/)/i.test(f));
    const allowRm = new Set();
    let allowAnyRm = false;
    for (const rm of String(patchCode || '').matchAll(/^[ \t]*\/\/[ \t]*@allow-remove(?::[ \t]*([^\n]*))?[ \t]*$/gim)) {
      const toks = (rm[1] || '').split(/[,\s;]+/).map(x => x.trim()).filter(Boolean);
      if (toks.length) toks.forEach(x => allowRm.add(x.split('@')[0])); else allowAnyRm = true;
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

  let _cachedKnowledge = { version: 2, updated_at: 0, lessons: [], hotspots: {}, milestones: [], pendingFailures: {}, activePlan: [] };

  function mergeKnowledgeObjects(localK, remoteK) {
    const pickLoc = Number(localK?.updated_at || 0) >= Number(remoteK?.updated_at || 0);
    const primaryPlan = (pickLoc && Array.isArray(localK?.activePlan) && localK.activePlan.length) ? localK.activePlan : (Array.isArray(remoteK?.activePlan) && remoteK.activePlan.length ? remoteK.activePlan : (Array.isArray(localK?.activePlan) ? localK.activePlan : []));
    const primaryState = Object.assign({}, remoteK?.planState || {}, localK?.planState || {}, pickLoc ? (localK?.planState || {}) : (remoteK?.planState || {}));
    const base = {
      version: 2,
      updated_at: Math.max(Number(localK?.updated_at || 0), Number(remoteK?.updated_at || 0)),
      lessons: [],
      hotspots: {},
      milestones: [],
      pendingFailures: Object.assign({}, remoteK?.pendingFailures || {}, localK?.pendingFailures || {}),
      activePlan: primaryPlan,
      planState: primaryState
    };
    const hLoc = (localK && typeof localK.hotspots === 'object') ? localK.hotspots : {};
    const hRem = (remoteK && typeof remoteK.hotspots === 'object') ? remoteK.hotspots : {};
    for (const f of new Set([...Object.keys(hLoc), ...Object.keys(hRem)])) {
      const c = Math.max(Number(hLoc[f] || 0), Number(hRem[f] || 0));
      if (c > 0) base.hotspots[f] = c;
    }
    const lMap = new Map();
    for (const l of [...(Array.isArray(remoteK?.lessons) ? remoteK.lessons : []), ...(Array.isArray(localK?.lessons) ? localK.lessons : [])]) {
      if (!l || !l.text) continue;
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
        localK = mergeKnowledgeObjects( Object.assign({}, empty, r.rs_hans_knowledge_v2), localK);
      }
    } catch (e) {}
    const core = window.HansIdeCore;
    if (core && typeof core.daemonCall === 'function' && core.state && core.state.agyOnline) {
      const res = await core.daemonCall('/knowledge', 'GET', null, 2200).catch(() => null);
      if (res && res.ok && res.knowledge && typeof res.knowledge === 'object') {
        const merged = mergeKnowledgeObjects(localK, res.knowledge);
        _cachedKnowledge = merged;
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
    const activeBlockers = Array.isArray((useLs ? lsPlan.activeBlockers : ps.activeBlockers)) ? (useLs ? lsPlan.activeBlockers : ps.activeBlockers).slice(0, 6) : Object.entries(k.pendingFailures || {}).slice(0, 4).map(([fp, v]) => fp + ': ' + String((v && v.reason) || '').slice(0, 110));
    const activeFiles = Array.isArray((useLs ? lsPlan.activeFiles : ps.activeFiles)) ? (useLs ? lsPlan.activeFiles : ps.activeFiles).slice(0, 12) : [];
    const handoffCount = Math.max(Number((lsPlan && lsPlan.handoffCount) || 0), Number(ps.handoffCount || 0));
    return { all, done, pending, masterGoal, activeBlockers, activeFiles, handoffCount };
  }

  async function persistMasterPlanState(nextPatch) {
    const k = await loadHansKnowledge();
    const cur = getActiveMasterPlanState();
    const all = Array.isArray(nextPatch.all) ? nextPatch.all.slice(0, 24) : cur.all;
    const ps = {
      masterGoal: String(nextPatch.masterGoal || cur.masterGoal || lastActiveFocus || '').trim().slice(0, 500),
      orderedSteps: all,
      completedSteps: all.filter(p => /^-\s*\[[xX]\]/.test(p)),
      activeBlockers: Array.isArray(nextPatch.activeBlockers) ? nextPatch.activeBlockers.slice(0, 6) : cur.activeBlockers,
      activeFiles: Array.isArray(nextPatch.activeFiles) ? nextPatch.activeFiles.slice(0, 12) : cur.activeFiles,
      handoffCount: typeof nextPatch.handoffCount === 'number' ? nextPatch.handoffCount : cur.handoffCount,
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
    const stallOrDrift = repeatedSignal || retryCount >= 2 || (retryCount >= 1 && chars >= 180000);
    let reason = '';
    if (chars >= 460000) reason = 'transcript_volume_' + Math.round(estTokens / 1000) + 'k_tok';
    else if (mediaCount >= 11 && turns >= 5) reason = 'media_pressure_' + mediaCount + '_imgs_' + turns + 't';
    else if (turns >= 14) reason = 'turn_depth_' + turns;
    else if (turns >= 9 && chars >= 280000) reason = 'combined_' + turns + 't_' + Math.round(estTokens / 1000) + 'k_tok';
    else if (turns >= 6 && stallOrDrift) reason = (repeatedSignal ? 'repetition_stall_' : 'context_drift_') + turns + 't_' + Math.round(estTokens / 1000) + 'k_tok';
    return { tooLong: Boolean(reason), turns, chars, estTokens, mediaCount, repeatedSignal, reason };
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
      if (livePre && livePre.ok && !livePre.domBlank && !livePre.errorBanner && Number(livePre.modelCount || 0) === 0 && Number(livePre.userCount || 0) <= 1 && !/manual|handoff/i.test(String(o.reason || ''))) {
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
      const cycledSteps = (cfg.perpetualAutoDev && cur.all.length > 0 && cur.pending.length === 0)
        ? cur.all.map((line, idx) => line.replace(/^(\s*-\s*)\[[xX]\]/, '$1[' + (idx === 0 ? '/' : ' ') + ']'))
        : cur.all;
      const savedPs = await persistMasterPlanState({
        masterGoal,
        all: cycledSteps,
        activeFiles: Array.isArray(o.activeFiles) && o.activeFiles.length ? o.activeFiles : cur.activeFiles,
        handoffCount: nextGen
      });
      let prep = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: true, selectTaskFeature: true }, { frameId: 0 }).catch(() => null);
      if (!prep || !prep.ok) {
        await chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
        await new Promise(r => setTimeout(r, 240));
        prep = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: true, selectTaskFeature: true }, { frameId: 0 }).catch(() => null);
      }
      if (await isRotStopped()) return { ok: false, error: 'stopped_by_user' };
      if (!prep || !prep.ok || !prep.freshChatVerified) {
        try {
          await chrome.tabs.update(t.tabId, { url: 'https://gemini.google.com/app' });
          await waitForTabLoad(t.tabId, 12000);
          if (await isRotStopped()) return { ok: false, error: 'stopped_by_user' };
          await new Promise(r => setTimeout(r, 450));
          await healTabBridgeAndProbe(t.tabId, t.containerSelector || '');
          prep = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: false, selectTaskFeature: true }, { frameId: 0 }).catch(() => null);
        } catch (e) {}
      }
      if (prep && prep.ok && !prep.taskModeActive) {
        const retryMode = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_GEMINI_PREPARE_FRESH_CHAT', clickNewChat: false, selectTaskFeature: true }, { frameId: 0 }).catch(() => null);
        if (retryMode && retryMode.ok) prep = Object.assign({}, prep, retryMode);
      }
      if (!prep || !prep.ok || !prep.freshChatVerified) {
        pushMsg({ who: 'hans', text: '⚠️ Auto-rollover could not verify an empty fresh Gemini conversation.' });
        return { ok: false, error: 'Failed to prepare verified fresh Gemini conversation.' };
      }
      const nextTarget = Object.assign({}, t, { url: 'https://gemini.google.com/app' }, prep.inputSelector ? { inputSelector: prep.inputSelector } : {});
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
        ? ('### Active Master Plan Checklist (Rollover #' + nextGen + ')\n' + savedPs.orderedSteps.join('\n'))
        : ('### Active Master Plan Focus\n- [/] ' + masterGoal);
      const metaLines = [
        savedPs.activeFiles.length ? ('Active Files: ' + savedPs.activeFiles.join(', ')) : '',
        savedPs.activeBlockers.length ? ('Active Blockers / Watchpoints:\n- ' + savedPs.activeBlockers.join('\n- ')) : ''
      ].filter(Boolean).join('\n');
      const opening = [
        '@runestone Fresh chat handoff for RuneStone (Hans Standalone Extension IDE — Conversation #' + (nextGen + 1) + ', Mode: ' + (prep.taskModeActive ? 'TASK_MODE_VERIFIED' : 'TASK_MODE_REQUESTED') + ', Trigger: ' + (o.reason || 'thread_length') + ').',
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
        payload: { action: 'start_autopilot', tab_id: nextTarget.tabId, target: nextTarget, initial_message: opening, instructions: 'Focus on: ' + masterGoal }
      }).catch(() => null);
      if (myGen !== watchdogStopGen || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) {
        await chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'stop_autopilot' } }).catch(() => {});
        return { ok: false, error: 'stopped_by_user' };
      }
      if (res && res.ok) {
        watchdogArmed = true;
        ensureStallWatchdog();
        pushMsg({ who: 'hans', text: '🆕 Rolled over to fresh Task-mode conversation #' + (nextGen + 1) + ' (' + (prep.taskModeActive ? 'Task Mode verified' : 'Task Mode requested') + ', ' + cur.pending.length + ' steps remaining).' });
      }
      return { ok: Boolean(res && res.ok), taskModeActive: Boolean(prep.taskModeActive) };
    } finally {
      setTimeout(() => { rotateGeminiToFreshTaskChat._busy = 0; }, 8000);
    }
  }

  function isMetaResumePhrase(raw) {
    const s = String(raw || '').trim();
    if (!s || s.length >= 96) return false;
    if (/\b[a-z0-9_]+\.(?:js|html|py|mjs)\b/i.test(s)) return false;
    if (/^(?:(?:ok(?:ay)?|hey|please|sorry|oops|yo)[,\s]+)*(?:i\s+(?:had\s+to|forgot\s+to|just|need(?:ed)?\s+to)\s+(?:restart|reload|refresh|start)|restart(?:ed|ing)?|reload(?:ed|ing)?|refresh(?:ed|ing)?|request\s+(?:the\s+)?(?:packets?\s+)?again|continue|resume|keep\s+going|go(?:\s+ahead|\s+on)?|try\s+again|retry|back|proceed)\b/i.test(s)) return true;
    return /\b(?:restarting\s+(?:him|hans|it|you)|forgot\s+to\s+restart|had\s+to\s+(?:restart|refresh|reload)|request\s+(?:the\s+)?(?:packets?|it)\s+again)\b/i.test(s);
  }

  async function extractAndSaveActivePlan(turnText, goalOverride) {
    const items = [], seenBodies = new Set();
    for (const m of String(turnText || '').matchAll(/^[ \t]*(?:[-*•]|\d+\.)?[ \t]*\[([ xX\/])\][ \t]+(.+)$/gm)) {
      const st = m[1].toLowerCase(), body = String(m[2] || '').trim().slice(0, 420);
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
    const explicitGoal = goalHdrM ? String(goalHdrM[1] || '').trim() : '';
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
    const touchedFiles = [...new Set([...String(turnText || '').matchAll(/\b((?:world_25d\/|hans_extension\/)?[a-z0-9_]+\.(?:js|html|py|mjs))\b/gi)].map(m => m[1]))].slice(0, 12);
    await persistMasterPlanState({ all: items, masterGoal: nextGoal || undefined, activeFiles: touchedFiles.length ? touchedFiles : undefined });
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
        core.daemonCall('/knowledge', 'POST', { type: tType, tag: tTag, files: tFiles, text: tText }, 2200).catch(() => {});
      }
    };
    if (ktype === 'milestone') {
      k.milestones = (k.milestones || []).filter(m => String(m && m.summary || '') !== text).slice(-59);
      k.milestones.push({ ts, files, summary: text });
      k.pendingFailures = k.pendingFailures || {};
      for (const fp of files) {
        const pf = k.pendingFailures[fp];
        if (pf && pf.reason) {
          delete k.pendingFailures[fp];
          const ruleTxt = '[' + fp + '] Avoid ' + pf.tag + ' (' + pf.reason.slice(0, 110) + ') — verified fix: ' + text.slice(0, 105);
          k.lessons = (k.lessons || []).filter(l => String(l && l.text || '') !== ruleTxt).slice(-79);
          k.lessons.push({ ts, tag: 'rule', files: [fp], text: ruleTxt, count: 1 });
          postToDaemon('lesson', 'rule', [fp], ruleTxt);
        }
      }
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
        k.hotspots = k.hotspots || {};
        files.forEach(fp => { k.hotspots[fp] = (Number(k.hotspots[fp]) || 0) + 1; });
        if (tag !== 'dryrun' || !/OLD SNIPPET NOT FOUND/i.test(text)) {
          k.pendingFailures = k.pendingFailures || {};
          files.forEach(fp => { k.pendingFailures[fp] = { tag, reason: text.slice(0, 140), ts }; });
        }
      }
    }
    k.updated_at = Math.floor(Date.now() / 1000);
    _cachedKnowledge = k;
    try { await chrome.storage.local.set({ rs_hans_knowledge_v2: k }); } catch (e) {}
    postToDaemon(ktype, tag, files, text);
  }

  function getFileKnowledgeAdvisory(targetFiles) {
    const fList = (Array.isArray(targetFiles) ? targetFiles : []).map(f => String(f || '').replace(/\\/g, '/').trim()).filter(Boolean);
    if (!fList.length) return '';
    const k = _cachedKnowledge || {};
    const fSet = new Set(fList);
    const hot = fList.filter(f => Number((k.hotspots || {})[f] || 0) >= 2).map(f => f + ' (' + k.hotspots[f] + 'x)');
    const relevant = (Array.isArray(k.lessons) ? k.lessons : []).filter(l => l && Array.isArray(l.files) && l.files.some(f => fSet.has(f)))
      .sort((a, b) => ((b.tag === 'rule' ? 10 : (b.tag === 'rollback' ? 5 : 1)) - (a.tag === 'rule' ? 10 : (a.tag === 'rollback' ? 5 : 1))))
      .slice(0, 5);
    if (!hot.length && !relevant.length) return '';
    const lines = ['[HANS COMPOUNDING FILE MEMORY & GUARDRAILS]'];
    if (hot.length) lines.push('- Caution Hotspots: ' + hot.join(', '));
    relevant.forEach(l => lines.push('- [' + (l.tag || 'note') + ((l.count || 1) > 1 ? (' x' + l.count) : '') + '] ' + l.text));
    return lines.join('\n');
  }

  function getCachedKnowledgeSummary() {
    const k = _cachedKnowledge || {};
    const lessons = Array.isArray(k.lessons) ? k.lessons : [];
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
    const scored = lessons.map((l, idx) => {
      const hay = (String(l.text || '') + ' ' + (Array.isArray(l.files) ? l.files.join(' ') : '')).toLowerCase();
      let score = idx * 0.05 + (l.tag === 'rule' ? 4 : (l.tag === 'rollback' ? 2 : 0));
      for (const t of toks) { if (hay.includes(t)) score += 3; }
      return { l, score };
    }).sort((a, b) => b.score - a.score).slice(0, maxLessons).map(x => x.l);
    const out = ['[HANS COMPOUNDING KNOWLEDGE]'];
    if (planSt.all.length) out.push('Active Master Plan Checklist:\n' + planSt.all.slice(0, 20).join('\n'));
    if (hotspots.length) out.push('Hotspots: ' + hotspots.map(([f, c]) => f + ' (' + c + 'x)').join(', '));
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
        if (!/\/\/[ \t]*@(?:file|patch-block|raw-file|remove):/i.test(jsM[1])) {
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

async function healTabBridgeAndProbe(tabId, containerSelector) {
  let probe = await chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: containerSelector || '' }, { frameId: 0 }).catch(() => null);
  if (!probe || !probe.ok) {
    await chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
    if (chrome.scripting) {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content_bridge.js'] }).catch(() => {});
    }
    await new Promise(r => setTimeout(r, 350));
    probe = await chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: containerSelector || '' }, { frameId: 0 }).catch(() => null);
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
  const gameTouched = files.some(f => !/^(?:hans_extension\/|hans_agy_daemon\.py$|runestone_ide\.html$|discord_bot\/|cloudflare_worker\/)/i.test(f));
  let pt = null, ptExtra = '', ptImgs = [], tele = null, hadOpenGameTab = false;
  if (gameTouched) {
    const rlRes = await chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB', waitMs: 2200 }).catch(() => null);
    hadOpenGameTab = Boolean(rlRes && rlRes.ok);
    if (hadOpenGameTab) {
      const readyInfo = typeof diag.waitForLiveGameReady === 'function'
        ? await diag.waitForLiveGameReady(10000)
        : { hasGameTab: true, ready: true, hungOrCrashed: false, tele: await diag.probeLiveGameTab(4000) };
      const raceTimeout = (p, ms, fb) => Promise.race([Promise.resolve(p).catch(() => fb), new Promise(r => setTimeout(() => r(fb), ms))]);
      if (o.runQa !== false && typeof diag.runLivePlaytest === 'function') {
        const ptSpec = o.wantPostSnap ? 'current qa' : 'current qa no_snap';
        pt = await raceTimeout(diag.runLivePlaytest(ptSpec), 45000, { ok: false, error: 'playtest_timeout_45s' });
        if (pt && !pt.ok && /playtest_timeout/i.test(String(pt.error || ''))) {
          const quickProbe = await diag.probeLiveGameTab(2200).catch(() => null);
          if (quickProbe && quickProbe.ok && (!quickProbe.errors || !quickProbe.errors.length)) {
            const ptRetry = await raceTimeout(diag.runLivePlaytest('current qa no_snap'), 30000, null);
            if (ptRetry && ptRetry.ok) pt = ptRetry;
          }
        }
        if (pt && pt.ok && /\bWebGL=[0-4]\s+calls\b/i.test(pt.formatted || '')) {
          await new Promise(r => setTimeout(r, 1200));
          const ptRetry = await raceTimeout(diag.runLivePlaytest(ptSpec), 25000, null);
          if (ptRetry && ptRetry.ok) pt = ptRetry;
        }
        if (pt && pt.ok) { ptExtra = '\n\n' + pt.formatted; ptImgs = Array.isArray(pt.images) ? pt.images : []; }
      }
      tele = (await diag.probeLiveGameTab(4000)) || readyInfo.tele;
      const ptTimedOutButTabHealthy = Boolean(pt && !pt.ok && /playtest_timeout/i.test(String(pt.error || '')) && tele && tele.ok && !(tele.errors && tele.errors.length) && !(tele.nanLeaks && tele.nanLeaks.length));
      const hung = Boolean((readyInfo.hungOrCrashed && !(tele && tele.ok)) || !tele || !tele.ok || (pt && !pt.ok && !ptTimedOutButTabHealthy && !/No open RuneStone/i.test(String(pt.error || ''))));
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
  const rec = await diag.buildDiagnosticReceipt(tele || undefined);
  if (/STATUS:FAIL/i.test(rec) && !/HANS_AGY_DROPPED/i.test(rec)) {
    if (o.autoRollback !== false) {
      await core.undo();
      if (gameTouched && hadOpenGameTab) await chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB' }).catch(() => {});
    }
    const urg = (rec.match(/URGENT:[^\n]+/) || ['STATUS:FAIL'])[0];
    await recRollback('rollback', urg);
    return { ok: false, stage: 'receipt_verify', reason: urg, report: urg, receipt: rec };
  }
  return { ok: true, receipt: rec, playtest: pt, ptExtra, ptImgs };
}

function narrateHansSituation(key, text, minGapMs = 9000) {
  const now = Date.now(), prev = Number(_situationLogAt.get(key) || 0);
  if ((now - prev) < minGapMs) return;
  _situationLogAt.set(key, now);
  pushMsg({ who: 'hans', text });
}

async function inspectGeminiTabVisualHealth(tabId) {
  if (!tabId || typeof chrome === 'undefined' || !chrome.tabs) return { status: 'unknown', visualBlack: false, visualBlank: false, detail: '' };
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) return { status: 'closed', visualBlack: false, visualBlank: false, detail: 'Gemini tab is closed' };
  if (tab.title && pointedChatTarget && pointedChatTarget.tabId === tabId && pointedChatTarget.title !== tab.title) {
    pointedChatTarget.title = tab.title;
    if (typeof updatePointedBanner === 'function') { try { updatePointedBanner(); } catch (e) {} }
  }
  if (tab.discarded) return { status: 'discarded', visualBlack: true, visualBlank: false, detail: 'Chrome discarded the Gemini tab to free memory' };
  if (!tab.active || !tab.windowId || !chrome.tabs.captureVisibleTab) return { status: 'background_tab', visualBlack: false, visualBlank: false, detail: 'tab is in the background' };
  try {
    let capErr = '';
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 28 }).catch((e) => { capErr = String(e?.message || e || ''); return ''; });
    if (!dataUrl) return { status: 'capture_unavailable', visualBlack: false, visualBlank: false, detail: capErr ? ('capture failed: ' + capErr.slice(0, 80)) : 'capture returned empty' };
    const img = await new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = dataUrl;
    });
    if (!img) return { status: 'decode_failed', visualBlack: false, visualBlank: false, detail: '' };
    if (chrome.windows && chrome.windows.get) {
      const win = await chrome.windows.get(tab.windowId).catch(() => null);
      if (win && win.state === 'minimized') return { status: 'background_tab', visualBlack: false, visualBlank: false, detail: 'window is minimized' };
    }
    const W = 64, H = 36, cnv = document.createElement('canvas');
    cnv.width = W; cnv.height = H;
    const g = cnv.getContext('2d');
    g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    let sum = 0, minL = 255, maxL = 0, brightPx = 0, total = 0;
    let pSum = 0, pMinL = 255, pMaxL = 0, pBrightPx = 0, pTotal = 0;
    const paneX0 = Math.floor(W * 0.28);
    for (let y = 2; y < H - 2; y++) {
      for (let x = 2; x < W - 2; x++) {
        const idx = (y * W + x) * 4;
        const lum = Math.max(d[idx], d[idx + 1], d[idx + 2]);
        sum += lum;
        total++;
        if (lum < minL) minL = lum;
        if (lum > maxL) maxL = lum;
        if (lum > 48) brightPx++;
        if (x >= paneX0) {
          pSum += lum;
          pTotal++;
          if (lum < pMinL) pMinL = lum;
          if (lum > pMaxL) pMaxL = lum;
          if (lum > 48) pBrightPx++;
        }
      }
    }
    const avgL = +(sum / Math.max(1, total)).toFixed(1);
    const brightRatio = brightPx / Math.max(1, total);
    const span = maxL - minL;
    const pAvgL = +(pSum / Math.max(1, pTotal)).toFixed(1);
    const pBrightRatio = pBrightPx / Math.max(1, pTotal);
    const pSpan = pMaxL - pMinL;
    const paneBlack = pTotal > 0 && (pMaxL <= 8 || (pAvgL <= 5 && pSpan <= 5));
    const visualBlack = paneBlack || maxL <= 8 || (avgL <= 5 && span <= 5);
    const visualBlank = minL > 246 && span <= 8;
    if (visualBlack) return { status: 'black_screen', visualBlack: true, visualBlank: false, maxLum: maxL, detail: 'viewport/chat pane is pure-black compositor (avgLum=' + avgL + ', maxLum=' + maxL + ', paneAvg=' + pAvgL + ', paneSpan=' + pSpan + ')' };
    if (visualBlank) return { status: 'blank_white', visualBlack: false, visualBlank: true, maxLum: maxL, detail: 'viewport is solid white/blank' };
    return { status: 'healthy_visual', visualBlack: false, visualBlank: false, maxLum: maxL, detail: 'viewport healthy (avgLum=' + avgL + ')' };
  } catch (e) {
    return { status: 'unknown', visualBlack: false, visualBlank: false, detail: '' };
  }
}

async function sendAdaptiveRecoveryMessage(target, text, nextCheckReason) {
  if (!target || !target.tabId || !watchdogArmed || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return { ok: false, error: 'stopped_by_user' };
  const sc = await chrome.storage.local.get('rs_hans_user_stopped_v1').catch(() => ({}));
  if (!watchdogArmed || Number((sc && sc.rs_hans_user_stopped_v1) || 0) > 0) return { ok: false, error: 'stopped_by_user' };
  _lastOutboundReply = { at: Date.now(), preHash: _lastCompletedTurnHash, message: text, hadImages: false };
  scheduleAdaptiveSituationCheck(nextCheckReason || 'post_recovery_28s', 28000);
  return await chrome.runtime.sendMessage({
    type: 'HANS_CHAT_AUTOPILOT_CMD',
    payload: { action: 'resume_with_message', allowActivate: false, tab_id: target.tabId, target, message: text, images: [] }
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
  }).catch(() => null);
  if (myGen !== watchdogStopGen || !watchdogArmed || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return { ok: false, error: 'stopped_by_user' };
  if (tRes && tRes.ok && tRes.action === 'reply' && tRes.message) {
    await chrome.runtime.sendMessage({
      type: 'HANS_CHAT_AUTOPILOT_CMD',
      payload: { action: 'resume_with_message', allowActivate: false, tab_id: target.tabId, target, message: tRes.message, images: tRes.images || [] }
    }).catch(() => null);
  }
  return tRes;
}

async function inspectAndResumeHydratedTab(tabId, triggerLabel) {
  if (!watchdogArmed || pendingPatch || rotateGeminiToFreshTaskChat._busy || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
  if ((Date.now() - Number(startGeminiDevSession._lastAt || 0)) < 12000 || (Date.now() - Number(rotateGeminiToFreshTaskChat._lastAt || 0)) < 15000) return;
  if (watchdogRecovering) return;
  const myGen = watchdogStopGen;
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
      if (p && p.ok && !p.domBlank && p.composerReady && i >= 1 && !/\/app\/[a-z0-9_-]{6,}/i.test(String(p.url || ''))) break;
    }
    if (isHydStopped()) return;
    const vis = await inspectGeminiTabVisualHealth(tabId);
    if (isHydStopped()) return;
    const domAlive = Boolean(p && p.ok && !p.domBlank && (p.composerReady || p.modelCount > 0 || p.userCount > 0));
    if (!p || !p.ok || p.domBlank || (!domAlive && (vis.visualBlack || vis.visualBlank))) {
      narrateHansSituation('refresh_still_black', '🖤 I checked the Gemini tab after reload and it is still rendering black/empty (' + (vis.detail || 'DOM failed to mount') + '). This conversation tab looks renderer-corrupted, so I am rotating us to a fresh Task-mode chat with our saved Master Plan Checklist.', 8000);
      await rotateGeminiToFreshTaskChat(pointedChatTarget, { reason: triggerLabel + '_black_or_blank' }).catch(() => {});
      return;
    }
    if (p.modelCount === 0 && p.userCount === 0 && p.composerReady) return;
    if (p.streaming && p.remoteActive) {
      narrateHansSituation('refresh_streaming', '💭 The refreshed Gemini tab finished loading and Gemini is actively generating a reply right now — I will let it finish and pick up the result automatically.', 8000);
      scheduleAdaptiveSituationCheck('post_refresh_streaming', 28000);
      return;
    }
    if (p.errorBanner && !p.remoteActive) {
      stallRecoveryAttempts++;
      if (stallRecoveryAttempts >= 2) {
        narrateHansSituation('refresh_err_rotate', '⚠️ Gemini is still showing an error after refresh ("' + p.errorBanner + '"). Rotating us to a fresh Task-mode chat with our saved Master Plan so we do not stay stuck.', 6000);
        await rotateGeminiToFreshTaskChat(pointedChatTarget, { reason: 'gemini_error_banner' }).catch(() => {});
      } else {
        narrateHansSituation('refresh_err_retry', '⚠️ After the refresh, I noticed Gemini is showing an error banner ("' + p.errorBanner + '"). I am sending a clean continue prompt to recover our turn.', 6000);
        await sendAdaptiveRecoveryMessage(pointedChatTarget, 'Hans Recovery (' + new Date().toISOString().slice(11, 19) + '): Continue from our latest Active Master Plan Checklist step and request a fresh 📦 Packet if sessionReadFiles needs any target.', 'post_err_retry');
      }
      return;
    }
    if (p.unansweredUserTail && !p.remoteActive) {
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
        const omitNote = _lastOutboundReply.hadImages ? '\n\n[Hans Note: Re-sent without heavy image attachments after tab refresh/black-screen recovery to keep Chrome\'s renderer healthy.]' : '';
        narrateHansSituation('refresh_resend_lost', '🧠 Refresh finished — Gemini\'s previous reply is at the bottom, which means the Packet/Receipt I sent right before the black screen or reload was not saved. Re-sending my cached reply now' + (_lastOutboundReply.hadImages ? ' (without heavy screenshots so the tab stays stable)' : '') + '!', 5000);
        await sendAdaptiveRecoveryMessage(pointedChatTarget, _lastOutboundReply.message + omitNote, 'post_resend_lost');
        return;
      }
      narrateHansSituation('refresh_idle_ready', '👀 Refresh finished — the conversation looks caught up and healthy. Standing by (or checking if autopilot needs a tick).', 10000);
      await chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'tick' } }).catch(() => {});
    }
  } finally {
    watchdogRecovering = false;
  }
}

function scheduleAdaptiveSituationCheck(reason, delayMs = 24000) {
  if (situationCheckTimer) { clearTimeout(situationCheckTimer); situationCheckTimer = null; }
  if (!watchdogArmed || pendingPatch || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
  const scheduledGen = watchdogStopGen;
  situationCheckTimer = setTimeout(() => {
    situationCheckTimer = null;
    if (!watchdogArmed || scheduledGen !== watchdogStopGen) return;
    diagnoseAndAdaptGeminiSituation(reason || 'silence_check').catch(() => {});
  }, Math.max(4000, Number(delayMs) || 24000));
}

async function diagnoseAndAdaptGeminiSituation(reason) {
  if (!watchdogArmed || watchdogRecovering || pendingPatch || rotateGeminiToFreshTaskChat._busy || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
  const myGen = watchdogStopGen;
  const isDiagStopped = () => !watchdogArmed || myGen !== watchdogStopGen || pendingPatch || rotateGeminiToFreshTaskChat._busy || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0));
  if (handleAutopilotTurn._inFlight && (Date.now() - handleAutopilotTurn._inFlight) < 90000) {
    scheduleAdaptiveSituationCheck('inflight_wait', 20000);
    return;
  }
  const target = pointedChatTarget;
  if (!target || !target.tabId) return;
  const vis = await inspectGeminiTabVisualHealth(target.tabId);
  if (isDiagStopped() || vis.status === 'closed') return;
  let p = await healTabBridgeAndProbe(target.tabId, target.containerSelector || '').catch(() => null);
  if (isDiagStopped()) return;
  if ((!p || !p.ok) && !vis.visualBlack && !vis.visualBlank && vis.status !== 'discarded') {
    await chrome.runtime.sendMessage({ type: 'HANS_REINJECT_BRIDGES' }).catch(() => {});
    await new Promise(r => setTimeout(r, 1400));
    if (isDiagStopped()) return;
    p = await healTabBridgeAndProbe(target.tabId, target.containerSelector || '').catch(() => null);
    if (isDiagStopped()) return;
  }
  const domAlive = Boolean(p && p.ok && !p.domBlank && (p.composerReady || p.modelCount > 0 || p.userCount > 0));
  const rendererBroken = vis.status === 'discarded' || !p || !p.ok || p.domBlank || (!domAlive && (vis.visualBlack || vis.visualBlank));
  if (rendererBroken) {
    if (isDiagStopped()) return;
    const why = vis.visualBlack ? vis.detail : (vis.status === 'discarded' ? vis.detail : (!p || !p.ok ? 'the tab bridge stopped responding' : 'the Gemini page DOM unmounted to blank'));
    if ((Date.now() - _lastAutoTabReloadAt) > 75000) {
      _lastAutoTabReloadAt = Date.now();
      narrateHansSituation('black_reload_once', '🖤 Whoa — I checked on Gemini and ' + why + '. Chrome\'s tab renderer hit a GPU/memory hiccup. Refreshing the Gemini tab right now so I can re-read the chat and resume automatically.', 6000);
      try { await chrome.tabs.reload(target.tabId); } catch (e) {}
      scheduleAdaptiveSituationCheck('post_reload_verify', 15000);
      return;
    }
    narrateHansSituation('black_rotate_fresh', '🖤 The Gemini tab renderer blanked out again (' + why + ') shortly after reloading — this thread is likely too heavy with images/DOM nodes. Rotating us cleanly to a fresh Task-mode conversation with our saved Master Plan Checklist right now.', 6000);
    await rotateGeminiToFreshTaskChat(target, { reason: 'black_screen_renderer_recovery' }).catch(() => {});
    return;
  }
  const staleRemoteWithNewReply = Boolean(!p.unansweredUserTail && p.modelCount > 0 && p.hash && p.hash !== _lastCompletedTurnHash && Number(p.domIdleMs || 0) >= 14000);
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
    const captureDeadOnActiveTab = Boolean(vis.status === 'capture_unavailable' && domIdleSec >= 45 && quietSec >= 45);
    const spinnerOnlyStall = Boolean(quietSec >= 180 && contentIdleSec >= 150);
    const frozenRemoteStall = Boolean(captureDeadOnActiveTab || (domIdleSec >= 90 && quietSec >= 95) || spinnerOnlyStall);
    if (frozenRemoteStall) {
      const stallWhy = captureDeadOnActiveTab
        ? ('active tab visual capture failed (' + (vis.detail || 'capture_unavailable') + ') with ' + domIdleSec + 's of zero DOM activity')
        : (spinnerOnlyStall
          ? ('zero reply text/code growth for ' + contentIdleSec + 's despite spinner DOM ticks (domIdle=' + domIdleSec + 's)')
          : ('zero DOM activity for ' + domIdleSec + 's while stuck in ' + (p.streamingReason || 'remoteActive')));
      if ((Date.now() - _lastAutoTabReloadAt) > 75000) {
        _lastAutoTabReloadAt = Date.now();
        narrateHansSituation('frozen_remote_reload', '🖤 Checked on Gemini after ' + quietSec + 's — ' + stallWhy + '. Refreshing the Gemini tab to recover!', 8000);
        try { await chrome.tabs.reload(target.tabId); } catch (e) {}
        scheduleAdaptiveSituationCheck('post_reload_verify', 15000);
        return;
      }
      narrateHansSituation('frozen_remote_rotate', '🖤 Gemini stayed frozen after reloading (' + stallWhy + '). Rotating us cleanly to a fresh Task-mode chat with our saved Master Plan Checklist.', 8000);
      await rotateGeminiToFreshTaskChat(target, { reason: 'frozen_remote_or_black_recovery' }).catch(() => {});
      return;
    }
    if (quietSec >= 42) {
      const visNote = vis.status === 'healthy_visual'
        ? 'the screen looks healthy'
        : (vis.status === 'background_tab' ? 'the Gemini tab is in the background' : ('visual probe returned ' + (vis.detail || vis.status || 'unknown')));
      narrateHansSituation('healthy_thinking', '💭 Checked on Gemini after ' + quietSec + 's — ' + visNote + ' and Gemini reports ' + (p.streamingReason || 'remoteActive') + ' (domIdle=' + domIdleSec + 's), so I am letting it finish.', 35000);
    }
    scheduleAdaptiveSituationCheck('still_streaming', 16000);
    return;
  }
  if (!p.unansweredUserTail && p.modelCount > 0 && p.hash && p.hash !== _lastCompletedTurnHash) {
    narrateHansSituation('missed_turn_pickup', '🧠 I checked the Gemini tab after a quiet stretch and spotted a completed reply that did not trigger a DOM wakeup. Picking it up and processing it right now!', 8000);
    watchdogRecovering = true;
    try { await dispatchUnappliedHydratedTurn(target, p); } finally { watchdogRecovering = false; }
    return;
  }
  const outboundUndelivered = Boolean(_lastOutboundReply && (Date.now() - _lastOutboundReply.at) >= 24000 && (!p.hash || p.hash === _lastOutboundReply.preHash));
  if (p.errorBanner || (p.unansweredUserTail && p.domIdleMs >= 14000) || outboundUndelivered) {
    stallRecoveryAttempts++;
    if (stallRecoveryAttempts >= 3) {
      stallRecoveryAttempts = 0;
      narrateHansSituation('stall_rotate', '🔄 Gemini stayed unresponsive after 2 recovery nudges' + (p.errorBanner ? (' ("' + p.errorBanner + '")') : '') + '. Rotating us to a fresh Task-mode conversation with our saved Master Plan Checklist so progress keeps moving.', 8000);
      await rotateGeminiToFreshTaskChat(target, { reason: 'unresponsive_after_retries' }).catch(() => {});
      return;
    }
    const clue = p.errorBanner
      ? ('Gemini displayed "' + p.errorBanner + '"')
      : (p.unansweredUserTail ? 'my last message/Packet is sitting at the bottom unanswered while Gemini is idle' : 'my last Packet/reply did not land in the chat');
    narrateHansSituation('stall_nudge_' + stallRecoveryAttempts, '🤔 I checked on Gemini because 24s+ passed with no activity, and I see that ' + clue + '. Sending recovery prompt #' + stallRecoveryAttempts + ' now to get us moving again.', 8000);
    if (!p.unansweredUserTail && _lastOutboundReply && (Date.now() - _lastOutboundReply.at) < 300000) {
      const omitNote = _lastOutboundReply.hadImages ? '\n\n[Hans Note: Re-sent without heavy screenshots to keep tab memory light.]' : '';
      await sendAdaptiveRecoveryMessage(target, _lastOutboundReply.message + omitNote, 'retry_outbound_' + stallRecoveryAttempts);
    } else {
      await sendAdaptiveRecoveryMessage(target, 'Continue from the message/Packet right above and carry the updated Active Master Plan Checklist (' + new Date().toISOString().slice(11, 19) + ').', 'retry_nudge_' + stallRecoveryAttempts);
    }
    return;
  }
  scheduleAdaptiveSituationCheck('watchdog_heartbeat', 16000);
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
      if (!/^https:\/\/gemini\.google\.com\/app\b/i.test(hintUrl)) return;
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
    if (info && info.status === 'loading') {
      if (!info.url) {
        hardReloadingTabId = tabId;
        narrateHansSituation('tab_refresh_loading', '🔄 I noticed the Gemini tab is refreshing — waiting for the conversation history to finish loading so I can inspect where we left off...', 6000);
      }
      return;
    }
    if (info && info.status === 'complete') {
      if (tab && tab.url) pointedChatTarget.url = tab.url;
      if (hardReloadingTabId === tabId) {
        hardReloadingTabId = 0;
        inspectAndResumeHydratedTab(tabId, 'tab_refresh').catch(() => {});
      }
    }
  };
  const onTabActivated = (activeInfo) => {
    if (!watchdogArmed || !pointedChatTarget || !activeInfo || activeInfo.tabId !== pointedChatTarget.tabId || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
    const actGen = watchdogStopGen;
    healTabBridgeAndProbe(activeInfo.tabId, pointedChatTarget.containerSelector || '')
      .then((p) => {
        if (!watchdogArmed || actGen !== watchdogStopGen || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
        if (p && p.ok && !p.streaming) wakeFromScreenEvent(activeInfo.tabId, p);
        scheduleAdaptiveSituationCheck('tab_activated', 1800);
      })
      .catch(() => {});
  };
  const onTabRemoved = (tabId) => {
    if (!watchdogArmed || !pointedChatTarget || tabId !== pointedChatTarget.tabId || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
    const rmGen = watchdogStopGen;
    chrome.tabs.query({ url: ['https://gemini.google.com/*'] }).then((gTabs) => {
      if (!watchdogArmed || rmGen !== watchdogStopGen || Boolean(Number(localStorage.getItem('rs_hans_user_stopped_at') || 0))) return;
      const found = (gTabs || []).find(t => t && t.id && /gemini\.google\.com\/app/i.test(t.url || '')) || (gTabs || [])[0];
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
  _screenListenersCleanup = () => {
    try { chrome.runtime.onMessage.removeListener(onDomMutationMsg); } catch (e) {}
    try { if (chrome.tabs && chrome.tabs.onUpdated) chrome.tabs.onUpdated.removeListener(onTabUpdated); } catch (e) {}
    try { if (chrome.tabs && chrome.tabs.onActivated) chrome.tabs.onActivated.removeListener(onTabActivated); } catch (e) {}
    try { if (chrome.tabs && chrome.tabs.onRemoved) chrome.tabs.onRemoved.removeListener(onTabRemoved); } catch (e) {}
    _screenListenersCleanup = null;
  };
}
  ensureStallWatchdog();

  window.HansIdeAutopilot = {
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
      const rec = (diag && typeof diag.buildDiagnosticReceipt === 'function') ? await diag.buildDiagnosticReceipt().catch(() => '') : '';
      const kBrief = await formatKnowledgeBrief(goal, 6, 5).catch(() => '');
      const planSec = planSt.all.length ? ('\n\n### Active Master Plan Checklist\n' + planSt.all.join('\n')) : '';
      return '@runestone Fresh chat handoff for RuneStone (Hans Standalone Extension IDE — ensure Task Mode).\nActive Focus: ' + goal + planSec + '\n\nLive receipt:\n\n' + rec + (kBrief ? ('\n\n' + kBrief) : '') + '\n\nContinue the Active Master Plan without redoing [x] steps (and when all steps reach [x], start a fresh strengthening pass over the same Master Plan). Request a fresh 📦 Packet for the next [/] or [ ] step first.';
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
      return { pointedChatTarget, watchdogArmed, lastGeminiTurnAt, geminiThreadTurns, lastActiveFocus, onStateChangeCb, _lastCompletedTurnHash, _lastOutboundReply };
    },
    _importHmrState: (s) => {
      if (!s) return;
      if (s.pointedChatTarget) pointedChatTarget = s.pointedChatTarget;
      if (s.lastActiveFocus) lastActiveFocus = s.lastActiveFocus;
      if (s.onStateChangeCb) onStateChangeCb = s.onStateChangeCb;
      if (s.lastGeminiTurnAt) lastGeminiTurnAt = s.lastGeminiTurnAt;
      if (typeof s.geminiThreadTurns === 'number') geminiThreadTurns = s.geminiThreadTurns;
      if (s._lastCompletedTurnHash) _lastCompletedTurnHash = s._lastCompletedTurnHash;
      if (s._lastOutboundReply) _lastOutboundReply = s._lastOutboundReply;
      if (s.watchdogArmed && !Number(localStorage.getItem('rs_hans_user_stopped_at') || 0)) { watchdogArmed = true; ensureStallWatchdog(); }
    },
    stopAll,
    getHansMasterSpec, planDevTask, applyVerifiedPatch, runPreparedDevTask,
    handleAutopilotTurn, resolvePendingPatch, startGeminiDevSession, sendUserChat
  };
})();
