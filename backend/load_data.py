import pandas as pd
import numpy as np
import joblib
import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
MODELS_DIR = PROJECT_ROOT / "models"

print("Loading datasets...")
train_txn = pd.read_csv(DATA_DIR / 'train_transaction.csv')
train_id  = pd.read_csv(DATA_DIR / 'train_identity.csv')
df = train_txn.merge(train_id, on='TransactionID', how='left')
print(f"Dataset loaded: {df.shape}")

# Convert to INR
df['TransactionAmt_INR'] = df['TransactionAmt'] * 83.5

# Rolling average (last 7 transactions per card)
df['avg_7d'] = df.groupby('card1')['TransactionAmt_INR'].transform(
    lambda x: x.rolling(7, min_periods=1).mean().shift(1).fillna(x.mean()))
df['spike_ratio'] = (df['TransactionAmt_INR'] / (df['avg_7d'] + 1)).round(3)
df['is_spike']    = (df['spike_ratio'] > 10).astype(int)

# IST time features
df['hour_IST']    = (df['TransactionDT'] // 3600 % 24 + 5) % 24
df['is_odd_hour'] = df['hour_IST'].between(1, 5).astype(int)

# Round number transaction (scam pattern)
df['is_round_num'] = (df['TransactionAmt_INR'] % 1000 == 0).astype(int)

# Micro probe (Rs.1 test)
df['is_micro_probe'] = (df['TransactionAmt_INR'] <= 2).astype(int)

print(f"Total transactions : {len(df)}")
print(f"Fraud cases        : {df['isFraud'].sum()}")
print(f"Fraud rate         : {df['isFraud'].mean()*100:.2f}%")
print(f"New features added : spike_ratio, is_spike, hour_IST, is_odd_hour, is_round_num")

MODELS_DIR.mkdir(exist_ok=True)

# Select only columns needed for the database schema
# Maps IEEE dataset columns to our database schema
db_columns = {
    'card1': 'user_id',
    'TransactionID': 'card_id',
    'TransactionAmt_INR': 'transaction_amt_inr',
    'hour_IST': 'hour_ist',
    'spike_ratio': 'spike_ratio',
    'card4': 'card_type',
    'card6': 'card_category',
    'addr1': 'city',
    'isFraud': 'is_fraud'
}

df_db = df.rename(columns=db_columns)[list(db_columns.values())]

# Fill missing values with defaults
df_db['city'] = df_db['city'].fillna('Unknown')
df_db['card_type'] = df_db['card_type'].fillna('visa')
df_db['card_category'] = df_db['card_category'].fillna('debit')

# Convert card_id to string
df_db['card_id'] = df_db['card_id'].astype(str)
df_db['user_id'] = df_db['user_id'].astype(str)

df_db.to_json(DATA_DIR / 'processed_data.json', orient='records', indent=2)
print(f"Saved: {DATA_DIR / 'processed_data.json'} (database-compatible format)")
print(f"Columns: {list(df_db.columns)}")
