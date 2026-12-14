import { SUPABASE_SCHEMA_SQL } from './supabase_schema.mjs';

async function sha256Hex(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(input || ''))); return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function sbRest(env, tableAndQuery, method = 'GET', body = null, prefer = 'return=representation') {
  const baseUrl = String(env.SUPABASE_URL || '').replace(/\/+$/, ''); const apiKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || '';
  if (!baseUrl || !apiKey || baseUrl.includes('YOUR_PROJECT_ID')) return { ok: false, unconfigured: true, data: null };
  const headers = { apikey: apiKey, Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Prefer: prefer };
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${baseUrl}/rest/v1/${tableAndQuery}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal }); const txt = await res.text();
    let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, error: String(e && e.message || e), data: null };
  } finally {
    clearTimeout(tid);
  }
}

function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-RS-Token'
  };
}

export class RoomSimulatorDO {
  constructor(state, env) {
    this.state = state; this.env = env; this.actors = null; this.roomState = null; this.lastDbFlushMs = 0;
  }

  async ensureLoaded() {
    if (!this.actors) this.actors = (await this.state.storage.get('actors')) || {};
    if (!this.roomState) this.roomState = (await this.state.storage.get('roomState')) || { roomKey: 'calderon', wave: 1, enemyHp: 1800, enemyMaxHp: 1800, tickCount: 0 };
  }

  async scheduleNextTick() {
    const now = Date.now(), safeHubs = new Set(['calderon', 'home', 'town', 'town_idle_skip', 'cabin', 'guild', 'crypt', 'dungeon_lobby']);
    const hasWs = this.state.getWebSockets().length > 0;
    const hasOfflineSim = Object.values(this.actors || {}).some(a => a && !a.isOnline && a.simActive && !safeHubs.has(a.stageMode || this.roomState?.roomKey || '') && (now - (a.updatedAt || 0)) < 86400000);
    if (hasWs || hasOfflineSim) await this.state.storage.setAlarm(now + 1000);
  }

  broadcastJson(pkt, excludeWs = null) {
    const raw = JSON.stringify(pkt);
    for (const ws of this.state.getWebSockets()) {
      if (ws === excludeWs) continue;
      try { ws.send(raw); } catch (e) {}
    }
  }

