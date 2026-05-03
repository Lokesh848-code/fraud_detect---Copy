class FraudDecisionEngine:
    WEIGHTS = {
        "rule_score" : 0.35,
        "ml_score"   : 0.45,
        "graph_score": 0.20
    }
    THRESHOLDS = {
        "block": 0.75,
        "hold" : 0.45
    }
    def decide(self, rule_out: dict, ml_score: float,
               graph_score: float, explanation: str = "") -> dict:
        combined = (
            self.WEIGHTS["rule_score"]  * rule_out["rule_score"] +
            self.WEIGHTS["ml_score"]    * ml_score +
            self.WEIGHTS["graph_score"] * graph_score
        )
        combined = round(combined, 3)

        if combined >= self.THRESHOLDS["block"]:
            action = "BLOCK"
        elif combined >= self.THRESHOLDS["hold"]:
            action = "HOLD_FOR_CONFIRMATION"
        else:
            action = "ALLOW"

        return {
            "risk_score"  : combined,
            "action"      : action,
            "rules_fired" : rule_out["rules_fired"],
            "ml_score"    : round(ml_score, 3),
            "graph_score" : round(graph_score, 3),
            "explanation" : explanation
        }
        
if __name__ == "__main__":
    engine = FraudDecisionEngine()

    # Test 1: Should BLOCK
    r1 = engine.decide(
        rule_out={"rule_score": 0.8, "rules_fired": ["spike_over_10x","odd_hour_IST"]},
        ml_score=0.92, graph_score=0.6,
        explanation="This transaction is 50x above the user's normal amount at 3AM."
    )
    print(f"Test 1: {r1['action']} (score={r1['risk_score']})")

    # Test 2: Should HOLD
    r2 = engine.decide(
        rule_out={"rule_score": 0.3, "rules_fired": ["round_large_amount"]},
        ml_score=0.55, graph_score=0.2,
        explanation="Large round-number transaction detected."
    )
    print(f"Test 2: {r2['action']} (score={r2['risk_score']})")

    # Test 3: Should ALLOW
    r3 = engine.decide(
        rule_out={"rule_score": 0.0, "rules_fired": []},
        ml_score=0.05, graph_score=0.1,
        explanation=""
    )
    print(f"Test 3: {r3['action']} (score={r3['risk_score']})")