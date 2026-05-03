
import time
import random
import requests
import json
import os
from dotenv import load_dotenv

load_dotenv()

# ── Auth config ──────────────────────────────────────────────────────────────
API_BASE = os.getenv("API_BASE", "http://localhost:8000")
USERNAME = os.getenv("SIM_USERNAME", "admin")
PASSWORD = os.getenv("SIM_PASSWORD", "admin123")

# ── Realistic Indian person dataset (100 persons) ────────────────────────────
FIRST_NAMES = [
    "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Reyansh", "Sai", "Krishna",
    "Ishaan", "Shaurya", "Atharv", "Ayaan", "Kabir", "Rohan", "Rahul", "Karan",
    "Anaya", "Diya", "Pari", "Saanvi", "Aadhya", "Navya", "Kiara", "Myra",
    "Sia", "Ananya", "Riya", "Aditi", "Priya", "Tanvi", "Meera", "Neha",
    "Ramesh", "Suresh", "Mahesh", "Rajesh", "Dinesh", "Ganesh", "Naresh",
    "Kavya", "Divya", "Pooja", "Sneha", "Rekha", "Usha", "Lata", "Sunita",
    "Farhan", "Zara", "Imran", "Nadia", "Salman", "Rubina", "Tariq", "Aisha",
    "Ravi", "Deepak", "Vinod", "Pramod", "Ashok", "Vijay", "Ajay", "Sanjay",
    "Lakshmi", "Saraswathi", "Kamala", "Radha", "Geetha", "Nirmala", "Saroja",
    "Prakash", "Suresh", "Venkat", "Balaji", "Murali", "Shankar", "Gopal",
    "Amit", "Sumit", "Rohit", "Mohit", "Ankit", "Nikhil", "Gaurav", "Varun",
    "Puja", "Swati", "Jyoti", "Rani", "Mona", "Sona", "Renu", "Geeta",
    "Dev", "Arun", "Tarun", "Varun", "Karun", "Sharun", "Pran", "Madan",
]

LAST_NAMES = [
    "Sharma", "Verma", "Patel", "Iyer", "Menon", "Nair", "Reddy", "Rao",
    "Singh", "Kumar", "Das", "Mukherjee", "Chatterjee", "Ghosh", "Bose",
    "Agarwal", "Gupta", "Jain", "Shah", "Kapoor", "Malhotra", "Khanna",
    "Mishra", "Pandey", "Tiwari", "Dubey", "Srivastava", "Saxena", "Tripathi",
    "Krishnamurthy", "Subramaniam", "Venkatesan", "Narayanan", "Balakrishnan",
    "Pillai", "Namboothiri", "Kutty", "Warrier", "Gopalan", "Krishnan",
    "Qureshi", "Khan", "Siddiqui", "Ansari", "Sheikh", "Mirza", "Baig",
    "Choudhary", "Thakur", "Yadav", "Chauhan", "Rajput", "Sisodiya",
    "Desai", "Mehta", "Parikh", "Bhatt", "Modi", "Trivedi", "Vyas",
    "Naidu", "Raju", "Babu", "Prasad", "Murthy", "Goud", "Chary",
]

UPI_HANDLES = [
    "@ybl", "@oksbi", "@paytm", "@axl", "@ibl", "@okhdfc",
    "@okaxis", "@okhdfcbank", "@okicici", "@upi", "@apl", "@waicici",
]

CITIES = [
    "Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Chennai", "Kolkata",
    "Pune", "Ahmedabad", "Jaipur", "Surat", "Lucknow", "Kanpur",
    "Nagpur", "Indore", "Coimbatore", "Kochi", "Patna", "Bhopal",
    "Visakhapatnam", "Vadodara", "Ludhiana", "Agra", "Nashik", "Jamtara",
]

MERCHANTS = [
    "Reliance Fresh", "D-Mart", "Big Bazaar", "More Megastore", "Star Bazaar",
    "Swiggy", "Zomato", "IRCTC", "MakeMyTrip", "Cleartrip",
    "Airtel Recharge", "Jio Recharge", "BSNL Pay", "Vodafone Recharge",
    "Apollo Pharmacy", "MedPlus", "Netmeds", "1mg",
    "Amazon.in", "Flipkart", "Myntra", "Nykaa", "Meesho",
    "Ola Money", "Rapido", "Uber India", "BluSmart",
    "HDFC Bank EMI", "ICICI Loan EMI", "SBI EMI", "Axis Bank EMI",
    "LIC Premium", "HDFC Life", "SBI Life", "Bajaj Allianz",
    "Paytm Mall", "PhonePe Recharge", "Google Pay", "BHIM",
    "Fuel Stop Shell", "Indian Oil Fuel", "HPCL Petrol",
    "A1 Grocers", "Nilgiris", "Nature's Basket", "Heritage Foods",
]

