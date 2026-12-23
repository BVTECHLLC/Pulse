"""Offline checks. No config, auth, or external messages."""
from html import unescape
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

import bvtech_signature as signatures
with patch.dict(sys.modules, msal=Mock(), requests=Mock()), patch.object(Path, "exists", return_value=False):
    import email_campaign as campaign
    from tacticalrmm_integration import M365InboxClient


class CommandCenterMailTests(unittest.TestCase):
    def check(self, message, brand):
        html = message["body"]["content"]
        self.assertEqual(html.count("data-bvtech-signature="), 1)
        self.assertIn(f'data-bvtech-signature="{brand}-v4"', html)
        self.assertEqual(message["internetMessageHeaders"], [
            {"name": "X-BVTech-Signature", "value": "bvtech-v2"}])
        self.assertEqual(len(message.get("attachments", [])), html.count('src="cid:'))
        return html

    def test_all_campaign_templates_keep_compliance_and_reply_to(self):
        engine = object.__new__(campaign.EmailCampaignEngine)
        engine.config = dict(campaign.CONFIG, physical_address="Test address")
        client = campaign.GraphMailClient("test", "test", "test", engine.config)
        client._get_token = Mock(return_value="fixture")
        campaign.requests.post.return_value.status_code = 202
        for template in campaign.TEMPLATES.values():
            body = engine._fill_template(template["body_html"], {"company": "A < B"})
            client.send_email("help@bvtech.org", "one@example.test", "Test", body, "reply@example.test")
            msg = campaign.requests.post.call_args.kwargs["json"]["message"]
            self.assertEqual(msg["replyTo"][0]["emailAddress"]["address"], "reply@example.test")
            html = self.check(msg, "jordan")
            self.assertNotIn("data-bvtech-legacy", html)
            self.assertNotIn("A < B", html)
            self.assertLess(html.index("data-bvtech-signature"), html.index("Test address"))
            self.assertEqual(unescape(html).count(engine.config["unsubscribe_url"]), 1)
            if signatures._renderer():
                self.assertEqual(len(msg["attachments"]), 3)

    def test_inbox_reply_and_send(self):
        client = M365InboxClient(dict(sender_email="academybot@bvtech.org", sender_name="Jordan Polasek"))
        client._post = Mock()
        client.send_email("a@example.test", "Hi", "<body>Hi</body>", cc="b@example.test")
        msg = client._post.call_args.args[1]["message"]
        html = self.check(msg, "academy")
        self.assertNotIn("Jordan Polasek", html)
        self.assertTrue(html.endswith("</body>"))
        self.assertEqual(msg["ccRecipients"][0]["emailAddress"]["address"], "b@example.test")
        client.reply_to_email("example", "<p>Thanks</p>")
        path, payload = client._post.call_args.args
        self.assertTrue(path.endswith("/example/reply"))
        self.assertIn(signatures._ORBIT, self.check(payload["message"], "academy"))
        self.assertNotIn("attachments", payload["message"])
        client.reply_to_email("example", "Plain", is_html=False)
        content = client._post.call_args.args[1]["message"]["body"]
        self.assertEqual(content["contentType"], "Text")
        self.assertIn("BVTech Academy", content["content"])
        self.assertNotIn("<table", content["content"])

    def test_alternate_staff_external_and_portable_signatures(self):
        with patch.object(signatures, "_renderer", return_value=None):
            for sender, brand in (("bot", "lumina"), ("portalbot", "portal"),
                                  ("help", "jordan"), ("gaming", "gaming")):
                msg = {"body": {"contentType": "HTML", "content": "Hi"}}
                signatures.sign_message(msg, sender + "@bvtech.org", {})
                signatures.sign_message(msg, sender + "@bvtech.org", {})
                self.assertIn(signatures._ORBIT, self.check(msg, brand))
        msg = {"body": {"contentType": "HTML", "content": "Hello"}}
        signatures.sign_message(msg, "help@bvtech.org.example.test", {})
        self.assertEqual(msg, {"body": {"contentType": "HTML", "content": "Hello"}})
        signatures.sign_message(msg, "help@bvtech.org", {"sender_name": "Sam & Alex",
                                  "sender_title": "Service Lead", "sender_phone": "1234"})
        html = self.check(msg, "business")
        self.assertIn("Sam &amp; Alex", html)
        self.assertIn("Service Lead", html)
        self.assertIn("1234", html)
        self.assertNotIn("Jordan", html)
