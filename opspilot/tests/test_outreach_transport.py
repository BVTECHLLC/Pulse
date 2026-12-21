"""Offline, byte-level transport regressions. No real messages or DNS lookups."""
import base64
from email import policy
from email.parser import BytesParser
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import dns.exception
import dns.name
import dns.resolver

from app.services import crypto, deliverability, email, m365, mail_signature, suppression


class TransportTests(unittest.TestCase):
    sender = "team@example.test"
    recipient = "a" * 64 + "@" + ("b" * 60 + ".") * 3 + "local"

    def setUp(self):
        self.enterContext(patch.object(crypto, "get_settings",
                                       return_value=SimpleNamespace(SECRET_KEY="offline-only")))
        self.token = suppression.token_for(self.recipient)
        self.headers = suppression.list_unsubscribe_headers(
            self.recipient, self.sender, base="https://portal.bvtech.org")

    def check_wire(self, wire, plain, html=None):
        head, _, parts = wire.partition(b"\r\n\r\n")
        self.assertNotIn(b"\n", wire.replace(b"\r\n", b""))
        self.assertTrue(all(len(line) <= 998 for line in wire.splitlines()))
        self.assertNotIn(b"quoted-printable", parts)
        for name, value in self.headers.items():
            self.assertIn(f"{name}: {value}".encode("ascii"), head.splitlines())
        msg = BytesParser(policy=policy.default).parsebytes(wire)
        self.assertFalse(msg.defects)
        self.assertEqual(str(msg["To"]), self.recipient)
        self.assertNotIn("Cc", msg)
        self.assertNotIn("Bcc", msg)
        self.assertEqual(str(msg["Subject"]), "IT help — a quick question")
        token = str(msg["List-Unsubscribe"]).split("?token=")[1].rstrip(">")
        self.assertEqual(suppression.email_from_token(token), self.recipient)
        for subtype, text in (("plain", plain), ("html", html)):
            if text is None:
                continue
            part = msg.get_body((subtype,))
            self.assertEqual(part["Content-Transfer-Encoding"], "base64")
            self.assertTrue(all(len(line) <= 76 for line in part.get_payload().splitlines()))
            self.assertEqual(part.get_content().replace("\r\n", "\n").rstrip(), text)
            self.assertIn("Reply STOP", text)
            self.assertIn(self.token, text)

    def test_graph_long_signed_links_and_one_click_are_intact(self):
        graph = object.__new__(m365.GraphClient)
        self.assertEqual(len(self.recipient), 253)
        for prefix in ("https://bvtech.org/optout/#e=", "https://portal.bvtech.org/unsubscribe?e="):
            with self.subTest(prefix=prefix), patch.object(graph, "_post_mime") as send:
                url = prefix + self.token
                plain = ("Hello café & team\n\n—\n" + "A" * 70 + "Reply STOP\n"
                         "Unsubscribe instantly: " + url)
                html = mail_signature.render_html(plain, "")
                self.assertEqual(html.count('href="' + url + '"'), 1)
                graph.send_mail(self.sender, [self.recipient], "IT help — a quick question", html,
                                html=True, headers=self.headers, plain_body=plain)
                send.assert_called_once()
                self.check_wire(base64.b64decode(send.call_args.args[1], validate=True), plain, html)

    def test_plain_graph_and_smtp_fallback(self):
        plain = "Reply STOP\nhttps://bvtech.org/optout/#e=" + self.token
        raw = m365.GraphClient._build_mime(self.sender, [self.recipient], "IT help — a quick question",
                                            plain, False, None, self.headers)
        self.check_wire(base64.b64decode(raw, validate=True), plain)
        settings = SimpleNamespace(email_enabled=True, SMTP_HOST="example.test", SMTP_PORT=587,
                                   SMTP_STARTTLS=False, SMTP_USER="", SMTP_FROM=self.sender)
        with patch.object(email, "get_settings", return_value=settings), patch.object(email.smtplib, "SMTP") as smtp:
            html = "<p>" + plain + "</p>"
            self.assertTrue(email.send(self.recipient, "IT help — a quick question", plain,
                                       headers=self.headers, html_body=html))
            msg = smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
            self.check_wire(msg.as_bytes(), plain, html)

    def test_extra_headers_cannot_route_a_copy_or_redirect_replies(self):
        for name in ("Bcc", "Cc", "Resent-To", "Reply-To", "X-Note\r\nBcc"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                m365.GraphClient._build_mime(self.sender, [self.recipient], "subject", "plain", False,
                                             None, {name: "unauthorized@example.test"})
        with self.assertRaises(ValueError):
            m365.GraphClient._build_mime(self.sender, [self.recipient], "subject", "plain", False,
                                         None, {"List-Unsubscribe": "a" * 999})
        for recipients in ([self.recipient, "second@example.test"], ["one@example.test, second@example.test"]):
            with self.subTest(recipients=recipients), self.assertRaises(ValueError):
                m365.GraphClient._build_mime(self.sender, recipients, "subject", "plain", False,
                                             None, self.headers)


class DomainTests(unittest.TestCase):
    def test_bounded_mx_only_and_null_mx(self):
        with (patch.object(deliverability, "_resolver") as factory,
              patch("smtplib.SMTP") as smtp):
            lookup = factory.return_value.resolve
            lookup.return_value = [SimpleNamespace(exchange=dns.name.from_text("mx.example.org."))]
            self.assertEqual(deliverability.is_sendable("Team@Proper.Example"), (True, "ok"))
            lookup.assert_called_once_with("proper.example.", "MX", lifetime=4.0, search=False)
            lookup.return_value = [SimpleNamespace(exchange=dns.name.root)]
            self.assertEqual(deliverability.is_sendable("team@proper.example"), (False, "no_mx"))
            smtp.assert_not_called()

    def test_mx_errors_defer_transient_failures_only(self):
        with patch.object(deliverability, "_resolver") as factory:
            lookup = factory.return_value.resolve
            for error in (dns.resolver.NoAnswer(), dns.resolver.NXDOMAIN()):
                lookup.side_effect = error
                self.assertEqual(deliverability.is_sendable("team@proper.example"), (False, "no_mx"))
            for error in (dns.exception.Timeout(), dns.resolver.NoNameservers(), OSError()):
                lookup.side_effect = error
                self.assertEqual(deliverability.is_sendable("team@proper.example"),
                                 (False, "dns_unavailable"))

    def test_invalid_or_placeholder_addresses_never_request_dns(self):
        with patch.object(deliverability, "_resolver") as factory:
            for address in ("no-domain", "..team@one.test", "a@-one.test", "a@one-.test",
                            "a@one..test", "a@one.test,other@two.test", "a@one.test\r\nBcc: a@two.test",
                            "a@example.com", "a" * 65 + "@one.test", "a@" + "b" * 64 + ".test"):
                with self.subTest(address=address):
                    self.assertFalse(deliverability.is_sendable(address)[0])
            factory.assert_not_called()