PAYMENT_METHODS = ["UPI", "IMPS", "NEFT", "RTGS", "UPI", "UPI", "IMPS", "UPI"]  # UPI weighted higher

CARD_TYPES = ["visa", "mastercard", "rupay", "visa", "rupay"]
CARD_CATEGORIES = ["debit", "credit", "debit", "debit", "credit"]


def rand(lst):
    return random.choice(lst)


def make_person():
    """Generate a realistic Indian person with consistent identity."""
    first = rand(FIRST_NAMES)
    last = rand(LAST_NAMES)
    full_name = f"{first} {last}"
    # UPI handle: first_name + random 3-digit number + handle
    handle = f"{first.lower()}{random.randint(10, 999)}{rand(UPI_HANDLES)}"
    user_id = f"USR{random.randint(1000, 9999)}"
    return {
        "user_id":      user_id,
        "card_id":      str(random.randint(1000, 9999)),
        "full_name":    full_name,
        "upi_handle":   handle,
        "avg_30d":      round(random.uniform(1500, 30000), 2),
        "card4":        rand(CARD_TYPES),
        "card6":        rand(CARD_CATEGORIES),
        "city":         rand(CITIES),
    }


def make_merchant_receiver():
    """A named merchant as receiver."""
    name = rand(MERCHANTS)
    handle = name.lower().replace(" ", "_").replace(".", "") + "@upi"
    return name, handle


def make_person_receiver():
    """Another person as receiver (P2P)."""
    first = rand(FIRST_NAMES)
    last = rand(LAST_NAMES)
    full_name = f"{first} {last}"
    handle = f"{first.lower()}{random.randint(10, 999)}{rand(UPI_HANDLES)}"
    return full_name, handle


# ── Pre-build 100-person stable dataset (consistent across simulation run) ──
random.seed(42)
PERSONS = [make_person() for _ in range(100)]
random.seed()  # reset seed for random behaviour


# ── Fraud scenario builders ───────────────────────────────────────────────────

def build_normal(person):
    method = rand(PAYMENT_METHODS)
    amount = round(random.uniform(50, person["avg_30d"] * 0.4), 2)
    hour = random.randint(8, 22)
    rec_name, rec_handle = (make_merchant_receiver() if random.random() < 0.7
                            else make_person_receiver())
    return dict(
        user_id=person["user_id"],
        card_id=person["card_id"],
        TransactionAmt_INR=amount,
        hour_IST=hour,
        spike_ratio=round(min(amount / max(person["avg_30d"] / 30, 1), 1.5), 3),
        avg_30d=person["avg_30d"],
        card4=person["card4"],
        card6=person["card6"],
        city=person["city"],
        sender_name=person["full_name"],
        sender_handle=person["upi_handle"],
        receiver_name=rec_name,
        payment_method=method,
        scenario_type="normal_purchase",
        scenario_label="Normal Transaction",
        is_spike=0, is_odd_hour=0, is_round_num=0, is_micro_probe=0,
    )


def build_spike(person):
    """spike_over_10x rule — very large amount vs baseline."""
    amount = round(person["avg_30d"] * random.uniform(11, 20), 2)
    hour = random.randint(8, 22)
    rec_name, rec_handle = make_person_receiver()
    return dict(
        user_id=person["user_id"],
        card_id=person["card_id"],
        TransactionAmt_INR=amount,
        hour_IST=hour,
        spike_ratio=round(amount / max(person["avg_30d"] / 30, 1), 3),
        avg_30d=person["avg_30d"],
        card4=person["card4"],
        card6=person["card6"],
        city=person["city"],
        sender_name=person["full_name"],
        sender_handle=person["upi_handle"],
        receiver_name=rec_name,
        payment_method="UPI",
        scenario_type="spike",
        scenario_label="Abnormal Spike",
        is_spike=1, is_odd_hour=0, is_round_num=0, is_micro_probe=0,
    )


