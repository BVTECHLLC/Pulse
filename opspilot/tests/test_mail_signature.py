"""Exercise real message construction with no transport, mailbox or credentials."""
import base64
from email import policy
from email.parser import BytesParser
from hashlib import sha256
import os
from types import SimpleNamespace
import unittest
from unittest.mock import patch, Mock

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
        html, image, logo, medal = related.get_payload()
        self.assertEqual(sha256(medal.get_payload(decode=True)).hexdigest(), sig._MEDAL_DIGEST)
        self.assertEqual(medal.get_content_type(), "image/png")
        self.assertIn('src="cid:' + str(medal["Content-ID"])[1:-1] + '"', html.get_content())
        self.assertLess(len(logo.get_payload(decode=True)), 200_000)
        self.assertGreater(logo.get_payload(decode=True).count(b"\x21\xf9\x04"), 48)
        self.assertEqual(logo.get_content_type(), "image/gif")
        self.assertEqual(logo.get_content_disposition(), "inline")
        self.assertEqual(sha256(logo.get_payload(decode=True)).hexdigest(), sig._LOGO_DIGEST)
        self.assertNotEqual(logo["Content-ID"], image["Content-ID"])
        self.assertIn('src="cid:' + str(logo["Content-ID"])[1:-1] + '"', html.get_content())
        self.assertNotIn(sig.LOGO, html.get_content())
        self.assertIn('alt="BVTech LLC"', html.get_content())
        self.assertIn('href="tel:+12105383669"', html.get_content())
        self.assertEqual(image.get_content_type(), "image/gif")
        self.assertEqual(image.get_content_disposition(), "inline")
        data = image.get_payload(decode=True)
        self.assertEqual(sha256(data).hexdigest(), sig._DIGEST)
        self.assertEqual(data[:10], b"GIF89ad\x00d\x00")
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
                                                      side_effect=[data, data, data]):
                encoded = m365.GraphClient._build_mime(SENDER, [TO], "Test",
                    outbound._text_to_html(BODY), True, None, HEADERS, plain_body=BODY)
                msg = parse(base64.b64decode(encoded))
                html = msg.get_body(("html",)).get_content()
                self.assertIn(sig.PHOTO, html)
                self.assertIn(sig.LOGO, html)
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

    def test_each_asset_can_fall_back_independently(self):
        original = sig._GIF.read_bytes()
        with patch.object(type(sig._GIF), "read_bytes", side_effect=[original, b"invalid", b"invalid"]):
            encoded = m365.GraphClient._build_mime(SENDER, [TO], "Test",
                outbound._text_to_html(BODY), True, None, HEADERS, plain_body=BODY)
        msg = parse(base64.b64decode(encoded))
        html = msg.get_body(("html",)).get_content()
        self.assertIn(sig.LOGO, html)
        self.assertNotIn(sig.PHOTO, html)
        self.assertEqual(html.count("cid:"), 1)
        self.assertEqual(len([i for i in msg.walk() if i.get_content_maintype()=="image"]), 1)

    def test_owner_compose_respects_exchange_existing_signatures_and_independent_senders(self):
        with patch.object(outbound, "get_config", return_value={}) as config:
            for address in ("bot@bvtech.org", "academybot@bvtech.org", "businessbot@bvtech.org",
                            "team@example.test", "help@bvtech.org.example.test"):
                self.assertEqual(outbound.founder_compose(None, address, "Hello", False), {})
            config.assert_not_called()
            def compose(body, html=False):
                return outbound.founder_compose(None, "help@bvtech.org", body, html)
            for msg in ("Hi\n-- \nMy signature", "Hi\nJordan Polasek\nhelp@bvtech.org",
                        '<div id="Signature">My own signature</div>'):
                self.assertEqual(compose(msg), {})
            cfg = compose("Hello <team>")
            self.assertTrue(cfg["html"])
            self.assertIn("Hello &lt;team&gt;", cfg["body"])
            self.assertIn(sig.LOGO, cfg["body"])
            self.assertEqual(cfg["plain_body"], "Hello <team>")
            rich = compose("<html><body>Hey</body></html>", True)["body"]
            self.assertEqual(rich.count('data-bvtech-signature="jordan-v4"'), 1)
            self.assertLess(rich.index(sig.LOGO), rich.index("</body>"))
            self.assertEqual(compose(rich, True), {})
            for mode in ("Exchange", "Outlook", "OFF", "m365", "<p>Custom</p>"):
                config.return_value = {"signature_html": mode}
                self.assertEqual(compose("Hello"), {})

    def test_mailbox_route_separates_owner_and_team(self):
        from app.api.routes import mailbox
        from app.models import Role
        user = SimpleNamespace(id=1, full_name="Jordan Polasek", email="help@bvtech.org",
                               role=Role.OWNER)
        graph = Mock()
        message = mailbox.SendIn(to=[TO], subject="Hello", body="Hi", cc=["cc@example.test"])
        req = SimpleNamespace(headers={}, client=None)
        with (patch.object(mailbox, "_resolve_mailbox", return_value=(graph, "help@bvtech.org")),
              patch.object(mailbox.audit, "record"),
              patch.object(outbound, "get_config", return_value={})):
            mailbox.send(message, req, None, user)
            graph.send_mail.assert_called_once()
            self.assertIn(sig.LOGO, graph.send_mail.call_args.kwargs["body"])
            self.assertEqual(graph.send_mail.call_args.kwargs["cc"], ["cc@example.test"])
            user.role = Role.TECH
            mailbox.send(message, req, None, user)
            self.assertEqual(graph.send_mail.call_args.kwargs["plain_body"], "Hi")
            self.assertTrue(graph.send_mail.call_args.kwargs["html"])
            self.assertIn('data-bvtech-signature="business-v4"', graph.send_mail.call_args.kwargs["body"])
            self.assertNotIn("Jordan Polasek", graph.send_mail.call_args.kwargs["body"])

    def test_campaign_removes_only_exact_html_signoff(self):
        for closing in ("\n\n— Jordan Polasek, BVTech LLC", "\n\n— Jordan, BVTech LLC",
                        "\nJordan Polasek"):
            body = "Thank you," + closing + "\n\n—\nReply STOP"
            html = outbound._text_to_html(body)
            self.assertNotIn("— Jordan", html)
            self.assertNotIn("Thank you,<br>Jordan Polasek", html)
            self.assertIn("Reply STOP", html)
            self.assertEqual(html.count('data-bvtech-signature="jordan-v4"'), 1)

    def test_operator_values_are_escaped_and_do_not_change_the_logo(self):
        with patch.dict(os.environ, {"PULSE_SIG_TAGLINE": '<img src="a">',
                                     "PULSE_SIG_EMAIL": 'owner@example.test'}):
            html = outbound._text_to_html("Hi")
        self.assertIn("&lt;img", html)
        self.assertIn("mailto:owner@example.test", html)
        self.assertEqual(html.count("<img "), 3)
        self.assertEqual(html.count(sig.LOGO), 1)

    def test_portal_account_mail_remains_service_specific(self):
        settings = SimpleNamespace(PUBLIC_BASE_URL="https://portal.bvtech.org",
                                   SUPPORT_EMAIL="help@bvtech.org")
        with patch.object(smtp, "get_settings", return_value=settings), patch.object(smtp,"send") as send:
            smtp.send_signup_confirmation(TO,"Taylor")
            smtp.send_invite(TO,"Taylor","temporary","Viewer")
            for call in send.call_args_list:
                self.assertIn("BVTech Client Portal", call.args[2])
                self.assertIn("https://portal.bvtech.org", call.args[2])
                self.assertNotIn("Jordan Polasek", call.args[2])

    def test_service_aliases_never_inherit_the_campaign_signature(self):
        with patch.object(outbound, "get_config", return_value={"signature_html": "personal"}):
            for sender in ("Business <businessbot@bvtech.org>", "ACADEMYBOT@BVTECH.ORG",
                           "bot@bvtech.org", "mailbot@bvtech.org", "portalbot@bvtech.org"):
                self.assertEqual(outbound._transport_signature(None, sender),
                                 sig.service_signature(sig.sender_brand(sender)))
            self.assertEqual(outbound._transport_signature(None, "help@bvtech.org"), "personal")
