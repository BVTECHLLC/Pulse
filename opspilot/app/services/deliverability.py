"""Preflight only the domain for an approved outreach contact.

An advertised mail exchanger does not verify the individual mailbox. Never
connect to recipient servers or expose a local part to a DNS provider. A lookup
failure holds delivery without marking a real contact invalid.
"""
from __future__ import annotations

from functools import lru_cache
import re

import dns.exception
import dns.name
import dns.resolver

_LOCAL = re.compile(r"[a-z0-9_%+\-]+(?:\.[a-z0-9_%+\-]+)*")
_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?")
_JUNK_DOMAINS = {"example.com", "example.org", "example.net", "test.com", "email.com",
                 "domain.com", "yourdomain.com", "sentry.io", "wixpress.com"}


def _valid_domain(domain: str) -> bool:
    labels = domain.split(".")
    return (len(domain) <= 253 and len(labels) >= 2
            and re.fullmatch("[a-z]{2,63}", labels[-1]) is not None
            and all(_LABEL.fullmatch(label) for label in labels))


@lru_cache(maxsize=1)
def _resolver() -> dns.resolver.Resolver:
    resolver = dns.resolver.Resolver()
    resolver.timeout = 1.5
    # dnspython observes record TTLs, including cached negative responses.
    resolver.cache = dns.resolver.LRUCache(max_size=512)
    return resolver


def domain_has_mx(domain: str) -> bool | None:
    """Return None on temporary lookup failure. A null MX explicitly rejects mail."""
    dom = (domain or "").strip().lower().removesuffix(".")
    if not _valid_domain(dom):
        return False
    try:
        records = _resolver().resolve(dom + ".", "MX", lifetime=4.0, search=False)
        return any(rr.exchange != dns.name.root and rr.exchange.is_absolute()
                   for rr in records)
    except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
        return False
    except (dns.exception.DNSException, OSError):
        return None


_MX_FN = domain_has_mx


def is_sendable(email: str) -> tuple[bool, str]:
    """Only confirmed MX passes. Retry dns_unavailable without suppressing."""
    address = (email or "").strip().lower()
    local, _, domain = address.partition("@")
    if (len(address) > 254 or len(local) > 64 or not _LOCAL.fullmatch(local)
            or not _valid_domain(domain)):
        return False, "bad_syntax"
    if domain in _JUNK_DOMAINS:
        return False, "junk_domain"
    result = _MX_FN(domain)
    if result is None:
        return False, "dns_unavailable"
    if not result:
        return False, "no_mx"
    return True, "ok"
