#!/usr/bin/env python3
"""Boons Tab Control bridge + CLI (stdlib only).

The Firefox extension polls this localhost server; an orchestrator agent
(Boons, or any CLI agent) sends commands through the same server:

  python3 bridge.py serve                 # prints token, listens 127.0.0.1:8765
  BOONS_TAB_TOKEN=... python3 bridge.py ping
  BOONS_TAB_TOKEN=... python3 bridge.py list
  BOONS_TAB_TOKEN=... python3 bridge.py open https://example.com
  BOONS_TAB_TOKEN=... python3 bridge.py text [tabId]
  BOONS_TAB_TOKEN=... python3 bridge.py click --text "Sign in"
  BOONS_TAB_TOKEN=... python3 bridge.py type --selector "#q" --text "hello" --submit
  BOONS_TAB_TOKEN=... python3 bridge.py screenshot out.png

Security: binds 127.0.0.1 only, every request needs the token, the
extension is paused until the user enables it in the popup, and only
structured actions exist (no arbitrary JS eval endpoint).
"""
import argparse, base64, json, os, secrets, sys, threading, time, urllib.request, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST, PORT = "127.0.0.1", 8765
_queue, _results, _lock = [], {}, threading.Lock()


def make_handler(token):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _auth(self):
            return secrets.compare_digest(self.headers.get("X-Boons-Token", ""), token)
        def _json(self, code, obj):
            body = json.dumps(obj).encode()
            self.send_response(code); self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
        def do_GET(self):
            if self.path == "/health": return self._json(200, {"ok": True, "service": "boons-tab-bridge"})
            if not self._auth(): return self._json(401, {"ok": False, "error": "bad token"})
            if self.path == "/poll":
                with _lock: cmd = _queue.pop(0) if _queue else None
                return self._json(200, {"ok": True, "command": cmd})
            return self._json(404, {"ok": False, "error": "not found"})
        def do_POST(self):
            if not self._auth(): return self._json(401, {"ok": False, "error": "bad token"})
            try: data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            except Exception: return self._json(400, {"ok": False, "error": "bad json"})
            if self.path == "/result":
                with _lock: _results[data.get("id")] = data.get("result")
                return self._json(200, {"ok": True})
            if self.path == "/command":
                cmd = {"id": uuid.uuid4().hex, "action": data.get("action"), "args": data.get("args") or {}}
                with _lock: _queue.append(cmd)
                deadline = time.time() + float(data.get("timeout", 30))
                while time.time() < deadline:
                    with _lock:
                        if cmd["id"] in _results:
                            return self._json(200, {"ok": True, "result": _results.pop(cmd["id"])})
                    time.sleep(0.1)
                return self._json(504, {"ok": False, "error": "extension did not answer (paused? Firefox closed? token mismatch?)"})
            return self._json(404, {"ok": False, "error": "not found"})
    return H


def serve(port=PORT):
    token = os.environ.get("BOONS_TAB_TOKEN") or secrets.token_urlsafe(24)
    srv = ThreadingHTTPServer((HOST, port), make_handler(token))
    print(f"Boons tab bridge on http://{HOST}:{port}\nToken (paste into extension popup): {token}", flush=True)
    srv.serve_forever()


def call(action, args=None, timeout=30, port=PORT):
    token = os.environ.get("BOONS_TAB_TOKEN", "")
    if not token: sys.exit("Set BOONS_TAB_TOKEN to the token printed by `bridge.py serve`.")
    req = urllib.request.Request(f"http://{HOST}:{port}/command",
        data=json.dumps({"action": action, "args": args or {}, "timeout": timeout}).encode(),
        headers={"Content-Type": "application/json", "X-Boons-Token": token})
    try:
        with urllib.request.urlopen(req, timeout=timeout + 5) as r: return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b'{"ok":false,"error":"http error"}')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--port", type=int, default=PORT)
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
    if a.cmd in simple: out = call(simple[a.cmd], port=a.port)
    elif a.cmd in ("open", "navigate"):
        out = call("tabs.open" if a.cmd == "open" else "tabs.navigate",
                   {"url": a.url, **({"tabId": a.tab} if a.tab else {})}, port=a.port)
    elif a.cmd in ("close", "activate", "reload", "text"):
        act = {"close": "tabs.close", "activate": "tabs.activate", "reload": "tabs.reload", "text": "page.text"}[a.cmd]
        out = call(act, {"tabId": a.tab} if a.tab else {}, port=a.port)
    elif a.cmd == "click":
        out = call("page.click", {"selector": a.selector or "", "text": a.text or "",
                                  **({"tabId": a.tab} if a.tab else {})}, port=a.port)
    elif a.cmd == "type":
        out = call("page.type", {"selector": a.selector or "", "text": a.text, "submit": a.submit,
                                 **({"tabId": a.tab} if a.tab else {})}, port=a.port)
    elif a.cmd == "scroll":
        out = call("page.scroll", {"dy": a.dy, **({"tabId": a.tab} if a.tab else {})}, port=a.port)
    elif a.cmd == "screenshot":
        out = call("tabs.screenshot", {"tabId": a.tab} if a.tab else {}, port=a.port)
        data = (out.get("result") or {}).pop("dataUrl", "")
        if data.startswith("data:image/png;base64,"):
            open(a.out, "wb").write(base64.b64decode(data.split(",", 1)[1])); out["saved"] = a.out
    print(json.dumps(out, indent=2))
    sys.exit(0 if out.get("ok") and (out.get("result") or {}).get("ok", True) else 1)


if __name__ == "__main__":
    main()
