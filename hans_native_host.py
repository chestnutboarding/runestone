#!/usr/bin/env python3
"""Chrome Native Messaging host (com.runestone.hans_host) for spawning/restarting hans_agy_daemon.py."""
import json
import os
import struct
import subprocess
import sys
import time
import urllib.request

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
DAEMON_PATH = os.path.join(ROOT_DIR, "hans_agy_daemon.py")
IPC_DIR = os.path.join(ROOT_DIR, ".hans_ipc")


def _read_msg():
    raw_len = sys.stdin.buffer.read(4)
    if not raw_len or len(raw_len) < 4:
        return None
    msg_len = struct.unpack("<I", raw_len)[0]
    if msg_len <= 0 or msg_len > 2 * 1024 * 1024:
        return None
    raw = sys.stdin.buffer.read(msg_len)
    return json.loads(raw.decode("utf-8", errors="replace"))


def _send_msg(obj):
    data = json.dumps(obj).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("<I", len(data)))
    sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()


def _ping_daemon(timeout=1.2):
    for url in ("http://127.0.0.1:18991/ping", "http://127.0.0.1:8085/ping"):
        try:
            with urllib.request.urlopen(url, timeout=timeout) as r:
                if r.status == 200:
                    return True
        except Exception:
            pass
    return False


def _spawn_daemon():
    if not os.path.isfile(DAEMON_PATH):
        return {"ok": False, "error": f"Missing {DAEMON_PATH}"}
    os.makedirs(IPC_DIR, exist_ok=True)
    log_path = os.path.join(IPC_DIR, "daemon_host.log")
    log_f = open(log_path, "ab")
    kwargs = {"cwd": ROOT_DIR, "stdin": subprocess.DEVNULL, "stdout": log_f, "stderr": log_f}
    if os.name == "nt":
        kwargs["creationflags"] = 0x00000008 | 0x00000200
    else:
        kwargs["start_new_session"] = True
    proc = subprocess.Popen([sys.executable, DAEMON_PATH], **kwargs)
    deadline = time.time() + 4.0
    online = False
    while time.time() < deadline:
        if _ping_daemon(0.8):
            online = True
            break
        time.sleep(0.25)
    return {"ok": True, "pid": proc.pid, "online": online}


def main():
    msg = _read_msg() or {}
    action = str(msg.get("action") or "restart_agy").strip().lower()
    if action == "status":
        _send_msg({"ok": True, "online": _ping_daemon(1.0)})
        return
    if action in ("restart_agy", "start_agy"):
        if not msg.get("force") and _ping_daemon(0.8):
            _send_msg({"ok": True, "online": True, "alreadyRunning": True})
            return
        _send_msg(_spawn_daemon())
        return
    _send_msg({"ok": False, "error": f"Unknown action: {action}"})


if __name__ == "__main__":
    main()
