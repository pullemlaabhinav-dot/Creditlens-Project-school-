"""
Data preprocessing pipeline for the credit default dataset.
"""
import pandas as pd
import numpy as np
from typing import Tuple, List


FEATURE_NAMES = [
    "LIMIT_BAL", "SEX", "EDUCATION", "MARRIAGE", "AGE",
    "AVG_REPAYMENT_STATUS", "AVG_PAYMENT_AMOUNT", "AVG_BILL_AMOUNT"
]
TARGET = "default payment next month"


def load_dataset(path: str) -> pd.DataFrame:
    df = pd.read_csv(path)
    return df


def preprocess(df: pd.DataFrame) -> Tuple[pd.DataFrame, pd.Series]:
    """Clean and return X, y."""
    df = df.copy()
    df.drop_duplicates(inplace=True)
    df.dropna(inplace=True)

    # Drop ID column if present
    if "ID" in df.columns:
        df.drop(columns=["ID"], inplace=True)

    # Validate feature columns
    missing = [f for f in FEATURE_NAMES if f not in df.columns]
    if missing:
        raise ValueError(f"Missing features in dataset: {missing}")

    X = df[FEATURE_NAMES]
    y = df[TARGET]
    return X, y
