import pandas as pd
import numpy as np
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, OrdinalEncoder
from sklearn.impute import SimpleImputer
from sklearn.compose import ColumnTransformer
import joblib

print("Loading processed data...")
df = pd.read_json('C:/fraud_detect/data/processed_data.json')

NUM_FEATURES = ['TransactionAmt_INR', 'spike_ratio', 'hour_IST']
CAT_FEATURES = ['card4', 'card6', 'P_emaildomain', 'ProductCD']
BIN_FEATURES = ['is_spike', 'is_odd_hour', 'is_round_num', 'is_micro_probe']
ALL_FEATURES = NUM_FEATURES + CAT_FEATURES + BIN_FEATURES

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
y = df['isFraud'].values

print("Fitting preprocessor...")
X_transformed = preprocessor.fit_transform(X)
print(f"Feature matrix shape: {X_transformed.shape}")

joblib.dump(preprocessor, 'C:/fraud_detect/models/preprocessor.pkl')
joblib.dump((X_transformed, y, ALL_FEATURES), 'C:/fraud_detect/models/features.pkl')
print("Saved: preprocessor.pkl and features.pkl")