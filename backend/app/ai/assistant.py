"""Grounded banking assistant: database facts + RAG documents + Ollama/Qwen.

The assistant never invents customer records. Every numeric fact in the prompt
comes from the database; every policy statement comes from the ingested
documents. When Ollama is not reachable a deterministic, data-grounded answer
is returned and explicitly labelled as a fallback.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.ai.ollama import OllamaClient, OllamaUnavailable
from app.ai.rag import get_knowledge_base
from app.models import Customer, Prediction
from app.services import analytics
from app.services.risk import Thresholds

LANGUAGE_NAMES = {"en": "English", "hi": "Hindi", "kn": "Kannada"}

SYSTEM_PROMPT = """You are BankGuard AI, a banking customer-retention analyst assistant.
Rules:
- Use ONLY the DATA and DOCUMENTS sections. Never invent customers, numbers or policies.
- If the answer is not in the provided context, say you do not have that information.
- Be concise (max 180 words), factual and use bullet points when listing customers.
- Never promise that an offer was sent; recommendations are advisory.
- Answer in {language}."""


def _fmt_money(value: float) -> str:
    return f"€{value:,.0f}"


def _latest_rows(db: Session, limit: int = 5) -> list[tuple[Customer, Prediction]]:
    latest = analytics.latest_predictions(db)
    rows = []
    for cid, pred in latest.items():
        customer = db.get(Customer, cid)
        if customer:
            rows.append((customer, pred))
    rows.sort(key=lambda r: r[1].churn_probability, reverse=True)
    return rows[:limit]


def _customer_lookup(db: Session, message: str) -> Customer | None:
    match = re.search(r"CUS-?\d+", message, re.IGNORECASE)
    if match:
        ref = match.group(0).upper().replace("CUS", "CUS-").replace("--", "-")
        if not ref.startswith("CUS-"):
            ref = "CUS-" + ref[3:]
        return db.query(Customer).filter(Customer.customer_ref == ref).first()
    match = re.search(r"customer\s+#?(\d{1,6})", message, re.IGNORECASE)
    if match:
        return db.get(Customer, int(match.group(1)))
    return None


def _data_context(
    db: Session, thresholds: Thresholds, customer: Customer | None
) -> tuple[str, list[dict]]:
    summary = analytics.summary(db, thresholds)
    trend = analytics.trends(db, thresholds)
    sources: list[dict] = [
        {
            "title": "Dashboard KPI snapshot",
            "kind": "data",
            "reference": "GET /api/analytics/summary",
            "snippet": f"{summary['total_customers']} customers, "
            f"{summary['high_risk_customers']} high risk, "
            f"avg churn probability {summary['avg_churn_probability'] * 100:.1f}%",
        }
    ]
    lines = [
        f"Total customers: {summary['total_customers']}",
        f"Active members: {summary['active_customers']}",
        f"Predicted churn customers (threshold {thresholds.decision_threshold:.2f}): {summary['predicted_churn_customers']}",
        f"High risk customers: {summary['high_risk_customers']}",
        f"Medium risk customers: {summary['medium_risk_customers']}",
        f"Average churn probability: {summary['avg_churn_probability'] * 100:.2f}%",
        f"Retention rate (1 - predicted churn share): {summary['retention_rate']:.2f}%",
        f"High-risk balances: {_fmt_money(summary['total_balance_at_risk'])}",
        f"Risk bands: low <= {thresholds.low_max}, medium <= {thresholds.medium_max}, high > {thresholds.medium_max}",
    ]
    monthly = trend["monthly"][-6:]
    if monthly:
        lines.append("Recent monthly model trend:")
        lines.extend(
            f"  {m['period']}: scored={m['scored']}, high_risk={m['high_risk']}, "
            f"avg_probability={m['avg_probability'] * 100:.1f}%"
            for m in monthly
        )
    top = _latest_rows(db, 5)
    if top:
        lines.append("Highest churn-probability customers:")
        lines.extend(
            f"  {c.customer_ref} {c.full_name}: {p.churn_probability * 100:.1f}% "
            f"(score {p.risk_score}, {p.risk_level} risk)"
            for c, p in top
        )
        sources.append(
            {
                "title": "Highest-risk customer list",
                "kind": "data",
                "reference": "GET /api/customers?sort=churn_probability",
                "snippet": ", ".join(f"{c.customer_ref} ({p.churn_probability * 100:.1f}%)" for c, p in top[:3]),
            }
        )
    geo = trend["by_geography"]
    if geo:
        lines.append(
            "Churn rate by geography: "
            + "; ".join(f"{g['label']} {g['churn_rate'] * 100:.1f}%" for g in geo)
        )
    if customer is not None:
        pred = (
            db.query(Prediction)
            .filter(Prediction.customer_id == customer.id)
            .order_by(Prediction.created_at.desc())
            .first()
        )
        lines.append(
            f"FOCUS CUSTOMER: {customer.customer_ref} {customer.full_name}, age {customer.age}, "
            f"{customer.geography}, {customer.gender}, tenure {customer.tenure}y, "
            f"balance {_fmt_money(customer.balance)}, products {customer.num_products}, "
            f"active member: {customer.is_active_member}, credit score {customer.credit_score}."
        )
        if pred:
            lines.append(
                f"Latest prediction: {pred.churn_probability * 100:.1f}% churn, score {pred.risk_score}, "
                f"{pred.risk_level} risk. Stored explanation: {pred.explanation}"
            )
            sources.append(
                {
                    "title": f"Customer {customer.customer_ref} prediction",
                    "kind": "data",
                    "reference": f"GET /api/customers/{customer.id}",
                    "snippet": pred.explanation or "",
                }
            )
    return "\n".join(lines), sources


def _plain_doc(text: str, limit: int) -> str:
    lines = [line.strip().lstrip("#").strip() for line in text.splitlines() if line.strip()]
    return " ".join(line for line in lines if line)[:limit]

def _fallback_answer(
    db: Session,
    thresholds: Thresholds,
    message: str,
    customer: Customer | None,
    docs: list[dict],
) -> str:
    summary = analytics.summary(db, thresholds)
    lower = message.lower()
    if customer is not None:
        pred = (
            db.query(Prediction)
            .filter(Prediction.customer_id == customer.id)
            .order_by(Prediction.created_at.desc())
            .first()
        )
        if pred:
            return (
                f"{customer.full_name} ({customer.customer_ref}) has a {pred.churn_probability * 100:.1f}% churn "
                f"probability and a risk score of {pred.risk_score}/100 ({pred.risk_level} risk).\n\n"
                f"Why: {pred.explanation}\n\n"
                f"Suggested next step: review the retention recommendations for this customer before any outreach."
            )
        return f"{customer.full_name} ({customer.customer_ref}) has no stored prediction yet."

    if any(word in lower for word in ("high risk", "highest", "top", "risky", "at risk")):
        rows = _latest_rows(db, 5)
        if not rows:
            return "No predictions have been scored yet, so there are no high-risk customers to list."
        body = "\n".join(
            f"- {c.customer_ref} — {c.full_name}: {p.churn_probability * 100:.1f}% "
            f"(score {p.risk_score}, {p.risk_level})"
            for c, p in rows
        )
        return (
            f"There are {summary['high_risk_customers']} high-risk customers out of "
            f"{summary['total_customers']} ({summary['high_risk_customers'] / max(summary['total_customers'], 1) * 100:.1f}%).\n"
            f"Highest churn probabilities:\n{body}"
        )
    if "retention" in lower or "retain" in lower or "improve" in lower:
        doc_text = _plain_doc(docs[0]["text"], 600) if docs else ""
        return (
            f"Current retention rate is {summary['retention_rate']:.1f}% with "
            f"{summary['high_risk_customers']} high-risk customers holding "
            f"{_fmt_money(summary['total_balance_at_risk'])} in balances.\n\n"
            f"Approved playbook guidance:\n{doc_text}"
        )
    if "reason" in lower or "why" in lower or "driver" in lower:
        rows = _latest_rows(db, 3)
        reasons = []
        for c, p in rows:
            if p.top_factors:
                names = [f["label"] for f in p.top_factors if f.get("contribution", 0) > 0][:2]
                reasons.append(f"- {c.customer_ref}: {', '.join(names) if names else 'no dominant driver'}")
        doc_text = _plain_doc(docs[0]["text"], 500) if docs else ""
        return (
            "Main churn drivers in the scored portfolio (from SHAP):\n"
            + ("\n".join(reasons) if reasons else "- No predictions stored yet.")
            + (f"\n\nApproved guidance:\n{doc_text}" if doc_text else "")
        )
    if "rate" in lower or "how many" in lower or "count" in lower:
        return (
            f"The portfolio has {summary['total_customers']} customers, "
            f"{summary['active_customers']} active members, and "
            f"{summary['predicted_churn_customers']} predicted churners at the "
            f"{thresholds.decision_threshold:.2f} decision threshold. "
            f"Average churn probability is {summary['avg_churn_probability'] * 100:.1f}%."
        )
    doc_text = _plain_doc(docs[0]["text"], 700) if docs else "No matching approved document was found."
    return (
        f"Portfolio snapshot: {summary['total_customers']} customers, "
        f"{summary['high_risk_customers']} high risk, average churn probability "
        f"{summary['avg_churn_probability'] * 100:.1f}%.\n\n{doc_text}"
    )


async def answer(
    db: Session,
    *,
    message: str,
    language: str,
    thresholds: Thresholds,
) -> dict[str, Any]:
    customer = _customer_lookup(db, message)
    data_context, data_sources = _data_context(db, thresholds, customer)

    kb = get_knowledge_base()
    doc_hits = kb.search(message, k=3)
    doc_context = "\n\n".join(
        f"[{h['title']} | {h['source']}]\n{h['text'][:900]}" for h in doc_hits
    )
    doc_sources = [
        {
            "title": h["title"],
            "kind": "document",
            "reference": h["source"],
            "snippet": h["text"][:220],
        }
        for h in doc_hits
    ]

    fallback = _fallback_answer(db, thresholds, message, customer, doc_hits)
    prompt = (
        f"DATA (from BankGuard database):\n{data_context}\n\n"
        f"DOCUMENTS (approved policies):\n{doc_context or 'No documents retrieved.'}\n\n"
        f"QUESTION: {message}"
    )

    client = OllamaClient()
    try:
        text = await client.generate(
            prompt, system=SYSTEM_PROMPT.format(language=LANGUAGE_NAMES.get(language, "English"))
        )
        mode, model = "ollama", client.model
    except OllamaUnavailable:
        text = fallback
        if language != "en":
            text += "\n\n(Local Qwen model is unavailable, so this grounded answer is shown in English.)"
        mode, model = "fallback", "deterministic-grounded"
    except Exception:  # noqa: BLE001 - never fail a chat request on LLM errors
        text = fallback
        mode, model = "fallback", "deterministic-grounded"

    sources = (doc_sources + data_sources)[:5]
    return {
        "answer": text,
        "mode": mode,
        "model": model,
        "sources": sources,
        "language": language,
        "created_at": datetime.now(timezone.utc),
    }
