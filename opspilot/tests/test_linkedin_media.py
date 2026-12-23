"""Offline tests for the three LinkedIn member image requests."""
import io
import json
import unittest
from base64 import b64decode
from unittest.mock import patch
from urllib.error import HTTPError

from app.services import publishers

PNG = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
ASSET = "urn:li:digitalmediaAsset:fixture123"
UPLOAD = "https://www.linkedin.com/dms-uploads/fixture123/feedshare-uploadedImage/0?sync=1&key=private"
LINK = "https://bvtech.org/example/"
DESCRIPTION = "A restore checklist with spaces for the file name and elapsed time."
TEXT = "Restore a copy of one file and see how long it takes to open."


class Response(io.BytesIO):
    def __init__(self, status, body=b"", ref=None):
        super().__init__(body)
        self.status = status
        self.headers = {"x-restli-id": ref}


def registration(url=UPLOAD, asset=ASSET):
    mechanism = {"com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest": {
        "uploadUrl": url, "headers": {"media-type-family": "STILLIMAGE", "Authorization": "forged"}}}
    return Response(200, json.dumps({"value": {"asset": asset, "uploadMechanism": mechanism}}).encode())


class LinkedInMedia(unittest.TestCase):
    def setUp(self):
        self.build = self.enterContext(patch.object(publishers.request, "build_opener"))
        self.upload = self.build.return_value.open
        self.create = self.enterContext(patch.object(publishers.request, "urlopen"))
        self.create.return_value = Response(201, ref="urn:li:share:567")

    def publish(self, *, url=LINK, data=PNG, description=DESCRIPTION, text=TEXT):
        return publishers.post_linkedin("fixture-token", "fixture-author", text, url,
                                        image_bytes=data, description=description)

    def test_register_synchronous_put_and_native_share(self):
        self.upload.side_effect = [registration(), Response(201)]
        self.assertEqual(self.publish(), "urn:li:share:567")
        self.assertIsNone(self.build.call_args.args[0].redirect_request())
        register, put = (call.args[0] for call in self.upload.call_args_list)
        self.assertEqual(register.full_url, "https://api.linkedin.com/v2/assets?action=registerUpload")
        self.assertEqual(register.get_method(), "POST")
        setup = json.loads(register.data)["registerUploadRequest"]
        self.assertEqual(setup["owner"], "urn:li:person:fixture-author")
        self.assertEqual(setup["supportedUploadMechanism"], ["SYNCHRONOUS_UPLOAD"])
        self.assertEqual(setup["recipes"], ["urn:li:digitalmediaRecipe:feedshare-image"])
        self.assertEqual((put.get_method(), put.full_url, put.data), ("PUT", UPLOAD, PNG))
        self.assertEqual(put.get_header("Content-type"), "image/png")
        self.assertEqual(put.get_header("Media-type-family"), "STILLIMAGE")
        self.create.assert_called_once()
        req = self.create.call_args.args[0]
        for call in (register, put, req):
            self.assertEqual(call.get_header("Authorization"), "Bearer fixture-token")
        payload = json.loads(req.data)
        self.assertEqual(payload["author"], setup["owner"])
        share = payload["specificContent"]["com.linkedin.ugc.ShareContent"]
        self.assertEqual(share["shareCommentary"]["text"], TEXT + "\n\n" + LINK)
        self.assertEqual(share["shareMediaCategory"], "IMAGE")
        self.assertEqual(share["media"], [{"status": "READY", "media": ASSET,
                                            "description": {"text": DESCRIPTION}}])
        self.assertNotIn(b"private", req.data)

    def test_invalid_card_never_sends_or_degrades_to_text(self):
        for options in ({"data": None}, {"data": b""}, {"data": PNG[:25]}, {"data": b"<html>"},
                        {"description": " "}, {"url": ""}, {"url": "http://bvtech.org"},
                        {"url": "https://user@bvtech.org"}, {"text": TEXT + LINK}, {"text": "a"*2900}):
            with self.subTest(options=list(options)), self.assertRaises(publishers.PublishError):
                self.publish(**options)
        self.build.assert_not_called()
        self.create.assert_not_called()

    def test_invalid_registration_never_receives_the_card(self):
        for response in (Response(200, b"private"), Response(200, b" " * 32769),
                         registration(asset="urn:li:share:567"), registration(UPLOAD.replace("sync=1", "sync=0")),
                         registration(UPLOAD.replace("https:", "http:")),
                         registration(UPLOAD.replace("linkedin.com", "linkedin.com.invalid")),
                         registration(UPLOAD.replace("linkedin.com", "linkedin.com@invalid.com")),
                         registration(UPLOAD.replace("dms-uploads", "login"))):
            self.upload.reset_mock()
            self.upload.return_value = response
            with self.assertRaises(publishers.PublishError) as err:
                self.publish()
            self.assertFalse(err.exception.uncertain)
            self.assertNotIn("private", str(err.exception))
            self.upload.assert_called_once()
        self.create.assert_not_called()

    def test_upload_failure_stays_private_and_does_not_create_a_post(self):
        for code in (401, 403, 429, 503):
            fail = HTTPError(UPLOAD, code, "private", {}, io.BytesIO(b"private"))
            self.upload.side_effect = [registration(), fail]
            with self.assertRaises(publishers.PublishError) as err:
                self.publish()
            self.assertFalse(err.exception.uncertain)
            self.assertNotIn("private", str(err.exception))
            if code < 500:
                self.assertEqual(err.exception.status, code)
        for failure in (TimeoutError(UPLOAD), Response(202), Response(302)):
            self.upload.side_effect = [registration(), failure]
            with self.assertRaises(publishers.PublishError) as err:
                self.publish()
            self.assertFalse(err.exception.uncertain)
            self.assertNotIn("private", str(err.exception))
        self.create.assert_not_called()

    def test_upload_success_is_never_a_public_receipt(self):
        for failure in (TimeoutError(UPLOAD), Response(201, ref=ASSET)):
            self.upload.side_effect = [registration(), Response(201)]
            self.create.reset_mock()
            self.create.side_effect = [failure]
            with self.assertRaises(publishers.PublishError) as err:
                self.publish()
            self.assertTrue(err.exception.uncertain)
            self.assertNotIn("private", str(err.exception))
            self.create.assert_called_once()

    def test_explicit_manual_article_still_works_without_upload(self):
        self.publish(data=None, description="")
        self.build.assert_not_called()
        share = json.loads(self.create.call_args.args[0].data)["specificContent"]["com.linkedin.ugc.ShareContent"]
        self.assertEqual(share["shareMediaCategory"], "ARTICLE")
        self.assertEqual(share["media"], [{"status": "READY", "originalUrl": LINK}])
