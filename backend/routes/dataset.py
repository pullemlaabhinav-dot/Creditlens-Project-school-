"""
Dataset routes - upload, stats, retrain.
"""
import os
import shutil
import logging
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from database import get_db
from routes.auth import get_current_user
from models.user import User
from models.metrics import ModelMetrics
from config import settings

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/dataset", tags=["dataset"])

DATASET_DIR = "../dataset"
os.makedirs(DATASET_DIR, exist_ok=True)


@router.get("/stats")
def dataset_stats(current_user: User = Depends(get_current_user)):
    dataset_path = settings.DATASET_PATH
    if not os.path.exists(dataset_path):
        return {"loaded": False, "message": "Dataset not found"}
    try:
        import pandas as pd
        df = pd.read_csv(dataset_path)
        default_col = "default payment next month"
        default_rate = round(df[default_col].mean() * 100, 2) if default_col in df.columns else None
        return {
            "loaded": True,
            "rows": len(df),
            "columns": len(df.columns),
            "feature_names": df.columns.tolist(),
            "default_rate": default_rate,
            "path": dataset_path,
        }
    except Exception as e:
        return {"loaded": False, "error": str(e)}


@router.post("/upload")
async def upload_dataset(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are accepted")
    dest = os.path.join(DATASET_DIR, "credit_default_dataset.csv")
    with open(dest, "wb") as f:
        shutil.copyfileobj(file.file, f)
    return {"message": "Dataset uploaded successfully", "path": dest}


@router.post("/train")
def train_models(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    def _train():
        try:
            from ml.train import train_all
            artifacts_dir = os.path.dirname(settings.MODEL_PATH)
            all_metrics, best_name, best_threshold = train_all(settings.DATASET_PATH, artifacts_dir)

            # Store metrics in DB
            for m in all_metrics:
                existing = db.query(ModelMetrics).filter(ModelMetrics.model_name == m["model_name"]).first()
                if existing:
                    for k, v in m.items():
                        if hasattr(existing, k):
                            setattr(existing, k, v)
                else:
                    metric_record = ModelMetrics(
                        model_name=m["model_name"],
                        accuracy=m["accuracy"],
                        precision=m["precision"],
                        recall=m["recall"],
                        f1_score=m["f1_score"],
                        roc_auc=m["roc_auc"],
                        pr_auc=m["pr_auc"],
                        business_cost=m["business_cost"],
                        training_time=m["training_time"],
                    )
                    db.add(metric_record)
            db.commit()
            logger.info("Training complete, metrics saved.")
        except Exception as e:
            logger.error(f"Training failed: {e}")

    background_tasks.add_task(_train)
    return {"message": "Training started in background. This may take a few minutes."}
