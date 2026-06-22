import random
import re
import logging
import os
from dataclasses import dataclass

import requests

logger = logging.getLogger("fraud.explain")

OLLAMA_ENDPOINT = os.getenv("OLLAMA_ENDPOINT", "http://localhost:11434/api/generate")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "mistral:7b")
OLLAMA_TIMEOUT_SECONDS = float(os.getenv("OLLAMA_TIMEOUT_SECONDS", "4"))
OLLAMA_ENABLED = os.getenv("OLLAMA_ENABLED", "0").strip().lower() in {"1", "true", "yes", "on"}
FAIR_TRANSACTION_MESSAGE = "It is a fair transaction."

BLOCKED_TERMS = ("rule", "score", "model", "triggered", "spike_over", "odd_hour")
GENERIC_PHRASES = (
    "this transaction looks unusual compared to your normal activity",
    "may require verification",
)

SYSTEM_PROMPT = (
    "You write clear, specific fraud-alert explanations for bank customers. "
    "Never reveal internal rule names, model names, scores, or system logic."
)

VARIATION = {
    "unusual": ["unusual", "out of the ordinary", "not typical", "unexpected"],
    "large_amount": [
        "significantly larger",
        "much higher than usual",
        "far above the usual pattern",
        "noticeably bigger than normal",
    ],
    "late_time": [
        "late at night",
        "during an unusual hour",
        "outside typical banking hours",
        "at a time that is not typical",
    ],
    "location": [
        "does not match the usual location pattern",
        "is away from the usual activity area",
        "looks different from the regular location history",
    ],
    "rapid": [
        "several payments happened close together",
        "there were repeated transactions in a short time",
        "the recent activity is more frequent than usual",
    ],
}


@dataclass
class TransactionSignals:
    amount: float
    avg_30d: float
    comparison: float
    hour: int
    city: str
    usual_city: str
    txn_count_last_hour: int
    payment_method: str
    indicators: list[str]
    tone_words: dict[str, str]


def _get(txn: dict, snake_key: str, legacy_key: str = None, default=None):
    if snake_key in txn:
        return txn.get(snake_key)
    if legacy_key and legacy_key in txn:
        return txn.get(legacy_key)
    return default


