"""
CreditLens - FastAPI Application Entry Point
"""
import os
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import settings
from database import init_db
from routes.auth import router as auth_router
from routes.dashboard import router as dashboard_router
from routes.customers import router as customers_router
from routes.predictions import router as predictions_router
from routes.analytics import router as analytics_router
from routes.cost_analysis import router as cost_router
from routes.dataset import router as dataset_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="CreditLens API",
    description="Intelligent Credit Risk Analytics - Credit Default Prediction with Cost-Sensitive Decisions",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

# CORS - allow frontend to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(auth_router)
app.include_router(dashboard_router)
app.include_router(customers_router)
app.include_router(predictions_router)
app.include_router(analytics_router)
app.include_router(cost_router)
app.include_router(dataset_router)


@app.on_event("startup")
async def startup_event():
    logger.info("Starting CreditLens API...")
    db_ok = False
    try:
        init_db()
        db_ok = True
        logger.info("Database initialized.")
    except Exception as e:
        logger.error(f"Database init failed: {e}")

    # Pre-load model
    model_path = settings.MODEL_PATH
    if os.path.exists(model_path):
        try:
            from ml.model_loader import load_model
            load_model(model_path)
            logger.info("ML model pre-loaded successfully.")
        except Exception as e:
            logger.warning(f"Model pre-load failed: {e}")
    else:
        logger.warning(f"Model not found at {model_path}. Run training first.")

    # Auto-seed sample customers/cost matrix on first boot if database is empty
    if db_ok and os.path.exists(model_path):
        try:
            from seed_db import seed
            seed()
        except Exception as e:
            logger.warning(f"Auto-seed skipped: {e}")


@app.get("/api")
def root():
    return {
        "app": "CreditLens API",
        "version": "1.0.0",
        "docs": "/api/docs",
        "status": "running",
    }


@app.get("/api/health")
def health():
    from ml.model_loader import is_model_loaded
    return {
        "status": "ok",
        "model_loaded": is_model_loaded(),
    }


# Serve frontend static files when deployed as a single web service (e.g., Render)
_frontend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend"))
if os.path.isdir(_frontend_dir):
    app.mount("/", StaticFiles(directory=_frontend_dir, html=True), name="frontend")
