import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from backend.app.core.config import TOKEN_TTL_SECONDS
from backend.app.db.database import connect


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 240_000)
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split("$", 1)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), 240_000)
        return secrets.compare_digest(digest.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


def issue_token(user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    expires = (datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL_SECONDS)).timestamp()
    with connect() as connection:
        connection.execute(
            "INSERT INTO auth_tokens (token_hash,user_id,expires_at) VALUES (?,?,?)",
            (token_hash, user_id, expires),
        )
    return token


def user_id_for_token(token: str) -> str | None:
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    now = datetime.now(timezone.utc).timestamp()
    with connect() as connection:
        row = connection.execute(
            """SELECT user_id FROM auth_tokens
               WHERE token_hash=? AND revoked=0 AND expires_at>?""",
            (token_hash, now),
        ).fetchone()
    return row["user_id"] if row else None


def revoke_token(token: str) -> None:
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    with connect() as connection:
        connection.execute("UPDATE auth_tokens SET revoked=1 WHERE token_hash=?", (token_hash,))
