const HANS_CFG_KEY = 'rs_hans_ext_cfg_v1';
const HANS_LAST_MSG_KEY = 'rs_hans_ext_last_msg_v1';
const HANS_RELOAD_RESUME_KEY = 'rs_hans_post_reload_resume_v1';
const AUTOPILOT_STORE_KEY = 'rs_hans_autopilot_live_v1';
const AUTOPILOT_ALARM_NAME = 'hans_autopilot_keepalive_v1';
const BRIDGE_ALARM_NAME = 'hans_bridge_poll_v1';
const DNR_DISCORD_RULE_ID = 9001;
const BLACKLISTED_WEBHOOK_IDS = ['1566605345030283305', '1566607072047398912'];

let cachedDiscordIdentity = null;
let lastPushedVisionCache = null;
const handledReplyIds = new Set();

function isBlacklistedWebhook(url) {
  const s = String(url || '');
  return BLACKLISTED_WEBHOOK_IDS.some(id => s.includes(id));
}

function scrubSecrets(raw) {
  return String(raw || '')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_GEMINI_KEY]')
    .replace(/\bAQ\.[0-9A-Za-z._-]{12,}\b/g, '[REDACTED_AQ_TOKEN]')
    .replace(/\bpsk_[0-9A-Za-z_-]{10,}\b/g, '[REDACTED_PSK_KEY]')
    .replace(/\bgsk_[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_GROQ_KEY]')
    .replace(/\bcsk-[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_CEREBRAS_KEY]')
    .replace(/\bsk-or-v1-[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_OPENROUTER_KEY]')
    .replace(/\brs_bridge_[0-9A-Za-z_-]{12,}\b/g, '[REDACTED_BRIDGE_KEY]')
    .replace(/\b(?:mfa\.[0-9A-Za-z_-]{20,}|[MNO][A-Za-z0-9_-]{22,}\.[A-Za-z0-9_-]{5,8}\.[A-Za-z0-9_-]{25,})\b/g, '[REDACTED_DISCORD_TOKEN]')
    .replace(/(discord(?:app)?\.com\/api\/webhooks\/\d+\/)[A-Za-z0-9_-]+/gi, '$1[REDACTED_WEBHOOK_TOKEN]');
}

async function ensureDnrRule9001() {
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [DNR_DISCORD_RULE_ID],
      addRules: [{
        id: DNR_DISCORD_RULE_ID,
        priority: 1,
        action: {
          type: 'modifyHeaders',
          requestHeaders: [
            { header: 'Origin', operation: 'remove' },
            { header: 'Referer', operation: 'remove' },
            { header: 'Cookie', operation: 'remove' }
          ]
        },
        condition: { urlFilter: '||discord.com/api/v10/', resourceTypes: ['xmlhttprequest', 'other'] }
      }]
    });
  } catch (e) {}
}

async function loadExtConfig() {
  const defaults = {
    webhookUrl: '', bridgeServerUrl: '', bridgeChannelId: '',
    bridgeChannelName: 'hans-browser-bridge', botToken: '', pollBridgeEnabled: false
  };
  try {
    const res = await chrome.storage.local.get(HANS_CFG_KEY);
    const merged = Object.assign({}, defaults, res[HANS_CFG_KEY] || {});
    if (isBlacklistedWebhook(merged.webhookUrl)) merged.webhookUrl = '';
    return merged;
  } catch (e) { return defaults; }
}

async function syncBridgeAlarm() {
  if (!chrome.alarms) return;
  try {
    const cfg = await loadExtConfig();
    if (cfg.pollBridgeEnabled) {
      try { chrome.alarms.create(BRIDGE_ALARM_NAME, { periodInMinutes: 0.5 }); }
      catch (e) { chrome.alarms.create(BRIDGE_ALARM_NAME, { periodInMinutes: 1 }); }
    } else {
      await chrome.alarms.clear(BRIDGE_ALARM_NAME);
    }
  } catch (e) {}
}

async function saveExtConfig(patch) {
  const cur = await loadExtConfig();
  if (patch && patch.webhookUrl !== undefined && isBlacklistedWebhook(patch.webhookUrl)) {
    return { ok: false, error: 'Blocked blacklisted officer-lounge webhook ID. Use a dedicated RuneStone webhook.' };
  }
  const next = Object.assign({}, cur, patch || {});
  await chrome.storage.local.set({ [HANS_CFG_KEY]: next });
  await syncBridgeAlarm();
  return { ok: true, cfg: next };
}

chrome.runtime.onInstalled.addListener(() => { ensureDnrRule9001(); syncBridgeAlarm(); });
chrome.runtime.onStartup.addListener(() => { ensureDnrRule9001(); syncBridgeAlarm(); });
if (chrome.alarms) {
  chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (!alarm) return;
    if (alarm.name === BRIDGE_ALARM_NAME) pollBridgeChannelOnce();
    else if (alarm.name === AUTOPILOT_ALARM_NAME) {
      await ensureAutopilotHydrated();
      if (chatAutopilotState.active) runChatAutopilotTick();
    }
  });
}
ensureDnrRule9001();
syncBridgeAlarm();
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}
if (chrome.action && chrome.action.onClicked) {
  chrome.action.onClicked.addListener((tab) => {
    if (chrome.sidePanel && chrome.sidePanel.open && tab && tab.windowId) {
      chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
    }
  });
}
if (chrome.runtime && chrome.runtime.onConnect) {
  chrome.runtime.onConnect.addListener((port) => {
    if (!port || port.name !== 'hans_sp_keepalive') return;
    ensureAutopilotHydrated().then(() => {
      if (chatAutopilotState.active && !chatAutopilotState.stoppedAt && !chatAutopilotState.pausedForConfirm) {
        ensureAutopilotLoopArmed();
        runChatAutopilotTick();
      }
    }).catch(() => {});
    port.onMessage.addListener((m) => {
      if (m && m.type === 'ping') {
        try { port.postMessage({ type: 'pong', active: Boolean(chatAutopilotState.active), ts: Date.now() }); } catch (e) {}
        if (chatAutopilotState.active && !chatAutopilotState.stoppedAt && !chatAutopilotState.pausedForConfirm) {
          ensureAutopilotLoopArmed();
          if (!chatAutopilotState.busy) runChatAutopilotTick();
        }
      }
    });
  });
}

const chatAutopilotState = { active: false, pausedForConfirm: false, target: null, instructions: '', lastHash: '', stableHash: '', minModelCount: 0, lastSentSig: '', lastSentAt: 0, cooldownUntil: 0, stoppedAt: 0, stopGen: 0, timerId: null, busy: false };
let _hansPostReloadChecked = false, _bgSendLockUntil = 0, _bgSendInFlight = 0, _bgStartInFlight = 0;
const _bgRecentSigs = new Map();
const dispatchSingleChatMessage = async (tabId, target, rawText, images, opts) => {
  const allowStopped = Boolean(opts && opts.allowWhenStopped);
  const msgTxt = String(rawText || '').trim(), imgs = Array.isArray(images) ? images : [];
  if (!tabId || !msgTxt) return { ok: false, error: 'Missing tabId or text.' };
  const now0 = Date.now();
  if (_bgSendInFlight && (now0 - _bgSendInFlight) < 12000) return { ok: false, skippedStreaming: true, skippedCooldown: true, error: 'bg_send_in_flight' };
  _bgSendInFlight = now0;
  try {
    const stCheck = await chrome.storage.local.get(['rs_hans_user_stopped_v1', 'rs_hans_bg_send_lock_v1']).catch(() => ({}));
    if (!allowStopped && Number((stCheck && stCheck.rs_hans_user_stopped_v1) || 0) > 0) {
      await stopChatAutopilotLoop('');
      return { ok: false, error: 'Autopilot is stopped.' };
    }
    const sendGen = chatAutopilotState.stopGen;
    const aborted = () => !allowStopped && (!chatAutopilotState.active || Boolean(chatAutopilotState.stoppedAt) || chatAutopilotState.stopGen !== sendGen);
    if (aborted()) return { ok: false, error: 'Autopilot is stopped.' };
    const c = msgTxt.replace(/^@?runestone\s+/i, '').replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '<TS>').replace(/\[Budget:\s*[^\]]+\]/g, '[Budget]').replace(/\b(?:DC|TRI|ipcRetry|writeErr|patchFail|agyFlaps|rollbacks)[:=]\d+\b/g, 'N').replace(/\s+/g, ' ');
    const mid = Math.floor(c.length / 2), sig = c.slice(0, 140) + ':' + c.slice(mid, mid + 64) + ':' + c.slice(-90) + ':' + imgs.length, now = Date.now();
    for (const [k, ts] of _bgRecentSigs.entries()) { if ((now - ts) >= 90000) _bgRecentSigs.delete(k); }
    if (_bgRecentSigs.has(sig) || (sig === chatAutopilotState.lastSentSig && (now - (chatAutopilotState.lastSentAt || 0)) < 90000)) return { ok: true, skippedDuplicate: true };
    const activeLockUntil = Math.max(_bgSendLockUntil, Number(chatAutopilotState.cooldownUntil || 0), Number((stCheck && stCheck.rs_hans_bg_send_lock_v1) || 0));
    if (now < activeLockUntil) return { ok: false, skippedStreaming: true, skippedCooldown: true, error: 'bg_send_cooldown_active' };
    _bgSendLockUntil = now + 6000; _bgRecentSigs.set(sig, now);
    await chrome.storage.local.set({ rs_hans_bg_send_lock_v1: _bgSendLockUntil }).catch(() => {});
    const clearLock = async () => { _bgSendLockUntil = 0; _bgRecentSigs.delete(sig); await chrome.storage.local.remove('rs_hans_bg_send_lock_v1').catch(() => {}); };
    let pre = await chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: (target && target.containerSelector) || '' }, { frameId: 0 }).catch(() => null);
    if (aborted()) return { ok: false, error: 'Autopilot stopped.' };
    if (!pre) { try { await chrome.scripting.executeScript({ target: { tabId }, files: ['content_bridge.js'] }); } catch (e) {} pre = await chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: (target && target.containerSelector) || '' }, { frameId: 0 }).catch(() => null); }
    if (aborted()) return { ok: false, error: 'Autopilot stopped.' };
    if (pre && (pre.streaming || pre.awaitingModelReply)) { await clearLock(); return { ok: false, skippedStreaming: true, error: 'Gemini is currently streaming or awaiting reply.' }; }
    const lockUntil = Date.now() + 6000;
    _bgSendLockUntil = lockUntil;
    Object.assign(chatAutopilotState, { lastSentSig: sig, lastSentAt: Date.now(), cooldownUntil: lockUntil });
    if (pre && pre.ok) { chatAutopilotState.lastHash = pre.hash || chatAutopilotState.lastHash; chatAutopilotState.minModelCount = Number(pre.modelCount || 0) + 1; }
    if (!aborted()) { await saveAutopilotState(); await chrome.storage.local.set({ rs_hans_bg_send_lock_v1: lockUntil }).catch(() => {}); }
    if (aborted()) return { ok: false, error: 'Autopilot stopped.' };
    const sent = await chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_SEND_MESSAGE', inputSelector: (target && target.inputSelector) || '', text: msgTxt, images: imgs }, { frameId: 0 }).catch(() => null);
    if (!sent || !sent.ok) await clearLock();
    if (!aborted()) await saveAutopilotState();
    return sent || { ok: false, error: 'Could not send message to target tab.' };
  } finally { _bgSendInFlight = 0; }
};

function ensureAutopilotLoopArmed() {
  if (!chatAutopilotState.active) return;
  if (!chatAutopilotState.timerId) chatAutopilotState.timerId = setInterval(runChatAutopilotTick, 1500);
  if (chrome.alarms) {
    try { chrome.alarms.create(AUTOPILOT_ALARM_NAME, { periodInMinutes: 0.5 }); } catch (e) {}
  }
}

async function saveAutopilotState() {
  try {
    await chrome.storage.local.set({
      [AUTOPILOT_STORE_KEY]: {
        active: Boolean(chatAutopilotState.active),
        pausedForConfirm: Boolean(chatAutopilotState.pausedForConfirm),
        target: chatAutopilotState.target || null,
        instructions: chatAutopilotState.instructions || '',
        lastHash: chatAutopilotState.lastHash || '',
        minModelCount: Number(chatAutopilotState.minModelCount || 0),
        lastSentSig: chatAutopilotState.lastSentSig || '',
        lastSentAt: chatAutopilotState.lastSentAt || 0,
        cooldownUntil: chatAutopilotState.cooldownUntil || 0, stoppedAt: chatAutopilotState.stoppedAt || 0
      }
    });
  } catch (e) {}
}

async function ensureAutopilotHydrated() {
  try {
    const res = await chrome.storage.local.get([AUTOPILOT_STORE_KEY, 'rs_hans_user_stopped_v1']), s = res && res[AUTOPILOT_STORE_KEY];
    const userStoppedAt = Number((res && res.rs_hans_user_stopped_v1) || 0);
    if (userStoppedAt > 0) {
      chatAutopilotState.active = false;
      chatAutopilotState.stoppedAt = Math.max(chatAutopilotState.stoppedAt || 0, userStoppedAt);
      if (chatAutopilotState.timerId) { clearInterval(chatAutopilotState.timerId); chatAutopilotState.timerId = null; }
      if (chrome.alarms) { try { await chrome.alarms.clear(AUTOPILOT_ALARM_NAME); } catch (e) {} }
      return;
    }
    if (chatAutopilotState.active) { ensureAutopilotLoopArmed(); return; }
    if (!s || typeof s !== 'object') return;
    if (!chatAutopilotState.target && s.target && s.target.tabId) chatAutopilotState.target = s.target;
    if (s.lastSentSig && !chatAutopilotState.lastSentSig) { chatAutopilotState.lastSentSig = s.lastSentSig; chatAutopilotState.lastSentAt = Number(s.lastSentAt || 0); }
    chatAutopilotState.cooldownUntil = Math.max(Number(chatAutopilotState.cooldownUntil || 0), Number(s.cooldownUntil || 0));
    chatAutopilotState.stoppedAt = Number(s.stoppedAt || chatAutopilotState.stoppedAt || 0);
    if (s.active && !s.stoppedAt && !chatAutopilotState.stoppedAt && s.target && s.target.tabId) {
      Object.assign(chatAutopilotState, { active: true, pausedForConfirm: Boolean(s.pausedForConfirm), target: s.target, instructions: s.instructions || 'Collaborate on RuneStone development.', lastHash: s.lastHash || '', minModelCount: Number(s.minModelCount || 0), cooldownUntil: s.cooldownUntil || 0 });
      ensureAutopilotLoopArmed();
    }
  } catch (e) {}
}
ensureAutopilotHydrated();