  async fetch(request) {
    await this.ensureLoaded();
    const url = new URL(request.url); const roomKey = url.searchParams.get('room') || this.roomState.roomKey || 'calderon';
    this.roomState.roomKey = roomKey;

    if ((request.headers.get('Upgrade') || '').toLowerCase() === 'websocket') {
      const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
      const uKey = (url.searchParams.get('user') || '').toLowerCase().replace(/[^a-z0-9_-]/g, ''); this.state.acceptWebSocket(server, uKey ? [uKey] : []);
      server.send(JSON.stringify({ type: 'ROOM_SNAPSHOT', roomKey, actors: Object.values(this.actors), roomState: this.roomState, ts: Date.now() }));
      await this.scheduleNextTick();
      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method === 'POST' && url.pathname.endsWith('/actor')) {
      let body = null; try { body = await request.json(); } catch (e) { return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 }); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
      if (!url.searchParams.get('room') && typeof body.roomKey === 'string' && body.roomKey.trim()) this.roomState.roomKey = body.roomKey.trim();
      const effectiveRoomKey = this.roomState.roomKey || roomKey;
      const uKey = String(body?.usernameKey || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (!uKey) return Response.json({ ok: false, error: 'Missing usernameKey' }, { status: 400 }); const prev = this.actors[uKey] || {};
      if (body.action === 'REMOVE') {
        delete this.actors[uKey];
      } else {
        this.actors[uKey] = {
          usernameKey: uKey, displayName: body.displayName || prev.displayName || uKey,
          roomKey: effectiveRoomKey, stageMode: body.stageMode || prev.stageMode || 'calderon',
          gx: Number.isFinite(body.gx) ? body.gx : (prev.gx ?? 66), gy: Number.isFinite(body.gy) ? body.gy : (prev.gy ?? 66),
          race: body.race || prev.race || 'nord', gender: body.gender || prev.gender || 'male',
          style: body.style || prev.style || 'melee', vocation: body.vocation || prev.vocation || 'fighter',
          weaponTier: Math.max(1, Math.min(7, Math.floor(Number.isFinite(Number(body.weaponTier)) ? Number(body.weaponTier) : (prev.weaponTier || 1)))),
          armorTier: Math.max(1, Math.min(7, Math.floor(Number.isFinite(Number(body.armorTier)) ? Number(body.armorTier) : (prev.armorTier || 1)))),
          hp: Math.max(1, Math.min(1e9, Number.isFinite(Number(body.hp)) ? Number(body.hp) : (prev.hp || 1000))),
          maxHp: Math.max(1, Math.min(1e9, Number.isFinite(Number(body.maxHp)) ? Number(body.maxHp) : (prev.maxHp || 1000))),
          maxHit: Math.max(4, Math.min(999999, Number.isFinite(Number(body.maxHit)) ? Number(body.maxHit) : (prev.maxHit || 18))),
          atkIntervalMs: Math.max(600, Math.min(10000, Number.isFinite(Number(body.atkIntervalMs)) ? Number(body.atkIntervalMs) : (prev.atkIntervalMs || 2200))),
          activeSkill: body.activeSkill || prev.activeSkill || 'melee',
          partyId: body.partyId ?? prev.partyId ?? null,
          isOnline: Boolean(body.isOnline), simActive: body.simActive !== false,
          nextSwingMs: prev.nextSwingMs || Date.now() + 1200,
          simDelta: body.claimDelta ? { kills: 0, gold: 0, xp: {}, dust: 0, ticks: 0 } : (prev.simDelta || { kills: 0, gold: 0, xp: {}, dust: 0, ticks: 0 }),
          updatedAt: Date.now()
        };
      }
      const claimed = body.claimDelta ? (prev.simDelta || null) : null; await this.state.storage.put('actors', this.actors);
      await this.scheduleNextTick();
      this.broadcastJson({ type: 'ROOM_SNAPSHOT', roomKey: effectiveRoomKey, actors: Object.values(this.actors), roomState: this.roomState, ts: Date.now() });
      return Response.json({ ok: true, claimedDelta: claimed, actors: Object.values(this.actors) });
    }
    return Response.json({ ok: true, roomKey, actors: Object.values(this.actors), roomState: this.roomState });
  }

