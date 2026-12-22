#!/usr/bin/env python3
"""Optional local desktop automation helper for Hans on Linux/Crostini/macOS/Windows."""

import base64
import os
import platform
import shutil
import subprocess
import tempfile
import time


def _run_cmd(args, timeout=8):
  try:
    proc = subprocess.run(
        args,
        shell=False,
        capture_output=True,
        text=True,
        timeout=timeout,
    )
    return {
        "ok": proc.returncode == 0,
        "returncode": proc.returncode,
        "stdout": (proc.stdout or "").strip(),
        "stderr": (proc.stderr or "").strip(),
    }
  except FileNotFoundError:
    return {"ok": False, "error": f"missing_binary:{args[0]}"}
  except subprocess.TimeoutExpired:
    return {"ok": False, "error": f"timeout:{args[0]}"}
  except Exception as exc:
    return {"ok": False, "error": str(exc)}


def _has_pyautogui():
  try:
    import pyautogui  # noqa: F401
    return True
  except Exception:
    return False


def _detect_crostini():
  if os.path.exists("/dev/.cros_milestone"):
    return True
  try:
    if os.path.exists("/etc/os-release"):
      with open("/etc/os-release", "r", encoding="utf-8", errors="ignore") as f:
        return "cros" in f.read().lower()
  except Exception:
    pass
  return False


def _list_x11_windows():
  if not shutil.which("wmctrl"):
    return []
  res = _run_cmd(["wmctrl", "-lp"], timeout=4)
  if not res.get("ok"):
    return []
  windows = []
  for line in res.get("stdout", "").splitlines():
    parts = line.split(None, 4)
    if len(parts) >= 5:
      windows.append({
          "id": parts[0],
          "desktop": parts[1],
          "pid": parts[2],
          "host": parts[3],
          "title": parts[4],
      })
  return windows[:40]


def get_desktop_status():
  display = os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY") or ""
  is_crostini = _detect_crostini()
  tools = {
      "xdotool": bool(shutil.which("xdotool")),
      "wmctrl": bool(shutil.which("wmctrl")),
      "scrot": bool(shutil.which("scrot")),
      "import": bool(shutil.which("import")),
      "pyautogui": _has_pyautogui(),
  }
  can_input = bool(display) and (tools["xdotool"] or tools["pyautogui"])
  can_screenshot = bool(display) and (tools["scrot"] or tools["import"] or tools["pyautogui"])
  note = (
      "ChromeOS Crostini detected: desktop control applies to Linux X11/Wayland windows inside the container, not ChromeOS host windows."
      if is_crostini
      else ""
  )
  return {
      "ok": True,
      "platform": platform.system().lower(),
      "display": display,
      "isCrostini": is_crostini,
      "tools": tools,
      "canInput": can_input,
      "canScreenshot": can_screenshot,
      "windows": _list_x11_windows() if (display and tools["wmctrl"]) else [],
      "note": note,
  }


def _take_screenshot():
  tmp_fd, tmp_path = tempfile.mkstemp(prefix="hans_desk_", suffix=".png")
  os.close(tmp_fd)
  try:
    if shutil.which("scrot"):
      res = _run_cmd(["scrot", "-o", tmp_path], timeout=10)
    elif shutil.which("import"):
      res = _run_cmd(["import", "-window", "root", tmp_path], timeout=10)
    elif _has_pyautogui():
      import pyautogui
      img = pyautogui.screenshot()
      img.save(tmp_path)
      res = {"ok": True}
    else:
      return {"ok": False, "error": "no_screenshot_tool_installed"}
    if not res.get("ok") or not os.path.exists(tmp_path) or os.path.getsize(tmp_path) == 0:
      return {"ok": False, "error": res.get("error") or res.get("stderr") or "screenshot_failed"}
    with open(tmp_path, "rb") as f:
      b64 = base64.b64encode(f.read()).decode("ascii")
    return {"ok": True, "mimeType": "image/png", "imageBase64": b64, "bytes": os.path.getsize(tmp_path)}
  finally:
    try:
      if os.path.exists(tmp_path):
        os.remove(tmp_path)
    except Exception:
      pass


