(function initCompleteHansSidePanel() {
  const $ = (id) => document.getElementById(id);
  let activeTab = null, chatTarget = null, autopilotOn = false, gamePointerActive = false, pickedGameTarget = null, lastChatSig = '', lastModelsSig = '', lastPlaytestResult = null, playtestBusy = false;

  async function copyTextReliable(raw) {
    const txt = String(raw || '');
    if (!txt) return false;
    try { await navigator.clipboard.writeText(txt); return true; } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;';
      document.body.appendChild(ta);
      ta.focus(); ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (e) { return false; }
  }

  function sysNote(txt, copyPayload) {
    const d = document.createElement('div');
    d.className = 'msg sys'; d.textContent = String(txt || '');
    if (copyPayload) {
      const b = document.createElement('button');
      b.className = 'green'; b.style.marginLeft = '6px'; b.textContent = '📋 Copy';
      b.onclick = async () => { const ok = await copyTextReliable(copyPayload); b.textContent = ok ? '✅ Copied' : '⚠️ Retry'; };
      d.appendChild(b);
    }
    $('chatLog').appendChild(d); $('chatLog').scrollTop = $('chatLog').scrollHeight;
    return d;
  }

  function openPlaytestModal(pt) {
    if (!pt || !pt.ok || !$('playtestModal')) return;
    lastPlaytestResult = pt;
    const stops = Array.isArray(pt.stops) ? pt.stops : [];
    const imgs = Array.isArray(pt.images) ? pt.images : [];
    const tabsEl = $('ptZoneTabs'), gridEl = $('ptMetricsGrid'), extraEl = $('ptExtraLine');
    const imgEl = $('ptSnapImg'), emptyEl = $('ptSnapEmpty');
    const labels = { calderon: 'Calderon', whitecrag: 'Whitecrag', riftway: 'Riftway', crypt: 'Basilica Crypt', wilds: 'Outer Marches', sewers: 'Under-Sewers', current: 'Current' };

    const addStat = (lbl, val, cls) => {
      const box = document.createElement('div');
      box.className = 'pt-stat';
      const l = document.createElement('span');
      l.className = 'pt-stat-lbl'; l.textContent = lbl;
      const v = document.createElement('span');
      v.className = 'pt-stat-val' + (cls ? (' ' + cls) : ''); v.textContent = val;
      box.appendChild(l); box.appendChild(v);
      gridEl.appendChild(box);
    };

    const renderStop = (idx) => {
      const st = stops[idx] || null;
      Array.from(tabsEl.children).forEach((b, bi) => b.classList.toggle('active', bi === idx));
      gridEl.innerHTML = '';
      extraEl.classList.add('hidden');
      const stopKey = st && st.stop ? st.stop : '';
      const hitImg = imgs.find(im => im && im.stop === stopKey) || imgs[idx] || null;
      if (hitImg && hitImg.base64) {
        imgEl.src = 'data:' + (hitImg.mime || 'image/jpeg') + ';base64,' + hitImg.base64;
        imgEl.classList.remove('hidden'); emptyEl.classList.add('hidden');
      } else {
        imgEl.src = ''; imgEl.classList.add('hidden'); emptyEl.classList.remove('hidden');
      }
      if (!st || !st.ok) {
        addStat('Status', (st && st.error) || 'Stop failed', 'bad');
        return;
      }
      const p = st.perf || {}, sr = st.speedsAndRates || {};
      const fpsCls = p.fps >= 50 && p.p95FrameMs <= 16.6 ? 'good' : (p.fps >= 30 ? 'warn' : 'bad');
      const glCls = p.drawCalls <= 120 && p.triangles <= 120000 ? 'good' : 'warn';
      const errCnt = Array.isArray(st.errors) ? st.errors.length : 0;
      const blkCnt = Array.isArray(st.blockedSignposts) ? st.blockedSignposts.length : 0;
      addStat('FPS / p95', p.fps + ' fps · ' + p.p95FrameMs + 'ms', fpsCls);
      addStat('WebGL DC / TRI', p.drawCalls + ' DC · ' + Number(p.triangles || 0).toLocaleString() + ' tri', glCls);
      addStat('Walk / A*', sr.walkTilesPerSec + ' t/s · ' + sr.astarMs + 'ms', sr.walkTilesPerSec > 0 ? 'good' : 'warn');
      addStat('Signs / Errs', (st.signpostsCount || 0) + ' signs · ' + errCnt + ' err', (errCnt === 0 && blkCnt === 0) ? 'good' : 'bad');
      const notes = [];
      notes.push('Zone: ' + st.mapId + ' (' + st.zoneMode + ') @ ' + (st.pos || []).join(', ') + ' | Bag ' + sr.bagUsed + '/28 | DPS ' + sr.dps);
      if (st.qa && st.qa.summary) notes.push('Interactive QA: ' + st.qa.summary);
      if (st.agility) notes.push('Agility: ' + st.agility.course + ' (' + st.agility.obstacles + ' obs, ~' + st.agility.estXpPerHr.toLocaleString() + ' XP/hr)');
      if (blkCnt > 0) notes.push('Blocked Signposts: ' + st.blockedSignposts.join(', '));
      if (errCnt > 0) notes.push('Errors: ' + st.errors.slice(0, 2).join(' ; '));
      extraEl.textContent = notes.join('\n');
      extraEl.classList.remove('hidden');
    };

    tabsEl.innerHTML = '';
    stops.forEach((st, i) => {
      const b = document.createElement('button');
      b.className = 'pt-tab';
      const nm = document.createElement('span');
      nm.textContent = labels[st.stop] || st.mapId || st.stop || ('Zone ' + (i + 1));
      const badge = document.createElement('span');
      badge.textContent = (st && st.ok && st.perf) ? (st.perf.fps + 'fps') : 'ERR';
      badge.style.color = (st && st.ok && st.perf && st.perf.fps >= 45) ? '#4ade80' : '#f87171';
      b.appendChild(nm); b.appendChild(badge);
      b.onclick = () => renderStop(i);
      tabsEl.appendChild(b);
    });
    renderStop(0);
    $('playtestModal').classList.remove('hidden');
  }

  function buildStandaloneState() {
    const core = window.HansIdeCore, ap = window.HansIdeAutopilot;
    const cfg = ap.getConfig();
    const visibleFiles = Object.keys(core.state.files || {}).length;
    return {
      mountedName: core.state.workspaceName ? (core.state.workspaceName + ' (' + visibleFiles + 'f)') : (visibleFiles > 0 ? ('RuneStone (' + visibleFiles + 'f)') : ''),
      canReconnect: typeof core.canReconnect === 'function' ? core.canReconnect() : false, visibleFiles, errCount: 0,
      hasKey: Boolean(cfg.apiKey), agyOnline: Boolean(core.state.agyOnline), extOnline: true,
      model: cfg.model, models: cfg.models, thinkMode: cfg.thinkMode, perpetualAutoDev: Boolean(cfg.perpetualAutoDev), confirmApplyGate: Boolean(cfg.confirmApplyGate), freezeHans: Boolean(cfg.freezeHans), allowGithubPush: Boolean(cfg.allowGithubPush),
      threadTurns: typeof ap.getThreadTurns === 'function' ? ap.getThreadTurns() : 0,
      pointerActive: gamePointerActive, pickedTarget: pickedGameTarget, pointedChatTarget: ap.getPointedTarget(),
      pendingSnapLabel: '', canUndo: core.state.undoStack.length > 0, canRedo: core.state.redoStack.length > 0,
      busy: ap.isBusy(), activeLoopDetail: (typeof ap.getProgress === 'function' ? ap.getProgress() : ''), hasPendingPlan: ap.hasPendingPatch(),
      batchSteps: (core.state.batchSteps || []).map((s, i) => ({ idx: i + 1, files: s.files || [], opCount: s.opCount || 0, lineCount: s.lineCount || 0 })),
      patchLogs: (core.state.patchLogs || []).slice(-35),
      chatHistory: ap.getHistory()
    };
  }

  async function ideCmd(cmd, payload) {
    if (!chrome.runtime || !chrome.runtime.id) { location.reload(); return { ok: false, error: 'Reloading side panel...' }; }
    const core = window.HansIdeCore, diag = window.HansIdeDiag, ap = window.HansIdeAutopilot;
    const pl = payload || {};
    if (!core || !diag || !ap) return { ok: false, error: 'Standalone IDE modules not loaded.' };
    if (cmd !== 'get_state' && core.canReconnect && core.canReconnect() && core.tryGestureReconnect) await core.tryGestureReconnect();
    let res = { ok: true };
    if (cmd === 'get_state') {
      if (Object.keys(core.state.files || {}).length === 0) await core.ensureFilesLoaded(false);
      const apSt = await chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'status' } }).catch(() => null);
      if (apSt && apSt.ok) {
        autopilotOn = Boolean(apSt.active);
        if (apSt.target && apSt.target.tabId) {
          chatTarget = apSt.target;
          if (!ap.getPointedTarget()) ap.setPointedTarget(apSt.target);
        }
        if (typeof ap.syncAutopilotWatchdogState === 'function') ap.syncAutopilotWatchdogState(apSt);
      }
    } else if (cmd === 'mount_folder') {
      res = await core.mountFolderPicker(Boolean(pl.forceNew));
    } else if (cmd === 'reconnect_folder') {
      res = await core.reconnectSavedFolder();
    } else if (cmd === 'ping_agy' || cmd === 'restart_agy') {
      if (cmd === 'ping_agy') await core.daemonCall('/ping', 'GET', null, 2000);
      if ((!core.state.agyOnline || cmd === 'restart_agy') && typeof window._hansRestartAgy === 'function') {
        const rr = await window._hansRestartAgy({ force: true, reason: cmd });
        if (rr && rr.online) {
          sysNote('🚀 AGY restarted & online (' + (rr.method || 'host') + ').');
        } else if (rr && rr.hostMissing) {
          const eid = rr.extId || (chrome.runtime && chrome.runtime.id) || '<EXT_ID>';
          sysNote('⚠️ AGY offline & native host not registered yet. Run once in terminal:\npython3 install_hans_native_host.py ' + eid);
        } else if (rr && rr.error) {
          sysNote('⚠️ AGY restart attempt: ' + rr.error);
        }
      }
      res = { ok: Boolean(core.state.agyOnline) };
    } else if (cmd === 'reload_game') {
      res = await chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB' }).catch(() => ({ ok: false }));
    } else if (cmd === 'refresh_hans') {
      if (typeof ap.stopAll === 'function') ap.stopAll();
      chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB' }).catch(() => {});
      setTimeout(() => location.reload(), 80);
      res = { ok: true, refreshed: true };
    } else if (cmd === 'nudge_hans') {
      if (typeof ap.nudgeHans === 'function') {
        res = await ap.nudgeHans();
      } else {
        const rec = await diag.buildDiagnosticReceipt();
        sysNote('👋 Nudged Hans — inspecting workspace.\n' + rec.split('\n').slice(0, 6).join('\n'), rec);
        res = { ok: true, receipt: rec };
      }
    } else if (cmd === 'clear_chat') { ap.clearHistory(); }
    else if (cmd === 'set_model' && pl.model) { ap.setModel(pl.model); }
    else if (cmd === 'set_thinking' && pl.mode) { ap.setThinking(pl.mode); }
    else if (cmd === 'set_perpetual') { if (ap.setPerpetual) ap.setPerpetual(Boolean(pl.enabled)); }
    else if (cmd === 'set_confirm_apply') { if (ap.setConfirmApply) ap.setConfirmApply(Boolean(pl.enabled)); }
    else if (cmd === 'set_freeze_hans') { if (ap.setFreezeHans) ap.setFreezeHans(Boolean(pl.enabled)); sysNote(pl.enabled ? '🔒 Hans is now FROZEN — extension/IDE edits are hard-blocked.' : '🔓 Hans UNLOCKED — extension/IDE edits permitted.'); }
    else if (cmd === 'set_allow_github_push') { if (ap.setAllowGithubPush) ap.setAllowGithubPush(Boolean(pl.enabled)); sysNote(pl.enabled ? '☁️ GitHub Push UNLOCKED — explicit /push or Commit & Push button is now enabled.' : '🔒 GitHub Push LOCKED — all GitHub uploads are blocked.'); }
    else if (cmd === 'selftest') {
      await core.ensureFilesLoaded(false);
      const st = typeof diag.runHansSelfTest === 'function' ? diag.runHansSelfTest() : { ok: false, report: 'SelfTest unavailable.' };
      sysNote(st.report, st.report);
      res = st;
    } else if (cmd === 'rollback_ext') {
      res = typeof core.rollbackLastExtPatch === 'function' ? await core.rollbackLastExtPatch() : { ok: false, error: 'Rollback helper unavailable.' };
      sysNote(res.ok ? ('↩️ Rolled back extension patch: ' + (res.paths || []).join(', ')) : ('⚠️ ' + (res.error || 'Rollback failed.')));
    } else if (cmd === 'fresh_handoff') {
      const txt = typeof ap.buildFreshChatHandoff === 'function' ? await ap.buildFreshChatHandoff() : '';
      const ok = txt ? await copyTextReliable(txt) : false;
      sysNote(ok ? '🆕 Fresh Chat Handoff copied! Open a new Gemini tab, click ✨ Gemini, and paste.' : '🆕 Fresh Chat Handoff ready — click Copy:', txt);
      res = { ok: Boolean(txt), text: txt };
    }
    else if (cmd === 'set_api_key' && pl.apiKey) { ap.setApiKey(pl.apiKey); }
    else if (cmd === 'playtest') {
      const pt = await diag.runLivePlaytest(pl.spec || 'tour');
      if (pt && pt.ok) {
        const ok = await copyTextReliable(pt.formatted);
        const noteEl = sysNote((ok ? '🧪 Playtest copied! ' : '🧪 Playtest complete: ') + '\n' + pt.formatted, pt.formatted);
        if (noteEl) {
          const vb = document.createElement('button');
          vb.style.marginLeft = '6px'; vb.textContent = '🖼️ Inspect';
          vb.onclick = () => openPlaytestModal(pt);
          noteEl.appendChild(vb);
        }
        openPlaytestModal(pt);
      } else sysNote('⚠️ ' + ((pt && pt.error) || 'Playtest failed.'));
      res = pt || { ok: false };
    }
    else if (cmd === 'undo' || cmd === 'redo') {
      const isUndo = cmd === 'undo';
      const btn = $(isUndo ? 'btnUndo' : 'btnRedo');
      if (btn && btn.dataset.busy === '1') return { ok: false, error: (isUndo ? 'Undo' : 'Redo') + ' already in progress.' };
      if (btn) { btn.dataset.busy = '1'; btn.disabled = true; btn.textContent = isUndo ? '⏳ Undoing...' : '⏳ Redoing...'; }
      try {
        res = isUndo ? await core.undo() : await core.redo();
        if (res && res.ok) {
          const paths = Array.isArray(res.paths) ? res.paths : [];
          if (paths.some(p => !/^(?:hans_extension\/|hans_runtime\/|discord_bot\/|cloudflare_worker\/|runestone_ide\.html$|hans_agy_daemon\.py$|hans_native_host\.py$|install_hans_native_host\.py$)/i.test(String(p || '')))) {
            chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB' }).catch(() => {});
          }
          if (diag && typeof diag.buildDiagnosticReceipt === 'function') diag.buildDiagnosticReceipt().catch(() => {});
          const rem = isUndo ? core.state.undoStack.length : core.state.redoStack.length;
          sysNote((isUndo ? '↩️ Undid "' : '↪️ Redid "') + (res.label || 'patch') + '" (' + (paths.join(', ') || 'files') + ') — ' + rem + ' left.');
        } else {
          sysNote('⚠️ ' + (isUndo ? 'Undo' : 'Redo') + ' failed: ' + ((res && res.error) || 'Nothing on stack.'));
        }
      } finally {
        if (btn) { btn.dataset.busy = ''; btn.disabled = false; btn.textContent = isUndo ? '↩ Undo' : '↪ Redo'; }
      }
    }
    else if (cmd === 'apply_patch') {
      res = await core.applySmartPatch(String(pl.patch || ''));
      if (res.ok && (res.changedFiles || []).some(f => !/^(?:hans_extension\/|hans_runtime\/|discord_bot\/|cloudflare_worker\/|runestone_ide\.html$|hans_agy_daemon\.py$|hans_native_host\.py$|install_hans_native_host\.py$)/i.test(f))) {
        await chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB' }).catch(() => {});
      }
    } else if (cmd === 'stage_step') { res = await core.stageStep(String(pl.patch || '')); }
    else if (cmd === 'commit_batch') {
      res = await core.commitBatch(String(pl.patch || ''));
      if (res.ok && (res.changedFiles || res.paths || []).some(f => !/^(?:hans_extension\/|hans_runtime\/|discord_bot\/|cloudflare_worker\/|runestone_ide\.html$|hans_agy_daemon\.py$|hans_native_host\.py$|install_hans_native_host\.py$)/i.test(String(f || '')))) {
        chrome.runtime.sendMessage({ type: 'HANS_RELOAD_GAME_TAB' }).catch(() => {});
      }
    } else if (cmd === 'pop_step') { core.popStep(); }
    else if (cmd === 'clear_batch') { core.clearBatch(); }
    else if (cmd === 'receipt') { const txt = await diag.buildDiagnosticReceipt(); res = { ok: Boolean(txt), text: txt }; }
    else if (cmd === 'toggle_game_pointer') {
      const next = !gamePointerActive;
      const pr = await chrome.runtime.sendMessage({ type: 'HANS_TOGGLE_GAME_POINTER', active: next }).catch(() => null);
      if (pr && pr.ok) {
        gamePointerActive = Boolean(pr.active);
        if (gamePointerActive) sysNote('🎯 Click any button, slot, or panel in the RuneStone game tab (Esc to cancel)...');
      } else {
        gamePointerActive = false;
        sysNote('⚠️ ' + ((pr && pr.error) || 'Open RuneStone index.html tab first.'));
      }
      res = pr || { ok: false };
    } else if (cmd === 'open_studio') {
      res = await chrome.runtime.sendMessage({ type: 'HANS_OPEN_STUDIO' }).catch(() => ({ ok: false }));
    } else if (cmd === 'open_wiki' && pl.wikiId) {
      res = await chrome.runtime.sendMessage({ type: 'HANS_OPEN_GAME_WIKI', wikiId: pl.wikiId }).catch(() => ({ ok: false }));
    } else if (cmd === 'audit') {
      const txt = await diag.buildAuditPacket();
      res = { ok: Boolean(txt), text: txt };
    } else if (cmd === 'clean') {
      const txt = await diag.buildCleanupPacket();
      const ok = await copyTextReliable(txt);
      sysNote(ok ? '✅ Cleanup packet copied to clipboard!' : '📋 Cleanup packet ready — click Copy:', txt);
      res = { ok: Boolean(txt), text: txt };
    } else if (cmd === 'packet') {
      await core.ensureFilesLoaded(false);
      const built = diag.buildTargetedContextPacket(String(pl.query || ''), { pickedTarget: pickedGameTarget });
      res = { ok: true, query: pl.query || (pickedGameTarget ? pickedGameTarget.selector : ''), text: built.packet, includedCount: built.included.length };
    } else if (cmd === 'git_sync') {
      const act = String(pl.action || 'status').trim().toLowerCase();
      const isPush = !['status', 'diff', 'pull', 'commit', 'setup'].includes(act);
      const allowPush = Boolean(ap.getConfig().allowGithubPush);
      if (isPush && (!allowPush || !pl.explicitRequest)) {
        const err = !allowPush
          ? 'GitHub push blocked: tick the ☁️ GitHub checkbox first.'
          : 'GitHub push blocked: requires an explicit push request.';
        res = { ok: false, blocked: true, error: err, result: { ok: false, blocked: true, error: err } };
      } else if (isPush && typeof ap.sendUserChat === 'function') {
        const rawPushArg = String(pl.message || 'RuneStone IDE sync').replace(/^\/push\s*/i, '').trim() || 'RuneStone IDE sync';
        const dr = await ap.sendUserChat('/push ' + rawPushArg);
        res = { ok: Boolean(dr && dr.ok), blocked: Boolean(dr && dr.blocked), error: (dr && dr.error) || '', result: dr };
      } else {
        const ep = act === 'status' ? '/git/status' : '/git/sync';
        const body = ep === '/git/status' ? null : Object.assign({}, pl, { allow_github_push: Boolean(isPush && allowPush && pl.explicitRequest) });
        const r = await core.daemonCall(ep, ep === '/git/status' ? 'GET' : 'POST', body, 30000);
        res = { ok: Boolean(r && r.ok), result: r };
      }
    } else if (cmd === 'gemini_dev_prompt') { ap.promptGeminiFocus(pl.target || null); }
    else if (cmd === 'gemini_dev_start') { res = await ap.startGeminiDevSession(pl.mode || 'suggestions', pl.focus || ''); }
    else if (cmd === 'confirm_autopilot_patch') { res = await ap.resolvePendingPatch(pl.patchId, true); }
    else if (cmd === 'reject_autopilot_patch') { res = await ap.resolvePendingPatch(pl.patchId, false); }
    else if (cmd === 'chat_send') {
      let snap = null;
      if (pl.autoSnap) snap = await chrome.runtime.sendMessage({ type: 'HANS_CAPTURE_VISIBLE_TAB', captureMode: 'active' }).catch(() => null);
      res = await ap.sendUserChat(pl.text || '', { snap: snap && snap.ok ? snap : null, sidePanelUi: pl.sidePanelUi || '', pickedTarget: pickedGameTarget });
    } else if (cmd === 'clear_target') {
      pickedGameTarget = null;
      if (typeof ap.stopAll === 'function') ap.stopAll();
      if (gamePointerActive) { gamePointerActive = false; chrome.runtime.sendMessage({ type: 'HANS_TOGGLE_GAME_POINTER', active: false }).catch(() => {}); }
      ap.setPointedTarget(null);
    } else if (cmd === 'stop_all') {
      if (typeof ap.stopAll === 'function') ap.stopAll();
      if (gamePointerActive) { gamePointerActive = false; chrome.runtime.sendMessage({ type: 'HANS_TOGGLE_GAME_POINTER', active: false }).catch(() => {}); }
      await core.daemonCall('/cancel', 'POST', {}, 4000);
    } else if (cmd === 'diag') { const rec = await diag.buildDiagnosticReceipt(); sysNote(rec, rec); }
    const st = buildStandaloneState();
    applyIdeState(st);
    return Object.assign({ state: st }, res);
  }

  function applyIdeState(st) {
    if (!st) return;
    $('mountPill').textContent = st.mountedName ? ('📂 ' + st.mountedName) : 'Unmounted (auto-healing)';
    $('mountPill').className = st.mountedName ? 'pill' : 'pill warn';
    $('btnReconnect').classList.toggle('hidden', !(st.canReconnect || !st.agyOnline));
    $('statusLine').textContent = (st.hasKey ? '✨' : '🔑') + ' ' + (st.agyOnline ? '🚀AGY' : '⚪AGY') + ' • ' + (st.visibleFiles || 0) + 'f • ' + ((st.errCount || 0) === 0 ? '🟢0e' : ('🔴' + st.errCount + 'e')) + ' • ' + String(st.thinkMode || 'auto').toUpperCase();
    const mSig = (st.models || []).join(',');
    if (mSig && mSig !== lastModelsSig) {
      lastModelsSig = mSig;
      $('selModel').innerHTML = (st.models || []).map(m => '<option value="' + m + '">' + m + '</option>').join('');
    }
    if (st.model) $('selModel').value = st.model;
    if (st.thinkMode) $('selThink').value = st.thinkMode;
    if ($('chkPerpetual')) $('chkPerpetual').checked = Boolean(st.perpetualAutoDev);
    if ($('chkConfirmApply')) $('chkConfirmApply').checked = Boolean(st.confirmApplyGate);
    if ($('chkFreezeHans')) $('chkFreezeHans').checked = Boolean(st.freezeHans);
    if ($('chkAllowGithubPush')) $('chkAllowGithubPush').checked = Boolean(st.allowGithubPush);
    if ($('btnGitPush')) $('btnGitPush').classList.toggle('dim', !st.allowGithubPush);
    $('btnUndo').classList.toggle('dim', !st.canUndo);
    $('btnRedo').classList.toggle('dim', !st.canRedo);
    $('btnGamePtr').textContent = st.pointerActive ? '🟢 Click Page...' : '🎯 Pointer';
    $('btnStopAll').classList.toggle('hidden', !(st.busy || st.hasPendingPlan || autopilotOn));
    if (st.pointedChatTarget) chatTarget = st.pointedChatTarget;
    if (st.activeLoopDetail) {
      $('targetPill').textContent = '🔄 ' + st.activeLoopDetail;
      $('targetPill').className = 'pill warn'; $('btnClearTarget').classList.toggle('hidden', !(st.pickedTarget || (chatTarget && chatTarget.tabId)));
    } else if (st.pickedTarget) {
      $('targetPill').textContent = '🎯 Game: ' + st.pickedTarget.selector;
      $('targetPill').className = 'pill'; $('btnClearTarget').classList.remove('hidden');
    } else if (chatTarget && chatTarget.tabId) {
      $('targetPill').textContent = (autopilotOn ? '🟢 AUTO-SEND: ' : '💬 Chat: ') + (chatTarget.title || ('Tab #' + chatTarget.tabId));
      $('targetPill').className = autopilotOn ? 'pill warn' : 'pill chat'; $('btnClearTarget').classList.remove('hidden');
    } else {
      $('targetPill').textContent = st.pendingSnapLabel ? ('📸 Snap: ' + st.pendingSnapLabel) : '🎯 Target: None';
      $('targetPill').className = 'pill'; $('btnClearTarget').classList.add('hidden');
    }
    const steps = st.batchSteps || [];
    $('btnCommitBatch').textContent = '🚀 Commit Batch (' + steps.length + ')';
    $('batchInfo').classList.toggle('hidden', steps.length === 0);
    if (steps.length > 0) $('batchSummaryTxt').textContent = steps.length + ' step(s): ' + steps.map(s => '#' + s.idx + ' ' + s.files.join(',')).join(' | ');
    if (Array.isArray(st.patchLogs) && st.patchLogs.length > 0) {
      const pBox = $('patchLogBox');
      const nextLog = st.patchLogs.join('\n');
      if (pBox.textContent !== nextLog) {
        const pNear = !pBox.textContent || (pBox.scrollHeight - pBox.scrollTop - pBox.clientHeight) < 36;
        pBox.textContent = nextLog;
        if (pNear) pBox.scrollTop = pBox.scrollHeight;
      }
    }
    const hist = st.chatHistory || [];
    const cSig = JSON.stringify(hist);
    if (cSig !== lastChatSig) {
      lastChatSig = cSig;
      if (hist.length > 1) { try { chrome.storage.local.set({ rs_hans_sp_chat_cache_v1: hist }); } catch (e) {} }
      const box = $('chatLog');
      const cNear = box.childElementCount === 0 || (box.scrollHeight - box.scrollTop - box.clientHeight) < 48;
      box.innerHTML = '';
      hist.forEach(m => {
        const d = document.createElement('div');
        d.className = 'msg ' + (m.who === 'you' ? 'you' : 'hans');
        d.textContent = (m.who === 'you' ? 'You: ' : '🤖 Hans: ') + (m.text || '');
        if (m.who === 'hans' && m.wikiId) {
          const wb = document.createElement('button');
          wb.textContent = '📖 ' + (m.wikiTitle || 'Open Wiki');
          wb.style.marginLeft = '6px';
          wb.onclick = () => ideCmd('open_wiki', { wikiId: m.wikiId });
          d.appendChild(wb);
        }
        if (m.who === 'hans' && m.freshHandoffPrompt) {
          const row = document.createElement('div');
          row.className = 'row'; row.style.marginTop = '6px';
          const hb = document.createElement('button');
          hb.className = 'green'; hb.textContent = '🆕 Copy Fresh Chat Handoff';
          hb.onclick = () => ideCmd('fresh_handoff');
          row.appendChild(hb);
          d.appendChild(row);
        }
        if (m.who === 'hans' && m.geminiFocusPrompt) {
          const row = document.createElement('div');
          row.className = 'row'; row.style.marginTop = '6px';
          const sugBtn = document.createElement('button');
          sugBtn.className = 'green'; sugBtn.textContent = '💡 Ask Gemini for Suggestions';
          sugBtn.onclick = async () => { sugBtn.disabled = true; sugBtn.textContent = '🚀 Starting...'; autopilotOn = true; await ideCmd('gemini_dev_start', { mode: 'suggestions' }); };
          row.appendChild(sugBtn);
          d.appendChild(row);
        }
        if (m.who === 'hans' && m.pendingPatchId) {
          const row = document.createElement('div');
          row.className = 'row'; row.style.marginTop = '6px';
          if (m.pendingPatchStatus === 'pending') {
            const okBtn = document.createElement('button');
            okBtn.className = 'green'; okBtn.textContent = '✅ Confirm & Apply';
            okBtn.onclick = async () => {
              okBtn.disabled = true; okBtn.textContent = '⏳ Applying...';
              const res = await ideCmd('confirm_autopilot_patch', { patchId: m.pendingPatchId });
              if (!res || !res.ok) {
                okBtn.disabled = false; okBtn.textContent = '✅ Confirm & Apply';
                if (res && res.error) sysNote('⚠️ ' + res.error);
              }
              setTimeout(() => ideCmd('get_state'), 900);
            };
            const noBtn = document.createElement('button');
            noBtn.className = 'danger'; noBtn.textContent = '✖ Skip';
            noBtn.onclick = async () => { noBtn.disabled = true; await ideCmd('reject_autopilot_patch', { patchId: m.pendingPatchId }); };
            row.appendChild(okBtn); row.appendChild(noBtn);
          } else {
            const stTag = document.createElement('span');
            stTag.className = 'pill';
            stTag.textContent = m.pendingPatchStatus === 'applied' ? '✅ Applied & Receipt Sent' : (m.pendingPatchStatus === 'skipped' ? '✖ Skipped' : '⚠️ Apply Failed');
            row.appendChild(stTag);
          }
          d.appendChild(row);
        }
        box.appendChild(d);
      });
      if (cNear) box.scrollTop = box.scrollHeight;
    }
  }

  async function refreshTab() {
    try {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (t) { activeTab = { tabId: t.id, title: t.title || '', url: t.url || '' }; $('activeTabPill').textContent = '🌐 ' + (activeTab.title || activeTab.url || 'Tab'); }
    } catch (e) {}
  }

  const setActiveTab = (mode) => {
    ['Chat', 'Patcher'].forEach((k) => {
      if ($('tab' + k)) $('tab' + k).classList.toggle('active', k === mode);
      if ($('pane' + k)) $('pane' + k).classList.toggle('hidden', k !== mode);
    });
  };
  $('tabChat').onclick = () => setActiveTab('Chat');
  $('tabPatcher').onclick = () => setActiveTab('Patcher');
  $('btnSettings').onclick = () => $('settingsDrawer').classList.toggle('hidden');
  $('btnMount').onclick = (ev) => ideCmd('mount_folder', { forceNew: Boolean(ev && ev.shiftKey) });
  $('btnReconnect').onclick = () => ideCmd('reconnect_folder');
  $('btnReloadGame').onclick = () => ideCmd('refresh_hans');
  $('btnFocusTab').onclick = () => ideCmd('nudge_hans');
  $('btnStudio').onclick = () => ideCmd('open_studio');
  $('btnClearChat').onclick = () => { try { chrome.storage.local.remove('rs_hans_sp_chat_cache_v1'); } catch (e) {} ideCmd('clear_chat'); };
  $('selModel').onchange = (e) => ideCmd('set_model', { model: e.target.value });
  $('selThink').onchange = (e) => ideCmd('set_thinking', { mode: e.target.value });
  $('btnSaveKey').onclick = () => { const k = $('inpApiKey').value.trim(); if (k) { $('inpApiKey').value = ''; ideCmd('set_api_key', { apiKey: k }); } };
  $('btnDiag').onclick = () => ideCmd('diag');
  $('btnPingAgy').onclick = () => ideCmd('ping_agy');
  $('btnGitStatus').onclick = async () => { const r = await ideCmd('git_sync', { action: 'status' }); sysNote('🐙 Git: ' + JSON.stringify(r.result || r)); };
  $('btnGitPush').onclick = async () => {
    const rawIn = $('msgInput').value.trim();
    if (/^\/git-setup(?:\s|$)/i.test(rawIn)) {
      $('msgInput').value = '';
      await ideCmd('chat_send', { text: rawIn, autoSnap: false });
      return;
    }
    const msg = rawIn || 'RuneStone IDE sync';
    if (rawIn && Boolean(window.HansIdeAutopilot?.getConfig?.()?.allowGithubPush)) $('msgInput').value = '';
    const r = await ideCmd('git_sync', { action: 'commit_push', message: msg, explicitRequest: true });
    if (r && r.blocked) sysNote('🔒 ' + r.error);
    else if (!(r && r.result && r.result.text)) sysNote('🐙 Push: ' + JSON.stringify((r && r.result) || r));
  };
  $('btnUndo').onclick = () => ideCmd('undo');
  $('btnRedo').onclick = () => ideCmd('redo');
  $('btnGamePtr').onclick = () => ideCmd('toggle_game_pointer');
  $('btnChatPtr').onclick = async () => {
    await refreshTab();
    if (!activeTab || !activeTab.tabId) return;
    sysNote('🎯 Click any chat input/window on "' + activeTab.title + '"...');
    await chrome.runtime.sendMessage({ type: 'HANS_START_CHAT_PICKER_ON_TAB', tabId: activeTab.tabId }).catch(() => {});
  };
  $('btnGeminiDev').onclick = async () => {
    const res = await chrome.runtime.sendMessage({ type: 'HANS_FIND_AND_LOCK_GEMINI_TAB' }).catch(() => null);
    if (!res || !res.ok || !res.target) { sysNote('⚠️ Could not find or open a Google Gemini tab.'); return; }
    chatTarget = res.target;
    await ideCmd('gemini_dev_prompt', { target: res.target });
    $('msgInput').focus();
  };
  $('btnClearTarget').onclick = () => {
    chatTarget = null;
    autopilotOn = false;
    window.HansIdeAutopilot?.stopAll?.();
    chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'clear_target' } }).catch(() => {});
    ideCmd('clear_target');
  };
  $('btnStopAll').onclick = async () => {
    autopilotOn = false;
    window.HansIdeAutopilot?.stopAll?.();
    await chrome.runtime.sendMessage({ type: 'HANS_CHAT_AUTOPILOT_CMD', payload: { action: 'stop_autopilot' } }).catch(() => {});
    await ideCmd('stop_all');
    sysNote('🛑 Stopped active task, watchdog & chat autopilot.');
  };

  function collectSidePanelUiSnapshot() {
    const vis = (el) => Boolean(el && !el.classList.contains('hidden') && el.offsetParent !== null);
    const hdrBtns = Array.from(document.querySelectorAll('.hdr > .row button')).filter(vis).map(b => b.textContent.trim());
    const chatToolbarBtns = Array.from(document.querySelectorAll('#paneChat > .row:first-child button')).filter(vis).map(b => b.textContent.trim());
    const footBtns = Array.from(document.querySelectorAll('.footBar button')).filter(vis).map(b => b.textContent.trim());
    return [
      'Hans Chrome Side Panel UI (docked on right side of browser):',
      '- Header: ' + ($('mountPill')?.textContent || '') + ' | ' + ($('statusLine')?.textContent || '') + ' | Buttons: [' + hdrBtns.join(', ') + ']',
      '- Mode Tabs: [💬 Hans Chat' + ($('tabChat')?.classList.contains('active') ? ' (ACTIVE)' : '') + ', ⚡ Patcher' + ($('tabPatcher')?.classList.contains('active') ? ' (ACTIVE)' : '') + ']',
      '- Chat Toolbar Row (left-to-right): [' + chatToolbarBtns.join(' | ') + ']',
      '- Target Pill: "' + ($('targetPill')?.textContent || '') + '" | Active Browser Tab Pill: "' + ($('activeTabPill')?.textContent || '') + '"',
      '- Bottom Footer Bar: [' + footBtns.join(' | ') + ']'
    ].join('\n');
  }

  let submitBusy = false;
  async function submitMsg() {
    if (submitBusy) return;
    const txt = $('msgInput').value.trim();
    if (!txt) return;
    submitBusy = true;
    if ($('btnSend')) $('btnSend').disabled = true;
    $('msgInput').value = '';
    try {
      const r = await ideCmd('chat_send', { text: txt, autoSnap: Boolean($('chkAutoSnap').checked), sidePanelUi: collectSidePanelUiSnapshot() });
      if (!r || !r.ok) {
        if ($('msgInput') && !$('msgInput').value.trim()) $('msgInput').value = txt;
        sysNote('⚠️ ' + ((r && r.error) || 'Chat dispatch failed.'));
      }
    } catch (e) {
      if ($('msgInput') && !$('msgInput').value.trim()) $('msgInput').value = txt;
      throw e;
    } finally {
      submitBusy = false;
      if ($('btnSend')) $('btnSend').disabled = false;
    }
  }
  if ($('chkPerpetual')) $('chkPerpetual').onchange = (e) => ideCmd('set_perpetual', { enabled: Boolean(e.target.checked) });
  if ($('chkConfirmApply')) $('chkConfirmApply').onchange = (e) => ideCmd('set_confirm_apply', { enabled: Boolean(e.target.checked) });
  if ($('chkFreezeHans')) $('chkFreezeHans').onchange = (e) => ideCmd('set_freeze_hans', { enabled: Boolean(e.target.checked) });
  if ($('chkAllowGithubPush')) $('chkAllowGithubPush').onchange = (e) => ideCmd('set_allow_github_push', { enabled: Boolean(e.target.checked) });
  if ($('btnSelfTest')) $('btnSelfTest').onclick = () => ideCmd('selftest');
  if ($('btnRollbackExt')) $('btnRollbackExt').onclick = () => ideCmd('rollback_ext');
  if ($('btnFreshHandoff')) $('btnFreshHandoff').onclick = () => ideCmd('fresh_handoff');
  const triggerPlaytestTour = async () => {
    if (playtestBusy) return;
    playtestBusy = true;
    if ($('btnPlaytest')) $('btnPlaytest').disabled = true;
    sysNote('🧪 Walking 4 zones (Calderon, Whitecrag, Riftway, Crypt)...');
    try { await ideCmd('playtest', { spec: 'tour' }); }
    finally { playtestBusy = false; if ($('btnPlaytest')) $('btnPlaytest').disabled = false; }
  };
  if ($('btnPlaytest')) $('btnPlaytest').onclick = triggerPlaytestTour;
  if ($('btnPtClose')) $('btnPtClose').onclick = () => $('playtestModal').classList.add('hidden');
  if ($('btnPtRerun')) $('btnPtRerun').onclick = () => { $('playtestModal').classList.add('hidden'); triggerPlaytestTour(); };
  if ($('btnPtCopy')) $('btnPtCopy').onclick = async () => {
    if (!lastPlaytestResult || !lastPlaytestResult.formatted) return;
    const ok = await copyTextReliable(lastPlaytestResult.formatted);
    $('btnPtCopy').textContent = ok ? '✅ Copied' : '⚠️ Retry';
    setTimeout(() => { if ($('btnPtCopy')) $('btnPtCopy').textContent = '📋 Copy'; }, 1200);
  };
  if ($('playtestModal')) $('playtestModal').onclick = (e) => { if (e.target === $('playtestModal')) $('playtestModal').classList.add('hidden'); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('playtestModal') && !$('playtestModal').classList.contains('hidden')) $('playtestModal').classList.add('hidden'); });
  $('btnSend').onclick = submitMsg;
  $('msgInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitMsg(); } });

  $('inpLoadFile').onchange = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) { $('patchBox').value = await f.text(); e.target.value = ''; }
  };
  $('btnClearPatch').onclick = () => { $('patchBox').value = ''; };
  $('btnStageStep').onclick = async () => {
    const r = await ideCmd('stage_step', { patch: $('patchBox').value });
    if (r && r.ok) $('patchBox').value = '';
  };
  $('btnCommitBatch').onclick = async () => {
    const r = await ideCmd('commit_batch', { patch: $('patchBox').value });
    if (r && r.ok) $('patchBox').value = '';
  };
  $('btnPopStep').onclick = () => ideCmd('pop_step');
  $('btnClearBatch').onclick = () => ideCmd('clear_batch');
  let applyPatchBusy = false;
  $('btnApplyPatch').onclick = async () => {
    if (applyPatchBusy) return;
    const code = $('patchBox').value.trim();
    if (!code) return;
    applyPatchBusy = true;
    $('btnApplyPatch').disabled = true;
    $('patchLogBox').textContent = '⚡ Applying patch to disk...';
    try {
      const r = await ideCmd('apply_patch', { patch: code });
      if (r && r.ok) $('patchBox').value = '';
      else $('patchLogBox').textContent = '❌ ' + ((r && r.error) || 'Apply failed.');
    } finally {
      applyPatchBusy = false;
      $('btnApplyPatch').disabled = false;
    }
  };

  let receiptBusy = false;
  $('btnReceipt').onclick = async () => {
    if (receiptBusy) return;
    receiptBusy = true;
    const btn = $('btnReceipt'), fill = $('btnReceiptFill'), txt = $('btnReceiptTxt');
    const setProg = (pct, label, isErr) => {
      if (btn) btn.classList.toggle('err', Boolean(isErr));
      if (fill) fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
      if (txt) txt.textContent = label;
    };
    setProg(35, '⏳ Building...', false);
    try {
      const r = await Promise.race([
        ideCmd('receipt'),
        new Promise(res => setTimeout(() => res({ ok: false, error: 'Receipt timed out after 6s.' }), 6000))
      ]);
      if (r && r.ok && r.text) {
        const ok = await copyTextReliable(r.text);
        setProg(100, ok ? '✅ Copied!' : '📋 Ready', false);
        $('tabChat').click();
        sysNote((ok ? '✅ Receipt copied! ' : '📋 Receipt ready — click Copy: ') + r.text.split('\n')[0], r.text);
      } else {
        setProg(100, '⚠️ Failed', true);
        $('tabChat').click();
        sysNote('⚠️ ' + ((r && r.error) || 'Receipt failed.'));
      }
    } catch (e) {
      setProg(100, '⚠️ Error', true);
      sysNote('⚠️ Receipt error: ' + (e && e.message ? e.message : e));
    } finally {
      setTimeout(() => {
        setProg(0, '📋 Receipt', false);
        receiptBusy = false;
      }, 1100);
    }
  };
  $('btnClean').onclick = (ev) => { $('tabChat').click(); ideCmd('clean', { shiftKey: Boolean(ev && ev.shiftKey) }); };
  $('btnAudit').onclick = async (ev) => {
    $('tabChat').click();
    sysNote('⏳ Running Audit...');
    const r = await ideCmd('audit', { shiftKey: Boolean(ev && ev.shiftKey) });
    if (r && r.ok && r.text) {
      const ok = await copyTextReliable(r.text);
      sysNote(ok ? '✅ Audit copied to clipboard!' : '📋 Audit ready — click Copy:', r.text);
    } else sysNote('⚠️ ' + ((r && r.error) || 'Audit failed.'));
  };

  async function runPacketQuery(q, shiftKey) {
    $('tabChat').click();
    const r = await ideCmd('packet', { query: q, shiftKey: Boolean(shiftKey) });
    if (r && r.ok && r.text) {
      const ok = await copyTextReliable(r.text);
      $('pktDrawer').classList.add('hidden');
      sysNote((ok ? '✅ Packet copied' : '📋 Packet ready') + ' (' + r.text.length.toLocaleString() + ' chars' + (r.query ? (': ' + r.query) : '') + ')!', r.text);
    } else sysNote('⚠️ ' + ((r && r.error) || 'Packet failed.'));
  }
  $('btnPacket').onclick = (ev) => {
    if (ev && ev.shiftKey) { runPacketQuery('', true); return; }
    const typed = $('msgInput').value.trim();
    if (typed) { runPacketQuery(typed, false); return; }
    $('pktDrawer').classList.toggle('hidden');
    if (!$('pktDrawer').classList.contains('hidden')) $('inpPktQuery').focus();
  };
  $('btnRunPkt').onclick = () => runPacketQuery($('inpPktQuery').value.trim(), false);
  $('btnClosePkt').onclick = () => $('pktDrawer').classList.add('hidden');
  $('inpPktQuery').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); runPacketQuery($('inpPktQuery').value.trim(), false); }
    else if (e.key === 'Escape') $('pktDrawer').classList.add('hidden');
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.type === 'HANS_PRE_RELOAD') {
      const fp = setInterval(() => {
        try { if (!chrome.runtime || !chrome.runtime.id) { clearInterval(fp); location.reload(); } }
        catch (e) { clearInterval(fp); location.reload(); }
      }, 60);
      setTimeout(() => { clearInterval(fp); location.reload(); }, 800);
      return false;
    }
    if (msg.type === 'HANS_SP_AUTOPILOT_TURN' && window.HansIdeAutopilot) {
      window.HansIdeAutopilot.handleAutopilotTurn(msg.payload || {}).then((r) => {
        applyIdeState(buildStandaloneState());
        sendResponse(Object.assign({ handledByStandalone: true }, r || { ok: false }));
      }).catch((e) => sendResponse({ handledByStandalone: true, ok: false, error: String(e && e.message || e) }));
      return true;
    }
    if (msg.type === 'HANS_SP_STATE_UPDATE' && msg.state) applyIdeState(msg.state);
    else if (msg.type === 'HANS_GAME_PICKER_LOCKED' && msg.target) {
      gamePointerActive = false;
      pickedGameTarget = msg.target;
      applyIdeState(buildStandaloneState());
      sysNote('🎯 Locked Game UI: ' + (msg.target.selector || msg.target.tag) + (msg.target.onclick ? (' (' + msg.target.onclick.slice(0, 60) + ')') : ''));
    } else if (msg.type === 'HANS_GAME_PICKER_CANCELLED') {
      gamePointerActive = false;
      applyIdeState(buildStandaloneState());
    } else if (msg.type === 'HANS_CHAT_PICKER_LOCKED' && msg.target) {
      chatTarget = msg.target;
      if (window.HansIdeAutopilot) window.HansIdeAutopilot.setPointedTarget(msg.target);
      ideCmd('get_state');
      sysNote('✅ Locked chat tab: "' + (msg.target.title || 'Tab') + '".');
    } else if (msg.type === 'HANS_CHAT_AUTOPILOT_EVENT') {
      const userStopped = Number(localStorage.getItem('rs_hans_user_stopped_at') || 0) > 0;
      if (msg.active !== undefined) autopilotOn = userStopped ? false : Boolean(msg.active);
      if (msg.note) sysNote(msg.note);
      ideCmd('get_state');
    }
    return false;
  });

  chrome.tabs.onActivated.addListener(refreshTab);
  chrome.tabs.onUpdated.addListener((_id, info) => { if (info.status === 'complete' || info.title) refreshTab(); });
  if (window.HansIdeAutopilot) window.HansIdeAutopilot.setOnStateChange(() => applyIdeState(buildStandaloneState()));
  let _kaPort = null, _kaPingTimer = null, _kaRetryTimer = null;
  const scheduleKeepaliveRetry = (ms) => {
    if (_kaRetryTimer) clearTimeout(_kaRetryTimer);
    _kaRetryTimer = setTimeout(() => { _kaRetryTimer = null; connectKeepalivePort(); }, ms);
  };
  function connectKeepalivePort() {
    if (!chrome.runtime || !chrome.runtime.id) return;
    try {
      if (_kaPort) { try { _kaPort.disconnect(); } catch (e) {} _kaPort = null; }
      if (_kaPingTimer) { clearInterval(_kaPingTimer); _kaPingTimer = null; }
      const p = chrome.runtime.connect({ name: 'hans_sp_keepalive' });
      _kaPort = p;
      p.onDisconnect.addListener(() => {
        void (chrome.runtime && chrome.runtime.lastError);
        if (_kaPort !== p) return;
        _kaPort = null;
        if (_kaPingTimer) { clearInterval(_kaPingTimer); _kaPingTimer = null; }
        scheduleKeepaliveRetry(1500);
      });
      _kaPingTimer = setInterval(() => {
        try { if (_kaPort === p) p.postMessage({ type: 'ping', ts: Date.now() }); } catch (e) {}
      }, 20000);
    } catch (e) { scheduleKeepaliveRetry(2000); }
  }
  connectKeepalivePort();
  refreshTab();
  ideCmd('get_state');
  setInterval(() => { if (!document.hidden) ideCmd('get_state'); }, 5000);
})();
