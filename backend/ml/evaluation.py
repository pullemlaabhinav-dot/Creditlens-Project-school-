"""
Model evaluation utilities - confusion matrix, metrics, threshold analysis.
"""
import numpy as np
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    roc_auc_score, average_precision_score, confusion_matrix
)
from typing import List, Dict, Any


def compute_metrics_at_threshold(y_true: np.ndarray, y_proba: np.ndarray, threshold: float) -> Dict:
    y_pred = (y_proba >= threshold).astype(int)
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    tn, fp, fn, tp = cm.ravel()

    acc = accuracy_score(y_true, y_pred)
    prec = precision_score(y_true, y_pred, zero_division=0)
    rec = recall_score(y_true, y_pred, zero_division=0)
    f1 = f1_score(y_true, y_pred, zero_division=0)
    spec = tn / (tn + fp) if (tn + fp) > 0 else 0
    fpr = fp / (fp + tn) if (fp + tn) > 0 else 0
    fnr = fn / (fn + tp) if (fn + tp) > 0 else 0

    return {
        "threshold": round(threshold, 2),
        "accuracy": round(acc, 4),
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1_score": round(f1, 4),
        "specificity": round(spec, 4),
        "false_positive_rate": round(fpr, 4),
        "false_negative_rate": round(fnr, 4),
        "tp": int(tp), "fp": int(fp), "fn": int(fn), "tn": int(tn),
    }


def compute_business_cost(tn: int, fp: int, fn: int, tp: int,
                           cost_fp: float, cost_fn: float,
                           cost_tp: float = 0, cost_tn: float = 0) -> Dict:
    total = fn * cost_fn + fp * cost_fp + tp * cost_tp + tn * cost_tn
    n = tn + fp + fn + tp
    avg = total / n if n > 0 else 0
    return {"total_cost": round(total, 2), "avg_cost": round(avg, 4)}


def threshold_analysis(
    y_true: np.ndarray,
    y_proba: np.ndarray,
    cost_fn: float = 500,
    cost_fp: float = 100,
    cost_tp: float = 0,
    cost_tn: float = 0,
    thresholds: List[float] = None
) -> List[Dict]:
    if thresholds is None:
        thresholds = np.round(np.arange(0.10, 0.91, 0.05), 2).tolist()

    results = []
    for th in thresholds:
        m = compute_metrics_at_threshold(y_true, y_proba, th)
        cost = compute_business_cost(
            m["tn"], m["fp"], m["fn"], m["tp"],
            cost_fp, cost_fn, cost_tp, cost_tn
        )
        m["total_cost"] = cost["total_cost"]
        m["avg_cost"] = cost["avg_cost"]
        results.append(m)
    return results


def find_optimal_threshold(analysis_results: List[Dict]) -> Dict:
    best = min(analysis_results, key=lambda x: x["total_cost"])
    return best


def compute_roc_pr_auc(y_true: np.ndarray, y_proba: np.ndarray) -> Dict:
    roc_auc = roc_auc_score(y_true, y_proba)
    pr_auc = average_precision_score(y_true, y_proba)
    return {"roc_auc": round(roc_auc, 4), "pr_auc": round(pr_auc, 4)}
