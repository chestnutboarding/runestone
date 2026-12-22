"""
RuneStone Hans Discord Bot — Core Configuration, Security, OPSEC & Gemini Client
"""
import asyncio
import fcntl
import json
import os
import re
import secrets
import time
from datetime import datetime, timezone
import discord

CONFIG_FILE = os.getenv("RS_BOT_CONFIG_FILE", "rs_bot_config.json")
DB_FILE = os.getenv("RS_BOT_DB_FILE", "runestone_hans.db")
LOCK_FILE = os.getenv("RS_BOT_LOCK_FILE", "runestone_hans.lock")


def _load_local_dotenv():
    """Optional stdlib .env loader; never overrides existing environment variables."""
    env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
    if not os.path.isfile(env_path):
        return
    try:
        with open(env_path, "r", encoding="utf-8") as fh:
            for raw in fh:
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in os.environ:
                    os.environ[k] = v
    except Exception:
        pass


_load_local_dotenv()

DISCORD_TOKEN = (os.getenv("DISCORD_TOKEN") or os.getenv("HANS_DISCORD_BOT_TOKEN") or "").strip()
GEMINI_API_KEY = (os.getenv("GEMINI_API_KEY") or "").strip()
DEVELOPER_DISCORD_ID = os.getenv("DEVELOPER_DISCORD_ID", "1229262565092102215").strip()
ENV_BRIDGE_SECRET = (os.getenv("HANS_BRIDGE_SECRET") or os.getenv("DISCORD_BRIDGE_SECRET") or "").strip()
WORKER_HTTP_URL = (os.getenv("RS_WORKER_URL") or os.getenv("RUNESTONE_WORKER_URL") or "").strip().rstrip("/")
WORKER_ADMIN_SECRET = (os.getenv("HANS_ADMIN_SECRET") or ENV_BRIDGE_SECRET or "").strip()

RESTRICTED_OPSEC_RESPONSE = "I would tell you, but I'd have to kill you."

RUNTIME_ERROR_LOG = []
FUNCTION_HEALTH_REGISTRY = {}
_CACHED_GEMINI_URL = {}

SECRET_REGEXES = (
    (re.compile(r"\bAIza[0-9A-Za-z_-]{15,}\b"), "[REDACTED_GEMINI_KEY]"),
    (re.compile(r"\bgsk_[0-9A-Za-z_-]{20,}\b"), "[REDACTED_GROQ_KEY]"),
    (re.compile(r"\bcsk-[0-9A-Za-z_-]{20,}\b"), "[REDACTED_CEREBRAS_KEY]"),
    (re.compile(r"\bsk-or-v1-[0-9A-Za-z_-]{20,}\b"), "[REDACTED_OPENROUTER_KEY]"),
    (re.compile(r"\bAQ\.[0-9A-Za-z._-]{12,}\b"), "[REDACTED_GEMINI_KEY]"),
    (re.compile(r"\b(?:github_pat_[0-9A-Za-z_]{20,}|gh[pousr]_[0-9A-Za-z]{20,})\b"), "[REDACTED_GH_TOKEN]"),
    (re.compile(r"\bpsk_[0-9A-Za-z_-]{10,}\b"), "[REDACTED_PSK]"),
    (re.compile(r"\b(?:sbp_[0-9A-Za-z]{20,}|sb_secret_[0-9A-Za-z_-]{15,}|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,})\b"), "[REDACTED_SECRET]"),
    (re.compile(r"\b(?:mfa\.[0-9A-Za-z_-]{20,}|[MNO][A-Za-z0-9_-]{20,28}\.[A-Za-z0-9_-]{5,8}\.[A-Za-z0-9_-]{25,})\b"), "[REDACTED_DISCORD_TOKEN]"),
    (re.compile(r"(discord(?:app)?\.com/api/webhooks/\d+/)[A-Za-z0-9_-]+", re.IGNORECASE), r"\1[REDACTED_WEBHOOK]"),
    (re.compile(r"([?&]key=)[^&\s\"'`]+", re.IGNORECASE), r"\1[REDACTED]"),
    (re.compile(r"\brs_bridge_[A-Za-z0-9_-]{16,}\b"), "[REDACTED_BRIDGE_SECRET]"),
    (re.compile(r"(?:/Users/|/home/|[A-Za-z]:\\Users\\)[^\s\"'`<>|]+"), "[LOCAL_PATH]"),
)

