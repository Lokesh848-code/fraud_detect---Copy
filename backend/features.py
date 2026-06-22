import pandas as pd
import numpy as np
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, OrdinalEncoder
from sklearn.impute import SimpleImputer
from sklearn.compose import ColumnTransformer
import joblib
import os

print("Loading processed data...")
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)
df = pd.read_json(os.path.join(PROJECT_ROOT, "data", "processed_data.json"))

NUM_FEATURES = ['transaction_amt_inr', 'spike_ratio', 'hour_ist']
CAT_FEATURES = ['card_type', 'card_category']
BIN_FEATURES = ['is_spike', 'is_odd_hour', 'is_round_num', 'is_micro_probe']
ALL_FEATURES = NUM_FEATURES + CAT_FEATURES + BIN_FEATURES
LABEL_COLUMN = 'is_fraud'

df['is_spike'] = (df['spike_ratio'] > 2.0).astype(int)
df['is_odd_hour'] = df['hour_ist'].between(1, 5).astype(int)
df['is_round_num'] = (df['transaction_amt_inr'] % 1000 == 0).astype(int)
df['is_micro_probe'] = (df['transaction_amt_inr'] <= 2).astype(int)

preprocessor = ColumnTransformer([
    ('num', Pipeline([
        ('imp', SimpleImputer(strategy='median')),
        ('sc',  StandardScaler())
    ]), NUM_FEATURES),
    ('cat', Pipeline([
        ('imp', SimpleImputer(strategy='constant', fill_value='unknown')),
        ('enc', OrdinalEncoder(handle_unknown='use_encoded_value', unknown_value=-1))
    ]), CAT_FEATURES),
    ('bin', 'passthrough', BIN_FEATURES)
])

X = df[ALL_FEATURES]
y = df[LABEL_COLUMN].values

print("Fitting preprocessor...")
X_transformed = preprocessor.fit_transform(X)
print(f"Feature matrix shape: {X_transformed.shape}")

models_dir = os.path.join(PROJECT_ROOT, "models")
os.makedirs(models_dir, exist_ok=True)
joblib.dump(preprocessor, os.path.join(models_dir, "preprocessor.pkl"))
joblib.dump((X_transformed, y, ALL_FEATURES), os.path.join(models_dir, "features.pkl"))
print("Saved: preprocessor.pkl and features.pkl")
