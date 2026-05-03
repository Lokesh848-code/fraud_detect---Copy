import requests
import json

SYSTEM_PROMPT = """You are a fraud detection assistant for Indian digital banking.
Given transaction signals, write a SHORT 2-sentence explanation of why this
transaction looks suspicious. Mention specific Indian fraud types when relevant:
OTP scam, UPI fraud, fake KYC link, RBI impersonation, micro probe attack.
Be concise and clear for a bank customer to understand."""

def explain_fraud(txn: dict, rules_fired: list, ml_score: float) -> str:
    if not rules_fired and ml_score < 0.4:
        return ""

    prompt = f"""Transaction details:
- Amount: Rs.{txn.get('TransactionAmt_INR', 0):,.0f}
- User avg (30 days): Rs.{txn.get('avg_30d', 3500):,.0f}
- Time (IST): {txn.get('hour_IST', 12)}:00 hours
- Spike ratio: {txn.get('spike_ratio', 1):.1f}x normal
- Rules triggered: {', '.join(rules_fired) if rules_fired else 'none'}
- ML fraud probability: {ml_score:.0%}

Explain in 2 sentences why this may be fraud."""

    try:
        resp = requests.post(
            "http://localhost:11434/api/generate",
            json={"model": "phi3:mini", "prompt": prompt,
                  "system": SYSTEM_PROMPT, "stream": False},
            timeout=30
        )
        return resp.json().get("response", "").strip()
    except Exception as e:
        return f"Unable to generate explanation: {e}"


if __name__ == "__main__":
    # Test 1: Suspicious transaction
    txn1 = {'TransactionAmt_INR': 200000, 'avg_30d': 4000,
             'hour_IST': 3, 'spike_ratio': 50}
    rules1 = ['spike_over_10x', 'odd_hour_IST']
    print("Test 1 - Suspicious transaction:")
    print(explain_fraud(txn1, rules1, 0.92))
    print()

    # Test 2: Micro probe
    txn2 = {'TransactionAmt_INR': 1, 'avg_30d': 5000,
             'hour_IST': 11, 'spike_ratio': 0}
    rules2 = ['micro_probe']
    print("Test 2 - Micro probe:")
    print(explain_fraud(txn2, rules2, 0.65))