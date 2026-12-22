#!/usr/bin/env python3
"""Installer for Hans Control Center desktop launcher, XDG autostart, and systemd user supervisor."""
import os
import platform
import stat
import subprocess
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
APP_PATH = os.path.join(SCRIPT_DIR, "hans_control_app.py")
APP_ID = "hans-control-center"
SERVICE_NAME = "hans-supervisor.service"


def _make_executable(path):
    if os.path.exists(path) and os.name != "nt":
        try:
            st = os.stat(path).st_mode
            os.chmod(path, st | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        except Exception:
            pass


def _desktop_entry(exec_args):
    py = sys.executable or "/usr/bin/python3"
    exec_cmd = f'"{py}" "{APP_PATH}" {exec_args}'.strip()
    lines = [
        "[Desktop Entry]",
        "Type=Application",
        "Version=1.0",
        "Name=Hans Control Center",
        "Comment=Standalone supervisor and launcher for RuneStone Hans and AGY",
        "Exec=" + exec_cmd,
        "Path=" + ROOT_DIR,
        "Terminal=false",
        "Categories=Development;Utility;",
        "StartupNotify=false",
    ]
    return "\n".join(lines) + "\n"


def install_linux():
    home = os.path.expanduser("~")
    apps_dir = os.path.join(home, ".local", "share", "applications")
    auto_dir = os.path.join(home, ".config", "autostart")
    sysd_dir = os.path.join(home, ".config", "systemd", "user")
    for d in (apps_dir, auto_dir, sysd_dir):
        os.makedirs(d, exist_ok=True)

    desktop_path = os.path.join(apps_dir, APP_ID + ".desktop")
    with open(desktop_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(_desktop_entry("--autostart"))
    _make_executable(desktop_path)

    auto_path = os.path.join(auto_dir, APP_ID + ".desktop")
    with open(auto_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(_desktop_entry("--autostart"))
    _make_executable(auto_path)

    py = sys.executable or "/usr/bin/python3"
    unit_lines = [
        "[Unit]",
        "Description=RuneStone Hans AGY Background Supervisor",
        "After=network.target",
        "",
        "[Service]",
        "Type=simple",
        "WorkingDirectory=" + ROOT_DIR,
        "ExecStart=\"" + py + "\" \"" + APP_PATH + "\" --headless",
        "Restart=always",
        "RestartSec=4",
        "",
        "[Install]",
        "WantedBy=default.target",
    ]
    unit_path = os.path.join(sysd_dir, SERVICE_NAME)
    with open(unit_path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(unit_lines) + "\n")

    print("Installed desktop entry:", desktop_path)
    print("Installed XDG autostart:", auto_path)
    print("Installed systemd user service:", unit_path)

    try:
        _linger_user = os.environ.get("USER", "").strip()
        if _linger_user:
            subprocess.run(["loginctl", "enable-linger", _linger_user], check=False)
    except Exception as exc:
        print("loginctl enable-linger skipped:", exc)

    try:
        subprocess.run(["systemctl", "--user", "daemon-reload"], check=False)
        res = subprocess.run(["systemctl", "--user", "enable", "--now", SERVICE_NAME], check=False)
        if res.returncode == 0:
            print("Enabled and started", SERVICE_NAME)
        else:
            print("systemctl returned non-zero; service file is installed and ready.")
    except FileNotFoundError:
        print("systemctl not found; XDG autostart and desktop launcher are installed.")


def install_windows():
    startup_dir = os.path.join(
        os.environ.get("APPDATA", ""),
        "Microsoft",
        "Windows",
        "Start Menu",
        "Programs",
        "Startup",
    )
    if not startup_dir or not os.path.isdir(startup_dir):
        print("Windows Startup directory not found.")
        return False
    py = sys.executable
    pyw = os.path.join(os.path.dirname(py), "pythonw.exe")
    runner = pyw if os.path.isfile(pyw) else py
    bat_path = os.path.join(startup_dir, "HansControlCenter.bat")
    content = "@echo off\r\nstart \"\" \"" + runner + "\" \"" + APP_PATH + "\" --autostart\r\n"
    with open(bat_path, "w", encoding="utf-8") as f:
        f.write(content)
    print("Installed Windows Startup launcher:", bat_path)
    return True


def main():
    if not os.path.isfile(APP_PATH):
        print("Missing:", APP_PATH)
        sys.exit(1)
    _make_executable(APP_PATH)
    if platform.system() == "Windows":
        install_windows()
    else:
        install_linux()


if __name__ == "__main__":
    main()
