"""
Predictor - handles single and batch predictions from the loaded model.
"""
import numpy as np
import pandas as pd
import logging
from typing import Optional, Dict, Any, List
from ml.model_loader import get_model

logger = logging.getLogger(__name__)

FEATURE_NAMES = [
    "LIMIT_BAL", "SEX", "EDUCATION", "MARRIAGE", "AGE",
    "AVG_REPAYMENT_STATUS", "AVG_PAYMENT_AMOUNT", "AVG_BILL_AMOUNT"
]


def _get_risk_level(score: float) -> str:
    if score < 35:
        return "LOW"
    elif score < 65:
        return "MEDIUM"
    else:
        return "HIGH"


def _get_recommended_action(risk_level: str, prob: float) -> str:
    if risk_level == "LOW":
        return "Approve credit application. Customer shows low default risk."
    elif risk_level == "MEDIUM":
        return "Review manually. Consider reduced credit limit or additional verification."
    else:
        return "Decline or flag for senior review. High probability of default."


def _get_top_risk_factors(input_data: Dict, feature_importances: Dict) -> List[Dict]:
    """Return top 3 risk factors with explanations."""
    explanations = {
        "AVG_REPAYMENT_STATUS": {
            "label": "Repayment Status",
            "high_risk": "Recent payment delays detected",
            "low_risk": "Payments on time"
        },
        "AVG_BILL_AMOUNT": {
            "label": "Average Bill Amount",
            "high_risk": "High outstanding balance",
            "low_risk": "Manageable bill amounts"
        },
        "AVG_PAYMENT_AMOUNT": {
            "label": "Average Payment Amount",
            "high_risk": "Low payment amounts relative to bills",
            "low_risk": "Regular and adequate payments"
        },
        "LIMIT_BAL": {
            "label": "Credit Limit",
            "high_risk": "Low credit limit may indicate risk history",
            "low_risk": "High credit limit suggests creditworthiness"
        },
        "AGE": {
            "label": "Age",
            "high_risk": "Age group associated with higher default",
            "low_risk": "Age group associated with lower default"
        },
        "EDUCATION": {
            "label": "Education Level",
            "high_risk": "Education level may affect repayment capacity",
            "low_risk": "Higher education correlated with better repayment"
        },
        "SEX": {
            "label": "Gender",
            "high_risk": "Statistical pattern for this demographic",
            "low_risk": "Statistical pattern for this demographic"
        },
        "MARRIAGE": {
            "label": "Marital Status",
            "high_risk": "Marital status associated with financial risk",
            "low_risk": "Marital status associated with financial stability"
        },
    }

    # Sort features by importance
    sorted_features = sorted(feature_importances.items(), key=lambda x: x[1], reverse=True)
    factors = []
    for feat_name, importance in sorted_features[:5]:
        if feat_name in explanations:
            val = input_data.get(feat_name.lower(), input_data.get(feat_name, 0))
            # Determine if this is a high or low risk signal
            is_high_risk = _is_high_risk_signal(feat_name, val)
            info = explanations[feat_name]
            factors.append({
                "feature": info["label"],
                "importance": round(importance * 100, 1),
                "direction": "risk" if is_high_risk else "safe",
                "explanation": info["high_risk"] if is_high_risk else info["low_risk"],
            })
    return factors[:4]


def _is_high_risk_signal(feature: str, value: float) -> bool:
    """Simple heuristic to determine if a feature value indicates higher risk."""
    if feature == "AVG_REPAYMENT_STATUS":
        return value > 0  # Positive = delayed payment
    elif feature == "LIMIT_BAL":
        return value < 50000
    elif feature == "AVG_PAYMENT_AMOUNT":
        return value < 1000
    elif feature == "AGE":
        return value < 25 or value > 70
    elif feature == "EDUCATION":
        return value >= 3
    return False


def predict_single(input_data: Dict[str, Any], threshold: Optional[float] = None, model_path: str = None) -> Dict:
    """Run a single prediction."""
    pkg = get_model(model_path)
    model = pkg["model"]
    model_threshold = pkg.get("threshold", 0.21)
    feature_names = pkg.get("feature_names", FEATURE_NAMES)

    if threshold is None:
        threshold = model_threshold

    # Build input DataFrame matching training features
    row = {
        "LIMIT_BAL": input_data.get("limit_balance", input_data.get("LIMIT_BAL", 0)),
        "SEX": input_data.get("sex", input_data.get("SEX", 1)),
        "EDUCATION": input_data.get("education", input_data.get("EDUCATION", 2)),
        "MARRIAGE": input_data.get("marriage", input_data.get("MARRIAGE", 2)),
        "AGE": input_data.get("age", input_data.get("AGE", 30)),
        "AVG_REPAYMENT_STATUS": input_data.get("avg_repayment_status", input_data.get("AVG_REPAYMENT_STATUS", 0.0)),
        "AVG_PAYMENT_AMOUNT": input_data.get("avg_payment_amount", input_data.get("AVG_PAYMENT_AMOUNT", 1000.0)),
        "AVG_BILL_AMOUNT": input_data.get("avg_bill_amount", input_data.get("AVG_BILL_AMOUNT", 5000.0)),
    }

    df_input = pd.DataFrame([row])[feature_names]
    prob = float(model.predict_proba(df_input)[0, 1])
    predicted = int(prob >= threshold)
    risk_score = round(prob * 100, 1)
    risk_level = _get_risk_level(risk_score)

    # Get feature importances from the model's classifier
    try:
        classifier = model.named_steps.get("classifier", None)
        if hasattr(classifier, "feature_importances_"):
            importances = classifier.feature_importances_
        elif hasattr(classifier, "coef_"):
            importances = abs(classifier.coef_[0])
        else:
            importances = [1.0 / len(feature_names)] * len(feature_names)
        fi_dict = dict(zip(feature_names, importances))
    except Exception:
        fi_dict = {f: 1.0 / len(feature_names) for f in feature_names}

    factors = _get_top_risk_factors(row, fi_dict)

    return {
        "probability": round(prob, 4),
        "probability_no_default": round(1 - prob, 4),
        "predicted_default": predicted,
        "risk_score": risk_score,
        "risk_level": risk_level,
        "threshold": threshold,
        "recommended_action": _get_recommended_action(risk_level, prob),
        "risk_factors": factors,
        "model_name": "Random Forest",
    }


def get_feature_importances(model_path: str = None) -> List[Dict]:
    """Return feature importances from the model."""
    pkg = get_model(model_path)
    model = pkg["model"]
    feature_names = pkg.get("feature_names", FEATURE_NAMES)

    try:
        classifier = model.named_steps.get("classifier", None)
        if hasattr(classifier, "feature_importances_"):
            importances = classifier.feature_importances_
        elif hasattr(classifier, "coef_"):
            importances = abs(classifier.coef_[0])
        else:
            return []
        result = []
        for name, imp in sorted(zip(feature_names, importances), key=lambda x: x[1], reverse=True):
            result.append({"feature": name, "importance": round(float(imp), 4)})
        return result
    except Exception as e:
        logger.error(f"Error getting feature importances: {e}")
        return []
