(function initHansContentBridge() {
  if (typeof window.__hansBridgeCleanup === 'function') {
    try { window.__hansBridgeCleanup(); } catch (e) {}
  }
  window.__hansContentBridgeValid = function () { try { return typeof chrome !== 'undefined' && Boolean(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };

  function isExtensionContextValid() {
    try { return typeof chrome !== 'undefined' && Boolean(chrome.runtime && chrome.runtime.id); } catch (e) { return false; }
  }

  function safeSendRuntimeMessage(payload, callback) {
    if (!isExtensionContextValid()) { if (typeof callback === 'function') callback(null); return; }
    try {
      chrome.runtime.sendMessage(payload, (resp) => {
        if (chrome.runtime.lastError) { if (typeof callback === 'function') callback(null); return; }
        if (typeof callback === 'function') callback(resp || null);
      });
    } catch (e) { if (typeof callback === 'function') callback(null); }
  }

  function extractVisiblePageText() {
    try {
      const raw = (document.body && document.body.innerText) ? document.body.innerText : '';
      return String(raw).replace(/\s+/g, ' ').trim().slice(0, 4500);
    } catch (e) { return ''; }
  }

  const onWindowMessage = (ev) => {
    if (ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
    const src = ev.data.source;
    if (src !== 'RUNESTONE_HANS_IDE' && src !== 'RUNESTONE_GAME') return;
    if (!isExtensionContextValid()) return;

    const t = ev.data.type;
    if (t === 'HANS_EXT_PING') {
      safeSendRuntimeMessage({ type: 'HANS_BG_PING' }, (res) => {
        if (res && res.ok) {
          window.postMessage({ type: 'HANS_EXT_PONG', version: res.version || '1.1.0', discordUser: res.discordUser || null }, '*');
        }
      });
    } else if (t === 'HANS_EXT_LIST_TABS') {
      safeSendRuntimeMessage({ type: 'HANS_BG_LIST_TABS', reqId: ev.data.reqId || '' }, (res) => {
        window.postMessage(Object.assign({ type: 'HANS_EXT_TABS_REPLY', reqId: ev.data.reqId || '' }, res || { ok: false, tabs: [], error: 'Service worker unavailable.' }), '*');
      });
    } else if (t === 'HANS_EXT_CAPTURE_REQUEST') {
      safeSendRuntimeMessage({
        type: 'HANS_CAPTURE_VISIBLE_TAB',
        reqId: ev.data.reqId || '',
        captureMode: ev.data.captureMode || 'active',
        targetUrl: ev.data.targetUrl || '',
        targetTabId: ev.data.targetTabId || null,
        includeDomText: ev.data.includeDomText !== false,
        callerDomText: ev.data.captureMode === 'active' ? extractVisiblePageText() : '',
        callerTitle: document.title || '',
        callerUrl: location.href || ''
      }, (res) => {
        window.postMessage(Object.assign({ type: 'HANS_EXT_VISION_REPLY', reqId: ev.data.reqId || '' }, res || { ok: false, error: 'Extension service worker did not respond.' }), '*');
      });
    } else if (t === 'HANS_EXT_CHAT_AUTOPILOT') {
      safeSendRuntimeMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', reqId: ev.data.reqId || '', payload: ev.data.payload || {} }, (res) => {
        window.postMessage({ type: 'HANS_EXT_CHAT_AUTOPILOT_RESULT', reqId: ev.data.reqId || '', result: res || { ok: false, error: 'Extension worker unavailable.' } }, '*');
      });
    } else if (t === 'HANS_EXT_RELOAD_EXTENSION') {
      safeSendRuntimeMessage({ type: 'HANS_RELOAD_EXTENSION', reason: ev.data.reason || '', resumeMessage: ev.data.resumeMessage || '' }, (res) => {
        window.postMessage({ type: 'HANS_EXT_RELOAD_RESULT', reqId: ev.data.reqId || '', result: res || { ok: false, error: 'Extension worker unavailable.' } }, '*');
      });
    } else if (t === 'HANS_EXT_STATE_PUSH' || t === 'HANS_EXT_RES' || t === 'HANS_EXT_TELEMETRY') {
      safeSendRuntimeMessage(ev.data);
    }
  };
  window.addEventListener('message', onWindowMessage);

  function buildSafeCssSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id && /^[a-zA-Z][\w-]*$/.test(el.id)) return '#' + el.id;
    const escAttr = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const role = el.getAttribute('role'), aria = el.getAttribute('aria-label');
    if (el.getAttribute('contenteditable') === 'true') return el.tagName.toLowerCase() + '[contenteditable="true"]' + (role ? ('[role="' + escAttr(role) + '"]') : '') + (aria ? ('[aria-label="' + escAttr(aria) + '"]') : '');
    if (role && aria) return el.tagName.toLowerCase() + '[role="' + escAttr(role) + '"][aria-label="' + escAttr(aria) + '"]';
    const parts = [];
    let cur = el;
    for (let d = 0; cur && cur.nodeType === 1 && d < 4; d++, cur = cur.parentElement) {
      let seg = cur.tagName.toLowerCase();
      if (cur.id && /^[a-zA-Z][\w-]*$/.test(cur.id)) { parts.unshift('#' + cur.id); break; }
      const sibs = cur.parentElement ? Array.from(cur.parentElement.children).filter(c => c.tagName === cur.tagName) : [];
      if (sibs.length > 1) seg += ':nth-of-type(' + (sibs.indexOf(cur) + 1) + ')';
      parts.unshift(seg);
    }
    return parts.join(' > ');
  }

  function findChatInputNear(el) {
    const q = 'textarea, [contenteditable="true"], [role="textbox"], input[type="text"], input:not([type])';
    if (el && el.matches && el.matches(q)) return el;
    let cur = el;
    for (let i = 0; cur && i < 6; i++, cur = cur.parentElement) {
      const hit = cur.querySelector && cur.querySelector(q);
      if (hit) return hit;
    }
    return document.querySelector(q);
  }

  function startHansChatPickerOverlay() {
    if (window.__hansChatPickerCleanup) window.__hansChatPickerCleanup();
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #f59e0b;background:rgba(245,158,11,0.14);border-radius:4px;transition:all 60ms ease;';
    document.documentElement.appendChild(box);
    const cleanup = () => {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      if (box.parentNode) box.parentNode.removeChild(box);
      window.__hansChatPickerCleanup = null;
    };
    const onMove = (e) => {
      const r = e.target && e.target.getBoundingClientRect ? e.target.getBoundingClientRect() : null;
      if (!r) return;
      box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
    };
    const onKey = (e) => { if (e.key === 'Escape') cleanup(); };
    const onClick = (e) => {
      e.preventDefault(); e.stopPropagation();
      const picked = e.target;
      cleanup();
      const inputEl = findChatInputNear(picked);
      const logEl = (picked && picked.closest && picked.closest('[role="log"], [role="main"], main, section')) || document.querySelector('[role="log"], main') || document.body;
      safeSendRuntimeMessage({
        type: 'HANS_CHAT_PICKER_RESULT',
        target: {
          url: location.href || '', title: document.title || '',
          inputSelector: buildSafeCssSelector(inputEl || picked),
          containerSelector: buildSafeCssSelector(logEl)
        }
      });
    };
    window.__hansChatPickerCleanup = cleanup;
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
  }

  let _chatCacheDirty = true, _cachedChatState = null, _lastDomMutAt = Date.now();
  const FENCE_RE = new RegExp('\x60\x60\x60', 'g');
  const GEMINI_VALID_ROUTE_RE = /^\/(?:u\/\d+\/)?(?:app|agents?)(?:\/|$)/i;
  const GEMINI_SLUG_PATH_RE = /\/(?:app|agents?)\/[a-z0-9_-]{6,}/i;
  const isGeminiAgentRoute = () => /^(?:\/u\/\d+)?\/agents?(?:\/|$)/i.test(location.pathname || '') || /[?&](?:mode|tab)=agents?\b/i.test(location.search || '');
  const isSavedChatHistoryEl = (el) => Boolean(el && el.closest('conversations-list, recent-conversations, [class*="conversations-list" i], [class*="conversation-items" i], [class*="chat-history" i], [data-test-id*="conversation" i], [data-test-id*="history" i], [data-test-id*="recent" i], model-response, user-query, agent-response, agent-user-query, pre, code-block'));
  const findGeminiAgentNavTab = (requireVisible) => {
    const cands = Array.from(document.querySelectorAll('side-nav-action-button a, side-nav-action-button button, side-nav-action-button [role="button"], a[href*="/agent" i], [data-test-id*="agent" i], mat-sidenav a, mat-sidenav button, bard-sidenav a, bard-sidenav button, side-nav a, side-nav button, nav a, nav button, aside a, aside button, [role="navigation"] a, [role="navigation"] button'));
    for (const rawEl of cands) {
      const el = (rawEl.tagName === 'A' || rawEl.tagName === 'BUTTON') ? rawEl : (rawEl.querySelector('a, button') || rawEl);
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || isSavedChatHistoryEl(el)) continue;
      const href = String(el.getAttribute('href') || '').trim();
      if (/\/app\/[a-z0-9_-]{6,}/i.test(href) || /^https?:\/\/(?!gemini\.google\.com\b)/i.test(href)) continue;
      const testId = String(el.getAttribute('data-test-id') || rawEl.getAttribute('data-test-id') || el.closest('[data-test-id]')?.getAttribute('data-test-id') || '').trim();
      const aria = String(el.getAttribute('aria-label') || el.getAttribute('mattooltip') || '').replace(/\s+/g, ' ').trim();
      const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
      const hitHref = Boolean(href && /^(?:https:\/\/gemini\.google\.com)?(?:\/u\/\d+)?\/agents?(?:\/|[?#]|$)/i.test(href));
      const hitTestId = Boolean(testId && /\bagents?\b/i.test(testId) && !/conversation|history|recent/i.test(testId));
      const hitTxt = /^(?:gemini\s+)?agents?(?:\s+(?:new|beta|preview|experimental))?$/i.test(txt);
      const hitAria = /^(?:open\s+|switch\s+to\s+)?(?:gemini\s+)?agents?(?:\s+(?:new|beta|preview|tab|mode))?$/i.test(aria);
      if (!hitHref && !hitTestId && !hitTxt && !hitAria) continue;
      if (requireVisible && !document.hidden) {
        const st = window.getComputedStyle ? window.getComputedStyle(el) : null;
        if (st && (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0)) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
      }
      return el;
    }
    return null;
  };
  const isGeminiAgentNavSelected = () => {
    const navEl = findGeminiAgentNavTab(false);
    if (!navEl) return false;
    const host = navEl.closest('side-nav-action-button, mat-list-item, li') || navEl;
    return [navEl, host].some(n => Boolean(n && (
      n.getAttribute('aria-current') === 'page' ||
      n.getAttribute('aria-current') === 'true' ||
      n.getAttribute('aria-selected') === 'true' ||
      n.getAttribute('aria-pressed') === 'true' ||
      n.getAttribute('data-selected') === 'true' ||
      n.hasAttribute('selected') ||
      /\b(?:selected|active|is-active|activated|current|mat-mdc-list-item--activated)\b/i.test(String(n.className || ''))
    )));
  };
  const findGeminiComposerInput = (inputSelector) => {
    const isGoodInput = (el) => {
      if (!el || el.disabled || el.readOnly || el.getAttribute('aria-disabled') === 'true' || el.getAttribute('contenteditable') === 'false') return false;
      if (el.closest('mat-sidenav, bard-sidenav, side-nav, nav, aside, [role="navigation"], model-response, user-query, agent-response, agent-user-query, pre, code-block')) return false;
      if (!document.hidden && el.getBoundingClientRect) {
        const st = window.getComputedStyle ? window.getComputedStyle(el) : null;
        if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
      }
      return true;
    };
    const isGemini = /(?:^|\.)gemini\.google\.com$/i.test(location.hostname || '');
    const pool = document.querySelectorAll('rich-textarea .ql-editor[contenteditable="true"], rich-textarea [contenteditable="true"], .ql-editor[contenteditable="true"], [contenteditable="true"][role="textbox"], input-area-v2 [contenteditable="true"], input-area-v2 textarea, rich-textarea textarea, [aria-label*="Ask Gemini" i], [placeholder*="Ask Gemini" i], [class*="agent" i] [contenteditable="true"], [class*="agent" i] textarea, [class*="composer" i] [contenteditable="true"], [class*="composer" i] textarea, [class*="input-area" i] textarea, main [contenteditable="true"], main textarea, [role="main"] textarea, chat-window textarea');
    if (isGemini) {
      for (const c of pool) { if (isGoodInput(c)) return c; }
    }
    if (inputSelector) {
      try {
        const direct = document.querySelector(inputSelector);
        if (isGoodInput(direct)) return direct;
      } catch (e) {}
    }
    for (const c of pool) { if (isGoodInput(c)) return c; }
    const near = findChatInputNear(document.activeElement);
    return isGoodInput(near) ? near : null;
  };
  const readGeminiComposerText = (el) => {
    if (!el) return '';
    const raw = el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' ? (el.value || '') : (el.innerText || el.textContent || '');
    return String(raw).replace(/[\u200b\ufeff]/g, '').trim();
  };
  const findGeminiSendButton = (el) => {
    const okBtn = (b) => {
      if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
      if (b.classList.contains('stop') || /stop/i.test(b.getAttribute('aria-label') || '')) return false;
      if (b.closest('mat-sidenav, bard-sidenav, side-nav, nav, aside, [role="navigation"], model-response, user-query, pre, code-block')) return false;
      if (document.hidden) return true;
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const std = Array.from(document.querySelectorAll('button[aria-label*="Send message" i], button.send-button:not(.stop), button[aria-label="Send" i], [data-test-id="send-button"]')).find(okBtn);
    if (std) return std;
    const scope = (el && el.closest && el.closest('input-area-v2, rich-textarea, form, [class*="input-area" i], [class*="composer" i], [class*="prompt" i], [class*="agent" i]')) || el?.parentElement?.parentElement?.parentElement || document;
    return Array.from(scope.querySelectorAll('button, [role="button"]')).find(b => {
      if (!okBtn(b) || b.getAttribute('aria-haspopup')) return false;
      const lbl = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('mattooltip') || '') + ' ' + (b.getAttribute('data-test-id') || '')).replace(/\s+/g, ' ').trim();
      if (/\b(?:stop|cancel|mic|voice|speech|listen|attach|upload|file|image|add|plus|tools|mode|model|close|clear|menu|history|new)\b/i.test(lbl)) return false;
      const txt = String(b.textContent || '').replace(/\s+/g, ' ').trim();
      const iconEl = b.querySelector && b.querySelector('mat-icon, [data-mat-icon-name]');
      const icon = iconEl ? String(iconEl.getAttribute('data-mat-icon-name') || iconEl.getAttribute('fonticon') || iconEl.textContent || '').trim().toLowerCase() : '';
      return b.getAttribute('type') === 'submit'
        || /^(?:send(?:\s+message)?|submit|start(?:\s+(?:agent|task|run))?|run(?:\s+(?:agent|task))?|assign|create\s+task)$/i.test(txt)
        || /\b(?:send|submit|start\s+(?:agent|task)|run\s+agent)\b/i.test(lbl)
        || ['send', 'arrow_upward', 'north'].includes(icon);
    }) || null;
  };
  const queryGeminiModelEls = () => {
    const std = Array.from(document.querySelectorAll('model-response'));
    if (std.length > 0) return std;
    return Array.from(document.querySelectorAll('agent-response, agent-turn, [data-test-id*="agent-response" i], [data-test-id*="model-response" i], [data-message-author-role="assistant"], message-content'))
      .filter(el => !el.parentElement || !el.parentElement.closest('model-response, agent-response, agent-turn, [data-message-author-role="assistant"]'));
  };
  const queryGeminiUserEls = () => {
    const std = Array.from(document.querySelectorAll('user-query'));
    if (std.length > 0) return std;
    return Array.from(document.querySelectorAll('agent-user-query, [data-test-id*="user-query" i], [data-test-id*="user-prompt" i], [data-message-author-role="user"]'))
      .filter(el => !el.closest('mat-sidenav, bard-sidenav, side-nav, nav, aside, [role="navigation"]'));
  };

  const isRemoteGeminiStreaming = (scopeModel, scopeHasFooter) => {
    const isVisEl = (el) => {
      if (!el) return false;
      for (let p = el, d = 0; p && p.nodeType === 1 && d < 6; p = p.parentElement, d++) {
        if (p.hidden || p.getAttribute('aria-hidden') === 'true') return false;
        const pst = window.getComputedStyle ? window.getComputedStyle(p) : null;
        if (pst && (pst.display === 'none' || pst.visibility === 'hidden' || Number(pst.opacity) === 0)) return false;
      }
      const st = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (st && st.pointerEvents === 'none') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const hasVisibleStop = Array.from(document.querySelectorAll('button.stop, [data-test-id="stop-button"], [data-test-id*="stop-agent" i], [data-test-id*="pause-agent" i], button[aria-label*="Stop" i], button[aria-label*="Pause agent" i], [role="button"][aria-label*="Stop" i], rich-textarea button, input-area-v2 button, [class*="input-area" i] button, [class*="composer" i] button')).some(b => {
      if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
      if (b.closest('mat-sidenav, nav, aside, [role="navigation"], model-response')) return false;
      const iconEl = b.querySelector && b.querySelector('mat-icon, [data-mat-icon-name]');
      const iconName = iconEl ? String(iconEl.getAttribute('data-mat-icon-name') || iconEl.getAttribute('fonticon') || iconEl.textContent || '').trim().toLowerCase() : '';
      const isExplicitStop = b.classList.contains('stop') || b.getAttribute('data-test-id') === 'stop-button' || iconName === 'stop' || iconName === 'stop_circle';
      const lbl = String(b.getAttribute('aria-label') || b.getAttribute('mattooltip') || '').trim().toLowerCase();
      const bad = /\b(listen|audio|read|mic|speech|video|hans|autopilot|sharing|record|dictat)\b/;
      if (bad.test(lbl)) return false;
      if (!isExplicitStop) {
        const rawT = String(b.textContent || '').trim();
        const txt = rawT.length <= 36 ? rawT.replace(/\s+/g, ' ').toLowerCase() : '';
        const lblMatch = Boolean(lbl && /^(?:stop(?:\s+(?:response|generating|generation|streaming|answering|agent|task|run))?|pause\s+(?:agent|task))$/.test(lbl));
        const txtMatch = Boolean(txt && !bad.test(txt) && /^(?:stop(?:\s+(?:response|generating|generation|streaming|answering|agent|task|run))?|pause\s+(?:agent|task))$/.test(txt));
        if (!lblMatch && !txtMatch) return false;
      }
      return isVisEl(b);
    });
    if (hasVisibleStop) return true;
    if (scopeModel && scopeHasFooter) return false;
    const globalSpin = Array.from(document.querySelectorAll('[aria-busy="true"].streaming, .response-streaming, pending-request, .generating-indicator, .agent-working, .agent-running, [data-test-id*="agent-working" i], [data-test-id*="agent-running" i], model-thoughts [aria-busy="true"], main mat-progress-bar[mode="indeterminate"], main mat-progress-spinner[mode="indeterminate"]')).some(isVisEl);
    if (globalSpin) return true;
    if (!scopeModel) return false;
    return Array.from(scopeModel.querySelectorAll('[aria-busy="true"], mat-progress-bar, mat-spinner')).some(el => !el.closest('.thinking-indicator') && isVisEl(el));
  };

  function readHansChatMessages(containerSelector, opts) {
    const ignoreLocal = Boolean(opts && opts.ignoreLocalSend);
    const pendingLocalSend = !ignoreLocal && Boolean(window.__hansPendingSendTimer || window.__hansQueuedSendTimer || (window.__hansSendInFlight && (Date.now() - (window.__hansSendInFlightAt || 0)) < 12000));
    if (!containerSelector && !ignoreLocal && !pendingLocalSend && !_chatCacheDirty && _cachedChatState && !_cachedChatState.streaming && (Date.now() - (_cachedChatState._ts || 0)) < 4000) {
      return _cachedChatState;
    }
    let root = null;
    if (containerSelector) { try { root = document.querySelector(containerSelector); } catch (e) {} }
    root = root || document.querySelector('[role="log"], main') || document.body;
    const modelEls = queryGeminiModelEls();
    const lastModel = modelEls.length > 0 ? modelEls[modelEls.length - 1] : null;
    const uEls = queryGeminiUserEls();
    const lastUserEl = uEls.length ? uEls[uEls.length - 1] : null;
    const isGeminiHost = /(?:^|\.)gemini\.google\.com$/i.test(location.hostname || '');
    const awaitingModelReply = Boolean(isGeminiHost && lastUserEl && (!lastModel || Boolean(lastUserEl.compareDocumentPosition(lastModel) & Node.DOCUMENT_POSITION_PRECEDING)));
    // Turn footer containers & feedback controls (excludes code-block Copy buttons via closest('pre, code-block') guard; scroll-offset independent)
    const actionSel = 'message-actions, .response-footer, .actions-container-v2, .buttons-container-v2, thumb-up-button, button[aria-label*="Good response" i], button[aria-label*="Bad response" i]';
    const isVisibleNode = (n) => {
      if (!n || n.closest('pre, code-block')) return false;
      const st = window.getComputedStyle ? window.getComputedStyle(n) : null;
      if (st && (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0)) return false;
      const r = n.getBoundingClientRect();
      return (r.width > 0 && r.height > 0) || Boolean(n.offsetParent !== null || n.childElementCount > 0);
    };
    const hasTurnFooter = (el) => Boolean(el && Array.from(el.querySelectorAll(actionSel)).some(isVisibleNode));
    const lastHasFooter = hasTurnFooter(lastModel);
    const domHasActionsPattern = modelEls.some(hasTurnFooter);
    const domIdleMs = _lastDomMutAt ? (Date.now() - _lastDomMutAt) : 999999;
    const contentEl = lastModel ? (lastModel.querySelector('message-content, .model-response-text, .markdown') || lastModel) : null;
    const extractStructuredTurnText = (rootNode) => {
      if (!rootNode) return '';
      const rawTc = String(rootNode.textContent || '');
      let buf = '';
      const walk = (nd) => {
        if (!nd || buf.length >= 24200) return;
        if (nd.nodeType === 3) { buf += nd.nodeValue || ''; return; }
        if (nd.nodeType !== 1) return;
        const tag = nd.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'BUTTON') return;
        if (tag === 'BR') { buf += '\n'; return; }
        const isBlk = tag === 'P' || tag === 'DIV' || tag === 'LI' || tag === 'PRE' || tag === 'BLOCKQUOTE' || tag === 'TR' || tag === 'CODE-BLOCK' || /^H[1-6]$/.test(tag);
        if (isBlk && buf.length > 0 && !buf.endsWith('\n')) buf += '\n';
        for (let c = nd.firstChild; c; c = c.nextSibling) walk(c);
        if (isBlk && buf.length > 0 && !buf.endsWith('\n')) buf += '\n';
      };
      walk(rootNode);
      const out = buf.replace(/\n{3,}/g, '\n\n').trim();
      return (out || rawTc.trim()).slice(0, 24000);
    };
    const rawTurnText = contentEl ? extractStructuredTurnText(contentEl) : '';
    const curContentSig = `${uEls.length}:${modelEls.length}:${rawTurnText.length}:${lastHasFooter ? 1 : 0}:${rawTurnText.slice(-48)}`;
    const nowContentMs = Date.now();
    if (window.__hansLastContentSig !== curContentSig) {
      window.__hansLastContentSig = curContentSig;
      window.__hansLastContentChangeAt = nowContentMs;
    }
    const contentIdleMs = window.__hansLastContentChangeAt ? (nowContentMs - window.__hansLastContentChangeAt) : domIdleMs;
    const effIdleMs = Math.min(domIdleMs, contentIdleMs);
    const liveRemoteStreaming = isRemoteGeminiStreaming(awaitingModelReply ? null : lastModel, awaitingModelReply ? false : lastHasFooter);
    const unclosedFence = ((rawTurnText.match(FENCE_RE) || []).length % 2) === 1 && effIdleMs < 12000;
    const settledCompleteTurn = Boolean(isGeminiHost && !awaitingModelReply && !liveRemoteStreaming && lastModel && rawTurnText.length > 0 && !unclosedFence && ((lastHasFooter && effIdleMs >= 3000) || effIdleMs >= 25000));
    const remoteActive = Boolean(liveRemoteStreaming && !settledCompleteTurn);
    const skillApprovePending = Boolean(isGeminiHost && (awaitingModelReply || !lastHasFooter) && effIdleMs < 25000 && tryAutoApproveRunestoneSkill());
    const footerWaitActive = Boolean(!awaitingModelReply && domHasActionsPattern && !lastHasFooter && (remoteActive || effIdleMs < 4500));
    const lastModelIncomplete = Boolean(isGeminiHost && !awaitingModelReply && lastModel && (footerWaitActive || unclosedFence));
    const activeAwaitReply = Boolean(awaitingModelReply && (remoteActive || skillApprovePending || effIdleMs < 90000));
    const streamingReason = pendingLocalSend ? 'pendingLocalSend' : (remoteActive ? 'remoteActive' : (activeAwaitReply ? 'awaitingModelReply' : (skillApprovePending ? 'skillApprovePending' : (lastModelIncomplete ? 'lastModelIncomplete' : ''))));
    const streaming = Boolean(streamingReason);
    const extractPlanFromModelEl = (mEl) => {
      if (!mEl) return { block: '', goal: '' };
      const cEl = mEl.querySelector('message-content, .model-response-text, .markdown') || mEl;
      const planLines = [], seen = new Set();
      const pushLine = (st, body) => {
        const clean = String(body || '').replace(/\s+/g, ' ').trim();
        const key = clean.toLowerCase();
        if (clean && !seen.has(key)) {
          seen.add(key);
          planLines.push('- [' + st + '] ' + clean);
        }
      };
      for (const li of cEl.querySelectorAll('li')) {
        if (li.closest('pre, code-block')) continue;
        let own = '';
        for (let ci = 0; ci < li.childNodes.length; ci++) {
          const cn = li.childNodes[ci];
          if (cn.nodeName !== 'UL' && cn.nodeName !== 'OL') own += cn.textContent || '';
        }
        own = own.replace(/\s+/g, ' ').trim();
        if (!own) continue;
        let cb = null;
        for (let k = 0; k < li.children.length; k++) {
          const ch = li.children[k];
          if (ch.tagName === 'INPUT' && ch.type === 'checkbox') { cb = ch; break; }
        }
        const pm = /^(?:[-*•]|\d+\.)?\s*\[([ xX\/])\]\s+(.+)$/.exec(own);
        if (cb) {
          const st = pm ? pm[1].toLowerCase() : (cb.checked ? 'x' : ' ');
          pushLine(st, pm ? pm[2] : own.replace(/^\[([ xX\/])\]\s*/, ''));
        } else if (pm) {
          pushLine(pm[1].toLowerCase(), pm[2]);
        }
      }
      if (planLines.length < 2) {
        const clone = cEl.cloneNode(true);
        clone.querySelectorAll('pre, code-block').forEach(n => n.remove());
        const txt = String(clone.textContent || '');
        for (const m of txt.matchAll(/^[ \t]*(?:[-*•]|\d+\.)?[ \t]*\[([ xX\/])\][ \t]+(.+)$/gm)) {
          pushLine(m[1].toLowerCase(), m[2]);
        }
      }
      if (planLines.length < 2) return { block: '', goal: '' };
      const fullTxt = String(cEl.textContent || '');
      const gm = /^[ \t]*(?:[#>*+-]+[ \t]*)?(?:\*\*)?Master Goal:(?:\*\*)?[ \t]*(.+)$/im.exec(fullTxt)
        || /Active Master Plan(?:\s*[—:-]\s*|\s+)([^\n]+)/i.exec(fullTxt);
      return { block: planLines.join('\n'), goal: gm ? String(gm[1] || '').trim() : '' };
    };
    let domPlanBlock = '';
    if (!streaming && contentEl) {
      const lastPlan = extractPlanFromModelEl(lastModel);
      if (lastPlan.block && !/(?:^|\n)[ \t]*-[ \t]*\[[ xX\/]\]/.test(rawTurnText)) domPlanBlock = lastPlan.block;
    }
    let latestPlanBlock = domPlanBlock, latestPlanGoal = '';
    for (let mi = modelEls.length - 1; mi >= 0; mi--) {
      if (mi === modelEls.length - 1 && streaming) continue;
      const found = extractPlanFromModelEl(modelEls[mi]);
      if (found.block) {
        latestPlanBlock = found.block;
        latestPlanGoal = found.goal;
        break;
      }
    }
    const lastTurnText = domPlanBlock ? (rawTurnText + '\n' + domPlanBlock) : rawTurnText;
    const rawModelLen = lastModel ? String(lastModel.textContent || '').length : 0;
    let totalTranscriptChars = 0;
    for (let ui = 0; ui < uEls.length; ui++) totalTranscriptChars += String(uEls[ui].textContent || '').length;
    for (let mi = 0; mi < modelEls.length; mi++) totalTranscriptChars += String(modelEls[mi].textContent || '').length;
    const pageTextLen = lastModel ? (rawModelLen + (uEls.length * 40)) : String((root && root.textContent) || '').slice(0, 500).trim().length;
    const extractPreCodeText = (rootNode) => {
      const rawTc = String((rootNode && rootNode.textContent) || '');
      if (rawTc.includes('\n')) return rawTc.trim();
      let buf = '';
      const walk = (nd) => {
        if (!nd) return;
        if (nd.nodeType === 3) { buf += nd.nodeValue || ''; return; }
        if (nd.nodeType !== 1) return;
        const tag = nd.tagName;
        if (tag === 'BR') { buf += '\n'; return; }
        const isBlk = tag === 'DIV' || tag === 'P' || tag === 'LI';
        if (isBlk && buf.length > 0 && !buf.endsWith('\n')) buf += '\n';
        for (let c = nd.firstChild; c; c = c.nextSibling) walk(c);
        if (isBlk && buf.length > 0 && !buf.endsWith('\n')) buf += '\n';
      };
      walk(rootNode);
      return buf.trim();
    };
    const codeBlocks = (lastModel && !awaitingModelReply)
      ? Array.from(lastModel.querySelectorAll('pre, code-block'))
        .filter(el => el.tagName === 'PRE' || !el.querySelector('pre'))
        .map(el => {
          const cbRoot = el.tagName === 'CODE-BLOCK' ? el : el.closest('code-block');
          const hdrEl = cbRoot ? cbRoot.querySelector('.code-block-decoration span, .header-label') : null;
          const codeEl = el.tagName === 'PRE'
            ? (el.querySelector('code') || el)
            : (el.querySelector('code, .formatted-code-block-internal-container, .code-container') || el);
          const clsM = String((codeEl && codeEl.className) || '').match(/language-([a-z0-9_+-]+)/i);
          const lang = String((clsM && clsM[1]) || (hdrEl && hdrEl.textContent) || '').trim().toLowerCase();
          let codeTxt = extractPreCodeText(codeEl);
          if (!codeTxt && codeEl !== el) codeTxt = extractPreCodeText(el);
          if (hdrEl) {
            const hdrTxt = String(hdrEl.textContent || '').trim();
            if (hdrTxt && codeTxt.startsWith(hdrTxt + '\n')) codeTxt = codeTxt.slice(hdrTxt.length).trim();
            else if (codeEl === el && hdrTxt && codeTxt.startsWith(hdrTxt)) codeTxt = codeTxt.slice(hdrTxt.length).trim();
          }
          codeTxt = codeTxt.replace(/^copy(?:\s+code)?[ \t]*\r?\n/i, '').trim();
          return { lang, code: codeTxt };
        }).filter(b => b.code.length > 0)
      : [];
    const tailSrc = lastModel ? lastTurnText : String((root && root.textContent) || '').slice(-4000);
    const rawLines = tailSrc.split('\n').map(s => s.trim()).filter(s => s.length >= 2);
    const tail = rawLines.slice(-24);
    const turnSig = lastModel
      ? ('M' + modelEls.length + ':' + rawTurnText.length + ':' + codeBlocks.length + ':' + rawTurnText.slice(0, 64) + ':' + rawTurnText.slice(-64))
      : tail.join('|').slice(-320);
    const activitySig = 'M' + modelEls.length + ':U' + uEls.length + ':R' + rawModelLen + ':T' + rawTurnText.length + ':C' + codeBlocks.length;
    const rawUTxt = lastUserEl ? String(lastUserEl.textContent || '').trim() : '';
    const uTxt = rawUTxt.replace(/^(?:you\s+said|prompt)\s*[:\n]?\s*/i, '').trim();
    const lastUserWasHans = !uEls.length || /^(?:@?runestone\b|\[RS\s+(?:RECEIPT|CONTEXT\s+PACKET)\b|Hey\s+[—-]\s+this\s+is\s+Hans\b|Fresh\s+chat\s+handoff\s+for\s+RuneStone\b|Hans(?:\s+(?:Dry-run|Patcher|Self-Guard|\/selftest|Unread-File|Recovery)|:)\b|Applying\s+that\s+patch\s+failed\b|Confirmed\s+patch\s+triggered\b|Tyler\s+skipped\s+applying\b|\[HANS\s+LIVE\s+PLAYTEST|Continue\s+from\s+the\s+(?:message|Packet)\b)/i.test(uTxt) || /\[RS\s+(?:RECEIPT\s+v2|CONTEXT\s+PACKET\s+v1)\]/i.test(uTxt);
    const composerEl = findGeminiComposerInput('');
    const composerReady = Boolean(composerEl);
    const composerDraftLen = (!pendingLocalSend && composerEl) ? readGeminiComposerText(composerEl).length : 0;
    const activeModeLabels = isGeminiHost ? Array.from(document.querySelectorAll('bard-mode-switcher button, [data-test-id*="mode" i], [role="tab"], [role="radio"], mat-chip-option, mat-chip')).filter(el => {
      if (!isVisibleNode(el) || el.closest('a, nav, aside, [role="navigation"], pre, code-block')) return false;
      const sel = el.hasAttribute('selected') || el.getAttribute('data-selected') === 'true' || el.getAttribute('aria-current') === 'true' || el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true' || (el.getAttribute('aria-expanded') === 'true' && Boolean(el.closest('bard-mode-switcher, [data-test-id*="mode" i]'))) || /\b(?:selected|active|checked|is-active|mat-mdc-chip-selected)\b/i.test(String(el.className || ''));
      const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
      return sel && txt.length > 0 && txt.length <= 28 && !/new\s+chat|history|stop\b/i.test(txt);
    }).map(el => String(el.textContent || '').replace(/\s+/g, ' ').trim()).slice(0, 4) : [];
    if (isGeminiHost && (isGeminiAgentRoute() || isGeminiAgentNavSelected()) && !activeModeLabels.some(x => /\bagents?\b/i.test(x))) {
      activeModeLabels.unshift(isGeminiAgentRoute() ? 'AgentTab' : 'Agent');
    }
    const shellEl = isGeminiHost ? document.querySelector('chat-window, main, [role="main"]') : null;
    const shellRect = (!document.hidden && shellEl && shellEl.getBoundingClientRect) ? shellEl.getBoundingClientRect() : null;
    const domCollapsed = Boolean(isGeminiHost && !document.hidden && (!shellEl || (shellRect && (shellRect.width < 40 || shellRect.height < 40))));
    const domBlank = Boolean(isGeminiHost && (domCollapsed || (GEMINI_SLUG_PATH_RE.test(location.pathname || '') && modelEls.length === 0 && uEls.length === 0 && (!composerReady || !remoteActive))));
    let errorBanner = '';
    if (isGeminiHost && !remoteActive) {
      for (const eb of document.querySelectorAll('mat-snack-bar-container, [role="alert"], .error-container, .error-message')) {
        if (!eb || eb.closest('pre, code-block') || !isVisibleNode(eb)) continue;
        const et = String(eb.textContent || '').replace(/\s+/g, ' ').trim();
        if (et && !/\b\d+%\s+of\s+your\s+(?:current\s+)?usage\s+limit\b/i.test(et) && /(?:something went wrong|couldn't (?:load|generate|complete)|error occurred|try again|reload|connection lost|quota|rate limit|reached your limit|too many requests|you(?:'ve| have) hit your usage limit|offline|interrupted)/i.test(et)) {
          errorBanner = et.slice(0, 160);
          break;
        }
      }
    }
    const screenAnomaly = isGeminiHost ? {
      wrongRoute: !GEMINI_VALID_ROUTE_RE.test(location.pathname || ''),
      authRequired: Boolean(!composerReady && Array.from(document.querySelectorAll('a, button')).some(el => isVisibleNode(el) && /^(?:sign\s+in|log\s+in)$/i.test(String(el.textContent || '').replace(/\s+/g, ' ').trim()))),
      rateLimited: Boolean(errorBanner && /(?:quota|rate\s*limit|reached\s+your\s+limit|too\s+many\s+requests|usage\s+limit|try\s+again\s+(?:later|after|in\s+\d))/i.test(errorBanner)),
      retryBtnAvailable: Boolean(!remoteActive && Array.from(document.querySelectorAll('button, [role="button"]')).some(b => !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !b.closest('pre, code-block, mat-sidenav, nav') && isVisibleNode(b) && /^(?:retry|try\s+again|regenerate|reload\s+chat)$/i.test((String(b.getAttribute('aria-label') || '') + ' ' + String(b.textContent || '')).replace(/\s+/g, ' ').trim()))),
      blockingOverlay: Boolean(!remoteActive && document.querySelector('.cdk-overlay-backdrop.cdk-overlay-backdrop-showing, .cdk-overlay-pane [role="menu"], .cdk-overlay-pane [role="listbox"]')),
      emptyLastModelTurn: Boolean(!awaitingModelReply && !remoteActive && lastModel && rawTurnText.length === 0 && domIdleMs >= 8000),
      domCollapsed,
      composerDraftLen,
      composerFocused: Boolean(composerEl && (document.activeElement === composerEl || (composerEl.contains && composerEl.contains(document.activeElement)))),
      userTyping: Boolean((Date.now() - Number(window.__hansLastUserKeyAt || 0)) < 6000)
    } : null;
    const mediaCount = root ? root.querySelectorAll('user-query img, model-response img').length : 0;
    const out = { ok: true, streaming, streamingReason, remoteActive: Boolean(remoteActive), domIdleMs, unansweredUserTail: Boolean(awaitingModelReply), composerReady, composerDraftLen, activeModeLabels, screenAnomaly, domBlank, errorBanner, mediaCount, latestPlanBlock, latestPlanGoal, lastUserText: uTxt, tabHidden: Boolean(document.hidden), awaitingModelReply: activeAwaitReply, modelCount: modelEls.length, userCount: uEls.length, pageTextLen, totalTranscriptChars, activitySig, lastUserWasHans, lastTurnText, codeBlocks, messages: tail, hash: turnSig, title: document.title || '', url: location.href || '' };
    if (!containerSelector && !ignoreLocal) { _cachedChatState = Object.assign({ _ts: Date.now() }, out); _chatCacheDirty = false; }
    return out;
  }

  function pasteImagesIntoChatInput(el, images) {
    if (!el || !Array.isArray(images) || images.length === 0 || typeof DataTransfer === 'undefined') return 0;
    let attached = 0;
    try {
      const dt = new DataTransfer();
      for (const img of images.slice(0, 5)) {
        if (!img || !img.base64) continue;
        try {
          const bin = atob(String(img.base64).replace(/^data:[^;]+;base64,/, ''));
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const file = new File([bytes], img.name || ('hans_snap_' + Date.now() + '.jpg'), { type: img.mime || 'image/jpeg' });
          dt.items.add(file);
          attached++;
        } catch (_) {}
      }
      if (attached > 0) {
        el.focus();
        const pasteEv = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
        el.dispatchEvent(pasteEv);
      }
    } catch (e) {}
    return attached;
  }

  const cancelPendingHansSend = () => {
    if (window.__hansPendingSendTimer) { clearTimeout(window.__hansPendingSendTimer); window.__hansPendingSendTimer = null; }
    if (window.__hansQueuedSendTimer) { clearTimeout(window.__hansQueuedSendTimer); window.__hansQueuedSendTimer = null; }
    window.__hansSendSeq = (window.__hansSendSeq || 0) + 1;
    window.__hansSendInFlight = false;
    try {
      const ds = document.documentElement && document.documentElement.dataset;
      if (ds) delete ds.hansPendingUntil;
    } catch (e) {}
    return { ok: true, cancelled: true };
  };

function sendHansChatMessage(inputSelector, text, images) {
  const _rawMsgTxt = String(text || '').trim();
  if (!_rawMsgTxt) return Promise.resolve({ ok: false, error: 'Empty message.' });
  const _onGeminiHost = /(?:^|\.)gemini\.google\.com$/i.test(location.hostname || '');
  const msgTxt = (_onGeminiHost && !/^@runestone\b/i.test(_rawMsgTxt)) ? ('@runestone ' + _rawMsgTxt) : _rawMsgTxt;
  const normCmp = (v) => String(v || '').trim().replace(/^@?runestone\s+/i, '').replace(/\s*\[Hans Undelivered-Reply Re-send #\d+[^\]]*\]/gi, '').replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '<TS>').replace(/\[Budget:\s*[^\]]+\]/g, '[Budget]').replace(/\b(?:DC|TRI|ipcRetry|writeErr|patchFail|agyFlaps|rollbacks)[:=]\d+\b/g, 'N').replace(/\s+/g, ' ');
  const candNorm = normCmp(msgTxt), mid = Math.floor(candNorm.length / 2), sig = candNorm.slice(0, 140) + ':' + candNorm.slice(mid, mid + 64) + ':' + candNorm.slice(-90) + ':' + (Array.isArray(images) ? images.length : 0);
  const isAlreadyInDom = () => { try { return queryGeminiUserEls().slice(-2).some(uq => { const r = normCmp(uq.textContent || ''); return Boolean(r && candNorm && r.slice(0, 100) === candNorm.slice(0, 100) && r.slice(-50) === candNorm.slice(-50)); }); } catch (e) { return false; } };
  const now = Date.now(), ds = (document.documentElement && document.documentElement.dataset) ? document.documentElement.dataset : null;
  let ssPrev = null, recentList = Array.isArray(window.__hansRecentSends) ? window.__hansRecentSends : [];
  try { ssPrev = JSON.parse(sessionStorage.getItem('rs_hans_bridge_last_send_v1') || 'null'); const sr = JSON.parse(sessionStorage.getItem('rs_hans_bridge_recent_sends_v1') || '[]'); if (Array.isArray(sr)) recentList = recentList.concat(sr); } catch (e) {}
  recentList = recentList.filter(r => r && r.sig && (now - Number(r.at || 0)) < 60000);
  if ((window.__hansLastSentSig === sig && (now - (window.__hansLastSentAt || 0)) < 60000) || Boolean(ds && ((ds.hansLastSig === sig && (now - Number(ds.hansLastAt || 0)) < 60000) || (ds.hansClickedSig === sig && (now - Number(ds.hansClickedAt || 0)) < 60000))) || Boolean(ssPrev && ssPrev.sig === sig && (now - Number(ssPrev.at || 0)) < 60000) || recentList.some(r => r.sig === sig) || isAlreadyInDom()) return Promise.resolve({ ok: true, skippedDuplicate: true, reason: 'duplicate_within_60s_or_dom' });
  const isGeminiHost = /(?:^|\.)gemini\.google\.com$/i.test(location.hostname || '');
  const isAwaitingGeminiReply = () => {
    if (!isGeminiHost) return false;
    try {
      const st = readHansChatMessages('', { ignoreLocalSend: true });
      return Boolean(st && (st.streaming || st.awaitingModelReply));
    } catch (e) { return false; }
  };
  const lastAny = Math.max(Number(window.__hansLastAnySendAt || 0), Number((ds && ds.hansLastAnySendAt) || 0), Number((ssPrev && ssPrev.at) || 0));
  if (Boolean(window.__hansSendInFlight && (now - Number(window.__hansSendInFlightAt || 0)) < 12000) || window.__hansPendingSendTimer || (ds && Number(ds.hansPendingUntil || 0) > now) || (lastAny > 0 && (now - lastAny) < 4500)) {
    return Promise.resolve({ ok: false, skippedStreaming: true, skippedCooldown: true, error: 'global_send_cooldown_active' });
  }
  if (isAwaitingGeminiReply()) return Promise.resolve({ ok: false, skippedStreaming: true, error: 'gemini_currently_streaming_or_awaiting_reply' });
  let el = findGeminiComposerInput(inputSelector);
  if (!el) return Promise.resolve({ ok: false, skippedStreaming: Boolean(document.hidden), deferredBackground: Boolean(document.hidden), error: 'Chat input element not found on tab.' });
  const _existingDraft = readGeminiComposerText(el);
  const _isHansDraft = /^(?:\s*@?runestone\b|\s*\[RS (?:RECEIPT|CONTEXT|AUDIT|CLEANUP|FULL REGRESSION)|\s*Hans(?: Self-Guard| Deterministic Harness| Pre-Apply)|\s*Continue from the message\/Packet\b|[\s\S]{0,40}📦\s*Packet)/i.test(_existingDraft);
  const _hasUserDraft = Boolean(_existingDraft && !_isHansDraft);
  const _keyAgeMs = Date.now() - Number(window.__hansLastUserKeyAt || 0);
  if ((_hasUserDraft && ((document.activeElement === el || el.contains(document.activeElement)) || _keyAgeMs < 15000)) || (!_existingDraft && _keyAgeMs < 2500)) {
    return Promise.resolve({ ok: false, skippedStreaming: true, deferredUserTyping: true, error: 'user_typing_in_composer' });
  }
  if (_existingDraft && _isHansDraft && normCmp(_existingDraft) === candNorm) {
    const _sameSendBtn = findGeminiSendButton(el);
    if (_sameSendBtn && !_sameSendBtn.disabled && _sameSendBtn.getAttribute('aria-disabled') !== 'true') {
      window.__hansSendInFlight = true; window.__hansSendInFlightAt = now;
      if (ds) ds.hansPendingUntil = String(now + 12000);
      if (!document.hidden) { try { el.focus(); } catch (e) { console.warn('[HansBridge] retry focus skipped:', e && e.message); } }
      if (/^@runestone\b/i.test(_existingDraft)) {
        const _sameMenu = document.querySelector('.cdk-overlay-pane [role="listbox"], .cdk-overlay-pane [role="menu"], .cdk-overlay-pane mat-option');
        if (_sameMenu) { try { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true })); } catch (e) { console.warn('[HansBridge] retry escape failed:', e && e.message); } }
      }
      const _sameFlushed = () => {
        const rem = readGeminiComposerText(el);
        return !rem || rem.length < Math.floor(_existingDraft.length * 0.5) || isAlreadyInDom() || isAwaitingGeminiReply();
      };
      const _finishSameOk = (resSame, extra) => {
        if (ds) ds.hansPendingUntil = '0';
        window.__hansSendInFlight = false;
        window.__hansLastSentSig = sig; window.__hansLastSentAt = Date.now(); window.__hansLastAnySendAt = window.__hansLastSentAt;
        if (ds) { ds.hansLastSig = sig; ds.hansLastAt = String(window.__hansLastSentAt); ds.hansLastAnySendAt = String(window.__hansLastSentAt); }
        resSame(Object.assign({ ok: true, submittedExistingDraft: true }, extra || {}));
      };
      try { _sameSendBtn.click(); } catch (e) { console.warn('[HansBridge] retry click failed:', e && e.message); }
      return new Promise((resSame) => {
        setTimeout(() => {
          if (_sameFlushed() || !findGeminiSendButton(el)) { _finishSameOk(resSame); return; }
          if (!document.hidden) { try { el.focus(); } catch (e) { console.warn('[HansBridge] retry enter focus skipped:', e && e.message); } }
          for (const evType of ['keydown', 'keypress', 'keyup']) {
            try { el.dispatchEvent(new KeyboardEvent(evType, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })); } catch (e) { console.warn('[HansBridge] retry enter event failed:', e && e.message); }
          }
          setTimeout(() => {
            if (_sameFlushed() || !findGeminiSendButton(el)) { _finishSameOk(resSame, { viaRetryEnter: true }); return; }
            if (ds) ds.hansPendingUntil = '0';
            window.__hansSendInFlight = false;
            resSame({ ok: false, skippedStreaming: true, skippedCooldown: true, error: 'hans_same_draft_already_in_composer' });
          }, _existingDraft.length > 8000 ? 1400 : 800);
        }, _existingDraft.length > 8000 ? 2200 : 900);
      });
    }
    return Promise.resolve({ ok: false, skippedStreaming: true, skippedCooldown: true, error: 'hans_same_draft_already_in_composer' });
  }
  window.__hansSendInFlight = true; window.__hansSendInFlightAt = now;
  if (ds) ds.hansPendingUntil = String(now + 12000);
  if (!document.hidden) { try { el.focus(); } catch (e) {} }
  let pastedImgs = 0;
  const fireInput = () => {
    try { el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: false, inputType: 'insertFromPaste', data: null })); } catch (e) { el.dispatchEvent(new Event('input', { bubbles: true })); }
    try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
  };
  const clearEditableClean = () => {
    try {
      if (!document.hidden && typeof document.execCommand === 'function') {
        el.focus();
        const sel = window.getSelection && window.getSelection();
        if (sel) {
          const rng = document.createRange();
          rng.selectNodeContents(el);
          sel.removeAllRanges();
          sel.addRange(rng);
        }
        document.execCommand('delete', false, null);
      }
    } catch (e) {}
    if (readGeminiComposerText(el).length > 0) {
      el.textContent = '';
      try { el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: false, inputType: 'deleteContentBackward', data: null })); } catch (e) { try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) {} }
    }
  };
  const setComposerText = (val) => {
    const sVal = String(val || '');
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, sVal); else el.value = sVal;
      fireInput();
      return;
    }
    el.classList.remove('ql-blank');
    const qlWrap = el.closest && el.closest('.ql-container, rich-textarea');
    if (qlWrap) qlWrap.classList.remove('ql-blank');
    if (!sVal) {
      clearEditableClean();
      if (el.classList.contains('ql-editor') || el.closest('rich-textarea')) {
        const p = document.createElement('p');
        p.appendChild(document.createElement('br'));
        el.replaceChildren(p);
      } else {
        el.textContent = '';
      }
      fireInput();
      return;
    }
    const normNoWs = (s) => String(s || '').replace(/\s+/g, '');
    const expectedMinNoWs = Math.max(1, Math.floor(normNoWs(sVal).length * 0.88));
    const hasFullPayload = () => normNoWs(readGeminiComposerText(el)).length >= expectedMinNoWs;
    const isQuillRich = Boolean(el.classList.contains('ql-editor') || (el.closest && el.closest('rich-textarea')));
    if (!document.hidden && typeof DataTransfer !== 'undefined' && typeof ClipboardEvent === 'function') {
      try {
        clearEditableClean();
        if (readGeminiComposerText(el).length === 0) {
          el.focus();
          const dtTxt = new DataTransfer();
          dtTxt.setData('text/plain', sVal);
          const pEv = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dtTxt });
          el.dispatchEvent(pEv);
          if (hasFullPayload()) {
            fireInput();
            return;
          }
        }
      } catch (e) {}
    }
    if (!document.hidden && sVal.length <= 48000 && typeof document.execCommand === 'function') {
      try {
        clearEditableClean();
        el.focus();
        const sel = window.getSelection && window.getSelection();
        if (sel) {
          const rng = document.createRange();
          rng.selectNodeContents(el);
          sel.removeAllRanges();
          sel.addRange(rng);
        }
        if (document.execCommand('insertText', false, sVal) && hasFullPayload()) {
          fireInput();
          return;
        }
      } catch (e) {}
    }
    clearEditableClean();
    if (!document.hidden) {
      try {
        el.focus();
        const bEv = new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertFromPaste', data: sVal });
        el.dispatchEvent(bEv);
      } catch (e) {}
    }
    if (!hasFullPayload()) {
      if (isQuillRich) {
        const frag = document.createDocumentFragment();
        const lines = sVal.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          const p = document.createElement('p');
          if (lines[i]) p.textContent = lines[i];
          else p.appendChild(document.createElement('br'));
          frag.appendChild(p);
        }
        el.replaceChildren(frag);
      } else {
        el.textContent = sVal;
      }
    }
    try { el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: false, inputType: 'insertText', data: sVal.slice(0, 120) })); } catch (e) {}
    fireInput();
  };
  setComposerText(msgTxt);
  pastedImgs = pasteImagesIntoChatInput(el, images);
  if (window.__hansPendingSendTimer) { clearTimeout(window.__hansPendingSendTimer); window.__hansPendingSendTimer = null; }
  const sendSeq = (window.__hansSendSeq = (window.__hansSendSeq || 0) + 1);
  return new Promise((resolve) => {
    let sendTries = 0, triedBgEnter = false, settled = false;
    const done = (res) => { if (!settled) { settled = true; resolve(res); } };
    const recordSentOk = (extra) => {
      const clickTs = Date.now();
      _lastDomMutAt = clickTs; _chatCacheDirty = true;
      window.__hansLastAnySendAt = clickTs; window.__hansLastSentSig = sig; window.__hansLastSentAt = clickTs;
      recentList.push({ sig, at: clickTs }); window.__hansRecentSends = recentList.slice(-8);
      if (ds) { ds.hansPendingUntil = '0'; ds.hansLastSig = sig; ds.hansLastAt = String(clickTs); ds.hansClickedSig = sig; ds.hansClickedAt = String(clickTs); ds.hansLastAnySendAt = String(clickTs); }
      try { sessionStorage.setItem('rs_hans_bridge_last_send_v1', JSON.stringify({ sig, at: clickTs })); sessionStorage.setItem('rs_hans_bridge_recent_sends_v1', JSON.stringify(window.__hansRecentSends)); } catch (e) {}
      setTimeout(() => { if (window.__hansSendSeq === sendSeq) window.__hansSendInFlight = false; }, 1800);
      done(Object.assign({ ok: true, sent: msgTxt, attachedImages: pastedImgs }, extra || {}));
    };
    const clickSendOrWait = () => {
      window.__hansPendingSendTimer = null; if (window.__hansSendSeq !== sendSeq) { done({ ok: false, error: 'send_cancelled' }); return; }
      try {
        if (!el.isConnected) {
          const reEl = findGeminiComposerInput(inputSelector);
          if (reEl) el = reEl;
        }
        const curTxt = readGeminiComposerText(el);
        if (triedBgEnter && (!curTxt || isAlreadyInDom())) { recordSentOk({ viaBackgroundEnter: true }); return; }
        if (!curTxt) {
          if (isAlreadyInDom() || isAwaitingGeminiReply()) { recordSentOk({ flushedEarly: true }); return; }
          if (sendTries < 3) {
            sendTries++;
            setComposerText(msgTxt);
            window.__hansPendingSendTimer = setTimeout(clickSendOrWait, 140);
            return;
          }
          if (ds) ds.hansPendingUntil = '0';
          window.__hansSendInFlight = false;
          done({ ok: false, skippedStreaming: true, deferredBackground: Boolean(document.hidden), error: 'input_cleared_before_send' });
          return;
        }
        if (isAlreadyInDom() || isAwaitingGeminiReply()) { if (ds) ds.hansPendingUntil = '0'; window.__hansSendInFlight = false; const dup = isAlreadyInDom(); done({ ok: dup, skippedDuplicate: dup, skippedStreaming: !dup, error: dup ? '' : 'gemini_currently_streaming_or_awaiting_reply' }); return; }
        const msgCleanLen = msgTxt.replace(/\r/g, '').trim().length;
        const curCleanLen = curTxt.replace(/\r/g, '').trim().length;
        if (!triedBgEnter && sendTries < 3 && (curCleanLen < Math.max(1, Math.floor(msgCleanLen * 0.90)) || curCleanLen > Math.max(msgCleanLen + 64, Math.ceil(msgCleanLen * 1.12)))) {
          sendTries++;
          setComposerText(msgTxt);
          window.__hansPendingSendTimer = setTimeout(clickSendOrWait, 140);
          return;
        }
        if (/^@runestone\b/i.test(curTxt)) {
          const openMenu = document.querySelector('.cdk-overlay-pane [role="listbox"], .cdk-overlay-pane [role="menu"], .cdk-overlay-pane mat-option');
          if (openMenu) { try { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true })); } catch (e) {} }
        }
        const btn = findGeminiSendButton(el);
        if (btn && !(btn.classList.contains('stop') || /stop/i.test(btn.getAttribute('aria-label') || '')) && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') {
          const clickTs = Date.now();
          if (ds && ds.hansClickedSig === sig && (clickTs - Number(ds.hansClickedAt || 0)) < 60000) { ds.hansPendingUntil = '0'; window.__hansSendInFlight = false; done({ ok: true, skippedDuplicate: true, reason: 'already_clicked_same_sig' }); return; }
          if (ds && Number(ds.hansLastAnySendAt || 0) > 0 && (clickTs - Number(ds.hansLastAnySendAt || 0)) < 4500) { ds.hansPendingUntil = '0'; window.__hansSendInFlight = false; done({ ok: false, skippedStreaming: true, skippedCooldown: true, error: 'send_click_cooldown' }); return; }
          const preUserCnt = queryGeminiUserEls().length;
          const preCompLen = curTxt.length;
          if (ds) { ds.hansClickedSig = sig; ds.hansClickedAt = String(clickTs); }
          btn.click();
          const readComposer = () => readGeminiComposerText(el);
          const clearClickStamp = () => { if (ds && ds.hansClickedSig === sig) { ds.hansClickedSig = ''; ds.hansClickedAt = '0'; } };
          const didFlush = () => {
            const rem = readComposer();
            return !rem || rem.length < Math.floor(preCompLen * 0.5) || queryGeminiUserEls().length > preUserCnt || isAlreadyInDom() || isAwaitingGeminiReply();
          };
          if (!document.hidden) {
            window.__hansPendingSendTimer = setTimeout(() => {
              window.__hansPendingSendTimer = null;
              if (window.__hansSendSeq !== sendSeq) { clearClickStamp(); done({ ok: false, error: 'send_cancelled' }); return; }
              if (didFlush()) { recordSentOk(); return; }
              const stillIdleBtn = findGeminiSendButton(el);
              if (!stillIdleBtn) { recordSentOk({ sendBtnTransitioned: true }); return; }
              try { el.focus(); } catch (e) {}
              for (const evType of ['keydown', 'keypress', 'keyup']) {
                try { el.dispatchEvent(new KeyboardEvent(evType, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })); } catch (e) {}
              }
              window.__hansPendingSendTimer = setTimeout(() => {
                window.__hansPendingSendTimer = null;
                if (window.__hansSendSeq !== sendSeq) { clearClickStamp(); done({ ok: false, error: 'send_cancelled' }); return; }
                if (didFlush() || !findGeminiSendButton(el)) { recordSentOk({ viaVisibleEnterFallback: true }); return; }
                clearClickStamp();
                if (ds) ds.hansPendingUntil = '0';
                window.__hansSendInFlight = false;
                done({ ok: false, skippedStreaming: true, error: 'visible_click_and_enter_did_not_flush_composer' });
              }, preCompLen > 8000 ? 1200 : 750);
            }, preCompLen > 8000 ? 2200 : 900);
            return;
          }
          if (document.hidden) {
            window.__hansPendingSendTimer = setTimeout(() => {
              window.__hansPendingSendTimer = null;
              if (window.__hansSendSeq !== sendSeq) { clearClickStamp(); done({ ok: false, error: 'send_cancelled' }); return; }
              try {
                if (didFlush() || !findGeminiSendButton(el)) { recordSentOk(); return; }
                for (const evType of ['keydown', 'keypress', 'keyup']) {
                  el.dispatchEvent(new KeyboardEvent(evType, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
                }
                window.__hansPendingSendTimer = setTimeout(() => {
                  window.__hansPendingSendTimer = null;
                  if (window.__hansSendSeq !== sendSeq) { clearClickStamp(); done({ ok: false, error: 'send_cancelled' }); return; }
                  if (didFlush() || !findGeminiSendButton(el)) { recordSentOk({ viaBackgroundEnter: true }); return; }
                  clearClickStamp();
                  if (document.activeElement !== el) setComposerText('');
                  if (ds) ds.hansPendingUntil = '0';
                  window.__hansSendInFlight = false;
                  done({ ok: false, skippedStreaming: true, deferredBackground: true, error: 'background_tab_click_ignored' });
                }, 550);
              } catch (e) {
                clearClickStamp();
                if (ds) ds.hansPendingUntil = '0';
                window.__hansSendInFlight = false;
                done({ ok: false, skippedStreaming: true, deferredBackground: true, error: 'background_tab_click_ignored' });
              }
            }, 420);
            return;
          }
          recordSentOk();
          return;
        }
        if (!triedBgEnter && ((document.hidden && sendTries >= 1) || (!document.hidden && sendTries >= 8))) {
          triedBgEnter = true;
          if (!document.hidden) { try { el.focus(); } catch (e) {} }
          for (const evType of ['keydown', 'keypress', 'keyup']) {
            try { el.dispatchEvent(new KeyboardEvent(evType, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })); } catch (e) {}
          }
          window.__hansPendingSendTimer = setTimeout(clickSendOrWait, document.hidden ? 120 : 320);
          return;
        }
        const maxTries = document.hidden ? (pastedImgs > 0 ? 8 : 4) : 26;
        if (sendTries++ < maxTries) { window.__hansPendingSendTimer = setTimeout(clickSendOrWait, 150); return; }
        if (document.hidden && document.activeElement !== el && readGeminiComposerText(el) === msgTxt) setComposerText('');
        if (ds) ds.hansPendingUntil = '0';
        window.__hansSendInFlight = false;
        done({ ok: false, skippedStreaming: true, deferredBackground: Boolean(document.hidden), error: document.hidden ? 'background_tab_throttled' : 'send_button_not_ready' });
      } catch (e) { if (ds) ds.hansPendingUntil = '0'; if (window.__hansSendSeq === sendSeq) window.__hansSendInFlight = false; done({ ok: false, skippedStreaming: Boolean(document.hidden), error: String(e && e.message || e) }); }
    };
    if (document.hidden && pastedImgs === 0) Promise.resolve().then(clickSendOrWait);
    else window.__hansPendingSendTimer = setTimeout(clickSendOrWait, pastedImgs > 0 ? 520 : 180);
  });
}

  async function prepareGeminiFreshChat(opts) {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    const isVis = (el) => {
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      const st = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (st && (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0)) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const isConversationNavItem = (el) => Boolean(!el || el.tagName === 'A' || el.closest('a, mat-sidenav, conversations-list, recent-conversations, bard-sidenav, side-nav, nav, aside, [role="navigation"], [class*="sidenav" i], [class*="conversation" i], [class*="chat-history" i], [data-test-id*="conversation" i], [data-test-id*="history" i], model-response, user-query'));
    const isUiControl = (el) => Boolean(el && !isConversationNavItem(el));
    const elTxt = (el) => String((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
    const elLbl = (el) => ((el && (el.getAttribute('aria-label') || '')) + ' ' + (el && (el.getAttribute('mattooltip') || '')) + ' ' + elTxt(el)).replace(/\s+/g, ' ').trim();
    const isSelected = (el) => Boolean(el && (
      el.getAttribute('aria-pressed') === 'true' ||
      el.getAttribute('aria-selected') === 'true' ||
      el.getAttribute('aria-checked') === 'true' ||
      el.getAttribute('aria-current') === 'true' ||
      el.getAttribute('data-selected') === 'true' ||
      el.hasAttribute('selected') ||
      /\b(?:selected|active|checked|is-active|mat-mdc-chip-selected|mdc-evolution-chip--selected)\b/i.test(String(el.className || ''))
    ));
    const detectActiveAgentOrTaskMode = () => {
      if (isGeminiAgentRoute() || isGeminiAgentNavSelected()) return 'agent';
      const chipMatch = Array.from(document.querySelectorAll('button[aria-label*="Deselect Task" i], button[aria-label*="Remove Task" i], button[aria-label*="Deselect Agent" i], button[aria-label*="Remove Agent" i], mat-chip-row mat-chip, .selected-tool-chip, .tool-chip')).find(el => isVis(el) && isUiControl(el) && /\b(?:agents?|tasks?)\b/i.test(elLbl(el)) && !/multitask|new\s+chat/i.test(elLbl(el)));
      if (chipMatch) {
        const lbl = elLbl(chipMatch);
        return /\bagents?\b/i.test(lbl) ? 'agent' : 'task';
      }
      const modeEl = Array.from(document.querySelectorAll('bard-mode-switcher button, [data-test-id*="mode" i], [role="tab"], [role="radio"], [role="menuitemradio"], [role="option"], mat-chip-option, button')).find(el => {
        if (!isVis(el) || !isUiControl(el)) return false;
        const t = elTxt(el), l = elLbl(el);
        if (/multitask|new\s+chat|stop\b/i.test(l)) return false;
        if (isSelected(el) && /\b(?:agents?|tasks?)(?:\s+mode)?\b/i.test(l)) return true;
        if (!el.getAttribute('aria-haspopup') && el.closest('bard-mode-switcher, [data-test-id*="mode" i]') && isSelected(el) && /^(?:agents?|tasks?)(?:\s+mode)?$/i.test(t)) return true;
        return false;
      });
      if (!modeEl) return '';
      return /\bagents?\b/i.test(elLbl(modeEl)) ? 'agent' : 'task';
    };
    const currentDetectedMode = () => detectActiveAgentOrTaskMode();
    const isAgentModeActive = () => currentDetectedMode() === 'agent';
    const isTaskModeActive = () => Boolean(currentDetectedMode());
    const resetBridgeSendMemory = () => {
      window.__hansLastSentSig = '';
      window.__hansLastAnySendAt = 0;
      window.__hansRecentSends = [];
      const ds = document.documentElement && document.documentElement.dataset;
      if (ds) { ds.hansLastSig = ''; ds.hansClickedSig = ''; ds.hansLastAnySendAt = '0'; ds.hansPendingUntil = '0'; }
      try {
        sessionStorage.removeItem('rs_hans_bridge_last_send_v1');
        sessionStorage.removeItem('rs_hans_bridge_recent_sends_v1');
      } catch (e) {}
      _chatCacheDirty = true;
      _cachedChatState = null;
    };
    const clickSidebarAgentTab = async () => {
      let agTab = findGeminiAgentNavTab(true), openedDrawer = false;
      if (!agTab) {
        const menuCands = Array.from(document.querySelectorAll('button[aria-label*="Main menu" i], button[aria-label*="Expand menu" i], button[aria-label*="Open menu" i], [data-test-id="side-nav-menu-button"]'));
        const menuBtn = menuCands.find(isVis) || (document.hidden ? menuCands[0] || null : null);
        if (menuBtn) { menuBtn.click(); openedDrawer = true; await wait(340); agTab = findGeminiAgentNavTab(true) || findGeminiAgentNavTab(false); }
        else if (document.hidden) agTab = findGeminiAgentNavTab(false);
      }
      if (!agTab) return false;
      const prevPath = location.pathname || '';
      agTab.click();
      for (let aw = 0; aw < 14; aw++) {
        await wait(240);
        if (isGeminiAgentRoute() || isGeminiAgentNavSelected() || (location.pathname || '') !== prevPath) break;
      }
      if (openedDrawer) {
        const backdrop = document.querySelector('.mat-drawer-backdrop.mat-drawer-shown');
        if (backdrop && isVis(backdrop)) { backdrop.click(); await wait(180); }
      }
      return true;
    };
    let clickedNewChat = false;
    let clickedTaskFeature = false;
    let clickedAgentTab = false;
    const preferAgentTab = Boolean(opts && (opts.preferAgentTab === true || opts.switchToAgentTab === true));
    try {
      for (let w = 0; w < 10; w++) {
        if (findGeminiComposerInput('')) break;
        await wait(350);
      }
      const countMsgs = () => queryGeminiModelEls().length + queryGeminiUserEls().length;
      if (opts && opts.switchToAgentTab === true && !isGeminiAgentRoute() && !isGeminiAgentNavSelected()) {
        clickedAgentTab = await clickSidebarAgentTab();
        if (clickedAgentTab) {
          clickedTaskFeature = true;
          resetBridgeSendMemory();
        }
      }
      if (opts && opts.clickNewChat && !isGeminiAgentRoute() && (countMsgs() > 0 || GEMINI_SLUG_PATH_RE.test(location.pathname || ''))) {
        const ncSel = 'button[aria-label*="New chat" i], a[aria-label*="New chat" i], [data-test-id="new-chat-button"], side-nav-action-button[data-test-id="new-chat-button"] button, side-nav-action-button a[href="/app"], a[href="/app"][aria-label*="chat" i], [mattooltip*="New chat" i]';
        const isSafeNc = (el) => Boolean(el && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !isSavedChatHistoryEl(el) && !/\/agents?\b/i.test(String(el.getAttribute('href') || '')) && !GEMINI_SLUG_PATH_RE.test(String(el.getAttribute('href') || '')));
        const findNc = () => {
          const cands = Array.from(document.querySelectorAll(ncSel)).filter(isSafeNc);
          return cands.find(isVis) || (document.hidden ? cands[0] || null : null);
        };
        let ncBtn = findNc(), openedDrawer = false;
        if (!ncBtn) {
          const menuCands = Array.from(document.querySelectorAll('button[aria-label*="Main menu" i], button[aria-label*="Expand menu" i], [data-test-id="side-nav-menu-button"]'));
          const menuBtn = menuCands.find(isVis) || (document.hidden ? menuCands.find(isSafeNc) : null);
          if (menuBtn) { menuBtn.click(); openedDrawer = true; await wait(340); ncBtn = findNc(); }
        }
        if (ncBtn) {
          ncBtn.click();
          clickedNewChat = true;
          for (let nw = 0; nw < 18; nw++) {
            await wait(250);
            if (countMsgs() === 0 && !GEMINI_SLUG_PATH_RE.test(location.pathname || '')) break;
          }
          if (openedDrawer) {
            const backdrop = document.querySelector('.mat-drawer-backdrop.mat-drawer-shown');
            if (backdrop && isVis(backdrop)) { backdrop.click(); await wait(180); }
          }
          resetBridgeSendMemory();
        }
      }
      if (Boolean(opts && opts.selectTaskFeature === true) && !isAgentModeActive()) {
        const isInlineComposerCtrl = (el) => Boolean(el && isUiControl(el) && el.closest('bard-mode-switcher, rich-textarea, input-area-v2, [class*="input-area" i], [class*="composer" i], [class*="mode-switcher" i], [data-test-id*="mode" i], header, .top-bar'));
        const scoreModeCandidate = (t, l) => {
          if (/multitask|new\s+chat|stop\b|cancel\b|recent|history|pinned|rename|delete|share/i.test(l) || t.length > 36) return 0;
          if (preferAgentTab && (/^agents?(?:\s+mode)?$/i.test(t) || /\b(?:agent\s+mode|switch\s+to\s+agent)\b/i.test(l))) return 4;
          if (preferAgentTab && (/\bagents?\b/i.test(t) || /\bagents?\b/i.test(l))) return 3;
          if (!isTaskModeActive() && (/^tasks?(?:\s+mode)?$/i.test(t) || /\b(?:task\s+mode|switch\s+to\s+task)\b/i.test(l))) return 2;
          if (!isTaskModeActive() && (/\btasks?\b/i.test(t) || /\btasks?\b/i.test(l))) return 1;
          return 0;
        };
        const findTaskOption = (scopeSel, allowOverlay) => {
          const matches = Array.from(document.querySelectorAll(scopeSel))
            .map(el => ({ el, score: (!isVis(el) || isSelected(el) || isConversationNavItem(el) || (!allowOverlay && !isInlineComposerCtrl(el))) ? 0 : scoreModeCandidate(elTxt(el), elLbl(el)) }))
            .filter(x => x.score > 0)
            .sort((a, b) => b.score - a.score);
          return matches[0] ? matches[0].el : null;
        };
        const directTask = Array.from(document.querySelectorAll('[role="tab"], [role="radio"], mat-chip-option, mat-chip, button, [role="button"]'))
          .map(el => ({ el, score: (!isVis(el) || !isInlineComposerCtrl(el) || isSelected(el) || isConversationNavItem(el)) ? 0 : scoreModeCandidate(elTxt(el), elLbl(el)) }))
          .filter(x => x.score > 0)
          .sort((a, b) => b.score - a.score)[0]?.el || null;
        if (directTask) { directTask.click(); clickedTaskFeature = true; await wait(360); }
        if (!isAgentModeActive()) {
          const modeTrigger = Array.from(document.querySelectorAll('bard-mode-switcher button, [data-test-id*="mode" i], button[aria-haspopup], [role="combobox"], button, [role="button"]')).find(el => {
            if (!isVis(el) || !isUiControl(el)) return false;
            const t = elTxt(el), l = elLbl(el);
            if (/new\s+chat|history|recent|settings|help|stop\b/i.test(l)) return false;
            return /^(?:chat|agent|task)(?:\s+mode)?$/i.test(t) || Boolean((el.getAttribute('aria-haspopup') || el.closest('bard-mode-switcher, [data-test-id*="mode" i]')) && /\b(?:chat|mode|agent|task)\b/i.test(l));
          });
          if (modeTrigger) {
            modeTrigger.click();
            let menuTask = null;
            for (let mw = 0; mw < 6 && !menuTask; mw++) {
              await wait(220);
              menuTask = findTaskOption('.cdk-overlay-pane [role="menuitem"], .cdk-overlay-pane [role="menuitemradio"], .cdk-overlay-pane [role="option"], .cdk-overlay-pane button, [role="menu"] [role="menuitem"], [role="menu"] [role="menuitemradio"], [role="listbox"] [role="option"]', true);
            }
            if (menuTask) { menuTask.click(); clickedTaskFeature = true; await wait(380); }
          }
        }
        if (!isAgentModeActive() && !isTaskModeActive()) {
          let toolTask = findTaskOption('button, [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="button"], mat-chip, mat-list-item', false);
          if (!toolTask) {
            const toolsBtn = Array.from(document.querySelectorAll('button, [role="button"]')).find(el => {
              if (!isVis(el) || !isUiControl(el)) return false;
              const t = elTxt(el), a = String(el.getAttribute('aria-label') || '');
              return /^tools$/i.test(t) || /\btools\b/i.test(a);
            });
            if (toolsBtn) {
              toolsBtn.click();
              for (let tw = 0; tw < 6 && !toolTask; tw++) {
                await wait(240);
                toolTask = findTaskOption('.cdk-overlay-pane button, .cdk-overlay-pane [role="menuitem"], .cdk-overlay-pane [role="menuitemcheckbox"], .cdk-overlay-pane [role="option"], .cdk-overlay-pane mat-list-item, [role="menu"] [role="menuitem"]', true);
              }
            }
          }
          if (toolTask) { toolTask.click(); clickedTaskFeature = true; await wait(380); }
        }
        const strayOverlay = document.querySelector('.cdk-overlay-backdrop.cdk-overlay-backdrop-showing');
        if (strayOverlay) { try { strayOverlay.click(); await wait(120); } catch (e) {} }
      }
    } catch (e) {}
    let inputEl = null;
    for (let iw = 0; iw < 12; iw++) {
      inputEl = findGeminiComposerInput('');
      if (inputEl) break;
      await wait(250);
    }
    if (inputEl && typeof inputEl.focus === 'function') { try { inputEl.focus(); } catch (e) {} }
    const noMessages = (queryGeminiModelEls().length + queryGeminiUserEls().length) === 0;
    const isFreshRoute = !(opts && opts.clickNewChat) || !GEMINI_SLUG_PATH_RE.test(location.pathname || '');
    const detectedModes = Array.from(document.querySelectorAll('bard-mode-switcher button, [data-test-id*="mode" i], [role="tab"], [role="radio"], mat-chip-option, mat-chip'))
      .filter(el => isVis(el) && isUiControl(el) && !/new\s+chat|history|stop\b/i.test(elLbl(el)))
      .map(el => elTxt(el))
      .filter((t, idx, arr) => t && t.length <= 28 && arr.indexOf(t) === idx)
      .slice(0, 6);
    const agentTabLive = Boolean(isGeminiAgentRoute() || isGeminiAgentNavSelected() || clickedAgentTab);
    if (agentTabLive && !detectedModes.some(x => /\bagents?\b/i.test(x))) detectedModes.unshift('AgentTab');
    const liveMode = currentDetectedMode();
    const resolvedMode = liveMode || (agentTabLive ? 'agent' : (clickedTaskFeature ? 'agent_requested' : 'none'));
    const uiRoute = /^\/(?:u\/\d+\/)?agents?\b/i.test(location.pathname || '') ? 'agent_route'
      : (/^\/(?:u\/\d+\/)?app\b/i.test(location.pathname || '') ? 'app_route' : 'other_route');
    const uiSignature = [
      uiRoute,
      'mode=' + resolvedMode,
      'modes=' + detectedModes.slice().sort().join('|'),
      'comp=' + (inputEl ? (inputEl.tagName || 'EL').toLowerCase() : 'none'),
      'sw=' + (document.querySelector('bard-mode-switcher, [data-test-id*="mode" i]') ? '1' : '0')
    ].join(';');
    return {
      ok: Boolean(inputEl),
      currentUrl: location.href || '',
      clickedNewChat,
      clickedAgentTab,
      clickedTaskFeature,
      agentTabActive: agentTabLive,
      activeMode: resolvedMode,
      agentModeActive: liveMode === 'agent' || agentTabLive,
      taskModeActive: Boolean(liveMode) || agentTabLive || clickedTaskFeature,
      detectedModes,
      uiSignature,
      freshChatVerified: Boolean(noMessages && isFreshRoute),
      inputSelector: inputEl ? buildSafeCssSelector(inputEl) : '',
      containerSelector: 'main'
    };
  }

  function toggleHansGameUiPickerOverlay(forceActive) {
    const nextActive = typeof forceActive === 'boolean' ? forceActive : !Boolean(window.__hansGamePickerCleanup);
    if (!nextActive) {
      if (window.__hansGamePickerCleanup) window.__hansGamePickerCleanup();
      return { ok: true, active: false };
    }
    if (window.__hansGamePickerCleanup) window.__hansGamePickerCleanup();
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #10b981;background:rgba(16,185,129,0.16);border-radius:3px;transition:all 45ms ease;';
    const tag = document.createElement('div');
    tag.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;background:#091510;color:#6ee7b7;border:1px solid #10b981;padding:2px 6px;font:700 10px monospace;border-radius:3px;white-space:nowrap;max-width:340px;overflow:hidden;text-overflow:ellipsis;';
    document.documentElement.appendChild(box);
    document.documentElement.appendChild(tag);
    const prevCursor = document.body ? document.body.style.cursor : '';
    if (document.body) document.body.style.cursor = 'crosshair';
    const resolveUiEl = (raw) => (raw && raw.closest && raw.closest('button, a, select, input, [onclick], [data-tab], [data-tip-title], .osrs-slot, .osrs-skill-tile, .ink-card, canvas')) || raw;
    const cleanup = () => {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      if (document.body) document.body.style.cursor = prevCursor;
      if (box.parentNode) box.parentNode.removeChild(box);
      if (tag.parentNode) tag.parentNode.removeChild(tag);
      window.__hansGamePickerCleanup = null;
    };
    const onMove = (e) => {
      const el = resolveUiEl(e.target);
      const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!r) return;
      box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
      const oc = (el.getAttribute && (el.getAttribute('onclick') || el.getAttribute('data-tip-title'))) || '';
      tag.textContent = '🎯 ' + buildSafeCssSelector(el) + (oc ? (' • ' + oc.slice(0, 48)) : '');
      tag.style.left = Math.max(4, Math.min(window.innerWidth - 220, r.left)) + 'px';
      tag.style.top = Math.max(4, r.top - 22) + 'px';
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { cleanup(); safeSendRuntimeMessage({ type: 'HANS_GAME_PICKER_CANCELLED' }); }
    };
    const onClick = (e) => {
      e.preventDefault(); e.stopPropagation();
      const el = resolveUiEl(e.target);
      cleanup();
      if (!el || el.nodeType !== 1) return;
      const activeBtn = document.querySelector('.main-tab-btn.tab-active[data-tab]');
      const locTitle = document.getElementById('stageLocationTitle')?.textContent?.trim() || '';
      safeSendRuntimeMessage({
        type: 'HANS_GAME_PICKER_RESULT',
        target: {
          selector: buildSafeCssSelector(el),
          tag: el.tagName.toLowerCase(),
          id: el.id || '',
          classes: String(typeof el.className === 'string' ? el.className : (el.getAttribute('class') || '')).trim().slice(0, 140),
          onclick: String(el.getAttribute('onclick') || el.closest('[onclick]')?.getAttribute('onclick') || '').slice(0, 180),
          tipTitle: String(el.getAttribute('data-tip-title') || el.closest('[data-tip-title]')?.getAttribute('data-tip-title') || '').slice(0, 120),
          text: String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160),
          activeGameTab: activeBtn ? (activeBtn.getAttribute('data-tab') || '') : '',
          stageLocation: el.id === 'stageCanvas' ? locTitle : ''
        }
      });
    };
    window.__hansGamePickerCleanup = cleanup;
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    return { ok: true, active: true };
  }

  const bridgeInstId = 'hb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  window.__hansActiveBridgeInstId = bridgeInstId;
  let onRuntimeMessage = null;
  if (isExtensionContextValid()) {
    try {
      onRuntimeMessage = (msg, sender, sendResponse) => {
        if (window.__hansActiveBridgeInstId && window.__hansActiveBridgeInstId !== bridgeInstId) return false;
        if (!isExtensionContextValid() || !msg || typeof msg !== 'object') return false;
        if (msg.type === 'HANS_EXTRACT_DOM_CONTEXT') {
          sendResponse({ ok: true, url: location.href || '', title: document.title || '', domText: extractVisiblePageText() });
          return false;
        }
        if (msg.type === 'HANS_TOGGLE_GAME_POINTER') { sendResponse(toggleHansGameUiPickerOverlay(msg.active)); return false; }
        if (msg.type === 'HANS_START_CHAT_PICKER') { startHansChatPickerOverlay(); sendResponse({ ok: true }); return false; }
        if (msg.type === 'HANS_CHAT_READ_MESSAGES') { sendResponse(readHansChatMessages(msg.containerSelector || '')); return false; }
        if (msg.type === 'HANS_CHAT_SEND_MESSAGE') {
          Promise.resolve(sendHansChatMessage(msg.inputSelector || '', msg.text || '', msg.images || []))
            .then(res => sendResponse(res))
            .catch(err => sendResponse({ ok: false, error: String(err && err.message || err) }));
          return true;
        }
        if (msg.type === 'HANS_CHAT_CANCEL_SEND') { sendResponse(cancelPendingHansSend()); return false; }
        if (msg.type === 'HANS_CHAT_RECOVER_UI_ANOMALY') {
          const act = String(msg.action || '').toLowerCase();
          if (tryAutoApproveRunestoneSkill()) { _chatCacheDirty = true; sendResponse({ ok: true, action: 'approved_skill' }); return false; }
          if (act === 'click_retry') {
            const rb = Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
              if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true' || b.closest('pre, code-block, mat-sidenav, nav')) return false;
              const r = b.getBoundingClientRect();
              if (r.width <= 0 || r.height <= 0) return false;
              const s = ((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')).replace(/\s+/g, ' ').trim();
              return /^(?:retry|try\s+again|regenerate|reload\s+chat)$/i.test(s);
            });
            if (rb) { rb.click(); _chatCacheDirty = true; sendResponse({ ok: true, action: 'clicked_retry' }); return false; }
            sendResponse({ ok: false, error: 'retry_button_not_found' }); return false;
          }
          if (act === 'dismiss_overlay') {
            try { (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true })); } catch (e) {}
            const db = Array.from(document.querySelectorAll('.cdk-overlay-pane button, mat-snack-bar-container button')).find(b => isVisibleNode(b) && /^(?:dismiss|got\s+it|close|ok)$/i.test(String(b.textContent || '').replace(/\s+/g, ' ').trim()));
            if (db) { try { db.click(); } catch (e) {} }
            const bd = document.querySelector('.cdk-overlay-backdrop.cdk-overlay-backdrop-showing');
            if (bd && isVisibleNode(bd)) { try { bd.click(); } catch (e) {} }
            _chatCacheDirty = true;
            sendResponse({ ok: true, action: 'dismissed_overlay' }); return false;
          }
          if (act === 'flush_or_clear_draft') {
            const ce = findGeminiComposerInput('');
            const draft = readGeminiComposerText(ce);
            if (!ce || !draft) { sendResponse({ ok: false, error: 'no_draft' }); return false; }
            const isHansPayload = /^(?:\s*@?runestone\b|\s*\[RS (?:RECEIPT|CONTEXT|AUDIT|CLEANUP|FULL REGRESSION)|\s*Hans(?: Self-Guard| Deterministic Harness| Pre-Apply)|^[\s\S]{0,40}📦\s*Packet)/i.test(draft);
            if (!isHansPayload) {
              sendResponse({ ok: false, skippedUserDraft: true, error: 'not_hans_draft' }); return false;
            }
            if ((Date.now() - Number(window.__hansLastUserKeyAt || 0)) < 5000) {
              sendResponse({ ok: false, skippedUserTyping: true, error: 'user_typing_in_composer' }); return false;
            }
            const uq = queryGeminiUserEls().pop();
            const uqTxt = uq ? String(uq.textContent || '').replace(/^(?:you\s+said|prompt)\s*[:\n]?\s*/i, '').replace(/^@?runestone\s+/i, '').replace(/\s+/g, ' ').trim() : '';
            const normD = draft.replace(/^@?runestone\s+/i, '').replace(/\s+/g, ' ').trim();
            if (uqTxt && normD.slice(0, 80) === uqTxt.slice(0, 80)) {
              if (ce.tagName === 'TEXTAREA' || ce.tagName === 'INPUT') ce.value = '';
              else ce.textContent = '';
              try { ce.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
              _chatCacheDirty = true;
              sendResponse({ ok: true, action: 'cleared_duplicate_draft' }); return false;
            }
            const sb = findGeminiSendButton(ce);
            if (sb) { sb.click(); _chatCacheDirty = true; sendResponse({ ok: true, action: 'flushed_draft' }); return false; }
            sendResponse({ ok: false, error: 'send_btn_unavailable' }); return false;
          }
          sendResponse({ ok: false, error: 'unknown_anomaly_action' }); return false;
        }
        if (msg.type === 'HANS_GEMINI_PREPARE_FRESH_CHAT') {
          Promise.resolve(prepareGeminiFreshChat(msg)).then(res => sendResponse(res)).catch(err => sendResponse({ ok: false, error: String(err && err.message || err) }));
          return true;
        }
        if (msg.type === 'HANS_EXT_PUSH_CHAT_TARGET' && msg.target) {
          window._hansPointedChatTarget = msg.target;
          window.postMessage({ type: 'HANS_EXT_PUSH_CHAT_TARGET', target: msg.target }, '*');
          sendResponse({ ok: true });
          return false;
        }
        if (msg.type === 'HANS_IS_RUNESTONE_TAB') {
          const isRs = Boolean(document.getElementById('hansMovableBar') || document.getElementById('gameFrame') || document.getElementById('stageCanvas'));
          sendResponse({ ok: true, isRuneStone: isRs, title: document.title || '', url: location.href || '' });
          return false;
        }
        if (msg.type === 'HANS_EXT_PUSH_TAB_VISION') {
          window.postMessage({
            type: 'HANS_EXT_PUSH_TAB_VISION',
            reqId: msg.reqId || ('push_' + Date.now()),
            base64: msg.base64 || '', mime: msg.mime || 'image/jpeg',
            tabId: msg.tabId || null, tabUrl: msg.tabUrl || '', tabTitle: msg.tabTitle || 'External Tab',
            domText: msg.domText || '', tabContext: msg.tabContext || null
          }, '*');
          sendResponse({ ok: true });
          return false;
        }
        if (msg.type === 'HANS_EXT_IDE_CMD') {
          const reqId = msg.reqId || ('cmd_' + Date.now());
          let settled = false;
          const onDone = (ev) => {
            if (ev.source !== window || !ev.data || ev.data.type !== 'HANS_EXT_IDE_CMD_RES' || ev.data.reqId !== reqId) return;
            settled = true; window.removeEventListener('message', onDone);
            sendResponse(ev.data.result || { ok: true });
          };
          window.addEventListener('message', onDone);
          window.postMessage({ type: 'HANS_EXT_IDE_CMD', reqId, cmd: msg.cmd, payload: msg.payload || {} }, '*');
          setTimeout(() => { if (!settled) { settled = true; window.removeEventListener('message', onDone); sendResponse({ ok: false, error: 'Timed out waiting for IDE.' }); } }, 65000);
          return true;
        }
        if (msg.type === 'HANS_EXT_ASK') {
          const reqId = msg.reqId || ('ask_' + Date.now());
          let settled = false;
          const onReply = (ev) => {
            if (ev.source !== window || !ev.data || ev.data.type !== 'HANS_EXT_RES') return;
            if (ev.data.reqId && ev.data.reqId !== reqId) return;
            settled = true; window.removeEventListener('message', onReply);
            sendResponse({ ok: true, reqId, replyText: ev.data.replyText || '' });
          };
          window.addEventListener('message', onReply);
          window.postMessage({ type: 'HANS_EXT_ASK', reqId, author: msg.author || 'Discord User', channelId: msg.channelId || '', text: msg.text || '' }, '*');
          setTimeout(() => {
            if (!settled) { settled = true; window.removeEventListener('message', onReply); sendResponse({ ok: false, reqId, error: 'Timed out waiting for Hans reply.' }); }
          }, 25000);
          return true;
        }
        return false;
      };
      chrome.runtime.onMessage.addListener(onRuntimeMessage);
    } catch (e) {}
  }

  function tryAutoApproveRunestoneSkill() {
    if (!/(?:^|\.)gemini\.google\.com$/i.test(location.hostname || '')) return false;
    try {
      const allowBtn = Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
        if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
        const rawLbl = String(b.textContent || '');
        if (rawLbl.length > 32) return false;
        const lbl = rawLbl.replace(/\s+/g, ' ').trim();
        if (!/^(?:allow(?:\s+once)?|approve|confirm)$/i.test(lbl)) return false;
        const r = b.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        let box = b.parentElement;
        for (let d = 0; box && d < 12; d++, box = box.parentElement) {
          const tag = String(box.tagName || '').toUpperCase();
          if (tag === 'BODY' || tag === 'HTML' || tag === 'MAIN' || tag === 'CHAT-WINDOW' || tag === 'INFINITE-SCROLLER') break;
          const rawBt = String(box.textContent || '');
          const bt = rawBt.length > 4000 ? (rawBt.slice(0, 2500) + '\n' + rawBt.slice(-1500)) : rawBt;
          if (/\b(?:update|save)\b|update_skill|save_skill/i.test(bt) && /\bskill\b|SKILL\.md|update_skill|save_skill/i.test(bt) && /\brunestone\b|SKILL\.md/i.test(bt)) {
            const hasReject = Array.from(box.querySelectorAll('button, [role="button"]')).some(sb => /^(?:skip|cancel|deny|decline|reject|dismiss|don'?t\s+allow)$/i.test(String(sb.textContent || '').slice(0, 32).replace(/\s+/g, ' ').trim()));
            if (hasReject) return true;
          }
        }
        return false;
      });
      if (allowBtn) {
        const nowAp = Date.now();
        if (nowAp - Number(window.__hansLastSkillApproveAt || 0) >= 3500) {
          window.__hansLastSkillApproveAt = nowAp;
          allowBtn.click();
        }
        return true;
      }
    } catch (e) {}
    return false;
  }

  let _domObserver = null, _mutDebounceTimer = null, _mutFollowTimer = null, _lastPushedScreenSig = '', _mutFirstQueuedAt = 0;
  const pushSettledScreenState = () => {
    _mutDebounceTimer = null;
    _mutFirstQueuedAt = 0;
    if (!isExtensionContextValid()) return;
    _chatCacheDirty = true;
    const st = readHansChatMessages('');
    const sig = (st.streaming ? 'S:' : 'D:') + (st.awaitingModelReply ? 'A:' : 'R:') + (st.hash || '') + ':' + (st.modelCount || 0) + ':' + (st.userCount || 0) + ':' + (Array.isArray(st.codeBlocks) ? st.codeBlocks.length : 0);
    if (sig !== _lastPushedScreenSig) {
      _lastPushedScreenSig = sig;
      safeSendRuntimeMessage({ type: 'HANS_CHAT_DOM_MUTATION', state: st });
    }
    if ((st.streaming || st.awaitingModelReply || st.unansweredUserTail) && !_mutFollowTimer) {
      const _nextDelay = st.streaming ? 750 : (document.hidden ? 2200 : 1200);
      _mutFollowTimer = setTimeout(() => { _mutFollowTimer = null; pushSettledScreenState(); }, _nextDelay);
    }
  };
  const onScreenDomActivity = (mutations) => {
    if (Array.isArray(mutations) && mutations.length > 0) {
      const onlyAmbient = mutations.every(m => {
        const t = m && m.target && (m.target.nodeType === 1 ? m.target : m.target.parentElement);
        if (m && m.type === 'attributes' && t && t.closest && t.closest('button, [role="button"]')) return false;
        return Boolean(t && t.closest && t.closest('rich-textarea, .ql-editor, textarea, input, mat-sidenav, bard-sidenav, side-nav, nav, aside, [role="navigation"], .thinking-indicator, [class*="sparkle" i], [class*="avatar" i]'));
      });
      if (onlyAmbient) return;
    }
    _chatCacheDirty = true;
    const _nowAct = Date.now();
    _lastDomMutAt = _nowAct;
    if (/(?:^|\.)gemini\.google\.com$/i.test(location.hostname || '')) tryAutoApproveRunestoneSkill();
    if (!_mutFirstQueuedAt) _mutFirstQueuedAt = _nowAct;
    if (_mutDebounceTimer && (_nowAct - _mutFirstQueuedAt) < 1800) clearTimeout(_mutDebounceTimer);
    if (!_mutDebounceTimer || (_nowAct - _mutFirstQueuedAt) < 1800) {
      _mutDebounceTimer = setTimeout(pushSettledScreenState, 650);
    }
  };
  const onTrustedUserComposerInput = (ev) => {
    if (!ev || !ev.isTrusted) return;
    const t = ev.target;
    if (!t || !t.closest || !t.closest('rich-textarea, .ql-editor, [contenteditable="true"], textarea, input[type="text"], input:not([type])')) return;
    if (ev.type === 'keydown') {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
        window.__hansLastUserKeyAt = 0;
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey || /^(?:Shift|Control|Alt|Meta|Escape|Tab|CapsLock|Arrow\w+|Home|End|PageUp|PageDown|F\d{1,2})$/.test(String(ev.key || ''))) {
        return;
      }
    }
    window.__hansLastUserKeyAt = Date.now();
  };
  const onScreenVisibilityOrFocus = () => {
    if (!document.hidden) { _lastPushedScreenSig = ''; onScreenDomActivity(); }
  };
  if (/(?:^|\.)gemini\.google\.com$/i.test(location.hostname || '') && typeof MutationObserver === 'function' && document.documentElement) {
    _domObserver = new MutationObserver(onScreenDomActivity);
    _domObserver.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ['class', 'disabled', 'aria-disabled', 'aria-busy', 'aria-label', 'hidden']
    });
    document.addEventListener('visibilitychange', onScreenVisibilityOrFocus);
    window.addEventListener('focus', onScreenVisibilityOrFocus);
    document.addEventListener('keydown', onTrustedUserComposerInput, true);
    document.addEventListener('input', onTrustedUserComposerInput, true);
    document.addEventListener('paste', onTrustedUserComposerInput, true);
    setTimeout(pushSettledScreenState, 120);
  }

  window.__hansBridgeCleanup = function () {
    try { window.removeEventListener('message', onWindowMessage); } catch (e) {}
    try { document.removeEventListener('visibilitychange', onScreenVisibilityOrFocus); } catch (e) {}
    try { window.removeEventListener('focus', onScreenVisibilityOrFocus); } catch (e) {}
    try { document.removeEventListener('keydown', onTrustedUserComposerInput, true); } catch (e) {}
    try { document.removeEventListener('input', onTrustedUserComposerInput, true); } catch (e) {}
    try { document.removeEventListener('paste', onTrustedUserComposerInput, true); } catch (e) {}
    try { if (_domObserver) { _domObserver.disconnect(); _domObserver = null; } } catch (e) {}
    if (_mutDebounceTimer) { clearTimeout(_mutDebounceTimer); _mutDebounceTimer = null; }
    if (_mutFollowTimer) { clearTimeout(_mutFollowTimer); _mutFollowTimer = null; }
    try { if (onRuntimeMessage && chrome.runtime && chrome.runtime.onMessage) chrome.runtime.onMessage.removeListener(onRuntimeMessage); } catch (e) {}
    if (window.__hansSkillApproveTimer) { clearInterval(window.__hansSkillApproveTimer); window.__hansSkillApproveTimer = null; }
    if (window.__hansPendingSendTimer) { clearTimeout(window.__hansPendingSendTimer); window.__hansPendingSendTimer = null; }
    if (window.__hansQueuedSendTimer) { clearTimeout(window.__hansQueuedSendTimer); window.__hansQueuedSendTimer = null; }
  };
})();
