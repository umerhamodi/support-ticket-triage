# Support Ticket Triage Copilot

![screenshot](assets/screenshot.svg)

Paste a support ticket and get topic + owning team, P1–P4 urgency with an SLA deadline, duplicate and angry-customer escalation flags, and a reply draft a human edits and sends.

**Live app:** https://umerhamodi.github.io/support-ticket-triage/

## Problem
Support queues are sorted by hand: urgent tickets wait behind feature requests, duplicates get answered twice, and angry customers escalate while waiting. Manual triage is slow and inconsistent between agents.

## What it does
- Classifies into Billing, Account & Access, Bug / Outage, How-to, Feature Request, Shipping & Orders, with confidence and the signals found
- Urgency P1 (1h SLA) to P4 (72h SLA) with a due timestamp
- Duplicate detection against tickets triaged in the current session (token similarity)
- Angry-customer detection and escalation flag
- Category-matched reply draft naming the SLA, escalation and linked tickets
- CSV/JSON import; tickets are not saved to device storage
- Estimated 4.5 minutes saved per ticket vs manual triage (estimate, not a measured field result)

## Evaluation
20 labeled tickets in `data/labeled-tickets.json` (small synthetic set, shipped for regression checking):
- Category accuracy: **100%**
- Urgency accuracy: **95%**

Re-run: `node tests/test_engine.js` and `python3 tests/test_backend.py`

## Run
Frontend: open `index.html`, or use the live link above.
Backend (same engine, Python stdlib only):
```bash
python3 backend/server.py   # http://localhost:8791
curl -X POST localhost:8791/api/triage -H 'Content-Type: application/json' -d '{"text":"charged twice, refund my subscription"}'
curl localhost:8791/api/evaluate
```

## Architecture
`src/engine.js` pure triage engine (browser + Node tests) · `backend/server.py` API mirror · `data/labeled-tickets.json` evaluation set · `tests/` JS and Python tests.

Design follows elayadesign/ai-design-skills landing-page-design rules: Manrope, flat cream background, gradient only on the hero heading, tagline reveal, benefits, how it works, FAQ, final CTA.

MIT License.
