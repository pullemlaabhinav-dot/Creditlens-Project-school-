# CreditLens — Intelligent Credit Risk Analytics

CreditLens is a full-stack web application for **Credit Default Risk Prediction with Cost-Sensitive Decisions**. It combines machine learning classification models with configurable business cost matrices to identify optimal decision thresholds that minimize total expected financial loss.

## Tech Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript, Fetch API, Chart.js (no React/Angular/Vue)
- **Backend**: Python, FastAPI, Uvicorn, Pydantic, SQLAlchemy ORM, PyMySQL, JWT (`python-jose`), `bcrypt` (`passlib`)
- **Machine Learning**: pandas, numpy, scikit-learn, joblib, xgboost (fallback `HistGradientBoostingClassifier`)
- **Database**: MySQL 8+

## Project Structure

```text
creditlens/
├── .env.example
├── .gitignore
├── README.md
├── START_HERE.txt
├── database/
│   └── schema.sql
├── dataset/
│   └── credit_default_dataset.csv   (copied by seed_db.py)
├── backend/
│   ├── main.py
│   ├── config.py
│   ├── database.py
│   ├── copy_model.py
│   ├── seed_db.py
│   ├── requirements.txt
│   ├── artifacts/
│   │   └── model_package.joblib     (copied or trained)
│   ├── ml/
│   │   ├── model_loader.py
│   │   ├── predictor.py
│   │   ├── evaluation.py
│   │   ├── preprocess.py
│   │   └── train.py
│   ├── models/
│   ├── routes/
│   └── schemas/
└── frontend/
    ├── index.html
    ├── login.html
    ├── register.html
    ├── dashboard.html
    ├── customers.html
    ├── prediction.html
    ├── cost-analysis.html
    ├── models.html
    ├── history.html
    ├── css/
    └── js/
```

## Features

1. **Landing Page & JWT Authentication** (`index.html`, `login.html`, `register.html`)
2. **Real-Time Analytics Dashboard** (`dashboard.html`): KPIs + 5 dynamic Chart.js charts (Default vs Non-Default, Risk Distribution, Monthly Trend, Model Comparison, Cost Across Thresholds).
3. **Customer Management** (`customers.html`): Full CRUD, view details modal, search, risk filter, sorting, pagination, CSV export, and one-click risk prediction.
4. **Individual Credit Risk Prediction** (`prediction.html`): 8 UCI-derived credit features, probability breakdown, risk gauge (0–100), recommended action, and feature-importance risk factors.
5. **Cost-Sensitive Decision Analysis** (`cost-analysis.html`): Configurable FN/FP/TP/TN cost matrix, threshold sweep (0.10–0.90), optimal threshold discovery, confusion matrix heatmap, and Cost/Recall/Precision charts.
6. **Model Comparison & Retraining** (`models.html`): Compares Logistic Regression, Random Forest, Decision Tree, Gradient Boosting, and XGBoost/HistGradientBoosting by ROC-AUC, PR-AUC, F1, and Business Cost.
7. **Prediction History** (`history.html`): Search, filter by risk/outcome, inspect prediction details, and export CSV.

## Quick Setup

See [START_HERE.txt](START_HERE.txt) for step-by-step Windows PowerShell instructions.
