from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Shop, User
from app.security import decode_token

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token")
    email = decode_token(credentials.credentials)
    if not email:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown user")
    return user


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
