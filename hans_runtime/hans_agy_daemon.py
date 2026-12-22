#!/usr/bin/env python3
"""
RuneStone — Local Hans <-> Google Antigravity (`agy`) <-> Discord Bot Daemon v3.6
HTTP (127.0.0.1:18991 + 8085) + Shared-Folder IPC (.hans_ipc/) + Discord Relay fallback.
"""
import base64, hashlib, hmac, json, os, re, shlex, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.error, urllib.parse, urllib.request, uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = os.environ.get("HANS_DAEMON_HOST", "0.0.0.0")
PORT = int(os.environ.get("HANS_DAEMON_PORT", "18991"))
SELF_PATH = os.path.abspath(__file__)
WORKSPACE_DIR = os.path.dirname(os.path.dirname(SELF_PATH)) or os.getcwd()
BACKUPS_DIR = os.path.join(WORKSPACE_DIR, ".ide_backups")
IPC_DIR = os.path.join(WORKSPACE_DIR, ".hans_ipc")
MAX_BACKUPS_PER_FILE = 15
TASK_FILENAME = "HANS_ANTIGRAVITY_TASK.md"
VISION_FILENAME = ".hans_vision_latest.jpg"
WORKER_TIMEOUT_SEC = int(os.environ.get("HANS_AGY_TIMEOUT_SEC", "160"))
ASK_TIMEOUT_SEC = int(os.environ.get("HANS_AGY_ASK_TIMEOUT_SEC", "50"))

DISCORD_BRIDGE_URL = os.environ.get("RS_DISCORD_BRIDGE_URL", "http://78.154.103.48:11094").strip().rstrip("/")
DISCORD_BRIDGE_SECRET = os.environ.get("HANS_BRIDGE_SECRET", "").strip()
DISCORD_POLL_INTERVAL_SEC = float(os.environ.get("RS_DISCORD_POLL_SEC", "1.5"))
DEFAULT_WORKER_HTTP_URL = os.environ.get("RS_WORKER_URL", "").strip().rstrip("/")

HANS_BACKUP_DIR = os.path.join(WORKSPACE_DIR, "hans_backup")
SKIP_DIRS = {".git", "node_modules", "assets", "__pycache__", ".ide_backups", ".hans_ipc", "hans_backup", "venv", ".venv"}
WATCH_EXTS = (".js", ".html", ".css", ".json", ".py", ".mjs")
SYNC_EXTS = (".js", ".html", ".css", ".json", ".py", ".mjs", ".md", ".txt")
TILESET_LAYER_SUBDIRS = ("l1_ground", "l2_walls", "l3_props")
ANSI_ESCAPE_RE = re.compile(r"\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])")
ASSET_MIME_MAP = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".json": "application/json"}
SECRET_PATTERNS = (
    (re.compile(r"\bAIza[0-9A-Za-z_-]{20,}\b"), "[REDACTED_GEMINI_KEY]"),
    (re.compile(r"\bAQ\.[0-9A-Za-z._-]{12,}\b"), "[REDACTED_AQ_TOKEN]"),
    (re.compile(r"\bpsk_[0-9A-Za-z_-]{10,}\b"), "[REDACTED_PSK_KEY]"),
    (re.compile(r"\bgsk_[0-9A-Za-z_-]{20,}\b"), "[REDACTED_GROQ_KEY]"),
    (re.compile(r"\bsk-or-v1-[0-9A-Za-z_-]{20,}\b"), "[REDACTED_OPENROUTER_KEY]"),
    (re.compile(r"\brs_bridge_[0-9A-Za-z_-]{16,}\b"), "[REDACTED_BRIDGE_SECRET]"),
    (re.compile(r"\b(?:mfa\.[0-9A-Za-z_-]{20,}|[MNO][A-Za-z0-9_-]{22,}\.[A-Za-z0-9_-]{5,8}\.[A-Za-z0-9_-]{25,})\b"), "[REDACTED_DISCORD_TOKEN]"),
    (re.compile(r"(?:1566605345030283305|1566607072047398912)/[A-Za-z0-9_-]+"), "[BLOCKED_WEBHOOK]"),
    (re.compile(r"(discord(?:app)?\.com/api/webhooks/\d+/)[A-Za-z0-9_-]+", re.IGNORECASE), r"\1[REDACTED_WEBHOOK_TOKEN]"),
    (re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z_]{20,}\b"), "[REDACTED_GH_TOKEN]"),
    (re.compile(r"\bgithub_pat_[0-9A-Za-z_]{20,}\b"), "[REDACTED_GH_TOKEN]"),
)

JOBS, JOBS_LOCK = {}, threading.Lock()
ACTIVE_PROCS, PROCS_LOCK = {}, threading.Lock()
REQ_STATE, REQ_LOCK = {"active": 0}, threading.Lock()
WRITE_LOCK = threading.RLock()
RECEIPT_STATE, RECEIPT_LOCK = {"receipt": "", "status": "UNKNOWN", "updated_at": 0}, threading.Lock()
IDE_ERRORS, IDE_ERRORS_LOCK = [], threading.Lock()
LIVE_GAME_STATE, LIVE_GAME_LOCK = {"snapshot": {}, "updated_at": 0}, threading.Lock()
BRIDGE_STATE, BRIDGE_LOCK = {"online": False, "last_ok_ts": 0.0, "last_error": "", "url": DISCORD_BRIDGE_URL, "transport": "http"}, threading.Lock()
_BACKUP_COUNT_CACHE = {"count": 0, "ts": 0.0}
_RECENT_POST_REQS = {}
_DISCORD_RELAY_STATE = {"channel_id": os.environ.get("RS_BRIDGE_CHANNEL_ID", "").strip(), "last_msg_id": None, "last_hb_ts": 0.0, "seen_ids": set()}
STATIC_MIME_MAP = {".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".mjs": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".md": "text/plain; charset=utf-8", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".mid": "audio/midi", ".midi": "audio/midi", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf"}

def _resolve_discord_bot_token():
    tok = os.environ.get("HANS_DISCORD_BOT_TOKEN", "").strip() or os.environ.get("DISCORD_TOKEN", "").strip()
    if tok: return tok
    for env_cand in (
        os.path.join(WORKSPACE_DIR, "discord_bot", ".env"),
        os.path.join(WORKSPACE_DIR, ".env"),
    ):
        if os.path.isfile(env_cand):
            try:
                with open(env_cand, "r", encoding="utf-8", errors="replace") as f:
                    for raw in f:
                        ln = raw.strip()
                        if not ln or ln.startswith("#") or "=" not in ln: continue
                        k, v = ln.split("=", 1)
                        if k.strip() in ("DISCORD_TOKEN", "HANS_DISCORD_BOT_TOKEN"):
                            val = v.strip().strip('"').strip("'")
                            if len(val) > 20: return val
            except Exception: pass
    return ""

def _resolve_bridge_secret():
    sec = os.environ.get("HANS_BRIDGE_SECRET", "").strip() or os.environ.get("RS_DISCORD_BRIDGE_SECRET", "").strip()
    if sec: return sec
    for env_cand in (
        os.path.join(WORKSPACE_DIR, "discord_bot", ".env"),
        os.path.join(WORKSPACE_DIR, ".env"),
    ):
        if os.path.isfile(env_cand):
            try:
                with open(env_cand, "r", encoding="utf-8", errors="replace") as f:
                    for raw in f:
                        ln = raw.strip()
                        if not ln or ln.startswith("#") or "=" not in ln: continue
                        k, v = ln.split("=", 1)
                        if k.strip() in ("HANS_BRIDGE_SECRET", "RS_DISCORD_BRIDGE_SECRET"):
                            val = v.strip().strip('"').strip("'")
                            if val: return val
            except Exception: pass
    return ""

def _fast_backup_count():
    now = time.time()
    if now - _BACKUP_COUNT_CACHE["ts"] < 15.0: return _BACKUP_COUNT_CACHE["count"]
    try: cnt = sum(1 for fn in os.listdir(BACKUPS_DIR) if fn.endswith(".bak")) if os.path.isdir(BACKUPS_DIR) else 0
    except Exception: cnt = _BACKUP_COUNT_CACHE["count"]
    _BACKUP_COUNT_CACHE["count"], _BACKUP_COUNT_CACHE["ts"] = cnt, now
    return cnt

def _sign_bus(body_str):
    return hmac.new(DISCORD_BRIDGE_SECRET.encode("utf-8"), body_str.encode("utf-8"), hashlib.sha256).hexdigest()[:16]

def _discord_rest(method, path, body=None, timeout=10.0):
    tok = _resolve_discord_bot_token()
    if not tok: return {"ok": False, "error": "DISCORD_TOKEN not found"}
    url = f"https://discord.com/api/v10/{path.lstrip('/')}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Authorization": f"Bot {tok}", "User-Agent": "DiscordBot (https://runestone.local, 1.0)", "Accept": "application/json"}
    if data is not None: headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method.upper())
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return {"ok": True, "data": json.loads(raw) if raw.strip() else {}}
    except urllib.error.HTTPError as he:
        err_b = ""
        try: err_b = he.read().decode("utf-8", errors="replace")[:240]
        except Exception: pass
        finally:
            try: he.close()
            except Exception: pass
        return {"ok": False, "status": he.code, "error": scrub_secrets(f"Discord HTTP {he.code}: {err_b}")}
    except Exception as exc:
        return {"ok": False, "error": scrub_secrets(str(exc))}

def _ensure_relay_channel():
    cid = _DISCORD_RELAY_STATE["channel_id"]
    if cid: return cid, None
    g_res = _discord_rest("GET", "/users/@me/guilds")
    if not g_res.get("ok") or not isinstance(g_res.get("data"), list) or not g_res["data"]:
        return "", g_res.get("error") or "No Discord guilds found"
    gid = str(g_res["data"][0]["id"])
    c_res = _discord_rest("GET", f"/guilds/{gid}/channels")
    if not c_res.get("ok") or not isinstance(c_res.get("data"), list):
        return "", c_res.get("error") or "Failed to list guild channels"
    for ch in c_res["data"]:
        if str(ch.get("name") or "").lower() == "hans-bridge-bus" and int(ch.get("type", -1)) == 0:
            _DISCORD_RELAY_STATE["channel_id"] = str(ch["id"])
            return _DISCORD_RELAY_STATE["channel_id"], None
    cr = _discord_rest("POST", f"/guilds/{gid}/channels", {"name": "hans-bridge-bus", "type": 0, "permission_overwrites": [{"id": gid, "type": 0, "deny": "1024"}]})
    if cr.get("ok") and isinstance(cr.get("data"), dict) and cr["data"].get("id"):
        _DISCORD_RELAY_STATE["channel_id"] = str(cr["data"]["id"])
        return _DISCORD_RELAY_STATE["channel_id"], None
    return "", cr.get("error") or "Could not create #hans-bridge-bus"

def _relay_send_frame(kind, req_id, payload_obj):
    cid, err = _ensure_relay_channel()
    if not cid: return {"ok": False, "error": err}
    raw_js = json.dumps(payload_obj, separators=(",", ":"))
    if len(raw_js) > 1750:
        slim = dict(payload_obj) if isinstance(payload_obj, dict) else {"data": str(payload_obj)[:1400]}
        if "receipt" in slim: slim["receipt"] = str(slim["receipt"])[:800]
        if "backups" in slim and isinstance(slim["backups"], list): slim["backups"] = slim["backups"][:12]
        if "errors" in slim and isinstance(slim["errors"], list): slim["errors"] = slim["errors"][-6:]
        raw_js = json.dumps(slim, separators=(",", ":"))[:1750]
    body = f"{kind}:{req_id}:{raw_js}"
    return _discord_rest("POST", f"/channels/{cid}/messages", {"content": f"RSB1:{_sign_bus(body)}:{body}"})

def _relay_poll_tick(run_cmd_cb):
    cid, err = _ensure_relay_channel()
    if not cid: return {"ok": False, "error": err}
    now = time.time()
    if now - _DISCORD_RELAY_STATE["last_hb_ts"] >= 18.0:
        hb = _relay_send_frame("HB", str(int(now)), {"ws": os.path.basename(WORKSPACE_DIR), "port": PORT})
        if not hb.get("ok"): return hb
        _DISCORD_RELAY_STATE["last_hb_ts"] = now
    m_res = _discord_rest("GET", f"/channels/{cid}/messages?limit=10")
    if not m_res.get("ok"): return m_res
    for m in reversed(m_res.get("data") if isinstance(m_res.get("data"), list) else []):
        mid = str(m.get("id") or "")
        if not mid or mid in _DISCORD_RELAY_STATE["seen_ids"]: continue
        content = str(m.get("content") or "")
        if not content.startswith("RSB1:"): continue
        parts = content.split(":", 4)
        if len(parts) < 5 or parts[2] != "CMD": continue
        _, sig, kind, req_id, raw_js = parts
        _DISCORD_RELAY_STATE["seen_ids"].add(mid)
        if len(_DISCORD_RELAY_STATE["seen_ids"]) > 200:
            _DISCORD_RELAY_STATE["seen_ids"] = set(sorted(_DISCORD_RELAY_STATE["seen_ids"], key=lambda x: (len(x), x))[-100:])
        if not hmac.compare_digest(sig, _sign_bus(f"{kind}:{req_id}:{raw_js}")): continue
        try: env = json.loads(raw_js)
        except Exception: continue
        _discord_rest("DELETE", f"/channels/{cid}/messages/{mid}")
        threading.Thread(target=run_cmd_cb, args=(req_id, env.get("action", ""), env.get("payload") or {}, True), daemon=True).start()
    return {"ok": True, "transport": "discord_relay"}

AGY_LOCK = threading.Lock()
AGY_CAPABILITIES = {"checked": False, "bin": None, "mode": "auto", "edit_flags": [], "has_output_json": False, "has_mode_flag": False, "has_effort_flag": False, "has_disable_slash": False, "has_print_timeout": False, "qa_models": []}

def ensure_layer_asset_dirs():
    ts_root = os.path.join(WORKSPACE_DIR, "assets", "tilesets")
    for sub in TILESET_LAYER_SUBDIRS:
        try: os.makedirs(os.path.join(ts_root, sub), exist_ok=True)
        except Exception: pass
    for d in (BACKUPS_DIR, IPC_DIR):
        try: os.makedirs(d, exist_ok=True)
        except Exception: pass

def scrub_secrets(text):
    s = str(text or "")
    if DISCORD_BRIDGE_SECRET: s = s.replace(DISCORD_BRIDGE_SECRET, "[REDACTED_BRIDGE_SECRET]")
    for pat, repl in SECRET_PATTERNS: s = pat.sub(repl, s)
    return s

def strip_cli_noise(text):
    cleaned = ANSI_ESCAPE_RE.sub("", str(text or "")).replace("\r\n", "\n").replace("\r", "\n")
    kept = [ln for ln in cleaned.split("\n") if not re.match(r"^\s*(?:[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]|Thinking\.{0,3}|Loading\.{0,3}|Connecting\.{0,3})\s*$", ln, re.IGNORECASE)]
    return scrub_secrets("\n".join(kept).strip())

def build_child_env():
    env = os.environ.copy()
    cur_parts = [p for p in env.get("PATH", "").split(":") if p]
    extra = [p for p in (os.path.expanduser("~/.local/bin"), "/usr/local/bin", "/usr/bin") if os.path.isdir(p) and p not in cur_parts]
    if extra: env["PATH"] = ":".join(extra + cur_parts)
    return env

