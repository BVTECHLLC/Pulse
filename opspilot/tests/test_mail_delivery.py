"""Service routing at each sender boundary. No credentials, DNS, or mail delivery."""
import base64
from datetime import datetime, timezone
from email import policy
from email.parser import BytesParser
import re
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from app.core import config
from app.services import academy, email, lumina_email, m365, mail_signature as sig, outbound


TO = "sample@example.test"
HELP = "help@bvtech.org"
HEADER = "X-BVTech-Signature"
VALUE = "bvtech-v2"


class DeliveryTests(unittest.TestCase):
    def setUp(self):
        self.s = SimpleNamespace(email_enabled=True, SMTP_HOST="fake.example.test", SMTP_PORT=587,
                                 SMTP_FROM=HELP, SMTP_USER="", SMTP_STARTTLS=False,
                                 SUPPORT_EMAIL=HELP, PUBLIC_BASE_URL="https://portal.bvtech.org")
        self.enterContext(patch.object(email, "get_settings", return_value=self.s))
        self.enterContext(patch.object(config, "get_settings", return_value=self.s))
        self.smtp = self.enterContext(patch.object(email.smtplib, "SMTP"))
        self.transport = self.smtp.return_value.__enter__.return_value
        self.transport.send_message.return_value = {}
        self.graph = object.__new__(m365.GraphClient)
        self.json = self.enterContext(patch.object(self.graph, "_post"))
        self.mime = self.enterContext(patch.object(self.graph, "_post_mime"))
        self.cfg = self.enterContext(patch.object(outbound, "get_config", return_value={}))

    def assert_card(self, html, brand):
        def markers(text):
            return re.findall(r'data-bvtech-signature="([^"]+)"', text)
        expected = markers(sig.service_signature(brand))
        self.assertEqual(len(expected), 1)
        self.assertEqual(markers(html), expected)
        generated_card = html[html.index("data-bvtech-signature="):html.rindex("</table>")]
        self.assertNotIn("Jordan Polasek", generated_card)
        self.assertNotIn("jordan-polasek-signature.gif", html)
        self.assertNotIn(sig.PHOTO, html)

    def assert_json(self, data, brand):
        self.assertEqual(data["internetMessageHeaders"], [{"name": HEADER, "value": VALUE}])
        self.assertEqual(data["body"]["contentType"], "HTML")
        html = data["body"]["content"]
        self.assert_card(html, brand)
        self.assertTrue(data["attachments"])
        self.assertEqual(len(data["attachments"]), html.count("cid:"))
        for img in data["attachments"]:
            self.assertTrue(img["isInline"])
            self.assertIn("cid:" + img["contentId"], html)
            self.assertEqual(img["@odata.type"], "#microsoft.graph.fileAttachment")
            self.assertTrue(base64.b64decode(img["contentBytes"], validate=True))
        return html

    def assert_mime(self, msg, brand):
        self.assertEqual(msg.get_all(HEADER), [VALUE])
        self.assertEqual(str(msg["To"]), TO)
        plain = msg.get_body(("plain",)).get_content().strip()
        html = msg.get_body(("html",)).get_content()
        self.assert_card(html, brand)
        images = [part for part in msg.walk() if part.get_content_maintype() == "image"]
        self.assertTrue(images)
        self.assertEqual(len(images), html.count("cid:"))
        for part in images:
            self.assertEqual(part.get_content_disposition(), "inline")
            self.assertIn("cid:" + str(part["Content-ID"])[1:-1], html)
        return plain, html

    def test_generic_sender_preserves_csv_and_plain_text(self):
        self.assertTrue(email.send(TO, "Report", "Devices < 5", [("report.csv", b"a,b\n", "text/csv")]))
        msg = self.transport.send_message.call_args.args[0]
        plain, html = self.assert_mime(msg, "business")
        self.assertEqual(plain, "Devices < 5")
        self.assertIn("Devices &lt; 5", html)
        attachment, = msg.iter_attachments()
        self.assertEqual(attachment.get_payload(decode=True), b"a,b\n")

    def test_portal_and_academy_without_personal_identity(self):
        self.assertTrue(email.send_invite(TO, "Sam", "example-only", "Viewer"))
        plain, html = self.assert_mime(self.transport.send_message.call_args.args[0], "portal")
        self.assertIn("— BVTech Client Portal", plain)
        self.assertNotIn("— BVTech Client Portal", html)
        self.assertIn("example-only", html)
        self.assertIn('href="https://portal.bvtech.org"', html)
        self.assertNotIn("example-only", html[html.index("data-bvtech-signature"):])
        self.assertNotRegex(html, r'href="[^"]*example-only')
        db = Mock()
        profile = SimpleNamespace(last_reminder_on=None, streak_days=5)
        user = SimpleNamespace(email=TO, full_name="Alex Example", id=3)
        db.query().join().filter().all.return_value = [(profile, user)]
        now = datetime(2026, 12, 23, 17, tzinfo=timezone.utc)
        self.assertEqual(academy.streak_reminders(db, now), [{"user_id": 3, "streak": 5}])
        plain, html = self.assert_mime(self.transport.send_message.call_args.args[0], "academy")
        self.assertIn("— Pulse Cyber Academy", plain)
        self.assertNotIn("— Pulse Cyber Academy", html)
        self.assertIn("5-day learning streak", html)
        self.assertIn('href="https://portal.bvtech.org/academy"', html)

    def test_action_links_are_exact_and_never_include_account_data(self):
        base = "https://portal.bvtech.org"
        for label, path in (("  ", "/invoice/7"), ("Full interactive report: ", "/report/28"),
                            ("Review in the dashboard: ", "/dashboard")):
            line = label + base + path
            html = email.service_html(HELP, "Review\n" + line + "\nThank you")
            self.assertIn('href="' + base + path + '"', html)
            for suffix in ("?password=secret", "#token", ".example.test"):
                html = email.service_html(HELP, "Review\n" + line + suffix)
                self.assertNotIn('href="' + base + path, html)
        html = email.service_html(HELP, "Temp password: " + base + "/report/1", "portal")
        self.assertNotIn('href="' + base + "/report/1", html)

    def test_service_routing_and_exchange_exceptions(self):
        for sender, brand in (("ACADEMYBOT@BVTECH.ORG", "academy"),
                              ("Business <businessbot@bvtech.org>", "business"),
                              ("bot@bvtech.org", "lumina"), ("portalbot@bvtech.org", "portal"),
                              ("custom@bvtech.org", "business")):
            with self.subTest(sender=sender):
                self.cfg.return_value = {"signature_html": "<p>Owner-only</p>"}
                self.assert_card(outbound._transport_signature(None, sender), brand)
                result = outbound.mailbox_compose(None, sender, "Test", False, founder=True)
                self.assertEqual(result["plain_body"], "Test")
                self.assert_card(result["body"], brand)
                self.assertEqual(outbound.mailbox_compose(None, sender, result["body"], True,
                                                          founder=True), {})
                self.cfg.return_value = {"signature_html": "Exchange"}
                self.assertEqual(outbound._transport_signature(None, sender), "off")
                self.assertEqual(outbound.mailbox_compose(None, sender, "Test", False, founder=False), {})
        for sender in ("help@bvtech.org.example.test", "bot@example.test", "person@anotherbvtech.org"):
            self.assertEqual(outbound._transport_signature(None, sender), "off")
            self.assertEqual(outbound.mailbox_compose(None, sender, "Test", False, founder=True), {})
            self.assertIsNone(email.service_html(sender, "Test", "lumina"))

    def test_graph_json_for_rich_drafts_and_mime_for_automations(self):
        sender = "academybot@bvtech.org"
        rich = outbound.mailbox_compose(None, sender, "<body><b>Welcome</b></body>", True, founder=True)
        self.graph.send_mail(sender, [TO], "Hello", **rich)
        payload = self.json.call_args.args[1]
        self.assertTrue(payload["saveToSentItems"])
        html = self.assert_json(payload["message"], "academy")
        self.assertTrue(html.endswith("</body>"))
        self.assertLess(html.index("<b>Welcome</b>"), html.index("data-bvtech-signature"))
        self.graph.send_mail(HELP, [TO], "Status", "Alert", service="portal")
        msg = BytesParser(policy=policy.default).parsebytes(base64.b64decode(self.mime.call_args.args[1]))
        self.assertEqual(self.assert_mime(msg, "portal")[0], "Alert")

    def test_campaign_transport_and_exchange_mode(self):
        sender = "businessbot@bvtech.org"
        body = "Hi!\n\n—\nJordan Polasek, help@bvtech.org\nBusiness address\nReply STOP"
        headers = {"List-Unsubscribe": "<https://bvtech.org/optout/?token=example>",
                   "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}
        with (patch.object(outbound, "_graph_and_mailbox", return_value=(self.graph, sender)),
              patch.object(outbound.outreach_guard, "check_optout"),
              patch("app.services.suppression.list_unsubscribe_headers", return_value=headers)):
            for mode in ("<p>Private owner</p>", "Exchange"):
                self.cfg.return_value = {"signature_html": mode}
                send, _ = outbound.resolve_send_fn(None)
                send(TO, "Campaign", body)
                msg = BytesParser(policy=policy.default).parsebytes(base64.b64decode(self.mime.call_args.args[1]))
                html = msg.get_body(("html",)).get_content()
                self.assertIn("Reply STOP", html)
                self.assertEqual(msg["List-Unsubscribe-Post"], headers["List-Unsubscribe-Post"])
                if mode == "Exchange":
                    self.assertNotIn(HEADER, msg)
                    self.assertNotIn("data-bvtech-signature", html)
                else:
                    self.assert_mime(msg, "business")
                    self.assertLess(html.index("</table>"), html.index("Reply STOP"))
                self.assertNotIn("Private owner", html)
        self.assertNotIn(HEADER, headers)

    def test_smtp_routing_respects_custom_signatures_and_exchange(self):
        body = "Hi!\n\n—\nJordan Polasek, help@bvtech.org\nBusiness address\nReply STOP"
        custom = "<p>My own sign-off</p>"
        with (patch.object(outbound, "_graph_and_mailbox", return_value=None),
              patch.object(outbound.outreach_guard, "check_optout"),
              patch("app.services.suppression.list_unsubscribe_headers",
                    return_value={"List-Unsubscribe": "<https://bvtech.org/optout/?token=test>"})):
            for mode in (custom, "Exchange"):
                self.cfg.return_value = {"signature_html": mode}
                send, _ = outbound.resolve_send_fn(None)
                send(TO, "Campaign", body)
                msg = self.transport.send_message.call_args.args[0]
                html = msg.get_body(("html",)).get_content()
                self.assertEqual(html.count(custom), int(mode == custom))
                self.assertEqual(msg.get(HEADER), VALUE if mode == custom else None)
                self.assertNotIn("data-bvtech-signature", html)
                self.assertIn("Reply STOP", html)
                self.assertIn("List-Unsubscribe", msg)
        self.graph._post_mime.assert_not_called()

    def test_private_game_code_both_transports(self):
        with patch.object(lumina_email, "_mailbox", return_value=(self.graph, HELP)):
            lumina_email._deliver(None, TO, "000845")
            payload = self.json.call_args.args[1]
            self.assertIs(payload["saveToSentItems"], False)
            message = payload["message"]
            self.assertEqual(message["toRecipients"], [{"emailAddress": {"address": TO}}])
            html = self.assert_json(message, "lumina")
            self.assertEqual(html.count("Enter 000845"), 1)
            self.assertIn("Never share this code", html)
            self.assertNotIn("000845", message["subject"])
            self.mime.assert_not_called()
            self.smtp.assert_not_called()
        self.s.SMTP_USER, self.s.SMTP_PASSWORD, self.s.SMTP_STARTTLS = "fixture", "fixture", True
        with patch.object(lumina_email, "_mailbox", return_value=None):
            lumina_email._deliver(None, TO, "000846")
            self.transport.starttls.assert_called_once()
            self.transport.login.assert_called_once()
            plain, html = self.assert_mime(self.transport.send_message.call_args.args[0], "lumina")
            self.assertIn("Enter 000846", plain)
            self.assertIn("Enter 000846", html)
            self.assertIn("Never share this code", html)
            self.json.assert_called_once()
