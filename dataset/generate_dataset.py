"""Generate a realistic synthetic bank-churn dataset.

The schema mirrors the Kaggle "Churn Modelling" dataset. The data is fully
synthetic (no real customers) but the churn labels are produced from a latent
behavioural model so that a tree model learns genuine, explainable structure.

Usage:
    python dataset/generate_dataset.py --rows 12000 --out dataset/bank_churn.csv
"""
from __future__ import annotations

import argparse
import hashlib
from pathlib import Path

import numpy as np
import pandas as pd

FIRST_NAMES = [
    "Aarav", "Aditi", "Ananya", "Arjun", "Bhavya", "Chaitra", "Deepak", "Divya",
    "Farhan", "Gaurav", "Harini", "Ishaan", "Jaya", "Kabir", "Kavya", "Lakshmi",
    "Manish", "Meera", "Naveen", "Neha", "Omar", "Pooja", "Priya", "Rahul",
    "Ravi", "Rohit", "Saanvi", "Sanjay", "Shreya", "Siddharth", "Sneha", "Tanvi",
    "Uday", "Varun", "Vidya", "Vikram", "Yash", "Zara", "Emily", "James",
    "Sofia", "Lucas", "Mia", "Noah", "Elena", "Daniel", "Laura", "Marco",
]
LAST_NAMES = [
    "Sharma", "Verma", "Patel", "Reddy", "Iyer", "Nair", "Menon", "Rao",
    "Gupta", "Joshi", "Kulkarni", "Desai", "Mehta", "Kapoor", "Chopra",
    "Singh", "Bhat", "Shetty", "Hegde", "Prabhu", "Smith", "Johnson",
    "Brown", "Garcia", "Muller", "Rossi", "Dubois", "Novak", "Tanaka", "Khan",
]

GEOGRAPHIES = np.array(["France", "Germany", "Spain"])
GEO_WEIGHTS = np.array([0.50, 0.25, 0.25])
PRODUCT_WEIGHTS = np.array([0.47, 0.46, 0.055, 0.015])


def _sigmoid(x: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-x))


def generate(rows: int, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    geography = rng.choice(GEOGRAPHIES, size=rows, p=GEO_WEIGHTS)
    gender = rng.choice(["Male", "Female"], size=rows, p=[0.545, 0.455])
    age = np.clip(rng.normal(39.0, 10.4, rows), 18, 92).round().astype(int)
    tenure = rng.integers(0, 11, rows)
    credit_score = np.clip(rng.normal(650, 96, rows), 350, 850).round().astype(int)
    num_products = rng.choice([1, 2, 3, 4], size=rows, p=PRODUCT_WEIGHTS)
    has_card = rng.choice([0, 1], size=rows, p=[0.29, 0.71])
    is_active = rng.choice([0, 1], size=rows, p=[0.485, 0.515])

    # Balance is zero for a large share of customers and higher for German
    # customers, mirroring the reference dataset.
    base_balance = rng.gamma(shape=2.4, scale=48_000, size=rows)
    balance = np.where(rng.random(rows) < 0.36, 0.0, base_balance)
    balance = np.where(geography == "Germany", balance * 1.22, balance)
    balance = np.clip(balance, 0, 260_000).round(2)

    salary = np.clip(rng.lognormal(mean=10.95, sigma=0.36, size=rows), 11_000, 200_000)
    salary = salary.round(2)

    # Latent churn propensity (log-odds). The trained model recovers this
    # structure from the features; it never sees the propensity itself.
    z = np.full(rows, -2.15)
    z += 0.062 * (age - 38)
    z -= 1.18 * is_active
    z += 1.55 * (num_products == 1)
    z += 2.35 * (num_products >= 3)
    z -= 0.95 * (num_products == 2)
    z += 0.0000052 * (balance - 70_000)
    z += 0.52 * (geography == "Germany")
    z += 0.12 * (geography == "Spain")
    z += 0.22 * (gender == "Female")
    z -= 0.0068 * (credit_score - 650)
    z -= 0.085 * (tenure - 5)
    z += 0.30 * (has_card == 0)
    z += rng.normal(0, 0.55, rows)

    prob = _sigmoid(z)
    exited = (rng.random(rows) < prob).astype(int)

    customer_id = rng.choice(np.arange(15_600_000, 15_900_000), size=rows, replace=False)
    names = [
        f"{FIRST_NAMES[rng.integers(len(FIRST_NAMES))]} {LAST_NAMES[rng.integers(len(LAST_NAMES))]}"
        for _ in range(rows)
    ]

    df = pd.DataFrame(
        {
            "RowNumber": np.arange(1, rows + 1),
            "CustomerId": customer_id,
            "Surname": [n.split(" ")[1] for n in names],
            "CustomerName": names,
            "CreditScore": credit_score,
            "Geography": geography,
            "Gender": gender,
            "Age": age,
            "Tenure": tenure,
            "Balance": balance,
            "NumOfProducts": num_products,
            "HasCrCard": has_card,
            "IsActiveMember": is_active,
            "EstimatedSalary": salary,
            "Exited": exited,
        }
    )
    # Deliberate data-quality issues so the cleaning stage is exercised.
    dirty = rng.choice(rows, size=max(1, rows // 400), replace=False)
    df.loc[dirty[: len(dirty) // 2], "CreditScore"] = np.nan
    df = pd.concat([df, df.sample(n=max(1, rows // 500), random_state=seed)], ignore_index=True)
    return df.sample(frac=1.0, random_state=seed).reset_index(drop=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--rows", type=int, default=12_000)
    parser.add_argument("--out", type=Path, default=Path("dataset/bank_churn.csv"))
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    df = generate(args.rows, args.seed)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(args.out, index=False)
    digest = hashlib.sha256(args.out.read_bytes()).hexdigest()
    print(f"rows={len(df)} churn_rate={df['Exited'].mean():.4f} sha256={digest[:16]}")
    print(f"written -> {args.out}")


if __name__ == "__main__":
    main()
