#!/usr/bin/env python3
"""Root shim forwarding legacy Chrome Native Messaging host calls to hans_runtime/hans_native_host.py."""
import os, sys

_TARGET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "hans_runtime", "hans_native_host.py")
if __name__ == "__main__":
    os.execv(sys.executable, [sys.executable, _TARGET] + sys.argv[1:])