def _ensure_agy_linux_available():
    """Attempt non-interactive recovery/install of `agy` on Linux/POSIX if missing."""
    existing = resolve_agy_binary()
    if existing:
        return {"ok": True, "path": existing, "recovered": False, "method": "existing"}
    if os.name == "nt":
        return {"ok": False, "path": "", "recovered": False, "method": "none", "error": "Windows auto-install unsupported; install agy manually"}
    env = build_child_env()
    local_bin = os.path.expanduser("~/.local/bin")
    try:
        os.makedirs(local_bin, exist_ok=True)
    except Exception:
        pass
    npm_bin = shutil.which("npm", path=env.get("PATH"))
    if npm_bin:
        for pkg in ("@google/antigravity", "antigravity-cli", "agy"):
            try:
                proc = subprocess.run(
                    [npm_bin, "install", "-g", "--no-audit", "--no-fund", pkg],
                    cwd=WORKSPACE_DIR,
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=90,
                )
                found_after = resolve_agy_binary()
                if found_after:
                    return {"ok": True, "path": found_after, "recovered": True, "method": f"npm:{pkg}"}
                if proc.returncode == 0:
                    npm_prefix = subprocess.run(
                        [npm_bin, "prefix", "-g"],
                        cwd=WORKSPACE_DIR,
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=10,
                    )
                    gp = (npm_prefix.stdout or "").strip()
                    cand_bin = os.path.join(gp, "bin", "agy") if gp else ""
                    if cand_bin and os.path.isfile(cand_bin) and os.access(cand_bin, os.X_OK):
                        link_dst = os.path.join(local_bin, "agy")
                        try:
                            if os.path.islink(link_dst):
                                cur_target = os.path.realpath(link_dst)
                                if cur_target != os.path.realpath(cand_bin) or not os.path.exists(link_dst):
                                    os.unlink(link_dst)
                            elif os.path.lexists(link_dst) and os.path.isfile(link_dst):
                                os.unlink(link_dst)
                            if not os.path.lexists(link_dst):
                                os.symlink(cand_bin, link_dst)
                        except Exception:
                            pass
                        return {"ok": True, "path": link_dst if os.path.islink(link_dst) else cand_bin, "recovered": True, "method": f"npm_prefix:{pkg}"}
            except Exception:
                pass
    found_final = resolve_agy_binary()
    if found_final:
        return {"ok": True, "path": found_final, "recovered": True, "method": "post_check"}
    return {"ok": False, "path": "", "recovered": False, "method": "none", "error": "agy binary not found in PATH, ~/.local/bin/agy, or npm global packages"}


def resolve_agy_binary():
    override = os.environ.get("AGY_BIN", "").strip()
    if override and os.path.isfile(override) and os.access(override, os.X_OK): return override
    found = shutil.which("agy", path=build_child_env().get("PATH"))
    if found: return found
    for cand in (os.path.expanduser("~/.local/bin/agy"), "/home/tylerhelton/.local/bin/agy", "/usr/local/bin/agy"):
        if os.path.isfile(cand) and os.access(cand, os.X_OK): return cand
    return None

def inspect_agy_cli(force=False):
    with AGY_LOCK:
        if AGY_CAPABILITIES["checked"] and not force: return dict(AGY_CAPABILITIES)
    agy_bin = resolve_agy_binary()
    caps = {"checked": True, "bin": agy_bin, "mode": "missing" if not agy_bin else "positional_or_stdin", "edit_flags": [], "has_output_json": False, "has_mode_flag": False, "has_effort_flag": False, "has_disable_slash": False, "has_print_timeout": False, "qa_models": []}
    if agy_bin:
        env = build_child_env()
        try:
            proc = subprocess.run([agy_bin, "--help"], cwd=WORKSPACE_DIR, env=env, capture_output=True, text=True, timeout=10)
            help_txt = f"{proc.stdout or ''}\n{proc.stderr or ''}"
            has_flag = lambda fl: bool(re.search(rf"(?:^|\s|,){re.escape(fl)}(?:\s|,|=|$)", help_txt))
            caps["has_output_json"], caps["has_mode_flag"], caps["has_effort_flag"] = has_flag("--output-format"), has_flag("--mode"), has_flag("--effort")
            caps["has_disable_slash"], caps["has_print_timeout"] = has_flag("--disable-slash-commands"), has_flag("--print-timeout")
            if has_flag("--dangerously-skip-permissions"): caps["edit_flags"] = ["--dangerously-skip-permissions"]
            elif has_flag("--mode"): caps["edit_flags"] = ["--mode=auto"]
            else: caps["edit_flags"] = next(([fl] for fl in ("--yes", "-y", "--auto-approve", "--non-interactive") if has_flag(fl)), [])
            if has_flag("-p") or "--print" in help_txt: caps["mode"] = "flag_p"
            elif has_flag("--prompt"): caps["mode"] = "flag_prompt"
            elif re.search(r"^\s*exec\s+", help_txt, re.MULTILINE): caps["mode"] = "sub_exec"
            elif re.search(r"^\s*run\s+", help_txt, re.MULTILINE): caps["mode"] = "sub_run"
            if has_flag("--model"):
                try:
                    mp = subprocess.run([agy_bin, "models"], cwd=WORKSPACE_DIR, env=env, capture_output=True, text=True, timeout=8)
                    m_txt = f"{mp.stdout or ''}\n{mp.stderr or ''}"
                    caps["qa_models"] = [s for s in ("gemini-3.8-flash-high", "gemini-3.8-flash", "gemini-4-hydrogen-high", "gemini-4-hydrogen") if re.search(rf"(?:^|\s){re.escape(s)}(?:\s|$)", m_txt)]
                except Exception: pass
        except Exception: pass
    with AGY_LOCK:
        AGY_CAPABILITIES.update(caps)
        return dict(AGY_CAPABILITIES)

def get_cached_agy_caps():
    with AGY_LOCK: return dict(AGY_CAPABILITIES)

def build_agy_cmd_candidates(caps, prompt_text, readonly_qa=False, model_slug=None):
    agy_bin, custom_tpl = caps.get("bin"), os.environ.get("AGY_CMD", "").strip()
    if custom_tpl: return [shlex.split(custom_tpl) + [prompt_text]]
    if not agy_bin: return []
    flags = []
    if readonly_qa:
        if caps.get("has_mode_flag"): flags.append("--mode=plan")
        if caps.get("has_output_json"): flags.extend(["--output-format", "json"])
        if caps.get("has_disable_slash"): flags.append("--disable-slash-commands")
        if model_slug: flags.extend(["--model", model_slug])
        elif caps.get("has_effort_flag"): flags.extend(["--effort", "medium"])
    else:
        flags.extend(caps.get("edit_flags") or [])
        if caps.get("has_mode_flag") and "--mode=auto" not in flags: flags.append("--mode=auto")
        if caps.get("has_disable_slash"): flags.append("--disable-slash-commands")
        if caps.get("has_effort_flag"): flags.extend(["--effort", "medium"])
        if caps.get("has_print_timeout"): flags.extend(["--print-timeout", f"{max(60, WORKER_TIMEOUT_SEC - 15)}s"])
    mode = caps.get("mode")
    if mode == "flag_p": return [[agy_bin, *flags, "-p", prompt_text]]
    if mode == "flag_prompt": return [[agy_bin, *flags, "--prompt", prompt_text]]
    if mode == "sub_exec": return [[agy_bin, "exec", *flags, prompt_text]]
    if mode == "sub_run": return [[agy_bin, "run", *flags, prompt_text]]
    return [[agy_bin, *flags, prompt_text], [agy_bin]]

def resolve_safe_workspace_path(rel_path):
    clean = str(rel_path or "").strip().replace("\\", "/").lstrip("/")
    if not clean or clean == ".." or clean.startswith("../") or "/../" in f"/{clean}/": return None
    root_abs = os.path.abspath(WORKSPACE_DIR)
    full_abs = os.path.abspath(os.path.join(root_abs, clean))
    return full_abs if (full_abs != root_abs and full_abs.startswith(root_abs + os.sep)) else None

def atomic_write_bytes(full_path, raw_bytes):
    parent = os.path.dirname(full_path)
    if parent: os.makedirs(parent, exist_ok=True)
    tmp_path = f"{full_path}.tmp_{uuid.uuid4().hex[:8]}"
    try:
        with open(tmp_path, "wb") as tf:
            tf.write(raw_bytes)
            tf.flush()
            try: os.fsync(tf.fileno())
            except Exception: pass
        os.replace(tmp_path, full_path)
    except Exception:
        try:
            if os.path.exists(tmp_path): os.remove(tmp_path)
        except Exception:
            pass
        raise

def _encode_backup_prefix(rel_path): return str(rel_path).replace("\\", "/").lstrip("/").replace("/", "__SL__")
def _decode_backup_prefix(prefix): return str(prefix).replace("__SL__", "/")

def save_file_backup(rel_path, raw_bytes=None, reason="edit"):
    clean_rel = str(rel_path or "").strip().replace("\\", "/").lstrip("/")
    full = resolve_safe_workspace_path(clean_rel)
    if not full: return None
    if raw_bytes is None:
        if not os.path.isfile(full): return None
        try:
            with open(full, "rb") as _rf: raw_bytes = _rf.read()
        except Exception: return None
    if len(raw_bytes) > 5_000_000: return None
    try:
        with WRITE_LOCK:
            os.makedirs(BACKUPS_DIR, exist_ok=True)
            prefix = _encode_backup_prefix(clean_rel)
            existing = sorted([fn for fn in os.listdir(BACKUPS_DIR) if fn.startswith(prefix + "__") and fn.endswith(".bak")], reverse=True)
            new_sha = hashlib.sha1(raw_bytes).hexdigest()
            if existing:
                try:
                    with open(os.path.join(BACKUPS_DIR, existing[0]), "rb") as _bf: prev_bytes = _bf.read()
                    if hashlib.sha1(prev_bytes).hexdigest() == new_sha: return existing[0]
                except Exception: pass
            ts_tag = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
            safe_reason = re.sub(r"[^a-zA-Z0-9-]+", "", str(reason or "edit"))[:18] or "edit"
            bak_name = f"{prefix}__{ts_tag}_{uuid.uuid4().hex[:4]}_{safe_reason}.bak"
            atomic_write_bytes(os.path.join(BACKUPS_DIR, bak_name), raw_bytes)
            all_baks = sorted([fn for fn in os.listdir(BACKUPS_DIR) if fn.startswith(prefix + "__") and fn.endswith(".bak")], reverse=True)
            for old_fn in all_baks[MAX_BACKUPS_PER_FILE:]:
                try: os.remove(os.path.join(BACKUPS_DIR, old_fn))
                except Exception: pass
            return bak_name
    except Exception: return None

def list_file_backups(filename_filter=""):
    if not os.path.isdir(BACKUPS_DIR): return []
    flt = str(filename_filter or "").strip().replace("\\", "/").lstrip("/").lower()
    out = []
    for fn in sorted(os.listdir(BACKUPS_DIR), reverse=True):
        if not fn.endswith(".bak") or "__" not in fn: continue
        orig_enc, _ = fn[:-4].rsplit("__", 1)
        orig_rel = _decode_backup_prefix(orig_enc)
        if flt and flt not in orig_rel.lower() and flt != os.path.basename(orig_rel).lower(): continue
        try:
            st = os.stat(os.path.join(BACKUPS_DIR, fn))
            out.append({"backup_id": fn, "filename": orig_rel, "size": st.st_size, "mtime": int(st.st_mtime), "time_utc": datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")})
        except Exception: pass
    out.sort(key=lambda x: x["mtime"], reverse=True)
    return out[:60]

def rollback_workspace_file(filename, backup_id="", steps_back=1):
    clean_rel = str(filename or "").strip().replace("\\", "/").lstrip("/")
    full = resolve_safe_workspace_path(clean_rel)
    if not full: return {"ok": False, "error": f"Invalid workspace filename: {filename}"}
    baks = [b for b in list_file_backups(clean_rel) if b["filename"].lower() == clean_rel.lower()]
    if not baks: return {"ok": False, "error": f"No disk backups found for '{clean_rel}'."}
    try:
        step_idx = max(0, min(len(baks) - 1, int(steps_back or 1) - 1))
    except Exception:
        step_idx = 0
    chosen = next((b for b in baks if b["backup_id"] == backup_id), None) if backup_id else baks[step_idx]
    if not chosen: return {"ok": False, "error": f"Backup '{backup_id}' not found."}
    try:
        with WRITE_LOCK:
            with open(os.path.join(BACKUPS_DIR, chosen["backup_id"]), "rb") as _rf:
                restored_bytes = _rf.read()
            if os.path.isfile(full): save_file_backup(clean_rel, reason="prerollback")
            atomic_write_bytes(full, restored_bytes)
            if clean_rel.startswith("assets/"): _ASSETS_INV_CACHE["ts"] = 0.0
            return {"ok": True, "filename": clean_rel, "restored_from": chosen["backup_id"], "size": len(restored_bytes), "time_utc": chosen["time_utc"]}
    except Exception as exc: return {"ok": False, "error": f"Rollback failed: {exc}"}

def snapshot_workspace_state(include_bytes=False):
    snap = {}
    for root, dirs, files in os.walk(WORKSPACE_DIR):
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in SKIP_DIRS]
        for fn in files:
            if fn.startswith(".") or fn == TASK_FILENAME or not fn.lower().endswith(WATCH_EXTS): continue
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, WORKSPACE_DIR).replace("\\", "/")
            try:
                with open(full, "rb") as _sf:
                    raw = _sf.read()
                entry = {"sha1": hashlib.sha1(raw).hexdigest(), "size": len(raw)}
                if include_bytes and len(raw) <= 3_500_000: entry["raw"] = raw
                snap[rel] = entry
            except Exception: pass
    return snap

def read_all_workspace_files():
    out = {}
    for root, dirs, files in os.walk(WORKSPACE_DIR):
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d not in SKIP_DIRS)
        for fn in sorted(files):
            if fn.startswith(".") or not fn.lower().endswith(SYNC_EXTS): continue
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, WORKSPACE_DIR).replace("\\", "/")
            try:
                if os.path.getsize(full) <= 4_500_000:
                    with open(full, "r", encoding="utf-8", errors="replace") as f:
                        out[rel] = f.read()
            except Exception: pass
    return out

_ASSETS_INV_CACHE = {"ts": 0.0, "data": None}
_LAYER_DIRS_ENSURED = False

def read_assets_inventory(force=False):
    global _LAYER_DIRS_ENSURED
    now = time.time()
    if not force and _ASSETS_INV_CACHE["data"] is not None and (now - _ASSETS_INV_CACHE["ts"]) < 300.0:
        return _ASSETS_INV_CACHE["data"]
    if not _LAYER_DIRS_ENSURED:
        ensure_layer_asset_dirs()
        _LAYER_DIRS_ENSURED = True
    assets_root = os.path.join(WORKSPACE_DIR, "assets")
    sprites, tilesets, maps_list = [], [], []
    for sub in ("stations", "chibis", "items", "monsters", "pets", "bosses"):
        sub_dir = os.path.join(assets_root, sub)
        if not os.path.isdir(sub_dir): continue
        try:
            for ent in sorted(os.scandir(sub_dir), key=lambda e: e.name):
                if ent.name.lower().endswith((".png", ".webp", ".jpg", ".jpeg")) and ent.is_file(follow_symlinks=False):
                    sprites.append(f"assets/{sub}/{ent.name}")
        except Exception:
            continue
    ts_dir = os.path.join(assets_root, "tilesets")
    if os.path.isdir(ts_dir):
        stack = [ts_dir]
        while stack:
            cur = stack.pop()
            try:
                entries = sorted(os.scandir(cur), key=lambda e: e.name)
            except Exception:
                continue
            for ent in entries:
                if ent.name.startswith("."): continue
                if ent.is_dir(follow_symlinks=False):
                    stack.append(ent.path)
                elif ent.name.lower().endswith((".png", ".webp", ".jpg", ".jpeg")) and ent.is_file(follow_symlinks=False):
                    tilesets.append(os.path.relpath(ent.path, WORKSPACE_DIR).replace("\\", "/"))
        tilesets.sort()
    mp_dir = os.path.join(assets_root, "maps")
    if os.path.isdir(mp_dir):
        try:
            for ent in sorted(os.scandir(mp_dir), key=lambda e: e.name):
                if ent.name.lower().endswith(".json") and ent.is_file(follow_symlinks=False):
                    maps_list.append(f"assets/maps/{ent.name}")
        except Exception:
            pass
    res = {"ok": True, "sprites": sprites, "tilesets": tilesets, "maps": maps_list, "layerFolders": list(TILESET_LAYER_SUBDIRS), "totalSprites": len(sprites)}
    _ASSETS_INV_CACHE["ts"] = now
    _ASSETS_INV_CACHE["data"] = res
    return res

