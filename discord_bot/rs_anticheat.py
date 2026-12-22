"""
RuneStone Hans Discord Bot — Deterministic Anti-Cheat & RWT Anomaly Detector
Runs lightweight statistical checks on SQLite game_events & market_logs without wasting AI tokens.
Owner-only alerts and forensic player dossiers for Hans investigation.
"""
import math
import statistics
import time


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


def _safe_cv(values: list) -> float:
    if len(values) < 5:
        return 1.0
    mean = statistics.mean(values)
    if mean <= 0:
        return 1.0
    stdev = statistics.pstdev(values)
    return stdev / mean


def evaluate_ingested_events(db, events: list, market_entries: list = None) -> list:
    """
    Runs cheap deterministic detectors over newly ingested events & market logs.
    Returns a list of newly inserted high/medium/critical flag dicts ready for owner alerting.
    """
    new_flags = []
    touched_players = {}
    for ev in (events or []):
        if not isinstance(ev, dict):
            continue
        pid = str(ev.get("player_id") or "").strip()
        pname = str(ev.get("player_name") or pid).strip()
        if pid and pid.lower() not in ("unknown", "system"):
            touched_players[pid] = pname

    for pid, pname in touched_players.items():
        # 1. Botter Cadence Detector (inhumanly uniform intervals across >= 20 action events)
        recent_actions = db.query_game_events(player_id=pid, hours=4, limit=80)
        action_ts = sorted(
            _safe_int(r.get("ts_sec"))
            for r in recent_actions
            if r.get("event_type") in ("kill", "craft", "action", "gather", "agility", "click") and _safe_int(r.get("ts_sec")) > 0
        )
        if len(action_ts) >= 20:
            deltas = [action_ts[i] - action_ts[i - 1] for i in range(1, len(action_ts)) if 0 < (action_ts[i] - action_ts[i - 1]) <= 120]
            if len(deltas) >= 18:
                cv = _safe_cv(deltas)
                avg_d = statistics.mean(deltas)
                if cv < 0.035 and avg_d >= 1.0:
                    flag = {
                        "player_id": pid,
                        "player_name": pname,
                        "category": "botting_cadence",
                        "severity": "high" if cv < 0.015 else "medium",
                        "score": round((1.0 - min(1.0, cv)) * 100.0, 1),
                        "summary": f"{pname} shows robotic action cadence: {len(deltas)} consecutive intervals averaging {avg_d:.2f}s (CV={cv:.4f}).",
                        "evidence": {"sample_count": len(deltas), "mean_interval_sec": round(avg_d, 3), "cv": round(cv, 5)},
                        "dedupe_key": f"cadence:{pid}:{int(time.time() // 3600)}",
                    }
                    fid = db.insert_anticheat_flag(flag)
                    if fid:
                        flag["id"] = fid
                        new_flags.append(flag)

        # 2. Continuous Unbroken Uptime Detector (>16h continuous active ticks with no gap > 10m)
        day_events = db.query_game_events(player_id=pid, hours=24, limit=200)
        all_ts = sorted(set(_safe_int(r.get("ts_sec")) for r in day_events if _safe_int(r.get("ts_sec")) > 0))
        if len(all_ts) >= 30:
            run_start = all_ts[0]
            longest_run_sec = 0
            for i in range(1, len(all_ts)):
                gap = all_ts[i] - all_ts[i - 1]
                if gap > 600:
                    longest_run_sec = max(longest_run_sec, all_ts[i - 1] - run_start)
                    run_start = all_ts[i]
            longest_run_sec = max(longest_run_sec, all_ts[-1] - run_start)
            if longest_run_sec >= 16 * 3600:
                hrs = round(longest_run_sec / 3600.0, 2)
                flag = {
                    "player_id": pid,
                    "player_name": pname,
                    "category": "impossible_uptime",
                    "severity": "critical" if hrs >= 21.0 else "high",
                    "score": min(100.0, round(hrs * 4.5, 1)),
                    "summary": f"{pname} logged {hrs}h of unbroken active gameplay without a 10-minute pause.",
                    "evidence": {"continuous_hours": hrs, "events_24h": len(all_ts)},
                    "dedupe_key": f"uptime:{pid}:{int(time.time() // 21600)}",
                }
                fid = db.insert_anticheat_flag(flag)
                if fid:
                    flag["id"] = fid
                    new_flags.append(flag)

        # 3. Abnormal Kill/XP Rate Spike Detector (flags extreme burst velocity)
        if hasattr(db, "count_game_events"):
            hour_kills_cnt = db.count_game_events(event_type="kill", player_id=pid, hours=1)
        else:
            hour_kills_cnt = len([r for r in recent_actions if r.get("event_type") == "kill" and _safe_int(r.get("ts_sec")) >= int(time.time()) - 3600])
        if hour_kills_cnt >= 1200:
            flag = {
                "player_id": pid,
                "player_name": pname,
                "category": "abnormal_kill_rate",
                "severity": "critical" if hour_kills_cnt >= 2400 else "high",
                "score": min(100.0, round(hour_kills_cnt / 25.0, 1)),
                "summary": f"{pname} recorded {hour_kills_cnt} kills in the last 60 minutes.",
                "evidence": {"kills_last_hour": hour_kills_cnt},
                "dedupe_key": f"killrate:{pid}:{int(time.time() // 3600)}",
            }
            fid = db.insert_anticheat_flag(flag)
            if fid:
                flag["id"] = fid
                new_flags.append(flag)

    # 4. RWT / Lopsided Trade & Market Gold-Funneling Detector
    for m in (market_entries or []):
        if not isinstance(m, dict):
            continue
        kind = str(m.get("event_kind") or "").lower()
        item_name = str(m.get("item_name") or "").strip()
        unit_gp = _safe_int(m.get("unit_price_gp"), 0)
        qty_val = max(1, _safe_int(m.get("qty"), 1))
        total_gp = _safe_int(m.get("total_gp"), unit_gp * qty_val)
        seller_id = str(m.get("seller_id") or m.get("seller_name") or "").strip()
        seller_name = str(m.get("seller_name") or seller_id or "Unknown").strip()
        buyer_id = str(m.get("buyer_id") or m.get("buyer_name") or "").strip()
        buyer_name = str(m.get("buyer_name") or buyer_id or "Unknown").strip()
        payload = m.get("payload") if isinstance(m.get("payload"), dict) else {}

        # Direct player-to-player lopsided trade
        if kind == "trade":
            given_gp = _safe_int(payload.get("seller_value_gp"), total_gp)
            recv_gp = _safe_int(payload.get("buyer_value_gp"), 0)
            big, small = max(given_gp, recv_gp), min(given_gp, recv_gp)
            if big >= 5_000_000 and (small == 0 or (big / max(1, small)) >= 10.0):
                ratio_str = "one-way" if small == 0 else f"{big / small:.1f}x"
                flag = {
                    "player_id": seller_id or buyer_id or "unknown",
                    "player_name": f"{seller_name} <-> {buyer_name}",
                    "category": "rwt_lopsided_trade",
                    "severity": "critical" if big >= 50_000_000 else "high",
                    "score": min(100.0, round(math.log10(max(10, big)) * 12.0, 1)),
                    "summary": f"Lopsided trade ({ratio_str}) between {seller_name} and {buyer_name}: {big:,} GP vs {small:,} GP.",
                    "evidence": {"seller": seller_name, "buyer": buyer_name, "seller_gp": given_gp, "buyer_gp": recv_gp, "item": item_name},
                    "dedupe_key": f"rwt_trade:{seller_id}:{buyer_id}:{big}:{int(time.time() // 1800)}",
                }
                fid = db.insert_anticheat_flag(flag)
                if fid:
                    flag["id"] = fid
                    new_flags.append(flag)

        # Market price manipulation / gold funneling (>5x median price on high-GP buyout)
        elif kind in ("buy", "sell", "filled") and item_name and total_gp >= 2_500_000 and unit_gp > 0:
            hist = db.query_market_logs(item_query=item_name, days=14, limit=40)
            item_low = item_name.lower()
            prices = [
                _safe_int(r.get("unit_price_gp"), 0)
                for r in (hist.get("recent_entries") or [])
                if str(r.get("item_name_low") or r.get("item_name") or "").strip().lower() == item_low
                and _safe_int(r.get("unit_price_gp"), 0) > 0
            ]
            if len(prices) >= 6:
                med = statistics.median(prices)
                if med > 0 and unit_gp >= med * 5.0:
                    mult = round(unit_gp / med, 2)
                    flag = {
                        "player_id": buyer_id or seller_id or "unknown",
                        "player_name": f"{buyer_name} <- {seller_name}",
                        "category": "rwt_market_funneling",
                        "severity": "critical" if total_gp >= 25_000_000 else "high",
                        "score": min(100.0, round(mult * 10.0, 1)),
                        "summary": f"Suspicious Market Square buyout: {buyer_name} paid {unit_gp:,} GP/ea ({mult}x median {int(med):,} GP) to {seller_name} for {item_name} (total {total_gp:,} GP).",
                        "evidence": {"item": item_name, "unit_gp": unit_gp, "median_gp": int(med), "multiplier": mult, "total_gp": total_gp, "seller": seller_name, "buyer": buyer_name},
                        "dedupe_key": f"rwt_mkt:{seller_id}:{buyer_id}:{item_name.lower()}:{int(time.time() // 1800)}",
                    }
                    fid = db.insert_anticheat_flag(flag)
                    if fid:
                        flag["id"] = fid
                        new_flags.append(flag)

    return new_flags


