# Customer Outreach and Data Protection

## Consent
Retention outreach requires a lawful basis and, where required by local law, customer
consent for marketing contact. Operational service calls about an existing product do
not need marketing consent but must still respect contact preferences.

## Approved channels
Use the channel recorded in the customer profile. Do not use a channel the customer has
opted out of. Voice assistants and chatbots are internal analyst tools; they do not
contact customers directly.

## Data minimisation
Only the fields required for retention analysis are stored. Demo deployments use
synthetic data only. Real deployments must not copy production data into development
environments.

## Access control
- Viewers: read-only access to dashboards and analytics.
- Analysts: can score customers, acknowledge alerts and generate recommendations.
- Admins: manage users, thresholds and audit logs.

All write actions are recorded in the audit log with the acting user and IP address.

## Customer requests
If a customer asks how their risk score was produced, explain that it is a statistical
estimate and offer a human review. Do not disclose model internals beyond the approved
explanation summary.

## Incident response
If customer data is exposed, notify the data protection officer immediately. Preserve
audit logs and follow the bank's incident process.
