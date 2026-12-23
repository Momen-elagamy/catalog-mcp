from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Shop, User
from app.security import decode_claims

bearer = HTTPBearer(auto_error=False)


def _user_from(credentials: HTTPAuthorizationCredentials | None, db: Session) -> User | None:
    if credentials is None:
        return None
    claims = decode_claims(credentials.credentials)
    if not claims:
        return None
    email = claims.get("sub")
    if not email:
        return None
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        return None
    # A token issued before the password changed or the account was switched
    # off is no longer the account's token.
    if int(claims.get("ver", 0) or 0) != int(user.token_version or 0):
        return None
    if user.is_disabled:
        return None
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token")
    user = _user_from(credentials, db)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User | None:
    """The account behind the request when there is one, otherwise None.

    Used where a stranger is welcome but a signed-in buyer gets more: placing an
    order binds it to their account, so their own order list never has to trust
    an address typed into a form.
    """
    return _user_from(credentials, db)


def get_current_admin(user: User = Depends(get_current_user)) -> User:
    # Checked on every request against the stored user row: the client cannot
    # send a role, and an unverified account never reaches admin.
    if user.role != "admin" or not user.is_verified:
        raise HTTPException(status_code=403, detail="Admin only")
    if user.is_disabled:
        raise HTTPException(status_code=403, detail="This account is switched off")
    return user


def get_owned_shop(slug: str, db: Session, user: User) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    if shop.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Not your shop")
    return shop
