# Risk Scoring Policy

## Score definition
The BankGuard risk score is the calibrated churn probability multiplied by 100 and
rounded to the nearest integer. A score of 62 therefore means the model estimates a
62% probability that the customer will leave within the model's churn window.

## Default bands
- Low risk: score 0 to 30
- Medium risk: score 31 to 60
- High risk: score 61 to 100

Bands are configurable by an administrator in Settings. Changing a band does not
retrain the model; it changes how existing probabilities are presented.

## Alert thresholds
An alert is raised when a score reaches the configured high-risk alert threshold.
A critical alert is raised at the critical threshold. Alerts are advisory and must be
reviewed by an analyst before customer contact.

## Decision threshold
The decision threshold converts a probability into a binary churn flag. The default is
chosen on training data only, using out-of-fold predictions, to balance precision and
recall for retention use. It is stored in the model metadata.

## Prohibited uses
- The score must not be used to deny credit, close accounts or change pricing.
- The score must not be shared with the customer as a definitive outcome.
- The score must not be treated as a causal explanation.

## Data quality
Predictions are only as good as the submitted features. Missing or implausible values
must be corrected at source, not patched in the dashboard.

## Review cadence
Thresholds are reviewed quarterly by the model owner and the compliance team.
