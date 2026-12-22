#!/usr/bin/env python3
"""Portable cross-platform autostart installer for hans_watchdog.py (zero hardcoded paths)."""
import os
import platform
import subprocess
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
WATCHDOG_PATH = os.path.join(SCRIPT_DIR, "hans_watchdog.py")


def install_posix_cron():
    py = sys.executable or "/usr/bin/python3"
    boot_log = os.path.join(ROOT_DIR, ".hans_ipc", "watchdog_boot.log")
    ipc_dir = os.path.dirname(boot_log)
    os.makedirs(ipc_dir, exist_ok=True)
    line = f'@reboot sleep 8 && mkdir -p "{ipc_dir}" && "{py}" "{WATCHDOG_PATH}" >>"{boot_log}" 2>&1'
    existing = subprocess.run(["crontab", "-l"], capture_output=True, text=True)
    kept = [
        ln for ln in (existing.stdout or "").splitlines()
        if "hans_watchdog.py" not in ln and ln.strip()
    ]
    kept.append(line)
    proc = subprocess.run(["crontab", "-"], input="\n".join(kept) + "\n", text=True, capture_output=True)
    if proc.returncode != 0:
        print("Failed to update crontab:", (proc.stderr or "").strip())
        return False
    print("Installed @reboot crontab:", line)
    return True


def install_windows_startup():
    startup_dir = os.path.join(
        os.environ.get("APPDATA", ""),
        r"Microsoft\Windows\Start Menu\Programs\Startup",
    )
    if not startup_dir or not os.path.isdir(startup_dir):
        print("Windows Startup directory not found.")
        return False
    py = sys.executable
    pyw = os.path.join(os.path.dirname(py), "pythonw.exe")
    runner = pyw if os.path.isfile(pyw) else py
    bat_path = os.path.join(startup_dir, "HansWatchdog.bat")
    with open(bat_path, "w", encoding="utf-8") as f:
        f.write(f'@echo off\r\nstart "" "{runner}" "{WATCHDOG_PATH}"\r\n')
    print("Installed Windows Startup launcher:", bat_path)
    return True


def start_now():
    kwargs = {
        "cwd": ROOT_DIR,
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.DEVNULL,
        "stderr": subprocess.DEVNULL,
    }
    if os.name == "nt":
        kwargs["creationflags"] = 0x00000008 | 0x00000200 | 0x08000000
    else:
        kwargs["start_new_session"] = True
    proc = subprocess.Popen([sys.executable, WATCHDOG_PATH], **kwargs)
    print(f"Started hans_watchdog.py (pid={proc.pid})")


def main():
    if not os.path.isfile(WATCHDOG_PATH):
        print("Missing:", WATCHDOG_PATH)
        sys.exit(1)
    if platform.system() == "Windows":
        install_windows_startup()
    else:
        install_posix_cron()
        installer = os.path.join(SCRIPT_DIR, "install_hans_app.py")
        if os.path.isfile(installer):
            try:
                subprocess.run([sys.executable, installer], cwd=ROOT_DIR, check=False)
            except Exception as exc:
                print("install_hans_app.py failed:", exc)
    start_now()


if __name__ == "__main__":
    main()
