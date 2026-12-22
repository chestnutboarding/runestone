#!/usr/bin/env python3
"""Standalone desktop control app & background supervisor for RuneStone Hans + AGY."""
import hashlib
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.request

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
DAEMON_PATH = os.path.join(SCRIPT_DIR, "hans_agy_daemon.py")
EXT_DIR = os.path.join(ROOT_DIR, "hans_extension")
IPC_DIR = os.path.join(ROOT_DIR, ".hans_ipc")
DAEMON_LOG = os.path.join(IPC_DIR, "daemon_app.log")
APP_LOG = os.path.join(IPC_DIR, "control_app.log")
PID_FILE = os.path.join(IPC_DIR, "control_supervisor.pid")
PING_URLS = (
    "http://127.0.0.1:18991/ping",
    "http://127.0.0.1:8085/ping",
    "http://127.0.0.1:8888/ping",
    "http://127.0.0.1:8080/ping",
)
CDP_URL = "http://127.0.0.1:9222/json/version"
BROWSER_CANDIDATES = ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable")
RUNESTONE_URL = "https://runestone.club"


def _log(msg, cb=None):
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    try:
        os.makedirs(IPC_DIR, exist_ok=True)
        with open(APP_LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass
    if cb:
        try:
            cb(line)
        except Exception:
            pass


def _http_ok(url, timeout=1.5):
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            if r.status != 200:
                return False
            if url.endswith("/ping"):
                import json as _json
                data = _json.loads(r.read().decode("utf-8", errors="replace"))
                if not isinstance(data, dict) or not data.get("ok") or data.get("reloading"):
                    return False
                if isinstance(data.get("ipc_age_sec"), (int, float)):
                    return float(data["ipc_age_sec"]) <= 35.0
                hb_fp = os.path.join(IPC_DIR, "heartbeat.json")
                if os.path.isfile(hb_fp) and (time.time() - os.path.getmtime(hb_fp)) > 60.0:
                    return False
            return True
    except Exception:
        return False


def is_daemon_alive(timeout=1.5):
    return any(_http_ok(u, timeout) for u in PING_URLS)


def is_browser_cdp_alive(timeout=1.0):
    return _http_ok(CDP_URL, timeout)


def find_browser():
    for name in BROWSER_CANDIDATES:
        path = shutil.which(name)
        if path:
            return path
    return None


def _popen_kwargs():
    kw = {"cwd": ROOT_DIR, "stdin": subprocess.DEVNULL}
    if os.name == "nt":
        kw["creationflags"] = 0x00000008 | 0x00000200
    else:
        kw["start_new_session"] = True
    return kw


def _self_sha1():
    try:
        with open(os.path.abspath(__file__), "rb") as f:
            return hashlib.sha1(f.read()).hexdigest()
    except Exception:
        return ""


def _ensure_watchdog_alive():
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
    wd_path = os.path.join(SCRIPT_DIR, "hans_watchdog.py")
    if not os.path.isfile(wd_path):
        return
    wd_pid_fp = os.path.join(IPC_DIR, "watchdog.pid")
    wd_sha_fp = os.path.join(IPC_DIR, "watchdog.sha1")
    disk_wd_sha = ""
    try:
        disk_wd_sha = hashlib.sha1(open(wd_path, "rb").read()).hexdigest()
    except Exception:
        disk_wd_sha = ""
    live_wd_sha = ""
    if os.path.isfile(wd_sha_fp):
        try:
            live_wd_sha = open(wd_sha_fp, "r", encoding="utf-8").read().strip()
        except Exception:
            live_wd_sha = ""
    alive = False
    if os.path.isfile(wd_pid_fp):
        try:
            wpid = int(open(wd_pid_fp, "r", encoding="utf-8").read().strip())
            os.kill(wpid, 0)
            if os.path.isdir("/proc"):
                cmd_s = open(f"/proc/{wpid}/cmdline", "rb").read().decode("utf-8", errors="ignore")
                alive = ("hans_runtime/hans_watchdog.py" in cmd_s) and (not disk_wd_sha or live_wd_sha == disk_wd_sha)
            else:
                alive = True
        except Exception:
            alive = False
    if not alive:
        try:
            wkw = _popen_kwargs()
            wkw["stdout"] = subprocess.DEVNULL
            wkw["stderr"] = subprocess.DEVNULL
            wkw["close_fds"] = True
            subprocess.Popen([sys.executable, wd_path], **wkw)
        except Exception:
            pass


class HansSupervisor:
    def __init__(self, log_cb=None):
        self.log_cb = log_cb
        self.daemon_proc = None
        self.browser_proc = None
        self.running = True
        self.auto_heal = True
        self._lock = threading.Lock()
        self._last_restart_at = 0.0

    def log(self, msg):
        _log(msg, self.log_cb)

    def start_daemon(self, force=False):
        with self._lock:
            if not force and is_daemon_alive(1.2):
                return True
            if not os.path.isfile(DAEMON_PATH):
                self.log(f"Missing daemon: {DAEMON_PATH}")
                return False
            try:
                with open(DAEMON_PATH, "rb") as _df:
                    compile(_df.read().decode("utf-8"), DAEMON_PATH, "exec")
            except Exception as syn_exc:
                self.log(f"Daemon syntax error: {syn_exc}")
                return False
            if force or not is_daemon_alive(0.6):
                if self.daemon_proc and self.daemon_proc.poll() is None:
                    try:
                        self.daemon_proc.terminate()
                        self.daemon_proc.wait(timeout=1.5)
                    except Exception:
                        try:
                            self.daemon_proc.kill()
                        except Exception:
                            pass
                if os.path.isdir("/proc"):
                    import signal as _sig
                    for _ent in os.listdir("/proc"):
                        if _ent.isdigit() and int(_ent) != os.getpid():
                            try:
                                if "hans_agy_daemon.py" in open(f"/proc/{_ent}/cmdline", "rb").read().decode("utf-8", errors="ignore"):
                                    os.kill(int(_ent), _sig.SIGKILL)
                            except Exception:
                                pass
            os.makedirs(IPC_DIR, exist_ok=True)
            try:
                with open(DAEMON_LOG, "ab") as log_f:
                    kw = _popen_kwargs()
                    kw["stdout"] = log_f
                    kw["stderr"] = log_f
                    self.daemon_proc = subprocess.Popen([sys.executable, DAEMON_PATH], **kw)
                self._last_restart_at = time.time()
                self.log("Started hans_agy_daemon.py pid=" + str(self.daemon_proc.pid))
            except Exception as exc:
                self.log("Failed to start AGY daemon: " + str(exc))
                return False
        deadline = time.time() + 10.0
        while time.time() < deadline:
            if is_daemon_alive(1.0):
                self.log("AGY daemon online (/ping OK)")
                return True
            time.sleep(0.4)
        self.log("AGY daemon spawned; waiting for /ping")
        return False

    def launch_browser(self, with_extension=True):
        if is_browser_cdp_alive(0.8):
            self.log("Browser CDP already running on :9222")
            try:
                import hans_browser_agent
                res = hans_browser_agent.ensure_runestone_open(RUNESTONE_URL)
                if res and res.get("ok"):
                    self.log("RuneStone tab ready via CDP")
            except Exception as exc:
                self.log("CDP tab check skipped: " + str(exc))
            return True
        browser = find_browser()
        if not browser:
            self.log("No Chromium/Chrome binary found inside Linux")
            return False
        profile_name = ".hans_browser_profile" if with_extension else ".hans_browser_clean_profile"
        profile_dir = os.path.join(os.path.expanduser("~"), profile_name)
        os.makedirs(profile_dir, exist_ok=True)
        args = [
            browser,
            "--user-data-dir=" + profile_dir,
            "--remote-debugging-address=127.0.0.1",
            "--remote-debugging-port=9222",
            "--no-first-run",
            "--no-default-browser-check",
        ]
        if with_extension and os.path.isdir(EXT_DIR):
            args.append("--load-extension=" + EXT_DIR)
            args.append("--disable-extensions-except=" + EXT_DIR)
        args.append(RUNESTONE_URL)
        try:
            kw = _popen_kwargs()
            os.makedirs(IPC_DIR, exist_ok=True)
            log_path = os.path.join(IPC_DIR, "browser_launch.log")
            with open(log_path, "ab") as log_f:
                kw["stdout"] = log_f
                kw["stderr"] = log_f
                self.browser_proc = subprocess.Popen(args, **kw)
            ext_flag = "ON" if with_extension else "OFF"
            b_name = os.path.basename(browser)
            pid_s = str(self.browser_proc.pid)
            self.log("Launched " + b_name + " ext=" + ext_flag + " pid=" + pid_s + " cdp=127.0.0.1:9222")
            return True
        except Exception as exc:
            self.log(f"Browser launch failed: {exc}")
            return False

    def open_terminal(self):
        for term in ("x-terminal-emulator", "gnome-terminal", "konsole", "xterm"):
            path = shutil.which(term)
            if path:
                try:
                    subprocess.Popen([path], cwd=ROOT_DIR, start_new_session=True)
                    self.log(f"Opened terminal ({term})")
                    return True
                except Exception:
                    pass
        self.log("No Linux terminal emulator found")
        return False

    def stop_all(self):
        self.auto_heal = False
        self.running = False
        for label, proc in (("AGY daemon", self.daemon_proc), ("Browser", self.browser_proc)):
            if proc and proc.poll() is None:
                try:
                    proc.terminate()
                    self.log(f"Stopped {label}")
                except Exception:
                    pass

    def run_monitor_loop(self):
        boot_sha = _self_sha1()
        is_headless = "--headless" in sys.argv
        last_wd_ts = 0.0
        self.log("Supervisor monitor active")
        while self.running:
            try:
                if is_headless and boot_sha:
                    cur_sha = _self_sha1()
                    if cur_sha and cur_sha != boot_sha:
                        self_fp = os.path.abspath(__file__)
                        compile(open(self_fp, "rb").read().decode("utf-8"), self_fp, "exec")
                        self.log(f"Supervisor updated ({boot_sha[:8]} -> {cur_sha[:8]}); hot-execing...")
                        os.execv(sys.executable, [sys.executable, self_fp] + sys.argv[1:])
                now_m = time.time()
                if (now_m - last_wd_ts) >= 12.0:
                    last_wd_ts = now_m
                    _ensure_watchdog_alive()
                if self.auto_heal and not is_daemon_alive(1.5):
                    if time.time() - self._last_restart_at >= 6.0:
                        self.log("AGY offline detected; auto-restarting...")
                        self.start_daemon(force=True)
            except Exception as exc:
                self.log(f"Monitor error: {exc}")
            time.sleep(4.0)


def _run_headless():
    os.makedirs(IPC_DIR, exist_ok=True)
    with open(PID_FILE, "w", encoding="utf-8") as f:
        f.write(str(os.getpid()))
    sup = HansSupervisor()
    sup.log("Headless supervisor started")
    sup.start_daemon(force=False)
    try:
        sup.run_monitor_loop()
    finally:
        try:
            if os.path.isfile(PID_FILE):
                os.unlink(PID_FILE)
        except Exception:
            pass


def _run_gui():
    import tkinter as tk
    from tkinter import scrolledtext

    root = tk.Tk()
    root.title("Hans Control Center")
    root.geometry("680x440")
    root.configure(bg="#18181b")

    top = tk.Frame(root, bg="#18181b")
    top.pack(fill="x", padx=12, pady=(12, 6))

    lbl_agy = tk.Label(top, text="AGY: checking...", fg="#e4e4e7", bg="#27272a", padx=10, pady=6)
    lbl_agy.pack(side="left", padx=(0, 8))
    lbl_cdp = tk.Label(top, text="Browser CDP: checking...", fg="#e4e4e7", bg="#27272a", padx=10, pady=6)
    lbl_cdp.pack(side="left")

    btns = tk.Frame(root, bg="#18181b")
    btns.pack(fill="x", padx=12, pady=6)

    log_box = scrolledtext.ScrolledText(root, bg="#09090b", fg="#d4d4d8", insertbackground="#fff", font=("monospace", 9))
    log_box.pack(fill="both", expand=True, padx=12, pady=(4, 12))

    def append_log(line):
        def _do():
            log_box.insert("end", line + "\n")
            log_box.see("end")
        root.after(0, _do)

    sup = HansSupervisor(log_cb=append_log)
    threading.Thread(target=_ensure_watchdog_alive, daemon=True).start()
    threading.Thread(target=sup.run_monitor_loop, daemon=True).start()
    threading.Thread(target=sup.start_daemon, kwargs={"force": False}, daemon=True).start()
    if "--autostart" in sys.argv:
        root.after(1500, lambda: threading.Thread(target=sup.launch_browser, kwargs={"with_extension": True}, daemon=True).start())

    def run_install_autostart():
        installer = os.path.join(SCRIPT_DIR, "install_hans_app.py")
        if not os.path.isfile(installer):
            sup.log("Missing installer: " + installer)
            return
        try:
            res = subprocess.run([sys.executable, installer], cwd=ROOT_DIR, capture_output=True, text=True, timeout=30)
            out = (res.stdout or "") + (res.stderr or "")
            for line in out.splitlines():
                txt = line.strip()
                if txt:
                    sup.log(txt)
            sup.log("Auto-Start setup finished code=" + str(res.returncode))
        except Exception as exc:
            sup.log("Auto-Start setup failed: " + str(exc))

    tk.Button(btns, text="Restart AGY", command=lambda: threading.Thread(target=sup.start_daemon, kwargs={"force": True}, daemon=True).start(), bg="#2563eb", fg="white", relief="flat", padx=10, pady=5).pack(side="left", padx=(0, 6))
    tk.Button(btns, text="Browser + Ext", command=lambda: threading.Thread(target=sup.launch_browser, kwargs={"with_extension": True}, daemon=True).start(), bg="#059669", fg="white", relief="flat", padx=10, pady=5).pack(side="left", padx=(0, 6))
    tk.Button(btns, text="Clean Browser", command=lambda: threading.Thread(target=sup.launch_browser, kwargs={"with_extension": False}, daemon=True).start(), bg="#52525b", fg="white", relief="flat", padx=10, pady=5).pack(side="left", padx=(0, 6))
    tk.Button(btns, text="Auto-Start", command=lambda: threading.Thread(target=run_install_autostart, daemon=True).start(), bg="#4f46e5", fg="white", relief="flat", padx=10, pady=5).pack(side="left", padx=(0, 6))
    tk.Button(btns, text="Terminal", command=lambda: threading.Thread(target=sup.open_terminal, daemon=True).start(), bg="#52525b", fg="white", relief="flat", padx=10, pady=5).pack(side="left", padx=(0, 6))
    tk.Button(btns, text="Stop", command=lambda: (sup.stop_all(), root.destroy()), bg="#b91c1c", fg="white", relief="flat", padx=10, pady=5).pack(side="right")

    ui_closed = {"flag": False}

    def refresh_status():
        if ui_closed["flag"]:
            return
        try:
            agy_ok = is_daemon_alive(0.6)
            cdp_ok = is_browser_cdp_alive(0.4)
            lbl_agy.config(text="AGY: ONLINE" if agy_ok else "AGY: OFFLINE", fg="#4ade80" if agy_ok else "#f87171")
            lbl_cdp.config(text="Browser CDP: ON" if cdp_ok else "Browser CDP: OFF", fg="#4ade80" if cdp_ok else "#a1a1aa")
            root.after(2000, refresh_status)
        except Exception:
            ui_closed["flag"] = True

    def close_window_keep_daemon():
        ui_closed["flag"] = True
        sup.auto_heal = False
        sup.running = False
        _ensure_watchdog_alive()
        root.destroy()

    root.protocol("WM_DELETE_WINDOW", close_window_keep_daemon)
    refresh_status()
    root.mainloop()


if __name__ == "__main__":
    _ensure_watchdog_alive()
    if "--headless" in sys.argv:
        _run_headless()
    else:
        try:
            if os.name != "nt" and not os.environ.get("DISPLAY") and not os.environ.get("WAYLAND_DISPLAY"):
                for _disp in (":0", ":1"):
                    if os.path.exists(f"/tmp/.X11-unix/X{_disp[1:]}"):
                        os.environ["DISPLAY"] = _disp
                        break
            _run_gui()
        except Exception as exc:
            import datetime
            import traceback
            tb = traceback.format_exc()
            err_path = os.path.join(
                os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                ".hans_ipc",
                "gui_error.log",
            )
            try:
                os.makedirs(os.path.dirname(err_path), exist_ok=True)
                _mode = "w" if (os.path.isfile(err_path) and os.path.getsize(err_path) > 262144) else "a"
                with open(err_path, _mode, encoding="utf-8") as fh:
                    fh.write(f"\n[{datetime.datetime.now().isoformat()}] {exc}\n{tb}\n")
            except Exception as log_exc:
                _log(f"Failed writing gui_error.log ({log_exc})")
            _log(f"GUI unavailable ({exc}); traceback saved to {err_path}; falling back to headless supervisor")
            _run_headless()