def build_player_forensic_dossier(db, player_query: str, hours: int = 72) -> dict:
    """Builds a compact owner-only investigation packet for Hans to analyze a suspect player."""
    safe_hours = max(1, _safe_int(hours, 72))
    player = db.get_player(player_query)
    if player:
        events = db.query_game_events(player_id=player["player_id"], hours=safe_hours, limit=120)
    else:
        events = db.query_game_events(player_query=player_query, hours=safe_hours, limit=120)
    market = db.query_market_logs(player_query=player_query, days=max(1, safe_hours // 24), limit=40)
    flags = db.query_anticheat_flags(status="all", player_query=player_query, limit=25)

    type_counts = {}
    action_ts = []
    for ev in events:
        et = ev.get("event_type", "other")
        type_counts[et] = type_counts.get(et, 0) + 1
        if et in ("kill", "craft", "action", "gather", "agility", "click"):
            ts_val = _safe_int(ev.get("ts_sec"))
            if ts_val > 0:
                action_ts.append(ts_val)
    action_ts.sort()
    deltas = [action_ts[i] - action_ts[i - 1] for i in range(1, len(action_ts)) if 0 < (action_ts[i] - action_ts[i - 1]) <= 120]
    cadence_stats = {
        "samples": len(deltas),
        "mean_sec": round(statistics.mean(deltas), 3) if deltas else None,
        "cv": round(_safe_cv(deltas), 5) if len(deltas) >= 5 else None,
    }
    return {
        "player_profile": player,
        "window_hours": hours,
        "event_counts_by_type": type_counts,
        "action_cadence_metrics": cadence_stats,
        "anticheat_flags": flags,
        "market_and_trade_history": market.get("recent_entries", [])[:25],
        "recent_events_tail": events[:30],
    }
