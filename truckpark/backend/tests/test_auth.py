import asyncio
import uuid
import types

from fastapi import HTTPException


class FakeResult:
    def __init__(self, value):
        self.value = value

    def scalar_one_or_none(self):
        return self.value


class FakeAsyncSession:
    def __init__(self, *values):
        self.values = iter(values)

    async def execute(self, _statement):
        return FakeResult(next(self.values))


def test_login_rejects_users_on_suspended_tenant(monkeypatch):
    async def run():
        from app.models.tenant import TenantStatus
        from app.routers import auth
        from app.schemas.auth import LoginRequest

        user = types.SimpleNamespace(
            id=uuid.uuid4(),
            is_active=True,
            tenant_id=uuid.uuid4(),
            password_hash="hashed",
        )
        db = FakeAsyncSession(user, TenantStatus.suspended)
        try:
            await auth.login(
                LoginRequest(mobile="1234567890", password="correct-password"),
                db=db,
            )
        except HTTPException as exc:
            assert exc.status_code == 403
            assert exc.detail == "Subscription is disabled"
            return
        raise AssertionError("Expected login to reject a suspended tenant")

    from app.routers import auth

    monkeypatch.setattr(auth, "verify_password", lambda _password, _hashed: True)
    asyncio.run(run())


def test_existing_access_tokens_are_rejected_for_suspended_tenant(monkeypatch):
    user_id = uuid.uuid4()

    async def run():
        from app.core import dependencies
        from app.models.tenant import TenantStatus

        user = types.SimpleNamespace(
            id=user_id,
            is_active=True,
            tenant_id=uuid.uuid4(),
        )
        db = FakeAsyncSession(user, TenantStatus.suspended)
        try:
            await dependencies.get_current_user(token="valid-access-token", db=db)
        except HTTPException as exc:
            assert exc.status_code == 401
            return
        raise AssertionError("Expected suspended tenant access to be rejected")

    from app.core import dependencies

    monkeypatch.setattr(
        dependencies,
        "decode_token",
        lambda _token: {"type": "access", "sub": str(user_id)},
    )
    asyncio.run(run())
