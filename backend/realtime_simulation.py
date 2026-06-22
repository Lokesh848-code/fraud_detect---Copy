import argparse
import os
import random
import time
from datetime import datetime
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

API_BASE = os.getenv("API_BASE", "http://localhost:8001")
USERNAME = os.getenv("SIM_USERNAME", "admin")
PASSWORD = os.getenv("SIM_PASSWORD") or os.getenv("ADMIN_PASSWORD")
if not PASSWORD:
    raise RuntimeError("SIM_PASSWORD or ADMIN_PASSWORD must be set")

FIRST_NAMES = [
    "Aarav", "Vivaan", "Aditya", "Arjun", "Kabir", "Rohan", "Rahul", "Karan",
    "Anaya", "Diya", "Saanvi", "Kiara", "Ananya", "Riya", "Priya", "Meera",
    "Ramesh", "Suresh", "Rajesh", "Dinesh", "Kavya", "Pooja", "Sneha",
    "Farhan", "Zara", "Imran", "Aisha", "Ravi", "Deepak", "Vijay", "Ajay",
    "Lakshmi", "Kamala", "Radha", "Prakash", "Venkat", "Balaji", "Amit",
]
LAST_NAMES = [
    "Sharma", "Verma", "Patel", "Iyer", "Menon", "Nair", "Reddy", "Rao",
    "Singh", "Kumar", "Das", "Mukherjee", "Gupta", "Jain", "Shah", "Kapoor",
    "Mishra", "Pandey", "Krishnan", "Khan", "Ansari", "Choudhary", "Desai",
]
UPI_HANDLES = ["@ybl", "@oksbi", "@paytm", "@axl", "@ibl", "@okhdfc", "@upi"]
CITIES = [
    "Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Chennai", "Kolkata",
    "Pune", "Ahmedabad", "Jaipur", "Lucknow", "Kochi", "Bhopal", "Jamtara",
]
MERCHANTS = [
    "Reliance Fresh", "D-Mart", "Swiggy", "Zomato", "IRCTC", "Airtel Recharge",
    "Apollo Pharmacy", "Amazon.in", "Flipkart", "Ola Money", "Indian Oil Fuel",
]
CARD_TYPES = ["visa", "mastercard", "rupay"]
CARD_CATEGORIES = ["debit", "credit", "debit"]
HIGH_GRAPH_USER_IDS = ["5093", "2627", "11332", "6960", "4942", "12287"]

_token = None


def rand(values):
    return random.choice(values)


def make_person():
    first = rand(FIRST_NAMES)
    last = rand(LAST_NAMES)
    return {
        "user_id": f"USR{random.randint(1000, 9999)}",
        "card_id": str(random.randint(1000, 9999)),
        "full_name": f"{first} {last}",
        "upi_handle": f"{first.lower()}{random.randint(10, 999)}{rand(UPI_HANDLES)}",
        "avg_30d": round(random.uniform(2500, 30000), 2),
        "card_type": rand(CARD_TYPES),
        "card_category": rand(CARD_CATEGORIES),
        "city": rand(CITIES),
    }


random.seed(42)
PERSONS = [make_person() for _ in range(100)]
random.seed()

VELOCITY_PERSON = {
    "user_id": "SIM_VELOCITY_001",
    "card_id": "7701",
    "full_name": "Velocity Test User",
    "upi_handle": "velocity001@upi",
    "avg_30d": 6000.0,
    "card_type": "rupay",
    "card_category": "debit",
    "city": "Pune",
}


def make_merchant_receiver():
    name = rand(MERCHANTS)
    return name, name.lower().replace(" ", "_").replace(".", "") + "@upi"


def make_person_receiver():
    first = rand(FIRST_NAMES)
    last = rand(LAST_NAMES)
    full_name = f"{first} {last}"
    return full_name, f"{first.lower()}{random.randint(10, 999)}{rand(UPI_HANDLES)}"


