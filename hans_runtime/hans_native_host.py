#!/usr/bin/env python3
"""Chrome Native Messaging host (com.runestone.hans_host) for spawning/restarting hans_agy_daemon.py."""
import json
import os
import struct
import subprocess
import sys
import time
import urllib.request

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
DAEMON_PATH = os.path.join(SCRIPT_DIR, "hans_agy_daemon.py")
IPC_DIR = os.path.join(ROOT_DIR, ".hans_ipc")


def _read_msg():
    raw_len = sys.stdin.buffer.read(4)
    if not raw_len or len(raw_len) < 4:
        return None
    msg_len = struct.unpack("<I", raw_len)[0]
    if msg_len <= 0 or msg_len > 2 * 1024 * 1024:
        return None
    raw = sys.stdin.buffer.read(msg_len)
    if not raw or len(raw) < msg_len:
        return None
    try:
        parsed = json.loads(raw.decode("utf-8", errors="replace"))
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return None


def _send_msg(obj):
    data = json.dumps(obj).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("<I", len(data)))
    sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()


def _ping_daemon(timeout=1.2):
    hb_fp = os.path.join(IPC_DIR, "heartbeat.json")
    for url in ("http://127.0.0.1:18991/ping", "http://127.0.0.1:8085/ping", "http://127.0.0.1:8888/ping", "http://127.0.0.1:8080/ping"):
        try:
            with urllib.request.urlopen(url, timeout=timeout) as r:
                if r.status != 200:
                    continue
                data = json.loads(r.read().decode("utf-8", errors="replace"))
                if not isinstance(data, dict) or not data.get("ok") or data.get("reloading"):
                    return False
                if isinstance(data.get("ipc_age_sec"), (int, float)) and float(data["ipc_age_sec"]) > 35.0:
                    return False
                if "ipc_age_sec" not in data and os.path.isfile(hb_fp) and (time.time() - os.path.getmtime(hb_fp)) > 45.0:
                    return False
                return True
        except Exception:
            pass
    return False


def _trigger_daemon_start_agy(action="start_agy", timeout=95.0):
    payload = json.dumps({"action": action}).encode("utf-8")
    for base in ("http://127.0.0.1:18991", "http://127.0.0.1:8085", "http://127.0.0.1:8888", "http://127.0.0.1:8080"):
        try:
            req = urllib.request.Request(
                f"{base}/start_agy",
                data=payload,
                headers={"Content-Type": "application/json", "Accept": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read().decode("utf-8", errors="replace")
                parsed = json.loads(raw) if raw.strip() else {}
                if isinstance(parsed, dict) and parsed.get("ok"):
                    return parsed
        except Exception:
            pass
    return {"ok": False}


def _reclaim_daemon_pids():
    import signal as _sig
    my_pid = os.getpid()
    targets = set()
    if os.path.isdir("/proc"):
        try:
            for ent in os.listdir("/proc"):
                if ent.isdigit() and int(ent) != my_pid:
                    raw = open(f"/proc/{ent}/cmdline", "rb").read().decode("utf-8", errors="ignore")
                    if "hans_agy_daemon.py" in raw:
                        targets.add(int(ent))
        except Exception:
            pass
    for pid in targets:
        try:
            os.kill(pid, _sig.SIGTERM)
        except Exception:
            pass
    if targets:
        time.sleep(0.35)
        for pid in targets:
            try:
                os.kill(pid, _sig.SIGKILL)
            except Exception:
                pass


def _spawn_daemon():
    if not os.path.isfile(DAEMON_PATH):
        return {"ok": False, "error": f"Missing {DAEMON_PATH}"}
    os.makedirs(IPC_DIR, exist_ok=True)
    wd_path = os.path.join(SCRIPT_DIR, "hans_watchdog.py")
    if os.path.isfile(wd_path):
        try:
            wkw = {"cwd": ROOT_DIR, "stdin": subprocess.DEVNULL, "stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, "close_fds": True}
            if os.name == "nt":
                wkw["creationflags"] = 0x00000008 | 0x00000200
            else:
                wkw["start_new_session"] = True
            subprocess.Popen([sys.executable, wd_path], **wkw)
        except Exception:
            pass
    if not _ping_daemon(0.6):
        _reclaim_daemon_pids()
    log_path = os.path.join(IPC_DIR, "daemon_host.log")
    try:
        with open(log_path, "ab") as log_f:
            kwargs = {"cwd": ROOT_DIR, "stdin": subprocess.DEVNULL, "stdout": log_f, "stderr": log_f, "close_fds": True}
            if os.name == "nt":
                kwargs["creationflags"] = 0x00000008 | 0x00000200
            else:
                kwargs["start_new_session"] = True
            proc = subprocess.Popen([sys.executable, DAEMON_PATH], **kwargs)
    except Exception as exc:
        return {"ok": False, "error": f"Failed to spawn daemon: {exc}"}
    deadline = time.time() + 5.5
    online = False
    while time.time() < deadline:
        if _ping_daemon(0.8):
            online = True
            break
        time.sleep(0.25)
    return {"ok": True, "pid": proc.pid, "online": online}


def main():
    raw_msg = _read_msg()
    msg = raw_msg if isinstance(raw_msg, dict) else {}
    action = str(msg.get("action") or "restart_agy").strip().lower()
    if action == "status":
        _send_msg({"ok": True, "online": _ping_daemon(1.0)})
        return
    if action in ("restart_agy", "start_agy"):
        if not msg.get("force") and _ping_daemon(0.8):
            agy_res = _trigger_daemon_start_agy(action)
            _send_msg({"ok": True, "online": True, "alreadyRunning": True, "agy": agy_res})
            return
        spawned = _spawn_daemon()
        if spawned.get("online"):
            spawned["agy"] = _trigger_daemon_start_agy(action)
        _send_msg(spawned)
        return
    if action == "write_files":
        files = msg.get("files")
        if not isinstance(files, dict) or not files:
            _send_msg({"ok": False, "error": "empty files"})
            return
        root_real = os.path.realpath(ROOT_DIR)
        written = []
        try:
            for rel, content in files.items():
                if not isinstance(rel, str) or not isinstance(content, str):
                    raise ValueError("invalid entry")
                norm = rel.replace("\\", "/").lstrip("/")
                if ".." in norm.split("/") or os.path.isabs(rel):
                    raise ValueError(f"unsafe path: {rel}")
                dest = os.path.realpath(os.path.join(root_real, norm))
                if not dest.startswith(root_real + os.sep):
                    raise ValueError(f"path escapes root: {rel}")
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                tmp_dest = f"{dest}.hans_tmp_{os.getpid()}"
                try:
                    with open(tmp_dest, "w", encoding="utf-8", newline="\n") as f:
                        f.write(content)
                        f.flush()
                        os.fsync(f.fileno())
                    os.replace(tmp_dest, dest)
                except Exception:
                    try:
                        if os.path.exists(tmp_dest):
                            os.unlink(tmp_dest)
                    except Exception:
                        pass
                    raise
                written.append(norm)
            _send_msg({"ok": True, "written": written})
        except Exception as exc:
            _send_msg({"ok": False, "error": str(exc)})
        return
    _send_msg({"ok": False, "error": f"Unknown action: {action}"})


if __name__ == "__main__":
    main()
