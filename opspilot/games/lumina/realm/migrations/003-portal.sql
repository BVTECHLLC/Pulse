-- Existing sessions remain local-only. An identity is bound to an immutable
-- issuer and subject, never inferred from a display name or e-mail address.
ALTER TABLE sessions ADD COLUMN auth_mode TEXT NOT NULL DEFAULT 'local'
  CHECK(auth_mode='local' OR auth_mode GLOB 'portal:?*');
CREATE TABLE portal_identities (
  issuer TEXT NOT NULL CHECK(length(issuer) BETWEEN 1 AND 255),
  subject_hash TEXT NOT NULL CHECK(length(subject_hash)=64),
  player_id INTEGER NOT NULL UNIQUE REFERENCES players(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(issuer,subject_hash)
) STRICT;
-- Short-lived replay records survive process restarts and session changes.
-- Only the digest of a verified assertion's unique ID is retained.
CREATE TABLE portal_nonces (
  issuer TEXT NOT NULL CHECK(length(issuer) BETWEEN 1 AND 255),
  jti_hash TEXT NOT NULL CHECK(length(jti_hash)=64),
  expires_at INTEGER NOT NULL CHECK(expires_at>0),
  PRIMARY KEY(issuer,jti_hash)
) STRICT;
CREATE INDEX portal_nonces_exp ON portal_nonces(expires_at);
PRAGMA user_version=3;