def build_odd_hour(person):
    """odd_hour_IST rule — transaction at 1–5 AM."""
    amount = round(random.uniform(5000, 80000), 2)
    hour = random.randint(1, 4)
    rec_name, rec_handle = make_person_receiver()
    return dict(
        user_id=person["user_id"],
        card_id=person["card_id"],
        TransactionAmt_INR=amount,
        hour_IST=hour,
        spike_ratio=round(amount / max(person["avg_30d"] / 30, 1), 3),
        avg_30d=person["avg_30d"],
        card4=person["card4"],
        card6=person["card6"],
        city=person["city"],
        sender_name=person["full_name"],
        sender_handle=person["upi_handle"],
        receiver_name=rec_name,
        payment_method="IMPS",
        scenario_type="odd_hour",
        scenario_label="Odd Hour Transfer",
        is_spike=0, is_odd_hour=1, is_round_num=0, is_micro_probe=0,
    )


def build_jamtara(person):
    """Jamtara-style vishing — large UPI transfer, odd hour, new city."""
    amount = round(random.uniform(50000, 200000), 2)
    hour = random.randint(1, 4)
    rec_name = f"unknown_beneficiary{random.randint(100, 999)}@upi"
    return dict(
        user_id=person["user_id"],
        card_id=person["card_id"],
        TransactionAmt_INR=amount,
        hour_IST=hour,
        spike_ratio=round(amount / max(person["avg_30d"] / 30, 1), 3),
        avg_30d=person["avg_30d"],
        card4=person["card4"],
        card6="debit",
        city="Jamtara",
        sender_name=person["full_name"],
        sender_handle=person["upi_handle"],
        receiver_name=rec_name,
        payment_method="UPI",
        scenario_type="jamtara",
        scenario_label="Jamtara Vishing",
        is_spike=1, is_odd_hour=1, is_round_num=0, is_micro_probe=0,
    )


def build_simswap(person):
    """SIM Swap — very high amount, odd hour, new beneficiary."""
    amount = round(random.uniform(100000, 500000), 2)
    hour = random.randint(0, 3)
    rec_name = f"new_device_beneficiary{random.randint(1, 99)}@upi"
    return dict(
        user_id=person["user_id"],
        card_id=person["card_id"],
        TransactionAmt_INR=amount,
        hour_IST=hour,
        spike_ratio=round(amount / max(person["avg_30d"] / 30, 1), 3),
        avg_30d=person["avg_30d"],
        card4="visa",
        card6="credit",
        city="Mumbai",
        sender_name=person["full_name"],
        sender_handle=person["upi_handle"],
        receiver_name=rec_name,
        payment_method="NEFT",
        scenario_type="simswap",
        scenario_label="SIM Swap Attack",
        is_spike=1, is_odd_hour=1, is_round_num=1, is_micro_probe=0,
    )


def build_smurf(person):
    """Smurfing — sub-₹50K structuring to avoid PMLA."""
    amount = round(random.uniform(9000, 49500), 2)
    hour = random.randint(10, 16)
    rec_name = f"split_transfer{random.randint(1, 50)}@upi"
    return dict(
        user_id=person["user_id"],
        card_id=person["card_id"],
        TransactionAmt_INR=amount,
        hour_IST=hour,
        spike_ratio=round(amount / max(person["avg_30d"] / 30, 1), 3),
        avg_30d=person["avg_30d"],
        card4="rupay",
        card6="debit",
        city="Delhi",
        sender_name=person["full_name"],
        sender_handle=person["upi_handle"],
        receiver_name=rec_name,
        payment_method="IMPS",
        scenario_type="smurf",
        scenario_label="Smurfing",
        is_spike=0, is_odd_hour=0, is_round_num=0, is_micro_probe=0,
    )


def build_mule(person):
    """Mule network — layering via known mule chain."""
    amount = round(random.uniform(25000, 150000), 2)
    hour = random.randint(9, 18)
    rec_name = f"mule_account{random.randint(1, 30)}@paytm"
    return dict(
        user_id=person["user_id"],
        card_id=person["card_id"],
        TransactionAmt_INR=amount,
        hour_IST=hour,
        spike_ratio=round(amount / max(person["avg_30d"] / 30, 1), 3),
        avg_30d=person["avg_30d"],
        card4="mastercard",
        card6="debit",
        city=rand(["Bengaluru", "Hyderabad", "Chennai", "Kolkata"]),
        sender_name=person["full_name"],
        sender_handle=person["upi_handle"],
        receiver_name=rec_name,
        payment_method="UPI",
        scenario_type="mule",
        scenario_label="Mule Account",
        is_spike=0, is_odd_hour=0, is_round_num=0, is_micro_probe=0,
    )