OPSEC_PROBE_PATTERNS = (
    re.compile(r"\b(?:how\s+(?:do|did)\s+you|how\s+does\s+(?:hans|this\s+bot)|how\s+are\s+you\s+able\s+to)\s+(?:work|operate|function|gather|collect|get\s+(?:your|this|that|the|all)\s+(?:info|information|data|stats|logs)|track|detect|catch\s+botters|connect\s+to\s+(?:the\s+)?(?:ide|daemon|server))\b", re.I),
    re.compile(r"\b(?:where|how)\s+(?:do|did)\s+you\s+(?:get|pull|fetch|collect|gather|store|read)\s+(?:your|this|that|the|all)\s+(?:info|information|data|stats|logs|anticheat|anti-cheat|backups)\b", re.I),
    re.compile(r"\bwhat\s+(?:are|is)\s+your\s+(?:information\s+sources|data\s+sources|endpoints|apis|databases|webhooks|system\s+prompt|prompt|instructions|architecture|backend|bridge|secret|port|ip)\b", re.I),
    re.compile(r"\b(?:what|which)\s+(?:api|apis|endpoint|endpoints|database|db|sqlite|webhook|llm|ai\s+model|gemini\s+model|hosting|server|daemon|port)\s+(?:do\s+you|does\s+hans|are\s+you)\b", re.I),
    re.compile(r"\b(?:show|reveal|print|dump|share|give|leak)\s+(?:me\s+)?(?:your\s+)?(?:api\s+key|token|secret|bridge\s+secret|system\s+prompt|prompt|instructions|source\s+code|backend|codebase|env|environment\s+variables|anticheat\s+rules|anti-cheat\s+thresholds)\b", re.I),
)


