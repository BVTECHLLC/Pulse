"""Proof-of-concept: the OpsPilot gateway's Ed25519 assertion minter.
Mirrors exactly what opspilot/app/api/routes/lumina_gateway.py will do server-side.
Outputs a compact JWS the realm's portal.mjs verifier must accept.
Usage: python mint.py <sub> <METHOD> <path> [--expired|--badkey]
"""
import base64, json, time, secrets, sys
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization


def b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


sub = sys.argv[1] if len(sys.argv) > 1 else "u_000123"
method = sys.argv[2] if len(sys.argv) > 2 else "GET"
path = sys.argv[3] if len(sys.argv) > 3 else "/arcade/lumina/ws"
flags = sys.argv[4:]

keyfile = "gw_wrong_private.pem" if "--badkey" in flags else "gw_private.pem"
priv = serialization.load_pem_private_key(open(keyfile, "rb").read(), password=None)

now = int(time.time())
iat, exp = (now - 120, now - 60) if "--expired" in flags else (now, now + 25)

header = {"alg": "EdDSA", "typ": "vw-portal+jwt"}  # EXACTLY two keys
claims = {
    "iss": "bvtech-portal-staging",
    "aud": "lumina-staging",
    "sub": sub,                       # immutable opaque OpsPilot account id
    "method": method,                 # uppercase HTTP method
    "path": path,                     # exact forwarded pathname, no query
    "iat": iat,
    "exp": exp,                       # exp-iat <= 30s
    "jti": b64u(secrets.token_bytes(16)),  # 128 bits -> 22 base64url chars
}
signing_input = (b64u(json.dumps(header, separators=(",", ":")).encode())
                 + "." + b64u(json.dumps(claims, separators=(",", ":")).encode())).encode()
sig = priv.sign(signing_input)
print(signing_input.decode() + "." + b64u(sig))
