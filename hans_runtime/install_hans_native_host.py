#!/usr/bin/env python3
"""One-time registrar for Chrome Native Messaging host com.runestone.hans_host."""
import json
import os
import platform
import stat
import sys

HOST_NAME = "com.runestone.hans_host"
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
HOST_PY = os.path.join(SCRIPT_DIR, "hans_native_host.py")


def _make_launcher():
    if os.name == "nt":
        bat = os.path.join(ROOT_DIR, "hans_native_host.bat")
        with open(bat, "w", encoding="utf-8") as f:
            f.write(f'@echo off\r\n"{sys.executable}" "{HOST_PY}" %*\r\n')
        return bat
    sh = os.path.join(ROOT_DIR, "hans_native_host.sh")
    with open(sh, "w", encoding="utf-8") as f:
        f.write(f'#!/usr/bin/env bash\nexec "{sys.executable}" "{HOST_PY}" "$@"\n')
    for p in (HOST_PY, sh):
        if os.path.exists(p):
            st = os.stat(p).st_mode
            os.chmod(p, st | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return sh


def _target_dirs():
    sys_name = platform.system()
    home = os.path.expanduser("~")
    if sys_name == "Darwin":
        return [
            os.path.join(home, "Library/Application Support/Google/Chrome/NativeMessagingHosts"),
            os.path.join(home, "Library/Application Support/Chromium/NativeMessagingHosts"),
            os.path.join(home, "Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts"),
        ]
    if sys_name == "Linux":
        return [
            os.path.join(home, ".config/google-chrome/NativeMessagingHosts"),
            os.path.join(home, ".config/chromium/NativeMessagingHosts"),
            os.path.join(home, ".config/BraveSoftware/Brave-Browser/NativeMessagingHosts"),
        ]
    return [os.path.join(ROOT_DIR, ".hans_ipc")]


def main():
    if len(sys.argv) < 2 or not sys.argv[1].strip():
        print("Usage: python3 install_hans_native_host.py <CHROME_EXTENSION_ID>")
        sys.exit(1)
    ext_id = sys.argv[1].strip()
    launcher = _make_launcher()
    manifest = {
        "name": HOST_NAME,
        "description": "RuneStone Hans AGY Daemon Launcher",
        "path": launcher,
        "type": "stdio",
        "allowed_origins": [f"chrome-extension://{ext_id}/"],
    }
    written = []
    for d in _target_dirs():
        os.makedirs(d, exist_ok=True)
        out = os.path.join(d, f"{HOST_NAME}.json")
        with open(out, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2)
        written.append(out)
    if os.name == "nt":
        import winreg
        reg_path = f"Software\\Google\\Chrome\\NativeMessagingHosts\\{HOST_NAME}"
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, reg_path) as k:
            winreg.SetValueEx(k, "", 0, winreg.REG_SZ, written[0])
    print("Registered com.runestone.hans_host ->", ", ".join(written))


if __name__ == "__main__":
    main()
