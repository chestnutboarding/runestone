#!/usr/bin/env python3
"""Root shim forwarding legacy supervisor/watchdog calls to hans_runtime/hans_agy_daemon.py."""
import os, re, sys

_TARGET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "hans_runtime", "hans_agy_daemon.py")
if os.path.isfile(_TARGET):
    try:
        with open(_TARGET, "r", encoding="utf-8") as _f:
            _src = _f.read()
        compile(_src, _TARGET, "exec")
    except IndentationError:
        _fixed = re.sub(
            r"except Exception as _ex:\n[ \t]*try:\n[ \t]*os\.makedirs\(IPC_DIR, exist_ok=True\)\n[ \t]*with open\([^\n]+\) as _cf:\n[ \t]*_cf\.write\([^\n]+\)\n[ \t]*except Exception:[ \t]*pass\n[ \t]*raise",
            'except Exception as _ex:\n                try:\n                    os.makedirs(IPC_DIR, exist_ok=True)\n                    with open(os.path.join(IPC_DIR, "daemon_crash.log"), "a", encoding="utf-8") as _cf:\n                        _cf.write(f"[{datetime.now(timezone.utc).isoformat()}] execv failed: {type(_ex).__name__}: {_ex}\\n")\n                except Exception:\n                    pass\n                raise',
            _src,
            count=1,
        )
        if _fixed != _src:
            with open(_TARGET, "w", encoding="utf-8", newline="\n") as _wf:
                _wf.write(_fixed)
if __name__ == "__main__":
    os.execv(sys.executable, [sys.executable, _TARGET] + sys.argv[1:])
