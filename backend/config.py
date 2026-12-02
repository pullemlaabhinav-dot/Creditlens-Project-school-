import os
from pathlib import Path
from pydantic_settings import BaseSettings
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent

# Load .env from project root (creditlens/.env) or backend/ (.env)
if (PROJECT_ROOT / ".env").exists():
    load_dotenv(PROJECT_ROOT / ".env")
elif (BACKEND_DIR / ".env").exists():
    load_dotenv(BACKEND_DIR / ".env")
else:
    load_dotenv()


def _resolve_project_path(path_str: str, fallback: Path) -> str:
    p = Path(path_str)
    if p.is_absolute():
        return str(p)
    # Check relative to project root first, then backend dir
    if (PROJECT_ROOT / p).exists():
        return str(PROJECT_ROOT / p)
    if (BACKEND_DIR / p).exists():
        return str(BACKEND_DIR / p)
    return str(fallback)


class Settings(BaseSettings):
    DATABASE_URL: str = "mysql+pymysql://root:password@localhost:3306/creditlens"
    SECRET_KEY: str = "change_this_to_a_very_secure_random_secret_key_min_32_chars"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    MODEL_PATH: str = "backend/artifacts/model_package.joblib"
    DATASET_PATH: str = "dataset/credit_default_dataset.csv"

    class Config:
        env_file = str(PROJECT_ROOT / ".env")
        extra = "allow"

    def model_post_init(self, __context) -> None:
        self.MODEL_PATH = _resolve_project_path(
            self.MODEL_PATH, BACKEND_DIR / "artifacts" / "model_package.joblib"
        )
        self.DATASET_PATH = _resolve_project_path(
            self.DATASET_PATH, PROJECT_ROOT / "dataset" / "credit_default_dataset.csv"
        )


settings = Settings()
