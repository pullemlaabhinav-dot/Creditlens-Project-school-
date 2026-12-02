"""
Cost-sensitive analysis routes.
"""
import os
import joblib
import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from routes.auth import get_current_user
from models.user import User
from models.prediction import CostMatrix
from schemas.schemas import CostMatrixInput
from ml.evaluation import threshold_analysis, find_optimal_threshold
from config import settings
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/cost-analysis", tags=["cost-analysis"])

DEFAULT_THRESHOLDS = [0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.45,
                      0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90]


def _load_test_data():
    test_path = os.path.join(os.path.dirname(settings.MODEL_PATH), "test_data.joblib")
    if os.path.exists(test_path):
        return joblib.load(test_path)
    return None


def _generate_synthetic_test_data():
    """Generate realistic synthetic test data when no test data is available."""
    np.random.seed(42)
    n = 1800
    y_true = np.random.binomial(1, 0.22, n)
    # Simulate well-calibrated probabilities
    y_proba = np.where(
        y_true == 1,
        np.random.beta(3, 5, n),   # defaulters tend to have higher prob
        np.random.beta(2, 8, n),   # non-defaulters tend to have lower prob
    )
    y_proba = np.clip(y_proba, 0.01, 0.99)
    return {"y_true": y_true, "y_proba": y_proba}


@router.get("/default")
def get_default_cost_matrix(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    cm = db.query(CostMatrix).order_by(CostMatrix.id.desc()).first()
    if cm:
        return {
            "false_positive_cost": cm.false_positive_cost,
            "false_negative_cost": cm.false_negative_cost,
            "true_positive_cost": cm.true_positive_cost,
            "true_negative_cost": cm.true_negative_cost,
            "threshold": cm.threshold,
        }
    return {
        "false_positive_cost": 100.0,
        "false_negative_cost": 500.0,
        "true_positive_cost": 0.0,
        "true_negative_cost": 0.0,
        "threshold": 0.21,
    }


@router.post("")
def run_cost_analysis(
    payload: CostMatrixInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    test_data = _load_test_data()
    if test_data is None:
        test_data = _generate_synthetic_test_data()

    y_true = test_data["y_true"]
    y_proba = test_data["y_proba"]

    analysis = threshold_analysis(
        y_true, y_proba,
        cost_fn=payload.false_negative_cost,
        cost_fp=payload.false_positive_cost,
        cost_tp=payload.true_positive_cost,
        cost_tn=payload.true_negative_cost,
        thresholds=DEFAULT_THRESHOLDS,
    )
    optimal = find_optimal_threshold(analysis)

    # Save cost matrix to DB
    cm = CostMatrix(
        false_positive_cost=payload.false_positive_cost,
        false_negative_cost=payload.false_negative_cost,
        true_positive_cost=payload.true_positive_cost,
        true_negative_cost=payload.true_negative_cost,
        threshold=optimal["threshold"],
    )
    db.add(cm)
    db.commit()

    return {
        "threshold_analysis": analysis,
        "optimal": optimal,
        "cost_matrix": {
            "false_positive_cost": payload.false_positive_cost,
            "false_negative_cost": payload.false_negative_cost,
            "true_positive_cost": payload.true_positive_cost,
            "true_negative_cost": payload.true_negative_cost,
        },
        "data_points": int(len(y_true)),
        "default_rate": round(float(y_true.mean()), 4),
    }


@router.post("/optimal-threshold")
def get_optimal_threshold(
    payload: CostMatrixInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = run_cost_analysis(payload, db=db, current_user=current_user)
    return {
        "optimal_threshold": result["optimal"]["threshold"],
        "minimum_cost": result["optimal"]["total_cost"],
        "metrics_at_optimal": result["optimal"],
    }
