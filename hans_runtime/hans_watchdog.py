#!/usr/bin/env python3
import hashlib, json, os, signal, subprocess, sys, time, urllib.error, urllib.request

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
DAEMON_PATH = os.path.join(SCRIPT_DIR, "hans_agy_daemon.py")
IPC_DIR = os.path.join(ROOT_DIR, ".hans_ipc")
PID_FILE = os.path.join(IPC_DIR, "watchdog.pid")
DAEMON_PID_FILE = os.path.join(IPC_DIR, "daemon.pid")
HEARTBEAT_FILE = os.path.join(IPC_DIR, "heartbeat.json")
RESTART_FLAG_FILE = os.path.join(IPC_DIR, "restart_requested.json")
LOG_FILE = os.path.join(IPC_DIR, "watchdog.log")
DAEMON_LOG = os.path.join(IPC_DIR, "daemon_watchdog.log")
STATUS_FILE = os.path.join(IPC_DIR, "watchdog_status.json")
BASE_URLS = ("http://127.0.0.1:18991", "http://127.0.0.1:8085", "http://127.0.0.1:8888", "http://127.0.0.1:8080")
PING_URLS = tuple(u + "/ping" for u in BASE_URLS)
HISCORES_URL = "https://runestone-live-world.tyler-helton.workers.dev/api/hiscores"
HEALTH_CHECK_INTERVAL_SEC = 60.0

def _daemon_sha1():
    try:
        with open(DAEMON_PATH, "rb") as f:
            return hashlib.sha1(f.read()).hexdigest()
    except Exception:
        return ""

def _trigger_daemon_reload(timeout=4.0):
    for base in BASE_URLS:
        try:
            req = urllib.request.Request(
                base + "/reload",
                data=b'{"force_cancel":true}',
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=timeout) as r:
                if r.status == 200:
                    return True
        except Exception:
            pass
    return False

def _http_get_json(url, timeout=5.0):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; HansWatchdog/1.0)"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read().decode("utf-8", errors="replace")
            return r.status, json.loads(body)
    except urllib.error.HTTPError as he:
        return he.code, None
    except Exception as exc:
        return 0, {"error": str(exc)}

def _run_external_health_checks(prev_state):
    discord = {"online": False, "last_error": "daemon_unreachable", "url": ""}
    for base in BASE_URLS:
        st, data = _http_get_json(base + "/discord/status", timeout=3.0)
        if st == 200 and isinstance(data, dict):
            discord = {
                "online": bool(data.get("online")),
                "last_error": str(data.get("last_error") or ""),
                "url": str(data.get("url") or ""),
            }
            break
    hs_status, _ = _http_get_json(HISCORES_URL, timeout=6.0)
    snap = {
        "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "discord": discord,
        "hiscores_status": hs_status,
        "hiscores_ok": hs_status == 200,
    }
    try:
        os.makedirs(IPC_DIR, exist_ok=True)
        with open(STATUS_FILE, "w", encoding="utf-8") as f:
            json.dump(snap, f, indent=2)
    except Exception:
        pass
    if prev_state.get("discord_online") != discord["online"] or prev_state.get("discord_err") != discord["last_error"]:
        _log(f"Discord bridge online={discord['online']} err={discord['last_error'] or 'none'}")
    if prev_state.get("hiscores_status") != hs_status:
        _log(f"Hiscores probe status={hs_status}")
    return {"discord_online": discord["online"], "discord_err": discord["last_error"], "hiscores_status": hs_status}

def _log(msg):
    try:
        os.makedirs(IPC_DIR, exist_ok=True)
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}\n")
    except Exception:
        pass

def _pid_running(pid):
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False

def _is_proc_script(pid, script_name):
    if not pid or pid <= 0 or not _pid_running(pid):
        return False
    if os.path.isdir("/proc"):
        try:
            raw = open(f"/proc/{pid}/cmdline", "rb").read().decode("utf-8", errors="ignore")
            return script_name in raw
        except Exception:
            return False
    return True