def read_workspace_binary_file(rel_path):
    full = resolve_safe_workspace_path(rel_path)
    if not full or not os.path.isfile(full): return {"ok": False, "status": 404, "error": f"File not found: {rel_path}"}
    size = os.path.getsize(full)
    if size > 25_000_000: return {"ok": False, "status": 413, "error": "File exceeds 25MB limit"}
    with open(full, "rb") as f: raw = f.read()
    ext = os.path.splitext(full)[1].lower()
    mime, clean_rel = ASSET_MIME_MAP.get(ext, "application/octet-stream"), str(rel_path).replace("\\", "/").lstrip("/")
    if ext == ".json":
        try:
            txt = raw.decode("utf-8")
            return {"ok": True, "status": 200, "relPath": clean_rel, "size": size, "text": txt, "json": json.loads(txt)}
        except Exception as exc: return {"ok": False, "status": 500, "error": f"Invalid JSON: {exc}"}
    return {"ok": True, "status": 200, "relPath": clean_rel, "size": size, "mime": mime, "dataUrl": f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"}

def extract_agy_stdout_answer(stdout_txt, expect_json=False):
    raw = str(stdout_txt or "").strip()
    if not raw: return "", ""
    if expect_json or raw.startswith("{"):
        for cand in ([raw] + [ln.strip() for ln in reversed(raw.splitlines()) if ln.strip().startswith("{")]):
            try:
                obj = json.loads(cand)
                if isinstance(obj, dict):
                    if str(obj.get("status") or "").upper() == "ERROR":
                        return "", scrub_secrets(obj.get("error") or "agy returned ERROR")
                    resp = obj.get("response")
                    if isinstance(resp, str) and resp.strip():
                        return strip_cli_noise(resp), ""
                    denied = obj.get("denied_actions")
                    if isinstance(denied, list) and denied:
                        names = ", ".join(str(d.get("display_name") or d.get("action") or "tool") for d in denied if isinstance(d, dict))
                        return "", f"agy attempted denied action(s): {names or 'tool'}"
                    return "", "agy returned an empty JSON response"
            except Exception: pass
    return strip_cli_noise(raw), ""

def run_readonly_agy_ask(prompt, conversation="", system_context=""):
    t0, caps = time.time(), inspect_agy_cli()
    if not caps.get("bin"): return {"ok": False, "status": 503, "error": "agy binary not found"}
    ask_cwd = os.path.join(tempfile.gettempdir(), "hans_agy_readonly")
    try:
        os.makedirs(ask_cwd, exist_ok=True)
    except Exception:
        ask_cwd = tempfile.gettempdir()
    clean_sys = re.sub(r"\b(?:search_workspace_code|inspect_workspace_symbol|read_workspace_file_lines)\b", "provided context", scrub_secrets(system_context or ""))
    full_prompt = (
        "STRICT READ-ONLY HANS Q&A MODE — DO NOT EDIT FILES AND DO NOT RUN BASH, SHELL, OR TOOL COMMANDS. "
        "Answer directly and concisely in plain English using ONLY the context below.\n\n"
        f"[SYSTEM]\n{clean_sys[:11000]}\n\n[HISTORY]\n{scrub_secrets(conversation or '')[:5500]}\n\n[QUESTION]\n{scrub_secrets(prompt or '')[:3000]}"
    )
    seen_models = []
    for m in ((caps.get("qa_models") or [])[:2] + [None]):
        if m not in seen_models: seen_models.append(m)
    env, last_err = build_child_env(), "agy produced an empty response"
    ask_deadline = t0 + max(12.0, float(ASK_TIMEOUT_SEC) - 3.0)
    budget_exhausted = False
    for model_slug in seen_models:
        if budget_exhausted or (ask_deadline - time.time()) < 2.0:
            last_err = f"agy /ask wall-clock budget exhausted ({ASK_TIMEOUT_SEC}s)"
            break
        for cmd in build_agy_cmd_candidates(caps, full_prompt, readonly_qa=True, model_slug=model_slug):
            rem = ask_deadline - time.time()
            if rem < 2.0:
                last_err = f"agy /ask wall-clock budget exhausted ({ASK_TIMEOUT_SEC}s)"
                budget_exhausted = True
                break
            proc = None
            try:
                proc = subprocess.Popen(cmd, cwd=ask_cwd, env=env, stdin=subprocess.PIPE if len(cmd) == 1 else subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                out_s, err_s = proc.communicate(input=f"{full_prompt}\n" if len(cmd) == 1 else None, timeout=max(2.0, rem))
                ans, j_err = extract_agy_stdout_answer(out_s, expect_json=caps.get("has_output_json"))
                if proc.returncode == 0 and ans: return {"ok": True, "status": 200, "answer": ans, "model": model_slug or "agy-default", "elapsed_sec": round(time.time() - t0, 2)}
                last_err = j_err or strip_cli_noise(f"{err_s or ''}\n{out_s or ''}")[-420:] or f"agy exited {proc.returncode}"
            except subprocess.TimeoutExpired:
                if proc is not None:
                    try:
                        proc.kill()
                        proc.communicate(timeout=2)
                    except Exception: pass
                last_err = f"agy /ask timed out after {ASK_TIMEOUT_SEC}s"
    return {"ok": False, "status": 502, "error": last_err, "elapsed_sec": round(time.time() - t0, 2)}

def write_task_markdown(instruction, target=None, has_vision=False, tab_ctx=None, is_clean_task=False):
    task_path = os.path.join(WORKSPACE_DIR, TASK_FILENAME)
    clean_instr = str(instruction or "").strip()
    extra_vision = (["", "## Attached Screen Vision", f"- Latest tab JPEG written to `{VISION_FILENAME}`."] if has_vision else [])
    if isinstance(tab_ctx, dict) and (tab_ctx.get("title") or tab_ctx.get("url")):
        extra_vision.append(f"- Tab Context: {scrub_secrets(tab_ctx.get('title', ''))} ({scrub_secrets(tab_ctx.get('url', ''))})")
    laws = ["", "## Mandatory Cleanup Laws" if is_clean_task else "## Mandatory Zero-Garbage Laws", "- Make surgical edits directly on disk with zero // ... placeholders.", "- Keep syntax valid and live gameplay features intact.", ""]
    lines = ["# HANS -> GOOGLE ANTIGRAVITY LIVE TASK", f"Updated: {time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}", "", "## Instruction", clean_instr]
    if isinstance(target, dict) and target.get("selector"): lines.extend(["", "## Selected UI Component", f"- Selector: `{target.get('selector', '')}`"])
    lines.extend(extra_vision + laws)
    atomic_write_bytes(task_path, "\n".join(lines).encode("utf-8"))
    return task_path

def cancel_running_jobs():
    killed = []
    with PROCS_LOCK:
        items = list(ACTIVE_PROCS.items())
        ACTIVE_PROCS.clear()
    for jid, proc in items:
        if proc.poll() is None:
            try:
                proc.terminate()
                try: proc.wait(timeout=1.5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    try: proc.wait(timeout=1.5)
                    except Exception: pass
            except Exception: pass
            killed.append(jid)
    with JOBS_LOCK:
        for jid in killed:
            if jid in JOBS and JOBS[jid].get("status") == "running": JOBS[jid].update({"status": "error", "error": "Cancelled by user."})
    return killed

def run_agy_worker(job_id, instruction, is_clean_task=False):
    t0, before_state, caps = time.time(), snapshot_workspace_state(include_bytes=True), inspect_agy_cli()
    if not caps.get("bin"):
        with JOBS_LOCK: JOBS[job_id].update({"status": "error", "error": "agy binary not found.", "elapsed_sec": round(time.time() - t0, 2)})
        return
    compact_instr = re.sub(r"\s+", " ", str(instruction or "").strip())[:1400]
    prompt_brief = f"Read {TASK_FILENAME} in {WORKSPACE_DIR} and execute ONLY the requested surgical edits directly on disk now. {'Deleting verified dead functions listed in the task is explicitly authorized.' if is_clean_task else 'Do not delete active functions.'} Task: {compact_instr}"
    cmd_candidates, env, last_rc, combined_out = build_agy_cmd_candidates(caps, prompt_brief, readonly_qa=False), build_child_env(), 1, ""
    for idx, cmd in enumerate(cmd_candidates):
        proc = None
        try:
            proc = subprocess.Popen(cmd, cwd=WORKSPACE_DIR, env=env, stdin=subprocess.PIPE if len(cmd) == 1 else subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            with PROCS_LOCK: ACTIVE_PROCS[job_id] = proc
            out_s, err_s = proc.communicate(input=f"{prompt_brief}\n" if len(cmd) == 1 else None, timeout=WORKER_TIMEOUT_SEC)
            last_rc, combined_out = proc.returncode, f"{out_s or ''}\n{err_s or ''}".strip()
            if last_rc == 0 or not (idx == 0 and len(cmd_candidates) > 1 and re.search(r"unknown|invalid|unrecognized|usage:", combined_out, re.IGNORECASE)): break
        except subprocess.TimeoutExpired:
            if proc is not None:
                try:
                    proc.kill()
                    proc.communicate(timeout=2)
                except Exception: pass
            last_rc, combined_out = 124, f"agy CLI timed out after {WORKER_TIMEOUT_SEC}s."
            break
        except Exception as exc:
            last_rc, combined_out = 1, str(exc)
            break
        finally:
            with PROCS_LOCK: ACTIVE_PROCS.pop(job_id, None)
    after_state = snapshot_workspace_state(include_bytes=False)
    changed_files = sorted(rel for rel, meta in after_state.items() if before_state.get(rel, {}).get("sha1") != meta["sha1"])
    for rel in changed_files:
        pre = before_state.get(rel)
        if pre and "raw" in pre: save_file_backup(rel, raw_bytes=pre["raw"], reason="preagy")
    file_deltas = {rel: after_state[rel]["size"] - before_state.get(rel, {"size": 0})["size"] for rel in changed_files}
    elapsed, clean_out = round(time.time() - t0, 2), scrub_secrets(combined_out)[-900:]
    hit_limit = bool(last_rc == 124 or re.search(r"max[_\s-]?tokens|token\s*limit|turn\s*limit|step\s*limit|timed?\s*out", clean_out, re.IGNORECASE))
    with JOBS_LOCK:
        if JOBS.get(job_id, {}).get("error") == "Cancelled by user.": return
        if (last_rc == 0 or changed_files) and not hit_limit:
            delta_str = ", ".join(f"{f} ({file_deltas[f]:+d}B)" for f in changed_files)
            summary = (f"Modified files ({len(changed_files)}): {delta_str}" if changed_files else f"agy completed in {elapsed}s (0 disk diffs).") + (f"\n{clean_out[-420:]}" if clean_out else "")
            JOBS[job_id].update({"status": "done", "changed_files": changed_files, "file_deltas": file_deltas, "hit_limit": False, "summary": summary, "elapsed_sec": elapsed})
        else:
            JOBS[job_id].update({"status": "error", "changed_files": changed_files, "file_deltas": file_deltas, "hit_limit": hit_limit, "error": clean_out or f"agy exited {last_rc}", "elapsed_sec": elapsed})

def launch_hans_job(instruction, target=None, b64_img="", tab_ctx=None, is_clean_task=False, replace_running=False):
    if replace_running: cancel_running_jobs()
    has_vision = False
    if b64_img:
        try:
            atomic_write_bytes(os.path.join(WORKSPACE_DIR, VISION_FILENAME), base64.b64decode(re.sub(r"^data:image/[a-zA-Z0-9.+-]+;base64,", "", b64_img)))
            has_vision = True
        except Exception: pass
    task_path = write_task_markdown(instruction, target=target, has_vision=has_vision, tab_ctx=tab_ctx, is_clean_task=is_clean_task)
    job_id = f"agy_{int(time.time())}_{uuid.uuid4().hex[:6]}"
    with JOBS_LOCK:
        if len(JOBS) > 50: JOBS.pop(min(JOBS.keys()), None)
        JOBS[job_id] = {"job_id": job_id, "status": "running", "created_at": time.time(), "instruction": instruction[:300], "task_file": os.path.basename(task_path), "changed_files": [], "summary": "", "error": ""}
    threading.Thread(target=run_agy_worker, args=(job_id, instruction, is_clean_task), daemon=True).start()
    return {"ok": True, "job_id": job_id, "status": "running", "task_file": TASK_FILENAME, "workspace": WORKSPACE_DIR}

def bridge_http_request(method, path, body=None, timeout=15.0):
    if not DISCORD_BRIDGE_URL or not DISCORD_BRIDGE_SECRET: return {"ok": False, "error": "Discord bridge not configured."}
    url = f"{DISCORD_BRIDGE_URL}/{path.lstrip('/')}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"X-Hans-Bridge-Secret": DISCORD_BRIDGE_SECRET, "Accept": "application/json"}
    if data is not None: headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method.upper())
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw) if raw.strip() else {"ok": True}
    except urllib.error.HTTPError as he:
        err_body = ""
        try: err_body = he.read().decode("utf-8", errors="replace")[:300]
        except Exception: pass
        finally:
            try: he.close()
            except Exception: pass
        return {"ok": False, "status": he.code, "error": scrub_secrets(f"HTTP {he.code}: {err_body}")}
    except Exception as exc: return {"ok": False, "error": scrub_secrets(str(exc))}

def _normalize_worker_http_url(raw_url):
    u = str(raw_url or "").strip()
    if not u:
        return ""
    u = re.sub(r"^wss://", "https://", u, flags=re.IGNORECASE)
    u = re.sub(r"^ws://", "http://", u, flags=re.IGNORECASE)
    u = re.sub(r"/(?:ws|party/[^?]*)(?:\?.*)?$", "", u, flags=re.IGNORECASE)
    return u.rstrip("/")

def sync_config_to_cloudflare_worker(body=None):
    b = body if isinstance(body, dict) else {}
    local_cfg = {}
    cfg_path = os.path.join(WORKSPACE_DIR, ".hans_local_config.json")
    if os.path.isfile(cfg_path):
        try:
            with open(cfg_path, "r", encoding="utf-8", errors="replace") as _cf:
                loaded = json.load(_cf)
            if isinstance(loaded, dict):
                local_cfg = loaded
        except Exception:
            local_cfg = {}
    worker_base = _normalize_worker_http_url(b.get("workerUrl") or local_cfg.get("workerUrl") or DEFAULT_WORKER_HTTP_URL)
    if not worker_base or not worker_base.startswith(("https://", "http://")):
        return {"ok": False, "unconfigured": True, "error": "Cloudflare Worker URL not configured yet."}
    admin_secret = str(b.get("adminSecret") or local_cfg.get("workerAdminSecret") or os.environ.get("HANS_ADMIN_SECRET") or DISCORD_BRIDGE_SECRET or "").strip()
    if len(admin_secret) < 10:
        return {"ok": False, "error": "Worker admin secret missing or too short."}
    digest_obj = b.get("devDigest")
    if not digest_obj:
        dig_path = os.path.join(WORKSPACE_DIR, "hans_dev_digest.json")
        if os.path.isfile(dig_path):
            try:
                with open(dig_path, "r", encoding="utf-8", errors="replace") as _df:
                    digest_obj = _df.read()[:28000]
            except Exception:
                digest_obj = ""
    payload = {
        "apiKey": str(b.get("apiKey") or local_cfg.get("apiKey") or "").strip(),
        "model": str(b.get("model") or local_cfg.get("model") or "gemini-3.8-flash").strip(),
        "thinkingMode": str(b.get("thinkingMode") or local_cfg.get("thinkingMode") or "auto").strip(),
        "discordWebhookUrl": str(b.get("discordWebhookUrl") or local_cfg.get("discordWebhookUrl") or "").strip(),
        "devDigest": digest_obj or "",
    }
    req = urllib.request.Request(
        f"{worker_base}/api/hans/sync-config",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "application/json", "X-Hans-Admin": admin_secret},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12.0) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            parsed = json.loads(raw) if raw.strip() else {"ok": True}
            return parsed if isinstance(parsed, dict) else {"ok": True, "workerUrl": worker_base}
    except urllib.error.HTTPError as he:
        err_b = ""
        try:
            err_b = he.read().decode("utf-8", errors="replace")[:220]
        except Exception:
            pass
        return {"ok": False, "status": he.code, "error": scrub_secrets(f"HTTP {he.code}: {err_b}")}
    except Exception as exc:
        return {"ok": False, "error": scrub_secrets(str(exc))[:200]}

def push_ide_telemetry_to_discord():
    with RECEIPT_LOCK: rc = dict(RECEIPT_STATE)
    with IDE_ERRORS_LOCK: errs = list(IDE_ERRORS[-20:])
    with JOBS_LOCK: running_cnt = sum(1 for j in JOBS.values() if j.get("status") == "running")
    payload = {"ide_telemetry": {"status": rc.get("status") or "UNKNOWN", "receipt": rc.get("receipt") or "", "errors": errs, "meta": {"workspace": WORKSPACE_DIR, "running_jobs": running_cnt, "backups_count": _fast_backup_count()}}}
    bridge_http_request("POST", "/api/ingest", payload, timeout=8.0)

def execute_bridge_command(action, payload):
    act = str(action or "").strip().lower()
    pl = payload if isinstance(payload, dict) else {}
    if act == "ide_status":
        with RECEIPT_LOCK: rc = dict(RECEIPT_STATE)
        with IDE_ERRORS_LOCK: errs = list(IDE_ERRORS[-20:])
        with JOBS_LOCK: recent_jobs = [dict(j) for j in list(JOBS.values())[-5:]]
        return {"ok": True, "receipt": rc.get("receipt", ""), "status": rc.get("status", "UNKNOWN"), "updated_at": rc.get("updated_at", 0), "errors": errs, "recent_jobs": recent_jobs, "backups_count": _fast_backup_count()}
    if act == "list_backups": return {"ok": True, "backups": list_file_backups(pl.get("filename", ""))}
    if act == "rollback_file": return rollback_workspace_file(pl.get("filename", ""), pl.get("backup_id", ""), pl.get("steps_back", 1))
    if act == "ask": return run_readonly_agy_ask(pl.get("prompt", ""), pl.get("conversation", ""), pl.get("systemContext", ""))
    if act == "hans":
        instr = scrub_secrets(pl.get("instruction", "")).strip()
        return launch_hans_job(instr, is_clean_task=bool(pl.get("isCleanTask")), replace_running=bool(pl.get("replaceRunning"))) if instr else {"ok": False, "error": "Missing instruction"}
    if act == "cancel": return {"ok": True, "cancelled_jobs": cancel_running_jobs()}
    if act in ("start_agy", "restart_agy", "recover_agy"):
        ensured = _ensure_agy_linux_available()
        caps = inspect_agy_cli(force=True)
        bin_path = caps.get("bin") or ensured.get("path") or ""
        return {
            "ok": bool(bin_path),
            "agy_found": bool(bin_path),
            "agy_path": bin_path,
            "agy_mode": caps.get("mode") or "missing",
            "recovered": bool(ensured.get("recovered")),
            "recovery_method": ensured.get("method") or "none",
            "error": "" if bin_path else (ensured.get("error") or "agy binary not found in PATH or ~/.local/bin/agy")
        }
    if act == "live_game_status":
        with LIVE_GAME_LOCK: return {"ok": True, "data": dict(LIVE_GAME_STATE)}
    return {"ok": False, "error": f"Unknown command: {act}"}

def start_discord_bridge_worker():
    global DISCORD_BRIDGE_SECRET
    if not DISCORD_BRIDGE_SECRET:
        DISCORD_BRIDGE_SECRET = _resolve_bridge_secret()
    if not DISCORD_BRIDGE_SECRET:
        with BRIDGE_LOCK:
            BRIDGE_STATE["online"] = False
            BRIDGE_STATE["last_error"] = "HANS_BRIDGE_SECRET_MISSING"
        return
    def _run_cmd_and_reply(req_id, action, payload, via_relay=False):
        res = execute_bridge_command(action, payload)
        if via_relay: _relay_send_frame("RES", req_id, res)
        else: bridge_http_request("POST", "/api/daemon/result", {"req_id": req_id, "result": res}, timeout=12.0)
    def _loop():
        was_online, http_fail_streak = False, 0
        while not RELOAD_REQUESTED.is_set():
            used_relay = False
            if DISCORD_BRIDGE_URL and http_fail_streak < 2:
                res = bridge_http_request("GET", "/api/daemon/poll", timeout=4.0)
                if not res.get("ok"): http_fail_streak += 1
            else: res = {"ok": False, "error": "http_skipped"}
            if not res.get("ok") and _resolve_discord_bot_token():
                used_relay = True
                res = _relay_poll_tick(_run_cmd_and_reply)
            if res.get("ok"):
                if not used_relay: http_fail_streak = 0
                with BRIDGE_LOCK:
                    BRIDGE_STATE["online"], BRIDGE_STATE["last_ok_ts"], BRIDGE_STATE["last_error"], BRIDGE_STATE["transport"] = True, time.time(), "", ("discord_relay" if used_relay else "http")
                if not was_online:
                    was_online = True
                    sys.stderr.write(f"[hans_agy_daemon] Connected to RuneStone Discord Bot bridge ({'Discord Relay (#hans-bridge-bus)' if used_relay else DISCORD_BRIDGE_URL})\n")
                if not used_relay:
                    for cmd in (res.get("commands") or []):
                        if isinstance(cmd, dict) and cmd.get("req_id"):
                            threading.Thread(target=_run_cmd_and_reply, args=(cmd["req_id"], cmd.get("action", ""), cmd.get("payload") or {}, False), daemon=True).start()
                time.sleep(2.5 if used_relay else DISCORD_POLL_INTERVAL_SEC)
            else:
                err_s = str(res.get("error") or "unreachable")
                should_log = False
                with BRIDGE_LOCK:
                    BRIDGE_STATE["online"], BRIDGE_STATE["last_error"] = False, err_s
                    if was_online or err_s != BRIDGE_STATE.get("_last_logged_err"):
                        was_online = False
                        BRIDGE_STATE["_last_logged_err"] = err_s
                        should_log = True
                if should_log:
                    sys.stderr.write(f"[hans_agy_daemon] Discord Bot bridge error: {err_s}\n")
                time.sleep(5.0)
    threading.Thread(target=_loop, daemon=True).start()

def run_forge_ai_generate(body):
    b = body if isinstance(body, dict) else {}
    prompt = str(b.get("prompt") or "").strip()
    cat = str(b.get("cat") or "weapon").strip().lower()
    if cat.startswith("floor"):
        cat = "floor"
    count = max(1, min(4, int(b.get("count") or 4)))
    api_key = str(b.get("apiKey") or os.environ.get("GEMINI_API_KEY") or "").strip()
    if not prompt:
        return {"ok": False, "error": "Missing Forge prompt"}
    if not api_key:
        return {"ok": False, "error": "Save a Gemini API key in Hans Settings (⚙️) to enable AI Gen"}
    cat_hint = {
        "hair": "isolated front chibi character hairstyle wig bangs piece only, front view, no face, no body",
        "hair_back": "isolated back-layer chibi character hair silhouette only, front view, no face, no body",
        "eyes": "isolated symmetrical pair of stylized comic-ink RPG eyes and brows only, centered front view",
        "body": "isolated front-facing Growstone chibi RPG character base body silhouette, head and boxy tunic torso with spaced boots, feet at bottom",
        "weapon": "isolated vertical fantasy RPG weapon sprite, centered upright with hilt/grip near bottom",
        "clothing": "isolated front-facing chibi RPG tunic armor torso piece only, no head, no limbs",
        "floor": "top-down seamless square RPG stone dungeon floor tile texture, edge-to-edge, tileable",
        "prop": "isolated front-facing 2.5D fantasy RPG environment prop standing upright, base grounded at bottom",
        "monster": "isolated front-facing 2.5D grimdark fantasy RPG monster sprite standing upright, feet grounded at bottom"
    }.get(cat, "isolated 2.5D RPG game asset sprite")
    bg_rule = "full-bleed edge-to-edge seamless square tile" if cat == "floor" else "isolated centered on a solid pure white #FFFFFF background with clean margins, no drop shadows on background"
    style_ref_b64 = ""
    if b.get("useStyleRef", True):
        ref_path = os.path.join(WORKSPACE_DIR, "assets", "forge", "style_ref.png")
        if os.path.isfile(ref_path):
            try:
                with open(ref_path, "rb") as _rf:
                    style_ref_b64 = base64.b64encode(_rf.read()).decode("ascii")
            except Exception:
                style_ref_b64 = ""
    guide_b64 = str(b.get("guideBase64") or "").strip() if cat != "floor" else ""
    if "," in guide_b64 and guide_b64.startswith("data:"):
        guide_b64 = guide_b64.split(",", 1)[1].strip()
    ref_clause = " Match ONLY the comic-ink line weight, 3-step matte cel shading, color palette harmony, and Growstone chibi proportions of the first reference image (do not copy its subject if generating a different item)." if style_ref_b64 else ""
    guide_label = "the second reference image (framing template)" if style_ref_b64 else "the framing template image"
    guide_clause = f" Align the asset inside the dashed framing guide from {guide_label} without drawing any dashed lines." if guide_b64 else ""
    full_prompt = (
        f"2.5D grimdark fantasy RPG game asset, {cat_hint}: {prompt}. "
        f"Bold black comic-ink outlines, flat 3-step matte cel shading, crisp Growstone x Borderlands hand-inked aesthetic, {bg_rule}, no text, no watermark.{ref_clause}{guide_clause}"
    )
    req_parts = []
    if style_ref_b64:
        req_parts.append({"inlineData": {"mimeType": "image/png", "data": style_ref_b64}})
    if guide_b64:
        req_parts.append({"inlineData": {"mimeType": "image/png", "data": guide_b64}})
    req_parts.append({"text": full_prompt})
    last_err = "AI Gen failed"
    req_mdl = re.sub(r"[^a-zA-Z0-9._-]", "", re.sub(r"^models/", "", str(b.get("model") or "").strip()))
    cascade = [
        "gemini-nano-banana-3",
        "gemini-3.1-flash-lite-image",
        "gemini-3.1-flash-image",
        "gemini-2.5-flash-image",
        "gemini-3-pro-image",
    ]
    if req_mdl and req_mdl not in cascade:
        cascade.insert(0, req_mdl)
    target_n = min(2, count)
    for mdl in cascade:
        g_url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(mdl)}:generateContent"
        g_imgs = []
        auth_failed = False
        for _ in range(target_n):
            g_payload = {"contents": [{"parts": req_parts}], "generationConfig": {"responseModalities": ["TEXT", "IMAGE"]}}
            g_req = urllib.request.Request(g_url, data=json.dumps(g_payload).encode("utf-8"), headers={"Content-Type": "application/json", "x-goog-api-key": api_key}, method="POST")
            try:
                with urllib.request.urlopen(g_req, timeout=30.0) as resp:
                    gd = json.loads(resp.read().decode("utf-8", errors="replace") or "{}")
                for cand in (gd.get("candidates") or []):
                    for part in ((cand.get("content") or {}).get("parts") or []):
                        inl = part.get("inlineData") or part.get("inline_data") or {}
                        if inl.get("data"):
                            g_imgs.append(inl["data"])
            except urllib.error.HTTPError as he:
                err_msg = f"HTTP {he.code}"
                try:
                    raw_e = he.read().decode("utf-8", errors="replace")
                    ej = json.loads(raw_e) if raw_e.strip().startswith("{") else {}
                    em = (ej.get("error") or {}).get("message") if isinstance(ej.get("error"), dict) else None
                    err_msg = f"HTTP {he.code}: {em or raw_e[:200]}"
                except Exception:
                    pass
                if he.code == 429 or re.search(r"quota|billing|rate.?limit", err_msg, re.I):
                    return {"ok": False, "quotaExhausted": True, "error": "quota_429_no_billing: Routing image gen to Gemini Ultra web chat instead of billed API key."}
                last_err = f"{mdl} {scrub_secrets(err_msg)[:160]}"
                if he.code == 401:
                    auth_failed = True
                break
            except Exception as exc:
                last_err = f"{mdl}: {scrub_secrets(str(exc))[:160]}"
                break
        if g_imgs:
            return {"ok": True, "images": g_imgs, "count": len(g_imgs), "cat": cat, "model": mdl, "usedStyleRef": bool(style_ref_b64), "usedGuide": bool(guide_b64)}
        if auth_failed:
            break
    return {"ok": False, "error": last_err}