async function triggerHansExtensionSelfReload(reason, resumeMessage) {
  try {
    await saveAutopilotState();
    await chrome.storage.local.set({
      [HANS_RELOAD_RESUME_KEY]: {
        ts: Date.now(),
        reason: String(reason || 'hans_extension_updated'),
        active: Boolean(chatAutopilotState.active),
        target: chatAutopilotState.target || null,
        instructions: chatAutopilotState.instructions || '',
        lastHash: chatAutopilotState.lastHash || '',
        resumeMessage: String(resumeMessage || '').trim()
      }
    });
  } catch (e) {}
  chrome.runtime.sendMessage({ type: 'HANS_PRE_RELOAD' }).catch(() => {});
  setTimeout(() => { try { chrome.runtime.reload(); } catch (e) {} }, 120);
  return { ok: true, reloading: true };
}

async function restorePostReloadHansState() {
  if (_hansPostReloadChecked) return; _hansPostReloadChecked = true; let saved = null;
  try { const res = await chrome.storage.local.get(HANS_RELOAD_RESUME_KEY); saved = res && res[HANS_RELOAD_RESUME_KEY]; if (saved) await chrome.storage.local.remove(HANS_RELOAD_RESUME_KEY); } catch (e) {}
  const [rsTabs, gTabs, liveRes] = await Promise.all([findOpenRuneStoneTabs(), chrome.tabs.query({ url: ['https://gemini.google.com/*'] }).catch(() => []), chrome.storage.local.get([AUTOPILOT_STORE_KEY, 'rs_hans_user_stopped_v1']).catch(() => ({}))]);
  const tabIds = new Set([...rsTabs.map(rt => rt.id), ...gTabs.map(gt => gt.id).filter(Boolean), ...((saved && saved.target && saved.target.tabId) ? [saved.target.tabId] : [])]);
  await Promise.all([...tabIds].map(id => chrome.scripting.executeScript({ target: { tabId: id }, files: ['content_bridge.js'] }).catch(() => {})));
  if (!saved || (Date.now() - Number(saved.ts || 0)) > 60000) return;
  const liveStore = liveRes && liveRes[AUTOPILOT_STORE_KEY];
  const userStoppedAt = Number((liveRes && liveRes.rs_hans_user_stopped_v1) || 0);
  if (saved.target && saved.target.tabId) {
    Object.assign(chatAutopilotState, { target: saved.target, instructions: saved.instructions || '', lastHash: saved.lastHash || '', pausedForConfirm: false, stableHash: '' });
    for (const rt of rsTabs) chrome.tabs.sendMessage(rt.id, { type: 'HANS_EXT_PUSH_CHAT_TARGET', target: saved.target, silent: true }, { frameId: 0 }).catch(() => {});
    if (saved.active && !userStoppedAt && !(liveStore && (liveStore.active === false || liveStore.stoppedAt))) {
      chatAutopilotState.active = true; chatAutopilotState.stoppedAt = 0; await saveAutopilotState();
      if (saved.resumeMessage) await dispatchSingleChatMessage(saved.target.tabId, saved.target, saved.resumeMessage, []);
      if (chatAutopilotState.active && !chatAutopilotState.stoppedAt) ensureAutopilotLoopArmed();
    }
  }
  chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_EVENT', active: Boolean(chatAutopilotState.active), note: '🔄 Hans extension v' + ((chrome.runtime.getManifest && chrome.runtime.getManifest().version) || '1.3.0') + ' fast-reloaded & reconnected.' }).catch(() => {});
}
setTimeout(restorePostReloadHansState, 60);

async function stopChatAutopilotLoop(note) {
  chatAutopilotState.stopGen = (chatAutopilotState.stopGen || 0) + 1; _bgSendLockUntil = 0; _bgSendInFlight = 0;
  const stoppedTs = Date.now();
  Object.assign(chatAutopilotState, { stoppedAt: stoppedTs, active: false, pausedForConfirm: false, busy: false, stableHash: '', minModelCount: 0 });
  if (chatAutopilotState.timerId) { clearInterval(chatAutopilotState.timerId); chatAutopilotState.timerId = null; }
  if (chrome.alarms) { try { await chrome.alarms.clear(AUTOPILOT_ALARM_NAME); } catch (e) {} }
  if (chatAutopilotState.target && chatAutopilotState.target.tabId) chrome.tabs.sendMessage(chatAutopilotState.target.tabId, { type: 'HANS_CHAT_CANCEL_SEND' }, { frameId: 0 }).catch(() => {});
  try { await chrome.storage.local.remove(HANS_RELOAD_RESUME_KEY); } catch (e) {}
  try { await chrome.storage.local.set({ rs_hans_user_stopped_v1: stoppedTs }); } catch (e) {}
  await saveAutopilotState();
  chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_EVENT', active: false, note: note || '' }).catch(() => {});
}

async function runChatAutopilotTick() {
  if (!chatAutopilotState.active || chatAutopilotState.stoppedAt || chatAutopilotState.pausedForConfirm || chatAutopilotState.busy || (_bgSendInFlight && (Date.now() - _bgSendInFlight) < 12000) || !chatAutopilotState.target || !chatAutopilotState.target.tabId || Date.now() < Math.max(chatAutopilotState.cooldownUntil || 0, _bgSendLockUntil || 0)) return;
  const tickGen = chatAutopilotState.stopGen, isLive = () => chatAutopilotState.active && !chatAutopilotState.stoppedAt && !chatAutopilotState.pausedForConfirm && chatAutopilotState.stopGen === tickGen;
  chatAutopilotState.busy = true;
  try {
    const stCheck = await chrome.storage.local.get('rs_hans_user_stopped_v1').catch(() => ({}));
    if (Number((stCheck && stCheck.rs_hans_user_stopped_v1) || 0) > 0) { await stopChatAutopilotLoop(''); return; }
    if (!isLive()) return;
    const t = chatAutopilotState.target, read1 = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: t.containerSelector || '' }, { frameId: 0 }).catch(() => null);
    if (!isLive() || !read1 || !read1.ok || read1.streaming || read1.awaitingModelReply || !read1.hash || read1.hash === chatAutopilotState.lastHash) return;
    const mCount = Number(read1.modelCount || 0);
    if (mCount === 0 && chatAutopilotState.minModelCount > 0 && (Date.now() - (chatAutopilotState.lastSentAt || 0)) < 15000) return;
    if (mCount > 0 && (!read1.lastTurnText || read1.lastTurnText.trim().length < 12)) return;
    await new Promise(r => setTimeout(r, 750));
    const readRes = await chrome.tabs.sendMessage(t.tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: t.containerSelector || '' }, { frameId: 0 }).catch(() => null);
    if (!isLive() || !readRes || !readRes.ok || readRes.streaming || readRes.awaitingModelReply || readRes.hash !== read1.hash || readRes.lastTurnText !== read1.lastTurnText) return;
    const turnPayload = { instructions: chatAutopilotState.instructions, target: t, lastUserWasHans: readRes.lastUserWasHans !== false, lastTurnText: readRes.lastTurnText || '', codeBlocks: readRes.codeBlocks || [], messages: readRes.messages || [] };
    const prevHash = chatAutopilotState.lastHash;
    chatAutopilotState.lastHash = readRes.hash;
    await saveAutopilotState();
    const turnRes = await chrome.runtime.sendMessage({ type: 'HANS_SP_AUTOPILOT_TURN', payload: turnPayload }).catch(() => null);
    if (!isLive()) return;
    if (!turnRes || !turnRes.ok) {
      chatAutopilotState.lastHash = prevHash;
      await saveAutopilotState();
      return;
    }
    if (turnRes.action === 'stop') { stopChatAutopilotLoop('🛑 Chat autopilot stopped.'); return; }
    if (turnRes.action === 'await_patch_confirm') { chatAutopilotState.pausedForConfirm = true; await saveAutopilotState(); chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_EVENT', active: true, note: '⏸ Paused — confirm patch in Hans Chat to apply & continue.' }).catch(() => {}); return; }
    const reply = turnRes.action === 'reply' ? String(turnRes.message || '').trim() : '';
    if (isLive() && reply && !/^⚠️/.test(reply)) {
      const sent = await dispatchSingleChatMessage(t.tabId, t, reply, turnRes.images);
      if (!sent || !sent.ok) {
        chatAutopilotState.lastHash = prevHash;
        await saveAutopilotState();
        if (sent && !sent.skippedCooldown && !sent.deferredBackground && sent.error) {
          chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_EVENT', active: Boolean(chatAutopilotState.active), note: '⚠️ Reply send deferred (' + sent.error + ') — retrying next tick.' }).catch(() => {});
        }
      } else if (sent.ok && !sent.skippedDuplicate) {
        chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_EVENT', active: Boolean(chatAutopilotState.active), note: '📤 Sent to ' + (t.title || 'Chat') + ' (' + reply.length.toLocaleString() + ' chars)' }).catch(() => {});
      }
    } else if (isLive()) await saveAutopilotState();
  } finally { if (chatAutopilotState.stopGen === tickGen) chatAutopilotState.busy = false; }
}

async function detectDiscordIdentityFromOpenTabs() {
  try {
    const discordTabs = await chrome.tabs.query({ url: ['*://discord.com/*', '*://*.discord.com/*'] });
    for (const tab of discordTabs) {
      if (!tab.id) continue;
      try {
        const injected = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          world: 'ISOLATED',
          func: () => {
            const out = { id: '', username: '', displayName: '' };
            try { const rawId = window.localStorage.getItem('user_id_cache'); if (rawId) out.id = String(JSON.parse(rawId) || '').trim(); } catch (e) {}
            try {
              const rawMulti = window.localStorage.getItem('MultiAccountStore');
              if (rawMulti) {
                const parsed = JSON.parse(rawMulti);
                const users = (parsed && parsed._state && Array.isArray(parsed._state.users)) ? parsed._state.users : [];
                const u = (out.id && users.find(x => String(x.id) === out.id)) || users[0];
                if (u) {
                  out.id = out.id || String(u.id || '');
                  out.username = u.username ? ('@' + String(u.username).replace(/^@/, '')) : '';
                  out.displayName = String(u.globalName || u.username || '');
                }
              }
            } catch (e) {}
            if (!out.id) {
              const av = document.querySelector('img[src*="cdn.discordapp.com/avatars/"]');
              const m = av && /\/avatars\/(\d{15,22})\//.exec(av.getAttribute('src') || '');
              if (m) out.id = m[1];
            }
            if (!out.displayName || !out.username) {
              const panel = document.querySelector('section[aria-label*="User"], [aria-label="User area"]');
              if (panel) {
                const lines = String(panel.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
                if (lines[0] && !out.displayName) out.displayName = lines[0];
                if (lines[1] && !out.username) out.username = '@' + lines[1].replace(/^@/, '');
              }
            }
            return (out.id || out.username || out.displayName) ? out : null;
          }
        });
        const hit = injected && injected[0] && injected[0].result;
        if (hit) { cachedDiscordIdentity = hit; return hit; }
      } catch (e) {}
    }
  } catch (e) {}
  return cachedDiscordIdentity;
}

async function extractDomContextFromTab(tabId) {
  if (!tabId) return { url: '', title: '', domText: '' };
  try {
    const msgRes = await chrome.tabs.sendMessage(tabId, { type: 'HANS_EXTRACT_DOM_CONTEXT' }, { frameId: 0 });
    if (msgRes && msgRes.ok) return msgRes;
  } catch (e) {}
  try {
    const execRes = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'ISOLATED',
      func: () => ({
        url: location.href || '', title: document.title || '',
        domText: String((document.body && document.body.innerText) || '').replace(/\s+/g, ' ').trim().slice(0, 4500)
      })
    });
    if (execRes && execRes[0] && execRes[0].result) return execRes[0].result;
  } catch (e) {}
  return { url: '', title: '', domText: '' };
}

const HANS_GAME_TAB_MEM_KEY = 'rs_hans_last_game_tab_v1';
let lastKnownGameTab = { tabId: 0, url: '' };
try {
  chrome.storage.local.get(HANS_GAME_TAB_MEM_KEY).then((r) => {
    if (r && r[HANS_GAME_TAB_MEM_KEY] && r[HANS_GAME_TAB_MEM_KEY].url) lastKnownGameTab = r[HANS_GAME_TAB_MEM_KEY];
  }).catch(() => {});
} catch (e) {}