def _reclaim_hung_daemon():
    my_pid = os.getpid()
    targets = set()
    if os.path.isfile(DAEMON_PID_FILE):
        try:
            dpid = int(open(DAEMON_PID_FILE, "r", encoding="utf-8").read().strip())
            if dpid != my_pid and _is_proc_script(dpid, "hans_agy_daemon.py"):
                targets.add(dpid)
        except Exception:
            pass
    if os.path.isdir("/proc"):
        try:
            for ent in os.listdir("/proc"):
                if ent.isdigit():
                    pid = int(ent)
                    if pid != my_pid and _is_proc_script(pid, "hans_agy_daemon.py"):
                        targets.add(pid)
        except Exception:
            pass
    if not targets:
        return 0
    for pid in targets:
        try:
            os.kill(pid, signal.SIGTERM)
        except Exception:
            pass
    deadline = time.time() + 1.6
    while time.time() < deadline:
        if not any(_pid_running(p) for p in targets):
            break
        time.sleep(0.15)
    for pid in targets:
        if _pid_running(pid):
            try:
                os.kill(pid, signal.SIGKILL)
            except Exception:
                pass
    time.sleep(0.2)
    _log("Reclaimed hung daemon pids=" + ",".join(str(p) for p in sorted(targets)))
    return len(targets)

def _self_sha1():
    try:
        with open(os.path.abspath(__file__), "rb") as f:
            return hashlib.sha1(f.read()).hexdigest()
    except Exception:
        return ""

def _is_daemon_alive(timeout=1.5, http_only=False):
    for url in PING_URLS:
        try:
            with urllib.request.urlopen(url, timeout=timeout) as r:
                if r.status == 200:
                    raw = r.read()
                    data = json.loads(raw.decode("utf-8", errors="replace"))
                    if not isinstance(data, dict) or not data.get("ok") or data.get("reloading"):
                        return False
                    has_ipc_age = isinstance(data.get("ipc_age_sec"), (int, float))
                    if has_ipc_age and float(data["ipc_age_sec"]) > 35.0:
                        return False
                    if not http_only and not has_ipc_age and os.path.isfile(HEARTBEAT_FILE):
                        if (time.time() - os.path.getmtime(HEARTBEAT_FILE)) > 45.0:
                            return False
                    return True
        except Exception:
            pass
    if not http_only and os.path.isfile(HEARTBEAT_FILE):
        try:
            hb_age = time.time() - os.path.getmtime(HEARTBEAT_FILE)
            if hb_age <= 16.0:
                _log(f"HTTP /ping unreachable across all ports while heartbeat.json is fresh ({hb_age:.1f}s); treating daemon as unhealthy")
        except Exception:
            pass
    return False

def _spawn_daemon():
    if not os.path.isfile(DAEMON_PATH):
        _log(f"Missing daemon script: {DAEMON_PATH}")
        return False
    os.makedirs(IPC_DIR, exist_ok=True)
    try:
        with open(DAEMON_PATH, "rb") as _df:
            compile(_df.read().decode("utf-8"), DAEMON_PATH, "exec")
    except Exception as syn_exc:
        _log(f"CRITICAL: hans_agy_daemon.py failed compile check: {type(syn_exc).__name__}: {syn_exc}")
        try:
            bak_daemon = os.path.join(ROOT_DIR, "hans_backup", "hans_runtime", "hans_agy_daemon.py")
            if not os.path.isfile(bak_daemon):
                bak_daemon = os.path.join(ROOT_DIR, "hans_backup", "hans_agy_daemon.py")
            if os.path.isfile(bak_daemon):
                raw_bak = open(bak_daemon, "rb").read()
                compile(raw_bak.decode("utf-8"), DAEMON_PATH, "exec")
                with open(DAEMON_PATH, "wb") as _wf:
                    _wf.write(raw_bak)
                _log("Auto-healed broken hans_agy_daemon.py from hans_backup/")
            else:
                return False
        except Exception as heal_exc:
            _log(f"Backup heal failed: {heal_exc}")
            return False
    _reclaim_hung_daemon()
    try:
        with open(DAEMON_LOG, "ab") as log_f:
            kw = {
                "cwd": ROOT_DIR,
                "stdin": subprocess.DEVNULL,
                "stdout": log_f,
                "stderr": log_f,
                "close_fds": True,
            }
            if os.name == "nt":
                kw["creationflags"] = 0x00000008 | 0x00000200
            else:
                kw["start_new_session"] = True
            proc = subprocess.Popen([sys.executable, DAEMON_PATH], **kw)
        _log(f"Spawned hans_agy_daemon.py (pid={proc.pid})")
        deadline = time.time() + 12.0
        while time.time() < deadline:
            if _is_daemon_alive(1.0, http_only=True):
                _log("Daemon ping OK")
                return True
            rc = proc.poll()
            if rc is not None:
                _log("Daemon exited early with code=" + str(rc))
                return False
            time.sleep(0.5)
        _log("Daemon spawned but ping timed out")
        return False
    except Exception as exc:
        _log(f"Failed to spawn daemon: {exc}")
        return False

