# Churn Driver Analysis

## How to read SHAP output
SHAP values are expressed in log-odds. A positive value pushes the predicted churn
probability up; a negative value pushes it down. Values are additive: the base value
plus all feature contributions equals the model output for that customer.

Contributions describe the model, not causation. A high contribution from balance does
not prove that reducing the balance would reduce churn.

## Typical drivers in the portfolio
- Number of products: one-product customers churn more; customers with three or more
  products also churn more, usually after a poor cross-sell.
- Active membership: inactive members are the clearest behavioural risk group.
- Age: older customers in this portfolio show higher modelled churn, often linked to
  retirement and fee sensitivity.
- Balance: very high balances increase modelled churn in the German segment.
- Geography: the German segment carries structurally higher churn in the synthetic data.
- Tenure: longer tenure is generally protective.
- Credit score: higher scores are mildly protective.

## Reporting rules
Always report the actual SHAP values for the scored customer. Never present a generic
reason list as if it were specific to that customer. If no factor exceeds the reporting
threshold, say that no single feature moved the prediction materially.

## Cohort analysis
Aggregate SHAP importance answers "what drives churn across the portfolio". Per-customer
SHAP answers "why this customer". Do not mix the two in one statement.
