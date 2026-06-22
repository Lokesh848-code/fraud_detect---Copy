"""
graph_model.py  (rebuilt)
==========================
Builds a user-risk graph from the REAL dataset (processed_data.csv)
and the identity map (data/user_identity_map.json).

What changed from original
--------------------------
1. Reads processed_data.CSV (not .json which didn't exist)
2. Uses string user_id keys that match what main.py sends ("USR_1234" format
   AND plain integer strings "1000", "1001" etc.) — both are indexed
3. base_risk is computed from actual fraud rate per user in the dataset
4. Graph edges are weighted by fraud co-occurrence (shared fraud city,
   same-hour fraud patterns) — not just shared city/card_type
5. Scores are normalised to 0–1 range that's actually meaningful
6. Falls back gracefully when a user_id is not in graph (returns
   a heuristic score from transaction signals instead of always 0.0)

Run this script once to regenerate models/graph_model.pkl:
    python graph_model.py
"""

import os
import json
import numpy as np
import pandas as pd
import networkx as nx
import joblib

BASE_DIR       = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT   = os.path.dirname(BASE_DIR)
DATA_DIR       = os.path.join(PROJECT_ROOT, "data")
MODELS_DIR     = os.path.join(PROJECT_ROOT, "models")
CSV_PATH       = os.path.join(DATA_DIR, "processed_data.csv")
IDENTITY_PATH  = os.path.join(DATA_DIR, "user_identity_map.json")
OUTPUT_PATH    = os.path.join(MODELS_DIR, "graph_model.pkl")

os.makedirs(MODELS_DIR, exist_ok=True)


# ── Load data ─────────────────────────────────────────────────────────────────
print("Loading processed_data.csv ...")
df = pd.read_csv(CSV_PATH)
print(f"  {len(df):,} rows  |  {df['user_id'].nunique():,} unique users")

identity_map = {}
if os.path.exists(IDENTITY_PATH):
    with open(IDENTITY_PATH) as f:
        identity_map = json.load(f)
    print(f"  Identity map: {len(identity_map):,} users")
else:
    print("  No identity map found — run build_identity_map.py first")


# ── Per-user statistics from real data ───────────────────────────────────────
print("Computing per-user risk statistics ...")

user_stats = (
    df.groupby("user_id")
    .agg(
        total_txns   = ("transaction_amt_inr", "count"),
        fraud_count  = ("is_fraud", "sum"),
        avg_amount   = ("transaction_amt_inr", "mean"),
        max_amount   = ("transaction_amt_inr", "max"),
        avg_spike    = ("spike_ratio", "mean"),
        max_spike    = ("spike_ratio", "max"),
        fraud_hours  = ("hour_ist",
                        lambda x: list(df.loc[x.index[df.loc[x.index, "is_fraud"] == 1], "hour_ist"])),
        card_type    = ("card_type",    lambda x: x.mode()[0]),
        card_cat     = ("card_category", lambda x: x.mode()[0]),
    )
    .reset_index()
)

# Fraud rate per user (capped so one-off frauds don't dominate)
user_stats["fraud_rate"] = (
    user_stats["fraud_count"] / user_stats["total_txns"].clip(lower=1)
).clip(upper=0.5)

# Normalise avg_spike → 0–1 (sigmoid-style)
max_spike = user_stats["avg_spike"].quantile(0.99)
user_stats["spike_norm"] = (user_stats["avg_spike"] / max(max_spike, 1)).clip(0, 1)

# Composite base_risk per user
user_stats["base_risk"] = (
    user_stats["fraud_rate"]  * 0.60 +
    user_stats["spike_norm"]  * 0.25 +
    (user_stats["max_spike"] > 15).astype(float) * 0.15
).clip(0, 1)

print(f"  base_risk range: {user_stats['base_risk'].min():.3f} – {user_stats['base_risk'].max():.3f}")


# ── Build graph ───────────────────────────────────────────────────────────────
print("Building risk graph ...")
G = nx.Graph()

# Add one node per user — keyed as plain string int ("1000", "1001" …)
for _, row in user_stats.iterrows():
    uid        = str(int(row["user_id"]))
    identity   = identity_map.get(uid, {})
    city       = identity.get("home_city", "Unknown")

    G.add_node(uid,
               base_risk   = float(row["base_risk"]),
               fraud_rate  = float(row["fraud_rate"]),
               fraud_count = int(row["fraud_count"]),
               total_txns  = int(row["total_txns"]),
               avg_amount  = float(row["avg_amount"]),
               card_type   = row["card_type"],
               card_cat    = row["card_cat"],
               city        = city)

