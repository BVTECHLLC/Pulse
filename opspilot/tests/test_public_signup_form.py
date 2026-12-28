"""Signup markup must be discoverable by the shared verification widget."""
from html.parser import HTMLParser
from pathlib import Path
import unittest


class SignupForm(HTMLParser):
    def __init__(self):
        super().__init__()
        self.inside = False
        self.forms = self.submit = self.verifiers = 0

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "form":
            self.inside = fields.get("id") == "form" and "data-bv-protect" in fields
            self.forms += int(self.inside)
        elif tag == "button" and self.inside and fields.get("type") == "submit":
            self.submit += 1
        elif tag == "script" and fields.get("src", "").split("?")[0] == "/human.js":
            self.verifiers += 1

    def handle_endtag(self, tag):
        if tag == "form":
            self.inside = False


class SignupMarkupTest(unittest.TestCase):
    def test_widget_has_a_real_form_and_one_submit_control(self):
        page = Path(__file__).resolve().parents[1] / "app/templates/signup.html"
        parser = SignupForm()
        parser.feed(page.read_text(encoding="utf-8"))
        self.assertEqual((parser.forms, parser.submit, parser.verifiers), (1, 1, 1))
        self.assertFalse(parser.inside)
