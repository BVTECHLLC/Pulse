# Phase 1 kickoff — White-label everywhere

_Paste the block below into a fresh Claude Code chat on the `BVTECHLLC/Pulse`
repo to start Phase 1. It is self-contained._

---

```
We're building OpsPilot (portal.bvtech.org, repo BVTECHLLC/Pulse) into a
resellable, white-labelled MSP SaaS suite. The master plan is committed at
docs/MSP-SAAS-GAMEPLAN.md — READ IT FIRST (especially §1 current-state, §3.1
Track A, and Appendix A the leak audit). Decisions already made: Track A
(dedicated branded instance) first; fresh chat per phase.

This chat = PHASE 1: "white-label everywhere" (the shared foundation both
tracks need). Goal: a reseller MSP can run the product with ZERO BVTech
branding leaking through. Scope is the PRODUCT surface only — NOT BVTech's own
growth machine (content_autopilot, outbound*, news_digest, blog_autopilot,
seo_boost, the pages_* site publishers, academy marketing, games, threat-map
public page). Those stay BVTech and ship only to BVTech's instance; part of
Phase 1 is drawing that product-vs-growth boundary as a clean module/flag split.

Phase 1 worklist (verified 2026-12-13), drive everything through
services/branding.public_branding() + settings, never hardcoded:
  1. services/branded_pdf.py — does NOT import branding yet; wire it so PDFs
     carry the operator's logo/company/colors. (FIRST FIX.)
  2. services/posture_report.py — client-facing report, must be branded.
  3. app/templates/dashboard.html (49 brand strings) — portal shell.
  4. app/templates/login.html (7) + unsubscribe.html (8, CAN-SPAM footer ->
     branding.company_address).
  5. services/email.py (6) — transactional email chrome.
  6. agent/opspilot_agent.py (12) + opspilot_agent.ps1 (8) + api/routes/
     download.py (10) — agent UI/strings/download names.
  7. Add a CI brand-leak gate: grep the product surface for BVTech/bvtech.*/
     the phone number and FAIL if any leak outside the allowed BVTech-growth
     modules.
Deliverable: a "brand-neutral build" that renders a TEST brand (e.g. "DemoMSP")
with zero BVTech leakage on the product surface, proven by the new CI gate and
a manual click-through.

Hard constraints (standing):
- Dev branch: claude/pulse-rmm-msp-features-c4ug25. MR per sub-phase.
- NEVER deploy to production (merge->main triggers an SSH deploy to the Linode
  box) without explicit owner approval. Phase 1 stays on the dev branch.
- No fabrication (no fake clients/metrics/certs; "HIPAA-aligned" not "certified").
- BVTech phone is always (210) 538-3669 — never invent one.
- Model identifier ONLY in chat — never in commits, MR titles/bodies, code
  comments, or any repo artifact. Commit trailer: the Claude-Session line only.
- Local baseline (run before + after changes; must stay green):
    cd opspilot
    python3 -m venv .venv && .venv/bin/pip install -r requirements.txt httpx
    export ENV=development COOKIE_SECURE=false \
      SECRET_KEY=dev_$(openssl rand -hex 24) \
      AGENT_ENROLL_SECRET=dev_$(openssl rand -hex 24) \
      BOOTSTRAP_ADMIN_EMAIL=admin@bvtech.org BOOTSTRAP_ADMIN_PASSWORD='ChooseOne123!'
    DATABASE_URL=sqlite:///./ci.db alembic upgrade head
    DATABASE_URL=sqlite:///./smoke.db python -X faulthandler scripts/smoke_test.py

Start by reading the plan doc, then confirm the Phase 1 scope back to me and
begin with fix #1 (branded_pdf -> branding). Extend the smoke suite as you go.
```
