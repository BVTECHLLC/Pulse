"""Auth & RBAC dependencies.

current_user()      -> resolves the access-token cookie/header to a User
require_roles(...)  -> guard factory
enforce_client_scope-> client users can only touch their own client_id
"""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import Request, Cookie, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from .db import get_db
from .security import decode_token, hash_api_key
from ..models import APIKey, AuthSession, Role, User, STAFF_ROLES, CLIENT_ROLES, Client


def eligible(db: Session, user: User | None) -> bool:
    if user is None or not user.is_active:
        return False
    if user.role in CLIENT_ROLES:
        client = db.get(Client, user.client_id) if user.client_id else None
        return bool(client and client.is_active)
    return user.client_id is None and (user.role in STAFF_ROLES or user.role == Role.GUEST)



def _resolve_api_key(db: Session, key: str) -> User | None:
    """Resolve an X-API-Key value to its owning user. The key authenticates as
    that user (inheriting role + client scope). Updates last_used_at."""
    row = (db.query(APIKey)
           .filter(APIKey.key_hash == hash_api_key(key), APIKey.revoked.is_(False))
           .first())
    if not row:
        return None
    user = db.get(User, row.user_id)
    if not eligible(db, user):
        return None
    row.last_used_at = datetime.now(timezone.utc)
    db.commit()
    return user


def _restrict_guest(user: User, request: Request | None) -> User:
    if user.role == Role.GUEST:
        # Helpers do not have a tenant. They must never fall through to a
        # client query where NULL also means "platform-wide".
        if request is None or not (request.url.path.startswith("/api/guest/") or
                                   request.url.path in {"/api/auth/me", "/api/auth/logout"}):
            raise HTTPException(403, "Helper access is limited to assigned contacts")
    return user


def current_user(
    db: Session = Depends(get_db),
    access_token: str | None = Cookie(default=None),
    authorization: str | None = Header(default=None),
    x_api_key: str | None = Header(default=None),
    request: Request = None,
) -> User:
    # 1) Programmatic access via an API key (for external tools / integrations).
    if x_api_key:
        user = _resolve_api_key(db, x_api_key)
        if not user:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid API key")
        return _restrict_guest(user, request)

    # 2) Session token (cookie or Bearer).
    if access_token:
        token = access_token
    elif authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1]
    else:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")

    try:
        payload = decode_token(token)
    except Exception:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    if payload.get("typ") != "access":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong token type")

    sid = payload.get("sid")
    sess = db.get(AuthSession, sid) if sid else None
    if (not sess or sess.revoked or str(sess.user_id) != payload.get("sub")
            or not sess.expires_at
            or sess.expires_at.replace(tzinfo=timezone.utc) <= datetime.now(timezone.utc)):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session revoked")

    user = db.get(User, sess.user_id)
    if not eligible(db, user):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User inactive")
    return _restrict_guest(user, request)


def optional_user(
    db: Session = Depends(get_db),
    access_token: str | None = Cookie(default=None),
    authorization: str | None = Header(default=None),
    x_api_key: str | None = Header(default=None),
) -> User | None:
    """Like current_user, but returns None instead of 401 when nobody is signed
    in — for pages that are public to read but need the viewer when present."""
    try:
        return current_user(db=db, access_token=access_token,
                            authorization=authorization, x_api_key=x_api_key)
    except HTTPException:
        return None


def require_roles(*roles: Role):
    allowed = set(roles)

    def guard(user: User = Depends(current_user)) -> User:
        if user.role not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role")
        return user

    return guard


def is_staff(user: User) -> bool:
    return user.role in STAFF_ROLES


def assert_client_access(user: User, client_id: int) -> None:
    """Staff may access any client; client users only their own."""
    if is_staff(user):
        return
    if user.role not in CLIENT_ROLES or client_id is None or user.client_id != client_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Outside your client scope")