def _heal_daemon_and_launchers():
    import re as _re
    if os.path.isfile(DAEMON_PATH):
        try:
            with open(DAEMON_PATH, "r", encoding="utf-8") as _df:
                _dsrc = _df.read()
            compile(_dsrc, DAEMON_PATH, "exec")
        except IndentationError:
            _dfixed = _re.sub(
                r"except Exception as _ex:\n[ \t]*try:\n[ \t]*os\.makedirs\(IPC_DIR, exist_ok=True\)\n[ \t]*with open\([^\n]+\) as _cf:\n[ \t]*_cf\.write\([^\n]+\)\n[ \t]*except Exception:[ \t]*pass\n[ \t]*raise",
                'except Exception as _ex:\n                try:\n                    os.makedirs(IPC_DIR, exist_ok=True)\n                    with open(os.path.join(IPC_DIR, "daemon_crash.log"), "a", encoding="utf-8") as _cf:\n                        _cf.write(f"[{datetime.now(timezone.utc).isoformat()}] execv failed: {type(_ex).__name__}: {_ex}\\n")\n                except Exception:\n                    pass\n                raise',
                _dsrc,
                count=1,
            )
            if _dfixed != _dsrc:
                with open(DAEMON_PATH, "w", encoding="utf-8", newline="\n") as _wf:
                    _wf.write(_dfixed)
                _log("Auto-repaired IndentationError in hans_runtime/hans_agy_daemon.py")
    if os.name != "nt":
        desktop_fp = os.path.expanduser("~/.local/share/applications/hans-control-center.desktop")
        app_inst = os.path.join(SCRIPT_DIR, "install_hans_app.py")
        needs_sync = not os.path.isfile(desktop_fp)
        if not needs_sync:
            try:
                needs_sync = "hans_runtime/hans_control_app.py" not in open(desktop_fp, "r", encoding="utf-8", errors="ignore").read()
            except Exception:
                needs_sync = True
        if needs_sync and os.path.isfile(app_inst):
            try:
                subprocess.run([sys.executable, app_inst], cwd=ROOT_DIR, capture_output=True, text=True, timeout=20)
                _log("Updated desktop & systemd launchers to hans_runtime/")
            except Exception:
                pass

def _acquire_lock():
    os.makedirs(IPC_DIR, exist_ok=True)
    _heal_daemon_and_launchers()
    my_pid = os.getpid()
    my_sha = _self_sha1()
    live_sha = ""
    sha_fp = os.path.join(IPC_DIR, "watchdog.sha1")
    if os.path.isfile(sha_fp):
        try:
            live_sha = open(sha_fp, "r", encoding="utf-8").read().strip()
        except Exception:
            live_sha = ""
    if os.path.isfile(PID_FILE):
        try:
            old_pid = int(open(PID_FILE, "r", encoding="utf-8").read().strip())
            if old_pid != my_pid and _is_proc_script(old_pid, "hans_watchdog.py"):
                if my_sha and live_sha == my_sha and _is_proc_script(old_pid, "hans_runtime/hans_watchdog.py"):
                    return False
        except Exception:
            pass
    stale_pids = set()
    if os.path.isdir("/proc"):
        try:
            for ent in os.listdir("/proc"):
                if ent.isdigit() and int(ent) != my_pid:
                    pid = int(ent)
                    raw = open(f"/proc/{pid}/cmdline", "rb").read().decode("utf-8", errors="ignore")
                    if "hans_watchdog.py" in raw:
                        stale_pids.add(pid)
                    elif "hans_control_app.py" in raw and "--headless" in raw and "hans_runtime" not in raw:
                        stale_pids.add(pid)
        except Exception:
            pass
    for sp in stale_pids:
        try:
            os.kill(sp, signal.SIGTERM)
        except Exception:
            pass
    if stale_pids:
        time.sleep(0.4)
        for sp in stale_pids:
            if _pid_running(sp):
                try:
                    os.kill(sp, signal.SIGKILL)
                except Exception:
                    pass
        _log("Replaced stale watchdog/supervisor pids=" + ",".join(str(p) for p in sorted(stale_pids)))
    with open(PID_FILE, "w", encoding="utf-8") as f:
        f.write(str(my_pid))
    return True

