from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import Settings
from app.db.session import engine, get_db
from app.main import app


async def test_health_returns_ok(client):
    response = await client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_health_returns_503_when_db_is_unreachable(client):
    class BrokenSession:
        async def execute(self, *args, **kwargs):
            raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    async def broken_get_db():
        yield BrokenSession()

    app.dependency_overrides[get_db] = broken_get_db

    response = await client.get("/health")

    assert response.status_code == 503
    assert response.json() == {"status": "unavailable"}


async def test_health_returns_503_when_db_refuses_connections(client):
    # A real engine rather than a fake session: errors raised while asyncpg is
    # connecting (here OSError) reach the route without being wrapped in
    # SQLAlchemyError. Nothing listens on port 1.
    dead_settings = Settings(postgres_host="127.0.0.1", postgres_port=1)
    dead_engine = create_async_engine(dead_settings.database_url, poolclass=NullPool)

    async def dead_get_db():
        async with AsyncSession(dead_engine) as session:
            yield session

    app.dependency_overrides[get_db] = dead_get_db

    response = await client.get("/health")

    assert response.status_code == 503
    assert response.json() == {"status": "unavailable"}


def test_engine_pre_pings_connections():
    # Reads a private SQLAlchemy attribute on purpose: it's the only way to
    # guard the production engine's config, since the `client` fixture swaps
    # in a test engine. Drop this test if `_pre_ping` ever goes away.
    assert engine.pool._pre_ping is True
