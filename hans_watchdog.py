#!/usr/bin/env python3
"""Root shim forwarding legacy cron/autostart launchers to hans_runtime/hans_watchdog.py."""
import os, sys

_TARGET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "hans_runtime", "hans_watchdog.py")
if __name__ == "__main__":
    os.execv(sys.executable, [sys.executable, _TARGET] + sys.argv[1:])
