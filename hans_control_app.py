#!/usr/bin/env python3
"""Root shim forwarding legacy desktop/systemd launchers to hans_runtime/hans_control_app.py."""
import os, sys

_TARGET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "hans_runtime", "hans_control_app.py")
if __name__ == "__main__":
    os.execv(sys.executable, [sys.executable, _TARGET] + sys.argv[1:])
