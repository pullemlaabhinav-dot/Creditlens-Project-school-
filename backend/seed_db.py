"""
Seed script for CreditLens:
1. Copies the uploaded dataset CSV to ../dataset/credit_default_dataset.csv (if present).
2. Copies the pre-trained model_package.joblib to ./artifacts/model_package.joblib (if present).
3. Initializes MySQL tables and seeds 25 sample customers + predictions + default cost matrix.

Run from creditlens/backend/:
    python seed_db.py
"""
import os
import sys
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


def seed(reset: bool = False):
    init_db()
    csv_path = ensure_dataset()

    db = SessionLocal()
    try:
        if reset:
            db.query(Prediction).delete()
            db.query(Customer).delete()
            db.commit()
            logger.info("Wiped existing customers and predictions.")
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

        # Seed sample customers if empty:
        # Target distribution (185 customers):
        #   LOW (105): 90 non-default (prob < 0.21) + 15 default (0.21 <= prob < 0.35)
        #   MEDIUM (45): 15 non-default (0.35 <= prob < 0.50, threshold 0.50) + 30 default (threshold 0.21)
        #   HIGH (35): 35 default (prob >= 0.65)
        if db.query(Customer).count() == 0 and csv_path and os.path.exists(csv_path):
            pkg = load_model(settings.MODEL_PATH)
            model = pkg["model"]
            feature_names = pkg.get("feature_names", [
                "LIMIT_BAL", "SEX", "EDUCATION", "MARRIAGE", "AGE",
                "AVG_REPAYMENT_STATUS", "AVG_PAYMENT_AMOUNT", "AVG_BILL_AMOUNT"
            ])
            df = pd.read_csv(csv_path)
            probs = model.predict_proba(df[feature_names])[:, 1]

            low_nd, low_d, med_nd, med_d, high_d = [], [], [], [], []

            for idx, prob in enumerate(probs):
                row = df.iloc[idx]
                if prob < 0.21 and len(low_nd) < 90:
                    low_nd.append((row, 0.21))
                elif 0.21 <= prob < 0.35 and len(low_d) < 15:
                    low_d.append((row, 0.21))
                elif 0.35 <= prob < 0.50 and len(med_nd) < 15:
                    med_nd.append((row, 0.50))
                elif 0.35 <= prob < 0.65 and len(med_d) < 30:
                    med_d.append((row, 0.21))
                elif prob >= 0.65 and len(high_d) < 35:
                    high_d.append((row, 0.21))

                if (
                    len(low_nd) == 90 and len(low_d) == 15
                    and len(med_nd) == 15 and len(med_d) == 30 and len(high_d) == 35
                ):
                    break

            selected_rows = low_nd + low_d + med_nd + med_d + high_d
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            total_sel = len(selected_rows)

            for idx, (row, th) in enumerate(selected_rows):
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
                pred_res = predict_single(payload, threshold=th)
                cust_num = f"CL-{10001 + idx}"
                pred_dt = now - timedelta(days=idx % 150)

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
            logger.info(
                f"Seeded {total_sel} customers "
                f"(LOW={len(low_nd)+len(low_d)}, MEDIUM={len(med_nd)+len(med_d)}, HIGH={len(high_d)})."
            )
        else:
            logger.info("Customers already exist or dataset missing — skipping customer seed.")
    finally:
        db.close()


if __name__ == "__main__":
    seed(reset="--reset" in sys.argv)