def main():
    if "--recycle" in sys.argv:
        _log("Executing --recycle: reclaiming hung/zombie daemon and respawning...")
        ok = _spawn_daemon()
        print("AGY daemon recycled OK." if ok else "AGY daemon recycle failed.")
        if not ok:
            sys.exit(1)
        return
    if "--once" in sys.argv:
        if _is_daemon_alive():
            print("AGY daemon already running.")
            return
        print("AGY daemon started." if _spawn_daemon() else "Failed to confirm AGY daemon startup.")
        return
    if not _acquire_lock():
        return
    boot_wd_sha1 = _self_sha1()
    try:
        os.makedirs(IPC_DIR, exist_ok=True)
        with open(os.path.join(IPC_DIR, "watchdog.sha1"), "w", encoding="utf-8") as sf:
            sf.write(boot_wd_sha1)
    except Exception:
        pass
    _log(f"Watchdog started (pid={os.getpid()}, sha1={boot_wd_sha1[:8]})")
    if not _is_daemon_alive(1.0):
        _log("Daemon offline at watchdog boot; spawning immediately...")
        _spawn_daemon()
    miss_count = 0
    last_sha1 = _daemon_sha1()
    last_worker_sha1 = ""
    def _worker_sha1():
        import hashlib
        base = ROOT_DIR
        h = hashlib.sha1()
        found = False
        for rel in ("cloudflare_worker/worker.mjs", "cloudflare_worker/wrangler.json"):
            p = os.path.join(base, rel)
            if os.path.isfile(p):
                with open(p, "rb") as f:
                    h.update(f.read())
                found = True
        return h.hexdigest() if found else ""
    def _deploy_worker():
        import subprocess
        base = ROOT_DIR
        tok_path = os.path.join(base, ".cf_token")
        cw_dir = os.path.join(base, "cloudflare_worker")
        if not os.path.isfile(tok_path) or not os.path.isdir(cw_dir):
            _log("Worker deploy skipped: missing .cf_token or cloudflare_worker/")
            return False
        env = os.environ.copy()
        try:
            with open(tok_path, "r", encoding="utf-8", errors="replace") as f:
                for raw in f:
                    ln = raw.strip()
                    if ln.startswith("CLOUDFLARE_API_TOKEN="):
                        val = ln.split("=", 1)[1].strip().strip('"').strip("'")
                        if val:
                            env["CLOUDFLARE_API_TOKEN"] = val
        except Exception as e:
            _log(f"Worker deploy token read error: {e}")
            return False
        if not env.get("CLOUDFLARE_API_TOKEN"):
            _log("Worker deploy skipped: empty CLOUDFLARE_API_TOKEN")
            return False
        try:
            r = subprocess.run(["wrangler", "deploy"], cwd=cw_dir, env=env, capture_output=True, text=True, timeout=60)
            if r.returncode == 0:
                _log("Worker auto-deploy OK")
                return True
            _log(f"Worker auto-deploy ERR (rc={r.returncode}): {(r.stderr or r.stdout or '')[:180].strip()}")
            return False
        except Exception as e:
            _log(f"Worker auto-deploy EXC: {e}")
            return False
    last_worker_sha1 = _worker_sha1()
    def _process_watchdog_tasks():
        import json, subprocess
        ipc = os.path.join(ROOT_DIR, ".hans_ipc")
        q_path = os.path.join(ipc, "watchdog_tasks.json")
        r_path = os.path.join(ipc, "watchdog_task_results.json")
        if not os.path.isfile(q_path):
            return
        try:
            raw = open(q_path, "r", encoding="utf-8", errors="replace").read().strip()
            os.unlink(q_path)
            if not raw:
                return
            tasks = json.loads(raw)
            if isinstance(tasks, dict):
                tasks = [tasks]
            if not isinstance(tasks, list):
                return
        except Exception as e:
            _log(f"Task queue read ERR: {e}")
            return
        results = []
        if os.path.isfile(r_path):
            try:
                prev = json.load(open(r_path, "r", encoding="utf-8", errors="replace"))
                if isinstance(prev, list):
                    results = prev[-40:]
            except Exception:
                results = []
        for t in tasks:
            if not isinstance(t, dict) or not t.get("cmd"):
                continue
            tid = str(t.get("id") or int(time.time() * 1000))
            cmd = t["cmd"]
            cwd = t.get("cwd") or ROOT_DIR
            timeout = int(t.get("timeout") or 120)
            ts = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            try:
                pr = subprocess.run(cmd, shell=isinstance(cmd, str), cwd=cwd, capture_output=True, text=True, timeout=timeout)
                rec = {"id": tid, "ts": ts, "ok": pr.returncode == 0, "rc": pr.returncode, "stdout": (pr.stdout or "")[-2000:], "stderr": (pr.stderr or "")[-2000:]}
                _log(f"Task {tid} finished rc={pr.returncode}")
            except Exception as e:
                rec = {"id": tid, "ts": ts, "ok": False, "rc": -1, "stdout": "", "stderr": str(e)}
                _log(f"Task {tid} EXC: {e}")
            results.append(rec)
        try:
            os.makedirs(ipc, exist_ok=True)
            open(r_path, "w", encoding="utf-8").write(json.dumps(results[-50:], indent=2))
        except Exception as e:
            _log(f"Task results write ERR: {e}")
    last_health_ts = 0.0
    health_state = {}
    try:
        while True:
            try:
                cur_wd_sha1 = _self_sha1()
                if cur_wd_sha1 and boot_wd_sha1 and cur_wd_sha1 != boot_wd_sha1:
                    self_fp = os.path.abspath(__file__)
                    compile(open(self_fp, "rb").read().decode("utf-8"), self_fp, "exec")
                    _log(f"Watchdog script updated ({boot_wd_sha1[:8]} -> {cur_wd_sha1[:8]}); hot-execing...")
                    os.execv(sys.executable, [sys.executable, self_fp] + sys.argv[1:])
                _process_watchdog_tasks()
                stale_restart_req = False
                if os.path.isfile(RESTART_FLAG_FILE):
                    try:
                        if (time.time() - os.path.getmtime(RESTART_FLAG_FILE)) >= 4.0:
                            os.unlink(RESTART_FLAG_FILE)
                            stale_restart_req = True
                    except Exception:
                        pass
                if stale_restart_req:
                    _log("Consumed stale restart_requested.json; recycling daemon...")
                    _trigger_daemon_reload()
                    time.sleep(1.5)
                    if not _is_daemon_alive(1.2):
                        _spawn_daemon()
                    last_sha1 = _daemon_sha1()
                    miss_count = 0
                    time.sleep(2.5)
                    continue
                if _is_daemon_alive(1.8):
                    miss_count = 0
                    cur_sha1 = _daemon_sha1()
                    if cur_sha1 and last_sha1 and cur_sha1 != last_sha1:
                        _log(f"Daemon script changed ({last_sha1[:8]} -> {cur_sha1[:8]}); triggering /reload...")
                        _trigger_daemon_reload()
                        came_back = False
                        for _ri in range(5):
                            time.sleep(1.1)
                            if _is_daemon_alive(1.2):
                                came_back = True
                                break
                        if not came_back:
                            _log("Daemon did not recover after /reload; reclaiming & spawning fresh process...")
                            _spawn_daemon()
                        last_sha1 = cur_sha1
                        last_health_ts = 0.0
                    cur_worker_sha1 = _worker_sha1()
                    if cur_worker_sha1 and last_worker_sha1 and cur_worker_sha1 != last_worker_sha1:
                        _log(f"Worker changed ({last_worker_sha1[:8]} -> {cur_worker_sha1[:8]}); auto-deploying...")
                        _deploy_worker()
                        last_worker_sha1 = cur_worker_sha1
                        last_health_ts = 0.0
                    now = time.time()
                    if (now - last_health_ts) >= HEALTH_CHECK_INTERVAL_SEC:
                        health_state = _run_external_health_checks(health_state)
                        last_health_ts = now
                    time.sleep(4.0)
                    continue
                miss_count += 1
                if miss_count >= 2:
                    _log("Daemon offline (" + str(miss_count) + " misses); reclaiming & restarting...")
                    _spawn_daemon()
                    last_sha1 = _daemon_sha1()
                    last_health_ts = 0.0
                    miss_count = 0
                    time.sleep(3.5)
                else:
                    time.sleep(1.5)
            except Exception as loop_exc:
                _log(f"Watchdog monitor loop error: {loop_exc}")
                time.sleep(2.0)
    finally:
        try:
            if os.path.isfile(PID_FILE) and int(open(PID_FILE).read().strip()) == os.getpid():
                os.unlink(PID_FILE)
        except Exception:
            pass

if __name__ == "__main__":
    main()