def _base_txn(person, amount, hour, receiver_name, payment_method, scenario_type,
              scenario_label, risk_band, city=None, card_type=None, card_category=None):
    spike_ratio = round(float(amount) / max(float(person["avg_30d"]) / 30, 1), 3)
    return {
        "user_id": person["user_id"],
        "card_id": person["card_id"],
        "transaction_amt_inr": round(float(amount), 2),
        "hour_ist": int(hour),
        "spike_ratio": spike_ratio,
        "avg_30d": float(person["avg_30d"]),
        "card_type": card_type or person["card_type"],
        "card_category": card_category or person["card_category"],
        "city": city or person["city"],
        "sender_name": person["full_name"],
        "sender_handle": person["upi_handle"],
        "receiver_name": receiver_name,
        "payment_method": payment_method,
        "scenario_type": scenario_type,
        "scenario_label": scenario_label,
        "risk_band": risk_band,
        "timestamp": datetime.utcnow().isoformat(),
        "is_spike": 1 if float(amount) > float(person["avg_30d"]) * 10 else 0,
        "is_odd_hour": 1 if 1 <= int(hour) <= 5 else 0,
        "is_round_num": 1 if float(amount) >= 50000 and float(amount) % 1000 == 0 else 0,
        "is_micro_probe": 1 if float(amount) <= 2 else 0,
    }


def _force_spike_ratio(txn, spike_ratio):
    txn["spike_ratio"] = round(float(spike_ratio), 3)
    txn["is_spike"] = 1 if spike_ratio > 2 else txn["is_spike"]
    return txn


def build_low_normal(person):
    receiver, _ = make_merchant_receiver()
    amount = random.uniform(75, min(person["avg_30d"] * 0.06, 1800))
    txn = _base_txn(
        person, amount, random.randint(9, 21), receiver, rand(["UPI", "UPI", "NEFT"]),
        "low_normal_purchase", "Low Risk Purchase", "low",
    )
    return _force_spike_ratio(txn, random.uniform(0.2, 1.2))


def build_low_known_merchant(person):
    amount = random.uniform(100, min(person["avg_30d"] * 0.05, 1500))
    txn = _base_txn(
        person, amount, random.randint(10, 19), rand(MERCHANTS), "UPI",
        "low_known_merchant", "Known Merchant Payment", "low",
    )
    return _force_spike_ratio(txn, random.uniform(0.1, 1.0))


def build_medium_spike(person):
    receiver, _ = make_person_receiver()
    amount = person["avg_30d"] * random.uniform(11, 14)
    return _base_txn(
        person, amount, random.randint(8, 22), receiver, "NEFT",
        "medium_spike", "Medium Risk Spike", "medium",
    )


def build_medium_odd_hour(person):
    receiver, _ = make_person_receiver()
    amount = random.choice([55000, 60000, 75000])
    return _base_txn(
        person, amount, random.randint(1, 4), receiver, "IMPS",
        "medium_odd_hour", "Odd Hour IMPS Transfer", "medium",
    )


def build_medium_smurf(person):
    amount = random.choice([50000, 60000, 75000])
    return _base_txn(
        person, amount, random.randint(10, 16),
        f"split_transfer{random.randint(1, 50)}@upi", "RTGS",
        "medium_smurf", "Smurfing Pattern", "medium",
        card_type="rupay", card_category="debit",
    )


def build_medium_micro_probe(person):
    txn = _base_txn(
        person, random.uniform(0.5, 2.0), random.randint(1, 4),
        f"test_merchant_{random.randint(1, 9)}@upi", "UPI",
        "medium_micro_probe", "Card Testing Probe", "medium",
    )
    txn["spike_ratio"] = 1.0
    txn["is_micro_probe"] = 1
    return txn


def build_medium_velocity(_person):
    txn = _base_txn(
        VELOCITY_PERSON, random.choice([50000, 60000]), random.randint(12, 20),
        f"rapid_transfer_{random.randint(1, 9)}@upi", "UPI",
        "medium_velocity", "Rapid Transaction Velocity", "medium",
    )
    return _force_spike_ratio(txn, random.uniform(12, 18))


def high_graph_person(template):
    person = dict(template)
    person["user_id"] = rand(HIGH_GRAPH_USER_IDS)
    person["card_id"] = str(random.randint(1000, 9999))
    person["avg_30d"] = round(random.uniform(2500, 9000), 2)
    return person


def build_high_jamtara(person):
    return _base_txn(
        person, random.choice([1000000, 2500000]), random.randint(1, 4),
        f"unknown_beneficiary{random.randint(100, 999)}@upi", "UPI",
        "high_jamtara", "Jamtara Vishing", "high", city="Jamtara",
        card_category="debit",
    )


