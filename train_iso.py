import joblib
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.metrics import roc_auc_score

print("Loading features...")
X, y, feature_names = joblib.load('C:/fraud_detect/models/features.pkl')

print("Training Isolation Forest...")
iso_forest = IsolationForest(
    n_estimators=200,
    contamination=0.035,
    random_state=42,
    n_jobs=-1
)
iso_forest.fit(X)

scores = iso_forest.score_samples(X)
# Convert to 0-1 range (more positive = more anomalous)
iso_probs = 1 - (scores - scores.min()) / (scores.max() - scores.min())

auc = roc_auc_score(y, iso_probs)
print(f"Isolation Forest AUC: {auc:.4f}")

joblib.dump(iso_forest, 'C:/fraud_detect/models/isolation_forest.pkl')
print("Saved: isolation_forest.pkl")
print("Training complete!")