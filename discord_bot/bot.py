"""
RuneStone Hans Discord Bot — Main Wispbyte Entry Point
Runs discord.py + aiohttp.web (WebSocket /ws/daemon + REST /api/*) inside a single Python process.
Requires only discord.py and aiohttp (plus Python standard library).
"""
import asyncio
import hashlib
import hmac
import json
import os
import re
import time
import uuid
from datetime import datetime, timezone
import aiohttp
from aiohttp import web
import discord
from discord import app_commands

from rs_core import (
    CONFIG_FILE,
    DEVELOPER_DISCORD_ID,
    DISCORD_TOKEN,
    ENV_BRIDGE_SECRET,
    acquire_single_instance_lock,
    find_guild_text_channel,
    format_discord_message,
    generate_bridge_secret,
    is_channel_private,
    record_diagnostic_error,
    resolve_guild_member,
    resolve_worker_secret,
    resolve_worker_url,
    scrub_secrets,
)
from rs_db import RuneStoneDatabase
from rs_anticheat import evaluate_ingested_events
from rs_ai import generate_hans_reply
from rs_commands import register_handlers


class RuneStoneHansBot(discord.Client):
    def __init__(self):
        intents = discord.Intents.default()
        intents.guilds = True
        intents.message_content = True
        intents.members = True
        super().__init__(intents=intents)
        self.tree = app_commands.CommandTree(self)
        self.db = RuneStoneDatabase()
        self.session = None
        self.web_runner = None
        self.web_port = int(os.getenv("SERVER_PORT") or os.getenv("PORT") or 11094)
        self.config = {}
        self.bridge_secret = ""
        self.primary_guild_id = None
        self._user_cooldowns = {}

        # Live local hans_agy_daemon.py WebSocket bridge state
        self._daemon_ws = None
        self.daemon_last_seen_ts = 0.0
        self._pending_daemon_cmds = {}
        self._queued_http_cmds = []
        self._bridge_channel_id = None
        self._bridge_transport = "http"
        self._worker_feed_cursor = int(self.db.get_kv("worker_feed_cursor", 0) or 0)
        self._worker_poll_task = None

        self.load_config()

    def load_config(self):
        if os.path.isfile(CONFIG_FILE):
            try:
                with open(CONFIG_FILE, "r", encoding="utf-8") as fh:
                    self.config = json.load(fh)
            except Exception as exc:
                print(f"[Config] Failed to load {CONFIG_FILE}: {exc}")
                self.config = {}
        self.config.setdefault("guilds", {})
        self.primary_guild_id = self.config.get("primary_guild_id")

        if ENV_BRIDGE_SECRET:
            self.bridge_secret = ENV_BRIDGE_SECRET
        else:
            saved_sec = str(self.config.get("bridge_secret") or "").strip()
            if not saved_sec:
                saved_sec = generate_bridge_secret()
                self.config["bridge_secret"] = saved_sec
                self.save_config()
                print("\n============================================================")
                print("[HansBridge] Auto-generated bridge secret (saved in rs_bot_config.json):")
                print(saved_sec)
                print("============================================================\n")
            self.bridge_secret = saved_sec

    def save_config(self):
        try:
            with open(CONFIG_FILE, "w", encoding="utf-8") as fh:
                json.dump(self.config, fh, indent=2)
            try:
                os.chmod(CONFIG_FILE, 0o600)
            except Exception:
                pass
        except Exception as exc:
            print(f"[Config] Error saving {CONFIG_FILE}: {exc}")

    def get_extra_secrets(self) -> list:
        return [self.bridge_secret] if self.bridge_secret else []

    def get_guild_setting(self, guild_id: int, key: str, default=None):
        if not guild_id:
            return default
        gcfg = (self.config.get("guilds") or {}).get(str(guild_id), {})
        return gcfg.get(key, default)

    def set_guild_setting(self, guild_id: int, key: str, value):
        if not guild_id:
            return
        gcfg = self.config.setdefault("guilds", {}).setdefault(str(guild_id), {})
        gcfg[key] = value
        self.save_config()

    def get_primary_guild(self):
        if self.primary_guild_id and str(self.primary_guild_id).strip().isdigit():
            g = self.get_guild(int(self.primary_guild_id))
            if g:
                return g
        if self.guilds:
            self.primary_guild_id = self.guilds[0].id
            self.config["primary_guild_id"] = self.primary_guild_id
            self.save_config()
            return self.guilds[0]
        return None

    def is_developer(self, user=None, discord_id: str = "") -> bool:
        uid = str(getattr(user, "id", "") if user else discord_id).strip()
        if not uid:
            return False
        if DEVELOPER_DISCORD_ID and uid == DEVELOPER_DISCORD_ID:
            return True
        if user and getattr(self, "application", None) and getattr(self.application, "owner", None):
            if uid.isdigit() and int(uid) == int(self.application.owner.id):
                return True
        return False

    def verify_bridge_auth(self, request: web.Request) -> bool:
        if not self.bridge_secret:
            return False
        auth_hdr = str(request.headers.get("Authorization") or "").strip()
        if auth_hdr.lower().startswith("bearer "):
            cand = auth_hdr[7:].strip()
        else:
            cand = str(request.headers.get("X-Hans-Bridge-Secret") or request.query.get("secret") or "").strip()
        return bool(cand and hmac.compare_digest(cand, self.bridge_secret))

    def is_daemon_online(self) -> bool:
        if self._daemon_ws is not None and not self._daemon_ws.closed:
            return True
        return (time.time() - float(self.daemon_last_seen_ts or 0.0)) <= 45.0

    def _sign_bus(self, body_str: str) -> str:
        return hmac.new(self.bridge_secret.encode("utf-8"), body_str.encode("utf-8"), hashlib.sha256).hexdigest()[:16]

    async def get_or_create_bridge_channel(self):
        guild = self.get_primary_guild()
        if not guild:
            return None
        if self._bridge_channel_id and str(self._bridge_channel_id).strip().isdigit():
            ch = guild.get_channel(int(self._bridge_channel_id))
            if ch:
                return ch
        for ch in guild.text_channels:
            if ch.name.lower() == "hans-bridge-bus":
                self._bridge_channel_id = ch.id
                return ch
        try:
            overwrites = {
                guild.default_role: discord.PermissionOverwrite(view_channel=False),
                guild.me: discord.PermissionOverwrite(view_channel=True, send_messages=True, read_message_history=True, manage_messages=True),
            }
            ch = await guild.create_text_channel("hans-bridge-bus", overwrites=overwrites, reason="RuneStone Hans Daemon Bridge Relay")
            self._bridge_channel_id = ch.id
            print(f"[HansBridge] Created private relay channel #hans-bridge-bus ({ch.id})")
            return ch
        except Exception as exc:
            print(f"[HansBridge] Could not create #hans-bridge-bus: {exc}")
            return None

    async def handle_bridge_bus_message(self, message: discord.Message):
        raw = str(message.content or "")
        if not raw.startswith("RSB1:"):
            return
        parts = raw.split(":", 4)
        if len(parts) < 5:
            return
        _, sig, kind, req_id, raw_js = parts
        if kind == "CMD":
            return
        if not hmac.compare_digest(sig, self._sign_bus(f"{kind}:{req_id}:{raw_js}")):
            return
        self.daemon_last_seen_ts = time.time()
        self._bridge_transport = "discord_relay"
        self._bridge_channel_id = message.channel.id
        if kind == "RES":
            try:
                res_obj = json.loads(raw_js)
            except Exception:
                res_obj = {"ok": False, "error": "Invalid relay JSON"}
            self._resolve_daemon_result(req_id, res_obj)
        elif kind == "INGEST":
            try:
                await self._ingest_bundle(json.loads(raw_js))
            except Exception:
                pass
        try:
            await message.delete()
        except Exception:
            pass

    async def send_daemon_command(self, action: str, payload: dict = None, timeout: float = 20.0) -> dict:
        req_id = f"cmd_{int(time.time())}_{uuid.uuid4().hex[:8]}"
        envelope = {"type": "command", "req_id": req_id, "action": action, "payload": payload or {}}
        loop = asyncio.get_running_loop()
        fut = loop.create_future()
        self._pending_daemon_cmds[req_id] = fut
        try:
            if self._daemon_ws is not None and not self._daemon_ws.closed:
                await self._daemon_ws.send_json(envelope)
            elif self._bridge_transport == "discord_relay":
                ch = await self.get_or_create_bridge_channel()
                if not ch:
                    return {"ok": False, "error": "Bridge relay channel unavailable."}
                raw_js = json.dumps({"action": action, "payload": payload or {}}, separators=(",", ":"))
                body = f"CMD:{req_id}:{raw_js}"
                await ch.send(f"RSB1:{self._sign_bus(body)}:{body}")
            else:
                self._queued_http_cmds.append(envelope)
                if len(self._queued_http_cmds) > 30:
                    self._queued_http_cmds = self._queued_http_cmds[-30:]
            return await asyncio.wait_for(fut, timeout=timeout)
        except asyncio.TimeoutError:
            return {"ok": False, "error": f"Local daemon command '{action}' timed out after {timeout}s."}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}
        finally:
            self._pending_daemon_cmds.pop(req_id, None)

    def _resolve_daemon_result(self, req_id: str, result: dict):
        fut = self._pending_daemon_cmds.get(str(req_id))
        if fut and not fut.done():
            fut.set_result(result if isinstance(result, dict) else {"ok": True, "data": result})

    async def fire_matching_triggers(self, text: str, source: str = "ingame") -> list:
        raw_txt = str(text or "").strip()
        if not raw_txt:
            return []
        triggers = list(self.db.get_kv("discord_triggers", []) or [])
        if not triggers:
            return []
        guild = self.get_primary_guild()
        if not guild:
            return []
        fired = []
        changed = False
        low_txt = raw_txt.lower()
        for tr in triggers:
            if not isinstance(tr, dict) or not tr.get("active", True):
                continue
            phrase = str(tr.get("trigger_phrase") or "").strip().lower()
            if not phrase:
                continue
            pat = r"(?:^|\b)" + re.escape(phrase) + r"(?:\b|$)"
            if not re.search(pat, low_txt):
                continue
            act = str(tr.get("action_type") or "post").lower()
            target = str(tr.get("target") or "general").strip()
            msg_body = scrub_secrets(str(tr.get("content") or "").strip(), self.get_extra_secrets())
            if not msg_body:
                continue
            try:
                if act == "dm":
                    member = resolve_guild_member(guild, target)
                    if member:
                        await member.send(msg_body[:1950])
                        fired.append({"id": tr.get("id"), "action": "dm", "target": member.display_name, "content": msg_body})
                else:
                    ch = find_guild_text_channel(guild, target) or find_guild_text_channel(guild, "general")
                    if ch:
                        await ch.send(msg_body[:1950], allowed_mentions=discord.AllowedMentions(everyone=False, roles=True, users=True))
                        fired.append({"id": tr.get("id"), "action": "post", "target": f"#{ch.name}", "content": msg_body})
                if tr.get("one_shot", True):
                    tr["active"] = False
                    changed = True
            except Exception as exc:
                record_diagnostic_error("fire_matching_triggers", str(exc))
        if changed:
            remaining = [t for t in triggers if isinstance(t, dict) and t.get("active", True)]
            self.db.set_kv("discord_triggers", remaining)
        return fired

    async def _forward_ingested_items(self, events: list, market_entries: list, new_flags: list, abyssal_gates: dict = None):
        guild = self.get_primary_guild()
        if not guild:
            return
        gid = guild.id

        if events and self.get_guild_setting(gid, "forward_game_logs", False):
            ch_id = self.get_guild_setting(gid, "game_log_channel_id")
            try:
                ch = guild.get_channel(int(ch_id)) if ch_id else None
            except (TypeError, ValueError):
                ch = None
            if ch:
                lines = []
                for ev in events[:12]:
                    et = str(ev.get("event_type") or "log").upper()
                    pn = str(ev.get("player_name") or "Player")
                    sm = scrub_secrets(str(ev.get("summary") or ev.get("text") or ""), self.get_extra_secrets())
                    if sm:
                        lines.append(f"- `[{et}]` **{pn}**: {sm[:200]}")
                if lines:
                    try:
                        await ch.send("\n".join(lines)[:1950], allowed_mentions=discord.AllowedMentions.none())
                    except Exception:
                        pass

        if market_entries and self.get_guild_setting(gid, "forward_market_logs", False):
            ch_id = self.get_guild_setting(gid, "market_log_channel_id")
            ch = guild.get_channel(int(ch_id)) if ch_id else None
            if ch:
                lines = []
                for m in market_entries[:12]:
                    kind = str(m.get("event_kind") or "list").upper()
                    item = str(m.get("item_name") or "Item")
                    qty = int(m.get("qty") or 1)
                    ugp = int(m.get("unit_price_gp") or 0)
                    seller = str(m.get("seller_name") or "").strip()
                    buyer = str(m.get("buyer_name") or "").strip()
                    actor_lbl = f"{buyer} <- {seller}" if (kind == "BUY" and buyer and seller) else (buyer if kind == "BUY" and buyer else (seller or buyer or "Unknown"))
                    lines.append(f"- `[{kind}]` **{item}** x`{qty:,}` @ `{ugp:,} GP` ({actor_lbl})")
                if lines:
                    try:
                        await ch.send("\n".join(lines)[:1950], allowed_mentions=discord.AllowedMentions.none())
                    except Exception:
                        pass

        if new_flags:
            ac_ch_id = self.get_guild_setting(gid, "anticheat_channel_id")
            ac_ch = guild.get_channel(int(ac_ch_id)) if ac_ch_id else None
            if ac_ch:
                for fl in new_flags[:5]:
                    sev = str(fl.get("severity") or "medium").upper()
                    emb = discord.Embed(
                        title=f"Anti-Cheat Alert #{fl.get('id', '?')} [{sev}] — {fl.get('category')}",
                        description=fl.get("summary", ""),
                        color=discord.Color.dark_red() if sev in ("CRITICAL", "HIGH") else discord.Color.orange(),
                        timestamp=datetime.now(timezone.utc),
                    )
                    emb.add_field(name="Player", value=str(fl.get("player_name", "Unknown")), inline=True)
                    emb.add_field(name="Score", value=str(fl.get("score", 0)), inline=True)
                    emb.add_field(name="Evidence", value=f"```json\n{json.dumps(fl.get('evidence') or {}, default=str)[:900]}\n```", inline=False)
                    try:
                        await ac_ch.send(embed=emb)
                    except Exception:
                        pass

        if isinstance(abyssal_gates, dict):
            active_gates = [g for g in (abyssal_gates.get("active") or []) if isinstance(g, dict) and g.get("princeName")]
            cur_keys = [f"{g.get('princeName')}:{g.get('sectorName', 'Outer Marches')}" for g in active_gates]
            prev_keys = set(self.db.get_kv("announced_abyssal_gates", []) or [])
            new_gates = [g for g, k in zip(active_gates, cur_keys) if k not in prev_keys]
            if set(cur_keys) != prev_keys:
                self.db.set_kv("announced_abyssal_gates", cur_keys[:12])
            if new_gates and self.get_guild_setting(gid, "forward_abyssal_gates", True):
                g_ch_id = self.get_guild_setting(gid, "abyssal_gate_channel_id")
                g_ch = guild.get_channel(int(g_ch_id)) if g_ch_id else None
                if g_ch:
                    g_lines = [
                        f"- **{g.get('princeName')}** tore open an Abyssal Gate in **{g.get('sectorName', 'The Outer Marches')}** (Wave `{g.get('wave', 1)}/{g.get('totalWaves', 5)}`)"
                        for g in new_gates[:4]
                    ]
                    try:
                        await g_ch.send("**Public Abyssal Gate Alert**\n" + "\n".join(g_lines), allowed_mentions=discord.AllowedMentions.none())
                    except Exception:
                        pass

    async def _ingest_bundle(self, body: dict) -> dict:
        counts = {"players": 0, "events": 0, "market": 0, "wiki": 0, "ide": 0, "flags": 0}
        if isinstance(body.get("player_snapshot"), dict):
            self.db.upsert_player_snapshot(body["player_snapshot"])
            counts["players"] += 1
        for ps in (body.get("players") or []):
            if isinstance(ps, dict):
                self.db.upsert_player_snapshot(ps)
                counts["players"] += 1

        events = [e for e in (body.get("events") or []) if isinstance(e, dict)]
        for ev in events:
            self.db.record_game_event(ev, commit=False)
            counts["events"] += 1

        market_entries = [m for m in (body.get("market_logs") or []) if isinstance(m, dict)]
        for m in market_entries:
            self.db.record_market_log(m, commit=False)
            counts["market"] += 1

        if events or market_entries:
            self.db.conn.commit()

        if isinstance(body.get("wiki_articles"), list) and body["wiki_articles"]:
            counts["wiki"] = self.db.upsert_wiki_articles(body["wiki_articles"])

        if isinstance(body.get("abyssal_gates"), dict):
            self.db.set_kv("live_abyssal_gates", body["abyssal_gates"])
        if isinstance(body.get("world_summary"), dict):
            self.db.set_kv("live_world_summary", body["world_summary"])

        if isinstance(body.get("ide_telemetry"), dict):
            ide_t = body["ide_telemetry"]
            self.db.record_ide_telemetry(
                ide_t.get("status") or "UNKNOWN",
                scrub_secrets(ide_t.get("receipt") or "", self.get_extra_secrets(), is_developer=True),
                errors=ide_t.get("errors") or [],
                meta=ide_t.get("meta") or {},
            )
            counts["ide"] = 1

        for ev in events:
            if str(ev.get("event_type") or "").lower() == "chat":
                ev_txt = str(ev.get("summary") or ev.get("text") or "").strip()
                if ev_txt:
                    asyncio.create_task(self.fire_matching_triggers(ev_txt, source="ingame"))

        new_flags = evaluate_ingested_events(self.db, events, market_entries)
        counts["flags"] = len(new_flags)
        if events or market_entries or new_flags or isinstance(body.get("abyssal_gates"), dict):
            asyncio.create_task(self._forward_ingested_items(events, market_entries, new_flags, body.get("abyssal_gates")))
        return counts

    async def _start_web_hub(self):
        @web.middleware
        async def cors_mw(request, handler):
            if request.method == "OPTIONS":
                resp = web.Response(status=204)
            else:
                try:
                    resp = await handler(request)
                except web.HTTPException as ex:
                    resp = ex
                except Exception as exc:
                    record_diagnostic_error("web_hub", str(exc))
                    resp = web.json_response({"ok": False, "error": scrub_secrets(str(exc), self.get_extra_secrets())}, status=500)
            resp.headers["Access-Control-Allow-Origin"] = "*"
            resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
            resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Hans-Bridge-Secret"
            resp.headers["Access-Control-Allow-Private-Network"] = "true"
            return resp

        async def handle_health(request):
            return web.json_response({
                "ok": True,
                "service": "runestone_hans_discord_bot",
                "bot_ready": self.is_ready(),
                "daemon_online": self.is_daemon_online(),
                "port": self.web_port,
            })

        async def handle_daemon_ws(request):
            if not self.verify_bridge_auth(request):
                return web.json_response({"ok": False, "error": "Unauthorized"}, status=401)
            ws = web.WebSocketResponse(heartbeat=25.0, max_msg_size=12 * 1024 * 1024)
            await ws.prepare(request)
            if self._daemon_ws is not None and not self._daemon_ws.closed:
                try:
                    await self._daemon_ws.close()
                except Exception:
                    pass
            self._daemon_ws = ws
            self.daemon_last_seen_ts = time.time()
            print("[HansBridge] Local hans_agy_daemon.py WebSocket CONNECTED.")
            await ws.send_json({"type": "hello", "ok": True, "bot": str(self.user or "Hans")})
            try:
                async for msg in ws:
                    self.daemon_last_seen_ts = time.time()
                    if msg.type == aiohttp.WSMsgType.TEXT:
                        try:
                            data = json.loads(msg.data)
                        except Exception:
                            continue
                        mtype = str(data.get("type") or "").lower()
                        if mtype == "ping":
                            await ws.send_json({"type": "pong", "ts": int(time.time())})
                        elif mtype == "command_result":
                            self._resolve_daemon_result(data.get("req_id", ""), data.get("result") or {})
                        elif mtype == "ingest":
                            counts = await self._ingest_bundle(data.get("payload") or data)
                            if data.get("req_id"):
                                await ws.send_json({"type": "ingest_ack", "req_id": data["req_id"], "counts": counts})
            finally:
                if self._daemon_ws is ws:
                    self._daemon_ws = None
                print("[HansBridge] Local hans_agy_daemon.py WebSocket DISCONNECTED.")
            return ws

        async def handle_daemon_poll(request):
            if not self.verify_bridge_auth(request):
                return web.json_response({"ok": False, "error": "Unauthorized"}, status=401)
            self.daemon_last_seen_ts = time.time()
            cmds = list(self._queued_http_cmds)
            self._queued_http_cmds.clear()
            return web.json_response({"ok": True, "commands": cmds})

        async def handle_daemon_result(request):
            if not self.verify_bridge_auth(request):
                return web.json_response({"ok": False, "error": "Unauthorized"}, status=401)
            self.daemon_last_seen_ts = time.time()
            body = await request.json()
            self._resolve_daemon_result(body.get("req_id", ""), body.get("result") or {})
            return web.json_response({"ok": True})

        async def handle_ingest(request):
            if not self.verify_bridge_auth(request):
                return web.json_response({"ok": False, "error": "Unauthorized"}, status=401)
            self.daemon_last_seen_ts = time.time()
            body = await request.json()
            counts = await self._ingest_bundle(body if isinstance(body, dict) else {})
            return web.json_response({"ok": True, "counts": counts})

        async def handle_discord_context(request):
            if not self.verify_bridge_auth(request):
                return web.json_response({"ok": False, "error": "Unauthorized"}, status=401)
            guild = self.get_primary_guild()
            if not guild:
                return web.json_response({"ok": False, "error": "Bot not in any Discord guild"}, status=503)
            ch_name = str(request.query.get("channel") or "").strip()
            keyword = str(request.query.get("keyword") or "").strip()
            include_priv = str(request.query.get("owner") or "0") == "1"
            limit = max(5, min(int(request.query.get("limit") or 30), 80))
            msgs = self.db.query_discord_messages(
                guild_id=str(guild.id),
                channel_name=ch_name,
                keyword=keyword,
                include_private=include_priv,
                limit=limit,
            )
            channels = [
                {"id": str(c.id), "name": f"#{c.name}", "private": is_channel_private(self, c, None)}
                for c in guild.text_channels
                if include_priv or not is_channel_private(self, c, None)
            ]
            return web.json_response({
                "ok": True,
                "server": guild.name,
                "channels": channels,
                "messages": msgs,
            })

        async def handle_discord_action(request):
            if not self.verify_bridge_auth(request):
                return web.json_response({"ok": False, "error": "Unauthorized"}, status=401)
            guild = self.get_primary_guild()
            if not guild:
                return web.json_response({"ok": False, "error": "Bot not in any Discord guild"}, status=503)
            body = await request.json()
            action = str(body.get("action") or "").strip().lower()
            if action == "post":
                ch = find_guild_text_channel(guild, str(body.get("channel") or "general")) or find_guild_text_channel(guild, "general")
                if not ch:
                    return web.json_response({"ok": False, "error": "Channel not found"}, status=404)
                txt = scrub_secrets(str(body.get("content") or "").strip(), self.get_extra_secrets())
                if not txt:
                    return web.json_response({"ok": False, "error": "Empty content"}, status=400)
                sent = await ch.send(txt[:1950], allowed_mentions=discord.AllowedMentions(everyone=bool(body.get("ping_everyone")), roles=True, users=True))
                return web.json_response({"ok": True, "channel": f"#{ch.name}", "message_id": str(sent.id)})
            if action == "dm":
                member = resolve_guild_member(guild, str(body.get("target") or ""))
                if not member:
                    return web.json_response({"ok": False, "error": "Member not found"}, status=404)
                txt = scrub_secrets(str(body.get("content") or "").strip(), self.get_extra_secrets())
                await member.send(txt[:1950])
                return web.json_response({"ok": True, "recipient": member.display_name})
            if action == "read":
                ch = find_guild_text_channel(guild, str(body.get("channel") or "general"))
                if not ch:
                    return web.json_response({"ok": False, "error": "Channel not found"}, status=404)
                lim = max(1, min(int(body.get("limit") or 25), 80))
                lines = []
                async for m in ch.history(limit=lim):
                    lines.append(format_discord_message(m, self.user.id if self.user else None, self.get_extra_secrets()))
                lines.reverse()
                return web.json_response({"ok": True, "channel": f"#{ch.name}", "messages": lines})
            return web.json_response({"ok": False, "error": f"Unknown action: {action}"}, status=400)

        async def handle_game_ask(request):
            if not self.verify_bridge_auth(request):
                return web.json_response({"ok": False, "error": "Unauthorized"}, status=401)
            body = await request.json()
            prompt = str(body.get("prompt") or "").strip()
            if not prompt:
                return web.json_response({"ok": False, "error": "Empty prompt"}, status=400)
            source = str(body.get("source") or "ingame").strip().lower()
            actor = str(body.get("player_name") or "Adventurer").strip()
            live_ctx = str(body.get("live_context") or "")
            answer = await generate_hans_reply(
                self,
                prompt,
                source=source,
                actor_name=actor,
                actor_discord_id="",
                is_developer=False,
                guild=self.get_primary_guild(),
                live_game_context=live_ctx,
            )
            return web.json_response({"ok": True, "answer": answer})

        app = web.Application(middlewares=[cors_mw], client_max_size=12 * 1024 * 1024)
        app.router.add_get("/", handle_health)
        app.router.add_get("/api/health", handle_health)
        app.router.add_get("/ws/daemon", handle_daemon_ws)
        app.router.add_get("/api/daemon/poll", handle_daemon_poll)
        app.router.add_post("/api/daemon/result", handle_daemon_result)
        app.router.add_post("/api/ingest", handle_ingest)
        app.router.add_get("/api/discord/context", handle_discord_context)
        app.router.add_post("/api/discord/action", handle_discord_action)
        app.router.add_post("/api/game/ask", handle_game_ask)
        app.router.add_route("OPTIONS", "/{tail:.*}", lambda r: web.Response(status=204))

        self.web_runner = web.AppRunner(app, access_log=None)
        await self.web_runner.setup()
        for port_cand in dict.fromkeys([self.web_port, 11094, 11894, 8080]):
            try:
                site = web.TCPSite(self.web_runner, "0.0.0.0", int(port_cand))
                await site.start()
                self.web_port = int(port_cand)
                print(f"[HansWebHub] Listening on http://0.0.0.0:{self.web_port} (WebSocket: /ws/daemon)")
                break
            except Exception as exc:
                print(f"[HansWebHub] Port {port_cand} bind error: {exc}")

    async def relay_discord_chat_to_worker(self, author_name: str, text: str, channel_name: str = "discord") -> bool:
        base = resolve_worker_url(self)
        sec = resolve_worker_secret(self)
        if not base or not sec or not self.session:
            return False
        clean_txt = scrub_secrets(str(text or "").strip(), self.get_extra_secrets())[:320]
        if not clean_txt:
            return False
        headers = {"Content-Type": "application/json", "X-Discord-Bridge": sec}
        payload = {"author": str(author_name or "Discord")[:28], "text": clean_txt, "channel": str(channel_name or "discord")[:24]}
        try:
            async with self.session.post(f"{base}/api/discord/relay", headers=headers, json=payload, timeout=8) as resp:
                return resp.status == 200
        except Exception as exc:
            record_diagnostic_error("relay_discord_chat_to_worker", str(exc))
            return False

    async def _poll_worker_hub_once(self):
        base = resolve_worker_url(self)
        if not base or not self.session:
            return
        sec = resolve_worker_secret(self)
        headers = {"X-Discord-Bridge": sec} if sec else {}
        url = f"{base}/api/discord/feed?since={int(self._worker_feed_cursor or 0)}" if sec else f"{base}/api/world/state"
        try:
            async with self.session.get(url, headers=headers, timeout=10) as resp:
                if resp.status == 401 and sec:
                    async with self.session.get(f"{base}/api/world/state", timeout=8) as pub_resp:
                        if pub_resp.status != 200:
                            return
                        data = await pub_resp.json()
                elif resp.status == 200:
                    data = await resp.json()
                else:
                    return
        except Exception:
            return
        if not isinstance(data, dict) or not data.get("ok"):
            return
        prev_cursor = int(self._worker_feed_cursor or 0)
        srv_cursor = data.get("cursor")
        if isinstance(srv_cursor, int) and 0 <= srv_cursor < prev_cursor:
            prev_cursor = 0
        max_seq = max(prev_cursor, int(srv_cursor) if isinstance(srv_cursor, int) else 0)
        players = []
        for lp in (data.get("live_players") or []):
            if not isinstance(lp, dict) or not lp.get("name"):
                continue
            players.append({
                "player_id": re.sub(r"[^a-z0-9_-]+", "_", str(lp.get("name")).lower()) or "adventurer",
                "display_name": lp.get("name"),
                "race": lp.get("race") or "",
                "vocation": lp.get("vocation") or "vanguard",
                "combat_level": int(lp.get("combatLevel") or 3),
                "total_level": int(lp.get("totalLevel") or 21),
                "total_xp": int(lp.get("totalXp") or 0),
                "current_room": lp.get("room") or "calderon",
                "current_floor": int(lp.get("floor") or 0),
                "rebirths": int(lp.get("rebirths") or 0),
                "ts_sec": int((lp.get("updatedAt") or (time.time() * 1000)) // 1000),
            })
        raw_events = data.get("events") if isinstance(data.get("events"), list) else (data.get("recent_events") or [])
        events = []
        for ev in raw_events:
            if not isinstance(ev, dict) or not ev.get("text"):
                continue
            seq = int(ev.get("seq") or 0)
            if seq and seq <= prev_cursor:
                continue
            if seq > max_seq:
                max_seq = seq
            events.append({
                "ts_sec": int((ev.get("ts") or (time.time() * 1000)) // 1000),
                "player_id": re.sub(r"[^a-z0-9_-]+", "_", str(ev.get("player") or "adventurer").lower()),
                "player_name": ev.get("player") or "Adventurer",
                "event_type": ev.get("kind") or "event",
                "channel_or_zone": ev.get("channel") or "public",
                "summary": ev.get("text") or "",
            })
        raw_market = data.get("market_logs") if isinstance(data.get("market_logs"), list) else (data.get("recent_market") or [])
        market = []
        for ml in raw_market:
            if not isinstance(ml, dict):
                continue
            seq = int(ml.get("seq") or 0)
            if seq and seq <= prev_cursor:
                continue
            if seq > max_seq:
                max_seq = seq
            ugp = int(ml.get("unitPrice") or 0)
            qty = max(1, int(ml.get("qty") or 1))
            m_kind = str(ml.get("kind") or "list").lower()
            seller_nm = str(ml.get("seller") or ("" if m_kind == "buy" else (ml.get("actor") or ""))).strip()
            buyer_nm = str(ml.get("buyer") or (ml.get("actor") if m_kind == "buy" else "")).strip()
            if not seller_nm and not buyer_nm:
                seller_nm = str(ml.get("actor") or "Merchant").strip()
            market.append({
                "ts_sec": int((ml.get("ts") or (time.time() * 1000)) // 1000),
                "event_kind": m_kind,
                "item_name": ml.get("item") or "Stone",
                "item_tier": int(ml.get("tier") or 1),
                "qty": qty,
                "unit_price_gp": ugp,
                "total_gp": ugp * qty,
                "seller_name": seller_nm,
                "buyer_name": buyer_nm,
            })
        if max_seq != self._worker_feed_cursor:
            self._worker_feed_cursor = max_seq
            self.db.set_kv("worker_feed_cursor", max_seq)
        if not self.db.get_kv("worker_dev_digest", "") or (int(time.time()) - int(self.db.get_kv("worker_dev_digest_ts", 0) or 0)) >= 300:
            try:
                async with self.session.get(f"{base}/api/hans/digest", timeout=8) as d_resp:
                    if d_resp.status == 200:
                        d_json = await d_resp.json()
                        if isinstance(d_json, dict) and d_json.get("ok") and d_json.get("devDigest"):
                            self.db.set_kv("worker_dev_digest", scrub_secrets(str(d_json["devDigest"])[:26000]))
                            self.db.set_kv("worker_dev_digest_ts", int(time.time()))
            except Exception:
                pass
        bundle = {"players": players, "events": events, "market_logs": market}
        if isinstance(data.get("abyssal_gates"), dict):
            bundle["abyssal_gates"] = data["abyssal_gates"]
        if players or events or market or bundle.get("abyssal_gates"):
            await self._ingest_bundle(bundle)

    async def _worker_sync_loop(self):
        await self.wait_until_ready()
        while not self.is_closed():
            try:
                await self._poll_worker_hub_once()
            except Exception as exc:
                record_diagnostic_error("_worker_sync_loop", str(exc))
            await asyncio.sleep(15.0)

    async def setup_hook(self):
        self.session = aiohttp.ClientSession()
        await self._start_web_hub()
        self._worker_poll_task = asyncio.create_task(self._worker_sync_loop())
        await self.tree.sync()

    async def close(self):
        if self._worker_poll_task and not self._worker_poll_task.done():
            self._worker_poll_task.cancel()
        if self._daemon_ws is not None and not self._daemon_ws.closed:
            try:
                await self._daemon_ws.close()
            except Exception:
                pass
        if self.web_runner:
            try:
                await self.web_runner.cleanup()
            except Exception:
                pass
        if self.session:
            await self.session.close()
        await super().close()


if __name__ == "__main__":
    if not DISCORD_TOKEN:
        raise SystemExit("[FATAL] DISCORD_TOKEN is not set. Export DISCORD_TOKEN in Wispbyte environment variables or discord_bot/.env.")
    _lock = acquire_single_instance_lock()
    client = RuneStoneHansBot()
    register_handlers(client)
    try:
        client.run(DISCORD_TOKEN)
    except discord.errors.PrivilegedIntentsRequired:
        print("[Warn] Server Members Intent not enabled in Discord Dev Portal; restarting without members intent.")
        client.intents.members = False
        client.run(DISCORD_TOKEN)
