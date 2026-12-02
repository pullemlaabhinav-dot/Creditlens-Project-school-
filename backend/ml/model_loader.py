"""
ML Model Loader - loads and caches the trained model package.
"""
import os
import logging
import joblib
import numpy as np
from typing import Optional

logger = logging.getLogger(__name__)

_model_package = None
_model_path = None


def load_model(model_path: str) -> dict:
    """Load and cache the model package (model + threshold + feature_names)."""
    global _model_package, _model_path
    if _model_package is None or _model_path != model_path:
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model file not found: {model_path}")
        _model_package = joblib.load(model_path)
        _model_path = model_path
        logger.info(f"Model loaded from {model_path}")
        logger.info(f"Features: {_model_package.get('feature_names', [])}")
        logger.info(f"Threshold: {_model_package.get('threshold', 0.5)}")
    return _model_package


def get_model(model_path: str = None):
    """Get the cached model package."""
    global _model_package
    if _model_package is None:
        if model_path:
            return load_model(model_path)
        raise RuntimeError("Model not loaded. Call load_model() first.")
    return _model_package


def is_model_loaded() -> bool:
    return _model_package is not None


def get_feature_names(model_path: str = None) -> list:
    pkg = get_model(model_path)
    return pkg.get("feature_names", [
        "LIMIT_BAL", "SEX", "EDUCATION", "MARRIAGE", "AGE",
        "AVG_REPAYMENT_STATUS", "AVG_PAYMENT_AMOUNT", "AVG_BILL_AMOUNT"
    ])


def get_optimal_threshold(model_path: str = None) -> float:
    pkg = get_model(model_path)
    return pkg.get("threshold", 0.21)