def run_gemini_proxy(body):
    b = body if isinstance(body, dict) else {}
    raw_model = re.sub(r"^models/", "", str(b.get("model") or "gemini-2.5-flash").strip())
    model_id = re.sub(r"[^a-zA-Z0-9._-]", "", raw_model) or "gemini-2.5-flash"
    api_key = str(b.get("apiKey") or "").strip()
    payload = b.get("payload") if isinstance(b.get("payload"), dict) else {}
    if not api_key:
        return {"ok": True, "gemini_ok": False, "gemini_status": 400, "error": "Missing Gemini API key"}
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model_id)}:generateContent"
    raw_req = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=raw_req, headers={"Content-Type": "application/json", "x-goog-api-key": api_key}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=52.0) as resp:
            raw_out = resp.read().decode("utf-8", errors="replace")
            return {"ok": True, "gemini_ok": True, "gemini_status": resp.status, "data": json.loads(raw_out) if raw_out.strip() else {}}
    except urllib.error.HTTPError as he:
        err_txt = f"HTTP {he.code}"
        try:
            err_raw = he.read().decode("utf-8", errors="replace")
            try:
                err_json = json.loads(err_raw)
                err_obj = err_json.get("error") if isinstance(err_json, dict) else None
                if isinstance(err_obj, dict) and err_obj.get("message"):
                    err_txt = str(err_obj.get("message"))
                elif isinstance(err_obj, str) and err_obj.strip():
                    err_txt = err_obj.strip()
                elif err_raw.strip():
                    err_txt = f"HTTP {he.code}: {err_raw.strip()[:240]}"
            except Exception:
                if err_raw.strip():
                    err_txt = f"HTTP {he.code}: {err_raw.strip()[:240]}"
        except Exception:
            pass
        finally:
            try:
                he.close()
            except Exception:
                pass
        return {"ok": True, "gemini_ok": False, "gemini_status": he.code, "error": scrub_secrets(err_txt)[:400]}
    except Exception as exc:
        return {"ok": True, "gemini_ok": False, "gemini_status": 502, "error": scrub_secrets(str(exc))[:400]}

