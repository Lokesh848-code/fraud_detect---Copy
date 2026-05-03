class IndiaFraudRuleEngine:
    RULES = [
        ("spike_over_10x",
         lambda t, h: t.get('TransactionAmt_INR', 0) > h.get('avg_30d', 0) * 10
                      and h.get('avg_30d', 0) > 0),

        ("odd_hour_IST",
         lambda t, h: 1 <= t.get('hour_IST', 12) <= 5),

        ("round_large_amount",
         lambda t, h: t.get('TransactionAmt_INR', 0) >= 50000
                      and t.get('TransactionAmt_INR', 0) % 1000 == 0),

        ("rapid_transactions",
         lambda t, h: h.get('txn_last_1hr', 0) >= 5),

        ("micro_probe",
         lambda t, h: t.get('TransactionAmt_INR', 0) <= 2),

        ("new_location",
         lambda t, h: t.get('city', '') != h.get('usual_city', '')
                      and h.get('usual_city', '') != ''),

        ("high_spike_ratio",
         lambda t, h: t.get('spike_ratio', 1) > 15),

        # ── NEW RBI RULES ──────────────────────────────

        ("upi_limit_breach",
         lambda t, h: t.get("txn_type", "").upper() == "UPI"
                      and t.get("TransactionAmt_INR", 0) > 100000),

        ("rtgs_below_minimum",
         lambda t, h: t.get("txn_type", "").upper() == "RTGS"
              and 0 < t.get("TransactionAmt_INR", 0) < 200000
              and t.get("TransactionAmt_INR", 0) > 50000),

        ("imps_night_large",
         lambda t, h: t.get("txn_type", "").upper() == "IMPS"
                      and t.get("TransactionAmt_INR", 0) > 50000
                      and (t.get("hour_IST", -1) >= 23 or t.get("hour_IST", -1) <= 5)),

        ("suspicious_round_crore",
         lambda t, h: t.get("TransactionAmt_INR", 0) in
                      [10000000, 5000000, 2500000, 1000000]),
    ]

    def evaluate(self, txn: dict, user_history: dict) -> dict:
        fired = [name for name, fn in self.RULES
                 if fn(txn, user_history)]
        score = round(len(fired) / len(self.RULES), 3)
        return {
            "rules_fired": fired,
            "rule_score": score,
            "rule_count": len(fired)
        }
        
if __name__ == "__main__":
    engine = IndiaFraudRuleEngine()

    # Test 1: OTP scam pattern
    txn1 = {'TransactionAmt_INR': 200000, 'hour_IST': 14,
             'spike_ratio': 50, 'city': 'Mumbai', 'txn_type': 'UPI'}
    hist1 = {'avg_30d': 4000, 'txn_last_1hr': 1, 'usual_city': 'Chennai'}
    r1 = engine.evaluate(txn1, hist1)
    print(f"Test 1 (OTP scam)   : {r1}")

    # Test 2: Micro probe
    txn2 = {'TransactionAmt_INR': 1, 'hour_IST': 11,
             'spike_ratio': 0, 'city': 'Chennai', 'txn_type': 'UPI'}
    hist2 = {'avg_30d': 5000, 'txn_last_1hr': 0, 'usual_city': 'Chennai'}
    r2 = engine.evaluate(txn2, hist2)
    print(f"Test 2 (Micro probe): {r2}")

    # Test 3: Normal transaction
    txn3 = {'TransactionAmt_INR': 300000, 'hour_IST': 10,
             'spike_ratio': 1.1, 'city': 'Chennai', 'txn_type': 'RTGS'}
    hist3 = {'avg_30d': 3800, 'txn_last_1hr': 0, 'usual_city': 'Chennai'}
    r3 = engine.evaluate(txn3, hist3)
    print(f"Test 3 (Normal)     : {r3}")     
    
    # Test 4: IMPS night fraud
    txn4 = {
    'TransactionAmt_INR': 60000,
    'hour_IST': 2,
    'spike_ratio': 5,
    'city': 'Chennai',
    'txn_type': 'IMPS'}
    hist4 = {'avg_30d': 10000, 'txn_last_1hr': 1, 'usual_city': 'Chennai'}  
    r4 = engine.evaluate(txn4, hist4)
    print(f"Test 4 (IMPS night) : {r4}")
    
    # Test 5: Suspicious crore amount
    txn5 = {
    'TransactionAmt_INR': 1000000,
    'hour_IST': 15,
    'spike_ratio': 3,
    'city': 'Delhi',
    'txn_type': 'RTGS'}
    hist5 = {'avg_30d': 200000, 'txn_last_1hr': 0, 'usual_city': 'Delhi'}
    r5 = engine.evaluate(txn5, hist5)
    print(f"Test 5 (Round crore): {r5}")