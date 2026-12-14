(function initHansPopup() {
  const BLACKLISTED_WEBHOOK_IDS = ['1566605345030283305', '1566607072047398912'];

  function setStatus(msg, color) {
    const el = document.getElementById('snapStatusMsg');
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = color || '#fde68a';
  }

  function hasBlacklistedId(url) {
    const s = String(url || '');
    return BLACKLISTED_WEBHOOK_IDS.some(id => s.includes(id));
  }

  function sendBg(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(payload, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message || 'Background unavailable' });
            return;
          }
          resolve(resp || { ok: false, error: 'Empty response' });
        });
      } catch (err) {
        resolve({ ok: false, error: err.message || 'Extension error' });
      }
    });
  }

  async function refreshStatus() {
    const res = await sendBg({ type: 'HANS_EXT_GET_STATUS' });
    const tabBadge = document.getElementById('rsTabBadge');
    const dcBadge = document.getElementById('discordIdentityBadge');

    if (!res || !res.ok) {
      if (tabBadge) {
        tabBadge.textContent = 'Offline';
        tabBadge.style.color = '#f87171';
      }
      if (dcBadge) dcBadge.textContent = 'Extension service worker waking up...';
      return;
    }

    const cnt = res.runeStoneTabCount || 0;
    if (tabBadge) {
      tabBadge.textContent = cnt > 0 ? ('🟢 ' + cnt + ' RS Tab' + (cnt > 1 ? 's' : '')) : '🟠 0 RS Tabs';
      tabBadge.style.color = cnt > 0 ? '#00ff80' : '#fbbf24';
    }

    if (dcBadge) {
      const du = res.discordUser;
      if (du && (du.username || du.displayName || du.id)) {
        const parts = [du.displayName, du.username, du.id ? ('ID:' + du.id) : ''].filter(Boolean);
        dcBadge.textContent = '🟢 ' + parts.join(' • ');
        dcBadge.style.color = '#00ff80';
      } else {
        dcBadge.textContent = '⚪ No open Discord tab detected (DNR 9001 armed)';
        dcBadge.style.color = '#cbbba0';
      }
    }

    const cfg = res.cfg || {};
    const whInp = document.getElementById('webhookUrlInp');
    const chNameInp = document.getElementById('bridgeChannelNameInp');
    const chIdInp = document.getElementById('bridgeChannelIdInp');
    const srvInp = document.getElementById('bridgeServerUrlInp');
    const botInp = document.getElementById('botTokenInp');
    const pollChk = document.getElementById('pollBridgeChk');

    if (whInp) whInp.value = cfg.webhookUrl || '';
    if (chNameInp) chNameInp.value = cfg.bridgeChannelName || 'hans-browser-bridge';
    if (chIdInp) chIdInp.value = cfg.bridgeChannelId || '';
    if (srvInp) srvInp.value = cfg.bridgeServerUrl || '';
    if (botInp && cfg.botToken) botInp.value = cfg.botToken;
    if (pollChk) pollChk.checked = Boolean(cfg.pollBridgeEnabled);

    if (res.lastPushedTitle) {
      setStatus('Last pushed: "' + res.lastPushedTitle.slice(0, 42) + '"', '#a7f3d0');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    refreshStatus();

    const snapBtn = document.getElementById('snapCurrentTabBtn');
    if (snapBtn) {
      snapBtn.addEventListener('click', async () => {
        snapBtn.disabled = true;
        setStatus('Capturing visible tab JPEG + DOM text...', '#fde047');
        const res = await sendBg({ type: 'HANS_PUSH_ACTIVE_TAB_TO_RUNESTONE' });
        snapBtn.disabled = false;
        if (res && res.ok) {
          setStatus('✅ Sent "' + (res.tabTitle || 'Tab') + '" to ' + (res.delivered || 1) + ' RuneStone tab(s)!', '#00ff80');
          refreshStatus();
        } else {
          setStatus('⚠️ ' + ((res && res.error) || 'Failed to push tab vision.'), '#f87171');
        }
      });
    }

    const saveBtn = document.getElementById('saveCfgBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        const wh = (document.getElementById('webhookUrlInp').value || '').trim();
        if (wh && hasBlacklistedId(wh)) {
          setStatus('⛔ Blocked blacklisted officer-lounge webhook ID!', '#f87171');
          return;
        }
        const cfg = {
          webhookUrl: wh,
          bridgeChannelName: (document.getElementById('bridgeChannelNameInp').value || 'hans-browser-bridge').trim(),
          bridgeChannelId: (document.getElementById('bridgeChannelIdInp').value || '').trim(),
          bridgeServerUrl: (document.getElementById('bridgeServerUrlInp').value || '').trim(),
          botToken: (document.getElementById('botTokenInp').value || '').trim(),
          pollBridgeEnabled: Boolean(document.getElementById('pollBridgeChk').checked)
        };
        const res = await sendBg({ type: 'HANS_EXT_SAVE_CONFIG', cfg });
        if (res && res.ok) setStatus('💾 Saved bridge configuration.', '#00ff80');
        else setStatus('⛔ ' + ((res && res.error) || 'Save failed.'), '#f87171');
      });
    }

    const testBtn = document.getElementById('testWebhookBtn');
    if (testBtn) {
      testBtn.addEventListener('click', async () => {
        const wh = (document.getElementById('webhookUrlInp').value || '').trim();
        if (!wh) {
          setStatus('Paste a Discord Webhook URL first.', '#fbbf24');
          return;
        }
        if (hasBlacklistedId(wh)) {
          setStatus('⛔ Blocked blacklisted officer-lounge webhook ID!', '#f87171');
          return;
        }
        setStatus('Sending test embed to Discord...', '#fde047');
        const res = await sendBg({ type: 'HANS_EXT_TEST_WEBHOOK', webhookUrl: wh });
        if (res && res.ok) setStatus('🔔 Test embed delivered to Discord!', '#00ff80');
        else setStatus('⛔ ' + ((res && res.error) || 'Webhook test failed.'), '#f87171');
      });
    }
  });
})();
