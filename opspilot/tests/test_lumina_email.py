"""Isolated tests. No live mailbox, Portal session, network or production DB."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import os
from pathlib import Path
import re
import sqlite3
import tempfile
import unittest
from unittest.mock import patch, Mock

from app.services import lumina_email as mail


ADDRESS = "tester@example.org"
IP = "192.0.2.16"


class GameEmailTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.db = self.base / "lumina-email.sqlite3"
        self.enterContext(patch.dict(os.environ, {"LUMINA_GW_PRIVATE_PATH": str(self.base / "private.pem")}))
        self.clock = 2_000_000_000
        self.enterContext(patch.object(mail.time, "time", side_effect=lambda: self.clock))
        self.graph = Mock()
        self.resolve = self.enterContext(patch.object(mail, "_mailbox", return_value=(self.graph, "support@example.org")))
        self.smtp = self.enterContext(patch.object(mail, "_send_smtp"))

    def issue(self, address=ADDRESS, ip=IP):
        token = mail.request_code(None, address, ip)
        self.assertRegex(token, r"^[A-Za-z0-9_-]{43}$")
        path, data = self.graph._post.call_args.args
        self.assertEqual(path, "/users/support%40example.org/sendMail")
        self.assertIs(data["saveToSentItems"], False)
        message = data["message"]
        self.assertEqual(message["toRecipients"], [{"emailAddress": {"address": address.strip().lower()}}])
        code, = re.findall(r"\b[0-9]{6}\b", message["body"]["content"])
        self.assertNotIn(code, message["subject"])
        self.assertEqual(message["body"]["contentType"], "Text")
        self.assertIn("BVTech Gaming · Realm of Lumina\nlumina.bvtech.org", message["body"]["content"])
        self.assertNotIn("Jordan Polasek", message["body"]["content"])
        self.assertNotIn(token, str(data))
        return token, code

    def denied(self, status, call, *args):
        with self.assertRaises(mail.ChallengeError) as ctx:
            call(*args)
        self.assertEqual(ctx.exception.status_code, status)
        self.assertNotIn(ADDRESS, ctx.exception.detail)

    def test_identity_replay_and_storage(self):
        with patch.object(mail.secrets, "randbelow", return_value=845):
            token, code = self.issue(" Tester@Example.ORG ")
        self.assertEqual(code, "000845")
        with sqlite3.connect(self.db) as db:
            dump = "\n".join(db.iterdump())
            for item in (ADDRESS, IP, token, code):
                self.assertNotIn(item, dump)
        self.assertEqual((self.base / "lumina-email.key").stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.db.stat().st_mode & 0o777, 0o600)
        subject = mail.verify_code(token, code, IP)
        self.assertRegex(subject, r"^mail:[0-9a-f]{64}$")
        self.denied(400, mail.verify_code, token, code, IP)
        self.clock += 60
        self.assertEqual(subject, mail.verify_code(*self.issue(), IP))
        self.assertNotEqual(subject, mail.verify_code(*self.issue("other@example.org"), IP))

    def test_attempt_budget_and_replacement(self):
        token, code = self.issue()
        wrong = "123456" if code != "123456" else "654321"
        for i in range(5):
            self.denied(400, mail.verify_code, token, wrong, f"192.0.2.{i}")
        self.denied(400, mail.verify_code, token, code, IP)
        self.clock += 60
        old = self.issue()
        self.clock += 60
        new = self.issue()
        self.denied(400, mail.verify_code, *old, IP)
        self.clock += 599
        self.assertTrue(mail.verify_code(*new, IP))
        expired = self.issue()
        self.clock += 600
        self.denied(400, mail.verify_code, *expired, IP)

    def test_validation(self):
        for address in ("", "x@x", "one@example.org,two@example.org",
                        "test@example.org\nBCC:other@example.org", "test@mailinator.com"):
            self.denied(400, mail.request_code, None, address, IP)
        self.graph._post.assert_not_called()
        token, code = self.issue()
        for bad in ("123", "000000\n", "１２３４５６", 123456, None):
            self.denied(400, mail.verify_code, token, bad, IP)
        self.denied(400, mail.verify_code, "!", code, IP)
        self.denied(400, mail.verify_code, "A"*43, code, IP)

    def test_parallel_send_and_verify(self):
        def send(_):
            try:
                return self.issue()
            except mail.ChallengeError as exc:
                return exc.status_code
        def verify(_):
            try:
                return mail.verify_code(*challenge, IP)
            except mail.ChallengeError as exc:
                return exc.status_code
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(send, range(8)))
            self.assertEqual(results.count(429), 7)
            self.graph._post.assert_called_once()
            challenge, = (x for x in results if isinstance(x, tuple))
            results = list(pool.map(verify, range(8)))
        self.assertEqual(results.count(400), 7)
        self.assertEqual(sum(str(result).startswith("mail:") for result in results), 1)

    def test_resend_cooldown_and_recipient_cap(self):
        self.issue()
        self.clock += 59
        self.denied(429, mail.request_code, None, ADDRESS.upper(), "192.0.2.51")
        self.clock += 1
        for i in range(3):
            self.issue(ip=f"192.0.2.{i}")
            self.clock += 60
        self.denied(429, mail.request_code, None, ADDRESS, "192.0.2.52")

    def test_network_and_total_caps(self):
        for i in range(10):
            self.issue(f"u{i}@example.org", f"2001:db8::{i}")
        self.denied(429, mail.request_code, None, ADDRESS, "2001:db8::ff")
        for i in range(10):
            self.issue(f"v{i}@example.org", f"192.0.2.{i}")
        self.denied(429, mail.request_code, None, ADDRESS, IP)
        self.assertEqual(self.graph._post.call_count, 20)
        self.clock += 301
        self.issue()

    def test_verify_unknown_challenges_are_limited(self):
        for _ in range(40):
            self.denied(400, mail.verify_code, "x"*43, "123456", IP)
        self.denied(429, mail.verify_code, "y"*43, "654321", "::ffff:192.0.2.16")

    def test_delivery_failure_fails_closed_without_logging_or_retry(self):
        self.graph._post.side_effect = RuntimeError(ADDRESS)
        output = StringIO()
        with redirect_stdout(output), redirect_stderr(output):
            self.denied(503, mail.request_code, None, ADDRESS, IP)
        self.assertEqual(output.getvalue(), "")
        self.smtp.assert_not_called()
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM codes").fetchone()[0], 0)
        self.denied(429, mail.request_code, None, ADDRESS, IP)

    def test_fallback_only_when_graph_unconfigured(self):
        self.resolve.return_value = None
        token = mail.request_code(None, ADDRESS, IP)
        self.graph._post.assert_not_called()
        self.smtp.assert_called_once()
        address, subject, body = self.smtp.call_args.args
        self.assertEqual(address, ADDRESS)
        code, = re.findall(r"\b[0-9]{6}\b", body)
        self.assertTrue(mail.verify_code(token, code, IP).startswith("mail:"))

    def test_key_loss_does_not_create_a_new_identity(self):
        token, code = self.issue()
        (self.base / "lumina-email.key").unlink()
        self.denied(503, mail.verify_code, token, code, IP)
        self.denied(503, mail.request_code, None, ADDRESS, IP)

    def test_delayed_failure_cannot_invalidate_newer_challenge(self):
        newer = []
        def late_failure(*args):
            self.clock += 61
            self.graph._post.side_effect = None
            newer.extend(self.issue())
            raise TimeoutError()
        self.graph._post.side_effect = late_failure
        self.denied(503, mail.request_code, None, ADDRESS, IP)
        self.assertTrue(mail.verify_code(*newer, IP).startswith("mail:"))


if __name__ == "__main__":
    unittest.main()