def _to_float(value, default=0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _to_int(value, default=0) -> int:
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return default


def _format_amount(amount: float) -> str:
    return f"₹{amount:,.0f}"


def _format_hour(hour: int) -> str:
    hour = hour % 24
    suffix = "AM" if hour < 12 else "PM"
    display_hour = hour % 12 or 12
    return f"{display_hour} {suffix}"


def _choose_variation() -> dict[str, str]:
    return {key: random.choice(values) for key, values in VARIATION.items()}


def _has_rule(rules_fired: list[str], name: str) -> bool:
    return name in set(rules_fired or [])


def extract_transaction_signals(txn: dict, rules_fired: list = None) -> TransactionSignals:
    rules_fired = rules_fired or []
    amount = _to_float(_get(txn, "transaction_amt_inr", "TransactionAmt_INR", 0))
    avg_30d = _to_float(_get(txn, "avg_30d", default=0))
    spike_ratio = _to_float(_get(txn, "spike_ratio", default=0))
    hour = _to_int(_get(txn, "hour_ist", "hour_IST", 12), default=12)
    city = str(_get(txn, "city", default="") or "").strip()
    usual_city = str(_get(txn, "usual_city", default="") or "").strip()
    payment_method = str(_get(txn, "payment_method", "txn_type", "payment") or "payment").upper()
    txn_count_last_hour = _to_int(
        _get(
            txn,
            "txn_count_last_hour",
            default=_get(
                txn,
                "txn_last_1hr",
                default=_get(txn, "transactions_last_hour", default=0),
            ),
        )
    )

    comparison = spike_ratio if spike_ratio > 0 else (amount / avg_30d if avg_30d > 0 else 0)
    indicators = []

    if comparison >= 10 or _has_rule(rules_fired, "spike_over_10x") or _has_rule(rules_fired, "high_spike_ratio"):
        indicators.append("Large spike in amount")
    elif comparison >= 2:
        indicators.append("Higher than usual amount")

    if 1 <= hour <= 5 or _has_rule(rules_fired, "odd_hour_IST") or _has_rule(rules_fired, "imps_night_large"):
        indicators.append("Unusual late-night timing")

    if txn_count_last_hour >= 3 or _has_rule(rules_fired, "rapid_transactions"):
        indicators.append("Rapid transactions")

    if city and usual_city and city.lower() != usual_city.lower():
        indicators.append("New or unusual location")
    elif _has_rule(rules_fired, "new_location"):
        indicators.append("Location differs from usual activity")

    if amount <= 2 or _has_rule(rules_fired, "micro_probe"):
        indicators.append("Very small test-like payment")

    if amount >= 50000 and amount % 1000 == 0:
        indicators.append("Large round-number payment")

    if payment_method == "UPI" and amount > 100000:
        indicators.append("Large UPI transfer")
    elif payment_method == "RTGS" and 0 < amount < 200000:
        indicators.append("Payment method pattern is not typical for this amount")

    if not indicators:
        indicators.append("Activity differs from the usual account pattern")

    return TransactionSignals(
        amount=amount,
        avg_30d=avg_30d,
        comparison=comparison,
        hour=hour,
        city=city,
        usual_city=usual_city,
        txn_count_last_hour=txn_count_last_hour,
        payment_method=payment_method,
        indicators=indicators,
        tone_words=_choose_variation(),
    )


def build_transaction_summary(txn: dict, rules_fired: list = None) -> str:
    signals = extract_transaction_signals(txn, rules_fired)
    comparison = (
        f"{signals.comparison:.1f}x higher than usual"
        if signals.comparison > 0
        else "not enough history to compare confidently"
    )
    time_note = (
        f"{_format_hour(signals.hour)} ({signals.tone_words['late_time']})"
        if 1 <= signals.hour <= 5
        else _format_hour(signals.hour)
    )
    location_note = signals.city or "Not provided"
    if signals.city and signals.usual_city and signals.city.lower() != signals.usual_city.lower():
        location_note = f"{signals.city} ({signals.tone_words['location']})"

    shuffled_indicators = signals.indicators[:]
    random.shuffle(shuffled_indicators)
    indicator_lines = "\n".join(f"  - {indicator}" for indicator in shuffled_indicators)
    return f"""Transaction Summary:
- Amount: {_format_amount(signals.amount)}
- Usual Average: {_format_amount(signals.avg_30d)}
- Comparison: {comparison}
- Time: {time_note}
- Location: {location_note}
- Frequency: {signals.txn_count_last_hour} transactions recently
- Payment Method: {signals.payment_method}
- Risk Indicators:
{indicator_lines}
- Preferred wording style: use phrases such as "{signals.tone_words['unusual']}" and "{signals.tone_words['large_amount']}" where natural."""


def build_prompt(transaction_summary: str) -> str:
    return f"""You are a fraud detection assistant for a banking system.

Your job is to explain why a transaction might be suspicious in a clear, natural, and user-friendly way.

Instructions:
- Write exactly 3 to 4 sentences.
- Be specific to the transaction details provided.
- Explain what is unusual compared to the user's normal behavior.
- Combine multiple risk factors into a coherent explanation.
- Do NOT mention technical terms like rules, models, risk scores, or system logic.
- Do NOT repeat generic sentences.
- Make each explanation unique and contextual.

Focus on:
- Unusual transaction amount
- Unusual time (late night / odd hours)
- Sudden spike compared to past behavior
- Rapid or repeated transactions
- Unusual location or payment pattern

Transaction Details:
{transaction_summary}
"""


def _split_sentences(text: str) -> list[str]:
    text = re.sub(r"\s+", " ", (text or "").strip())
    if not text:
        return []
    return [part.strip() for part in re.split(r"(?<=[.!?])\s+", text) if part.strip()]


def _contains_blocked_language(text: str) -> bool:
    if not text:
        return True
    lowered = text.lower()
    if any(re.search(rf"\b{re.escape(term)}\b", lowered) for term in BLOCKED_TERMS):
        return True
    if any(phrase in lowered for phrase in GENERIC_PHRASES):
        return True
    return bool(re.search(r"\b[a-z]+_[a-z0-9_]+\b", lowered))


def _clean_explanation(text: str) -> str:
    text = (text or "").strip()
    if not text:
        return ""

    text = re.sub(r"\b[a-z]+_[a-z0-9_]+\b", "", text, flags=re.IGNORECASE)
    replacements = {
        r"\brules?\s+(were\s+)?triggered\b": "the activity stands out",
        r"\brules?\s*:\s*": "",
        r"\btriggered\b": "stood out",
        r"\b(the\s+)?risk\s+score\s*(is|=)?\s*\d+(\.\d+)?\b": "the activity stands out",
        r"\bmodel\s+(detected|found|flagged)\b": "we noticed",
        r"\bUPI limit breach\b": "an unusually large UPI payment",
    }
    for pattern, replacement in replacements.items():
        text = re.sub(pattern, replacement, text, flags=re.IGNORECASE)

    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"\s+([.,!?])", r"\1", text)
    text = re.sub(r"^\W+", "", text)
    safe_sentences = [
        sentence for sentence in _split_sentences(text)
        if not _contains_blocked_language(sentence)
    ]
    return _normalise_sentence_count(" ".join(safe_sentences))


