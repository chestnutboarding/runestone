"""
RuneStone Hans Discord Bot — SQLite Persistence & Query Engine
Stores synced RuneStone Wiki chapters, multi-player live state, game/chat/market logs,
Discord channel rolling history, cross-platform Hans chat memory, IDE receipts, and anti-cheat flags.
"""
import json
import math
import os
import re
import sqlite3
import threading
import time
from datetime import datetime, timezone
from rs_core import DB_FILE

_WIKI_STOPWORDS = frozenset({
    "the", "and", "for", "with", "that", "this", "from", "what", "where", "when",
    "which", "who", "whom", "whose", "why", "how", "does", "did", "can", "could",
    "would", "should", "will", "are", "was", "were", "been", "have", "has", "had",
    "into", "onto", "about", "tell", "explain", "give", "show", "hans", "game",
    "runestone", "lore", "story", "compare", "comparing", "versus", "vs", "his",
    "her", "its", "their", "you", "your", "me", "my", "not", "right", "all", "any",
})

_WIKI_LORE_HINTS = frozenset({
    "lore", "story", "history", "who", "chronicle", "chronicles", "god", "gods",
    "prince", "princes", "wayshrine", "wayshrines", "covenant", "covenants",
    "deity", "deities", "pantheon", "architect", "architects", "crucible",
})


def _safe_int(val, default: int = 0) -> int:
    if val is None or val == "":
        return default
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return int(f)
    except (TypeError, ValueError):
        return default


def _safe_float(val, default: float = 0.0) -> float:
    if val is None or val == "":
        return default
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except (TypeError, ValueError):
        return default


