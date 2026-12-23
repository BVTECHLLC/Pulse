"""Offline LinkedIn create-response tests. No credentials, account or network needed."""
import io
import json
import unittest
from email.message import Message
from unittest.mock import patch
from urllib.error import HTTPError

from app.services import publishers


class Response(io.BytesIO):
    def __init__(self, ref=None, *, status=201, body=b""):
        super().__init__(body)
        self.status = status
        self.headers = Message()
        if ref is not None:
            self.headers["X-RestLi-Id"] = ref


class LinkedInReceipts(unittest.TestCase):
    def setUp(self):
        self.send = self.enterContext(patch.object(publishers.request, "urlopen"))

    def publish(self):
        return publishers.post_linkedin("fixture-token", "fixture-author", "Office handoff")

    def test_header_accepts_post_urns_in_both_formats(self):
        for kind in ("share", "ugcPost"):
            ref = f"urn:li:{kind}:1234567890123456789"
            for header in (ref, ref.replace(":", "%3A")):
                with self.subTest(header=header):
                    self.send.return_value = Response(header)
                    self.assertEqual(self.publish(), ref)

    def test_created_response_with_only_json_post_id(self):
        ref = "urn:li:ugcPost:12345"
        self.send.return_value = Response(body=json.dumps({"id": ref}).encode())
        self.assertEqual(self.publish(), ref)

    def test_missing_malformed_or_unrelated_id_never_counts_as_a_receipt(self):
        for response in (
            Response(), Response("(posted)"), Response("urn:li:share:0"),
            Response("urn:li:person:123"), Response("urn:li:share:abc"),
            Response("urn:li:share:123?untrusted"), Response("urn:li:share:123%0A"),
            Response("urn:li:share:123", status=200), Response("urn:li:share:123", status=202),
            Response(body=b'{"message": "urn:li:share:1"}'), Response(body=b'{"id": 123}'),
            Response(body=b'["urn:li:share:1"]'), Response(body=b"<html>private</html>"),
            Response(body=b'{"id":"urn:li:share:1"}' + b" " * 8192),
        ):
            with self.subTest(status=response.status, header=response.headers.get("x-restli-id")):
                self.send.return_value = response
                with self.assertRaises(publishers.PublishError) as err:
                    self.publish()
                self.assertTrue(err.exception.uncertain)
                self.assertEqual(response.status, err.exception.status)
                self.assertNotIn("private", str(err.exception))

    def test_ambiguous_http_errors_cannot_be_replayed(self):
        for code in (408, 409, 422, 500, 502, 503, 504):
            with self.subTest(code=code):
                self.send.side_effect = HTTPError("fixture", code, "", {},
                                                 io.BytesIO(b'{"message":"private"}'))
                with self.assertRaises(publishers.PublishError) as err:
                    self.publish()
                self.assertEqual(code, err.exception.status)
                self.assertTrue(err.exception.uncertain)
                self.assertNotIn("private", str(err.exception))

    def test_explicit_rejections_preserve_status_for_auth_and_throttling(self):
        for code in (400, 401, 403, 429):
            with self.subTest(code=code):
                self.send.side_effect = HTTPError("fixture", code, "", {}, io.BytesIO())
                with self.assertRaises(publishers.PublishError) as err:
                    self.publish()
                self.assertEqual(code, err.exception.status)
                self.assertFalse(err.exception.uncertain)

    def test_lost_response_stops_after_one_attempt(self):
        self.send.side_effect = TimeoutError("private")
        with self.assertRaises(publishers.PublishError) as err:
            self.publish()
        self.assertTrue(err.exception.uncertain)
        self.assertNotIn("private", str(err.exception))
        self.send.assert_called_once()

    def test_invalid_input_never_reaches_the_network(self):
        with self.assertRaises(publishers.PublishError) as err:
            publishers.post_linkedin("fixture-token", "fixture-author", " ")
        self.assertFalse(err.exception.uncertain)
        self.send.assert_not_called()