def execute_desktop_action(payload):
  if not isinstance(payload, dict):
    return {"ok": False, "error": "invalid_payload"}
  action = str(payload.get("action") or "").strip().lower()
  if action == "status":
    return get_desktop_status()
  if action == "list_windows":
    return {"ok": True, "windows": _list_x11_windows()}
  if action == "screenshot":
    return _take_screenshot()

  display = os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY") or ""
  if not display and platform.system().lower() == "linux":
    return {"ok": False, "error": "no_display_available"}

  has_xdotool = bool(shutil.which("xdotool"))
  x = payload.get("x")
  y = payload.get("y")
  button = str(payload.get("button") or "1")
  if button not in ("1", "2", "3", "4", "5"):
    button = "1"

  if action in ("click", "double_click", "right_click", "move"):
    if x is None or y is None:
      return {"ok": False, "error": "missing_coordinates"}
    xi, yi = int(x), int(y)
    if has_xdotool:
      if action == "move":
        return _run_cmd(["xdotool", "mousemove", "--sync", str(xi), str(yi)])
      if action == "right_click":
        return _run_cmd(["xdotool", "mousemove", "--sync", str(xi), str(yi), "click", "3"])
      if action == "double_click":
        return _run_cmd(["xdotool", "mousemove", "--sync", str(xi), str(yi), "click", "--repeat", "2", "--delay", "60", "1"])
      return _run_cmd(["xdotool", "mousemove", "--sync", str(xi), str(yi), "click", button])
    if _has_pyautogui():
      import pyautogui
      if action == "move":
        pyautogui.moveTo(xi, yi)
      elif action == "right_click":
        pyautogui.rightClick(xi, yi)
      elif action == "double_click":
        pyautogui.doubleClick(xi, yi)
      else:
        pyautogui.click(xi, yi)
      return {"ok": True, "action": action, "x": xi, "y": yi}
    return {"ok": False, "error": "no_input_tool_installed"}

  if action == "drag":
    x2, y2 = payload.get("x2"), payload.get("y2")
    if None in (x, y, x2, y2):
      return {"ok": False, "error": "missing_drag_coordinates"}
    xi, yi, x2i, y2i = int(x), int(y), int(x2), int(y2)
    if has_xdotool:
      return _run_cmd([
          "xdotool", "mousemove", "--sync", str(xi), str(yi),
          "mousedown", "1", "mousemove", "--sync", str(x2i), str(y2i), "mouseup", "1",
      ])
    if _has_pyautogui():
      import pyautogui
      pyautogui.moveTo(xi, yi)
      pyautogui.dragTo(x2i, y2i, duration=0.25)
      return {"ok": True, "action": "drag"}
    return {"ok": False, "error": "no_input_tool_installed"}

  if action == "scroll":
    ticks = max(1, min(20, int(payload.get("ticks") or 3)))
    btn = "4" if str(payload.get("direction") or "down").lower() == "up" else "5"
    if has_xdotool:
      args = ["xdotool"]
      if x is not None and y is not None:
        args.extend(["mousemove", "--sync", str(int(x)), str(int(y))])
      args.extend(["click", "--repeat", str(ticks), btn])
      return _run_cmd(args)
    if _has_pyautogui():
      import pyautogui
      amount = ticks * (120 if btn == "4" else -120)
      pyautogui.scroll(amount)
      return {"ok": True, "action": "scroll"}
    return {"ok": False, "error": "no_input_tool_installed"}

  if action == "type":
    text = str(payload.get("text") or "")
    if not text:
      return {"ok": False, "error": "empty_text"}
    if has_xdotool:
      return _run_cmd(["xdotool", "type", "--clearmodifiers", "--delay", "12", "--", text], timeout=15)
    if _has_pyautogui():
      import pyautogui
      pyautogui.write(text, interval=0.01)
      return {"ok": True, "action": "type"}
    return {"ok": False, "error": "no_input_tool_installed"}

  if action == "key":
    combo = str(payload.get("key") or "").strip()
    if not combo:
      return {"ok": False, "error": "missing_key"}
    if has_xdotool:
      return _run_cmd(["xdotool", "key", "--clearmodifiers", combo])
    if _has_pyautogui():
      import pyautogui
      parts = [p.strip().lower() for p in combo.split("+") if p.strip()]
      if len(parts) > 1:
        pyautogui.hotkey(*parts)
      else:
        pyautogui.press(parts[0])
      return {"ok": True, "action": "key", "key": combo}
    return {"ok": False, "error": "no_input_tool_installed"}

  if action == "focus_window":
    win_id = str(payload.get("windowId") or "").strip()
    title = str(payload.get("title") or "").strip()
    if win_id and shutil.which("wmctrl"):
      return _run_cmd(["wmctrl", "-ia", win_id])
    if title and shutil.which("wmctrl"):
      return _run_cmd(["wmctrl", "-a", title])
    if title and has_xdotool:
      return _run_cmd(["xdotool", "search", "--name", title, "windowactivate"])
    return {"ok": False, "error": "window_focus_unavailable"}

  return {"ok": False, "error": f"unsupported_action:{action}"}


if __name__ == "__main__":
  import json
  print(json.dumps(get_desktop_status(), indent=2))
  time.sleep(0)
