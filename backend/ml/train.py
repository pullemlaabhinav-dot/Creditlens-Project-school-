"""
Multi-model training script for CreditLens.
Run: python ml/train.py
"""
import os
import sys
import time
import logging
import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier, HistGradientBoostingClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.metrics import classification_report, roc_auc_score, average_precision_score, confusion_matrix
from ml.preprocess import load_dataset, preprocess, FEATURE_NAMES
from ml.evaluation import threshold_analysis, find_optimal_threshold

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

try:
    from xgboost import XGBClassifier
    HAS_XGBOOST = True
except ImportError:
    HAS_XGBOOST = False
    logger.warning("XGBoost not available, using HistGradientBoosting instead.")

CAT_COLS = ["SEX", "EDUCATION", "MARRIAGE"]
NUM_COLS = [c for c in FEATURE_NAMES if c not in CAT_COLS]

COST_FN = 500  # Missed default
COST_FP = 100  # False alarm
RANDOM_STATE = 42


def build_preprocessor():
    return ColumnTransformer(transformers=[
        ("num", StandardScaler(), NUM_COLS),
        ("cat", "passthrough", CAT_COLS),
    ])


def get_models():
    models = {
        "Logistic Regression": LogisticRegression(max_iter=1000, random_state=RANDOM_STATE, class_weight="balanced"),
        "Decision Tree": DecisionTreeClassifier(max_depth=8, random_state=RANDOM_STATE, class_weight="balanced"),
        "Random Forest": RandomForestClassifier(n_estimators=100, max_depth=8, min_samples_leaf=4, random_state=RANDOM_STATE, class_weight="balanced"),
        "Gradient Boosting": GradientBoostingClassifier(n_estimators=100, max_depth=4, random_state=RANDOM_STATE),
    }
    if HAS_XGBOOST:
        models["XGBoost"] = XGBClassifier(n_estimators=100, max_depth=4, random_state=RANDOM_STATE, eval_metric="logloss", verbosity=0)
    else:
        models["HistGradientBoosting"] = HistGradientBoostingClassifier(max_iter=100, max_depth=4, random_state=RANDOM_STATE)
    return models


def train_all(dataset_path: str, artifacts_dir: str = "artifacts"):
    os.makedirs(artifacts_dir, exist_ok=True)

    logger.info(f"Loading dataset from {dataset_path}")
    df = load_dataset(dataset_path)
    X, y = preprocess(df)

    X_train, X_temp, y_train, y_temp = train_test_split(X, y, test_size=0.3, random_state=RANDOM_STATE, stratify=y)
    X_val, X_test, y_val, y_test = train_test_split(X_temp, y_temp, test_size=0.5, random_state=RANDOM_STATE, stratify=y_temp)

    logger.info(f"Train: {len(X_train)}, Val: {len(X_val)}, Test: {len(X_test)}")

    preprocessor = build_preprocessor()
    models = get_models()
    all_metrics = []
    best_model_name = None
    best_model_cost = float("inf")
    best_pipeline = None
    best_threshold = 0.5

    for name, clf in models.items():
        logger.info(f"Training {name}...")
        pipeline = Pipeline([("preprocessor", preprocessor), ("classifier", clf)])

        t0 = time.time()
        pipeline.fit(X_train, y_train)
        train_time = round(time.time() - t0, 2)

        # Predict on validation set
        y_proba = pipeline.predict_proba(X_val)[:, 1]
        analysis = threshold_analysis(y_val.values, y_proba, COST_FN, COST_FP)
        optimal = find_optimal_threshold(analysis)
        opt_th = optimal["threshold"]

        y_pred = (y_proba >= opt_th).astype(int)
        roc_auc = roc_auc_score(y_val, y_proba)
        pr_auc = average_precision_score(y_val, y_proba)

        metrics = {
            "model_name": name,
            "accuracy": optimal["accuracy"],
            "precision": optimal["precision"],
            "recall": optimal["recall"],
            "f1_score": optimal["f1_score"],
            "roc_auc": round(roc_auc, 4),
            "pr_auc": round(pr_auc, 4),
            "business_cost": optimal["total_cost"],
            "training_time": train_time,
            "optimal_threshold": opt_th,
        }
        all_metrics.append(metrics)
        logger.info(f"  {name}: ROC-AUC={roc_auc:.4f}, Cost={optimal['total_cost']}, Threshold={opt_th}")

        if optimal["total_cost"] < best_model_cost:
            best_model_cost = optimal["total_cost"]
            best_model_name = name
            best_pipeline = pipeline
            best_threshold = opt_th

    logger.info(f"\nBest model: {best_model_name} (cost={best_model_cost})")

    # Save best model
    model_package = {
        "model": best_pipeline,
        "threshold": best_threshold,
        "feature_names": FEATURE_NAMES,
        "model_name": best_model_name,
    }
    model_path = os.path.join(artifacts_dir, "model_package.joblib")
    joblib.dump(model_package, model_path)
    logger.info(f"Best model saved to {model_path}")

    # Save all metrics
    metrics_path = os.path.join(artifacts_dir, "all_metrics.joblib")
    joblib.dump(all_metrics, metrics_path)

    # Also save test probabilities for cost analysis
    y_proba_test = best_pipeline.predict_proba(X_test)[:, 1]
    test_data = {"y_true": y_test.values, "y_proba": y_proba_test}
    joblib.dump(test_data, os.path.join(artifacts_dir, "test_data.joblib"))

    return all_metrics, best_model_name, best_threshold


if __name__ == "__main__":
    dataset_path = sys.argv[1] if len(sys.argv) > 1 else "../dataset/credit_default_dataset.csv"
    artifacts_dir = sys.argv[2] if len(sys.argv) > 2 else "artifacts"
    train_all(dataset_path, artifacts_dir)
