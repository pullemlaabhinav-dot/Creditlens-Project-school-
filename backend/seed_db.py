"""
Seed script for CreditLens:
1. Copies the uploaded dataset CSV to ../dataset/credit_default_dataset.csv (if present).
2. Copies the pre-trained model_package.joblib to ./artifacts/model_package.joblib (if present).
3. Initializes MySQL tables and seeds 25 sample customers + predictions + default cost matrix.

Run from creditlens/backend/:
    python seed_db.py
"""
import os
import shutil
import logging
import pandas as pd
from datetime import datetime, timedelta, timezone

from config import settings
from database import SessionLocal, init_db
from models.customer import Customer
from models.prediction import Prediction, CostMatrix
from ml.model_loader import load_model
from ml.predictor import predict_single

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

UPLOADED_CSV = r"C:\Users\Home/.gemini/antigravity/brain/184576d0-9730-4a5e-a005-33a71f6a0657/.user_uploaded/media_1796014536147_cf80cc35.csv"
TARGET_CSV = os.path.join(os.path.dirname(__file__), "..", "dataset", "credit_default_dataset.csv")


def ensure_dataset():
    os.makedirs(os.path.dirname(TARGET_CSV), exist_ok=True)
    if os.path.exists(TARGET_CSV):
        logger.info(f"Dataset already present at {TARGET_CSV}")
        return TARGET_CSV
    if os.path.exists(UPLOADED_CSV):
        shutil.copy2(UPLOADED_CSV, TARGET_CSV)
        logger.info(f"Copied dataset to {TARGET_CSV}")
        return TARGET_CSV
    logger.warning("Dataset CSV not found. Place credit_default_dataset.csv in creditlens/dataset/.")
    return None


def seed():
    init_db()
    csv_path = ensure_dataset()

    db = SessionLocal()
    try:
        # Ensure default cost matrix exists
        if not db.query(CostMatrix).first():
            db.add(CostMatrix(
                false_positive_cost=100.0,
                false_negative_cost=500.0,
                true_positive_cost=0.0,
                true_negative_cost=0.0,
                threshold=0.21,
            ))
            db.commit()
            logger.info("Seeded default cost matrix.")

        # Seed sample customers if empty
        if db.query(Customer).count() == 0 and csv_path and os.path.exists(csv_path):
            load_model(settings.MODEL_PATH)
            df = pd.read_csv(csv_path).head(25)
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            for idx, row in df.iterrows():
                cust_num = f"CL-{10001 + idx}"
                payload = {
                    "LIMIT_BAL": float(row["LIMIT_BAL"]),
                    "SEX": int(row["SEX"]),
                    "EDUCATION": int(row["EDUCATION"]),
                    "MARRIAGE": int(row["MARRIAGE"]),
                    "AGE": int(row["AGE"]),
                    "AVG_REPAYMENT_STATUS": float(row["AVG_REPAYMENT_STATUS"]),
                    "AVG_PAYMENT_AMOUNT": float(row["AVG_PAYMENT_AMOUNT"]),
                    "AVG_BILL_AMOUNT": float(row["AVG_BILL_AMOUNT"]),
                }
                pred_res = predict_single(payload)
                pred_dt = now - timedelta(days=(25 - idx))

                cust = Customer(
                    customer_number=cust_num,
                    limit_balance=payload["LIMIT_BAL"],
                    sex=payload["SEX"],
                    education=payload["EDUCATION"],
                    marriage=payload["MARRIAGE"],
                    age=payload["AGE"],
                    avg_repayment_status=payload["AVG_REPAYMENT_STATUS"],
                    avg_payment_amount=payload["AVG_PAYMENT_AMOUNT"],
                    avg_bill_amount=payload["AVG_BILL_AMOUNT"],
                    risk_score=pred_res["risk_score"],
                    risk_level=pred_res["risk_level"],
                    predicted_default=pred_res["predicted_default"],
                    last_prediction_date=pred_dt,
                )
                db.add(cust)
                db.flush()

                db.add(Prediction(
                    customer_id=cust.id,
                    model_name=pred_res["model_name"],
                    probability=pred_res["probability"],
                    risk_score=pred_res["risk_score"],
                    risk_level=pred_res["risk_level"],
                    predicted_default=pred_res["predicted_default"],
                    threshold=pred_res["threshold"],
                    created_at=pred_dt,
                ))

            db.commit()
            logger.info("Seeded 25 sample customers and predictions from dataset.")
        else:
            logger.info("Customers already exist or dataset missing — skipping customer seed.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
