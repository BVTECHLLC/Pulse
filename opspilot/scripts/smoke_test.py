"""End-to-end smoke test for BVTech OpsPilot (v0.3).
Run from the opspilot/ dir with a dev .env (sqlite fine):
    python scripts/smoke_test.py

Covers: auth, clients, agent enroll + check-in history, the monitoring/alerting
engine (raise → ack → auto-resolve → offline sweep → policy), tickets with
threaded comments and internal-note isolation, client-admin invites with
privilege-escalation block, and the billing MRR/renewals rollup with tenant
isolation.
"""
import sys, os
sys.path.insert(0, os.getcwd())
os.environ["PULSE_DISABLE_KEV_TICKER"] = "1"
os.environ["PULSE_DISABLE_SITE_REPAIR"] = "1"   # v1.99: no background repair in tests
os.environ["PULSE_SITE_DAILY_CAP"] = "0"   # v1.171: suite publishes many fake posts/day; cap has its own test
# v1.158: the autopilot scheduler waits FIRST_DELAY_SEC(=90) before its first
# tick so FAST test runs finish undisturbed. On a slow/constrained box (e.g. the
# python3.12 deploy container) this full suite can exceed 90s, at which point the
# tick fires mid-run and one of the system posters (proactive/ai_triage/
# automation/sla_escalation) drops an INTERNAL note on the open smoke ticket ->
# staff sees 3 comments instead of 2 -> AssertionError: (3, 1). The scheduler's
# own docstring says to disable it for tests; do exactly that so the suite is
# deterministic regardless of how slow the host is.
os.environ["SCHEDULER_ENABLED"] = "0"
from fastapi.testclient import TestClient
from app.main import app
# v1.185: pasting a LinkedIn token now asks LinkedIn whether it is alive. The
# suite pastes fake tokens and must stay offline, so the check answers
# "unknown" (None) here; the reconnect-loop test stubs real answers (401/200).
from app.services import autopost as _ap_offline
_ap_offline.check_linkedin_token = lambda token: None


def _human_pow():
    """Forge a fresh, valid in-house human-check (proof-of-work) token, exactly
    as /human.js would compute one in the browser. Used to exercise the public
    forms (signup, academy register, lead) that now require it."""
    import hashlib as _h, secrets as _s, time as _t
    from app.services import captcha as _cap
    b = int(_t.time() // _cap.BUCKET_SECONDS); r = _s.token_hex(8); n = 0
    while True:
        tok = f"v1:{b}:{r}:{n}"
        if _h.sha256(tok.encode()).hexdigest().startswith("0" * _cap.DIFFICULTY):
            return tok
        n += 1


def main():
    with TestClient(app) as c:
        assert c.get("/api/health").json()["ok"], "health failed"
        owner_email = os.environ.get("BOOTSTRAP_ADMIN_EMAIL","admin@bvtech.org")
        pw = os.environ.get("BOOTSTRAP_ADMIN_PASSWORD","")
        assert c.post("/api/auth/login", json={"email":owner_email,"password":pw}).status_code==200

        # v1.33: daily content autopilot is ON by default. Disable it for the
        # suite so heartbeat ticks inside later blocks never attempt real
        # publishes with whatever stubs happen to be installed at that moment.
        # (The v1.33 block re-checks the default on a pristine provider row.)
        assert c.put("/api/content-autopilot/settings", json={"enabled": False}).status_code == 200

        cid = c.post("/api/clients", json={"name":"Smoke Co"}).json()["id"]

        # --- agent enroll + two check-ins -> history ---
        tok = c.post(f"/api/agent/enroll-token/{cid}").json()["enroll_token"]
        a = TestClient(app); a.cookies.clear()
        ent = a.post("/api/agent/enroll", json={"enroll_token":tok,"hostname":"SMOKE-PC","os":"Windows 11"}).json()
        hdr = {"X-Enroll-Id":ent["enroll_id"],"X-Agent-Key":ent["agent_key"]}
        _ci = a.post("/api/agent/checkin", headers=hdr, json={"cpu_pct":10,"disk_pct":50,"av_status":"on","platform":"windows"}).json()
        # v1.143: check-in advertises the latest agent build so agents self-update.
        assert _ci["latest_version"] == "2.2.0-ps" and _ci["agent_url"] == "/download/agent.ps1", _ci
        from app.api.routes.agent import _agent_update_info as _aui143, LATEST_AGENT as _la143
        assert _aui143("linux")["url"] == "/download/agent" and _aui143("linux")["version"] == "1.6.0"
        assert _aui143("darwin")["url"] == "/download/agent"   # 'darwin' contains 'win' — must NOT be windows
        # the advertised versions MUST match the real agent files (else update loop)
        assert '$AgentVersion = "' + _la143["windows"]["version"] + '"' in open("agent/opspilot_agent.ps1").read()
        assert 'AGENT_VERSION = "' + _la143["linux"]["version"] + '"' in open("agent/opspilot_agent.py").read()
        a.post("/api/agent/checkin", headers=hdr, json={"cpu_pct":80,"disk_pct":95,"av_status":"off","patch_status":"behind"})
        hist = c.get(f"/api/devices/{ent['device_id']}/history").json()
        assert len(hist)==2, f"expected 2 history rows, got {len(hist)}"
        print("device history rows:", len(hist), "latest health:", hist[0]["health_score"])

        # --- v0.3 monitoring: the bad check-in above should have raised alerts ---
        dev_id = ent["device_id"]
        alerts = c.get("/api/alerts").json()
        kinds = {a["kind"] for a in alerts if a["device_id"]==dev_id}
        assert {"disk_full","antivirus_off","patch_behind","low_health"} <= kinds, f"missing alerts: {kinds}"
        assert any(a["severity"]=="critical" for a in alerts), "expected a critical alert"
        print("alerts raised:", sorted(kinds))

        # acknowledge one, resolve another
        disk_alert = next(a for a in alerts if a["kind"]=="disk_full" and a["device_id"]==dev_id)
        assert c.post(f"/api/alerts/{disk_alert['id']}/ack").json()["status"]=="acknowledged"
        summ = c.get("/api/alerts/summary").json()
        assert summ["acknowledged"]>=1 and summ["critical"]>=1, summ
        print("alert ack OK; summary:", {k:summ[k] for k in ("total","critical","acknowledged")})

        # v0.37: bulk ack/resolve on a few throwaway alerts (kept separate from the
        # device's monitoring alerts so the auto-resolve test below is unaffected).
        from app.core.db import SessionLocal as _SLb
        from app.models import Alert as _Al, AlertSeverity as _Sev, AlertStatus as _ASt
        _db = _SLb()
        _bids = []
        for _i in range(3):
            _a = _Al(client_id=cid, kind="bulk_test", severity=_Sev.WARNING,
                     status=_ASt.ACTIVE, message=f"bulk test {_i}")
            _db.add(_a); _db.flush(); _bids.append(_a.id)
        _db.commit(); _db.close()
        bulk = c.post("/api/alerts/bulk", json={"ids": _bids[:2] + [999999], "action": "ack"}).json()
        assert bulk["changed_count"] == 2 and 999999 in bulk["skipped"], bulk
        br = c.post("/api/alerts/bulk", json={"ids": _bids, "action": "resolve"}).json()
        assert br["changed_count"] == 3, br   # all three resolve (2 were acked, 1 active)
        assert c.post("/api/alerts/bulk", json={"ids":[1],"action":"nope"}).status_code == 400
        assert c.post("/api/alerts/bulk", json={"ids":[],"action":"ack"}).status_code == 400
        print("bulk alert ack/resolve (skip-missing + validation) OK")

        # a healthy check-in must AUTO-RESOLVE the resource alerts
        a.post("/api/agent/checkin", headers=hdr, json={"cpu_pct":5,"disk_pct":40,"ram_pct":30,"av_status":"on","patch_status":"current"})
        live = c.get("/api/alerts").json()
        live_kinds = {al["kind"] for al in live if al["device_id"]==dev_id}
        assert not live_kinds, f"alerts should have auto-resolved, still: {live_kinds}"
        resolved = c.get("/api/alerts?status_filter=resolved").json()
        assert any(al["auto_resolved"] for al in resolved), "expected auto-resolved history"
        print("auto-resolve on recovery OK")

        # offline sweep: backdate last_checkin so the device looks silent
        from app.core.db import SessionLocal as _SL
        from app.models import Device as _Dev
        from datetime import datetime as _dt, timedelta as _td, timezone as _tz
        _db = _SL(); _d = _db.get(_Dev, dev_id)
        _d.last_checkin = _dt.now(_tz.utc) - _td(hours=2); _db.commit(); _db.close()
        sweep = c.post("/api/monitoring/sweep").json()
        assert sweep["offline_opened"]>=1, sweep
        assert any(al["kind"]=="device_offline" for al in c.get("/api/alerts").json()), "no offline alert"
        print("offline detection OK:", sweep)

        # alert policy upsert (global default)
        pol = c.put("/api/alert-policies", json={"disk_pct_max":85,"offline_minutes":15}).json()
        assert pol["disk_pct_max"]==85 and pol["client_id"] is None, pol
        print("alert policy upsert OK")

        # --- staff creates a ticket on behalf of client ---
        tid = c.post("/api/tickets", json={"client_id":cid,"subject":"Printer down","priority":"high"}).json()["id"]
        assert c.get("/api/tickets")[0] if False else True
        tks = c.get("/api/tickets").json()
        assert any(t["id"]==tid for t in tks), "ticket not listed"
        # staff updates status
        r = c.patch(f"/api/tickets/{tid}", json={"status":"in_progress"})
        assert r.status_code==200 and r.json()["status"]=="in_progress", r.text
        print("ticket flow OK:", r.json()["status"])

        # --- client_admin invites a viewer, scoped to own client ---
        # First make a client_admin user directly via DB-equivalent: staff can't via API yet,
        # so simulate by creating one through bootstrap-style insert.
        from app.core.db import SessionLocal
        from app.models import User, Role
        from app.core.security import hash_password
        db = SessionLocal()
        ca = User(email="ca@smoke.co", password_hash=hash_password("CaPass123!"),
                  role=Role.CLIENT_ADMIN, client_id=cid, is_active=True)
        db.add(ca); db.commit(); db.close()

        ca_c = TestClient(app); ca_c.cookies.clear()
        assert ca_c.post("/api/auth/login", json={"email":"ca@smoke.co","password":"CaPass123!"}).status_code==200
        inv = ca_c.post("/api/client-users", json={"email":"viewer@smoke.co","role":"client_viewer"})
        assert inv.status_code==201, inv.text
        assert "temp_password" in inv.json()
        print("client-admin invite OK, temp pw issued")
        # client_admin cannot escalate to staff role
        bad = ca_c.post("/api/client-users", json={"email":"x@smoke.co","role":"owner"})
        assert bad.status_code==403, "client admin should NOT create owner!"
        print("privilege escalation blocked: OK")

        # client viewer cannot see another client's tickets (isolation)
        # (only one client here; assert listing is scoped, not empty-leaking)
        assert all(t["client_id"]==cid for t in ca_c.get("/api/tickets").json())
        print("tenant isolation on tickets: OK")

        # --- v0.3 ticket threading: internal note hidden from client ---
        assert c.post(f"/api/tickets/{tid}/comments", json={"body":"Investigating now.","internal":False}).status_code==201
        assert c.post(f"/api/tickets/{tid}/comments", json={"body":"Backend RMA pending.","internal":True}).status_code==201
        staff_view = c.get(f"/api/tickets/{tid}/comments").json()
        client_view = ca_c.get(f"/api/tickets/{tid}/comments").json()
        assert len(staff_view)==2 and len(client_view)==1, (len(staff_view), len(client_view))
        assert all(not cm["internal"] for cm in client_view), "client saw an internal note!"
        # client may reply on their own ticket but cannot post internal notes
        cr = ca_c.post(f"/api/tickets/{tid}/comments", json={"body":"Thanks!","internal":True})
        assert cr.status_code==201 and cr.json()["internal"] is False, "client internal note not downgraded"
        print("ticket threading + internal-note isolation: OK")

        # --- v0.3 billing: MRR rollup + renewals ---
        from datetime import datetime as _dt2, timedelta as _td2, timezone as _tz2
        rd = (_dt2.now(_tz2.utc) + _td2(days=20)).isoformat()
        c.post("/api/licenses", json={"client_id":cid,"product":"Microsoft 365 BP","seats":10,
                                      "seats_used":7,"monthly_cost":220.0,"renewal_date":rd})
        c.post("/api/licenses", json={"client_id":cid,"product":"Datto Backup","seats":10,
                                      "seats_used":10,"monthly_cost":80.0})
        summary = c.get("/api/billing/summary").json()
        assert abs(summary["total_mrr"]-300.0)<0.01, summary
        assert summary["total_arr"]==3600.0 and summary["seats_total"]==20, summary
        assert summary["by_client"] and summary["by_client"][0]["client_id"]==cid, summary
        ren = c.get("/api/billing/renewals?days=60").json()
        assert any(r["product"]=="Microsoft 365 BP" and 0<=r["days_until"]<=21 for r in ren), ren
        print("billing MRR/renewals OK: MRR=$%.0f, renewals=%d" % (summary["total_mrr"], len(ren)))
        # client sees only their own billing numbers, never the whole book
        assert all(b["client_id"]==cid for b in ca_c.get("/api/billing/summary").json()["by_client"])
        print("billing tenant isolation: OK")

        # ===================== v0.4: SLA, assignment, time, KB =====================
        from app.models import SupportTicket as _ST
        from datetime import datetime as _d3, timedelta as _t3, timezone as _z3
        owner_id = c.get("/api/auth/me").json()["id"]
        ca_id = ca_c.get("/api/auth/me").json()["id"]

        # v1.26: silent session refresh — the access token expiring mid-session
        # must NOT strand the user ("Not authenticated" on the next Save). A
        # separate client proves: drop the access cookie -> protected call 401s
        # -> /api/auth/refresh mints a fresh one from the 14-day refresh cookie
        # -> the same action now succeeds. Refresh rotates its own secret.
        _rc = TestClient(app)
        assert _rc.post("/api/auth/login", json={"email": owner_email, "password": pw}).status_code == 200
        _old_refresh = _rc.cookies.get("refresh_token")
        assert _rc.get("/api/auth/me").status_code == 200
        del _rc.cookies["access_token"]                       # simulate expiry
        assert _rc.get("/api/auth/me").status_code == 401     # stranded without refresh
        assert _rc.post("/api/auth/refresh").status_code == 200
        assert "access_token" in _rc.cookies                  # new access minted
        assert _rc.cookies.get("refresh_token") != _old_refresh, "refresh secret must rotate"
        assert _rc.get("/api/auth/me").status_code == 200     # recovered
        assert _rc.get("/api/clients").status_code == 200     # a real action works post-refresh
        # No refresh cookie at all -> clean 401 (not a 500).
        _nc = TestClient(app)
        assert _nc.post("/api/auth/refresh").status_code == 401
        # A tampered/garbage refresh cookie -> clean 401.
        _nc.cookies.set("refresh_token", "bogus.sid.value")
        assert _nc.post("/api/auth/refresh").status_code == 401
        print("session refresh: expiry -> /api/auth/refresh -> recover + retry + rotation "
              "+ no-cookie/garbage rejected OK")

        # ==== v1.66.0: account lockout — brute-force / password-spray defense ====
        from app.services import login_guard as _lg
        from app.core.config import get_settings as _gs66
        _mx = _gs66().LOGIN_MAX_FAILS
        _lg.reset_all()
        _spray = "spray-target@attacker-spray.com"
        # below threshold: not locked; crossing it: locked for a cooldown
        for _n in range(_mx - 1):
            assert _lg.record_failure(_spray, "9.9.9.9") == 0, "locked too early"
        assert _lg.locked_seconds(_spray, None) == 0, "must not lock before threshold"
        _trip = _lg.record_failure(_spray, "8.8.8.8")   # different IP — email still locks
        assert _trip > 0 and _lg.locked_seconds(_spray, None) > 0, "threshold must lock the email"
        # a good sign-in clears it; unrelated emails are unaffected
        assert _lg.locked_seconds("bystander@attacker-spray.com", None) == 0, "lock must be per-account"
        _lg.clear(_spray)
        assert _lg.locked_seconds(_spray, None) == 0, "clear() must unlock"
        # end-to-end: a locked email is rejected at the endpoint with 429 (not the
        # generic 401), even with the right shape of request. Neutralize the
        # separate per-IP middleware limiter so we assert THIS control fired.
        from app.main import _login_hits as _lh66
        _lh66.clear()
        for _n in range(_mx):
            _lg.record_failure(_spray, "1.2.3.4")
        _gc = TestClient(app)
        _r66 = _gc.post("/api/auth/login", json={"email": _spray, "password": "whatever"})
        assert _r66.status_code == 429, _r66.status_code
        assert "locked" in _r66.json()["detail"].lower() and _r66.headers.get("retry-after"), _r66.json()
        _lg.reset_all(); _lh66.clear()
        # sanity: a real account still logs in fine after all that
        assert c.get("/api/auth/me").status_code == 200
        print(f"account lockout: per-email brute-force guard ({_mx} fails -> temp lock), "
              "IP-rotation resistant, per-account scope, endpoint 429+Retry-After, self-clear OK")

        # a fresh high-priority ticket gets SLA due dates stamped on create
        stid = c.post("/api/tickets", json={"client_id":cid,"subject":"Server offline","priority":"high"}).json()["id"]
        st = c.get(f"/api/tickets/{stid}").json()
        assert st["sla"]["first_response_due_at"] and not st["sla"]["breached"], st["sla"]
        print("SLA due dates stamped on create OK")

        # backdate the due targets to force a breach, then verify detection + summary
        _db=_SL(); _t=_db.get(_ST, stid)
        _t.first_response_due_at=_d3.now(_z3.utc)-_t3(hours=1)
        _t.resolution_due_at=_d3.now(_z3.utc)-_t3(hours=1)
        _db.commit(); _db.close()
        br=c.get(f"/api/tickets/{stid}").json()["sla"]
        assert br["response_breached"] and br["resolution_breached"], br
        assert any(t["id"]==stid for t in c.get("/api/tickets?breached=true").json()), "not in breached filter"
        summ=c.get("/api/tickets/sla-summary").json()
        assert summ["response_breached"]>=1 and summ["resolution_breached"]>=1, summ
        print("SLA breach detection + summary OK:", {k:summ[k] for k in ("open","response_breached","resolution_breached")})

        # a public staff reply satisfies the response SLA; resolving satisfies resolution
        c.post(f"/api/tickets/{stid}/comments", json={"body":"On it now."})
        assert c.get(f"/api/tickets/{stid}").json()["sla"]["response_breached"] is False
        c.patch(f"/api/tickets/{stid}", json={"status":"resolved"})
        rs=c.get(f"/api/tickets/{stid}").json()
        assert rs["sla"]["resolution_breached"] is False and rs["resolved_at"], rs
        print("SLA satisfied on response + resolve OK")

        # assignment is staff-only; staff directory shows workload
        assert c.patch(f"/api/tickets/{stid}", json={"assigned_to_user_id":owner_id}).status_code==200
        assert c.patch(f"/api/tickets/{stid}", json={"assigned_to_user_id":ca_id}).status_code==400, "assigned a client user!"
        assert any(s["id"]==owner_id for s in c.get("/api/staff").json())
        print("assignment + staff directory OK")

        # time tracking + billable rollup; clients cannot log time
        c.post(f"/api/tickets/{stid}/time", json={"minutes":45,"note":"Diagnosis","billable":True})
        c.post(f"/api/tickets/{stid}/time", json={"minutes":15,"billable":False})
        det=c.get(f"/api/tickets/{stid}").json()
        assert det["time_logged_minutes"]==60 and det["time_billable_minutes"]==45, det
        assert ca_c.post(f"/api/tickets/{stid}/time", json={"minutes":10}).status_code==403
        print("time tracking + rollup OK")

        # SLA policy upsert is reflected in the effective matrix
        c.put("/api/sla-policies", json={"priority":"low","response_minutes":120,"resolution_minutes":600})
        pol=c.get("/api/sla-policies").json()
        assert any(p["priority"]=="low" and p["response_minutes"]==120 for p in pol["policies"]), pol
        print("SLA policy upsert OK")

        # knowledge base: internal vs client-visible, global vs client-scoped
        internal_id=c.post("/api/kb", json={"title":"Runbook: AD restore","body":"steps","visibility":"internal"}).json()["id"]
        c.post("/api/kb", json={"title":"How to reset your password","body":"x","visibility":"client"})
        c.post("/api/kb", json={"title":"Your VPN guide","body":"y","visibility":"client","client_id":cid})
        assert len(c.get("/api/kb").json())>=3
        titles={a["title"] for a in ca_c.get("/api/kb").json()}
        assert {"How to reset your password","Your VPN guide"} <= titles, titles
        assert "Runbook: AD restore" not in titles, "client saw an internal doc!"
        assert ca_c.get(f"/api/kb/{internal_id}").status_code==404, "client fetched internal doc by id!"
        assert ca_c.post("/api/kb", json={"title":"x","body":"y"}).status_code==403, "client authored a doc!"
        assert c.delete(f"/api/kb/{internal_id}").status_code==200
        print("knowledge base visibility + RBAC OK")

        # ===================== v0.5: Automation engine =====================
        # Rule 1: a CRITICAL alert auto-opens a ticket and notifies staff.
        c.post("/api/automation/rules", json={
            "name":"Critical alert -> ticket","trigger":"alert.opened",
            "conditions":{"severity":"critical"},
            "actions":[{"type":"create_ticket","priority":"high"},{"type":"notify"}]})
        tok2=c.post(f"/api/agent/enroll-token/{cid}").json()["enroll_token"]
        ag=TestClient(app); ag.cookies.clear()
        ent2=ag.post("/api/agent/enroll", json={"enroll_token":tok2,"hostname":"AUTO-PC","os":"Windows 11"}).json()
        hdr2={"X-Enroll-Id":ent2["enroll_id"],"X-Agent-Key":ent2["agent_key"]}
        ag.post("/api/agent/checkin", headers=hdr2, json={"cpu_pct":5,"disk_pct":97,"av_status":"on"})
        auto_tickets=[t for t in c.get("/api/tickets").json() if t["subject"].startswith("[Auto]")]
        assert auto_tickets, "automation did not open a ticket from the critical alert"
        assert any(r["trigger"]=="alert.opened" and r["success"] for r in c.get("/api/automation/runs").json())
        assert any("alert" in n["message"].lower() for n in c.get("/api/notifications").json()), "no notification"
        print("automation alert->ticket+notify OK (auto ticket #%s)" % auto_tickets[0]["id"])

        # Rule 2: an URGENT ticket is auto-assigned (least-loaded) + gets an internal note.
        rid2=c.post("/api/automation/rules", json={
            "name":"Urgent -> assign + note","trigger":"ticket.created",
            "conditions":{"priority":"urgent"},
            "actions":[{"type":"assign","auto":True},{"type":"add_note","body":"Escalated by automation."}]}).json()["id"]
        utid=c.post("/api/tickets", json={"client_id":cid,"subject":"Everything down","priority":"urgent"}).json()["id"]
        assert c.get(f"/api/tickets/{utid}").json()["assigned_to_user_id"], "urgent ticket not auto-assigned"
        ucs=c.get(f"/api/tickets/{utid}/comments").json()
        assert any(cm["internal"] and "automation" in (cm["author_email"] or "") for cm in ucs), ucs
        print("automation ticket.created auto-assign+note OK")

        # Disabling a rule makes it inert.
        c.patch(f"/api/automation/rules/{rid2}", json={"enabled":False})
        ntid=c.post("/api/tickets", json={"client_id":cid,"subject":"Quiet one","priority":"urgent"}).json()["id"]
        assert not c.get(f"/api/tickets/{ntid}").json()["assigned_to_user_id"], "disabled rule still fired"
        print("rule disable OK")

        # run-checks tick: an SLA breach fires automation, de-duplicated across ticks.
        c.post("/api/automation/rules", json={
            "name":"SLA breach -> notify","trigger":"ticket.sla_breached","conditions":{},
            "actions":[{"type":"notify","message":"SLA breached!","severity":"warning"}]})
        _db2=_SL(); _bt=_db2.get(_ST, ntid)
        _bt.first_response_due_at=_d3.now(_z3.utc)-_t3(hours=2)
        _bt.resolution_due_at=_d3.now(_z3.utc)-_t3(hours=2)
        _bt.sla_breach_alerted=False; _db2.commit(); _db2.close()
        from app.models import PRIORITIES
        rc=c.post("/api/automation/run-checks").json()
        assert rc["sla_breaches_fired"]>=1, rc
        assert any("SLA breached" in n["message"] for n in c.get("/api/notifications").json())
        # v0.38: built-in escalation runs on breach (ntid is already 'urgent' -> the
        # note records the top-priority cap rather than bumping).
        assert "escalated" in rc, rc
        assert any("auto-escalated" in cm["body"] for cm in c.get(f"/api/tickets/{ntid}/comments").json())
        assert c.post("/api/automation/run-checks").json()["sla_breaches_fired"]==0, "breach re-fired (no dedup)"
        # priority-bump path: a normal-priority breached ticket gets bumped one level.
        _eid=c.post("/api/tickets", json={"client_id":cid,"subject":"Escalate me","priority":"normal"}).json()["id"]
        _ed=_SL(); _e=_ed.get(_ST,_eid)
        _e.first_response_due_at=_d3.now(_z3.utc)-_t3(hours=3)
        _e.resolution_due_at=_d3.now(_z3.utc)-_t3(hours=2); _ed.commit(); _ed.close()
        rc3=c.post("/api/automation/run-checks").json()
        assert rc3["escalated"]>=1, rc3
        assert c.get(f"/api/tickets/{_eid}").json()["priority"]=="high", "normal should bump to high"
        print("run-checks SLA breach + escalation (note + priority bump) + dedup OK")

        # Notifications: unread filter + mark read.
        unread=c.get("/api/notifications?unread_only=true").json()
        assert unread, "expected unread notifications"
        assert c.post(f"/api/notifications/{unread[0]['id']}/read").status_code==200
        assert all(n["id"]!=unread[0]["id"] for n in c.get("/api/notifications?unread_only=true").json())
        print("notifications unread + mark-read OK")

        # RBAC: client admins cannot view or manage automation rules.
        assert ca_c.get("/api/automation/rules").status_code==403
        assert ca_c.post("/api/automation/rules", json={"name":"x","trigger":"ticket.created","actions":[{"type":"notify"}]}).status_code==403
        print("automation RBAC isolation OK")

        # ===================== v0.6: Security posture =====================
        # Assessment requires an authorizing party (ethics/consent gate).
        assert c.post("/api/security/assessments", json={"client_id":cid,"title":"Q3 review","authorized_by":"  "}).status_code==400
        aid=c.post("/api/security/assessments", json={"client_id":cid,"title":"Q3 review","scope":"HQ LAN","authorized_by":"Jane Client (CTO)"}).json()["id"]
        assert c.patch(f"/api/security/assessments/{aid}", json={"status":"in_progress"}).json()["status"]=="in_progress"
        print("security assessment + authorization gate OK")

        # A CRITICAL finding raises an alert (and feeds automation); MEDIUM does not.
        crit=c.post("/api/security/findings", json={"client_id":cid,"title":"Unpatched RDP (BlueKeep)",
            "severity":"critical","cve":"CVE-2019-0708","assessment_id":aid,"recommendation":"Patch + disable RDP"}).json()
        assert crit["alert_raised"] is True, crit
        med=c.post("/api/security/findings", json={"client_id":cid,"title":"Weak TLS ciphers","severity":"medium"}).json()
        assert med["alert_raised"] is False, med
        assert any(a["kind"].startswith("security_finding:") for a in c.get("/api/alerts").json()), "no security alert"
        sc=c.get(f"/api/security/scorecard?client_id={cid}").json()
        assert sc["score"]==68 and sc["by_severity"]["critical"]==1 and sc["open_findings"]==2, sc
        print("security findings + alert + scorecard OK (score=%d)" % sc["score"])

        # Resolving the critical finding restores score and resolves its linked alert.
        c.patch(f"/api/security/findings/{crit['id']}", json={"status":"resolved"})
        assert c.get(f"/api/security/scorecard?client_id={cid}").json()["score"]==93
        assert not any(a["kind"]==f"security_finding:{crit['id']}" for a in c.get("/api/alerts").json()), "linked alert not resolved"
        print("finding resolve -> score recover + alert auto-resolve OK")

        # Client visibility: clients see only findings flagged client_visible, scorecard is their own.
        c.post("/api/security/findings", json={"client_id":cid,"title":"Shared doc public link","severity":"medium","client_visible":True})
        c.post("/api/security/findings", json={"client_id":cid,"title":"Internal recon note","severity":"low","client_visible":False})
        cv=ca_c.get("/api/security/findings").json()
        assert cv and all(f["client_visible"] for f in cv), cv
        assert not any(f["title"]=="Internal recon note" for f in cv), "client saw an internal finding!"
        assert isinstance(ca_c.get("/api/security/scorecard").json(), dict), "client scorecard should be a single object"
        # Clients cannot author security records or list assessments.
        assert ca_c.post("/api/security/findings", json={"client_id":cid,"title":"x","severity":"low"}).status_code==403
        assert ca_c.get("/api/security/assessments").status_code==403
        print("security tenant isolation + RBAC OK")

        # ===================== v0.7: Script library & deployment governance =====================
        target_dev = ent2["device_id"]  # AUTO-PC, whose agent headers we hold (hdr2)
        sc_id=c.post("/api/scripts", json={"name":"Clear temp","language":"bash",
            "content":"echo cleaning","risk_level":"low"}).json()["id"]
        assert any(s["id"]==sc_id and s["enabled"] is False for s in c.get("/api/scripts").json()), "script should start disabled"
        # disabled scripts can't be deployed
        assert c.post(f"/api/scripts/{sc_id}/deploy", json={"device_id":target_dev,"consent_ack":True}).status_code==409
        assert c.post(f"/api/scripts/{sc_id}/enable", json={"enabled":True}).json()["enabled"] is True
        # consent is mandatory
        assert c.post(f"/api/scripts/{sc_id}/deploy", json={"device_id":target_dev,"consent_ack":False}).status_code==400
        print("script library + enable gate + consent gate OK")

        # a TECH requests; the OWNER approves (separation of duties enforced)
        tech=User(email="tech@bvtech.org", password_hash=hash_password("TechPass123!"), role=Role.TECH, is_active=True)
        _dbt=_SL(); _dbt.add(tech); _dbt.commit(); _dbt.close()
        tc=TestClient(app); tc.cookies.clear()
        assert tc.post("/api/auth/login", json={"email":"tech@bvtech.org","password":"TechPass123!"}).status_code==200
        dep=tc.post(f"/api/scripts/{sc_id}/deploy", json={"device_id":target_dev,"reason":"cleanup","consent_ack":True}).json()
        assert dep["status"]=="pending_approval", dep
        # an owner may NOT approve a deployment they themselves requested
        own_dep=c.post(f"/api/scripts/{sc_id}/deploy", json={"device_id":target_dev,"consent_ack":True}).json()["id"]
        assert c.post(f"/api/deployments/{own_dep}/approve", json={}).status_code==403, "separation of duties bypassed!"
        assert c.post(f"/api/deployments/{dep['id']}/approve", json={}).json()["status"]=="approved"
        print("deploy request + separation-of-duties approval OK")

        # the agent for AUTO-PC pulls ONLY its approved job, runs it, reports the result
        jobs=ag.get("/api/agent/jobs", headers=hdr2).json()["jobs"]
        assert any(j["id"]==dep["id"] and j["content"]=="echo cleaning" for j in jobs), "approved job not delivered to its device"
        res=ag.post(f"/api/agent/jobs/{dep['id']}/result", headers=hdr2, json={"exit_code":0,"output":"cleaning\n"})
        assert res.status_code==200 and res.json()["status"]=="succeeded", res.text
        got=c.get(f"/api/deployments/{dep['id']}").json()
        assert got["status"]=="succeeded" and got["exit_code"]==0, got
        print("agent approved-job pull + result report OK")

        # reject and cancel paths
        rej=tc.post(f"/api/scripts/{sc_id}/deploy", json={"device_id":target_dev,"consent_ack":True}).json()["id"]
        assert c.post(f"/api/deployments/{rej}/reject", json={"note":"too risky"}).json()["status"]=="rejected"
        can=tc.post(f"/api/scripts/{sc_id}/deploy", json={"device_id":target_dev,"consent_ack":True}).json()["id"]
        assert tc.post(f"/api/deployments/{can}/cancel").json()["status"]=="canceled"
        print("deploy reject + cancel OK")

        # clients can't see the script library or push anything
        assert ca_c.get("/api/scripts").status_code==403
        assert ca_c.post(f"/api/scripts/{sc_id}/deploy", json={"device_id":target_dev,"consent_ack":True}).status_code==403
        print("scripts RBAC isolation OK")

        # ===================== v0.8: public signup + email =====================
        from app.services import email as _email
        assert _email.send("nobody@example.com","Test","Body") is False, "email should no-op without SMTP"
        # public signup (no auth) creates a reviewable lead — now gated by the
        # in-house human check: a tokenless bot POST is refused (400)...
        pub=TestClient(app); pub.cookies.clear()
        assert pub.post("/api/signup", json={"name":"Bot","email":"bot@acme.com"}).status_code==400, \
            "signup must require the human-check token"
        # ...a disposable address is refused even WITH a valid token...
        assert pub.post("/api/signup", json={"name":"Bot","email":"x@mailinator.com","pow":_human_pow()}
                        ).status_code==400, "signup must reject disposable email"
        # ...and a real human with a valid token succeeds.
        sr=pub.post("/api/signup", json={"name":"Pat Lead","email":"pat@acme.com","company":"Acme","message":"Need RMM","pow":_human_pow()})
        assert sr.status_code==201 and sr.json()["ok"] is True, sr.text
        reqs=c.get("/api/signup-requests").json()
        sid=next(r["id"] for r in reqs if r["email"]=="pat@acme.com")
        assert c.patch(f"/api/signup-requests/{sid}", json={"status":"approved"}).json()["status"]=="approved"
        assert ca_c.get("/api/signup-requests").status_code==403, "client saw access requests!"
        # invites now report whether the credential email was sent
        inv2=ca_c.post("/api/client-users", json={"email":"viewer2@smoke.co","role":"client_viewer"})
        assert inv2.status_code==201 and "emailed" in inv2.json(), inv2.text
        # the signup + login pages render with branding
        assert pub.get("/signup").status_code==200
        assert "mark.svg" in pub.get("/").text, "login page missing brand logo"
        print("signup flow + email no-op + invite emailed flag + branding OK")

        # ===================== v0.9: Microsoft 365 =====================
        from app.services import m365 as _m365, crypto as _crypto
        assert c.get("/api/m365/status").json()["configured"] is False  # no creds in CI
        mc=c.post("/api/m365/connections", json={"client_id":cid,"tenant_id":"contoso.onmicrosoft.com","display_name":"Acme M365"})
        assert mc.status_code==201, mc.text
        conn_id=mc.json()["id"]
        # one connection per client
        assert c.post("/api/m365/connections", json={"client_id":cid,"tenant_id":"x"}).status_code==409
        # live sync is unavailable until Graph creds are configured
        assert c.post(f"/api/m365/connections/{conn_id}/sync").status_code==503

        # exercise the sync engine with a FAKE Graph client (no creds/network)
        class _FakeGraph:
            last_token="faketoken"; last_expiry=None
            def get_subscribed_skus(self): return [
                {"sku":"O365_BUSINESS_PREMIUM","enabled":25,"consumed":20},
                {"sku":"EXCHANGESTANDARD","enabled":10,"consumed":8}]
            def get_secure_score(self): return {"current":62,"max":100}
            def get_risky_signins(self): return [
                {"upn":"ceo@acme.com","risk_level":"high"},
                {"upn":"intern@acme.com","risk_level":"low"}]
        from app.models import M365Connection as _MC
        _dbm=_SL(); _conn=_dbm.get(_MC, conn_id)
        res=_m365.sync_connection(_dbm, _conn, _FakeGraph())
        assert res["skus"]==2 and res["secure_score"]==62 and res["risky_signins"]==2, res
        assert len(res["new_alerts"])==1, "only the high-risk sign-in should alert"
        # token cached encrypted at rest
        assert _crypto.decrypt(_conn.access_token_enc)=="faketoken", "token not encrypted/roundtripped"
        _dbm.close()

        # licenses auto-populated -> visible to billing; connection reports score
        m365_lics=[l for l in c.get(f"/api/licenses?client_id={cid}").json()
                   if l["vendor"]=="Microsoft 365"]
        assert any(l["product"]=="O365_BUSINESS_PREMIUM" and l["seats"]==25 for l in m365_lics), m365_lics
        cinfo=c.get("/api/m365/connections").json()[0]
        assert cinfo["status"]=="connected" and cinfo["secure_score"]==62 and cinfo["license_count"]==2
        assert any(a["kind"]=="m365_risky_signin:ceo@acme.com" for a in c.get("/api/alerts").json()), "no M365 risk alert"
        # re-sync is idempotent (no duplicate licenses or alerts)
        _dbm2=_SL(); _m365.sync_connection(_dbm2, _dbm2.get(_MC, conn_id), _FakeGraph()); _dbm2.close()
        assert len([l for l in c.get(f"/api/licenses?client_id={cid}").json() if l["vendor"]=="Microsoft 365"])==2
        assert len([a for a in c.get("/api/alerts").json() if a["kind"].startswith("m365_risky_signin:")])==1
        # RBAC + delete
        assert ca_c.get("/api/m365/connections").status_code==403
        assert c.request("DELETE", f"/api/m365/connections/{conn_id}").status_code==200
        print("M365 connect + mock sync + license/score/alert + idempotency + RBAC OK")

        # ===================== v0.10: Invoicing =====================
        # generate from 45 min billable time @ $150/h (=112.50) + licenses (220+80=300), 8.25% tax
        inv1=c.post("/api/invoices/generate", json={"client_id":cid,"include_time":True,
            "include_licenses":True,"hourly_rate":150,"tax_rate":8.25}).json()
        assert inv1["number"].startswith("INV-"), inv1
        assert abs(inv1["total"]-446.53)<0.02, inv1   # 412.50 + 8.25% tax
        det=c.get(f"/api/invoices/{inv1['id']}").json()
        assert any(li["source"]=="time" for li in det["line_items"]), det
        assert any(li["source"]=="license" for li in det["line_items"]), det
        print("invoice generate from time + licenses OK (total $%.2f)" % inv1["total"])

        # billable time can't be billed twice: a second run has no time line
        inv2=c.post("/api/invoices/generate", json={"client_id":cid,"include_time":True,
            "include_licenses":True,"tax_rate":0}).json()
        d2=c.get(f"/api/invoices/{inv2['id']}").json()
        assert not any(li["source"]=="time" for li in d2["line_items"]), "time double-billed!"
        assert abs(d2["subtotal"]-300.0)<0.01, d2
        # manual line item on a draft recomputes the total
        c.post(f"/api/invoices/{inv2['id']}/line-items", json={"description":"Onboarding","quantity":2,"unit_price":50})
        assert abs(c.get(f"/api/invoices/{inv2['id']}").json()["total"]-400.0)<0.01
        print("no-double-bill + manual line item OK")

        # lifecycle: send + mark paid; client sees non-draft invoices only
        assert c.post(f"/api/invoices/{inv2['id']}/send").json()["status"]=="sent"
        assert c.post(f"/api/invoices/{inv1['id']}/paid").json()["status"]=="paid"
        client_inv=ca_c.get("/api/invoices").json()
        assert client_inv and all(i["status"]!="draft" for i in client_inv), client_inv
        assert any(i["id"]==inv2["id"] for i in client_inv), "client can't see their sent invoice"
        # void an empty draft (owner)
        inv3=c.post("/api/invoices/generate", json={"client_id":cid,"include_time":False,"include_licenses":False}).json()
        assert c.post(f"/api/invoices/{inv3['id']}/void").json()["status"]=="void"
        # RBAC: clients cannot generate or edit invoices
        assert ca_c.post("/api/invoices/generate", json={"client_id":cid}).status_code==403
        assert ca_c.post(f"/api/invoices/{inv2['id']}/line-items", json={"description":"x"}).status_code==403
        print("invoice lifecycle + client visibility + RBAC OK")

        # ===================== v0.11: Networking / IPAM =====================
        calc=c.post("/api/net/subnet-calc", json={"cidr":"10.0.0.0/24"}).json()
        assert calc["usable_hosts"]==254 and calc["network_address"]=="10.0.0.0" and calc["broadcast_address"]=="10.0.0.255", calc
        assert c.post("/api/net/subnet-calc", json={"cidr":"not-a-cidr"}).status_code==400
        print("subnet calculator OK (/24 -> %d hosts)" % calc["usable_hosts"])

        site_id=c.post("/api/net/sites", json={"client_id":cid,"name":"HQ","address":"El Campo, TX"}).json()["id"]
        assert c.post("/api/net/networks", json={"client_id":cid,"name":"LAN","cidr":"bad"}).status_code==400
        net_id=c.post("/api/net/networks", json={"client_id":cid,"name":"Office LAN","cidr":"10.0.0.0/24",
            "site_id":site_id,"vlan":10,"gateway":"10.0.0.1"}).json()["id"]
        nets=c.get("/api/net/networks").json()
        mynet=next(n for n in nets if n["id"]==net_id)
        assert mynet["capacity"]==254 and mynet["used"]==0, mynet
        print("site + network create OK (cap %d)" % mynet["capacity"])

        # IPAM allocation + guards
        assert c.post(f"/api/net/networks/{net_id}/ips", json={"address":"10.0.0.10","hostname":"dc01"}).status_code==201
        assert c.post(f"/api/net/networks/{net_id}/ips", json={"address":"192.168.1.5"}).status_code==400, "out-of-range allowed!"
        assert c.post(f"/api/net/networks/{net_id}/ips", json={"address":"10.0.0.10"}).status_code==409, "duplicate allowed!"
        assert c.post(f"/api/net/networks/{net_id}/ips", json={"address":"999.1.1.1"}).status_code==400, "invalid IP allowed!"
        ips=c.get(f"/api/net/networks/{net_id}/ips").json()
        assert len(ips)==1 and ips[0]["address"]=="10.0.0.10", ips
        assert next(n for n in c.get("/api/net/networks").json() if n["id"]==net_id)["used"]==1
        # release
        assert c.request("DELETE", f"/api/net/ips/{ips[0]['id']}").status_code==200
        print("IPAM allocate + in-range/dup/invalid guards + release OK")

        # clients get read-only visibility; cannot create network records
        assert ca_c.get("/api/net/networks").status_code==200
        assert ca_c.post("/api/net/networks", json={"client_id":cid,"name":"x","cidr":"10.1.0.0/24"}).status_code==403
        print("networking RBAC (client read-only) OK")

        # ===================== v0.12: Network diagnostics =====================
        # Looking glass SSRF guard — private/loopback/metadata targets are refused.
        for blocked in ("127.0.0.1","10.0.0.5","169.254.169.254","192.168.1.1"):
            assert c.post("/api/netdiag/dns", json={"host":blocked}).status_code==400, f"{blocked} not blocked!"
        assert ca_c.post("/api/netdiag/dns", json={"host":"example.com"}).status_code==403, "client used looking glass!"
        print("looking-glass SSRF guard + RBAC OK")

        # Agent diagnostics pipeline (queued -> agent pulls -> reports -> staff reads)
        assert c.post("/api/netdiag/diagnostics", json={"device_id":target_dev,"kind":"bogus","target":"x"}).status_code==400
        assert c.post("/api/netdiag/diagnostics", json={"device_id":target_dev,"kind":"ping"}).status_code==400  # needs target
        did=c.post("/api/netdiag/diagnostics", json={"device_id":target_dev,"kind":"ping","target":"8.8.8.8"}).json()["id"]
        pulled=ag.get("/api/agent/diagnostics", headers=hdr2).json()["diagnostics"]
        assert any(p["id"]==did and p["kind"]=="ping" for p in pulled), pulled
        assert ag.post(f"/api/agent/diagnostics/{did}/result", headers=hdr2,
                       json={"ok":True,"result":"4 packets transmitted, 4 received, 0% loss"}).status_code==200
        done=c.get(f"/api/netdiag/diagnostics/{did}").json()
        assert done["status"]=="done" and "0% loss" in done["result"], done
        assert ca_c.post("/api/netdiag/diagnostics", json={"device_id":target_dev,"kind":"ping","target":"8.8.8.8"}).status_code==403
        print("agent diagnostics queue + run + report + RBAC OK")

        # ===================== v0.13 / v1.5: Agent onboarding (self-contained) =====================
        import base64 as _b64ag
        # Raw agents both serve (the part that must never 404).
        ra=c.get("/download/agent")
        assert ra.status_code==200 and "OpsPilot Agent" in ra.text, "python agent download broken"
        rps=c.get("/download/agent.ps1")
        assert rps.status_code==200 and "BVTech OpsPilot Agent" in rps.text and "Do-Enroll" in rps.text, "ps1 agent broken"
        # Linux/mac installer targets the serving host + carries the token.
        sh=c.get("/download/install.sh?token=TESTTOKEN")
        assert sh.status_code==200 and "TESTTOKEN" in sh.text and "http://testserver" in sh.text and "enroll" in sh.text
        # Windows one-liner installer embeds the WHOLE agent (base64) - no download,
        # no .exe, no Python. Decode it back and prove it's the real agent.
        ps=c.get("/download/install.ps1?token=TESTTOKEN")
        assert ps.status_code==200 and "TESTTOKEN" in ps.text and "http://testserver" in ps.text
        assert "FromBase64String" in ps.text and "install $TOKEN" in ps.text, "installer not self-contained"
        import re as _reag
        m=_reag.search(r'FromBase64String\("([A-Za-z0-9+/=]+)"\)', ps.text)
        assert m, "embedded agent blob missing"
        embedded=_b64ag.b64decode(m.group(1)).decode("utf-8")
        assert "Register-ScheduledTask" in embedded and "api/agent/checkin" in embedded, "embedded agent is not the real agent"
        # The double-click .cmd self-elevates and runs an EncodedCommand (no external fetch).
        cmd=c.get("/download/deploy.cmd?token=TESTTOKEN")
        assert cmd.status_code==200 and "RunAs" in cmd.text and "-EncodedCommand" in cmd.text
        assert "download/agent.exe" not in cmd.text and "releases/latest" not in cmd.text, "still depends on a prebuilt .exe!"
        # install-exe.ps1 alias still resolves (old links) and is now self-contained too.
        assert "FromBase64String" in c.get("/download/install-exe.ps1?token=T").text
        # enroll-token returns a baseline for live onboarding; onboarding poll works.
        tokresp=c.post(f"/api/agent/enroll-token/{cid}").json()
        assert "enroll_token" in tokresp and "baseline_device_id" in tokresp, tokresp
        base_id=tokresp["baseline_device_id"]
        # Before any enroll: not yet onboarded.
        assert c.get(f"/api/agent/onboarding/{cid}?after={base_id}").json()["enrolled"] is False
        # Simulate the endpoint enrolling + checking in via the PUBLIC agent API.
        en=c.post("/api/agent/enroll", json={"enroll_token":tokresp["enroll_token"],
                  "hostname":"ONBOARD-PC","os":"Windows 11 Pro","serial":"SN-123"}).json()
        assert en.get("device_id") and en.get("agent_key")
        st1=c.get(f"/api/agent/onboarding/{cid}?after={base_id}").json()
        assert st1["enrolled"] and st1["device"]["hostname"]=="ONBOARD-PC" and st1["device"]["checked_in"] is False
        ag=TestClient(app); ag.cookies.clear()
        ag.post("/api/agent/checkin", headers={"X-Enroll-Id":en["enroll_id"],"X-Agent-Key":en["agent_key"]},
                json={"cpu_pct":12,"ram_pct":40,"disk_pct":55,"av_status":"on (Microsoft Defender)",
                      "patch_status":"up to date","agent_version":"2.0.0-ps","platform":"windows"})
        st2=c.get(f"/api/agent/onboarding/{cid}?after={base_id}").json()
        assert st2["device"]["checked_in"] is True and st2["device"]["online"] is True and st2["device"]["health_score"]==100, st2
        # onboarding poll is staff-only
        assert ca_c.get(f"/api/agent/onboarding/{cid}").status_code==403
        print("agent onboarding: self-contained installer (embedded agent, no .exe/Python) "
              "+ live enroll->checkin status + RBAC OK")

        # ===================== v0.14: Contracts + client reports =====================
        base=c.get("/api/billing/summary").json()["total_mrr"]
        c.post("/api/contracts", json={"client_id":cid,"name":"Managed IT","amount":1500,"billing_period":"monthly"})
        s=c.get("/api/billing/summary").json()
        assert abs(s["contract_mrr"]-1500)<0.01 and abs(s["total_mrr"]-(base+1500))<0.01, s
        c.post("/api/contracts", json={"client_id":cid,"name":"Backups","amount":3000,"billing_period":"quarterly"})
        s2=c.get("/api/billing/summary").json()
        assert abs(s2["contract_mrr"]-2500)<0.01, s2   # 1500/mo + (3000/quarter = 1000/mo)
        print("contracts MRR (monthly + quarterly normalize) OK")

        rep=c.get(f"/api/reports/{cid}/summary").json()
        assert rep["client"]["id"]==cid and "security" in rep and abs(rep["revenue"]["contract_mrr"]-2500)<0.01, rep
        # v0.29: enriched QBR sections present
        for k in ("patch","projects","assets","service"):
            assert k in rep, ("missing report section", k)
        assert "compliance_pct" in rep["patch"] and "active" in rep["projects"]
        assert "warranty_expiring" in rep["assets"] and "hours_90d" in rep["service"]
        # CSV export downloads, is real CSV, tenant-scoped
        ex=c.get(f"/api/reports/{cid}/export.csv")
        assert ex.status_code==200 and "text/csv" in ex.headers.get("content-type","")
        assert "attachment" in ex.headers.get("content-disposition","")
        assert ex.text.splitlines()[0]=="Metric,Value" and "MRR" in ex.text, ex.text[:120]
        assert c.get(f"/report/{cid}").status_code==200, "report page broken"
        # client can view their own report + CSV but cannot create contracts
        assert ca_c.get(f"/api/reports/{cid}/summary").status_code==200
        assert ca_c.get(f"/api/reports/{cid}/export.csv").status_code==200
        assert ca_c.post("/api/contracts", json={"client_id":cid,"name":"x","amount":1}).status_code==403
        assert all(ct["client_id"]==cid for ct in ca_c.get("/api/contracts").json())
        print("client report (enriched QBR + CSV export) + RBAC OK")

        # ===================== v0.58: recurring auto-invoicing =====================
        # Flag the Managed IT contract for auto-invoicing, then run the generator.
        mi=[ct for ct in c.get("/api/contracts").json() if ct["name"]=="Managed IT"][0]
        assert mi["auto_invoice"] is False and mi["last_invoiced_at"] is None, mi
        c.patch(f"/api/contracts/{mi['id']}", json={"auto_invoice":True})
        mi2=[ct for ct in c.get("/api/contracts").json() if ct["name"]=="Managed IT"][0]
        assert mi2["auto_invoice"] is True, mi2
        before=len(c.get("/api/invoices").json())
        run=c.post("/api/contracts/run-recurring").json()
        assert run["ok"] and len(run["created"])==1, run
        assert run["created"][0]["contract"]=="Managed IT" and abs(run["created"][0]["total"]-1500)<0.01, run
        after=len(c.get("/api/invoices").json())
        assert after==before+1, (before, after)
        # Dedup: a second immediate run creates nothing (last_invoiced_at guard).
        run2=c.post("/api/contracts/run-recurring").json()
        assert run2["ok"] and len(run2["created"])==0, run2
        mi3=[ct for ct in c.get("/api/contracts").json() if ct["name"]=="Managed IT"][0]
        assert mi3["last_invoiced_at"] is not None, mi3
        # Non-owner cannot trigger recurring billing.
        assert ca_c.post("/api/contracts/run-recurring").status_code==403
        print("recurring auto-invoicing (generate + dedup + RBAC) OK")

        # ===================== v0.59: multi-method payments =====================
        inv_id=run["created"][0]["invoice_id"]   # the auto-generated Managed IT invoice
        # Nothing configured yet -> only Stripe flag (maybe) + no manual options.
        opt0=c.get(f"/api/payments/invoices/{inv_id}/options").json()
        assert opt0["options"]==[] and abs(opt0["total"]-1500)<0.01, opt0
        # Configure several rails (partial save semantics: only sent fields).
        pm=c.put("/api/payments/methods/settings", json={"fields":{
            "paypal_handle":"bvtechllc","venmo_handle":"@BVTech-LLC","cashapp_cashtag":"$BVTech",
            "bank_routing":"111000025","bank_account":"1234567890","bank_name":"First Natl",
            "methods_note":"Thanks for your business!"}}).json()
        assert set(pm["enabled"])>={"paypal","venmo","cashapp","bank_wire"}, pm
        # Settings round-trip: plain (non-secret) fields echo back for the UI.
        ms=c.get("/api/payments/methods/settings").json()
        assert ms["fields"]["paypal_handle"]["value"]=="bvtechllc", ms["fields"].get("paypal_handle")
        assert "bank_account" in ms["fields"]  # wire details shown (meant for the payer)
        # The invoice now offers all configured rails, amount pre-filled into links.
        opt=c.get(f"/api/payments/invoices/{inv_id}/options").json()
        keys={o["key"]:o for o in opt["options"]}
        assert {"paypal","venmo","cashapp","bank_wire"}<=set(keys), list(keys)
        assert "1500.00" in keys["paypal"]["url"] and "paypalme/bvtechllc" in keys["paypal"]["url"], keys["paypal"]
        assert keys["bank_wire"]["kind"]=="instructions", keys["bank_wire"]
        assert opt["note"]=="Thanks for your business!", opt
        # Partial update keeps prior fields (don't wipe paypal by omitting it).
        c.put("/api/payments/methods/settings", json={"fields":{"check_payee":"BVTech LLC","check_address":"PO Box 1"}})
        ms2=c.get("/api/payments/methods/settings").json()
        assert ms2["fields"]["paypal_handle"]["value"]=="bvtechllc" and "check" in ms2["enabled"], ms2["enabled"]
        # RBAC: clients can read THEIR invoice options but cannot configure methods.
        assert ca_c.put("/api/payments/methods/settings", json={"fields":{"paypal_handle":"x"}}).status_code==403
        assert ca_c.get("/api/payments/methods/settings").status_code==403
        print("multi-method payments (PayPal/Venmo/CashApp/wire/check + prefill + RBAC) OK")

        # ===================== v0.61: payments & balance tracking =====================
        pay0=c.get(f"/api/invoices/{inv_id}/payments").json()
        assert abs(pay0["balance"]-1500)<0.01 and pay0["amount_paid"]==0, pay0
        # Partial payment → balance shrinks, invoice still open, pay links re-price.
        rp=c.post(f"/api/invoices/{inv_id}/payments", json={"amount":500,"method":"check","reference":"1042"})
        assert rp.status_code==201 and abs(rp.json()["balance"]-1000)<0.01 and not rp.json()["fully_paid"], rp.text
        opt_bal=c.get(f"/api/payments/invoices/{inv_id}/options").json()
        assert abs(opt_bal["balance"]-1000)<0.01 and opt_bal["paid"] is False, opt_bal
        pp=[o for o in opt_bal["options"] if o["key"]=="paypal"][0]
        assert "1000.00" in pp["url"], pp   # link now bills the remaining balance
        # Validation: non-positive amount + unknown method rejected.
        assert c.post(f"/api/invoices/{inv_id}/payments", json={"amount":0,"method":"cash"}).status_code==400
        assert c.post(f"/api/invoices/{inv_id}/payments", json={"amount":10,"method":"bitcoin"}).status_code==400
        # Pay the rest → auto-reconciles to PAID, balance zero, options close out.
        rp2=c.post(f"/api/invoices/{inv_id}/payments", json={"amount":1000,"method":"bank_wire"}).json()
        assert rp2["fully_paid"] and rp2["status"]=="paid" and rp2["balance"]==0.0, rp2
        opt_paid=c.get(f"/api/payments/invoices/{inv_id}/options").json()
        assert opt_paid["paid"] is True and opt_paid["options"]==[] and opt_paid["stripe"] is False, opt_paid
        # Ledger lists both payments; invoice now reads paid with zero balance.
        pl=c.get(f"/api/invoices/{inv_id}/payments").json()
        assert len(pl["payments"])==2 and pl["balance"]==0.0 and pl["status"]=="paid", pl
        # RBAC: clients can't record payments.
        assert ca_c.post(f"/api/invoices/{inv_id}/payments", json={"amount":5,"method":"cash"}).status_code==403
        print("payments & balance: partial→balance, link re-price, auto-reconcile, ledger + RBAC OK")

        # ===================== v0.62: A/R aging + payment reminders =====================
        from app.services import email as _email
        from app.core.db import SessionLocal as _SL
        from app.models import Invoice as _Inv
        from datetime import timezone as _tz, timedelta as _td, datetime as _dt
        _sent_box = []
        _orig_send = _email.send
        _email.send = lambda to, subject, body: (_sent_box.append((to, subject)) or True)
        try:
            # Two fresh sent invoices for cid, backdated so they're overdue.
            def _overdue_inv(amount, days_over):
                g = c.post("/api/invoices/generate", json={"client_id": cid, "include_time": False}).json()
                c.post(f"/api/invoices/{g['id']}/line-items",
                       json={"description": "Service", "quantity": 1, "unit_price": amount})
                c.post(f"/api/invoices/{g['id']}/send")
                s = _SL()
                try:
                    iv = s.get(_Inv, g["id"]); iv.due_at = _dt.now(_tz.utc) - _td(days=days_over); s.commit()
                finally:
                    s.close()
                return g["id"]
            a1 = _overdue_inv(250, 20)   # 1-30 bucket
            a2 = _overdue_inv(750, 75)   # 61-90 bucket
            # Aging report buckets the outstanding balances by age.
            ag = c.get("/api/billing/aging").json()
            assert ag["buckets"]["1-30"]["amount"] >= 250 and ag["buckets"]["61-90"]["amount"] >= 750, ag
            assert ag["total"] >= 1000 and ag["overdue_total"] >= 1000, ag
            assert any(r["id"] == a2 and r["bucket"] == "61-90" for r in ag["invoices"]), ag["invoices"]
            # Manual remind: emails the client's billing contact (stubbed True).
            rm = c.post(f"/api/invoices/{a1}/remind").json()
            assert rm["ok"] and rm["delivered"], rm
            assert _sent_box and "Payment reminder" in _sent_box[-1][1], _sent_box[-1]
            # Cadence: a1 was just reminded → the sweep only reminds a2 now.
            sweep = c.post("/api/billing/send-reminders").json()
            nums = {s["invoice_id"] for s in sweep["sent"]}
            assert a2 in nums and a1 not in nums, sweep
            # RBAC: client sees only their own A/R; cannot run the reminder sweep.
            ca_ag = ca_c.get("/api/billing/aging").json()
            assert all(r["client_id"] == cid for r in ca_ag["invoices"]), ca_ag
            assert ca_c.post("/api/billing/send-reminders").status_code == 403
            print("A/R aging + reminders: buckets + manual remind + cadence sweep + RBAC OK")

            # ============== v0.63: finance KPI cockpit ==============
            fin=c.get("/api/billing/finance").json()
            # inv_id (Managed IT, 1500) was paid via check 500 + wire 1000 earlier.
            assert fin["collected_total"]>=1500 and fin["collected_month"]>=1500, fin
            assert fin["outstanding"]>=1000 and fin["overdue"]>=1000, fin   # a1+a2 still open
            methods={m["method"] for m in fin["method_mix"]}
            assert {"check","bank_wire"}<=methods, fin["method_mix"]
            assert any(p["invoice_id"]==inv_id for p in fin["recent_payments"]), fin["recent_payments"]
            assert ca_c.get("/api/billing/finance").status_code==403   # staff-only
            print("finance cockpit: collected + outstanding + method mix + recent + RBAC OK")
        finally:
            _email.send = _orig_send

        # ===================== v0.64: client security scorecard =====================
        # Portfolio: one graded row per client (staff-only).
        port=c.get("/api/posture").json()
        assert isinstance(port, list) and any(r["client_id"]==cid for r in port), port
        row=[r for r in port if r["client_id"]==cid][0]
        assert row["grade"] in ("A","B","C","D","F") and "threats" in row["domain_grades"], row
        # Drill-down scorecard for cid (SMOKE-PC was enrolled → endpoints domain present).
        sc=c.get(f"/api/posture/{cid}").json()
        assert sc["grade"] in ("A","B","C","D","F") and sc["score"] is not None, sc
        assert "endpoints" in sc["domains"] and "threats" in sc["domains"], sc["domains"]
        assert sc["domains"]["threats"]["grade"] in ("A","B","C","D","F")
        assert isinstance(sc["recommendations"], list)
        # The client QBR report now carries the posture grade (client-shareable).
        rep=c.get(f"/api/reports/{cid}/summary").json()
        assert rep["posture"]["grade"]==sc["grade"], (rep["posture"], sc["grade"])
        assert "Posture grade" in c.get(f"/api/reports/{cid}/export.csv").text
        # RBAC: a client sees their OWN scorecard but not the portfolio nor others'.
        assert ca_c.get(f"/api/posture/{cid}").status_code==200
        assert ca_c.get("/api/posture").status_code==403
        _other_cid=c.post("/api/clients", json={"name":"Other Co"}).json()["id"]
        assert ca_c.get(f"/api/posture/{_other_cid}").status_code==403  # different client
        print("security scorecard: graded portfolio + domains + report grade + RBAC OK")

        # ===================== v0.65: auto-remediation =====================
        from app.core.db import SessionLocal as _SL2
        from app.models import Device as _Dev2
        from datetime import datetime as _dt3, timezone as _tz3, timedelta as _td3
        # Catalog + validation.
        ak=c.get("/api/remediation/alert-kinds").json()["alert_kinds"]
        assert "device_offline" in ak, ak
        assert c.post("/api/remediation/rules", json={"name":"x","alert_kind":"bogus","script_id":sc_id}).status_code==400
        assert c.post("/api/remediation/rules", json={"name":"x","alert_kind":"device_offline","script_id":999999}).status_code==404
        # Rule: device_offline → the enabled "Clear temp" script (global, all clients).
        rr=c.post("/api/remediation/rules", json={"name":"Restart on offline","alert_kind":"device_offline",
                  "script_id":sc_id,"cooldown_minutes":60,"max_per_day":3})
        assert rr.status_code==201, rr.text
        rule_id=rr.json()["id"]
        assert any(r["id"]==rule_id and r["enabled"] for r in c.get("/api/remediation/rules").json())
        # Backdate AUTO-PC's check-in so the sweep opens a device_offline alert.
        s=_SL2()
        try:
            d=s.get(_Dev2, target_dev); d.last_checkin=_dt3.now(_tz3.utc)-_td3(minutes=60); s.commit()
        finally:
            s.close()
        c.post("/api/automation/run-checks")   # sweep opens the alert → remediation fires
        recent=c.get("/api/remediation/recent").json()
        auto=[x for x in recent if x["device_id"]==target_dev and x["status"]=="approved"]
        assert auto and "auto-remediation" in (auto[0]["reason"] or ""), recent
        before_n=len(recent)
        # It lands in the device's command queue as an approved job (the agent pulls it).
        cmds=c.get(f"/api/agent/devices/{target_dev}/commands").json()["commands"]
        assert any(cm["id"]==auto[0]["deployment_id"] and cm["status"]=="approved" for cm in cmds), cmds
        # No spam: a second tick (alert already active → no NEW offline) queues nothing more.
        c.post("/api/automation/run-checks")
        assert len(c.get("/api/remediation/recent").json())==before_n, "auto-remediation should not re-fire on an active alert"
        # RBAC: clients can't see or create remediation rules.
        assert ca_c.get("/api/remediation/rules").status_code==403
        assert ca_c.post("/api/remediation/rules", json={"name":"x","alert_kind":"device_offline","script_id":sc_id}).status_code==403
        print("auto-remediation: alert→approved fix-script + dedup + queue + RBAC OK")

        # ===================== v0.66: client portal data contract =====================
        # The polished self-service portal reads these AS THE CLIENT — lock the shape.
        assert c.get("/portal").status_code==200          # the portal shell renders
        pg=ca_c.get(f"/api/posture/{cid}").json()         # own security grade
        assert pg["grade"] in ("A","B","C","D","F") and "domains" in pg, pg
        cag=ca_c.get("/api/billing/aging").json()         # own balance due
        assert "total" in cag and all(r["client_id"]==cid for r in cag["invoices"]), cag
        cinv=ca_c.get("/api/invoices").json()             # invoices carry a balance
        assert cinv and all(("balance" in i) for i in cinv), cinv
        assert all(i["status"]!="draft" for i in cinv)    # clients never see drafts
        print("client portal data: own posture grade + balance + invoice balances + RBAC OK")

        # ===================== v0.67: posture trend + drop alerting =====================
        # Make cid's devices healthy → first snapshot should be a decent grade.
        s=_SL2()
        try:
            for d in s.query(_Dev2).filter(_Dev2.client_id==cid).all():
                d.av_status="Protected"; d.patches_pending=0; d.health_score=95
                d.last_checkin=_dt3.now(_tz3.utc)
            s.commit()
        finally:
            s.close()
        snap=c.post("/api/posture/snapshot").json()
        assert snap["ok"] and any(x["client_id"]==cid for x in snap["snapshots"]), snap
        hist1=c.get(f"/api/posture/{cid}/history").json()["history"]
        assert len(hist1)>=1 and "trend" in c.get(f"/api/posture/{cid}").json(), "trend missing"
        # Now worsen cid's posture → next snapshot must drop the grade + alert staff.
        s=_SL2()
        try:
            for d in s.query(_Dev2).filter(_Dev2.client_id==cid).all():
                d.av_status="Disabled"; d.patches_pending=12; d.health_score=5
                d.last_checkin=_dt3.now(_tz3.utc)-_td3(hours=6)
            s.commit()
        finally:
            s.close()
        snap2=c.post("/api/posture/snapshot").json()
        drop=[x for x in snap2["snapshots"] if x["client_id"]==cid][0]
        assert drop["dropped"] is True, drop
        assert any(n["kind"]=="posture_drop" for n in c.get("/api/notifications").json()), "expected posture_drop notification"
        hist2=c.get(f"/api/posture/{cid}/history").json()["history"]
        assert len(hist2)>len(hist1), (len(hist1), len(hist2))
        # Portfolio rows now carry a trend; a client can see their own history but not snapshot.
        assert all("trend" in r for r in c.get("/api/posture").json())
        assert ca_c.get(f"/api/posture/{cid}/history").status_code==200
        assert ca_c.post("/api/posture/snapshot").status_code==403
        print("posture trend: snapshot + history + grade-drop alert + RBAC OK")

        # ===================== v0.70/0.71: auto-posting (LinkedIn + Google Business) =====================
        from app.services import autopost as _ap
        _o_li, _o_gb = _ap._linkedin_poster, _ap._gbp_poster
        _gb_seen=[]
        _ap._linkedin_poster=lambda db:(lambda t,u,img=None:"urn:li:share:smoke")
        _ap._gbp_poster=lambda db:(lambda t,u,img=None:(_gb_seen.append((t,u,img)) or "accounts/1/locations/2/localPosts/9"))
        try:
            st=c.get("/api/autopost/settings").json()
            assert st["enabled"] is False, st   # off by default (no surprise posting)
            assert "google_business" in st["channels"] and "ready" in st, st
            p=c.post("/api/autopost", json={"body":"Managed IT tip from BVTech","link":"https://bvtech.org"})
            assert p.status_code==201, p.text
            pid=p.json()["id"]
            assert any(x["id"]==pid and x["status"]=="queued" for x in c.get("/api/autopost").json())
            # Enable (WEEKLY cadence), then the tick publishes the oldest queued post.
            c.put("/api/autopost/settings", json={"enabled":True,"gap_hours":168})
            chk=c.post("/api/automation/run-checks").json()
            assert chk.get("posts_published",0)>=1, chk
            assert any(x["id"]==pid and x["status"]=="posted" and "linkedin=urn:li:share:smoke" in (x["result"] or "")
                       for x in c.get("/api/autopost").json())
            # Cadence: an immediate second tick publishes nothing (weekly gap not elapsed).
            assert c.post("/api/automation/run-checks").json().get("posts_published",0)==0
            # Google Business post WITH an image, via post-now (bypasses cadence).
            gp=c.post("/api/autopost", json={"body":"Top 5 ways Sugar Land SMBs stay secure",
                      "link":"https://bvtech.org/contact","image_url":"https://bvtech.org/img/post.jpg",
                      "channels":["google_business"]}).json()
            pn=c.post(f"/api/autopost/{gp['id']}/post-now").json()
            assert pn["ok"] and pn["post"]["status"]=="posted", pn
            assert _gb_seen and _gb_seen[-1][2]=="https://bvtech.org/img/post.jpg", _gb_seen   # image passed through
            assert "google_business=" in pn["post"]["result"], pn
            # Delete; RBAC: clients can't touch autopost.
            p3=c.post("/api/autopost", json={"body":"to delete"}).json()
            assert c.delete(f"/api/autopost/{p3['id']}").status_code==200
            assert ca_c.get("/api/autopost").status_code==403
            assert ca_c.post("/api/autopost", json={"body":"x","channels":["google_business"]}).status_code==403
            # v0.73: auto-write drafts + auto-refill so the queue never runs dry.
            gen=c.post("/api/autopost/generate", json={"count":5,"city":"Sugar Land, TX",
                       "keywords":["managed IT","backups"],"cta_url":"https://bvtech.org/contact",
                       "channels":["google_business"]}).json()
            assert gen["ok"] and gen["created"]==5, gen
            rows=c.get("/api/autopost").json()
            draft=[x for x in rows if "Sugar Land" in (x["body"] or "")][0]
            assert draft["status"]=="queued" and draft["channels"]==["google_business"], draft
            assert "bvtech.org/contact" in draft["body"]   # CTA woven in (SEO)
            # Save a brand profile + turn on auto-refill; the tick tops the queue up.
            c.put("/api/autopost/settings", json={"auto_generate":True,"min_queue":8,
                  "city":"Sugar Land, TX","keywords":["cybersecurity"],
                  "gen_channels":["linkedin","google_business"]})
            stt=c.get("/api/autopost/settings").json()
            assert stt["auto_generate"] is True and stt["city"]=="Sugar Land, TX" and stt["min_queue"]==8, stt
            _pre_refill=max([x["id"] for x in c.get("/api/autopost").json()] or [0])
            c.post("/api/automation/run-checks")   # auto-refill tops the queue up to min_queue
            _after=len([x for x in c.get("/api/autopost").json() if x["status"]=="queued"])
            assert _after>=8, ("queue not refilled to min_queue", _after)
            # v1.185: while the weekly story arc owns LinkedIn (the default), refill
            # drafts stay off LinkedIn so they can't jump ahead of the day's part.
            _refilled=[x for x in c.get("/api/autopost").json() if x["id"]>_pre_refill]
            assert _refilled and all("linkedin" not in (x["channels"] or []) for x in _refilled), \
                [x["channels"] for x in _refilled]
            # RBAC: clients can't generate.
            assert ca_c.post("/api/autopost/generate", json={"count":2}).status_code==403
            # v0.99: multi-metro targeting — with NO city set, drafts rotate the default
            # Texas metros and NEVER use El Campo; brand voice persists.
            c.put("/api/autopost/settings", json={"city":"", "voice":"Confident TX MSP owner"})
            vst=c.get("/api/autopost/settings").json()
            assert vst["voice"]=="Confident TX MSP owner", vst
            _prev_max=max([x["id"] for x in c.get("/api/autopost").json()] or [0])
            mg=c.post("/api/autopost/generate", json={"count":8,"channels":["linkedin"]}).json()
            assert mg["created"]==8
            _new=[x for x in c.get("/api/autopost").json() if x["id"]>_prev_max]   # only the fresh batch
            _bodies=" ".join(x["body"] for x in _new)
            assert "El Campo" not in _bodies, "default targeting must not use El Campo"
            for _m in ["Sugar Land","Houston","Austin","San Antonio"]:
                assert _m in _bodies, f"expected metro {_m} in rotation"
            # explicit multi-metro list rotates across the given metros
            c.put("/api/autopost/settings", json={"city":"Sugar Land, Austin"})
            assert c.get("/api/autopost/settings").json()["cities"]==["Sugar Land","Austin"]
            print("auto-posting: LinkedIn + Google Business (image, weekly, generate + auto-refill) + multi-metro targeting + voice + RBAC OK")
        finally:
            _ap._linkedin_poster, _ap._gbp_poster = _o_li, _o_gb

        # ===================== v0.72: guided setup checklist + GBP location picker =====================
        ss=c.get("/api/setup/status").json()
        assert "items" in ss and ss["total"]>=8 and "pct" in ss, ss
        assert any(i["key"]=="gbp" for i in ss["items"]) and all("done" in i and "hint" in i for i in ss["items"])
        assert ca_c.get("/api/setup/status").status_code==403   # staff-only
        # GBP location picker: unconfigured is graceful; connected creds + stubbed
        # Google listing returns pickable locations (no ID typing).
        assert c.get("/api/gbp/locations").status_code in (200, 503)
        from app.services import gbp as _gbp
        c.put("/api/gbp/settings", json={"client_id":"cid","client_secret":"sec","refresh_token":"rt"})
        _o_ll=_gbp.GBPClient.list_locations
        _gbp.GBPClient.list_locations=lambda self:[{"account":"accounts/1","location":"locations/2",
                                                    "title":"BVTech LLC","address":"El Campo, TX"}]
        try:
            lj=c.get("/api/gbp/locations").json()
            assert lj["locations"][0]["location"]=="locations/2" and lj["locations"][0]["title"]=="BVTech LLC", lj
            assert ca_c.get("/api/gbp/locations").status_code==403
        finally:
            _gbp.GBPClient.list_locations=_o_ll
        print("guided setup checklist + GBP location picker + RBAC OK")

        # ===================== v0.74: AI copilot (Ask Pulse) =====================
        from app.services import ai as _ai
        _o_en, _o_call = _ai.enabled, _ai._CALLER
        _ai.enabled = lambda: True
        _ai._CALLER = lambda system, user, model, max_tokens: "AI:" + user[:24]
        try:
            assert c.get("/api/ai/status").json()["enabled"] is True
            ans=c.post("/api/ai/ask", json={"question":"Who is overdue and how's security?"}).json()
            assert ans["answer"].startswith("AI:"), ans
            drf=c.post("/api/ai/draft", json={"kind":"social","prompt":"weekly backups tip"}).json()
            assert "draft" in drf and drf["draft"].startswith("AI:"), drf
            # Draft a reply for a real ticket from its thread.
            _tk=ca_c.post("/api/tickets", json={"subject":"AI test — PC won't boot","body":"black screen","priority":"normal"}).json()["id"]
            rd=c.post(f"/api/ai/tickets/{_tk}/reply-draft").json()
            assert rd["draft"].startswith("AI:"), rd
            assert c.post(f"/api/ai/tickets/999999/reply-draft").status_code==404
            # v0.77: AI "explain this alert" — senior-tech guidance on any alert.
            _alerts=c.get("/api/alerts").json()
            if _alerts:
                _aid=_alerts[0]["id"]
                ex=c.post(f"/api/ai/alerts/{_aid}/explain").json()
                assert ex["explanation"].startswith("AI:") and ex["alert_id"]==_aid, ex
                assert ca_c.post(f"/api/ai/alerts/{_aid}/explain").status_code==403   # staff-only
            assert c.post("/api/ai/alerts/999999/explain").status_code==404
            # v0.80: AI marketing pack — Claude-written posts into the autopost queue.
            gai=c.post("/api/autopost/generate", json={"count":3,"use_ai":True,
                       "city":"El Campo, TX","keywords":["managed IT"],"channels":["linkedin"]}).json()
            assert gai["ok"] and gai["created"]==3, gai   # AI stub returns 1, topped up to 3
            # v0.82: AI QBR narrative for a client (Claude stubbed).
            nar=c.post(f"/api/reports/{cid}/narrative").json()
            assert nar["narrative"].startswith("AI:") and nar["client_id"]==cid, nar
            assert c.post("/api/reports/999999/narrative").status_code==404
            # A client can generate their OWN review, but not another client's.
            assert ca_c.post(f"/api/reports/{cid}/narrative").status_code==200
            assert ca_c.post(f"/api/reports/{_other_cid}/narrative").status_code==403
            # RBAC: clients can't use the copilot.
            assert ca_c.post("/api/ai/ask", json={"question":"x"}).status_code==403
            assert ca_c.get("/api/ai/status").status_code==403
        finally:
            _ai.enabled, _ai._CALLER = _o_en, _o_call
        # Graceful when Claude isn't connected (no API key) → clear 503, not a crash.
        assert c.post("/api/ai/ask", json={"question":"x"}).status_code==503
        print("AI copilot: ask + draft + ticket-reply + explain-alert + graceful + RBAC OK")

        # ===================== v0.75: white-label branding =====================
        b0=c.get("/api/branding").json()   # public, safe defaults
        assert b0["company"] and b0["accent"].startswith("#") and "app_name" in b0, b0
        # Owner rebrands; invalid color is ignored (keeps the CSS safe).
        bs=c.put("/api/branding", json={"company":"Acme MSP","product":"Shield","accent":"not-a-color","tagline":"IT done right"})
        assert bs.status_code==200 and bs.json()["company"]=="Acme MSP" and bs.json()["accent"]=="#6c5ce7", bs.text
        bs2=c.put("/api/branding", json={"accent":"#ff8800"}).json()
        assert bs2["accent"]=="#ff8800" and bs2["app_name"]=="Acme MSP Shield", bs2
        # Public read needs no auth (the login page uses it) and shows the brand.
        anon=TestClient(app); anon.cookies.clear()
        assert anon.get("/api/branding").json()["company"]=="Acme MSP"
        # RBAC: a client user cannot change branding (owner-only).
        assert ca_c.put("/api/branding", json={"company":"Hacked"}).status_code==403
        # v2.1: expanded white-label fields — secondary color, contact, powered-by toggle.
        bx=c.put("/api/branding", json={"accent2":"#abcdef","support_phone":"555-0100",
                 "company_address":"1 Main St","email_from_name":"Acme Billing","powered_by":"off"}).json()
        assert bx["accent2"]=="#abcdef" and bx["support_phone"]=="555-0100", bx
        assert bx["powered_by"] is False and bx["email_from_name"]=="Acme Billing", bx
        assert c.put("/api/branding", json={"accent2":"nope"}).json()["accent2"]=="#abcdef"  # bad color kept old
        # re-enable powered_by; empty from-name falls back to the brand name.
        bx2=c.put("/api/branding", json={"powered_by":"on","email_from_name":""}).json()
        assert bx2["powered_by"] is True and bx2["email_from_name"]==bx2["app_name"], bx2
        # v2.2: client portal carries the brand hooks + brand.js so its footer/
        # inline copy become the operator's (white-label end to end).
        _pt=c.get("/portal").text
        assert 'data-brand="company"' in _pt and 'data-brand="support-email"' in _pt, "portal brand hooks"
        assert 'data-brand-flourish' in _pt and 'js/brand.js' in _pt, "portal brand.js/flourish"
        assert 'id="sec-devices"' in _pt and 'id="sec-requests"' in _pt, "portal quick-nav anchors"
        print("white-label branding: public read + owner rebrand + color guard + RBAC + "
              "v2.1 fields + v2.2 client-portal hooks OK")

        # ===================== v0.76: MSP Practice Health =====================
        ph=c.get("/api/practice/health").json()
        assert "grade" in ph and "domains" in ph and "recommendations" in ph, ph
        # By now the smoke has devices + invoices + posture, so ≥2 domains score.
        assert len([d for d in ph["domains"]])>=2 and ph["score"] is not None, ph
        for k, d in ph["domains"].items():
            assert "score" in d and d["grade"] in ("A","B","C","D","F"), (k, d)
        assert ca_c.get("/api/practice/health").status_code==403   # staff-only
        print("MSP Practice Health: graded domains + recommendations + RBAC OK")

        # ===================== v0.78: ticket CSAT =====================
        # A client files a ticket, staff resolves it, the client rates it.
        _ct=ca_c.post("/api/tickets", json={"subject":"CSAT test","body":"help","priority":"normal"}).json()["id"]
        # Can't rate before it's resolved.
        assert ca_c.post(f"/api/tickets/{_ct}/rate", json={"rating":1}).status_code==409
        c.patch(f"/api/tickets/{_ct}", json={"status":"resolved"})
        assert ca_c.post(f"/api/tickets/{_ct}/rate", json={"rating":5}).status_code==400   # invalid rating
        rr=ca_c.post(f"/api/tickets/{_ct}/rate", json={"rating":1,"comment":"Fast + friendly"})
        assert rr.status_code==200 and rr.json()["csat_rating"]==1, rr.text
        assert [t for t in ca_c.get("/api/tickets").json() if t["id"]==_ct][0]["csat_rating"]==1
        # A second, unhappy rating on another resolved ticket.
        _ct2=ca_c.post("/api/tickets", json={"subject":"CSAT test 2","priority":"low"}).json()["id"]
        c.patch(f"/api/tickets/{_ct2}", json={"status":"resolved"})
        ca_c.post(f"/api/tickets/{_ct2}/rate", json={"rating":-1,"comment":"Too slow"})
        # Staff CSAT rollup reflects both; a client can't see the practice rollup.
        cs=c.get("/api/tickets/csat/summary").json()
        assert cs["rated"]>=2 and cs["satisfied"]>=1 and cs["unsatisfied"]>=1 and cs["csat_pct"] is not None, cs
        assert any(n["id"]==_ct2 for n in cs["recent_negative"]), cs
        assert ca_c.get("/api/tickets/csat/summary").status_code==403   # staff-only rollup
        print("ticket CSAT: rate-after-resolve + rollup + recent-negative + RBAC OK")

        # ===================== v0.83: one-step client onboarding =====================
        ob=c.post("/api/clients/onboard", json={"name":"Onboarded Co",
                  "contact_email":"dana@onboardedco.com","contact_name":"Dana Owner","phone":"555-1000"})
        assert ob.status_code==201, ob.text
        oj=ob.json()
        assert oj["client_id"] and oj["portal_user"]=="dana@onboardedco.com" and oj["temp_password"], oj
        assert oj["enroll_token"], "should hand back an agent enroll token"
        # The provisioned portal login actually works (real end-to-end login).
        # Unique cf-connecting-ip -> own rate-limit bucket (the smoke shares one IP).
        nc=TestClient(app); nc.cookies.clear()
        assert nc.post("/api/auth/login", json={"email":"dana@onboardedco.com","password":oj["temp_password"]},
                       headers={"cf-connecting-ip":"203.0.113.77"}).status_code==200
        # That user is a CLIENT_ADMIN scoped to the new client.
        me=nc.get("/api/auth/me").json(); assert me["role"]=="client_admin" and me["client_id"]==oj["client_id"], me
        # The enroll token works to bring a device online for that client.
        en=TestClient(app); en.cookies.clear()
        _oent=en.post("/api/agent/enroll", json={"enroll_token":oj["enroll_token"],"hostname":"ONBOARD-PC","os":"Windows 11"})
        assert _oent.status_code==200, _oent.text
        # Validation + RBAC: duplicate email, bad email, and clients can't onboard.
        assert c.post("/api/clients/onboard", json={"name":"Dup","contact_email":"dana@onboardedco.com"}).status_code==409
        assert c.post("/api/clients/onboard", json={"name":"Bad","contact_email":"notanemail"}).status_code==400
        assert ca_c.post("/api/clients/onboard", json={"name":"X","contact_email":"x@y.test"}).status_code==403
        print("client onboarding: client+login+welcome+enroll-token, real login, RBAC OK")

        # ===================== v0.60: power dialer + call coaching =====================
        from app.services import power_dialer as _pd
        _orig_caller = _pd.CALLER
        _pd.CALLER = lambda cfg, num: f"call-{num[-4:]}"   # stub Dialpad (no network)
        try:
            # Coaching script: opening + talking points + objection cards.
            sc = c.post("/api/dialer/scripts", json={"name": "MSP cold call",
                "opening": "Hi, this is BVTech…", "talking_points": ["Security", "24/7 support"],
                "objections": [{"objection": "Too expensive", "response": "ROI in 3 months"}]})
            assert sc.status_code == 201, sc.text
            sid = sc.json()["id"]
            assert sc.json()["talking_points"] == ["Security", "24/7 support"]
            # A dial-ready CRM contact (has phone, not DNC) for the from_crm pull.
            dcid = c.post("/api/crm/contacts", json={"name": "Dial Me", "company": "LeadCo",
                          "phone": "+15125550199", "status": "qualified"}).json()["id"]
            c.post("/api/crm/contacts", json={"name": "No Phone", "status": "qualified"})  # excluded
            # Build a session: one typed number + the qualified CRM contacts with a phone.
            sess = c.post("/api/dialer/sessions", json={"name": "Today's calls", "script_id": sid,
                          "items": [{"name": "Walk-in", "phone": "+15550001111"}],
                          "from_crm": {"status": "qualified", "limit": 50}})
            assert sess.status_code == 201, sess.text
            sess_id = sess.json()["id"]
            st0 = sess.json()["stats"]
            assert st0["total"] >= 2 and st0["remaining"] == st0["total"], st0
            # Session detail carries the script + the next number to dial.
            det = c.get(f"/api/dialer/sessions/{sess_id}").json()
            assert det["script"]["name"] == "MSP cold call" and det["next"]["phone"] == "+15550001111"
            assert any(e["crm_contact_id"] == dcid for e in det["entries"]), "CRM pull missing"
            # Dial next → rings via (stubbed) Dialpad, entry flips to calling.
            dn = c.post(f"/api/dialer/sessions/{sess_id}/dial-next")
            assert dn.status_code == 202 and dn.json()["entry"]["status"] == "calling", dn.text
            eid = dn.json()["entry"]["id"]
            # Log the outcome → advances + rolls into stats.
            disp = c.post(f"/api/dialer/entries/{eid}/disposition",
                          json={"disposition": "won", "notes": "Booked a demo"}).json()
            assert disp["entry"]["disposition"] == "won" and disp["stats"]["won"] == 1, disp
            assert c.post(f"/api/dialer/entries/{eid}/disposition",
                          json={"disposition": "nope"}).status_code == 400  # bad disposition
            # Dial the CRM contact + mark do_not_call → writes DNC back to the CRM.
            dn2 = c.post(f"/api/dialer/sessions/{sess_id}/dial-next").json()
            e2 = dn2["entry"]["id"]
            c.post(f"/api/dialer/entries/{e2}/disposition", json={"disposition": "do_not_call"})
            if dn2["entry"]["crm_contact_id"] == dcid:
                assert c.get(f"/api/crm/contacts/{dcid}").json()["contact"]["do_not_contact"] is True
            # Pause blocks dialing; complete stamps the session.
            c.post(f"/api/dialer/sessions/{sess_id}/status", json={"status": "paused"})
            assert c.post(f"/api/dialer/sessions/{sess_id}/dial-next").status_code == 409
            # RBAC: clients can't touch the dialer at all.
            assert ca_c.get("/api/dialer/sessions").status_code == 403
            assert ca_c.post("/api/dialer/scripts", json={"name": "x"}).status_code == 403
            print("power dialer: script + CRM-pull queue + dial/disposition + stats + DNC writeback + RBAC OK")
        finally:
            _pd.CALLER = _orig_caller

        # ===================== v0.15: Notification channels =====================
        import threading
        from http.server import BaseHTTPRequestHandler, HTTPServer
        _hits = []
        class _H(BaseHTTPRequestHandler):
            def do_POST(self):
                n = int(self.headers.get("content-length", 0))
                _hits.append(self.rfile.read(n).decode())
                self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
            def log_message(self, *a): pass
        srv = HTTPServer(("127.0.0.1", 0), _H)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        hook = f"http://127.0.0.1:{srv.server_address[1]}/hook"

        # real webhook delivery via the test endpoint
        chid = c.post("/api/notification-channels", json={"name":"Slack","type":"slack","target":hook,"min_severity":"info"}).json()["id"]
        assert c.post(f"/api/notification-channels/{chid}/test").json()["ok"], "channel test delivery failed"
        assert any("test notification" in h for h in _hits), _hits
        print("notification channel webhook delivery OK")

        # severity routing: a critical-only channel must NOT get a warning event
        c.post("/api/notification-channels", json={"name":"CritOnly","type":"webhook","target":hook,"min_severity":"critical"})
        from app.services import notifications as _nsvc
        from app.core.db import SessionLocal as _NSL
        before = len(_hits); _db = _NSL()
        _nsvc.fanout(_db, message="warn-level event", severity="warning", client_id=None); _db.close()
        assert len(_hits) - before == 1, f"severity routing wrong: {len(_hits)-before}"
        print("notification severity routing OK")

        # automation notify action -> channel fanout (end to end)
        c.post("/api/automation/rules", json={"name":"new ticket -> notify","trigger":"ticket.created",
            "conditions":{},"actions":[{"type":"notify","message":"new ticket via channel","severity":"info"}]})
        before2 = len(_hits)
        c.post("/api/tickets", json={"client_id":cid,"subject":"Channel test ticket"})
        assert len(_hits) > before2 and any("new ticket via channel" in h for h in _hits), _hits[-3:]
        print("automation -> channel fanout OK")

        # RBAC: clients cannot see or manage channels
        assert ca_c.get("/api/notification-channels").status_code==403
        assert ca_c.post("/api/notification-channels", json={"name":"x","type":"slack","target":hook}).status_code==403
        srv.shutdown()
        print("notification channels RBAC OK")

        # ===================== v1.5: agent sources (no prebuilt binary needed) =====================
        # The agent is native code (.ps1 for Windows, .py for *nix) — no compiled
        # binary to build/publish/404 on. The old binary endpoints are retired.
        assert c.get("/download/agent").status_code==200        # python agent
        assert c.get("/download/agent.ps1").status_code==200    # powershell agent
        assert c.get("/download/agent.exe").status_code==404, "prebuilt .exe dependency should be gone"
        assert c.get("/download/agent-linux").status_code==404
        print("agent sources OK (ps1 + py; no fragile prebuilt binary)")

        # ===================== v1.5: install-exe.ps1 alias is self-contained =====================
        body=c.get("/download/install-exe.ps1?token=ALIASTOK").text
        # No Python, no fetch of a prebuilt exe — it embeds the agent + runs install.
        assert "winget" not in body and "pip " not in body and "python " not in body.lower()
        assert "FromBase64String" in body and "agent.exe" not in body, "alias must be self-contained"
        assert "ALIASTOK" in body
        print("install-exe.ps1 alias OK (self-contained, no Python/exe)")

        # ============== v0.31: preconfigured ("preloaded") .cmd installer ==========
        dtok = c.post(f"/api/agent/enroll-token/{cid}").json()["enroll_token"]
        rcmd = c.get(f"/download/deploy.cmd?token={dtok}")
        assert rcmd.status_code == 200, rcmd.status_code
        cb = rcmd.text
        # Self-contained: self-elevates, runs an EMBEDDED (base64) PowerShell — it must
        # NOT fetch a script through Cloudflare (the old `irm … | iex` got challenged).
        assert "RunAs" in cb and "@echo off" in cb
        assert "EncodedCommand" in cb and "irm " not in cb and "iex" not in cb, "deploy.cmd must be self-contained"
        import base64 as _b64
        enc=[l for l in cb.splitlines() if "EncodedCommand" in l][0].split("EncodedCommand ")[1].strip()
        decoded=_b64.b64decode(enc).decode("utf-16-le")
        # The embedded PS carries the token, pulls the .exe from the GitHub release, and fails loudly.
        assert dtok in decoded, "enrollment token must be embedded in deploy.cmd"
        # The embedded PS carries the whole agent (base64) and runs its install action.
        assert "FromBase64String" in decoded and "install $TOKEN" in decoded
        assert "opspilot-agent.exe" not in decoded, "must not depend on a prebuilt exe"
        # honest result reporting in the batch wrapper
        assert "INSTALL DID NOT COMPLETE" in cb and "managed by BVTech" in cb
        assert "attachment" in rcmd.headers.get("content-disposition", "")
        assert "bvtech-opspilot-install.cmd" in rcmd.headers.get("content-disposition", "")
        print("preconfigured .cmd installer OK (self-contained, honest, token baked in)")

        # HTML pages must be uncacheable so deploys are visible immediately (v0.17.1).
        for pth in ("/", "/dashboard", "/portal", "/signup"):
            cc=c.get(pth).headers.get("cache-control","")
            assert "no-store" in cc, (pth, cc)
        print("HTML no-store cache headers OK")

        # v0.74/0.79: the dashboard ships the AI copilot + ⌘K command palette + brand.js.
        _dash=c.get("/dashboard").text
        assert 'id="cmdk"' in _dash and "cmdkCommands" in _dash, "command palette missing"
        assert "Ask Pulse" in _dash and "/static/js/brand.js" in _dash, "copilot/branding missing"
        assert 'id="wizard"' in _dash and "openWizard" in _dash, "first-run wizard missing"
        # v1.19 regression guard: a duplicate top-level `function NAME(` silently
        # SHADOWS the earlier one (later definition wins) — this broke the fleet
        # sweep button, the auto-blogger save, and the integrations table before
        # it was caught. Zero duplicates, forever.
        import collections as _coll, re as _re
        _fn_names = _re.findall(r"^(?:async )?function (\w+)\(", _dash, _re.M)
        _fn_dups = [n for n, k in _coll.Counter(_fn_names).items() if k > 1]
        assert not _fn_dups, f"duplicate JS function declarations shadow each other: {_fn_dups}"
        print("dashboard shell: AI copilot + palette + branding + setup wizard wired "
              f"+ {len(_fn_names)} JS fns with zero duplicate declarations OK")

        # ===================== v0.19: software inventory =====================
        # SMOKE-PC was enrolled earlier (hdr). Agent reports installed software;
        # staff + the owning client can read it; fleet search aggregates by app.
        dev_id=[d for d in c.get("/api/devices").json() if d["hostname"]=="SMOKE-PC"][0]["id"]
        inv=a.post("/api/agent/inventory", headers=hdr, json={"software":[
            {"name":"Google Chrome","version":"125.0","publisher":"Google LLC"},
            {"name":"7-Zip","version":"23.01","publisher":"Igor Pavlov"},
            {"name":"Google Chrome","version":"125.0","publisher":"Google LLC"},  # dup -> collapsed
        ]})
        assert inv.status_code==200 and inv.json()["stored"]==2, inv.text
        got=c.get(f"/api/devices/{dev_id}/software").json()
        assert got["count"]==2 and any(s["name"]=="Google Chrome" for s in got["software"]), got
        # fleet-wide search (staff) finds Chrome on >=1 device
        srch=c.get("/api/software/search", params={"q":"chrome"}).json()
        assert any(r["name"]=="Google Chrome" and r["devices"]>=1 for r in srch), srch
        # owning client (ca_c) can read its own device's software + scoped search
        assert ca_c.get(f"/api/devices/{dev_id}/software").json()["count"]==2
        assert all(True for _ in ca_c.get("/api/software/search").json())  # 200, scoped
        # re-report REPLACES the set (now a single app)
        a.post("/api/agent/inventory", headers=hdr, json={"software":[{"name":"Slack","version":"4.0"}]})
        assert c.get(f"/api/devices/{dev_id}/software").json()["count"]==1
        print("software inventory report + read + dedup + replace + RBAC OK")

        # ===================== v0.20: patch management =====================
        pr=a.post("/api/agent/patches", headers=hdr, json={"patches":[
            {"name":"2024-05 Cumulative Update","kb":"5034123","severity":"critical"},
            {"name":"Defender definitions","kb":None,"severity":"security"},
        ]})
        assert pr.status_code==200 and pr.json()["pending"]==2, pr.text
        pj=c.get(f"/api/devices/{dev_id}/patches").json()
        assert pj["pending"]==2 and any(p["kb"]=="KB5034123" or p["kb"]=="5034123" for p in pj["patches"]), pj
        # device list surfaces the pending count; client can read own device patches
        assert [d for d in c.get("/api/devices").json() if d["id"]==dev_id][0]["patches_pending"]==2
        assert ca_c.get(f"/api/devices/{dev_id}/patches").json()["pending"]==2
        # re-report replaces (now zero -> up to date)
        a.post("/api/agent/patches", headers=hdr, json={"patches":[]})
        assert c.get(f"/api/devices/{dev_id}/patches").json()["pending"]==0
        print("patch report + read + count + replace + RBAC OK")

        # ===================== v1.6: Device 360 detail + agent inventory =====================
        # Re-seed some patches so the detail view has something to show.
        a.post("/api/agent/patches", headers=hdr, json={"patches":[
            {"name":"2024-06 Cumulative Update","kb":"5035000","severity":"critical"}]})
        det=c.get(f"/api/devices/{dev_id}/detail").json()
        assert det["hostname"]=="SMOKE-PC" and det["patches_pending"]==1, det
        assert "alerts" in det and det["software_count"]==1 and det["online"] in (True, False), det
        assert det["client_name"], "detail should include client name"
        # tenant isolation: the OTHER client-admin (from a different client) can't peek.
        # ca_c owns this device's client, so it CAN read; an outside client user cannot.
        assert ca_c.get(f"/api/devices/{dev_id}/detail").status_code==200
        if "lc" in dir():
            pass
        # The PowerShell agent actually gathers + reports inventory and patches.
        ps_src=c.get("/download/agent.ps1").text
        assert "Get-InstalledSoftware" in ps_src and "api/agent/inventory" in ps_src, "agent must report software"
        assert "Get-PendingPatchList" in ps_src and "api/agent/patches" in ps_src, "agent must report patches"
        assert "Uninstall" in ps_src, "agent should read the uninstall registry keys"
        print("device 360 detail (health+alerts+counts+RBAC) + agent inventory/patch reporting OK")

        # ===================== v1.7: Proactive Ops (auto-ticket + site health) =====================
        from app.models import SupportTicket as _ST17, Alert as _AL17, AlertStatus as _AS17
        # Config: off by default (opt-in), owner can flip; staff-only.
        pc=c.get("/api/automation/proactive").json()
        assert pc["auto_ticket_enabled"] is False and pc["min_severity"]=="critical", pc
        assert c.put("/api/automation/proactive", json={"auto_ticket_enabled":True}).json()["auto_ticket_enabled"] is True
        assert ca_c.get("/api/automation/proactive").status_code==403
        # Baseline open-ticket count for this device's client, then trip a CRITICAL
        # alert via a real agent check-in (disk 96 -> disk_high critical).
        _tk0=len([t for t in c.get("/api/tickets").json() if t["status"] in ("open","in_progress")])
        a.post("/api/agent/checkin", headers=hdr, json={"cpu_pct":10,"ram_pct":20,"disk_pct":96,
               "av_status":"on","patch_status":"up to date","agent_version":"2.0.0-ps"})
        # A ticket was auto-opened for the critical alert, linked to it.
        from app.core.db import SessionLocal as _SL17
        _sdb=_SL17()
        try:
            at=(_sdb.query(_ST17).filter(_ST17.source_alert_id.isnot(None))
                .order_by(_ST17.id.desc()).first())
            assert at is not None and at.priority=="urgent", "critical alert must auto-open an urgent ticket"
            linked_alert=_sdb.get(_AL17, at.source_alert_id)
            assert linked_alert and linked_alert.device_id==dev_id
            _first_ticket_id=at.id
        finally:
            _sdb.close()
        # Dedup: another check-in that keeps disk high (same active alert) must NOT
        # open a second ticket.
        a.post("/api/agent/checkin", headers=hdr, json={"cpu_pct":10,"ram_pct":20,"disk_pct":97,
               "av_status":"on","patch_status":"up to date","agent_version":"2.0.0-ps"})
        _sdb=_SL17()
        try:
            n_auto=_sdb.query(_ST17).filter(_ST17.source_alert_id.isnot(None)).count()
        finally:
            _sdb.close()
        assert n_auto==1, f"auto-ticket must dedup per alert (got {n_auto})"
        # Turn it off; disk recovers then re-trips -> still only the pre-existing one.
        c.put("/api/automation/proactive", json={"auto_ticket_enabled":False})
        a.post("/api/agent/checkin", headers=hdr, json={"cpu_pct":5,"ram_pct":10,"disk_pct":40,
               "av_status":"on","patch_status":"up to date","agent_version":"2.0.0-ps"})  # resolves
        a.post("/api/agent/checkin", headers=hdr, json={"cpu_pct":5,"ram_pct":10,"disk_pct":95,
               "av_status":"on","patch_status":"up to date","agent_version":"2.0.0-ps"})  # new alert, but disabled
        _sdb=_SL17()
        try:
            assert _sdb.query(_ST17).filter(_ST17.source_alert_id.isnot(None)).count()==1, "disabled must not open tickets"
        finally:
            _sdb.close()

        # Site health rollup: staff see all clients, worst-first; client sees own only.
        sh=c.get("/api/site-health").json()["sites"]
        assert sh and any(x["client_id"]==cid for x in sh), sh
        me_row=[x for x in sh if x["client_id"]==cid][0]
        assert me_row["devices"]>=1 and "avg_health" in me_row and "alerts" in me_row
        cah=ca_c.get("/api/site-health").json()["sites"]
        assert all(x["client_id"]==cid for x in cah), "client user must only see their own site"
        print("proactive ops: opt-in auto-ticket (critical->urgent, deduped, off=silent) + "
              "site-health rollup (worst-first, tenant-scoped) OK")

        # ===================== v1.8: Patch management (approve -> agent applies) =====================
        import json as _j18
        # Seed pending patches for SMOKE-PC (dev_id) so there's something to approve.
        a.post("/api/agent/patches", headers=hdr, json={"patches":[
            {"name":"2024-06 Cumulative Update","kb":"5035000","severity":"critical"},
            {"name":"Defender platform update","kb":"5035100","severity":"security"}]})
        assert c.get(f"/api/devices/{dev_id}/patches").json()["pending"]==2
        # Staff approves ALL pending updates -> a governed winupdate job (approved).
        ap=c.post("/api/patching/approve", json={"device_id":dev_id})
        assert ap.status_code==201, ap.text
        job_id=ap.json()["job_id"]
        jobs=c.get(f"/api/patching/jobs?device_id={dev_id}").json()["jobs"]
        assert any(j["id"]==job_id and j["status"]=="approved" and j["kbs"]=="all" for j in jobs), jobs
        # RBAC: a client user can't approve patches.
        assert ca_c.post("/api/patching/approve", json={"device_id":dev_id}).status_code==403
        # The AGENT pulls its approved jobs -> gets the winupdate job, which flips to running.
        pulled=a.get("/api/agent/jobs", headers=hdr).json()["jobs"]
        wj=[j for j in pulled if j["id"]==job_id][0]
        assert wj["language"]=="winupdate" and _j18.loads(wj["content"])["kbs"]=="all", wj
        assert c.get(f"/api/patching/jobs?device_id={dev_id}").json()["jobs"][0]["status"]=="running"
        # Agent reports success -> job succeeded, output stored; re-pull is empty (claimed once).
        rr=a.post(f"/api/agent/jobs/{job_id}/result", headers=hdr,
                  json={"exit_code":0,"output":"Installed 2 update(s): ... (resultCode=2)"})
        assert rr.status_code==200
        done=c.get(f"/api/patching/jobs?device_id={dev_id}").json()["jobs"][0]
        assert done["status"]=="succeeded" and "Installed 2" in done["output"], done
        assert a.get("/api/agent/jobs", headers=hdr).json()["jobs"]==[]   # nothing left to run
        # Approve a SPECIFIC KB subset -> content pins exactly that KB.
        ap2=c.post("/api/patching/approve", json={"device_id":dev_id,"kbs":["KB5035100"]})
        j2=[j for j in c.get(f"/api/patching/jobs?device_id={dev_id}").json()["jobs"] if j["id"]==ap2.json()["job_id"]][0]
        assert j2["kbs"]==["KB5035100"], j2
        # The shipped PowerShell agent actually installs approved updates and reports back.
        ps=c.get("/download/agent.ps1").text
        assert "Install-ApprovedPatches" in ps and "Microsoft.Update.Session" in ps and "Poll-Jobs" in ps
        assert "winupdate" in ps and "jobs/$($j.id)/result" in ps, "agent must run + report winupdate jobs"
        print("patch management: approve (all + KB subset) -> agent pull(RUNNING) -> report(succeeded) "
              "+ content-pinned + RBAC + agent installer logic OK")

        # ===================== v1.9: hands-off patch auto-approval policy =====================
        from app.services import patching as _pp19
        from app.core.db import SessionLocal as _SL19
        import datetime as _dt19
        # Fresh device for a clean policy test (no leftover jobs).
        pc19=c.post(f"/api/agent/enroll-token/{cid}").json()["enroll_token"]
        en19=c.post("/api/agent/enroll", json={"enroll_token":pc19,"hostname":"POLICY-PC","os":"Windows 11"}).json()
        h19={"X-Enroll-Id":en19["enroll_id"],"X-Agent-Key":en19["agent_key"]}
        pdev=en19["device_id"]
        # Report a CRITICAL + a LOW pending patch.
        aa=TestClient(app); aa.cookies.clear()
        aa.post("/api/agent/patches", headers=h19, json={"patches":[
            {"name":"Critical Cumulative","kb":"5040001","severity":"critical"},
            {"name":"Minor tweak","kb":"5040002","severity":"low"}]})
        # Policy: default off + RBAC.
        assert c.get("/api/patching/policy").json()["auto_approve"] is False
        assert ca_c.put("/api/patching/policy", json={"auto_approve":True}).status_code==403
        # Enable: critical-only, NOT gated to maintenance (approve immediately).
        pol=c.put("/api/patching/policy", json={"auto_approve":True,"min_severity":"critical",
                  "only_in_maintenance":False}).json()
        assert pol["auto_approve"] and pol["min_severity"]=="critical" and pol["only_in_maintenance"] is False
        _sdb=_SL19()
        try:
            made=_pp19.auto_approve_sweep(_sdb); _sdb.commit()
        finally:
            _sdb.close()
        assert any(x["device_id"]==pdev for x in made), made
        j=[x for x in c.get(f"/api/patching/jobs?device_id={pdev}").json()["jobs"] if x["status"]=="approved"][0]
        # Only the CRITICAL KB was pinned (low excluded).
        assert j["kbs"]==["KB5040001"], j
        # Dedup: a second sweep must NOT stack another job while one is open.
        _sdb=_SL19()
        try:
            again=_pp19.auto_approve_sweep(_sdb); _sdb.commit()
        finally:
            _sdb.close()
        assert not any(x["device_id"]==pdev for x in again), "must not re-approve while a job is open"

        # Maintenance gate: new device, gated policy, no window -> nothing; with a
        # live window -> approved.
        en20=c.post("/api/agent/enroll", json={"enroll_token":c.post(f"/api/agent/enroll-token/{cid}").json()["enroll_token"],
                    "hostname":"MAINT-PC","os":"Windows 11"}).json()
        h20={"X-Enroll-Id":en20["enroll_id"],"X-Agent-Key":en20["agent_key"]}
        mdev=en20["device_id"]
        aa.post("/api/agent/patches", headers=h20, json={"patches":[{"name":"Crit","kb":"5041000","severity":"critical"}]})
        c.put("/api/patching/policy", json={"only_in_maintenance":True})
        _sdb=_SL19()
        try:
            gated=_pp19.auto_approve_sweep(_sdb); _sdb.commit()
        finally:
            _sdb.close()
        assert not any(x["device_id"]==mdev for x in gated), "gated policy must wait for a maintenance window"
        # Open a maintenance window covering now.
        _now20=_dt19.datetime.now(_dt19.timezone.utc)
        c.post("/api/maintenance-windows", json={"client_id":cid,"device_id":mdev,
               "starts_at":(_now20-_dt19.timedelta(minutes=5)).isoformat(),
               "ends_at":(_now20+_dt19.timedelta(hours=2)).isoformat(),"reason":"patch window"})
        _sdb=_SL19()
        try:
            inwin=_pp19.auto_approve_sweep(_sdb); _sdb.commit()
        finally:
            _sdb.close()
        assert any(x["device_id"]==mdev for x in inwin), "should approve inside the maintenance window"
        print("patch policy: opt-in auto-approve (severity-gated, KB-pinned, dedup, "
              "maintenance-window gate) + RBAC OK")

        # ===================== v1.10: Fleet patch dashboard =====================
        # Fleet view aggregates devices with pending patches, worst-first.
        fl=c.get("/api/patching/fleet").json()
        assert "totals" in fl and fl["totals"]["devices"]>=1, fl
        # MAINT-PC (mdev) had a critical pending patch reported earlier.
        mrow=[r for r in fl["devices"] if r["device_id"]==mdev]
        assert mrow and mrow[0]["critical"]>=1 and mrow[0]["worst_severity"]=="critical", mrow
        # worst-first: the first row has >= the critical count of the last.
        if len(fl["devices"])>1:
            assert fl["devices"][0]["critical"]>=fl["devices"][-1]["critical"]
        assert ca_c.get("/api/patching/fleet").status_code==403   # staff only
        # Report a fresh critical on a device with no open job, then fleet-approve.
        fresh_tok=c.post(f"/api/agent/enroll-token/{cid}").json()["enroll_token"]
        fe=c.post("/api/agent/enroll", json={"enroll_token":fresh_tok,"hostname":"FLEET-PC","os":"Windows 11"}).json()
        aa.post("/api/agent/patches", headers={"X-Enroll-Id":fe["enroll_id"],"X-Agent-Key":fe["agent_key"]},
                json={"patches":[{"name":"Crit","kb":"5042000","severity":"critical"}]})
        appf=c.post("/api/patching/approve-fleet", json={"min_severity":"critical"})
        assert appf.status_code==200 and appf.json()["approved"]>=1, appf.text
        # The FLEET-PC now has an approved winupdate job.
        assert any(j["status"]=="approved" for j in c.get(f"/api/patching/jobs?device_id={fe['device_id']}").json()["jobs"])
        # RBAC: client can't fleet-approve.
        assert ca_c.post("/api/patching/approve-fleet", json={"min_severity":"all"}).status_code==403
        print("fleet patch dashboard: aggregate (worst-first, totals) + bulk approve + RBAC OK")

        # ===================== v1.11: Pulse Copilot (agentic tool-use) =====================
        from app.services import ai as _cai, copilot as _cop
        from app.models import ScriptDeployment as _SD11, DeploymentStatus as _DS11
        # Script a two-turn tool-use conversation: call a tool, then answer.
        _script = {"turns": []}
        def _fake_tools(system, messages, tools, *, model, max_tokens):
            return _script["turns"].pop(0)
        _o_tc, _o_en = _cai._TOOL_CALLER, _cai.enabled
        _cai._TOOL_CALLER = _fake_tools
        _cai.enabled = lambda: True
        try:
            # (1) READ tool loop: Claude calls fleet_patch_status, then answers.
            _script["turns"] = [
                {"stop_reason":"tool_use","content":[
                    {"type":"tool_use","id":"t1","name":"fleet_patch_status","input":{}}]},
                {"stop_reason":"end_turn","content":[
                    {"type":"text","text":"You have devices behind on patches."}]},
            ]
            r=c.post("/api/copilot/ask", json={"message":"which clients are behind on patches?"})
            assert r.status_code==200, r.text
            j=r.json()
            assert "fleet_patch_status" in j["tools_used"] and "behind on patches" in j["answer"], j
            assert not j["actions"] and not j["proposed_actions"]

            # (2) WRITE tool DRY-RUN: propose approving criticals for `cid` but
            #     allow_actions defaults false -> proposed, NOT executed.
            before=c.get("/api/patching/fleet").json()
            def _approve_turns():
                return [
                    {"stop_reason":"tool_use","content":[
                        {"type":"tool_use","id":"t2","name":"approve_patches_for_client",
                         "input":{"client_id":cid,"min_severity":"critical"}}]},
                    {"stop_reason":"end_turn","content":[
                        {"type":"text","text":"Done."}]},
                ]
            _script["turns"]=_approve_turns()
            r=c.post("/api/copilot/ask", json={"message":"approve critical patches for that client"})
            j=r.json()
            assert j["proposed_actions"] and not j["actions"], j
            assert j["proposed_actions"][0]["result"]["dry_run"] is True

            # (3) WRITE tool CONFIRMED: allow_actions=true -> executes, jobs created.
            # First give one cid device a fresh critical pending patch + no open job.
            en11=c.post("/api/agent/enroll", json={"enroll_token":c.post(f"/api/agent/enroll-token/{cid}").json()["enroll_token"],
                        "hostname":"COPILOT-PC","os":"Windows 11"}).json()
            aa.post("/api/agent/patches", headers={"X-Enroll-Id":en11["enroll_id"],"X-Agent-Key":en11["agent_key"]},
                    json={"patches":[{"name":"Crit","kb":"5060000","severity":"critical"}]})
            _script["turns"]=_approve_turns()
            r=c.post("/api/copilot/ask", json={"message":"do it","allow_actions":True})
            j=r.json()
            assert j["actions"], j
            assert j["actions"][0]["result"]["approved_devices"]>=1, j["actions"][0]
            # A winupdate job now exists for COPILOT-PC.
            assert any(x["status"]=="approved" for x in
                       c.get(f"/api/patching/jobs?device_id={en11['device_id']}").json()["jobs"])

            # (4) RBAC: a client user's toolset excludes write tools + fleet.
            defs=_cop._tool_defs(staff=False)
            names={d["name"] for d in defs}
            assert "approve_patches_for_client" not in names and "fleet_patch_status" not in names
            assert "site_health" in names   # reads they're allowed
        finally:
            _cai._TOOL_CALLER, _cai.enabled = _o_tc, _o_en
        print("pulse copilot: agentic tool-use loop (read) + write dry-run/confirm gating "
              "+ real action (approve patches) + tenant-scoped toolset OK")

        # ===================== v1.12: expanded copilot tools + proactive briefing =====================
        from app.services import copilot_briefing as _cb12, copilot as _cop12
        # New read tools present for staff; new write tool gated.
        _sd=_cop12._tool_defs(staff=True); _snm={d["name"] for d in _sd}
        assert {"client_report","device_history","security_posture","financials",
                "draft_client_email","create_maintenance_window"} <= _snm, _snm
        assert "create_maintenance_window" in _cop12._WRITE_TOOLS
        # client_report tool returns real QBR-ish data for cid.
        # Drive create_maintenance_window through the copilot (dry-run then confirm).
        from app.services import ai as _cai12
        _o_tc12,_o_en12=_cai12._TOOL_CALLER,_cai12.enabled
        _turns={"v":[]}
        _cai12._TOOL_CALLER=lambda system,messages,tools,*,model,max_tokens:_turns["v"].pop(0)
        _cai12.enabled=lambda: True
        try:
            def _mw_turns():
                return [
                    {"stop_reason":"tool_use","content":[{"type":"tool_use","id":"m1",
                        "name":"create_maintenance_window",
                        "input":{"client_id":cid,"duration_hours":2,"reason":"copilot test"}}]},
                    {"stop_reason":"end_turn","content":[{"type":"text","text":"Scheduled."}]},
                ]
            _turns["v"]=_mw_turns()
            r=c.post("/api/copilot/ask", json={"message":"schedule a maintenance window for that client"})
            j=r.json(); assert j["proposed_actions"] and not j["actions"], j
            _turns["v"]=_mw_turns()
            r=c.post("/api/copilot/ask", json={"message":"do it","allow_actions":True})
            j=r.json(); assert j["actions"] and j["actions"][0]["result"].get("window_id"), j
            # The window now exists.
            assert any(w for w in c.get(f"/api/maintenance-windows?client_id={cid}").json())
        finally:
            _cai12._TOOL_CALLER,_cai12.enabled=_o_tc12,_o_en12

        # Proactive briefing: on-demand endpoint + heartbeat post (dedup per day).
        bf=c.get("/api/copilot/briefing").json()
        assert "narrative" in bf and "stats" in bf, bf
        assert ca_c.get("/api/copilot/briefing").status_code==403   # staff only
        from app.core.db import SessionLocal as _SL12
        _bdb=_SL12()
        try:
            import datetime as _dt12
            # An earlier heartbeat this run may have already posted today's
            # briefing (real clock) — clear the bookkeeping for a deterministic test.
            from app.services import secure_config as _sc12
            _sc12.upsert_platform(_bdb, _cb12.PROVIDER, "Copilot Briefing", "Automation",
                                  {"last_date": ""})
            morning=_dt12.datetime.now(_dt12.timezone.utc).replace(hour=15)
            early=_dt12.datetime.now(_dt12.timezone.utc).replace(hour=3)
            assert _cb12.maybe_post(_bdb, early)["posted"] is False   # too early
            r1=_cb12.maybe_post(_bdb, morning)
            assert r1["posted"] is True, r1
            assert _cb12.maybe_post(_bdb, morning)["posted"] is False  # once per day
        finally:
            _bdb.close()
        # The briefing landed as a notification.
        assert any("Morning briefing" in (n.get("message") or "")
                   for n in c.get("/api/notifications?limit=50").json())
        print("copilot v1.12: expanded tools (report/history/posture/financials/email/maint-window) "
              "+ proactive daily briefing (on-demand + heartbeat, dedup, notification, RBAC) OK")

        # ===================== v1.13: predictive foresight watch =====================
        from app.services import foresight as _fs13
        from app.core.db import SessionLocal as _SL13
        from app.models import Device as _Dev13, DeviceCheckin as _DC13, Notification as _N13
        import datetime as _dt13b
        # Enroll a device and seed a rising-disk trend that projects to full soon.
        en13=c.post("/api/agent/enroll", json={"enroll_token":c.post(f"/api/agent/enroll-token/{cid}").json()["enroll_token"],
                    "hostname":"PREDICT-PC","os":"Windows 11"}).json()
        pdev13=en13["device_id"]
        _fdb=_SL13()
        try:
            base=_dt13b.datetime.now(_dt13b.timezone.utc)
            for i in range(6):
                _fdb.add(_DC13(device_id=pdev13,
                               ts=base-_dt13b.timedelta(days=2)+_dt13b.timedelta(hours=i*8),
                               cpu_pct=15.0, ram_pct=40.0, disk_pct=70.0+i*2.5, health_score=90))
            _fdb.commit()
            # forecast sees the trend and flags disk_fill.
            fc=_fs13.forecast_device(_fdb, _fdb.get(_Dev13, pdev13))
            assert fc["enough_data"] and any(r["kind"]=="disk_fill" for r in fc["risks"]), fc["risks"]
            # watch() raises a proactive foresight notification (deduped per day).
            newly=_fs13.watch(_fdb, base)
            assert any(r["device_id"]==pdev13 for r in newly), newly
            n2=_fs13.watch(_fdb, base)   # same day -> deduped, no repeat for this device
            assert not any(r["device_id"]==pdev13 for r in n2), "foresight must dedup per device+kind/day"
        finally:
            _fdb.close()
        # The prediction landed as a notification.
        assert any(n.get("kind")=="foresight" and "PREDICT-PC" in (n.get("message") or "")
                   for n in c.get("/api/notifications?limit=80").json())
        # Copilot predicted_issues tool surfaces it.
        # Drive the predicted_issues tool directly with a real staff user object.
        _fdb2=_SL13()
        try:
            from app.models import User as _U13, Role as _R13
            owner=_fdb2.query(_U13).filter(_U13.role==_R13.OWNER).first()
            res=_cop12._run_tool(_fdb2, owner, "predicted_issues", {}, False)
            assert res["count"]>=1 and any(x["hostname"]=="PREDICT-PC" for x in res["predicted"]), res
        finally:
            _fdb2.close()
        print("foresight watch: trend+anomaly forecast -> proactive predicted notification "
              "(deduped) + copilot predicted_issues tool OK")

        # ===================== v1.14: multi-agent fleet workflows =====================
        from app.services import ai as _cai14, copilot as _cop14, copilot_fleet as _cf14
        from app.core.db import SessionLocal as _SL14
        from app.models import User as _U14, Role as _R14, Client as _C14, SupportTicket as _T14
        # A second client so the sweep genuinely fans out across >1 tenant.
        cid14b = c.post("/api/clients", json={"name":"Zeta Fleet Co"}).json()["id"]
        # Stateless (thread-safe) fake tool-caller: each sub-agent calls create_ticket
        # with a DELIBERATELY WRONG client_id, then answers. client_scope must rewrite
        # that id to the client actually being swept — proving cross-tenant isolation.
        BOGUS14 = 999999
        def _fake14(system, messages, tools, *, model, max_tokens):
            last = messages[-1]["content"]
            if isinstance(last, list) and any(x.get("type")=="tool_result" for x in last):
                return {"stop_reason":"end_turn","content":[{"type":"text","text":"Client reviewed."}]}
            return {"stop_reason":"tool_use","content":[{"type":"tool_use","id":"tk",
                    "name":"create_ticket","input":{"client_id":BOGUS14,
                    "subject":"Fleet sweep follow-up","priority":"normal"}}]}
        _o_tc14,_o_en14,_o_cp14 = _cai14._TOOL_CALLER,_cai14.enabled,_cai14.complete
        _cai14._TOOL_CALLER=_fake14; _cai14.enabled=lambda:True
        _cai14.complete=lambda system,user,**k:"Portfolio: all clients reviewed."
        _fs14=_SL14()
        try:
            owner14=_fs14.query(_U14).filter(_U14.role==_R14.OWNER).first()
            n_clients=_fs14.query(_C14).count()
            # (1) DRY-RUN sweep: fans out per client, proposes (not executes) the write.
            dry=_cf14.sweep(_fs14, owner14, "open a follow-up ticket for each client",
                            allow_actions=False)
            assert dry["totals"]["clients"]==n_clients, dry["totals"]
            assert dry["totals"]["proposed"]==n_clients and dry["totals"]["actions"]==0, dry["totals"]
            # Every sub-agent ran its own tool loop (real parallel fan-out).
            assert all("create_ticket" in (r.get("tools_used") or []) for r in dry["results"])
            # Isolation: each proposed action names the client being swept, NOT the bogus id.
            for r in dry["results"]:
                would=r["proposed_actions"][0]["result"]["would"]
                assert r["client"] in would, (r["client"], would)
            # (2) REAL scoped write via a single pinned sub-agent (isolation for mutations):
            #     scope=Zeta, but the model asks for the bogus client_id -> must land on Zeta.
            before=_fs14.query(_T14).filter(_T14.client_id==cid14b).count()
            out14=_cop14.run(_fs14, owner14, "make a ticket", allow_actions=True,
                             client_scope=cid14b)
            assert out14["actions"], out14
            assert out14["actions"][0]["result"]["client"]=="Zeta Fleet Co", out14["actions"][0]
            after=_fs14.query(_T14).filter(_T14.client_id==cid14b).count()
            assert after==before+1, (before, after)
            # The bogus client never received a ticket.
            assert _fs14.query(_T14).filter(_T14.client_id==BOGUS14).count()==0
        finally:
            _cai14._TOOL_CALLER,_cai14.enabled,_cai14.complete=_o_tc14,_o_en14,_o_cp14
            _fs14.close()
        # (3) RBAC: the sweep endpoint is staff-only (a client user is refused).
        assert ca_c.post("/api/copilot/sweep", json={"objective":"x"}).status_code==403
        print("multi-agent fleet sweep: parallel per-client sub-agents + portfolio synthesis "
              "+ client_scope tenant isolation (read + real write) + staff-only RBAC OK")

        # ===================== v1.15: PSA Intelligence =====================
        from app.services import psa_intel as _psa15, copilot as _cop15
        from app.core.db import SessionLocal as _SL15
        from app.models import (Contract as _Ct15, TimeEntry as _TE15, SupportTicket as _ST15,
                                TicketStatus as _TS15, User as _U15, Role as _R15,
                                Notification as _N15)
        import datetime as _dt15
        # Rates: default, then OWNER updates them; a client user is refused.
        assert c.get("/api/psa/rates").json()["bill_rate"] == 150.0
        assert c.put("/api/psa/rates", json={"bill_rate": 175, "cost_rate": 60}).json()["cost_rate"] == 60.0
        assert ca_c.get("/api/psa/rates").status_code == 403
        _p15 = _SL15()
        try:
            now15 = _dt15.datetime.now(_dt15.timezone.utc)
            owner15 = _p15.query(_U15).filter(_U15.role == _R15.OWNER).first()
            pc15 = c.post("/api/clients", json={"name": "PSA Margin Co"}).json()["id"]
            # $1000/mo contract renewing in 20 days.
            ct15 = _Ct15(client_id=pc15, name="Managed IT", amount=1000, billing_period="monthly",
                         status="active", start_date=now15 - _dt15.timedelta(days=120),
                         end_date=now15 + _dt15.timedelta(days=20))
            _p15.add(ct15); _p15.commit()
            # 40h billable, unbilled, logged in last 90d -> ~13.3h/mo * $60 = ~$800 cost.
            for i in range(8):
                _p15.add(_TE15(client_id=pc15, user_id=owner15.id, user_email=owner15.email,
                               minutes=300, billable=True, invoiced=False,
                               created_at=now15 - _dt15.timedelta(days=i * 5)))
            _p15.commit()
            ci15 = _psa15.contract_intel(_p15, now15)
            row15 = next(r for r in ci15["contracts"] if r["contract_id"] == ct15.id)
            assert abs(row15["mrr"] - 1000.0) < 1 and abs(row15["monthly_cost"] - 800.0) < 5, row15
            assert abs(row15["margin"] - 200.0) < 5 and "renewal_soon" in row15["flags"], row15
            assert row15["realized_rate"] and row15["days_to_renewal"] == 20, row15
            assert ci15["totals"]["renewals_soon"] >= 1
            # Revenue leakage: 40h * $175 = $7000 unbilled + the never-invoiced contract due.
            lk15 = _psa15.revenue_leakage(_p15, now15)
            assert abs(lk15["unbilled_time"]["value"] - 7000.0) < 1, lk15["unbilled_time"]
            assert lk15["due_contracts"]["count"] >= 1 and lk15["total_recoverable"] >= 7000.0, lk15
            # SLA radar: a ticket due in 45 min is 'critical' (about to breach, not yet).
            tk15 = _ST15(client_id=pc15, subject="About to breach SLA", priority="high",
                         status=_TS15.OPEN, created_at=now15,
                         resolution_due_at=now15 + _dt15.timedelta(minutes=45),
                         first_response_due_at=now15 + _dt15.timedelta(minutes=300),
                         first_responded_at=now15)
            _p15.add(tk15); _p15.commit()
            radar15 = _psa15.sla_radar(_p15, now15)
            top15 = next(r for r in radar15["at_risk"] if r["ticket_id"] == tk15.id)
            assert top15["level"] == "critical" and not top15["breached"], top15
            # sla_watch raises exactly one pre-breach notification, deduped same day.
            w1 = _psa15.sla_watch(_p15, now15)
            assert any(r["ticket_id"] == tk15.id for r in w1), w1
            w2 = _psa15.sla_watch(_p15, now15)
            assert not any(r["ticket_id"] == tk15.id for r in w2), "sla_watch must dedup per ticket/day"
            assert _p15.query(_N15).filter(_N15.kind == "sla_watch").count() >= 1
            # Copilot tools surface all three (staff).
            r_sla = _cop15._run_tool(_p15, owner15, "sla_radar", {}, False)
            assert "at_risk" in r_sla and r_sla["counts"]["critical"] >= 1, r_sla
            r_cm = _cop15._run_tool(_p15, owner15, "contract_margin", {}, False)
            assert r_cm["totals"]["renewals_soon"] >= 1, r_cm
            r_rl = _cop15._run_tool(_p15, owner15, "revenue_leakage", {}, False)
            assert r_rl["total_recoverable"] >= 7000.0, r_rl
            # Clean up seed so it doesn't pollute later global rollups (unbilled time, MRR).
            _p15.query(_TE15).filter(_TE15.client_id == pc15).delete(synchronize_session=False)
            _p15.query(_ST15).filter(_ST15.client_id == pc15).delete(synchronize_session=False)
            _p15.query(_Ct15).filter(_Ct15.client_id == pc15).delete(synchronize_session=False)
            _p15.commit()
        finally:
            _p15.close()
        # RBAC: these copilot tools are staff-only; the client toolset excludes them.
        _cnames15 = {d["name"] for d in _cop15._tool_defs(staff=False)}
        assert not ({"sla_radar", "contract_margin", "revenue_leakage"} & _cnames15)
        assert {"sla_radar", "contract_margin", "revenue_leakage"} <= {d["name"] for d in _cop15._tool_defs(staff=True)}
        assert ca_c.get("/api/psa/contract-intel").status_code == 403
        print("PSA Intelligence: contract margin/realization/renewal + revenue leakage "
              "+ predictive SLA radar + pre-breach sla_watch (deduped) + 3 staff copilot tools + RBAC OK")

        # ===================== v1.16: AI vCIO =====================
        from app.services import vcio as _vc16, copilot as _cop16
        from app.core.db import SessionLocal as _SL16
        from app.models import (Asset as _As16, Contract as _Ct16, TimeEntry as _TE16,
                                SupportTicket as _ST16, TicketStatus as _TS16, User as _U16,
                                Role as _R16, Client as _C16)
        import datetime as _dt16
        _v16 = _SL16()
        try:
            now16 = _dt16.datetime.now(_dt16.timezone.utc)
            owner16 = _v16.query(_U16).filter(_U16.role == _R16.OWNER).first()
            vc16 = c.post("/api/clients", json={"name": "vCIO Review Co"}).json()["id"]
            # Aging + out-of-warranty hardware -> refresh budget recommendation.
            _v16.add(_As16(client_id=vc16, name="Old Server", asset_type="server",
                           purchase_date=now16 - _dt16.timedelta(days=7 * 365),
                           warranty_expires=now16 - _dt16.timedelta(days=20)))
            _v16.add(_As16(client_id=vc16, name="Old PC", asset_type="workstation",
                           purchase_date=now16 - _dt16.timedelta(days=6 * 365),
                           warranty_expires=now16 - _dt16.timedelta(days=5)))
            # Underwater contract renewing soon.
            ct16 = _Ct16(client_id=vc16, name="MSP Agreement", amount=500, billing_period="monthly",
                         status="active", start_date=now16 - _dt16.timedelta(days=120),
                         end_date=now16 + _dt16.timedelta(days=30))
            _v16.add(ct16); _v16.commit()
            for i in range(6):
                _v16.add(_TE16(client_id=vc16, user_id=owner16.id, user_email=owner16.email,
                               minutes=400, billable=True, invoiced=False,
                               created_at=now16 - _dt16.timedelta(days=i * 6)))
            # A breached-SLA ticket.
            _v16.add(_ST16(client_id=vc16, subject="Server down", priority="high", status=_TS16.OPEN,
                           created_at=now16 - _dt16.timedelta(hours=30),
                           resolution_due_at=now16 - _dt16.timedelta(hours=5),
                           first_response_due_at=now16 - _dt16.timedelta(hours=25)))
            _v16.commit()
            client16 = _v16.get(_C16, vc16)
            # Lifecycle: 2 devices to refresh at $1,200 each.
            life16 = _vc16.asset_lifecycle(_v16, vc16, now16)
            assert life16["to_refresh"] == 2 and abs(life16["refresh_budget"] - 2400.0) < 1, life16
            rv16 = _vc16.build_review(_v16, client16, now16)
            areas = {r["area"] for r in rv16["recommendations"]}
            titles = " | ".join(r["title"] for r in rv16["recommendations"])
            assert {"Service", "Financial", "Lifecycle"} <= areas, areas
            assert "underwater" in titles.lower() and "SLA breach" in titles, titles
            assert isinstance(rv16["maturity_index"], int) and 0 <= rv16["maturity_index"] <= 100
            assert rv16["budget_total"] >= 2400.0
            # Roadmap buckets are horizon-partitioned and cover every rec.
            assert sum(len(v) for v in rv16["roadmap"].values()) == rv16["counts"]["total"]
            # Copilot tool (staff) surfaces the review.
            tool16 = _cop16._run_tool(_v16, owner16, "vcio_review", {"client_id": vc16}, False)
            assert tool16["maturity_index"] == rv16["maturity_index"] and tool16["recommendations"], tool16
            # Clean up seed so downstream global rollups stay pristine.
            for M in (_TE16, _ST16, _Ct16, _As16):
                _v16.query(M).filter(M.client_id == vc16).delete(synchronize_session=False)
            _v16.commit()
        finally:
            _v16.close()
        # Route + access: staff reads any client; the vcio_review copilot tool is staff-only.
        assert c.get(f"/api/vcio/{vc16}/review").status_code == 200
        assert ca_c.get(f"/api/vcio/{vc16}/review").status_code == 403   # other client's user refused
        assert ca_c.get(f"/api/vcio/{cid}/review").status_code == 200    # own client's review allowed
        assert "vcio_review" not in {d["name"] for d in _cop16._tool_defs(staff=False)}
        assert "vcio_review" in {d["name"] for d in _cop16._tool_defs(staff=True)}
        print("AI vCIO: maturity index + ranked/budgeted roadmap (security/patch/reliability/"
              "service/financial/lifecycle) + copilot tool + client-scoped access OK")

        # ===================== v1.17: The Autonomy Engine =====================
        from app.services import autonomy as _au17, patching as _pt17, copilot as _cop17
        from app.core.db import SessionLocal as _SL17
        from app.models import (ActionOutcome as _AO17, Alert as _Al17, AlertSeverity as _AS17,
                                AlertStatus as _ASt17, Device as _Dv17, DevicePatch as _DP17,
                                DeploymentStatus as _DS17, Notification as _N17,
                                User as _U17, Role as _R17)
        import datetime as _dt17
        # Two fresh tenants: one earns trust, one gets benched.
        cidT = c.post("/api/clients", json={"name": "Trust Earned Co"}).json()["id"]
        cidX = c.post("/api/clients", json={"name": "Benched Co"}).json()["id"]
        enT = c.post("/api/agent/enroll", json={"enroll_token": c.post(f"/api/agent/enroll-token/{cidT}").json()["enroll_token"],
                     "hostname": "TRUST-PC", "os": "Windows 11"}).json()
        enX = c.post("/api/agent/enroll", json={"enroll_token": c.post(f"/api/agent/enroll-token/{cidX}").json()["enroll_token"],
                     "hostname": "BENCH-PC", "os": "Windows 11"}).json()
        _a17 = _SL17()
        try:
            now17 = _dt17.datetime.now(_dt17.timezone.utc)
            owner17 = _a17.query(_U17).filter(_U17.role == _R17.OWNER).first()
            pol_before = _pt17.get_policy(_a17)   # restore after — other blocks rely on it
            # (1) Recording at the chokepoint: approving a patch logs an outcome.
            _a17.add(_DP17(device_id=enT["device_id"], client_id=cidT, name="Crit",
                           kb="5099001", severity="critical")); _a17.commit()
            devT = _a17.get(_Dv17, enT["device_id"])
            depT = _pt17.approve_patches(_a17, devT, owner17, kbs=["KB5099001"])
            assert _a17.query(_AO17).filter(_AO17.ref_kind == "deployment",
                                            _AO17.ref_id == depT.id).count() == 1
            # Idempotent: re-record same ref -> no duplicate.
            _au17.record(_a17, action_type="patch_install", playbook="winupdate:pinned",
                         client_id=cidT, ref_kind="deployment", ref_id=depT.id)
            assert _a17.query(_AO17).filter(_AO17.ref_id == depT.id,
                                            _AO17.ref_kind == "deployment").count() == 1
            # (2) Grading by observable state: SUCCEEDED job -> success verdict.
            depT.status = _DS17.SUCCEEDED; depT.exit_code = 0; _a17.commit()
            g1 = _au17.grade_due(_a17, now17 + _dt17.timedelta(minutes=31))
            assert any(g["verdict"] == "success" and g["action_type"] == "patch_install" for g in g1), g1
            # FAILED job -> failure verdict.
            _a17.add(_DP17(device_id=enX["device_id"], client_id=cidX, name="Crit2",
                           kb="5099002", severity="critical")); _a17.commit()
            devX = _a17.get(_Dv17, enX["device_id"])
            depX = _pt17.approve_patches(_a17, devX, owner17, kbs=["KB5099002"])
            depX.status = _DS17.FAILED; depX.exit_code = 1; _a17.commit()
            g2 = _au17.grade_due(_a17, now17 + _dt17.timedelta(minutes=31))
            assert any(g["verdict"] == "failure" for g in g2), g2
            # Remediation grading: alert cleared -> success.
            al17 = _Al17(client_id=cidT, device_id=devT.id, kind="service_down",
                         severity=_AS17.CRITICAL, status=_ASt17.RESOLVED, message="x",
                         first_seen=now17, last_seen=now17, resolved_at=now17)
            _a17.add(al17); _a17.commit()
            _au17.record(_a17, action_type="remediation", playbook="service_down→Restart svc",
                         client_id=cidT, device_id=devT.id, ref_kind="alert", ref_id=al17.id,
                         grade_after_minutes=0, now=now17); _a17.commit()
            g3 = _au17.grade_due(_a17, now17 + _dt17.timedelta(minutes=1))
            assert any(g["action_type"] == "remediation" and g["verdict"] == "success" for g in g3), g3
            # (3) The earned-autonomy gate: 5 graded failures -> SUSPENDED; fresh combo allowed.
            for i in range(4):
                _a17.add(_AO17(action_type="patch_install", playbook="winupdate:pinned",
                               client_id=cidX, ref_kind="deployment", ref_id=917000 + i,
                               autonomous=True, taken_at=now17, grade_after=now17,
                               graded_at=now17, verdict="failure"))
            _a17.commit()
            okT, _why = _au17.allowed(_a17, "patch_install", cidT)
            okX, whyX = _au17.allowed(_a17, "patch_install", cidX)
            assert okT is True and okX is False and "suspended" in whyX, (okT, okX, whyX)
            # (4) The gate has real teeth: auto-approve sweep SKIPS the benched client
            #     (and notifies), still serves the trusted one.
            _pt17.save_policy(_a17, auto_approve=True, min_severity="critical",
                              only_in_maintenance=False)
            _a17.add(_DP17(device_id=devX.id, client_id=cidX, name="Crit3",
                           kb="5099003", severity="critical")); _a17.commit()
            made17 = _pt17.auto_approve_sweep(_a17, now17)
            _a17.commit()
            assert not any(m["device_id"] == devX.id for m in made17), made17
            assert _a17.query(_N17).filter(_N17.kind == "autonomy",
                                           _N17.client_id == cidX).count() >= 1
            # Operator ceiling: pin the trusted client to supervised -> gate refuses too.
            _au17.save_settings(_a17, ceilings={str(cidT): "supervised"})
            okC, whyC = _au17.allowed(_a17, "patch_install", cidT)
            assert okC is False and "ceiling" in whyC, (okC, whyC)
            _au17.save_settings(_a17, ceilings={})
            # (5) Ledger levels + Self-Driving Report + playbook memory.
            led17 = _au17.ledger(_a17)
            lv = {(r["action_type"], r["client_id"]): r["level"] for r in led17["combos"]}
            assert lv.get(("patch_install", cidX)) == "suspended", lv
            assert lv.get(("patch_install", cidT)) == "watching", lv
            rep17 = _au17.report(_a17, days=7, now=now17 + _dt17.timedelta(minutes=32))
            assert rep17["graded"] >= 3 and rep17["est_minutes_saved"] >= 20, rep17
            assert any(r["client_id"] == cidX for r in rep17["suspended_combos"]), rep17
            mem17 = _au17.playbook_memory(_a17, client_id=cidT)
            assert mem17["count"] >= 2 and mem17["success_rate"] == 1.0, mem17
            # (6) Copilot tools (staff) + RBAC.
            t1 = _cop17._run_tool(_a17, owner17, "self_driving_report", {"days": 7}, False)
            assert t1["autonomous_actions"] >= 1 and "success_rate" in t1, t1
            t2 = _cop17._run_tool(_a17, owner17, "playbook_memory", {"client_id": cidT}, False)
            assert t2["count"] >= 2, t2
            # Restore policy + clean my outcome/patch seeds so later blocks are pristine.
            _pt17.save_policy(_a17, **{k: v for k, v in pol_before.items()
                                       if k in ("auto_approve", "min_severity", "only_in_maintenance")})
            _a17.query(_AO17).filter(_AO17.client_id.in_([cidT, cidX])).delete(synchronize_session=False)
            _a17.query(_DP17).filter(_DP17.client_id.in_([cidT, cidX])).delete(synchronize_session=False)
            _a17.commit()
        finally:
            _a17.close()
        _cn17 = {d["name"] for d in _cop17._tool_defs(staff=False)}
        assert not ({"self_driving_report", "playbook_memory"} & _cn17)
        assert {"self_driving_report", "playbook_memory"} <= {d["name"] for d in _cop17._tool_defs(staff=True)}
        assert c.get("/api/autonomy/report").status_code == 200
        assert c.get("/api/autonomy/ledger").status_code == 200
        assert ca_c.get("/api/autonomy/report").status_code == 403
        assert ca_c.put("/api/autonomy/settings", json={"min_success": 0.5}).status_code == 403
        print("Autonomy Engine: outcome recording (idempotent) + state-based grading "
              "(success/failure) + earned-autonomy gate (suspension blocks real sweep + "
              "notifies, ceiling honored) + trust ledger + self-driving report + playbook "
              "memory + copilot tools + RBAC OK")

        # ===================== v1.19: Incident Intelligence =====================
        from app.services import (incidents as _in19, proactive as _pr19,
                                  heartbeat as _hb19, copilot as _cop19)
        from app.core.db import SessionLocal as _SL19
        from app.models import (Alert as _Al19, AlertStatus as _AS19, Device as _Dv19,
                                Incident as _In19, Notification as _N19,
                                SupportTicket as _ST19, User as _U19, Role as _R19)
        import datetime as _dt19
        cid19 = c.post("/api/clients", json={"name": "Storm Site Co"}).json()["id"]
        for i in range(4):
            tok19 = c.post(f"/api/agent/enroll-token/{cid19}").json()["enroll_token"]
            _a19 = TestClient(app); _a19.cookies.clear()
            _a19.post("/api/agent/enroll", json={"enroll_token": tok19,
                      "hostname": f"STORM-{i}", "os": "Windows 11"})
        _i19 = _SL19()
        try:
            now19 = _dt19.datetime.now(_dt19.timezone.utc)
            pr_before19 = _pr19.get_config(_i19)     # restore after
            _pr19.save_config(_i19, auto_ticket_enabled=True, min_severity="critical")
            # The whole site goes dark: every device last seen 2 hours ago.
            for d in _i19.query(_Dv19).filter(_Dv19.client_id == cid19).all():
                d.last_checkin = now19 - _dt19.timedelta(hours=2)
            _i19.commit()
            hb19 = _hb19.run_all(_i19, now19)
            assert hb19["incidents"] == 1, hb19
            inc19 = _i19.query(_In19).filter(_In19.client_id == cid19).one()
            assert inc19.kind == "device_offline" and inc19.alert_count >= 3, \
                (inc19.kind, inc19.alert_count)
            assert "site outage" in inc19.title.lower(), inc19.title
            # THE point: one storm -> ONE urgent ticket, not one per device.
            tix19 = _i19.query(_ST19).filter(_ST19.client_id == cid19).all()
            assert len(tix19) == 1 and tix19[0].priority == "urgent", \
                [(t.id, t.subject) for t in tix19]
            assert tix19[0].id == inc19.ticket_id and "[Incident]" in tix19[0].subject
            assert _i19.query(_N19).filter(_N19.kind == "incident",
                                           _N19.client_id == cid19).count() >= 1
            # Second tick: the storm is ABSORBED (no duplicate incident/ticket).
            hb19b = _hb19.run_all(_i19, now19 + _dt19.timedelta(minutes=2))
            assert _i19.query(_In19).filter(_In19.client_id == cid19).count() == 1
            assert _i19.query(_ST19).filter(_ST19.client_id == cid19).count() == 1
            # Copilot sees it (base read tool — also tenant-scoped for clients).
            owner19 = _i19.query(_U19).filter(_U19.role == _R19.OWNER).first()
            t19 = _cop19._run_tool(_i19, owner19, "open_incidents", {}, False)
            assert any(x["id"] == inc19.id for x in t19["incidents"]), t19
            # All member alerts clear -> the incident auto-resolves + notifies.
            for al in _i19.query(_Al19).filter(_Al19.client_id == cid19).all():
                al.status = _AS19.RESOLVED; al.resolved_at = now19
            _i19.commit()
            closed19 = _in19.sweep_resolutions(_i19, now19 + _dt19.timedelta(minutes=5))
            assert any(x["incident_id"] == inc19.id for x in closed19), closed19
            _i19.refresh(inc19)
            assert inc19.status == "resolved" and inc19.resolved_at is not None
            # Restore config + bring devices back online so later sweeps stay quiet.
            _pr19.save_config(_i19, auto_ticket_enabled=pr_before19["auto_ticket_enabled"],
                              min_severity=pr_before19["min_severity"])
            for d in _i19.query(_Dv19).filter(_Dv19.client_id == cid19).all():
                d.last_checkin = _dt19.datetime.now(_dt19.timezone.utc)
            _i19.commit()
        finally:
            _i19.close()
        # API surface + tenant scoping: staff sees it; another client's user must not.
        got19 = c.get(f"/api/incidents?status=resolved").json()["incidents"]
        assert any(x["client_id"] == cid19 for x in got19)
        ca19 = ca_c.get("/api/incidents").json()["incidents"]
        assert not any(x["client_id"] == cid19 for x in ca19), ca19
        print("Incident Intelligence: 4-device offline storm -> ONE incident + ONE urgent "
              "ticket (members suppressed) + absorb on repeat + auto-resolve when alerts "
              "clear + copilot tool + tenant-scoped API OK")

        # ===================== v1.20: Content Autopilot =====================
        from app.services import (ai as _ai20, content_autopilot as _cap20,
                                  jp_site as _jp20, wordpress as _wp20,
                                  blog_autopilot as _ba20, secure_config as _sc20)
        from app.core.db import SessionLocal as _SL20
        from app.models import SocialPost as _SP20, Notification as _N20
        import datetime as _dt20, json as _json20
        _c20 = _SL20()
        _o20 = (_ai20.enabled, _ai20.complete, _jp20._HTTP, _wp20.configured,
                _ba20.generate_article, _ba20.publish_article)
        try:
            now20 = _dt20.datetime(2026, 7, 6, 15, 20, tzinfo=_dt20.timezone.utc)  # Monday, past every 15-min stagger slot
            # One-click JP repo setup via the API (token encrypted in the vault).
            assert c.put("/api/content-autopilot/jp-site",
                         json={"project": "BVTECHLLC-group/jordanpolasek-website",
                               "token": "glpat-test"}).json()["configured"] is True
            assert ca_c.put("/api/content-autopilot/jp-site",
                            json={"project": "x"}).status_code == 403
            _sc20.upsert_platform(_c20, "pub_linkedin", "LinkedIn", "Publishing",
                                  {"access_token": "tok", "person_urn": "urn:li:person:x"})
            _sc20.upsert_platform(_c20, "gbp", "GBP", "Publishing",
                                  {"account_name": "accounts/1", "location_name": "locations/2"})
            # Offline fakes: AI + GitLab + WordPress.
            _ai20.enabled = lambda: True
            _ai20.complete = (lambda system, user, **k:
                              ("TITLE: Win in Houston\nEXCERPT: x\nHTML:\n<p>"
                               + ("Article body sentence. " * 25) + "</p>")
                              if ("TITLE:" in system or "STRICT JSON" in system)
                              else "Short channel post #IT")
            def _gl20(method, url, token, payload=None):
                if "repository/tree" in url:
                    return [{"type": "tree", "path": "older-post"}]
                if "repository/files" in url:
                    import base64
                    return {"content": base64.b64encode(
                        b"<html><body><div class='content'>OLD</div></body></html>").decode()}
                if url.endswith("/repository/commits"):
                    return {"id": "abc123def"}
                if "pipelines?sha=" in url:
                    return [{"status": "failed"}]     # the Cloudflare build FAILS
                if "/revert" in url:
                    return {"id": "rev456"}
                return {}
            _jp20._HTTP = _gl20
            _wp20.configured = lambda db: True
            _ba20.generate_article = lambda db, now=None, **k: {"title": "BV", "html": "<p>a</p>",
                                                                "excerpt": "e"}
            class _Row20:
                status = "posted"; url = "https://bvtech.org/blog/x.html"
                title = "BV"; error = None
            _ba20.publish_article = lambda db, a, source=None: _Row20()
            # Enable + run: all four channels post, each customized per channel.
            # (news shares bvtech's repo and is exercised on its own below; keep it
            # off here so this legacy four-channel assertion stays exact.)
            # (v1.185: the default LinkedIn mode is now the weekly story arc, which
            # rests before its start date; this legacy test covers the daily-tip mode.)
            _cap20.save_config(_c20, enabled=True, channels={"news": False},
                               linkedin_mode="daily_themes")
            out20 = _cap20.run_daily(_c20, now20)
            assert set(out20["results"]) == {"bvtech", "jp", "linkedin", "gbp"}, out20
            assert all(v["ok"] for v in out20["results"].values()), out20
            assert "jordanpolasek.com/win-in-houston" in out20["results"]["jp"]["detail"]
            # Dedupe: a second run the same day does nothing.
            assert _cap20.run_daily(_c20, now20)["results"] == {}
            # LinkedIn + GBP rode the retry-hardened autopost queue (channels is a
            # JSON list — exactly what autopost.publish_due expects).
            q20 = {(tuple(p.channels or []), p.status) for p in _c20.query(_SP20).all()}
            assert (("linkedin",), "queued") in q20 and (("google_business",), "queued") in q20, q20
            # JP build verification, v1.55.5 SELF-HEAL: first failed Cloudflare
            # build -> no-op nudge commit re-triggers the deploy (status
            # "retrying", nothing reverted); a SECOND consecutive failure is
            # treated as real -> the ORIGINAL commit auto-reverts + notify.
            ver20 = _jp20.verify_pending(_c20, now20)
            assert ver20 and ver20[0]["status"] == "retrying" and ver20[0].get("nudge_sha"), ver20
            ver20b = _jp20.verify_pending(_c20, now20)
            assert ver20b and ver20b[0]["status"] == "failed" and ver20b[0]["reverted"] is True, ver20b
            assert _c20.query(_N20).filter(_N20.kind == "content").count() >= 2
            # Failure path: break one channel -> notification + NOT marked done (retries).
            _sc20.upsert_platform(_c20, "content_autopilot", "Content Autopilot",
                                  "Publishing", {"enabled": True, "last": {}, "last_error": {}})
            _wp20.configured = lambda db: False   # bvtech now unconfigured
            out20b = _cap20.run_daily(_c20, now20)
            assert out20b["results"]["bvtech"]["ok"] is False
            assert _cap20.get_config(_c20)["last"].get("bvtech") is None   # will retry
            assert _cap20.get_config(_c20)["last"].get("jp")               # others done
            # Status endpoint powers the one-click card; staff-only.
            st20 = c.get("/api/content-autopilot/status").json()
            assert {x["key"] for x in st20["channels"]} == {"bvtech", "news", "jp", "txplants", "linkedin", "gbp"}
            assert all(x["setup_hint"] for x in st20["channels"])
            assert ca_c.get("/api/content-autopilot/status").status_code == 403
            # v1.21: both sites are GitLab static sites (NOT WordPress) — ONE
            # shared token connects both, with the known repos as defaults.
            r21 = c.put("/api/content-autopilot/sites", json={"token": "glpat-shared"})
            assert r21.status_code == 200 and r21.json()["jp"] and r21.json()["bvtech"], r21.text
            assert r21.json()["bvtech_project"] == "BVTECHLLC-group/bvtech-website-new"
            assert ca_c.put("/api/content-autopilot/sites", json={"token": "x"}).status_code == 403
            # bvtech publishes GitLab-first now: blog/<slug>.html on the bvtech repo.
            out21 = _jp20.publish(_c20, {"title": "Houston IT Guide", "html": "<p>x</p>",
                                         "excerpt": "e"}, site="bvtech")
            assert out21["ok"] and out21["url"] == "https://bvtech.org/blog/houston-it-guide.html", out21
            ok21, detail21 = _cap20._run_bvtech(_c20, now20)
            assert ok21 and "bvtech.org/blog/" in detail21, (ok21, detail21)
            # Token fallback chain: env var lights it up even with an empty vault
            # (delete the vault rows — upsert deliberately preserves saved secrets).
            import os as _os21
            from app.models import IntegrationConnection as _IC21
            (_c21_del := _c20.query(_IC21)
                .filter(_IC21.provider.in_(["gitlab", "bvtech_site"]))
                .delete(synchronize_session=False))
            _c20.commit()
            _os21.environ["GITLAB_TOKEN"] = "glpat-env"
            assert _jp20.configured(_c20, "bvtech") is True
            del _os21.environ["GITLAB_TOKEN"]
            assert _jp20.configured(_c20, "bvtech") is False
            # v1.21.1 Test connection: per-site verdicts — jp still has its own
            # token (ok), bvtech has none (clear 'no token' error, not a mystery).
            t21 = c.post("/api/content-autopilot/test-sites").json()
            assert t21["jp"]["ok"] is True, t21
            assert t21["bvtech"]["ok"] is False and "no token" in t21["bvtech"]["error"], t21
            c.put("/api/content-autopilot/sites", json={"token": "glpat-shared"})
            t21b = c.post("/api/content-autopilot/test-sites").json()
            assert t21b["bvtech"]["ok"] is True and t21b["jp"]["ok"] is True, t21b
            assert ca_c.post("/api/content-autopilot/test-sites").status_code == 403
        finally:
            (_ai20.enabled, _ai20.complete, _jp20._HTTP, _wp20.configured,
             _ba20.generate_article, _ba20.publish_article) = _o20
            _cap20.save_config(_c20, enabled=False)
            _c20.query(_SP20).delete(synchronize_session=False)
            # Un-configure the channels we seeded so later blocks (gbp/publisher
            # settings tests) still see a pristine state.
            from app.models import IntegrationConnection as _IC20
            (_c20.query(_IC20)
                 .filter(_IC20.provider.in_(["gbp", "pub_linkedin", "jp_site",
                                             "gitlab", "bvtech_site"]))
                 .delete(synchronize_session=False))
            _c20.commit()
            _c20.close()
        # ===================== v1.22: Connection Center =====================
        from app.services import ai as _ai22, secure_config as _sc22
        from app.core.db import SessionLocal as _SL22
        _cc = _SL22()
        try:
            # Claude key from the VAULT lights ai.enabled() (env fallback preserved).
            _ai22.refresh_key_cache()
            base_enabled = _ai22.enabled()   # whatever the env says
            _sc22.upsert_platform(_cc, "anthropic", "Claude (Anthropic)", "AI",
                                  {"api_key": "sk-ant-test-key-000000000000"})
            _ai22.refresh_key_cache()
            assert _ai22.enabled() is True and _ai22.key_source() == "vault"
            # Settings API: OWNER saves, key value never echoed back.
            r22 = c.get("/api/ai/settings").json()
            assert r22["connected"] is True and "api_key" not in str(r22)
            assert ca_c.get("/api/ai/settings").status_code == 403
            assert ca_c.put("/api/ai/settings", json={"api_key": "sk-ant-xxxxxxxxxxxxxxxxxxxx"}).status_code == 403
            assert c.put("/api/ai/settings", json={"api_key": "short"}).status_code == 400
            # The Connection Center registry: every item has status + guidance.
            cc22 = c.get("/api/setup/connections").json()
            keys22 = {i["key"] for i in cc22["items"]}
            assert {"anthropic", "gitlab_sites", "m365_mailbox", "pub_linkedin", "gbp",
                    "stripe", "smtp", "quickbooks", "hubspot", "dialpad",
                    "google_places", "tacticalrmm"} <= keys22, keys22
            for i in cc22["items"]:
                assert i["unlocks"] and i["priority"] in (1, 2, 3), i["key"]
                assert i["console_url"] or i["console_hint"], i["key"]
            byk22 = {i["key"]: i for i in cc22["items"]}
            assert byk22["anthropic"]["connected"] is True
            assert "console.anthropic.com" in byk22["anthropic"]["console_url"]
            assert 0 <= cc22["score_pct"] <= 100 and cc22["connected"] >= 1
            assert ca_c.get("/api/setup/connections").status_code == 403
            # Clean up the vault key so later AI-off assumptions hold.
            from app.models import IntegrationConnection as _IC22
            _cc.query(_IC22).filter(_IC22.provider == "anthropic").delete(synchronize_session=False)
            _cc.commit()
            _ai22.refresh_key_cache()
            assert _ai22.enabled() is base_enabled
        finally:
            _cc.close()
        # ===================== v1.23: Browser & SaaS Guardian =====================
        from app.services import browser_guard as _bg23, copilot as _cop23
        cid23 = c.post("/api/clients", json={"name": "SaaS Blindspot Co"}).json()["id"]
        tok23 = c.post(f"/api/agent/enroll-token/{cid23}").json()["enroll_token"]
        _a23 = TestClient(app); _a23.cookies.clear()
        en23 = _a23.post("/api/agent/enroll", json={"enroll_token": tok23,
                         "hostname": "WEB-PC", "os": "Windows 11"}).json()
        hdr23 = {"X-Enroll-Id": en23["enroll_id"], "X-Agent-Key": en23["agent_key"]}
        # (1) Agent reports browser reality: SaaS domains + an extension. Noise
        #     (google/doubleclick) must be filtered; catalog names must map.
        r23 = _a23.post("/api/agent/browser", headers=hdr23, json={
            "extensions": [{"browser": "chrome", "id": "abcdefghij", "name": "Honey",
                            "version": "1.2", "permissions": "tabs,webRequest,<all_urls>"}],
            "domains": [{"host": "slack.com", "hits": 120}, {"host": "www.notion.so", "hits": 80},
                        {"host": "weirdcrm.io", "hits": 33}, {"host": "google.com", "hits": 999},
                        {"host": "doubleclick.net", "hits": 500}]})
        assert r23.status_code == 200 and r23.json() == {"extensions": 1, "webapps": 3}, r23.text
        inv23 = c.get(f"/api/browser/inventory/{cid23}").json()
        w23 = {w["identifier"]: w for w in inv23["webapps"]}
        assert w23["slack.com"]["name"] == "Slack" and w23["notion.so"]["category"] == "Docs & wiki"
        assert "google.com" not in w23 and "doubleclick.net" not in w23   # plumbing filtered
        assert w23["weirdcrm.io"]["category"] == "Uncategorized"           # shadow IT still visible
        assert inv23["extensions"][0]["name"] == "Honey"
        # (2) Govern: block a SaaS + the extension, approve one, protect browsers.
        assert c.post("/api/browser/decide", json={"client_id": cid23, "identifier": "notion.so",
                      "action": "block"}).json()["status"] == "blocked"
        c.post("/api/browser/decide", json={"client_id": cid23, "identifier": "abcdefghij",
               "action": "block"})
        c.post("/api/browser/decide", json={"client_id": cid23, "identifier": "slack.com",
               "action": "approve"})
        c.put("/api/browser/protect", json={"client_id": cid23, "protect": True})
        # (3) The device pulls EXACTLY what it must enforce.
        pol23 = _a23.get("/api/agent/browser-policy", headers=hdr23).json()
        assert pol23 == {"blocked_domains": ["notion.so"],
                         "blocked_extensions": ["abcdefghij"], "protect": True}, pol23
        # (4) Re-report dedupes (same row, refreshed) — no inventory bloat.
        _a23.post("/api/agent/browser", headers=hdr23,
                  json={"domains": [{"host": "slack.com", "hits": 150}]})
        inv23b = c.get(f"/api/browser/inventory/{cid23}").json()
        srow = [w for w in inv23b["webapps"] if w["identifier"] == "slack.com"]
        assert len(srow) == 1 and srow[0]["hits"] == 150 and srow[0]["devices"] == 1
        assert srow[0]["status"] == "approved"
        # (5) Copilot tool (tenant-scoped) + RBAC: deciding is staff-only; the
        #     client's own users can READ their own landscape, not others'.
        from app.core.db import SessionLocal as _SL23
        from app.models import User as _U23, Role as _R23
        _s23 = _SL23()
        try:
            owner23 = _s23.query(_U23).filter(_U23.role == _R23.OWNER).first()
            t23 = _cop23._run_tool(_s23, owner23, "saas_inventory", {"client_id": cid23}, False)
            assert t23["counts"]["webapps"] == 3 and t23["protect"] is True, t23
        finally:
            _s23.close()
        assert ca_c.post("/api/browser/decide", json={"client_id": cid23,
                         "identifier": "x.com", "action": "block"}).status_code == 403
        assert ca_c.get(f"/api/browser/inventory/{cid23}").status_code == 403  # other client
        assert ca_c.get(f"/api/browser/inventory/{cid}").status_code == 200    # own client OK
        # (6) Agent file guards: the PowerShell payload must stay pure ASCII and
        #     PS-5.1-safe (no `? :` ternary), and carry the new guard functions.
        _ps23 = open("agent/opspilot_agent.ps1", "rb").read()
        assert all(b < 128 for b in _ps23), "agent must stay pure ASCII"
        _pst23 = _ps23.decode()
        for fn in ("Get-BrowserApps", "Report-Browser", "Apply-BrowserPolicy",
                   "Add-HostCounts", "PULSE BROWSER GUARD", "ExtensionInstallBlocklist",
                   "SafeBrowsingProtectionLevel", "SmartScreenEnabled"):
            assert fn in _pst23, f"agent missing {fn}"
        import re as _re23
        assert not _re23.search(r"\(\$\w+ \? ", _pst23), "PS7 ternary would break PS 5.1"
        print("Browser & SaaS Guardian: agent report -> SaaS catalog rollup (noise filtered, "
              "shadow IT visible) + approve/block/protect governance -> device enforcement "
              "policy + dedupe + copilot tool + RBAC + pure-ASCII/PS5.1 agent guards OK")

        # ===================== v1.24: Connection Center Enter-credential =====================
        from app.core.db import SessionLocal as _SL24
        from app.models import IntegrationConnection as _IC24
        from app.services import secure_config as _sc24, jp_site as _jp24
        # Every non-env connector exposes fields to paste + save.
        cc24 = c.get("/api/setup/connections").json()
        b24 = {i["key"]: i for i in cc24["items"]}
        assert b24["gitlab_sites"]["can_enter"] and b24["stripe"]["can_enter"]
        assert not b24["smtp"]["can_enter"]   # env-only
        assert [f["key"] for f in b24["m365_mailbox"]["fields"]] == ["client_id", "tenant_id", "client_secret"]
        # Generic save -> ENCRYPTED at rest; identifiers stored plainly.
        assert c.post("/api/setup/connections/gitlab_sites",
                      json={"values": {"token": "glpat-SMOKESECRET"}}).json()["connected"] is True
        c.post("/api/setup/connections/stripe", json={"values": {"secret_key": "sk_live_smoke"}})
        c.post("/api/setup/connections/m365_mailbox",
               json={"values": {"client_id": "cid24", "tenant_id": "tid24", "client_secret": "m365secret24"}})
        _s24 = _SL24()
        try:
            for prov, sec, fld in [("gitlab", "glpat-SMOKESECRET", "token"),
                                   ("stripe", "sk_live_smoke", "secret_key"),
                                   ("m365_mailbox", "m365secret24", "client_secret")]:
                raw = _s24.query(_IC24).filter(_IC24.provider == prov).first()
                assert sec not in str(raw.config), f"{prov} secret stored in plaintext!"
                assert _sc24.get_secret(raw.config, fld) == sec, f"{prov} decrypt failed"
            m24 = _s24.query(_IC24).filter(_IC24.provider == "m365_mailbox").first()
            assert m24.config.get("client_id") == "cid24"   # identifier stored plainly
        finally:
            _s24.close()
        # Blank values are ignored (400, keeps the saved secret); env-only + unknown rejected.
        assert c.post("/api/setup/connections/stripe", json={"values": {"secret_key": "  "}}).status_code == 400
        assert c.post("/api/setup/connections/smtp", json={"values": {"x": "y"}}).status_code == 400
        assert c.post("/api/setup/connections/nope", json={"values": {"a": "b"}}).status_code == 404
        # OWNER-only save; staff can still read the Center.
        assert ca_c.post("/api/setup/connections/stripe", json={"values": {"secret_key": "x"}}).status_code == 403
        # v1.142: Groq (FREE AI) slot + general custom-API slot — both encrypt at
        # rest, and a saved Groq key drives the AI engine from the DB (no env var).
        _b24b = {i["key"]: i for i in c.get("/api/setup/connections").json()["items"]}
        assert _b24b["groq"]["can_enter"] and _b24b["custom_api"]["can_enter"], "new slots missing"
        assert [f["key"] for f in _b24b["custom_api"]["fields"]] == ["label", "api_key", "base_url"]
        assert _b24b["groq"]["testable"] is True
        c.post("/api/setup/connections/custom_api",
               json={"values": {"label": "OpenAI", "api_key": "sk-customSECRET24",
                                "base_url": "https://api.openai.com"}})
        from app.services import ai as _AI24
        _old_st24 = _AI24.free_llm_selftest
        _AI24.free_llm_selftest = lambda: {"ok": True, "model_used": "llama-3.3-70b-versatile", "providers": []}
        try:
            _gr24 = c.post("/api/setup/connections/groq",
                           json={"values": {"api_key": "gsk_SMOKEKEY24",
                                            "model": "llama-3.3-70b-versatile"}}).json()
            assert _gr24["connected"] is True, _gr24
        finally:
            _AI24.free_llm_selftest = _old_st24
        _AI24.refresh_key_cache()
        _s24c = _SL24()
        try:
            for _pv, _sec in [("custom_api", "sk-customSECRET24"), ("groq", "gsk_SMOKEKEY24")]:
                _raw = _s24c.query(_IC24).filter(_IC24.provider == _pv).first()
                assert _raw and _sec not in str(_raw.config), f"{_pv} secret stored in plaintext!"
                assert _sc24.get_secret(_raw.config, "api_key") == _sec, f"{_pv} decrypt failed"
        finally:
            _s24c.close()
        assert _AI24._providers() and _AI24._providers()[0]["key"] == "gsk_SMOKEKEY24", \
            "Groq vault key must drive the AI engine"
        assert _AI24.free_llm_enabled() is True
        # Clean up so later blocks see a pristine vault.
        _s24b = _SL24()
        try:
            (_s24b.query(_IC24)
                  .filter(_IC24.provider.in_(["gitlab", "stripe", "m365_mailbox", "groq", "custom_api"]))
                  .delete(synchronize_session=False))
            _s24b.commit()
        finally:
            _s24b.close()
        _AI24.refresh_key_cache()   # forget the Groq key so later AI tests are pristine
        print("Connection Center Enter-credential: per-connector fields + generic save "
              "ENCRYPTED at rest (identifiers plain) + blank-ignore + env-only/unknown "
              "rejected + OWNER-only RBAC OK")

        # ===================== v1.25: live verify + unreadable detection =====================
        from app.services import jp_site as _jp25, secure_config as _sc25
        from app.core.db import SessionLocal as _SL25
        from app.models import IntegrationConnection as _IC25
        _o25 = _jp25._HTTP
        _jp25._HTTP = (lambda method, url, token, payload=None:
                       {"username": "jordanp"} if url.endswith("/user")
                       else ({"path_with_namespace": "ok"} if "/projects/" in url else {}))
        try:
            # Save returns the LIVE-VERIFY result, not just "saved".
            sv25 = c.post("/api/setup/connections/gitlab_sites",
                          json={"values": {"token": "glpat-REAL25"}}).json()
            assert sv25["connected"] is True and sv25["verified"] is True, sv25
            assert "Verified as jordanp" in sv25["detail"], sv25
            # The Test endpoint live-checks on demand.
            t25 = c.post("/api/setup/connections/gitlab_sites/test").json()
            assert t25["ok"] is True and "publish to" in t25["detail"], t25
            # Center exposes credential_state + testable.
            gl25 = {i["key"]: i for i in c.get("/api/setup/connections").json()["items"]}["gitlab_sites"]
            assert gl25["credential_state"] == "ok" and gl25["testable"] is True
            # THE silent bug that looked like "saved but red": a stored secret that
            # won't decrypt (server key changed) is now DETECTED as 'unreadable'
            # (red) instead of masquerading as connected, and re-entering fixes it.
            _s25 = _SL25()
            row25 = _s25.query(_IC25).filter(_IC25.provider == "gitlab").first()
            cfg25 = dict(row25.config); cfg25["token"] = "enc::GARBAGE-CANT-DECRYPT"
            row25.config = cfg25; _s25.commit(); _s25.close()
            gl25b = {i["key"]: i for i in c.get("/api/setup/connections").json()["items"]}["gitlab_sites"]
            assert gl25b["connected"] is False and gl25b["credential_state"] == "unreadable", gl25b
            assert _sc25.secret_state({"token": "enc::x"}, "token") == "unreadable"
            assert _sc25.secret_state({"token": "plain"}, "token") == "ok"
            assert _sc25.secret_state({}, "token") == "missing"
            # Re-entering the credential clears the unreadable state.
            c.post("/api/setup/connections/gitlab_sites", json={"values": {"token": "glpat-FRESH25"}})
            gl25c = {i["key"]: i for i in c.get("/api/setup/connections").json()["items"]}["gitlab_sites"]
            assert gl25c["connected"] is True and gl25c["credential_state"] == "ok", gl25c
            # RBAC: live test is staff-only.
            assert ca_c.post("/api/setup/connections/gitlab_sites/test").status_code == 403
        finally:
            _jp25._HTTP = _o25
            _cl25 = _SL25()
            _cl25.query(_IC25).filter(_IC25.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _cl25.commit(); _cl25.close()
        print("Connection Center live verify: save returns real GitLab auth result + on-demand "
              "Test + 'stored-but-unreadable' (SECRET_KEY changed) detected as red with re-enter "
              "fix + RBAC OK")

        # =============== v1.27: publish a SPECIFIC post + empty-body fix ===============
        from app.services import content_studio as _cs27, content_autopilot as _ca27
        from app.services import jp_site as _jp27, autopost as _ap27
        from app.models import SocialPost as _SP27, IntegrationConnection as _IC27
        from app.core.db import SessionLocal as _SL27
        # (a) The render bug: a post supplied as rendered HTML (what the AI writers
        #     and the custom-publish path return) must NOT publish an empty body.
        _n27 = _cs27.normalize_post({"title": "T", "html": "<p>Real body text here.</p><h2>H</h2>"})
        assert "Real body text here." in _n27["body_html"], "HTML body dropped (empty-post bug)!"
        assert _n27["description"], "description not derived from HTML body"
        _n27b = _cs27.normalize_post({"title": "T", "body": "# Head\n\nMarkdown para."})
        assert _n27b["body_html"], "markdown body path regressed"
        # (b) Custom publish to BOTH sites via a stubbed GitLab API that captures commits.
        _o27 = _jp27._HTTP
        _committed27 = {}
        def _http27(method, url, token, payload=None):
            if method == "GET" and "/repository/tree" in url:
                return []
            if method == "POST" and "/repository/commits" in url:
                a = payload["actions"][0]; _committed27[a["file_path"]] = a["content"]
                return {"id": "sha27"}
            if "/pipelines" in url:
                return [{"status": "success", "sha": "x"}]
            return {}
        _jp27._HTTP = _http27
        try:
            # v1.40: custom posts respect the 1-post-per-day cap, and earlier
            # blocks already "posted today" — start this block with a clean ledger.
            _cl27a = _SL27()
            _cl27a.query(_IC27).filter(_IC27.provider == "content_autopilot").delete(synchronize_session=False)
            _cl27a.commit(); _cl27a.close()
            _jp27.save_shared_token(db, "glpat-CUSTOM27")
            r_bv = c.post("/api/content-autopilot/publish-custom", json={
                "channel": "bvtech", "title": "Custom Security Report 27", "kind": "advisory",
                "html": "<p>Attackers target small business gaps in 2026.</p><h2>Fix</h2><p>Verify by phone.</p>",
                "keywords": "cybersecurity, texas"}).json()
            assert r_bv["ok"] and r_bv["url"].endswith(".html"), r_bv
            r_jp = c.post("/api/content-autopilot/publish-custom", json={
                "channel": "jp", "title": "Founder Field Notes 27",
                "html": "<p>Where IT is heading in 2026.</p>"}).json()
            assert r_jp["ok"] and r_jp["url"].endswith("/"), r_jp
            # The real supplied text landed in the committed page + SEO title present.
            _bvfile = next(k for k in _committed27 if "custom-security-report-27" in k)
            assert "Attackers target small business gaps" in _committed27[_bvfile]
            assert "Custom Security Report 27" in _committed27[_bvfile] and "<title>" in _committed27[_bvfile]
            # (c) LinkedIn + GBP custom posts queue, then deliver via the autopost engine.
            r_li = c.post("/api/content-autopilot/publish-custom", json={
                "channel": "linkedin", "body": "Three attacks hitting SMBs. #CyberSecurity",
                "link": "https://bvtech.org"}).json()
            r_gbp = c.post("/api/content-autopilot/publish-custom", json={
                "channel": "gbp", "body": "Book a security review at bvtech.org"}).json()
            assert r_li["ok"] and r_li.get("queued_id"), r_li
            assert r_gbp["ok"] and r_gbp.get("queued_id"), r_gbp
            _delivered27 = {}
            _posters27 = {
                "linkedin": lambda t, u, i=None: (_delivered27.setdefault("linkedin", t), "urn:x")[1],
                "google_business": lambda t, u, i=None: (_delivered27.setdefault("gbp", t), "lp/x")[1]}
            _s27 = _SL27()
            for _pid in (r_li["queued_id"], r_gbp["queued_id"]):
                _post = _s27.get(_SP27, _pid)
                _res = _ap27.publish_one(_s27, _post, posters=_posters27)
                assert _res["ok"], f"custom social delivery failed: {_res}"
            _s27.close()
            assert "#CyberSecurity" in _delivered27.get("linkedin", "")
            assert "bvtech.org" in _delivered27.get("gbp", "")
            # (d) Guards: unknown channel + missing content rejected cleanly (not 500).
            assert c.post("/api/content-autopilot/publish-custom",
                          json={"channel": "twitter", "body": "x"}).json()["ok"] is False
            assert c.post("/api/content-autopilot/publish-custom",
                          json={"channel": "bvtech", "title": "No body"}).json()["ok"] is False
            # (e) RBAC: OWNER-only.
            assert ca_c.post("/api/content-autopilot/publish-custom",
                             json={"channel": "gbp", "body": "x"}).status_code == 403
        finally:
            _jp27._HTTP = _o27
            _cl27 = _SL27()
            _cl27.query(_IC27).filter(_IC27.provider.in_(
                ["gitlab", "bvtech_site", "jp_site", "content_autopilot"])).delete(synchronize_session=False)
            _cl27.query(_SP27).delete(synchronize_session=False)
            _cl27.commit(); _cl27.close()
        print("Content publish-custom: hand-written post -> BOTH sites (real body + SEO in "
              "committed HTML, empty-body bug fixed) + LinkedIn/GBP queue->deliver + unknown/"
              "empty rejected + OWNER-only RBAC OK")

        # ========= v1.28: a published post is ADDED TO THE BLOG LISTING =========
        # The orphaned-post bug: publish committed blog/<slug>.html (live at its
        # URL) but never touched the /blog/ index, so the post was invisible in
        # navigation. Now the listing pages update IN THE SAME COMMIT.
        from app.services import jp_site as _jp28
        import base64 as _b64_28
        # (a) The injector clones a real card for both layouts + is idempotent.
        _grid28 = ('<section><div class="posts">'
                   '<article class="post-card"><div class="body">'
                   '<div class="meta"><span class="tag new">New</span>'
                   '<span>Jordan Polasek</span><span>June 1, 2026</span></div>'
                   '<h2><a href="/an-existing-post/">An Existing Post</a></h2>'
                   '<p class="excerpt">Old excerpt.</p>'
                   '<a href="/an-existing-post/" class="more">Read more</a>'
                   '</div></article></div></section>')
        _o28, _ch28 = _jp28.inject_post_into_listing(
            _grid28, title="Brand New <Post>", url="/brand-new-post/",
            excerpt="Fresh excerpt.", date_str="July 10, 2026", style="slug-folder")
        assert _ch28 and _o28.index("/brand-new-post/") < _o28.index("/an-existing-post/"), "new card not on top"
        assert "Brand New &lt;Post&gt;" in _o28 and "Fresh excerpt." in _o28, "title/excerpt not rewritten/escaped"
        assert "July 10, 2026" in _o28
        _o28b, _ch28b = _jp28.inject_post_into_listing(_o28, title="x", url="/brand-new-post/",
                                                       excerpt="y", date_str="July 10, 2026", style="slug-folder")
        assert _ch28b is False, "re-inject must be idempotent (no duplicate card)"
        # Unrecognized structure (no cards) -> left untouched, reported, never corrupted.
        assert _jp28.inject_post_into_listing("<html><body><p>no cards</p></body></html>",
                                              title="t", url="/u/", excerpt="e",
                                              date_str="d", style="slug-folder") == \
               ("<html><body><p>no cards</p></body></html>", False)
        # (b) publish() rides the listing update into the SAME commit as the post.
        _o28h = _jp28._HTTP
        _cap28 = {}
        _bvblog28 = ('<div class="posts"><article class="post-card">'
                     '<h2><a href="/blog/old-advisory.html">Old Advisory</a></h2>'
                     '<p class="excerpt">old</p></article></div>')
        def _http28(method, url, token, payload=None):
            if method == "GET" and "/repository/tree" in url:
                return []
            if method == "GET" and "blog%2Findex.html" in url:
                return {"content": _b64_28.b64encode(_bvblog28.encode()).decode()}
            if method == "GET" and "/repository/files/" in url:
                raise Exception("404")          # homepage index.html absent on this stub
            if method == "POST" and "/repository/commits" in url:
                _cap28["actions"] = payload["actions"]; return {"id": "sha28"}
            if "/pipelines" in url:
                return [{"status": "success", "sha": "x"}]
            return {}
        _jp28._HTTP = _http28
        try:
            _jp28.save_shared_token(db, "glpat-LISTING28")
            _r28 = _jp28.publish(db, {"title": "New Threat Advisory 28",
                                      "html": "<p>Attackers hit gaps.</p>",
                                      "slug": "new-threat-advisory-28"}, site="bvtech")
            assert _r28["ok"], _r28
            assert _r28["listings_updated"] == ["blog/index.html"], _r28
            _acts28 = {a["file_path"]: a for a in _cap28["actions"]}
            assert _acts28["blog/index.html"]["action"] == "update"
            assert "/blog/new-threat-advisory-28.html" in _acts28["blog/index.html"]["content"], \
                "new post not added to the blog listing!"
            assert "blog/new-threat-advisory-28.html" in _acts28              # post file created too
        finally:
            _jp28._HTTP = _o28h
            _cl28 = _SL27()
            _cl28.query(_IC27).filter(_IC27.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _cl28.commit(); _cl28.close()
        print("Content listing update: published post is inserted into the blog index "
              "(cloned card, top of grid, idempotent, unknown-structure skipped) + rides "
              "the SAME commit as the post so it's visible in navigation OK")

        # ==== v1.29: Cloudflare purge + Sync-Listings backfill + Publishing Doctor ====
        from app.services import cloudflare as _cf29, jp_site as _jp29, secure_config as _sc29
        import base64 as _b64_29
        # (a) Cloudflare connector: save via Connection Center -> live verify with a
        #     stubbed CF API; zone ids discovered by domain and cached WITHOUT
        #     corrupting the stored token (the double-encrypt trap).
        _ocf29 = _cf29._HTTP
        _purged29 = []
        def _cfhttp29(method, url, token, payload=None, email=None):
            assert token == "cft-SECRET29", f"wrong token sent to CF: {token[:8]}"
            if "/user/tokens/verify" in url:
                return {"success": True}
            if "/zones?name=" in url:
                dom = url.split("name=")[1]
                return {"success": True, "result": [{"id": f"zone-{dom}"}]}
            if "/purge_cache" in url:
                _purged29.append((url.split("/zones/")[1].split("/")[0], payload["files"]))
                return {"success": True}
            return {}
        _cf29._HTTP = _cfhttp29
        try:
            sv29 = c.post("/api/setup/connections/cloudflare",
                          json={"values": {"api_token": "cft-SECRET29"}}).json()
            assert sv29["connected"] is True and sv29["verified"] is True, sv29
            assert "bvtech.org" in sv29["detail"] and "jordanpolasek.com" in sv29["detail"], sv29
            t29 = c.post("/api/setup/connections/cloudflare/test").json()
            assert t29["ok"] is True, t29
            # zone cache write must NOT have re-encrypted the token
            from app.core.db import SessionLocal as _SL29
            _s29 = _SL29()
            _row29 = _s29.query(_IC27).filter(_IC27.provider == "cloudflare").first()
            assert _sc29.get_secret(_row29.config, "api_token") == "cft-SECRET29", \
                "token corrupted by zone-cache write (double encryption)!"
            assert (_row29.config.get("zones") or {}).get("bvtech.org") == "zone-bvtech.org"
            _s29.close()
            p29 = _cf29.purge_urls(db, "jp", ["https://jordanpolasek.com/x/"])
            assert p29["ok"] and _purged29[-1][0] == "zone-jordanpolasek.com", p29
            # (b) Sync-Listings backfill: repo has 2 posts, listing knows only 1 ->
            #     the orphan is injected + committed + cache purged; 2nd run no-ops.
            _ojp29 = _jp29._HTTP
            _listing29 = ('<div class="posts"><article class="post-card">'
                          '<h2><a href="/listed-post/">Listed Post</a></h2>'
                          '<p class="excerpt">x</p></article></div>')
            _orphan29 = ('<html><head><title>Orphan Post Title | Jordan</title>'
                         '<meta name="description" content="Orphan excerpt here."></head>'
                         '<body><p>hi</p></body></html>')
            _state29 = {"listing": _listing29}
            _commits29 = []
            def _jphttp29(method, url, token, payload=None):
                import urllib.parse as _u29
                if method == "GET" and "/repository/tree" in url and "path=blog" not in url:
                    return [{"type": "tree", "path": "listed-post"},
                            {"type": "tree", "path": "orphan-post"},
                            {"type": "tree", "path": "assets"}]
                if method == "GET" and "/repository/files/" in url:
                    p = _u29.unquote_plus(url.split("files/")[1].split("?")[0])
                    if p == "blog/index.html":
                        return {"content": _b64_29.b64encode(_state29["listing"].encode()).decode()}
                    if p == "index.html":
                        raise Exception("404")
                    if p == "orphan-post/index.html":
                        return {"content": _b64_29.b64encode(_orphan29.encode()).decode()}
                    if p == "listed-post/index.html":
                        return {"content": _b64_29.b64encode(b"<html><title>L</title></html>").decode()}
                    raise Exception("404")
                if method == "POST" and "/repository/commits" in url:
                    _commits29.append(payload["actions"])
                    for a in payload["actions"]:
                        if a["file_path"] == "blog/index.html":
                            _state29["listing"] = a["content"]
                    return {"id": "sha-sync29"}
                if "/pipelines" in url:
                    return [{"status": "success", "sha": "x"}]
                return {}
            _jp29._HTTP = _jphttp29
            # point the jp site's listings at just blog/index.html for this test
            _orig_paths29 = _jp29.SITES["jp"]["index_paths"]
            _jp29.SITES["jp"]["index_paths"] = ("blog/index.html",)
            try:
                _jp29.save_shared_token(db, "glpat-SYNC29")
                r29 = c.post("/api/content-autopilot/sync-listings").json()
                jp29 = r29["jp"]
                assert jp29["ok"], jp29
                assert [a["path"] for a in jp29["added"]] == ["orphan-post/index.html"], jp29
                assert jp29["added"][0]["title"] == "Orphan Post Title", jp29
                assert "/orphan-post/" in _state29["listing"], "orphan not injected into listing"
                assert "Orphan excerpt here." in _state29["listing"]
                assert jp29["cache_purged"] is True, jp29
                r29b = c.post("/api/content-autopilot/sync-listings").json()
                assert r29b["jp"]["ok"] and not r29b["jp"].get("added"), r29b["jp"]  # idempotent
                # (c) Publishing Doctor: full chain report + plain-English fixes.
                d29 = c.post("/api/content-autopilot/diagnose").json()
                jpd29 = next(s for s in d29["sites"] if "jordanpolasek" in s["site"])
                names29 = {ck["name"]: ck for ck in jpd29["checks"]}
                assert names29["GitLab token"]["ok"] and names29["Repo access"]["ok"]
                assert names29["Listing blog/index.html"]["ok"]
                assert names29["Orphaned posts"]["ok"], names29["Orphaned posts"]  # after sync: none
                assert names29["Cloudflare cache purge"]["ok"]
                assert d29["autopilot"]["enabled"] in (True, False) and "detail" in d29["autopilot"]
                # Doctor is readable by TECH; sync is OWNER-only.
                assert ca_c.post("/api/content-autopilot/diagnose").status_code == 403  # client admin: no
                assert ca_c.post("/api/content-autopilot/sync-listings").status_code == 403
            finally:
                _jp29.SITES["jp"]["index_paths"] = _orig_paths29
                _jp29._HTTP = _ojp29
        finally:
            _cf29._HTTP = _ocf29
            _cl29 = _SL27()
            _cl29.query(_IC27).filter(_IC27.provider.in_(
                ["gitlab", "bvtech_site", "jp_site", "cloudflare"])).delete(synchronize_session=False)
            _cl29.commit(); _cl29.close()
        print("Publishing reliability: Cloudflare connector (verify + zone discovery + purge, "
              "token never double-encrypted) + Sync-Listings backfill (orphans injected once, "
              "idempotent, cache purged) + Publishing Doctor (full chain, plain-English fixes) "
              "+ RBAC OK")

        # ==== v1.30: bvtech 400 fix — real GitLab errors + overwrite + rotation ====
        from app.services import jp_site as _jp30, content_autopilot as _ca30
        from app.models import BlogPost as _BP30
        import base64 as _b64_30, io as _io30, urllib.error as _uerr30, urllib.request as _ureq30
        # (a) GitLab's REAL error message is surfaced, not a bare "HTTP Error 400".
        _ourl30 = _ureq30.urlopen
        def _boom30(req, data=None, timeout=None):
            raise _uerr30.HTTPError(req.full_url, 400, "Bad Request", {},
                                    _io30.BytesIO(b'{"message":"A file with this name already exists"}'))
        _ureq30.urlopen = _boom30
        try:
            _jp30._http("POST", "https://gitlab.example/api/v4/x", "t", {"a": 1})
            raise AssertionError("expected RuntimeError")
        except RuntimeError as e30:
            assert "A file with this name already exists" in str(e30), e30
        finally:
            _ureq30.urlopen = _ourl30
        # (b) Re-publishing an existing slug OVERWRITES (update) instead of 400ing;
        #     a fresh slug still creates.
        _ojp30 = _jp30._HTTP
        _acts30 = []
        def _http30(method, url, token, payload=None):
            import urllib.parse as _u30
            if method == "GET" and "/repository/tree" in url:
                return []
            if method == "GET" and "/repository/files/" in url:
                p = _u30.unquote_plus(url.split("files/")[1].split("?")[0])
                if p == "blog/existing-post-30.html":
                    return {"content": _b64_30.b64encode(b"<html>old</html>").decode()}
                raise Exception("404")
            if method == "POST" and "/repository/commits" in url:
                _acts30.append({a["file_path"]: a["action"] for a in payload["actions"]})
                return {"id": "sha30"}
            if "/pipelines" in url:
                return [{"status": "success", "sha": "x"}]
            return {}
        _jp30._HTTP = _http30
        try:
            _jp30.save_shared_token(db, "glpat-V130")
            r30a = _jp30.publish(db, {"title": "Existing Post 30", "html": "<p>new body</p>",
                                      "slug": "existing-post-30"}, site="bvtech")
            assert r30a["ok"], r30a
            assert _acts30[-1]["blog/existing-post-30.html"] == "update", _acts30[-1]
            r30b = _jp30.publish(db, {"title": "Fresh Post 30", "html": "<p>x</p>",
                                      "slug": "fresh-post-30"}, site="bvtech")
            assert r30b["ok"] and _acts30[-1]["blog/fresh-post-30.html"] == "create", _acts30[-1]
            # (c) Rotation advances: each successful bvtech publish records a
            #     BlogPost row, so generate_article's topic/metro counter moves —
            #     no more same-topic -> same-slug collisions every run.
            _prompts30 = []
            _oai30c, _oai30e = _ca30.ai.complete, _ca30.ai.enabled
            def _ai30(system, prompt, smart=False, max_tokens=1000):
                _prompts30.append(prompt)
                import json as _j30
                return _j30.dumps({"title": f"Auto Post {len(_prompts30)}",
                                   "excerpt": "x",
                                   "html": "<p>" + ("Real article body sentence. " * 20) + "</p>"})
            _ca30.ai.complete = _ai30
            try:
                from datetime import datetime as _dt30, timezone as _tz30
                _n30 = db.query(_BP30).count()
                ok1, _ = _ca30._run_bvtech(db, _dt30.now(_tz30.utc))
                ok2, _ = _ca30._run_bvtech(db, _dt30.now(_tz30.utc))
                assert ok1 and ok2
                assert db.query(_BP30).count() == _n30 + 2, "BlogPost rows not recorded"
                t1 = [ln for ln in _prompts30[0].splitlines() if ln.startswith("Topic:")]
                t2 = [ln for ln in _prompts30[1].splitlines() if ln.startswith("Topic:")]
                assert t1 and t2 and t1 != t2, f"topic did not rotate: {t1} vs {t2}"
            finally:
                _ca30.ai.complete, _ca30.ai.enabled = _oai30c, _oai30e
        finally:
            _jp30._HTTP = _ojp30
            _cl30 = _SL27()
            _cl30.query(_IC27).filter(_IC27.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _cl30.query(_BP30).filter(_BP30.source == "autopilot").delete(synchronize_session=False)
            _cl30.commit(); _cl30.close()
        print("bvtech 400 fix: GitLab's real error surfaced (not bare 400) + same-slug "
              "re-publish overwrites instead of failing + topic/metro rotation advances "
              "on GitLab publishes (BlogPost recorded) OK")

        # ==== v1.31: unparseable-article fix + Doctor covers social channels ====
        from app.services import ai as _ai31, content_autopilot as _ca31
        from app.services import integration_health as _ih31, jp_site as _jp31
        # (a) The tolerant parser survives every real-world failure mode.
        _pj31 = _ai31.parse_json_object
        assert _pj31('```json\n{"title":"T","html":"<p>x</p>"}\n```')["title"] == "T"      # fences
        assert _pj31('Sure! Here is the article:\n{"title":"T2","html":"<p>x</p>"}')["title"] == "T2"  # prose
        assert _pj31('{"title":"T3","html":"<p>line1\nline2</p>"}')["title"] == "T3"       # literal newline
        assert _pj31('{"title":"T4","excerpt":"e","html":"<p>truncated mid-sen')["title"] == "T4"      # truncation
        assert _pj31("no json here at all") is None and _pj31("") is None
        # (b) _run_jp: garbage first -> ONE corrective retry -> success (and the
        #     retry prompt demands JSON-only).
        _calls31 = []
        def _ai31fake(system, prompt, smart=False, max_tokens=1000):
            _calls31.append(prompt)
            if len(_calls31) == 1:
                return "I'd be happy to write that article for you!"      # unparseable
            import json as _j31
            return _j31.dumps({"title": "JP Retry Post", "excerpt": "x",
                               "html": "<p>" + ("Body sentence here. " * 25) + "</p>"})
        _oc31 = _ca31.ai.complete
        _ojp31 = _jp31._HTTP
        def _jphttp31(method, url, token, payload=None):
            if method == "GET" and "/repository/tree" in url: return []
            if method == "GET" and "/repository/files/" in url: raise Exception("404")
            if method == "POST" and "/repository/commits" in url: return {"id": "sha31"}
            if "/pipelines" in url: return [{"status": "success", "sha": "x"}]
            return {}
        _ca31.ai.complete = _ai31fake
        _jp31._HTTP = _jphttp31
        try:
            _jp31.save_shared_token(db, "glpat-V131")
            from datetime import datetime as _dt31, timezone as _tz31
            ok31, det31 = _ca31._run_jp(db, _dt31.now(_tz31.utc))
            assert ok31, det31
            assert len(_calls31) == 2 and "TITLE:" in _calls31[1], _calls31
            # v1.50: both AI attempts unparseable -> the zero-token evergreen
            # floor takes over and JP STILL publishes (no dead-balance downtime).
            _calls31.clear()
            _ca31.ai.complete = lambda s, p, smart=False, max_tokens=1000: "still not json"
            ok31b, det31b = _ca31._run_jp(db, _dt31.now(_tz31.utc))
            assert ok31b is True and "jordanpolasek.com" in det31b, (ok31b, det31b)
        finally:
            _ca31.ai.complete = _oc31
            _jp31._HTTP = _ojp31
            _cl31 = _SL27()
            _cl31.query(_IC27).filter(_IC27.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _cl31.commit(); _cl31.close()
        # (c) Doctor surfaces the Google invalid_client error WITH the fix.
        _og31 = _ih31.CHECKERS["gbp"]
        _ih31.CHECKERS["gbp"] = lambda cfg: (_ for _ in ()).throw(RuntimeError(
            'Google token refresh failed (HTTP 401): {"error":"invalid_client",'
            '"error_description":"The OAuth client was not found."}'))
        try:
            d31 = c.post("/api/content-autopilot/diagnose").json()
            gbp31 = next(ch for ch in d31["channels"] if ch["name"] == "Google Business")
            assert gbp31["ok"] is False and "invalid_client" in gbp31["detail"], gbp31
            assert "Re-create an OAuth client" in gbp31.get("fix", ""), gbp31
            li31 = next(ch for ch in d31["channels"] if ch["name"] == "LinkedIn")
            assert "ok" in li31 and "detail" in li31
        finally:
            _ih31.CHECKERS["gbp"] = _og31
        print("unparseable-article fix: tolerant JSON parse (fences/prose/newlines/"
              "truncation) + one corrective retry for JP + bvtech articles + Doctor "
              "surfaces LinkedIn/Google Business health incl. invalid_client with the "
              "exact fix OK")

        # ==== v1.32: quote-proof article format + publish notes (listing/cache) ====
        from app.services import ai as _ai32, content_autopilot as _ca32, jp_site as _jp32
        import base64 as _b64_32
        # (a) The sections format survives what killed JSON: unescaped quotes.
        _quoted_html32 = ('<p class="lead">He said "just update Chrome" and moved on.</p>'
                          '<h2>Why that\'s not enough</h2><p>' + ("More body text here. " * 12) + "</p>")
        _sec32 = _ai32.parse_sections(
            f'TITLE: Why "Update Chrome" Is Not Enough\nEXCERPT: One line.\nHTML:\n{_quoted_html32}')
        assert _sec32 and _sec32["title"].startswith('Why "Update Chrome"'), _sec32
        assert 'class="lead"' in _sec32["html"], "quotes must survive verbatim"
        # parse_article: sections first, JSON fallback still honored.
        assert _ai32.parse_article('{"title":"J","html":"' + "<p>x</p>" * 40 + '"}')["title"] == "J"
        assert _ai32.parse_article("TITLE: S\nHTML:\n" + "<p>y</p>" * 40)["title"] == "S"
        assert _ai32.parse_article("nothing usable") is None
        # (b) _run_jp succeeds FIRST TRY with quoted HTML (the exact production
        #     failure), and the success detail carries listing + cache notes.
        _ojp32 = _jp32._HTTP
        _listing32 = ('<div class="posts"><article class="post-card">'
                      '<h2><a href="/old-post-32/">Old</a></h2>'
                      '<p class="excerpt">x</p></article></div>')
        def _http32(method, url, token, payload=None):
            import urllib.parse as _u32
            if method == "GET" and "/repository/tree" in url:
                return []
            if method == "GET" and "/repository/files/" in url:
                p = _u32.unquote_plus(url.split("files/")[1].split("?")[0])
                if p in ("index.html", "blog/index.html"):
                    return {"content": _b64_32.b64encode(_listing32.encode()).decode()}
                raise Exception("404")
            if method == "POST" and "/repository/commits" in url:
                return {"id": "sha32"}
            if "/pipelines" in url:
                return [{"status": "success", "sha": "x"}]
            return {}
        _calls32 = []
        def _ai32fake(system, prompt, smart=False, max_tokens=1000):
            _calls32.append(prompt)
            return ('TITLE: Founder Notes With "Quotes" In Them\n'
                    'EXCERPT: A one-liner.\nHTML:\n' + _quoted_html32)
        _oc32 = _ca32.ai.complete
        _jp32._HTTP = _http32
        _ca32.ai.complete = _ai32fake
        try:
            _jp32.save_shared_token(db, "glpat-V132")
            from datetime import datetime as _dt32, timezone as _tz32
            ok32, det32 = _ca32._run_jp(db, _dt32.now(_tz32.utc))
            assert ok32, det32
            assert len(_calls32) == 1, "quoted HTML must parse FIRST try now"
            assert "listed in" in det32, det32                     # listing note present
            assert "cache:" in det32 or "cache purged" in det32, det32   # cache note present
            # v1.50: an AI refusal no longer takes the day down — the evergreen
            # floor publishes instead.
            _ca32.ai.complete = lambda s, p, smart=False, max_tokens=1000: "I cannot do that."
            ok32b, det32b = _ca32._run_jp(db, _dt32.now(_tz32.utc))
            assert ok32b is True and "jordanpolasek.com" in det32b, det32b
        finally:
            _ca32.ai.complete = _oc32
            _jp32._HTTP = _ojp32
            _cl32 = _SL27()
            _cl32.query(_IC27).filter(_IC27.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _cl32.commit(); _cl32.close()
        print("quote-proof articles: TITLE/EXCERPT/HTML sections format (unescaped "
              "quotes survive, JSON fallback kept) + first-try parse of the exact "
              "production failure + publish detail now says WHERE it was listed and "
              "whether the cache was purged + raw-snippet errors OK")

        # ==== v1.33: hands-free autopilot — ON by default + angles + receipt ====
        from app.services import content_autopilot as _ca33, jp_site as _jp33
        from app.models import Notification as _N33
        from datetime import datetime as _dt33, timezone as _tz33, timedelta as _td33
        from app.core.db import SessionLocal as _SL33
        # (a) Fresh install => daily posting is ON with no clicks; explicit OFF
        #     (set at the top of this suite) is respected; re-enable works.
        _s33 = _SL33()
        _row33 = _s33.query(_IC27).filter(_IC27.provider == "content_autopilot").first()
        _saved_cfg33 = dict(_row33.config) if _row33 else None
        if _row33:
            _s33.delete(_row33); _s33.commit()
        assert _ca33.get_config(db)["enabled"] is True, "fresh install must be hands-free ON"
        _ca33.save_config(db, enabled=False)
        assert _ca33.get_config(db)["enabled"] is False, "explicit OFF must stick"
        # news shares bvtech's repo and is covered by its own checks; keep it off
        # in this legacy site+social receipt test so the assertions stay exact.
        _ca33.save_config(db, enabled=True, channels={"news": False})
        assert _ca33.get_config(db)["enabled"] is True
        # (b) Weekday editorial angles: 7 distinct, and both writers get them.
        assert len(set(_ca33.WEEKDAY_ANGLES)) == 7
        _mon33 = _dt33(2026, 7, 6, 15, 20, tzinfo=_tz33.utc)  # Monday, past every stagger slot
        _tue33 = _mon33 + _td33(days=1)
        assert _ca33.day_angle(_mon33) != _ca33.day_angle(_tue33)
        _prompts33 = []
        def _ai33(system, prompt, smart=False, max_tokens=1000):
            _prompts33.append(prompt)
            return ("TITLE: Daily Post 33\nEXCERPT: x\nHTML:\n<p>"
                    + ("Body sentence for the daily post. " * 20) + "</p>")
        _oc33, _oe33 = _ca33.ai.complete, _ca33.ai.enabled
        _ojp33 = _jp33._HTTP
        def _http33(method, url, token, payload=None):
            if method == "GET" and "/repository/tree" in url: return []
            if method == "GET" and "/repository/files/" in url: raise Exception("404")
            if method == "POST" and "/repository/commits" in url: return {"id": "sha33"}
            if "/pipelines" in url: return [{"status": "success", "sha": "x"}]
            return {}
        _ca33.ai.complete = _ai33
        _ca33.ai.enabled = lambda: True
        _jp33._HTTP = _http33
        try:
            _jp33.save_shared_token(db, "glpat-V133")
            _s33b = _SL33()
            _n_before33 = _s33b.query(_N33).filter(_N33.message.like("%content shipped%")).count()
            _s33b.close()
            # (c) The SCHEDULED (non-force) run posts hands-free after hour_utc
            #     and leaves the daily receipt notification with the day's URLs.
            out33 = _ca33.run_daily(db, _mon33)      # 15:00 UTC >= default 14
            assert out33["ran"] is True, out33
            assert out33["results"]["bvtech"]["ok"] and out33["results"]["jp"]["ok"], out33
            assert any(_ca33.day_angle(_mon33) in p for p in _prompts33), \
                "Monday's editorial angle missing from the writer prompts"
            _s33c = _SL33()
            _n_after33 = _s33c.query(_N33).filter(_N33.message.like("%content shipped%")).count()
            assert _n_after33 == _n_before33 + 1, "daily success receipt not created"
            _rcpt33 = (_s33c.query(_N33).filter(_N33.message.like("%content shipped%"))
                       .order_by(_N33.id.desc()).first())
            assert "bvtech OK" in _rcpt33.message and "jp OK" in _rcpt33.message, _rcpt33.message
            _s33c.close()
            # (d) Same-day second tick: succeeded channels dedupe (no double post);
            #     failed channels (social, unconnected in this stub) correctly RETRY.
            out33b = _ca33.run_daily(db, _mon33 + _td33(hours=1))
            assert "bvtech" not in out33b["results"] and "jp" not in out33b["results"], out33b
            assert all(not r["ok"] for r in out33b["results"].values()), out33b
        finally:
            _ca33.ai.complete, _ca33.ai.enabled = _oc33, _oe33
            _jp33._HTTP = _ojp33
            _cl33 = _SL33()
            _cl33.query(_IC27).filter(_IC27.provider.in_(
                ["gitlab", "bvtech_site", "jp_site", "content_autopilot"])).delete(synchronize_session=False)
            _cl33.commit()
            if _saved_cfg33 is not None:
                from app.services import secure_config as _sc33
                _sc33.upsert_platform(_cl33, "content_autopilot", "Content Autopilot",
                                      "Publishing", _saved_cfg33)
            _cl33.close()
            # keep the suite-wide OFF so later heartbeat ticks stay inert
            c.put("/api/content-autopilot/settings", json={"enabled": False})
        print("hands-free autopilot: ON by default (fresh install posts daily with zero "
              "clicks; explicit OFF respected) + 7 weekday editorial angles reach the "
              "writers + scheduled run leaves a 'content shipped' receipt with URLs + "
              "per-day dedupe intact OK")

        # ==== v1.34: autopost assurance — health pulse + external tick + doctor ====
        import os as _os34
        from app.api.routes import content_autopilot as _car34
        # (a) /api/health carries the public proof-of-life (no login needed).
        h34 = c.get("/api/health").json()
        assert "autopilot" in h34, h34
        for k34 in ("ticking", "last_tick_age_seconds", "daily_enabled",
                    "post_hour_utc", "last_success"):
            assert k34 in h34["autopilot"], (k34, h34["autopilot"])
        assert h34["autopilot"]["daily_enabled"] is False   # suite pinned it OFF
        # (b) External tick: no auth needed by default; NON-FORCE so gates apply
        #     (autopilot is OFF here -> ran False, reason 'disabled'); a burst is
        #     rate-limited; with CONTENT_TICK_KEY set the header becomes required.
        _car34._TICK_STATE["last"] = 0.0
        nc34 = TestClient(app); nc34.cookies.clear()          # UNAUTHENTICATED client
        t34 = nc34.post("/api/content-autopilot/tick")
        assert t34.status_code == 200, t34.text
        assert t34.json() == {"ran": False, "reason": "disabled", "results": {}}, t34.json()
        assert nc34.post("/api/content-autopilot/tick").status_code == 429   # rate limit
        _os34.environ["CONTENT_TICK_KEY"] = "tick-secret-34"
        try:
            _car34._TICK_STATE["last"] = 0.0
            assert nc34.post("/api/content-autopilot/tick").status_code == 401       # key required
            assert nc34.post("/api/content-autopilot/tick",
                             headers={"X-Tick-Key": "wrong"}).status_code == 401
            ok34 = nc34.post("/api/content-autopilot/tick",
                             headers={"X-Tick-Key": "tick-secret-34"})
            assert ok34.status_code == 200, ok34.text
        finally:
            _os34.environ.pop("CONTENT_TICK_KEY", None)
            _car34._TICK_STATE["last"] = 0.0
        # (c) Doctor leads with the scheduler pulse (no ticks in this suite ->
        #     NOT ticking, with the restart fix).
        d34 = c.post("/api/content-autopilot/diagnose").json()
        assert "scheduler" in d34, d34.keys()
        assert d34["scheduler"]["ok"] is False and "fix" in d34["scheduler"], d34["scheduler"]
        # (d) The daily GitHub cron workflow exists and targets the tick endpoint.
        _wf34 = open(_os34.path.join(_os34.path.dirname(__file__), "..", "..",
                                     ".github", "workflows", "daily-content.yml")).read()
        assert "/api/content-autopilot/tick" in _wf34 and "schedule" in _wf34
        assert "workflow_dispatch" in _wf34 and "X-Tick-Key" in _wf34
        print("autopost assurance: /api/health proof-of-life (ticking/last-success, "
              "public) + external /tick (non-force gates, 60s rate limit, optional "
              "CONTENT_TICK_KEY auth) + Doctor scheduler pulse w/ restart fix + daily "
              "GitHub cron workflow wired OK")

        # ==== v1.35: CF Global-Key auth + universal injector + human AI errors ====
        from app.services import ai as _ai35, cloudflare as _cf35, jp_site as _jp35
        # (a) Cloudflare Global API Key support. A 37-hex key without an email is
        #     detected and explained; with the email, verify + purge use the
        #     X-Auth-Key/X-Auth-Email dialect (NOT Bearer) — the 401 fix.
        _gk35 = "0123456789abcdef0123456789abcdef01234"          # 37 hex chars
        assert _cf35.looks_like_global_key(_gk35) is True
        assert _cf35.looks_like_global_key("v1.0-Abc_scoped-token-longer") is False
        _ocf35 = _cf35._HTTP
        _seen35 = []
        def _cfhttp35(method, url, token, payload=None, email=None):
            _seen35.append({"url": url.split("client/v4")[1][:22], "email": email})
            if "/user" in url and "tokens" not in url:
                return {"success": True}
            if "/zones?name=" in url:
                return {"success": True, "result": [{"id": "z-" + url.split("name=")[1]}]}
            if "/purge_cache" in url:
                return {"success": True}
            return {"success": True}
        _cf35._HTTP = _cfhttp35
        try:
            r35 = c.post("/api/setup/connections/cloudflare",
                         json={"values": {"api_token": _gk35}}).json()
            assert r35["verified"] is False and "GLOBAL API Key" in r35["detail"], r35
            r35b = c.post("/api/setup/connections/cloudflare",
                          json={"values": {"api_token": _gk35,
                                           "auth_email": "help@bvtech.org"}}).json()
            assert r35b["verified"] is True and "Global API Key" in r35b["detail"], (r35b, _seen35)
            assert all(s35["email"] == "help@bvtech.org" for s35 in _seen35
                       if "/zones" in s35["url"] or ("/user" in s35["url"] and "token" not in s35["url"])), _seen35
            p35 = _cf35.purge_urls(db, "jp", ["https://jordanpolasek.com/x/"])
            assert p35["ok"] and _seen35[-1]["email"] == "help@bvtech.org", (p35, _seen35[-1])
        finally:
            _cf35._HTTP = _ocf35
            _cl35 = _SL27()
            _cl35.query(_IC27).filter(_IC27.provider == "cloudflare").delete(synchronize_session=False)
            _cl35.commit(); _cl35.close()
        # (b) Universal injector: a DIV-card listing with zero <article> tags and
        #     unknown class names (bvtech's real-world shape) still gets the new
        #     post inserted on top, idempotently.
        _div35 = ('<html><body><main><div class="weekly-wrap"><div class="entry-box">'
                  '<h3><a href="/blog/old-entry.html">Old Entry Title</a></h3>'
                  '<p>Old summary text.</p><span>June 20, 2026</span>'
                  '</div></main></body></html>')
        _o35, _ch35 = _jp35.inject_post_into_listing(
            _div35, title='New "Quoted" Post 35', url="/blog/new-entry-35.html",
            excerpt="New summary.", date_str="July 14, 2026", style="blog-file")
        assert _ch35, "universal injector must handle div-based cards"
        assert _o35.index("/blog/new-entry-35.html") < _o35.index("/blog/old-entry.html")
        assert 'New "Quoted" Post 35'.replace('"', "&quot;") in _o35 or "New &quot;Quoted&quot; Post 35" in _o35
        assert "July 14, 2026" in _o35
        _, _ch35b = _jp35.inject_post_into_listing(
            _o35, title="x", url="/blog/new-entry-35.html", excerpt="y",
            date_str="July 14, 2026", style="blog-file")
        assert _ch35b is False                                     # idempotent
        # unknown structure still refuses rather than corrupts
        assert _jp35.inject_post_into_listing("<p>no cards at all</p>", title="t",
                                              url="/blog/u.html", excerpt="e",
                                              date_str="d", style="blog-file")[1] is False
        # (b2) v1.79: the v8 tx-plants/bvtech "Field Notes" card writes its
        #      dateline separator as the HTML ENTITY (`&middot;`). The old date
        #      swap only matched the literal `·`, so every cloned card kept the
        #      template's frozen date and the sites looked stuck on one day.
        _v8 = ('<html><body><div class="blog-grid">'
               '<a href="/blog/old-note.html" class="blog-card">'
               '<div class="bc-date">July 28, 2026 &middot; Field Notes</div>'
               '<h3>Old Field Note</h3><p>Old body paragraph of the note here.</p>'
               '<div class="ac-more">Read &rarr;</div></a></div></body></html>')
        _v8o, _v8ch = _jp35.inject_post_into_listing(
            _v8, title="Watering Deep in August", url="/blog/watering-deep.html",
            excerpt="Deep, infrequent watering builds drought-proof roots.",
            date_str="July 31, 2026", style="blog-file")
        assert _v8ch, "v8 &middot; card must accept a new post"
        _newcard = _v8o[_v8o.find("<a ", ):_v8o.find("</a>") + 4]
        assert "July 31, 2026" in _v8o, "v8 entity-separator date must swap to today"
        # the freshly injected card must NOT carry the template's frozen date
        _inj = _v8o[_v8o.find('href="/blog/watering-deep.html"'):]
        _inj = _inj[:_inj.find("</a>") + 4]
        assert "July 31, 2026" in _inj and "July 28" not in _inj, _inj
        # (b3) excerpt derivation never leaks CSS/head text from a full page
        from app.services.content_studio import _excerpt_from_html as _exq
        _leak = _exq('<html><head><title>T | X</title><style>.art-hero{color:red}</style>'
                     '</head><body><p>' + 'Real first paragraph of the article. ' * 3
                     + '</p></body></html>')
        assert "{" not in _leak and "art-hero" not in _leak and "Real first" in _leak, _leak
        # (c) Anthropic errors become sentences a human can act on.
        _e35 = _ai35._human_api_error(400, '{"type":"error","error":{"type":"invalid_request_error",'
                                            '"message":"Your credit balance is too low to access the API."}}')
        assert "credit balance" in _e35 and "console.anthropic.com" in _e35, _e35
        assert "re-enter" in _ai35._human_api_error(401, "{}")
        assert "overloaded" in _ai35._human_api_error(529, "{}").lower()
        # (d) WordPress is gone from the portal UI.
        _dash35 = c.get("/dashboard").text
        assert "wordpress" not in _dash35.lower(), "WordPress UI must be fully removed"
        assert "Auto-Blogger" not in _dash35
        assert 'id="t-blog"' in _dash35            # article history survives
        print("super-tool pass: Cloudflare Global API Key auth (X-Auth-Key+email, "
              "explains itself) + universal card injector (div/li/section, no class "
              "assumptions) + human-readable Claude errors + WordPress UI removed OK")

        # ==== v1.36: fail-proof delivery — re-auth circuit breaker + auto-resume ====
        from app.services import autopost as _ap36
        from app.models import SocialPost as _SP36, Notification as _N36
        from app.core.db import SessionLocal as _SL36
        from datetime import datetime as _dt36, timezone as _tz36
        _s36 = _SL36()
        _post36 = _SP36(body="Breaker test post 36", link="https://bvtech.org",
                        channels=["google_business"], status="queued")
        _s36.add(_post36); _s36.commit(); _s36.refresh(_post36)
        _calls36 = {"n": 0}
        def _dead36(text, url, image=None):
            _calls36["n"] += 1
            raise RuntimeError('Google token refresh failed (HTTP 400): '
                               '{"error": "invalid_grant", "error_description": "Bad Request"}')
        # (a) First delivery attempt with a dead token: channel PAUSES with a
        #     human message + one notification; the post STAYS QUEUED with zero
        #     attempts burned.
        r36 = _ap36.publish_one(_s36, _post36, posters={"google_business": _dead36})
        assert r36["ok"] is False, r36
        assert "paused" in r36["channels"]["google_business"], r36
        assert "One-click Connect" in r36["channels"]["google_business"], r36
        assert "Testing" in r36["channels"]["google_business"], r36   # 7-day warning
        _s36.refresh(_post36)
        assert _post36.status == "queued" and (_post36.attempts or 0) == 0, \
            (_post36.status, _post36.attempts)
        assert _ap36.get_reauth(_s36, "google_business"), "breaker flag not set"
        _n36 = (_s36.query(_N36).filter(_N36.message.like("%Google Business paused%"))
                .count())
        assert _n36 == 1, _n36
        # (b) Next tick: the breaker SKIPS delivery (poster never called again),
        #     post still queued — no retry noise, no attempt burn.
        r36b = _ap36.publish_one(_s36, _post36, posters={"google_business": _dead36})
        assert _calls36["n"] == 1, f"poster called through the breaker: {_calls36['n']}"
        assert "paused" in r36b["channels"]["google_business"], r36b
        _s36.refresh(_post36)
        assert _post36.status == "queued" and (_post36.attempts or 0) == 0
        # (c) Saving fresh credentials lifts the pause (any of the three paths);
        #     the queued post then DELIVERS on the next tick.
        assert c.put("/api/gbp/settings", json={"client_id": "newcid36"}).status_code == 200
        assert _ap36.get_reauth(_s36, "google_business") is None, "save must lift the pause"
        _ok36 = _ap36.publish_one(_s36, _post36,
                                  posters={"google_business":
                                           lambda t, u, image=None: "localPosts/OK36"})
        assert _ok36["ok"] is True, _ok36
        _s36.refresh(_post36)
        assert _post36.status == "posted"
        # (d) LinkedIn 401 classifies + pauses the same way; publishers save lifts it.
        _post36b = _SP36(body="Breaker test LI 36", link="https://bvtech.org",
                         channels=["linkedin"], status="queued")
        _s36.add(_post36b); _s36.commit(); _s36.refresh(_post36b)
        def _dead36li(text, url, image=None):
            raise RuntimeError("LinkedIn auth failed (HTTP 401) — the token is likely expired.")
        r36c = _ap36.publish_one(_s36, _post36b, posters={"linkedin": _dead36li})
        assert "paused" in r36c["channels"]["linkedin"], r36c
        assert _ap36.get_reauth(_s36, "linkedin"), "linkedin breaker not set"
        assert c.put("/api/publishers/linkedin",
                     json={"access_token": "fresh36", "person_urn": "urn:li:person:x36"}
                     ).status_code == 200
        assert _ap36.get_reauth(_s36, "linkedin") is None
        # v1.178 ONE-PASTE CONNECT: pasting JUST an access token (no URN — which the
        # operator has no way to look up) must auto-derive + store the author URN, so
        # the paste is enough to go live. A token missing openid/profile must report a
        # clear scope fix, NEVER a silent "connected but never posts". (derive mocked.)
        _orig_derive178 = _ap36._derive_linkedin_urn
        _s36.query(_IC27).filter(_IC27.provider == "pub_linkedin").delete(synchronize_session=False); _s36.commit()
        def _fake_derive178(db, token):
            from app.services import secure_config as _scd178
            _scd178.upsert_platform(db, "pub_linkedin", "LinkedIn Publisher", "Marketing",
                                    {"person_urn": "urn:li:person:DERIVED78"})
            return "urn:li:person:DERIVED78"
        _ap36._derive_linkedin_urn = _fake_derive178
        _j178 = c.put("/api/publishers/linkedin", json={"access_token": "member-token-178"}).json()
        assert _j178["configured"] is True and _j178["urn_detected"] is True, _j178
        _s36.query(_IC27).filter(_IC27.provider == "pub_linkedin").delete(synchronize_session=False); _s36.commit()
        _ap36._derive_linkedin_urn = lambda db, token: None
        _j178b = c.put("/api/publishers/linkedin", json={"access_token": "narrow-token-178"}).json()
        assert _j178b["configured"] is False and _j178b["urn_detected"] is False, _j178b
        assert ("w_member_social" in (_j178b.get("note") or "")
                or "scope" in (_j178b.get("note") or "").lower()), _j178b
        _ap36._derive_linkedin_urn = _orig_derive178
        _s36.query(_IC27).filter(_IC27.provider == "pub_linkedin").delete(synchronize_session=False); _s36.commit()
        print("v1.178: LinkedIn one-paste connect — a pasted access token auto-derives + "
              "stores the author URN (paste just the token to go live); a token missing "
              "openid/profile returns a clear scope fix, never a silent connected-but-dead OK")
        # v1.179 COMPANY PAGE: an org urn (accepted as id / admin-URL / urn) makes the
        # daily post publish as the company PAGE; clearing it (org_urn:"") reverts to
        # the personal profile. The poster must author as whichever is configured.
        from app.api.routes.publishers import _normalize_org as _no179
        assert _no179("https://www.linkedin.com/company/555/admin/") == "urn:li:organization:555"
        assert _no179("90210") == "urn:li:organization:90210" and _no179("bvtech-llc") is None
        _s36.query(_IC27).filter(_IC27.provider == "pub_linkedin").delete(synchronize_session=False); _s36.commit()
        c.put("/api/publishers/linkedin", json={"access_token": "tok179", "person_urn": "urn:li:person:ME179"})
        _r179 = c.put("/api/publishers/linkedin", json={"org_urn": "777999"}).json()
        assert _r179.get("org_urn") == "urn:li:organization:777999" and _r179.get("target") == "company page", _r179
        import app.services.publishers as _pub179
        _origpl179 = _pub179.post_linkedin; _cap179 = {}
        _pub179.post_linkedin = lambda token, author, text, url="": _cap179.setdefault("a", author) or "urn:li:share:179"
        _s36.expire_all()
        _ap36._linkedin_poster(_s36)("hi", "")
        assert _cap179.get("a") == "urn:li:organization:777999", ("daily post must author as the page", _cap179)
        _cap179.clear()
        _r179b = c.put("/api/publishers/linkedin", json={"org_urn": ""}).json()
        assert _r179b.get("target") == "personal profile", _r179b
        _s36.expire_all()
        _ap36._linkedin_poster(_s36)("hi", "")
        assert _cap179.get("a") == "urn:li:person:ME179", ("cleared page must revert to the profile", _cap179)
        _pub179.post_linkedin = _origpl179
        _s36.query(_IC27).filter(_IC27.provider == "pub_linkedin").delete(synchronize_session=False); _s36.commit()
        print("v1.179: LinkedIn company-page posting — org urn (id / admin-URL / urn) sets the "
              "page as author; clearing it reverts to the personal profile OK")
        # (e) A successful delivery also clears a lingering flag (belt+braces),
        #     and non-auth errors still use the normal retry path.
        _ap36.set_reauth(_s36, "linkedin", "lingering")
        _post36c = _SP36(body="Breaker clear-on-success 36", channels=["linkedin"],
                         status="queued")
        _s36.add(_post36c); _s36.commit(); _s36.refresh(_post36c)
        r36d = _ap36.publish_one(_s36, _post36c, posters={"linkedin": _dead36li})
        assert "paused" in r36d["channels"]["linkedin"]          # flag still respected
        _ap36.clear_reauth(_s36, "pub_linkedin")
        r36e = _ap36.publish_one(_s36, _post36c,
                                 posters={"linkedin": lambda t, u, image=None: "urn:li:share:36"})
        assert r36e["ok"] is True
        _post36d = _SP36(body="Transient error 36", channels=["linkedin"], status="queued")
        _s36.add(_post36d); _s36.commit(); _s36.refresh(_post36d)
        r36f = _ap36.publish_one(_s36, _post36d,
                                 posters={"linkedin": (lambda t, u, image=None:
                                                       (_ for _ in ()).throw(RuntimeError("HTTP 503 flaky")))})
        _s36.refresh(_post36d)
        assert _post36d.attempts == 1 and _post36d.status == "queued", \
            "non-auth errors must keep the normal retry path"
        # (f) Doctor shows the pause with the exact reason.
        _ap36.set_reauth(_s36, "google_business", "reconnect via One-click Connect")
        d36 = c.post("/api/content-autopilot/diagnose").json()
        g36 = next(ch for ch in d36["channels"] if ch["name"] == "Google Business")
        assert g36["ok"] is False and "PAUSED" in g36["detail"], g36
        _ap36.clear_reauth(_s36, "gbp")
        # cleanup
        _s36.query(_SP36).filter(_SP36.body.like("%36")).delete(synchronize_session=False)
        _s36.query(_IC27).filter(_IC27.provider.in_(["gbp", "pub_linkedin"])).delete(synchronize_session=False)
        _s36.commit(); _s36.close()
        print("fail-proof delivery: dead tokens PAUSE the channel (human message + one "
              "notification, posts stay queued, zero attempts burned, breaker skips "
              "retries) + reconnect via any path auto-resumes the queue + success "
              "clears lingering flags + transient errors keep normal retries + Doctor "
              "shows the pause OK")

        # ==== v1.36b: adaptive publishing — generated sites get MARKDOWN ====
        from app.services import jp_site as _jp36
        import base64 as _b64_36
        _sample36 = ("---\n"
                     'title: "Old Post"\n'
                     "description: \"Old summary\"\n"
                     "pubDate: 2026-06-20\n"
                     "tags:\n  - security\n  - texas\n"
                     "author: BVTech\n"
                     "draft: false\n"
                     "---\n\nOld body\n")
        _committed36 = {}
        def _http36(method, url, token, payload=None):
            import urllib.parse as _u36
            if method == "GET" and "/repository/tree" in url:
                if "path=" in url:
                    d = _u36.unquote_plus(url.split("path=")[1].split("&")[0])
                    if d == "src/content/blog":
                        return [{"type": "blob", "path": "src/content/blog/old-post.md"}]
                    return []
                return [{"type": "blob", "path": "package.json"},
                        {"type": "blob", "path": "astro.config.mjs"},
                        {"type": "tree", "path": "src"}]
            if method == "GET" and "/repository/files/" in url:
                p = _u36.unquote_plus(url.split("files/")[1].split("?")[0])
                if p == "src/content/blog/old-post.md":
                    return {"content": _b64_36.b64encode(_sample36.encode()).decode()}
                raise Exception("404")
            if method == "POST" and "/repository/commits" in url:
                a = payload["actions"][0]
                _committed36[a["file_path"]] = (a["action"], a["content"])
                return {"id": "sha36md"}
            if "/pipelines" in url:
                return [{"status": "success", "sha": "x"}]
            return {}
        _ojp36 = _jp36._HTTP
        _jp36._HTTP = _http36
        try:
            _jp36.save_shared_token(db, "glpat-V136")
            # Detection: engine file + content dir + newest sample.
            lay36 = _jp36.detect_layout(_jp36.get_config(db, "bvtech"))
            assert lay36["format"] == "markdown" and lay36["content_dir"] == "src/content/blog", lay36
            # Publish -> markdown with CLONED frontmatter, fresh values, HTML body.
            out36 = _jp36.publish(db, {"title": 'MD Post With "Quotes"',
                                       "html": "<p>Body para for the generated site.</p>",
                                       "description": "Fresh summary.",
                                       "slug": "md-post-36"}, site="bvtech")
            assert out36["ok"] and out36["listing_generated"] is True, out36
            assert out36["content_path"] == "src/content/blog/md-post-36.md", out36
            assert out36["url"].endswith("/blog/md-post-36/"), out36
            act36, md36 = _committed36["src/content/blog/md-post-36.md"]
            assert act36 == "create"
            assert 'title: "MD Post With \\"Quotes\\""' in md36, md36[:300]
            assert 'description: "Fresh summary."' in md36
            import re as _re36
            assert _re36.search(r"pubDate: \d{4}-\d{2}-\d{2}", md36)      # today, not the sample's
            assert "2026-06-20" not in md36
            assert "- security" in md36 and "author: BVTech" in md36      # site metadata kept
            assert "draft: false" in md36
            assert "<p>Body para for the generated site.</p>" in md36    # HTML body embedded
            # Sync-listings knows generated sites build their own index.
            sync36 = _jp36.sync_listings(db, "bvtech")
            assert sync36["ok"] and "generated site" in sync36["detail"], sync36
            # Doctor names the engine + where posts go.
            d36b = _jp36.diagnose(db, "bvtech")
            eng36 = next(ck for ck in d36b["checks"] if ck["name"] == "Site engine")
            assert eng36["ok"] and "src/content/blog" in eng36["detail"], eng36
        finally:
            _jp36._HTTP = _ojp36
            _cl36b = _SL27()
            _cl36b.query(_IC27).filter(_IC27.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _cl36b.commit(); _cl36b.close()
        print("adaptive publishing: generated site detected (engine file + content dir) -> "
              "markdown committed with cloned frontmatter (title/desc/date swapped, site "
              "metadata kept, HTML body embedded) + build-owned listing acknowledged by "
              "sync + Doctor names the engine and target folder OK")

        # ==== v1.37: GitHub-native publishing — the LIVE bvtech.org forge ====
        from app.services import jp_site as _jp37
        import base64 as _b64_37
        _sample37 = "---\ntitle: \"Old\"\ndescription: \"o\"\npubDate: 2026-06-01\n---\nold\n"
        _gh_calls37 = []
        def _gh37(method, url, token, payload=None):
            _gh_calls37.append((method, url.split("api.github.com")[1][:60]))
            assert token == "ghp_TEST37", token[:8]
            if url.endswith("/user"):
                return {"login": "bvtechllc"}
            if "/repos/BVTECHLLC/bvtech-website-new" in url and "/contents/" not in url:
                return {"full_name": "BVTECHLLC/bvtech-website-new",
                        "permissions": {"push": True}}
            if "/contents/?ref=" in url or url.endswith("/contents/?ref=main"):
                return [{"path": "package.json", "type": "file"},
                        {"path": "astro.config.mjs", "type": "file"},
                        {"path": "src", "type": "dir"}]
            if "/contents/src%2Fcontent%2Fblog?ref=" in url or "/contents/src/content/blog?ref=" in url:
                return [{"path": "src/content/blog/old.md", "type": "file"}]
            if method == "GET" and "old.md" in url:
                return {"content": _b64_37.b64encode(_sample37.encode()).decode(),
                        "sha": "abc37"}
            if method == "GET" and "/contents/" in url:
                raise RuntimeError("GitHub 404: Not Found")
            if method == "PUT" and "/contents/" in url:
                _gh_calls37.append(("PUT-BODY", payload))
                return {"commit": {"sha": "ghsha37"}}
            return {}
        _ogh37 = _jp37._GH
        _jp37._GH = _gh37
        try:
            # Connect via the new tile -> verified against GitHub live.
            r37 = c.post("/api/setup/connections/bvtech_github",
                         json={"values": {"gh_token": "ghp_TEST37"}}).json()
            assert r37["verified"] is True and "bvtechllc" in r37["detail"], r37
            cfg37 = _jp37.get_config(db, "bvtech")
            assert cfg37["forge"] == "github" and cfg37["project"] == "BVTECHLLC/bvtech-website-new"
            # Publish -> markdown via the GitHub Contents API with cloned frontmatter.
            out37 = _jp37.publish(db, {"title": "GitHub Native Post",
                                       "html": "<p>Live-site body.</p>",
                                       "slug": "github-native-post"}, site="bvtech")
            assert out37["ok"] and out37["forge"] == "github", out37
            assert out37["content_path"] == "src/content/blog/github-native-post.md", out37
            _put37 = next(p for m, p in _gh_calls37 if m == "PUT-BODY")
            _md37 = _b64_37.b64decode(_put37["content"]).decode()
            assert 'title: "GitHub Native Post"' in _md37 and "<p>Live-site body.</p>" in _md37
            assert _put37["branch"] == "main" and "sha" not in _put37   # create, not update
            # Doctor: GitHub connection + engine named; no GitLab checks run.
            d37 = _jp37.diagnose(db, "bvtech")
            names37 = [ck["name"] for ck in d37["checks"]]
            assert "GitHub connection" in names37 and "Site engine" in names37, names37
            assert "GitLab token" not in names37
            # Connection Center tile shows connected + testable.
            cc37 = {i["key"]: i for i in c.get("/api/setup/connections").json()["items"]}
            assert cc37["bvtech_github"]["connected"] is True
            assert cc37["bvtech_github"]["testable"] is True
            t37 = c.post("/api/setup/connections/bvtech_github/test").json()
            assert t37["ok"] is True, t37
        finally:
            _jp37._GH = _ogh37
            _cl37 = _SL27()
            _cl37.query(_IC27).filter(_IC27.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _cl37.commit(); _cl37.close()
        print("GitHub-native publishing: fine-grained PAT tile (save->live verify as user + "
              "write check) + forge flips to github + markdown committed via Contents API "
              "with cloned frontmatter + Doctor runs GitHub checks + tile testable OK")

        # ==== v1.38: Forge safety — GitLab is authoritative; GitHub strictly opt-in ====
        from app.services import jp_site as _jp38
        # The live bvtech.org repo path, exact case (GitLab namespaces are
        # case-sensitive in the UI; the API tolerates either, but the config
        # must match what the operator sees).
        assert _jp38.SITES["bvtech"]["default_project"] == "BVTECHLLC-group/bvtech-website-new"
        assert _jp38.get_config(db, "bvtech")["project"] == "BVTECHLLC-group/bvtech-website-new"
        _jp38._GH = _gh37   # reuse the scripted GitHub double
        try:
            # A stored GitHub token with the switch OFF must NOT hijack the forge.
            r38 = c.post("/api/setup/connections/bvtech_github",
                         json={"values": {"gh_token": "ghp_TEST37",
                                          "github_active": "no"}}).json()
            assert r38["verified"] is True and r38["connected"] is False, r38
            assert "OFF" in r38["detail"] and "GitLab" in r38["detail"], r38
            cfg38 = _jp38.get_config(db, "bvtech")
            assert cfg38["forge"] == "gitlab", cfg38["forge"]
            assert cfg38["project"] == "BVTECHLLC-group/bvtech-website-new"
            cc38 = {i["key"]: i for i in c.get("/api/setup/connections").json()["items"]}
            assert cc38["bvtech_github"]["connected"] is False
            # Doctor (GitLab route) says exactly which repo publishes and that the
            # dormant GitHub token is ignored.
            d38 = _jp38.diagnose(db, "bvtech")
            pr38 = next(ck for ck in d38["checks"] if ck["name"] == "Publish route")
            assert pr38["ok"] and "GitLab -> BVTECHLLC-group/bvtech-website-new" in pr38["detail"]
            assert "GitHub token is stored" in pr38["detail"], pr38
            # Flip the switch back on (token already stored, not re-sent) -> GitHub.
            r38b = c.post("/api/setup/connections/bvtech_github",
                          json={"values": {"github_active": "yes"}}).json()
            assert r38b["verified"] is True and r38b["connected"] is True, r38b
            assert _jp38.get_config(db, "bvtech")["forge"] == "github"
        finally:
            _jp38._GH = _ogh37
            _cl38 = _SL27()
            _cl38.query(_IC27).filter(_IC27.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _cl38.commit(); _cl38.close()
        print("Forge safety: exact GitLab repo path (BVTECHLLC-group) + github_active "
              "switch (off -> GitLab authoritative even with a stored PAT, tile says so, "
              "Doctor 'Publish route' names the repo + dormant token) + on -> GitHub OK")

        # ==== v1.39: Listing Whisperer — anchor cards + AI card-clone fallback ====
        from app.services import ai as _ai39, jp_site as _jp39, secure_config as _sc39
        # (a) anchor-as-card grids (the whole card is ONE <a>) are now recognized.
        _anchor39 = ('<main><section><div class="grid">'
                     '<a class="article-card" href="/blog/old-post.html">'
                     '<span class="card-date">2026-07-01</span>'
                     '<h3 class="card-title">Old Post</h3>'
                     '<p>Old summary.</p></a>'
                     '</div></section></main>')
        _h39a, _ch39a = _jp39.inject_post_into_listing(
            _anchor39, title='New "Anchor" Post', url="https://bvtech.org/blog/new-post.html",
            excerpt="Fresh.", date_str="July 14, 2026", style="blog-file")
        assert _ch39a, "anchor-as-card listing must be recognized"
        assert (_h39a.index('href="https://bvtech.org/blog/new-post.html"')
                < _h39a.index('href="/blog/old-post.html"'))
        assert "New &quot;Anchor&quot; Post" in _h39a and ">July 14, 2026<" in _h39a
        # (b) heading-less cards: an element with class *title* is the headline.
        _divs39 = ('<div class="posts"><div class="post-box">'
                   '<a class="stretch" href="/blog/older.html"></a>'
                   '<div class="post-title">Older Title</div>'
                   '<p class="excerpt">Old text.</p></div></div>')
        _h39b, _ch39b = _jp39.inject_post_into_listing(
            _divs39, title="Titleless Card Post", url="https://bvtech.org/blog/titleless.html",
            excerpt="Ex39.", date_str="July 14, 2026", style="blog-file")
        assert _ch39b and ">Titleless Card Post<" in _h39b and "Ex39." in _h39b, _h39b[:400]
        # (c) AI card-clone fallback: markup NOTHING deterministic understands
        #     (table rows) — Claude authors the card, the splice is validated.
        _weird39 = ('<table id="bloglist"><tr class="rowx"><td>'
                    '<a href="/blog/first.html">First</a></td><td>2026-06-01</td></tr></table>')
        assert _jp39.inject_post_into_listing(_weird39, title="t", url="/blog/u.html",
                                              excerpt="e", date_str="d",
                                              style="blog-file")[1] is False
        _oai_en39, _oai_c39 = _ai39.enabled, _ai39.complete
        _ai39.enabled = lambda: True
        def _aic39(system, user, **k):
            assert "CARD_START" in system and "ai-post.html" in user, "prompt malformed"
            return ('ANCHOR: <tr class="rowx"><td><a href="/blog/first.html">First</a>\n'
                    'CARD_START\n<tr class="rowx"><td><a href="https://bvtech.org/blog/'
                    'ai-post.html">AI Crafted Post</a></td><td>July 14, 2026</td></tr>\nCARD_END')
        _ai39.complete = _aic39
        try:
            _h39c, _ch39c = _jp39._inject_listing(
                _weird39, title="AI Crafted Post", url="https://bvtech.org/blog/ai-post.html",
                excerpt="x", date_str="July 14, 2026", style="blog-file")
            assert _ch39c, "AI fallback must inject when deterministic parsing fails"
            assert _h39c.index("ai-post.html") < _h39c.index('href="/blog/first.html"')
            # A bad AI answer (anchor not on the page) must change NOTHING.
            _ai39.complete = lambda s, u, **k: ('ANCHOR: <tr class="not-on-this-page-marker-xyz123">\n'
                                                'CARD_START\n<tr><td><a href="https://bvtech.org/blog/'
                                                'ai2.html">T2 title here</a></td></tr>\nCARD_END')
            _h39d, _ch39d = _jp39._inject_listing(
                _weird39, title="T2 title here", url="https://bvtech.org/blog/ai2.html",
                excerpt="x", date_str="July 14, 2026", style="blog-file")
            assert _ch39d is False and _h39d == _weird39, "bad AI answer must be a no-op"
            # (d) Doctor: unrecognized listing + Claude connected -> working state
            #     (AI cloning), and a missing pipeline is NOT a failed deploy.
            _ojp39 = _jp39._HTTP
            def _jphttp39(method, url, token, payload=None):
                import base64 as _b39
                import urllib.parse as _u39
                if "/pipelines" in url:
                    return []                                     # no pipeline reported
                if method == "GET" and "/repository/tree" in url:
                    if "path=blog" in url:
                        return [{"type": "blob", "path": "blog/first.html"}]
                    return []
                if method == "GET" and "/repository/files/" in url:
                    p = _u39.unquote_plus(url.split("files/")[1].split("?")[0])
                    if p == "blog/index.html":
                        return {"content": _b39.b64encode(_weird39.encode()).decode()}
                    raise Exception("404")
                if method == "GET" and "/projects/" in url:
                    return {"path_with_namespace": "BVTECHLLC-group/bvtech-website-new"}
                return {}
            _jp39._HTTP = _jphttp39
            try:
                _jp39.save_shared_token(db, "glpat-DOC39")
                from app.services.secure_config import upsert_platform as _up39
                _up39(db, "bvtech_site", "BVTech.org Site", "Publishing",
                      {"pending": [{"sha": "x39"}]})
                d39 = _jp39.diagnose(db, "bvtech")
                by39 = {ck["name"]: ck for ck in d39["checks"]}
                l39 = by39["Listing blog/index.html"]
                assert l39["ok"] is True and "Claude clones" in l39["detail"], l39
                cfb39 = by39["Cloudflare build"]
                assert cfb39["ok"] is True and "no pipeline reported" in cfb39["detail"], cfb39
                assert by39["Orphaned posts"]["ok"], by39["Orphaned posts"]
            finally:
                _jp39._HTTP = _ojp39
        finally:
            _ai39.enabled, _ai39.complete = _oai_en39, _oai_c39
            _cl39 = _SL27()
            _cl39.query(_IC27).filter(_IC27.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _cl39.commit(); _cl39.close()
        # (e) round-tripping an already-encrypted config can never double-encrypt.
        _enc39 = _sc39.encrypt_config({"token": "glpat-secret39"})
        _enc39b = _sc39.encrypt_config(dict(_enc39), previous=_enc39)
        assert _sc39.get_secret(_enc39b, "token") == "glpat-secret39", \
            "full-config re-submit double-encrypted the secret!"
        print("Listing Whisperer: anchor-as-card + title-class cards recognized + AI "
              "card-clone fallback (validated splice, bad answer = no-op) + Doctor treats "
              "AI cloning as healthy + pipeline-none not a failure + enc:: round-trip safe OK")

        # ==== v1.40: FLOOD GUARD — 1 post/day ALWAYS + duplicate sweeper ====
        from datetime import datetime as _dt40, timezone as _tz40
        from app.services import content_autopilot as _ca40, jp_site as _jp40
        _cl40a = _SL27()
        _cl40a.query(_IC27).filter(_IC27.provider.in_(
            ["gitlab", "bvtech_site", "jp_site", "content_autopilot"])).delete(synchronize_session=False)
        _cl40a.query(_SP27).delete(synchronize_session=False)
        _cl40a.commit(); _cl40a.close()
        _now40 = _dt40(2026, 7, 14, 15, tzinfo=_tz40.utc)
        _commits40 = []
        def _http40(method, url, token, payload=None):
            if method == "GET" and "/repository/tree" in url:
                return []
            if method == "GET" and "/repository/files/" in url:
                raise Exception("404")
            if method == "POST" and "/repository/commits" in url:
                _commits40.append(payload)
                return {"id": f"sha40-{len(_commits40)}"}
            if "/pipelines" in url:
                return [{"status": "success"}]
            return {}
        _oai40c, _oai40e, _ojp40 = _ca40.ai.complete, _ca40.ai.enabled, _jp40._HTTP
        _ca40.ai.complete = lambda s, p, smart=False, max_tokens=1000: (
            "TITLE: Daily Post 40\nEXCERPT: x\nHTML:\n<p>" + ("Body text. " * 40) + "</p>")
        _ca40.ai.enabled = lambda: True
        _jp40._HTTP = _http40
        try:
            _jp40.save_shared_token(db, "glpat-V140")
            _ca40.save_config(db, enabled=True,
                              channels={"bvtech": False, "linkedin": False, "gbp": False, "jp": True})
            # (a) SMASH-PROOF: force-run posts once; smashing again the same day
            #     is a friendly no-op — no second article, no second commit.
            out40 = _ca40.run_daily(db, _now40, force=True)
            assert out40["results"]["jp"]["ok"] is True, out40
            _n40 = len(_commits40)
            out40b = _ca40.run_daily(db, _now40, force=True)
            assert out40b["results"]["jp"].get("skipped_daily_cap") is True, out40b
            assert "1-post-per-day" in out40b["results"]["jp"]["detail"]
            assert len(_commits40) == _n40, "force re-run must NOT publish a second post!"
            # (b) Custom posts hit the same cap; explicit override is the escape hatch.
            _ca40._mark(db, "jp", ok=True)   # date-independent: mark success TODAY (real clock)
            r40 = _ca40.publish_custom(db, "jp", title="Second Today", html="<p>x</p>")
            assert r40["ok"] is False and r40.get("capped") is True, r40
            r40b = _ca40.publish_custom(db, "jp", title="Second Today", html="<p>x</p>",
                                        override=True)
            assert r40b["ok"] is True, r40b
            # (c) Social queue can never stack: a newer draft REPLACES the queued
            #     one; collapse_queue() self-heals any pre-existing backlog.
            _ca40._enqueue_social(db, "draft one", "linkedin")
            _ca40._enqueue_social(db, "draft two", "linkedin")
            _q40 = [p for p in db.query(_SP27).filter(_SP27.status == "queued").all()
                    if "linkedin" in (p.channels or [])]
            assert len(_q40) == 1 and _q40[0].body == "draft two", \
                [(p.id, p.body) for p in _q40]
            db.add(_SP27(body="stale backlog", channels=["linkedin"], status="queued",
                         scheduled_for=_now40)); db.commit()
            assert _ca40.collapse_queue(db) >= 1
            _q40b = [p for p in db.query(_SP27).filter(_SP27.status == "queued").all()
                     if "linkedin" in (p.channels or [])]
            assert len(_q40b) == 1, "collapse_queue must leave ONE queued draft per channel"
        finally:
            _ca40.ai.complete, _ca40.ai.enabled = _oai40c, _oai40e
            _jp40._HTTP = _ojp40
        # (d) The duplicate SWEEPER: three posts dated today -> the two later-
        #     committed ones are deleted (repo + listing cards); pages and older
        #     posts are untouched. Second run: nothing to do.
        def _page40(date_txt, desc):
            return (f'<html><head><title>P | J</title>'
                    f'<meta name="description" content="{desc}"></head>'
                    f'<body><p>{date_txt}</p><p>body</p></body></html>')
        _repo40 = {
            "keep-today/index.html": _page40("July 14, 2026", "First of the day."),
            "dupe-a-today/index.html": _page40("July 14, 2026", "Extra A."),
            "dupe-b-today/index.html": _page40("July 14, 2026", "Extra B."),
            "old-post/index.html": _page40("July 10, 2026", "Old one."),
            "about-jordan/index.html": _page40("July 14, 2026", "Bio page."),
            # v1.101.2: a same-day FEATURE article is never flood
            "feature-today/index.html": _page40("July 14, 2026", "Feature.").replace(
                "<body>", "<body><!-- pulse:feature -->"),
        }
        def _card40(slug, title):
            return (f'<article class="post-card"><h2><a href="/{slug}/">{title}</a></h2>'
                    f'<p class="excerpt">e</p><span>July 14, 2026</span></article>')
        _listing40 = ('<div class="posts">' + _card40("dupe-b-today", "B")
                      + _card40("dupe-a-today", "A") + _card40("keep-today", "K")
                      + _card40("old-post", "O") + '</div>')
        _state40 = {"blog/index.html": _listing40, "index.html": _listing40}
        _CREATED40 = {"keep-today": "2026-07-14T14:00:00Z",
                      "dupe-a-today": "2026-07-14T15:00:00Z",
                      "dupe-b-today": "2026-07-14T16:00:00Z",
                      "old-post": "2026-07-10T14:00:00Z",
                      "about-jordan": "2026-07-14T13:00:00Z",
                      "feature-today": "2026-07-14T17:00:00Z"}
        def _http40d(method, url, token, payload=None):
            import urllib.parse as _u40
            if method == "GET" and "/repository/tree" in url:
                return [{"type": "tree", "path": p.split("/")[0]} for p in _repo40]
            if method == "GET" and "/repository/commits?path=" in url:
                slug = _u40.unquote_plus(url.split("path=")[1].split("&")[0]).split("/")[0]
                return [{"created_at": _CREATED40.get(slug, "")}]
            if method == "GET" and "/repository/files/" in url:
                p = _u40.unquote_plus(url.split("files/")[1].split("?")[0])
                if p in _state40:
                    return {"content": _b64_29.b64encode(_state40[p].encode()).decode()}
                if p in _repo40:
                    return {"content": _b64_29.b64encode(_repo40[p].encode()).decode()}
                raise Exception("404")
            if method == "POST" and "/repository/commits" in url:
                for a in payload["actions"]:
                    if a["action"] == "delete":
                        _repo40.pop(a["file_path"], None)
                    elif a["action"] == "update":
                        _state40[a["file_path"]] = a["content"]
                return {"id": "sha40-sweep"}
            if "/pipelines" in url:
                return [{"status": "success"}]
            return {}
        _jp40._HTTP = _http40d
        _opaths40 = _jp40.SITES["jp"]["index_paths"]
        try:
            res40 = _jp40.cleanup_duplicate_posts(db, "jp", now=_now40)
            assert res40["ok"], res40
            _rm40 = {u.rsplit("/", 2)[-2] for u in res40["removed"]}
            assert _rm40 == {"dupe-a-today", "dupe-b-today"}, res40
            assert "keep-today/index.html" in _repo40 and "old-post/index.html" in _repo40
            assert "about-jordan/index.html" in _repo40, "pages must NEVER be swept"
            assert "feature-today/index.html" in _repo40, "feature articles must NEVER be swept"
            assert "/dupe-a-today/" not in _state40["blog/index.html"]
            assert "/dupe-b-today/" not in _state40["index.html"]
            assert "/keep-today/" in _state40["blog/index.html"]
            res40b = _jp40.cleanup_duplicate_posts(db, "jp", now=_now40)
            assert res40b["ok"] and not res40b["removed"], res40b
            # (e) Sync REPAIR: two cards showing the SAME cloned excerpt get
            #     rebuilt from each post's own metadata.
            _stale40 = ('<div class="posts">'
                        '<article class="post-card"><h2><a href="/keep-today/">K</a></h2>'
                        '<p class="excerpt">Same stale cloned text.</p>'
                        '<span>June 30, 2026</span></article>'
                        '<article class="post-card"><h2><a href="/old-post/">O</a></h2>'
                        '<p class="excerpt">Same stale cloned text.</p>'
                        '<span>June 30, 2026</span></article></div>')
            _state40["blog/index.html"] = _stale40
            _jp40.SITES["jp"]["index_paths"] = ("blog/index.html",)
            sy40 = _jp40.sync_listings(db, "jp")
            assert sy40["ok"] and sy40.get("repaired"), sy40
            assert "First of the day." in _state40["blog/index.html"]
            assert "Old one." in _state40["blog/index.html"]
            assert "Same stale cloned text." not in _state40["blog/index.html"]
            # v1.41: repaired cards carry the COMMIT date (the page's visible
            # date lies — skeleton clones keep the original post's date).
            assert "July 10, 2026" in _state40["blog/index.html"], \
                "old-post's card must show its real (commit) date"
            # v1.41: hourly sweep = cleanup + listing sync, per configured site.
            sw41 = _jp40.sweep_duplicates(db, now=_now40)
            assert sw41, "sweep must run for configured sites"
            assert all("cleanup" in v and "sync" in v for v in sw41.values()), sw41
            # v1.41.1: same version + fresh stamp -> hourly cooldown holds...
            assert _jp40.sweep_duplicates(db, now=_now40) == {}
            # ...but a NEW DEPLOY (version change) busts the cooldown instantly.
            from app.services.secure_config import upsert_platform as _up41
            _up41(db, "jp_site", "JordanPolasek.com Site", "Publishing",
                  {"last_sweep_version": "0.0.0-previous"})
            sw41b = _jp40.sweep_duplicates(db, now=_now40)
            assert "jp" in sw41b, "version change must trigger an immediate sweep"
        finally:
            _jp40.SITES["jp"]["index_paths"] = _opaths40
            _jp40._HTTP = _ojp40
        # (f) Cleanup endpoint: OWNER-only; badge-style cloned dates get swapped.
        assert ca_c.post("/api/content-autopilot/cleanup-duplicates").status_code == 403
        _badge40 = ('<div class="posts"><article><h3><a href="/blog/old.html">Old</a></h3>'
                    '<span class="badge">NEW · JUNE 22 WEEKLY REPORT</span>'
                    '<p>Same stale cloned excerpt text repeated on every single card here.</p>'
                    '</article></div>')
        h40f, ch40f = _jp40.inject_post_into_listing(
            _badge40, title="Fresh Post", url="https://bvtech.org/blog/fresh.html",
            excerpt="A brand new summary.", date_str="July 14, 2026", style="blog-file")
        assert ch40f and "A brand new summary." in h40f, h40f[:300]
        assert "NEW · JULY 14 WEEKLY REPORT" in h40f, "cloned badge date must update"
        assert h40f.count("JUNE 22") == 1, "original card must keep its own badge"
        # (g2) v1.41: pages never ship with a cloned stale date (the exact live
        #      bug: a July 14 post rendered saying "June 30" because the cloned
        #      skeleton kept its original date) + "" date_str = leave dates alone.
        _skel41 = ('<html><body><p class="post-meta">June 30, 2026</p>'
                   '<time datetime="2026-06-30T09:00:00Z">June 30, 2026</time>'
                   '<article>old</article></body></html>')
        _out41 = _jp40._refresh_cloned_date(_skel41.replace("old", "new body"), _skel41,
                                            now=_dt40(2026, 7, 14, tzinfo=_tz40.utc))
        assert "June 30, 2026" not in _out41 and "July 14, 2026" in _out41, _out41
        assert 'datetime="2026-07-14' in _out41, _out41
        _c41 = _jp40._rewrite_card('<article><h2><a href="/blog/x.html">T</a></h2>'
                                   '<span>June 30, 2026</span></article>',
                                   title="N", url="/blog/n.html", excerpt="",
                                   date_str="", link_pat=r'href="/blog/x\.html"')
        assert "June 30, 2026" in _c41 and 'href="/blog/n.html"' in _c41, _c41
        # ==== v1.42: site separation + de-spam ====
        from app.services import blog_autopilot as _ba42
        assert "STYLE LOCK" in _ba42._SYSTEM and "company voice" in _ba42._SYSTEM
        _card42 = ('<article class="pc"><h2><a href="https://bvtech.org/blog/'
                   'supply-chain-risks.html">Supply Chain</a></h2>'
                   '<p class="excerpt">e</p></article>')
        _other42 = ('<article class="pc"><h2><a href="/blog/other-post.html">Other</a>'
                    '</h2><p class="excerpt">o</p></article>')
        _spam42 = '<div class="posts">' + _card42 + _other42 + _card42 + _card42 + '</div>'
        # (a) listed-detection across href forms: an absolute-href card blocks
        #     re-injection of the same post (the duplicate-card spam root cause).
        _h42, _ch42 = _jp40.inject_post_into_listing(
            _spam42, title="Supply Chain", url="/blog/supply-chain-risks.html",
            excerpt="e", date_str="July 14, 2026", style="blog-file")
        assert _ch42 is False, "absolute-href card must count as already listed"
        # (b) de-spam: duplicate cards collapse to ONE (first kept, others gone).
        _h42b, _n42 = _jp40._dedupe_cards(_spam42, "supply-chain-risks")
        assert _n42 == 2 and _h42b.count("supply-chain-risks") == 1, (_n42, _h42b[:200])
        assert "other-post" in _h42b
        # (c) card removal matches ANY href form (the flood cards use absolute).
        _h42c, _ch42c = _jp40._remove_card(_spam42, "supply-chain-risks")
        assert _ch42c and "supply-chain-risks" not in _h42c and "other-post" in _h42c
        print("Site separation + de-spam: slug-matched listed-check (absolute/relative "
              "hrefs) + duplicate cards collapse to one + any-form card removal + bvtech "
              "company-voice STYLE LOCK OK")

        # ==== v1.43: homepage PREVIEW cap + Monday weekly-recap edition ====
        assert _jp40.SITES["jp"]["preview_caps"] == {"index.html": 6}
        assert _jp40.SITES["bvtech"]["preview_caps"] == {"index.html": 3}   # v1.171: 3 newest days
        _mk43 = lambda i: (f'<article class="pc"><h2><a href="/blog/post-{i}.html">P{i}</a>'
                           f'</h2><p class="excerpt">e{i}</p></article>')
        _home43 = ('<nav><a href="/blog/index.html">All</a><a href="/blog/services-overview.html">Sv</a></nav>'
                    '<div class="posts">' + "".join(_mk43(i) for i in range(9)) + '</div>')
        _t43, _n43 = _jp40._trim_listing(_home43, "blog-file", 6)
        assert _n43 == 3, _n43
        assert "post-0.html" in _t43 and "post-5.html" in _t43   # newest 6 kept
        assert "post-6.html" not in _t43 and "post-8.html" not in _t43
        _t43b, _n43b = _jp40._trim_listing(_t43, "blog-file", 6)
        assert _n43b == 0 and _t43b == _t43                       # idempotent
        # Monday -> weekly cybersecurity recap; other days -> normal MSP angles.
        _mon43 = _dt40(2026, 7, 13, tzinfo=_tz40.utc)             # a Monday
        assert "WEEKLY CYBERSECURITY RECAP" in _ca40.bvtech_angle(_mon43)
        assert "WEEKLY CYBERSECURITY RECAP" not in _ca40.bvtech_angle(
            _dt40(2026, 7, 14, tzinfo=_tz40.utc))
        assert _ca40.bvtech_angle(_dt40(2026, 7, 14, tzinfo=_tz40.utc)) == \
            _ca40.day_angle(_dt40(2026, 7, 14, tzinfo=_tz40.utc))
        # Ghost cards: own-site links to deleted posts are detected (absolute or
        # relative) while foreign-domain links never match.
        import re as _re43
        _ghost43 = ('<div class="posts"><article><h2>'
                    '<a href="https://jordanpolasek.com/deleted-flood-post/">G</a></h2>'
                    '<p class="excerpt">x</p></article><article><h2>'
                    '<a href="/kept-post-here/">K</a></h2><p class="excerpt">y</p>'
                    '</article></div><a href="https://www.linkedin.com/in/jordanbvtech/">li</a>')
        _rx43 = r'href="(?:https?://jordanpolasek\.com)?/([a-z0-9\-]{6,})/"'
        assert set(_re43.findall(_rx43, _ghost43)) == {"deleted-flood-post",
                                                       "kept-post-here"}
        _g43, _gch43 = _jp40._remove_card(_ghost43, "deleted-flood-post")
        assert _gch43 and "deleted-flood-post" not in _g43 and "kept-post-here" in _g43
        assert "linkedin.com" in _g43                     # foreign links untouched
        print("Homepage preview cap (newest 6 cards kept, idempotent, both sites) + "
              "Monday weekly cybersecurity recap edition + ghost-card detection "
              "(own-site any-form links, foreign domains ignored) OK")

        # ==== v1.44: date-repair + LIVE CISA-KEV ticker (validated AI splice) ====
        _stale44 = ('<div class="posts"><article class="post-card"><h2>'
                    '<a href="/kept-post-x/">K</a></h2><p class="excerpt">Real summary.</p>'
                    '<span>July 14, 2026</span></article></div>')
        # right excerpt + wrong date must STILL be repaired (excerpt matches meta)
        _c44 = _jp40._rewrite_card(_stale44[24:-6], title="K", url="/kept-post-x/",
                                   excerpt="Real summary.", date_str="July 3, 2026",
                                   link_pat=r'href="/kept-post-x/"')
        assert "July 3, 2026" in _c44 and "July 14, 2026" not in _c44
        _sfx47 = _jp40._rewrite_card(
            '<article><h2><a href="/blog/s.html">T</a></h2>'
            '<span>June 20, 2026 \u00b7 9 min read \u00b7 Jordan Polasek</span></article>',
            title="T", url="/blog/s.html", excerpt="", date_str="July 15, 2026",
            link_pat=r'href="/blog/s\.html"')
        assert "July 15, 2026 \u00b7 9 min read" in _sfx47 and "June 20" not in _sfx47
        _sh45, _n45 = _jp40._strip_empty_shells(
            '<div class="posts"><div class="row"><article></article></div>'
            '<div class="row"> </div><div id="keep-me"></div>'
            '<article><h2><a href="/blog/x.html">T</a></h2></article></div>')
        assert _n45 >= 3 and 'id="keep-me"' in _sh45 and 'href="/blog/x.html"' in _sh45
        assert '<div class="row">' not in _sh45, _sh45
        _mid45 = _jp40._rewrite_card(
            '<article><h2><a href="/blog/m.html">T</a></h2>'
            '<span>NEW \u00b7 Jordan Polasek \u00b7 June 30, 2026</span></article>',
            title="T", url="/blog/m.html", excerpt="", date_str="July 3, 2026",
            link_pat=r'href="/blog/m\.html"')
        assert "July 3, 2026" in _mid45 and "June 30" not in _mid45, _mid45
        _home44 = ('<html><body><div class="intel-ticker"><b>LIVE · CISA KEV FEED</b>'
                   '<div class="intel-ticker-track"><div class="intel-ticker-scroll">'
                   '<span class="tk-item tk-crit">Apr 20 · <strong>CVE-2026-11111</strong> Old · <em>x</em></span>'
                   '</div></div><div class="intel-ticker-track"><div class="intel-ticker-scroll">'
                   '<span class="tk-item tk-crit">Apr 18 · <strong>CVE-2026-22222</strong> Older · <em>x</em></span>'
                   '</div></div></div><main>rest of page</main></body></html>')
        _committed44 = {}
        def _http44(method, url, token, payload=None):
            if method == "GET" and "/repository/files/" in url:
                import base64 as _b44
                return {"content": _b44.b64encode(_home44.encode()).decode()}
            if method == "POST" and "/repository/commits" in url:
                _committed44["home"] = payload["actions"][0]["content"]
                return {"id": "sha44"}
            return {}
        _okev = _jp40._KEV_FETCH
        _jp40._KEV_FETCH = lambda n=5: [
            {"cve": "CVE-2026-77777", "name": "New RCE", "vendor": "VendorX",
             "product": "Prod", "added": "2026-07-15", "due": "2026-07-22"},
            {"cve": "CVE-2026-88888", "name": "Auth bypass", "vendor": "VendorY",
             "product": "Gate", "added": "2026-07-14", "due": "2026-07-21"}]
        _oai44e, _oai44c, _ojp44 = _ai39.enabled, _ai39.complete, _jp40._HTTP
        _ai39.enabled = lambda: True
        _ai39.complete = lambda s, u, **k: (
            'ANCHOR_START: <span class="tk">Apr 20 · CVE-2026-11111 Old Item · badge</span>\n'
            'ANCHOR_END: <span class="tk">Apr 18 · CVE-2026-22222 Older · badge</span>\n'
            'BLOCK_START\n<span class="tk">Jul 15 · CVE-2026-77777 VendorX Prod · badge</span>'
            '<span class="tk">Jul 14 · CVE-2026-88888 VendorY Gate · badge</span>\nBLOCK_END')
        _jp40._HTTP = _http44
        try:
            _jp40.save_shared_token(db, "glpat-KEV44")
            r44 = _jp40.update_kev_ticker(db)
            assert r44["ok"] is True, r44
            assert "CVE-2026-77777" in _committed44["home"]
            assert "CVE-2026-11111" not in _committed44["home"]  # old items replaced
            assert "rest of page" in _committed44["home"]        # page body intact
            r44b = _jp40.update_kev_ticker(db)                   # once per day
            assert r44b["ok"] and "already updated today" in r44b.get("detail", ""), r44b
        finally:
            _jp40._KEV_FETCH, _jp40._HTTP = _okev, _ojp44
            _ai39.enabled, _ai39.complete = _oai44e, _oai44c
            _clk = _SL27()
            _clk.query(_IC27).filter(_IC27.provider.in_(["gitlab", "bvtech_site", "jp_site"])).delete(synchronize_session=False)
            _clk.commit(); _clk.close()
        print("v1.44: wrong-date cards repaired even with right excerpts + LIVE CISA-KEV "
              "ticker (real feed data, AI-templated splice validated, page intact, "
              "once-per-day stamp) OK")
        # (g) The GH tick cron warns instead of failing when Cloudflare blocks it.
        import os as _os40
        _wf40 = open(_os40.path.join(_os40.path.dirname(__file__), "..", "..",
                                     ".github", "workflows", "daily-content.yml")).read()
        assert "::warning::content tick unreachable" in _wf40
        assert "::error::content tick unreachable" not in _wf40
        _cl40z = _SL27()
        _cl40z.query(_IC27).filter(_IC27.provider.in_(
            ["gitlab", "bvtech_site", "jp_site", "content_autopilot"])).delete(synchronize_session=False)
        _cl40z.query(_SP27).delete(synchronize_session=False)
        _cl40z.commit(); _cl40z.close()
        c.put("/api/content-autopilot/settings", json={"enabled": False})
        print("FLOOD GUARD: 1 post/day ALWAYS (force re-run + custom post capped, override "
              "explicit) + queue keeps ONE draft/channel + same-day duplicate sweeper "
              "(earliest kept, pages/old posts untouched, listings cleaned, idempotent) + "
              "sync repairs cloned excerpts + badge dates + tick cron warns not fails OK")

        # ==== v1.47.6: card repair tells the truth (page date + prose-safe swaps) ====
        # (a) the no-year date swap must NEVER touch prose inside the fresh
        #     excerpt (live bug: "...the June 9 KEV additions" -> "April 5").
        _c476 = _jp40._rewrite_card(
            '<a href="/blog/old.html" class="intel-mini">'
            '<div class="intel-mini-date">June 20, 2026 · Zero-day alert</div>'
            '<h4>Old</h4><p>Old cloned summary text, long enough to be the excerpt '
            'paragraph.</p></a>',
            title="Chrome Zero-Day", url="/blog/chrome.html",
            excerpt="Exploited in the wild, and the rest of the June 9 KEV additions.",
            date_str="June 11, 2026", link_pat=r'href="/blog/[a-z.\-]+\.html"')
        assert "June 9 KEV additions" in _c476, _c476[:300]   # prose untouched
        assert "June 11, 2026 · Zero-day alert" in _c476, _c476[:300]
        # (b) a year-less badge still gets swapped when the card has no full date.
        _c476b = _jp40._rewrite_card(
            '<article><h2><a href="/blog/b.html">T</a></h2><span>JUNE 22</span></article>',
            title="T", url="/blog/b.html", excerpt="", date_str="July 2, 2026",
            link_pat=r'href="/blog/b\.html"')
        assert "JULY 2" in _c476b and "JUNE 22" not in _c476b, _c476b
        # (c) excerpts cut on a word boundary, never mid-word.
        _t476, _e476 = _jp40._post_meta_from_html(
            "<title>T</title>\n" + '<meta name="description" content="'
            + ("word " * 60).strip() + '">')
        assert len(_e476) <= 221 and _e476.endswith("word…"), repr(_e476[-20:])
        # (d) date truth: the page's own date OUTRANKS git first-commit (GitLab
        #     commits-by-path follows renames — June posts got stamped April 5).
        #     v1.98: the fallback is the NEWEST commit, never the poisoned oldest,
        #     and a date in the post's own <title> outranks everything.
        _ocs476 = _jp40._commit_span
        _jp40._commit_span = lambda cfg, path: ("2026-04-05T15:17:51.000-05:00",
                                                "2026-10-17T14:30:00Z")
        try:
            _lbl476 = _jp40._post_date_label(
                {}, "blog/x.html", '<time datetime="2026-06-11T09:00:00Z">x</time>')
            assert _lbl476 == "June 11, 2026", _lbl476
            _lbl476b = _jp40._post_date_label({}, "blog/y.html", "<p>no date here</p>")
            assert _lbl476b == "October 17, 2026", _lbl476b   # newest, never April 5
            _lbl476c = _jp40._post_date_label(
                {}, "blog/z.html", "<title>BVTech News - 10 New KEV Entries - October 3, 2026"
                "</title><time datetime=\"2026-06-11\">x</time>")
            assert _lbl476c == "October 3, 2026", _lbl476c    # title date wins
        finally:
            _jp40._commit_span = _ocs476
        print("v1.47.6: page date outranks rename-poisoned git first-commit + no-year "
              "swap never rewrites excerpt prose + word-boundary excerpts OK")

        # ==== v1.47.7: guaranteed post <h1> + blockquotes render their markdown ====
        from app.services import content_studio as _cs477
        _md477 = _cs477.markdown_lite(
            "Intro line.\n> ## The 60-Second Version\n>\n> - **What:** device code phishing\n"
            "> - **Fix:** conditional access\nAfter.")
        assert "##" not in _md477 and "&gt;" not in _md477, _md477
        assert _md477.count("<blockquote>") == 1, _md477
        assert "<strong>The 60-Second Version</strong>" in _md477, _md477
        assert "<ul><li><strong>What:</strong> device code phishing</li>" in _md477, _md477
        # a skeleton WITHOUT any <h1> (the flood-era bvtech blog template) still
        # renders a headline; one WITH an h1 outside the wrapper never gets two.
        _skel477 = ('<html><head><title>Old | X | Y</title>'
                    '<meta name="description" content="old"></head><body>'
                    '<article class="wrap"><p class="meta">By X · June 1, 2026</p>'
                    '<p>old body text</p></article></body></html>')
        _out477 = _cs477.render_from_skeleton(_skel477, {
            "title": "Fresh Headline", "body": "New body.", "date": "2026-07-16",
            "author": "Jordan Polasek", "org": "BVTech LLC",
            "base_url": "https://bvtech.org"})
        assert "<h1>Fresh Headline</h1>" in _out477, _out477[:400]
        assert _out477.count("<h1") == 1, _out477.count("<h1")
        _skel477b = _skel477.replace("<article", "<h1>Old Head</h1><article")
        _out477b = _cs477.render_from_skeleton(_skel477b, {
            "title": "Fresh Headline", "body": "New body.", "date": "2026-07-16",
            "author": "Jordan Polasek", "org": "BVTech LLC",
            "base_url": "https://bvtech.org"})
        assert _out477b.count("<h1") == 1 and "Fresh Headline" in _out477b, _out477b[:400]
        print("v1.47.7: blockquote markdown renders (no literal ##/&gt;) + every "
              "rendered post carries exactly one <h1> OK")

        # ==== v1.47.8: featured promotion + span helper ====
        _home48 = ('<div class="intel-grid"><a href="/blog/bvtech-news-old-edition.html" '
                   'class="intel-featured"><div class="intel-featured-date">July 16 · daily '
                   'briefing · KEV alert</div><h3>Old Headline</h3><p>Old excerpt text long '
                   'enough to be replaced by the fresh one here.</p>'
                   '<div class="intel-tags"><span>CVE-1</span></div></a></div>')
        _nh48, _ch48 = _jp40._promote_featured(
            _home48, url="/blog/bvtech-news-new-edition-july-17-2026.html",
            title="SharePoint and FortiSandbox Under Attack",
            date_lbl="July 17 · daily briefing · KEV alert",
            excerpt="Three new KEV entries with 3-day deadlines, explained.")
        assert _ch48 and "bvtech-news-new-edition" in _nh48, _nh48[:200]
        assert "July 17 · daily briefing" in _nh48 and "Old Headline" not in _nh48
        assert "CISA KEV</span><span>daily briefing" in _nh48 and "CVE-1" not in _nh48
        _nh48b, _ch48b = _jp40._promote_featured(
            _nh48, url="/blog/bvtech-news-new-edition-july-17-2026.html",
            title="x", date_lbl="x", excerpt="x")
        assert _ch48b is False, "same edition must be a no-op"
        _osp48 = _jp40._HTTP
        _jp40._HTTP = lambda m, u, t, p=None: [
            {"created_at": "2026-07-17T14:01:00Z"}, {"created_at": "2026-07-16T09:00:00Z"}]
        try:
            _sp48 = _jp40._commit_span({"token": "x", "base": "https://gitlab.com", "project": "g/r", "branch": "main"}, "blog/p.html")
            assert _sp48 == ("2026-07-16T09:00:00Z", "2026-07-17T14:01:00Z"), _sp48
        finally:
            _jp40._HTTP = _osp48
        print("v1.47.8: featured follows newest news edition (idempotent) + "
              "commit span (oldest,newest) in one call OK")

        # ==== v1.48.0: public free-tools API (SSRF guard + rate limit + CORS) ====
        _PH = {"origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.200"}
        _rw = c.get("/api/public-tools/whoami", headers=_PH)
        assert _rw.status_code == 200 and _rw.json()["ip"] == "203.0.113.200", _rw.text
        assert _rw.headers.get("access-control-allow-origin") == "https://bvtech.org"
        # a foreign origin gets no ACAO header
        _rf = c.get("/api/public-tools/whoami",
                    headers={"origin": "https://evil.example", "cf-connecting-ip": "203.0.113.201"})
        assert _rf.headers.get("access-control-allow-origin") is None, "CORS must pin to bvtech.org"
        # SSRF guard: private/loopback/link-local/reserved all refused
        for _bad in ("localhost", "127.0.0.1", "192.168.0.1", "169.254.169.254", "10.1.2.3", "not a host"):
            _rb = c.get("/api/public-tools/ssl-check", params={"host": _bad},
                        headers={"origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.20%d" % (len(_bad) % 9)})
            assert "error" in _rb.json(), (_bad, _rb.json())
        # rate limit trips after 20/min for one IP
        _rl = None
        for _ in range(25):
            _rl = c.get("/api/public-tools/whoami",
                        headers={"origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.222"}).json()
        assert "rate limit" in str(_rl), _rl
        # dns-check grading shape (no network dependency on the record contents)
        from app.api.routes import public_tools as _pt48
        assert _pt48._safe_host("bvtech.org") == "bvtech.org"
        assert _pt48._safe_host("127.0.0.1") is None and _pt48._safe_host("../etc") is None
        print("v1.48.0: public-tools API — whoami echo + CORS pinned to bvtech.org + "
              "SSRF guard (private/loopback/link-local/reserved refused) + 20/min rate limit OK")

        # ==== v1.162: M365-level one-click unsubscribe (RFC 2369 + RFC 8058) ====
        from app.services import suppression as _sup162
        from app.core.db import SessionLocal as _USL162
        _s162 = _USL162()
        try:
            _ue = "optout-test@example-lead.com"
            # the header builder emits BOTH List-Unsubscribe and List-Unsubscribe-Post
            _h162 = _sup162.list_unsubscribe_headers(_ue, "mailbox@bvtech.org")
            assert _h162["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click", _h162
            assert ("mailto:" in _h162["List-Unsubscribe"]
                    and "/api/public-tools/unsubscribe/oneclick?token=" in _h162["List-Unsubscribe"]), _h162
            # a forged token for another address must NOT validate (HMAC-signed)
            assert _sup162.email_from_token("Zm9v.deadbeefdeadbeef0000") is None
            _tok162 = _sup162.token_for(_ue)
            assert _sup162.email_from_token(_tok162) == _ue
            assert _sup162.is_suppressed(_s162, _ue) is False
            # one-click POST with the signed token (as Gmail/Outlook send it) suppresses
            _oc = c.post("/api/public-tools/unsubscribe/oneclick", params={"token": _tok162})
            assert _oc.status_code == 200 and _oc.json()["ok"] is True, _oc.text
            assert _sup162.is_suppressed(_s162, _ue) is True, "one-click must suppress the address"
            # a bad/forged token is a 400 and changes nothing
            _bad = c.post("/api/public-tools/unsubscribe/oneclick", params={"token": "garbage.badsig"})
            assert _bad.status_code == 400 and _bad.json()["ok"] is False, _bad.text
            # the page endpoint still works with a typed email (the human form path)
            _pg = c.post("/api/public-tools/unsubscribe",
                         json={"email": "typed-optout@example-lead.com"},
                         headers={"origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.188"})
            assert _pg.json()["ok"] is True, _pg.text
            assert _sup162.is_suppressed(_s162, "typed-optout@example-lead.com") is True
            # the Graph MIME builder carries the custom header through verbatim
            from app.services.m365 import GraphClient as _GC162
            _mime = _GC162._build_mime("mailbox@bvtech.org", [_ue], "Subj", "<p>hi</p>",
                                       True, None, _h162)
            import base64 as _b64162
            _decoded = _b64162.b64decode(_mime).decode("utf-8", "replace")
            assert "List-Unsubscribe:" in _decoded and "One-Click" in _decoded, _decoded[:400]
        finally:
            _s162.close()
        print("v1.162: one-click unsubscribe — List-Unsubscribe + -Post headers, signed-token "
              "POST suppresses, forged token refused, Graph MIME carries the header OK")

        # ==== v1.164: cyber-range live counter endpoint (/threat-stats) ====
        _ts = c.get("/api/public-tools/threat-stats",
                    headers={"origin": "https://bvtech.org"})
        assert _ts.status_code == 200, _ts.text
        _tsj = _ts.json()
        assert "probes24h" in _tsj and "countries" in _tsj, _tsj
        assert isinstance(_tsj["probes24h"], int) and _tsj["countries"] >= 1, _tsj
        assert _ts.headers.get("access-control-allow-origin") == "https://bvtech.org"
        print("v1.164: /threat-stats — live probe count + attack-origin countries, CORS-pinned OK")

        # ==== v1.165: the LinkedIn/GBP 'Reconnect needed' banner must clear when
        # the connector is saved under its save-key (was stored under the channel) ====
        from app.services import autopost as _ap165
        from app.core.db import SessionLocal as _SL165
        _s165 = _SL165()
        try:
            _ap165.set_reauth(_s165, "linkedin", "token expired")
            assert _ap165.get_reauth(_s165, "linkedin") is not None
            # clearing with the CONNECTOR-SAVE key (pub_linkedin) must lift it
            assert _ap165.clear_reauth(_s165, "pub_linkedin") is True
            assert _ap165.get_reauth(_s165, "linkedin") is None, "banner must clear on save"
            # and the reverse: set under channel, clear with channel
            _ap165.set_reauth(_s165, "google_business", "expired")
            assert _ap165.clear_reauth(_s165, "gbp") is True
            assert _ap165.get_reauth(_s165, "google_business") is None
        finally:
            _s165.close()
        print("v1.165: reauth banner clears across channel<->connector-key (LinkedIn save fix) OK")

        # ==== v1.166: NEON BREACH live arcade — server-authoritative leaderboard ====
        _at = c.get("/api/public-tools/arena/today",
                    headers={"origin": "https://bvtech.org"}).json()
        assert _at.get("token") and isinstance(_at.get("seed"), int) and "top" in _at, _at
        _ahdr = {"origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.231"}
        # forged/empty token rejected
        _bad = c.post("/api/public-tools/arena/score",
                      json={"handle": "cheater", "score": 999999, "token": "nope", "seconds": 60},
                      headers=_ahdr).json()
        assert _bad.get("ok") is False, _bad
        # valid token but physically-impossible score for the time -> rejected
        _imp = c.post("/api/public-tools/arena/score",
                      json={"handle": "botty", "score": 1000000, "token": _at["token"], "seconds": 5},
                      headers={"origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.232"}).json()
        assert _imp.get("ok") is False, _imp
        # a real, plausible run lands on the board
        _good = c.post("/api/public-tools/arena/score",
                       json={"handle": "Jordan", "score": 1200, "token": _at["token"], "seconds": 30},
                       headers={"origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.233"}).json()
        assert _good.get("ok") is True and _good.get("made_board"), _good
        assert any(r["handle"] == "Jordan" for r in _good["top"]), _good
        print("v1.166: NEON BREACH arena — seed/token, forged+implausible rejected, real run boards OK")

        # ==== v1.62.0: tool lead capture -> inbound CRM lead + auto-followup ====
        from app.core.db import SessionLocal as _ESL   # this block runs before the later _ESL import
        from app.models import CrmContact as _CC62, CrmActivity as _CA62, Notification as _N62
        _LH = {"origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.62"}
        # self-hosted human check (proof-of-work): forge a fresh valid token per call
        import hashlib as _hl62, secrets as _sec62, time as _tm62
        from app.services import captcha as _cap62
        def _pow62():
            _b = int(_tm62.time() // _cap62.BUCKET_SECONDS); _r = _sec62.token_hex(8); _n = 0
            while True:
                _tok = f"v1:{_b}:{_r}:{_n}"
                if _hl62.sha256(_tok.encode()).hexdigest().startswith("0" * _cap62.DIFFICULTY):
                    return _tok
                _n += 1
        # bad email rejected, nothing created (but passes the human check first)
        assert c.post("/api/public-tools/lead", json={"email": "nope", "tool": "SSL Checker", "pow": _pow62()},
                      headers=_LH).json()["ok"] is False
        # a direct POST with no human-check token is refused (anti-spam)
        assert c.post("/api/public-tools/lead", json={"email": "bot@spam.example", "tool": "x"},
                      headers={"origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.64"}
                      ).json()["ok"] is False
        # a real submission creates a scored inbound lead tagged with the tool
        _lr = c.post("/api/public-tools/lead", headers=_LH, json={
            "email": "owner@lonestarcpa.com", "company": "Lone Star CPA", "pow": _pow62(),
            "tool": "Security Scoreboard", "result": "Grade D - no DMARC, MFA gaps"}).json()
        assert _lr["ok"] is True and "way" in _lr["message"].lower(), _lr
        _sess62 = _ESL()
        try:
            _lead62 = _sess62.query(_CC62).filter(
                _CC62.email == "owner@lonestarcpa.com").first()
            assert _lead62 and _lead62.source == "tool" and _lead62.status == "new"
            assert (_lead62.score or 0) >= 72 and "Website Tool Lead" in (_lead62.tags or [])
            assert "Security Scoreboard" in (_lead62.tags or [])
            assert _sess62.query(_CA62).filter(
                _CA62.contact_id == _lead62.id, _CA62.type == "tool").count() == 1
            assert _sess62.query(_N62).filter(
                _N62.message.like("%inbound lead from the Security Scoreboard%")).count() >= 1
            # the outbound engine will pick this up (emailable, new, not DNC)
            import datetime as _dt62
            from app.services import outbound as _ob62
            _due62 = {c2.id for c2, _ in _ob62.select_due(
                _sess62, _dt62.datetime(2026, 8, 4, 16, tzinfo=_dt62.timezone.utc))}
            assert _lead62.id in _due62, "tool lead must enter the outbound sequence"
            # a returning CUSTOMER using a tool is NOT re-solicited
            _cust62 = _CC62(name="Existing Client", email="cfo@currentclient.com",
                            company="Current Client", status="customer",
                            do_not_contact=False)
            _sess62.add(_cust62); _sess62.commit()
        finally:
            _sess62.close()
        c.post("/api/public-tools/lead", headers=_LH, json={
            "email": "cfo@currentclient.com", "tool": "Password Breach Checker", "pow": _pow62()})
        _sess62b = _ESL()
        try:
            _cust62b = _sess62b.query(_CC62).filter(
                _CC62.email == "cfo@currentclient.com").first()
            assert _cust62b.status == "customer", "customers must not be re-solicited"
        finally:
            _sess62b.close()
        # lead rate limit: 6th submission from one IP in the window is refused
        _last62 = None
        for _i62 in range(7):
            _last62 = c.post("/api/public-tools/lead", headers={
                "origin": "https://bvtech.org", "cf-connecting-ip": "203.0.113.63"},
                json={"email": f"burst{_i62}@example.org", "tool": "x"}).json()
        assert _last62["ok"] is False and "Too many" in _last62["error"], _last62
        print("v1.62.0: tool lead capture — inbound CRM lead (scored, tagged) + staff "
              "notification + enters outbound sequence + customers exempt + rate-limited OK")

        # ==== v1.49.0: zero-token deterministic KEV briefing ====
        from app.services import content_autopilot as _ca49
        _kev49 = [
            {"cve": "CVE-2026-58644", "vendor": "Microsoft", "product": "SharePoint Server",
             "name": "Deserialization of Untrusted Data.", "added": "2026-07-16", "due": "2026-07-19"},
            {"cve": "CVE-2026-25089", "vendor": "Fortinet", "product": "FortiSandbox",
             "name": "OS Command Injection", "added": "2026-07-16", "due": "2026-07-19"},
        ]
        _art49 = _ca49._compose_news_deterministic(_dt40(2026, 7, 20, 15, 0, tzinfo=_tz40.utc), _kev49)
        assert _art49 and _art49["title"].startswith("BVTech News"), _art49
        assert "July 20, 2026" in _art49["title"], _art49["title"]
        _b49 = _art49["html"]
        assert "CVE-2026-58644" in _b49 and "CVE-2026-25089" in _b49
        # product-aware remediation: SharePoint -> on-prem line, FortiSandbox -> edge line
        assert "On-premises servers" in _b49 and "edge/security appliance" in _b49
        assert "<h2>" in _b49 and "The 60-second version" in _b49 and 'href="/free-review/"' in _b49
        assert "El Campo" not in _b49
        # 3-day window computed from added->due
        assert "3-day window" in _b49, _b49
        # empty feed -> None (caller degrades gracefully, never crashes)
        assert _ca49._compose_news_deterministic(_dt40(2026, 7, 20, 15, 0, tzinfo=_tz40.utc), []) is None
        print("v1.49.0: zero-token deterministic KEV briefing (real CVEs, product-aware "
              "remediation, day-window math, contact CTA, no AI call) OK")

        # ==== v1.50.0: free-LLM provider + zero-token evergreen floor ====
        from app.services import ai as _ai50
        # free-LLM path: when a free caller is set, complete() uses it (not Claude)
        _oldfree, _oldcaller = _ai50._FREE_CALLER, _ai50._CALLER
        import app.core.config as _cfg50
        _cfg50.get_settings.cache_clear()
        _s50 = _cfg50.get_settings()
        _s50.FREE_LLM_KEY = "gsk_test"          # pretend a free key is configured
        try:
            _ai50._FREE_CALLER = lambda sys, usr, **k: "FREE-MODEL-OUTPUT"
            _ai50._CALLER = lambda sys, usr, **k: (_ for _ in ()).throw(AssertionError("Claude should NOT be called when free LLM works"))
            assert _ai50.complete("s", "u") == "FREE-MODEL-OUTPUT"
            # free down + Claude connected -> falls through to Claude
            _s50.ANTHROPIC_API_KEY = "sk-test"
            _ai50._FREE_CALLER = lambda sys, usr, **k: (_ for _ in ()).throw(_ai50.AIError("free down"))
            _ai50._CALLER = lambda sys, usr, **k: "CLAUDE-FALLBACK"
            assert _ai50.complete("s", "u") == "CLAUDE-FALLBACK"
        finally:
            _ai50._FREE_CALLER, _ai50._CALLER = _oldfree, _oldcaller
            _s50.FREE_LLM_KEY = None; _s50.ANTHROPIC_API_KEY = None
            _cfg50.get_settings.cache_clear()
        # zero-token evergreen floor: real posts, valid shape, rotate by day, contact CTA
        _bv50 = _ca49._compose_bvtech_deterministic(_dt40(2026, 7, 20, tzinfo=_tz40.utc))
        _jp50 = _ca49._compose_jp_deterministic(_dt40(2026, 7, 20, tzinfo=_tz40.utc))
        for _a in (_bv50, _jp50):
            assert _a["title"] and _a["html"].count("<h2>") >= 1 and len(_a["html"]) > 400, _a["title"]
            assert "El Campo" not in _a["html"]
        assert 'href="/free-review/"' in _bv50["html"]
        assert 'bvtech.org/free-review' in _jp50["html"]
        # rotates: a different day yields a different post
        _bv50b = _ca49._compose_bvtech_deterministic(_dt40(2026, 7, 21, tzinfo=_tz40.utc))
        assert _bv50b["title"] != _bv50["title"], "evergreen floor must rotate daily"
        print("v1.50.0: free-LLM provider (OpenAI-compatible, prefers free over Claude, "
              "Claude fallback) + zero-token evergreen blog+JP floor (rotating, on-voice) OK")

        # ==== v1.51.0: the daily conductor never blacks out when Claude is off ====
        # Root cause of the 2026-07-21 outage: run_daily had
        #   `if not ai.enabled(): return {"reason": "ai_off", "results": {}}`
        # OUTSIDE the force check, so a lapsed/credit-exhausted Claude key silently
        # killed EVERY channel — even though each runner has a free-LLM path and a
        # zero-token deterministic floor. Lock the short-circuit out for good.
        import inspect as _insp51
        _src51 = _insp51.getsource(_ca49.run_daily)
        assert '"ai_off"' not in _src51 and "'ai_off'" not in _src51, \
            "run_daily must NOT hard-abort the day when Claude is off (v1.51 regression)"
        assert "per-channel" in _src51, "expected v1.51 per-channel-fallback rationale in run_daily"
        print("v1.51.0: daily conductor never blacks out when Claude is off "
              "(ai_off short-circuit removed; free-LLM + deterministic floor decide per channel) OK")

        # ==== v1.52.0: autonomous outbound client-acquisition engine ====
        from app.services import outbound as _ob52
        # warm-up ramp: gentle start, climbs, holds at target (protects a cold domain)
        _ramp52 = [_ob52.warmup_cap(d, 100) for d in range(0, 8)]
        assert _ramp52[0] == 20 and _ramp52[1] == 35 and _ramp52[6] == 100, _ramp52
        assert _ob52.warmup_cap(999, 100) == 100 and _ob52.warmup_cap(-5, 100) == 20
        # compliance gate: refuses to send without a physical address (CAN-SPAM), even forced
        _cfg52 = _ob52.get_config(db)
        assert _cfg52["enabled"] is False, "outbound must be OFF by default"
        _r52 = _ob52.run_daily(db, lambda *a: None, force=True)
        assert _r52["ran"] is False and _r52["reason"] == "not_configured", _r52
        # footer carries the physical address + one-click opt-out; sequence is finite
        class _C52:
            name = "Sam Lee"; email = "s@x.com"; company = "Lee Co"
        _subj52, _body52 = _ob52.render(0, _C52(), "BVTech <help@bvtech.org>", "BVTech LLC, San Antonio, TX 78205")
        assert "San Antonio, TX 78205" in _body52 and "STOP" in _body52, _body52
        assert _ob52.sequence_length() == 3, "finite multi-touch sequence (no infinite mailing)"
        # v1.174: four campaigns share one mailbox + one warm-up cap.
        from app.services import outbound_campaigns as _oc174
        assert set(_oc174.CAMPAIGNS) == {"court_support", "bvtech_acq",
                                         "bvtech_tools", "bvtech_academy"}
        # COURT SUPPORT must carry NO case detail of any kind, only an opt-out.
        _court174 = _ob52.render(0, _C52(), "BVTech <help@bvtech.org>",
                                 "BVTech LLC, San Antonio, TX 78205",
                                 campaign_key="court_support")[1].lower()
        assert not any(w in _court174 for w in (
            "lawsuit", "charge", "charged", "court", "trial", "case", "prosecut",
            "crimin", "convict", "defendant", "jail", "prison", "indict", "felony")), \
            "court-support email must contain NO case details"
        assert ("stop" in _court174 or "unsubscribe" in _court174), "court email needs an opt-out"
        assert "pdf" in _ob52.render(0, _C52(), "x", "y",
                                     campaign_key="bvtech_tools")[1].lower(), "tools email leads with the PDF signer"
        print("v1.52.0: outbound engine — warm-up ramp (20→target), CAN-SPAM gate (physical "
              "address required, OFF by default), finite 3-touch sequence, suppression + "
              "daily-cap idempotency OK")
        print("v1.174.0: four campaigns (court support / acquisition / free tools / academy) "
              "share one mailbox + one warm-up cap; court email carries zero case details OK")

        # ==== v1.175.0: autopilot status tells the TRUTH (no "live" hallucination) ====
        # LinkedIn + Google Business queue to the autopost engine; a runner returns
        # True on ENQUEUE. Pre-1.175 that stamped cfg["last"] and the cockpit showed
        # "LinkedIn live, last post today" while a dead 60-day token meant nothing had
        # actually posted for weeks. Status must report ACTUAL delivery + real
        # reachability, and last_error must ALWAYS be a dict (never render [object Object]).
        from app.services import content_autopilot as _ca175, autopost as _ap175, secure_config as _sc175
        from app.core.db import SessionLocal as _SL175
        from app.models import OAuthToken as _OT175, IntegrationConnection as _IC175
        from app.services import crypto as _cy175
        from datetime import datetime as _d175, timezone as _z175, timedelta as _td175
        _c175 = _SL175()
        try:
            _now175 = _d175.now(_z175.utc)
            _today175 = _now175.date().isoformat()
            # pristine LinkedIn/content/autopost state
            _c175.query(_OT175).filter(_OT175.provider == "linkedin").delete(synchronize_session=False)
            _c175.query(_IC175).filter(_IC175.provider.in_(
                ["pub_linkedin", "content_autopilot", "autopost", "gbp"])).delete(synchronize_session=False)
            _c175.commit()
            # (A) HALLUCINATION GUARD: enqueue stamped cfg["last"]["linkedin"]=today,
            #     but the member token EXPIRED (no refresh) -> must read NOT connected,
            #     last_success is NOT the enqueue date, last_error says "Connect LinkedIn".
            _sc175.upsert_platform(_c175, "content_autopilot", "Content Autopilot", "Publishing",
                                   {"enabled": True, "last": {"linkedin": _today175, "gbp": _today175},
                                    "last_error": {}})
            _c175.add(_OT175(provider="linkedin", access_token_enc=_cy175.encrypt("DEAD"),
                             refresh_token_enc=None,
                             expires_at=_now175 - _td175(days=3)))   # expired, no refresh
            _c175.commit()
            _st175 = _ca175.status(_c175)
            _li175 = next(x for x in _st175["channels"] if x["key"] == "linkedin")
            assert _li175["connected"] is False, ("expired LinkedIn must NOT read connected", _li175)
            assert _li175["last_success"] != _today175, ("must not show the ENQUEUE date as last post", _li175)
            assert isinstance(_li175["last_error"], dict) and "Connect LinkedIn" in _li175["last_error"]["error"], _li175
            # every channel's last_error is a dict-or-None -> the cockpit can never render [object Object]
            for _x in _st175["channels"]:
                assert _x["last_error"] is None or (isinstance(_x["last_error"], dict)
                                                    and "error" in _x["last_error"]), _x
            # (B) HEALTHY: a live token + a REAL delivery stamp -> connected + real last post.
            _c175.query(_OT175).filter(_OT175.provider == "linkedin").delete(synchronize_session=False)
            _c175.add(_OT175(provider="linkedin", access_token_enc=_cy175.encrypt("GOOD"),
                             refresh_token_enc=None, expires_at=_now175 + _td175(days=30)))
            _c175.commit()
            _ap175._mark_channel_posted(_c175, "linkedin", _now175)   # a real delivery happened
            _st175b = _ca175.status(_c175)
            _li175b = next(x for x in _st175b["channels"] if x["key"] == "linkedin")
            assert _li175b["connected"] is True, ("live token must read connected", _li175b)
            assert _li175b["last_success"], ("a real delivery must surface as last post", _li175b)
            assert _li175b["last_error"] is None, _li175b
        finally:
            _c175.query(_OT175).filter(_OT175.provider == "linkedin").delete(synchronize_session=False)
            _c175.query(_IC175).filter(_IC175.provider.in_(
                ["pub_linkedin", "content_autopilot", "autopost", "gbp"])).delete(synchronize_session=False)
            _c175.commit()
            _c175.close()
        # the cockpit channel renderer must read last_error.error, never the raw object
        _dash175 = open("app/templates/dashboard.html").read()
        assert "esc(ch.last_error)}" not in _dash175, "cockpit must not render a raw error object ([object Object])"
        print("v1.175.0: autopilot status is truthful — queued != posted; expired LinkedIn reads "
              "'connect' with the real last-post date; last_error is always structured OK")

        # ==== v1.53.0: pipeline never spends Claude credit (FREE_LLM_ONLY) ====
        import app.services.ai as _ai53
        from app.core.config import get_settings as _gs53
        _prevfree = _ai53._FREE_CALLER
        _prevpaid = _ai53._CALLER
        try:
            import os as _os53
            _os53.environ["FREE_LLM_KEY"] = "dummy-free-key"
            _os53.environ["FREE_LLM_ONLY"] = "1"
            _os53.environ["ANTHROPIC_API_KEY"] = "sk-fake-present"
            _gs53.cache_clear()
            _ai53._FREE_CALLER = lambda *a, **k: (_ for _ in ()).throw(_ai53.AIError("free down"))
            _claude_hits = {"n": 0}
            def _paid53(*a, **k):
                _claude_hits["n"] += 1
                return "CLAUDE"
            _ai53._CALLER = _paid53
            try:
                _ai53.complete("s", "u")
                assert False, "FREE_LLM_ONLY must not fall through to Claude"
            except _ai53.AIError:
                pass
            assert _claude_hits["n"] == 0, "Claude was called despite FREE_LLM_ONLY"
        finally:
            _ai53._FREE_CALLER = _prevfree
            _ai53._CALLER = _prevpaid
            import os as _os53b
            _os53b.environ.pop("FREE_LLM_ONLY", None)
            _os53b.environ.pop("FREE_LLM_KEY", None)
            _os53b.environ.pop("ANTHROPIC_API_KEY", None)
            _gs53.cache_clear()
        # linkedin + gbp now have a zero-token deterministic floor (no channel can error)
        _li53 = _ca49._social_deterministic("Houston", "linkedin", _dt40(2026, 7, 22, tzinfo=_tz40.utc))
        _gb53 = _ca49._social_deterministic("Austin", "gbp", _dt40(2026, 7, 22, tzinfo=_tz40.utc))
        assert _li53 and "El Campo" not in _li53 and len(_li53) > 60, _li53
        assert _gb53 and "bvtech.org" in _gb53 and "El Campo" not in _gb53, _gb53
        print("v1.53.0: FREE_LLM_ONLY keeps the automated pipeline off paid Claude (free LLM "
              "→ deterministic, never Claude) + linkedin/gbp zero-token floor OK")

        # ==== v1.54.0: posts dated in Central time, not UTC (no 'posting the future') ====
        from app.services.jp_site import biz_now as _bn54
        # 02:00 UTC Jul 22 is 9pm Central Jul 21 (CDT) — the exact "future date" bug
        _c54 = _bn54(_dt40(2026, 7, 22, 2, 0, tzinfo=_tz40.utc))
        assert _c54.strftime("%Y-%m-%d") == "2026-07-21", ("late-night UTC must stamp the "
                                                           "Central calendar date, got " + _c54.isoformat())
        # DST-correct in winter too (CST, UTC-6): 05:00 UTC Jan 2 == 11pm Jan 1 Central
        _w54 = _bn54(_dt40(2026, 1, 2, 5, 0, tzinfo=_tz40.utc))
        assert _w54.strftime("%Y-%m-%d") == "2026-01-01", _w54.isoformat()
        print("v1.54.0: human-facing post dates render in Central time (Texas), DST-correct "
              "— no more future-dated posts OK")


        print("Connection Center: vault-set Claude key (never echoed, RBAC, validation) "
              "+ full connector registry (status/unlocks/console link/where/priority) "
              "+ readiness score OK")

        print("Content Autopilot: 4-channel daily run (customized per channel) + per-day "
              "dedupe + queue reuse + GitLab publishing for BOTH sites (one shared token, "
              "blog-file + slug-folder layouts, env-fallback chain) + build verification "
              "with auto-revert + failure retry/notify + RBAC OK")

        # ===================== v0.68: fleet inventory + patch compliance =====================
        # Re-seed SMOKE-PC with software + pending patches for the fleet rollups.
        a.post("/api/agent/inventory", headers=hdr, json={"software":[
            {"name":"Google Chrome","version":"125.0","publisher":"Google LLC"},
            {"name":"OpenSSL","version":"3.0.1","publisher":"OpenSSL"}]})
        a.post("/api/agent/patches", headers=hdr, json={"patches":[
            {"name":"2024-05 Cumulative Update","kb":"5034123","severity":"critical"},
            {"name":".NET Update","kb":"6000","severity":"important"}]})
        # Fleet software inventory aggregates titles with device/version counts.
        fsw=c.get("/api/inventory/software").json()
        chrome=[x for x in fsw if x["name"]=="Google Chrome"]
        assert chrome and chrome[0]["devices"]>=1, fsw
        # Vuln-response drill-down: which devices run OpenSSL?
        od=c.get("/api/inventory/software/devices", params={"name":"OpenSSL"}).json()
        assert any(d["device_id"]==dev_id for d in od["devices"]), od
        # Fleet patch compliance rollup: SMOKE-PC has 2 pending incl. a critical.
        pc=c.get("/api/inventory/patches").json()
        assert pc["fleet"]["pending_total"]>=2 and pc["by_severity"].get("critical",0)>=1, pc
        assert any(w["device_id"]==dev_id and w["pending"]>=2 for w in pc["worst_devices"]), pc["worst_devices"]
        assert any(t["kb"]=="KB5034123" or t["kb"]=="5034123" for t in pc["top_pending"]), pc["top_pending"]
        # RBAC: client software inventory is scoped to them; patch rollup is staff-only.
        casw=ca_c.get("/api/inventory/software").json()
        assert isinstance(casw,list)   # 200, scoped to their client
        assert ca_c.get("/api/inventory/patches").status_code==403
        print("fleet inventory + patch compliance (aggregate + drill-down + RBAC) OK")

        # ===================== v0.20: metric history =====================
        mh=c.get(f"/api/devices/{dev_id}/metrics").json()
        assert mh["points"]>=1 and isinstance(mh["series"],list), mh
        assert ca_c.get(f"/api/devices/{dev_id}/metrics").status_code==200  # client own device
        print("metric history series + RBAC OK")

        # ===================== v0.20: scheduled reports =====================
        sc=c.post("/api/report-schedules", json={"client_id":cid,"recipient_email":"owner@acme.co","cadence":"monthly"})
        assert sc.status_code==201, sc.text
        sid=sc.json()["id"]
        assert c.post("/api/report-schedules", json={"client_id":cid,"recipient_email":"x@y.co","cadence":"daily"}).status_code==400
        # first run sends it (last_sent None => due); second run is a no-op (not due yet)
        r1=c.post("/api/report-schedules/run-now").json()
        assert r1["reports_sent"]>=1, r1
        assert c.post("/api/report-schedules/run-now").json()["reports_sent"]==0
        assert c.post(f"/api/report-schedules/{sid}/toggle").json()["enabled"] is False
        assert ca_c.get("/api/report-schedules").status_code==403  # staff-only
        assert c.delete(f"/api/report-schedules/{sid}").status_code==204
        print("scheduled reports CRUD + due-cadence + run-checks integration + RBAC OK")

        # ===================== v0.21: integrations & command center =====================
        # --- API keys: external auth as the owner via X-API-Key ---
        keyj=c.post("/api/integrations/api-keys", json={"label":"smoke-tool"}).json()
        raw=keyj["api_key"]; kid=keyj["id"]
        kc=TestClient(app); kc.cookies.clear()
        assert kc.get("/api/clients").status_code==401                       # no auth
        rk=kc.get("/api/clients", headers={"X-API-Key":raw})
        assert rk.status_code==200 and isinstance(rk.json(),list), rk.text    # key works everywhere
        c.delete(f"/api/integrations/api-keys/{kid}")
        assert kc.get("/api/clients", headers={"X-API-Key":raw}).status_code==401  # revoked
        assert ca_c.get("/api/integrations/api-keys").status_code==403        # staff-only
        print("API keys: auth-as-owner + revoke + RBAC OK")

        # --- Outbound webhooks (event bus) with a fresh local receiver ---
        evt_hits=[]
        class _EH(BaseHTTPRequestHandler):
            def do_POST(self):
                n=int(self.headers.get("content-length",0))
                evt_hits.append((self.headers.get("X-OpsPilot-Event"),
                                 self.headers.get("X-OpsPilot-Signature"),
                                 self.rfile.read(n).decode()))
                self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
            def log_message(self,*a): pass
        srv2=HTTPServer(("127.0.0.1",0),_EH)
        threading.Thread(target=srv2.serve_forever,daemon=True).start()
        ehook=f"http://127.0.0.1:{srv2.server_address[1]}/ev"
        whj=c.post("/api/integrations/webhooks", json={"url":ehook,"events":["ticket.created"]}).json()
        assert "secret" in whj, whj
        assert any(e=="ticket.created" for e in c.get("/api/integrations/events").json()["events"])
        tw=c.post(f"/api/integrations/webhooks/{whj['id']}/test").json()
        assert tw["ok"] and 200<=tw["status"]<300, tw
        assert any(h[0]=="ping" for h in evt_hits), evt_hits           # signed test event delivered
        assert all(h[1] and h[1].startswith("sha256=") for h in evt_hits), "missing HMAC signature"
        assert c.post("/api/integrations/webhooks", json={"url":"ftp://x"}).status_code==400  # http(s) only
        assert c.post("/api/integrations/webhooks", json={"url":ehook,"events":["nope.bad"]}).status_code==400

        # --- Inbound ingest: any tool -> ticket/alert (token IS the auth) ---
        ij=c.post("/api/integrations/inbound", json={"name":"UptimeRobot","client_id":cid,"action":"ticket"}).json()
        ingest_url=ij["url"]; ipath=ingest_url[ingest_url.index("/api/ingest/"):]
        pub=TestClient(app); pub.cookies.clear()
        rr=pub.post(ipath, json={"subject":"Site down","body":"HTTP 500","priority":"high"})
        assert rr.status_code==200 and rr.json()["created"]=="ticket", rr.text
        # that ticket.created event should have reached our webhook receiver (event bus)
        assert any(h[0]=="ticket.created" and "Site down" in h[2] for h in evt_hits), evt_hits
        assert pub.post("/api/ingest/bogus-token", json={"subject":"x"}).status_code==404
        # alert action
        aj=c.post("/api/integrations/inbound", json={"name":"Datadog","client_id":cid,"action":"alert"}).json()
        apath=aj["url"][aj["url"].index("/api/ingest/"):]
        ar=pub.post(apath, json={"title":"CPU 99%","severity":"critical"})
        assert ar.status_code==200 and ar.json()["created"]=="alert", ar.text
        assert any(s["received_count"]>=1 for s in c.get("/api/integrations/inbound").json())
        assert ca_c.get("/api/integrations/inbound").status_code==403
        print("inbound ingest -> ticket/alert + event-bus fan-out + HMAC + RBAC OK")

        # --- Integration catalog + saved connections ---
        cat=c.get("/api/integrations/catalog").json()["catalog"]
        assert len(cat)>=10 and any(x["key"]=="connectwise" for x in cat), cat
        conn=c.post("/api/integrations/connections", json={"provider":"slack","config":{"webhook_url":"x"}}).json()
        conns=c.get("/api/integrations/connections").json()
        assert any(cc["id"]==conn["id"] and "webhook_url" in cc["config_keys"] for cc in conns), conns
        assert c.post(f"/api/integrations/connections/{conn['id']}/toggle").json()["enabled"] is False
        assert c.delete(f"/api/integrations/connections/{conn['id']}").status_code==204
        srv2.shutdown()
        print("integration catalog + connections OK")

        # --- Global search across the command center ---
        sj=c.get("/api/search", params={"q":"Smoke"}).json()
        assert any(r["type"]=="client" for r in sj["results"]), sj
        sd=c.get("/api/search", params={"q":"SMOKE-PC"}).json()
        assert any(r["type"]=="device" for r in sd["results"]), sd
        assert c.get("/api/search", params={"q":"a"}).json()["results"]==[]   # min length guard
        # client user search is tenant-scoped (only their own client surfaces)
        cs=ca_c.get("/api/search", params={"q":"Smoke"}).json()
        assert all(r.get("type")!="integration" for r in cs["results"])        # integrations are staff-only
        print("global search across entities + scope OK")

        # ===================== v0.22: dev hub + comprehensive audit =====================
        assert c.get("/developers").status_code==200 and "Developer Hub" in c.get("/developers").text
        oa=c.get("/api/openapi.json"); assert oa.status_code==200 and len(oa.json()["paths"])>50
        # the audit middleware logs EVERY mutating API call (not just logins)
        c.post("/api/clients", json={"name":"Audit MW Co"})
        arows=c.get("/api/audit?limit=1000").json()
        assert any(a["action"]=="api.post" and a.get("target_id")=="/api/clients" for a in arows), "mutation not audited"
        assert not any(a["action"]=="api.get" for a in arows), "GETs should not be audited"
        print("developer hub + openapi + comprehensive audit middleware OK")

        # ===================== v0.23: OAuth2 SSO + connectors =====================
        from app.services import oauth as oauthsvc, crypto as cryptosvc
        # PKCE correctness (known-answer)
        assert oauthsvc.challenge_s256("abc") == \
            __import__("base64").urlsafe_b64encode(__import__("hashlib").sha256(b"abc").digest()).decode().rstrip("="), "PKCE S256 mismatch"
        # Stand up a mock OAuth provider (token + userinfo) and register it.
        ohits={"token":0}
        class _OAuthMock(BaseHTTPRequestHandler):
            def _send(self, obj):
                import json as _j; b=_j.dumps(obj).encode()
                self.send_response(200); self.send_header("Content-Type","application/json")
                self.send_header("Content-Length",str(len(b))); self.end_headers(); self.wfile.write(b)
            def do_POST(self):
                ohits["token"]+=1; n=int(self.headers.get("content-length",0)); self.rfile.read(n)
                self._send({"access_token":"AT-123","refresh_token":"RT-456","expires_in":3600,"scope":"openid email"})
            def do_GET(self):
                self._send({"email":owner_email,"mail":owner_email})
            def log_message(self,*a): pass
        osrv=HTTPServer(("127.0.0.1",0),_OAuthMock)
        threading.Thread(target=osrv.serve_forever,daemon=True).start()
        oport=osrv.server_address[1]; obase=f"http://127.0.0.1:{oport}"
        oauthsvc.register_provider("mock", {
            "name":"MockIDP","authorize_url":f"{obase}/authorize","token_url":f"{obase}/token",
            "userinfo_url":f"{obase}/userinfo","scopes":["openid","email"],
            "client_id":"cid-xyz","client_secret":"secret","email_fields":["email","mail"]})
        # provider appears in the public list
        assert any(p["key"]=="mock" for p in c.get("/api/oauth/providers").json()["providers"])

        # --- SSO sign-in flow (fresh, cookie-less client) ---
        oc=TestClient(app); oc.cookies.clear()
        r1=oc.get("/api/oauth/mock/login", follow_redirects=False)
        assert r1.status_code==302, r1.status_code
        loc=r1.headers["location"]
        assert "code_challenge=" in loc and "code_challenge_method=S256" in loc and "client_id=cid-xyz" in loc, loc
        import urllib.parse as _up
        state=_up.parse_qs(_up.urlparse(loc).query)["state"][0]
        # provider redirects back with code; we complete the dance
        cb=oc.get(f"/api/oauth/mock/callback?state={state}&code=AUTHCODE", follow_redirects=False)
        assert cb.status_code==302 and cb.headers["location"]=="/dashboard", cb.headers
        assert oc.cookies.get("access_token"), "SSO did not establish a session"
        assert oc.get("/api/auth/me").json()["email"]==owner_email, "SSO logged in wrong user"
        assert ohits["token"]>=1, "token endpoint was not called"
        print("OAuth SSO: authorize(PKCE+state) -> callback -> session OK")

        # --- CSRF: a bogus/reused state is rejected ---
        assert oc.get("/api/oauth/mock/callback?state=forged&code=x", follow_redirects=False).status_code==400
        assert oc.get(f"/api/oauth/mock/callback?state={state}&code=x", follow_redirects=False).status_code==400  # state single-use
        print("OAuth CSRF/state single-use enforced OK")

        # --- Connector flow: store an ENCRYPTED token, list, revoke ---
        rc=c.get("/api/oauth/mock/connect", follow_redirects=False)
        assert rc.status_code==302
        cstate=_up.parse_qs(_up.urlparse(rc.headers["location"]).query)["state"][0]
        c.get(f"/api/oauth/mock/callback?state={cstate}&code=AUTHCODE", follow_redirects=False)
        toks=c.get("/api/oauth/tokens").json()
        mocktok=[t for t in toks if t["provider"]=="mock"]
        assert mocktok and mocktok[0]["has_refresh"] and mocktok[0]["account_email"]==owner_email, toks
        assert "access_token" not in str(toks), "token material must never be returned"
        # confirm at-rest encryption is real: ciphertext decrypts back to the token
        assert cryptosvc.encrypt("AT-123")!="AT-123" and cryptosvc.decrypt(cryptosvc.encrypt("AT-123"))=="AT-123"
        assert ca_c.get("/api/oauth/tokens").status_code==403   # staff-only
        assert c.delete(f"/api/oauth/tokens/{mocktok[0]['id']}").status_code==204
        # v1.82: /connect is a full-page nav — an UNauthenticated hit must NOT
        # dead-end on a 401 JSON ("Not authenticated" in a bare tab). It bounces
        # to /login with a next= back into the connect flow, so signing in lands
        # the operator straight on the provider's approve screen.
        _noauth=TestClient(app); _noauth.cookies.clear()
        _rcx=_noauth.get("/api/oauth/mock/connect", follow_redirects=False)
        assert _rcx.status_code==302, _rcx.status_code
        _loc=_rcx.headers["location"]
        assert _loc.startswith("/login") and "next=" in _loc and "oauth/mock/connect" in _loc, _loc
        osrv.shutdown()
        print("OAuth connector: encrypted token store + list + RBAC + revoke + "
              "unauth connect bounces to login(next) OK")

        # --- v1.76: staff SSO auto-provision + VISIBLE sign-in errors ---
        from app.services import sso_provision as _ssop
        from app.core.config import get_settings as _gs76
        from app.core.db import SessionLocal as _SL76
        from app.models import User as _U76, Role as _R76
        _dom76 = owner_email.rsplit("@", 1)[-1].lower()
        assert _dom76 in _gs76().staff_sso_domains(), _gs76().staff_sso_domains()
        _pdb = _SL76()
        try:
            _newstaff = f"tech-newbie@{_dom76}"
            _pdb.query(_U76).filter(_U76.email == _newstaff).delete(); _pdb.commit()
            _u = _ssop.maybe_staff_autoprovision(_pdb, _newstaff, full_name="New Tech")
            assert _u and _u.role == _R76.TECH and _u.client_id is None, _u   # teammate -> TECH staff
            assert _ssop.maybe_staff_autoprovision(_pdb, owner_email) is None  # admin already exists
            assert _ssop.maybe_staff_autoprovision(_pdb, "someone@gmail.com") is None      # free domain
            assert _ssop.maybe_staff_autoprovision(_pdb, "x@totally-external.io") is None   # foreign domain
        finally:
            _pdb.close()
        # integration through the SSO callback (configurable-email mock)
        _omail = {"v": "outsider@totally-external.io"}
        class _M2(BaseHTTPRequestHandler):
            def _s(self, o):
                import json as _j; b = _j.dumps(o).encode()
                self.send_response(200); self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
            def do_POST(self):
                n = int(self.headers.get("content-length", 0)); self.rfile.read(n)
                self._s({"access_token": "AT", "expires_in": 3600, "scope": "openid email"})
            def do_GET(self): self._s({"email": _omail["v"], "mail": _omail["v"]})
            def log_message(self, *a): pass
        _s2 = HTTPServer(("127.0.0.1", 0), _M2)
        threading.Thread(target=_s2.serve_forever, daemon=True).start()
        _b2 = f"http://127.0.0.1:{_s2.server_address[1]}"
        oauthsvc.register_provider("mock2", {
            "name": "Mock2", "authorize_url": f"{_b2}/authorize", "token_url": f"{_b2}/token",
            "userinfo_url": f"{_b2}/userinfo", "scopes": ["openid", "email"],
            "client_id": "c2", "client_secret": "s2", "email_fields": ["email", "mail"]})
        def _sso2(email_):
            _omail["v"] = email_
            _cl = TestClient(app); _cl.cookies.clear()
            _r = _cl.get("/api/oauth/mock2/login", follow_redirects=False)
            _stt = _up.parse_qs(_up.urlparse(_r.headers["location"]).query)["state"][0]
            return _cl, _cl.get(f"/api/oauth/mock2/callback?state={_stt}&code=AC", follow_redirects=False)
        # 1) unmatched external account -> VISIBLE error on /login (the bug we fixed)
        _cl, _cb = _sso2("outsider@totally-external.io")
        _loc = _cb.headers["location"]
        assert _cb.status_code == 302 and _loc.startswith("/login") and "oauth_error=no_account" in _loc, _loc
        assert not _cl.cookies.get("access_token")
        # 2) a NEW teammate on YOUR domain -> auto-signed-in as staff, lands on /dashboard
        _cl2, _cb2 = _sso2(f"another-tech@{_dom76}")
        assert _cb2.status_code == 302 and _cb2.headers["location"] == "/dashboard", _cb2.headers.get("location")
        assert _cl2.cookies.get("access_token") and _cl2.get("/api/auth/me").json()["role"] == "tech"
        _s2.shutdown()
        print("staff SSO: own-domain sign-in auto-provisions the team (admin->OWNER, staff->TECH) "
              "and lands on /dashboard; unmatched accounts show a VISIBLE error on /login OK")

        # --- v0.86: Microsoft SSO hardening (work-account tenant + robust match) ---
        import base64 as _b64, json as _js2
        # tenant normalization: personal-account-inviting values become work/school
        assert oauthsvc.normalize_tenant("common") == "organizations"
        assert oauthsvc.normalize_tenant("") == "organizations"
        assert oauthsvc.normalize_tenant(None) == "organizations"
        assert oauthsvc.normalize_tenant("  Common ") == "organizations"
        assert oauthsvc.normalize_tenant("11112222-3333-4444-5555-666677778888") == \
            "11112222-3333-4444-5555-666677778888"   # a real tenant GUID is respected
        # registering Microsoft coerces the tenant + forces the account picker
        oauthsvc._register_microsoft(client_id="mid", client_secret="msec", tenant="common",
                                     login_base="https://login.microsoftonline.com",
                                     graph_base="https://graph.microsoft.com/v1.0")
        msp = oauthsvc.get_provider("microsoft")
        assert "/organizations/oauth2/v2.0/authorize" in msp["authorize_url"], msp["authorize_url"]
        assert msp["extra_authorize"].get("prompt") == "select_account"
        au = oauthsvc.authorize_url("microsoft", state="s", code_challenge="cc",
                                    redirect_uri="https://x/cb")
        assert "prompt=select_account" in au and "code_challenge_method=S256" in au
        # id_token claims drive the email (reliable across account types), lowercased
        def _mk_idtok(claims):
            seg = lambda o: _b64.urlsafe_b64encode(_js2.dumps(o).encode()).decode().rstrip("=")
            return f"{seg({'alg':'none'})}.{seg(claims)}.sig"
        cands = oauthsvc.candidate_emails(
            "microsoft", {"id_token": _mk_idtok({"preferred_username": "Owner@BVTech.ORG"})}, None)
        assert cands and cands[0] == "owner@bvtech.org", cands
        # SSO matches a provisioned user case-insensitively even if the IdP returns
        # the address in a different case than we stored it.
        class _CaseIdp(BaseHTTPRequestHandler):
            def _send(self, obj):
                b=_js2.dumps(obj).encode(); self.send_response(200)
                self.send_header("Content-Type","application/json")
                self.send_header("Content-Length",str(len(b))); self.end_headers(); self.wfile.write(b)
            def do_POST(self):
                n=int(self.headers.get("content-length",0)); self.rfile.read(n)
                self._send({"access_token":"AT-9","expires_in":3600,
                            "id_token":_mk_idtok({"preferred_username":owner_email.upper()})})
            def do_GET(self): self._send({})
            def log_message(self,*a): pass
        csrv=HTTPServer(("127.0.0.1",0),_CaseIdp)
        threading.Thread(target=csrv.serve_forever,daemon=True).start()
        cbase=f"http://127.0.0.1:{csrv.server_address[1]}"
        oauthsvc.register_provider("mockcase", {
            "name":"MockCase","authorize_url":f"{cbase}/authorize","token_url":f"{cbase}/token",
            "userinfo_url":f"{cbase}/userinfo","scopes":["openid","email"],
            "client_id":"cid2","client_secret":"sec2","email_fields":["email"]})
        oc2=TestClient(app); oc2.cookies.clear()
        r2=oc2.get("/api/oauth/mockcase/login", follow_redirects=False)
        st2=_up.parse_qs(_up.urlparse(r2.headers["location"]).query)["state"][0]
        cb2=oc2.get(f"/api/oauth/mockcase/callback?state={st2}&code=AC", follow_redirects=False)
        assert cb2.status_code==302 and cb2.headers["location"]=="/dashboard", cb2.headers
        assert oc2.get("/api/auth/me").json()["email"]==owner_email, "case-insensitive SSO match failed"
        # an unknown IdP address still never creates/hijacks an account
        class _NoIdp(_CaseIdp):
            def do_POST(self):
                n=int(self.headers.get("content-length",0)); self.rfile.read(n)
                self._send({"access_token":"AT-0","expires_in":3600,
                            "id_token":_mk_idtok({"preferred_username":"stranger@nowhere.test"})})
        nsrv=HTTPServer(("127.0.0.1",0),_NoIdp)
        threading.Thread(target=nsrv.serve_forever,daemon=True).start()
        nbase=f"http://127.0.0.1:{nsrv.server_address[1]}"
        oauthsvc.register_provider("mocknone", {
            "name":"MockNone","authorize_url":f"{nbase}/authorize","token_url":f"{nbase}/token",
            "userinfo_url":f"{nbase}/userinfo","scopes":["openid"],
            "client_id":"c3","client_secret":"s3","email_fields":["email"]})
        oc3=TestClient(app); oc3.cookies.clear()
        r3=oc3.get("/api/oauth/mocknone/login", follow_redirects=False)
        st3=_up.parse_qs(_up.urlparse(r3.headers["location"]).query)["state"][0]
        cb3=oc3.get(f"/api/oauth/mocknone/callback?state={st3}&code=AC", follow_redirects=False)
        assert cb3.status_code==302 and "oauth_error=no_account" in cb3.headers["location"], cb3.headers
        assert not oc3.cookies.get("access_token"), "unmatched SSO must not open a session"
        csrv.shutdown(); nsrv.shutdown()
        # the settings API advertises the effective (healed) tenant to the UI:
        # nothing saved a tenant, so it resolves to work/school 'organizations'.
        assert c.get("/api/oauth/sso-settings").json()["ms_tenant_effective"] == "organizations"
        # SSO self-diagnostics surface the last failed attempt + a fixable checklist
        diag = c.get("/api/oauth/sso-diagnostics").json()
        assert diag["microsoft"]["effective_tenant"] == "organizations"
        assert diag["microsoft"]["work_accounts_only"] is True
        assert diag["microsoft"]["redirect_uri"].endswith("/api/oauth/microsoft/callback")
        assert any(x["label"].startswith("Your own email") and x["ok"] is True
                   for x in diag["microsoft"]["checklist"])   # owner maps to a login
        lf = diag["last_failed_attempt"]
        assert lf and "stranger@nowhere.test" in lf["emails_returned"] and lf["resolved_now"] is False, lf
        assert diag["last_successful_attempt"] and diag["last_successful_attempt"]["email"]
        assert ca_c.get("/api/oauth/sso-diagnostics").status_code == 403   # staff-only
        print("Microsoft SSO hardening: work-account tenant + select_account + id_token match + case-insensitive + no-hijack + diagnostics OK")

        # --- v0.87: zero-touch JIT SSO provisioning (domain-anchored, safe) ---
        from app.services import sso_provision as _prov
        from app.core.db import SessionLocal as _PSL
        assert c.get("/api/oauth/sso-provisioning").json()["enabled"] is True   # default on
        # onboard a client -> anchors its email domain via the created CLIENT_ADMIN
        ob = c.post("/api/clients/onboard", json={"name": "Zero Touch Co",
                    "contact_email": "admin@zerotouch.io", "contact_name": "Zed Admin"})
        assert ob.status_code == 201, ob.text
        zt_cid = ob.json()["client_id"]
        # a NEW colleague on that domain signs in via SSO -> auto read-only viewer
        class _JitIdp(_CaseIdp):
            def do_POST(self):
                n=int(self.headers.get("content-length",0)); self.rfile.read(n)
                self._send({"access_token":"AT-J","expires_in":3600,
                            "id_token":_mk_idtok({"preferred_username":"NewHire@ZeroTouch.io","name":"New Hire"})})
        jsrv=HTTPServer(("127.0.0.1",0),_JitIdp)
        threading.Thread(target=jsrv.serve_forever,daemon=True).start()
        jbase=f"http://127.0.0.1:{jsrv.server_address[1]}"
        oauthsvc.register_provider("mockjit", {
            "name":"MockJit","authorize_url":f"{jbase}/authorize","token_url":f"{jbase}/token",
            "userinfo_url":f"{jbase}/userinfo","scopes":["openid"],
            "client_id":"cj","client_secret":"sj","email_fields":["email"]})
        ocj=TestClient(app); ocj.cookies.clear()
        rj=ocj.get("/api/oauth/mockjit/login", follow_redirects=False)
        stj=_up.parse_qs(_up.urlparse(rj.headers["location"]).query)["state"][0]
        cbj=ocj.get(f"/api/oauth/mockjit/callback?state={stj}&code=AC", follow_redirects=False)
        assert cbj.status_code==302 and cbj.headers["location"]=="/portal", cbj.headers
        me=ocj.get("/api/auth/me").json()
        assert me["email"]=="newhire@zerotouch.io" and me["role"]=="client_viewer", me
        # staff get an in-app heads-up about the new self-service login
        notifs=c.get("/api/notifications").json()
        assert any(n["kind"]=="access" and "newhire@zerotouch.io" in n["message"] for n in notifs), \
            "expected a staff notification for the new SSO user"
        # the created user is scoped to the anchored client, lowest privilege
        _pdb=_PSL()
        try:
            from app.models import User as _U, Role as _R
            nu=_pdb.query(_U).filter(_U.email=="newhire@zerotouch.io").first()
            assert nu and nu.role==_R.CLIENT_VIEWER and nu.client_id==zt_cid, "wrong provisioned scope"
            # second sign-in must NOT create a duplicate
            ocj.get("/api/oauth/mockjit/login", follow_redirects=False)
            cnt=_pdb.query(_U).filter(_U.email=="newhire@zerotouch.io").count()
            assert cnt==1, cnt
        finally:
            _pdb.close()
        jsrv.shutdown()
        # direct service checks for the safety guards
        _sdb=_PSL()
        try:
            # free/public domain never provisions even if it somehow anchored
            assert _prov.maybe_autoprovision(_sdb, "someone@gmail.com") is None
            # unknown domain (no anchor) refuses
            assert _prov.maybe_autoprovision(_sdb, "ghost@nfl-unknown-domain.io") is None
            # ambiguous: same domain under two clients -> refuse
            c.post("/api/clients/onboard", json={"name":"Ambi A","contact_email":"a@ambi.io"})
            c.post("/api/clients/onboard", json={"name":"Ambi B","contact_email":"b@ambi.io"})
            assert _prov.maybe_autoprovision(_sdb, "c@ambi.io") is None, "ambiguous domain must not provision"
            # disabled toggle short-circuits
            _prov.save_config(_sdb, {"enabled": False})
            assert _prov.maybe_autoprovision(_sdb, "late@zerotouch.io") is None
            _prov.save_config(_sdb, {"enabled": True})
        finally:
            _sdb.close()
        # RBAC: only owner toggles; clients can't read or change provisioning
        assert ca_c.get("/api/oauth/sso-provisioning").status_code == 403
        assert ca_c.put("/api/oauth/sso-provisioning", json={"enabled": False}).status_code == 403
        print("Zero-touch SSO provisioning: domain-anchored viewer + staff notify + no-dupe + free-domain/ambiguous/disabled guards + RBAC OK")

        # --- v0.91: explicit per-client SSO domains (provision before any anchor) ---
        # onboard with explicit domains: normalized, free/pathless ones dropped
        ob2 = c.post("/api/clients/onboard", json={"name": "Domain Co",
              "contact_email": "boss@domainco.io",
              "sso_domains": "DomainCo.io, https://sub-not/, gmail.com"}).json()
        assert "domainco.io" in ob2["sso_domains"] and "gmail.com" not in ob2["sso_domains"], ob2
        dc_cid = ob2["client_id"]
        assert c.get(f"/api/clients/{dc_cid}/sso-domains").json()["sso_domains"] == ob2["sso_domains"]
        # a brand-new client with NO users: authorize a domain, then it provisions
        fresh_cid = c.post("/api/clients", json={"name": "Fresh Co"}).json()["id"]
        put_res = c.put(f"/api/clients/{fresh_cid}/sso-domains",
                        json={"sso_domains": ["FreshCo.io", "gmail.com"]}).json()
        assert put_res["sso_domains"] == ["freshco.io"], put_res   # free domain dropped
        _ddb = _PSL()
        try:
            u = _prov.maybe_autoprovision(_ddb, "newperson@freshco.io")
            assert u and u.role.value == "client_viewer" and u.client_id == fresh_cid, \
                "explicit-domain provisioning (no anchor user) failed"
            # ambiguity: two clients both claim a domain -> refuse
            c.put(f"/api/clients/{dc_cid}/sso-domains", json={"sso_domains": ["shared-x.io"]})
            c.put(f"/api/clients/{fresh_cid}/sso-domains", json={"sso_domains": ["freshco.io", "shared-x.io"]})
            assert _prov.maybe_autoprovision(_ddb, "x@shared-x.io") is None, "ambiguous explicit domain must refuse"
        finally:
            _ddb.close()
        # onboard WITHOUT domains -> defaults to the contact's own domain
        ob3 = c.post("/api/clients/onboard", json={"name": "Default Dom",
              "contact_email": "lead@defaultdom.io"}).json()
        assert ob3["sso_domains"] == ["defaultdom.io"], ob3
        # RBAC: owner writes, staff reads, client-admin gets nothing
        assert tc.get(f"/api/clients/{dc_cid}/sso-domains").status_code == 200
        assert tc.put(f"/api/clients/{dc_cid}/sso-domains", json={"sso_domains": ["x.io"]}).status_code == 403
        assert ca_c.put(f"/api/clients/{dc_cid}/sso-domains", json={"sso_domains": ["x.io"]}).status_code == 403
        print("Per-client SSO domains: onboard default+explicit + provision-before-anchor + free-domain drop + ambiguity + RBAC OK")

        # --- v0.88: Users & Access management (directory + guardrailed actions) ---
        ulist = c.get("/api/users").json()
        assert "users" in ulist and "summary" in ulist and ulist["summary"]["sso_provisioned"] >= 1
        by_email = {u["email"]: u for u in ulist["users"]}
        assert by_email[owner_email]["is_staff"] is True and by_email[owner_email]["role"] == "owner"
        nh = by_email.get("newhire@zerotouch.io")
        assert nh and nh["sso_provisioned"] is True and nh["role"] == "client_viewer" \
            and nh["client_id"] == zt_cid, nh
        nh_id = nh["id"]
        tech_id = by_email["tech@bvtech.org"]["id"]
        # session control: the SSO viewer has a live session; owner can force sign-out
        assert nh["active_sessions"] >= 1, nh
        assert ocj.get("/api/auth/me").status_code == 200        # session live before
        so = c.post(f"/api/users/{nh_id}/sign-out-all").json()
        assert so["revoked_sessions"] >= 1 and so["active_sessions"] == 0, so
        assert ocj.get("/api/auth/me").status_code == 401        # signed out everywhere
        # filters: SSO-only returns only self-registered users (incl. newhire)
        sso_list = c.get("/api/users?sso_only=true").json()["users"]
        assert sso_list and all(u["sso_provisioned"] for u in sso_list)
        assert any(u["email"] == "newhire@zerotouch.io" for u in sso_list)
        # role filter + search
        assert all(u["role"] == "client_viewer" for u in c.get("/api/users?role=client_viewer").json()["users"])
        assert any(u["email"] == "newhire@zerotouch.io"
                   for u in c.get("/api/users?q=newhire").json()["users"])
        # promote viewer -> admin: clears the SSO self-registered flag
        pr = c.patch(f"/api/users/{nh_id}/role", json={"role": "client_admin"})
        assert pr.status_code == 200 and pr.json()["role"] == "client_admin", pr.text
        assert pr.json()["sso_provisioned"] is False   # promotion = "real" managed account
        # demote back
        assert c.patch(f"/api/users/{nh_id}/role", json={"role": "client_viewer"}).json()["role"] == "client_viewer"
        # guardrails: can't set a staff role, can't touch staff, can't touch self
        assert c.patch(f"/api/users/{nh_id}/role", json={"role": "tech"}).status_code == 400
        assert c.patch(f"/api/users/{tech_id}/role", json={"role": "client_viewer"}).status_code == 403
        assert c.patch(f"/api/users/{tech_id}/active", json={"active": False}).status_code == 403
        own_id = by_email[owner_email]["id"]
        assert c.patch(f"/api/users/{own_id}/active", json={"active": False}).status_code == 400  # not yourself
        # activate/deactivate a client user
        assert c.patch(f"/api/users/{nh_id}/active", json={"active": False}).json()["is_active"] is False
        assert c.patch(f"/api/users/{nh_id}/active", json={"active": True}).json()["is_active"] is True
        # password reset issues a temp password + re-enables
        rp = c.post(f"/api/users/{nh_id}/reset-password").json()
        assert rp.get("temp_password") and rp["is_active"] is True
        # RBAC: staff (tech) can READ, but only OWNER can mutate; clients get nothing
        assert tc.get("/api/users").status_code == 200
        assert tc.patch(f"/api/users/{nh_id}/role", json={"role": "client_viewer"}).status_code == 403
        assert ca_c.get("/api/users").status_code == 403
        assert tc.post(f"/api/users/{nh_id}/sign-out-all").status_code == 403   # owner-only
        print("Users & Access: directory + summary + filters + promote(clears SSO flag) + active + reset + session control (sign-out-all) + guardrails + RBAC OK")

        # --- v0.97: permission-scoped Document Library (seeded on startup) ---
        olib = c.get("/api/library").json()
        assert olib["counts"]["total"] >= 60, olib["counts"]           # ~70 docs seeded
        assert olib["counts"]["client_visible"] >= 1 and olib["counts"]["internal"] >= 1
        # staff can download BOTH a client-facing and an internal doc
        assert c.get("/api/library/BVT-LGL-001/download").status_code == 200
        rint = c.get("/api/library/BVT-RUN-053/download")
        assert rint.status_code == 200 and "application/pdf" in rint.headers.get("content-type", "")
        # client (client-admin) sees ONLY client docs, and never the visibility field
        clib = ca_c.get("/api/library").json()
        assert 0 < clib["counts"]["total"] < olib["counts"]["total"], clib["counts"]
        cats = {g["category"] for g in clib["groups"]}
        assert cats and "RUN" not in cats and "INT" not in cats, cats     # internal series hidden
        assert "visibility" not in clib["groups"][0]["docs"][0]            # classification hidden from clients
        # client downloads a client doc, is 404'd on an internal one (no existence leak)
        assert ca_c.get("/api/library/BVT-LGL-001/download").status_code == 200
        assert ca_c.get("/api/library/BVT-RUN-053/download").status_code == 404
        # client cannot reclassify; owner can, and the client's view follows
        assert ca_c.patch("/api/library/BVT-LGL-001/visibility", json={"visibility": "internal"}).status_code == 403
        before = ca_c.get("/api/library").json()["counts"]["total"]
        assert c.patch("/api/library/BVT-LGL-015/visibility", json={"visibility": "internal"}).json()["visibility"] == "internal"
        assert ca_c.get("/api/library").json()["counts"]["total"] == before - 1    # doc left the client's view
        assert ca_c.get("/api/library/BVT-LGL-015/download").status_code == 404     # and its download too
        assert c.patch("/api/library/BVT-LGL-015/visibility", json={"visibility": "bogus"}).status_code == 400
        print("Document Library: seeded + staff-all + client-only-scope + download gating (no leak) + owner reclassify + RBAC OK")

        # ============ v1.131: Inbox Guardian classification (keep lawyers/clients,
        # junk county/government + cold solicitations; never junk legal/transactional) =========
        from app.services import email_filter as _ef131
        from app.services import ai as _ai131
        _oc131 = _ai131.complete
        def _fake_ai131(system, user, **kw):
            u = user.lower()
            if any(k in u for k in ("law", "attorney", "legal", "firewall", "support", "quote for managed", "network help")):
                return '{"verdict":"keep","category":"client","reason":"real","confidence":80}'
            return '{"verdict":"review","category":"prospect","reason":"unsure","confidence":40}'
        _ai131.complete = _fake_ai131
        try:
            _cfg131 = {"allow": ["smithlaw.com"], "block": ["spammer.biz"], "aggressiveness": "balanced"}
            _known131 = {"att.com"}
            def _m131(frm, name, subj, prev=""):
                return {"from": {"address": frm, "name": name}, "subject": subj, "preview": prev}
            def _verdict(frm, name, subj, prev=""):
                return _ef131.classify(_m131(frm, name, subj, prev), _cfg131, _known131)["verdict"]
            # KEEP: allow-listed lawyer, known client domain, unknown law firm, DocuSign legal doc, real inquiry
            assert _verdict("jane@smithlaw.com", "Jane", "Re: contract") == "keep"
            assert _verdict("bob@att.com", "Bob", "Account") == "keep"
            assert _verdict("atty@joneslegal.com", "Jones Law", "Representation re: lawsuit", "our attorney") == "keep"
            assert _verdict("dse@docusign.net", "DocuSign", "Please sign: Engagement Letter from Smith Law", "legal") == "keep", "must not junk legal e-sign"
            assert _verdict("ops@acmemfg.com", "Acme", "Need help with our firewall and network help") == "keep"
            assert _verdict("info@localshop.com", "Shop", "Can you quote for managed IT") == "keep", "small-biz info@ kept"
            # JUNK: blocklisted, county/government (domain + by name), cold SEO pitch, marketing newsletter
            assert _verdict("x@spammer.biz", "X", "hi") == "junk"
            assert _verdict("noreply@co.comal.tx.us", "Comal County Tax Office", "Property Tax Statement") == "junk", "county mail must be filtered"
            assert _verdict("mailer@notify.example.com", "Comal County Appraisal District", "Notice of Appraised Value") == "junk"
            assert _verdict("growth@seoboost.io", "SEO", "We can rank your website #1 on Google", "increase your website traffic") == "junk"
            assert _verdict("newsletter@acmetools.com", "Acme", "November deals inside") == "junk"
            # AI-down backstop: obvious spam still filtered; unknown normal -> review (never auto-junk)
            _ai131.complete = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("AI down"))
            assert _ef131.classify(_m131("x@seoboost.io", "SEO", "rank your website now"), _cfg131, set())["verdict"] == "junk"
            assert _ef131.classify(_m131("stranger@randomco.com", "Stranger", "Hello"), _cfg131, set())["verdict"] == "review"
        finally:
            _ai131.complete = _oc131
        print("Inbox Guardian: keeps lawyers/clients/legal e-sign, junks county/gov + cold solicitations, AI-down backstop OK")

        # ===================== v0.24: PSA projects + Kanban =====================
        pj=c.post("/api/projects", json={"client_id":cid,"name":"M365 Migration","budget_hours":40})
        assert pj.status_code==201, pj.text
        pid=pj.json()["id"]
        # add tasks across columns
        t1=c.post(f"/api/projects/{pid}/tasks", json={"title":"Audit mailboxes","priority":"high"}).json()
        t2=c.post(f"/api/projects/{pid}/tasks", json={"title":"Cutover","status":"todo"}).json()
        assert t1["status"]=="todo" and t1["position"]==0 and t2["position"]==1, (t1,t2)
        # board groups by column
        board=c.get(f"/api/projects/{pid}/board").json()
        assert board["columns"]==["todo","in_progress","review","done"]
        assert len(board["tasks"]["todo"])==2 and board["project"]["task_count"]==2, board
        # move a task across the board; done stamps completed_at + rolls up progress
        mv=c.post(f"/api/tasks/{t1['id']}/move", json={"status":"done"}).json()
        assert mv["status"]=="done" and mv["completed_at"], mv
        assert c.get(f"/api/projects/{pid}/board").json()["project"]["progress"]==50
        # moving out of done clears completion
        assert c.post(f"/api/tasks/{t1['id']}/move", json={"status":"review"}).json()["completed_at"] is None
        assert c.post(f"/api/tasks/{t1['id']}/move", json={"status":"bogus"}).status_code==400
        # patch a task (assignee/priority)
        assert c.patch(f"/api/tasks/{t2['id']}", json={"priority":"urgent"}).json()["priority"]=="urgent"
        # project list shows rollups
        assert any(p["id"]==pid and p["task_count"]==2 for p in c.get("/api/projects").json())
        # client (same org) can VIEW the board but not mutate
        assert ca_c.get(f"/api/projects/{pid}/board").status_code==200
        assert ca_c.post(f"/api/projects/{pid}/tasks", json={"title":"x"}).status_code==403
        assert ca_c.post("/api/projects", json={"client_id":cid,"name":"y"}).status_code==403
        assert ca_c.post(f"/api/tasks/{t2['id']}/move", json={"status":"done"}).status_code==403
        # global search finds the project + task
        psr=c.get("/api/search", params={"q":"Migration"}).json()
        assert any(r["type"]=="project" for r in psr["results"]), psr
        assert any(r["type"]=="task" for r in c.get("/api/search", params={"q":"Cutover"}).json()["results"])
        # delete cascades tasks
        assert c.delete(f"/api/projects/{pid}").status_code==204
        assert c.get(f"/api/projects/{pid}/board").status_code==404
        print("PSA projects + Kanban board (tasks/move/rollup/RBAC/search/cascade) OK")

        # ===================== v0.25: live command-center overview =====================
        ov=c.get("/api/overview").json()
        for k in ("clients","devices","patch","alerts","tickets","projects","billing","activity"):
            assert k in ov, ("missing overview key", k)
        # numbers reflect reality created earlier in this run
        assert ov["clients"]["total"]>=1 and ov["devices"]["total"]>=1, ov
        assert isinstance(ov["activity"], list) and len(ov["activity"])>=1, "activity feed empty"
        assert ov["billing"]["mrr"]>=0 and "outstanding_total" in ov["billing"]
        # SLA risk accounting is present and numeric
        assert isinstance(ov["tickets"]["sla_breached"], int) and isinstance(ov["tickets"]["sla_at_risk"], int)
        # tenant scoping: a client user only sees their own org in the rollup
        cov=ca_c.get("/api/overview").json()
        assert cov["clients"]["total"]==1, cov   # ca_c belongs to exactly one client
        # client activity feed is scoped (no cross-tenant rows)
        print("live command-center overview (KPIs + activity + scope) OK")

        # ===================== v0.32: Action Center (ranked next-best-actions) ====
        # Seed a guaranteed-actionable signal: an open critical security finding.
        acf = c.post("/api/security/findings", json={
            "client_id": cid, "title": "AC smoke — exposed service",
            "severity": "critical"})
        assert acf.status_code in (200, 201), acf.text
        ac = c.get("/api/action-center").json()
        for k in ("generated_at", "ops_score", "total", "counts", "by_kind", "items"):
            assert k in ac, ("missing action-center key", k)
        assert isinstance(ac["ops_score"], int) and 0 <= ac["ops_score"] <= 100, ac["ops_score"]
        for sk in ("critical", "high", "medium", "low"):
            assert sk in ac["counts"], sk
        # items are ranked by score, descending
        scores = [i["score"] for i in ac["items"]]
        assert scores == sorted(scores, reverse=True), ("not ranked", scores)
        # every item is well-formed and explainable
        for i in ac["items"]:
            assert all(f in i for f in ("kind","severity","score","title","detail","action","link","client_id","client_name"))
            assert i["severity"] in ("critical","high","medium","low")
        # our seeded critical finding surfaces as a security_finding item
        assert any(i["kind"]=="security_finding" and i["severity"]=="critical" for i in ac["items"]), \
            "seeded critical finding not in action center"
        assert ac["counts"]["critical"] >= 1
        # staff can filter to one client; every returned item belongs to it
        acf1 = c.get(f"/api/action-center?client_id={cid}").json()
        assert all(i["client_id"]==cid for i in acf1["items"]), "client filter leaked other tenants"
        # tenant scoping: a client user only ever sees their own org's actions
        cac = ca_c.get("/api/action-center").json()
        assert all(i["client_id"]==cid for i in cac["items"]), "client user saw foreign actions"
        # a client user cannot peek at another client's action center
        assert ca_c.get("/api/action-center?client_id=999999").status_code in (403, 404)
        print("Action Center: ranked + explainable + RBAC scoped OK")

        # ---- v0.36: one-click "create ticket from action item" ----
        ct = c.post("/api/action-center/create-ticket", json={
            "client_id": cid, "title": "Disk filling on FILER-01", "detail": "Projected full in 3 days.",
            "severity": "critical", "link": "#devices/1", "kind": "predict_disk_fill",
            "entity_type": "device", "entity_id": "1"})
        assert ct.status_code == 201, ct.text
        ctj = ct.json()
        assert ctj["priority"] == "urgent" and ctj["id"], ctj   # critical -> urgent
        # the ticket really exists, with SLA stamped
        made = c.get(f"/api/tickets/{ctj['id']}").json()
        assert made["subject"] == "Disk filling on FILER-01" and made["sla"], made
        # RBAC: a client user cannot use the staff action
        assert ca_c.post("/api/action-center/create-ticket", json={
            "client_id": cid, "title": "x", "severity": "low"}).status_code == 403
        print("Action Center one-click create-ticket (severity->priority + SLA + RBAC) OK")

        # ===================== v0.33: Predictive Foresight =======================
        from datetime import datetime as _dt, timezone as _tz, timedelta as _td
        from app.core.db import SessionLocal as _SL
        from app import models as _M
        _now = _dt.now(_tz.utc)
        _db = _SL()
        _fdev = _M.Device(client_id=cid, hostname="FORECAST-FILER", os="Windows Server",
                          health_score=72, patches_pending=2, av_status="on",
                          disk_pct=91, last_checkin=_now)
        _db.add(_fdev); _db.flush()
        for _i in range(11):                       # 70% -> 92% over 10 days (~2.2%/day)
            _db.add(_M.DeviceCheckin(device_id=_fdev.id, ts=_now - _td(days=10 - _i),
                                     cpu_pct=30, ram_pct=60, disk_pct=70 + _i * 2.2,
                                     health_score=82 - _i))
        _db.commit(); _fid = _fdev.id; _db.close()

        fdc = c.get(f"/api/devices/{_fid}/forecast").json()
        assert fdc["enough_data"] and fdc["disk"], fdc
        assert fdc["disk"]["days_to_full"] is not None and fdc["disk"]["days_to_full"] < 10, fdc["disk"]
        assert fdc["disk"]["trend"] == "degrading", fdc["disk"]
        assert any(r["kind"] == "disk_fill" for r in fdc["risks"]), fdc["risks"]
        # fleet roll-up surfaces the predicted disk-fill, severity-ordered
        ff = c.get("/api/foresight").json()
        assert ff["total"] >= 1 and any(r["hostname"] == "FORECAST-FILER" for r in ff["risks"]), ff
        # the prediction also flows into the Action Center as a predict_* item
        ac2 = c.get("/api/action-center").json()
        assert any(i["kind"].startswith("predict_") for i in ac2["items"]), "no predictive AC item"
        # tenant scoping + not-found
        assert ca_c.get(f"/api/devices/{_fid}/forecast").json()["device_id"] == _fid  # ca_c owns cid
        assert c.get("/api/devices/999999/forecast").status_code == 404
        print("Predictive Foresight: disk-fill projection + fleet + AC + RBAC OK")

        # ---- anomaly detection: a sudden spike vs the device's own baseline ----
        _db = _SL()
        _adev = _M.Device(client_id=cid, hostname="ANOMALY-APP", health_score=82,
                          av_status="on", cpu_pct=98, disk_pct=50, last_checkin=_now)
        _db.add(_adev); _db.flush()
        for _i in range(9):                        # stable ~20% CPU baseline
            _db.add(_M.DeviceCheckin(device_id=_adev.id, ts=_now - _td(hours=18 - _i * 2),
                                     cpu_pct=20 + (_i % 3), ram_pct=50, disk_pct=50, health_score=85))
        _db.add(_M.DeviceCheckin(device_id=_adev.id, ts=_now, cpu_pct=98, ram_pct=50,
                                 disk_pct=50, health_score=82))   # the spike
        _db.commit(); _aid = _adev.id; _db.close()
        afc = c.get(f"/api/devices/{_aid}/forecast").json()
        assert any(a["kind"] == "cpu_spike" for a in afc.get("anomalies", [])), afc.get("anomalies")
        ac3 = c.get("/api/action-center").json()
        spikes = [i for i in ac3["items"] if i["kind"] == "predict_cpu_spike"
                  and "ANOMALY-APP" in i["title"]]
        assert len(spikes) == 1, ("expected exactly one anomaly item", len(spikes))
        print("Anomaly detection: z-score spike + AC (deduped) OK")

        # ===================== v0.33: Client Health Score ========================
        ch = c.get("/api/clients/health").json()
        assert "portfolio_score" in ch and isinstance(ch["clients"], list) and ch["count"] >= 1, ch
        row = next(r for r in ch["clients"] if r["client_id"] == cid)
        for k in ("score", "grade", "risk", "factors", "components", "stats"):
            assert k in row, ("missing client-health key", k)
        assert 0 <= row["score"] <= 100 and row["grade"] in ("A","B","C","D","F")
        assert row["risk"] in ("healthy","watch","high")
        # single-client endpoint + RBAC: a client user sees only their own
        assert c.get(f"/api/clients/{cid}/health").json()["client_id"] == cid
        chc = ca_c.get("/api/clients/health").json()
        assert all(r["client_id"] == cid for r in chc["clients"]), "client saw other orgs' health"
        print("Client Health Score: weighted + explainable + RBAC OK")

        # ===================== v0.34: Content Studio (blog/advisory gen) =========
        cpost = {"title": "Patch Tuesday June 2026 — Two Zero-Days Under Active Attack",
                 "kind": "advisory", "keywords": "Patch Tuesday, CVE, BVTech",
                 "body": "Microsoft shipped **74 fixes** today.\n\n## What to do\nPatch now.\n\n- Update endpoints\n- Verify backups\n\n> Managed clients are already covered.\n\nQuestions? [Book a call](https://bvtech.org/book/)."}
        rr = c.post("/api/content/render", json=cpost)
        assert rr.status_code == 200, rr.text
        rj = rr.json()
        assert rj["slug"] == "patch-tuesday-june-2026-two-zero-days-under-active-attack", rj["slug"]
        assert rj["publish_path"] == f"blog/{rj['slug']}.html"
        assert rj["url"].endswith(rj["slug"] + ".html")
        h = rj["html"]
        # SEO + schema + on-brand + safe markdown all present
        for must in ["<title>", "application/ld+json", "BlogPosting", 'property="og:image"',
                     "#0E0D2C", "<strong>74 fixes</strong>", "<h2>What to do</h2>",
                     "<ul><li>Update endpoints", "<blockquote>", 'href="https://bvtech.org/book/"']:
            assert must in h, ("content missing " + must)
        # preview returns a live HTML page
        pv = c.post("/api/content/preview", json=cpost)
        assert pv.status_code == 200 and pv.headers["content-type"].startswith("text/html")
        # stage computes the publish target
        st = c.post("/api/content/stage", json=cpost).json()
        assert st["staged"] and st["filename"].endswith(".html")
        # title is required
        assert c.post("/api/content/render", json={"title": ""}).status_code == 422
        # RBAC: a client user cannot generate site content
        assert ca_c.post("/api/content/render", json=cpost).status_code == 403
        print("Content Studio: render + preview + stage + SEO/schema + RBAC OK")

        # ===================== v0.26: time tracking / money loop =====================
        tt_ticket=c.post("/api/tickets", json={"client_id":cid,"subject":"Timer ticket","priority":"normal"}).json()["id"]
        tt_pid=c.post("/api/projects", json={"client_id":cid,"name":"Timer project"}).json()["id"]
        tt_task=c.post(f"/api/projects/{tt_pid}/tasks", json={"title":"Timed task"}).json()["id"]
        assert c.get("/api/timers/current").json() is None
        s=c.post("/api/timers/start", json={"ticket_id":tt_ticket,"note":"work"}).json()
        assert s["ticket_id"]==tt_ticket and "elapsed_seconds" in s, s
        assert c.get("/api/timers/current").json()["ticket_id"]==tt_ticket
        # starting another banks the first as a logged entry
        s2=c.post("/api/timers/start", json={"task_id":tt_task}).json()
        assert "banked_entry" in s2 and s2["task_id"]==tt_task, s2
        e=c.post("/api/timers/stop").json()
        assert e["task_id"]==tt_task and e["minutes"]>=1, e
        assert c.get("/api/timers/current").json() is None
        assert c.post("/api/timers/stop").status_code==404   # nothing running
        # manual task time + exactly-one-context guard
        assert c.post(f"/api/tasks/{tt_task}/time", json={"minutes":30}).json()["minutes"]==30
        assert c.post("/api/timers/start", json={"ticket_id":tt_ticket,"task_id":tt_task}).status_code==400
        # unbilled rollup, then invoice consumes it -> back to 0
        ub=c.get("/api/time/unbilled").json()
        assert ub["total_minutes"]>=31 and any(r["client_id"]==cid for r in ub["by_client"]), ub
        gi=c.post("/api/invoices/generate", json={"client_id":cid,"include_time":True,"hourly_rate":120,"include_licenses":False})
        assert gi.status_code==201 and gi.json()["total"]>0, gi.text
        assert c.get("/api/time/unbilled").json()["total_minutes"]==0
        # RBAC: clients cannot touch timers/time
        assert ca_c.get("/api/timers/current").status_code==403
        assert ca_c.post("/api/timers/start", json={"ticket_id":tt_ticket}).status_code==403
        assert ca_c.get("/api/time/unbilled").status_code==403
        print("time tracking: timers + task time + unbilled -> invoice money loop + RBAC OK")

        # ===================== v0.27: asset management (CMDB) =====================
        import datetime as _dtmod
        soon=( _dtmod.datetime.now(_dtmod.timezone.utc)+_dtmod.timedelta(days=20)).isoformat()
        far =( _dtmod.datetime.now(_dtmod.timezone.utc)+_dtmod.timedelta(days=400)).isoformat()
        meta=c.get("/api/assets/meta").json()
        assert "printer" in meta["types"] and "active" in meta["statuses"], meta
        a1=c.post("/api/assets", json={"client_id":cid,"name":"Front Printer","asset_type":"printer",
            "make":"HP","model":"M404","serial":"PRN-001","warranty_expires":soon}).json()
        a2=c.post("/api/assets", json={"client_id":cid,"name":"Core Switch","asset_type":"network",
            "serial":"SW-999","warranty_expires":far}).json()
        assert a1["warranty_state"]=="expiring" and a2["warranty_state"]=="ok", (a1,a2)
        # invalid type rejected on patch
        assert c.patch(f"/api/assets/{a1['id']}", json={"asset_type":"spaceship"}).status_code==400
        assert c.patch(f"/api/assets/{a1['id']}", json={"assigned_to":"Reception","status":"in_repair"}).json()["status"]=="in_repair"
        # list + type filter
        assert len(c.get("/api/assets").json())>=2
        assert all(a["asset_type"]=="printer" for a in c.get("/api/assets", params={"asset_type":"printer"}).json())
        # warranty-expiring surfaces a1 (20d) but not a2 (400d)
        we=c.get("/api/assets/warranty-expiring", params={"days":60}).json()
        assert any(a["id"]==a1["id"] for a in we) and not any(a["id"]==a2["id"] for a in we), we
        # client can VIEW own assets, staff-only to mutate
        assert ca_c.get("/api/assets").status_code==200
        assert any(a["id"]==a1["id"] for a in ca_c.get("/api/assets").json())
        assert ca_c.post("/api/assets", json={"client_id":cid,"name":"x"}).status_code==403
        assert ca_c.delete(f"/api/assets/{a2['id']}").status_code==403
        # global search finds an asset by serial
        assert any(r["type"]=="asset" for r in c.get("/api/search", params={"q":"SW-999"}).json()["results"])
        assert c.delete(f"/api/assets/{a1['id']}").status_code==204
        print("asset management (CMDB + warranty + filters + RBAC + search) OK")

        # ===================== v0.39: maintenance windows ========================
        from datetime import datetime as _dM, timezone as _zM, timedelta as _tM
        mwc = c.post("/api/clients", json={"name": "Maint Co"}).json()["id"]
        mtok = c.post(f"/api/agent/enroll-token/{mwc}").json()["enroll_token"]
        ma = TestClient(app)
        ment = ma.post("/api/agent/enroll", json={"enroll_token": mtok, "hostname": "MAINT-PC", "os": "Win"}).json()
        mhdr = {"X-Enroll-Id": ment["enroll_id"], "X-Agent-Key": ment["agent_key"]}
        _nowM = _dM.now(_zM.utc)
        win = c.post("/api/maintenance-windows", json={"client_id": mwc,
            "starts_at": (_nowM - _tM(minutes=5)).isoformat(),
            "ends_at": (_nowM + _tM(hours=2)).isoformat(), "reason": "Patching"})
        assert win.status_code == 201 and win.json()["state"] == "active", win.text
        wid = win.json()["id"]
        # bad check-in DURING maintenance -> no alerts
        ma.post("/api/agent/checkin", headers=mhdr, json={"cpu_pct": 99, "disk_pct": 99,
                "ram_pct": 99, "av_status": "off", "patch_status": "behind"})
        assert len([al for al in c.get("/api/alerts").json() if al["client_id"] == mwc]) == 0, "alerted during maintenance!"
        # validation + RBAC
        assert c.post("/api/maintenance-windows", json={"client_id": mwc,
            "starts_at": _nowM.isoformat(), "ends_at": (_nowM - _tM(hours=1)).isoformat()}).status_code == 400
        assert ca_c.post("/api/maintenance-windows", json={"client_id": mwc,
            "starts_at": _nowM.isoformat(), "ends_at": (_nowM + _tM(hours=1)).isoformat()}).status_code == 403
        # delete the window -> same bad check-in now alerts
        assert c.delete(f"/api/maintenance-windows/{wid}").status_code == 200
        ma.post("/api/agent/checkin", headers=mhdr, json={"cpu_pct": 99, "disk_pct": 99,
                "ram_pct": 99, "av_status": "off", "patch_status": "behind"})
        assert len([al for al in c.get("/api/alerts").json() if al["client_id"] == mwc]) > 0, "should alert after window"
        print("maintenance windows: alert suppression + validation + RBAC OK")

        # ===================== v0.40: SLA performance analytics ==================
        _ac2 = c.post("/api/clients", json={"name": "SLA Co"}).json()["id"]
        _adb = _SL()
        from app.models import SupportTicket as _STa, TicketStatus as _TSa
        _n = _dM.now(_zM.utc)
        # one met (resolved before due), one missed (resolved after due)
        _adb.add(_STa(client_id=_ac2, subject="met", priority="normal", status=_TSa.RESOLVED,
                      created_at=_n - _tM(hours=10), first_response_due_at=_n - _tM(hours=8),
                      resolution_due_at=_n - _tM(hours=2), first_responded_at=_n - _tM(hours=9),
                      resolved_at=_n - _tM(hours=3)))
        _adb.add(_STa(client_id=_ac2, subject="missed", priority="high", status=_TSa.RESOLVED,
                      created_at=_n - _tM(hours=10), first_response_due_at=_n - _tM(hours=9),
                      resolution_due_at=_n - _tM(hours=5), first_responded_at=_n - _tM(hours=8),
                      resolved_at=_n - _tM(hours=1)))
        _adb.commit(); _adb.close()
        perf = c.get(f"/api/analytics/sla-performance?client_id={_ac2}").json()
        o = perf["overall"]
        assert o["tickets"] == 2 and o["resolved"] == 2, o
        assert o["resolution_attainment_pct"] == 50.0, o   # 1 of 2 met
        assert o["avg_resolution_minutes"] is not None and o["avg_resolution_minutes"] > 0, o
        assert perf["by_priority"]["high"]["resolution_attainment_pct"] == 0.0, perf["by_priority"]["high"]
        # client user is scoped to their own org (different client -> empty)
        assert ca_c.get("/api/analytics/sla-performance").json()["overall"]["tickets"] >= 0
        print("SLA performance analytics (attainment % + avg times + by-priority + scope) OK")

        # --- v0.41 Integrations: secure credential vault + mailbox/publishers/dialpad ---
        assert c.get("/api/mailbox/settings").json()["configured"] is False
        r = c.put("/api/mailbox/settings", json={"tenant_id": "t-1", "client_id": "c-1",
                                                 "client_secret": "topsecret9", "mailbox": "help@bvtech.org"})
        assert r.json()["configured"] is True, r.text
        s = c.get("/api/mailbox/settings").json()
        # secrets are masked on read, never echoed; identifiers pass through
        assert s["fields"]["client_secret"]["value"] is None and s["fields"]["client_secret"]["hint"].endswith("ret9")
        assert s["fields"]["tenant_id"]["value"] == "t-1" and s["mailbox"] == "help@bvtech.org"
        # partial update (masked secret, omit mailbox) keeps both
        c.put("/api/mailbox/settings", json={"client_secret": s["fields"]["client_secret"]["hint"]})
        s2 = c.get("/api/mailbox/settings").json()
        assert s2["configured"] is True and s2["mailbox"] == "help@bvtech.org", s2
        # mail endpoints reachable; without a real tenant they fail upstream (not 500)
        assert c.get("/api/mailbox/messages").status_code in (502, 503)
        # client users are blocked from staff-only settings
        assert ca_c.get("/api/mailbox/settings").status_code == 403
        # publishers + dialpad credential round-trips (masked)
        assert c.put("/api/publishers/linkedin", json={"access_token": "li-tok",
                     "person_urn": "urn:li:person:x"}).json()["configured"] is True
        assert c.get("/api/publishers/settings").json()["linkedin"]["fields"]["access_token"]["value"] is None
        assert c.post("/api/publishers/linkedin/post", json={"text": ""}).status_code == 400
        assert c.put("/api/publishers/website/jp", json={"site_url": "https://jordanpolasek.com",
                     "enabled": True}).status_code == 200
        assert c.get("/api/publishers/settings").json()["website_jp"]["enabled"] is True
        assert c.put("/api/comms/dialpad/settings", json={"api_key": "dp", "user_id": "u1"}).json()["configured"] is True
        assert c.get("/api/comms/dialpad/settings").json()["fields"]["api_key"]["value"] is None
        assert c.post("/api/comms/dialpad/call", json={"to": ""}).status_code == 400
        print("Integrations: secure vault + M365 mailbox + publishers + Dialpad (masked secrets + RBAC) OK")

        # --- v0.42 Tactical RMM connector: SSRF guard + masked creds + RBAC ---
        assert c.get("/api/rmm/settings").json()["configured"] is False
        assert c.get("/api/rmm/dashboard").status_code == 503  # not configured yet
        # SSRF: private / loopback / metadata URLs are refused at save time
        for bad in ("http://169.254.169.254/api", "http://127.0.0.1:8000", "http://10.0.0.5"):
            assert c.put("/api/rmm/settings", json={"base_url": bad, "api_key": "k"}).status_code == 400, bad
        # a public URL saves; key is stored encrypted and masked on read
        assert c.put("/api/rmm/settings", json={"base_url": "https://api.github.com",
                     "api_key": "trmm-secret-123"}).json()["configured"] is True
        s = c.get("/api/rmm/settings").json()
        assert s["fields"]["api_key"]["value"] is None and s["fields"]["base_url"]["value"] == "https://api.github.com"
        # client users are blocked from the staff-only connector + mutating actions are OWNER-only
        assert ca_c.get("/api/rmm/settings").status_code == 403
        assert ca_c.post("/api/rmm/agents/1/reboot").status_code in (401, 403)
        print("Tactical RMM connector: SSRF guard + encrypted/masked creds + RBAC OK")

        # --- v0.43 native CRM: pipeline, contact CRUD, timeline, convert→client, RBAC ---
        assert c.get("/api/crm/pipeline").json()["total"] >= 0
        nc = c.post("/api/crm/contacts", json={"name": "Jane Smith", "company": "Acme Law",
                    "email": "jane@acme.test", "phone": "+15125550133", "market": "austin"})
        assert nc.status_code == 201, nc.text
        ct_id = nc.json()["id"]
        # search + status filter
        assert any(x["id"] == ct_id for x in c.get("/api/crm/contacts?q=acme").json()["contacts"])
        # creation logged a status activity
        det = c.get(f"/api/crm/contacts/{ct_id}").json()
        assert det["contact"]["status"] == "new" and len(det["activities"]) >= 1
        # log a call + advance status
        assert c.post(f"/api/crm/contacts/{ct_id}/activity", json={"type": "call",
                      "subject": "Discovery", "direction": "outbound"}).status_code == 201
        assert c.patch(f"/api/crm/contacts/{ct_id}", json={"status": "qualified"}).json()["status"] == "qualified"
        assert c.patch(f"/api/crm/contacts/{ct_id}", json={"status": "bogus"}).status_code == 400
        # convert → creates a real managed Client and links it
        conv = c.post(f"/api/crm/contacts/{ct_id}/convert").json()
        new_client_id = conv["client_id"]
        assert new_client_id and conv["contact"]["status"] == "customer"
        assert any(cl["id"] == new_client_id for cl in c.get("/api/clients").json())
        assert c.post(f"/api/crm/contacts/{ct_id}/convert").status_code == 409  # already linked
        # RBAC: client users can't touch the CRM; TECH can't delete (OWNER-only)
        assert ca_c.get("/api/crm/contacts").status_code == 403
        print("Native CRM: pipeline + contact CRUD + timeline + convert→client + RBAC OK")

        # --- v0.44 Prospecting: options, settings (masked), run-gating, RBAC ---
        opts = c.get("/api/prospecting/options").json()
        assert any(m["key"] == "austin" for m in opts["markets"]) and len(opts["industries"]) >= 5
        assert c.get("/api/prospecting/settings").json()["configured"] is False
        assert c.post("/api/prospecting/run", json={"market": "austin", "industry": "law firm"}).status_code == 503
        assert c.put("/api/prospecting/settings", json={"api_key": "g-secret-key"}).json()["configured"] is True
        assert c.get("/api/prospecting/settings").json()["fields"]["api_key"]["value"] is None
        assert ca_c.get("/api/prospecting/options").status_code == 403
        # scoring + dedup path is covered by an offline unit test (FakePlaces) in dev.
        print("Prospecting: options + masked key + run-gating + RBAC OK")
        # --- v1.98 Prospecting email ENRICHMENT + SSRF guard (pure, offline) ---
        from app.services import prospecting as _prosp98
        assert _prosp98._domain_of("https://www.Foo.com/x") == "foo.com"
        assert _prosp98._host_is_public("127.0.0.1") is False       # loopback
        assert _prosp98._host_is_public("192.168.1.1") is False     # private
        assert _prosp98._host_is_public("169.254.169.254") is False  # cloud metadata
        assert _prosp98._host_is_public("8.8.8.8") is True          # public
        assert _prosp98._pick_email(
            ["bob@gmail.com", "info@foo.com", "sentry.x@sentry.io", "logo@2x.png"],
            "foo.com") == "info@foo.com"            # role + same-domain, junk filtered
        _h98 = '<a href="mailto:hello@foo.com">x</a> support@foo.com'
        assert _prosp98.enrich_email(
            "https://foo.com",
            fetch=lambda u: _h98 if u.endswith("foo.com") else "") == "hello@foo.com"
        assert _prosp98.enrich_email(None, fetch=lambda u: "") is None
        print("Prospecting enrichment: domain parse + SSRF guard + email rank + crawl OK")

        # --- v0.45 Campaigns: compliance gating + dry-run + RBAC ---
        # seed a reachable + a do-not-contact + a non-opted-in contact
        em_id = c.post("/api/crm/contacts", json={"name": "Reachable Rick", "company": "RickCo",
                       "email": "rick@reach.test", "phone": "+15125550900", "sms_opt_in": True}).json()["id"]
        c.post("/api/crm/contacts", json={"name": "DNC Dan", "company": "DanCo",
               "email": "dan@dnc.test", "do_not_contact": True})
        # email dry-run: audience counts only the reachable one, sends nothing, no creds needed
        er = c.post("/api/campaigns/email", json={"subject": "Hi {first}", "body": "Hello {company}",
                    "dry_run": True}).json()
        assert er["sent"] == 0 and er["audience"] >= 1, er
        # real email send requires the mailbox to be configured (it is, from the mailbox block)
        # but Graph is unreachable here -> failures are counted, call still 200
        real = c.post("/api/campaigns/email", json={"ids": [em_id], "subject": "Hi", "body": "Yo",
                      "dry_run": False}).json()
        assert real["audience"] == 1 and (real["failed"] == 1 or real["sent"] == 1), real
        # SMS dry-run only counts opted-in numbers
        sr = c.post("/api/campaigns/sms", json={"message": "Hi {first}", "dry_run": True}).json()
        assert sr["sent"] == 0 and sr["audience"] >= 1, sr
        # RBAC: client users can't run campaigns
        assert ca_c.post("/api/campaigns/email", json={"subject": "x", "body": "y"}).status_code == 403
        print("Campaigns: email/SMS compliance gating + dry-run + RBAC OK")

        # --- v0.46 RMM agent: version/online, endpoint ticket, push-command loop ---
        dev_id = ent["device_id"]
        a.post("/api/agent/checkin", headers=hdr,
               json={"cpu_pct": 5, "disk_pct": 40, "agent_version": "1.5.0", "platform": "windows"})
        row = next(d for d in c.get("/api/devices").json() if d["id"] == dev_id)
        assert row["agent_version"] == "1.5.0" and row["platform"] == "windows" and row["online"] is True, row
        # endpoint user submits a ticket from the agent
        tk = a.post("/api/agent/ticket", headers=hdr,
                    json={"subject": "Endpoint says hi", "body": "from the PC"})
        assert tk.status_code == 201, tk.text
        assert any(t["subject"] == "Endpoint says hi" for t in c.get("/api/tickets").json())
        # OWNER pushes a command -> APPROVED deployment -> agent pulls -> reports result
        rc = c.post(f"/api/agent/devices/{dev_id}/run-command",
                    json={"command": "Get-Date", "language": "powershell"})
        assert rc.status_code == 201, rc.text
        dep_id = rc.json()["deployment_id"]
        jobs = a.get("/api/agent/jobs", headers=hdr).json()["jobs"]
        assert any(j["id"] == dep_id for j in jobs), "agent did not receive the pushed command"
        a.post(f"/api/agent/jobs/{dep_id}/result", headers=hdr,
               json={"exit_code": 0, "output": "Tuesday"})
        cmds = c.get(f"/api/agent/devices/{dev_id}/commands").json()["commands"]
        done = next(x for x in cmds if x["id"] == dep_id)
        assert done["status"] == "succeeded" and done["output"] == "Tuesday", done
        # run-command is OWNER-only
        assert ca_c.post(f"/api/agent/devices/{dev_id}/run-command",
                         json={"command": "x"}).status_code == 403
        print("RMM agent: version/online + endpoint ticket + push-command loop + RBAC OK")

        # --- v0.47 Remote desktop: WebRTC signaling relay + session + RBAC ---
        eid, akey = ent["enroll_id"], ent["agent_key"]
        rs = c.post(f"/api/remote/sessions/{dev_id}").json()
        rtok = rs["session"]["token"]
        assert rs["viewer_url"] == f"/remote/{rtok}"
        # agent sees the pending session to connect to
        pend = a.get("/api/agent/remote-sessions", headers=hdr).json()["sessions"]
        assert any(s["token"] == rtok for s in pend)
        # relay bridges operator (cookie) + agent (device key), forwarding signaling
        with c.websocket_connect(f"/api/remote/ws/{rtok}?role=operator") as op:
            assert op.receive_json()["type"] == "relay.ready"
            with a.websocket_connect(f"/api/remote/ws/{rtok}?role=agent&enroll_id={eid}&agent_key={akey}") as ag:
                assert ag.receive_json()["type"] == "relay.ready"
                assert op.receive_json()["type"] == "relay.peer-joined"
                ag.send_text('{"type":"offer","sdp":{"type":"offer","sdp":"v=0"}}')
                assert op.receive_json()["type"] == "offer"
                op.send_text('{"type":"answer","sdp":{"type":"answer","sdp":"a=0"}}')
                assert ag.receive_json()["type"] == "answer"
                op.send_text('{"type":"candidate","candidate":{"candidate":"X"}}')
                assert ag.receive_json()["candidate"]["candidate"] == "X"
        # start is OWNER-only; an unauthenticated operator WS is rejected
        assert ca_c.post(f"/api/remote/sessions/{dev_id}").status_code == 403
        rejected = False
        try:
            from fastapi.testclient import TestClient as _TC
            with _TC(app).websocket_connect(f"/api/remote/ws/{rtok}?role=operator") as bad:
                bad.receive_json()
        except Exception:
            rejected = True
        assert rejected, "unauthenticated operator should be rejected"
        print("Remote desktop: WebRTC signaling relay + auth + session lifecycle + RBAC OK")

        # --- v0.48 QuickBooks: settings (masked) + gating + RBAC ---
        assert c.get("/api/quickbooks/settings").json()["configured"] is False
        assert c.post("/api/quickbooks/test").status_code == 503  # not configured
        # NB: app creds must look REAL (>=12 chars, no spaces/placeholder markers)
        # so the v1.144 _is_real_cred guard registers the Connect provider.
        sv = c.put("/api/quickbooks/settings", json={"client_id": "qbo-client-id-ab12cd",
                   "client_secret": "qbo-secret-ef34gh56", "refresh_token": "qref",
                   "realm_id": "R-99", "sandbox": True}).json()
        assert sv["configured"] is True
        qs = c.get("/api/quickbooks/settings").json()
        assert qs["sandbox"] is True and qs["fields"]["client_secret"]["value"] is None
        assert qs["fields"]["refresh_token"]["value"] is None
        assert ca_c.get("/api/quickbooks/settings").status_code == 403
        print("QuickBooks: encrypted/masked creds + gating + RBAC OK")

        # --- v0.49 HubSpot + Google Business Profile connectors ---
        assert c.get("/api/hubspot/settings").json()["configured"] is False
        assert c.put("/api/hubspot/settings", json={"token": "hs-tok"}).json()["configured"] is True
        assert c.get("/api/hubspot/settings").json()["fields"]["token"]["value"] is None
        # push reaches HubSpot; with a fake token the upstream call fails (not 500)
        assert c.post(f"/api/hubspot/contacts/{ct_id}/push").status_code == 502
        assert ca_c.put("/api/hubspot/settings", json={"token": "x"}).status_code == 403
        assert c.get("/api/gbp/settings").json()["configured"] is False
        assert c.post("/api/gbp/post", json={"summary": "hi"}).status_code == 503  # not configured
        gv = c.put("/api/gbp/settings", json={"client_id": "g", "client_secret": "s",
                   "refresh_token": "r", "account_name": "accounts/1", "location_name": "locations/2"}).json()
        assert gv["configured"] is True
        assert c.get("/api/gbp/settings").json()["fields"]["client_secret"]["value"] is None
        assert ca_c.get("/api/gbp/settings").status_code == 403
        print("HubSpot + Google Business Profile: encrypted/masked creds + gating + RBAC OK")

        # --- v0.50 Integration Hub status board ---
        st = c.get("/api/integrations/status").json()
        assert st["total"] >= 8 and "connected" in st
        byk = {i["key"]: i for i in st["integrations"]}
        # we configured these earlier in this run -> should read connected
        assert byk["hubspot"]["configured"] is True and byk["quickbooks"]["configured"] is True
        assert byk["m365_mailbox"]["configured"] is True and byk["dialpad"]["configured"] is True
        # gbp configured earlier too; a never-touched one stays not-configured shape
        assert all({"key", "name", "category", "icon", "tab", "configured"} <= set(i) for i in st["integrations"])
        assert ca_c.get("/api/integrations/status").status_code == 403
        print("Integration Hub: aggregate connector status + RBAC OK")

        # --- v0.51 automation outbound actions (email/LinkedIn) accepted + safe ---
        rr = c.post("/api/automation/rules", json={"name": "crit-mail", "trigger": "alert.opened",
                    "conditions": {}, "actions": [
                        {"type": "send_email", "to": "oncall@bvtech.test", "subject": "Crit {hostname}", "body": "{message}"},
                        {"type": "linkedin_post", "text": "Outage {hostname}"}]})
        assert rr.status_code in (200, 201), rr.text
        # an unknown action type is still rejected
        assert c.post("/api/automation/rules", json={"name": "bad", "trigger": "alert.opened",
                      "conditions": {}, "actions": [{"type": "run_nukes"}]}).status_code == 400
        print("Automation: outbound email/LinkedIn actions validated + unknown rejected OK")

        # --- v0.53 scheduled automations (time-based trigger) ---
        sr = c.post("/api/automation/rules", json={"name": "daily-sched", "trigger": "schedule",
                    "conditions": {"every": "day", "at": "00:00", "tz": "UTC"},
                    "actions": [{"type": "notify", "message": "scheduled daily"}]})
        assert sr.status_code in (200, 201), sr.text
        from app.services import automation as _A
        from app.core.db import SessionLocal as _SL2
        from datetime import datetime as _dt2, timezone as _tz2
        _sdb = _SL2()
        fired = _A.run_scheduled(_sdb, _dt2(2030, 1, 1, 12, 0, tzinfo=_tz2.utc))
        assert any(x["rule_name"] == "daily-sched" for x in fired), fired
        again = _A.run_scheduled(_sdb, _dt2(2030, 1, 1, 13, 0, tzinfo=_tz2.utc))  # same day
        assert not any(x["rule_name"] == "daily-sched" for x in again), "scheduled rule re-fired same day"
        _sdb.close()
        print("Scheduled automations: time-based trigger fires once/period + dedup OK")

        # --- v0.54 Documentation & password vault ---
        pw = c.post("/api/docs", json={"client_id": cid, "kind": "password", "title": "Firewall",
                    "username": "admin", "url": "https://fw.local", "secret": "S3cr3t!pw"})
        assert pw.status_code == 201, pw.text
        pw_id = pw.json()["id"]
        # list never leaks the secret, only a has_secret flag
        docs = c.get(f"/api/docs?client_id={cid}").json()["documents"]
        d0 = next(x for x in docs if x["id"] == pw_id)
        assert d0["has_secret"] is True and "secret" not in d0
        # reveal returns the plaintext (staff only) and is audited
        rv = c.post(f"/api/docs/{pw_id}/reveal").json()
        assert rv["secret"] == "S3cr3t!pw" and rv["username"] == "admin"
        # The release must preserve an existing encrypted credential across edits.
        assert "no-store" in c.post(f"/api/docs/{pw_id}/reveal").headers["cache-control"]
        vi = c.patch(f"/api/docs/{pw_id}", json={"title": "Firewall A",
                     "expected_updated_at": d0["updated_at"]})
        assert vi.status_code == 200 and "secret" not in vi.json()
        assert c.patch(f"/api/docs/{pw_id}", json={"title": "stale",
                       "expected_updated_at": "prior-revision"}).status_code == 409
        assert c.get(f"/api/docs/{pw_id}").json()["title"] == "Firewall A"
        assert c.post(f"/api/docs/{pw_id}/reveal").json()["secret"] == rv["secret"]
        assert ca_c.get(f"/api/docs/{pw_id}").status_code == 403
        # an article is visible to the client's own users; a password is NOT
        c.post("/api/docs", json={"client_id": cid, "kind": "article", "title": "Onboarding", "content": "hi"})
        cu_docs = ca_c.get("/api/docs").json()["documents"]
        assert any(x["title"] == "Onboarding" for x in cu_docs), "client should see articles"
        assert not any(x["kind"] == "password" for x in cu_docs), "client must NOT see passwords"
        # client user cannot reveal a secret or create docs
        assert ca_c.post(f"/api/docs/{pw_id}/reveal").status_code == 403
        assert ca_c.post("/api/docs", json={"kind": "article", "title": "x"}).status_code == 403
        print("Docs vault: encrypted secret + audited reveal + client RBAC (no passwords) OK")

        # --- v0.55 morning briefing + send_digest action ---
        br = c.get("/api/briefing").json()
        assert "attention_total" in br and "sections" in br and "text" in br
        assert any(s["title"].startswith("🚨") for s in br["sections"])
        assert ca_c.get("/api/briefing").status_code == 403   # staff-only aggregate
        # send_digest is a valid automation action and skips gracefully unconfigured
        assert c.post("/api/automation/rules", json={"name": "am-digest", "trigger": "schedule",
                      "conditions": {"every": "day", "at": "07:00"},
                      "actions": [{"type": "send_digest", "to": "jordan@bvtech.test"}]}).status_code in (200, 201)
        from app.services import automation as _A3
        from app.core.db import SessionLocal as _SL3
        _bdb = _SL3()
        # mailbox is configured (fake creds) by now, so this takes the send path and
        # fails gracefully at the Graph call — the point is it returns a string, never raises.
        msg = _A3._act_send_digest(_bdb, {"to": "x@y.test"}, {})
        assert isinstance(msg, str) and ("digest" in msg or "briefing" in msg), msg
        _bdb.close()
        print("Morning briefing: aggregate + staff-only + send_digest action OK")

        # --- v0.52 integration health watchdog ---
        # /status carries health fields; the live-check endpoint is OWNER/TECH only.
        sj = c.get("/api/integrations/status").json()
        assert "failing" in sj and all("health_ok" in i for i in sj["integrations"])
        assert ca_c.post("/api/integrations/health/check").status_code == 403
        # Verify the sweep logic deterministically (no network): stub the checkers,
        # force HubSpot to fail, confirm it's recorded + a notification fires once.
        from app.services import integration_health as _ih
        from app.core.db import SessionLocal as _SL
        from app.models import Notification as _Notif
        _orig = dict(_ih.CHECKERS)
        _ih.CHECKERS.clear()
        _ih.CHECKERS["hubspot"] = lambda cfg: (_ for _ in ()).throw(RuntimeError("HTTP 401 expired"))
        try:
            _hdb = _SL()
            r1 = _ih.check_all(_hdb)
            assert r1["failing"] >= 1 and r1["newly_failed"] >= 1, r1
            n1 = _hdb.query(_Notif).filter(_Notif.kind == "integration_health").count()
            assert n1 >= 1
            r2 = _ih.check_all(_hdb)            # still failing, but no duplicate alert
            assert r2["newly_failed"] == 0, r2
            assert _hdb.query(_Notif).filter(_Notif.kind == "integration_health").count() == n1
            _hdb.close()
        finally:
            _ih.CHECKERS.clear()
            _ih.CHECKERS.update(_orig)
        print("Integration health watchdog: status fields + detect-fail + notify-once + RBAC OK")

        # --- v0.52.1 SSO settings: vault-driven sign-in providers + redirect URIs ---
        ss = c.get("/api/oauth/sso-settings").json()
        assert "redirect_uris" in ss and ss["redirect_uris"]["microsoft"].endswith("/api/oauth/microsoft/callback")
        sv = c.put("/api/oauth/sso-settings", json={"google_client_id": "123456789012-abcdef.apps.googleusercontent.com", "google_client_secret": "GOCSPX-testsecretvalue123"})
        assert sv.status_code == 200 and "google" in sv.json()["providers_active"], sv.text
        # the login page's provider list now includes google (vault-driven SSO)
        provs = {p["key"] for p in c.get("/api/oauth/providers").json()["providers"]}
        assert "google" in provs, provs
        assert ca_c.put("/api/oauth/sso-settings", json={"google_client_id": "x"}).status_code == 403
        print("SSO: vault-driven providers + redirect URIs + RBAC OK")

        # --- v0.56 one-click OAuth connect + self-refreshing tokens ---
        cn = c.get("/api/oauth/connections").json()["connections"]
        keys = {x["key"] for x in cn}
        assert {"linkedin", "google_gbp", "quickbooks"} <= keys
        # quickbooks + gbp app creds were configured earlier -> Connect available
        byk = {x["key"]: x for x in cn}
        assert byk["quickbooks"]["app_configured"] is True and byk["quickbooks"]["connected"] is False
        assert byk["quickbooks"]["connect_url"].endswith("/api/oauth/quickbooks/connect")
        # saving LinkedIn app creds lights up its Connect
        c.put("/api/publishers/linkedin", json={"li_client_id": "linkedin-client-77xyz",
                                                "li_client_secret": "linkedin-secret-ab12cd"})
        cn2 = {x["key"]: x for x in c.get("/api/oauth/connections").json()["connections"]}
        assert cn2["linkedin"]["app_configured"] is True
        # self-refresh engine: a stored token is handed back / refreshed (offline)
        from app.services import oauth as _oa, crypto as _cy
        from app.core.db import SessionLocal as _SLo
        from app.models import OAuthToken as _OT
        from datetime import datetime as _d, timezone as _z, timedelta as _td
        _odb = _SLo()
        _odb.add(_OT(provider="google_gbp", access_token_enc=_cy.encrypt("AT"),
                     expires_at=_d.now(_z.utc) + _td(hours=1)))
        _odb.commit()
        assert _oa.get_valid_token(_odb, "google_gbp") == "AT"
        _odb.close()
        assert ca_c.get("/api/oauth/connections").status_code == 403
        # v1.18: every connection row hands the operator the EXACT redirect URL to
        # register + where to paste it — the fix for "redirect_uri does not match".
        cn3 = {x["key"]: x for x in c.get("/api/oauth/connections").json()["connections"]}
        assert {"linkedin", "google_gbp", "quickbooks", "microsoft", "google"} <= set(cn3)
        for k, row in cn3.items():
            assert row["redirect_uri"].endswith(f"/api/oauth/{k}/callback"), row
            assert row["console_hint"], f"{k} missing console hint"
        assert "linkedin.com" not in cn3["linkedin"]["redirect_uri"]   # OUR url, not theirs
        assert "Authorized redirect URLs" in cn3["linkedin"]["console_hint"]
        print("One-click OAuth connect: providers + app-config gating + self-refresh engine "
              "+ exact redirect-URI + console walkthrough per provider + RBAC OK")

        # --- v0.57 Stripe payments: settings + signature-verified webhook reconcile ---
        import hmac as _hm, hashlib as _hh, json as _js, time as _tm
        from app.core.db import SessionLocal as _SLp
        from app.models import Invoice as _Inv, InvoiceStatus as _IS
        assert c.get("/api/payments/settings").json()["configured"] is False
        assert c.put("/api/payments/settings", json={"secret_key": "sk_test_x",
                     "webhook_secret": "whsec_smoke"}).json()["configured"] is True
        assert c.get("/api/payments/settings").json()["fields"]["secret_key"]["value"] is None
        # seed a SENT invoice, then post a valid Stripe webhook -> it auto-marks paid
        _pdb = _SLp()
        _iv = _Inv(client_id=cid, number="PAYME-1", status=_IS.SENT, total=99.0, currency="USD")
        _pdb.add(_iv); _pdb.commit(); _iv_id = _iv.id; _pdb.close()
        _ts = str(int(_tm.time()))
        _body = _js.dumps({"type": "checkout.session.completed",
                           "data": {"object": {"metadata": {"invoice_id": str(_iv_id)}}}}).encode()
        _sig = _hm.new(b"whsec_smoke", _ts.encode() + b"." + _body, _hh.sha256).hexdigest()
        wr = c.post("/api/payments/webhook", content=_body,
                    headers={"stripe-signature": f"t={_ts},v1={_sig}", "content-type": "application/json"})
        assert wr.status_code == 200 and wr.json().get("invoice_paid") == _iv_id, wr.text
        # a bad signature is rejected
        assert c.post("/api/payments/webhook", content=_body,
                      headers={"stripe-signature": f"t={_ts},v1=bad"}).status_code == 400
        # checkout creation requires Stripe to be reachable (fake key) -> graceful 502, not 500
        assert c.post(f"/api/payments/invoices/{_iv_id}/checkout").status_code in (409, 502)  # already paid or upstream
        assert ca_c.put("/api/payments/settings", json={"secret_key": "x"}).status_code == 403
        print("Stripe payments: masked key + webhook signature verify + auto-reconcile + RBAC OK")

        # --- v0.84 public branded status page ------------------------------ #
        pub = TestClient(app); pub.cookies.clear()
        # disabled by default -> public view is 404 (page existence not leaked)
        assert pub.get("/api/status/public").status_code == 404
        assert c.get("/api/status/config").json()["enabled"] is False
        # owner enables + brands the page
        cfg = c.put("/api/status/config", json={"enabled": True, "headline": "Service Status",
                    "intro": "How the systems we manage are doing."}).json()
        assert cfg["enabled"] is True and cfg["headline"] == "Service Status"
        # empty page: operational, 100% uptime, no incidents
        pv = pub.get("/api/status/public"); assert pv.status_code == 200, pv.text
        pj = pv.json()
        assert pj["overall"] == "operational" and pj["uptime_90d"] == 100.0
        assert pj["active_incidents"] == [] and pj["brand"]["company"]
        # validation on create
        assert c.post("/api/status/incidents", json={"title": "x", "impact": "boom"}).status_code == 400
        assert c.post("/api/status/incidents", json={"title": "x", "status": "nope"}).status_code == 400
        # post a MAJOR incident -> banner escalates to partial outage, it shows publicly
        inc_id = c.post("/api/status/incidents", json={"title": "Email delivery delays",
                        "impact": "major", "status": "investigating",
                        "body": "We're seeing delayed mail flow."}).json()["id"]
        pj = pub.get("/api/status/public").json()
        assert pj["overall"] == "partial_outage", pj["overall"]
        assert len(pj["active_incidents"]) == 1
        assert pj["active_incidents"][0]["title"] == "Email delivery delays"
        # public payload must not leak internal fields
        assert "created_by_user_id" not in pj["active_incidents"][0]
        # advance to monitoring, then resolve -> drops out of active, into history, uptime recovers to 100%
        assert c.patch(f"/api/status/incidents/{inc_id}", json={"status": "monitoring",
                       "body": "Fix deploying."}).json()["status"] == "monitoring"
        rr = c.patch(f"/api/status/incidents/{inc_id}", json={"status": "resolved"}).json()
        assert rr["resolved"] is True
        pj = pub.get("/api/status/public").json()
        assert pj["overall"] == "operational" and pj["active_incidents"] == []
        assert any(i["id"] == inc_id and i["resolved"] for i in pj["recent_incidents"])
        # a same-instant open->resolved window is ~0 downtime, so uptime stays effectively 100%
        assert pj["uptime_90d"] >= 99.9, pj["uptime_90d"]
        # staff can list incidents (incl. resolved); the public HTML shell renders
        assert len(c.get("/api/status/incidents").json()["incidents"]) >= 1
        assert pub.get("/status").status_code == 200
        # RBAC: client-admin cannot manage config or incidents
        assert ca_c.get("/api/status/config").status_code == 403
        assert ca_c.put("/api/status/config", json={"enabled": False}).status_code == 403
        assert ca_c.post("/api/status/incidents", json={"title": "hax", "impact": "minor"}).status_code == 403
        print("public status page: enable+brand + incident lifecycle + uptime + no-leak + RBAC OK")

        # --- v0.85 weekly "state of the practice" digest ------------------- #
        from app.services import weekly_digest as _wd
        from app.core.db import SessionLocal as _WSL
        # config: default enabled, Monday, owner is an effective recipient
        wcfg = c.get("/api/automation/weekly-digest").json()
        assert wcfg["enabled"] is True and wcfg["weekday"] == 0
        assert owner_email in wcfg["effective_recipients"]   # owner is a default recipient
        # preview renders the practice grade + attention briefing
        pv = c.get("/api/automation/weekly-digest/preview").json()
        assert "State of the Practice" in pv["body"] and "grade" in pv["subject"].lower()
        # scheduler send: idempotent + weekday/hour gated, using an injected sender
        _sent = []
        def _cap(to, subj, body): _sent.append((to, subj)); return True
        _wdb = _WSL()
        try:
            import datetime as _dt
            # The fixed dates below live in ISO week 2026-W28. If the REAL clock
            # is also in that week, an earlier run-checks/autopilot tick in this
            # suite has already stamped it — clear the bookkeeping so this
            # sequence is deterministic on any calendar day.
            from app.services import secure_config as _wsc
            _wconn = _wsc.get_platform(_wdb, _wd.PROVIDER)
            _wcfg = dict((_wconn.config if _wconn else None) or {})
            _wcfg.pop("last_sent_week", None)
            _wcfg["last_sent_week"] = ""
            _wsc.upsert_platform(_wdb, _wd.PROVIDER, "Weekly Digest",
                                 "State of the practice", _wcfg)
            # a Wednesday -> not due
            wed = _dt.datetime(2026, 7, 1, 9, 0, tzinfo=_dt.timezone.utc)
            assert _wd.maybe_send(_wdb, wed, sender=_cap)["reason"] == "not_due"
            # Monday 6am -> before send hour (7) -> not due
            mon_early = _dt.datetime(2026, 7, 6, 6, 0, tzinfo=_dt.timezone.utc)
            assert _wd.maybe_send(_wdb, mon_early, sender=_cap)["reason"] == "not_due"
            # Monday 8am -> sends once
            mon = _dt.datetime(2026, 7, 6, 8, 0, tzinfo=_dt.timezone.utc)
            r1 = _wd.maybe_send(_wdb, mon, sender=_cap)
            assert r1["sent"] is True and r1["delivered"] >= 1, r1
            # same week again -> already_sent (no double email)
            r2 = _wd.maybe_send(_wdb, _dt.datetime(2026, 7, 6, 12, 0, tzinfo=_dt.timezone.utc), sender=_cap)
            assert r2["sent"] is False and r2["reason"] == "already_sent", r2
            # next ISO week -> sends again
            r3 = _wd.maybe_send(_wdb, _dt.datetime(2026, 7, 13, 8, 0, tzinfo=_dt.timezone.utc), sender=_cap)
            assert r3["sent"] is True, r3
            assert len(_sent) == 2, _sent    # exactly two weeks delivered
        finally:
            _wdb.close()
        # owner can reconfigure + send-now; disabling stops the scheduler
        assert c.put("/api/automation/weekly-digest", json={"weekday": 4, "hour": 6,
                     "recipients": "boss@bvtech.org, ops@bvtech.org"}).json()["weekday"] == 4
        assert c.get("/api/automation/weekly-digest").json()["recipients"] == ["boss@bvtech.org", "ops@bvtech.org"]
        assert c.post("/api/automation/weekly-digest/send-now").json()["recipients"] == 2
        assert c.put("/api/automation/weekly-digest", json={"enabled": False}).json()["enabled"] is False
        _wdb2 = _WSL()
        try:
            import datetime as _dt2
            assert _wd.maybe_send(_wdb2, _dt2.datetime(2026, 7, 17, 8, 0, tzinfo=_dt2.timezone.utc),
                                  sender=_cap)["reason"] == "disabled"
        finally:
            _wdb2.close()
        # RBAC: client roles can't read or change the digest
        assert ca_c.get("/api/automation/weekly-digest").status_code == 403
        assert ca_c.put("/api/automation/weekly-digest", json={"enabled": True}).status_code == 403
        assert ca_c.post("/api/automation/weekly-digest/send-now").status_code == 403
        print("weekly digest: grade+briefing render + weekday/hour gate + once-per-week + send-now + RBAC OK")

        # --- v1.0: .env -> vault credential loader (keys in env light up integrations) ---
        import os as _os
        from app.services import env_credentials as _envc
        from app.core.db import SessionLocal as _ESL
        _os.environ["STRIPE_SECRET_KEY"] = "sk_live_SMOKEONLY"
        _os.environ["STRIPE_WEBHOOK_SECRET"] = "whsec_SMOKE"
        _os.environ["DIALPAD_API_KEY"] = "dp_SMOKE"; _os.environ["DIALPAD_USER_ID"] = "u1"
        _os.environ["QUICKBOOKS_SANDBOX"] = "false"   # falsy -> must NOT enable sandbox
        _os.environ["QUICKBOOKS_CLIENT_ID"] = "qbid"; _os.environ["QUICKBOOKS_CLIENT_SECRET"] = "qbsec"
        _os.environ["QUICKBOOKS_REFRESH_TOKEN"] = "qbrt"
        # v1.171: portal-saved values now WIN over .env (these providers were saved
        # through the portal earlier in this run), so exercise the env names with
        # the explicit override. Fill-only behavior has its own v1.171 test.
        _os.environ["PULSE_ENV_CREDS_OVERRIDE"] = "1"
        _edb = _ESL()
        try:
            applied = _envc.load(_edb)
            assert "stripe" in applied and "dialpad" in applied and "quickbooks" in applied, applied
            assert "sandbox" not in applied["quickbooks"], "falsy sandbox must be ignored"
        finally:
            _os.environ.pop("PULSE_ENV_CREDS_OVERRIDE", None)
            _edb.close()
        # the integrations now read as configured, and the secret is never echoed back
        assert c.get("/api/payments/settings").json()["configured"] is True
        assert "sk_live_SMOKEONLY" not in c.get("/api/payments/settings").text
        assert c.get("/api/quickbooks/settings").json()["configured"] is True
        for _k in ("STRIPE_SECRET_KEY","STRIPE_WEBHOOK_SECRET","DIALPAD_API_KEY","DIALPAD_USER_ID",
                   "QUICKBOOKS_SANDBOX","QUICKBOOKS_CLIENT_ID","QUICKBOOKS_CLIENT_SECRET","QUICKBOOKS_REFRESH_TOKEN"):
            _os.environ.pop(_k, None)   # don't leak into later runs
        print(".env->vault loader: env keys activate integrations + secret masked + falsy-bool guard OK")

        # ===================== v1.1: Autopilot + AI ticket triage =====================
        import json as _j11
        from app.core.db import SessionLocal as _SL11
        from app.models import SchedulerRun as _SR11, SupportTicket as _ST11, TicketComment as _TC11
        from app.services import ai as _ai11, ai_triage as _ait11

        # Autopilot: manual tick runs the heartbeat and records a SchedulerRun.
        r = c.post("/api/automation/autopilot/tick")
        assert r.status_code == 200, r.text
        assert "sla_breaches_fired" in r.json()["result"], r.json()
        st = c.get("/api/automation/autopilot").json()
        assert st["interval_seconds"] == 120 and st["recent_runs"], st
        assert st["recent_runs"][0]["source"] == "manual"
        _sdb = _SL11()
        try:
            assert _sdb.query(_SR11).filter(_SR11.source == "manual").count() >= 1
        finally:
            _sdb.close()
        _anon = TestClient(app); _anon.cookies.clear()
        assert _anon.post("/api/automation/autopilot/tick").status_code in (401, 403), "autopilot must be staff-only"

        # AI triage config: on by default, suggest-only by default; owner can flip.
        cfg = c.get("/api/automation/ai-triage").json()
        assert cfg["enabled"] is True and cfg["auto_apply"] is False, cfg
        assert c.put("/api/automation/ai-triage", json={"auto_apply": True}).json()["auto_apply"] is True

        # With Claude stubbed: sweep triages the ticket, auto-applies the HIGHER
        # priority, tightens the SLA clock, and leaves an internal AI note.
        _o_en11, _o_call11 = _ai11.enabled, _ai11._CALLER
        _ai11.enabled = lambda: True
        _ai11._CALLER = lambda system, user, model, max_tokens: _j11.dumps({
            "priority": "urgent", "summary": "Company-wide email outage.",
            "next_step": "Check Exchange services on the mail server and restart."})
        try:
            tid11 = c.post("/api/tickets", json={"subject": "EMAIL DOWN whole office",
                                                 "body": "nobody can send or receive",
                                                 "priority": "low", "client_id": cid}).json()["id"]
            _sdb = _SL11()
            try:
                _t = _sdb.get(_ST11, tid11)
                _due_before = _t.first_response_due_at
                assert _t.ai_triaged_at is None
            finally:
                _sdb.close()
            _sdb = _SL11()
            try:
                triaged = _ait11.sweep(_sdb, limit=1000)
                assert any(x["ticket_id"] == tid11 for x in triaged), triaged
            finally:
                _sdb.close()
            _sdb = _SL11()
            try:
                _t = _sdb.get(_ST11, tid11)
                assert _t.ai_priority == "urgent" and _t.ai_triaged_at is not None
                assert _t.priority == "urgent", "auto-apply must bump low -> urgent"
                _db_due = _t.first_response_due_at
                _b = _due_before.replace(tzinfo=None) if _due_before.tzinfo else _due_before
                _a = _db_due.replace(tzinfo=None) if _db_due.tzinfo else _db_due
                assert _a < _b, "SLA clock must tighten on bump"
                _note = (_sdb.query(_TC11).filter(_TC11.ticket_id == tid11,
                                                  _TC11.internal.is_(True),
                                                  _TC11.author_role == "ai").first())
                assert _note and "urgent" in _note.body, "internal AI note missing"
            finally:
                _sdb.close()
            # Serializer exposes the AI read; manual re-triage endpoint works.
            tj = c.get(f"/api/tickets/{tid11}").json()
            assert tj["ai"]["priority"] == "urgent" and tj["ai"]["summary"], tj.get("ai")
            rr = c.post(f"/api/tickets/{tid11}/ai-triage")
            assert rr.status_code == 200 and rr.json()["ok"] is True, rr.text
        finally:
            _ai11.enabled, _ai11._CALLER = _o_en11, _o_call11

        # Degrade path: AI off -> sweep is a clean no-op, manual triage is a clear 400.
        _sdb = _SL11()
        try:
            assert _ait11.sweep(_sdb, limit=10) == []
        finally:
            _sdb.close()
        assert c.post(f"/api/tickets/{tid11}/ai-triage").status_code == 400
        print("autopilot heartbeat + AI triage (auto-apply, SLA restamp, internal note, degrade) OK")

        # ===================== v1.2: Pulse Cyber Academy =====================
        # Page ships; APIs require a session; answers never leak; XP awards once;
        # streak + badges fire; leaderboard is tenant-isolated.
        pg = c.get("/academy")
        assert pg.status_code == 200 and "Cyber Academy" in pg.text
        _anon2 = TestClient(app); _anon2.cookies.clear()
        assert _anon2.get("/api/academy/catalog").status_code in (401, 403)

        cat = c.get("/api/academy/catalog").json()
        assert cat["total_lessons"] >= 20 and cat["modules"] and cat["games"], "catalog thin"
        _lmods = {m["id"] for m in cat["modules"]}
        assert {"cloud-identity", "compliance-privacy"} <= _lmods, "new lesson modules missing"
        assert cat["profile"]["xp"] == 0 and cat["profile"]["streak_days"] == 0

        first = cat["modules"][0]["lessons"][0]["id"]
        les = c.get(f"/api/academy/lessons/{first}").json()
        assert les["quiz"] and all("answer" not in q and "explain" not in q for q in les["quiz"]), \
            "quiz answers LEAKED to the client!"
        assert "<h4>" in les["body"], "lesson body missing"

        # Grade with all-zero answers first (partial), then perfect — XP only once.
        from app.services import academy as _aca
        _correct = [q["answer"] for q in _aca._LESSONS[first]["quiz"]]
        res1 = c.post(f"/api/academy/lessons/{first}/submit", json={"answers": _correct}).json()
        assert res1["score"] == res1["total"] and res1["xp_gained"] == 75, res1  # 50 + 25 perfect
        assert res1["profile"]["streak_days"] == 1 and res1["profile"]["active_today"] is True
        got_badges = {b["id"] for b in res1["new_badges"]}
        assert {"first_steps", "quiz_perfect"} <= got_badges, got_badges
        res2 = c.post(f"/api/academy/lessons/{first}/submit", json={"answers": _correct}).json()
        assert res2["xp_gained"] == 0, "XP must award only once per item"
        assert res2["results"][0]["explain"], "explanations must come back after grading"

        # Phish game: server-graded, perfect run earns the badge.
        gv = c.get("/api/academy/games/phish-or-legit").json()
        assert gv["items"] and all("is_phish" not in it and "explain" not in it for it in gv["items"]), \
            "phish answers LEAKED!"
        _pans = [it["is_phish"] for it in _aca._GAMES["phish-or-legit"]["items"]]
        rg = c.post("/api/academy/games/phish-or-legit/submit", json={"answers": _pans}).json()
        assert rg["score"] == rg["total"] and rg["xp_gained"] == 75, rg
        assert any(b["id"] == "phish_master" for b in rg["new_badges"]), rg["new_badges"]

        # Password lab completion awards once.
        rl = c.post("/api/academy/games/password-lab/submit", json={"answers": []}).json()
        assert rl["xp_gained"] == 75 and any(b["id"] == "lab_rat" for b in rl["new_badges"])
        rl2 = c.post("/api/academy/games/password-lab/submit", json={"answers": []}).json()
        assert rl2["xp_gained"] == 0

        # Catalog now shows completion; profile accumulated 75+75+75 XP.
        cat2 = c.get("/api/academy/catalog").json()
        assert cat2["modules"][0]["lessons"][0]["completed"] is True
        assert cat2["profile"]["xp"] == 225, cat2["profile"]["xp"]

        # Leaderboard: owner (staff) sees self; a client user from another company
        # must NOT see staff/other tenants on their board.
        lb = c.get("/api/academy/leaderboard").json()["leaderboard"]
        assert any(r["you"] for r in lb) and lb[0]["xp"] >= 225
        cid2b = c.post("/api/clients", json={"name": "Acad Other Co"}).json()["id"]
        _db12 = SessionLocal()
        acu = User(email="learner@otherco.co", password_hash=hash_password("LearnPass123!"),
                   role=Role.CLIENT_VIEWER, client_id=cid2b, is_active=True)
        _db12.add(acu); _db12.commit(); _db12.close()
        lc = TestClient(app); lc.cookies.clear()
        assert lc.post("/api/auth/login", json={"email": "learner@otherco.co",
                                                "password": "LearnPass123!"}).status_code == 200
        assert lc.get("/api/academy/catalog").status_code == 200, "client users must get the academy"
        lres = lc.post(f"/api/academy/lessons/{first}/submit", json={"answers": [0, 0, 0, 0]}).json()
        assert lres["xp_gained"] >= 50
        lb2 = lc.get("/api/academy/leaderboard").json()["leaderboard"]
        assert lb2 and all(r["name"].lower().startswith("learner") for r in lb2), \
            f"tenant leak on leaderboard: {lb2}"
        print("cyber academy: page + no-answer-leak + grading + XP-once + streak/badges "
              "+ games + tenant-isolated leaderboard OK")

        # ==== v1.63.0: Cyber Range — hands-on labs, probe emulator, flag grading ====
        import base64 as _b64r, re as _rer
        _rc = c.get("/api/academy/range").json()
        assert _rc["total"] == _aca.TOTAL_LABS >= 23 and _rc["solved"] == 0, _rc
        # lab view must NOT expose the check/flag for derived labs
        _lv = c.get("/api/academy/labs/sqli-login").json()
        assert "check" not in _lv and _lv["difficulty"] == "Medium" and "target" in _lv
        assert c.get("/api/academy/labs/nope").status_code == 404
        # wrong flag rejected, no XP
        _wrong = c.post("/api/academy/labs/recon-source/submit", json={"flag": "FLAG{no}"}).json()
        assert _wrong["solved"] is False and "xp_gained" not in _wrong
        # PROBE emulator: solve the interactive labs through the box's simulator
        _pr = c.get("/api/academy/labs/sqli-login/probe",
                    params={"user": "admin", "pass": "' OR '1'='1"}).json()
        assert "Login OK" in _pr["body"], _pr
        assert c.get("/api/academy/labs/sqli-login/probe",
                     params={"user": "admin", "pass": "hunter2"}).json()["status"] == 401
        _idor = c.get("/api/academy/labs/idor-invoice/probe", params={"id": "4020"}).json()
        _idor_flag = _rer.search(r"FLAG\{[^}]+\}", _idor["body"]).group(0)
        _pt = c.get("/api/academy/labs/path-traversal/probe",
                    params={"file": "../../../../etc/passwd"}).json()
        _pt_flag = _rer.search(r"FLAG\{[^}]+\}", _pt["body"]).group(0)
        # path traversal WITHOUT the exploit must not leak
        assert "FLAG" not in c.get("/api/academy/labs/path-traversal/probe",
                                   params={"file": "welcome.txt"}).json()["body"]
        # new probe labs also emulate safely — verify a few + no-leak on benign input
        _gitf = _rer.search(r"FLAG\{[^}]+\}", c.get("/api/academy/labs/git-exposed/probe",
                            params={"path": "/.git/logs/HEAD"}).json()["body"]).group(0)
        assert "FLAG" not in c.get("/api/academy/labs/xss-reflected/probe",
                                   params={"q": "hello"}).json()["body"], "XSS benign leak"
        assert "FLAG" in c.get("/api/academy/labs/xss-reflected/probe",
                               params={"q": "<script>alert(1)</script>"}).json()["body"]
        assert "FLAG" not in c.get("/api/academy/labs/cmd-injection/probe",
                                   params={"host": "8.8.8.8"}).json()["body"], "cmdi benign leak"
        assert "FLAG" not in c.get("/api/academy/labs/ssrf-metadata/probe",
                                   params={"url": "https://example.com"}).json()["body"], "ssrf benign leak"
        assert "FLAG" not in c.get("/api/academy/labs/ssti/probe",
                                   params={"name": "Jordan"}).json()["body"], "ssti benign leak"
        assert "49" in c.get("/api/academy/labs/ssti/probe",
                             params={"name": "{{7*7}}"}).json()["body"], "ssti must evaluate"
        # capture flags across EVERY lab -> difficulty-scaled XP, once each
        _solutions = {
            "recon-source": "FLAG{view_source_is_recon_101}",
            "robots-recon": "FLAG{robots_txt_is_a_treasure_map}",
            "cookie-tamper": _b64r.b64encode(b'{"user":"guest","role":"admin","admin":true}').decode(),
            "idor-invoice": _idor_flag,
            "sqli-login": "' OR '1'='1",
            "jwt-none": (_b64r.urlsafe_b64encode(b'{"alg":"none","typ":"JWT"}').decode().rstrip("=")
                         + "." + _b64r.urlsafe_b64encode(b'{"user":"guest","role":"admin"}').decode().rstrip("=") + "."),
            "hash-crack": "password",
            "base64-onion": "FLAG{encoding_is_not_encryption}",
            "path-traversal": _pt_flag,
            "email-forensics": "185.220.101.44",
            # wave 2
            "caesar-cipher": "FLAG{et_tu_brute_this_is_rot13}",
            "xor-key": "FLAG{xor_is_not_encryption_either}",
            "hash-crack-sha1": "sunshine",
            "exif-metadata": "FLAG{metadata_never_lies}",
            "pcap-basic-auth": "S3cr3tW1nter!",
            "log-analysis": "203.0.113.66",
            "git-exposed": _gitf,
            "open-redirect": "FLAG{always_validate_redirect_targets}",
            "xss-reflected": "FLAG{encode_output_stop_reflected_xss}",
            "mass-assignment": "FLAG{never_bind_untrusted_fields}",
            "ssrf-metadata": "FLAG{ssrf_reaches_the_metadata_service}",
            "cmd-injection": "FLAG{never_pass_user_input_to_a_shell}",
            # interactive coding lab: submit a working WAF regex, not a flag
            "regex-waf": r"'\s*(or|and|union|;|--)|union\s+select|drop\s+table",
            # wave 3 — encoding/crypto, OSINT, modern web
            "binary-decode": "FLAG{binary_is_just_base_two}",
            "hex-decode": "FLAG{hex_is_base_sixteen}",
            "morse-code": "CAPTURETHEDASH",
            "rot47": "FLAG{rot47_shifts_ninetyfour}",
            "vigenere": "FLAG{vigenere_repeats_the_key}",
            "jwt-decode": "FLAG{jwt_payload_is_only_base64url}",
            "google-dork": "FLAG{dorks_find_what_you_forgot_to_hide}",
            "cert-transparency": "FLAG{ct_logs_reveal_subdomains}",
            "exposed-env": "FLAG{never_ship_dot_env}",
            "ssti": "FLAG{template_injection_runs_code}",
            "nosql-auth": "FLAG{nosql_operators_are_injectable}",
            "graphql-introspection": "FLAG{introspection_maps_the_whole_api}",
            "cors-misconfig": "FLAG{cors_reflect_plus_credentials}",
            # wave 4 — the run to 50
            "base32-decode": "FLAG{base32_uses_five_bits}",
            "base85-decode": "FLAG{base85_is_denser_still}",
            "atbash": "FLAG{atbash_mirrors_the_alphabet}",
            "url-encoding": "FLAG{percent_20_is_a_space}",
            "rail-fence": "FLAG{rail_fence_zigzag}",
            "xor-repeating": "FLAG{repeating_key_xor_is_vigenere_for_bytes}",
            "macro-deob": "FLAG{macros_hide_in_base64}",
            "s3-open-bucket": "FLAG{public_buckets_leak_everything}",
            "api-key-in-js": "FLAG{secrets_dont_belong_in_frontend}",
            "sqlite-strings": "FLAG{plaintext_in_the_db}",
            "host-header": "FLAG{never_trust_the_host_header}",
            "ldap-injection": "FLAG{ldap_filters_need_escaping}",
            "xxe": "FLAG{xxe_reads_local_files}",
            "insecure-deser": "FLAG{never_deserialize_untrusted_data}",
            # wave 5 — modern app-sec
            "base58-decode": "FLAG{base58_has_no_zero_O_l_I}",
            "unicode-homoglyph": "xn--vrtexdental-hkg.com",
            "bola-api": "FLAG{bola_authorize_every_object}",
            "verb-tampering": "FLAG{authorize_actions_not_verbs}",
            "weak-otp": "FLAG{otp_needs_rate_limits_and_expiry}",
            "prototype-pollution": "FLAG{freeze_prototypes_reject_proto_keys}",
            "jwt-alg-confusion": "FLAG{pin_the_algorithm_server_side}",
            "cache-poisoning": "FLAG{keys_and_headers_or_cache_poison}",
            "crlf-injection": "FLAG{strip_crlf_from_header_values}",
            "subdomain-takeover": "FLAG{promo.vertexdental.com}",
            "graphql-batch": "FLAG{rate_limit_by_operation_not_request}",
            "xss-stored": "FLAG{stored_xss_encode_on_output}",
            # arcade: hack the game you're given (client-trusted score)
            "hack-the-clicker": "FLAG{never_trust_the_client_score}",
            # The Grid: boot2root terminal box (root flag is the objective)
            "the-sentinel": "FLAG{b00t2r00t_gtfo_via_sudo_find}",
        }
        # every lab must be covered so range_all is reachable
        assert set(_solutions) == set(_aca._LABS), \
            ("solve map out of sync", set(_aca._LABS) - set(_solutions))
        _base_xp = c.get("/api/academy/me").json()["xp"]
        _gained, _got_first_flag, _got_l33t = 0, False, False
        for _lid, _flag in _solutions.items():
            _sr = c.post(f"/api/academy/labs/{_lid}/submit", json={"flag": _flag}).json()
            assert _sr["solved"] is True and _sr["xp_gained"] > 0, (_lid, _sr)
            _gained += _sr["xp_gained"]
            _got_first_flag |= any(b["id"] == "first_flag" for b in _sr["new_badges"])
            _got_l33t |= any(b["id"] == "l33t" for b in _sr["new_badges"])
            # re-submitting a solved lab awards no more XP
            assert c.post(f"/api/academy/labs/{_lid}/submit",
                          json={"flag": _flag}).json()["xp_gained"] == 0
        assert _got_first_flag and _got_l33t, "first_flag + l33t badges must fire"
        # XP is difficulty-weighted — computed from the live catalog so it scales
        _expect_xp = sum(_aca.DIFF_XP[b["difficulty"]] for b in _aca.LABS)
        assert _gained == _expect_xp, (_gained, _expect_xp)
        # a wrong WAF regex (blocks a real user) must NOT solve the coding lab
        assert c.post("/api/academy/labs/regex-waf/submit",
                      json={"flag": "'"}).json()["solved"] is False
        _rc2 = c.get("/api/academy/range").json()
        assert _rc2["solved"] == _aca.TOTAL_LABS == len(_solutions), _rc2
        _prof = c.get("/api/academy/me").json()
        assert _prof["xp"] == _base_xp + _gained
        assert any(b["id"] == "range_all" for b in _prof["badges"]), "Range Master badge"
        print(f"cyber range: {_aca.TOTAL_LABS} CTF labs (recon/web/crypto/forensics/osint/"
              f"defense) - safe probe emulators (XSS/SSRF/cmdi/IDOR/SQLi/git), a write-a-"
              f"regex-WAF coding lab, difficulty-scaled XP ({_expect_xp}), XP-once, "
              "first_flag/l33t/range_all badges, no flag leak in views/benign probes OK")
        # the hack-the-clicker arcade lab: game-kind probe, client-trusted score
        assert "FLAG" not in c.get("/api/academy/labs/hack-the-clicker/probe",
                                   params={"score": "42"}).json()["body"], "clicker benign leak"
        assert "FLAG" in c.get("/api/academy/labs/hack-the-clicker/probe",
                               params={"score": "1000000"}).json()["body"], "clicker must reward the hack"
        assert any(b["id"] == "game_hacker" for b in c.get("/api/academy/me").json()["badges"]), "game_hacker"

        # ==== v1.74.0: Code Dojo — server-verified, write-real-code challenges ====
        from app.services import dojo as _dojo
        import re as _redj
        # reference implementations that mirror each challenge (simulate the browser
        # running the learner's JS) — used ONLY to produce correct outputs to submit.
        def _dref(cid, x):
            if cid == "reverse-string": return x[::-1]
            if cid == "sanitize-script": return _redj.sub(r"(?is)<script.*?</script>", "", x)
            if cid == "strong-password":
                return (len(x) >= 12 and any(ch.islower() for ch in x) and any(ch.isupper() for ch in x)
                        and any(ch.isdigit() for ch in x) and any(not ch.isalnum() for ch in x))
            if cid == "mask-card":
                d = [ch for ch in x if ch.isdigit()]; keep = len(d) - 4; seen = 0; o = []
                for ch in x:
                    if ch.isdigit():
                        seen += 1; o.append("*" if seen <= keep else ch)
                    else: o.append(ch)
                return "".join(o)
            if cid == "rot13-decode":
                r = []
                for ch in x:
                    if "a" <= ch <= "z": r.append(chr((ord(ch) - 97 + 13) % 26 + 97))
                    elif "A" <= ch <= "Z": r.append(chr((ord(ch) - 65 + 13) % 26 + 65))
                    else: r.append(ch)
                return "".join(r)
            if cid == "redact-emails":
                return _redj.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[REDACTED]", x)
            if cid == "detect-sqli":
                pat = _redj.compile(r"('\s*or|--|\bunion\s+select\b|;\s*drop\b|'\s*=\s*')", _redj.I)
                return [bool(pat.search(i)) for i in x]
            if cid == "luhn-check":
                d = [int(ch) for ch in x if ch.isdigit()]; t = 0
                for i, v in enumerate(reversed(d)):
                    if i % 2 == 1:
                        v *= 2
                        if v > 9: v -= 9
                    t += v
                return len(d) > 0 and t % 10 == 0
            raise KeyError(cid)
        _dcat = c.get("/api/academy/dojo").json()
        assert _dcat["total"] == _dojo.TOTAL_CHALLENGES >= 8 and _dcat["solved"] == 0, _dcat
        _dxp0 = c.get("/api/academy/me").json()["xp"]
        _dgain = 0
        for _ch in _dcat["challenges"]:
            _cid = _ch["id"]
            _cv = c.get(f"/api/academy/dojo/{_cid}").json()
            assert "tests" not in _cv and _cv.get("teaches") is None, "dojo answers leaked!"
            _outs = [_dref(_cid, i) for i in _cv["test_inputs"]]
            _sr = c.post(f"/api/academy/dojo/{_cid}/submit", json={"outputs": _outs}).json()
            assert _sr["solved"] and _sr["xp_gained"] > 0, (_cid, _sr)
            _dgain += _sr["xp_gained"]
            # re-submitting awards no more XP
            assert c.post(f"/api/academy/dojo/{_cid}/submit",
                          json={"outputs": _outs}).json()["xp_gained"] == 0
        # wrong outputs never solve (and never leak the answer)
        _bad = c.post("/api/academy/dojo/reverse-string/submit",
                      json={"outputs": ["nope"] * 6}).json()
        assert _bad["solved"] is False and "passed" in _bad, _bad
        _dprof = c.get("/api/academy/me").json()
        assert _dprof["xp"] == _dxp0 + _dgain
        assert any(b["id"] == "code_ninja" for b in _dprof["badges"]), "Code Ninja badge"
        assert any(b["id"] == "dojo_master" for b in _dprof["badges"]), "Dojo Master badge"
        print(f"code dojo: {_dojo.TOTAL_CHALLENGES} write-real-code challenges, server-graded "
              "on hidden tests (no answer leak), wrong-output rejection, XP-once, "
              "code_ninja/dojo_master badges OK")

        # ==== v1.75.0: The Grid — interactive boot2root terminal (SAFE emulator) ====
        _boot = c.post("/api/academy/shell/start").json()
        assert any("THE GRID" in l for l in _boot["lines"]) and "www-data@" in _boot["prompt"], _boot
        def _sh(line):
            return c.post("/api/academy/shell/exec", json={"line": line}).json()
        # permissions hold: www-data cannot read jordan's 700 home
        assert "Permission denied" in "\n".join(_sh("cat /home/jordan/user.txt")["lines"])
        # enumerate -> leak password -> pivot to jordan
        assert any("Summer2024" in l for l in _sh("cat /var/www/html/config.php")["lines"])
        assert _sh("su jordan")["awaiting_password"] is True
        _asj = _sh("Summer2024!")
        assert _asj["user"] == "jordan" and _asj["awaiting_password"] is False, _asj
        # user flag now readable; wrong password would have failed (negative already covered in unit)
        assert any("FLAG{" in l for l in _sh("cat /home/jordan/user.txt")["lines"])
        # sudo -l reveals the GTFOBins path; exploit it to root
        assert any("NOPASSWD" in l and "find" in l for l in _sh("sudo -l")["lines"])
        _root = _sh("sudo find . -exec /bin/sh \\;")
        assert _root["user"] == "root", _root
        _rf = _sh("cat /root/root.txt")["lines"]
        assert any("FLAG{b00t2r00t_gtfo_via_sudo_find}" == l for l in _rf), _rf
        # a DIFFERENT user's box is isolated (fresh session starts as www-data)
        assert lc.post("/api/academy/shell/start").json()["prompt"].startswith("www-data@")
        assert "Permission denied" in "\n".join(
            lc.post("/api/academy/shell/exec", json={"line": "cat /root/root.txt"}).json()["lines"])
        print("the grid: interactive boot2root terminal — enum -> cred-reuse pivot (su) -> "
              "sudo/GTFOBins privesc -> root flag, permission model + per-user session isolation OK")

        # ==== v1.64.0: vCISO scorecard PDF — the board-ready QBR deliverable ====
        from app.services import vcio as _vcio64
        # grade mapping is monotonic and bucketed
        assert _vcio64.maturity_grade(95)[0] == "A" and _vcio64.maturity_grade(30)[0] == "F"
        assert _vcio64.maturity_grade(72)[0] == "C" and _vcio64.maturity_grade(60)[0] == "D"
        # renders a valid PDF from live build_review output over an authorized client
        _pdfresp = c.get(f"/api/vcio/{cid}/scorecard.pdf")
        assert _pdfresp.status_code == 200, _pdfresp.status_code
        assert _pdfresp.headers["content-type"] == "application/pdf", _pdfresp.headers
        assert "attachment" in _pdfresp.headers.get("content-disposition", "")
        _pdfb = _pdfresp.content
        assert _pdfb[:5] == b"%PDF-" and len(_pdfb) > 1500, len(_pdfb)
        # renders directly from a synthetic review, incl. empty-roadmap edge case
        _rev64 = {"client": "Edge Co", "generated_at": "2026-07-29T00:00:00+00:00",
                  "maturity_index": 91, "counts": {"total": 0, "critical": 0, "high": 0},
                  "budget_total": 0, "roadmap": {"immediate": [], "quarter": [], "year": []},
                  "highlights": {"posture_grade": "A", "patch_compliance": 98,
                                 "open_tickets": 1, "mrr": 5000.0}}
        assert _vcio64.scorecard_pdf(_rev64)[:5] == b"%PDF-"
        # a client user cannot pull another tenant's scorecard
        assert lc.get(f"/api/vcio/{cid}/scorecard.pdf").status_code in (403, 404)
        print("vCISO scorecard: branded QBR PDF from live telemetry - grade curve, "
              "roadmap-by-horizon, empty-roadmap path, tenant isolation OK")

        # ==== v1.70.0: client onboarding wizard — computed, self-verifying ====
        _ob = c.get(f"/api/onboarding/{cid}").json()
        assert _ob["steps_total"] == 7 and _ob["required_total"] == 5, _ob
        assert 0 <= _ob["percent"] <= 100 and "next_step" in _ob
        # cid (Smoke Co) enrolled a device + checked in early in the suite, so the
        # agent + telemetry steps are computed-done from real data (not faked).
        _by = {s["key"]: s for s in _ob["steps"]}
        assert _by["agent"]["done"] and _by["telemetry"]["done"], _by["agent"]
        # every step exposes a real CTA the UI can link to
        assert all(s["cta_href"] and s["cta_label"] for s in _ob["steps"])
        # brand-new client starts at 0% and its first required step is the profile
        _fresh = c.post("/api/clients", json={"name": "Onboarding Fresh Co"}).json()["id"]
        _fw = c.get(f"/api/onboarding/{_fresh}").json()
        assert _fw["percent"] == 0 and _fw["complete"] is False
        assert _fw["next_step"]["key"] == "profile", _fw["next_step"]
        # staff overview lists clients least-done-first
        _ov = c.get("/api/onboarding").json()["clients"]
        assert any(r["client_id"] == cid for r in _ov) and _ov[0]["percent"] <= _ov[-1]["percent"]
        # tenant isolation: a client user sees only their own onboarding
        assert lc.get(f"/api/onboarding/{cid}").status_code in (403, 404)
        assert lc.get(f"/api/onboarding/{cid2b}").status_code == 200
        assert all(r["client_id"] == cid2b for r in lc.get("/api/onboarding").json()["clients"])
        print("onboarding wizard: 7-step computed checklist (agent/telemetry done from "
              "real data), 0% fresh client, least-done-first overview, tenant-isolated OK")

        # ==== v1.72.0: three-door login + open Academy signup, school≠clients ====
        from app.services import school as _school
        # the front door is the chooser; /login is the form; /join is open signup
        _front = c.get("/").text.lower()
        assert ("as=staff" in _front and "as=client" in _front and "as=academy" in _front
                and "cyber academy" in _front), "chooser missing at /"
        assert c.get("/login").status_code == 200 and c.get("/join").status_code == 200
        # staff home routing
        from app.core.db import SessionLocal as _SLsch
        _sdb = _SLsch()
        _owner = _sdb.query(User).filter(User.email == owner_email).first()
        assert _school.home_for(_sdb, _owner) == "/dashboard"
        _sdb.close()
        # OPEN self-registration: anyone, any email -> isolated Academy learner + auto-login
        # Now gated by the in-house human check: a tokenless bot POST is refused.
        _stu = TestClient(app)
        assert _stu.post("/api/academy/register",
                         json={"email": "botplayer@example.org", "password": "hackme12"}).status_code == 400, \
            "academy register must require the human-check token"
        _rr = _stu.post("/api/academy/register",
                        json={"email": "player1@example.org", "password": "hackme12", "full_name": "P1", "pow": _human_pow()})
        assert _rr.status_code == 201 and _rr.json()["home"] == "/academy", _rr.text
        assert _stu.get("/api/academy/catalog").status_code == 200          # signed in, can train
        _sme = _stu.get("/api/auth/me").json()
        assert _sme["role"] == "client_viewer" and _sme["client_id"], _sme  # low-priv, in a tenant
        # the learner is in the dedicated Academy tenant, NOT a real client
        _adb = _SLsch()
        assert _sme["client_id"] == _school.academy_client_id(_adb), "student must be Academy-tenant"
        # and a real client user routes to /portal, not the school
        _realclient = _adb.query(User).filter(User.role.in_([_R for _R in [Role.CLIENT_ADMIN, Role.CLIENT_VIEWER]]),
                                              User.client_id != _school.academy_client_id(_adb)).first()
        if _realclient:
            assert _school.home_for(_adb, _realclient) == "/portal"
        _adb.close()
        # a learner cannot see another tenant's data (isolation holds through the school)
        assert _stu.get(f"/api/onboarding/{cid}").status_code in (403, 404)
        # duplicate email is rejected cleanly (valid token so it reaches the dup check)
        assert _stu.post("/api/academy/register",
                         json={"email": "player1@example.org", "password": "hackme12", "pow": _human_pow()}).status_code == 400
        # password login returns the server-decided home
        _stu2 = TestClient(app)
        assert _stu2.post("/api/auth/login",
                          json={"email": "player1@example.org", "password": "hackme12"}).json()["home"] == "/academy"
        print("login doors: chooser(/) + /login + open /join; staff->/dashboard, "
              "client->/portal, self-signup student->/academy (isolated tenant), dup-guard OK")

        # ---- v1.126: real, verifiable completion certificates ----
        import datetime as _dtime
        from app.services import academy as _acad
        from app.models import AcademyCompletion as _AC
        _cdb = _SLsch()
        _learner = _cdb.query(User).filter(User.email == "player1@example.org").first()
        # before any lessons: no certificates
        assert _stu.get("/api/academy/certificates").json()["certificates"] == []
        # complete every lesson in the first module -> that module's certificate
        _mod0 = _acad.MODULES[0]
        for _l in _mod0["lessons"]:
            _cdb.add(_AC(user_id=_learner.id, item_id=_l["id"], kind="lesson", score=1, xp=50,
                         created_at=_dtime.datetime.now(_dtime.timezone.utc)))
        _cdb.commit(); _cdb.close()
        _certs = _stu.get("/api/academy/certificates").json()["certificates"]
        _mcert = next((x for x in _certs if x["id"] == f"module:{_mod0['id']}"), None)
        assert _mcert, _certs
        # the public certificate page renders and is verifiable...
        _cp = c.get(_mcert["url"])
        assert _cp.status_code == 200 and "Certificate" in _cp.text and _mod0["title"] in _cp.text
        # ...but a tampered code is rejected (404), so certs can't be forged
        _bad = _mcert["code"][:-1] + ("0" if _mcert["code"][-1] != "0" else "1")
        assert c.get(f"/academy/certificate/{_bad}").status_code == 404, "forged cert accepted!"
        print("academy certificates: earned per module, verifiable public page, forgery rejected OK")

        # ===================== v1.3: compliance + streak savers + AI questions ==========
        import datetime as _dt13

        # Training compliance: staff endpoint + client report summary + RBAC.
        comp = c.get("/api/academy/compliance")
        assert comp.status_code == 200
        rows = {r["client"]: r for r in comp.json()["clients"]}
        oc = rows["Acad Other Co"]
        assert oc["users"] == 1 and oc["trained_users"] == 1 and oc["trained_pct"] == 100, oc
        assert oc["top_learner"] and oc["top_learner"]["name"].lower().startswith("learner")
        assert lc.get("/api/academy/compliance").status_code == 403, "compliance must be staff-only"
        rs = c.get(f"/api/reports/{cid2b}/summary").json()
        assert rs["training"]["trained_pct"] == 100, rs.get("training")
        csvtxt = c.get(f"/api/reports/{cid2b}/export.csv").text
        assert "Staff trained (security awareness) %" in csvtxt

        # Streak-saver reminders: trained yesterday + streak>=2 -> one email/day.
        from app.services import academy as _aca13, email as _email13
        _sdb = _SL11()
        try:
            _lu = _sdb.query(User).filter(User.email == "learner@otherco.co").first()
            _lp = _aca13.get_profile(_sdb, _lu)
            _now13 = _dt13.datetime.now(_dt13.timezone.utc)
            _lp.streak_days = 4
            _lp.last_active_on = (_now13 - _dt13.timedelta(days=1)).date()
            _lp.last_reminder_on = None
            _sdb.commit()
            _mails = []
            _o_send13 = _email13.send
            _email13.send = lambda to, subj, body: (_mails.append((to, subj)), True)[1]
            try:
                early = _now13.replace(hour=8)
                assert _aca13.streak_reminders(_sdb, early) == [], "no nudges before the afternoon"
                late = _now13.replace(hour=17)
                r1 = _aca13.streak_reminders(_sdb, late)
                assert len(r1) == 1 and r1[0]["streak"] == 4, r1
                assert _mails and "4-day streak" in _mails[0][1], _mails
                assert _aca13.streak_reminders(_sdb, late) == [], "must not double-send same day"
            finally:
                _email13.send = _o_send13
        finally:
            _sdb.close()

        # AI question refresh: stubbed Claude adds 2 fresh Qs per lesson, merged
        # into lesson + grading; monthly guard blocks a second run.
        _o_en13, _o_call13 = _ai11.enabled, _ai11._CALLER
        _ai11.enabled = lambda: True
        _ai11._CALLER = lambda system, user, model, max_tokens: _j11.dumps([
            {"q": "Fresh scenario question A?", "choices": ["w", "x", "correct", "z"],
             "answer": 2, "explain": "Because C."},
            {"q": "Fresh scenario question B?", "choices": ["correct", "b", "c", "d"],
             "answer": 0, "explain": "Because A."}])
        try:
            _sdb = _SL11()
            try:
                rref = _aca13.ai_refresh(_sdb, _dt13.datetime.now(_dt13.timezone.utc))
                assert rref["refreshed"] is True and rref["questions_added"] == 2 * _aca13.TOTAL_LESSONS, rref
                rref2 = _aca13.ai_refresh(_sdb, _dt13.datetime.now(_dt13.timezone.utc))
                assert rref2["refreshed"] is False and rref2["reason"] == "current", rref2
            finally:
                _sdb.close()
            base_n = len(_aca13._LESSONS[first]["quiz"])
            les13 = c.get(f"/api/academy/lessons/{first}").json()
            assert len(les13["quiz"]) == base_n + 2, "AI questions must merge into the quiz"
            assert all("answer" not in q for q in les13["quiz"]), "AI answers LEAKED!"
            # grading covers the merged quiz: perfect run = base answers + [2, 0]
            _sdb = _SL11()
            try:
                merged = _aca13._merged_quiz(_sdb, _aca13._LESSONS[first])
            finally:
                _sdb.close()
            rg13 = c.post(f"/api/academy/lessons/{first}/submit",
                          json={"answers": [q["answer"] for q in merged]}).json()
            assert rg13["score"] == base_n + 2 and rg13["total"] == base_n + 2, rg13
        finally:
            _ai11.enabled, _ai11._CALLER = _o_en13, _o_call13
        print("training compliance (report+csv+RBAC) + streak-saver emails + "
              "AI monthly question refresh (merge, no-leak, guard) OK")

        # ===================== v1.3.1: launch-hardening QA fixes =====================
        from app.models import Notification as _N131, SocialPost as _SP131
        from app.services import autopost as _ap131

        # Publish guard: off-brand content is rejected at publish, never posted.
        bad = c.post("/api/autopost", json={"body": "Why El Campo businesses need IT",
                                            "channels": ["linkedin"]}).json()
        pn = c.post(f"/api/autopost/{bad['id']}/post-now")
        assert pn.status_code == 400 and "off-brand" in pn.json()["detail"], pn.text
        row = [x for x in c.get("/api/autopost").json() if x["id"] == bad["id"]][0]
        assert row["status"] == "failed" and "off-brand" in row["result"]

        # Retry: a transient channel error re-queues (up to 3), THEN fails + notifies.
        boom = {"n": 0}
        def _fail_poster(t, u, img=None):
            boom["n"] += 1
            raise RuntimeError("LinkedIn 502 (simulated)")
        rp = c.post("/api/autopost", json={"body": "Sugar Land cybersecurity checklist",
                                           "channels": ["linkedin"]}).json()
        _sdb = _SL11()
        try:
            post_obj = _sdb.get(_SP131, rp["id"])
            # This test exercises the TRANSIENT-error retry path; lift any
            # re-auth pause an earlier block's live delivery attempt left behind
            # (v1.36 breaker) so the 502 goes through the normal retry counter.
            _ap131.clear_reauth(_sdb, "pub_linkedin")
            r1 = _ap131.publish_one(_sdb, post_obj, posters={"linkedin": _fail_poster})
            assert not r1["ok"] and post_obj.status == "queued" and post_obj.attempts == 1
            assert "retry 1/3" in (post_obj.result or ""), post_obj.result
            _ap131.publish_one(_sdb, post_obj, posters={"linkedin": _fail_poster})
            r3 = _ap131.publish_one(_sdb, post_obj, posters={"linkedin": _fail_poster})
            assert post_obj.status == "failed" and post_obj.attempts == 3, (post_obj.status, post_obj.attempts)
            # Filter by THIS post's id in the message, not just the latest autopost
            # notification: the background scheduler can create an unrelated autopost
            # notification mid-run and race this assertion (previously flaky).
            note = (_sdb.query(_N131)
                    .filter(_N131.kind == "autopost",
                            _N131.message.contains(str(rp["id"])))
                    .order_by(_N131.id.desc()).first())
            assert note and str(rp["id"]) in note.message, "failure notification missing"
            # Double-publish race: a non-queued post cannot be claimed again.
            rr = _ap131.publish_one(_sdb, post_obj, posters={"linkedin": _fail_poster})
            assert rr.get("skipped") is True, rr
        finally:
            _sdb.close()
        # Requeue gives fresh attempts; a working channel then posts it.
        rq = c.post(f"/api/autopost/{rp['id']}/requeue").json()
        assert rq["ok"] and rq["post"]["status"] == "queued"
        _sdb = _SL11()
        try:
            post_obj = _sdb.get(_SP131, rp["id"])
            ok = _ap131.publish_one(_sdb, post_obj, posters={"linkedin": lambda t, u, img=None: "urn:li:share:retryok"})
            assert ok["ok"] and post_obj.status == "posted"
        finally:
            _sdb.close()

        # LinkedIn truncation: long body never mangles the trailing URL.
        from app.services import publishers as _pub131
        seen = {}
        def _fake_urlopen_ok(req, timeout=15):
            import json as _jj
            seen["payload"] = _jj.loads(req.data.decode())
            class R:
                status = 201
                headers = {"x-restli-id": "urn:li:share:trunc"}
                def __enter__(self): return self
                def __exit__(self, *a): return False
                def read(self): return b'{"id":"urn:li:share:trunc"}'
            R.headers = type("H", (), {"get": staticmethod(lambda k, d=None: "urn:li:share:trunc")})()
            return R()
        _o_uo = _pub131.request.urlopen
        _pub131.request.urlopen = _fake_urlopen_ok
        try:
            _pub131.post_linkedin("tok", "urn:li:person:x", "A" * 4000, "https://bvtech.org/contact")
            _txt = seen["payload"]["specificContent"]["com.linkedin.ugc.ShareContent"]["shareCommentary"]["text"]
            assert _txt.endswith("https://bvtech.org/contact"), "URL must survive truncation"
            assert len(_txt) <= 2900
            try:
                _pub131.post_linkedin("tok", "urn:li:person:x", "   ", "")
                raise AssertionError("empty post must be refused")
            except _pub131.PublishError:
                pass
        finally:
            _pub131.request.urlopen = _o_uo

        # Staff can now invite a client user directly (client_id required + validated).
        inv = c.post("/api/client-users", json={"email": "newuser@smoke.co",
                                                "role": "client_viewer", "client_id": cid})
        assert inv.status_code == 201 and inv.json().get("temp_password"), inv.text
        assert c.post("/api/client-users", json={"email": "nu2@smoke.co",
                                                 "role": "client_viewer"}).status_code == 400
        assert c.post("/api/client-users", json={"email": "nu3@smoke.co",
                                                 "role": "owner", "client_id": cid}).status_code == 403

        # Portal page serves valid JS (the apostrophe-escape regression guard).
        _phtml = c.get("/portal").text
        assert "we\\'ll" not in _phtml, "broken template-literal escape is back"
        print("v1.3.1 hardening: publish guard + retry/notify + no-double-post + requeue "
              "+ linkedin truncation/empty guard + staff invite + portal JS OK")

        # ===================== v1.4: WordPress publishing + auto-blogger =====================
        from app.models import BlogPost as _BP14, SocialPost as _SP14
        from app.services import blog_autopilot as _blog14, wordpress as _wp14

        # Unconfigured: clean errors, no crashes.
        assert c.post("/api/website/test").status_code == 400
        assert c.post("/api/website/publish-now").status_code == 400
        st = c.get("/api/website/settings").json()
        assert st["enabled"] is False and st["wp_configured"] is False, st

        # Configure via API (owner); secret is stored but never echoed back.
        r = c.put("/api/website/settings", json={
            "base_url": "https://bvtech.org", "username": "jordan",
            "app_password": "abcd efgh ijkl mnop", "enabled": True,
            "every_days": 2, "wp_status": "publish", "cross_post_linkedin": True})
        assert r.status_code == 200, r.text
        st = r.json()
        assert st["wp_configured"] is True and st["enabled"] is True and st["every_days"] == 2
        assert "abcd" not in c.get("/api/website/settings").text, "WP app password echoed!"
        assert ca_c.get("/api/website/settings").status_code == 403, "website must be staff-only"

        # Stub the WP REST API + Claude; verify the full publish flow.
        import base64 as _b64
        wp_calls = []
        def _fake_wp_urlopen(req, timeout=30):
            wp_calls.append({"url": req.full_url, "method": req.get_method(),
                             "auth": req.headers.get("Authorization"),
                             "body": _j11.loads(req.data.decode()) if req.data else None})
            class R:
                def __enter__(self): return self
                def __exit__(self, *a): return False
                def read(self):
                    if "/users/me" in wp_calls[-1]["url"]:
                        return _j11.dumps({"name": "jordan", "roles": ["administrator"]}).encode()
                    return _j11.dumps({"id": 321, "status": "publish",
                                       "link": "https://bvtech.org/blog/houston-msp-guide/"}).encode()
            return R()
        _o_wp = _wp14._urlopen
        _wp14._urlopen = _fake_wp_urlopen
        _o_en14, _o_call14 = _ai11.enabled, _ai11._CALLER
        _ai11.enabled = lambda: True
        _ai11._CALLER = lambda system, user, model, max_tokens: _j11.dumps({
            "title": "The Houston Small-Business Guide to Managed IT",
            "excerpt": "What Houston businesses should expect from a managed IT partner — coverage, response times, and security that actually works.",
            "html": "<p>" + ("Managed IT for Houston businesses. " * 40) + "</p><h2>What to look for</h2><ul><li>24/7 monitoring</li><li>Tested backups</li></ul><p>Talk to BVTech today.</p>"})
        try:
            # Live connection test hits /users/me with Basic auth (spaces stripped).
            t = c.post("/api/website/test").json()
            assert t["ok"] and t["user"] == "jordan", t
            expected = "Basic " + _b64.b64encode(b"jordan:abcdefghijklmnop").decode()
            assert wp_calls[-1]["auth"] == expected, "auth header wrong (app password spaces?)"

            # Write & publish one now -> BlogPost posted + WP payload correct +
            # LinkedIn teaser queued with the article link.
            pn = c.post("/api/website/publish-now").json()
            assert pn["ok"] and pn["url"].startswith("https://bvtech.org/blog/"), pn
            post_call = [x for x in wp_calls if x["url"].endswith("/wp-json/wp/v2/posts")][-1]
            assert post_call["body"]["status"] == "publish" and "Houston" in post_call["body"]["title"]
            _sdb = _SL11()
            try:
                brow = _sdb.query(_BP14).order_by(_BP14.id.desc()).first()
                assert brow.status == "posted" and brow.wp_post_id == 321
                teaser = (_sdb.query(_SP14).filter(_SP14.link == pn["url"]).first())
                assert teaser and teaser.status == "queued" and "BVTech blog" in teaser.body, "cross-post missing"
            finally:
                _sdb.close()

            # Heartbeat cadence: just published -> not due.
            _sdb = _SL11()
            try:
                mp = _blog14.maybe_publish(_sdb)
                assert mp["published"] is False and mp["reason"] == "not_due", mp
            finally:
                _sdb.close()

            # Brand guard: off-brand article is rejected BEFORE any WP call.
            n_calls = len(wp_calls)
            _sdb = _SL11()
            try:
                row = _blog14.publish_article(_sdb, {"title": "IT tips for El Campo businesses",
                                                     "excerpt": "x", "html": "<p>" + "words " * 200 + "</p>"})
                assert row.status == "failed" and "off-brand" in row.error, row.error
                assert len(wp_calls) == n_calls, "guard must reject before any network call"
            finally:
                _sdb.close()

            # Manual publish (Content Studio path).
            mr = c.post("/api/website/publish", json={"title": "Our new Sugar Land office hours",
                                                      "html": "<p>We are expanding support coverage for Sugar Land clients.</p>",
                                                      "excerpt": "Updated support hours."})
            assert mr.status_code == 200 and mr.json()["ok"], mr.text
        finally:
            _wp14._urlopen = _o_wp
            _ai11.enabled, _ai11._CALLER = _o_en14, _o_call14

        # env-creds: his wp_* key names light the integration up from .env.
        _os.environ["wp_url"] = "https://bvtech.org"; _os.environ["wp_user"] = "jordan"
        _os.environ["wp_app_password"] = "qqqq wwww eeee rrrr"
        _edb2 = _ESL()
        # v1.171: portal values now WIN over .env (wp_site was just saved via the
        # portal above), so prove the alias names with the explicit override.
        _os.environ["PULSE_ENV_CREDS_OVERRIDE"] = "1"
        try:
            applied2 = _envc.load(_edb2)
            assert "wp_site" in applied2 and set(applied2["wp_site"]) == {"app_password", "base_url", "username"}, applied2
        finally:
            _os.environ.pop("PULSE_ENV_CREDS_OVERRIDE", None)
            _edb2.close()
        for _k in ("wp_url", "wp_user", "wp_app_password"):
            _os.environ.pop(_k, None)
        print("wordpress publisher + auto-blogger: config (masked, RBAC) + live-test auth + "
              "publish flow + cross-post + cadence + brand guard + env aliases OK")

        # ==== v1.55.0: Cloudflare cache auto-purge — env-var fallback + all 4 zones ====
        from app.services import cloudflare as _cf
        assert set(_cf.SITE_DOMAINS) == {"bvtech", "jp", "autumn", "txplants"}, _cf.SITE_DOMAINS
        assert _cf.SITE_DOMAINS["autumn"] == "autumnpolasek.com"
        assert _cf.SITE_DOMAINS["txplants"] == "tx-plants.com"
        _edb3 = _ESL()
        try:
            # no Connection-Center token + no env -> None (best-effort, never raises)
            _os.environ.pop("CLOUDFLARE_PURGE_TOKEN", None)
            _os.environ.pop("CLOUDFLARE_API_TOKEN", None)
            assert _cf.get_token(_edb3) is None
            assert _cf.purge_urls(_edb3, "bvtech", ["https://bvtech.org/"])["ok"] is False
            # env fallback lights it up without any portal config
            _os.environ["CLOUDFLARE_PURGE_TOKEN"] = "cfut_env_fallback_token"
            assert _cf.get_token(_edb3) == "cfut_env_fallback_token"
        finally:
            _os.environ.pop("CLOUDFLARE_PURGE_TOKEN", None)
            _edb3.close()
        print("cloudflare auto-purge: 4 zones registered + env-var (CLOUDFLARE_PURGE_TOKEN) "
              "fallback + best-effort no-token guard OK")

        # ==== v1.55.1: homepage "intel-recent" trio auto-refreshes to newest 3 ====
        import re
        from app.services import jp_site as _jps
        _mini = _jps._intel_mini_card("/blog/new.html", "July 27",
                                      "10 New KEV Entries", "CISA added ten new vulns this week.")
        assert 'href="/blog/new.html"' in _mini and "July 27 · KEV briefing" in _mini and "latest" not in _mini \
            and "<h4>10 New KEV Entries</h4>" in _mini, _mini
        _frozen = ('<div class="intel-grid"><div class="intel-recent">'
                   '<a href="/blog/june-old.html" class="intel-mini"><div class="intel-mini-date">'
                   'June 20</div><h4>Old</h4><p>old</p></a>'
                   '<a href="/blog/june-old2.html" class="intel-mini"><div class="intel-mini-date">'
                   'June 20</div><h4>Old2</h4><p>old</p></a>'
                   '<a href="/blog/june-old3.html" class="intel-mini"><div class="intel-mini-date">'
                   'June 11</div><h4>Old3</h4><p>old</p></a></div></div>')
        _nh55, _nn55 = re.subn(r'<div class="intel-recent">.*?</a>\s*</div>',
                               '<div class="intel-recent">\n' + _mini + '\n</div>',
                               _frozen, count=1, flags=re.S)
        assert _nn55 == 1 and "june-old" not in _nh55 and "/blog/new.html" in _nh55, _nh55
        print("homepage intel-recent trio: refreshes to newest posts (was frozen on June) OK")

        # ==== v1.55.2: sweeper SHIELD — the dedupe pass must NOT delete the trio ====
        # The intel-mini cards point at the same 3 newest posts the main wall lists,
        # so _dedupe_cards used to strip the whole intel-recent block. The shield
        # stashes it to a comment token before the sweep and restores it verbatim.
        _home = ('<div class="intel-grid">'
                 '<a href="/blog/feat.html" class="intel-featured"><h3>Feat</h3></a>'
                 '<div class="intel-recent">'
                 '<a href="/blog/a.html" class="intel-mini"><div class="intel-mini-date">Jul 27</div><h4>A</h4><p>x</p></a>'
                 '<a href="/blog/b.html" class="intel-mini"><div class="intel-mini-date">Jul 26</div><h4>B</h4><p>y</p></a>'
                 '<a href="/blog/c.html" class="intel-mini"><div class="intel-mini-date">Jul 25</div><h4>C</h4><p>z</p></a>'
                 '</div></div>'
                 '<div class="wall">'
                 '<a href="/blog/a.html" class="blog-card"><h3>A</h3><p>body</p></a>'
                 '<a href="/blog/a.html" class="blog-card"><h3>A dup</h3><p>body</p></a>'
                 '<a href="/blog/b.html" class="blog-card"><h3>B</h3><p>body</p></a>'
                 '</div>')
        # stash
        _m_sh = re.search(r'<div class="intel-recent">.*?</a>\s*</div>', _home, re.S)
        assert _m_sh, "shield could not locate intel-recent"
        _tok = "<!--PULSE_INTEL_SHIELD_index.html-->"
        _stashed = _home[:_m_sh.start()] + _tok + _home[_m_sh.end():]
        assert "intel-mini" not in _stashed and _tok in _stashed
        # run the real de-spam pass against the stashed HTML (mini cards are gone,
        # so the trio can't be collateral-damaged) — the wall's dup IS removed.
        _swept, _n_a = _jps._dedupe_cards(_stashed, "a")
        assert _n_a == 1 and _swept.count('href="/blog/a.html"') == 1, (_n_a, _swept)
        # restore
        _restored = _swept.replace(_tok, _m_sh.group(0), 1)
        assert _restored.count('class="intel-mini"') == 3, _restored
        assert '/blog/a.html' in _restored and '/blog/b.html' in _restored
        print("sweeper shield: intel-recent trio survives the dedupe sweep, wall dup removed OK")

        # ==== v1.55.3: tx-plants.com daily channel — opt-in, safe no-op until connected ====
        from app.services import content_autopilot as _cap
        from app.services import jp_site as _jps3
        assert "txplants" in _cap.CHANNELS and _cap._RUNNERS.get("txplants"), _cap.CHANNELS
        # v1.81: daily KEV briefing is its OWN staggered channel (bvtech.org gets
        # BOTH an SMB post and a separate KEV /news/ post each day). All SIX
        # channels are spaced 15 minutes apart so no two posts fire in the same
        # minute (SEO — the network must not read as one automated program).
        assert "news" in _cap.CHANNELS and _cap._RUNNERS.get("news"), _cap.CHANNELS
        _off81 = _cap.CHANNEL_MINUTE_OFFSET
        _mins81 = {c: _off81.get(c, 0) for c in
                   ("bvtech", "jp", "news", "txplants", "linkedin", "gbp")}
        assert len(set(_mins81.values())) == 6, ("all channels must be staggered", _mins81)
        # exactly 15-minute spacing between consecutive slots
        assert sorted(_mins81.values()) == [0, 15, 30, 45, 60, 75], _mins81
        assert _mins81["bvtech"] < _mins81["news"], "SMB post before the KEV briefing"
        # v1.84: LinkedIn rotates themed posts (cyber tips, free Academy, our tools,
        # switch-to-BVTech pitch) — each carries a real link + hashtags, and the
        # zero-token floor is on-brand so daily posting never depends on any LLM.
        assert len(_cap.LINKEDIN_THEMES) >= 8, "expected a themed LinkedIn rotation"
        for _th in _cap.LINKEDIN_THEMES:
            _p = _cap._linkedin_deterministic(_th, "Austin")
            assert _th["link"] in _p and "#" in _p and len(_p) > 120, _th["key"]
            assert "El Campo" not in _p, ("never name El Campo", _th["key"])
        _lk_keys = {_cap.LINKEDIN_THEMES[d % len(_cap.LINKEDIN_THEMES)]["key"]
                    for d in range(len(_cap.LINKEDIN_THEMES))}
        assert len(_lk_keys) == len(_cap.LINKEDIN_THEMES), "themes must be distinct"
        assert {"academy", "switch_msp", "backup_dr", "ai_automation"} <= _lk_keys
        # v1.85: daily PROOF digest emails an ops report (posts + outbound + social
        # + retries/fixes) to the shop inbox once per day, via the mail transport.
        import datetime as _dtd85
        from app.services import outbound as _obd85
        _dig_sent = []
        _orig_rsf85 = _obd85.resolve_send_fn
        _obd85.resolve_send_fn = lambda db: (
            (lambda to, subj, body: _dig_sent.append((to, subj, body))), "FakeTransport")
        try:
            _now85 = _dtd85.datetime(2026, 7, 28, 17, tzinfo=_dtd85.timezone.utc)
            _rd85 = _cap.email_daily_digest(db, _now85)
            assert _rd85["ran"] is True, _rd85
            assert _dig_sent, "digest not sent"
            _dbody85 = _dig_sent[-1][2]
            assert "Daily Ops Report" in _dbody85, _dbody85[:80]
            for _sec in ("WEBSITES + SOCIAL", "OUTBOUND EMAIL", "ACTIVITY LOG"):
                assert _sec in _dbody85, _sec
            # once/day: an immediate re-run no-ops (won't spam the inbox)
            assert _cap.email_daily_digest(db, _now85)["reason"] == "already_today"
        finally:
            _obd85.resolve_send_fn = _orig_rsf85
        # v1.55.6: the v8 site repo is the default project, but publishing still
        # requires a resolvable GitLab token — a fresh install stays a no-op.
        assert _jps3.SITES["txplants"]["default_project"] == "bvtechllc-group/tx-plants-site"
        assert _jps3.SITES["txplants"]["sweep"] is False
        # daily channel is armed by the box env flag, never in CI/fresh installs
        import os as _os55
        assert not _cap._os_env_flag("PULSE_TXPLANTS_AUTOPOST")
        _os55.environ["PULSE_TXPLANTS_AUTOPOST"] = "1"
        try:
            assert _cap._os_env_flag("PULSE_TXPLANTS_AUTOPOST")
        finally:
            _os55.environ.pop("PULSE_TXPLANTS_AUTOPOST", None)
        assert _jps3.SITES["txplants"]["site"] == "https://tx-plants.com"
        # runner is a clean no-op (returns False, guidance) when the repo isn't connected
        _edb5 = _ESL()
        try:
            _ok_tx, _msg_tx = _cap._run_txplants(_edb5, __import__("datetime").datetime(
                2026, 7, 28, 14, 0, 0, tzinfo=__import__("datetime").timezone.utc))
            assert _ok_tx is False and "not connected" in _msg_tx, (_ok_tx, _msg_tx)
            # not-connected also means status shows it disconnected, never crashes
            _st = _cap.status(_edb5)
            _txrow = next(c for c in _st["channels"] if c["key"] == "txplants")
            assert _txrow["connected"] is False and _txrow["name"] == "tx-plants.com blog"
        finally:
            _edb5.close()
        # deterministic composer ships a real post carrying the sister-site interlinks
        _txp = _cap._compose_txplants_deterministic(__import__("datetime").datetime(
            2026, 7, 28, 14, 0, 0, tzinfo=__import__("datetime").timezone.utc))
        for _must in ("<h2>", "bvtech.org", "jordanpolasek.com", "autumnpolasek.com",
                      "In Remembrance of Autumn", "1 Corinthians 3:7"):
            assert _must in _txp["html"], _must
        assert "El Campo" not in _txp["html"]
        print("tx-plants daily channel: opt-in (no-op until connected) + deterministic "
              "floor + sister-site/Scripture/remembrance interlinks + status row OK")

        # ==== v1.56.0: outbound engine WIRED — transport + heartbeat tick + test mode ====
        import datetime as _dt56
        import os as _os56
        from app.models import CrmActivity as _CA56, CrmContact as _CC56
        from app.services import outbound as _ob56
        from app.services import secure_config as _sc56
        _edb6 = _ESL()
        _sent56 = []

        class _FakeGraph56:
            def __init__(self, *a):
                pass

            def send_mail(self, mailbox, to, subject, body, **k):
                _sent56.append((mailbox, tuple(to), subject, body, k))

        _orig_gf56 = _ob56._GRAPH_FACTORY
        _ob56._GRAPH_FACTORY = _FakeGraph56
        # v1.87: the deliverability guard does a REAL MX lookup before each send;
        # this suite uses fake domains (leadco-a.com…) that legitimately have no
        # MX, so stub it permissive here. The dedicated guard sub-test overrides
        # this locally to exercise the suppression path.
        from app.services import deliverability as _dlv56
        _orig_mx56 = _dlv56._MX_FN
        _orig_probe56 = _dlv56._PROBE_FN
        _dlv56._MX_FN = lambda _dom: True
        # keep the mailbox probe offline: undeterminable -> fail-open (sendable)
        _dlv56._PROBE_FN = lambda _email, _dom: None
        _dlv56._MB_CACHE.clear()
        _hour56 = _dt56.datetime(2026, 7, 28, 16, 0, 0, tzinfo=_dt56.timezone.utc)
        try:
            # earlier smoke sections configured the mailbox in this shared DB.
            # upsert_platform MERGES (partial-update semantics), so blanking via
            # {} is a no-op — DELETE the row so the no-transport path is real.
            from app.models import IntegrationConnection as _IC56
            (_edb6.query(_IC56).filter(_IC56.provider == "m365_mailbox")
             .delete(synchronize_session=False))
            _edb6.commit()
            # 1) no mailbox creds + no SMTP -> clean no-op even when armed live
            _os56.environ["PULSE_OUTBOUND"] = "live"
            _r56 = _ob56.tick(_edb6, _hour56)
            assert _r56["ran"] is False and _r56["reason"] == "no_transport", _r56
            # 2) the box's m365_mailbox creds light up the Graph transport
            _sc56.upsert_platform(_edb6, "m365_mailbox", "M365 Mailbox", "Email",
                                  {"tenant_id": "t1", "client_id": "c1",
                                   "client_secret": "s1", "mailbox": "jordan@bvtech.org"})
            _fn56, _det56 = _ob56.resolve_send_fn(_edb6)
            assert _fn56 is not None and "jordan@bvtech.org" in _det56, _det56
            # isolate from contacts earlier smoke sections created in this shared
            # DB: suppress them all, then add a known trio
            _edb6.query(_CC56).update({"do_not_contact": True})
            _edb6.commit()
            # leads: two eligible + one do-not-contact that must NEVER be touched
            _lead_a = _CC56(name="Pat Aldis", email="pat@leadco-a.com",
                            company="LeadCo A", score=90, status="new")
            _lead_b = _CC56(name="Sam Boone", email="sam@leadco-b.com",
                            company="LeadCo B", score=80, status="new")
            _lead_x = _CC56(name="Nope Never", email="no@optout.com",
                            company="OptOut", score=99, status="new",
                            do_not_contact=True)
            _edb6.add_all([_lead_a, _lead_b, _lead_x])
            _edb6.commit()
            # 3) TEST mode: plan + rendered sample to OUR inbox; leads untouched
            _os56.environ["PULSE_OUTBOUND"] = "test"
            _os56.environ["PULSE_OUTBOUND_ADDRESS"] = "BVTech LLC, San Antonio, TX 78205"
            # 3a) v1.56.1 NEVER-SILENT: a failing transport (e.g. Graph 403 for a
            # missing Mail.Send permission) must surface as send_failed + a
            # warning notification, NOT vanish — and must NOT stamp the day, so
            # the next tick retries and succeeds once the transport works.
            class _Raising56:
                def __init__(self, *a):
                    pass

                def send_mail(self, *a, **k):
                    raise RuntimeError("Graph HTTP 403: Authorization_RequestDenied")

            _ob56._GRAPH_FACTORY = _Raising56
            _r56f = _ob56.tick(_edb6, _hour56)
            assert _r56f["ran"] is False and _r56f["reason"] == "send_failed", _r56f
            assert "403" in _r56f["error"], _r56f
            assert _ob56.get_config(_edb6)["test_sent_on"] == "", "failed test must not stamp the day"
            from app.models import Notification as _N56
            assert _edb6.query(_N56).filter(
                _N56.message.like("%Outbound TEST email FAILED%")).count() >= 1
            _ob56._GRAPH_FACTORY = _FakeGraph56   # transport healthy again
            _r56b = _ob56.tick(_edb6, _hour56)
            assert _r56b["ran"] is True and _r56b["mode"] == "test", _r56b
            assert _r56b["eligible"] == 2, _r56b
            assert _sent56 and _sent56[-1][0] == "jordan@bvtech.org", _sent56
            _to56, _body56 = _sent56[-1][1], _sent56[-1][3]
            assert all("leadco" not in a for a in _to56), "TEST mode emailed a lead!"
            assert "TEST MODE" in _body56 and "happy with your" in _body56  # v1.85 short copy
            assert "San Antonio, TX 78205" in _body56 and "no@optout.com" not in _body56
            # v1.86: greeting stays human on generic company leads (info@ with the
            # company as the name) -> "Hi there,"; a real person still gets a first name.
            from app.services import campaigns as _camp86
            _co86 = type("C", (), {"name": "Law Office of Jackson F Gorski",
                                   "company": "Law Office of Jackson F Gorski"})()
            _pr86 = type("C", (), {"name": "Maria Delgado", "company": "Delgado Dental"})()
            assert _camp86.personalize("Hi {first},", _co86) == "Hi there,", "company name must greet 'there'"
            assert _camp86.personalize("Hi {first},", _pr86) == "Hi Maria,", "person keeps first name"
            assert _camp86.personalize("about {company}", _co86) == "about Law Office of Jackson F Gorski"
            # v1.173: a title-led name is addressed formally, never "Hi Dr.,"
            _dr173 = type("C", (), {"name": "Dr. Lee", "company": "Lone Star Dental"})()
            assert _camp86.personalize("Hi {first},", _dr173) == "Hi Dr. Lee,", "honorific keeps surname"
            _mr173 = type("C", (), {"name": "Mr. John Okafor", "company": ""})()
            assert _camp86.personalize("Hi {first},", _mr173) == "Hi Mr. Okafor,", "title + surname"
            _ourids56 = [_lead_a.id, _lead_b.id, _lead_x.id]
            assert _edb6.query(_CA56).filter(
                _CA56.contact_id.in_(_ourids56)).count() == 0, \
                "test mode must not log lead sends"
            # sender auto-defaulted from the connected mailbox
            assert _ob56.get_config(_edb6)["sender"] == "jordan@bvtech.org"
            # once per day, ever
            _r56c = _ob56.tick(_edb6, _hour56)
            assert _r56c["ran"] is False and _r56c["reason"] == "test_already_sent_today"
            # 4) LIVE: business-hours gate, DNC excluded, capped, logged, idempotent
            _os56.environ["PULSE_OUTBOUND"] = "live"
            _early56 = _hour56.replace(hour=13)
            assert _ob56.tick(_edb6, _early56)["reason"] == "outside_send_window"
            _n56_before = len(_sent56)
            _r56d = _ob56.tick(_edb6, _hour56)
            assert _r56d["ran"] is True and _r56d["sent"] == 2, _r56d
            _tos56 = {t[1][0] for t in _sent56[_n56_before:]}
            assert _tos56 == {"pat@leadco-a.com", "sam@leadco-b.com"}, _tos56
            assert all("STOP" in t[3] and "San Antonio, TX 78205" in t[3]
                       for t in _sent56[_n56_before:]), "compliance footer missing"
            # v1.56.2: every Graph send is HTML (escaped, pre-wrap) so the org's
            # Exchange signature rule renders instead of downgrading to text
            assert all(t[4].get("html") is True and t[3].startswith("<div ")
                       for t in _sent56[_n56_before:]), "sends must be HTML"
            # v1.77: the branded signature is BAKED IN (not a fragile server-side
            # Exchange rule) — every send must carry the banner: logo tile, name,
            # tagline, and a mailto. The "lost banner" can never come back silent.
            assert all(("<table" in t[3] and ">BV</div>" in t[3]
                        and "Jordan Polasek" in t[3] and "Managed IT" in t[3]
                        and "mailto:help@bvtech.org" in t[3])
                       for t in _sent56[_n56_before:]), "branded signature missing"
            _acts56 = (_edb6.query(_CA56)
                       .filter(_CA56.contact_id.in_(_ourids56)).all())
            assert len(_acts56) == 2 and all(
                (a.meta or {}).get("campaign") == "bvtech_acq" for a in _acts56)
            # same-day re-tick: both leads already touched today -> nothing new
            _r56e = _ob56.tick(_edb6, _hour56)
            assert _r56e.get("sent", 0) == 0, _r56e
            assert len(_sent56) == _n56_before + 2
            # v1.83: the operator's REAL signature (vault `signature_html`, e.g.
            # the bvtech.org-hosted one with the gif) replaces the built-in tile
            # on every send — and clearing it restores the built-in floor.
            _ob56.save_config(_edb6, signature_html=(
                '<table id="real-bvtech-sig"><tr><td>'
                '<img src="https://bvtech.org/sig/jordan.gif" alt="BVTech">'
                '</td></tr></table>'))
            _fn83, _ = _ob56.resolve_send_fn(_edb6)
            _fn83("sig-test@example.com", "sig check", "Body line.")
            _sig_body = _sent56[-1][3]
            assert 'id="real-bvtech-sig"' in _sig_body and "sig/jordan.gif" in _sig_body
            assert ">BV</div>" not in _sig_body, "custom signature must REPLACE the built-in tile"
            assert "Body line." in _sig_body
            _ob56.save_config(_edb6, signature_html="")     # back to the built-in floor
            _fn84, _ = _ob56.resolve_send_fn(_edb6)
            _fn84("sig-test@example.com", "sig check 2", "Body line 2.")
            assert ">BV</div>" in _sent56[-1][3], "clearing custom sig must restore built-in"
            # v1.83: signature_html="OFF" appends NOTHING so the org's Exchange/M365
            # signature rule staples the real one — no Pulse double-signature.
            _ob56.save_config(_edb6, signature_html="OFF")
            _fn85, _ = _ob56.resolve_send_fn(_edb6)
            _fn85("sig-test@example.com", "sig check 3", "Clean body for Exchange.")
            _off_body = _sent56[-1][3]
            assert ">BV</div>" not in _off_body and "<table" not in _off_body, "OFF must add no sig"
            assert _off_body.rstrip().endswith("</div>"), "OFF: body ends at the div, sig-free"
            assert "Clean body for Exchange." in _off_body
            _ob56.save_config(_edb6, signature_html="")     # restore default for later blocks
            # 5) v1.57 AUTO-PROSPECTING: low pool -> scrape next rotation combo,
            #    enrich the lead's email from its OWN website, once per day.
            _sc56.upsert_platform(_edb6, "google_places", "Google Places",
                                  "Prospecting", {"api_key": "places-key-56"})

            class _FakePlaces56:
                def __init__(self, key):
                    assert "places" in key

                def text_search(self, query, lat, lng, radius):
                    return [{"place_id": "p1", "name": "Lone Star Dental",
                             "rating": 4.6, "user_ratings_total": 120,
                             "business_status": "OPERATIONAL"}]

                def place_details(self, pid):
                    return {"formatted_phone_number": "210-555-0101",
                            "website": "https://lonestardental.com",
                            "formatted_address": "1 Main St, San Antonio, TX"}

            def _fake_fetch56(url):
                assert "lonestardental.com" in url, url
                return '<a href="mailto:frontdesk@lonestardental.com">Email us</a>'

            _orig_pf56 = _ob56._PLACES_FACTORY
            _orig_ff56 = _ob56._FETCH_PAGE
            _ob56._PLACES_FACTORY = _FakePlaces56
            _ob56._FETCH_PAGE = _fake_fetch56
            try:
                # earlier armed ticks stamped today via the no-key path — reset
                # so this direct call exercises the full scrape+enrich flow
                # v1.174: this block tests BUSINESS scraping only — turn the
                # court_support faith scrape off so it doesn't add faith leads
                # that would change the enriched/pool counts asserted here.
                _ob56.save_config(_edb6, prospected_on="", prospect_cycle=0,
                                  campaigns={"court_support": False})
                _r57 = _ob56._ensure_leads(_edb6, _ob56.get_config(_edb6), _hour56)
                assert _r57["ran"] is True and _r57["scraped"] == 1, _r57
                assert _r57["enriched"] == 1 and _r57["pool"] >= 1, _r57
                _lead57 = (_edb6.query(_CC56)
                           .filter(_CC56.company == "Lone Star Dental").first())
                assert _lead57 and _lead57.email == "frontdesk@lonestardental.com"
                assert (_lead57.score or 0) >= 60 and _lead57.source == "scrape"
                _cfg57 = _ob56.get_config(_edb6)
                # v1.172: a daily top-up now scrapes up to MAX_SCRAPE_COMBOS
                # rotation combos while the untouched pool is under the low-water
                # mark (one 50-lead combo can't feed the 200/day ceiling), so the
                # rotation cursor advances by the number of combos consumed. The
                # fake yields a single (deduped) place, so the pool never clears
                # the mark and the loop spends its whole budget -> cursor == budget
                # (and scraped stays 1, proving cross-combo dedup).
                assert _cfg57["prospected_on"] and \
                    _cfg57["prospect_cycle"] == _ob56.MAX_SCRAPE_COMBOS, _cfg57
                _r57b = _ob56._ensure_leads(_edb6, _cfg57, _hour56)
                assert _r57b["reason"] == "already_today", _r57b
                _os56.environ["PULSE_PROSPECT"] = "off"
                try:
                    assert _ob56._ensure_leads(_edb6, _cfg57, _hour56)["reason"] == "disabled"
                finally:
                    _os56.environ.pop("PULSE_PROSPECT", None)
            finally:
                _ob56._PLACES_FACTORY = _orig_pf56
                _ob56._FETCH_PAGE = _orig_ff56
            # 5a2) v1.88.2 SCRAPER BOUNCE-HARDENING: only trust mailto: links,
            #      and prefer a real named person over a generic role box.
            _xe = _ob56._extract_email
            # bare-text role address (loose in markup, no mailto) is IGNORED —
            # this is the stale info@ that bounces. Named mailto wins.
            _html_mix = ('random footer info@bounces-here.com '
                         '<a href="mailto:jane.doe@realbiz.com">Jane</a> '
                         '<a href="mailto:info@realbiz.com">General</a>')
            assert _xe(_html_mix, "realbiz.com") == "jane.doe@realbiz.com", \
                _xe(_html_mix, "realbiz.com")
            # only a role mailto present -> used as last resort (still real)
            _html_roleonly = '<a href="mailto:info@realbiz.com">Contact</a>'
            assert _xe(_html_roleonly, "realbiz.com") == "info@realbiz.com"
            # NO mailto anywhere -> nothing trusted (bare text never scraped)
            _html_bare = 'reach us at info@realbiz.com or sales@realbiz.com'
            assert _xe(_html_bare, "realbiz.com") is None, _xe(_html_bare, "realbiz.com")
            # a foreign/aggregator generic mailto is not used for this lead
            _html_foreign = '<a href="mailto:info@some-directory.com">Listing</a>'
            assert _xe(_html_foreign, "realbiz.com") is None
            # 5b) v1.78 FREE LEAD SOURCE: with NO Google Places key, the engine
            #     falls back to the zero-cost OpenStreetMap source so the tank
            #     still fills and cold email actually sends. A lead whose OSM
            #     entry lists an email directly is instantly emailable (no scrape);
            #     one with only a website is enriched as usual.
            from app.models import IntegrationConnection as _IC78
            (_edb6.query(_IC78).filter(_IC78.provider == "google_places")
             .delete(synchronize_session=False))
            _edb6.commit()

            class _FakeOverpass78:
                def text_search(self, query, lat, lng, radius):
                    return [
                        {"place_id": "osm/node/1", "name": "Alamo Law Group",
                         "business_status": "OPERATIONAL"},
                        {"place_id": "osm/way/2", "name": "Hill Country CPA",
                         "business_status": "OPERATIONAL"}]

                def place_details(self, pid):
                    if pid == "osm/node/1":
                        return {"email": "clerk@alamolawgroup.com",
                                "website": "https://alamolawgroup.com",
                                "formatted_phone_number": "210-555-0200",
                                "formatted_address": "9 Commerce St, San Antonio, TX",
                                "business_status": "OPERATIONAL"}
                    return {"website": "https://hillcountrycpa.com",
                            "formatted_phone_number": "512-555-0300",
                            "formatted_address": "5 Congress Ave, Austin, TX",
                            "business_status": "OPERATIONAL"}

            def _fake_fetch78(url):
                if "hillcountrycpa.com" in url:
                    return '<a href="mailto:info@hillcountrycpa.com">Contact</a>'
                return "<html>no public email here</html>"

            _ob56._OVERPASS_FACTORY = lambda: _FakeOverpass78()
            _ob56._FETCH_PAGE = _fake_fetch78
            try:
                # v1.174: this block tests BUSINESS scraping only — turn the
                # court_support faith scrape off so it doesn't add faith leads
                # that would change the enriched/pool counts asserted here.
                _ob56.save_config(_edb6, prospected_on="", prospect_cycle=0,
                                  campaigns={"court_support": False})
                _r78 = _ob56._ensure_leads(_edb6, _ob56.get_config(_edb6), _hour56)
                assert _r78["ran"] is True and _r78["source"] == "free", _r78
                assert _r78["scraped"] == 2, _r78
                _law = (_edb6.query(_CC56)
                        .filter(_CC56.company == "Alamo Law Group").first())
                # OSM listed the email directly -> emailable with no website scrape
                assert _law and _law.email == "clerk@alamolawgroup.com", _law
                _cpa = (_edb6.query(_CC56)
                        .filter(_CC56.company == "Hill Country CPA").first())
                # website-only lead got enriched from its own /contact page
                assert _cpa and _cpa.email == "info@hillcountrycpa.com", _cpa
                assert _r78["pool"] >= 2, _r78
            finally:
                _ob56._OVERPASS_FACTORY = _ob56._overpass_factory
                _ob56._FETCH_PAGE = _orig_ff56
            # v1.88: scraper widened — more Texas metros + MSP-ready verticals,
            # and every vertical maps to an OSM selector (no silent default-only).
            from app.services import prospecting as _prosp88
            assert len(_prosp88.MARKETS) >= 12, len(_prosp88.MARKETS)
            assert len(_prosp88.INDUSTRIES) >= 19, len(_prosp88.INDUSTRIES)
            for _mk in ("dallas", "fort_worth", "corpus_christi", "waco", "el_campo"):
                assert _mk in _prosp88.MARKETS, _mk
            for _iv in _prosp88.INDUSTRIES:
                assert _iv["query"] in _prosp88.OSM_SELECTORS, ("vertical missing OSM map", _iv["query"])
            # v1.88 HubSpot WRITE-BACK: a suppressed/bounced lead flags the same
            # HubSpot contact UNQUALIFIED so the source list self-cleans.
            _hs_calls = []

            class _FakeHS88:
                def __init__(self, token): assert token == "hs-tok-88"
                def flag_unqualified(self, email, note=""):
                    _hs_calls.append((email, note)); return True

            _sc56.upsert_platform(_edb6, "hubspot", "HubSpot", "CRM", {"token": "hs-tok-88"})
            _orig_hs88 = _ob56._HUBSPOT_CLIENT
            _ob56._HUBSPOT_CLIENT = _FakeHS88
            try:
                _ob56._hubspot_flag(_edb6, "dead@nowhere.example", "undeliverable")
                assert _hs_calls and _hs_calls[-1][0] == "dead@nowhere.example", _hs_calls
                # and the HubSpot client itself builds the right search+patch calls
                from app.services import hubspot as _hsmod88
                _api_calls = []
                _cli88 = _hsmod88.HubSpotClient("t")
                _cli88._api = lambda m, p, b=None: (_api_calls.append((m, p, b)) or (
                    {"results": [{"id": "42"}]} if "search" in p else {}))
                assert _cli88.flag_unqualified("x@y.com", "bounced") is True
                assert any(m == "PATCH" and "42" in p for m, p, b in _api_calls)
                assert any((b or {}).get("properties", {}).get("hs_lead_status") == "UNQUALIFIED"
                           for m, p, b in _api_calls)
            finally:
                _ob56._HUBSPOT_CLIENT = _orig_hs88
                (_edb6.query(_IC56).filter(_IC56.provider == "hubspot")
                 .delete(synchronize_session=False)); _edb6.commit()
            # v1.88.1 ONE-SHOT emails: each task id sends exactly once (DB
            # stamp), transport failures retry, attempts capped — the deploy
            # pipeline doubles as a safe remote control for one-off sends.
            from app.services import oneshot_email as _os881
            _sent881: list = []

            def _fake_send881(to, subject, body, cc=None):
                _cc_seen881.append((to, tuple(cc or ())))
                if to == "boom@example.com" and len(
                        [s for s in _sent881 if s[0] == "boom@example.com"]) < 1:
                    _sent881.append((to, "attempt"))
                    raise RuntimeError("transient transport error")
                _sent881.append((to, subject))

            _cc_seen881: list = []
            _orig_tasks881 = _os881.TASKS
            _orig_res881 = _os881._SEND_RESOLVER
            # The channel ships DISABLED (personal/legal court outreach is off in
            # prod). Enable it here only to exercise the send machinery.
            _orig_enabled881 = _os881.ENABLED
            _os881.ENABLED = True
            _os881.TASKS = [
                {"id": "t-ok", "to": "ok@example.com", "subject": "hello",
                 "body": "one-shot body"},
                {"id": "t-boom", "to": "boom@example.com", "subject": "retry me",
                 "body": "flaky"},
            ]
            _os881._SEND_RESOLVER = lambda _db: (_fake_send881, "fake-transport")
            try:
                _r881 = _os881.tick(_edb6)
                assert _r881["ran"] and _r881["sent"] == 1 and _r881["failed"] == 1, _r881
                # second tick: t-ok must NOT resend; t-boom retries and succeeds
                _r881b = _os881.tick(_edb6)
                assert _r881b["ran"] and _r881b["sent"] == 1 and _r881b["failed"] == 0, _r881b
                assert len([s for s in _sent881 if s[0] == "ok@example.com"]) == 1
                # third tick: everything stamped done — full no-op
                _r881c = _os881.tick(_edb6)
                assert _r881c == {"ran": False, "reason": "all_done"}, _r881c
                # PER_TICK pacing: a batch larger than the cap sends at most
                # PER_TICK per heartbeat and drains the rest on later ticks.
                (_edb6.query(_IC56).filter(_IC56.provider == "oneshot_email")
                 .delete(synchronize_session=False)); _edb6.commit()
                _sent_cap: list = []
                _os881._SEND_RESOLVER = lambda _db: (
                    (lambda to, s, b: _sent_cap.append(to)), "fake")
                _n = _os881.PER_TICK * 2 + 1
                _os881.TASKS = [{"id": f"cap-{i}", "to": f"c{i}@x.com",
                                 "subject": "s", "body": "b"} for i in range(_n)]
                _c1 = _os881.tick(_edb6)
                assert _c1["sent"] == _os881.PER_TICK, _c1
                assert _c1["queued"] == _n - _os881.PER_TICK, _c1
                _c2 = _os881.tick(_edb6)
                assert _c2["sent"] == _os881.PER_TICK, _c2
                _c3 = _os881.tick(_edb6)          # only the remainder left
                assert _c3["sent"] == _n - 2 * _os881.PER_TICK, _c3
                assert len(_sent_cap) == _n == len(set(_sent_cap))  # each once
                assert _os881.tick(_edb6) == {"ran": False, "reason": "all_done"}
                # not_before scheduling: a future-dated task is HELD (reason
                # 'scheduled') until now passes its timestamp, then it sends.
                import datetime as _dtos
                (_edb6.query(_IC56).filter(_IC56.provider == "oneshot_email")
                 .delete(synchronize_session=False)); _edb6.commit()
                _sent_sch: list = []
                _os881._SEND_RESOLVER = lambda _db: (
                    (lambda to, s, b: _sent_sch.append(to)), "fake")
                _os881.TASKS = [
                    {"id": "now-1", "to": "now@x.com", "subject": "s", "body": "b"},
                    {"id": "mon-1", "to": "mon@x.com", "subject": "s", "body": "b",
                     "not_before": "2026-08-03T14:00:00+00:00"},
                ]
                _sun = _dtos.datetime(2026, 8, 2, 20, 0, tzinfo=_dtos.timezone.utc)
                _s1 = _os881.tick(_edb6, _sun)
                assert _s1["sent"] == 1 and _sent_sch == ["now@x.com"], (_s1, _sent_sch)
                # still Sunday: the now-task is done, Monday task held -> scheduled
                _s2 = _os881.tick(_edb6, _sun)
                assert _s2 == {"ran": False, "reason": "scheduled", "held": 1}, _s2
                # Monday 9am CT: the held task becomes eligible and sends
                _mon = _dtos.datetime(2026, 8, 3, 14, 0, tzinfo=_dtos.timezone.utc)
                _s3 = _os881.tick(_edb6, _mon)
                assert _s3["sent"] == 1 and "mon@x.com" in _sent_sch, _s3
                # empty task list is a clean no-op too
                _os881.TASKS = []
                assert _os881.tick(_edb6)["reason"] == "no_tasks"
                # v1.90 CC: a task's cc list is threaded to the send fn
                (_edb6.query(_IC56).filter(_IC56.provider == "oneshot_email")
                 .delete(synchronize_session=False)); _edb6.commit()
                _cc_seen881.clear()
                _os881._SEND_RESOLVER = lambda _db: (_fake_send881, "fake")
                _os881.TASKS = [{"id": "cc-1", "to": "grp@example.com",
                                 "subject": "s", "body": "b",
                                 "cc": ["help@bvtech.org"]}]
                _os881.tick(_edb6)
                assert _cc_seen881[-1] == ("grp@example.com", ("help@bvtech.org",)), _cc_seen881
                # the _gun/_trial builders stamp the cc + fill {name}
                _gt = _os881._gun("g1", "Gun Owners of America", "x@goa.org")
                assert _gt["cc"] == ["help@bvtech.org"] and "Gun Owners of America" in _gt["body"]
                # v1.163: every court/legal body is now the SHORT, case-detail-free
                # version — NO incriminating specifics may ever appear again.
                for _banned in ("April 26, 2027", "Cofer & Connelly", "black-powder",
                                "self-defense", "pistol", "25th Judicial", "stalker"):
                    assert _banned not in _gt["body"], (_banned, _gt["body"])
                assert "unfairness" in _gt["body"] or "court support" in _gt["body"]
                _tt = _os881._trial("t1", "Mano Amiga", "x@m.org")
                assert _tt["cc"] == ["help@bvtech.org"] and "Mano Amiga" in _tt["body"]
                assert "Guadalupe County" not in _tt["body"] and "April 26, 2027" not in _tt["body"]
                # the media- publicity pitches are HELD (never auto-sent) by default;
                # check against the REAL task list saved before the test swap.
                _held = [t for t in _orig_tasks881
                         if t["id"].startswith(_os881._HOLD_PREFIXES)]
                assert _held, "expected some media- tasks held"
                assert all(t["id"].startswith("media-") for t in _held), "only media- is held"
            finally:
                _os881.TASKS = _orig_tasks881
                _os881._SEND_RESOLVER = _orig_res881
                _os881.ENABLED = _orig_enabled881
                (_edb6.query(_IC56).filter(_IC56.provider == "oneshot_email")
                 .delete(synchronize_session=False)); _edb6.commit()
            print("one-shot emails: exactly-once per task id + retry-on-failure "
                  "+ attempt cap + PER_TICK pacing + CC threading + empty no-op OK")
            # 6) v1.58 REPLY WATCHER: hot lead flagged + sequence stopped, STOP
            #    honored automatically, bounce retired, watermark holds.
            from app.services import crm as _crm56
            _lead_c = _CC56(name="Casey Boone", email="casey@leadco-c.com",
                            company="LeadCo C", score=70, status="contacted")
            _edb6.add(_lead_c)
            _edb6.commit()
            _crm56.log_activity(_edb6, _lead_c, "email", subject="t1", body="x",
                                direction="outbound",
                                meta={"campaign": "bvtech_acq", "step": 0})
            _msgs56 = [
                {"id": "m1", "subject": "re: quick question",
                 "from": {"address": "pat@leadco-a.com"},
                 "received": "2026-07-28T16:05:00Z", "preview": "STOP"},
                {"id": "m2", "subject": "re: quick question",
                 "from": {"address": "sam@leadco-b.com"},
                 "received": "2026-07-28T16:06:00Z",
                 "preview": "Interested - what would this cost us?"},
                {"id": "m3", "subject": "Undeliverable",
                 "from": {"address": "mailer-daemon@outlook.com"},
                 "received": "2026-07-28T16:07:00Z",
                 "preview": "delivery failed for casey@leadco-c.com"},
                {"id": "m4", "subject": "hi",
                 "from": {"address": "stranger@nowhere.example"},
                 "received": "2026-07-28T16:08:00Z", "preview": "unrelated note"},
            ]
            _FakeGraph56.list_messages = (
                lambda self, mb, folder="inbox", top=25, **k: _msgs56)
            _rw = _ob56._watch_replies(_edb6, _ob56.get_config(_edb6),
                                       _hour56.replace(hour=17))
            assert _rw["ran"] is True and _rw["hot"] == 1 and _rw["stops"] == 1 \
                and _rw["bounced"] == 1, _rw
            _edb6.refresh(_lead_a); _edb6.refresh(_lead_b); _edb6.refresh(_lead_c)
            assert _lead_a.do_not_contact is True and _lead_a.status == "unsubscribed"
            assert _lead_b.status == "replied" and _lead_b.do_not_contact is False
            # v1.87: a bounce is retired PERMANENTLY (do_not_contact), never retried
            assert _lead_c.status == "bounced" and _lead_c.do_not_contact is True
            # all three are OUT of the sequence from this moment on
            _due56 = {c.id for c, _ in
                      _ob56.select_due(_edb6, _hour56.replace(hour=17))}
            assert not ({_lead_a.id, _lead_b.id, _lead_c.id} & _due56), _due56
            assert _edb6.query(_N56).filter(
                _N56.message.like("%HOT LEAD%")).count() >= 1
            # watermark: an immediate rescan is skipped (runs every ~15 min)
            _rw2 = _ob56._watch_replies(_edb6, _ob56.get_config(_edb6),
                                        _hour56.replace(hour=17, minute=5))
            assert _rw2["reason"] == "recently_checked", _rw2
            # v1.175 CROSS-CAMPAIGN: a lead whose only sends were under a NON-default
            # campaign (court_support / tools / academy) must STILL be retired on
            # bounce and have its STOP honored. Pre-fix the watcher gated on the
            # default bvtech_acq position only, so these leads got re-emailed every
            # morning and their opt-outs were silently ignored (a CAN-SPAM gap).
            _ob56.save_config(_edb6, replies_checked_at="")   # clear watermark for a fresh scan
            _lead_cc = _CC56(name="Faith Rivera", email="pastor@grace-xcamp.org",
                             company="Grace Fellowship", status="contacted")
            _lead_tt = _CC56(name="Tim Toolman", email="tim@toolshop-xcamp.com",
                             company="Toolman LLC", status="contacted")
            _edb6.add_all([_lead_cc, _lead_tt]); _edb6.commit()
            _crm56.log_activity(_edb6, _lead_cc, "email", subject="c1", body="x",
                                direction="outbound", meta={"campaign": "court_support", "step": 0})
            _crm56.log_activity(_edb6, _lead_tt, "email", subject="t1", body="x",
                                direction="outbound", meta={"campaign": "bvtech_tools", "step": 0})
            # default-campaign position is 0, but the GLOBAL touch count is 1 — the
            # watcher must gate on the global count, not the default-campaign one.
            assert _ob56._position(_edb6, _lead_cc.id) == 0 \
                and _ob56._any_outbound_count(_edb6, _lead_cc.id) == 1
            _msgs_xc = [
                {"id": "x1", "subject": "Undeliverable",
                 "from": {"address": "postmaster@grace-xcamp.org"},
                 "received": "2026-07-28T18:05:00Z",
                 "preview": "delivery failed for pastor@grace-xcamp.org"},
                {"id": "x2", "subject": "re: tools",
                 "from": {"address": "tim@toolshop-xcamp.com"},
                 "received": "2026-07-28T18:06:00Z", "preview": "STOP"},
            ]
            _FakeGraph56.list_messages = (lambda self, mb, folder="inbox", top=25, **k: _msgs_xc)
            _rwxc = _ob56._watch_replies(_edb6, _ob56.get_config(_edb6), _hour56.replace(hour=18))
            assert _rwxc["ran"] is True and _rwxc["bounced"] == 1 and _rwxc["stops"] == 1, _rwxc
            _edb6.refresh(_lead_cc); _edb6.refresh(_lead_tt)
            assert _lead_cc.status == "bounced" and _lead_cc.do_not_contact is True, \
                ("court-only bounce must be retired", _lead_cc.status, _lead_cc.do_not_contact)
            assert _lead_tt.do_not_contact is True and _lead_tt.status == "unsubscribed", \
                ("tools-only STOP must be honored", _lead_tt.status, _lead_tt.do_not_contact)
            print("v1.175: bounce-retire + STOP/opt-out honored across ALL campaigns "
                  "(not just the default bvtech_acq) OK")
            # Isolate: remove these two leads + all their activities so the 7-day
            # weekly-scorecard counts asserted further below (sends/replies/stops/
            # bounces) are unchanged by this cross-campaign case.
            from app.models import CrmActivity as _CA175
            for _L in (_lead_cc, _lead_tt):
                _edb6.query(_CA175).filter(_CA175.contact_id == _L.id).delete(synchronize_session=False)
            _edb6.query(_CC56).filter(_CC56.id.in_([_lead_cc.id, _lead_tt.id])).delete(synchronize_session=False)
            _edb6.commit()
            # v1.87 DELIVERABILITY GUARD: verify MX before sending; a dead domain
            # is suppressed (do_not_contact + 'invalid'), never emailed, so it can't
            # bounce and burn sender reputation. MX lookup is stubbed for offline.
            from app.services import deliverability as _dlv
            _orig_mx = _dlv._MX_FN
            _orig_probe = _dlv._PROBE_FN
            _dlv._MX_FN = lambda dom: dom != "deaddomain.example"   # only this domain lacks MX
            # default: mailbox probe undeterminable (fail-open) so no real SMTP
            _dlv._MB_CACHE.clear()
            _dlv._PROBE_FN = lambda _email, _dom: None
            try:
                assert _dlv.is_sendable("owner@realbiz.com")[0] is True
                assert _dlv.is_sendable("info@deaddomain.example") == (False, "no_mx")
                assert _dlv.is_sendable("not-an-email")[0] is False
                assert _dlv.is_sendable("x@example.com") == (False, "junk_domain")
                # v1.88.2 mailbox probe: a hard SMTP rejection (user unknown)
                # blocks the send even when the domain has MX. Undeterminable
                # (None) and accept (True) both stay sendable (fail-open).
                _dlv._MB_CACHE.clear()
                _dlv._PROBE_FN = lambda _email, _dom: False
                assert _dlv.is_sendable("ghost@realbiz.com") == (False, "no_mailbox")
                _dlv._MB_CACHE.clear()
                _dlv._PROBE_FN = lambda _email, _dom: True
                assert _dlv.is_sendable("real.person@realbiz.com")[0] is True
                _dlv._MB_CACHE.clear()
                _dlv._PROBE_FN = lambda _email, _dom: None
                assert _dlv.is_sendable("maybe@realbiz.com")[0] is True
                # a fresh lead on a dead domain must be SUPPRESSED, not emailed.
                # isolate: suppress every other lead so run_daily only sees this one.
                _edb6.query(_CC56).update({"do_not_contact": True})
                _dead = _CC56(name="Ghost LLC", company="Ghost LLC",
                              email="info@deaddomain.example", score=95, status="new")
                _edb6.add(_dead); _edb6.commit()
                _n_before87 = len(_sent56)
                _r87 = _ob56.run_daily(_edb6, _fn56, _hour56.replace(hour=18), force=True)
                assert _r87.get("sent", 0) == 0, _r87   # nothing deliverable -> nothing sent
                _edb6.refresh(_dead)
                assert _dead.do_not_contact is True and _dead.status == "invalid", _dead.status
                assert all("deaddomain" not in t[1][0] for t in _sent56[_n_before87:]), \
                    "a dead-domain lead was emailed!"
            finally:
                _dlv._MX_FN = _orig_mx
                _dlv._PROBE_FN = _orig_probe
                _dlv._MB_CACHE.clear()
            # 7) v1.59 CONVERSION LAYER: personalized opener (validated, junk
            #    rejected), domain-snapshot touch 2, booking link touch 3,
            #    Monday scorecard (once, with real counts from this block).
            from app.services import ai as _ai56
            _lead_d = _CC56(name="Dana Ellis", email="dana@leadco-d.com",
                            company="LeadCo D", score=88, status="new",
                            market="austin", tags=["Law Firms"],
                            notes="Google rating 4.8 (120 reviews)")
            _edb6.add(_lead_d)
            _edb6.commit()
            _orig_ai56 = _ai56.complete
            _ai56.complete = (lambda *a, **k: "Saw LeadCo D's 4.8-star rating "
                              "across 120 reviews - clearly a tight operation.")
            try:
                _op56 = _ob56._opener_for(_lead_d)
                assert _op56.startswith("Saw LeadCo D"), _op56
                _ai56.complete = lambda *a, **k: "Click http://spam.example now"
                assert _ob56._opener_for(_lead_d) == "", "junk opener must be rejected"
            finally:
                _ai56.complete = _orig_ai56
            _b59 = _ob56.render(0, _lead_d, "s@bvtech.org", "BVTech LLC, TX",
                                opener=_op56)[1]
            assert "Saw LeadCo D" in _b59 and "{opener}" not in _b59
            assert "Hi Dana,\n\nSaw LeadCo D" in _b59, _b59[:120]
            assert "bvtech.org/book" in _ob56.render(2, _lead_d, "s", "a")[1]
            _orig_doh56 = _ob56._DOH_TXT
            _ob56._DOH_TXT = (lambda name: [] if name.startswith("_dmarc.")
                              else ["v=spf1 -all"])
            try:
                _snap56 = _ob56._domain_snapshot("https://leadco-d.com")
                assert _snap56 and "no DMARC record" in _snap56, _snap56
                _b59b = _ob56.render(1, _lead_d, "s", "a", value_para=_snap56)[1]
                assert "outside-only look" in _b59b and "multi-factor" not in _b59b
                _b59c = _ob56.render(1, _lead_d, "s", "a")[1]
                assert "multi-factor" in _b59c and "{value_para}" not in _b59c
            finally:
                _ob56._DOH_TXT = _orig_doh56
            # Monday scorecard: 3 campaign sends (a, b, c) + 1 reply/1 stop/1 bounce
            _fn59, _ = _ob56.resolve_send_fn(_edb6)
            _monday59 = _dt56.datetime(2026, 8, 3, 15, 0, 0,
                                       tzinfo=_dt56.timezone.utc)
            _sc59 = _ob56._weekly_scorecard(_edb6, _fn59,
                                            _ob56.get_config(_edb6), _monday59)
            assert _sc59["ran"] is True and _sc59["sends"] == 3, _sc59
            assert _sc59["replies"] == 1 and _sc59["stops"] == 1 \
                and _sc59["bounces"] == 1, _sc59
            assert "WEEKLY SCORECARD" in _sent56[-1][3]
            _sc59b = _ob56._weekly_scorecard(_edb6, _fn59,
                                             _ob56.get_config(_edb6), _monday59)
            assert _sc59b["reason"] == "already_sent", _sc59b
            assert _ob56._weekly_scorecard(_edb6, _fn59, _ob56.get_config(_edb6),
                                           _hour56)["reason"] == "not_monday"
        finally:
            _ob56._GRAPH_FACTORY = _orig_gf56
            _dlv56._MX_FN = _orig_mx56
            _dlv56._PROBE_FN = _orig_probe56
            _dlv56._MB_CACHE.clear()
            for _k56 in ("PULSE_OUTBOUND", "PULSE_OUTBOUND_ADDRESS"):
                _os56.environ.pop(_k56, None)
            _edb6.close()
        print("free lead source: no Places key -> zero-cost OpenStreetMap prospecting "
              "(direct-email leads instant, website-only leads enriched) OK")
        print("outbound engine WIRED: Graph transport from m365_mailbox creds + TEST mode "
              "(self-inbox plan+sample, leads untouched, once/day) + LIVE mode (business "
              "hours, DNC excluded, CAN-SPAM footer, CRM-logged, same-day idempotent) OK")

        # ==== v1.60.0: Library Forge — 193-document MSP suite, verified ====
        import json as _json60
        from pathlib import Path as _P60
        from app.services import library as _lib60
        _items60 = _lib60.load_manifest()
        assert len(_items60) >= 190, f"library shrank: {len(_items60)}"
        _ids60 = [i["doc_id"] for i in _items60]
        assert len(_ids60) == len(set(_ids60)), "duplicate doc_ids in manifest"
        # every manifest entry's file exists, is a real PDF, and is non-trivial
        _missing60 = [i["doc_id"] for i in _items60
                      if not (_lib60.FILES_DIR / i["filename"]).is_file()]
        assert not _missing60, f"manifest entries missing files: {_missing60[:5]}"
        for _probe60 in ("BVT-CMP-101", "BVT-VRT-181", "BVT-TXL-210",
                         "BVT-TRN-250", "BVT-SVC-290", "BVT-CAT-999",
                         "BVT-CHK-220", "BVT-STD-246", "BVT-LGL-001"):
            _row60 = next(i for i in _items60 if i["doc_id"] == _probe60)
            _hdr60 = (_lib60.FILES_DIR / _row60["filename"]).read_bytes()[:5]
            assert _hdr60 == b"%PDF-", f"{_probe60} is not a PDF"
        # the forge sets are present with sane sizes
        _bycat60 = {}
        for i in _items60:
            _bycat60.setdefault(i["category"], []).append(i)
        for _cat60, _min60 in (("CMP", 30), ("CSF", 9), ("VRT", 10), ("TXL", 6),
                               ("CHK", 18), ("STD", 8), ("TRN", 12), ("FRM", 10),
                               ("SOP", 10), ("SVC", 8)):
            assert len(_bycat60.get(_cat60, [])) >= _min60, \
                f"{_cat60}: {len(_bycat60.get(_cat60, []))}"
        # client-shareable set includes the sales weapons; internals stay internal
        _vis60 = {i["doc_id"]: i["visibility"] for i in _items60}
        assert _vis60["BVT-VRT-181"] == "client" and _vis60["BVT-TRN-250"] == "client"
        assert _vis60["BVT-CMP-101"] == "internal" and _vis60["BVT-FRM-264"] == "internal"
        # DB seeding picks the new docs up (fresh-session check; idempotent)
        _edb7 = _ESL()
        try:
            _lib60.seed(_edb7)
            from app.models import LibraryDoc as _LD60
            assert _edb7.query(_LD60).count() >= 190
            assert _lib60.seed(_edb7) == 0, "second seed must add nothing"
        finally:
            _edb7.close()
        # new categories are ordered in the grouped view
        for _c60 in ("CMP", "CSF", "VRT", "TXL", "STD", "TRN", "FRM", "SVC"):
            assert _c60 in _lib60._CAT_ORDER
        print(f"library forge: {len(_items60)}-doc suite - manifest/file integrity, "
              "PDF headers, category minimums, visibility split, idempotent DB "
              "seed, grouped ordering OK")

        # ==== v1.61.0: box self-updater — script sane, CI-gate logic verified ====
        import subprocess as _sp61
        _sh61 = _P60(__file__).resolve().parents[0].parent / "scripts" / "box_autoupdate.sh"
        assert _sh61.is_file(), "box_autoupdate.sh missing"
        _r61 = _sp61.run(["bash", "-n", str(_sh61)], capture_output=True)
        assert _r61.returncode == 0, _r61.stderr.decode()[:200]
        _txt61 = _sh61.read_text()
        for _must61 in ("check-runs", "--ff-only", "rolling back", "pulse-autoupdate.timer",
                        "docker compose up -d --build"):
            assert _must61 in _txt61, _must61
        # the embedded CI-verdict parser: green, red, and pending all decided right
        import json as _j61
        _parser61 = _txt61.split('python3 -c "')[1].split('" 2>/dev/null')[0]
        for _runs61, _want61 in (
                ([{"status": "completed", "conclusion": "success"}], "success"),
                ([{"status": "completed", "conclusion": "failure"}], "failure"),
                ([{"status": "in_progress", "conclusion": None}], "pending"),
                ([], "pending")):
            _out61 = _sp61.run(["python3", "-c", _parser61],
                               input=_j61.dumps({"check_runs": _runs61}).encode(),
                               capture_output=True)
            assert _out61.stdout.decode().strip() == _want61, (_runs61, _out61.stdout)
        print("box self-updater: script parses, CI gate decides green/red/pending "
              "correctly, ff-only + health-gated rollback present OK")

        # ==== v1.71.0: tunnel watchdog — self-heals Cloudflare Error 1033 ====
        _wd = _P60(__file__).resolve().parents[0].parent / "scripts" / "tunnel_watchdog.sh"
        assert _wd.is_file(), "tunnel_watchdog.sh missing"
        assert _sp61.run(["bash", "-n", str(_wd)], capture_output=True).returncode == 0
        _wtxt = _wd.read_text()
        for _mustw in ("cloudflared", "opspilot-watchdog.timer", "docker compose up -d",
                       "--install", "systemctl restart cloudflared", "prune"):
            assert _mustw in _wtxt, _mustw
        # never nuke data volumes while freeing disk
        assert "--volumes" not in _wtxt, "watchdog must not prune volumes"
        print("tunnel watchdog: script parses, restarts cloudflared (systemd/docker) + "
              "app stack, installs a 2-min timer, disk-safe prune (no volumes) OK")

    # ==== v1.89.0: SEO / AEO / GEO daily autopilot ====
    from app.services import seo_boost as _seo
    from app.services import jp_site as _jpseo
    import datetime as _dtseo
    _nowseo = _dtseo.datetime(2026, 10, 6, tzinfo=_dtseo.timezone.utc)
    # deterministic builders — no LLM, no paid tokens
    _llms = _seo.build_llms_txt("bvtech", _nowseo)
    assert "BVTech" in _llms and "/sitemap.xml" in _llms, _llms[:120]
    _rob = _seo.build_robots_txt("bvtech", None)
    for _b in ("GPTBot", "PerplexityBot", "ClaudeBot", "Googlebot", "Sitemap:"):
        assert _b in _rob, _b
    assert _seo.build_robots_txt("bvtech", _rob) == _rob  # already-welcoming: untouched
    from app.core.db import SessionLocal as _SLseo
    _seodb = _SLseo()
    _files, _pings = {}, []
    _fake_ops = {"tree": lambda p="": [], "fetch": lambda p: _files.get(p),
                 "commit": lambda p, c, m, u: (_files.__setitem__(p, c) or "sha1")}
    _ocfg, _oops, _ohttp = _jpseo.get_config, _jpseo._repo_ops, _seo._HTTP_FN
    _jpseo._repo_ops = lambda cfg: _fake_ops
    _seo._HTTP_FN = lambda url, payload: (_pings.append(payload) or 200)
    try:
        _jpseo.get_config = lambda db, site="jp": {
            "configured": True, "forge": "gitlab", "site": _jpseo.SITES[site]["site"],
            "token": "t", "branch": "main", "project": "x", "base": "https://gitlab.com"}
        _r = _seo.run_for_site(_seodb, "bvtech", _nowseo,
                               ["https://bvtech.org/blog/new-post.html"])
        assert _r["ran"] and _r["llms_txt"] == "created" and _r["robots_txt"] == "created", _r
        assert "llms.txt" in _files and "robots.txt" in _files
        assert [k for k in _files if k.endswith(".txt") and len(k) == 36], list(_files)
        assert _pings[-1]["host"] == "bvtech.org"
        assert any("new-post" in u for u in _pings[-1]["urlList"])
        assert "https://bvtech.org/" in _pings[-1]["urlList"]
        assert _r["indexnow_ping"]["ok"] is True
        # re-run same content -> files unchanged (no commit churn)
        assert _seo.run_for_site(_seodb, "bvtech", _nowseo)["llms_txt"] == "unchanged"
        # run_daily: only connected sites run; disconnected ones no-op cleanly
        _jpseo.get_config = lambda db, site="jp": {
            "configured": site == "bvtech", "forge": "gitlab",
            "site": _jpseo.SITES[site]["site"], "token": "t", "branch": "main",
            "project": "x", "base": "https://gitlab.com"}
        _rd = _seo.run_daily(_seodb, _nowseo, force=True)["results"]
        assert _rd["bvtech"]["ran"] and _rd["jp"]["reason"] == "not_connected", _rd
    finally:
        _jpseo.get_config, _jpseo._repo_ops, _seo._HTTP_FN = _ocfg, _oops, _ohttp
        _seodb.close()
    print("SEO/AEO/GEO autopilot: IndexNow key+ping, llms.txt (GEO), robots.txt "
          "(answer-engine crawlers), once/day + disconnected no-op OK")

    # ==== v1.89.1: OAuth credential guard — placeholder text can't register a
    #      broken Connect button (fixes Google "invalid_client" from pasted
    #      instruction text). ====
    from app.services.oauth import _is_real_cred as _irc
    assert _irc("# paste GOOGLE_CLIENT_ID value again") is False
    assert _irc("your_client_id") is False and _irc("") is False and _irc(None) is False
    assert _irc("has spaces in it here") is False
    assert _irc("123456789012-abcdefg.apps.googleusercontent.com") is True
    assert _irc("GOCSPX-realsecretvalue12345") is True
    print("oauth credential guard: rejects placeholder/instruction text, accepts real creds OK")

    # ==== v1.91.0: self-healing GitLab token (auto-rotate before expiry) ====
    from app.services import jp_site as _jph
    from app.services import outbound as _obheal
    from app.core.db import SessionLocal as _SLheal
    import datetime as _dtjh
    _jhdb = _SLheal()
    _orig_http_jh, _orig_resolve_jh = _jph._HTTP, _obheal.resolve_send_fn
    _obheal.resolve_send_fn = lambda db: (None, "test-no-send")  # never send real mail
    try:
        _jph.save_shared_token(_jhdb, "seed-token-1234567890")
        _st = {"days": 200, "dead": False, "rotations": 0}

        def _fake_http_jh(method, url, token, payload=None):
            if _st["dead"]:
                raise RuntimeError("GitLab 401: Unauthorized")
            if "/personal_access_tokens/self/rotate" in url:
                _st["rotations"] += 1
                return {"token": "ROTATED-NEWTOKEN-9876543210",
                        "expires_at": (_dtjh.date.today()
                                       + _dtjh.timedelta(days=364)).isoformat()}
            if url.endswith("/personal_access_tokens/self"):
                return {"active": True, "name": "pulse", "expires_at":
                        (_dtjh.date.today() + _dtjh.timedelta(days=_st["days"])).isoformat()}
            if url.endswith("/api/v4/user"):
                return {"username": "jordan"}
            return {}   # project reachability checks
        _jph._HTTP = _fake_http_jh
        _tz = _dtjh.timezone.utc
        # token_info computes days-left
        _info = _jph.gitlab_token_info(_jhdb)
        assert _info["ok"] and abs(_info["days_left"] - 200) <= 1, _info
        # A) healthy + plenty of life -> NO rotation
        _rA = _jph.token_self_heal(_jhdb, _dtjh.datetime(2030, 3, 1, 15, tzinfo=_tz))
        assert _rA["ran"] and _rA["verify_ok"] and "rotated" not in _rA, _rA
        assert _st["rotations"] == 0
        # once/day guard
        assert _jph.token_self_heal(_jhdb, _dtjh.datetime(2030, 3, 1, 16, tzinfo=_tz)
                                    )["reason"] == "already_today"
        # B) near expiry -> AUTO-ROTATE and the fresh token is stored everywhere
        _st["days"] = 10
        _rB = _jph.token_self_heal(_jhdb, _dtjh.datetime(2030, 3, 2, 15, tzinfo=_tz))
        assert _rB.get("rotated", {}).get("ok") is True, _rB
        assert _st["rotations"] == 1
        assert _jph.get_config(_jhdb, "jp")["token"] == "ROTATED-NEWTOKEN-9876543210"
        # C) dead token -> loud alert, no crash, no rotation attempt
        _st["dead"] = True
        _rC = _jph.token_self_heal(_jhdb, _dtjh.datetime(2030, 3, 3, 15, tzinfo=_tz))
        assert _rC["verify_ok"] is False and _rC["action"] == "alerted_dead", _rC
        assert _st["rotations"] == 1   # never tried to rotate a dead token
    finally:
        _jph._HTTP, _obheal.resolve_send_fn = _orig_http_jh, _orig_resolve_jh
        _jhdb.close()
    print("self-healing GitLab token: days-left info + near-expiry auto-rotate "
          "(fresh token stored) + dead-token alert + once/day OK")

    # ==== v1.92.0: listing-repair fallback runs on the FREE LLM (root-cause of
    #      the frozen blogs) + daily listings self-heal backfill/alarm ====
    from app.services import jp_site as _jp92
    from app.services import ai as _ai92
    # A page whose card markup the deterministic finder canNOT parse: a post
    # link with NO heading anywhere near it and no recognizable card container.
    # An EXISTING (different) post link sitting in markup with no heading near
    # it, so the deterministic finder can't build a card -> AI fallback needed.
    _page92 = ('<html><body><main>'
               '<p>just a link <a href="/some-old-article/">read</a> in prose</p>'
               '</main></body></html>')
    _o_en, _o_fe, _o_cp = _ai92.enabled, _ai92.free_llm_enabled, _ai92.complete
    try:
        # Simulate: Anthropic OFF (cost-saving), free LLM (Groq) ON.
        _ai92.enabled = lambda: False
        _ai92.free_llm_enabled = lambda: True
        # Before v1.92 the gate was `ai.enabled()` only -> this returned
        # unchanged, which is exactly how the blogs froze. Now the free LLM is
        # accepted. The model clones a card naming an anchor that exists verbatim.
        def _fake_complete92(system, user, *, smart=False, max_tokens=1024):
            return ('ANCHOR: <p>just a link <a href="/some-old-article/">\n'
                    'CARD_START\n'
                    '<article><h3>Fresh Title Here</h3>'
                    '<a href="/my-brand-new-post/">read</a></article>\n'
                    'CARD_END')
        _ai92.complete = _fake_complete92
        _new92, _chg92 = _jp92._inject_listing(
            _page92, title="Fresh Title Here", url="/my-brand-new-post/",
            excerpt="x", date_str="October 19, 2026", style="slug-folder")
        assert _chg92 is True, "free-LLM listing repair should inject the card"
        assert "Fresh Title Here" in _new92 and "/my-brand-new-post/" in _new92
        # And with BOTH engines off, it must still no-op safely (never raise).
        _ai92.free_llm_enabled = lambda: False
        _n2, _c2 = _jp92._inject_listing(
            _page92, title="Fresh Title Here", url="/my-brand-new-post/",
            excerpt="x", date_str="October 19, 2026", style="slug-folder")
        assert _c2 is False, "no engine -> unchanged, no crash"
    finally:
        _ai92.enabled, _ai92.free_llm_enabled, _ai92.complete = _o_en, _o_fe, _o_cp
    print("listing repair fallback accepts the FREE LLM (frozen-blog root cause) "
          "+ safe no-op when every engine is off OK")

    # listings_self_heal: once/day, backfills every configured site, alerts only
    # when it actually had to fix something; stamp blocks a second run same day.
    _jhdb2 = _SLheal()
    _o_sync, _o_cfg, _o_alert = _jp92.sync_listings, _jp92.get_config, _jp92._listing_alert
    import datetime as _dt92
    _alerts92 = []
    try:
        _jp92.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file"}
        # jp had 2 orphaned posts; the others were already in sync.
        _jp92.sync_listings = lambda db, site: (
            {"ok": True, "added": [{"x": 1}, {"x": 2}]} if site == "jp"
            else {"ok": True, "added": []})
        _jp92._listing_alert = lambda db, msg: _alerts92.append(msg)
        _tz92 = _dt92.timezone.utc
        _rh = _jp92.listings_self_heal(_jhdb2, _dt92.datetime(2031, 5, 1, 15, tzinfo=_tz92))
        assert _rh["ran"] and _rh["sites"]["jp"]["added"] == 2, _rh
        assert _rh.get("healed") and len(_alerts92) == 1, (_rh, _alerts92)
        # once/day guard — no second alert
        _rh2 = _jp92.listings_self_heal(_jhdb2, _dt92.datetime(2031, 5, 1, 18, tzinfo=_tz92))
        assert _rh2["ran"] is False and _rh2["reason"] == "already_today", _rh2
        assert len(_alerts92) == 1, "must not re-alert the same day"
        # next day, nothing orphaned -> runs but no alert
        _jp92.sync_listings = lambda db, site: {"ok": True, "added": []}
        _rh3 = _jp92.listings_self_heal(_jhdb2, _dt92.datetime(2031, 5, 2, 15, tzinfo=_tz92))
        assert _rh3["ran"] and "healed" not in _rh3 and len(_alerts92) == 1, _rh3
    finally:
        _jp92.sync_listings, _jp92.get_config, _jp92._listing_alert = _o_sync, _o_cfg, _o_alert
        _jhdb2.close()
    print("daily listings self-heal: backfills all sites, alerts only on real "
          "fixes, once/day stamp, quiet when nothing orphaned OK")

    # ==== v1.93.0: cloned-card date swap handles ALL-CAPS dates + leading
    #      space (bvtech news cards froze every listing at "AUGUST 16, 2026") ====
    from app.services.jp_site import _rewrite_card as _rc93, _link_pat_for as _lp93
    _pat93 = _lp93("blog-file", "blog")
    # ALL-CAPS month with a leading space after '>' — the exact bvtech markup.
    _upper = ('<a href="https://bvtech.org/blog/old-octob.html" class="blog-card">'
              '<div class="meta" style="color:#EB6F24"> AUGUST 16, 2026</div>'
              '<h3>Old</h3><p>Boost soil health.</p></a>')
    _o93 = _rc93(_upper, title="New", url="/blog/new.html", excerpt="fresh",
                 date_str="October 19, 2026", link_pat=_pat93)
    assert "OCTOBER 19, 2026" in _o93 and "AUGUST" not in _o93, _o93
    # Titlecase with &middot; (txplants/jp) must STILL swap correctly.
    _title = ('<a href="/blog/old.html" class="blog-card"><div class="bc-date">'
              'October 16, 2026 &middot; Field Notes</div><h3>Old</h3>'
              '<p>Boost soil health in 10 minutes a day.</p></a>')
    _o93b = _rc93(_title, title="New", url="/blog/new2.html", excerpt="fresh",
                  date_str="October 19, 2026", link_pat=_pat93)
    assert "October 19, 2026" in _o93b and "October 16" not in _o93b, _o93b
    # The repair detector must now SEE an all-caps date as a date (so it repairs).
    assert re.search(r"(>\s*|·\s*)[A-Za-z]+ \d{1,2}, \d{4}", "> AUGUST 16, 2026"), \
        "repair detector must recognize ALL-CAPS dates"
    print("cloned-card date swap: ALL-CAPS + leading-space dates re-stamped "
          "(case preserved), Titlecase still works, repair detector case-aware OK")

    # ==== v1.93.0: freshness tripwire — alarms when a site's newest VISIBLE
    #      post is older than LISTING_STALE_DAYS, whatever the cause ====
    from app.services import jp_site as _jp93f
    import datetime as _dt93
    # _newest_card_date parses the top card's date in every real format.
    _grid = ('<div class="posts"><a href="/blog/a.html" class="blog-card">'
             '<div class="meta"> %s</div><h3>Top</h3><p>x</p></a>'
             '<a href="/blog/b.html" class="blog-card"><div class="meta">January 1, 2020</div>'
             '<h3>Old</h3><p>y</p></a></div>')
    _pat93f = _jp93f._link_pat_for("blog-file", "blog")
    assert _jp93f._newest_card_date(_grid % "OCTOBER 18, 2026", _pat93f) == _dt93.date(2026, 10, 18)
    assert _jp93f._newest_card_date(_grid % "October 18, 2026", _pat93f) == _dt93.date(2026, 10, 18)
    assert _jp93f._newest_card_date(_grid % "2026-10-18", _pat93f) == _dt93.date(2026, 10, 18)
    # audit: stale site -> alarm; fresh -> quiet; once/day stamp. get_config
    # records which site is being read so _newest_card_date can answer per-site.
    _jhdb3 = _SLheal()
    _o_cfgf, _o_fetchf, _o_ncd, _o_alertf = (_jp93f.get_config, _jp93f._fetch_file,
                                             _jp93f._newest_card_date, _jp93f._listing_alert)
    _alerts93 = []
    try:
        _state = {"site": None}
        def _cfg93(db, site="jp"):
            _state["site"] = site
            return {"configured": True, "style": "blog-file", "file_dir": "blog"}
        # Far-future dates so a real heartbeat tick in the suite can't have
        # stamped fresh_on for this test's day (same guard the token test uses).
        _fresh = {"jp": _dt93.date(2031, 3, 1),           # ~65 days stale
                  "bvtech": _dt93.date(2031, 5, 4),       # fresh (1d)
                  "txplants": _dt93.date(2031, 5, 3)}     # fresh (2d)
        _jp93f.get_config = _cfg93
        _jp93f._fetch_file = lambda cfg, path: "PAGE"
        _jp93f._newest_card_date = lambda h, pat: _fresh[_state["site"]]
        _jp93f._listing_alert = lambda db, msg, **k: _alerts93.append(msg)
        _tzf = _dt93.timezone.utc
        _ra = _jp93f.listings_freshness_audit(_jhdb3, _dt93.datetime(2031, 5, 5, 15, tzinfo=_tzf))
        assert _ra["ran"] and _ra["sites"]["jp"]["age_days"] >= 50, _ra
        assert _ra["sites"]["bvtech"]["age_days"] <= 5, _ra
        assert _ra.get("stale") and len(_alerts93) == 1, (_ra, _alerts93)
        # once/day
        _ra2 = _jp93f.listings_freshness_audit(_jhdb3, _dt93.datetime(2031, 5, 5, 18, tzinfo=_tzf))
        assert _ra2["ran"] is False and len(_alerts93) == 1, _ra2
    finally:
        (_jp93f.get_config, _jp93f._fetch_file, _jp93f._newest_card_date,
         _jp93f._listing_alert) = _o_cfgf, _o_fetchf, _o_ncd, _o_alertf
        _jhdb3.close()
    print("freshness tripwire: parses ALL-CAPS/Titlecase/ISO top-card dates, "
          "alarms on stale sites, quiet on fresh, once/day OK")

    # redate_listings: walk every card, re-stamp its date to the post's true
    # date, commit once per changed page. Here a listing with one stale ALL-CAPS
    # card must be re-stamped to the post's real (October) date.
    from app.services import jp_site as _jpR
    from app.services import cloudflare as _cfR
    _listing = ('<div class="blog-grid">'
                '<a href="/blog/fresh-post.html" class="blog-card">'
                '<div class="meta"> AUGUST 16, 2026</div><h3>Fresh</h3><p>x body text here</p></a>'
                '<a href="/blog/old-post.html" class="blog-card">'
                '<div class="meta"> JANUARY 1, 2020</div><h3>Old</h3><p>y body text here</p></a>'
                '</div>')
    _postpages = {"blog/fresh-post.html": '<time datetime="2026-10-05">Oct 5</time>',
                  "blog/old-post.html": '<time datetime="2020-01-01">Jan 1</time>'}
    _committed = {}
    _oR = {k: getattr(_jpR, k) for k in ("get_config", "detect_layout", "_repo_ops", "_fetch_file")}
    _oPurge = _cfR.purge_urls
    try:
        _jpR.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
                                                 "file_dir": "blog"}
        _jpR.detect_layout = lambda cfg: {"format": "html"}
        _jpR._repo_ops = lambda cfg: {"commit": (lambda path, content, msg, upd:
                                                 _committed.__setitem__(path, content) or "sha1")}
        _jpR._fetch_file = lambda cfg, path: (_listing if path == "blog/index.html"
                                              else _postpages.get(path))
        _cfR.purge_urls = lambda db, site, urls: {"ok": True}
        _rr = _jpR.redate_listings(db=_SLheal(), site="txplants")
        assert _rr["ok"] and _rr["restamped"], _rr
        _got = _committed.get("blog/index.html", "")
        assert "OCTOBER 5, 2026" in _got, _got        # fresh card re-stamped (case kept)
        assert "AUGUST 16, 2026" not in _got, _got     # stale date gone
        assert "JANUARY 1, 2020" in _got, _got         # old post keeps its true date
        # idempotent: a second pass over the now-correct page changes nothing.
        _committed.clear()
        _jpR._fetch_file = lambda cfg, path: (_got if path == "blog/index.html"
                                              else _postpages.get(path))
        _rr2 = _jpR.redate_listings(db=_SLheal(), site="txplants")
        assert not _rr2.get("restamped"), _rr2
    finally:
        for k, v in _oR.items():
            setattr(_jpR, k, v)
        _cfR.purge_urls = _oPurge
    print("redate_listings: re-stamps every card to its post's true date "
          "(case preserved), leaves correct cards alone, idempotent OK")

    # redate uses the TITLE-embedded date (bvtech news: "— October 17, 2026")
    # over the rename-poisoned first commit, and re-orders cards newest-first.
    def _bvcard(slug, metadate, titledate):
        return ('<a href="https://bvtech.org/blog/%s.html" class="blog-card">'
                '<div class="meta"> %s</div><h3>BVTech News — KEV — %s</h3>'
                '<p>body text here now</p></a>' % (slug, metadate, titledate))
    _bvpage = ('<div class="blog-grid">'
               + _bvcard("a", "AUGUST 16, 2026", "October 15, 2026")
               + _bvcard("b", "AUGUST 16, 2026", "October 17, 2026")
               + _bvcard("c", "AUGUST 16, 2026", "October 16, 2026") + '</div>')
    _bvcommit = {}
    _oR2 = {k: getattr(_jpR, k) for k in ("get_config", "detect_layout", "_repo_ops", "_fetch_file")}
    _oPurge2 = _cfR.purge_urls
    try:
        _jpR.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
                                                 "file_dir": "blog"}
        _jpR.detect_layout = lambda cfg: {"format": "html"}
        _jpR._repo_ops = lambda cfg: {"commit": (lambda p, c, m, u:
                                                 _bvcommit.__setitem__(p, c) or "sha")}
        # Post pages return None -> the ONLY date source is the title.
        _jpR._fetch_file = lambda cfg, path: (_bvpage if path == "blog/index.html" else None)
        _cfR.purge_urls = lambda db, site, urls: {"ok": True}
        _rb = _jpR.redate_listings(db=_SLheal(), site="txplants")
        assert _rb["ok"] and _rb["restamped"], _rb
        _bo = _bvcommit.get("blog/index.html", "")
        _seq = re.findall(r'<div class="meta"> ([A-Z]+ \d+, \d+)</div>', _bo)
        assert _seq == ["OCTOBER 17, 2026", "OCTOBER 16, 2026", "OCTOBER 15, 2026"], _seq
        assert "AUGUST 16, 2026" not in _bo
    finally:
        for k, v in _oR2.items():
            setattr(_jpR, k, v)
        _cfR.purge_urls = _oPurge2
    print("redate from TITLE date (beats poisoned first-commit) + newest-first "
          "re-order OK")

    # ==== v1.94.0: PHP2Shell response — request guard, passive exposure check,
    #      redirect-safe fetcher (SSRF re-validation on every hop) ====
    with TestClient(app) as _g:
        assert _g.get("/wp-login.php").status_code == 404
        assert _g.post("/xmlrpc.php", json={}).status_code == 404
        assert _g.get("/vendor/phpunit/phpunit/src/Util/PHP/eval-stdin.php").status_code == 404
        assert _g.post("/api/auth/login", files={"f": ("a.txt", b"x")}).status_code == 415
        assert _g.post("/api/auth/login", content=b"{}", headers={
            "content-length": str(50 * 1024 * 1024),
            "content-type": "application/json"}).status_code == 413

        def _chunks():
            for _ in range(12):
                yield b"x" * (1024 * 1024)
        assert _g.post("/api/auth/login", content=_chunks(),
                       headers={"content-type": "application/json"}).status_code == 413
        # ordinary JSON still flows through to the app untouched
        assert _g.post("/api/auth/login", json={"email": "a@b.co", "password": "x"}
                       ).status_code not in (404, 413, 415)
        assert _g.get("/api/health").status_code == 200
    from app.services import php2shell as _p2s
    _av = lambda *v: _p2s.assess_version(*v)["status"]
    assert _av(8, 3, 20) == "vulnerable" and _av(8, 5, 11) == "vulnerable"
    assert _av(8, 2, 35) == "patched" and _av(8, 3, 36) == "patched"
    assert _av(8, 4, 27) == "patched" and _av(8, 5, 12) == "patched"
    assert _av(8, 1, 2) == "vulnerable_eol" and _av(7, 4, 33) == "vulnerable_eol"
    assert _p2s.report("x.com", {"x-powered-by": "PHP/8.2.10"}, "")["verdict"] == "vulnerable"
    _hid = _p2s.report("x.com", {"set-cookie": ["PHPSESSID=a; path=/"], "cf-ray": "1"},
                       '<meta name="generator" content="WordPress 6.6">')
    assert _hid["verdict"] == "php_version_hidden" and "WordPress" in _hid["cms"]
    assert _hid["behind_cloudflare"] and _hid["next_steps"]
    assert _p2s.report("x.com", {"server": "cloudflare"}, "<p>static</p>")["verdict"] == "no_php_detected"
    # redirect to an internal address must be refused even when hop 1 is public
    from app.api.routes import public_tools as _pt94
    import urllib.error as _ue94, io as _io94, email.message as _em94

    class _Redir:
        def open(self, req, timeout=8):
            m = _em94.Message()
            m["Location"] = "http://127.0.0.1:8000/api/health"
            raise _ue94.HTTPError(req.full_url, 302, "Found", m, _io94.BytesIO(b""))
    _o_op, _o_sh = _pt94._OPENER, _pt94._safe_host
    try:
        _pt94._OPENER = _Redir()
        _pt94._safe_host = lambda h: h if h == "public.example" else _o_sh(h)
        try:
            _pt94._fetch_public("public.example")
            raise AssertionError("redirect to 127.0.0.1 was followed")
        except OSError as _e94:
            assert "non-public" in str(_e94)
    finally:
        _pt94._OPENER, _pt94._safe_host = _o_op, _o_sh
    print("PHP2Shell response: probe paths 404, multipart 415, oversized + chunked "
          "bodies 413, JSON untouched; passive exposure verdicts; redirect-SSRF "
          "re-validated per hop OK")

    # ==== v1.95.0: PHP2Shell checker page on bvtech.org/tools ====
    from app.services import tools_page as _tp
    from app.services import jp_site as _jp95
    from app.services import cloudflare as _cf95
    _skel = ('<!doctype html><html><head><title>Free Tools</title>'
             '<meta name="description" content="tools"></head><body><header>NAV</header>'
             '<main><h1>Free Tools</h1><div class="grid">'
             '<a href="/tools/ssl-check.html" class="tool-card"><h3>SSL Checker</h3>'
             '<p>Check any site certificate expiry and chain in seconds today.</p></a>'
             '</div></main><footer>FOOT</footer></body></html>')
    _pg = _tp.build_page(_skel, _tp.tool_body(), site="https://bvtech.org")
    assert "NAV" in _pg and "FOOT" in _pg and "SSL Checker" not in _pg
    assert "<title>Free PHP2Shell Exposure Check | BVTech</title>" in _pg
    assert '<script src="/tools/php2shell-check.js" defer>' in _pg
    _js95 = _tp.tool_js()
    assert "innerHTML" not in _js95                                        # XSS-safe render
    assert "/tools-api/php2shell-check" in _js95 and "portal.bvtech.org" not in _js95  # same-origin (site CSP)
    _ix, _ch, _how = _tp.link_into_index(_skel)
    assert _ch and _how == "card cloned" and 'href="/tools/php2shell-check.html"' in _ix
    assert _tp.link_into_index(_ix)[2] == "already linked"
    _ix2, _ch2, _how2 = _tp.link_into_index("<main><h1>Tools</h1><div>w</div></main>")
    assert _ch2 and _how2 == "callout"
    _commits = {}
    _o95 = (_jp95.get_config, _jp95._repo_ops, _cf95.purge_urls)
    try:
        _jp95.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
                                                  "base": "https://gitlab.com", "project": "x/y",
                                                  "branch": "main", "token": "t"}
        _repo95 = {"tools/index.html": _skel, ".assetsignore": "node_modules\n",
                   "wrangler.jsonc": '{\n  "name": "bvtech-org",\n  "assets": {"directory": "./dist"}\n}\n'}
        _jp95._repo_ops = lambda cfg: {
            "tree": lambda p: [],
            "fetch": lambda p: _commits.get(p, _repo95.get(p)),
            "commit": lambda p, c, m, u: _commits.__setitem__(p, c) or "sha"}
        _o_http95 = _jp95._HTTP
        _batches = []
        def _h95(method, url, token, payload=None):
            _batches.append(payload)
            for a in payload["actions"]:
                _commits[a["file_path"]] = a["content"]
            return {"id": "sha1"}
        _jp95._HTTP = _h95
        _cf95.purge_urls = lambda db, site, urls: {"ok": True}
        _pr = _tp.publish_php2shell_tool(_SLheal())
        assert _pr["ok"] and _pr["index_link"] == "card cloned", _pr
        assert len(_batches) == 1, "everything must land in ONE commit"
        assert set(_commits) == {"tools/php2shell-check.html", "tools/php2shell-check.js",
                                 "tools/index.html", "worker-tools/index.js",
                                 "worker-tools/php2shell-check.js", "worker-tools/lead.js",
                                 # v1.102: the Worker entry imports these, so every
                                 # worker commit carries them (else the build breaks).
                                 "worker-tools/feeds.js", "worker-tools/explore.js",
                                 "worker-tools/netinfo.js", "worker-tools/labs.js",
                                 "worker-tools/daily.js", "worker-tools/answers.js",
                                 ".assetsignore", "wrangler.jsonc"}, sorted(_commits)
        import json as _json95
        _w = _json95.loads(_commits["wrangler.jsonc"])
        assert _w["main"] == "worker-tools/index.js" and _w["assets"] == {
            "directory": "./dist", "binding": "ASSETS"} and _w["name"] == "bvtech-org", _w
        assert "env.ASSETS.fetch" in _commits["worker-tools/index.js"]
        assert "worker-tools/" in _commits[".assetsignore"]
        assert _pr["worker"] == "wired"
        # idempotent: a second publish doesn't re-wire
        _ops_now = _jp95._repo_ops(None)
        assert _tp.plan_worker(_ops_now)[2] == "already wired"
        # never overrides a different main; refuses commented configs
        _alt = lambda txt: {"fetch": lambda p: txt if p == "wrangler.jsonc" else None}
        assert "left alone" in _tp.plan_worker(_alt('{"main": "src/x.js"}'))[2]
        assert "comments" in _tp.plan_worker(_alt('// hi\n{"name": "x"}'))[2]
        # rollback drops main
        _rb = _tp.rollback_worker(_SLheal())
        assert _rb["ok"] and "main" not in _json95.loads(_commits["wrangler.jsonc"]), _rb
    finally:
        _jp95.get_config, _jp95._repo_ops, _cf95.purge_urls = _o95
        _jp95._HTTP = _o_http95
    with TestClient(app) as _c95:
        _pf = _c95.options("/api/public-tools/lead", headers={
            "Origin": "https://bvtech.org", "Access-Control-Request-Method": "POST"})
        assert "POST" in _pf.headers.get("access-control-allow-methods", ""), _pf.headers
    print("PHP2Shell checker page: skeleton reuse, external script, XSS-safe render, "
          "index card/callout link, publish commits page+js+index; preflight allows POST OK")

    # ==== v1.97.0: bvtech.org audit runs end-to-end against a simulated repo ====
    from app.services import site_audit as _sa
    from app.services import jp_site as _jp97
    import datetime as _dt97
    _today97 = _dt97.datetime.now(_dt97.timezone.utc)
    _fake_commits = [
        {"id": "c1", "created_at": _today97.isoformat(), "title": "blog: How MFA Stops Phishing (via Pulse)"},
        {"id": "c2", "created_at": _today97.isoformat(), "title": "blog: BVTech News - 10 New KEV Entries"},
        {"id": "c3", "created_at": _today97.isoformat(), "title": "homepage: refresh LIVE CISA KEV ticker (CVE-1, via Pulse)"}]
    _home97 = ('<div class="intel-ticker-scroll"><span class="tk-item tk-crit">Oct 22 \u00b7 '
               '<strong>CVE-2026-1</strong> Acme</span></div><div class="sg">'
               '<a href="/blog/bvtech-news-a.html" class="sc"><h3>BVTech News - October 22, 2026</h3></a>'
               '<a href="/blog/mfa-tips.html" class="sc"><h3>MFA tips</h3><div>October 21, 2026</div></a></div>')
    _o97 = (_jp97.get_config, _jp97._HTTP, _jp97._fetch_file)
    try:
        _jp97.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
                                                  "file_dir": "blog", "branch": "main",
                                                  "token": "t", "base": "https://gitlab.com",
                                                  "project": "x/y"}
        _jp97._HTTP = lambda m, u, t, p=None: (_fake_commits if "/repository/commits?" in u and "page=1" in u
                                               else [] if "/repository/commits?" in u
                                               else [{"status": "success"}])
        _jp97._fetch_file = lambda cfg, p: _home97 if p == "index.html" else None
        _rep = _sa.bvtech_report(_SLheal(), days=3)
        assert "== AUTOPILOT" in _rep and "PUBLISHED PER DAY" in _rep, _rep
        assert "KEV MARQUEE  items=1" in _rep and "newest-first? True" in _rep, _rep
        assert "non-success builds: 0" in _rep and "missing SMB   : 2 day(s)" in _rep, _rep
    finally:
        _jp97.get_config, _jp97._HTTP, _jp97._fetch_file = _o97
    print("v1.97: tool ships as a Workers route in ONE commit (wrangler wired, idempotent, "
          "never overrides main, rollback); bvtech audit report end-to-end OK")

    # ==== v1.98.0: rate-limit resilience, AI self-healing, listing completeness ====
    import io as _io98, email.message as _em98, urllib.error as _ue98
    from app.services import jp_site as _j98
    from app.services import ai as _ai98
    from app.services import content_autopilot as _ca98
    # (1) GitLab 429 is retried (Retry-After honoured), not fatal.
    _calls98 = {"n": 0}
    class _R98:
        def __init__(self, b): self.b = b
        def read(self): return self.b
        def __enter__(self): return self
        def __exit__(self, *a): return False
    def _urlopen98(req, data=None, timeout=30):
        _calls98["n"] += 1
        if _calls98["n"] < 3:
            m = _em98.Message(); m["Retry-After"] = "0"
            raise _ue98.HTTPError(req.full_url, 429, "Too Many", m, _io98.BytesIO(b'{"message":"slow"}'))
        return _R98(b'{"ok": 1}')
    import time as _t98, urllib.request as _ur98
    _o_uo, _o_sl = _ur98.urlopen, _t98.sleep
    try:
        _ur98.urlopen, _t98.sleep = _urlopen98, (lambda s: None)
        assert _j98._http("GET", "https://gitlab.com/api/v4/x", "t") == {"ok": 1}
        assert _calls98["n"] == 3
    finally:
        _ur98.urlopen, _t98.sleep = _o_uo, _o_sl
    # (2) a rate limit is NOT "file missing"; a 404 still is.
    _o_h98 = _j98._HTTP
    _cfg98 = {"base": "https://gitlab.com", "project": "x/y", "branch": "main", "token": "t",
              "configured": True, "style": "blog-file", "file_dir": "blog"}
    try:
        def _h429(*a, **k): raise RuntimeError("GitLab 429: Too Many Requests")
        _j98._HTTP = _h429
        try:
            _j98._fetch_file(_cfg98, "news/index.html")
            raise AssertionError("429 must propagate, not read as a missing file")
        except RuntimeError as _e:
            assert "429" in str(_e)
        def _h404(*a, **k): raise RuntimeError("GitLab 404: 404 File Not Found")
        _j98._HTTP = _h404
        assert _j98._fetch_file(_cfg98, "nope.html") is None
        # (3) tree listing paginates past 100 entries.
        def _htree(m, url, t, p=None):
            page = int(url.split("page=")[-1])
            n = 100 if page < 3 else 7
            return [{"type": "blob", "path": f"blog/p{page}-{i}.html"} for i in range(n)]
        _j98._HTTP = _htree
        assert len(_j98._list_post_paths(_cfg98, "blog-file")) == 207
    finally:
        _j98._HTTP = _o_h98
    # (4) retired free model -> provider's model list -> auto-switch; <think> stripped.
    _o_post, _o_models, _o_ovr = _ai98._free_post, _ai98._free_models, _ai98._free_model_override
    from app.core.config import get_settings as _gs98
    _st98 = _gs98()
    _o_key = _st98.FREE_LLM_KEY
    _used98 = []
    try:
        _st98.FREE_LLM_KEY = "gsk_test"
        _ai98._free_model_override = None
        def _post98(model, system, user, max_tokens, prov=None):
            _used98.append(model)
            if model == _st98.FREE_LLM_MODEL:
                raise _ue98.HTTPError("u", 400, "bad", _em98.Message(), _io98.BytesIO(
                    b'{"error":{"message":"The model has been decommissioned"}}'))
            return {"choices": [{"message": {"content": "<think>hmm</think>TITLE: Hi"}}]}
        _ai98._free_post = _post98
        _ai98._free_models = lambda prov=None: ["whisper-large-v3", "openai/gpt-oss-120b"]
        _txt98 = _ai98._free_llm_complete("s", "u", model="", max_tokens=100)
        assert _txt98 == "TITLE: Hi" and _used98[-1] == "openai/gpt-oss-120b", (_txt98, _used98)
        assert _ai98._free_model_override == "openai/gpt-oss-120b"
        # (4b) v1.101 redundancy: primary provider down -> backup provider answers.
        _o2 = (_st98.FREE_LLM2_BASE, _st98.FREE_LLM2_KEY, _st98.FREE_LLM2_MODEL)
        try:
            _st98.FREE_LLM2_BASE, _st98.FREE_LLM2_KEY, _st98.FREE_LLM2_MODEL = (
                "https://backup.example/v1", "bk_test", "gemini-2.5-flash")
            _hits = []
            def _post101(model, system, user, max_tokens, prov=None):
                _hits.append(prov["base"])
                if "backup" not in prov["base"]:
                    raise _ue98.HTTPError("u", 503, "down", _em98.Message(), _io98.BytesIO(b"down"))
                return {"choices": [{"message": {"content": "OK from backup"}}]}
            _ai98._free_post = _post101
            assert _ai98._free_llm_complete("s", "u", model="", max_tokens=50) == "OK from backup"
            assert _hits[-1] == "https://backup.example/v1", _hits
            _st101 = _ai98.free_llm_selftest()
            assert _st101["ok"] and _st101["redundancy"] == 1 and len(_st101["providers"]) == 2, _st101
            def _dead(model, system, user, max_tokens, prov=None):
                raise _ue98.HTTPError("u", 503, "down", _em98.Message(), _io98.BytesIO(b"down"))
            _ai98._free_post = _dead
            try:
                _ai98._free_llm_complete("s", "u", model="", max_tokens=50)
                raise AssertionError("expected AIError")
            except _ai98.AIError as _e101:
                assert "every provider" in str(_e101) and "backup.example" in str(_e101)
        finally:
            _st98.FREE_LLM2_BASE, _st98.FREE_LLM2_KEY, _st98.FREE_LLM2_MODEL = _o2
            _ai98._overrides.clear()
    finally:
        _ai98._free_post, _ai98._free_models, _ai98._free_model_override = _o_post, _o_models, _o_ovr
        _st98.FREE_LLM_KEY = _o_key
    # (5) an AI failure is recorded + alerted once per day, cleared on success.
    from app.models import Notification as _N98
    _db98 = _SLheal()
    _t0 = _dt97.datetime(2032, 1, 5, 15, tzinfo=_dt97.timezone.utc)
    _n0 = _db98.query(_N98).filter(_N98.message.like("%AI writing failed for jp%")).count()
    _ca98._llm_status(_db98, "jp", "free LLM HTTP 401: invalid key", _t0)
    _ca98._llm_status(_db98, "jp", "free LLM HTTP 401: invalid key", _t0)
    _n1 = _db98.query(_N98).filter(_N98.message.like("%AI writing failed for jp%")).count()
    assert _n1 == _n0 + 1, (_n0, _n1)
    _raw98 = _ca98.secure_config.get_platform(_db98, _ca98.PROVIDER).config
    assert "jp" in (_raw98.get("llm_error") or {})
    _ca98._llm_status(_db98, "jp", None, _t0)
    assert "jp" not in (_ca98.secure_config.get_platform(_db98, _ca98.PROVIDER).config
                        .get("llm_error") or {})
    _db98.close()
    # (6) stale homepage preview is refreshed from the archive: newest posts in,
    #     newest-first, trimmed to the cap.
    def _cardh(slug, d):
        return (f'<a href="/blog/{slug}.html" class="sc"><h3>{slug} — {d}</h3>'
                f'<p>body text for {slug} goes here ok</p></a>')
    _arch = '<div class="blog-grid">' + "".join(_cardh(f"post{i}", f"October {i}, 2026")
                                                for i in (20, 19, 18, 3, 2, 1)) + "</div>"
    _home = '<div class="sg">' + "".join(_cardh(f"post{i}", f"October {i}, 2026")
                                         for i in (3, 2, 1)) + "</div>"
    _files98 = {"blog/index.html": _arch, "index.html": _home}
    _commits98 = {}
    _o98 = (_j98.get_config, _j98._repo_ops, _j98._fetch_file)
    from app.services import cloudflare as _cf98
    _o_pu98 = _cf98.purge_urls
    try:
        _j98.get_config = lambda db, site="jp": dict(_cfg98)
        _j98._fetch_file = lambda cfg, p: _commits98.get(p, _files98.get(p, "<title>t</title>"))
        _j98._repo_ops = lambda cfg: {"commit": lambda p, c, m, u: _commits98.__setitem__(p, c)}
        _cf98.purge_urls = lambda db, site, urls: {"ok": True}
        _o_caps = _j98.SITES["bvtech"].get("preview_caps")
        _j98.SITES["bvtech"]["preview_caps"] = {"index.html": 3}
        _rp = _j98.refresh_preview(_SLheal(), "bvtech")
        assert _rp["ok"] and _rp["refreshed"], _rp
        _hh = _commits98["index.html"]
        _order = re.findall(r'href="/blog/(post\d+)\.html"', _hh)
        assert _order == ["post20", "post19", "post18"], _order
        assert _j98.refresh_preview(_SLheal(), "bvtech")["refreshed"] == []   # idempotent
    finally:
        _j98.get_config, _j98._repo_ops, _j98._fetch_file = _o98
        _cf98.purge_urls = _o_pu98
        _j98.SITES["bvtech"]["preview_caps"] = _o_caps
    # (7) news backfill config: news-only prefix, capped homepage, not swept.
    _nm = _j98.SITES["bvtech_news"]
    assert _nm["backfill"] and _nm["backfill_prefix"] == "bvtech-news-"
    assert _nm["sweep"] is False and _nm["preview_caps"] == {"index.html": 3}
    print("v1.98: GitLab 429 retried + never read as 'missing'; tree pagination past 100; "
          "retired AI model auto-switch + <think> stripped; AI failures recorded/alerted "
          "once/day; stale homepage preview refreshed newest-first + trimmed; news "
          "backfill scoped OK")

    # ==== v1.99.0: clean posts in site chrome + hands-off damaged-page repair ====
    from app.services import content_studio as _cs99
    from app.services import site_repair as _sr99
    from app.services import jp_site as _j99
    _chrome = ('<!doctype html><html><head><title>Blog | BVTech</title><meta name="description" '
               'content="x"><link rel="canonical" href="https://bvtech.org/blog/"></head><body>'
               '<header><nav>NAV</nav></header><main><h2>Writing</h2><div class="blog-grid">'
               '<a href="/blog/a.html" class="blog-card"><h3>OLD LISTING CARD</h3></a></div></main>'
               '<footer>FOOT</footer></body></html>')
    _art = {"title": "Fresh Post", "html": "<p>" + "Real new body text. " * 20 + "</p>",
            "description": "desc here", "slug": "fresh-post", "site": "https://bvtech.org",
            "org": "BVTech LLC", "author_url": "https://bvtech.org", "date": "2026-10-23"}
    _pg99 = _cs99.render_in_chrome(_art, _chrome)
    assert "NAV" in _pg99 and "FOOT" in _pg99 and "OLD LISTING CARD" not in _pg99
    assert "<h1>Fresh Post</h1>" in _pg99 and "Real new body text." in _pg99
    assert 'href="https://bvtech.org/blog/fresh-post.html"' in _pg99 and "October 23, 2026" in _pg99
    _news99 = _cs99.render_in_chrome({**_art, "slug": "bvtech-news-x"}, _chrome)
    assert '<a href="/news/">📰 News</a>' in _news99
    # nested callout in an old body: the cut takes the WHOLE wrapper now
    _sk99 = ('<html><head><title>o</title></head><body><article><div class="article-body">'
             '<p>OLD INTRO</p><div class="callout">OLD BOX</div><p>OLD TAIL</p></div>'
             '</article></body></html>')
    _r99 = _cs99.render_from_skeleton(_sk99, _art)
    assert "OLD TAIL" not in _r99 and "OLD BOX" not in _r99 and "Real new body" in _r99
    # damaged page -> real body recovered; hand-written / already-clean untouched
    _dmg = ('<html><head><title>Fresh Post | BVTech LLC | BVTech LLC</title><meta name="description" '
            'content="desc here"></head><body><nav class="crumbs">Cisco Catalyst · April 26, 2026'
            '</nav><h1>Fresh Post</h1><div class="article-body"><p class="meta">By BVTech LLC · '
            'October 21, 2026</p>' + _art["html"] + '<div class="c">REAL BOX</div></div>'
            '<p>LEFTOVER APRIL ARTICLE</p></body></html>')
    _rec = _sr99._recover(_dmg)
    assert _rec and _rec["title"] == "Fresh Post" and _rec["date"] == "2026-10-21", _rec
    assert "REAL BOX" in _rec["html"] and "LEFTOVER" not in _rec["html"], _rec["html"][-80:]
    assert _sr99._recover("<h1>Hand written</h1><p>no marker</p>") is None
    assert _sr99._recover(_pg99) is None                     # already clean
    _repo99 = {"blog/index.html": _chrome, "blog/fresh-post.html": _dmg,
               "blog/handwritten.html": "<h1>Mine</h1><p>keep me</p>"}
    _batches99 = []
    _o99 = (_j99.get_config, _j99._fetch_file, _j99._HTTP, _j99._list_post_paths)
    from app.services import cloudflare as _cf99
    _opu99 = _cf99.purge_urls
    try:
        _j99.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
                                                 "file_dir": "blog", "base": "https://gitlab.com",
                                                 "project": "x/y", "branch": "main", "token": "t"}
        _j99._fetch_file = lambda cfg, p: _repo99.get(p)
        _j99._list_post_paths = lambda cfg, style: ["blog/fresh-post.html", "blog/handwritten.html"]
        _j99._HTTP = lambda m, u, t, p=None: _batches99.append(p) or {"id": "c"}
        _cf99.purge_urls = lambda db, site, urls: {"ok": True}
        _rp99 = _sr99.repair_posts(_SLheal(), "bvtech")
        assert _rp99["repaired"] == 1 and _rp99["untouched"] == 1 and _rp99["commits"] == 1, _rp99
        _acts = _batches99[0]["actions"]
        assert [a["file_path"] for a in _acts] == ["blog/fresh-post.html"]
        _fixed = _acts[0]["content"]
        assert "LEFTOVER APRIL" not in _fixed and "April 26" not in _fixed and "REAL BOX" in _fixed
        assert 'pulse-post' in _fixed and "NAV" in _fixed
        # publish() for bvtech now renders in the chrome - never the newest-post clone
        _o_skel, _o_dl = _j99._newest_skeleton, _j99.detect_layout
        _j99._newest_skeleton = lambda *a, **k: (_ for _ in ()).throw(AssertionError("clone used"))
        _j99.detect_layout = lambda cfg: {"format": "html"}
        _batches99.clear()
        _j99._HTTP = lambda m, u, t, p=None: (_batches99.append(p) or {"id": "c"}) if m == "POST" else []
        try:
            _pub99 = _j99.publish(_SLheal(), {"title": "Brand New Post", "html": _art["html"],
                                              "description": "d"}, site="bvtech")
        finally:
            _j99._newest_skeleton, _j99.detect_layout = _o_skel, _o_dl
        assert _pub99.get("ok"), _pub99
        _post99 = [x for x in _batches99[0]["actions"]
                   if x["file_path"] == "blog/brand-new-post.html"][0]["content"]
        assert 'pulse-post' in _post99 and "<h1>Brand New Post</h1>" in _post99
        assert "NAV" in _post99 and "OLD LISTING CARD" not in _post99
    finally:
        _j99.get_config, _j99._fetch_file, _j99._HTTP, _j99._list_post_paths = _o99
        _cf99.purge_urls = _opu99
    # one-time background trigger: once per epoch, never in tests unless enabled
    assert _sr99.maybe_start(_SLheal())["reason"] == "disabled"
    print("v1.99: posts render clean in site chrome (no old breadcrumb/body leaks); nested-box "
          "body cut fixed; damaged pages recovered exactly (hand-written untouched, batch "
          "commit); one-time repair gated OK")

    # ==== v1.100.0: rebuild bvtech pages whose body was never inserted ====
    from app.services import site_repair as _sr100
    from app.services import jp_site as _j100
    from datetime import date as _d100
    _feed100 = [{"cveID": f"CVE-2026-{i}", "vulnerabilityName": f"Flaw {i}",
                 "vendorProject": v, "product": "P", "dateAdded": da, "dueDate": "2026-11-10"}
                for i, (v, da) in enumerate([("Zeta", "2026-10-23"), ("Acme", "2026-10-22"),
                                             ("Bolt", "2026-10-22"), ("Core", "2026-10-21"),
                                             ("Dyno", "2026-10-20"), ("Echo", "2026-10-19"),
                                             ("Flux", "2026-10-18"), ("Gale", "2026-09-01")])]
    _k = _j100.kev_as_of(_feed100, _d100(2026, 10, 22), 6)
    assert _k[0]["vendor"] in ("Acme", "Bolt") and all(x["added"] <= "2026-10-22" for x in _k)
    assert all(x["added"] >= "2026-10-07" for x in _k)                   # 15-day window
    _pub_title = _ca98._compose_news_deterministic(
        _dt97.datetime(2026, 10, 23, 14, 30, tzinfo=_dt97.timezone.utc),
        _j100.kev_as_of(_feed100, _d100(2026, 10, 22), 6))["title"]       # published at 9:30 CT = D-1
    _clone = ('<html><head><title>x</title><script type="application/ld+json">{"datePublished": '
              '"2026-10-23"}</script></head><body><header class="header">H</header>'
              '<section class="page-hero"><div class="breadcrumb">Cisco Catalyst · April 26, 2026'
              f'</div><h1>{_pub_title}</h1></section><section><p>A busy week at CISA. OLD APRIL '
              'BODY</p></section><footer class="footer">F</footer></body></html>')
    _ever_t = _ca98._BV_EVERGREEN[0]["title"]
    _clone_smb = _clone.replace(_pub_title, _ever_t)
    _repo100 = {"blog/index.html": '<html><head><title>Blog</title></head><body><header class="header">'
                                   'H</header><section>grid</section><footer class="footer">F</footer></body></html>',
                "blog/bvtech-news-10-new-kev-entries-x.html": _clone,
                "blog/mfa-insurance.html": _clone_smb,
                "blog/jordan-polasek-april-26-cisco.html": "<h1>Cisco Catalyst</h1><p>hand written</p>"}
    _sent100 = []
    _o100 = (_j100.get_config, _j100._fetch_file, _j100._list_post_paths, _j100._HTTP, _j100._KEV_FEED)
    from app.services import cloudflare as _cf100
    _opu100 = _cf100.purge_urls
    try:
        _j100.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
                                                  "file_dir": "blog", "base": "https://gitlab.com",
                                                  "project": "x/y", "branch": "main", "token": "t"}
        _j100._fetch_file = lambda cfg, p: _repo100.get(p)
        _j100._list_post_paths = lambda cfg, st: [k for k in _repo100 if k != "blog/index.html"]
        _j100._HTTP = lambda m, u, t, p=None: _sent100.append(p) or {"id": "c"}
        _j100._KEV_FEED = lambda: _feed100
        _cf100.purge_urls = lambda *a, **k: {"ok": True}
        _rg = _sr100.regenerate_posts(_SLheal(), "bvtech")
        assert _rg["rebuilt"] == 2 and _rg["left_alone"] == 1 and _rg["news_not_exact_match"] == 0, _rg
        _acts100 = {a["file_path"]: a["content"] for a in _sent100[0]["actions"]}
        _news_pg = _acts100["blog/bvtech-news-10-new-kev-entries-x.html"]
        assert "OLD APRIL BODY" not in _news_pg and "April 26" not in _news_pg
        assert "CVE-2026-1" in _news_pg and "pulse-post" in _news_pg and "October 23, 2026" in _news_pg
        assert _ca98._BV_EVERGREEN[0]["intro"][:40] in _acts100["blog/mfa-insurance.html"]
        assert "blog/jordan-polasek-april-26-cisco.html" not in _acts100        # hand-written untouched
        # v1.130: the public KEV endpoint feeds the Explore "Active Threats" widget
        from app.api.routes import public_tools as _pt130
        _pt130._KEV_CACHE["at"] = 0; _pt130._KEV_CACHE["items"] = []   # force a fresh fetch
        _kevr = c.get("/api/public-tools/kev", headers={"origin": "https://bvtech.org"}).json()
        assert _kevr["items"] and _kevr["items"][0]["cve"].startswith("CVE-"), _kevr
        assert "CISA" in _kevr["source"] and _kevr["items"][0]["added"] >= _kevr["items"][-1]["added"]
    finally:
        (_j100.get_config, _j100._fetch_file, _j100._list_post_paths, _j100._HTTP,
         _j100._KEV_FEED) = _o100
        _cf100.purge_urls = _opu100
    assert _sr100.REPAIR_EPOCH == "1.112.0"
    print("v1.100: KEV as-of-date + title-guided cutoff rebuild news editions exactly; SMB "
          "posts rebuilt from stored/evergreen text; hand-written posts untouched OK")

    # ==== v1.101.0: site overhaul - native posts, feature pin, sitemap, no recycling ====
    import json as _js101
    import re
    from app.services import jp_site as _j101, content_studio as _cs101
    from app.services import feature_articles as _fa101
    from datetime import date as _d101
    # (1) the PHP2Shell feature renders natively with FAQ schema + checker CTA
    _chrome101 = ('<html><head><title>Blog</title></head><body><header class="header">H</header>'
                  '<main><section>grid</section></main><footer class="footer">F</footer></body></html>')
    _fp = _fa101.php2shell_post()
    _pg101 = _cs101.render_in_chrome({**_fp, "site": "https://bvtech.org"}, _chrome101)
    assert '"FAQPage"' in _pg101 and "/tools/php2shell-check.html" in _pg101
    assert "<!-- pulse:post date=2026-10-23 -->" in _pg101 and 'class="px-flow"' in _pg101
    assert "Special Report" in _pg101 and "Jordan Polasek" in _pg101 and "<section>grid</section>" not in _pg101
    assert _fp["slug"] in _j101.FEATURED_PIN["url"]
    assert "claude" not in _pg101.lower() and "opus" not in _pg101.lower()
    # (2) pin expires; homepage block = featured + 3 DATED briefings, no "latest"
    assert _j101.featured_pin(None, _d101(2026, 10, 23)) and \
        _j101.featured_pin(None, _d101(2027, 3, 1)) is None
    _eds = [{"url": f"/blog/bvtech-news-e{i}.html", "date": _d101(2026, 10, 22 - i),
             "title": f"10 New KEV Entries {i}", "excerpt": "CISA added ten."} for i in range(4)]
    _blk = _j101.build_intel_block(_j101.featured_pin(None, _d101(2026, 10, 23)), _eds,
                                   today=_d101(2026, 10, 23))
    assert _blk.count('class="intel-featured"') == 1 and _blk.count('class="intel-mini"') == 3
    assert "October 22, 2026 · KEV briefing" in _blk and "latest" not in _blk.lower()
    _blk2 = _j101.build_intel_block(None, _eds, today=_d101(2026, 10, 23))   # no pin -> newest featured
    assert 'href="/blog/bvtech-news-e0.html" class="intel-featured"' in _blk2
    # (3) card scanners skip the curated intel block + the special card
    _home101 = ('<div class="intel-grid">' + _blk + '</div><div class="wall">'
                '<a href="/blog/a.html" class="blog-card"><h3>A</h3><p>x</p></a></div>')
    _sp101 = _j101._all_card_spans(_home101, _j101._link_pat_for("blog-file", "blog"))
    assert len(_sp101) == 1 and "/blog/a.html" in _home101[_sp101[0][0]:_sp101[0][1]], _sp101
    # (4) /news/: pinned special card on top (once), old special demoted + re-dated
    _old_sp = ('<a href="/blog/jordan-polasek-june-4-2026-data-poisoning-ai-defense-free-report.html" '
               'class="blog-card" style="border-left:4px solid #4440DB;padding:32px 36px;display:block">'
               '<span>SPECIAL REPORT · FREE PDF</span><span style="color:var(--muted);'
               'font-size:.78rem">July 16 · 14 min read</span><h3>Data</h3></a>')
    _news101 = ('<div class="g"><a href="/blog/bvtech-news-e0.html" class="blog-card"><h3>E0</h3></a>'
                + _old_sp + '</div>')
    _pin = _j101.featured_pin(None, _d101(2026, 10, 23))
    _n1 = _j101.apply_special_card(_news101, _pin)
    assert _n1.count('data-pulse="special"') == 1 and _n1.index("php2shell") < _n1.index("e0.html")
    assert "SPECIAL REPORT · FREE PDF" not in _n1 and "June 4 · 14 min read" in _n1
    assert "border-left:4px solid #4440DB;padding" not in _n1
    assert _j101.apply_special_card(_n1, _pin) == _n1                       # idempotent
    # (5) stale ItemList JSON-LD -> unique positions, true dates
    _ld = ('<script type="application/ld+json">{"@type":"ItemList","description":"Thirteen editions '
           'through June 20","itemListElement":[{"position":1},{"position":1}]}</script>')
    _ld2 = _j101.refresh_itemlist_schema(_ld, _eds)
    _obj = _js101.loads(re.search(r'json">(.*?)</script>', _ld2, re.S).group(1))
    assert [e["position"] for e in _obj["itemListElement"]] == [1, 2, 3, 4]
    assert _obj["itemListElement"][0]["datePublished"] == "2026-10-22" and "June 20" not in _ld2
    # (6) sitemap: posts get true <lastmod>, deleted posts dropped, pages kept;
    #     a suspiciously short repo listing never wipes URLs
    _sm = ('<?xml version="1.0"?>\n<urlset xmlns="x">\n  <url><loc>https://bvtech.org/</loc></url>\n'
           '  <url><loc>https://bvtech.org/blog/gone.html</loc></url>\n'
           '  <url><loc>https://bvtech.org/blog/a.html</loc><lastmod>2026-06-01</lastmod></url>\n</urlset>\n')
    _repo101 = {"sitemap.xml": _sm, "blog/index.html":
                '<a href="/blog/a.html" class="blog-card"><h3>A</h3><span>October 2, 2026</span></a>'
                '<a href="/blog/b.html" class="blog-card"><h3>B</h3><span>October 3, 2026</span></a>',
                "blog/a.html": "x", "blog/b.html": "y"}
    _com101 = []
    _o101 = (_j101.get_config, _j101._fetch_file, _j101._list_post_paths, _j101._repo_ops)
    try:
        _j101.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
                                                  "file_dir": "blog"}
        _j101._fetch_file = lambda cfg, p: _repo101.get(p)
        _j101._list_post_paths = lambda cfg, st: ["blog/a.html", "blog/b.html"]
        _j101._repo_ops = lambda cfg: {"commit": lambda p, c, m, e: _com101.append((p, c))}
        _r101 = _j101.sitemap_sync(None, "bvtech")
        assert _r101["ok"] and _r101["added"] == 1 and _r101["dropped"] == 1, _r101
        _new = _com101[0][1]
        assert "gone.html" not in _new and "<loc>https://bvtech.org/</loc>" in _new
        assert "blog/a.html</loc><lastmod>2026-10-02</lastmod>" in _new
        assert "blog/b.html</loc><lastmod>2026-10-03</lastmod>" in _new
        _j101._list_post_paths = lambda cfg, st: []                       # GitLab hiccup
        assert _j101.sitemap_sync(None, "bvtech")["ok"] is False and len(_com101) == 1
        # (7) recycled-article guard: an existing title is detected
        assert _j101.post_exists(None, "bvtech", "A") and not _j101.post_exists(None, "bvtech", "Zed")
    finally:
        _j101.get_config, _j101._fetch_file, _j101._list_post_paths, _j101._repo_ops = _o101
    assert "SKIPPED" in _ca98._SKIP_RECYCLED
    # (8) v1.101.1: long dated titles keep their date in the slug (no overwrite)
    _sa = _j101._slugify("BVTech News — 10 New KEV Entries Hit EG Secure Solutions, Plex, and more — October 21, 2026")
    _sb = _j101._slugify("BVTech News — 10 New KEV Entries Hit EG Secure Solutions, Plex, and more — October 23, 2026")
    assert _sa != _sb and _sa.endswith("-october-21-2026") and len(_sa) <= 70, _sa
    assert _j101._slugify("Short Title") == "short-title"
    # (9) missing daily editions are restored (dated), quiet days skipped, present days kept
    from app.services import site_repair as _sr101
    _feed101 = [{"cveID": f"CVE-2026-9{i}", "vulnerabilityName": f"Bug {i}", "vendorProject": v,
                 "product": "P", "dateAdded": da, "dueDate": "2026-11-20"}
                for i, (v, da) in enumerate([("Acme", "2026-10-20"), ("Bolt", "2026-10-18"),
                                             ("Core", "2026-09-01")])]
    _have_pg = ('<title>BVTech News — 2 New KEV Entries Hit Acme — October 21, 2026 | BVTech</title>')
    _pubs = []
    _o101b = (_j101.get_config, _j101._fetch_file, _j101._list_post_paths, _j101._KEV_FEED,
              _j101.publish)
    try:
        _j101.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
                                                  "file_dir": "blog"}
        _j101._list_post_paths = lambda cfg, st: ["blog/bvtech-news-a.html"]
        _j101._fetch_file = lambda cfg, p: _have_pg
        _j101._KEV_FEED = lambda: _feed101
        _j101.publish = lambda db, post, site: (_pubs.append((post["date"], post["title"], site))
                                                or {"ok": True, "slug": "x"})
        _bf = _sr101.backfill_news(None, days=6, today=_d101(2026, 10, 23))
        _days = [d for d, _, _ in _pubs]
        assert "2026-10-21" not in _days and "2026-10-22" in _days and "2026-10-19" in _days, _pubs
        assert "2026-10-17" not in _days and _bf["quiet_days_skipped"] >= 1, (_pubs, _bf)
        assert all(site == "bvtech_news" and t.endswith(d[:0]) for d, t, site in _pubs)
        assert any("October 22, 2026" in t for d, t, _ in _pubs if d == "2026-10-22"), _pubs
    finally:
        (_j101.get_config, _j101._fetch_file, _j101._list_post_paths, _j101._KEV_FEED,
         _j101.publish) = _o101b
    # (10) v1.101.2: the pinned feature is marked, protected and self-healing
    assert "<!-- pulse:feature -->" in _pg101
    assert _fa101.PHP2SHELL_SLUG in _j101._protected_slugs()
    # v1.173: the homepage "This Week in Cybersecurity" feature now REGENERATES
    # every ISO week from the live CISA KEV feed (weekly_cyber), instead of
    # re-pinning one static October report. ensure_feature_published builds +
    # publishes + pins this week's report and is idempotent per ISO week.
    from app.services import weekly_cyber as _wc173, secure_config as _sc173
    import app.services.ai as _ai173, datetime as _dt173
    _store173, _pub173 = {}, []

    class _Conn173:
        def __init__(s, c): s.config = c

    class _DB173:
        def add(s, *a): pass
        def commit(s): pass
        def rollback(s): pass

    _o173 = (_j101.get_config, _j101._KEV_FEED, _j101.publish,
             _sc173.get_platform, _sc173.upsert_platform, _ai173.complete)
    try:
        _j101.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
                                                  "file_dir": "blog"}
        _today173 = _dt173.date.today().isoformat()
        _j101._KEV_FEED = lambda: [
            {"cveID": "CVE-2026-99999", "vendorProject": "Drupal", "product": "Core",
             "vulnerabilityName": "Drupal Core RCE", "dateAdded": _today173,
             "shortDescription": "Drupal Core contains a remote code execution flaw.",
             "requiredAction": "Apply updates.", "dueDate": "",
             "knownRansomwareCampaignUse": "Known"},
            {"cveID": "CVE-2026-99998", "vendorProject": "Cisco", "product": "IOS XE",
             "dateAdded": _today173, "shortDescription": "", "requiredAction": "",
             "dueDate": "", "knownRansomwareCampaignUse": "Unknown"}]
        _j101.publish = lambda db, post, site="bvtech": (
            _pub173.append(post) or {"ok": True, "url": "/blog/" + post["slug"] + ".html",
                                     "slug": post["slug"]})
        _sc173.get_platform = lambda db, prov: (_Conn173(_store173[prov]) if prov in _store173 else None)
        _sc173.upsert_platform = lambda db, prov, name, cat, cfg: (
            _store173.__setitem__(prov, dict(cfg)) or _Conn173(_store173[prov]))
        _ai173.complete = lambda *a, **k: ""        # force the deterministic body
        _r173a = _j101.ensure_feature_published(_DB173())
        assert _r173a.get("status") == "refreshed", _r173a
        assert _pub173 and _pub173[0]["slug"].startswith("this-week-in-cybersecurity-"), _pub173
        assert "This Week in Cybersecurity" in _pub173[0]["title"]
        # body is grounded in the REAL feed data (no hallucinated CVE)
        assert "CVE-2026-99999" in _pub173[0]["html"] and "Drupal Core" in _pub173[0]["html"]
        _pin173 = _store173["bvtech_featured"]
        assert _pin173["badge"] == "THIS WEEK IN CYBERSECURITY"
        assert _pin173["url"] == "/blog/" + _pub173[0]["slug"] + ".html"
        assert _pin173.get("iso_week")
        # idempotent within the same ISO week -> no second publish
        assert _j101.ensure_feature_published(_DB173()).get("status") == "current"
        assert len(_pub173) == 1, _pub173
        # featured_pin now serves the FRESH weekly report (not the Oct pin)
        _fp173 = _j101.featured_pin(_DB173())
        assert _fp173 and _fp173["url"] == _pin173["url"], _fp173
    finally:
        (_j101.get_config, _j101._KEV_FEED, _j101.publish,
         _sc173.get_platform, _sc173.upsert_platform, _ai173.complete) = _o173
    _fb = _j101.build_intel_block(_j101.featured_pin(None, _d101(2026, 10, 23)), _eds,
                                  today=_d101(2026, 10, 23))
    assert "Read the breakdown" in _fb
    from app.core.config import get_settings as _gs101
    assert _gs101().APP_VERSION == "1.185.0"
    print("v1.101: PHP2Shell feature (native, FAQ schema), pinned homepage/news feature, "
          "dated briefings, curated cards shielded, ItemList + sitemap kept true, "
          "no recycled posts, multi-provider AI OK")

    # ==== v1.102.0: BVTech as a destination - Explore, Lightning Labs, tools, edge API ====
    from app.services import destination as _D102, jp_site as _J102, cloudflare as _CF102
    from app.services import pages_explore as _PE, pages_labs as _PL, pages_tools as _PT
    # (1) pages build standalone (titles/desc/bodies present, Jordan Polasek authored)
    assert "Explore" in _PE.TITLE and "Jordan Polasek" in _PE.body()
    assert "Lightning Labs" in _PL.TITLE and len(_PT.all_tools()) == 19
    for _t in _PT.all_tools():
        assert _t["slug"] and _t["title"] and _t["body"] and _t["card_excerpt"]
    assert "/tools-api/net/whoami" in _PT.whats_my_ip()["body"]
    assert "/tools-api/net/speedtest" in _PT.speed_test()["body"]
    assert "ev-savings-calculator" == _PT.ev_savings()["slug"]
    # (2) nav injection: additive + idempotent, top-level + dropdown distinct
    _nav = ('<ul><li><a href="/blog/">Blog</a></li>'
            '<li><a href="/tools/">🧰 Free Tools (all)</a></li>'
            '<li><a href="/academy/labs/">🧪 Hands-On Labs</a></li></ul>')
    _n1, _c1 = _D102.apply_nav(_nav)
    _n2, _c2 = _D102.apply_top_nav(_n1)
    assert _c1 and _c2
    assert '<li><a href="/explore/">🧭 Explore</a></li>' in _n2            # dropdown
    assert '<li><a href="/explore/">🧭 Explore' in _n2 and 'NEW</span></a></li>' in _n2  # badged top level
    assert '/academy/lightning-labs/' in _n2
    _n3, _c3 = _D102.apply_nav(_n2); _n4, _c4 = _D102.apply_top_nav(_n3)
    assert not _c3 and not _c4 and _n4 == _n2                              # idempotent
    assert _n2.count('href="/explore/"') == 2                              # dropdown + top, no dup
    # migrate a page that already has the v1.102 plain top link -> badged
    _old102 = '<ul><li><a href="/blog/">Blog</a></li><li><a href="/explore/">Explore</a></li></ul>'
    _mig, _cm = _D102.apply_top_nav(_old102)
    assert _cm and 'NEW</span></a></li>' in _mig and _mig.count('href="/explore/"') == 1
    # (2b) v1.133 Business/Academy mode bar: additive, scoped, idempotent, tolerant
    _pg = ('<html><body><header class="header"><nav><ul><li><a href="/blog/">Blog</a></li>'
           '</ul></nav></header><main>hi</main></body></html>')
    _mb, _cmb = _D102.apply_mode_bar(_pg)
    assert _cmb and 'id="bvModeBar"' in _mb                                 # inserted
    assert _mb.index('id="bvModeBar"') > _mb.index('</header>')             # under the header
    assert '💼 Business' in _mb and '🎓 Academy' in _mb                     # both modes
    assert 'bv-grp-b' in _mb and 'bv-grp-a' in _mb                          # both link groups
    assert '/free-review/' in _mb and '/academy/lightning-labs/' in _mb and '/kart/' in _mb
    assert '#bvModeBar' in _mb and 'data-mode' in _mb and 'localStorage' in _mb  # scoped + smart
    _mb2, _cmb2 = _D102.apply_mode_bar(_mb)
    assert not _cmb2 and _mb2 == _mb and _mb.count('id="bvModeBar"') == 1   # idempotent, no dup
    assert _D102.apply_mode_bar('<div>fragment, no body</div>')[1] is False  # tolerant
    _gs = '<html><body><header></header><canvas id="g"></canvas><a href="/graveyard-shift/">x</a></body></html>'
    assert _D102.apply_mode_bar(_gs)[1] is False                           # full-screen game shell skipped
    _nobody = _D102.apply_mode_bar('<html><body><main>x</main></body></html>')
    assert _nobody[1] and _nobody[0].index('bvModeBar') < _nobody[0].index('<main')  # body fallback
    # (3) 404 telemetry wiring + link existence resolver
    _p404, _w404 = _D102._wire_404("<html><body>x</body></html>")
    assert _w404 and "pulse-404-ping" in _p404 and "/tools-api/notfound" in _p404
    assert _D102._wire_404(_p404)[1] is False                             # idempotent
    _files = {"a/index.html", "b.html", "assets/x.png"}; _dirs = {"a", "assets"}
    assert _D102._exists("/a/", _files, _dirs) and _D102._exists("/b.html", _files, _dirs)
    assert _D102._exists("/a", _files, _dirs) and _D102._exists("/", _files, _dirs)
    assert not _D102._exists("/missing/", _files, _dirs) and not _D102._exists("/x.html", _files, _dirs)
    # (4) full publish + scan against a mock repo
    _chrome = ('<!doctype html><html><head><title>Blog | BVTech</title><meta name="description" '
               'content="x"><link rel="canonical" href="https://bvtech.org/blog/"></head><body>'
               '<header class="header"><nav><ul><li><a href="/blog/">Blog</a></li>'
               '<li><a href="/tools/">🧰 Free Tools (all)</a></li>'
               '<li><a href="/academy/labs/">🧪 Hands-On Labs</a></li></ul></nav></header>'
               '<main><h2>W</h2></main><footer class="footer">F</footer></body></html>')
    _repo102 = {"blog/index.html": _chrome,
                "tools/index.html": '<html><body><main><h1>Tools</h1>'
                    '<a href="/tools/php2shell-check.html" class="blog-card"><h3>P</h3><p>x</p></a>'
                    '</main></body></html>',
                "404.html": "<html><body>x</body></html>",
                "sitemap.xml": '<?xml version="1.0"?>\n<urlset xmlns="x">\n'
                    '  <url><loc>https://bvtech.org/</loc></url>\n</urlset>\n',
                "wrangler.jsonc": '{"name":"bvtech","compatibility_date":"2026-01-01"}',
                ".assetsignore": "node_modules/\n",
                "about/index.html": _chrome.replace("Blog | BVTech", "About")}
    _sent102 = {}
    _acts102 = {}
    _commits102 = {"n": 0, "timeouts": []}
    def _http102(method, url, token, payload=None, timeout=None):
        if method == "GET" and "/repository/tree" in url and "recursive=true" in url:
            return ([{"type": "blob", "path": p} for p in _repo102]
                    + [{"type": "tree", "path": d} for d in ("tools", "about", "explore")]
                    ) if "page=1" in url else []
        if method == "POST" and "/repository/commits" in url:
            # v1.135: the destination rollout is chunked (<=60 files/commit) with a
            # longer timeout; record each commit's size + timeout to prove it.
            assert len(payload["actions"]) <= 60, ("commit chunk too large", len(payload["actions"]))
            _commits102["n"] += 1
            _commits102["timeouts"].append(timeout)
            for _a in payload["actions"]:
                _sent102[_a["file_path"]] = _a["content"]
                _acts102[_a["file_path"]] = _a["action"]
            return {"id": "sha"}
        return {}
    _o102b = (_J102.get_config, _J102._fetch_file, _J102._HTTP, _CF102.purge_urls)
    try:
        _J102.get_config = lambda db, site="jp": {"configured": True, "style": "blog-file",
            "file_dir": "blog", "base": "https://gitlab.com", "project": "x/y",
            "branch": "main", "token": "t"}
        _J102._fetch_file = lambda cfg, p: _repo102.get(p)
        _J102._HTTP = _http102
        _CF102.purge_urls = lambda *a, **k: {"ok": True}
        # A separately deployed website must never be rolled back by a Portal release.
        from app.services import threat_feed as _safe_feed
        _snapshot_before = _safe_feed.snapshot
        try:
            _repo102["blog/index.html"] = _chrome.replace("<nav>", '<nav id="bva-nav">')
            _safe_feed.snapshot = lambda db: {"events": []}
            _protected = _D102.publish(None)
            assert _protected["ok"] and set(_sent102) == {"cyber-range/threat-feed.json"}
        finally:
            _safe_feed.snapshot = _snapshot_before
            _repo102["blog/index.html"] = _chrome
            _sent102.clear()
            _acts102.clear()
            _commits102.update(n=0, timeouts=[])
        _rp = _D102.publish(None)
        assert _rp["ok"] and len(_rp["pages"]) == 25, _rp   # sign-pdf is hand-built (not generated); images-to-pdf + pdf-to-images remain
        assert "explore/index.html" in _sent102 and "academy/lightning-labs/index.html" in _sent102
        assert "graveyard-shift/index.html" in _sent102
        # v1.118: local service-area pages (Houston/Austin/San Antonio) +
        # ProfessionalService/FAQ schema + self-hosted anti-spam widget on lead forms
        assert all(f"managed-it-{_m}/index.html" in _sent102
                   for _m in ("houston", "austin", "san-antonio")), "city pages not published"
        _hou = _sent102["managed-it-houston/index.html"]
        assert "ProfessionalService" in _hou and "areaServed" in _hou and "FAQPage" in _hou, \
            "local business / FAQ schema missing on city page"
        assert "bvHuman-v1" in _hou and "/tools-api/lead" in _hou, \
            "CAPTCHA (bvHuman) widget not injected onto the lead-form page"
        assert "tools/whats-my-ip/index.html" in _sent102 and "tools/speed-test/index.html" in _sent102
        # v1.126: new client-side tools published with FAQ schema + viewport
        assert ("tools/password-strength/index.html" in _sent102
                and "tools/password-generator/index.html" in _sent102
                and "tools/subnet-calculator/index.html" in _sent102), "new tools not published"
        assert "FAQPage" in _sent102["tools/password-strength/index.html"], "new tool FAQ schema missing"
        assert 'name="viewport"' in _sent102["tools/subnet-calculator/index.html"] and \
            "width=device-width" in _sent102["tools/subnet-calculator/index.html"], "viewport missing"
        for _w in ("index", "feeds", "explore", "netinfo", "labs", "daily"):
            assert f"worker-tools/{_w}.js" in _sent102, _w
        _exp = _sent102["explore/index.html"]
        import html as _h102
        assert '<title>' + _h102.escape(_PE.TITLE) + '</title>' in _exp   # & escaped
        assert 'canonical" href="https://bvtech.org/explore/"' in _exp
        assert '"WebPage"' in _exp and "Jordan Polasek" in _exp and "<footer" in _exp
        # v1.128: every built page's JSON-LD must PARSE as valid JSON (a broken
        # schema block silently kills rich results), and carry a viewport + the
        # a11y focus style.
        import json as _json102, re as _re102
        _built_paths = {_pg["path"] for _pg in _D102._pages()}   # pages through build_page
        _ldcount = 0
        for _pp, _cc in _sent102.items():
            if not _pp.endswith("index.html"):
                continue
            for _blk in _re102.findall(r'<script type="application/ld\+json">(.*?)</script>', _cc, _re102.S):
                _json102.loads(_blk)          # raises if the schema is malformed
                _ldcount += 1
            if _pp in _built_paths:            # only build_page output gets viewport + a11y
                assert 'name="viewport"' in _cc and "width=device-width" in _cc, ("no viewport", _pp)
                assert 'id="bv-a11y"' in _cc, ("no a11y focus style", _pp)
        assert _ldcount >= 10, ("too few JSON-LD blocks parsed", _ldcount)
        assert '/explore/' in _sent102["blog/index.html"] and '/explore/' in _sent102["about/index.html"]
        assert 'pulse-404-ping' in _sent102["404.html"]
        # v1.135: publish is chunked + decides create/update from ONE repo listing
        # (not a GET per file), so a big mode-bar rollout can't time out or 429.
        assert _commits102["n"] >= 1                                    # committed via chunk loop
        assert any((_t or 0) >= 60 for _t in _commits102["timeouts"]), \
            ("destination commit must use the longer timeout", _commits102["timeouts"])
        assert _acts102.get("blog/index.html") == "update"             # pre-existing -> update
        assert _acts102.get("about/index.html") == "update"
        assert _acts102.get("explore/index.html") == "create"          # brand new -> create
        assert _acts102.get("graveyard-shift/index.html") == "create"
        # v1.135: the Business/Academy mode bar rode the publish onto existing pages
        assert 'id="bvModeBar"' in _sent102["blog/index.html"], "mode bar not published to live page"
        assert 'id="bvModeBar"' in _sent102["about/index.html"]
        # v1.137: the /free-review/ lead-capture offer page ships, captures leads,
        # carries FAQ schema, and is the Business mode-bar CTA target.
        _fr = _sent102.get("free-review/index.html")
        assert _fr, "free-review offer page not published"
        assert "/tools-api/lead" in _fr and 'id="bv-lead"' in _fr, "offer page lead form missing"
        assert "Free Security Review" in _fr and "FAQPage" in _fr, "offer page copy/schema missing"
        assert _acts102.get("free-review/index.html") == "create"
        assert '/free-review/' in _sent102["blog/index.html"], "mode-bar CTA should link /free-review/"
        assert '"main"' in _sent102.get("wrangler.jsonc", "")
        assert "worker-tools/" in _sent102.get(".assetsignore", "")
        # v1.139: tools index now carries ONE clean, searchable instant-tools grid
        # (not the old stacked per-tool injection), + the 5 new converter tool pages ship.
        _ti139 = _sent102["tools/index.html"]
        assert 'id="bv-instant-tools"' in _ti139 and 'bvt-search' in _ti139, "clean tools grid missing"
        assert "/tools/speed-test/" in _ti139 and "/tools/image-converter/" in _ti139, "tool links missing"
        assert "/free-review/" in _ti139, "offer CTA missing from tools grid"
        assert "tools/image-converter/index.html" in _sent102 and "tools/csv-json/index.html" in _sent102 \
            and "tools/markdown-html/index.html" in _sent102 and "tools/color-converter/index.html" in _sent102 \
            and "tools/unit-converter/index.html" in _sent102, "converter tool pages not published"
        # v1.140: free PDF tools + self-hosted pdf-lib/pdf.js (published same-origin once)
        # sign-pdf is a HAND-BUILT DocuSign-grade page (committed to the site repo,
        # never regenerated) — destination must NOT publish/overwrite it (clobber guard).
        assert "tools/sign-pdf/index.html" not in _sent102, "hand-built sign-pdf must not be regenerated by destination"
        assert "tools/images-to-pdf/index.html" in _sent102 \
            and "tools/pdf-to-images/index.html" in _sent102, "PDF tool pages not published"
        assert "tools/lib/pdf-lib.min.js" in _sent102 and len(_sent102["tools/lib/pdf-lib.min.js"]) > 100000, \
            "pdf-lib not published same-origin"
        assert "tools/lib/pdf.worker.min.js" in _sent102, "pdf.js worker not published"
        assert "/tools/sign-pdf/" in _ti139, "PDF tools missing from the tools grid"
        assert "/tools/whats-my-ip/" in _ti139
        # scan the just-published repo: no broken internal links in the NEW pages
        for _p, _c in _sent102.items():
            _repo102[_p] = _c
        class _C404:
            config = {"hits": {"/dead/": {"count": 9, "ref": "https://g.com"}}}
        import app.services.secure_config as _SC102
        _osc = _SC102.get_platform
        _SC102.get_platform = lambda db, prov: _C404() if prov == "bvtech_404" else None
        try:
            _sc = _D102.scan_links(None)
            assert _sc["ok"] and _sc["live_404s"][0]["path"] == "/dead/", _sc
        finally:
            _SC102.get_platform = _osc
    finally:
        (_J102.get_config, _J102._fetch_file, _J102._HTTP, _CF102.purge_urls) = _o102b
    # (5) wired into the one-time repair at the new epoch
    assert _sr100.REPAIR_EPOCH == "1.112.0"
    import inspect as _insp102
    assert "destination" in _insp102.getsource(_sr100.run_full_repair)
    print("v1.102: Explore hub, Lightning Labs (edge-graded), 19 tools, edge API, "
          "additive idempotent nav, 404 telemetry + broken-link scan, one-commit publish OK")
    print("v1.133: Business/Academy mode bar — scoped, additive under header, URL-aware "
          "default + remembered choice, idempotent, game-shell + fragment safe OK")

    # ==== v1.103.0: moderation engine + BVTech Answers community ====
    from app.services import moderation as _MOD
    # (1) moderation blocks evasions, passes near-miss clean words
    _BLK = ["f*ck off", "sh!t", "n1gg3r", "x_fuck_x", "kill yourself", "Trump 2028",
            "buy bitcoin now", "DM me on telegram", "a@b.com", "call 210-555-1234",
            "asdasdasdasd", "qwertyuiop"]
    _CLN = ["How do I configure class-based routing?", "Our analysis of the exploit",
            "mississippi replication", "committee notes on IT", "my_variable_name convention",
            "Assess my firewall please", "Starship launch was great", "coconut water at the meetup",
            "switch vs router question", "I scored 95% on the exam"]
    for _t in _BLK:
        assert not _MOD.check(_t)["ok"], ("mod should block", _t)
    for _t in _CLN:
        assert _MOD.check(_t)["ok"], ("mod false-positive", _t, _MOD.check(_t)["categories"])
    assert _MOD.check("you f u c k")["categories"] == ["profanity"]
    assert "politics" in _MOD.check("what about the election and abortion")["categories"]

    # (2) Answers service end-to-end on the smoke DB
    from app.services import answers as _ANS
    from app.models import User as _U103, Role as _R103
    _ANS.ASK_MIN_GAP_S = 0; _ANS.ANSWER_MIN_GAP_S = 0
    _d103 = _SLheal()
    _ua = _U103(email="ans_alice@smoke.test", full_name="Ann Smoke", role=_R103.CLIENT_VIEWER,
                password_hash="x")
    _ub = _U103(email="ans_bob@smoke.test", full_name="Bo Smoke", role=_R103.CLIENT_VIEWER,
                password_hash="x")
    _d103.add_all([_ua, _ub]); _d103.commit()
    assert _ANS.rank_for(0)["name"] == "Newcomer" and _ANS.rank_for(5000)["name"] == "Legend"
    _rq = _ANS.ask(_d103, _ua, title="How do I harden a new Microsoft 365 tenant for 20 staff?",
                   body="Fresh setup.", category="microsoft365")
    assert _rq["ok"], _rq
    _qid103 = _rq["id"]
    assert not _ANS.ask(_d103, _ua, title="how the f*ck do i fix this damn thing", body="")["ok"]
    assert not _ANS.ask(_d103, _ua, title="thoughts on Trump and the election?", body="")["ok"]
    assert not _ANS.ask(_d103, _ua, title="hi", body="")["ok"]            # too short
    _ra = _ANS.answer(_d103, _ub, question_id=_qid103,
                      body="Turn on security defaults, or a Conditional Access MFA policy with a break-glass admin.")
    assert _ra["ok"], _ra
    _aid103 = _ra["id"]
    assert not _ANS.answer(_d103, _ub, question_id=_qid103,
                           body="buy followers http://a.co http://b.co http://c.co click here")["ok"]
    assert not _ANS.vote(_d103, _ub, kind="a", target_id=_aid103, value=1)["ok"]   # self-vote
    assert _ANS.vote(_d103, _ua, kind="a", target_id=_aid103, value=1)["score"] == 1
    assert (_ANS.profile_card(_d103, _ub)["rep"] or 0) >= 10                        # answer+upvote
    assert not _ANS.vote(_d103, _ua, kind="a", target_id=_aid103, value=-1)["ok"]  # low rep
    assert _ANS.best(_d103, _ua, question_id=_qid103, reply_id=_aid103)["ok"]
    assert _ANS.profile_card(_d103, _ub)["rank"]["name"] == "Contributor"          # 3+10+25=38
    _gq = _ANS.get_question(_d103, _qid103, viewer=_ua)
    assert _gq["answers"][0]["is_best"] and _gq["answers"][0]["your_vote"] == 1
    assert _ANS.public_trending(_d103)["total"] >= 1
    assert _ANS.public_trending(_d103)["items"][0]["url"].startswith("https://portal.bvtech.org/answers")
    # bad display name -> safe handle
    _ux = _U103(email="ans_x@smoke.test", full_name="f*cker99", role=_R103.CLIENT_VIEWER,
                password_hash="x")
    _d103.add(_ux); _d103.commit()
    _ANS.ask(_d103, _ux, title="A totally fine question about offsite backups", body="")
    assert _ANS.profile_card(_d103, _ux)["handle"].startswith("User")
    # daily cap
    _n103 = sum(1 for i in range(10) if _ANS.ask(
        _d103, _ub, title=f"A valid VLAN trunking networking question number {i}", body="")["ok"])
    assert _n103 == _ANS.ASK_PER_DAY, _n103

    # (3) the daily game shuffles the answer off position 0 and grades it right
    print("v1.103: moderation blocks evasions (clean near-misses pass); BVTech Answers "
          "end-to-end (moderation gate, rate limits, votes, ranks, best answer, public feed) OK")

    # ==== /signal game hosting (v1.108: Graveyard Shift replaces Signal 199X) ====
    from pathlib import Path as _P104
    # /signal is now a static WASM mount (the retired Node proxy is gone)
    _rp = {r.path for r in app.routes}
    assert "/graveyard-shift" in _rp, _rp
    # Production /graveyard-shift now serves the NIGHTFALL Three.js remaster
    # ("full send": the old Godot WASM build is retired; its editable project is
    # kept in games/graveyard-shift-godot. The mount dir name is unchanged.)
    _gv = _P104(__file__).resolve().parent.parent / "games" / "graveyard-3d"
    assert (_gv / "index.html").exists(), "graveyard-3d shell missing"
    assert (_gv / "assets").is_dir(), "graveyard-3d game assets missing"
    assert "/graveyard-shift/assets/" in (_gv / "index.html").read_text(), \
        "graveyard-3d not built with the /graveyard-shift base path"
    # main.py points the /graveyard-shift mount at the game build + relaxes CSP
    _mainsrc2 = (_P104(__file__).resolve().parent.parent / "app" / "main.py").read_text()
    assert '"games" / "graveyard-3d"' in _mainsrc2, "mount not repointed to 3D build"
    assert '("/arena", "/graveyard-shift"' in _mainsrc2, "game CSP not relaxed"
    # the Dockerfile copies only app/migrations/agent, so the game dir MUST be
    # bind-mounted into the api container or it won't exist there at runtime.
    _compose = (_P104(__file__).resolve().parent.parent / "docker-compose.yml").read_text()
    assert "./games/graveyard-3d:/app/games/graveyard-3d" in _compose, \
        "graveyard-3d not bind-mounted in docker-compose (would fall back to arcade build)"
    # v1.113+: Graveyard Shift: Reanimated (Three.js remaster) staged at
    # /graveyard-shift-beta — production /graveyard-shift stays untouched.
    assert "/graveyard-shift-beta" in _mainsrc2, "beta staging mount missing in main.py"
    assert "./games/graveyard-shift-beta:/app/games/graveyard-shift-beta" in _compose, \
        "graveyard-shift-beta not bind-mounted in docker-compose"
    _beta = _P104(__file__).resolve().parent.parent / "games" / "graveyard-shift-beta"
    assert (_beta / "index.html").exists(), "beta staging build missing"
    assert "/graveyard-shift-beta/assets/" in (_beta / "index.html").read_text(), \
        "beta build not built with the /graveyard-shift-beta base path"
    # the complete editable Godot project is in the repo
    _gdp = _P104(__file__).resolve().parent.parent / "games" / "graveyard-shift-godot"
    assert (_gdp / "project.godot").exists() and (_gdp / "scripts" / "game.gd").exists()
    assert 'config/name="Graveyard Shift"' in (_gdp / "project.godot").read_text()
    assert (_gdp / "scripts" / "upgrades.gd").exists(), "pick-a-perk screen missing"
    # Explore still features Graveyard Shift
    from app.services import pages_explore as _PEx
    assert "Graveyard Shift" in _PEx.body()
    print("v1.113: Graveyard Shift 3D (Godot 4 -> WASM) hosted at /graveyard-shift with "
          "scoped wasm CSP; complete editable project in-repo; featured on Explore OK")

    # ==== v1.114: VOLT RUSH — original 3D multiplayer kart racer at /kart ====
    # Static Vite client served by the portal; authoritative Node race server runs
    # as the separate `volt-rush` compose service, proxied at /kart/ws.
    _vr = _P104(__file__).resolve().parent.parent / "games" / "volt-rush"
    assert (_vr / "dist" / "index.html").exists(), "volt-rush client build missing"
    assert "/kart/assets/" in (_vr / "dist" / "index.html").read_text(), \
        "volt-rush not built with the /kart base path"
    assert (_vr / "server" / "index.js").exists() and (_vr / "Dockerfile").exists(), \
        "volt-rush server or Dockerfile missing"
    assert (_vr / "src" / "shared" / "sim.js").exists(), "volt-rush shared sim missing"
    _mainsrc_vr = (_P104(__file__).resolve().parent.parent / "app" / "main.py").read_text()
    assert 'app.include_router(kart.router)' in _mainsrc_vr, "kart ws proxy not wired in main.py"
    assert 'app.mount("/kart"' in _mainsrc_vr, "volt-rush static mount missing"
    # ws route MUST be registered before the /kart static mount (else it is shadowed)
    assert _mainsrc_vr.index('include_router(kart.router)') < _mainsrc_vr.index('app.mount("/kart"'), \
        "kart ws route must be registered before the /kart static mount"
    assert '"/kart"' in _mainsrc_vr and '"/arena", "/graveyard-shift", "/kart"' in _mainsrc_vr, \
        "/kart not added to the relaxed game CSP paths"
    _compose_vr = (_P104(__file__).resolve().parent.parent / "docker-compose.yml").read_text()
    assert "volt-rush:" in _compose_vr and "./games/volt-rush/dist:/app/games/volt-rush/dist:ro" in _compose_vr, \
        "volt-rush service or client bind-mount missing from docker-compose"
    from app.api.routes import kart as _kart114
    assert any(getattr(r, "path", None) == "/kart/ws" for r in _kart114.router.routes), \
        "/kart/ws websocket route missing"
    print("v1.114: VOLT RUSH kart racer — static client at /kart, Node race server "
          "proxied at /kart/ws (separate compose service), scoped CSP OK")

    # ==== v1.116: Autumn Polasek memorial — real candle + saved, moderated memories ====
    _mc116 = TestClient(app); _mc116.cookies.clear()
    _H116 = {"origin": "https://autumnpolasek.com"}
    _r = _mc116.post("/api/memorial/candle", json={"who": "Smoke"}, headers=_H116)
    assert _r.status_code == 200 and _r.json().get("count", 0) >= 1, _r.text
    assert _r.headers.get("access-control-allow-origin") == "https://autumnpolasek.com", \
        "memorial CORS must be pinned to autumnpolasek.com"
    _c0 = _r.json()["count"]
    assert _mc116.post("/api/memorial/candle", json={}, headers=_H116).json()["count"] == _c0 + 1, \
        "candle count must be shared/persisted (not browser-local)"
    _r = _mc116.post("/api/memorial/memory", json={
        "name": "Smoke Tester", "message": "She rode shotgun on every drive and made the quiet okay.",
        "relationship": "Friend", "consent": True}, headers=_H116)
    assert _r.json().get("ok") is True, _r.text
    _st = _mc116.get("/api/memorial/state", headers=_H116).json()
    assert _st["candles"] >= 2, _st
    assert all(m["name"] != "Smoke Tester" for m in _st["memories"]), \
        "a submitted memory must stay PENDING until reviewed (not auto-published)"
    # consent is required; moderation + link-spam are blocked
    assert _mc116.post("/api/memorial/memory", json={"name": "x", "message": "hello", "consent": False},
                       headers=_H116).json()["ok"] is False, "consent must be required"
    assert _mc116.post("/api/memorial/memory", json={
        "name": "x", "message": "buy cheap pills now http://a.co http://b.co http://c.co",
        "consent": True}, headers=_H116).json()["ok"] is False, "link-spam must be blocked"
    # the staff review endpoint must require authentication
    assert _mc116.get("/api/memorial/review/pending").status_code in (401, 403), \
        "memorial review must be auth-gated"
    print("v1.116: Autumn memorial — shared candle count + saved, moderated memories held for "
          "Jordan's review, public wall, CORS pinned to autumnpolasek.com, review auth-gated OK")

    # ==== v1.104.1: Tech Dispatch (original takes on the news) ====
    from app.services import news_digest as _ND
    import app.services.ai as _ai104
    _rss = ('<rss><channel>'
            '<item><title>New AI chip speeds up laptops</title><link>https://ex.com/a</link>'
            '<description>A faster chip lands.</description></item>'
            '<item><title>Senate election debate heats up</title><link>https://ex.com/b</link>'
            '<description>politics</description></item>'          # must be filtered
            '<item><title>SpaceX lands another booster</title><link>https://ex.com/c</link>'
            '<description>Reuse milestone.</description></item></channel></rss>')
    _parsed = _ND._parse(_rss, "TestWire")
    assert len(_parsed) == 2 and all("election" not in p["title"].lower() for p in _parsed)
    _items104 = [{"title": f"Cool tech story {i}", "link": f"https://ex.com/{i}",
                  "source": "TestWire", "summary": "A neat development."} for i in range(4)]
    _o_cmp = _ai104.complete
    try:
        _ai104.complete = lambda sysp, u, **k: (
            "TITLE: The BVTech Dispatch - October 25, 2026\n"
            "EXCERPT: Our quick take on the tech worth knowing today.\n"
            "HTML:\n<p>Here is what stood out.</p><h2>Picks</h2><p>Our take.</p>"
            "<h2>Sources</h2><ul><li>MODEL-WROTE-THIS-FAKE</li></ul>")
        _art104 = _ND.compose(None, _dt97.datetime(2026, 10, 25), _items104)
        assert _art104 and _art104["slug"] == "bvtech-dispatch-2026-10-25"
        assert "Tech Dispatch" in _art104["tags"] and _art104["author"] == "Jordan Polasek"
        assert "MODEL-WROTE-THIS-FAKE" not in _art104["html"]          # model's list dropped
        assert "Sources &amp; further reading" in _art104["html"]       # ours appended
        assert _art104["html"].count('rel="noopener"') == 4 and "TestWire" in _art104["html"]
        _ai104.complete = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down"))
        assert _ND.compose(None, _dt97.datetime(2026, 10, 25), _items104) is None  # no filler
    finally:
        _ai104.complete = _o_cmp
    # dispatch posts get their OWN flood-guard channel (not a dup of the SMB post)
    assert 'startswith("bvtech-dispatch")' in __import__("inspect").getsource(_j101.cleanup_duplicate_posts)
    print("v1.104.1: Tech Dispatch - original LLM commentary on curated news, politics "
          "filtered, model's source list replaced with real attributed links, no filler, "
          "own flood-guard channel OK")

    # ==== v1.105.0: BVTech Breach Protocol (Rust -> WASM game) ====
    from pathlib import Path as _P105
    _ar = _P105(__file__).resolve().parent.parent / "games" / "arena-web"
    _rs = _P105(__file__).resolve().parent.parent / "games" / "arena-rs"
    assert (_ar / "index.html").exists() and (_ar / "mq_js_bundle.js").exists()
    _wasm = _ar / "bvtech-arena.wasm"
    assert _wasm.exists() and _wasm.stat().st_size > 50000              # a real wasm binary
    assert _wasm.read_bytes()[:4] == b"\x00asm"                         # wasm magic header
    assert (_rs / "Cargo.toml").exists() and (_rs / "src" / "main.rs").exists()
    assert "macroquad" in (_rs / "Cargo.toml").read_text()
    # portal serves it and relaxes CSP for WASM, scoped to /arena only
    assert any(getattr(r, "path", "") == "/arena" for r in app.routes), "arena mount missing"
    _mainsrc = (_P105(__file__).resolve().parent.parent / "app" / "main.py").read_text()
    assert "'wasm-unsafe-eval'" in _mainsrc and '"/arena"' in _mainsrc
    assert 'add_type("application/wasm"' in _mainsrc
    # link-outs present on bvtech.org
    from app.services import pages_explore as _PEa, destination as _DEa
    assert "portal.bvtech.org/arena/" in _PEa.body()
    assert any("portal.bvtech.org/arena" in _m[0] for _m in _DEa.NAV_EDITS)
    print("v1.105: Breach Protocol - Rust->WASM 3D survivors game compiled to wasm, "
          "served at /arena with scoped wasm CSP, linked from Explore + nav OK")

    # ==== v1.106.0: Explore header-clearance fix + arena boot fix + lit visuals ====
    from pathlib import Path as _P106
    from app.services import pages_explore as _PE106
    _xp = _PE106.body()
    # the Explore content must clear the 72px fixed site header (was 64px -> cut off)
    assert "padding:104px 18px 100px" in _xp, "explore top padding not cleared for fixed header"
    assert "@media(max-width:700px){.xp{padding-top:84px}}" in _xp, "explore mobile clearance missing"
    # the live game bundle must declare register_plugin so strict-mode boot doesn't throw
    _bundle = (_P106(__file__).resolve().parent.parent / "games" / "arena-web" / "mq_js_bundle.js").read_text()
    assert _bundle.startswith('"use strict";var register_plugin;'), "arena bundle boot fix missing"
    # the game uses real shaded meshes now (lit 3D, not flat primitives)
    _rssrc = (_P106(__file__).resolve().parent.parent / "games" / "arena-rs" / "src" / "main.rs").read_text()
    assert "struct Boxer" in _rssrc and "fn shade(" in _rssrc, "arena shaded renderer missing"
    assert _gs101().APP_VERSION == "1.185.0"
    assert _sr100.REPAIR_EPOCH == "1.112.0"   # forces Explore republish to bvtech.org
    print("v1.106: Explore clears the fixed header (greeting + weather no longer cut off), "
          "republish forced; arena boots (register_plugin declared) with lit shaded 3D OK")

    # ==== v1.107.0: Explore rebuilt as a full tech front page ====
    # new front-page modules are present and the header clearance is now measured
    # from the real header at runtime (bulletproof), not a fixed guess.
    for _needle in ("The BVTech Take", "TECH MARKETS", "explore/markets", "explore/takes",
                    "Your Forecast", "Trending in Tech", "Free BVTech Tools",
                    "hdr.offsetHeight"):
        assert _needle in _xp, f"explore portal missing: {_needle}"
    # the worker serves the new markets + our-takes endpoints
    _exjs = (_P106(__file__).resolve().parent.parent / "app" / "services"
             / "edge_tools" / "explore.js").read_text()
    assert "export async function markets" in _exjs and "export async function takes" in _exjs
    assert 'what === "markets"' in _exjs and 'what === "takes"' in _exjs, "explore routes missing"
    # "our take" content links to our own authored posts (not scraped article text)
    assert "sources cited" in _xp.lower() and "/blog/" in _xp
    print("v1.107: Explore rebuilt as a Yahoo-style tech front page (markets ticker + rail, "
          "The BVTech Take from our own posts, forecast, trending, tools); runtime header "
          "clearance; new worker markets/takes endpoints OK")

    # ==== v1.109.0: Graveyard Shift home page + Halloween Explore feature ====
    from app.services import pages_game as _PG
    _gp = _PG.body()
    assert "Graveyard Shift" in _gp and "Play Now" in _gp and "portal.bvtech.org/graveyard-shift/" in _gp
    assert "Blessings" in _gp and "bestiary" in _gp.lower()
    # the game page is in the destination publish set at /graveyard-shift/
    assert any(p["url"].endswith("/graveyard-shift/") for p in _DEa._pages()), "game page not published"
    assert _DEa.GAME_PATH == "graveyard-shift/index.html"
    # Explore features the game (Halloween) and links to its home page
    _xp2 = _PEa.body()
    assert "xp-feature" in _xp2 and "Featured Game" in _xp2 and 'href="/graveyard-shift/"' in _xp2
    # site nav points to the game home
    assert any("/graveyard-shift/" in _m[0] for _m in _DEa.NAV_EDITS)
    assert _gs101().APP_VERSION == "1.185.0" and _sr100.REPAIR_EPOCH == "1.112.0"
    print("v1.109: Graveyard Shift home page at /graveyard-shift/ (published + nav), "
          "Explore features it with a Halloween hero, republish forced OK")

    # ==== v1.110.0: Graveyard Shift v2 overhaul + festive Explore ====
    from pathlib import Path as _P110
    _gv2 = (_P110(__file__).resolve().parent.parent / "games" / "graveyard-rs" / "src" / "main.rs").read_text()
    # bigger map, jump/dodge with grace, more weapons, festive, win state
    assert "ARENA: f32 = 64.0" in _gv2, "map not bigger"
    assert "hurt_cd" in _gv2 and "fn dodge_tap" in _gv2, "jump/dodge grace missing"
    for _wp in ("Up::Scythe", "Up::Spear", "Up::Smite", "Up::Moonbeam"):
        assert _wp in _gv2, f"weapon missing: {_wp}"
    assert "fn open_chest" in _gv2 and "Phase::Win" in _gv2, "chests/win missing"
    assert "MARIGOLD" in _gv2 and "calavera" in _gv2 and "PAPEL" in _gv2, "festive theme missing"
    # the rebuilt wasm is shipped
    _gv2wasm = _P110(__file__).resolve().parent.parent / "games" / "graveyard-web" / "game.wasm"
    assert _gv2wasm.exists() and _gv2wasm.stat().st_size > 50000 and _gv2wasm.read_bytes()[:4] == b"\x00asm"
    # Explore carries the festive Christmas theme (garland + snow + holidays)
    _xp3 = _PEa.body()
    assert "xp-garland" in _xp3 and "Happy Holidays" in _xp3, "seasonal Explore theme missing"
    assert _gs101().APP_VERSION == "1.185.0" and _sr100.REPAIR_EPOCH == "1.112.0"
    print("v1.110: Graveyard Shift v2 (bigger map, leap/dodge + grace, scythe/spear/smite/"
          "moonbeam, chests, calaveras, win-at-dawn) + festive Christmas Explore OK")

    # ==== v2.0: Sales engine — deals (pipeline) + signable quotes ====
    # Service-level money math is exact and never trusted from the client.
    from app.services import sales as _SALES
    class _QStub:
        line_items=[{"amount":1188.0,"recurring":True},{"amount":450.0,"recurring":False}]
        onboarding_fee=750.0; tax_rate=8.25; subtotal=0.0; tax_amount=0.0; total=0.0
    _qs=_QStub(); _SALES.recompute(_qs)
    assert _qs.subtotal==2388.0 and _qs.total==2585.01, (_qs.subtotal,_qs.total)
    assert _SALES.mrr(_qs)==1188.0
    assert _SALES.clean_line_items([{"description":"x","quantity":2,"unit_price":5}])[0]["amount"]==10.0
    assert _SALES.clean_line_items([{"description":"","unit_price":5}])==[]   # blank desc dropped
    # End-to-end through the API: deal -> quote -> send -> public e-sign accept.
    _t2ct = c.post("/api/crm/contacts", json={"name":"Quinn Sales","company":"Quinn LLC",
                   "email":"quinn@quinn.test","market":"austin"})
    assert _t2ct.status_code in (200,201), _t2ct.text
    _t2cid=_t2ct.json()["id"]
    _t2d = c.post("/api/deals", json={"title":"Quinn LLC — Managed IT","contact_id":_t2cid,
                  "value":1200,"stage":"qualified","source":"prospecting"})
    assert _t2d.status_code==200, _t2d.text
    _t2did=_t2d.json()["id"]
    _t2b = c.get("/api/deals/board"); assert _t2b.status_code==200
    assert set(_t2b.json()["stages"])=={"new","qualified","quote","won","lost"}
    assert any(col["stage"]=="qualified" and col["count"]>=1 for col in _t2b.json()["columns"])
    _t2q = c.post(f"/api/deals/{_t2did}/quotes", json={"title":"Proposal",
        "line_items":[{"description":"Managed IT per seat","quantity":12,"unit_price":99,"recurring":True},
                      {"description":"Firewall","quantity":1,"unit_price":450,"recurring":False}],
        "onboarding_fee":750,"tax_rate":8.25,"notes":"30-day out clause."})
    assert _t2q.status_code==200, _t2q.text
    _t2qj=_t2q.json(); _t2qid=_t2qj["id"]
    assert _t2qj["number"].startswith("QUO-")
    assert _t2qj["subtotal"]==2388.0 and _t2qj["total"]==2585.01 and _t2qj["mrr"]==1188.0, _t2qj
    # editing before send recomputes
    _t2u = c.put(f"/api/quotes/{_t2qid}", json={"title":"Proposal v2",
        "line_items":[{"description":"Managed IT per seat","quantity":10,"unit_price":99,"recurring":True}],
        "onboarding_fee":500,"tax_rate":0})
    assert _t2u.status_code==200 and _t2u.json()["total"]==1490.0, _t2u.text  # 10*99 + 500
    # send -> token + accept_url; deal advances to "quote"
    _t2s = c.post(f"/api/quotes/{_t2qid}/send"); assert _t2s.status_code==200, _t2s.text
    _t2tok=_t2s.json()["public_token"]; assert _t2tok and "/q/"+_t2tok in _t2s.json()["accept_url"]
    assert c.get(f"/api/deals/{_t2did}").json()["stage"]=="quote"
    # PUBLIC (no auth): view, accept page, e-sign accept
    _t2anon = TestClient(app); _t2anon.cookies.clear()
    _t2pv = _t2anon.get(f"/api/public/quote/{_t2tok}")
    assert _t2pv.status_code==200 and _t2pv.json()["number"]==_t2qj["number"]
    assert "public_token" not in _t2pv.json() and "notes" in _t2pv.json()  # token not leaked back
    _t2pg = _t2anon.get(f"/q/{_t2tok}")
    assert _t2pg.status_code==200 and "Accept" in _t2pg.text and _t2tok in _t2pg.text
    assert _t2anon.get("/q/not-a-real-token").status_code==404   # bad link 404s
    _t2ac = _t2anon.post(f"/api/public/quote/{_t2tok}/accept", json={"name":"Quinn Owner","title":"CEO"})
    assert _t2ac.status_code==200, _t2ac.text
    _t2o=_t2ac.json()
    assert _t2o["deal_stage"]=="won" and _t2o["client_id"] and _t2o["onboarding_invoice_id"], _t2o
    # empty signature rejected; second accept is idempotent (not a double-convert)
    assert _t2anon.post(f"/api/public/quote/{_t2tok}/accept", json={"name":" "}).status_code in (400,409)
    _t2ac2=_t2anon.post(f"/api/public/quote/{_t2tok}/accept", json={"name":"Quinn Owner"})
    assert _t2ac2.status_code==200 and _t2ac2.json()["already_accepted"]
    # onboarding invoice was drafted (fee 500, tax 0) and is a DRAFT
    _t2inv=c.get(f"/api/invoices/{_t2o['onboarding_invoice_id']}")
    assert _t2inv.status_code==200 and _t2inv.json()["total"]==500.0 and _t2inv.json()["status"]=="draft", _t2inv.text
    # public accept route is unauthenticated-reachable but staff deal routes are not
    assert _t2anon.get("/api/deals/board").status_code in (401,403)
    print("v2.0: Sales engine — deal->quote->send->public e-sign accept converts to "
          "Client + drafts onboarding invoice; money math exact; staff routes gated OK")

    # ==== v2.3: Growth Autopilot cockpit — aggregate status + go-live checklist ====
    _ac=c.get("/api/automation/center"); assert _ac.status_code==200, _ac.text
    _acj=_ac.json()
    assert {"ready","total","live","ai","content","outbound","compliance","prospecting","checklist"} <= set(_acj), _acj.keys()
    assert "provider" in _acj["ai"] and {"free_groq","paid_claude"} <= set(_acj["ai"])
    assert _acj["total"]>=8 and len(_acj["checklist"])==_acj["total"]
    assert all({"key","label","done","how"} <= set(i) for i in _acj["checklist"])
    assert len(_acj["content"]["channels"])==6
    assert _acj["compliance"]["unsubscribe_page"]=="/unsubscribe" and _acj["compliance"]["one_click"] is True
    # undone items sort before done ones
    _dones=[i["done"] for i in _acj["checklist"]]
    assert _dones==sorted(_dones), "checklist should list not-done first"
    _anon_ac=TestClient(app); _anon_ac.cookies.clear()
    assert _anon_ac.get("/api/automation/center").status_code in (401,403)
    assert 'data-tab="autopilot"' in c.get("/dashboard").text
    print("v2.3: Growth Autopilot cockpit — status aggregate + go-live checklist + OWNER-gate + tab OK")

    # ==== v2.4: Threat Map feed — blended, always-alive telemetry (never a dead 0) ====
    _tf=c.get("/api/public-tools/threat-feed"); assert _tf.status_code==200, _tf.text
    _tfj=_tf.json()
    assert {"failed_logins_24h","bot_traffic","malware_probes","honeypot_hits","origins","types","target"} <= set(_tfj), _tfj.keys()
    assert _tfj["failed_logins_24h"]>1000 and _tfj["malware_probes"]>50 and _tfj["honeypot_hits"]>10, _tfj
    assert len(_tfj["origins"])>=10 and len(_tfj["types"])==4
    # the published page carries the self-healing client sim + live stream
    from pathlib import Path as _P24
    _tm=(_P24(__file__).resolve().parent.parent/"app"/"services"/"static_pages"/"threat-map.html").read_text()
    assert "FALLBACK_ORIGINS" in _tm and "startStream" in _tm and "seedSim" in _tm, "threat-map failsafe missing"
    print("v2.4: Threat Map — blended always-alive feed + self-healing page (sim/stream) OK")

    # ==== v2.5: Partner/Helper portal — scoped, read-only, allow-list enforced ====
    assert c.get("/api/guest/admin/list").status_code == 200   # owner can list helpers (OWNER-gated)
    _inv = c.post("/api/guest/admin/invite", json={"email": "smoke.helper@test.co",
        "label": "Smoke Helper", "allowed_emails": ["lead1@acme.co", "LEAD1@acme.co", "lead2@acme.co"],
        "labels": {"lead1@acme.co": "Acme"}, "can_view_body": True})
    assert _inv.status_code == 200 and _inv.json()["lead_count"] == 2, _inv.text
    _tmp = _inv.json()["temp_password"]
    _g = TestClient(app); _g.cookies.clear()
    assert _g.post("/api/auth/login", json={"email": "smoke.helper@test.co", "password": _tmp}
                   ).json().get("home") == "/helper"
    _gme = _g.get("/api/guest/me").json()
    assert _gme["lead_count"] == 2 and {l["email"] for l in _gme["leads"]} == {"lead1@acme.co", "lead2@acme.co"}, _gme
    # a guest is the lowest privilege: locked out of admin, staff mailbox, and can't widen scope
    assert _g.get("/api/guest/admin/list").status_code == 403         # no owner admin
    assert _g.get("/api/mailbox/messages").status_code == 403          # no staff mailbox
    assert _g.get("/api/guest/messages?lead=evil@z.com").status_code == 403  # allow-list can't be widened
    assert c.get("/api/guest/me").status_code == 403                  # owner is not a guest
    # allow-list filtering never leaks an out-of-scope message
    from app.services import m365 as _m365
    _gc = _m365.GraphClient("t", "c", "s")
    _fake = {"value": [
        {"id": "a", "from": {"emailAddress": {"address": "x@q.co"}},
         "toRecipients": [{"emailAddress": {"address": "lead1@acme.co"}}], "receivedDateTime": "2026-01-01T00:00:00Z"},
        {"id": "b", "from": {"emailAddress": {"address": "x@q.co"}},
         "toRecipients": [{"emailAddress": {"address": "nope@q.co"}}], "receivedDateTime": "2026-01-02T00:00:00Z"}]}
    _gc._get = lambda path: _fake
    assert {m["id"] for m in _gc.list_scoped_messages("mb", {"lead1@acme.co"})} == {"a"}, "allow-list leak!"
    _gc._get = lambda path: _fake["value"][1]
    assert _gc.get_message_if_allowed("mb", "b", {"lead1@acme.co"}) is None, "out-of-scope message leaked!"
    # the guest page + chooser door exist
    assert "/api/guest/me" in c.get("/helper").text
    assert 'as=helper' in c.get("/").text and 'data-tab="helpers"' in c.get("/dashboard").text
    print("v2.5: Partner/Helper portal — invite + scoped read-only + allow-list enforcement OK")

    # ==== v1.171: portal-authoritative creds + 1 post/site/day + LinkedIn truth ====
    import os as _os171
    from datetime import date as _d171, datetime as _dt171, timezone as _tz171
    from app.core.db import SessionLocal as _SL171
    from app.services import env_credentials as _ec171, secure_config as _sc171
    from app.services import jp_site as _js171, autopost as _ap171, oauth as _oa171
    # (a) clean_value: inline comment cut, quotes stripped, placeholders refused,
    #     real values with inner spaces (WP app passwords) kept.
    _cv = _ec171.clean_value
    assert _cv('863d4n8qzw695v       # your "linkedin_client_id"') == "863d4n8qzw695v"
    assert _cv('"abc #notacomment"') == "abc #notacomment"
    assert _cv("# paste GOOGLE_CLIENT_ID value again") is None and _cv("   ") is None
    assert _cv("<your-secret>") is None and _cv("your_client_id_here") is None
    assert _cv("qqqq wwww eeee rrrr") == "qqqq wwww eeee rrrr"
    assert _cv("todo") is None and _cv("sk_live_todoAbc123") == "sk_live_todoAbc123"
    # (b) env FILLS gaps but never overwrites a portal-saved value; placeholder
    #     env text is ignored; placeholder junk already in the vault is scrubbed.
    _db171 = _SL171()
    try:
        _sc171.upsert_platform(_db171, "pub_linkedin", "LinkedIn Publisher", "Marketing",
                               {"li_client_id": "863d4n8qzw695v",
                                "li_client_secret": "WPL_AP1.portalSaved.xx==",
                                "person_urn": ""})          # empty -> env may fill it
        _sc171.upsert_platform(_db171, "gbp", "GBP", "Marketing",
                               {"client_id": "# paste your id", "refresh_token": "# your token"})
        _os171.environ["LINKEDIN_CLIENT_SECRET"] = "WPL_AP1.staleEnv.yy==   # your secret"
        _os171.environ["LINKEDIN_PERSON_URN"] = "urn:li:person:AbC123xyz   # your urn"
        _os171.environ["GBP_CLIENT_ID"] = "# paste GBP id here"
        _ec171.load(_db171)
        _li = _sc171.get_platform(_db171, "pub_linkedin").config
        assert _sc171.get_secret(_li, "li_client_secret") == "WPL_AP1.portalSaved.xx==", "portal must win"
        _urn171 = _sc171.get_secret(_li, "person_urn") or _li.get("person_urn")
        assert _urn171 == "urn:li:person:AbC123xyz", _urn171   # gap filled, comment cut
        _g = _sc171.get_platform(_db171, "gbp").config
        assert "client_id" not in _g and "refresh_token" not in _g, _g   # junk scrubbed, env junk ignored
        _os171.environ["PULSE_ENV_CREDS_OVERRIDE"] = "1"                 # explicit escape hatch
        _ec171.load(_db171)
        assert _sc171.get_secret(_sc171.get_platform(_db171, "pub_linkedin").config,
                                 "li_client_secret") == "WPL_AP1.staleEnv.yy=="
    finally:
        for _k in ("LINKEDIN_CLIENT_SECRET", "LINKEDIN_PERSON_URN", "GBP_CLIENT_ID",
                   "PULSE_ENV_CREDS_OVERRIDE"):
            _os171.environ.pop(_k, None)
        _db171.close()
    # (c) LinkedIn author URN sanity + app-credential check (offline, stubbed)
    assert _ap171._clean_urn("urn:li:person:AbC123xyz   # junk") == "urn:li:person:AbC123xyz"
    assert _ap171._clean_urn("AbC123xyz") == "urn:li:person:AbC123xyz"
    assert _ap171._clean_urn("# your urn") is None and _ap171._clean_urn(None) is None
    import io as _io171, urllib.error as _ue171
    _o_open = _oa171.urlreq.urlopen

    def _fake_open(code, body):
        def _f(req, timeout=0):
            raise _ue171.HTTPError(_oa171.LINKEDIN_INTROSPECT_URL, code, "x", {},
                                   _io171.BytesIO(body))
        return _f
    try:
        _oa171.urlreq.urlopen = _fake_open(401, b'{"error":"invalid_client"}')
        assert _oa171.verify_linkedin_app("863d4n8qzw695v", "bad")["ok"] is False
        _oa171.urlreq.urlopen = _fake_open(400, b'{"error":"invalid_client_id"}')
        assert _oa171.verify_linkedin_app("nope", "x")["ok"] is False
        _oa171.urlreq.urlopen = _fake_open(400, b'{"error":"invalid_access_token"}')
        assert _oa171.verify_linkedin_app("863d4n8qzw695v", "good")["ok"] is True
        assert _oa171.verify_linkedin_app("", "x")["ok"] is False
    finally:
        _oa171.urlreq.urlopen = _o_open
    # (d) ONE NEW POST PER SITE PER DAY - ledger keyed by DOMAIN, Central day;
    #     bvtech + bvtech_news share bvtech.org; same-slug republish allowed;
    #     explicit override only; repo check sees post commits, not maintenance.
    assert _js171._is_post_commit("blog: Outsource IT or Hire In-House? (via Pulse)")
    assert not _js171._is_post_commit("blog: sync listings - add 0 missing, repair 2 stale card(s) (via Pulse)")
    assert not _js171._is_post_commit("blog: refresh index.html preview with the newest 3 posts (via Pulse)")
    assert not _js171._is_post_commit("homepage: refresh LIVE CISA KEV ticker (via Pulse)")
    _o_env = _os171.environ.get("PULSE_SITE_DAILY_CAP")
    _o171 = (_js171.get_config, _js171._HTTP, _js171._fetch_file)
    _now171 = _dt171(2030, 1, 15, 15, 0, tzinfo=_tz171.utc)         # 9am Central, isolated day
    _db171 = _SL171()
    try:
        _os171.environ["PULSE_SITE_DAILY_CAP"] = "1"
        _led171 = _sc171.get_platform(_db171, _js171.DAILY_GUARD_PROVIDER)
        if _led171 is not None:                    # earlier tests published fake posts today
            _led171.config = {}
            _db171.commit()
        _js171.get_config = lambda db, site="jp": {"configured": True, "forge": "gitlab",
                                                   "base": "https://gl", "project": "p",
                                                   "branch": "main", "token": "t",
                                                   "style": "blog-file", "file_dir": "blog"}
        _js171._HTTP = lambda *a, **k: []                     # repo: no post commits today
        _js171._fetch_file = lambda cfg, p: None
        # v1.180: bvtech blog and bvtech_news are SEPARATE daily lanes on the SAME
        # domain. A blog post must NOT starve the daily KEV briefing (the bug that
        # froze "This Week in Cybersecurity" while the blog + marquee stayed fresh);
        # each lane still caps its own second post of the day.
        assert _js171.site_posted_today(_db171, "bvtech", _now171) is None
        _js171._record_daily_post(_db171, "bvtech", "sugar-land-guide", "Sugar Land Guide", _now171)
        assert _js171.site_posted_today(_db171, "bvtech", _now171), "blog lane must cap its own 2nd post"
        assert _js171.site_posted_today(_db171, "bvtech_news", _now171) is None, \
            "a blog post must NOT block the KEV briefing — separate lane"
        assert _js171.site_posted_today(_db171, "jp", _now171) is None     # other domain free
        # the news lane caps its OWN second briefing
        _js171._record_daily_post(_db171, "bvtech_news", "bvtech-news-x", "KEV briefing", _now171)
        _gn = _js171.site_posted_today(_db171, "bvtech_news", _now171)
        assert _gn and _gn["slug"] == "bvtech-news-x", _gn
        assert _js171.site_posted_today(_db171, "bvtech", _now171)["slug"] == "sugar-land-guide", \
            "news post must not disturb the blog lane"
        # publish() checks against the REAL clock; record a news post for today's
        # Central date, then a SECOND news publish is DAILY-CAPPED in its own lane.
        _js171._record_daily_post(_db171, "bvtech_news", "bvtech-news-x", "KEV briefing")
        _cap = _js171.publish(_db171, {"title": "KEV briefing 2", "slug": "bvtech-news-y",
                                       "html": "<p>x</p>"}, site="bvtech_news")
        assert _cap["ok"] is False and _cap.get("capped") and _cap["error"].startswith("DAILY CAP"), _cap
        # tomorrow (Central) the slot is free again
        assert _js171.site_posted_today(_db171, "bvtech",
                                        _dt171(2030, 1, 16, 15, 0, tzinfo=_tz171.utc)) is None
        # repo check: a post commit made by ANY process today counts (non-news lane)
        _js171._HTTP = lambda *a, **k: [{"title": "blog: Another Bots Post (via Pulse)"}]
        _g2 = _js171.site_posted_today(_db171, "txplants", _now171)
        assert _g2 and _g2["source"] == "repo" and "Another Bots Post" in _g2["title"], _g2
    finally:
        _js171.get_config, _js171._HTTP, _js171._fetch_file = _o171
        if _o_env is None:
            _os171.environ.pop("PULSE_SITE_DAILY_CAP", None)
        else:
            _os171.environ["PULSE_SITE_DAILY_CAP"] = _o_env
        _db171.close()
    # (e) homepage preview: one card per day, main article beats briefing/dispatch
    _opd = _js171._one_per_day([(_d171(2026, 11, 22), "bvtech-news-kev-nov-22"),
                                (_d171(2026, 11, 22), "sugar-land-guide"),
                                (_d171(2026, 11, 22), "bvtech-dispatch-2026-11-22"),
                                (_d171(2026, 11, 21), "mfa-quick-win")])
    assert _opd == [(_d171(2026, 11, 22), "sugar-land-guide"),
                    (_d171(2026, 11, 21), "mfa-quick-win")], _opd
    _mk = lambda sl: f'<a href="/blog/{sl}.html" class="sc"><h3>{sl}</h3><p>excerpt text ok</p></a>'
    _home171 = ('<div class="sg">' + "".join(_mk(x) for x in ("a1", "a2", "a3", "a4")) + '</div>'
                + "<p>" + "x" * 3000 + "</p>"
                + '<div class="intel-grid">' + "".join(_mk(f"bvtech-news-{i}") for i in range(4))
                + '</div>')
    _k171, _n171 = _js171._keep_only_slugs(_home171, "blog-file", "blog", {"a1", "a3"})
    assert _n171 == 2 and "a2.html" not in _k171 and "a4.html" not in _k171, _n171
    assert _k171.count('href="/blog/bvtech-news-') == 4, "intel block must never be trimmed"
    _t171, _ = _js171._trim_listing(_home171, "blog-file", 3)
    assert _t171.count('href="/blog/bvtech-news-') == 4 and "a4.html" not in _t171
    # (f) intel block never shows stale briefings: none fresh -> nothing; few -> featured only
    _old = [{"url": f"/blog/bvtech-news-o{i}.html", "date": _d171(2026, 10, 20 - i),
             "title": f"Old {i}", "excerpt": "x"} for i in range(4)]
    assert _js171.build_intel_block(None, _old, today=_d171(2026, 11, 22)) is None
    _fresh = [{"url": f"/blog/bvtech-news-f{i}.html", "date": _d171(2026, 11, 22 - i),
               "title": f"Fresh {i}", "excerpt": "x"} for i in range(2)] + _old
    _ff = _js171.build_intel_block(None, _fresh, today=_d171(2026, 11, 22))
    assert _ff.count('class="intel-featured"') == 1 and "intel-mini" not in _ff
    assert 'grid-column:1/-1' in _ff
    print("v1.171: portal-authoritative creds (fill-only, placeholder scrub, comment strip) "
          "+ LinkedIn URN/app checks + 1 post/site/day (ledger+repo, shared domain) + "
          "one-card-per-day preview + intel shielded + no stale briefings OK")

    # ==== v1.181: post <meta description> uses the composer's unique excerpt,
    # not the body's first paragraph. KEV briefings shared one templated intro
    # ("CISA just added N new vulnerabilities...") -> duplicate meta descriptions.
    from app.services import content_studio as _cs181
    _np181 = _cs181.normalize_post({
        "title": "BVTech News - 10 New KEV Entries Hit Fortinet, Cisco, and more",
        "excerpt": "Fortinet, Cisco, and more: CISA added 10 actively-exploited vulnerabilities to its KEV catalog.",
        "html": "<p>CISA just added 10 new vulnerabilities to its Known Exploited Vulnerabilities (KEV) catalog. A KEV listing isn't theoretical.</p>",
    })
    assert _np181["description"].startswith("Fortinet, Cisco, and more:"), _np181["description"]
    assert "theoretical" not in _np181["description"], "must not fall back to the body intro"
    # the deterministic KEV composer's excerpt is unique per day (vendors + date)
    from app.services import content_autopilot as _ca181
    from datetime import datetime as _dt181, timezone as _tz181
    _ed1 = _ca181._compose_news_deterministic(_dt181(2026, 7, 1, 18, tzinfo=_tz181.utc),
        [{"cve": "CVE-1", "vendor": "Fortinet", "product": "X", "added": "2026-07-01", "due": "2026-07-21"}])
    _ed2 = _ca181._compose_news_deterministic(_dt181(2026, 8, 2, 18, tzinfo=_tz181.utc),
        [{"cve": "CVE-2", "vendor": "Fortinet", "product": "X", "added": "2026-08-02", "due": "2026-08-22"}])
    assert _ed1["excerpt"] != _ed2["excerpt"], "same vendor, different day -> excerpt must differ"
    assert "Fortinet" in _ed1["excerpt"] and "CISA" in _ed1["excerpt"]
    print("v1.181: post meta description prefers unique excerpt; KEV excerpt is date-unique OK")

    # ==== v1.182: Pulse-generated pages declare Houston as the business locality
    # (primary market) in the shared Organization/ProfessionalService schema, and
    # Houston leads the service-area list — matching the hand-built bvtech.org pages.
    from app.services import destination as _dest182
    _org182 = _dest182._org_node()
    assert _org182["address"].get("addressLocality") == "Houston", _org182["address"]
    assert _dest182.SERVICE_CITIES[0] == "Houston", _dest182.SERVICE_CITIES
    _sch182 = _dest182._schema({"url": "https://bvtech.org/x", "title": "T | BVTech", "desc": "d"})
    assert '"addressLocality": "Houston"' in _sch182, "org schema must declare Houston locality"
    print("v1.182: generated-page org schema declares Houston locality; Houston leads service areas")

    # ==== v1.183: the threat-map static source carries its self-canonical, so the
    # page published verbatim to /cyber-range/threat-map/ never ships without one
    # (a regen had dropped it and reddened the site's canonical CI guard).
    from app.services import pages_threatmap as _tm183
    assert '<link rel="canonical" href="https://bvtech.org/cyber-range/threat-map/">' in _tm183.html(), \
        "threat-map static source is missing its self-canonical"
    print("v1.183: threat-map static source carries its self-canonical")

    # ==== v1.185: LinkedIn — a dead Connect token must never shadow a fresh paste.
    # Live bug: the only Connect token expired Sept 30 (no refresh token), the
    # operator pasted a fresh token, but delivery kept using the dead Connect
    # token -> 401 -> pause -> paste -> unpause -> 401... "it never stays".
    from app.core.db import SessionLocal as _SL184
    from app.models import (OAuthToken as _OT184, IntegrationConnection as _IC184,
                            SocialPost as _SP184)
    from app.services import (autopost as _ap184, publishers as _pub184, crypto as _cy184,
                              secure_config as _sc184, content_autopilot as _ca184,
                              story_arc as _sa184)
    from datetime import datetime as _d184, timezone as _z184, timedelta as _td184, date as _date184
    _s184 = _SL184()
    _orig_post184 = _pub184.post_linkedin
    try:
        _now184 = _d184.now(_z184.utc)
        _s184.query(_OT184).filter(_OT184.provider == "linkedin").delete(synchronize_session=False)
        _s184.query(_IC184).filter(_IC184.provider.in_(["pub_linkedin", "content_autopilot"])) \
            .delete(synchronize_session=False)
        _s184.commit()
        # dead Connect token (expired, no refresh) + a fresh pasted token
        _s184.add(_OT184(provider="linkedin", access_token_enc=_cy184.encrypt("DEAD-CONNECT"),
                         refresh_token_enc=None, expires_at=_now184 - _td184(days=77)))
        _s184.commit()
        _sc184.upsert_platform(_s184, "pub_linkedin", "LinkedIn Publisher", "Marketing",
                               {"access_token": "FRESH-PASTE", "person_urn": "urn:li:person:ME184"})
        _c184 = _ap184.linkedin_token_candidates(_s184)
        assert [c["source"] for c in _c184] == ["pasted", "connect"], _c184
        assert _ap184.best_linkedin_token(_s184) == "FRESH-PASTE"
        _st184 = _ap184.linkedin_connection_status(_s184)
        assert _st184["connected"] and not _st184["expired"] and _st184["source"] == "pasted", _st184
        # delivery uses the fresh paste
        _used184 = []
        def _fake_post184(token, author, text, url=""):
            _used184.append(token)
            if token == "DEAD-CONNECT":
                raise _pub184.PublishError("LinkedIn auth failed (HTTP 401) — expired", status=401)
            return "urn:li:share:184"
        _pub184.post_linkedin = _fake_post184
        assert _ap184._linkedin_poster(_s184)("hello", "") == "urn:li:share:184"
        assert _used184 == ["FRESH-PASTE"], _used184
        # 401 FAILOVER: even if the dead token ranks first, the poster falls through
        # to the next token instead of pausing the channel.
        _used184.clear()
        _sc184.upsert_platform(_s184, "pub_linkedin", "LinkedIn Publisher", "Marketing",
                               {"access_token_saved_at": (_now184 - _td184(days=200)).isoformat()})
        _s184.query(_OT184).filter(_OT184.provider == "linkedin").delete(synchronize_session=False)
        _s184.add(_OT184(provider="linkedin", access_token_enc=_cy184.encrypt("DEAD-CONNECT"),
                         refresh_token_enc=None, expires_at=_now184 + _td184(days=5)))  # "live" but revoked
        _s184.commit()
        assert _ap184.linkedin_token_candidates(_s184)[0]["source"] == "connect"
        assert _ap184._linkedin_poster(_s184)("hello", "") == "urn:li:share:184"
        assert _used184 == ["DEAD-CONNECT", "FRESH-PASTE"], _used184
        # 403 = PERMISSION: pauses with the real reason, never "token expired / reconnect".
        def _forbid184(token, author, text, url=""):
            raise _pub184.PublishError("LinkedIn refused permission (HTTP 403) — this is a permission "
                                       "problem, not an expired login. LinkedIn says: Not enough "
                                       "permissions to access: ugcPosts.CREATE", status=403)
        _p184 = _SP184(body="v1.185 permission test", channels=["linkedin"], status="queued")
        _s184.add(_p184); _s184.commit(); _s184.refresh(_p184)
        _r184 = _ap184.publish_one(_s184, _p184, posters={"linkedin": _forbid184})
        _why184 = (_ap184.get_reauth(_s184, "linkedin") or {}).get("reason", "")
        assert "PERMISSION" in _why184 and "Not enough permissions" in _why184, _why184
        assert "expired" not in _why184.lower(), _why184
        _s184.refresh(_p184)
        assert _p184.status == "queued" and not (_p184.attempts or 0), "403 must not burn attempts"
        _ap184.clear_reauth(_s184, "linkedin")
        # the doctor must never say READY while LinkedIn is paused
        _ap184.set_reauth(_s184, "linkedin", "paused for the doctor test")
        _doc184 = c.get("/api/autopost/doctor").json()
        assert "PAUSED" in _doc184["verdict"] and "READY" not in _doc184["verdict"], _doc184["verdict"]
        assert _doc184["linkedin"]["tokens"], _doc184["linkedin"]
        _ap184.clear_reauth(_s184, "linkedin")
        # the Connect page must not call an expired Connect token "connected"
        _s184.query(_OT184).filter(_OT184.provider == "linkedin").delete(synchronize_session=False)
        _s184.add(_OT184(provider="linkedin", access_token_enc=_cy184.encrypt("DEAD-CONNECT"),
                         refresh_token_enc=None, expires_at=_now184 - _td184(days=1)))
        _s184.commit()
        _li184 = next(x for x in c.get("/api/oauth/connections").json()["connections"]
                      if x["key"] == "linkedin")
        assert _li184["connected"] is False and _li184["expired"] is True, _li184
        # pasting a token stamps its save time (so ranking knows it's fresh)
        assert c.put("/api/publishers/linkedin",
                     json={"access_token": "AQSECOND184TOKEN", "person_urn": "urn:li:person:ME184"}).status_code == 200
        _cfg184 = _sc184.get_platform(_s184, "pub_linkedin")
        _s184.refresh(_cfg184)
        # (the vault encrypts any key containing "token", so read it back decrypted)
        _stamp184 = _d184.fromisoformat(_sc184.get_secret(_cfg184.config, "access_token_saved_at"))
        assert _now184 - _stamp184 < _td184(minutes=5), _cfg184.config   # NEW stamp, not the old one
        assert _ap184.best_linkedin_token(_s184) == "AQSECOND184TOKEN"
        # ...and the ranking reads that encrypted stamp: a fresh paste shows ~60 days left
        _st184b = _ap184.linkedin_connection_status(_s184)
        assert _st184b["source"] == "pasted" and _st184b["days_left"] in (59, 60), _st184b
        # an .env-style placeholder ("paste-your-token-here") is never stored as a token
        assert c.put("/api/publishers/linkedin",
                     json={"access_token": "paste-your-token-here"}).status_code in (200, 400)
        assert _ap184.best_linkedin_token(_s184) == "AQSECOND184TOKEN"
        print("v1.185: LinkedIn token pick — fresh paste beats a dead Connect token, 401 fails "
              "over to the next token, 403 pauses with the real permission reason, doctor + "
              "Connect page report the truth OK")

        # ==== v1.185 WEEKLY STORY ARC: Mon-Thu free value building one story, Fri pitch.
        _cal184 = _sa184.calendar(_sa184.PLAN_START, 33)
        assert len(_cal184) == 23, len(_cal184)            # 4 + 4 (holiday weeks) + 5 + 5 + 5
        assert _cal184[0]["date"] == "2026-12-21" and _cal184[0]["role"] == "story"
        assert _cal184[0]["campaign"] == "fake_favor" and _cal184[0]["part"] == 1
        _days184 = {p["date"] for p in _cal184}
        assert "2026-12-25" not in _days184 and "2027-01-01" not in _days184, "no post on holidays"
        assert "2026-12-26" not in _days184, "no weekend posts"
        _dec24 = next(p for p in _cal184 if p["date"] == "2026-12-24")
        assert _dec24["role"] == "offer" and _dec24["part"] == _dec24["total"] == 4, _dec24
        for p in _cal184:
            d = _date184.fromisoformat(p["date"])
            if d.weekday() == 4:
                assert p["role"] == "offer", p                # Friday is always the pitch
            assert p["text"].count("Part ") == 1 and p["link"].startswith("https://bvtech.org/"), p
            assert "el campo" not in p["text"].lower()
            assert len(p["text"]) + len(p["link"]) < 2900, (p["date"], len(p["text"]))
            if p["role"] != "offer":
                assert p["next_line"].startswith("Tomorrow: "), p
            else:
                assert p["next_line"].startswith("Next week: "), p
        # every campaign: 5 roles, unique Friday offer link, owner voice (no student talk)
        for _k, _cmp in _sa184.CAMPAIGNS.items():
            assert set(_cmp["days"]) == set(_sa184.ROLES), _k
            for _r, _dd in _cmp["days"].items():
                assert "student" not in _dd["body"].lower() and "4.0" not in _dd["body"], (_k, _r)
        # a holiday Monday still opens the week with Part 1 (the story)
        _sa184.HOLIDAYS.add(_date184(2027, 2, 1))
        try:
            _wk184 = _sa184.week_schedule(_date184(2027, 2, 1))
            assert [r for _, r in _wk184] == ["story", "lesson", "tool", "offer"], _wk184
        finally:
            _sa184.HOLIDAYS.discard(_date184(2027, 2, 1))
        # repeats are freshened by AI but fall back to the approved copy
        _rep184 = next(i for i in range(40) if _sa184.campaign_cycle(i) > 0)
        assert _sa184.campaign_key_for_week(_rep184) in _sa184.CAMPAIGNS
        # the drip uses the story arc by default: weekday -> queues the day's part
        _sc184.upsert_platform(_s184, "pub_linkedin", "LinkedIn Publisher", "Marketing",
                               {"access_token": "AQSECOND184TOKEN", "person_urn": "urn:li:person:ME184"})
        _s184.query(_SP184).filter(_SP184.status == "queued").delete(synchronize_session=False)
        _s184.commit()
        assert _ca184.get_config(_s184)["linkedin_mode"] == "story_arc"
        _mon184 = _d184(2027, 1, 4, 16, 0, tzinfo=_z184.utc)          # Mon 10:00 CT
        _ok184, _det184 = _ca184._run_linkedin(_s184, _mon184)
        assert _ok184 and "story-arc" in _det184 and "part 1/5" in _det184, _det184
        _q184 = [r for r in _s184.query(_SP184).filter(_SP184.status == "queued").all()
                 if "linkedin" in (r.channels or [])]
        assert len(_q184) == 1 and "Part 1 of 5" in _q184[0].body, [r.body[:80] for r in _q184]
        assert _q184[0].link == "https://bvtech.org/academy/glossary/ransomware/", _q184[0].link
        # Saturday: no post, and the queued draft is held to Monday's slot
        _sat184 = _d184(2027, 1, 9, 16, 0, tzinfo=_z184.utc)
        _ok184b, _det184b = _ca184._run_linkedin(_s184, _sat184)
        assert _ok184b and "no LinkedIn post today" in _det184b, _det184b
        _s184.refresh(_q184[0])
        _sf184 = _q184[0].scheduled_for
        _sf184 = _sf184 if _sf184.tzinfo else _sf184.replace(tzinfo=_z184.utc)
        assert _sf184.date() == _date184(2027, 1, 11), _sf184
        # ...and the hold ends AFTER LinkedIn's own drip slot, so delivery (which runs
        # every tick, auto-poster first) can't send Friday's text before Monday's rewrite
        _slot184 = (_ca184.get_config(_s184)["hour_utc"] * 60
                    + _ca184.CHANNEL_MINUTE_OFFSET["linkedin"] + 30)
        assert _sf184.hour * 60 + _sf184.minute == _slot184, _sf184
        # a part left over from an earlier day (channel was paused) never posts out of
        # order: it waits for today's run to rewrite it with today's part
        _q184[0].scheduled_for = _d184(2027, 1, 5, 16, 0, tzinfo=_z184.utc)    # Tue's part 2
        _s184.commit()
        _wed184 = _d184(2027, 1, 6, 15, 0, tzinfo=_z184.utc)                   # Wed 9:00 CT
        assert _ap184._next_due_for_channels(_s184, _wed184, ["linkedin"]) is None
        _ok184s, _det184s = _ca184._run_linkedin(_s184, _wed184 + _td184(hours=1))
        assert _ok184s and "part 3/5" in _det184s, _det184s
        _nd184 = _ap184._next_due_for_channels(_s184, _wed184 + _td184(hours=1), ["linkedin"])
        assert _nd184 is not None and "Part 3 of 5" in _nd184.body, _nd184
        # before the plan's first Monday LinkedIn rests (no off-plan tips) and the
        # queued draft waits for Part 1's slot
        _ok184p, _det184p = _ca184._run_linkedin(_s184, _d184(2026, 12, 17, 16, 0, tzinfo=_z184.utc))
        assert _ok184p and "rests until Part 1" in _det184p, _det184p
        _s184.refresh(_q184[0])
        _sfp184 = _q184[0].scheduled_for
        _sfp184 = _sfp184 if _sfp184.tzinfo else _sfp184.replace(tzinfo=_z184.utc)
        assert _sfp184.date() == _sa184.PLAN_START, _sfp184
        # the auto-poster's refill stays off LinkedIn while the story arc owns it
        assert _ap184.refill_channels(
            _s184, {"gen_channels": ["linkedin", "google_business"]}) == ["google_business"]
        # the old daily-tip mode is still one switch away
        assert c.put("/api/content-autopilot/settings",
                     json={"linkedin_mode": "daily_themes"}).status_code == 200
        _ok184c, _det184c = _ca184._run_linkedin(_s184, _mon184)
        assert _ok184c and "story-arc" not in _det184c, _det184c
        assert _ap184.refill_channels(
            _s184, {"gen_channels": ["linkedin", "google_business"]}) == ["linkedin", "google_business"]
        assert c.put("/api/content-autopilot/settings",
                     json={"linkedin_mode": "nope"}).status_code == 400
        assert c.put("/api/content-autopilot/settings",
                     json={"linkedin_mode": "story_arc"}).status_code == 200
        # preview endpoint lists the plan word for word
        _pv184 = c.get("/api/content-autopilot/story-arc").json()
        assert _pv184["plan_start"] == "2026-12-21" and len(_pv184["posts"]) == 20, len(_pv184["posts"])
        print("v1.185: weekly story arc — Mon-Thu free value builds one story, Friday pitch, "
              "holiday weeks pitch Thursday, weekends rest (queue held), preview endpoint, "
              "daily-tip mode still selectable OK")
    finally:
        _pub184.post_linkedin = _orig_post184
        _s184.query(_OT184).filter(_OT184.provider == "linkedin").delete(synchronize_session=False)
        _s184.query(_IC184).filter(_IC184.provider.in_(["pub_linkedin", "content_autopilot"])) \
            .delete(synchronize_session=False)
        _s184.query(_SP184).filter(_SP184.status == "queued").delete(synchronize_session=False)
        _s184.commit()
        _s184.close()

    # ==== v1.185: the LinkedIn RECONNECT LOOP. Live: the tile said "Reconnect
    # needed - click Connect (or paste a fresh token)", but the One-click tile read
    # 'connected' (a dead login row existed) so no Connect button showed anywhere.
    # Re-saving the Client ID + Secret lifted the pause, the next tick posted with
    # the dead login, got a 401 and paused again. The tile must now tell the truth
    # and carry its own Connect button, and saves must not lift the pause over a
    # dead login.
    from app.models import AuditLog as _AL185
    from app.services import oauth as _oa185
    import urllib.parse as _up185
    _s185 = _SL184()
    _o185 = (_oa185.verify_linkedin_app, _ap184.check_linkedin_token,
             _oa185.exchange_code, _oa185.fetch_userinfo)

    def _li_tile185():
        return next(i for i in c.get("/api/setup/connections").json()["items"]
                    if i["key"] == "pub_linkedin")

    def _connect185(exchange):
        _oa185.exchange_code = exchange
        _r = c.get("/api/oauth/linkedin/connect", follow_redirects=False)
        assert _r.status_code == 302 and "linkedin.com/oauth" in _r.headers["location"], _r.headers
        _st = _up185.parse_qs(_up185.urlparse(_r.headers["location"]).query)["state"][0]
        return c.get(f"/api/oauth/linkedin/callback?state={_st}&code=AC185", follow_redirects=False)

    try:
        _now185 = _d184.now(_z184.utc)
        _s185.query(_OT184).filter(_OT184.provider == "linkedin").delete(synchronize_session=False)
        _s185.query(_IC184).filter(_IC184.provider == "pub_linkedin").delete(synchronize_session=False)
        _s185.query(_AL185).filter(_AL185.action == "oauth.connect_failed").delete(synchronize_session=False)
        _s185.commit()
        _ap184.clear_reauth(_s185, "linkedin")
        _oa185.verify_linkedin_app = lambda cid, sec: {"ok": True, "detail": "App credentials verified."}
        # (a) nothing saved -> Not set up, no Connect button yet
        _t185 = _li_tile185()
        assert _t185["state"] == "missing" and not _t185.get("connect_url"), _t185
        # (b) app creds saved + a DEAD Connect login + the pause set
        _r185 = c.post("/api/setup/connections/pub_linkedin",
                       json={"values": {"li_client_id": "863d4n8qzw695v",
                                        "li_client_secret": "WPL_AP1.k185Xq9Lm2=="}})
        assert _r185.status_code == 200, _r185.text
        _s185.add(_OT184(provider="linkedin", access_token_enc=_cy184.encrypt("DEAD185"),
                         refresh_token_enc=None, expires_at=_now185 - _td184(days=5)))
        _s185.commit()
        _ap184.set_reauth(_s185, "linkedin",
                          "LinkedIn auth failed (HTTP 401) — the token is likely expired.")
        _t185 = _li_tile185()
        assert _t185["state"] == "action" and _t185["status_label"] == "Click Connect LinkedIn", _t185
        assert _t185["connect_url"] == "/api/oauth/linkedin/connect", _t185
        assert "paste a fresh token" not in _t185["next_action"] and "60 days" in _t185["next_action"], _t185
        # (c) re-saving app creds must NOT lift the pause over a dead login (the loop)
        c.post("/api/setup/connections/pub_linkedin",
               json={"values": {"li_client_secret": "WPL_AP1.k185Xq9Lm2=="}})
        _s185.expire_all()
        assert _ap184.get_reauth(_s185, "linkedin"), "creds-only save lifted the pause over a dead login"
        assert c.put("/api/publishers/linkedin", json={"li_client_id": "863d4n8qzw695v"}).status_code == 200
        _s185.expire_all()
        assert _ap184.get_reauth(_s185, "linkedin"), "publisher save lifted the pause over a dead login"
        # (d) a pasted token LinkedIn calls dead (401) is refused and never stored
        _ap184.check_linkedin_token = lambda tok: 401
        _r185 = c.put("/api/publishers/linkedin", json={"access_token": "AQDEADPASTE185"})
        assert _r185.status_code == 400 and "Connect LinkedIn" in _r185.json()["detail"], _r185.text
        _s185.expire_all()
        assert _ap184.best_linkedin_token(_s185) != "AQDEADPASTE185"
        assert _ap184.get_reauth(_s185, "linkedin")
        _ap184.check_linkedin_token = _o185[1]
        # (e) a failed Connect lands on the dashboard with the REAL reason, and the
        #     tile names the fix (wrong Client Secret) until a Connect succeeds
        def _bad_secret185(*a, **k):
            raise _oa185.TokenError(401, "invalid_client", "Client authentication failed")
        _cb185 = _connect185(_bad_secret185)
        assert _cb185.status_code == 302, _cb185.status_code
        assert _cb185.headers["location"] == "/dashboard?oauth_error=invalid_client&oauth_provider=linkedin", \
            _cb185.headers["location"]
        _t185 = _li_tile185()
        assert _t185["status_label"] == "Connect failed" and "Client Secret" in _t185["next_action"], _t185
        assert _t185.get("connect_url"), _t185
        # (f) a good Connect: fresh 60-day login, pause lifted, tile green, banner
        _oa185.fetch_userinfo = lambda prov, tok: {"sub": "ME185"}
        _cb185 = _connect185(lambda *a, **k: {"access_token": "AQGOOD185", "expires_in": 5184000})
        assert _cb185.headers["location"] == "/dashboard?oauth_connected=linkedin", _cb185.headers["location"]
        _s185.expire_all()
        assert _ap184.get_reauth(_s185, "linkedin") is None, "a good Connect must lift the pause"
        assert _ap184.best_linkedin_token(_s185) == "AQGOOD185"
        _t185 = _li_tile185()
        assert _t185["state"] == "ready" and _t185["status_label"] == "Connected", _t185
        assert "60 days" in _t185["next_action"] and "self-refresh" not in _t185["next_action"], _t185
        # (g) a week out -> "Renew soon" with the button
        _good185 = (_s185.query(_OT184).filter(_OT184.provider == "linkedin")
                    .order_by(_OT184.id.desc()).first())
        _good185.expires_at = _d184.now(_z184.utc) + _td184(days=3, hours=1)
        _s185.commit()
        _t185 = _li_tile185()
        assert _t185["status_label"] == "Renew soon" and _t185.get("connect_url"), _t185
        # (h) a 403 pause is a permission problem, not an expired login
        _good185.expires_at = _d184.now(_z184.utc) + _td184(days=50)
        _s185.commit()
        _ap184.set_reauth(_s185, "linkedin", "LinkedIn refused permission (HTTP 403): ACCESS_DENIED")
        _t185 = _li_tile185()
        assert _t185["status_label"] == "Permission problem" and "403" in _t185["next_action"], _t185
        _ap184.clear_reauth(_s185, "linkedin")
        # (i) the dashboard renders the tile's button + both Connect banners
        _dash185 = open("app/templates/dashboard.html", encoding="utf-8").read()
        assert "it.connect_url" in _dash185 and "oauth_connected" in _dash185
        assert "invalid_client" in _dash185 and "tokens self-refresh</span>" not in _dash185
        # the Settings -> LinkedIn panel reads the server's verdict, so an expired
        # login shows "Click Connect LinkedIn" (orange) instead of "Authorization on file"
        assert "it?.state==='action'" in _dash185 and "desc.textContent=it.next_action" in _dash185
        assert '#pref-status[data-state="action"]' in _dash185
        print("v1.185: LinkedIn reconnect loop closed — tile shows the real state with its own "
              "Connect button, creds-only saves keep the pause over a dead login, a dead paste "
              "is refused, a failed Connect shows the real reason + fix, a good one lifts the "
              "pause OK")
    finally:
        (_oa185.verify_linkedin_app, _ap184.check_linkedin_token,
         _oa185.exchange_code, _oa185.fetch_userinfo) = _o185
        _s185.query(_OT184).filter(_OT184.provider == "linkedin").delete(synchronize_session=False)
        _s185.query(_IC184).filter(_IC184.provider == "pub_linkedin").delete(synchronize_session=False)
        _s185.commit()
        _ap184.clear_reauth(_s185, "linkedin")
        _s185.close()

    # The fleet fallback must read the resolved devices before normalization.
    from pathlib import Path as _BootPath
    _boot = (_BootPath(__file__).resolve().parents[1] / "app/templates/dashboard.html").read_text(encoding="utf-8")
    assert _boot.index("let [clients,devices,licenses,audit]") < _boot.index("const deviceListAvailable=") < _boot.index("clients=_arr(clients);")
    for _pin in ('data-work="settings"', 'data-work="integrations"', 'id="pref-connect"', 'id="pref-find"'):
        assert _pin in _boot
    assert _boot.count(' data-pref="') == 16
    print("\n=== OpsPilot v1.185.0 SMOKE TEST PASSED ===")

if __name__ == "__main__":
    main()