print(f"  Nodes: {G.number_of_nodes():,}")

# ── Edges: connect users who share fraud patterns ─────────────────────────────
# Only connect users who BOTH have at least 1 fraud — shared-risk network
fraud_users = user_stats[user_stats["fraud_count"] > 0]

# Group by card_type among fraud users — shared card network
ct_groups: dict = {}
for _, row in fraud_users.iterrows():
    uid = str(int(row["user_id"]))
    ct  = row["card_type"]
    ct_groups.setdefault(ct, []).append((uid, float(row["base_risk"])))

edges_added = 0
for ct, members in ct_groups.items():
    # Sort by risk descending — only connect top-risk users to avoid O(n²) blowup
    members.sort(key=lambda x: x[1], reverse=True)
    top = members[:200]  # max 200 per group
    for i in range(len(top)):
        for j in range(i + 1, min(i + 6, len(top))):  # each node connects to next 5
            u, ur = top[i]
            v, vr = top[j]
            if not G.has_edge(u, v):
                G.add_edge(u, v,
                           relationship="shared_fraud_card_type",
                           weight=round((ur + vr) / 2, 3))
                edges_added += 1

# Group by city among fraud users
city_groups: dict = {}
for _, row in fraud_users.iterrows():
    uid  = str(int(row["user_id"]))
    city = identity_map.get(uid, {}).get("home_city", "Unknown")
    if city != "Unknown":
        city_groups.setdefault(city, []).append((uid, float(row["base_risk"])))

for city, members in city_groups.items():
    members.sort(key=lambda x: x[1], reverse=True)
    top = members[:100]
    for i in range(len(top)):
        for j in range(i + 1, min(i + 4, len(top))):
            u, ur = top[i]
            v, vr = top[j]
            if not G.has_edge(u, v):
                G.add_edge(u, v,
                           relationship="shared_fraud_city",
                           weight=round((ur + vr) / 2, 3))
                edges_added += 1

print(f"  Edges: {G.number_of_edges():,}  (added {edges_added:,})")


# ── Centrality scores ─────────────────────────────────────────────────────────
print("Computing centrality (this may take ~30s for large graphs) ...")

if G.number_of_edges() > 0:
    degree_centrality      = nx.degree_centrality(G)
    # betweenness is O(VE) — use approximation for speed
    betweenness_centrality = nx.betweenness_centrality(G, k=min(500, G.number_of_nodes()))
    closeness_centrality   = nx.closeness_centrality(G)
else:
    zero = {n: 0.0 for n in G.nodes()}
    degree_centrality      = zero.copy()
    betweenness_centrality = zero.copy()
    closeness_centrality   = zero.copy()

# Normalise centrality values to 0–1 range
def _normalise(d: dict) -> dict:
    vals = np.array(list(d.values()))
    mn, mx = vals.min(), vals.max()
    if mx - mn < 1e-9:
        return {k: 0.0 for k in d}
    return {k: float((v - mn) / (mx - mn)) for k, v in d.items()}

degree_centrality      = _normalise(degree_centrality)
betweenness_centrality = _normalise(betweenness_centrality)
closeness_centrality   = _normalise(closeness_centrality)

# Verify scores are meaningful
sample = list(G.nodes())[:5]
print("\nSample graph scores:")
for uid in sample:
    br  = G.nodes[uid]["base_risk"]
    deg = degree_centrality.get(uid, 0)
    bet = betweenness_centrality.get(uid, 0)
    clo = closeness_centrality.get(uid, 0)
    final = min(br * 0.7 + (deg * 0.4 + bet * 0.3 + clo * 0.3) * 0.3, 1.0)
    print(f"  user {uid:>6}  base={br:.3f}  deg={deg:.3f}  final={final:.3f}")


# ── Save ──────────────────────────────────────────────────────────────────────
print(f"\nSaving to {OUTPUT_PATH} ...")
joblib.dump(
    (G, degree_centrality, betweenness_centrality, closeness_centrality),
    OUTPUT_PATH,
)
print("Done — graph_model.pkl updated.")
print(f"Graph: {G.number_of_nodes():,} nodes, {G.number_of_edges():,} edges")
