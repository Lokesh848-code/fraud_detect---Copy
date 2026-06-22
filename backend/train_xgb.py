from pathlib import Path

import joblib
import numpy as np
import xgboost as xgb
from sklearn.model_selection import train_test_split
from sklearn.metrics import roc_auc_score, classification_report

print("Loading features...")
PROJECT_ROOT = Path(__file__).resolve().parent.parent
X, y, feature_names = joblib.load(PROJECT_ROOT / 'models' / 'features.pkl')

X_train, X_val, y_train, y_val = train_test_split(
    X, y, test_size=0.2, stratify=y, random_state=42)
print(f"Train: {X_train.shape}, Val: {X_val.shape}")
print(f"Fraud in train: {y_train.sum()}, in val: {y_val.sum()}")

model = xgb.XGBClassifier(
    n_estimators=500,
    max_depth=6,
    learning_rate=0.05,
    scale_pos_weight=28,
    eval_metric='auc',
    early_stopping_rounds=30,
    random_state=42,
    n_jobs=-1
)

print("Training XGBoost (this takes 5-10 min)...")
model.fit(
    X_train, y_train,
    eval_set=[(X_val, y_val)],
    verbose=50
)

y_pred = model.predict_proba(X_val)[:, 1]
auc = roc_auc_score(y_val, y_pred)
print(f"\nXGBoost Validation AUC: {auc:.4f}")

y_binary = (y_pred > 0.5).astype(int)
print(classification_report(y_val, y_binary, target_names=['Legit','Fraud']))

model.save_model(PROJECT_ROOT / 'models' / 'xgboost_fraud.json')
print("Saved: xgboost_fraud.json")
