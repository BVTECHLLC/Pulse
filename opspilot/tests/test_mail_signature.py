"""Exercise real message construction with no transport, mailbox or credentials."""
import base64
from email import policy
from email.parser import BytesParser
from hashlib import sha256
import os
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from app.services import email as smtp, mail_signature as sig, m365, outbound


TO = "person@example.test"
SENDER = "team@example.test"
URL = "https://portal.bvtech.org/unsubscribe?e=signed-test_1.2%3D"
BODY = ("Hello <test> & team,\n\nA local test.\n\n—\n" + SENDER
        + "\nExample Street\nReply STOP\nDon't want these emails? Unsubscribe instantly: " + URL)
HEADERS = {"List-Unsubscribe": "<https://portal.bvtech.org/unsubscribe?e=test>",
           "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}


def parse(raw):
    return BytesParser(policy=policy.default).parsebytes(raw)


class SignatureTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {}, clear=True))

    def verify(self, msg, headers=True):
        self.assertEqual(msg["From"], SENDER)
        self.assertEqual(msg["To"], TO)
        if headers:
            for k, value in HEADERS.items():
                self.assertEqual(str(msg[k]).strip(), value)
        self.assertEqual(msg.get_content_type(), "multipart/alternative")
        plain, related = msg.get_payload()
        self.assertEqual(plain.get_content().replace("\r\n","\n").rstrip(), BODY)
        self.assertEqual(related.get_content_type(), "multipart/related")
        html, image = related.get_payload()
        self.assertEqual(image.get_content_type(), "image/gif")
        self.assertEqual(image.get_content_disposition(), "inline")
        data = image.get_payload(decode=True)
        self.assertEqual(sha256(data).hexdigest(), sig._DIGEST)
        self.assertEqual(data[:10], b"GIF89ax\x00x\x00")
        self.assertGreater(data.count(b"\x21\xf9\x04"), 1)
        body = html.get_content()
        self.assertIn('src="cid:' + str(image["Content-ID"])[1:-1] + '"', body)
        self.assertNotIn(sig.PHOTO, body)
        self.assertIn('alt="Jordan Polasek"', body)
        self.assertIn("mailto:help@bvtech.org", body)
        self.assertIn("Hello &lt;test&gt; &amp; team", body)
        self.assertIn("Example Street", body)
        self.assertIn("Reply STOP", body)
        self.assertEqual(body.count('href="' + URL + '"'), 1)
        self.assertLess(body.index("</table>"), body.index("Reply STOP"))

    def test_graph_mime_and_internal_preview(self):
        graph = object.__new__(m365.GraphClient)
        with patch.object(graph, "_post_mime") as send, patch.object(graph, "_post") as post:
            for headers in (HEADERS, None):
                graph.send_mail(SENDER, [TO], "Test", outbound._text_to_html(BODY),
                                html=True, cc=["cc@example.test"], headers=headers, plain_body=BODY)
                msg = parse(base64.b64decode(send.call_args.args[1]))
                self.verify(msg, bool(headers))
                self.assertEqual(msg["Cc"], "cc@example.test")
                if not headers:
                    self.assertNotIn("List-Unsubscribe", msg)
            post.assert_not_called()
            graph.send_mail(SENDER, [TO], "Other", "<p>Other message</p>", html=True)
            post.assert_called_once()

    def test_smtp_preserves_text_and_ordinary_messages(self):
        settings = SimpleNamespace(email_enabled=True, SMTP_HOST="example.test", SMTP_PORT=587,
                                   SMTP_STARTTLS=False, SMTP_USER="", SMTP_FROM=SENDER)
        with patch.object(smtp, "get_settings", return_value=settings), patch.object(smtp.smtplib, "SMTP") as fake:
            delivered = fake.return_value.__enter__.return_value.send_message
            self.assertTrue(smtp.send(TO, "Test", BODY, headers=HEADERS, html_body=outbound._text_to_html(BODY)))
            self.verify(parse(delivered.call_args.args[0].as_bytes()))
            self.assertTrue(smtp.send(TO, "Test", "Text only"))
            self.assertEqual(delivered.call_args.args[0].get_content_type(), "text/plain")

    def test_invalid_local_copy_falls_back_to_site_and_text(self):
        for data in (OSError("missing"), b"not an image"):
            with self.subTest(data=data), patch.object(type(sig._GIF), "read_bytes",
                                                      side_effect=[data]):
                encoded = m365.GraphClient._build_mime(SENDER, [TO], "Test",
                    outbound._text_to_html(BODY), True, None, HEADERS, plain_body=BODY)
                msg = parse(base64.b64decode(encoded))
                html = msg.get_body(("html",)).get_content()
                self.assertIn(sig.PHOTO, html)
                self.assertNotIn("cid:", html)
                self.assertIn("help@bvtech.org", html)
                self.assertEqual(msg.get_body(("plain",)).get_content().rstrip(), BODY)

    def test_respects_exchange_custom_branding_and_signed_html(self):
        for mode in ("OFF", "m365", "Exchange", "outlook"):
            html = outbound._text_to_html(BODY, mode)
            self.assertNotIn("<table", html)
            self.assertIn(URL, html)
        with patch.dict(os.environ, {"PULSE_SIG_NAME": "Another operator"}):
            self.assertNotIn(sig.PHOTO, outbound._text_to_html(BODY))
        custom = '<table id="custom"><tr><td>My own signature</td></tr></table>'
        self.assertTrue(outbound._text_to_html("Test", custom).endswith(custom))
        page = ('<html><head><title>Signature</title></head><body><!-- bvtech-signature-start -->'
                '<table><tr><td><img src="https://bvtech.org/assets/img/signatures/jordan.jpg">'
                'Jordan Polasek</td></tr></table><!-- bvtech-signature-end --></body></html>')
        html = outbound._text_to_html("Test", page)
        self.assertEqual(html.count("<table"), 1)
        self.assertIn(sig.PHOTO, html)
        self.assertNotIn("<html", html)
        self.assertEqual(sig.signature_fragment("<html><body>404</body></html>", hosted=True), "")
