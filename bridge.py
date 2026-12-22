#!/usr/bin/env python3
"""Boons Tab Control bridge + CLI (stdlib only).

The browser extension long-polls this localhost server; an orchestrator
agent (Boons, or any CLI agent) sends commands through the same server:

  python3 bridge.py serve                 # prints token, listens 127.0.0.1:8765
  BOONS_TAB_TOKEN=... python3 bridge.py ping
  BOONS_TAB_TOKEN=... python3 bridge.py list
  BOONS_TAB_TOKEN=... python3 bridge.py open https://example.com
  BOONS_TAB_TOKEN=... python3 bridge.py text [tabId]
  BOONS_TAB_TOKEN=... python3 bridge.py click --text "Sign in"
  BOONS_TAB_TOKEN=... python3 bridge.py type --selector "#q" --text "hello" --submit
  BOONS_TAB_TOKEN=... python3 bridge.py screenshot out.png

Long-polling: GET /poll?wait=<seconds> holds the request open (capped at
MAX_POLL_WAIT) and returns the instant a command is queued, so an MV3
background page/service worker does not need a fast timer loop to stay
responsive. Plain GET /poll still answers immediately (backward compatible).

Security: binds 127.0.0.1 only, every request needs the token, the
extension is paused until the user enables it in the popup, and only
structured actions exist (no arbitrary JS eval endpoint).
"""
import argparse, base64, json, math, os, secrets, sys, threading, time, urllib.parse, urllib.request, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST, PORT = "127.0.0.1", 8765
# Chrome kills an MV3 service worker when a fetch() response takes more
# than 30s to arrive, so cap the long-poll hold safely below that.
MAX_POLL_WAIT = 25.0
# A command may have to wait for the extension's alarms watchdog to wake a
# sleeping MV3 background (minimum alarm period is 30s in Chrome 120+, and
# firings can be delayed), so the CLI waits long enough for one full alarm
# period plus execution instead of giving up at 30s.
DEFAULT_COMMAND_TIMEOUT = 90.0
_queue, _results = [], {}  # _results: id -> (stored_monotonic, result)
RESULT_TTL_SECONDS = 300.0
_cond = threading.Condition()
_NO_RESULT = object()


def clamp_poll_wait(raw):
    """Parse a ?wait= value into a bounded hold time in seconds.

    None (parameter absent) means no hold, preserving the original
    immediate-answer /poll behavior. Raises ValueError on non-numeric input.
    """
    if raw is None:
        return 0.0
    wait = float(raw)
    if wait != wait:  # NaN
        raise ValueError("wait must be a number")
    return max(0.0, min(MAX_POLL_WAIT, wait))


MAX_COMMAND_TIMEOUT = 300.0

def clamp_command_timeout(raw):
    """Finite command timeout in [1, 300]s; inf/NaN/garbage use default."""
    try:
        timeout = float(raw)
    except (TypeError, ValueError):
        return DEFAULT_COMMAND_TIMEOUT
    if not math.isfinite(timeout):
        return DEFAULT_COMMAND_TIMEOUT
    return max(1.0, min(MAX_COMMAND_TIMEOUT, timeout))


def _next_command(wait, client=None):
    """Pop next command for this client (untargeted goes to any poller)."""
    deadline = time.monotonic() + wait
    with _cond:
        while True:
            for i, cmd in enumerate(_queue):
                if not cmd.get("target") or cmd["target"] == client:
                    return _queue.pop(i)
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return None
            _cond.wait(timeout=remaining)


def _queue_command(cmd):
    with _cond:
        _queue.append(cmd)
        _cond.notify_all()


def _sweep_results(now=None):
    now = time.monotonic() if now is None else now
    for key in [k for k, (at, _) in _results.items() if now - at > RESULT_TTL_SECONDS]:
        del _results[key]


def _store_result(cmd_id, result):
    with _cond:
        _sweep_results()
        _results[cmd_id] = (time.monotonic(), result)
        _cond.notify_all()


def _await_result(cmd_id, timeout):
    deadline = time.monotonic() + timeout
    with _cond:
        while cmd_id not in _results:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                _sweep_results()
                return _NO_RESULT
            _cond.wait(timeout=remaining)
        return _results.pop(cmd_id)[1]