def build_micro_probe(person):
    """Micro-probe / card testing — tiny amount."""
    amount = round(random.uniform(0.50, 2.0), 2)
    hour = random.randint(8, 22)
    rec_name = f"test_merchant_{random.randint(1, 9)}@upi"
    return dict(
        user_id=person["user_id"],
        card_id=person["card_id"],
        TransactionAmt_INR=amount,
        hour_IST=hour,
        spike_ratio=1.0,
        avg_30d=person["avg_30d"],
        card4=person["card4"],
        card6=person["card6"],
        city=person["city"],
        sender_name=person["full_name"],
        sender_handle=person["upi_handle"],
        receiver_name=rec_name,
        payment_method="UPI",
        scenario_type="micro_probe",
        scenario_label="Card Testing Probe",
        is_spike=0, is_odd_hour=0, is_round_num=0, is_micro_probe=1,
    )


SCENARIO_BUILDERS = [
    (build_normal,      60),   # 60 % normal
    (build_spike,        8),   # 8 %
    (build_odd_hour,     6),   # 6 %
    (build_jamtara,      6),   # 6 %
    (build_simswap,      5),   # 5 %
    (build_smurf,        7),   # 7 %
    (build_mule,         6),   # 6 %
    (build_micro_probe,  2),   # 2 %
]

# Build weighted list
WEIGHTED_BUILDERS = []
for builder, weight in SCENARIO_BUILDERS:
    WEIGHTED_BUILDERS.extend([builder] * weight)


# ── Token management ─────────────────────────────────────────────────────────
_token = None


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
            print(f"  ✓ Authenticated as '{USERNAME}'")
            return _token
        else:
            print(f"  ✗ Auth failed: {resp.status_code}")
    except Exception as e:
        print(f"  ✗ Auth error: {e}")
    return None


# ── Main simulation loop ──────────────────────────────────────────────────────
def run_simulation(interval: float = 30.0):
    """
    Continuously send transactions to the backend.

    Parameters
    ----------
    interval : float
        Seconds between transactions (default 30 s, matches frontend ticker).
        Pass a smaller value (e.g. 5) for faster testing.
    """
    print("=" * 60)
    print("  FraudShield India — Realistic Transaction Simulator")
    print(f"  Dataset: {len(PERSONS)} unique persons")
    print(f"  Interval: {interval}s  |  API: {API_BASE}")
    print("=" * 60)

    # Wait for server to boot
    time.sleep(2)

    token = get_token()
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    url = f"{API_BASE}/analyze-transaction"

    sent = 0
    GREEN = "\033[92m"
    RED   = "\033[91m"
    YEL   = "\033[93m"
    RESET = "\033[0m"

    while True:
        person  = rand(PERSONS)
        builder = rand(WEIGHTED_BUILDERS)
        txn     = builder(person)

        try:
            resp = requests.post(url, json=txn, headers=headers, timeout=8)

            if resp.status_code == 401:
                print("  Token expired — re-authenticating...")
                _token = None
                token = get_token()
                headers = {"Authorization": f"Bearer {token}"} if token else {}
                resp = requests.post(url, json=txn, headers=headers, timeout=8)

            if resp.status_code == 200:
                result = resp.json()
                action  = result.get("action", "?")
                risk    = result.get("risk_score", 0)
                txn_id  = result.get("txn_id", "?")
                label   = txn.get("scenario_label", "")

                color = GREEN if action == "ALLOW" else RED if action == "BLOCK" else YEL
                print(
                    f"{color}[{action:5}]{RESET} "
                    f"{txn['sender_name']:<22} → {txn['receiver_name']:<28} "
                    f"₹{txn['TransactionAmt_INR']:<10,.2f} "
                    f"Risk:{risk:.3f}  {label}"
                )
            else:
                print(f"  HTTP {resp.status_code}: {resp.text[:120]}")

        except requests.exceptions.ConnectionError:
            print("  Cannot connect to backend — is it running?")
        except Exception as e:
            print(f"  Error: {e}")

        sent += 1
        jitter = random.uniform(interval * 0.7, interval * 1.3)
        time.sleep(jitter)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="FraudShield transaction simulator")
    parser.add_argument(
        "--interval", type=float, default=30.0,
        help="Seconds between transactions (default 30)"
    )
    parser.add_argument(
        "--fast", action="store_true",
        help="Run at 5s interval for quick testing"
    )
    args = parser.parse_args()

    interval = 5.0 if args.fast else args.interval
    run_simulation(interval=interval)