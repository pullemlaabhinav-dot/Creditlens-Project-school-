"""
Prediction routes - single prediction, batch, history.
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from database import get_db
from models.prediction import Prediction
from models.customer import Customer
from schemas.schemas import PredictionInput, PredictionOut
from routes.auth import get_current_user
from models.user import User
from ml.predictor import predict_single
from config import settings
from datetime import datetime
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["predictions"])


@router.post("/predict", status_code=201)
def predict(
    payload: PredictionInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        result = predict_single(payload.model_dump(), threshold=payload.threshold, model_path=settings.MODEL_PATH)
    except FileNotFoundError as e:
        raise HTTPException(status_code=503, detail=f"Model not loaded: {str(e)}. Run training first.")
    except Exception as e:
        logger.error(f"Prediction error: {e}")
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")

    # Save prediction to DB
    pred_record = Prediction(
        customer_id=payload.customer_id,
        user_id=current_user.id,
        model_name=result["model_name"],
        probability=result["probability"],
        risk_score=result["risk_score"],
        risk_level=result["risk_level"],
        predicted_default=result["predicted_default"],
        threshold=result["threshold"],
    )
    db.add(pred_record)

    # Update customer risk info if customer_id provided
    if payload.customer_id:
        c = db.query(Customer).filter(Customer.id == payload.customer_id).first()
        if c:
            c.risk_score = result["risk_score"]
            c.risk_level = result["risk_level"]
            c.predicted_default = result["predicted_default"]
            c.last_prediction_date = datetime.utcnow()

    db.commit()
    db.refresh(pred_record)

    return {
        **result,
        "prediction_id": pred_record.id,
    }


@router.post("/predict/batch", status_code=201)
def predict_batch(
    items: list[PredictionInput],
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    results = []
    for payload in items:
        try:
            result = predict_single(payload.model_dump(), threshold=payload.threshold, model_path=settings.MODEL_PATH)
        except FileNotFoundError as e:
            raise HTTPException(status_code=503, detail=f"Model not loaded: {str(e)}. Run training first.")
        except Exception as e:
            logger.error(f"Batch prediction error: {e}")
            raise HTTPException(status_code=500, detail=f"Batch prediction failed: {str(e)}")

        pred_record = Prediction(
            customer_id=payload.customer_id,
            user_id=current_user.id,
            model_name=result["model_name"],
            probability=result["probability"],
            risk_score=result["risk_score"],
            risk_level=result["risk_level"],
            predicted_default=result["predicted_default"],
            threshold=result["threshold"],
        )
        db.add(pred_record)
        if payload.customer_id:
            c = db.query(Customer).filter(Customer.id == payload.customer_id).first()
            if c:
                c.risk_score = result["risk_score"]
                c.risk_level = result["risk_level"]
                c.predicted_default = result["predicted_default"]
                c.last_prediction_date = datetime.utcnow()
        results.append(result)

    db.commit()
    return {"count": len(results), "predictions": results}


@router.get("/predictions")
def list_predictions(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    risk_level: Optional[str] = None,
    predicted_default: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Prediction)
    if risk_level:
        query = query.filter(Prediction.risk_level == risk_level.upper())
    if predicted_default is not None:
        query = query.filter(Prediction.predicted_default == predicted_default)

    total = query.count()
    predictions = query.order_by(Prediction.created_at.desc()).offset((page - 1) * size).limit(size).all()

    return {
        "total": total,
        "page": page,
        "size": size,
        "pages": (total + size - 1) // size,
        "data": [PredictionOut.model_validate(p) for p in predictions],
    }


@router.get("/predictions/{prediction_id}", response_model=PredictionOut)
def get_prediction(
    prediction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    p = db.query(Prediction).filter(Prediction.id == prediction_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Prediction not found")
    return PredictionOut.model_validate(p)