def make_handler(token):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _auth(self):
            try:
                got = self.headers.get("X-Boons-Token", "").encode("utf-8")
            except (UnicodeEncodeError, AttributeError):
                return False
            return secrets.compare_digest(got, token.encode("utf-8"))
        def _json(self, code, obj):
            body = json.dumps(obj).encode()
            try:
                self.send_response(code); self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass  # poller went away mid-hold; nothing to deliver to
        def do_GET(self):
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/health": return self._json(200, {"ok": True, "service": "boons-tab-bridge"})
            if not self._auth(): return self._json(401, {"ok": False, "error": "bad token"})
            if parsed.path == "/poll":
                params = urllib.parse.parse_qs(parsed.query)
                try:
                    wait = clamp_poll_wait(params.get("wait", [None])[0])
                except ValueError:
                    return self._json(400, {"ok": False, "error": "bad wait"})
                cmd = _next_command(wait, params.get("client", [None])[0])
                return self._json(200, {"ok": True, "command": cmd})
            return self._json(404, {"ok": False, "error": "not found"})
        def do_POST(self):
            if not self._auth(): return self._json(401, {"ok": False, "error": "bad token"})
            try: data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            except Exception: return self._json(400, {"ok": False, "error": "bad json"})
            if not isinstance(data, dict):
                return self._json(400, {"ok": False, "error": "json object required"})
            if self.path == "/result":
                _store_result(data.get("id"), data.get("result"))
                return self._json(200, {"ok": True})
            if self.path == "/command":
                cmd = {"id": uuid.uuid4().hex, "action": data.get("action"), "args": data.get("args") or {}, "target": data.get("target") or None}
                _queue_command(cmd)
                timeout = clamp_command_timeout(data.get("timeout", DEFAULT_COMMAND_TIMEOUT))
                result = _await_result(cmd["id"], timeout)
                if result is _NO_RESULT:
                    return self._json(504, {"ok": False, "error": "extension did not answer (paused? browser closed? token mismatch?)"})
                return self._json(200, {"ok": True, "result": result})
            return self._json(404, {"ok": False, "error": "not found"})
    return H


def serve(port=PORT):
    token = os.environ.get("BOONS_TAB_TOKEN") or secrets.token_urlsafe(24)
    srv = ThreadingHTTPServer((HOST, port), make_handler(token))
    print(f"Boons tab bridge on http://{HOST}:{port}\nToken (paste into extension popup): {token}", flush=True)
    srv.serve_forever()


def call(action, args=None, timeout=DEFAULT_COMMAND_TIMEOUT, port=PORT, target=None):
    token = os.environ.get("BOONS_TAB_TOKEN", "")
    if not token: sys.exit("Set BOONS_TAB_TOKEN to the token printed by `bridge.py serve`.")
    req = urllib.request.Request(f"http://{HOST}:{port}/command",
        data=json.dumps({"action": action, "args": args or {}, "timeout": timeout, "target": target}).encode(),
        headers={"Content-Type": "application/json", "X-Boons-Token": token})
    try:
        with urllib.request.urlopen(req, timeout=timeout + 5) as r: return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b'{"ok":false,"error":"http error"}')
    except urllib.error.URLError:
        sys.exit("Bridge not running. Start it with: python3 bridge.py serve")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--port", type=int, default=PORT)
    p.add_argument("--browser", choices=("chromium", "firefox"), help="target one browser when both poll the same bridge")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("serve"); sub.add_parser("ping"); sub.add_parser("list")
    for name in ("open", "navigate"):
        s = sub.add_parser(name); s.add_argument("url"); s.add_argument("--tab", type=int)
    for name in ("close", "activate", "reload", "text"):
        s = sub.add_parser(name); s.add_argument("tab", type=int, nargs="?")
    s = sub.add_parser("click"); s.add_argument("--selector"); s.add_argument("--text"); s.add_argument("--tab", type=int)
    s = sub.add_parser("type"); s.add_argument("--selector"); s.add_argument("--text", required=True)
    s.add_argument("--submit", action="store_true"); s.add_argument("--tab", type=int)
    s = sub.add_parser("scroll"); s.add_argument("--dy", type=int, default=600); s.add_argument("--tab", type=int)
    s = sub.add_parser("screenshot"); s.add_argument("out"); s.add_argument("--tab", type=int)
    a = p.parse_args()
    if a.cmd == "serve": return serve(a.port)
    simple = {"ping": "ping", "list": "tabs.list"}
    if a.cmd in simple: out = call(simple[a.cmd], port=a.port, target=a.browser)
    elif a.cmd in ("open", "navigate"):
        out = call("tabs.open" if a.cmd == "open" else "tabs.navigate",
                   {"url": a.url, **({"tabId": a.tab} if a.tab is not None else {})}, port=a.port, target=a.browser)
    elif a.cmd in ("close", "activate", "reload", "text"):
        act = {"close": "tabs.close", "activate": "tabs.activate", "reload": "tabs.reload", "text": "page.text"}[a.cmd]
        out = call(act, {"tabId": a.tab} if a.tab is not None else {}, port=a.port, target=a.browser)
    elif a.cmd == "click":
        out = call("page.click", {"selector": a.selector or "", "text": a.text or "",
                                  **({"tabId": a.tab} if a.tab is not None else {})}, port=a.port, target=a.browser)
    elif a.cmd == "type":
        out = call("page.type", {"selector": a.selector or "", "text": a.text, "submit": a.submit,
                                 **({"tabId": a.tab} if a.tab is not None else {})}, port=a.port, target=a.browser)
    elif a.cmd == "scroll":
        out = call("page.scroll", {"dy": a.dy, **({"tabId": a.tab} if a.tab is not None else {})}, port=a.port, target=a.browser)
    elif a.cmd == "screenshot":
        out = call("tabs.screenshot", {"tabId": a.tab} if a.tab is not None else {}, port=a.port, target=a.browser)
        data = (out.get("result") or {}).pop("dataUrl", "")
        if data.startswith("data:image/png;base64,"):
            open(a.out, "wb").write(base64.b64decode(data.split(",", 1)[1])); out["saved"] = a.out
    print(json.dumps(out, indent=2))
    sys.exit(0 if out.get("ok") and (out.get("result") or {}).get("ok", True) else 1)


if __name__ == "__main__":
    main()
