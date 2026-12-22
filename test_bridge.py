#!/usr/bin/env python3
"""Focused tests for bridge.py long-polling (v1.0.3 sleep fix).

Run: python3 -m unittest test_bridge -v
"""
import inspect
import json
import threading
import time
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import bridge

TOKEN = "test-token"


def request(port, path, token=TOKEN, payload=None, timeout=10):
    headers = {}
    if token is not None:
        headers["X-Boons-Token"] = token
    data = None
    if payload is not None:
        data = json.dumps(payload).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}", data=data, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


class BridgeLongPollTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), bridge.make_handler(TOKEN))
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        with bridge._cond:
            bridge._queue.clear()
            bridge._results.clear()
            bridge._cond.notify_all()

    def test_health_needs_no_token(self):
        status, body = request(self.port, "/health", token=None)
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])

    def test_poll_requires_token_even_with_wait(self):
        for token in (None, "wrong-token"):
            started = time.monotonic()
            status, body = request(self.port, "/poll?wait=5", token=token)
            self.assertEqual(status, 401)
            self.assertEqual(body["error"], "bad token")
            self.assertLess(time.monotonic() - started, 2)  # auth fails fast, no hold

    def test_poll_without_wait_answers_immediately(self):
        started = time.monotonic()
        status, body = request(self.port, "/poll")
        self.assertEqual(status, 200)
        self.assertIsNone(body["command"])
        self.assertLess(time.monotonic() - started, 1)

    def test_long_poll_holds_then_times_out_empty(self):
        started = time.monotonic()
        status, body = request(self.port, "/poll?wait=0.4")
        elapsed = time.monotonic() - started
        self.assertEqual(status, 200)
        self.assertIsNone(body["command"])
        self.assertGreaterEqual(elapsed, 0.35)
        self.assertLess(elapsed, 3)

    def test_long_poll_wakes_immediately_when_command_queued(self):
        poll_result = {}

        def poll():
            started = time.monotonic()
            poll_result["response"] = request(self.port, "/poll?wait=10")
            poll_result["elapsed"] = time.monotonic() - started

        poller = threading.Thread(target=poll, daemon=True)
        poller.start()
        time.sleep(0.3)  # let the long-poll park on the bridge

        command_result = {}

        def command():
            command_result["response"] = request(
                self.port, "/command",
                payload={"action": "ping", "args": {}, "timeout": 5})

        commander = threading.Thread(target=command, daemon=True)
        commander.start()
        poller.join(timeout=5)
        self.assertFalse(poller.is_alive(), "long-poll did not wake")
        # Woke on queue, far before its 10s hold would have expired.
        self.assertLess(poll_result["elapsed"], 3)
        status, body = poll_result["response"]
        self.assertEqual(status, 200)
        cmd = body["command"]
        self.assertEqual(cmd["action"], "ping")

        status, _ = request(self.port, "/result",
                             payload={"id": cmd["id"],
                                      "result": {"ok": True, "pong": True}})
        self.assertEqual(status, 200)
        commander.join(timeout=5)
        self.assertFalse(commander.is_alive())
        status, body = command_result["response"]
        self.assertEqual(status, 200)
        self.assertEqual(body["result"], {"ok": True, "pong": True})

    def test_queued_command_returns_without_hold(self):
        bridge._queue_command({"id": "abc", "action": "ping", "args": {}})
        started = time.monotonic()
        status, body = request(self.port, "/poll?wait=10")
        self.assertEqual(status, 200)
        self.assertEqual(body["command"]["id"], "abc")
        self.assertLess(time.monotonic() - started, 1)

    def test_wait_is_capped_and_validated(self):
        self.assertEqual(bridge.clamp_poll_wait(None), 0.0)
        self.assertEqual(bridge.clamp_poll_wait("0"), 0.0)
        self.assertEqual(bridge.clamp_poll_wait("-5"), 0.0)
        self.assertEqual(bridge.clamp_poll_wait("2.5"), 2.5)
        self.assertEqual(bridge.clamp_poll_wait("999"), bridge.MAX_POLL_WAIT)
        self.assertLess(bridge.MAX_POLL_WAIT, 30)  # under Chrome slow-fetch kill
        with self.assertRaises(ValueError):
            bridge.clamp_poll_wait("abc")
        with self.assertRaises(ValueError):
            bridge.clamp_poll_wait("nan")
        status, body = request(self.port, "/poll?wait=abc")
        self.assertEqual(status, 400)
        self.assertEqual(body["error"], "bad wait")

    def test_command_timeout_covers_alarm_period(self):
        # CLI default must outlast one minimum alarm period (30s) plus wake
        # delay and execution, or a sleeping background still looks dead.
        default = inspect.signature(bridge.call).parameters["timeout"].default
        self.assertGreaterEqual(default, 60)
        self.assertEqual(default, bridge.DEFAULT_COMMAND_TIMEOUT)

    def test_command_times_out_cleanly_without_extension(self):
        started = time.monotonic()
        status, body = request(
            self.port, "/command",
            payload={"action": "ping", "args": {}, "timeout": 0.3})
        self.assertEqual(status, 504)
        self.assertFalse(body["ok"])
        self.assertLess(time.monotonic() - started, 3)


class BridgeTargetTest(unittest.TestCase):
    def test_targeted_command_skips_other_browser(self):
        with bridge._cond:
            bridge._queue.clear()
        bridge._queue_command({"id": "1", "action": "ping", "target": "firefox"})
        self.assertIsNone(bridge._next_command(0, "chromium"))
        self.assertEqual(bridge._next_command(0, "firefox")["id"], "1")


class BridgeResultTtlTest(unittest.TestCase):
    def test_orphan_results_expire(self):
        with bridge._cond:
            bridge._results.clear()
            bridge._results["old"] = (0.0, {"ok": True})
            bridge._sweep_results(now=bridge.RESULT_TTL_SECONDS + 1)
            self.assertNotIn("old", bridge._results)


class BridgeValidationTest(unittest.TestCase):
    def test_clamp_command_timeout(self):
        self.assertEqual(bridge.clamp_command_timeout("inf"), bridge.DEFAULT_COMMAND_TIMEOUT)
        self.assertEqual(bridge.clamp_command_timeout(float("nan")), bridge.DEFAULT_COMMAND_TIMEOUT)
        self.assertEqual(bridge.clamp_command_timeout(99999), 300.0)
        self.assertEqual(bridge.clamp_command_timeout(0), 1.0)
        self.assertEqual(bridge.clamp_command_timeout("junk"), bridge.DEFAULT_COMMAND_TIMEOUT)

    def test_non_object_json_is_400(self):
        srv = ThreadingHTTPServer(("127.0.0.1", 0), bridge.make_handler(TOKEN))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            status, body = request(srv.server_address[1], "/command", payload=[1, 2])
            self.assertEqual(status, 400)
        finally:
            srv.shutdown(); srv.server_close()


if __name__ == "__main__":
    unittest.main()