class RuneStoneDatabase:
    def __init__(self, db_path: str = DB_FILE):
        self.db_path = db_path
        self._lock = threading.RLock()
        self.conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        with self._lock:
            self.conn.execute("PRAGMA journal_mode=WAL;")
            self.conn.execute("PRAGMA synchronous=NORMAL;")
            self.conn.execute("PRAGMA busy_timeout=5000;")
            self._init_schema()

    def _init_schema(self):
        cur = self.conn.cursor()
        cur.executescript(
            """
            CREATE TABLE IF NOT EXISTS players (
                player_id TEXT PRIMARY KEY,
                display_name TEXT NOT NULL,
                display_name_low TEXT NOT NULL,
                discord_id TEXT DEFAULT '',
                race TEXT DEFAULT '',
                god TEXT DEFAULT '',
                vocation TEXT DEFAULT '',
                home_reach TEXT DEFAULT '',
                combat_level INTEGER DEFAULT 3,
                total_level INTEGER DEFAULT 21,
                total_xp INTEGER DEFAULT 0,
                current_room TEXT DEFAULT '',
                current_floor INTEGER DEFAULT 0,
                gold INTEGER DEFAULT 0,
                rebirths INTEGER DEFAULT 0,
                last_seen_ts INTEGER DEFAULT 0,
                snapshot_json TEXT DEFAULT '{}'
            );
            CREATE INDEX IF NOT EXISTS idx_players_name_low ON players(display_name_low);
            CREATE INDEX IF NOT EXISTS idx_players_last_seen ON players(last_seen_ts DESC);

            CREATE TABLE IF NOT EXISTS game_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts_sec INTEGER NOT NULL,
                player_id TEXT NOT NULL,
                player_name TEXT NOT NULL,
                player_name_low TEXT NOT NULL,
                event_type TEXT NOT NULL,
                channel_or_zone TEXT DEFAULT '',
                summary TEXT DEFAULT '',
                payload_json TEXT DEFAULT '{}'
            );
            CREATE INDEX IF NOT EXISTS idx_ge_type_ts ON game_events(event_type, ts_sec DESC);
            CREATE INDEX IF NOT EXISTS idx_ge_player_ts ON game_events(player_id, ts_sec DESC);

            CREATE TABLE IF NOT EXISTS market_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts_sec INTEGER NOT NULL,
                listing_id TEXT DEFAULT '',
                event_kind TEXT NOT NULL,
                item_name TEXT NOT NULL,
                item_name_low TEXT NOT NULL,
                item_tier INTEGER DEFAULT 1,
                qty INTEGER DEFAULT 1,
                unit_price_gp INTEGER DEFAULT 0,
                total_gp INTEGER DEFAULT 0,
                seller_id TEXT DEFAULT '',
                seller_name TEXT DEFAULT '',
                buyer_id TEXT DEFAULT '',
                buyer_name TEXT DEFAULT '',
                payload_json TEXT DEFAULT '{}'
            );
            CREATE INDEX IF NOT EXISTS idx_mkt_item_ts ON market_logs(item_name_low, ts_sec DESC);
            CREATE INDEX IF NOT EXISTS idx_mkt_ts ON market_logs(ts_sec DESC);

            CREATE TABLE IF NOT EXISTS discord_messages (
                msg_id TEXT PRIMARY KEY,
                ts_sec INTEGER NOT NULL,
                guild_id TEXT NOT NULL,
                channel_id TEXT NOT NULL,
                channel_name TEXT NOT NULL,
                is_private INTEGER DEFAULT 0,
                author_id TEXT NOT NULL,
                author_name TEXT NOT NULL,
                content TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_dc_ch_ts ON discord_messages(channel_id, ts_sec DESC);
            CREATE INDEX IF NOT EXISTS idx_dc_guild_ts ON discord_messages(guild_id, ts_sec DESC);

            CREATE TABLE IF NOT EXISTS wiki_articles (
                article_id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                category TEXT DEFAULT '',
                body TEXT NOT NULL,
                updated_ts INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS cross_chat_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts_sec INTEGER NOT NULL,
                source TEXT NOT NULL,
                actor_name TEXT NOT NULL,
                discord_id TEXT DEFAULT '',
                prompt TEXT NOT NULL,
                answer TEXT NOT NULL,
                is_owner INTEGER DEFAULT 0
            );
            CREATE INDEX IF NOT EXISTS idx_cch_ts ON cross_chat_history(ts_sec DESC);

            CREATE TABLE IF NOT EXISTS anticheat_flags (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts_sec INTEGER NOT NULL,
                player_id TEXT NOT NULL,
                player_name TEXT NOT NULL,
                category TEXT NOT NULL,
                severity TEXT NOT NULL,
                score REAL DEFAULT 0.0,
                summary TEXT NOT NULL,
                evidence_json TEXT DEFAULT '{}',
                status TEXT DEFAULT 'open',
                dedupe_key TEXT DEFAULT ''
            );
            CREATE INDEX IF NOT EXISTS idx_ac_status_ts ON anticheat_flags(status, ts_sec DESC);
            CREATE INDEX IF NOT EXISTS idx_ac_player ON anticheat_flags(player_id, ts_sec DESC);

            CREATE TABLE IF NOT EXISTS ide_telemetry (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts_sec INTEGER NOT NULL,
                receipt_status TEXT DEFAULT 'UNKNOWN',
                receipt_text TEXT DEFAULT '',
                errors_json TEXT DEFAULT '[]',
                meta_json TEXT DEFAULT '{}'
            );

            CREATE TABLE IF NOT EXISTS user_memory (
                user_key TEXT NOT NULL,
                fact_key TEXT NOT NULL,
                fact_value TEXT NOT NULL,
                updated_ts INTEGER NOT NULL,
                PRIMARY KEY (user_key, fact_key)
            );

            CREATE TABLE IF NOT EXISTS kv_state (
                k TEXT PRIMARY KEY,
                v TEXT NOT NULL,
                updated_ts INTEGER NOT NULL
            );
            """
        )
        self.conn.commit()

    def set_kv(self, key: str, value):
        now_s = int(time.time())
        with self._lock:
            self.conn.execute(
                "INSERT OR REPLACE INTO kv_state(k, v, updated_ts) VALUES(?, ?, ?)",
                (str(key), json.dumps(value, default=str), now_s),
            )
            self.conn.commit()

    def get_kv(self, key: str, default=None):
        with self._lock:
            row = self.conn.execute("SELECT v FROM kv_state WHERE k=?", (str(key),)).fetchone()
            if not row:
                return default
            try:
                return json.loads(row["v"])
            except Exception:
                return default

    def upsert_player_snapshot(self, snap: dict):
        if not isinstance(snap, dict):
            return
        pid = str(snap.get("player_id") or snap.get("id") or snap.get("name") or "local_dev").strip()
        name = str(snap.get("display_name") or snap.get("name") or pid).strip()
        now_s = _safe_int(snap.get("ts_sec"), int(time.time()))
        with self._lock:
            self.conn.execute(
                """
                INSERT INTO players (
                    player_id, display_name, display_name_low, discord_id, race, god, vocation,
                    home_reach, combat_level, total_level, total_xp, current_room, current_floor,
                    gold, rebirths, last_seen_ts, snapshot_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(player_id) DO UPDATE SET
                    display_name=excluded.display_name,
                    display_name_low=excluded.display_name_low,
                    discord_id=CASE WHEN excluded.discord_id != '' THEN excluded.discord_id ELSE players.discord_id END,
                    race=excluded.race,
                    god=excluded.god,
                    vocation=excluded.vocation,
                    home_reach=excluded.home_reach,
                    combat_level=excluded.combat_level,
                    total_level=excluded.total_level,
                    total_xp=excluded.total_xp,
                    current_room=excluded.current_room,
                    current_floor=excluded.current_floor,
                    gold=excluded.gold,
                    rebirths=excluded.rebirths,
                    last_seen_ts=excluded.last_seen_ts,
                    snapshot_json=excluded.snapshot_json
                """,
                (
                    pid,
                    name,
                    name.lower(),
                    str(snap.get("discord_id") or ""),
                    str(snap.get("race") or ""),
                    str(snap.get("god") or ""),
                    str(snap.get("vocation") or ""),
                    str(snap.get("home_reach") or ""),
                    _safe_int(snap.get("combat_level"), 3),
                    _safe_int(snap.get("total_level"), 21),
                    _safe_int(snap.get("total_xp"), 0),
                    str(snap.get("current_room") or ""),
                    _safe_int(snap.get("current_floor"), 0),
                    _safe_int(snap.get("gold"), 0),
                    _safe_int(snap.get("rebirths"), 0),
                    now_s,
                    json.dumps(snap, default=str)[:24000],
                ),
            )
            self.conn.commit()

    def get_active_players(self, within_seconds: int = 900, limit: int = 40) -> list:
        cutoff = int(time.time()) - max(30, _safe_int(within_seconds, 900))
        lim = max(1, min(_safe_int(limit, 40), 200))
        with self._lock:
            rows = self.conn.execute(
                """
                SELECT player_id, display_name, race, god, vocation, home_reach, combat_level,
                       total_level, total_xp, current_room, current_floor, gold, rebirths, last_seen_ts
                FROM players WHERE last_seen_ts >= ?
                ORDER BY last_seen_ts DESC LIMIT ?
                """,
                (cutoff, lim),
            ).fetchall()
            return [dict(r) for r in rows]

    def get_player(self, query: str):
        q = str(query or "").strip().lower()
        if not q:
            return None
        with self._lock:
            row = self.conn.execute(
                "SELECT * FROM players WHERE LOWER(player_id)=? OR display_name_low=? LIMIT 1",
                (q, q),
            ).fetchone()
            if not row:
                esc_q = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
                row = self.conn.execute(
                    "SELECT * FROM players WHERE display_name_low LIKE ? ESCAPE '\\' ORDER BY last_seen_ts DESC LIMIT 1",
                    (f"%{esc_q}%",),
                ).fetchone()
            if not row:
                return None
            out = dict(row)
            try:
                out["snapshot"] = json.loads(out.pop("snapshot_json") or "{}")
            except Exception:
                out["snapshot"] = {}
            return out

    def record_game_event(self, event: dict, commit: bool = True) -> int:
        if not isinstance(event, dict):
            return 0
        ts_s = _safe_int(event.get("ts_sec"), int(time.time()))
        pid = str(event.get("player_id") or event.get("player_name") or "unknown").strip()
        pname = str(event.get("player_name") or pid).strip()
        etype = str(event.get("event_type") or "log").strip().lower()
        zone = str(event.get("channel_or_zone") or event.get("channel") or event.get("zone") or "").strip()
        summary = str(event.get("summary") or event.get("text") or "").strip()[:800]
        payload = event.get("payload") if isinstance(event.get("payload"), dict) else {}
        with self._lock:
            cur = self.conn.execute(
                """
                INSERT INTO game_events (ts_sec, player_id, player_name, player_name_low, event_type, channel_or_zone, summary, payload_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (ts_s, pid, pname, pname.lower(), etype, zone, summary, json.dumps(payload, default=str)[:8000]),
            )
            if commit:
                self.conn.commit()
            return int(cur.lastrowid)

    def query_game_events(self, event_type: str = "", player_query: str = "", channel_or_zone: str = "", keyword: str = "", hours: int = 24, limit: int = 60, player_id: str = "") -> list:
        cutoff = int(time.time()) - max(1, _safe_int(hours, 24)) * 3600
        clauses = ["ts_sec >= ?"]
        params = [cutoff]
        if event_type and event_type.lower() not in ("all", "*"):
            clauses.append("event_type = ?")
            params.append(event_type.strip().lower())
        if player_id:
            clauses.append("LOWER(player_id) = ?")
            params.append(str(player_id).strip().lower())
        elif player_query:
            clauses.append("(LOWER(player_id) = ? OR player_name_low LIKE ? ESCAPE '\\')")
            pq = player_query.strip().lower()
            esc_pq = pq.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            params.extend([pq, f"%{esc_pq}%"])
        if channel_or_zone:
            clauses.append("LOWER(channel_or_zone) = ?")
            params.append(channel_or_zone.strip().lower())
        if keyword:
            clauses.append("(LOWER(summary) LIKE ? ESCAPE '\\' OR LOWER(payload_json) LIKE ? ESCAPE '\\')")
            kw_raw = keyword.strip().lower()
            esc_kw = kw_raw.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            kw = f"%{esc_kw}%"
            params.extend([kw, kw])
        sql = f"SELECT * FROM game_events WHERE {' AND '.join(clauses)} ORDER BY ts_sec DESC, id DESC LIMIT ?"
        params.append(max(1, min(_safe_int(limit, 60), 200)))
        with self._lock:
            rows = self.conn.execute(sql, params).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                try:
                    d["payload"] = json.loads(d.pop("payload_json") or "{}")
                except Exception:
                    d["payload"] = {}
                out.append(d)
            return out

    def count_game_events(self, event_type: str = "", player_query: str = "", hours: int = 1, player_id: str = "") -> int:
        cutoff = int(time.time()) - max(1, _safe_int(hours, 1)) * 3600
        clauses = ["ts_sec >= ?"]
        params = [cutoff]
        if event_type and event_type.lower() not in ("all", "*"):
            clauses.append("event_type = ?")
            params.append(event_type.strip().lower())
        if player_id:
            clauses.append("LOWER(player_id) = ?")
            params.append(str(player_id).strip().lower())
        elif player_query:
            clauses.append("(LOWER(player_id) = ? OR player_name_low LIKE ? ESCAPE '\\')")
            pq = player_query.strip().lower()
            esc_pq = pq.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            params.extend([pq, f"%{esc_pq}%"])
        sql = f"SELECT COUNT(*) AS cnt FROM game_events WHERE {' AND '.join(clauses)}"
        with self._lock:
            row = self.conn.execute(sql, params).fetchone()
            return int(row["cnt"]) if row else 0

    def record_market_log(self, entry: dict, commit: bool = True) -> int:
        if not isinstance(entry, dict):
            return 0
        ts_s = _safe_int(entry.get("ts_sec"), int(time.time()))
        item_name = str(entry.get("item_name") or "Unknown Item").strip()
        qty = max(1, _safe_int(entry.get("qty"), 1))
        unit_gp = max(0, _safe_int(entry.get("unit_price_gp"), 0))
        total_gp = _safe_int(entry.get("total_gp"), unit_gp * qty)
        with self._lock:
            cur = self.conn.execute(
                """
                INSERT INTO market_logs (
                    ts_sec, listing_id, event_kind, item_name, item_name_low, item_tier,
                    qty, unit_price_gp, total_gp, seller_id, seller_name, buyer_id, buyer_name, payload_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ts_s,
                    str(entry.get("listing_id") or ""),
                    str(entry.get("event_kind") or "list").strip().lower(),
                    item_name,
                    item_name.lower(),
                    _safe_int(entry.get("item_tier"), 1),
                    qty,
                    unit_gp,
                    total_gp,
                    str(entry.get("seller_id") or ""),
                    str(entry.get("seller_name") or ""),
                    str(entry.get("buyer_id") or ""),
                    str(entry.get("buyer_name") or ""),
                    json.dumps(entry.get("payload") or {}, default=str)[:4000],
                ),
            )
            if commit:
                self.conn.commit()
            return int(cur.lastrowid)

    def query_market_logs(self, item_query: str = "", player_query: str = "", days: int = 14, limit: int = 50) -> dict:
        cutoff = int(time.time()) - max(1, _safe_int(days, 14)) * 86400
        clauses = ["ts_sec >= ?"]
        params = [cutoff]
        if item_query and item_query.lower() not in ("all", "*"):
            clauses.append("item_name_low LIKE ? ESCAPE '\\'")
            esc_iq = item_query.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            params.append(f"%{esc_iq}%")
        if player_query:
            esc_pq = player_query.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            pq = f"%{esc_pq}%"
            clauses.append("(LOWER(seller_name) LIKE ? ESCAPE '\\' OR LOWER(buyer_name) LIKE ? ESCAPE '\\' OR LOWER(seller_id) LIKE ? ESCAPE '\\' OR LOWER(buyer_id) LIKE ? ESCAPE '\\')")
            params.extend([pq, pq, pq, pq])
        where = " AND ".join(clauses)
        with self._lock:
            rows = self.conn.execute(
                f"SELECT * FROM market_logs WHERE {where} ORDER BY ts_sec DESC LIMIT ?",
                params + [max(1, min(_safe_int(limit, 50), 150))],
            ).fetchall()
            bench_rows = self.conn.execute(
                f"""
                SELECT item_name, COUNT(*) as events_cnt, SUM(qty) as total_qty,
                       MIN(unit_price_gp) as min_gp, MAX(unit_price_gp) as max_gp,
                       CAST(AVG(unit_price_gp) AS INTEGER) as avg_gp
                FROM market_logs WHERE {where} AND unit_price_gp > 0
                GROUP BY item_name_low ORDER BY events_cnt DESC LIMIT 20
                """,
                params,
            ).fetchall()
            return {
                "benchmarks": [dict(r) for r in bench_rows],
                "recent_entries": [dict(r) for r in rows],
            }

    def record_discord_message(self, msg_id: str, ts_sec: int, guild_id: str, channel_id: str, channel_name: str, is_private: bool, author_id: str, author_name: str, content: str):
        with self._lock:
            self.conn.execute(
                """
                INSERT OR REPLACE INTO discord_messages
                (msg_id, ts_sec, guild_id, channel_id, channel_name, is_private, author_id, author_name, content)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (str(msg_id), _safe_int(ts_sec, int(time.time())), str(guild_id), str(channel_id), str(channel_name), 1 if is_private else 0, str(author_id), str(author_name), str(content)[:2000]),
            )
            self.conn.commit()

    def query_discord_messages(self, guild_id: str = "", channel_name: str = "", keyword: str = "", include_private: bool = False, limit: int = 35) -> list:
        clauses = ["1=1"]
        params = []
        if guild_id:
            clauses.append("guild_id = ?")
            params.append(str(guild_id))
        if not include_private:
            clauses.append("is_private = 0")
        if channel_name:
            clauses.append("LOWER(channel_name) LIKE ? ESCAPE '\\'")
            esc_ch = channel_name.strip().lower().lstrip('#').replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            params.append(f"%{esc_ch}%")
        if keyword:
            clauses.append("(LOWER(content) LIKE ? ESCAPE '\\' OR LOWER(author_name) LIKE ? ESCAPE '\\')")
            esc_kw = keyword.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            kw = f"%{esc_kw}%"
            params.extend([kw, kw])
        with self._lock:
            rows = self.conn.execute(
                f"SELECT ts_sec, channel_name, author_name, content, is_private FROM discord_messages WHERE {' AND '.join(clauses)} ORDER BY ts_sec DESC LIMIT ?",
                params + [max(1, min(_safe_int(limit, 35), 100))],
            ).fetchall()
            out = [dict(r) for r in rows]
            out.reverse()
            return out

    def upsert_wiki_articles(self, articles: list) -> int:
        if not isinstance(articles, list):
            return 0
        now_s = int(time.time())
        cnt = 0
        with self._lock:
            for art in articles:
                if not isinstance(art, dict) or not art.get("id"):
                    continue
                self.conn.execute(
                    """
                    INSERT OR REPLACE INTO wiki_articles(article_id, title, category, body, updated_ts)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        str(art["id"]).strip(),
                        str(art.get("title") or art["id"]).strip(),
                        str(art.get("cat") or art.get("category") or "").strip(),
                        str(art.get("body") or ""),
                        now_s,
                    ),
                )
                cnt += 1
            self.conn.commit()
        return cnt

    def _extract_wiki_excerpt(self, body: str, q: str, tokens: list, max_chars: int = 6000) -> str:
        if not body or len(body) <= max_chars:
            return body or ""
        lines = body.splitlines()
        if not lines:
            return body[:max_chars]

        scored_lines = []
        for idx, ln in enumerate(lines):
            low = ln.lower()
            if not low.strip():
                continue
            sc = 0
            if len(q) >= 3 and q in low:
                sc += 35
            matched_tks = 0
            for tk in tokens:
                if re.search(rf"\b{re.escape(tk)}\b", low):
                    sc += 14 + min(6, len(tk))
                    matched_tks += 1
                elif tk in low:
                    sc += 7
                    matched_tks += 1
            if matched_tks >= 2:
                sc += matched_tks * 6
            if sc > 0:
                scored_lines.append((sc, idx))

        if not scored_lines:
            return body[:max_chars]

        scored_lines.sort(key=lambda x: (-x[0], x[1]))
        windows = []
        used_chars = 0
        max_windows = 3
        per_win_budget = max(1400, (max_chars - 200) // max_windows)

        for _, anchor in scored_lines:
            if any(s <= anchor <= e for s, e in windows):
                continue
            start = max(0, anchor - 3)
            for back in range(1, 7):
                if anchor - back < 0:
                    break
                prev_ln = lines[anchor - back].strip()
                if prev_ln.startswith("■") or re.match(r"^(?:[IVX]+\.|[0-9]+\.)\s+", prev_ln):
                    start = anchor - back
                    break
            end = start
            win_len = 0
            while end < len(lines) and (win_len < per_win_budget or end <= anchor + 4):
                add_len = len(lines[end]) + 1
                if win_len > 0 and win_len + add_len > per_win_budget + 500:
                    break
                win_len += add_len
                end += 1
            windows.append((start, end - 1))
            used_chars += win_len
            if len(windows) >= max_windows or used_chars >= max_chars - 250:
                break

        windows.sort()
        merged = []
        for s, e in windows:
            if merged and s <= merged[-1][1] + 2:
                merged[-1] = (merged[-1][0], max(merged[-1][1], e))
            else:
                merged.append((s, e))

        parts = []
        total_len = 0
        for wi, (s, e) in enumerate(merged):
            chunk = "\n".join(lines[s : e + 1]).strip()
            if not chunk:
                continue
            prefix = "...\n" if (wi == 0 and s > 0) else ""
            sep = "\n\n[...]\n\n" if parts else ""
            if total_len + len(sep) + len(prefix) + len(chunk) > max_chars:
                rem = max_chars - total_len - len(sep) - len(prefix) - 4
                if rem > 120:
                    parts.append(sep + prefix + chunk[:rem].rstrip() + "...")
                break
            parts.append(sep + prefix + chunk)
            total_len += len(sep) + len(prefix) + len(chunk)

        out = "".join(parts).strip()
        return out if out else body[:max_chars]

    def search_wiki(self, query: str = "", limit: int = 4) -> dict:
        q = str(query or "").strip().lower()
        raw_tokens = [t for t in re.findall(r"[a-z0-9_]+", q) if len(t) >= 2]
        tokens = [t for t in raw_tokens if t not in _WIKI_STOPWORDS] or raw_tokens
        is_lore_q = any(t in _WIKI_LORE_HINTS for t in raw_tokens)
        with self._lock:
            rows = self.conn.execute("SELECT article_id, title, category, body FROM wiki_articles").fetchall()
        toc = [{"id": r["article_id"], "title": r["title"], "category": r["category"]} for r in rows]
        if not q:
            return {"total_articles": len(toc), "toc": toc, "matches": []}
        scored = []
        for r in rows:
            t_low = r["title"].lower()
            id_low = r["article_id"].lower()
            cat_low = (r["category"] or "").lower()
            b_low = r["body"].lower()
            score = 0
            if q == id_low or q == t_low:
                score += 120
            elif len(q) >= 3 and q in t_low:
                score += 60
            if len(q) >= 3 and q in b_low:
                score += 30
            matched_subj = 0
            for tk in tokens:
                tk_hit = False
                if tk in t_low:
                    score += 18
                    tk_hit = True
                if tk in cat_low:
                    score += 10
                    tk_hit = True
                hits = b_low.count(tk)
                if hits:
                    score += min(28, hits * 4)
                    tk_hit = True
                if tk_hit:
                    matched_subj += 1
            if is_lore_q and id_low == "chronicles_of_the_first_crucible" and matched_subj > 0:
                score += 35
            if score > 0:
                scored.append((score, r))
        scored.sort(key=lambda x: x[0], reverse=True)
        lim = max(1, min(_safe_int(limit, 4), 20))
        matches = []
        for idx, (_, r) in enumerate(scored[:lim]):
            budget = 28000 if idx == 0 else 6000
            matches.append({
                "id": r["article_id"],
                "title": r["title"],
                "category": r["category"],
                "excerpt": self._extract_wiki_excerpt(r["body"], q, tokens, max_chars=budget),
            })
        return {"total_articles": len(toc), "toc": toc, "matches": matches}

    def record_cross_chat(self, source: str, actor_name: str, prompt: str, answer: str, discord_id: str = "", is_owner: bool = False):
        with self._lock:
            self.conn.execute(
                """
                INSERT INTO cross_chat_history(ts_sec, source, actor_name, discord_id, prompt, answer, is_owner)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (int(time.time()), str(source), str(actor_name), str(discord_id), str(prompt)[:1500], str(answer)[:2500], 1 if is_owner else 0),
            )
            self.conn.commit()

    def get_recent_cross_chat(self, include_owner: bool = False, limit: int = 12) -> list:
        where = "1=1" if include_owner else "is_owner = 0"
        with self._lock:
            rows = self.conn.execute(
                f"SELECT ts_sec, source, actor_name, prompt, answer FROM cross_chat_history WHERE {where} ORDER BY ts_sec DESC LIMIT ?",
                (max(1, min(_safe_int(limit, 12), 40)),),
            ).fetchall()
            out = [dict(r) for r in rows]
            out.reverse()
            return out

    def record_ide_telemetry(self, receipt_status: str, receipt_text: str, errors=None, meta=None):
        with self._lock:
            self.conn.execute(
                """
                INSERT INTO ide_telemetry(ts_sec, receipt_status, receipt_text, errors_json, meta_json)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    int(time.time()),
                    str(receipt_status or "UNKNOWN")[:60],
                    str(receipt_text or "")[:8000],
                    json.dumps(errors or [], default=str)[:8000],
                    json.dumps(meta or {}, default=str)[:4000],
                ),
            )
            self.conn.execute("DELETE FROM ide_telemetry WHERE id NOT IN (SELECT id FROM ide_telemetry ORDER BY id DESC LIMIT 40)")
            self.conn.commit()

    def get_latest_ide_telemetry(self):
        with self._lock:
            row = self.conn.execute("SELECT * FROM ide_telemetry ORDER BY id DESC LIMIT 1").fetchone()
            if not row:
                return None
            d = dict(row)
            try:
                d["errors"] = json.loads(d.pop("errors_json") or "[]")
            except Exception:
                d["errors"] = []
            try:
                d["meta"] = json.loads(d.pop("meta_json") or "{}")
            except Exception:
                d["meta"] = {}
            return d

    def insert_anticheat_flag(self, flag: dict) -> int:
        if not isinstance(flag, dict):
            return 0
        dedupe_key = str(flag.get("dedupe_key") or "")
        now_s = int(time.time())
        with self._lock:
            if dedupe_key:
                existing = self.conn.execute(
                    "SELECT id FROM anticheat_flags WHERE dedupe_key=? AND ts_sec >= ? LIMIT 1",
                    (dedupe_key, now_s - 21600),
                ).fetchone()
                if existing:
                    return 0
            cur = self.conn.execute(
                """
                INSERT INTO anticheat_flags
                (ts_sec, player_id, player_name, category, severity, score, summary, evidence_json, status, dedupe_key)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
                """,
                (
                    now_s,
                    str(flag.get("player_id") or "unknown"),
                    str(flag.get("player_name") or "unknown"),
                    str(flag.get("category") or "anomaly"),
                    str(flag.get("severity") or "medium"),
                    _safe_float(flag.get("score"), 0.0),
                    str(flag.get("summary") or "")[:600],
                    json.dumps(flag.get("evidence") or {}, default=str)[:6000],
                    dedupe_key,
                ),
            )
            self.conn.commit()
            return int(cur.lastrowid)

    def query_anticheat_flags(self, status: str = "open", player_query: str = "", limit: int = 30) -> list:
        clauses = ["1=1"]
        params = []
        if status and status != "all":
            clauses.append("status = ?")
            params.append(status)
        if player_query:
            esc_pq = player_query.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            pq = f"%{esc_pq}%"
            clauses.append("(LOWER(player_id) LIKE ? ESCAPE '\\' OR LOWER(player_name) LIKE ? ESCAPE '\\')")
            params.extend([pq, pq])
        with self._lock:
            rows = self.conn.execute(
                f"SELECT * FROM anticheat_flags WHERE {' AND '.join(clauses)} ORDER BY ts_sec DESC LIMIT ?",
                params + [max(1, min(_safe_int(limit, 30), 100))],
            ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                try:
                    d["evidence"] = json.loads(d.pop("evidence_json") or "{}")
                except Exception:
                    d["evidence"] = {}
                out.append(d)
            return out

    def update_anticheat_flag_status(self, flag_id: int, new_status: str) -> bool:
        if new_status not in ("open", "reviewed", "dismissed", "confirmed"):
            return False
        fid = _safe_int(flag_id, -1)
        if fid <= 0:
            return False
        with self._lock:
            cur = self.conn.execute("UPDATE anticheat_flags SET status=? WHERE id=?", (new_status, fid))
            self.conn.commit()
            return cur.rowcount > 0

    def save_user_fact(self, user_key: str, fact_key: str, fact_value: str):
        with self._lock:
            self.conn.execute(
                "INSERT OR REPLACE INTO user_memory(user_key, fact_key, fact_value, updated_ts) VALUES(?, ?, ?, ?)",
                (str(user_key).strip().lower(), str(fact_key).strip().lower(), str(fact_value).strip()[:400], int(time.time())),
            )
            self.conn.commit()

    def get_user_facts(self, user_key: str) -> dict:
        if not user_key:
            return {}
        with self._lock:
            rows = self.conn.execute(
                "SELECT fact_key, fact_value FROM user_memory WHERE user_key=?",
                (str(user_key).strip().lower(),),
            ).fetchall()
            return {r["fact_key"]: r["fact_value"] for r in rows}