def _normalise_sentence_count(text: str) -> str:
    sentences = _split_sentences(text)
    if len(sentences) > 4:
        sentences = sentences[:4]
    cleaned = " ".join(sentences).strip()
    return cleaned[:1].upper() + cleaned[1:] if cleaned else ""


def _is_usable_explanation(text: str) -> bool:
    sentences = _split_sentences(text)
    return 3 <= len(sentences) <= 4 and not _contains_blocked_language(text)


def _request_llm(prompt: str) -> str:
    resp = requests.post(
        OLLAMA_ENDPOINT,
        json={
            "model": OLLAMA_MODEL,
            "prompt": prompt,
            "system": SYSTEM_PROMPT,
            "stream": False,
        },
        timeout=OLLAMA_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    return resp.json().get("response", "").strip()


def _dynamic_fallback(txn: dict, rules_fired: list = None) -> str:
    signals = extract_transaction_signals(txn, rules_fired)
    tone = signals.tone_words

    sentences = []
    if signals.comparison >= 2:
        sentences.append(
            f"This payment is {tone['large_amount']} at {_format_amount(signals.amount)}, about {signals.comparison:.1f} times the account's normal spending."
        )
    else:
        sentences.append(
            f"This {_format_amount(signals.amount)} {signals.payment_method} payment does not fully match the account's recent activity."
        )

    if 1 <= signals.hour <= 5:
        sentences.append(
            f"It also happened at {_format_hour(signals.hour)}, which is {tone['late_time']} for this account."
        )
    elif signals.city:
        sentences.append(
            f"The transaction location is {signals.city}, so it should be checked against where the account is normally used."
        )
    else:
        sentences.append(
            f"The timing and payment pattern are {tone['unusual']} enough to deserve a closer look."
        )

    if signals.txn_count_last_hour >= 3:
        sentences.append(
            f"There were {signals.txn_count_last_hour} recent transactions, which suggests activity is happening faster than usual."
        )
    elif signals.city and signals.usual_city and signals.city.lower() != signals.usual_city.lower():
        sentences.append(
            f"The location also {tone['location']}, adding another reason to confirm it was really you."
        )
    elif signals.amount <= 2:
        sentences.append(
            "The very small amount could be a test payment before a larger attempt."
        )
    else:
        sentences.append(
            "When these details are viewed together, the payment differs from regular account behavior."
        )

    closers = [
        "Please verify the transaction before allowing more activity on the account.",
        "It would be safer to confirm this payment before proceeding.",
        "A quick confirmation can help make sure the payment was intentional.",
    ]
    sentences.append(random.choice(closers))
    return _normalise_sentence_count(" ".join(sentences))


def explain_fraud(txn: dict, rules_fired: list, risk_score: float) -> str:
    if float(risk_score or 0) <= 10:
        return FAIR_TRANSACTION_MESSAGE

    if not OLLAMA_ENABLED:
        return _dynamic_fallback(txn, rules_fired)

    transaction_summary = build_transaction_summary(txn, rules_fired)
    prompt = build_prompt(transaction_summary)

    try:
        explanation = _clean_explanation(_request_llm(prompt))
        if len(_split_sentences(explanation)) < 3 or _contains_blocked_language(explanation):
            retry_prompt = (
                f"{prompt}\n\nYour previous answer was too short or too technical. "
                "Rewrite it in exactly 3 to 4 customer-friendly sentences, using the specific amount, time, location, and payment pattern."
            )
            explanation = _clean_explanation(_request_llm(retry_prompt))

        if _is_usable_explanation(explanation):
            return _normalise_sentence_count(explanation)
    except Exception:
        logger.error("llm_explanation_failed", exc_info=True)

    return _dynamic_fallback(txn, rules_fired)


if __name__ == "__main__":
    suspicious_txn = {
        "transaction_amt_inr": 200000,
        "avg_30d": 4000,
        "hour_ist": 3,
        "spike_ratio": 50,
        "payment_method": "UPI",
        "city": "Mumbai",
        "usual_city": "Chennai",
        "txn_count_last_hour": 4,
    }
    print(build_transaction_summary(suspicious_txn, ["spike_over_10x", "odd_hour_IST"]))
    print(explain_fraud(suspicious_txn, ["spike_over_10x", "odd_hour_IST"], 92))
    print(explain_fraud({"transaction_amt_inr": 1000, "hour_ist": 12}, [], 5))
