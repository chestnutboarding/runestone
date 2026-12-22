"""
RuneStone Hans Discord Bot — Discord Event Handlers & Native RuneStone Slash Commands
Public commands: /status, /wiki, /market, /help
Owner-only commands (hard-gated to DEVELOPER_DISCORD_ID): /settings, /ide, /anticheat, /dm
"""
import asyncio
import re
import time
from datetime import datetime, timezone
import discord
from discord import app_commands
from rs_core import (
    fetch_worker_hiscores,
    fetch_worker_world_state,
    format_discord_message,
    is_channel_private,
    resolve_worker_secret,
    resolve_worker_url,
    scrub_secrets,
)
from rs_anticheat import build_player_forensic_dossier
from rs_ai import generate_hans_reply


def register_handlers(bot):
    @bot.event
    async def on_ready():
        print(f"[RuneStoneHans] Logged in as {bot.user} (ID: {bot.user.id}) | Guilds: {len(bot.guilds)}")
        await bot.get_or_create_bridge_channel()

    @bot.event
    async def on_message(message: discord.Message):
        if bot.user and message.guild and getattr(message.channel, "name", "") == "hans-bridge-bus":
            if (message.content or "").startswith("RSB1:"):
                await bot.handle_bridge_bus_message(message)
                return
        if not bot.user or message.author.bot:
            return

        is_dev = bot.is_developer(message.author)
        extra_sec = bot.get_extra_secrets()

        # Log guild messages into SQLite rolling Discord history for in-game Hans awareness
        if message.guild and isinstance(message.channel, discord.TextChannel):
            try:
                priv = is_channel_private(bot, message.channel, None)
                bot.db.record_discord_message(
                    str(message.id),
                    int(message.created_at.timestamp()),
                    str(message.guild.id),
                    str(message.channel.id),
                    f"#{message.channel.name}",
                    priv,
                    str(message.author.id),
                    f"{message.author.display_name} (@{message.author.name})",
                    format_discord_message(message, bot.user.id, extra_sec),
                )
                relay_ch_id = bot.get_guild_setting(message.guild.id, "game_log_channel_id")
                if not priv and (
                    (relay_ch_id and int(relay_ch_id) == message.channel.id)
                    or message.channel.name.lower() in ("world-chat", "game-chat", "runestone-chat")
                ):
                    clean_rel = (message.clean_content or "").strip()
                    if clean_rel and not clean_rel.startswith("/"):
                        asyncio.create_task(bot.relay_discord_chat_to_worker(message.author.display_name, clean_rel, f"#{message.channel.name}"))
            except Exception:
                pass

        # Direct Messages
        if message.guild is None:
            clean_dm = (message.content or "").strip()
            if not clean_dm:
                return
            async with message.channel.typing():
                reply = await generate_hans_reply(
                    bot,
                    clean_dm,
                    source="discord",
                    actor_name=message.author.display_name,
                    actor_discord_id=str(message.author.id),
                    is_developer=is_dev,
                    guild=bot.get_primary_guild(),
                    channel=message.channel,
                    actor_user=message.author,
                    autonomous_mode=False,
                )
            if reply and "[pass]" not in reply.lower():
                clean_dm_reply = scrub_secrets(reply, extra_secrets=extra_sec, is_developer=is_dev)
                for chunk in [clean_dm_reply[i:i + 1950] for i in range(0, len(clean_dm_reply), 1950)]:
                    await message.reply(chunk, mention_author=False)
            return

        # Determine if directly addressed (mention, reply to Hans, or named "hans")
        is_mentioned = bot.user in message.mentions
        ref_is_hans = False
        if message.reference and message.reference.message_id:
            ref_msg = message.reference.resolved
            if not isinstance(ref_msg, discord.Message):
                try:
                    ref_msg = await message.channel.fetch_message(message.reference.message_id)
                except Exception:
                    ref_msg = None
            if isinstance(ref_msg, discord.Message) and ref_msg.author.id == bot.user.id:
                ref_is_hans = True

        txt_raw = (message.content or "").strip()
        named_hans = bool(re.search(r"\bhans\b", txt_raw.lower()))
        is_direct = is_mentioned or ref_is_hans or named_hans

        if not is_direct:
            # Optional autonomous chime-in for direct RuneStone questions in non-log channels
            if not bot.get_guild_setting(message.guild.id, "chime_in_enabled", False):
                return
            log_ch_ids = set()
            for k in ("game_log_channel_id", "market_log_channel_id", "abyssal_gate_channel_id", "anticheat_channel_id"):
                val = bot.get_guild_setting(message.guild.id, k)
                if val:
                    try:
                        log_ch_ids.add(int(val))
                    except (TypeError, ValueError):
                        pass
            if message.channel.id in log_ch_ids or "?" not in txt_raw or len(txt_raw) < 10:
                return

        clean_prompt = re.sub(rf"<@!?{bot.user.id}>", "", txt_raw).strip() or txt_raw
        if not clean_prompt:
            return

        # Basic per-user cooldown for non-developers
        if not is_dev:
            now_s = time.time()
            last_s = bot._user_cooldowns.get(message.author.id, 0.0)
            if now_s - last_s < 2.0:
                return
            bot._user_cooldowns[message.author.id] = now_s

        if is_direct:
            async with message.channel.typing():
                reply = await generate_hans_reply(
                    bot,
                    clean_prompt,
                    source="discord",
                    actor_name=message.author.display_name,
                    actor_discord_id=str(message.author.id),
                    is_developer=is_dev,
                    guild=message.guild,
                    channel=message.channel,
                    actor_user=message.author,
                    autonomous_mode=False,
                )
        else:
            reply = await generate_hans_reply(
                bot,
                clean_prompt,
                source="discord",
                actor_name=message.author.display_name,
                actor_discord_id=str(message.author.id),
                is_developer=is_dev,
                guild=message.guild,
                channel=message.channel,
                actor_user=message.author,
                autonomous_mode=True,
            )

        if not reply or reply.strip().lower() == "[pass]" or "[pass]" in reply.lower():
            return

        clean_reply = scrub_secrets(reply, extra_secrets=extra_sec, is_developer=is_dev)
        for idx, chunk in enumerate([clean_reply[i:i + 1950] for i in range(0, len(clean_reply), 1950)]):
            if idx == 0:
                sent = await message.reply(chunk, mention_author=False, allowed_mentions=discord.AllowedMentions(users=True, roles=False, everyone=False))
            else:
                sent = await message.channel.send(chunk, allowed_mentions=discord.AllowedMentions.none())
            try:
                bot.db.record_discord_message(
                    str(sent.id),
                    int(sent.created_at.timestamp()),
                    str(message.guild.id),
                    str(message.channel.id),
                    f"#{message.channel.name}",
                    is_channel_private(bot, message.channel, None),
                    str(bot.user.id),
                    "Hans [BOT]",
                    format_discord_message(sent, bot.user.id, extra_sec),
                )
            except Exception:
                pass

    # ---------------- PUBLIC SLASH COMMANDS ----------------

    @bot.tree.command(name="status", description="View live RuneStone world status, active players, and Abyssal Gates")
    async def status_cmd(interaction: discord.Interaction):
        await interaction.response.defer()
        active = bot.db.get_active_players(within_seconds=1800, limit=25)
        gates = bot.db.get_kv("live_abyssal_gates", {}) or {}
        if not active:
            w_state = await fetch_worker_world_state(bot.session, bot)
            for lp in (w_state.get("live_players") or [])[:20]:
                if isinstance(lp, dict) and lp.get("name"):
                    active.append({
                        "display_name": lp.get("name"),
                        "combat_level": lp.get("combatLevel", 3),
                        "vocation": lp.get("vocation", "Adventurer"),
                        "current_room": lp.get("room", "Calderon"),
                        "current_floor": lp.get("floor", 0),
                    })
            if not (gates.get("active")) and isinstance(w_state.get("abyssal_gates"), dict):
                gates = w_state["abyssal_gates"]
        embed = discord.Embed(
            title="RuneStone — Live World Status",
            color=discord.Color.dark_gold(),
            timestamp=datetime.now(timezone.utc),
        )
        if active:
            lines = []
            for p in active[:15]:
                try:
                    cmb_v = int(float(p.get("combat_level") if p.get("combat_level") is not None else 3))
                except (TypeError, ValueError):
                    cmb_v = 3
                try:
                    fl_v = int(float(p.get("current_floor") if p.get("current_floor") is not None else 0))
                except (TypeError, ValueError):
                    fl_v = 0
                lines.append(
                    f"- **{p['display_name']}** — Cmb `{cmb_v}` | {p.get('vocation') or 'Adventurer'} | `{p.get('current_room') or 'Calderon'}` (Fl. `{fl_v}`)"
                )
            embed.add_field(name=f"Active Adventurers ({len(active)})", value="\n".join(lines)[:1024], inline=False)
        else:
            embed.add_field(name="Active Adventurers", value="No live player sessions reported in the last 30 minutes.", inline=False)
        try:
            cloud_hs = await fetch_worker_hiscores(bot.session, bot)
        except Exception:
            cloud_hs = []
        if isinstance(cloud_hs, list) and cloud_hs:
            top_lines = []
            for r in cloud_hs[:5]:
                if not isinstance(r, dict):
                    continue
                try:
                    raw_xp = int(float(r.get("total_xp") or 0))
                except (TypeError, ValueError):
                    raw_xp = 0
                top_lines.append(
                    f"- **{r.get('display_name') or r.get('username_key') or 'Hero'}** — Total `{r.get('total_level', 21)}` | Cmb `{r.get('combat_level', 3)}` | XP `{raw_xp:,}`"
                )
            if top_lines:
                embed.add_field(name="Top Cloud Hiscores", value="\n".join(top_lines)[:1024], inline=False)

        act_gates = gates.get("active") or []
        if act_gates:
            g_lines = [
                f"- **{g.get('princeName', 'Abyssal Prince')}** @ {g.get('sectorName', 'Outer Marches')} (Wave `{g.get('wave', 1)}/{g.get('totalWaves', 5)}`)"
                for g in act_gates[:4]
            ]
            embed.add_field(name="Public Abyssal Gates", value="\n".join(g_lines)[:1024], inline=False)
        else:
            embed.add_field(name="Public Abyssal Gates", value="No active Abyssal Gates reported right now.", inline=False)

        wiki_cnt = bot.db.search_wiki("")["total_articles"]
        has_v2_db = hasattr(bot.db, "_extract_wiki_excerpt")
        embed.set_footer(text=f"Synced Wiki Chapters: {wiki_cnt} • Wiki Engine: {'v2' if has_v2_db else 'v1 (STALE rs_db.py)'}")
        await interaction.followup.send(embed=embed)

    @bot.tree.command(name="wiki", description="Search the synchronized RuneStone Wiki Codex")
    @app_commands.describe(query="Topic, skill, Crucible Rite, Vocation, Pet Stone, or lore term")
    async def wiki_cmd(interaction: discord.Interaction, query: str):
        await interaction.response.defer()
        res = bot.db.search_wiki(query, limit=3)
        matches = res.get("matches") or []
        if not matches:
            await interaction.followup.send(f"No RuneStone Wiki chapters matched `{query}` (synced chapters: `{res['total_articles']}`).")
            return
        top = matches[0]
        embed = discord.Embed(
            title=f"RuneStone Wiki — {top['title']}"[:256],
            description=str(top.get("excerpt") or "")[:3200],
            color=discord.Color.blurple(),
        )
        if len(matches) > 1:
            second = matches[1]
            sec_excerpt = str(second.get("excerpt") or "").strip()[:900]
            if sec_excerpt:
                embed.add_field(name=f"Also Matched: {second['title']}"[:256], value=sec_excerpt, inline=False)
        if len(matches) > 2:
            others = ", ".join(f"**{m['title']}**" for m in matches[2:])
            embed.add_field(name="Other Related Chapters", value=others[:1024], inline=False)
        has_v2_db = hasattr(bot.db, "_extract_wiki_excerpt")
        embed.set_footer(text=f"Wiki Engine: {'v2 (Keyword Windows)' if has_v2_db else 'v1 (STALE rs_db.py!)'} • Synced Chapters: {res['total_articles']}")
        await interaction.followup.send(embed=embed)

    @bot.tree.command(name="market", description="Search RuneStone Market Square listings and price benchmarks")
    @app_commands.describe(item="Optional item name to filter by")
    async def market_cmd(interaction: discord.Interaction, item: str = ""):
        await interaction.response.defer()
        res = bot.db.query_market_logs(item_query=item, days=14, limit=20)
        benches = res.get("benchmarks") or []
        recent = res.get("recent_entries") or []
        embed = discord.Embed(
            title=f"Calderon Market Square{f' — {item}' if item else ''}",
            color=discord.Color.gold(),
            timestamp=datetime.now(timezone.utc),
        )
        if not benches and not recent:
            embed.description = "No Market Square logs recorded for that query yet."
            await interaction.followup.send(embed=embed)
            return
        if benches:
            b_lines = [
                f"- **{b['item_name']}** — Avg `{b['avg_gp']:,} GP` (Min `{b['min_gp']:,}` / Max `{b['max_gp']:,}` | Qty `{b['total_qty']:,}`)"
                for b in benches[:10]
            ]
            embed.add_field(name="14-Day Price Benchmarks", value="\n".join(b_lines)[:1024], inline=False)
        if recent:
            r_lines = []
            for r in recent[:10]:
                ek = str(r.get("event_kind") or "list").upper()
                seller_n = str(r.get("seller_name") or "").strip()
                buyer_n = str(r.get("buyer_name") or "").strip()
                who = f"{buyer_n} <- {seller_n}" if (ek == "BUY" and buyer_n and seller_n) else (buyer_n if ek == "BUY" and buyer_n else (seller_n or buyer_n))
                who_str = f" ({who})" if who else ""
                r_lines.append(f"- <t:{r['ts_sec']}:R> `{ek}` **{r['item_name']}** (T{r['item_tier']}) x`{r['qty']:,}` @ `{r['unit_price_gp']:,} GP`{who_str}")
            embed.add_field(name="Recent Activity", value="\n".join(r_lines)[:1024], inline=False)
        await interaction.followup.send(embed=embed)

    @bot.tree.command(name="help", description="List available RuneStone Hans commands")
    async def help_cmd(interaction: discord.Interaction):
        is_dev = bot.is_developer(interaction.user)
        embed = discord.Embed(
            title="Hans — RuneStone Commands",
            description="Mention `@Hans` or reply to Hans in chat to ask about RuneStone lore, mechanics, live world state, or Market Square.",
            color=discord.Color.blurple(),
        )
        pub_lines = [
            "- `/status` — Active players & Public Abyssal Gates",
            "- `/wiki <query>` — Search the synchronized RuneStone Wiki Codex",
            "- `/market [item]` — Search Calderon Market Square prices & recent logs",
        ]
        embed.add_field(name="Public Commands", value="\n".join(pub_lines), inline=False)
        if is_dev:
            dev_lines = [
                "- `/worker <action> [value]` — Check or configure Cloudflare Worker Guide & live world sync",
                "- `/ide <action> [target]` — Emergency IDE receipt, errors, backups, rollback & job cancel",
                "- `/anticheat [player]` — View open botter/RWT anomaly flags or pull a player dossier",
                "- `/settings` — Configure RuneStone log, market, gate, dev-console & anti-cheat channels",
                "- `/dm <member> <message>` — Send a Discord DM via Hans",
            ]
            embed.add_field(name="Developer / Owner Commands", value="\n".join(dev_lines), inline=False)
        await interaction.response.send_message(embed=embed, ephemeral=is_dev)

    # ---------------- OWNER-ONLY SLASH COMMANDS ----------------

    @bot.tree.command(name="worker", description="OWNER ONLY: Inspect or configure Cloudflare Worker live world & Hans Guide sync")
    @app_commands.describe(action="Worker action", value="Worker URL (https://...) or HANS_ADMIN_SECRET when setting config")
    @app_commands.choices(action=[
        app_commands.Choice(name="Status & Guide Health", value="status"),
        app_commands.Choice(name="Force Poll Worker Feed Now", value="sync"),
        app_commands.Choice(name="Set Worker URL", value="set_url"),
        app_commands.Choice(name="Set Worker Bridge Secret", value="set_secret"),
    ])
    async def worker_cmd(interaction: discord.Interaction, action: str, value: str = ""):
        if not bot.is_developer(interaction.user):
            await interaction.response.send_message("I would tell you, but I'd have to kill you.", ephemeral=True)
            return
        await interaction.response.defer(ephemeral=True)
        if action == "set_url":
            clean_u = re.sub(r"/(?:ws|party/[^?]*|api/.*)$", "", value.strip().rstrip("/"))
            if clean_u.startswith("wss://"):
                clean_u = "https://" + clean_u[6:]
            bot.config["worker_url"] = clean_u
            bot.save_config()
            await bot._poll_worker_hub_once()
            await interaction.followup.send(f"Saved Cloudflare Worker URL: `{clean_u or '(cleared)'}` (cursor `{bot._worker_feed_cursor}`).", ephemeral=True)
            return
        if action == "set_secret":
            bot.config["worker_secret"] = value.strip()
            bot.save_config()
            await bot._poll_worker_hub_once()
            await interaction.followup.send(f"Updated Worker bridge secret (`{'SET' if value.strip() else 'CLEARED'}`) and polled feed (cursor `{bot._worker_feed_cursor}`).", ephemeral=True)
            return
        if action == "sync":
            await bot._poll_worker_hub_once()
        w_url = resolve_worker_url(bot)
        has_sec = bool(resolve_worker_secret(bot))
        w_state = await fetch_worker_world_state(bot.session, bot) if w_url else {}
        msg = (
            f"**Worker Base URL:** `{w_url or 'NOT SET (use /worker set_url or RS_WORKER_URL)'}`\n"
            f"**Bridge Secret Configured:** `{'YES' if has_sec else 'NO'}` | **Feed Cursor:** `{bot._worker_feed_cursor}`\n"
            f"**Cloud Guide Ready:** `{w_state.get('guideReady', False)}` | **Model:** `{w_state.get('model', 'n/a')}` | **Dev Digest Synced:** `{w_state.get('hasDevDigest', False)}`\n"
            f"**Live Online Players on Worker:** `{w_state.get('onlinePlayers', 0)}`"
        )
        await interaction.followup.send(msg, ephemeral=True)

    @bot.tree.command(name="ide", description="OWNER ONLY: Inspect or recover the local Hans IDE via hans_agy_daemon.py")
    @app_commands.describe(
        action="Action to run against the local daemon",
        target="Filename for backups/rollback (e.g. runestone_ide.html) or question for ask",
    )
    @app_commands.choices(action=[
        app_commands.Choice(name="Status & Latest Receipt", value="status"),
        app_commands.Choice(name="List File Backups", value="backups"),
        app_commands.Choice(name="Rollback File (1 Step Back)", value="rollback"),
        app_commands.Choice(name="Read-Only Codebase Ask", value="ask"),
        app_commands.Choice(name="Cancel Running Jobs", value="cancel"),
    ])
    async def ide_cmd(interaction: discord.Interaction, action: str, target: str = ""):
        if not bot.is_developer(interaction.user):
            await interaction.response.send_message("I would tell you, but I'd have to kill you.", ephemeral=True)
            return
        await interaction.response.defer(ephemeral=True)
        if action == "status":
            latest = bot.db.get_latest_ide_telemetry()
            live = await bot.send_daemon_command("ide_status", {}, timeout=10.0) if bot.is_daemon_online() else {"ok": False, "error": "Daemon offline"}
            receipt_txt = (live.get("receipt") if live.get("ok") else None) or (latest.get("receipt_text") if latest else "No receipt recorded yet.")
            errs = (live.get("errors") if live.get("ok") else None) or (latest.get("errors") if latest else [])
            err_str = "\n".join(f"- {str(e)[:200]}" for e in (errs or [])[-6:]) or "None"
            msg = (
                f"**Daemon Bridge:** `{'ONLINE' if bot.is_daemon_online() else 'OFFLINE'}`\n"
                f"**Latest Receipt:**\n```\n{scrub_secrets(receipt_txt, bot.get_extra_secrets(), is_developer=True)[:1200]}\n```\n"
                f"**Recent IDE/Game Errors:**\n{scrub_secrets(err_str, bot.get_extra_secrets(), is_developer=True)[:500]}"
            )
            await interaction.followup.send(msg[:1950], ephemeral=True)
            return

        if not bot.is_daemon_online():
            await interaction.followup.send("Local `hans_agy_daemon.py` is currently offline.", ephemeral=True)
            return

        if action == "backups":
            res = await bot.send_daemon_command("list_backups", {"filename": target.strip()}, timeout=12.0)
            bks = res.get("backups") or []
            if not bks:
                await interaction.followup.send(f"No backups found{f' for `{target}`' if target else ''}.", ephemeral=True)
                return
            lines = [f"- `{b['backup_id']}` -> `{b['filename']}` ({b.get('size', 0):,}B, {b.get('time_utc', '')})" for b in bks[:20]]
            await interaction.followup.send("**Available Disk Backups:**\n" + "\n".join(lines)[:1900], ephemeral=True)
            return

        if action == "rollback":
            if not target.strip():
                await interaction.followup.send("Specify `target` filename (e.g. `runestone_ide.html`, `ui_renderer.js`, `engine_core.js`).", ephemeral=True)
                return
            res = await bot.send_daemon_command("rollback_file", {"filename": target.strip(), "steps_back": 1}, timeout=20.0)
            if res.get("ok"):
                await interaction.followup.send(f"Rolled back `{res.get('filename')}` from `{res.get('restored_from')}` ({res.get('size', 0):,}B). Refresh the IDE tab.", ephemeral=True)
            else:
                await interaction.followup.send(f"Rollback failed: `{res.get('error', 'Unknown error')}`", ephemeral=True)
            return

        if action == "ask":
            if not target.strip():
                await interaction.followup.send("Provide a question in `target`.", ephemeral=True)
                return
            res = await bot.send_daemon_command("ask", {"prompt": target.strip()}, timeout=65.0)
            ans = res.get("answer") or res.get("error") or "No response."
            await interaction.followup.send(scrub_secrets(ans, bot.get_extra_secrets(), is_developer=True)[:1950], ephemeral=True)
            return

        if action == "cancel":
            res = await bot.send_daemon_command("cancel", {}, timeout=12.0)
            await interaction.followup.send(f"Cancel result: `{res}`", ephemeral=True)

    @bot.tree.command(name="anticheat", description="OWNER ONLY: View botter/RWT anomaly flags or inspect a player's forensic dossier")
    @app_commands.describe(player="Optional player name/ID for a full dossier")
    async def anticheat_cmd(interaction: discord.Interaction, player: str = ""):
        if not bot.is_developer(interaction.user):
            await interaction.response.send_message("I would tell you, but I'd have to kill you.", ephemeral=True)
            return
        await interaction.response.defer(ephemeral=True)
        if player.strip():
            dos = build_player_forensic_dossier(bot.db, player.strip(), hours=72)
            prof = dos.get("player_profile") or {}
            cad = dos.get("action_cadence_metrics") or {}
            flags = dos.get("anticheat_flags") or []
            embed = discord.Embed(
                title=f"Anti-Cheat Dossier — {prof.get('display_name') or player}",
                color=discord.Color.red() if flags else discord.Color.green(),
                timestamp=datetime.now(timezone.utc),
            )
            embed.add_field(
                name="72h Telemetry Summary",
                value=f"Events: `{dos.get('event_counts_by_type')}`\nCadence: samples=`{cad.get('samples')}`, mean=`{cad.get('mean_sec')}s`, CV=`{cad.get('cv')}`",
                inline=False,
            )
            f_lines = [f"- **#{f['id']} [{f['severity'].upper()}] {f['category']}** ({f['status']}): {f['summary']}" for f in flags[:10]]
            embed.add_field(name=f"Flags ({len(flags)})", value="\n".join(f_lines)[:1024] if f_lines else "None", inline=False)
            await interaction.followup.send(embed=embed, ephemeral=True)
            return

        flags = bot.db.query_anticheat_flags(status="open", limit=20)
        embed = discord.Embed(
            title=f"Open Anti-Cheat & RWT Flags ({len(flags)})",
            color=discord.Color.red() if flags else discord.Color.green(),
            timestamp=datetime.now(timezone.utc),
        )
        if not flags:
            embed.description = "No open anomaly flags."
        else:
            lines = [f"- **#{f['id']} [{f['severity'].upper()}] {f['player_name']}** (`{f['category']}`): {f['summary']}" for f in flags[:15]]
            embed.description = "\n".join(lines)[:3900]
        await interaction.followup.send(embed=embed, ephemeral=True)

    @bot.tree.command(name="dm", description="OWNER ONLY: Have Hans send a Direct Message to a Discord member")
    @app_commands.describe(member="Target server member", message="Message to send")
    async def dm_cmd(interaction: discord.Interaction, member: discord.Member, message: str):
        if not bot.is_developer(interaction.user):
            await interaction.response.send_message("I would tell you, but I'd have to kill you.", ephemeral=True)
            return
        await interaction.response.defer(ephemeral=True)
        clean = scrub_secrets(message.strip(), bot.get_extra_secrets())
        try:
            await member.send(clean[:1950])
            await interaction.followup.send(f"Sent DM to {member.mention}.", ephemeral=True)
        except Exception as exc:
            await interaction.followup.send(f"Failed to DM {member.mention}: `{exc}`", ephemeral=True)

    # ---------------- OWNER-ONLY INTERACTIVE /SETTINGS PANEL ----------------

    class _ChannelPicker(discord.ui.ChannelSelect):
        def __init__(self, parent_view, key: str, placeholder: str, row: int):
            cur = bot.get_guild_setting(parent_view.guild_id, key)
            defaults = [discord.Object(id=int(cur))] if (cur is not None and str(cur).strip().isdigit()) else []
            super().__init__(
                placeholder=placeholder,
                channel_types=[discord.ChannelType.text, discord.ChannelType.news],
                min_values=0,
                max_values=1,
                default_values=defaults,
                row=row,
            )
            self.parent_view = parent_view
            self.key = key
            self.label_text = placeholder

        async def callback(self, interaction: discord.Interaction):
            sel = self.values[0] if self.values else None
            new_id = sel.id if sel else None
            bot.set_guild_setting(self.parent_view.guild_id, self.key, new_id)
            self.parent_view.rebuild()
            await interaction.response.edit_message(
                embed=self.parent_view.build_embed(f"Updated **{self.label_text}** -> {f'<#{new_id}>' if new_id else '*Unset*'}"),
                view=self.parent_view,
            )

    class _SettingsView(discord.ui.View):
        def __init__(self, guild: discord.Guild, tab: str = "feeds"):
            super().__init__(timeout=600)
            self.guild = guild
            self.guild_id = guild.id
            self.tab = tab
            self.rebuild()

        async def interaction_check(self, interaction: discord.Interaction) -> bool:
            if not bot.is_developer(interaction.user):
                await interaction.response.send_message("I would tell you, but I'd have to kill you.", ephemeral=True)
                return False
            return True

        def build_embed(self, note: str = None) -> discord.Embed:
            gid = self.guild_id
            ch = lambda k: (f"<#{bot.get_guild_setting(gid, k)}>" if bot.get_guild_setting(gid, k) else "*Not set*")
            tog = lambda k, d=False: ("ON" if bot.get_guild_setting(gid, k, d) else "OFF")
            embed = discord.Embed(
                title=f"RuneStone Hans Settings — {self.guild.name}",
                description=note or "Configure RuneStone log routing, private dev/anti-cheat channels, and bridge options.",
                color=discord.Color.blurple(),
            )
            embed.add_field(
                name="Public Feeds",
                value=(
                    f"- **Game Logs Forward Channel:** {ch('game_log_channel_id')} (`{tog('forward_game_logs', False)}`)\n"
                    f"- **Market Square Logs Channel:** {ch('market_log_channel_id')} (`{tog('forward_market_logs', False)}`)\n"
                    f"- **Public Abyssal Gates Channel:** {ch('abyssal_gate_channel_id')} (`{tog('forward_abyssal_gates', True)}`)"
                ),
                inline=False,
            )
            embed.add_field(
                name="Private Owner Channels & Toggles",
                value=(
                    f"- **Dev / IDE Console Channel:** {ch('dev_console_channel_id')}\n"
                    f"- **Anti-Cheat Alerts Channel:** {ch('anticheat_channel_id')}\n"
                    f"- **Autonomous Chime-In:** `{tog('chime_in_enabled', False)}`"
                ),
                inline=False,
            )
            return embed

        def rebuild(self):
            self.clear_items()
            gid = self.guild_id
            if self.tab == "feeds":
                self.add_item(_ChannelPicker(self, "game_log_channel_id", "Game Logs Forward Channel", row=0))
                self.add_item(_ChannelPicker(self, "market_log_channel_id", "Market Square Logs Channel", row=1))
                self.add_item(_ChannelPicker(self, "abyssal_gate_channel_id", "Public Abyssal Gates Channel", row=2))
            else:
                self.add_item(_ChannelPicker(self, "dev_console_channel_id", "Private Dev / IDE Console Channel", row=0))
                self.add_item(_ChannelPicker(self, "anticheat_channel_id", "Private Anti-Cheat Alerts Channel", row=1))
                for idx, (k, lbl, default_v) in enumerate((
                    ("forward_game_logs", "Game Logs", False),
                    ("forward_market_logs", "Market Logs", False),
                    ("forward_abyssal_gates", "Abyssal Gates", True),
                    ("chime_in_enabled", "Chime-In", False),
                )):
                    val = bool(bot.get_guild_setting(gid, k, default_v))
                    b = discord.ui.Button(
                        label=f"{lbl}: {'ON' if val else 'OFF'}",
                        style=discord.ButtonStyle.success if val else discord.ButtonStyle.secondary,
                        row=2,
                    )
                    def _mk(setting_key, label_s, cur_v):
                        async def _cb(interaction: discord.Interaction):
                            bot.set_guild_setting(gid, setting_key, not cur_v)
                            self.rebuild()
                            await interaction.response.edit_message(embed=self.build_embed(f"Toggled **{label_s}** -> `{'ON' if not cur_v else 'OFF'}`"), view=self)
                        return _cb
                    b.callback = _mk(k, lbl, val)
                    self.add_item(b)

            for t_id, t_lbl in (("feeds", "Public Feeds"), ("admin", "Private & Toggles")):
                nb = discord.ui.Button(label=t_lbl, style=discord.ButtonStyle.primary if self.tab == t_id else discord.ButtonStyle.secondary, row=4)
                def _mk_nav(target_t):
                    async def _ncb(interaction: discord.Interaction):
                        self.tab = target_t
                        self.rebuild()
                        await interaction.response.edit_message(embed=self.build_embed(), view=self)
                    return _ncb
                nb.callback = _mk_nav(t_id)
                self.add_item(nb)

    @bot.tree.command(name="settings", description="OWNER ONLY: Configure RuneStone Discord channels and log forwarding")
    @app_commands.guild_only()
    async def settings_cmd(interaction: discord.Interaction):
        if not bot.is_developer(interaction.user):
            await interaction.response.send_message("I would tell you, but I'd have to kill you.", ephemeral=True)
            return
        view = _SettingsView(interaction.guild, tab="feeds")
        await interaction.response.send_message(embed=view.build_embed(), view=view, ephemeral=True)