def _find_git_bin():
    env_path = build_child_env().get("PATH", "")
    found = shutil.which("git", path=env_path)
    if found:
        return found
    for cand in ("/usr/bin/git", "/usr/local/bin/git", "/opt/homebrew/bin/git", "/bin/git", os.path.expanduser("~/.local/bin/git"), r"C:\Program Files\Git\cmd\git.exe"):
        if os.path.isfile(cand):
            return cand
    return ""

def _github_sync_cfg_path():
    os.makedirs(IPC_DIR, exist_ok=True)
    return os.path.join(IPC_DIR, "github_sync.json")

def _load_github_sync_cfg():
    p = _github_sync_cfg_path()
    if not os.path.isfile(p):
        return {}
    try:
        with open(p, "r", encoding="utf-8", errors="replace") as f:
            d = json.load(f)
            return d if isinstance(d, dict) else {}
    except Exception:
        return {}

def _save_github_sync_cfg(cfg):
    atomic_write_bytes(_github_sync_cfg_path(), json.dumps(cfg, indent=2).encode("utf-8"))

def _parse_github_repo(raw_val):
    s = str(raw_val or "").strip()
    m_md = re.search(r"https?://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)", s)
    if m_md:
        s = m_md.group(1)
    else:
        m_ssh = re.search(r"github\.com[:/]([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)", s)
        if m_ssh:
            s = m_ssh.group(1)
    s = re.sub(r"\.git$", "", s.strip().strip("/"))
    return s if re.match(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", s) else ""

def _gh_api_req(method, path, token, payload=None, timeout=30):
    url = "https://api.github.com" + path
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {
        "Authorization": "Bearer " + token,
        "Accept": "application/vnd.github+json",
        "User-Agent": "RuneStone-Hans-Daemon",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if data is not None:
        headers["Content-Type"] = "application/json"
    for attempt in range(5):
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                return True, resp.status, (json.loads(raw) if raw else {}), ""
        except urllib.error.HTTPError as he:
            err_txt = ""
            try:
                err_txt = he.read().decode("utf-8", errors="replace")
            except Exception:
                pass
            clean_err = scrub_secrets(err_txt or str(he))[:400]
            is_rl = he.code in (429, 502, 503) or (he.code == 403 and bool(re.search(r"secondary rate|rate limit|abuse", clean_err, re.IGNORECASE)))
            if is_rl and attempt < 4:
                hdrs = he.headers or {}
                try:
                    ra = float(hdrs.get("Retry-After") or 0)
                except Exception:
                    ra = 0.0
                reset_wait = 0.0
                if str(hdrs.get("X-RateLimit-Remaining") or "") == "0":
                    try:
                        reset_wait = max(0.0, float(hdrs.get("X-RateLimit-Reset") or 0) - time.time())
                    except Exception:
                        reset_wait = 0.0
                time.sleep(min(65.0, max(ra, reset_wait, 2.5 * (2 ** attempt))))
                continue
            return False, he.code, {}, clean_err
        except Exception as exc:
            return False, 0, {}, scrub_secrets(str(exc))[:400]
    return False, 429, {}, "GitHub rate limit retry budget exhausted."

def _github_api_push(gh_cfg, commit_msg, only_files=None):
    repo = _parse_github_repo(gh_cfg.get("repo", ""))
    branch = re.sub(r"[^a-zA-Z0-9._/-]", "", str(gh_cfg.get("branch") or "main").strip()).lstrip("-") or "main"
    token = str(gh_cfg.get("token") or "").strip()
    if not repo or not token:
        return {"ok": False, "error": "GitHub API sync not configured. Run: /git-setup chestnutboarding/runestone <YOUR_GITHUB_TOKEN>"}
    ok, st, ref_data, err = _gh_api_req("GET", f"/repos/{repo}/git/ref/heads/{urllib.parse.quote(branch, safe='')}", token)
    if not ok:
        return {"ok": False, "error": f"GitHub ref lookup failed ({st}): {err}"}
    head_sha = str((ref_data.get("object") or {}).get("sha") or "")
    ok, st, c_data, err = _gh_api_req("GET", f"/repos/{repo}/git/commits/{head_sha}", token)
    if not ok:
        return {"ok": False, "error": f"GitHub commit lookup failed ({st}): {err}"}
    base_tree_sha = str((c_data.get("tree") or {}).get("sha") or "")
    ok, st, t_data, err = _gh_api_req("GET", f"/repos/{repo}/git/trees/{base_tree_sha}?recursive=1", token, timeout=45)
    if not ok:
        return {"ok": False, "error": f"GitHub tree lookup failed ({st}): {err}"}
    remote_shas = {it["path"]: it["sha"] for it in (t_data.get("tree") or []) if it.get("type") == "blob" and it.get("path")}
    skip_dirs = {".git", ".ide_backups", ".hans_ipc", "node_modules", "__pycache__", ".venv", "venv", "env", ".vscode", ".idea", ".pytest_cache", "logs", "tmp"}
    skip_files = {".hans_local_config.json", ".hans_vision_latest.jpg", "HANS_ANTIGRAVITY_TASK.md", "github_sync.json", ".env", ".DS_Store", "Thumbs.db"}
    skip_exts = (".bak", ".pyc", ".pyo", ".log", ".sqlite", ".sqlite3", ".db", ".pem", ".key", ".p12", ".pfx", ".zip", ".tar", ".gz")
    allow_set = set(only_files) if only_files else None
    changed = []
    for root, dirs, fnames in os.walk(WORKSPACE_DIR):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        for fn in fnames:
            if fn in skip_files or fn.startswith(".env.") or fn.lower().endswith(skip_exts):
                continue
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, WORKSPACE_DIR).replace("\\", "/")
            if allow_set is not None and rel not in allow_set:
                continue
            try:
                if os.path.getsize(full) > 25 * 1024 * 1024:
                    continue
                with open(full, "rb") as rf:
                    raw = rf.read()
            except Exception:
                continue
            local_sha = hashlib.sha1(f"blob {len(raw)}\0".encode("utf-8") + raw).hexdigest()
            if remote_shas.get(rel) != local_sha:
                changed.append((rel, raw))
    if not changed:
        return {"ok": True, "action": "commit_push", "mode": "github_api", "repo": repo, "branch": branch, "committed": False, "message": f"Already up to date on GitHub ({repo}@{branch})."}
    tree_entries = []
    skipped_secrets = []
    for idx, (rel, raw) in enumerate(changed):
        if idx > 0 and len(changed) > 3:
            time.sleep(0.15)
        ok, st, b_data, err = _gh_api_req("POST", f"/repos/{repo}/git/blobs", token, {"content": base64.b64encode(raw).decode("ascii"), "encoding": "base64"}, timeout=45)
        if not ok or not b_data.get("sha"):
            if st == 422 and re.search(r"secret detected|repository rule violations|push protection", str(err or ""), re.IGNORECASE):
                skipped_secrets.append(rel)
                continue
            return {"ok": False, "error": f"GitHub blob upload failed for {rel} ({st}): {err}"}
        tree_entries.append({"path": rel, "mode": "100644", "type": "blob", "sha": b_data["sha"]})
    if not tree_entries:
        return {"ok": False, "error": f"GitHub Push Protection blocked all changed file(s) due to detected secrets: {', '.join(skipped_secrets[:10])}"}
    ok, st, nt_data, err = _gh_api_req("POST", f"/repos/{repo}/git/trees", token, {"base_tree": base_tree_sha, "tree": tree_entries}, timeout=45)
    if not ok or not nt_data.get("sha"):
        return {"ok": False, "error": f"GitHub tree creation failed ({st}): {err}"}
    ok, st, nc_data, err = _gh_api_req("POST", f"/repos/{repo}/git/commits", token, {"message": commit_msg, "tree": nt_data["sha"], "parents": [head_sha]}, timeout=30)
    if not ok or not nc_data.get("sha"):
        return {"ok": False, "error": f"GitHub commit creation failed ({st}): {err}"}
    ok, st, _, err = _gh_api_req("PATCH", f"/repos/{repo}/git/refs/heads/{urllib.parse.quote(branch, safe='')}", token, {"sha": nc_data["sha"], "force": False}, timeout=30)
    if not ok:
        return {"ok": False, "error": f"GitHub ref update failed ({st}): {err}"}
    skip_note = f" (skipped {len(skipped_secrets)} secret-flagged file(s): {', '.join(skipped_secrets[:5])})" if skipped_secrets else ""
    return {"ok": True, "action": "commit_push", "mode": "github_api", "repo": repo, "branch": branch, "committed": True, "files_pushed": len(tree_entries), "skipped_secrets": skipped_secrets, "commit": nc_data["sha"][:7], "message": f"Pushed {len(tree_entries)} file(s) to {repo}@{branch} ({nc_data['sha'][:7]}){skip_note}."}

def _run_git_cmd(args, timeout=25):
    git_bin = _find_git_bin()
    if not git_bin:
        return {"ok": False, "rc": -1, "stdout": "", "stderr": "git binary not installed in PATH"}
    try:
        proc = subprocess.run([git_bin, *args], cwd=WORKSPACE_DIR, env=build_child_env(), capture_output=True, text=True, timeout=timeout)
        return {"ok": proc.returncode == 0, "rc": proc.returncode, "stdout": scrub_secrets((proc.stdout or "").strip()), "stderr": scrub_secrets((proc.stderr or "").strip())}
    except Exception as exc:
        return {"ok": False, "rc": -1, "stdout": "", "stderr": scrub_secrets(str(exc))}

def _ensure_safe_gitignore():
    gi_path = os.path.join(WORKSPACE_DIR, ".gitignore")
    must_have = [".ide_backups/", ".hans_ipc/", ".hans_local_config.json", ".hans_vision_latest.jpg", "HANS_ANTIGRAVITY_TASK.md", "__pycache__/", "*.bak", ".env"]
    existing = []
    if os.path.isfile(gi_path):
        try:
            with open(gi_path, "r", encoding="utf-8", errors="replace") as _gf:
                existing = _gf.read().splitlines()
        except Exception: existing = []
    norm_set = {ln.strip() for ln in existing if ln.strip()}
    added = [p for p in must_have if p not in norm_set]
    if added:
        new_txt = ("\n".join(existing).rstrip() + ("\n" if existing else "") + "\n".join(added) + "\n")
        atomic_write_bytes(gi_path, new_txt.encode("utf-8"))

def get_git_status():
    inside = _run_git_cmd(["rev-parse", "--is-inside-work-tree"], timeout=8)
    if not inside["ok"] or inside["stdout"].lower() != "true":
        return {"ok": True, "is_repo": False, "branch": "", "remote": "", "changes": [], "last_commit": "", "error": inside["stderr"]}
    br = _run_git_cmd(["branch", "--show-current"], timeout=8)
    rem = _run_git_cmd(["remote", "get-url", "origin"], timeout=8)
    st = _run_git_cmd(["status", "--porcelain"], timeout=10)
    lg = _run_git_cmd(["log", "-1", "--oneline"], timeout=8)
    changes = [ln for ln in (st["stdout"].splitlines() if st["stdout"] else []) if ln.strip()]
    return {"ok": True, "is_repo": True, "branch": br["stdout"] or "main", "remote": rem["stdout"] if rem["ok"] else "", "changes": changes[:120], "change_count": len(changes), "last_commit": lg["stdout"] if lg["ok"] else ""}

def run_git_sync(body):
    b = body if isinstance(body, dict) else {}
    action = str(b.get("action") or "commit_push").strip().lower()
    if action not in ("setup", "diff", "pull", "commit", "commit_push", "push"):
        return {"ok": False, "blocked": True, "error": f"Unknown git action: {action}"}
    if action not in ("setup", "diff", "pull", "commit") and not bool(b.get("allow_github_push", False)):
        return {"ok": False, "blocked": True, "error": "GitHub push blocked: tick the ☁️ GitHub checkbox in Hans Side Panel and explicitly request a push."}
    _ensure_safe_gitignore()
    st0 = get_git_status()
    branch = re.sub(r"[^a-zA-Z0-9._/-]", "", str(b.get("branch") or st0.get("branch") or "main").strip()).lstrip("-") or "main"
    gh_cfg = _load_github_sync_cfg()
    rem_url = str(b.get("remote_url") or b.get("repo") or "").strip()
    parsed_repo = _parse_github_repo(rem_url)
    tok = str(b.get("github_token") or b.get("token") or "").strip()
    if parsed_repo:
        gh_cfg["repo"] = parsed_repo
    elif tok and not gh_cfg.get("repo"):
        gh_cfg["repo"] = "chestnutboarding/runestone"
    if tok:
        gh_cfg["token"] = tok
    if branch and (parsed_repo or tok or action == "setup"):
        gh_cfg["branch"] = branch
    if parsed_repo or tok:
        _save_github_sync_cfg(gh_cfg)
    files = b.get("files") if isinstance(b.get("files"), list) else []
    clean_files = [str(f).strip().lstrip("/") for f in files if str(f).strip()]
    msg = str(b.get("message") or ("RuneStone IDE sync " + datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"))).strip()[:240]
    has_gh_api = bool(gh_cfg.get("repo") and gh_cfg.get("token"))
    if action == "setup":
        if _find_git_bin():
            if not st0.get("is_repo"):
                ir = _run_git_cmd(["init", "-b", branch])
                if not ir["ok"] and not has_gh_api: return {"ok": False, "error": ir["stderr"] or "git init failed"}
            if rem_url or gh_cfg.get("repo"):
                clean_url = f"https://github.com/{parsed_repo or gh_cfg.get('repo')}.git" if (parsed_repo or gh_cfg.get("repo")) else rem_url
                has_rem = _run_git_cmd(["remote", "get-url", "origin"])
                rr = _run_git_cmd(["remote", "set-url" if has_rem["ok"] else "add", "origin", clean_url])
                if not rr["ok"] and not has_gh_api: return {"ok": False, "error": rr["stderr"] or "git remote failed"}
            if b.get("user_name"): _run_git_cmd(["config", "user.name", str(b["user_name"]).strip()])
            if b.get("user_email"): _run_git_cmd(["config", "user.email", str(b["user_email"]).strip()])
            return {"ok": True, "action": "setup", "mode": "github_api" if has_gh_api else "git_cli", "repo": gh_cfg.get("repo", ""), "branch": gh_cfg.get("branch", branch), "has_token": bool(gh_cfg.get("token")), "status": get_git_status()}
        if not has_gh_api:
            return {"ok": False, "error": "git CLI is not installed. Run /git-setup chestnutboarding/runestone <YOUR_GITHUB_TOKEN> to enable direct GitHub API push."}
        return {"ok": True, "action": "setup", "mode": "github_api", "repo": gh_cfg["repo"], "branch": gh_cfg.get("branch", "main"), "has_token": True, "message": f"GitHub API push ready for {gh_cfg['repo']}@{gh_cfg.get('branch', 'main')}."}
    if action in ("commit_push", "push") and has_gh_api and (bool(b.get("prefer_github_api")) or not st0.get("is_repo")):
        return _github_api_push(gh_cfg, msg, clean_files or None)
    if not st0.get("is_repo"):
        if not _find_git_bin():
            return {"ok": False, "error": "git CLI is not installed. Run /git-setup chestnutboarding/runestone <YOUR_GITHUB_TOKEN> first, then /push."}
        return {"ok": False, "error": "Workspace is not a git repo yet. Run /git-setup chestnutboarding/runestone <YOUR_GITHUB_TOKEN> first."}
    if action == "diff":
        ds = _run_git_cmd(["diff", "--stat"], timeout=12)
        df = _run_git_cmd(["diff"], timeout=15)
        return {"ok": True, "action": "diff", "stat": ds["stdout"], "diff": df["stdout"][:8000]}
    if action == "pull":
        pr = _run_git_cmd(["pull", "--rebase", "origin", branch], timeout=35)
        if not pr["ok"] and re.search(r"conflict|could not apply|rebase", (pr["stdout"] + " " + pr["stderr"]), re.IGNORECASE):
            _run_git_cmd(["rebase", "--abort"], timeout=10)
        return {"ok": pr["ok"], "action": "pull", "output": pr["stdout"] or pr["stderr"], "status": get_git_status()}
    add_args = ["add", "--", *clean_files] if clean_files else ["add", "-A"]
    ar = _run_git_cmd(add_args, timeout=15)
    if not ar["ok"]:
        if action in ("commit_push", "push") and has_gh_api:
            return _github_api_push(gh_cfg, msg, clean_files or None)
        return {"ok": False, "error": ar["stderr"] or "git add failed"}
    cr = _run_git_cmd(["commit", "-m", msg], timeout=20)
    nothing_to_commit = (not cr["ok"]) and ("nothing to commit" in (cr["stdout"] + cr["stderr"]).lower())
    if not cr["ok"] and not nothing_to_commit:
        if action in ("commit_push", "push") and has_gh_api:
            return _github_api_push(gh_cfg, msg, clean_files or None)
        return {"ok": False, "error": cr["stderr"] or cr["stdout"] or "git commit failed"}
    if action == "commit":
        return {"ok": True, "action": "commit", "committed": not nothing_to_commit, "output": cr["stdout"] or cr["stderr"], "status": get_git_status()}
    if not st0.get("remote"):
        if has_gh_api:
            return _github_api_push(gh_cfg, msg, clean_files or None)
        return {"ok": False, "committed": not nothing_to_commit, "error": "Committed locally, but no GitHub 'origin' remote is configured."}
    ps = _run_git_cmd(["push", "-u", "origin", branch], timeout=45)
    if not ps["ok"] and bool(b.get("pull_rebase", True)) and re.search(r"rejected|non-fast-forward|fetch first", ps["stderr"], re.IGNORECASE):
        pl = _run_git_cmd(["pull", "--rebase", "origin", branch], timeout=35)
        if pl["ok"]:
            ps = _run_git_cmd(["push", "-u", "origin", branch], timeout=45)
        else:
            _run_git_cmd(["rebase", "--abort"], timeout=10)
            return {"ok": False, "action": "commit_push", "branch": branch, "committed": not nothing_to_commit, "output": (cr["stdout"] + "\n" + (pl["stdout"] or pl["stderr"])).strip(), "error": "Rebase conflict aborted cleanly: " + (pl["stderr"] or pl["stdout"] or "pull --rebase failed"), "status": get_git_status()}
    if not ps["ok"] and has_gh_api:
        return _github_api_push(gh_cfg, msg, clean_files or None)
    return {"ok": ps["ok"], "action": "commit_push", "branch": branch, "committed": not nothing_to_commit, "output": (cr["stdout"] + "\n" + (ps["stdout"] or ps["stderr"])).strip(), "error": "" if ps["ok"] else (ps["stderr"] or "git push failed"), "status": get_git_status()}

_LAST_IPC_TICK_TS = time.time()
BOOT_SHA1 = ""
BOUND_EXTRA_PORTS = []
EXTRA_SERVERS = []
_EXEC_LOCK = threading.Lock()

def _write_heartbeat_file():
    global _LAST_IPC_TICK_TS
    _LAST_IPC_TICK_TS = time.time()
    hb_path = os.path.join(IPC_DIR, "heartbeat.json")
    raw = json.dumps(_build_ping_payload()).encode("utf-8")
    os.makedirs(IPC_DIR, exist_ok=True)
    try:
        atomic_write_bytes(hb_path, raw)
    except Exception:
        with open(hb_path, "wb") as _hf:
            _hf.write(raw)

def _ensure_watchdog_running():
    if os.environ.get("HANS_NO_AUTO_WATCHDOG") == "1":
        return
    import signal as _sig
    wd_path = os.path.join(os.path.dirname(SELF_PATH), "hans_watchdog.py")
    if not os.path.isfile(wd_path):
        return
    wd_pid_fp = os.path.join(IPC_DIR, "watchdog.pid")
    wd_sha_fp = os.path.join(IPC_DIR, "watchdog.sha1")
    try:
        disk_sha = hashlib.sha1(open(wd_path, "rb").read()).hexdigest()
    except Exception:
        disk_sha = ""
    live_sha = ""
    if os.path.isfile(wd_sha_fp):
        try:
            live_sha = open(wd_sha_fp, "r", encoding="utf-8").read().strip()
        except Exception:
            live_sha = ""
    wd_alive, wpid = False, 0
    if os.path.isfile(wd_pid_fp):
        try:
            wpid = int(open(wd_pid_fp, "r", encoding="utf-8").read().strip())
            os.kill(wpid, 0)
            if os.path.isdir("/proc"):
                wd_alive = "hans_watchdog.py" in open(f"/proc/{wpid}/cmdline", "rb").read().decode("utf-8", errors="ignore")
            else:
                wd_alive = True
        except Exception:
            wd_alive = False
    if wd_alive and disk_sha and live_sha != disk_sha and wpid > 0:
        try:
            os.kill(wpid, _sig.SIGTERM)
            for _ in range(10):
                time.sleep(0.15)
                try:
                    os.kill(wpid, 0)
                except OSError:
                    break
            else:
                os.kill(wpid, _sig.SIGKILL)
                time.sleep(0.15)
        except Exception:
            pass
        try:
            if os.path.isfile(wd_pid_fp):
                os.unlink(wd_pid_fp)
        except Exception:
            pass
        wd_alive = False
    if not wd_alive:
        try:
            wd_kw = {"cwd": WORKSPACE_DIR, "stdin": subprocess.DEVNULL, "stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, "close_fds": True}
            if os.name == "nt":
                wd_kw["creationflags"] = 0x00000008 | 0x00000200
            else:
                wd_kw["start_new_session"] = True
            subprocess.Popen([sys.executable, wd_path], **wd_kw)
        except Exception:
            pass

def _build_ping_payload():
    caps = dict(AGY_CAPABILITIES)
    if not caps.get("checked") and not AGY_LOCK.locked():
        threading.Thread(target=inspect_agy_cli, daemon=True).start()
    if (time.time() - _BACKUP_COUNT_CACHE["ts"]) >= 30.0:
        threading.Thread(target=_fast_backup_count, daemon=True).start()
    with JOBS_LOCK: running_cnt = sum(1 for j in JOBS.values() if j.get("status") == "running")
    with BRIDGE_LOCK: br = dict(BRIDGE_STATE)
    return {
        "ok": True, "ts_ms": int(time.time() * 1000), "service": "hans_agy_daemon", "version": 3, "subversion": "3.6",
        "pid": os.getpid(), "boot_sha1": BOOT_SHA1, "reloading": RELOAD_REQUESTED.is_set(),
        "ipc_age_sec": round(max(0.0, time.time() - _LAST_IPC_TICK_TS), 2), "extra_ports": list(BOUND_EXTRA_PORTS),
        "port": PORT, "workspace": WORKSPACE_DIR, "timeout_sec": WORKER_TIMEOUT_SEC, "agy_found": bool(caps.get("bin")),
        "agy_path": caps.get("bin") or "", "agy_mode": caps.get("mode") or "auto", "agy_qa_models": caps.get("qa_models") or [],
        "running_jobs": running_cnt, "discord_bridge_online": bool(br.get("online")), "discord_bridge_url": br.get("url", ""),
        "discord_bridge_transport": br.get("transport", "http"), "backups_count": _BACKUP_COUNT_CACHE["count"],
        "capabilities": ["files", "write", "binary_write", "delete_tilesets", "layer_folders", "assets_inventory", "read_binary", "ask", "hans", "receipt", "command", "hot_reload", "backups", "rollback", "discord_bridge", "file_ipc", "git"],
    }

def _dispatch_ipc_request(method, endpoint, body):
    parsed = urllib.parse.urlparse(str(endpoint or "/ping"))
    path, qs, b = parsed.path, urllib.parse.parse_qs(parsed.query), (body if isinstance(body, dict) else {})
    if path == "/ping": return _build_ping_payload()
    if path == "/files": return {"ok": True, "workspaceName": os.path.basename(WORKSPACE_DIR) or "RuneStone", "files": read_all_workspace_files()}
    if path == "/assets_inventory": return read_assets_inventory()
    if path == "/read_binary":
        res = read_workspace_binary_file((qs.get("path") or [""])[0].strip())
        return {k: v for k, v in res.items() if k != "status"}
    if path == "/backups": return {"ok": True, "backups": list_file_backups((qs.get("filename") or [""])[0].strip())}
    if path == "/discord/status":
        with BRIDGE_LOCK: return {"ok": True, **dict(BRIDGE_STATE)}
    if path == "/discord/context":
        q_str = f"?{parsed.query}" if parsed.query else ""
        return bridge_http_request("GET", f"/api/discord/context{q_str}", timeout=12.0)
    if path == "/status":
        jid = (qs.get("job_id") or [b.get("job_id") or ""])[0].strip()
        with JOBS_LOCK: job = dict(JOBS.get(jid) or {})
        return {"ok": True, **job} if job else {"ok": False, "status": "not_found", "error": "Unknown job_id"}
    if path == "/receipt":
        if str(method).upper() == "POST":
            with RECEIPT_LOCK:
                RECEIPT_STATE["receipt"], RECEIPT_STATE["status"], RECEIPT_STATE["updated_at"] = scrub_secrets(b.get("receipt") or ""), str(b.get("status") or "UNKNOWN")[:60], time.time()
            return {"ok": True}
        with RECEIPT_LOCK: return {"ok": True, **RECEIPT_STATE}
    if path == "/knowledge":
        k_path = os.path.join(IPC_DIR, "hans_knowledge.json")
        def _load_k():
            try:
                if os.path.isfile(k_path):
                    with open(k_path, "r", encoding="utf-8") as _kf:
                        d = json.load(_kf)
                    if isinstance(d, dict):
                        return {
                            "version": 2,
                            "updated_at": int(d.get("updated_at") or 0),
                            "lessons": d.get("lessons") if isinstance(d.get("lessons"), list) else [],
                            "hotspots": d.get("hotspots") if isinstance(d.get("hotspots"), dict) else {},
                            "milestones": d.get("milestones") if isinstance(d.get("milestones"), list) else [],
                            "pendingFailures": d.get("pendingFailures") if isinstance(d.get("pendingFailures"), dict) else {},
                            "efficiency": d.get("efficiency") if isinstance(d.get("efficiency"), dict) else {},
                            "opportunities": d.get("opportunities") if isinstance(d.get("opportunities"), list) else [],
                            "activePlan": d.get("activePlan") if isinstance(d.get("activePlan"), list) else [],
                            "planState": d.get("planState") if isinstance(d.get("planState"), dict) else {},
                        }
            except Exception:
                pass
            return {"version": 2, "updated_at": 0, "lessons": [], "hotspots": {}, "milestones": [], "pendingFailures": {}, "efficiency": {}, "opportunities": [], "activePlan": [], "planState": {}}
        def _safe_int(val, default=0):
            try:
                return int(val) if val is not None and val != "" else default
            except (ValueError, TypeError):
                return default
        with RECEIPT_LOCK:
            data = _load_k()
            if str(method).upper() == "POST":
                ktype = str(b.get("type") or "lesson").strip().lower()
                files = [str(f).replace("\\", "/").strip() for f in (b.get("files") if isinstance(b.get("files"), list) else []) if str(f).strip()][:12]
                txt = scrub_secrets(str(b.get("text") or b.get("summary") or "")).strip()[:520]
                tag = str(b.get("tag") or ktype or "note").strip()[:24]
                ts_s = time.strftime("%Y-%m-%dT%H:%M", time.gmtime())
                if ktype == "plan":
                    raw_plan = b.get("activePlan") if isinstance(b.get("activePlan"), list) else []
                    data["activePlan"] = [scrub_secrets(str(x)).strip() for x in raw_plan if str(x).strip()]
                    ps = b.get("planState") if isinstance(b.get("planState"), dict) else {}
                    data["planState"] = {
                        "originalDirective": scrub_secrets(str(ps.get("originalDirective") or ps.get("masterGoal") or "")).strip()[:4000],
                        "masterGoal": scrub_secrets(str(ps.get("masterGoal") or "")).strip()[:1600],
                        "orderedSteps": [scrub_secrets(str(x)).strip() for x in (ps.get("orderedSteps") or data["activePlan"]) if str(x).strip()],
                        "completedSteps": [scrub_secrets(str(x)).strip() for x in (ps.get("completedSteps") or []) if str(x).strip()],
                        "activeBlockers": [scrub_secrets(str(x)).strip() for x in (ps.get("activeBlockers") or []) if str(x).strip()],
                        "activeFiles": [str(f).replace("\\", "/").strip() for f in (ps.get("activeFiles") or files) if str(f).strip()],
                        "handoffCount": max(0, _safe_int(ps.get("handoffCount"), 0)),
                        "passNumber": max(1, _safe_int(ps.get("passNumber"), 1)),
                        "verifiedFindings": [scrub_secrets(str(x)).strip()[:180] for x in (ps.get("verifiedFindings") or []) if str(x).strip()][-10:],
                        "updatedAt": _safe_int(ps.get("updatedAt"), int(time.time() * 1000)),
                        "updatedIso": ts_s,
                    }
                elif ktype == "milestone" and txt:
                    data["milestones"] = [m for m in data["milestones"] if str(m.get("summary") or "") != txt][-59:]
                    data["milestones"].append({"ts": ts_s, "files": files, "summary": txt})
                elif txt:
                    data["lessons"] = [l for l in data["lessons"] if str(l.get("text") or "") != txt][-59:]
                    data["lessons"].append({"ts": ts_s, "tag": tag, "files": files, "text": txt})
                    if tag in ("rollback", "dryrun", "regression", "error", "static_gate", "qa_fail", "selftest"):
                        for fp in files:
                            data["hotspots"][fp] = _safe_int(data["hotspots"].get(fp), 0) + 1
                if isinstance(b.get("pendingFailures"), dict):
                    data["pendingFailures"] = {str(fk): fv for fk, fv in b["pendingFailures"].items() if isinstance(fv, dict)}
                if isinstance(b.get("opportunities"), list):
                    data["opportunities"] = [op for op in b["opportunities"] if isinstance(op, dict)][-12:]
                if isinstance(b.get("efficiency"), dict):
                    cur_eff = data["efficiency"] if isinstance(data.get("efficiency"), dict) else {}
                    in_eff = b["efficiency"]
                    merged_eff = dict(cur_eff)
                    for ek in ("patchAttempts", "firstTryPasses", "dryrunRejects", "rollbacks", "stallRecoveries", "nudgeRecoveries", "rollovers"):
                        merged_eff[ek] = max(_safe_int(cur_eff.get(ek), 0), _safe_int(in_eff.get(ek), 0))
                    rc_cur = cur_eff.get("rejectCauses") if isinstance(cur_eff.get("rejectCauses"), dict) else {}
                    rc_in = in_eff.get("rejectCauses") if isinstance(in_eff.get("rejectCauses"), dict) else {}
                    merged_rc = dict(rc_cur)
                    for ck in set(rc_cur.keys()) | set(rc_in.keys()):
                        merged_rc[str(ck)] = max(_safe_int(rc_cur.get(ck), 0), _safe_int(rc_in.get(ck), 0))
                    merged_eff["rejectCauses"] = merged_rc
                    data["efficiency"] = merged_eff
                data["updated_at"] = int(time.time())
                try:
                    os.makedirs(IPC_DIR, exist_ok=True)
                    atomic_write_bytes(k_path, json.dumps(data, indent=2).encode("utf-8"))
                except Exception as exc:
                    return {"ok": False, "error": f"Knowledge write failed: {scrub_secrets(str(exc))[:180]}"}
            return {"ok": True, "knowledge": data}
    if path == "/cancel": return {"ok": True, "cancelled_jobs": cancel_running_jobs()}
    if path == "/reload": return request_daemon_reload(force_cancel=bool(b.get("force_cancel", True)))
    if path == "/ide_error":
        err_txt = scrub_secrets(b.get("error") or b.get("message") or "").strip()
        if err_txt:
            with IDE_ERRORS_LOCK:
                IDE_ERRORS.append({"ts": int(time.time()), "source": str(b.get("source") or "ide")[:30], "error": err_txt[:600]})
                if len(IDE_ERRORS) > 40: del IDE_ERRORS[:-40]
        return {"ok": True}
    if path == "/rollback": return rollback_workspace_file(b.get("filename", ""), b.get("backup_id", ""), b.get("steps_back", 1))
    if path == "/ask":
        qp = str(b.get("prompt") or "").strip()
        if not qp: return {"ok": False, "error": "Missing prompt"}
        res = run_readonly_agy_ask(qp, b.get("conversation") or "", b.get("systemContext") or "")
        return {k: v for k, v in res.items() if k != "status"}
    if path == "/hans":
        instr = scrub_secrets(b.get("instruction") or "").strip()
        return launch_hans_job(instr, target=b.get("target") if isinstance(b.get("target"), dict) else None, b64_img=str(b.get("screenshotBase64") or "").strip(), tab_ctx=b.get("tabContext") if isinstance(b.get("tabContext"), dict) else None, is_clean_task=bool(b.get("isCleanTask")), replace_running=bool(b.get("replaceRunning"))) if instr else {"ok": False, "error": "Missing instruction"}
    if path == "/discord/ask": return bridge_http_request("POST", "/api/game/ask", b, timeout=45.0)
    if path == "/discord/action": return bridge_http_request("POST", "/api/discord/action", b, timeout=15.0)
    if path == "/discord/ingest": return bridge_http_request("POST", "/api/ingest", b, timeout=12.0)
    if path == "/validate_py":
        v_files = b.get("files") if isinstance(b.get("files"), dict) else {}
        for rel, content in v_files.items():
            norm_rel = str(rel or "").replace("\\", "/").lstrip("/")
            if norm_rel.lower().endswith(".py") and isinstance(content, str):
                try:
                    compile(content, norm_rel, "exec")
                except (SyntaxError, ValueError) as se:
                    lno = getattr(se, "lineno", 0) or 0
                    msg = getattr(se, "msg", str(se))
                    return {"ok": False, "error": f"PYTHON SYNTAX ERROR in {norm_rel}:L{lno}: {msg}"}
        return {"ok": True}
    if path == "/desktop/status":
        try:
            import hans_desktop_agent
            return hans_desktop_agent.get_desktop_status()
        except Exception as exc:
            return {"ok": False, "error": f"desktop_agent unavailable: {exc}"}
    if path == "/desktop/action":
        try:
            import hans_desktop_agent
            _da_payload = dict(b.get("params")) if isinstance(b.get("params"), dict) else dict(b or {})
            if b.get("action") and not _da_payload.get("action"):
                _da_payload["action"] = b.get("action")
            return hans_desktop_agent.execute_desktop_action(_da_payload)
        except Exception as exc:
            return {"ok": False, "error": f"desktop_action failed: {exc}"}
    if path == "/write":
        written, deleted = [], []
        files = b.get("files") if isinstance(b.get("files"), dict) else {}
        bin_files = b.get("binary_files") if isinstance(b.get("binary_files"), dict) else {}
        del_files = b.get("delete_files") if isinstance(b.get("delete_files"), list) else []
        if not files and not bin_files and not del_files:
            return {"ok": False, "error": "Missing files"}
        staged_text, staged_bin, staged_del = [], [], []
        for rel, content in files.items():
            fp = resolve_safe_workspace_path(rel)
            if not fp or not isinstance(content, str): return {"ok": False, "error": f"Blocked unsafe path: {rel}"}
            norm_rel = str(rel).replace("\\", "/").lstrip("/")
            if norm_rel.lower().endswith(".py"):
                try:
                    compile(content, norm_rel, "exec")
                except (SyntaxError, ValueError) as se:
                    lno = getattr(se, "lineno", 0) or 0
                    msg = getattr(se, "msg", str(se))
                    return {"ok": False, "error": f"PYTHON SYNTAX ERROR in {norm_rel}:L{lno}: {msg}"}
            staged_text.append((rel, fp, content.encode("utf-8"), norm_rel))
        for rel, b64 in bin_files.items():
            fp = resolve_safe_workspace_path(rel)
            if not fp or not isinstance(b64, str): return {"ok": False, "error": f"Blocked unsafe binary path: {rel}"}
            try:
                raw_bytes = base64.b64decode(re.sub(r"^data:[^;]+;base64,", "", b64.strip()))
            except Exception:
                return {"ok": False, "error": f"Invalid base64 payload: {rel}"}
            staged_bin.append((fp, raw_bytes, str(rel).replace("\\", "/").lstrip("/")))
        for rel in del_files:
            clean_rel = str(rel or "").strip().replace("\\", "/").lstrip("/")
            fp = resolve_safe_workspace_path(clean_rel)
            if not fp or not clean_rel.startswith("assets/tilesets/"): return {"ok": False, "error": f"Blocked unsafe delete path: {rel}"}
            staged_del.append((fp, clean_rel))
        with WRITE_LOCK:
            for rel, fp, raw_bytes, norm_rel in staged_text:
                if os.path.isfile(fp): save_file_backup(rel, reason="prewrite")
                atomic_write_bytes(fp, raw_bytes)
                written.append(norm_rel)
            for fp, raw_bytes, norm_rel in staged_bin:
                atomic_write_bytes(fp, raw_bytes)
                written.append(norm_rel)
            for fp, clean_rel in staged_del:
                if os.path.isfile(fp):
                    os.remove(fp)
                    deleted.append(clean_rel)
            if any(p.startswith("assets/") for p in written) or deleted:
                _ASSETS_INV_CACHE["ts"] = 0.0
        return {"ok": True, "written": written, "saved_files": written, "deleted": deleted, "deleted_files": deleted}
    if path == "/worker/sync": return sync_config_to_cloudflare_worker(b)
    if path == "/forge/generate": return run_forge_ai_generate(b)
    if path == "/gemini_proxy": return run_gemini_proxy(b)
    if path == "/git/status": return get_git_status()
    if path == "/git/sync": return run_git_sync(b)
    if path == "/hans_backup":
        act = str(b.get("action", "status") or "status").strip().lower()
        manifest_fp = os.path.join(HANS_BACKUP_DIR, "BACKUP_MANIFEST.json")
        root_hans_files = ("runestone_ide.html", "rs_hans_ui_rules.json")
        def _collect_live_hans():
            out, seen = [], set()
            for rf in root_hans_files:
                fp = os.path.join(WORKSPACE_DIR, rf)
                if os.path.isfile(fp) and rf not in seen:
                    seen.add(rf)
                    out.append((rf, fp))
            for sub_dir in ("hans_runtime", "hans_extension"):
                sub_root = os.path.join(WORKSPACE_DIR, sub_dir)
                if os.path.isdir(sub_root):
                    for r, dirs, fns in os.walk(sub_root):
                        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d != "__pycache__")
                        for fn in sorted(fns):
                            if fn.startswith(".") or fn.endswith((".pyc", ".pyo")): continue
                            fp = os.path.join(r, fn)
                            rel = os.path.relpath(fp, WORKSPACE_DIR).replace("\\", "/")
                            if rel not in seen:
                                seen.add(rel)
                                out.append((rel, fp))
            return out
        if act == "status":
            exists = os.path.isdir(HANS_BACKUP_DIR)
            mf = {}
            if os.path.isfile(manifest_fp):
                try: mf = json.loads(open(manifest_fp, "r", encoding="utf-8").read())
                except Exception: mf = {}
            files_list = []
            if exists:
                for r, dirs, fns in os.walk(HANS_BACKUP_DIR):
                    dirs[:] = sorted(d for d in dirs if not d.startswith("."))
                    for fn in sorted(fns):
                        if fn == "BACKUP_MANIFEST.json": continue
                        files_list.append(os.path.relpath(os.path.join(r, fn), HANS_BACKUP_DIR).replace("\\", "/"))
            return {"ok": True, "exists": exists, "dir": "hans_backup", "count": len(files_list), "files": files_list, "updated_at": mf.get("updated_at", "")}
        if act == "seed" and os.path.isfile(manifest_fp):
            return {"ok": True, "seeded": False, "already_exists": True, "dir": "hans_backup"}
        if act in ("update", "seed"):
            with WRITE_LOCK:
                live_items = _collect_live_hans()
                if not live_items:
                    return {"ok": False, "error": "No Hans files found in workspace."}
                os.makedirs(HANS_BACKUP_DIR, exist_ok=True)
                copied, manifest_files = [], {}
                for rel, src_fp in live_items:
                    with open(src_fp, "rb") as _sf: raw = _sf.read()
                    dst_fp = os.path.join(HANS_BACKUP_DIR, *rel.split("/"))
                    atomic_write_bytes(dst_fp, raw)
                    copied.append(rel)
                    manifest_files[rel] = {"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()[:16]}
                ts_now = datetime.now(timezone.utc).isoformat()
                atomic_write_bytes(manifest_fp, json.dumps({"updated_at": ts_now, "count": len(copied), "files": manifest_files}, indent=2).encode("utf-8"))
                return {"ok": True, "action": act, "dir": "hans_backup", "count": len(copied), "files": copied, "updated_at": ts_now}
        if act == "restore":
            with WRITE_LOCK:
                if not os.path.isdir(HANS_BACKUP_DIR):
                    return {"ok": False, "error": "hans_backup/ does not exist yet. Run /backup-hans first."}
                restored = []
                for r, dirs, fns in os.walk(HANS_BACKUP_DIR):
                    dirs[:] = sorted(d for d in dirs if not d.startswith("."))
                    for fn in sorted(fns):
                        if fn == "BACKUP_MANIFEST.json": continue
                        src_fp = os.path.join(r, fn)
                        rel = os.path.relpath(src_fp, HANS_BACKUP_DIR).replace("\\", "/")
                        dst_fp = resolve_safe_workspace_path(rel)
                        if not dst_fp: continue
                        if os.path.isfile(dst_fp): save_file_backup(rel, reason="pre_hans_restore")
                        with open(src_fp, "rb") as _rf: restored_raw = _rf.read()
                        atomic_write_bytes(dst_fp, restored_raw)
                        restored.append(rel)
                if not restored:
                    return {"ok": False, "error": "hans_backup/ is empty."}
                return {"ok": True, "action": "restore", "dir": "hans_backup", "count": len(restored), "files": restored}
        return {"ok": False, "error": f"Unknown hans_backup action: {act}"}
    if path == "/start_agy": return execute_bridge_command("start_agy", b)
    if path == "/command": return execute_bridge_command(b.get("action", ""), b)
    return {"ok": False, "error": f"Unsupported IPC endpoint: {path}"}

def start_file_ipc_worker():
    try: os.makedirs(IPC_DIR, exist_ok=True)
    except Exception: return
    def _handle_req(req_id, method, endpoint, body):
        with REQ_LOCK: REQ_STATE["active"] += 1
        try:
            try: res = _dispatch_ipc_request(method, endpoint, body)
            except Exception as exc: res = {"ok": False, "error": scrub_secrets(str(exc))}
            try: atomic_write_bytes(os.path.join(IPC_DIR, f"res_{req_id}.json"), json.dumps(res).encode("utf-8"))
            except Exception: pass
        finally:
            with REQ_LOCK: REQ_STATE["active"] = max(0, REQ_STATE["active"] - 1)
    def _hb_worker():
        boot_ts = time.time()
        last_wd_chk = 0.0
        while True:
            try:
                if not RELOAD_REQUESTED.is_set():
                    _write_heartbeat_file()
            except Exception:
                pass
            now_h = time.time()
            if not RELOAD_REQUESTED.is_set() and (now_h - boot_ts) >= 6.0 and (now_h - last_wd_chk) >= 15.0:
                last_wd_chk = now_h
                try:
                    _ensure_watchdog_running()
                except Exception:
                    pass
            time.sleep(2.5)
    threading.Thread(target=_hb_worker, daemon=True).start()
    def _loop():
        global _LAST_IPC_TICK_TS
        last_gc, active_until = 0.0, 0.0
        seen_reqs = {}
        while not RELOAD_REQUESTED.is_set():
            now = time.time()
            _LAST_IPC_TICK_TS = now
            try:
                for fn in os.listdir(IPC_DIR):
                    if fn.startswith("req_") and fn.endswith(".json"):
                        full_req = os.path.join(IPC_DIR, fn)
                        try:
                            with open(full_req, "r", encoding="utf-8") as fh:
                                raw = fh.read()
                            if not raw or not raw.strip():
                                if now - os.path.getmtime(full_req) > 15.0: os.remove(full_req)
                                continue
                            obj = json.loads(raw)
                        except Exception:
                            try:
                                if now - os.path.getmtime(full_req) > 15.0: os.remove(full_req)
                            except Exception: pass
                            continue
                        try: os.remove(full_req)
                        except Exception: pass
                        if not isinstance(obj, dict): continue
                        rid = re.sub(r"[^a-zA-Z0-9_-]", "", str(obj.get("id") or fn[4:-5]))[:48]
                        if rid and rid not in seen_reqs:
                            seen_reqs[rid] = now
                            active_until = now + 5.0
                            threading.Thread(target=_handle_req, args=(rid, obj.get("method", "GET"), obj.get("endpoint", "/ping"), obj.get("body")), daemon=True).start()
                    elif now - last_gc >= 30.0 and ((fn.startswith("res_") and fn.endswith(".json")) or ".tmp_" in fn or ".hans_tmp_" in fn):
                        full_res = os.path.join(IPC_DIR, fn)
                        try:
                            if now - os.path.getmtime(full_res) > 60.0: os.remove(full_res)
                        except Exception: pass
                if now - last_gc >= 30.0:
                    seen_reqs = {k: ts for k, ts in seen_reqs.items() if now - ts <= 60.0}
                    last_gc = now
            except Exception: pass
            time.sleep(0.05 if now < active_until else 0.12)
    threading.Thread(target=_loop, daemon=True).start()

class HansAgyRequestHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args): sys.stderr.write(f"[hans_agy_daemon] {fmt % args}\n")
    def _send_cors_headers(self):
        origin = str(self.headers.get("Origin") or "").strip()
        if origin == "null" or origin.startswith(("chrome-extension://", "moz-extension://", "http://127.0.0.1", "http://localhost")):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, Access-Control-Request-Private-Network")
        self.send_header("Cache-Control", "no-store")
    def _send_json(self, status_code, payload):
        raw = json.dumps(payload).encode("utf-8")
        try:
            self.send_response(status_code); self._send_cors_headers()
            self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError):
            return
    def do_OPTIONS(self):
        try:
            self.send_response(204); self._send_cors_headers(); self.send_header("Content-Length", "0"); self.end_headers()
        except (BrokenPipeError, ConnectionResetError):
            return
    def do_GET(self):
        with REQ_LOCK: REQ_STATE["active"] += 1
        try:
            try:
                parsed = urllib.parse.urlparse(self.path)
                if parsed.path == "/ping" and (RELOAD_REQUESTED.is_set() or (time.time() - _LAST_IPC_TICK_TS) > 35.0):
                    return self._send_json(503, {"ok": False, "reloading": RELOAD_REQUESTED.is_set(), "ipc_age_sec": round(time.time() - _LAST_IPC_TICK_TS, 2), "error": "daemon_reloading_or_ipc_stalled"})
                if parsed.path in ("/ping", "/files", "/assets_inventory", "/read_binary", "/receipt", "/knowledge", "/backups", "/discord/status", "/status", "/git/status", "/desktop/status"):
                    res = _dispatch_ipc_request("GET", self.path, None)
                    if not isinstance(res, dict):
                        return self._send_json(500, {"ok": False, "error": "Invalid GET handler response"})
                    return self._send_json(404 if res.get("status") == "not_found" else 200, res)
                if parsed.path == "/discord/context":
                    qs = f"?{parsed.query}" if parsed.query else ""
                    res = bridge_http_request("GET", f"/api/discord/context{qs}", timeout=12.0)
                    if not isinstance(res, dict):
                        return self._send_json(502, {"ok": False, "error": "Invalid Discord bridge response"})
                    return self._send_json(200 if res.get("ok") else 502, res)
                rel_req = "runestone_ide.html" if parsed.path in ("/", "") else urllib.parse.unquote(parsed.path.lstrip("/"))
                ext = os.path.splitext(rel_req)[1].lower()
                if ext in STATIC_MIME_MAP:
                    full_s = resolve_safe_workspace_path(rel_req)
                    if full_s and os.path.isfile(full_s):
                        try:
                            with open(full_s, "rb") as _fs:
                                raw_s = _fs.read()
                            self.send_response(200); self._send_cors_headers(); self.send_header("Content-Type", STATIC_MIME_MAP[ext]); self.send_header("Content-Length", str(len(raw_s))); self.end_headers(); self.wfile.write(raw_s); return
                        except Exception: pass
                self._send_json(404, {"ok": False, "error": "Not found"})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": f"Internal GET error: {scrub_secrets(str(exc))[:300]}"})
        finally:
            with REQ_LOCK: REQ_STATE["active"] = max(0, REQ_STATE["active"] - 1)
    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        with REQ_LOCK: REQ_STATE["active"] += 1
        try:
            if path == "/cancel": return self._send_json(200, {"ok": True, "cancelled_jobs": cancel_running_jobs()})
            try:
                length = int(self.headers.get("Content-Length", "0") or "0")
            except ValueError:
                return self._send_json(400, {"ok": False, "error": "Invalid Content-Length"})
            if length < 0:
                return self._send_json(400, {"ok": False, "error": "Invalid Content-Length"})
            if length > 32 * 1024 * 1024:
                return self._send_json(413, {"ok": False, "error": "Payload too large"})
            try: body = json.loads((self.rfile.read(length) if length > 0 else b"{}").decode("utf-8"))
            except Exception as exc: return self._send_json(400, {"ok": False, "error": f"Invalid JSON: {exc}"})
            req_uid = str(body.get("_hans_req_id") or "").strip()[:64] if isinstance(body, dict) else ""
            wait_ev, own_slot = None, False
            if req_uid:
                now_p = time.time()
                with REQ_LOCK:
                    for k in [k for k, v in _RECENT_POST_REQS.items() if (now_p - v.get("ts", 0.0)) > 45.0]:
                        _RECENT_POST_REQS.pop(k, None)
                    existing_req = _RECENT_POST_REQS.get(req_uid)
                    if existing_req is not None:
                        if existing_req.get("done") and isinstance(existing_req.get("res"), dict):
                            cr = existing_req["res"]
                            return self._send_json(existing_req.get("status") or (200 if cr.get("ok") else 400), cr)
                        wait_ev = existing_req.get("ev")
                    else:
                        wait_ev = threading.Event()
                        if len(_RECENT_POST_REQS) >= 64:
                            oldest_k = min(_RECENT_POST_REQS.keys(), key=lambda x: _RECENT_POST_REQS[x].get("ts", 0.0))
                            _RECENT_POST_REQS.pop(oldest_k, None)
                        _RECENT_POST_REQS[req_uid] = {"ts": now_p, "done": False, "ev": wait_ev, "res": None, "status": None}
                        own_slot = True
                if wait_ev is not None and not own_slot:
                    wait_ev.wait(timeout=25.0)
                    with REQ_LOCK:
                        done_req = _RECENT_POST_REQS.get(req_uid)
                    if done_req and done_req.get("done") and isinstance(done_req.get("res"), dict):
                        cr = done_req["res"]
                        return self._send_json(done_req.get("status") or (200 if cr.get("ok") else 400), cr)
            res, status_override = None, None
            try:
                try:
                    res = _dispatch_ipc_request("POST", self.path, body)
                except Exception as exc:
                    res = {"ok": False, "error": scrub_secrets(str(exc))}
                    status_override = 500
                if not isinstance(res, dict):
                    res = {"ok": False, "error": "Invalid daemon response"}
            finally:
                if own_slot and req_uid:
                    with REQ_LOCK:
                        if req_uid in _RECENT_POST_REQS:
                            if isinstance(res, dict):
                                _RECENT_POST_REQS[req_uid].update({"done": True, "res": res, "status": status_override, "ts": time.time()})
                            else:
                                _RECENT_POST_REQS.pop(req_uid, None)
                    if wait_ev is not None:
                        wait_ev.set()
            return self._send_json(status_override or (200 if res.get("ok") else 400), res)
        finally:
            with REQ_LOCK: REQ_STATE["active"] = max(0, REQ_STATE["active"] - 1)

RELOAD_REQUESTED = threading.Event()
ACTIVE_SERVER = None

def _schedule_hard_reload(delay_sec=0.35):
    RELOAD_REQUESTED.set()
    def _force_exec():
        time.sleep(max(0.1, float(delay_sec)))
        for es in list(EXTRA_SERVERS):
            try: threading.Thread(target=es.shutdown, daemon=True).start()
            except Exception: pass
        srv = ACTIVE_SERVER
        if srv is not None:
            try: threading.Thread(target=srv.shutdown, daemon=True).start()
            except Exception: pass
        time.sleep(1.8)
        with _EXEC_LOCK:
            for s in ([srv] if srv is not None else []) + list(EXTRA_SERVERS):
                try: s.server_close()
                except Exception: pass
            time.sleep(0.2)
            try:
                os.execv(sys.executable, [sys.executable, SELF_PATH] + sys.argv[1:])
            except Exception as _ex:
                try:
                    os.makedirs(IPC_DIR, exist_ok=True)
                    with open(os.path.join(IPC_DIR, "daemon_crash.log"), "a", encoding="utf-8") as _cf:
                        _cf.write(f"[{datetime.now(timezone.utc).isoformat()}] hard_reload execv failed: {type(_ex).__name__}: {_ex}\n")
                except Exception:
                    pass
    threading.Thread(target=_force_exec, daemon=True).start()

def request_daemon_reload(force_cancel=False, delay_sec=0.35):
    if RELOAD_REQUESTED.is_set():
        return {"ok": True, "reloading": True, "already_scheduled": True}
    if not os.path.isfile(SELF_PATH):
        return {"ok": False, "error": "Daemon source file missing"}
    try:
        with open(SELF_PATH, "rb") as _sf:
            compile(_sf.read().decode("utf-8"), SELF_PATH, "exec")
    except Exception as _se:
        return {"ok": False, "error": f"Reload aborted (invalid source): {_se}"}
    cancelled = cancel_running_jobs() if force_cancel else 0
    _schedule_hard_reload(delay_sec)
    return {"ok": True, "reloading": True, "cancelled_jobs": cancelled}

def start_self_reload_watcher(server, boot_sha1):
    def _watch():
        last_bad_sha1 = ""
        pending_since = 0.0
        while not RELOAD_REQUESTED.is_set():
            time.sleep(2.0)
            try:
                restart_flag = os.path.join(IPC_DIR, "restart_requested.json")
                if os.path.isfile(restart_flag):
                    try: os.remove(restart_flag)
                    except Exception: pass
                    cancel_running_jobs()
                    sys.stderr.write("[hans_agy_daemon] .hans_ipc/restart_requested.json -> hot-restarting...\n")
                    sys.stderr.flush()
                    _schedule_hard_reload(0.15)
                    return
                if not os.path.isfile(SELF_PATH): continue
                with open(SELF_PATH, "rb") as _sf: raw_self = _sf.read()
                sha1_1 = hashlib.sha1(raw_self).hexdigest()
                if sha1_1 == boot_sha1 or sha1_1 == last_bad_sha1:
                    pending_since = 0.0
                    continue
                time.sleep(0.6)
                with open(SELF_PATH, "rb") as _sf2: raw_self = _sf2.read()
                sha1_2 = hashlib.sha1(raw_self).hexdigest()
                if sha1_2 != sha1_1 or sha1_2 == boot_sha1: continue
                try:
                    compile(raw_self.decode("utf-8"), SELF_PATH, "exec")
                except (SyntaxError, UnicodeDecodeError, ValueError) as _se:
                    last_bad_sha1 = sha1_2
                    pending_since = 0.0
                    sys.stderr.write(f"[hans_agy_daemon] Hot-reload skipped (invalid source): {_se}\n")
                    sys.stderr.flush()
                    continue
                if not pending_since: pending_since = time.time()
                with REQ_LOCK: busy_req = REQ_STATE["active"] > 0
                with JOBS_LOCK: busy_jobs = any(j.get("status") == "running" for j in JOBS.values())
                stale_wait = (time.time() - pending_since) >= 10.0
                if not busy_req and (not busy_jobs or stale_wait):
                    if busy_jobs: cancel_running_jobs()
                    sys.stderr.write("[hans_agy_daemon] Updated hans_agy_daemon.py verified -> signaling main-thread hot-restart...\n")
                    sys.stderr.flush()
                    _schedule_hard_reload(0.15)
                    return
            except Exception: pass
    threading.Thread(target=_watch, daemon=True).start()

def main():
    global ACTIVE_SERVER, BOOT_SHA1
    ensure_layer_asset_dirs()
    try:
        os.makedirs(IPC_DIR, exist_ok=True)
        for _lfn in ("daemon_app.log", "daemon_crash.log", "daemon_watchdog.log"):
            _lfp = os.path.join(IPC_DIR, _lfn)
            if os.path.isfile(_lfp) and os.path.getsize(_lfp) > 2_000_000:
                with open(_lfp, "rb") as _rf:
                    _rf.seek(-512_000, os.SEEK_END)
                    _tail = _rf.read()
                atomic_write_bytes(_lfp, _tail)
    except Exception: pass
    boot_sha1 = ""
    if os.path.isfile(SELF_PATH):
        with open(SELF_PATH, "rb") as _sf: boot_sha1 = hashlib.sha1(_sf.read()).hexdigest()
    BOOT_SHA1 = boot_sha1
    ThreadingHTTPServer.allow_reuse_address = True
    ThreadingHTTPServer.daemon_threads = True
    server = None
    bind_err = None
    bind_hosts = (HOST, "127.0.0.1") if HOST != "127.0.0.1" else (HOST,)
    for _attempt in range(15):
        for _h in bind_hosts:
            try:
                server = ThreadingHTTPServer((_h, PORT), HansAgyRequestHandler)
                break
            except OSError as _oe:
                bind_err = _oe
        if server is not None:
            break
        if _attempt == 2:
            holder_healthy = False
            hb_fp = os.path.join(IPC_DIR, "heartbeat.json")
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/ping", timeout=1.0) as _pr:
                    if _pr.status == 200:
                        _pd = json.loads(_pr.read().decode("utf-8", errors="replace"))
                        if isinstance(_pd, dict) and _pd.get("ok") and not _pd.get("reloading"):
                            if isinstance(_pd.get("ipc_age_sec"), (int, float)):
                                holder_healthy = float(_pd["ipc_age_sec"]) <= 30.0
                            elif os.path.isfile(hb_fp):
                                holder_healthy = (time.time() - os.path.getmtime(hb_fp)) <= 30.0
            except Exception:
                holder_healthy = False
            if holder_healthy:
                return
            if os.path.isdir("/proc"):
                import signal as _sig
                _me = os.getpid()
                _stale = []
                for _ent in os.listdir("/proc"):
                    if _ent.isdigit() and int(_ent) != _me:
                        try:
                            if "hans_agy_daemon.py" in open(f"/proc/{_ent}/cmdline", "rb").read().decode("utf-8", errors="ignore"):
                                _stale.append(int(_ent))
                        except Exception: pass
                for _sp in _stale:
                    try: os.kill(_sp, _sig.SIGTERM)
                    except Exception: pass
                if _stale:
                    time.sleep(0.6)
                    for _sp in _stale:
                        try: os.kill(_sp, _sig.SIGKILL)
                        except Exception: pass
        time.sleep(0.35)
    if server is None:
        try:
            os.makedirs(IPC_DIR, exist_ok=True)
            with open(os.path.join(IPC_DIR, "daemon_crash.log"), "a", encoding="utf-8") as _cf:
                _cf.write(f"[{datetime.now(timezone.utc).isoformat()}] Bind failed on {HOST}:{PORT}: {bind_err}\n")
        except Exception: pass
        raise bind_err
    ACTIVE_SERVER = server
    extra_servers, bound_extra = [], []
    for extra_port in (8085, 8888, 8080):
        if extra_port == PORT: continue
        try:
            es = ThreadingHTTPServer(("127.0.0.1", extra_port), HansAgyRequestHandler)
            extra_servers.append(es)
            bound_extra.append(str(extra_port))
            threading.Thread(target=es.serve_forever, daemon=True).start()
        except Exception: pass
    EXTRA_SERVERS[:] = extra_servers
    BOUND_EXTRA_PORTS[:] = [int(p) for p in bound_extra]
    try:
        os.makedirs(IPC_DIR, exist_ok=True)
        atomic_write_bytes(os.path.join(IPC_DIR, "daemon.pid"), str(os.getpid()).encode("utf-8"))
        _write_heartbeat_file()
    except Exception: pass
    threading.Thread(target=inspect_agy_cli, daemon=True).start()
    start_discord_bridge_worker()
    start_file_ipc_worker()
    extra_tag = f" (+{','.join(bound_extra)})" if bound_extra else ""
    print(f"[hans_agy_daemon v3.6] Listening on http://{HOST}:{PORT}{extra_tag} + .hans_ipc/ | Workspace: {WORKSPACE_DIR}")
    if boot_sha1 and os.environ.get("HANS_DISABLE_HOT_RELOAD") != "1": start_self_reload_watcher(server, boot_sha1)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        cancel_running_jobs()
    finally:
        for es in extra_servers:
            try:
                threading.Thread(target=lambda s=es: s.shutdown(), daemon=True).start()
            except Exception:
                pass
        time.sleep(0.1)
        try: server.server_close()
        except Exception: pass
        for es in extra_servers:
            try: es.server_close()
            except Exception: pass
    if RELOAD_REQUESTED.is_set():
        with _EXEC_LOCK:
            time.sleep(0.25)
            try:
                os.execv(sys.executable, [sys.executable, SELF_PATH] + sys.argv[1:])
            except Exception as _ex:
                try:
                    os.makedirs(IPC_DIR, exist_ok=True)
                    with open(os.path.join(IPC_DIR, "daemon_crash.log"), "a", encoding="utf-8") as _cf:
                        _cf.write(f"[{datetime.now(timezone.utc).isoformat()}] execv failed: {type(_ex).__name__}: {_ex}\n")
                except Exception:
                    pass
                raise

if __name__ == "__main__": main()
