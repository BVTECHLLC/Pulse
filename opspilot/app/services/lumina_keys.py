"""Ed25519 signing keypair for the Realm of Lumina portal gateway.

The gateway (this api container) proves a validated portal session to the
internal realm by signing a short-lived, single-use `X-Vesper-Assertion`. The
realm verifies it with the matching PUBLIC key.

Key handling here is deliberately file-based and SSH-free, and no key material
ever enters git:

* the PRIVATE key lives at ``LUMINA_GW_PRIVATE_PATH`` on a volume mounted only in
  the api container, generated once and persisted across rebuilds;
* the PUBLIC key is written to ``LUMINA_PUBKEY_PATH`` on a volume shared with the
  realm container, which reads it at startup as ``PORTAL_PUBLIC_KEY``.

Everything is best-effort and never raises at import/startup — if the volumes
are absent (CI, local unit runs) the gateway simply isn't exercised.
"""
from __future__ import annotations

import os
import pathlib
import threading

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

PRIV_PATH = os.environ.get("LUMINA_GW_PRIVATE_PATH", "/gwkey/private.pem")
PUB_PATH = os.environ.get("LUMINA_PUBKEY_PATH", "/lumina-pub/public.pem")

_lock = threading.Lock()
_cached: Ed25519PrivateKey | None = None


def _write_public(priv: Ed25519PrivateKey) -> None:
    pub_pem = priv.public_key().public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    p = pathlib.Path(PUB_PATH)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(pub_pem)


def ensure_keys() -> bool:
    """Generate the keypair if absent, always (re)publish the public key.

    Returns True if a usable private key is loaded/available, else False.
    Never raises.
    """
    global _cached
    with _lock:
        try:
            priv_file = pathlib.Path(PRIV_PATH)
            if priv_file.exists():
                priv = serialization.load_pem_private_key(priv_file.read_bytes(), password=None)
            else:
                priv = Ed25519PrivateKey.generate()
                priv_file.parent.mkdir(parents=True, exist_ok=True)
                priv_file.write_bytes(priv.private_bytes(
                    serialization.Encoding.PEM,
                    serialization.PrivateFormat.PKCS8,
                    serialization.NoEncryption(),
                ))
                try:
                    os.chmod(priv_file, 0o600)
                except OSError:
                    pass
            # Publish the public half for the realm (idempotent, cheap).
            try:
                _write_public(priv)
            except OSError:
                pass
            _cached = priv  # type: ignore[assignment]
            return True
        except Exception:
            return False


def private_key() -> Ed25519PrivateKey | None:
    """The cached signing key, loading/generating on first use. None if unavailable."""
    if _cached is None:
        ensure_keys()
    return _cached


def public_pem() -> str | None:
    priv = private_key()
    if priv is None:
        return None
    return priv.public_key().public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()