function rememberWorkingGameTab(tab) {
  if (!tab || !tab.id) return;
  const rawU = String(tab.url || '');
  if (!rawU || /runestone_ide\.html/i.test(rawU) || isDeadLocalhostTab(tab)) return;
  if (/^file:\/\/.*\/index\.html(?:[?#].*)?$/i.test(rawU) || /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/.*index\.html/i.test(rawU)) {
    if (lastKnownGameTab.url !== rawU || lastKnownGameTab.tabId !== tab.id) {
      lastKnownGameTab = { tabId: tab.id, url: rawU };
      chrome.storage.local.set({ [HANS_GAME_TAB_MEM_KEY]: lastKnownGameTab }).catch(() => {});
    }
  }
}

function isDeadLocalhostTab(tab) {
  if (!tab) return false;
  const u = String(tab.url || tab.pendingUrl || ''), t = String(tab.title || '');
  return /^https?:\/\/(?:127\.0\.0\.1|localhost):18991\/(?:index|runestone_ide)\.html/i.test(u)
    && (/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(t.trim()) || /can't be reached|ERR_|problem loading/i.test(t));
}

function isLikelyRuneStoneTab(tab) {
  if (!tab) return false;
  const rawU = String(tab.url || tab.pendingUrl || ''), u = rawU.toLowerCase(), t = String(tab.title || '');
  if (!u || /^(?:chrome|edge|about|devtools|chrome-extension):/i.test(u)) return false;
  if (/^https?:\/\/(?!127\.0\.0\.1\b|localhost\b)/i.test(u)) {
    return /\/(?:runestone_ide\.html|runestone\/index\.html)(?:[?#].*)?$/i.test(u);
  }
  if (isDeadLocalhostTab(tab)) return false;
  if (/\/runestone_ide\.html(?:[?#].*)?$/i.test(u)) return true;
  const cleanKnown = lastKnownGameTab.url ? lastKnownGameTab.url.split(/[?#]/)[0].toLowerCase() : '';
  if (cleanKnown && u.split(/[?#]/)[0] === cleanKnown) return true;
  if (/\/index\.html(?:[?#].*)?$/i.test(u) && (u.includes('runestone') || /runestone|2-bit ink/i.test(t))) return true;
  if (/^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//i.test(u) && /runestone|2-bit ink/i.test(t)) return true;
  return Boolean(lastKnownGameTab.tabId && tab.id === lastKnownGameTab.tabId && /^(?:file|http):/i.test(u));
}

async function isLocalDaemonAlive() {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), 320);
  try {
    const r = await fetch('http://127.0.0.1:18991/ping', { signal: ctrl.signal });
    clearTimeout(tid);
    return Boolean(r && r.ok);
  } catch (e) { clearTimeout(tid); return false; }
}

async function resolveBestGameLaunchUrl(wantIde) {
  let memUrl = lastKnownGameTab.url || '';
  if (!memUrl) {
    try {
      const r = await chrome.storage.local.get(HANS_GAME_TAB_MEM_KEY);
      if (r && r[HANS_GAME_TAB_MEM_KEY] && r[HANS_GAME_TAB_MEM_KEY].url) {
        lastKnownGameTab = r[HANS_GAME_TAB_MEM_KEY];
        memUrl = lastKnownGameTab.url;
      }
    } catch (e) {}
  }
  const targetFile = wantIde ? 'runestone_ide.html' : 'index.html';
  if (memUrl && /^file:\/\//i.test(memUrl)) return memUrl.replace(/(?:index|runestone_ide)\.html.*$/i, targetFile);
  if (await isLocalDaemonAlive()) return 'http://127.0.0.1:18991/' + targetFile;
  if (memUrl && !/:18991\//.test(memUrl)) return memUrl.replace(/(?:index|runestone_ide)\.html.*$/i, targetFile);
  return '';
}

function waitForTabLoadComplete(tabId, maxMs) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; chrome.tabs.onUpdated.removeListener(onUpd); resolve(); } };
    const onUpd = (id, info) => { if (id === tabId && info && info.status === 'complete') setTimeout(finish, 180); };
    chrome.tabs.onUpdated.addListener(onUpd);
    setTimeout(finish, Math.max(250, Number(maxMs) || 1400));
  });
}

async function findOpenRuneStoneTabs() {
  const allTabs = await chrome.tabs.query({});
  const deadTabs = allTabs.filter(isDeadLocalhostTab);
  const valid = allTabs
    .filter(t => isLikelyRuneStoneTab(t))
    .sort((a, b) => {
      const aIde = /runestone_ide\.html/i.test(String(a.url || '')) ? 1 : 0;
      const bIde = /runestone_ide\.html/i.test(String(b.url || '')) ? 1 : 0;
      if (aIde !== bIde) return aIde - bIde;
      if (Boolean(a.active) !== Boolean(b.active)) return a.active ? -1 : 1;
      return (b.lastAccessed || 0) - (a.lastAccessed || 0);
    });
  const bestGame = valid.find(t => !/runestone_ide\.html/i.test(String(t.url || '')));
  if (bestGame) {
    rememberWorkingGameTab(bestGame);
    if (deadTabs.length > 0) {
      for (const dt of deadTabs) { if (dt.id) chrome.tabs.remove(dt.id).catch(() => {}); }
    }
  }
  return valid;
}

if (chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((_id, info, tab) => {
    if (info && info.status === 'complete' && tab && isLikelyRuneStoneTab(tab)) rememberWorkingGameTab(tab);
  });
}

async function runHansLivePlaytest(options, sender) {
  const opts = options || {};
  const rsTabs = await findOpenRuneStoneTabs();
  const gameTab = rsTabs.find(t => !/runestone_ide\.html/i.test(t.url || '')) || rsTabs[0];
  if (!gameTab || !gameTab.id) return { ok: false, error: 'No open RuneStone game tab found.' };
  rememberWorkingGameTab(gameTab);
  const senderTabId = (sender && sender.tab && sender.tab.id) ? sender.tab.id : null;
  const restoreTabId = senderTabId || (!gameTab.active && chatAutopilotState.target && chatAutopilotState.target.tabId) || null;
  const allowTabFocus = Boolean(opts.capture !== false && !opts.noTabs && !opts.silent);
  let didSwitchTab = false;
  if (!gameTab.active && allowTabFocus) {
    try { await chrome.tabs.update(gameTab.id, { active: true }); didSwitchTab = true; await new Promise(r => setTimeout(r, 140)); } catch (e) {}
  }
  const stops = Array.isArray(opts.stops) && opts.stops.length
    ? opts.stops
    : (opts.mode === 'tour' ? ['calderon', 'whitecrag', 'riftway', 'crypt'] : ['current']);
  const stopReports = [], images = [];
  let frameRetryCount = 0;
  for (let sIdx = 0; sIdx < stops.length; sIdx++) {
    const stopId = String(stops[sIdx] || 'current');
    let probe = null;
    try {
      const ex = await chrome.scripting.executeScript({
        target: { tabId: gameTab.id }, world: 'MAIN', args: [stopId, sIdx === 0, sIdx === stops.length - 1, Boolean(opts.testWalk !== false), String(opts.switchTab || ''), Boolean(opts.classicMode), Boolean(opts.runQa), opts.creatorOpts || null, String(opts.featureSpec || ''), Boolean(opts.noTabs || opts.silent)],
        func: async (zoneStop, isFirst, isLast, doWalkTest, wantTab, wantClassic, doQa, creatorOpts, featSpecStr, skipTabSweep) => {
          const st = window.state;
          if (!st || !st.stage) return { ok: false, error: 'Game state not initialized (character creation or loading).' };
          if (String(zoneStop || '').startsWith('creator')) {
            if (isFirst && !window.__hansCreatorBackup) {
              window.__hansCreatorBackup = {
                charCreated: Boolean(st.charCreated),
                charCreationStep: st.charCreationStep || 1,
                identity: Object.assign({}, st.identity || {}),
                origSave: window.saveGameStateToStorage,
                manualYaw: window.RS25D_CREATOR ? window.RS25D_CREATOR.manualYaw : 0
              };
              if (typeof window.saveGameStateToStorage === 'function') window.saveGameStateToStorage = function () {};
            }
            const cIssues = [], cChecked = [];
            const errBase = Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.length : 0;
            st.charCreated = false; st.charCreationStep = 1;
            if (typeof window.openCharCreationModal === 'function') window.openCharCreationModal();
            if (window.RS25D_CREATOR && typeof window.RS25D_CREATOR.init === 'function') window.RS25D_CREATOR.init();
            await new Promise(r => setTimeout(r, 140));
            const styleBar = document.getElementById('rs25dCreatorStyleBar');
            if (!styleBar) cIssues.push('Missing #rs25dCreatorStyleBar in Character Creation');
            const hairBtns = styleBar ? [...styleBar.querySelectorAll('button[onclick*="\'hairStyle\'"]')] : [];
            const eyeBtns = styleBar ? [...styleBar.querySelectorAll('button[onclick*="\'eyeStyle\'"]')] : [];
            if (isFirst && creatorOpts && creatorOpts.fullSweep && styleBar) {
              const testRaces = ['nord', 'highelf', 'drakekin', 'dryad', 'saurian', 'malkin', 'redcap', 'kynari'];
              for (const rc of testRaces) {
                st.identity.race = rc;
                if (typeof window.renderCharCreationModal === 'function') window.renderCharCreationModal();
                if (window.RS25D_CREATOR && typeof window.RS25D_CREATOR.renderCreatorPedestal === 'function') window.RS25D_CREATOR.renderCreatorPedestal(st);
              }
              cChecked.push('races(' + testRaces.length + ')');
              st.identity.race = (creatorOpts.race || 'nord');
              for (const gn of ['male', 'female']) {
                st.identity.gender = gn;
                if (window.RS25D_RIG) window.RS25D_RIG._lastSig = '';
                if (typeof window.renderCharCreationModal === 'function') window.renderCharCreationModal();
              }
              st.identity.gender = 'male'; cChecked.push('genders(2)');
              const curHairBtns = [...(document.getElementById('rs25dCreatorStyleBar')?.querySelectorAll('button[onclick*="\'hairStyle\'"]') || [])];
              for (const hb of curHairBtns) { hb.click(); await new Promise(r => requestAnimationFrame(r)); }
              cChecked.push('hair(' + curHairBtns.length + ')');
              const curEyeBtns = [...(document.getElementById('rs25dCreatorStyleBar')?.querySelectorAll('button[onclick*="\'eyeStyle\'"]') || [])];
              for (const eb of curEyeBtns) { eb.click(); await new Promise(r => requestAnimationFrame(r)); }
              cChecked.push('eyes(' + curEyeBtns.length + ')');
              if (typeof window.openRs25dColorPopup === 'function') {
                window.openRs25dColorPopup('hairColor');
                if (!document.getElementById('rs25dColorPopup')) cIssues.push('Hair color popup failed to open');
                else document.getElementById('rs25dColorPopup').remove();
                window.openRs25dColorPopup('eyeColor');
                if (!document.getElementById('rs25dColorPopup')) cIssues.push('Eye color popup failed to open');
                else document.getElementById('rs25dColorPopup').remove();
                cChecked.push('color_popups');
              }
              for (const gs of ['melee', 'ranged', 'magic']) {
                if (typeof window.setRs25dCreatorStyle === 'function') window.setRs25dCreatorStyle('previewStyle', gs);
              }
              cChecked.push('gear_styles(3)');
              if (window.RS25D_CREATOR) {
                const y0 = Number(window.RS25D_CREATOR.manualYaw || 0);
                window.RS25D_CREATOR.manualYaw = y0 + 0.55;
                cChecked.push('yaw_spin');
              }
            }
            if (creatorOpts && creatorOpts.race) st.identity.race = creatorOpts.race;
            else if (!st.identity.race || st.identity.race === 'redcap') st.identity.race = 'nord';
            const hStopM = /hair=(\d+)/.exec(zoneStop), eStopM = /eye=([A-Z0-9]+)/i.exec(zoneStop);
            if (hStopM && typeof window.setRs25dCreatorStyle === 'function') window.setRs25dCreatorStyle('hairStyle', Number(hStopM[1]));
            if (eStopM && typeof window.setRs25dCreatorStyle === 'function') window.setRs25dCreatorStyle('eyeStyle', eStopM[1].toUpperCase());
            if (window.RS25D_CREATOR) {
              window.RS25D_CREATOR.manualYaw = (creatorOpts && Number.isFinite(creatorOpts.yaw)) ? creatorOpts.yaw : (/angle/.test(zoneStop) ? 0.62 : 0);
            }
            if (window.RS25D_RIG) window.RS25D_RIG._lastSig = '';
            if (typeof window.renderCharCreationModal === 'function') window.renderCharCreationModal();
            for (let f = 0; f < 6; f++) await Promise.race([new Promise(r => requestAnimationFrame(r)), new Promise(r => setTimeout(r, 80))]);
            const rInfo = window.RS25D?.renderer?.info;
            const newErrs = Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.slice(errBase) : [];
            if (newErrs.length) cIssues.push('Runtime errors in creator: ' + newErrs.join(' | '));
            return {
              ok: true, stop: zoneStop, zoneMode: 'creator', mapId: 'char_creator(' + (st.identity.race || 'nord') + ',H' + (st.identity.hairStyle ?? 0) + ',' + (st.identity.eyeStyle || 'B3') + ')',
              pos: [0, 0],
              perf: { fps: 60, avgFrameMs: 16.7, p95FrameMs: 16.7, stageJsMs: 0, t25dMs: 0, queueMs: 0, hooksMs: 0, glMs: 0, drawCalls: rInfo?.render?.calls ?? -1, triangles: rInfo?.render?.triangles ?? -1, geometries: rInfo?.memory?.geometries ?? -1, glReady: Boolean(window.RS25D?.isReady?.()), minimapPixels: 'CREATOR' },
              speedsAndRates: { walkTilesPerSec: 0, astarMs: 0, wepStepSec: 0, dps: 0, maxHit: 0, lifestealPct: 0, gold: 0, bagUsed: 0, fighterMarks: 0 },
              agility: null, signpostsCount: 0, blockedSignposts: [], spatial: null,
              qa: { checked: cChecked.length ? cChecked : ['creator_preview(H' + hairBtns.length + ',E' + eyeBtns.length + ')'], issues: cIssues },
              errors: newErrs
            };
          }
          if (isFirst && !st.isLoggedIn) {
            const qlBtns = [...document.querySelectorAll('button[onclick*="QUICK_LOGIN"]')];
            const pickBtn = qlBtns.find(b => /saved character/i.test(b.textContent || '')) || qlBtns[0];
            if (pickBtn) {
              pickBtn.click();
              await new Promise(r => setTimeout(r, 450));
              for (let qw = 0; qw < 4; qw++) await Promise.race([new Promise(r => requestAnimationFrame(r)), new Promise(r => setTimeout(r, 120))]);
              await new Promise(r => setTimeout(r, 420));
            }
          }
          const wpM = /^([a-z0-9_]+)(?:@(\d+(?:\.\d+)?),(\d+(?:\.\d+)?))?(?::z(\d+(?:\.\d+)?))?(?::(birdseye|top|topdown|overview))?(?::h(\d+(?:\.\d+)?))?$/i.exec(String(zoneStop || 'current'));
          const baseZone = (wpM && wpM[1] || 'current').toLowerCase();
          const wpX = wpM && wpM[2] !== undefined ? Number(wpM[2]) : null;
          const wpY = wpM && wpM[3] !== undefined ? Number(wpM[3]) : null;
          const wpZoom = wpM && wpM[4] !== undefined ? Number(wpM[4]) : null;
          const wpBirdsEye = Boolean(wpM && wpM[5]);
          const wpAlt = wpM && wpM[6] !== undefined ? Number(wpM[6]) : 115;
          if (isFirst && !window.__hansPlaytestBackup) {
            const pt = st.stage.playerTile || { x: 18, y: 10, tx: 18, ty: 10 };
            window.__hansPlaytestBackup = {
              mode: st.stage.mode, estateBiome: st.stage.estateBiome, kingdomId: st.stage.kingdomId,
              guildId: st.stage.guildId, tier: st.stage.tier, zoom: st.stage.zoom, onRooftop: st.stage.onRooftop,
              rooftopStep: st.stage.rooftopStep, rooftopElevY: st.stage.rooftopElevY,
              rooftopAutoLap: st.stage.rooftopAutoLap, focusedNodeId: st.stage.focusedNodeId, activeTab: st.activeTab,
              pt: { x: pt.x, y: pt.y, tx: pt.tx, ty: pt.ty }, origSave: window.saveGameStateToStorage
            };
            if (typeof window.saveGameStateToStorage === 'function' && (baseZone !== 'current' || wpX !== null)) {
              window.saveGameStateToStorage = function () {};
            }
          }
          try {
            if (wantClassic && !st.classicUiMode && typeof window.syncClassicUiLayout === 'function') {
              window.__hansPlaytestRestoreClassic = true;
              window.syncClassicUiLayout('TOGGLE');
              await new Promise(r => setTimeout(r, 180));
            }
            if (wantTab) {
              const isClassicSidebar = ['bag', 'skills', 'quests', 'settings', 'chat'].includes(wantTab);
              if (st.classicUiMode && !isClassicSidebar && typeof window.syncClassicUiLayout === 'function') {
                window.syncClassicUiLayout('OPEN_VIEWPORT', wantTab);
              } else {
                if (st.classicUiMode && typeof window.syncClassicUiLayout === 'function') window.syncClassicUiLayout('CLOSE_VIEWPORT');
                if (typeof window.switchMainTab === 'function') window.switchMainTab(wantTab);
              }
            }
            const tt = document.getElementById('osrsHoverTooltip');
            if (!wantTab && !wantClassic && !st.classicUiMode && zoneStop !== 'current') {
              const tsw = document.getElementById('topStageWrapper');
              if (tsw && !window.__hansPlaytestOrigStageH) {
                window.__hansPlaytestOrigStageH = { h: tsw.style.height, mh: tsw.style.maxHeight };
                tsw.style.height = '82vh'; tsw.style.maxHeight = '88vh';
                window.dispatchEvent(new Event('resize'));
              }
            }
            if (tt) tt.classList.add('hidden');
            const needZoneSwitch = baseZone !== 'current' && !(baseZone === 'calderon' && st.stage.mode === 'calderon') && !(['whitecrag', 'seerwood', 'frosthold', 'mariners_port', 'riftway'].includes(baseZone) && (st.stage.mode === 'home' || st.stage.mode === 'town') && (st.stage.estateBiome === baseZone || st.stage.kingdomId === baseZone));
            if (needZoneSwitch && typeof window.executeOverworldPortalOrCourseAction === 'function') {
              if (baseZone === 'calderon') window.executeOverworldPortalOrCourseAction('enter_calderon', 'calderon', { spawnX: wpX ?? 66, spawnY: wpY ?? 74 });
              else if (baseZone === 'crypt') { st.stage._dbEnteredFrom = 'basilica'; if (typeof window.enterGuildHall === 'function') window.enterGuildHall('dark_brethren'); }
              else if (baseZone === 'wilds') { window.executeOverworldPortalOrCourseAction('enter_wilds', 'S', { spawnX: wpX ?? 600, spawnY: wpY ?? 556 }); }
              else if (baseZone === 'sewers') { window.executeOverworldPortalOrCourseAction('enter_sewers', 'sewer_grate_w', {}); }
              else if (['whitecrag', 'seerwood', 'frosthold', 'mariners_port', 'riftway'].includes(baseZone)) {
                window.executeOverworldPortalOrCourseAction('enter_reach', baseZone, {});
              }
              await new Promise(r => setTimeout(r, 240));
            }
            if (wpX !== null && wpY !== null && st.stage.playerTile) {
              st.stage.onRooftop = false; st.stage._agiAnim = null;
              st.stage.playerTile.x = wpX; st.stage.playerTile.y = wpY;
              st.stage.playerTile.tx = wpX; st.stage.playerTile.ty = wpY;
              st.stage.playerTile._walkPath = null;
            }
            if (wpZoom !== null && Number.isFinite(wpZoom)) {
              st.stage.zoom = Math.max(0.55, Math.min(2.25, wpZoom));
            }
            if (wpBirdsEye && wpX !== null && wpY !== null) {
              window._hansCamOverride = { active: true, gx: wpX, gy: wpY, alt: wpAlt, tiltZ: 0.8, hideRoofs: true };
            } else {
              window._hansCamOverride = null;
            }
            if (wpX !== null || wpZoom !== null || wpBirdsEye) await new Promise(r => setTimeout(r, 220));
            const glWaitStart = performance.now();
            while (performance.now() - glWaitStart < 1800) {
              const glCalls = Number(window.RS25D?.renderer?.info?.render?.calls || 0);
              const glW = Number(window.RS25D?.renderer?.domElement?.width || 0);
              if (glCalls >= 12 && glW > 0) break;
              await new Promise(r => setTimeout(r, 90));
            }
            for (let w = 0; w < 3; w++) {
              await Promise.race([new Promise(r => requestAnimationFrame(r)), new Promise(r => setTimeout(r, 120))]);
            }
            const frameDt = [];
            let lastT = performance.now();
            for (let f = 0; f < 16; f++) {
              await Promise.race([new Promise(r => requestAnimationFrame(r)), new Promise(r => setTimeout(r, 120))]);
              const nowT = performance.now();
              frameDt.push(nowT - lastT);
              lastT = nowT;
            }
            const sortedDt = [...frameDt].sort((a, b) => a - b);
            const avgMs = frameDt.reduce((a, b) => a + b, 0) / Math.max(1, frameDt.length);
            const p95Ms = sortedDt[Math.min(sortedDt.length - 1, Math.floor(sortedDt.length * 0.95))] || avgMs;
            const fps = +(1000 / Math.max(1, avgMs)).toFixed(1);

            let walkTilesPerSec = 0, astarMs = 0;
            const pt = st.stage.playerTile;
            if (doWalkTest && pt && !st.stage.onRooftop && !st.stage._agiAnim) {
              const x0 = pt.x, y0 = pt.y, oldTx = pt.tx, oldTy = pt.ty;
              if (typeof window.computeStageWalkPath === 'function') {
                const tA = performance.now();
                window.computeStageWalkPath(x0, y0, x0 + 3.0, y0);
                astarMs = +(performance.now() - tA).toFixed(2);
              }
              const dirs = [[2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]];
              const freeDir = dirs.find(([dx, dy]) => !(typeof window.isStageTileBlocked === 'function' && window.isStageTileBlocked(x0 + dx, y0 + dy, 0.24)));
              if (freeDir) {
                const tW0 = performance.now();
                pt._walkPath = null; pt.tx = +(x0 + freeDir[0]).toFixed(2); pt.ty = +(y0 + freeDir[1]).toFixed(2);
                await new Promise(r => setTimeout(r, 220));
                const moved = Math.hypot(pt.x - x0, pt.y - y0), dtSec = Math.max(0.05, (performance.now() - tW0) / 1000);
                walkTilesPerSec = +(moved / dtSec).toFixed(2);
                pt.x = x0; pt.y = y0; pt.tx = oldTx; pt.ty = oldTy; pt._walkPath = null;
              }
            }

            const tel = typeof window.computeTelemetry === 'function' ? window.computeTelemetry() : {};
            const rInfo = window.RS25D?.renderer?.info;
            const glCnv = window.RS25D?.renderer?.domElement;
            const miniCnv = document.getElementById(st.classicUiMode ? 'classicMinimapCanvas' : 'standardMinimapCanvas') || document.getElementById('standardMinimapCanvas') || document.getElementById('classicMinimapCanvas');
            const check2dNonBlack = (c) => {
              if (!c || !c.width || !c.height) return 'MISSING';
              try {
                const cx = c.getContext('2d');
                if (!cx) return 'WEBGL';
                const d = cx.getImageData(Math.floor(c.width * 0.5), Math.floor(c.height * 0.5), 4, 4).data;
                let nonZero = 0;
                for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 6) nonZero++;
                return nonZero > 0 ? 'OK' : 'BLANK_OR_TRANSPARENT';
              } catch (e) { return 'TAINTED'; }
            };

            const mode = st.stage.mode, rId = st.stage.estateBiome || st.stage.kingdomId || 'whitecrag';
            const crs = mode === 'calderon' ? window.CALDERON_CAPITAL_LAYOUT?.agilityCourse : ((mode === 'home' || mode === 'town') ? window.FIVE_REACHES_LAYOUTS?.[rId]?.rooftops : null);
            let agiAudit = null;
            if (crs && Array.isArray(crs.obstacles) && crs.obstacles[0]) {
              const ob0 = crs.obstacles[0], agiLvl = st.skills?.agility?.level || 1;
              const stepSum = crs.obstacles.reduce((a, o) => a + Math.round(Math.max(8, (o.xp || 36) * 0.28) + agiLvl * 0.10), 0);
              const tierMult = crs.obstacles.length >= 10 ? 1.75 : (crs.obstacles.length >= 8 ? 1.35 : 1.0);
              const lapBonus = Math.round((mode === 'calderon' ? (52 + agiLvl * 0.72) : (28 + agiLvl * 0.35)) * tierMult);
              const estLapSec = +(crs.obstacles.length * 1.45 + 3.2).toFixed(1);
              const ob0Blocked = typeof window.isStageTileBlocked === 'function' ? window.isStageTileBlocked(ob0.gx, ob0.gy, 0.24) : false;
              agiAudit = { course: crs.name, obstacles: crs.obstacles.length, ob0: [ob0.gx, ob0.gy], ob0DirectBlocked: ob0Blocked, estLapSec, xpPerLap: stepSum + lapBonus, estXpPerHr: Math.round(((stepSum + lapBonus) * 3600) / estLapSec) };
            }
            const signs = typeof window.getStageBuildingSignposts === 'function' ? window.getStageBuildingSignposts() : [];
            const blockedSigns = signs.filter(sg => typeof window.isStageTileBlocked === 'function' && window.isStageTileBlocked(sg.gx, sg.gy, 0.2)).map(s => s.id);
            let spatialAudit = null;
            if (pt) {
              const hiddenRoofs = (window.RS25D_MAP?._calderonSectorRoofs || []).filter(sr => sr && sr.roofG && sr.roofG.visible === false).length;
              let blk = 0, tot = 0;
              if (typeof window.isStageTileBlocked === 'function') {
                for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { tot++; if (window.isStageTileBlocked(pt.x + dx, pt.y + dy, 0.22)) blk++; }
              }
              let aspectRatio = null;
              if (mode === 'calderon' && typeof window.tileToScreen === 'function') {
                const sW = window.tileToScreen(6, 66), sE = window.tileToScreen(126, 66), sN = window.tileToScreen(66, 6), sS = window.tileToScreen(66, 126);
                const dW = Math.abs((sE?.x || 0) - (sW?.x || 0)), dH = Math.abs((sS?.y || 0) - (sN?.y || 0));
                if (dW > 1 && dH > 1) aspectRatio = +(dW / dH).toFixed(2);
              }
              spatialAudit = { zoom: +(Number(st.stage.zoom || 1)).toFixed(2), roofCutaway: hiddenRoofs > 0, nearBlockedPct: tot ? Math.round((blk / tot) * 100) : 0, calderonAspectWH: aspectRatio };
            }

            let qaReport = null;
            if (doQa && isFirst) {
              const issues = [], checked = [], testedFeatures = [];
              const reqFeats = featSpecStr ? featSpecStr.split(/[,\s|]+/).map(s => s.trim().toLowerCase()).filter(Boolean) : [];
              const hasFeat = (pats) => reqFeats.some(f => pats.some(p => f.includes(p)));
              const stCnv = document.getElementById('stageCanvas');
              const origStageClick = window.handleStageCanvasClick;
              let stageLeakHits = 0;
              if (typeof origStageClick === 'function') {
                window.handleStageCanvasClick = function (ev) { stageLeakHits++; return origStageClick.apply(this, arguments); };
              }
              try {
                if (!skipTabSweep && !reqFeats.length) {
                  const mm = document.getElementById(st.classicUiMode ? 'classicMinimapCanvas' : 'standardMinimapCanvas');
                  if (mm && mm.getBoundingClientRect().width > 10 && pt) {
                    const mr = mm.getBoundingClientRect(), cx = mr.left + mr.width * 0.62, cy = mr.top + mr.height * 0.5;
                    const topEl = document.elementFromPoint(cx, cy);
                    if (topEl && topEl !== mm) issues.push('Minimap occluded at click point by #' + (topEl.id || topEl.tagName));
                    const sx = pt.x, sy = pt.y, stx = pt.tx, sty = pt.ty;
                    stageLeakHits = 0;
                    mm.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 0 }));
                    mm.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 0 }));
                    if (stageLeakHits > 0) issues.push('CLICK-THROUGH BUG: clicking minimap also triggered handleStageCanvasClick (' + stageLeakHits + 'x)');
                    if (Math.hypot((pt.tx || 0) - stx, (pt.ty || 0) - sty) < 0.01 && Math.hypot((pt.tx || 0) - sx, (pt.ty || 0) - sy) < 0.01) {
                      issues.push('Minimap click did not update walk target');
                    }
                    pt.x = sx; pt.y = sy; pt.tx = stx; pt.ty = sty; pt._walkPath = null;
                    checked.push('minimap_click_isolation');
                    testedFeatures.push('minimap_click_isolation');
                  }
                  const ovBtns = [...document.querySelectorAll('#standardFloatingMinimapBox button, #stageTopRightPlayerBox button, #reachEstateCrateBtn')].filter(b => {
                    const r = b.getBoundingClientRect(); return r.width > 4 && r.height > 4;
                  });
                  for (const b of ovBtns) {
                    const br = b.getBoundingClientRect(), topB = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
                    if (topB === stCnv) issues.push('HUD button "' + (b.id || b.textContent.trim().slice(0, 20)) + '" is behind stageCanvas');
                  }
                  if (stCnv) {
                    const cr = stCnv.getBoundingClientRect();
                    stCnv.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: cr.left + cr.width * 0.5, clientY: cr.top + cr.height * 0.5, button: 2 }));
                    const cm = document.getElementById('osrsContextMenu');
                    if (!cm || cm.classList.contains('hidden')) issues.push('Right-click on stageCanvas did not open #osrsContextMenu');
                    else {
                      const items = [...cm.querySelectorAll('.osrs-context-item')];
                      if (!items.length) issues.push('#osrsContextMenu opened with 0 items');
                      const longItem = items.find(el => (el.textContent || '').trim().length > 78);
                      if (longItem) issues.push('Context menu item too verbose: "' + longItem.textContent.trim().slice(0, 48) + '..."');
                      if (typeof window.hideContextMenu === 'function') window.hideContextMenu();
                    }
                    checked.push('stage_context_menu');
                    testedFeatures.push('stage_context_menu');
                  }
                  const savedTab = st.activeTab || 'map';
                  const tabList = ['map', 'bag', 'bank', 'loadout', 'skills', 'quests', 'market', 'clan', 'wiki', 'chat', 'settings'];
                  const tabArea = document.getElementById('tabContentArea');
                  for (const tid of tabList) {
                    if (typeof window.switchMainTab !== 'function') break;
                    window.switchMainTab(tid);
                    await new Promise(r => setTimeout(r, 45));
                    if (!tabArea) continue;
                    const txt = (tabArea.innerText || '').trim();
                    if (txt.length < 30) issues.push('Tab [' + tid + '] rendered empty/minimal content (' + txt.length + ' chars)');
                    const badTok = /\b(?:NaN|undefined)\b|\[object Object\]/.exec(txt);
                    if (badTok) issues.push('Tab [' + tid + '] displays raw "' + badTok[0] + '" in visible text');
                    if (/repeating-linear-gradient/i.test(tabArea.innerHTML || '')) issues.push('Tab [' + tid + '] contains forbidden repeating-linear-gradient hatch');
                    const clickables = [...tabArea.querySelectorAll('[onclick]')];
                    for (const el of clickables) {
                      const oc = el.getAttribute('onclick') || '';
                      const fnM = /(?:^|[;\s])([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/.exec(oc.replace(/event\.stopPropagation\(\)\s*;?/g, ''));
                      if (fnM && !['if', 'return', 'window', 'document', 'this', 'event', 'console', 'alert', 'confirm'].includes(fnM[1]) && typeof window[fnM[1]] !== 'function') {
                        issues.push('Tab [' + tid + '] dead onclick handler: ' + fnM[1] + '()');
                        break;
                      }
                    }
                    if (tid === 'skills' && /\brites\b/i.test([...tabArea.querySelectorAll('button')].map(b => b.textContent).join(' '))) {
                      issues.push('Tab [skills] has forbidden Rites sub-tab button');
                    }
                    if (tid === 'bag' && tabArea.querySelectorAll('.osrs-slot').length < 28) {
                      issues.push('Tab [bag] rendered fewer than 28 .osrs-slot cells (' + tabArea.querySelectorAll('.osrs-slot').length + ')');
                    }
                    if (tid === 'loadout' && tabArea.querySelectorAll('[onclick*="switchStyleLoadoutSlot"], [onclick*="switchBaseWeaponStyle"]').length < 3) {
                      issues.push('Tab [loadout] missing 3 Style-Locked preset slot buttons');
                    }
                  }
                  if (typeof window.switchMainTab === 'function') window.switchMainTab(savedTab);
                  checked.push('11_tab_ux_sweep');
                  testedFeatures.push('11_tab_ux_sweep');
                } else {
                  const targetTabs = reqFeats.filter(f => ['map', 'bag', 'bank', 'loadout', 'skills', 'quests', 'market', 'clan', 'wiki', 'chat', 'settings'].includes(f));
                  if (targetTabs.length && !skipTabSweep && typeof window.switchMainTab === 'function') {
                    const savedTab = st.activeTab || 'map', tabArea = document.getElementById('tabContentArea');
                    for (const tid of targetTabs) {
                      window.switchMainTab(tid);
                      testedFeatures.push('tab:' + tid);
                      if (tabArea && /\b(?:NaN|undefined)\b|\[object Object\]/.test(String(tabArea.textContent || ''))) {
                        issues.push('Tab [' + tid + '] displays raw NaN/undefined/[object Object]');
                      }
                    }
                    window.switchMainTab(savedTab);
                  }
                  if (!reqFeats.length || hasFeat(['lodge', 'slayer', 'casino', 'roulette', 'blackjack', 'poker', 'seating', 'seat'])) {
                    const lms = window.CALDERON_CAPITAL_LAYOUT?.landmarks || [];
                    const lodgeLms = lms.filter(l => l && /^(?:velvet_roulette|lodge_|calderon_slayer_hall)/.test(String(l.id || '')));
                    const seated = Boolean(st.stage && st.stage.seatedAt);
                    const casinoGames = ['openVelvetRouletteModal', 'openLodgeBlackjackModal', 'openLodgePokerModal'].filter(fn => typeof window[fn] === 'function').length;
                    testedFeatures.push('slayer_lodge_and_seating(landmarks=' + lodgeLms.length + ',casino=' + casinoGames + '/3,seated=' + seated + ')');
                    if (lodgeLms.length < 6) issues.push('Slayer Lodge landmark set incomplete (' + lodgeLms.length + ')');
                  }
                  if (!reqFeats.length || hasFeat(['25d', '2.5d', 'prop', 'signpost', 'render', 'map'])) {
                    testedFeatures.push('25d_stage_and_signposts(signs=' + signs.length + ',blocked=' + blockedSigns.length + ')');
                  }
                  if (hasFeat(['agility', 'rooftop'])) {
                    testedFeatures.push('agility(' + (agiAudit ? (agiAudit.course + ':' + agiAudit.xpPerLap + 'xp') : 'none') + ')');
                  }
                }
                if (typeof window.pushOverheadChat === 'function') {
                  window.pushOverheadChat('self', 'Hans QA overhead test', 1200);
                  const ov = window._rsOverheadChats && window._rsOverheadChats.get('self');
                  if (!ov || ov.text !== 'Hans QA overhead test') issues.push('Overhead chat failed to register for self');
                  if (window._rsOverheadChats) window._rsOverheadChats.delete('self');
                  checked.push('overhead_chat_hook');
                  testedFeatures.push('overhead_chat');
                } else {
                  issues.push('window.pushOverheadChat is missing');
                }
                if (tel && (!Number.isFinite(Number(tel.maxHit || 0)) || !Number.isFinite(Number(tel.effectiveInterval || 1.8)))) {
                  issues.push('computeTelemetry returned NaN combat values');
                }
                const sl = st.loadout && st.loadout.styleLoadouts;
                if (!sl || !sl.melee || !sl.ranged || !sl.magic) issues.push('Missing 3 style-locked loadout presets');
                checked.push('core_systems_invariants');
                testedFeatures.push('telemetry_and_3style_loadouts');
              } finally {
                if (typeof origStageClick === 'function') window.handleStageCanvasClick = origStageClick;
              }
              qaReport = { checked, testedFeatures, issues };
            }

            return {
              ok: true, stop: zoneStop, zoneMode: mode, mapId: mode === 'calderon' ? 'calderon' : (mode === 'wilds' ? 'wilds' : (mode === 'monster' ? ('floor_' + (st.stage.tier ?? 0)) : (mode === 'guild' ? (st.stage.guildId || 'guild') : rId))),
              pos: pt ? [+pt.x.toFixed(2), +pt.y.toFixed(2)] : [0, 0],
              perf: { fps, avgFrameMs: +avgMs.toFixed(1), p95FrameMs: +p95Ms.toFixed(1), stageJsMs: +(Number(window._rsFramePhaseMs?.stageJsMs || 0)).toFixed(1), t25dMs: +(Number(window._rsFramePhaseMs?.terrain25dMs || 0)).toFixed(1), queueMs: +(Number(window._rsFramePhaseMs?.queueMs || 0)).toFixed(1), hooksMs: +(Number(window._rsFramePhaseMs?.hooksMs || 0)).toFixed(1), glMs: +(Number(window._rsFramePhaseMs?.glRenderMs || window.RS25D?._perfStats?.frameMs || 0)).toFixed(1), drawCalls: rInfo?.render?.calls ?? -1, triangles: rInfo?.render?.triangles ?? -1, geometries: rInfo?.memory?.geometries ?? -1, glReady: Boolean(glCnv && glCnv.width > 0), minimapPixels: check2dNonBlack(miniCnv) },
              speedsAndRates: {
                walkTilesPerSec, astarMs,
                wepStepSec: +(Number(tel.effectiveInterval || tel.wepStep || tel.weaponAtkIntervalSec || 1.8)).toFixed(2),
                dps: Math.round((Number(tel.maxHit || 0) * (0.5 + Number(tel.minHitFloorPct || 0) / 200)) / Math.max(0.25, Number(tel.effectiveInterval || tel.wepStep || 1.8))), maxHit: Math.round(Number(tel.maxHit || 0)),
                lifestealPct: +(Number(tel.totalLifestealPct || 0)).toFixed(1),
                gold: Math.round(Number(st.gold || 0)), bagUsed: (st.bagSlots || []).filter(Boolean).length,
                fighterMarks: st.fighterMarks || 0
              },
              agility: agiAudit,
              signpostsCount: signs.length, blockedSignposts: blockedSigns,
              spatial: spatialAudit,
              qa: qaReport,
              errors: Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.slice(-10) : []
            };
          } catch (innerErr) {
            return { ok: false, stop: zoneStop, error: String(innerErr && innerErr.message || innerErr) };
          }
        }
      });
      probe = ex && ex[0] && ex[0].result;
    } catch (e) {
      const errMsg = String(e && e.message || e);
      if (/frame with id 0 was removed|no tab with id/i.test(errMsg) && frameRetryCount < 1) {
        frameRetryCount++;
        await new Promise(r => setTimeout(r, 650));
        sIdx--;
        continue;
      }
      probe = { ok: false, stop: stopId, error: errMsg };
    }
    if (probe) stopReports.push(probe);
    if (opts.capture !== false && images.length < (Number(opts.maxImages) || 2)) {
      const cap = await captureVisibleTabJpeg(gameTab, null);
      if (cap && cap.ok && cap.base64) {
        images.push({ name: 'hans_playtest_' + stopId + '.jpg', mime: cap.mime || 'image/jpeg', base64: cap.base64, stop: stopId });
      }
    }
  }
  const didMoveZone = stops.some(s => String(s || 'current') !== 'current');
  const didSwitchUiTab = Boolean(opts.switchTab);
  try {
    await chrome.scripting.executeScript({
      target: { tabId: gameTab.id }, world: 'MAIN', args: [didMoveZone, didSwitchUiTab],
      func: (restoreZone, restoreTab) => {
        if (window.__hansCreatorBackup) {
          const cb = window.__hansCreatorBackup, st = window.state;
          delete window.__hansCreatorBackup;
          if (cb.origSave) window.saveGameStateToStorage = cb.origSave;
          if (st) {
            st.identity = Object.assign(st.identity || {}, cb.identity);
            st.charCreationStep = cb.charCreationStep;
            st.charCreated = cb.charCreated;
            if (window.RS25D_CREATOR) window.RS25D_CREATOR.manualYaw = cb.manualYaw || 0;
            if (window.RS25D_RIG) window.RS25D_RIG._lastSig = '';
            if (cb.charCreated && typeof window.closeCharCreationModal === 'function') window.closeCharCreationModal();
            else if (!cb.charCreated && typeof window.renderCharCreationModal === 'function') window.renderCharCreationModal();
            if (typeof window.updateHud === 'function') window.updateHud();
          }
        }
        if (window.__hansPlaytestRestoreClassic) {
          delete window.__hansPlaytestRestoreClassic;
          if (window.state?.classicUiMode && typeof window.syncClassicUiLayout === 'function') {
            window.syncClassicUiLayout('CLOSE_VIEWPORT');
            window.syncClassicUiLayout('TOGGLE');
          }
        }
        if (window.__hansPlaytestOrigStageH) {
          const tsw = document.getElementById('topStageWrapper'), oh = window.__hansPlaytestOrigStageH;
          delete window.__hansPlaytestOrigStageH;
          if (tsw) { tsw.style.height = oh.h || ''; tsw.style.maxHeight = oh.mh || ''; window.dispatchEvent(new Event('resize')); }
        }
        if (window.__hansPlaytestBackup) {
          const bk = window.__hansPlaytestBackup, st = window.state;
          delete window.__hansPlaytestBackup;
          if (bk.origSave) window.saveGameStateToStorage = bk.origSave;
          if (st && st.stage && restoreZone) {
            st.stage.mode = bk.mode; st.stage.estateBiome = bk.estateBiome; st.stage.kingdomId = bk.kingdomId;
            st.stage.guildId = bk.guildId; st.stage.tier = bk.tier; if (Number.isFinite(bk.zoom)) st.stage.zoom = bk.zoom; st.stage.onRooftop = bk.onRooftop;
            st.stage.rooftopStep = bk.rooftopStep; st.stage.rooftopElevY = bk.rooftopElevY;
            st.stage.rooftopAutoLap = bk.rooftopAutoLap; st.stage.focusedNodeId = bk.focusedNodeId;
            if (st.stage.playerTile && bk.pt) Object.assign(st.stage.playerTile, bk.pt, { _walkPath: null });
          }
          if ((restoreZone || restoreTab) && bk.activeTab && typeof window.switchMainTab === 'function') {
            window.switchMainTab(bk.activeTab);
          }
          if ((restoreZone || restoreTab) && typeof window.updateHud === 'function') window.updateHud();
        }
      }
    });
  } catch (e) {}
  if (didSwitchTab && restoreTabId) {
    try { await chrome.tabs.update(restoreTabId, { active: true }); } catch (e) {}
  }
  const summaryLines = ['[HANS LIVE PLAYTEST & TELEMETRY REPORT — ' + new Date().toISOString() + ']'];
  for (const r of stopReports) {
    if (!r || !r.ok) { summaryLines.push('- Stop [' + (r && r.stop || '?') + ']: ERROR ' + (r && r.error || 'failed')); continue; }
    const p = r.perf || {}, sr = r.speedsAndRates || {};
    summaryLines.push('- Zone [' + r.mapId + ' (' + r.zoneMode + ') @ ' + r.pos.join(',') + ']: FPS=' + p.fps + ' (avg ' + p.avgFrameMs + 'ms, p95 ' + p.p95FrameMs + 'ms, js ' + (p.stageJsMs ?? '?') + 'ms [t25d ' + (p.t25dMs ?? '?') + 'ms, q ' + (p.queueMs ?? '?') + 'ms], hooks ' + (p.hooksMs ?? '?') + 'ms, gl ' + (p.glMs ?? '?') + 'ms) | WebGL=' + p.drawCalls + ' calls, ' + p.triangles + ' tris | Minimap=' + p.minimapPixels);
    summaryLines.push('  Speeds/Rates: Walk=' + sr.walkTilesPerSec + ' tiles/s (A* ' + sr.astarMs + 'ms) | WepStep=' + sr.wepStepSec + 's | DPS=' + sr.dps + ' (Max ' + sr.maxHit + ', LS ' + sr.lifestealPct + '%) | Bag=' + sr.bagUsed + '/28 | GP=' + sr.gold.toLocaleString() + ' | Signposts=' + r.signpostsCount + (r.blockedSignposts.length ? (' (BLOCKED:' + r.blockedSignposts.join(',') + ')') : ''));
    if (r.spatial) summaryLines.push('  Spatial: zoom=' + r.spatial.zoom + ' | roofCutaway=' + (r.spatial.roofCutaway ? 'ACTIVE' : 'off') + ' | nearBlocked=' + r.spatial.nearBlockedPct + '%' + (r.spatial.calderonAspectWH ? (' | calderonScreenW/H=' + r.spatial.calderonAspectWH) : ''));
    if (r.agility) summaryLines.push('  Agility [' + r.agility.course + ']: ' + r.agility.obstacles + ' obs | Start(' + r.agility.ob0.join(',') + ')~' + r.agility.estLapSec + 's/lap | ' + r.agility.xpPerLap + ' XP/lap (~' + r.agility.estXpPerHr.toLocaleString() + ' XP/hr)');
    if (r.qa) {
      const iss = r.qa.issues || [];
      if (Array.isArray(r.qa.testedFeatures) && r.qa.testedFeatures.length) {
        summaryLines.push('  Tested Features: ' + r.qa.testedFeatures.join(', '));
      }
      summaryLines.push('  Interactive QA [' + (r.qa.checked || []).join(', ') + ']: ' + (iss.length ? ('FAIL (' + iss.length + ' issues) -> ' + iss.join(' | ')) : 'PASS (0 issues)'));
    }
    if (r.errors && r.errors.length) summaryLines.push('  Runtime Errors: ' + r.errors.join(' ;; '));
  }
  if (images.length) summaryLines.push('- Captured Live Screenshots: ' + images.map(i => i.name).join(', '));
  return { ok: true, tabUrl: gameTab.url || '', stops: stopReports, images, formatted: summaryLines.join('\n') };
}

async function captureVisibleTabJpeg(targetTab, restoreTabId) {
  if (!targetTab || !targetTab.id) return { ok: false, error: 'No target tab found for vision capture.' };
  const needTempSwitch = Boolean(restoreTabId && restoreTabId !== targetTab.id && !targetTab.active);
  try {
    if (needTempSwitch) {
      await chrome.tabs.update(targetTab.id, { active: true });
      await new Promise(r => setTimeout(r, 120));
    }
    const dataUrl = await chrome.tabs.captureVisibleTab(targetTab.windowId, { format: 'jpeg', quality: 72 });
    const cleanB64 = String(dataUrl || '').replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
    const domInfo = await extractDomContextFromTab(targetTab.id);
    const tabUrl = domInfo.url || targetTab.url || '', tabTitle = domInfo.title || targetTab.title || 'Chrome Tab';
    const domText = String(domInfo.domText || '').slice(0, 4500);
    return { ok: true, base64: cleanB64, mime: 'image/jpeg', tabId: targetTab.id, tabUrl, tabTitle, domText, tabContext: { tabId: targetTab.id, url: tabUrl, title: tabTitle, domText } };
  } catch (err) {
    return { ok: false, error: (err && err.message) || 'captureVisibleTab failed (enable Allow access to file URLs if using file://).' };
  } finally {
    if (needTempSwitch && restoreTabId) { try { await chrome.tabs.update(restoreTabId, { active: true }); } catch (e) {} }
  }
}

async function postOutboundRelay(title, contentText, channelIdOverride) {
  const cfg = await loadExtConfig();
  const safeText = scrubSecrets(contentText).slice(0, 1900), safeTitle = scrubSecrets(title || 'Hans — RuneStone Bridge').slice(0, 220);
  if (cfg.webhookUrl && cfg.webhookUrl.startsWith('https://') && !isBlacklistedWebhook(cfg.webhookUrl)) {
    try {
      await fetch(cfg.webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'Hans — RuneStone Architect', embeds: [{ title: safeTitle, description: safeText, color: 5025616, timestamp: new Date().toISOString() }] }) });
    } catch (e) {}
  }
  const targetChan = channelIdOverride || cfg.bridgeChannelId;
  if (targetChan && cfg.botToken) {
    try {
      await fetch('https://discord.com/api/v10/channels/' + encodeURIComponent(targetChan) + '/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + cfg.botToken.replace(/^Bot\s+/i, '').trim() },
        body: JSON.stringify({ content: '**' + safeTitle + '**\n' + safeText })
      });
    } catch (e) {}
  }
  if (cfg.bridgeServerUrl && /^https?:\/\//i.test(cfg.bridgeServerUrl)) {
    try {
      await fetch(cfg.bridgeServerUrl.replace(/\/+$/, '') + '/reply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: cfg.bridgeChannelName || 'hans-browser-bridge', title: safeTitle, text: safeText }) });
    } catch (e) {}
  }
}

async function pollBridgeChannelOnce() {
  const cfg = await loadExtConfig();
  if (!cfg.pollBridgeEnabled) return;
  const rsTabs = await findOpenRuneStoneTabs();
  if (rsTabs.length === 0) return;
  const rsTab = rsTabs[0];
  let lastId = '';
  try { lastId = String((await chrome.storage.local.get(HANS_LAST_MSG_KEY))[HANS_LAST_MSG_KEY] || ''); } catch (e) {}

  if (cfg.bridgeChannelId && cfg.botToken) {
    try {
      const r = await fetch('https://discord.com/api/v10/channels/' + encodeURIComponent(cfg.bridgeChannelId) + '/messages?limit=5', {
        method: 'GET', headers: { 'Authorization': 'Bot ' + cfg.botToken.replace(/^Bot\s+/i, '').trim() }
      });
      if (!r.ok) return;
      const msgs = await r.json();
      if (!Array.isArray(msgs) || msgs.length === 0) return;
      const newest = msgs[0];
      if (!lastId) { await chrome.storage.local.set({ [HANS_LAST_MSG_KEY]: newest.id }); return; }
      if (newest.id !== lastId && !(newest.author && newest.author.bot)) {
        await chrome.storage.local.set({ [HANS_LAST_MSG_KEY]: newest.id });
        const rawContent = String(newest.content || '').trim();
        if (/^(?:!hans|@hans)\b/i.test(rawContent)) {
          const cleanQ = rawContent.replace(/^(?:!hans|@hans)[\s,:-]*/i, '').trim();
          if (cleanQ) {
            chrome.tabs.sendMessage(rsTab.id, { type: 'HANS_EXT_ASK', reqId: 'dc_' + newest.id, channelId: cfg.bridgeChannelId, author: newest.author ? (newest.author.global_name || newest.author.username) : 'Discord', text: cleanQ }, { frameId: 0 }).catch(() => {});
          }
        }
      }
    } catch (e) {}
  } else if (cfg.bridgeServerUrl && /^https?:\/\//i.test(cfg.bridgeServerUrl)) {
    try {
      const r = await fetch(cfg.bridgeServerUrl.replace(/\/+$/, '') + '/pull?channel=' + encodeURIComponent(cfg.bridgeChannelName || 'hans-browser-bridge'));
      if (!r.ok) return;
      const d = await r.json().catch(() => ({}));
      if (d && d.id && String(d.id) !== lastId && d.text) {
        await chrome.storage.local.set({ [HANS_LAST_MSG_KEY]: String(d.id) });
        chrome.tabs.sendMessage(rsTab.id, { type: 'HANS_EXT_ASK', reqId: 'srv_' + d.id, author: d.author || 'Bridge', text: String(d.text) }, { frameId: 0 }).catch(() => {});
      }
    } catch (e) {}
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;
  (async () => {
    if (msg.type === 'HANS_BG_PING') {
      const ver = (chrome.runtime.getManifest && chrome.runtime.getManifest().version) || '1.3.0';
      sendResponse({ ok: true, version: ver, selfReloadSupported: true, discordUser: await detectDiscordIdentityFromOpenTabs() });
      return;
    }
    if (msg.type === 'HANS_RELOAD_EXTENSION') {
      const res = await triggerHansExtensionSelfReload(msg.reason || 'hans_extension_updated', msg.resumeMessage || '');
      sendResponse(res);
      return;
    }
    if (msg.type === 'HANS_EXEC_IN_TAB') {
      const act = String(msg.action || 'read_dom').toLowerCase();
      let tid = Number(msg.tabId || 0);
      if (!tid) {
        const [at] = await chrome.tabs.query({ active: true, currentWindow: true });
        tid = at && at.id ? at.id : 0;
      }
      if (act === 'open_url' && msg.url && /^https?:\/\//i.test(String(msg.url))) {
        const nt = await chrome.tabs.create({ url: String(msg.url), active: msg.active !== false });
        await waitForTabLoadComplete(nt.id, 3000);
        sendResponse({ ok: true, tabId: nt.id, url: nt.url || msg.url });
        return;
      }
      if (!tid) { sendResponse({ ok: false, error: 'No target tab found.' }); return; }
      if (act === 'focus') { await chrome.tabs.update(tid, { active: true }); sendResponse({ ok: true, tabId: tid }); return; }
      if (act === 'reload') { await chrome.tabs.reload(tid); await waitForTabLoadComplete(tid, 2500); sendResponse({ ok: true, tabId: tid }); return; }
      if (act === 'navigate' && msg.url && /^https?:\/\//i.test(String(msg.url))) {
        await chrome.tabs.update(tid, { url: String(msg.url), active: msg.active !== false });
        await waitForTabLoadComplete(tid, 3000);
        sendResponse({ ok: true, tabId: tid, url: String(msg.url) });
        return;
      }
      try {
        const ex = await chrome.scripting.executeScript({
          target: { tabId: tid }, world: 'ISOLATED',
          args: [act, String(msg.selector || ''), String(msg.text || ''), String(msg.value || ''), Number(msg.scrollY || 0), Boolean(msg.submit)],
          func: (a, sel, txt, val, scY, doSubmit) => {
            const findEl = () => {
              if (sel) { try { const h = document.querySelector(sel); if (h) return h; } catch (e) {} }
              if (txt) {
                const want = txt.toLowerCase();
                return Array.from(document.querySelectorAll('button, a, [role="button"], input, textarea, select, [tabindex]')).find(el => {
                  const r = el.getBoundingClientRect();
                  if (r.width <= 0 || r.height <= 0) return false;
                  const s = ((el.innerText || el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('placeholder') || '')).toLowerCase();
                  return s.includes(want);
                }) || null;
              }
              return null;
            };
            if (a === 'click') {
              const el = findEl();
              if (!el) return { ok: false, error: 'Element not found for click: ' + (sel || txt) };
              el.scrollIntoView({ block: 'center', behavior: 'instant' });
              el.click();
              return { ok: true, clicked: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 80) };
            }
            if (a === 'type') {
              const el = findEl();
              if (!el) return { ok: false, error: 'Input not found: ' + (sel || txt) };
              el.focus();
              if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
                const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
                const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
                if (setter) setter.call(el, val); else el.value = val;
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
              } else {
                el.textContent = val;
                el.dispatchEvent(new Event('input', { bubbles: true }));
              }
              if (doSubmit) {
                el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
                el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
                const frm = el.closest && el.closest('form');
                if (frm) { try { if (typeof frm.requestSubmit === 'function') frm.requestSubmit(); else frm.submit(); } catch (e) {} }
              }
              return { ok: true, typed: val.slice(0, 80), submitted: Boolean(doSubmit) };
            }
            if (a === 'scroll') { window.scrollBy(0, scY || 500); return { ok: true, scrollY: window.scrollY }; }
            const interactive = Array.from(document.querySelectorAll('button, a, input, textarea, select, [role="button"]')).filter(el => {
              const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
            }).slice(0, 40).map(el => el.tagName.toLowerCase() + (el.id ? ('#' + el.id) : '') + ':' + String(el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 48));
            return { ok: true, url: location.href, title: document.title, interactive, text: String((document.body && document.body.innerText) || '').replace(/\s+/g, ' ').trim().slice(0, 5000) };
          }
        });
        sendResponse((ex && ex[0] && ex[0].result) || { ok: false, error: 'Script returned no result.' });
      } catch (err) {
        sendResponse({ ok: false, error: String(err && err.message || err) });
      }
      return;
    }
    if (msg.type === 'HANS_BG_LIST_TABS') {
      const allTabs = await chrome.tabs.query({});
      const list = allTabs
        .filter(t => t && t.id)
        .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))
        .slice(0, 50)
        .map(t => ({
          tabId: t.id,
          windowId: t.windowId || 0,
          title: String(t.title || '').slice(0, 120),
          url: String(t.url || '').slice(0, 200),
          status: String(t.status || ''),
          active: Boolean(t.active),
          discarded: Boolean(t.discarded),
          muted: Boolean(t.mutedInfo && t.mutedInfo.muted),
          isRuneStone: isLikelyRuneStoneTab(t)
        }));
      sendResponse({ ok: true, tabs: list });
      return;
    }
    if (msg.type === 'HANS_EXT_GET_STATUS') {
      const [dUser, cfg, rsTabs] = await Promise.all([detectDiscordIdentityFromOpenTabs(), loadExtConfig(), findOpenRuneStoneTabs()]);
      sendResponse({ ok: true, discordUser: dUser, cfg: Object.assign({}, cfg, { botToken: cfg.botToken ? '••••••••' : '' }), hasBotToken: Boolean(cfg.botToken), runeStoneTabCount: rsTabs.length, lastPushedTitle: lastPushedVisionCache ? lastPushedVisionCache.tabTitle : '' });
      return;
    }
    if (msg.type === 'HANS_EXT_SAVE_CONFIG') {
      const patch = Object.assign({}, msg.cfg || {});
      if (patch.botToken === '••••••••') delete patch.botToken;
      sendResponse(await saveExtConfig(patch));
      return;
    }
    if (msg.type === 'HANS_EXT_TEST_WEBHOOK') {
      const cfg = await loadExtConfig(), testUrl = String(msg.webhookUrl || cfg.webhookUrl || '').trim();
      if (!testUrl.startsWith('https://')) { sendResponse({ ok: false, error: 'Enter a valid https:// Discord webhook URL first.' }); return; }
      if (isBlacklistedWebhook(testUrl)) { sendResponse({ ok: false, error: 'Blocked blacklisted officer-lounge webhook ID!' }); return; }
      await saveExtConfig({ webhookUrl: testUrl });
      await postOutboundRelay('🔔 Hans Browser Bridge Connected', 'RuneStone Chrome Extension v1.1 verified (DNR Rule 9001 + MV3 alarms active).');
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'HANS_CAPTURE_VISIBLE_TAB') {
      const senderTab = sender && sender.tab ? sender.tab : null;
      if (msg.targetTabId) {
        try {
          const explicitTab = await chrome.tabs.get(Number(msg.targetTabId));
          const cap = await captureVisibleTabJpeg(explicitTab, senderTab ? senderTab.id : null);
          if (cap && cap.ok) lastPushedVisionCache = cap;
          sendResponse(cap);
          return;
        } catch (e) {}
      }
      if (msg.captureMode === 'external') {
        const allTabs = await chrome.tabs.query({});
        const candidates = allTabs.filter(t => t.id && (!senderTab || t.id !== senderTab.id) && !isLikelyRuneStoneTab(t) && !/^(?:chrome|edge|about|devtools|chrome-extension):/i.test(t.url || ''));
        const picked = (msg.targetUrl && candidates.find(t => String(t.url || '').toLowerCase().includes(String(msg.targetUrl).toLowerCase())))
          || candidates.find(t => t.active)
          || candidates.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
        if (!picked) { sendResponse(lastPushedVisionCache || { ok: false, error: 'No external browser tab open to capture.' }); return; }
        const cap = await captureVisibleTabJpeg(picked, senderTab ? senderTab.id : null);
        if (cap && cap.ok) lastPushedVisionCache = cap;
        sendResponse(cap);
        return;
      }
      if (msg.captureMode === 'all_summary') {
        const allTabs = await chrome.tabs.query({});
        const summaries = [];
        for (const t of allTabs.slice(0, 20)) {
          if (!t || !t.id) continue;
          const domInfo = /^(?:chrome|edge|about|devtools|chrome-extension):/i.test(String(t.url || '')) || t.discarded
            ? { url: t.url || '', title: t.title || '', domText: '' }
            : await extractDomContextFromTab(t.id);
          summaries.push({
            tabId: t.id, windowId: t.windowId || 0, active: Boolean(t.active), discarded: Boolean(t.discarded),
            status: String(t.status || ''), title: domInfo.title || t.title || '', url: domInfo.url || t.url || '',
            isRuneStone: isLikelyRuneStoneTab(t), domSnippet: String(domInfo.domText || '').slice(0, 400)
          });
        }
        sendResponse({ ok: true, tabs: summaries });
        return;
      }
      const [activeInWin] = await chrome.tabs.query({ active: true, windowId: senderTab ? senderTab.windowId : chrome.windows.WINDOW_ID_CURRENT });
      const target = (senderTab && senderTab.active) ? senderTab : (activeInWin || senderTab);
      const cap = await captureVisibleTabJpeg(target, null);
      if (cap && cap.ok && !cap.domText && msg.callerDomText) {
        cap.domText = String(msg.callerDomText).slice(0, 4500);
        if (cap.tabContext) cap.tabContext.domText = cap.domText;
      }
      sendResponse(cap);
      return;
    }
    if (msg.type === 'HANS_PUSH_ACTIVE_TAB_TO_RUNESTONE') {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab || !activeTab.id || /^(?:chrome|edge|about|devtools|chrome-extension):/i.test(activeTab.url || '')) {
        sendResponse({ ok: false, error: 'Switch to a standard web or local file tab before snapping.' }); return;
      }
      const cap = await captureVisibleTabJpeg(activeTab, null);
      if (!cap || !cap.ok) { sendResponse(cap || { ok: false, error: 'Capture failed.' }); return; }
      lastPushedVisionCache = cap;
      const rsTabs = await findOpenRuneStoneTabs();
      if (rsTabs.length === 0) { sendResponse({ ok: false, error: 'Snapshot cached, but no open RuneStone tab was found.' }); return; }
      const reqId = 'push_' + Date.now();
      let delivered = 0;
      for (const rt of rsTabs) {
        try { await chrome.tabs.sendMessage(rt.id, Object.assign({ type: 'HANS_EXT_PUSH_TAB_VISION', reqId }, cap), { frameId: 0 }); delivered++; } catch (e) {}
      }
      sendResponse({ ok: delivered > 0, delivered, tabTitle: cap.tabTitle, error: delivered > 0 ? '' : 'Reload your RuneStone tab once after reloading the extension.' });
      return;
    }
    if (msg.type === 'HANS_EXT_RES') {
      const rid = msg.reqId || ('res_' + Date.now());
      if (!handledReplyIds.has(rid) && msg.replyText) {
        handledReplyIds.add(rid);
        if (handledReplyIds.size > 120) handledReplyIds.delete(handledReplyIds.values().next().value);
        await postOutboundRelay('🤖 Hans Reply (#hans-browser-bridge)', msg.replyText, msg.channelId || '');
      }
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'HANS_EXT_TELEMETRY') {
      await postOutboundRelay('📡 RuneStone Telemetry — ' + (msg.event || 'Update'), msg.summary || JSON.stringify(msg));
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'HANS_TOGGLE_GAME_POINTER') {
      const rsTabs = await findOpenRuneStoneTabs();
      const gameTab = rsTabs.find(t => !/runestone_ide\.html/i.test(t.url || '')) || rsTabs[0];
      if (!gameTab || !gameTab.id) { sendResponse({ ok: false, error: 'Open RuneStone index.html tab first.' }); return; }
      if (msg.active !== false) { try { await chrome.tabs.update(gameTab.id, { active: true }); } catch (e) {} }
      let r = await chrome.tabs.sendMessage(gameTab.id, { type: 'HANS_TOGGLE_GAME_POINTER', active: msg.active }, { frameId: 0 }).catch(() => null);
      if (!r) {
        try {
          await chrome.scripting.executeScript({ target: { tabId: gameTab.id }, files: ['content_bridge.js'] });
          r = await chrome.tabs.sendMessage(gameTab.id, { type: 'HANS_TOGGLE_GAME_POINTER', active: msg.active }, { frameId: 0 }).catch(() => null);
        } catch (err) { sendResponse({ ok: false, error: (err && err.message) || 'Cannot inject Game UI picker.' }); return; }
      }
      sendResponse(r || { ok: false, error: 'Reload RuneStone tab once.' });
      return;
    }
    if (msg.type === 'HANS_GAME_PICKER_RESULT' && msg.target) {
      chrome.runtime.sendMessage({ type: 'HANS_GAME_PICKER_LOCKED', target: msg.target }).catch(() => {});
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'HANS_GAME_PICKER_CANCELLED') {
      chrome.runtime.sendMessage({ type: 'HANS_GAME_PICKER_CANCELLED' }).catch(() => {});
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'HANS_OPEN_STUDIO') {
      const allTabs = await chrome.tabs.query({});
      let ideTab = allTabs.find(t => /runestone_ide\.html/i.test(t.url || '') && !isDeadLocalhostTab(t));
      if (!ideTab) {
        const gameTab = (await findOpenRuneStoneTabs())[0];
        const baseIdeUrl = (gameTab && gameTab.url && /index\.html/i.test(gameTab.url))
          ? gameTab.url.replace(/index\.html.*$/i, 'runestone_ide.html')
          : await resolveBestGameLaunchUrl(true);
        if (!baseIdeUrl) { sendResponse({ ok: false, error: 'Open your local RuneStone/index.html file once first (local daemon is offline).' }); return; }
        ideTab = await chrome.tabs.create({ url: baseIdeUrl, active: true });
        await waitForTabLoadComplete(ideTab.id, 1200);
      } else {
        await chrome.tabs.update(ideTab.id, { active: true });
      }
      await chrome.scripting.executeScript({
        target: { tabId: ideTab.id }, world: 'MAIN',
        func: () => { if (typeof openHansAssetStudioModal === 'function') openHansAssetStudioModal(); }
      }).catch(() => {});
      sendResponse({ ok: true, tabId: ideTab.id });
      return;
    }
    if (msg.type === 'HANS_OPEN_GAME_WIKI' && msg.wikiId) {
      const rsTabs = await findOpenRuneStoneTabs();
      const gameTab = rsTabs.find(t => !/runestone_ide\.html/i.test(t.url || '')) || rsTabs[0];
      if (gameTab && gameTab.id) {
        await chrome.tabs.update(gameTab.id, { active: true }).catch(() => {});
        await chrome.scripting.executeScript({
          target: { tabId: gameTab.id }, world: 'MAIN', args: [String(msg.wikiId)],
          func: (wid) => { if (typeof switchMainTab === 'function') switchMainTab('wiki'); if (typeof selectWikiArticle === 'function') selectWikiArticle(wid); }
        }).catch(() => {});
      }
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'HANS_START_CHAT_PICKER_ON_TAB' && msg.tabId) {
      try {
        try { await chrome.tabs.sendMessage(msg.tabId, { type: 'HANS_START_CHAT_PICKER' }, { frameId: 0 }); }
        catch (e) {
          await chrome.scripting.executeScript({ target: { tabId: msg.tabId }, files: ['content_bridge.js'] });
          await chrome.tabs.sendMessage(msg.tabId, { type: 'HANS_START_CHAT_PICKER' }, { frameId: 0 });
        }
        sendResponse({ ok: true });
      } catch (err) { sendResponse({ ok: false, error: (err && err.message) || 'Cannot inject picker on this tab.' }); }
      return;
    }
    if (msg.type === 'HANS_CHAT_PICKER_RESULT' && msg.target && sender && sender.tab) {
      const locked = Object.assign({ tabId: sender.tab.id }, msg.target);
      chatAutopilotState.target = locked;
      chrome.runtime.sendMessage({ type: 'HANS_CHAT_PICKER_LOCKED', target: locked }).catch(() => {});
      const rsTabs = await findOpenRuneStoneTabs();
      for (const rt of rsTabs) { chrome.tabs.sendMessage(rt.id, { type: 'HANS_EXT_PUSH_CHAT_TARGET', target: locked }, { frameId: 0 }).catch(() => {}); }
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'HANS_FIND_AND_LOCK_GEMINI_TAB') {
      const allTabs = await chrome.tabs.query({});
      const gTab = allTabs.find(t => t.id && /https?:\/\/gemini\.google\.com/i.test(t.url || ''));
      if (!gTab) {
        sendResponse({ ok: false, error: 'No open Gemini tab found (auto-tab creation is disabled).' });
        return;
      }
      try { await chrome.scripting.executeScript({ target: { tabId: gTab.id }, files: ['content_bridge.js'] }); } catch (e) {}
      const locked = {
        tabId: gTab.id, url: gTab.url || 'https://gemini.google.com/app', title: gTab.title || 'Google Gemini',
        inputSelector: 'rich-textarea [contenteditable="true"], .ql-editor[contenteditable="true"]',
        containerSelector: 'main'
      };
      chatAutopilotState.target = locked;
      const rsTabs = await findOpenRuneStoneTabs();
      for (const rt of rsTabs) { chrome.tabs.sendMessage(rt.id, { type: 'HANS_EXT_PUSH_CHAT_TARGET', target: locked, silent: true }, { frameId: 0 }).catch(() => {}); }
      sendResponse({ ok: true, target: locked });
      return;
    }
    if (msg.type === 'HANS_FOCUS_OR_OPEN_IDE') {
      const rsTabs = await findOpenRuneStoneTabs();
      if (rsTabs.length > 0) {
        await chrome.tabs.update(rsTabs[0].id, { active: true });
        sendResponse({ ok: true, tabId: rsTabs[0].id, url: rsTabs[0].url || '' });
      } else {
        sendResponse({ ok: false, error: 'No open RuneStone tab found (auto-tab creation is disabled).' });
      }
      return;
    }
    if (msg.type === 'HANS_REINJECT_BRIDGES') {
      const [rsTabs, gTabs] = await Promise.all([findOpenRuneStoneTabs(), chrome.tabs.query({ url: ['https://gemini.google.com/*'] }).catch(() => [])]);
      const ids = [...rsTabs.map(t => t.id), ...gTabs.map(t => t.id).filter(Boolean)];
      if (chatAutopilotState.target && chatAutopilotState.target.tabId) ids.push(chatAutopilotState.target.tabId);
      await Promise.all([...new Set(ids)].map(id => chrome.scripting.executeScript({ target: { tabId: id }, files: ['content_bridge.js'] }).catch(() => {})));
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'HANS_DAEMON_FETCH') {
      const bases = [
        'http://127.0.0.1:18991', 'http://localhost:18991', 'http://penguin.linux.test:18991',
        'http://127.0.0.1:8085', 'http://penguin.linux.test:8085',
        'http://127.0.0.1:8888', 'http://penguin.linux.test:8888'
      ];
      const ep = String(msg.endpoint || '/ping'), m = String(msg.method || 'GET').toUpperCase();
      const swTimeout = Math.min(Math.max(Number(msg.timeoutMs) || (m === 'POST' ? 20000 : 3000), 2000), 30000);
      try {
        const hit = await Promise.any(bases.map(async (base) => {
          const opts = { method: m, headers: { 'Accept': 'application/json' } };
          if (msg.body !== undefined && msg.body !== null && m !== 'GET') {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(msg.body);
          }
          const ctrl = new AbortController();
          const tid = setTimeout(() => ctrl.abort(), swTimeout);
          opts.signal = ctrl.signal;
          try {
            const resp = await fetch(base + ep, opts);
            clearTimeout(tid);
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            const data = await resp.json();
            return { ok: true, base, data };
          } catch (e) { clearTimeout(tid); throw e; }
        }));
        sendResponse(hit);
      } catch (e) { sendResponse({ ok: false, error: 'Daemon unreachable' }); }
      return;
    }
    if (msg.type === 'HANS_RESTART_AGY' || msg.type === 'HANS_START_AGY') {
      const wantStartAgy = msg.type === 'HANS_START_AGY' || String(msg.action || '') === 'start_agy';
      const bases = [
        'http://127.0.0.1:18991', 'http://localhost:18991', 'http://penguin.linux.test:18991',
        'http://127.0.0.1:8085', 'http://127.0.0.1:8888'
      ];
      if (!msg.coldOnly && !wantStartAgy) {
        try {
          const hit = await Promise.any(bases.map(async (base) => {
            const ctrl = new AbortController();
            const tid = setTimeout(() => ctrl.abort(), 2000);
            try {
              const r = await fetch(base + '/reload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ force: Boolean(msg.force) }),
                signal: ctrl.signal
              });
              clearTimeout(tid);
              if (!r.ok) throw new Error('HTTP ' + r.status);
              return { ok: true, base, data: await r.json().catch(() => ({})) };
            } catch (e) { clearTimeout(tid); throw e; }
          }));
          await new Promise(r => setTimeout(r, 1200));
          sendResponse({ ok: true, method: 'http_reload', base: hit.base, extId: chrome.runtime.id });
          return;
        } catch (_) {}
      }
      if (chrome.runtime && typeof chrome.runtime.sendNativeMessage === 'function') {
        const nativeRes = await new Promise((resolve) => {
          let settled = false;
          const finish = (val) => {
            if (!settled) {
              settled = true;
              clearTimeout(nt);
              resolve(val);
            }
          };
          const nt = setTimeout(() => finish({ ok: false, error: 'native_host_timeout' }), 15000);
          try {
            chrome.runtime.sendNativeMessage('com.runestone.hans_host', {
              action: wantStartAgy ? 'start_agy' : 'restart_agy',
              force: Boolean(msg.force),
              reason: String(msg.reason || (wantStartAgy ? 'hans_start_agy' : 'hans_auto_restart'))
            }, (resp) => {
              const le = chrome.runtime.lastError;
              if (le) {
                const em = String(le.message || 'native_host_error');
                finish({ ok: false, hostMissing: /not found|not specified|forbidden|exited/i.test(em), error: em });
              } else {
                finish(resp && typeof resp === 'object' ? resp : { ok: false, error: 'empty_native_reply' });
              }
            });
          } catch (ne) {
            finish({ ok: false, error: String(ne && ne.message || ne) });
          }
        });
        sendResponse(Object.assign({ extId: chrome.runtime.id, method: 'native_host' }, nativeRes));
        return;
      }
      sendResponse({ ok: false, hostMissing: true, extId: chrome.runtime.id, error: 'nativeMessaging unavailable' });
      return;
    }
    if (msg.type === 'HANS_RELOAD_GAME_TAB') {
      const rsTabs = await findOpenRuneStoneTabs();
      const gameTab = rsTabs.find(t => !/runestone_ide\.html/i.test(t.url || '')) || rsTabs[0];
      if (gameTab && gameTab.id) {
        rememberWorkingGameTab(gameTab);
        await chrome.tabs.reload(gameTab.id);
        await waitForTabLoadComplete(gameTab.id, Number(msg.waitMs) || 1350);
        sendResponse({ ok: true, tabId: gameTab.id, url: gameTab.url || '' });
      } else {
        sendResponse({ ok: false, skippedCreate: true, error: 'No open RuneStone tab to reload.' });
      }
      return;
    }
    if (msg.type === 'HANS_RUN_GAME_PLAYTEST') {
      const ptRes = await runHansLivePlaytest(msg.options || {}, sender);
      sendResponse(ptRes);
      return;
    }
    if (msg.type === 'HANS_PROBE_LIVE_GAME_TAB') {
      const rsTabs = await findOpenRuneStoneTabs();
      const gameTab = rsTabs.find(t => !/runestone_ide\.html/i.test(t.url || '')) || rsTabs[0];
      if (!gameTab) { sendResponse({ ok: false, error: 'No open RuneStone tab.' }); return; }
      rememberWorkingGameTab(gameTab);
      const probeCapMs = Math.max(1200, Math.min(10000, Number(msg.timeoutMs) || 4500));
      try {
        const execPromise = chrome.scripting.executeScript({
          target: { tabId: gameTab.id }, world: 'MAIN',
          func: () => {
            const errs = Array.isArray(window._rsRuntimeErrors) ? window._rsRuntimeErrors.slice(-15) : [];
            const st = window.state || null, nanLeaks = [];
            if (st && typeof st === 'object') {
              for (const k of ['gold', 'gp', 'fighterMarks', 'gladiatorMarks']) {
                if (typeof st[k] === 'number' && !Number.isFinite(st[k])) nanLeaks.push('state.' + k);
              }
              if (st.combat) {
                for (const k of ['hp', 'maxHp', 'enemyHp', 'enemyMaxHp']) {
                  if (typeof st.combat[k] === 'number' && !Number.isFinite(st.combat[k])) nanLeaks.push('combat.' + k);
                }
              }
              if (st.stage?.playerTile) {
                for (const k of ['x', 'y', 'tx', 'ty']) {
                  if (typeof st.stage.playerTile[k] === 'number' && !Number.isFinite(st.stage.playerTile[k])) nanLeaks.push('playerTile.' + k);
                }
              }
            }
            const cats = [];
            const ck = (lbl, v) => { if (v) cats.push(lbl + (Array.isArray(v) ? v.length : Object.keys(v).length)); };
            ck('R', window.RACES_CATALOG); ck('V', window.VOCATIONS_CATALOG); ck('Sk', window.SKILLS_CATALOG);
            ck('Wiki', window.WIKI_MASTER_ARTICLES);
            const hasCanvas = Boolean(document.getElementById('stageCanvas'));
            const rInfo = window.RS25D?.renderer?.info;
            const zone = st?.stage ? (st.stage.mode + ':' + (st.stage.estateBiome || st.stage.kingdomId || '')) : 'init';
            const glTag = rInfo?.render ? (',DC=' + rInfo.render.calls + ',TRI=' + rInfo.render.triangles) : '';
            return { ok: true, errors: errs, nanLeaks, catCompact: cats.join(','), smokeSummary: hasCanvas ? ('LIVE_TAB_OK(' + zone + glTag + ')') : 'NO_STAGE_CANVAS' };
          }
        });
        const ex = await Promise.race([
          execPromise,
          new Promise((resolve) => setTimeout(() => resolve('__HANS_PROBE_TIMEOUT__'), probeCapMs))
        ]);
        if (ex === '__HANS_PROBE_TIMEOUT__') {
          sendResponse({ ok: false, error: 'probe_timeout' });
          return;
        }
        sendResponse((ex && ex[0] && ex[0].result) || { ok: false });
      } catch (e) { sendResponse({ ok: false, error: String(e && e.message || e) }); }
      return;
    }
    if (msg.type === 'HANS_SIDEPANEL_ASK') {
      const rsTabs = await findOpenRuneStoneTabs();
      if (rsTabs.length === 0) { sendResponse({ ok: false, error: 'No RuneStone IDE tab is open. Click ⚡ IDE to launch it.' }); return; }
      const rsTab = rsTabs[0];
      if (msg.autoSnap) {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab && activeTab.id && !/^(?:chrome|edge|about|devtools|chrome-extension):/i.test(activeTab.url || '')) {
          const cap = await captureVisibleTabJpeg(activeTab, null);
          if (cap && cap.ok) {
            lastPushedVisionCache = cap;
            await chrome.tabs.sendMessage(rsTab.id, Object.assign({ type: 'HANS_EXT_PUSH_TAB_VISION', reqId: 'sp_' + Date.now() }, cap), { frameId: 0 }).catch(() => {});
          }
        }
      }
      if (msg.pointedChatTarget) {
        chatAutopilotState.target = msg.pointedChatTarget;
        await chrome.tabs.sendMessage(rsTab.id, { type: 'HANS_EXT_PUSH_CHAT_TARGET', target: msg.pointedChatTarget }, { frameId: 0 }).catch(() => {});
      }
      const askRes = await chrome.tabs.sendMessage(rsTab.id, { type: 'HANS_EXT_ASK', reqId: 'sp_ask_' + Date.now(), author: 'SidePanel', text: String(msg.text || '') }, { frameId: 0 }).catch(() => null);
      sendResponse(askRes && askRes.ok ? { ok: true, replyText: askRes.replyText, autopilotActive: chatAutopilotState.active } : { ok: false, error: (askRes && askRes.error) || 'Reload RuneStone IDE tab once after reloading the extension.' });
      return;
    }
    if (msg.type === 'HANS_EXT_STATE_PUSH' && msg.state) {
      chrome.runtime.sendMessage({ type: 'HANS_SP_STATE_UPDATE', state: msg.state }).catch(() => {});
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'HANS_SIDEPANEL_IDE_CMD' && msg.cmd === 'chat_send' && msg.payload && msg.payload.autoSnap) {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab && activeTab.id && !/^(?:chrome|edge|about|devtools|chrome-extension):/i.test(activeTab.url || '')) {
        const cap = await captureVisibleTabJpeg(activeTab, null);
        if (cap && cap.ok) {
          lastPushedVisionCache = cap;
          msg.payload.snap = cap;
        }
      }
    }
    if (msg.type === 'HANS_SIDEPANEL_IDE_CMD') {
      const rsTabs = await findOpenRuneStoneTabs();
      if (rsTabs.length === 0) { sendResponse({ ok: false, error: 'Open your RuneStone IDE tab first.' }); return; }
      let r = await chrome.tabs.sendMessage(rsTabs[0].id, { type: 'HANS_EXT_IDE_CMD', reqId: 'cmd_' + Date.now(), cmd: msg.cmd, payload: msg.payload || {} }, { frameId: 0 }).catch(() => null);
      if (!r) {
        try {
          await chrome.scripting.executeScript({ target: { tabId: rsTabs[0].id }, files: ['content_bridge.js'] });
          r = await chrome.tabs.sendMessage(rsTabs[0].id, { type: 'HANS_EXT_IDE_CMD', reqId: 'cmd_' + Date.now(), cmd: msg.cmd, payload: msg.payload || {} }, { frameId: 0 }).catch(() => null);
        } catch (e) {}
      }
      if (!r) {
        try {
          const ex = await chrome.scripting.executeScript({
            target: { tabId: rsTabs[0].id }, world: 'MAIN', args: [msg.cmd, msg.payload || {}],
            func: async (c, p) => (typeof executeSidePanelIdeCommand === 'function' ? await executeSidePanelIdeCommand(c, p) : { ok: false, error: 'Reload RuneStone tab once (Ctrl+R) or enable "Allow access to file URLs" on chrome://extensions.' })
          });
          if (ex && ex[0] && ex[0].result) r = ex[0].result;
        } catch (e) {}
      }
      sendResponse(r || { ok: false, error: 'Enable "Allow access to file URLs" on RuneStone extension in chrome://extensions (or open http://127.0.0.1:18991/runestone_ide.html).' });
      return;
    }
    if (msg.type === 'HANS_CHAT_AUTOPILOT_CMD') {
      await ensureAutopilotHydrated();
      const pl = msg.payload || {}, act = String(pl.action || 'status').toLowerCase();
      const target = pl.target || chatAutopilotState.target;
      const tabId = Number(pl.tab_id || (target && target.tabId) || 0);
      if (act === 'status') {
        if (chatAutopilotState.active) ensureAutopilotLoopArmed();
        sendResponse({ ok: true, active: chatAutopilotState.active, pausedForConfirm: chatAutopilotState.pausedForConfirm, target: chatAutopilotState.target, instructions: chatAutopilotState.instructions });
        return;
      }
      if (act === 'stop_autopilot') { await stopChatAutopilotLoop('🛑 Chat autopilot stopped.'); sendResponse({ ok: true, active: false }); return; }
      if (act === 'clear_target') { await stopChatAutopilotLoop(''); chatAutopilotState.target = null; await saveAutopilotState(); sendResponse({ ok: true, active: false, target: null }); return; }
      if (act === 'tick') { if (chatAutopilotState.active && !chatAutopilotState.stoppedAt && !chatAutopilotState.pausedForConfirm && !chatAutopilotState.busy) runChatAutopilotTick(); sendResponse({ ok: true, active: chatAutopilotState.active }); return; }
      if (!tabId) { sendResponse({ ok: false, error: 'No chat tab locked yet. Click 🎯 Pointer in the Side Panel and click a chat window first.' }); return; }
      if (act === 'read') {
        const r = await chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: (target && target.containerSelector) || '' }, { frameId: 0 }).catch(() => null);
        sendResponse(r || { ok: false, error: 'Could not read messages from target tab.' }); return;
      }
      if (act === 'send') { sendResponse(await dispatchSingleChatMessage(tabId, target, pl.message, pl.images, { allowWhenStopped: Boolean(pl.manual) })); return; }
      if (act === 'start_autopilot') {
        const nextInstr = String(pl.instructions || 'Collaborate on RuneStone game development.').trim();
        if (_bgStartInFlight && (Date.now() - _bgStartInFlight) < 12000 && nextInstr === chatAutopilotState.instructions) {
          sendResponse({ ok: true, active: Boolean(chatAutopilotState.active), deduped: true, target: chatAutopilotState.target });
          return;
        }
        _bgStartInFlight = Date.now();
        try {
          try { await chrome.storage.local.remove('rs_hans_user_stopped_v1'); await chrome.storage.local.remove('rs_hans_bg_send_lock_v1'); } catch (e) {}
          _bgSendLockUntil = 0;
          chatAutopilotState.cooldownUntil = 0;
          chatAutopilotState.target = Object.assign({ tabId }, target || {});
          chatAutopilotState.instructions = nextInstr;
          chatAutopilotState.pausedForConfirm = false;
          chatAutopilotState.stableHash = '';
          chatAutopilotState.stopGen = (chatAutopilotState.stopGen || 0) + 1; chatAutopilotState.stoppedAt = 0; chatAutopilotState.busy = false; chatAutopilotState.active = true;
          const preIr = await chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: chatAutopilotState.target.containerSelector || '' }, { frameId: 0 }).catch(() => null);
          if (preIr && preIr.hash) {
            chatAutopilotState.lastHash = preIr.hash;
            chatAutopilotState.minModelCount = Number(preIr.modelCount || 0) + (pl.initial_message ? 1 : 0);
          }
          let initSend = { ok: true };
          if (pl.initial_message && String(pl.initial_message).trim()) {
            initSend = await dispatchSingleChatMessage(tabId, chatAutopilotState.target, pl.initial_message, []);
            if (!initSend || !initSend.ok) {
              chatAutopilotState.active = false;
              await saveAutopilotState();
              sendResponse({ ok: false, active: false, error: (initSend && initSend.error) || 'Kickoff message failed to send.', target: chatAutopilotState.target });
              return;
            }
            const postIr = await chrome.tabs.sendMessage(tabId, { type: 'HANS_CHAT_READ_MESSAGES', containerSelector: chatAutopilotState.target.containerSelector || '' }, { frameId: 0 }).catch(() => null);
            if (postIr && postIr.hash) chatAutopilotState.lastHash = postIr.hash;
          }
          if (chatAutopilotState.active && !chatAutopilotState.stoppedAt) {
            ensureAutopilotLoopArmed();
            await saveAutopilotState();
            chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_EVENT', active: true, note: '🟢 Hans ↔ ' + (chatAutopilotState.target.title || 'Chat') + ' Autopilot LIVE.' }).catch(() => {});
          }
          sendResponse({ ok: Boolean(chatAutopilotState.active), active: Boolean(chatAutopilotState.active), target: chatAutopilotState.target });
        } finally { _bgStartInFlight = 0; }
        return;
      }
      if (act === 'resume_with_message') {
        const stopChk = await chrome.storage.local.get('rs_hans_user_stopped_v1').catch(() => ({}));
        if (Number((stopChk && stopChk.rs_hans_user_stopped_v1) || 0) > 0 || chatAutopilotState.stoppedAt || (!chatAutopilotState.active && !pl.allowActivate)) { sendResponse({ ok: false, active: false, error: 'Autopilot is stopped.' }); return; }
        const _wasActive = Boolean(chatAutopilotState.active);
        Object.assign(chatAutopilotState, { target: Object.assign({ tabId }, target || {}), active: true, pausedForConfirm: false, stableHash: '' });
        if (String(pl.message || '').trim()) await dispatchSingleChatMessage(tabId, chatAutopilotState.target, pl.message, pl.images);
        if (chatAutopilotState.active && !chatAutopilotState.stoppedAt) {
          ensureAutopilotLoopArmed();
          await saveAutopilotState();
          const _nowResume = Date.now();
          if (!_wasActive || (_nowResume - Number(chatAutopilotState._lastResumeNoteAt || 0)) > 60000) {
            chatAutopilotState._lastResumeNoteAt = _nowResume;
            chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_EVENT', active: true, note: '▶️ Resumed Hans ↔ ' + (chatAutopilotState.target.title || 'Chat') + ' conversation.' }).catch(() => {});
          }
        }
        sendResponse({ ok: Boolean(chatAutopilotState.active), active: Boolean(chatAutopilotState.active) }); return;
      }
    }
    sendResponse({ ok: false, error: 'Unknown message type' });
  })();
  return true;
});
