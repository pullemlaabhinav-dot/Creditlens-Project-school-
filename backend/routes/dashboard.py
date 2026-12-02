"""
Dashboard routes - stats, charts, risk distribution.
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, extract
from database import get_db
from models.customer import Customer
from models.prediction import Prediction
from routes.auth import get_current_user
from models.user import User
from datetime import datetime, timedelta
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/stats")
def get_stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    total_customers = db.query(Customer).count()
    total_predictions = db.query(Prediction).count()
    high_risk = db.query(Customer).filter(Customer.risk_level == "HIGH").count()

    # Default rate from predictions
    total_pred = db.query(Prediction).count()
    defaults = db.query(Prediction).filter(Prediction.predicted_default == 1).count()
    default_rate = round(defaults / total_pred * 100, 2) if total_pred > 0 else 0

    # Total estimated business loss (FN * 500)
    fn_predictions = db.query(Prediction).filter(Prediction.predicted_default == 0).count()
    actual_rate = 0.22  # ~22% base rate from dataset
    estimated_missed = int(fn_predictions * actual_rate)
    total_loss = estimated_missed * 500

    return {
        "total_customers": total_customers,
        "total_predictions": total_predictions,
        "high_risk_customers": high_risk,
        "default_rate": default_rate,
        "total_estimated_loss": total_loss,
    }


@router.get("/charts")
def get_charts(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Default vs Non-default from predictions
    defaults = db.query(Prediction).filter(Prediction.predicted_default == 1).count()
    non_defaults = db.query(Prediction).filter(Prediction.predicted_default == 0).count()

    # Monthly prediction trend - last 6 months
    monthly = []
    now = datetime.utcnow()
    for i in range(5, -1, -1):
        month_start = (now - timedelta(days=30 * i)).replace(day=1, hour=0, minute=0, second=0)
        month_end = (month_start + timedelta(days=32)).replace(day=1)
        count = db.query(Prediction).filter(
            Prediction.created_at >= month_start,
            Prediction.created_at < month_end
        ).count()
        monthly.append({
            "month": month_start.strftime("%b %Y"),
            "count": count
        })

    return {
        "default_distribution": {
            "labels": ["Default", "Non-Default"],
            "data": [defaults, non_defaults],
        },
        "monthly_trend": monthly,
    }


@router.get("/risk-distribution")
def get_risk_distribution(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    low = db.query(Customer).filter(Customer.risk_level == "LOW").count()
    medium = db.query(Customer).filter(Customer.risk_level == "MEDIUM").count()
    high = db.query(Customer).filter(Customer.risk_level == "HIGH").count()
    unassessed = db.query(Customer).filter(Customer.risk_level == None).count()

    return {
        "labels": ["Low Risk", "Medium Risk", "High Risk", "Unassessed"],
        "data": [low, medium, high, unassessed],
        "colors": ["#22c55e", "#f59e0b", "#ef4444", "#94a3b8"],
    }