def build_high_simswap(person):
    return _base_txn(
        person, random.choice([1000000, 5000000]), random.randint(1, 3),
        f"new_device_beneficiary{random.randint(1, 99)}@upi", "UPI",
        "high_simswap", "SIM Swap Attack", "high", city="Mumbai",
        card_type="visa", card_category="credit",
    )


def build_high_mule(person):
    return _base_txn(
        person, random.choice([1000000, 2500000]), random.randint(1, 5),
        f"mule_account{random.randint(1, 30)}@paytm", "UPI",
        "high_mule", "Mule Account", "high",
        city=rand(["Bengaluru", "Hyderabad", "Chennai", "Kolkata"]),
        card_type="mastercard", card_category="debit",
    )


RISK_LEVEL_BUILDERS = {
    "low": [build_low_normal, build_low_known_merchant],
    "medium": [
        build_medium_spike, build_medium_odd_hour, build_medium_smurf,
        build_medium_micro_probe, build_medium_velocity,
    ],
    "high": [build_high_jamtara, build_high_simswap, build_high_mule],
}
RISK_LEVEL_WEIGHTS = [("low", 50), ("medium", 30), ("high", 20)]


def choose_risk_level():
    levels, weights = zip(*RISK_LEVEL_WEIGHTS)
    return random.choices(levels, weights=weights, k=1)[0]


def generate_transaction(risk_level=None):
    risk_level = risk_level or choose_risk_level()
    if risk_level not in RISK_LEVEL_BUILDERS:
        raise ValueError(f"Unsupported risk level: {risk_level}")
    if risk_level == "high":
        person = high_graph_person(rand(PERSONS))
    elif risk_level == "low":
        person = make_person()
    else:
        person = rand(PERSONS)
    return rand(RISK_LEVEL_BUILDERS[risk_level])(person)


def get_token():
    global _token
    if _token:
        return _token
    try:
        resp = requests.post(
            f"{API_BASE}/token",
            data={"username": USERNAME, "password": PASSWORD},
            timeout=5,
        )
        if resp.status_code == 200:
            _token = resp.json()["access_token"]
            print(f"Authenticated as '{USERNAME}'")
            return _token
        print(f"Auth failed: {resp.status_code} {resp.text[:120]}")
    except Exception as exc:
        print(f"Auth error: {exc}")
    return None


def run_simulation(interval=30.0, max_transactions=None):
    print("=" * 60)
    print("FraudShield India - Realistic Transaction Simulator")
    print("Risk mix target: 50% low, 30% medium, 20% high")
    print(f"Dataset: {len(PERSONS)} unique persons | API: {API_BASE}")
    print("=" * 60)

    time.sleep(2)
    token = get_token()
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    url = f"{API_BASE}/analyze-transaction"

    sent = 0
    counts = {"low": 0, "medium": 0, "high": 0}

    while max_transactions is None or sent < max_transactions:
        txn = generate_transaction()
        counts[txn["risk_band"]] += 1

        try:
            resp = requests.post(url, json=txn, headers=headers, timeout=8)
            if resp.status_code == 401:
                globals()["_token"] = None
                token = get_token()
                headers = {"Authorization": f"Bearer {token}"} if token else {}
                resp = requests.post(url, json=txn, headers=headers, timeout=8)

            if resp.status_code == 200:
                result = resp.json()
                print(
                    f"[{result.get('action', '?'):5}] "
                    f"band={txn['risk_band']:<6} actual={result.get('risk_score', 0):.3f} "
                    f"{txn['sender_name']:<22} -> {txn['receiver_name']:<26} "
                    f"Rs.{txn['transaction_amt_inr']:<10,.2f} {txn['scenario_label']}"
                )
            else:
                print(f"HTTP {resp.status_code}: {resp.text[:160]}")
        except requests.exceptions.ConnectionError:
            print("Cannot connect to backend - is it running?")
        except Exception as exc:
            print(f"Error: {exc}")

        sent += 1
        if max_transactions is None or sent < max_transactions:
            time.sleep(random.uniform(interval * 0.7, interval * 1.3))

    print(f"Sent {sent} transactions with generated mix: {counts}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="FraudShield transaction simulator")
    parser.add_argument("--interval", type=float, default=30.0)
    parser.add_argument("--fast", action="store_true", help="Run at 5s interval")
    parser.add_argument("--count", type=int, default=None, help="Stop after N transactions")
    args = parser.parse_args()

    run_simulation(interval=5.0 if args.fast else args.interval, max_transactions=args.count)
