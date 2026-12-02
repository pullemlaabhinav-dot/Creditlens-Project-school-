from urllib.parse import urlparse, parse_qs, urlencode, urlunparse
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from config import settings
import logging

logger = logging.getLogger(__name__)


def _prepare_db_url_and_args(raw_url: str):
    """Ensure pymysql driver, strip unsupported query params, and enable TLS for TiDB Cloud."""
    parsed = urlparse(raw_url)
    scheme = "mysql+pymysql" if parsed.scheme == "mysql" else parsed.scheme
    qs = parse_qs(parsed.query)
    needs_ssl = "ssl_verify_cert" in qs or "tidbcloud.com" in (parsed.hostname or "")
    qs.pop("ssl_verify_cert", None)
    clean_query = urlencode(qs, doseq=True)
    clean_url = urlunparse(parsed._replace(scheme=scheme, query=clean_query))
    connect_args = {"ssl": {"check_hostname": False}} if needs_ssl else {}
    return clean_url, connect_args


_db_url, _connect_args = _prepare_db_url_and_args(settings.DATABASE_URL)

engine = create_engine(
    _db_url,
    connect_args=_connect_args,
    pool_pre_ping=True,
    pool_recycle=300,
    pool_size=10,
    max_overflow=20,
    echo=False,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    from models import user, customer, prediction, metrics  # noqa: F401
    try:
        Base.metadata.create_all(bind=engine)
        logger.info("Database tables created successfully.")
    except Exception as e:
        logger.error(f"Database initialization error: {e}")
        raise