  async webSocketMessage(ws, message) {
    await this.ensureLoaded();
    let pkt = null; try { pkt = JSON.parse(String(message || '')); } catch (e) { return; }
    if (!pkt || typeof pkt !== 'object') return;
    const evT = pkt.evtType || pkt.evType || '';
    if (pkt.type === 'PING' || evT === 'PING_ECHO') {
      ws.send(JSON.stringify({ type: 'PONG', ts: pkt.ts || Date.now(), serverTs: Date.now() }));
      this.broadcastJson(pkt, ws); return;
    }
    const p = (pkt.payload && pkt.payload.actor) ? pkt.payload.actor : (pkt.payload || pkt);
    const uKey = String(pkt.usernameKey || pkt.senderId || pkt.sender || p.name || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (uKey && (pkt.type === 'ACTOR_HEARTBEAT' || evT === 'PEER_POS' || evT === 'PRESENCE')) {
      const prev = this.actors[uKey] || {}; const claimed = pkt.claimOfflineDelta ? (prev.simDelta || null) : null;
      this.actors[uKey] = Object.assign({}, prev, {
        usernameKey: uKey, displayName: p.name || p.displayName || prev.displayName || uKey,
        roomKey: this.roomState.roomKey, stageMode: p.stageMode || prev.stageMode || 'calderon',
        gx: Number.isFinite(p.gx) ? p.gx : (prev.gx ?? 66), gy: Number.isFinite(p.gy) ? p.gy : (prev.gy ?? 66),
        race: p.race || prev.race || 'nord', gender: p.gender || prev.gender || 'male',
        style: p.style || prev.style || 'melee', vocation: p.vocation || prev.vocation || 'fighter',
        weaponTier: Math.max(1, Math.min(7, Math.floor(Number.isFinite(Number(p.weaponTier)) ? Number(p.weaponTier) : (prev.weaponTier || 1)))),
        armorTier: Math.max(1, Math.min(7, Math.floor(Number.isFinite(Number(p.armorTier)) ? Number(p.armorTier) : (prev.armorTier || 1)))),
        hp: Math.max(1, Math.min(1e9, Number.isFinite(Number(p.hp)) ? Number(p.hp) : (prev.hp || 1000))),
        maxHp: Math.max(1, Math.min(1e9, Number.isFinite(Number(p.maxHp)) ? Number(p.maxHp) : (prev.maxHp || 1000))),
        maxHit: Math.max(4, Math.min(999999, Number.isFinite(Number(p.maxHit)) ? Number(p.maxHit) : (prev.maxHit || 18))),
        atkIntervalMs: Math.max(600, Math.min(10000, Number.isFinite(Number(p.atkIntervalMs)) ? Number(p.atkIntervalMs) : (prev.atkIntervalMs || 2200))),
        activeSkill: p.activeSkill || prev.activeSkill || 'melee',
        partyId: p.partyId ?? prev.partyId ?? null,
        isOnline: p.isOnline !== false, simActive: p.simActive !== false,
        simDelta: pkt.claimOfflineDelta ? { kills: 0, gold: 0, xp: {}, dust: 0, ticks: 0 } : (prev.simDelta || { kills: 0, gold: 0, xp: {}, dust: 0, ticks: 0 }),
        updatedAt: Date.now()
      });
      const nowPutMs = Date.now();
      if (pkt.claimOfflineDelta || (nowPutMs - (this._lastActorPutMs || 0)) >= 2000) { this._lastActorPutMs = nowPutMs; await this.state.storage.put('actors', this.actors); }
      if (claimed && claimed.ticks > 0) ws.send(JSON.stringify({ type: 'OFFLINE_SIM_FLUSH', usernameKey: uKey, delta: claimed })); await this.scheduleNextTick();
    }
    this.broadcastJson(pkt, ws);
  }

  async webSocketClose(ws) {
    await this.ensureLoaded();
    const tags = this.state.getTags(ws) || []; const uKey = tags[0];
    const stillConnected = uKey ? this.state.getWebSockets(uKey).some(other => other !== ws) : false;
    if (uKey && this.actors[uKey] && !stillConnected) {
      this.actors[uKey].isOnline = false; this.actors[uKey].updatedAt = Date.now();
      await this.state.storage.put('actors', this.actors);
      this.broadcastJson({ type: 'PEER_OFFLINE_IDLE', usernameKey: uKey, gx: this.actors[uKey].gx, gy: this.actors[uKey].gy, simActive: this.actors[uKey].simActive });
    }
    await this.scheduleNextTick();
  }

  async webSocketError(ws) {
    try { ws.close(1011, 'ws_error'); } catch (e) {}
    await this.webSocketClose(ws);
  }

  async alarm() {
    await this.ensureLoaded();
    const now = Date.now(); this.roomState.tickCount = (this.roomState.tickCount || 0) + 1;
    const combatEvents = [];
    let stateDirty = false;
    for (const a of Object.values(this.actors)) {
      if (!a || (!a.isOnline && !a.simActive)) continue;
      if (!a.isOnline && a.simActive) {
        const isSafeHub = ['calderon', 'home', 'town', 'town_idle_skip', 'cabin', 'guild', 'crypt', 'dungeon_lobby'].includes(a.stageMode || this.roomState.roomKey || '');
        if (isSafeHub || (now - (a.updatedAt || 0)) >= 86400000) continue;
        a.simDelta = a.simDelta || { kills: 0, gold: 0, xp: {}, dust: 0, ticks: 0 }; a.simDelta.ticks += 1; stateDirty = true;
        if (now >= (a.nextSwingMs || 0)) {
          a.nextSwingMs = now + (a.atkIntervalMs || 2200); const seed = Math.sin(now * 0.0017 + a.gx * 13.7 + a.gy * 7.3) * 10000;
          const frac = seed - Math.floor(seed); const hit = Math.max(1, Math.round((a.maxHit || 18) * (0.45 + frac * 0.55)));
          const sk = a.activeSkill || a.style || 'melee'; a.simDelta.xp[sk] = (a.simDelta.xp[sk] || 0) + hit * 4;
          a.simDelta.xp.hitpoints = (a.simDelta.xp.hitpoints || 0) + Math.max(1, Math.round(hit * 1.33)); this.roomState.enemyHp = Math.max(0, (Number.isFinite(this.roomState.enemyHp) ? this.roomState.enemyHp : 1800) - hit);
          let killed = false;
          if (this.roomState.enemyHp <= 0) {
            killed = true; this.roomState.wave = (this.roomState.wave || 1) + 1;
            const tierMult = Math.max(1, Math.min(7, Math.floor(Number(a.weaponTier) || 1))); this.roomState.enemyMaxHp = 1400 * tierMult + (this.roomState.wave % 10) * 250;
            this.roomState.enemyHp = this.roomState.enemyMaxHp; a.simDelta.kills += 1; a.simDelta.gold += 38 * tierMult; a.simDelta.dust += 2 * tierMult;
          }
          combatEvents.push({ uKey: a.usernameKey, name: a.displayName, gx: a.gx, gy: a.gy, hit, killed, enemyHp: this.roomState.enemyHp, enemyMaxHp: this.roomState.enemyMaxHp });
        }
      }
    }
    if (combatEvents.length > 0) this.broadcastJson({ type: 'ROOM_SIM_TICK', roomKey: this.roomState.roomKey, events: combatEvents, roomState: this.roomState, ts: now });
    if (stateDirty || combatEvents.length > 0) {
      await this.state.storage.put('actors', this.actors);
      await this.state.storage.put('roomState', this.roomState);
    }
    if (now - this.lastDbFlushMs >= 15000) {
      this.lastDbFlushMs = now;
      for (const a of Object.values(this.actors)) {
        if (!a || a.isOnline || !a.simActive || (now - (a.updatedAt || 0)) >= 86400000) continue;
        await sbRest(this.env, `rs_profiles?username_key=eq.${encodeURIComponent(a.usernameKey)}`, 'PATCH', { gx: a.gx, gy: a.gy, room_key: a.roomKey, is_online: false, sim_delta_json: a.simDelta, updated_at: new Date(now).toISOString() }, 'return=minimal');
      }
    }
    await this.scheduleNextTick();
  }
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(env); if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    if (url.pathname === '/schema.sql') return new Response(SUPABASE_SCHEMA_SQL, { headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' } });

    if (url.pathname === '/ws' || url.pathname.startsWith('/party/')) {
      const room = url.searchParams.get('room') || 'calderon'; const id = env.ROOM_SIMULATOR.idFromName(room);
      return env.ROOM_SIMULATOR.get(id).fetch(request);
    }

    if (request.method === 'POST' && url.pathname === '/api/auth') {
      let b = null; try { b = await request.json(); } catch (e) { return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400, headers: cors }); }
      if (!b || typeof b !== 'object' || Array.isArray(b)) return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400, headers: cors });
      const displayName = String(b.username || '').trim();
      const uKey = displayName.toLowerCase().replace(/[^a-z0-9_-]/g, '');
      const passHash = await sha256Hex(`${uKey}::rs_salt_v2::${b.password || ''}`);
      if (!uKey) return Response.json({ ok: false, error: 'Invalid username' }, { status: 400, headers: cors });
      const accRes = await sbRest(env, `rs_accounts?username_key=eq.${encodeURIComponent(uKey)}&select=*`);
      if (accRes.unconfigured) return Response.json({ ok: false, error: 'Supabase env vars not configured on Worker yet.' }, { status: 503, headers: cors });
      const existing = Array.isArray(accRes.data) ? accRes.data[0] : null;
      if (b.mode === 'register') {
        if (existing) return Response.json({ ok: false, error: 'Username already registered in cloud.' }, { status: 409, headers: cors });
        const insAcc = await sbRest(env, 'rs_accounts', 'POST', { username_key: uKey, display_name: displayName, password_hash: passHash });
        if (!insAcc.ok) return Response.json({ ok: false, error: 'Cloud account creation failed.' }, { status: 500, headers: cors });
        await sbRest(env, 'rs_profiles', 'POST', { username_key: uKey, display_name: displayName, save_json: b.saveData || {} });
      } else if (!existing || existing.password_hash !== passHash) {
        return Response.json({ ok: false, error: 'Invalid cloud username or password.' }, { status: 401, headers: cors });
      } else {
        await sbRest(env, `rs_accounts?username_key=eq.${encodeURIComponent(uKey)}`, 'PATCH', { last_login_at: new Date().toISOString() }, 'return=minimal');
      }
      const profRes = await sbRest(env, `rs_profiles?username_key=eq.${encodeURIComponent(uKey)}&select=*`); const prof = Array.isArray(profRes.data) ? profRes.data[0] : null;
      let claimedDelta = prof?.sim_delta_json || null;
      if (prof?.room_key) {
        try {
          const stub = env.ROOM_SIMULATOR.get(env.ROOM_SIMULATOR.idFromName(prof.room_key));
          const doResp = await stub.fetch(new Request(`https://do/actor?room=${encodeURIComponent(prof.room_key)}`, { method: 'POST', body: JSON.stringify({ usernameKey: uKey, roomKey: prof.room_key, isOnline: true, claimDelta: true }) }));
          if (doResp.ok) { const doRes = await doResp.json(); if (doRes?.claimedDelta?.ticks > 0) claimedDelta = doRes.claimedDelta; }
        } catch (e) {}
        await sbRest(env, `rs_profiles?username_key=eq.${encodeURIComponent(uKey)}`, 'PATCH', { is_online: true, sim_delta_json: { kills: 0, gold: 0, xp: {}, dust: 0, ticks: 0 } }, 'return=minimal');
      }
      const tokSecret = env.SESSION_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || '';
      if (!tokSecret) return Response.json({ ok: false, error: 'Server auth secret not configured.' }, { status: 503, headers: cors });
      const tokExp = Date.now() + 7 * 86400000;
      const tokSig = await sha256Hex(`${uKey}:${tokExp}:${tokSecret}`);
      const sessionToken = `${uKey}.${tokExp}.${tokSig}`;
      return Response.json({ ok: true, username: existing?.display_name || displayName, sessionToken, profile: prof, claimedDelta }, { headers: cors });
    }

    if (request.method === 'POST' && url.pathname === '/api/save') {
      let b = null; try { b = await request.json(); } catch (e) { return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400, headers: cors }); }
      if (!b || typeof b !== 'object' || Array.isArray(b)) return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400, headers: cors });
      const uKey = String(b.username || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (!uKey) return Response.json({ ok: false, error: 'Missing username' }, { status: 400, headers: cors });
      const rawTok = request.headers.get('X-RS-Token') || b?.sessionToken || '';
      if (rawTok || env.REQUIRE_AUTH_TOKEN === 'true') {
        const tokSecret = env.SESSION_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || '';
        if (!tokSecret) return Response.json({ ok: false, error: 'Server auth secret not configured.' }, { status: 503, headers: cors });
        const parts = String(rawTok).split('.');
        const expMs = Number(parts[1] || 0);
        const expectedSig = parts.length === 3 ? await sha256Hex(`${parts[0]}:${expMs}:${tokSecret}`) : '';
        if (parts.length !== 3 || parts[0] !== uKey || !Number.isFinite(expMs) || expMs < Date.now() || parts[2] !== expectedSig) {
          return Response.json({ ok: false, error: 'Invalid or expired session token.' }, { status: 401, headers: cors });
        }
      }
      const roomKey = b.roomKey || 'calderon', gx = Number.isFinite(b.gx) ? b.gx : 66, gy = Number.isFinite(b.gy) ? b.gy : 66;
      if (b.prevRoomKey && b.prevRoomKey !== roomKey) {
        await env.ROOM_SIMULATOR.get(env.ROOM_SIMULATOR.idFromName(b.prevRoomKey)).fetch(new Request(`https://do/actor?room=${encodeURIComponent(b.prevRoomKey)}`, { method: 'POST', body: JSON.stringify({ usernameKey: uKey, roomKey: b.prevRoomKey, action: 'REMOVE' }) }));
      }
      await env.ROOM_SIMULATOR.get(env.ROOM_SIMULATOR.idFromName(roomKey)).fetch(new Request(`https://do/actor?room=${encodeURIComponent(roomKey)}`, { method: 'POST', body: JSON.stringify(Object.assign({}, b.actor || {}, { usernameKey: uKey, displayName: b.username, roomKey, stageMode: b.stageMode || 'calderon', gx, gy, isOnline: !b.isLogout, simActive: b.simActive !== false })) }));
      await sbRest(env, 'rs_profiles?on_conflict=username_key', 'POST', { username_key: uKey, display_name: b.username, room_key: roomKey, stage_mode: b.stageMode || 'calderon', gx, gy, combat_level: b.combatLevel || 3, total_level: b.totalLevel || 21, total_xp: b.totalXp || 0, auto_action_mode: b.autoActionMode || 0, party_id: b.partyId || null, clan_name: b.clanName || null, is_online: !b.isLogout, save_json: b.saveData || {}, updated_at: new Date().toISOString() }, 'resolution=merge-duplicates,return=minimal');
      await sbRest(env, 'rs_room_actors?on_conflict=username_key', 'POST', { username_key: uKey, display_name: b.username, room_key: roomKey, stage_mode: b.stageMode || 'calderon', gx, gy, race: b.actor?.race || 'nord', gender: b.actor?.gender || 'male', style: b.actor?.style || 'melee', vocation: b.actor?.vocation || 'fighter', weapon_tier: b.actor?.weaponTier || 1, armor_tier: b.actor?.armorTier || 1, hp: b.actor?.hp || 1000, max_hp: b.actor?.maxHp || 1000, max_hit: b.actor?.maxHit || 18, atk_interval_ms: b.actor?.atkIntervalMs || 2200, active_skill: b.actor?.activeSkill || 'melee', party_id: b.partyId || null, is_online: !b.isLogout, sim_active: b.simActive !== false, updated_at: new Date().toISOString() }, 'resolution=merge-duplicates,return=minimal');
      if (b.hiscore && typeof b.hiscore === 'object' && !Array.isArray(b.hiscore)) await sbRest(env, 'rs_hiscores?on_conflict=username_key', 'POST', Object.assign({}, b.hiscore, { username_key: uKey, display_name: b.username, updated_at: new Date().toISOString() }), 'resolution=merge-duplicates,return=minimal');
      return Response.json({ ok: true, roomKey, gx, gy }, { headers: cors });
    }

    if (url.pathname === '/api/hiscores') {
      const res = await sbRest(env, 'rs_hiscores?select=*&order=total_xp.desc&limit=100');
      return Response.json({ ok: true, rows: Array.isArray(res.data) ? res.data : [] }, { headers: cors });
    }
    return Response.json({ ok: true, service: 'runestone-live-world', status: '24/7_ACTIVE' }, { headers: cors });
  }
};