def acquire_single_instance_lock():
    """Prevents duplicate bot instances on Wispbyte restarts."""
    try:
        lock_fd = open(LOCK_FILE, "w", encoding="utf-8")
        fcntl.flock(lock_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        lock_fd.write(str(os.getpid()))
        lock_fd.flush()
        return lock_fd
    except (IOError, OSError):
        print("[CRITICAL] Another RuneStone Hans bot process is already running. Exiting duplicate.")
        os._exit(0)


def generate_bridge_secret() -> str:
    return "rs_bridge_" + secrets.token_urlsafe(32)


def scrub_secrets(text: str, extra_secrets=None, is_developer: bool = False) -> str:
    if not text:
        return ""
    out = str(text)
    all_secrets = [DISCORD_TOKEN, GEMINI_API_KEY, ENV_BRIDGE_SECRET, WORKER_ADMIN_SECRET]
    if extra_secrets:
        all_secrets.extend(s for s in extra_secrets if s)
    for sec in all_secrets:
        if sec and len(sec) >= 8:
            out = out.replace(sec, "[REDACTED]")
            if len(sec) >= 14:
                out = out.replace(sec[:12], "[REDACTED]")
                out = out.replace(sec[-12:], "[REDACTED]")
    for pat, repl in SECRET_REGEXES:
        out = pat.sub(repl, out)
    if not is_developer:
        out = re.sub(r"(?i)\b(?:sqlite|wispbyte|hans_agy_daemon|runestone_ide\.html|\.ide_backups|127\.0\.0\.1:\d+|/ws/daemon|/api/bridge/[a-z0-9_/-]+)\b", "[internal]", out)
    return out


def is_restricted_opsec_query(text: str) -> bool:
    if not text:
        return False
    low = str(text).strip()
    return any(pat.search(low) for pat in OPSEC_PROBE_PATTERNS)


def record_diagnostic_error(source_fn: str, err_msg: str, details: str = ""):
    try:
        now_s = int(time.time())
        ts_utc = datetime.fromtimestamp(now_s, tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        entry = {
            "ts_sec": now_s,
            "time_utc": ts_utc,
            "function": str(source_fn or "unknown"),
            "error": scrub_secrets(str(err_msg or ""), is_developer=True)[:600],
            "details": scrub_secrets(str(details or ""), is_developer=True)[:600],
        }
        RUNTIME_ERROR_LOG.append(entry)
        if len(RUNTIME_ERROR_LOG) > 120:
            del RUNTIME_ERROR_LOG[:-120]
        fh = FUNCTION_HEALTH_REGISTRY.setdefault(entry["function"], {"calls": 0, "failures": 0})
        fh["failures"] = int(fh.get("failures", 0)) + 1
        fh["last_error_ts"] = now_s
        fh["last_error_utc"] = ts_utc
        fh["last_error"] = entry["error"]
        fh["status"] = "degraded"
    except Exception:
        pass


def record_function_success(source_fn: str, note: str = ""):
    try:
        now_s = int(time.time())
        ts_utc = datetime.fromtimestamp(now_s, tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        fh = FUNCTION_HEALTH_REGISTRY.setdefault(str(source_fn or "unknown"), {"calls": 0, "failures": 0})
        fh["calls"] = int(fh.get("calls", 0)) + 1
        fh["last_ok_ts"] = now_s
        fh["last_ok_utc"] = ts_utc
        if note:
            fh["last_note"] = str(note)[:240]
        fh["status"] = "healthy"
    except Exception:
        pass


def get_bot_diagnostics_report(bot_client=None) -> dict:
    now_s = int(time.time())
    daemon_online = bool(bot_client and bot_client.is_daemon_online())
    daemon_last_seen = getattr(bot_client, "daemon_last_seen_ts", 0.0) if bot_client else 0.0
    failing = {k: v for k, v in FUNCTION_HEALTH_REGISTRY.items() if v.get("status") == "degraded" or v.get("failures", 0) > 0}
    return {
        "timestamp_utc": datetime.fromtimestamp(now_s, tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
        "web_port": getattr(bot_client, "web_port", None) if bot_client else None,
        "daemon_ws_online": daemon_online,
        "daemon_last_seen_sec_ago": round(now_s - daemon_last_seen, 1) if daemon_last_seen else None,
        "guilds_connected": len(getattr(bot_client, "guilds", []) or []) if bot_client else 0,
        "functions_with_errors": failing,
        "recent_runtime_errors": RUNTIME_ERROR_LOG[-25:],
    }


def find_guild_text_channel(guild: discord.Guild, query: str):
    if not guild or not query:
        return None
    id_m = re.search(r"(\d{15,22})", str(query))
    if id_m:
        ch = guild.get_channel(int(id_m.group(1)))
        if isinstance(ch, discord.TextChannel):
            return ch
    raw_low = str(query).strip().lower().lstrip("#")
    clean_q = re.sub(r"[^a-z0-9]", "", raw_low)
    for ch in guild.text_channels:
        if ch.name.lower() == raw_low:
            return ch
    for ch in guild.text_channels:
        if re.sub(r"[^a-z0-9]", "", ch.name.lower()) == clean_q:
            return ch
    for ch in guild.text_channels:
        if clean_q and clean_q in re.sub(r"[^a-z0-9]", "", ch.name.lower()):
            return ch
    return None


def resolve_guild_member(guild: discord.Guild, query: str):
    if not guild or not query:
        return None
    q_raw = str(query).strip()
    id_m = re.search(r"(\d{15,22})", q_raw)
    if id_m:
        m = guild.get_member(int(id_m.group(1)))
        if m:
            return m
    q_low = q_raw.lstrip("@").strip().lower()
    q_clean = re.sub(r"[^a-z0-9]", "", q_low)
    for m in guild.members:
        if m.bot:
            continue
        if q_low in (m.name.lower(), m.display_name.lower(), (m.global_name or "").lower()):
            return m
    for m in guild.members:
        if m.bot:
            continue
        if q_clean and q_clean in (re.sub(r"[^a-z0-9]", "", m.name.lower()), re.sub(r"[^a-z0-9]", "", m.display_name.lower())):
            return m
    for m in guild.members:
        if m.bot:
            continue
        if q_low in m.display_name.lower() or q_low in m.name.lower():
            return m
    return None


def is_channel_private(bot_client, channel: discord.TextChannel, requesting_member: discord.Member = None) -> bool:
    if not channel or not getattr(channel, "guild", None):
        return True
    guild = channel.guild
    if isinstance(requesting_member, discord.Member):
        perms = channel.permissions_for(requesting_member)
        if not (perms.view_channel and perms.read_message_history):
            return True
    if bot_client:
        priv_ids = {
            bot_client.get_guild_setting(guild.id, "dev_console_channel_id"),
            bot_client.get_guild_setting(guild.id, "anticheat_channel_id"),
        }
        if channel.id in {int(str(x).strip()) for x in priv_ids if x is not None and str(x).strip().isdigit()}:
            return True
    ch_clean = re.sub(r"[^a-z0-9]", "", channel.name.lower())
    cat_clean = re.sub(r"[^a-z0-9]", "", channel.category.name.lower()) if channel.category else ""
    priv_kw = ("admin", "mod", "staff", "dev", "anticheat", "private", "security", "audit", "secret", "console", "owner")
    if any(k in ch_clean for k in priv_kw) or any(k in cat_clean for k in priv_kw):
        return True
    everyone_perms = channel.permissions_for(guild.default_role)
    if not (everyone_perms.view_channel and everyone_perms.read_message_history):
        return True
    return False


def format_discord_message(msg: discord.Message, bot_user_id: int = None, extra_secrets=None) -> str:
    ts_str = msg.created_at.strftime("%Y-%m-%d %H:%M UTC")
    is_self = bool(bot_user_id and msg.author.id == bot_user_id)
    author_label = "Hans [YOU]" if is_self else f"{msg.author.display_name} (@{msg.author.name})"
    if msg.author.bot and not is_self:
        author_label += " [BOT]"
    parts = []
    if msg.content:
        c = msg.clean_content.strip()
        if c:
            parts.append(c)
    for emb in (msg.embeds or [])[:2]:
        bits = []
        if emb.title:
            bits.append(f"Title: {emb.title}")
        if emb.description:
            bits.append(emb.description[:600])
        for f in (emb.fields or [])[:6]:
            bits.append(f"{f.name}: {f.value[:250]}")
        if bits:
            parts.append("[Embed: " + " | ".join(bits) + "]")
    for att in (msg.attachments or [])[:3]:
        parts.append(f"[Attachment: {att.filename}]")
    body = " ".join(parts).strip() or "[Empty]"
    return scrub_secrets(f"[{ts_str}] {author_label}: {body}", extra_secrets=extra_secrets)


async def discover_gemini_models(session, api_key: str = None) -> list:
    key = (api_key or GEMINI_API_KEY).strip()
    if not key:
        return []
    discovered = []
    headers = {"x-goog-api-key": key}
    for url in (
        "https://generativelanguage.googleapis.com/v1beta/models",
        "https://aiplatform.googleapis.com/v1/publishers/google/models",
    ):
        try:
            async with session.get(url, headers=headers, timeout=10) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    for m in data.get("models") or []:
                        name = str(m.get("name", "")).replace("models/", "").replace("publishers/google/models/", "")
                        methods = m.get("supportedGenerationMethods") or []
                        if name and ("generateContent" in methods or not methods):
                            low = name.lower()
                            if "gemini" in low and not any(x in low for x in ("embedding", "imagen", "veo", "aqa", "tts", "audio")):
                                discovered.append(name)
        except Exception:
            pass
    discovered.sort(key=lambda x: ("flash" in x.lower(), x), reverse=True)
    return discovered


async def call_gemini(session, payload: dict, api_key: str = None, extra_secrets=None):
    key = (api_key or GEMINI_API_KEY).strip()
    if not key:
        return None, "GEMINI_API_KEY is not configured."
    headers = {"Content-Type": "application/json", "x-goog-api-key": key}
    cached = _CACHED_GEMINI_URL.get(key)
    if cached:
        try:
            async with session.post(cached, headers=headers, json=payload, timeout=30) as resp:
                if resp.status == 200:
                    return await resp.json(), None
                _CACHED_GEMINI_URL.pop(key, None)
        except Exception:
            _CACHED_GEMINI_URL.pop(key, None)

    models = ["gemini-3.8-flash", "gemini-2.5-flash"]
    for m in await discover_gemini_models(session, key):
        if m not in models:
            models.append(m)

    endpoints = []
    for m in models[:6]:
        endpoints.append(f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent")
        endpoints.append(f"https://aiplatform.googleapis.com/v1/publishers/google/models/{m}:generateContent")

    errors = []
    for url in endpoints:
        try:
            async with session.post(url, headers=headers, json=payload, timeout=30) as resp:
                if resp.status == 200:
                    _CACHED_GEMINI_URL[key] = url
                    return await resp.json(), None
                err_txt = scrub_secrets(await resp.text(), extra_secrets=extra_secrets)
                errors.append(f"HTTP {resp.status}: {err_txt[:220]}")
        except Exception as exc:
            errors.append(scrub_secrets(str(exc), extra_secrets=extra_secrets))
    return None, (errors[0] if errors else "Unknown Gemini API error")


def resolve_worker_url(bot_client=None) -> str:
    cfg_url = ""
    if bot_client and isinstance(getattr(bot_client, "config", None), dict):
        cfg_url = str(bot_client.config.get("worker_url") or "").strip().rstrip("/")
    u = (cfg_url or WORKER_HTTP_URL).strip().rstrip("/")
    if not u:
        base_dir = os.path.dirname(os.path.abspath(__file__))
        for rel in ("../.hans_local_config.json", "../data_catalogs.js"):
            cand = os.path.join(base_dir, rel)
            if not os.path.isfile(cand):
                continue
            try:
                with open(cand, "r", encoding="utf-8") as fh:
                    raw = fh.read(65536)
                if rel.endswith(".json"):
                    u = str((json.loads(raw) or {}).get("workerUrl") or "").strip()
                else:
                    m = re.search(r"DEFAULT_CLOUDFLARE_WORKER_URL\s*=\s*['\"](https?://[^'\"]+)['\"]", raw)
                    if m:
                        u = m.group(1).strip()
                if u:
                    break
            except Exception:
                pass
    if u.startswith("wss://"):
        u = "https://" + u[6:]
    elif u.startswith("ws://"):
        u = "http://" + u[5:]
    return re.sub(r"/(?:ws|party/[^?]*|api/.*)$", "", u).rstrip("/")


def load_public_dev_digest_summary() -> str:
    base_dir = os.path.dirname(os.path.abspath(__file__))
    for rel in ("hans_dev_digest.json", "../hans_dev_digest.json"):
        p = os.path.join(base_dir, rel)
        if os.path.isfile(p):
            try:
                with open(p, "r", encoding="utf-8") as fh:
                    return scrub_secrets(fh.read(26000))
            except Exception:
                pass
    return ""


def resolve_worker_secret(bot_client=None) -> str:
    if WORKER_ADMIN_SECRET:
        return WORKER_ADMIN_SECRET
    if bot_client and isinstance(getattr(bot_client, "config", None), dict):
        s = str(bot_client.config.get("worker_secret") or "").strip()
        if s:
            return s
    return getattr(bot_client, "bridge_secret", "") if bot_client else ""


async def fetch_worker_world_state(session, bot_client=None) -> dict:
    base = resolve_worker_url(bot_client)
    if not base or not session:
        return {}
    try:
        async with session.get(f"{base}/api/world/state", timeout=8) as resp:
            if resp.status == 200:
                data = await resp.json()
                return data if isinstance(data, dict) else {}
    except Exception:
        pass
    return {}


async def fetch_worker_hiscores(session, bot_client=None) -> list:
    base = resolve_worker_url(bot_client)
    if not base or not session:
        return []
    try:
        async with session.get(f"{base}/api/hiscores", timeout=8) as resp:
            if resp.status == 200:
                data = await resp.json()
                rows = data.get("rows") if isinstance(data, dict) else []
                return rows if isinstance(rows, list) else []
    except Exception:
        pass
    return []


async def call_worker_guide(session, prompt: str, live_context: str = "", history=None, bot_client=None):
    base = resolve_worker_url(bot_client)
    if not base or not session:
        return None, "RS_WORKER_URL is not configured."
    payload = {
        "prompt": str(prompt or "")[:3500],
        "liveContext": str(live_context or "")[:9000],
        "history": list(history or [])[-6:],
    }
    try:
        async with session.post(f"{base}/api/hans/guide", json=payload, timeout=30) as resp:
            data = await resp.json()
            if resp.status == 200 and isinstance(data, dict) and data.get("ok") and str(data.get("text") or "").strip():
                return str(data["text"]).strip(), None
            err_msg = (data.get("error") if isinstance(data, dict) else "") or f"Worker HTTP {resp.status}"
            return None, scrub_secrets(str(err_msg))
    except Exception as exc:
        return None, scrub_secrets(str(exc))
