"""Deterministic, evidence-based retention recommendation engine.

Recommendations are derived only from the customer's features and the SHAP
factors returned by the model. Nothing is sent to the customer and no account
is modified; the output is advisory for a human agent.
"""
from __future__ import annotations

from typing import Any


def _driver_names(factors: list[dict[str, Any]] | None, limit: int = 3) -> set[str]:
    positive = [f for f in (factors or []) if f.get("contribution", 0) > 0][:limit]
    return {f["feature"] for f in positive}


def recommend(
    features: dict[str, Any],
    churn_probability: float,
    risk_level: str,
    top_factors: list[dict[str, Any]] | None,
) -> dict[str, Any]:
    drivers = _driver_names(top_factors)
    actions: list[dict[str, str]] = []

    def add(title: str, detail: str) -> None:
        actions.append({"title": title, "detail": detail})

    if int(features["IsActiveMember"]) == 0 or "IsActiveMember" in drivers:
        add(
            "Re-engagement outreach",
            "Run a personal re-activation call and re-enable mobile-banking nudges; "
            "inactive membership is a leading churn driver for this customer.",
        )
    if int(features["NumOfProducts"]) == 1:
        add(
            "Bundle a second product",
            "Offer a savings or card package that fits the current balance to deepen the relationship.",
        )
    if int(features["NumOfProducts"]) >= 3:
        add(
            "Simplify the product portfolio",
            "Review overlapping products and consolidate into a clearer package; "
            "product overload correlates with elevated churn.",
        )
    if float(features["Balance"]) > 100_000:
        add(
            "Premium relationship review",
            "Assign a relationship manager and review fee structure and loyalty benefits "
            "for this high-balance customer.",
        )
    if float(features["Balance"]) == 0:
        add(
            "Activate the account",
            "Offer a low-friction deposit product or salary-account switch to make the account the primary one.",
        )
    if int(features["Tenure"]) <= 2:
        add(
            "Onboarding follow-up",
            "Schedule a 30-day check-in and a product-education session for this early-tenure customer.",
        )
    if int(features["Age"]) >= 55:
        add(
            "Retirement and wealth consultation",
            "Offer a financial planning consultation tailored to pre-retirement needs.",
        )
    if int(features["CreditScore"]) < 600:
        add(
            "Financial health consultation",
            "Provide credit-improvement guidance and a suitable secured product option.",
        )
    if int(features["HasCrCard"]) == 0:
        add(
            "Credit card eligibility review",
            "Check pre-approved card eligibility and present a suitable card offer.",
        )
    if features["Geography"] == "Germany":
        add(
            "Review German-market pricing",
            "Benchmark local fees and service levels; the Germany segment shows structurally higher churn.",
        )
    if not actions:
        add(
            "Relationship check-in",
            "No dominant risk driver was found; a courtesy check-in and satisfaction survey is recommended.",
        )

    priority = "high" if risk_level == "high" else "medium" if risk_level == "medium" else "low"
    headline = {
        "high": "Urgent retention intervention",
        "medium": "Proactive retention outreach",
        "low": "Maintain engagement",
    }[risk_level]
    driver_text = ", ".join(sorted(drivers)) if drivers else "no dominant model driver"
    rationale = (
        f"Model churn probability is {churn_probability * 100:.1f}% ({risk_level} risk). "
        f"Top SHAP drivers: {driver_text}. Recommendations are advisory and require human approval."
    )
    return {
        "headline": headline,
        "rationale": rationale,
        "priority": priority,
        "actions": [a["title"] for a in actions],
        "action_details": actions,
    }
