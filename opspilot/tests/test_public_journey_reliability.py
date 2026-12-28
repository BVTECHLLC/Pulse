"""Isolated appointment, mail and app checks. No provider, device or network traffic."""
from datetime import timedelta
from unittest import TestCase
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import service_windows
from app.core.db import Base, get_db
from app.core.deps import current_user
from app.models import (Client, Device, DeviceSoftware, Invoice, InvoiceStatus, Role,
                        ServiceNotice, ServiceWindow, SupportTicket, TicketStatus, User)
from app.services import client_service as svc, software


class JourneyReliability(TestCase):
    def setUp(self):
        for name in ("socket.socket.connect", "socket.socket.connect_ex", "socket.getaddrinfo"):
            self.enterContext(patch(name, side_effect=AssertionError("offline only")))
        engine = create_engine("sqlite://", poolclass=StaticPool,
                               connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, expire_on_commit=False, autoflush=False))
        self.admin, self.staff, self.member = users = [
            User(id=i, email=f"pilot{i}@example.org", role=role, password_hash="fixture",
                 client_id=1 if role != Role.TECH else None)
            for i, role in enumerate((Role.CLIENT_ADMIN, Role.TECH, Role.CLIENT_VIEWER), 1)]
        self.db.add_all([Client(id=1, name="Pilot"), *users,
                         Invoice(id=1, client_id=1, total=85, status=InvoiceStatus.PAID)])
        self.db.commit()
        app = FastAPI()
        app.include_router(service_windows.router)
        self.actor = self.staff
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[current_user] = lambda: self.actor
        self.client = self.enterContext(TestClient(app))
        self.clock = self.enterContext(patch.object(svc, "now", return_value=svc.now()))
        self.enterContext(patch.object(service_windows, "check_free"))
        self.enterContext(patch.object(svc, "mailbox", return_value={"mailbox": "fixture"}))
        self.send = self.enterContext(patch.object(svc, "deliver", return_value=True))
        start = (svc.now().astimezone(svc.CT) + timedelta(days=3)).replace(
            hour=10, minute=0, second=0, microsecond=0)
        while start.weekday() > 4:
            start += timedelta(days=1)
        self.start = start.astimezone(svc.UTC)
        self.root = "/api/service/invoice/1"

    def post(self, action, slot, **more):
        if action == "offer":
            slot = slot.astimezone(svc.CT).strftime("%Y-%m-%dT%H:%M")
        else:
            slot = slot.isoformat()
        result = self.client.post(self.root + "/" + action, json={"slot": slot, **more})
        self.assertEqual(result.status_code, 200, result.text)
        return result.json()

    def test_replacement_hours_get_one_fresh_notice_after_last_option_withdrawn(self):
        self.post("offer", self.start)
        self.assertEqual(svc.process(self.db), 1)
        second = self.start + timedelta(hours=1)
        self.post("offer", second)
        self.assertEqual(svc.process(self.db), 0)
        self.post("withdraw", self.start)
        self.post("withdraw", second)
        self.post("offer", self.start + timedelta(hours=2))
        self.post("offer", self.start + timedelta(hours=3))
        self.assertEqual(svc.process(self.db), 1)
        self.assertEqual(svc.process(self.db), 0)
        self.assertEqual(self.db.query(ServiceNotice).filter_by(kind="options", state="accepted").count(), 2)

    def test_expired_hold_does_not_block_intro_and_uncertain_email_never_replays(self):
        self.post("offer", self.start)
        self.send.side_effect = TimeoutError()
        self.assertEqual(svc.process(self.db), 0)
        self.clock.return_value = self.start - timedelta(hours=3)
        self.assertEqual(self.client.get("/api/service/busy").json(), {"reserved": []})
        self.post("offer", self.start + timedelta(hours=3))
        svc.process(self.db)
        self.send.assert_called_once()
        self.assertEqual(self.db.query(ServiceNotice).one().state, "uncertain")

    def test_booked_hour_stays_busy_and_declined_review_stays_off(self):
        self.post("offer", self.start)
        self.actor = self.admin
        tid = self.post("book", self.start, review=False)["ticket"]
        self.clock.return_value = self.start + timedelta(minutes=30)
        self.assertEqual(self.client.get("/api/service/busy").json(), {"reserved": [self.start.isoformat()]})
        self.clock.return_value += timedelta(hours=1)
        self.assertEqual(self.client.get("/api/service/busy").json(), {"reserved": []})
        ticket = self.db.get(SupportTicket, tid)
        ticket.status = TicketStatus.RESOLVED
        svc.on_resolution(self.db, ticket)
        self.db.commit()
        self.assertIsNone(self.db.query(ServiceNotice).filter_by(kind="review").first())
        # A stale or imported notice cannot override the actual booking preference.
        svc.enqueue(self.db, "review", self.admin, tid)
        self.db.commit()
        self.clock.return_value += timedelta(hours=25)
        svc.process(self.db)
        self.assertEqual(self.db.query(ServiceNotice).filter_by(kind="review").one().state, "skipped")

    def test_replaced_options_do_not_duplicate_a_still_queued_email(self):
        self.post("offer", self.start)
        self.post("withdraw", self.start)
        self.post("offer", self.start + timedelta(hours=1))
        self.assertEqual(svc.process(self.db), 1)
        self.send.assert_called_once()
        self.assertEqual(self.db.query(ServiceNotice).filter_by(kind="options").one().state, "accepted")

    def test_review_waits_until_day_after_service_even_when_ticket_closed_early(self):
        self.post("offer", self.start)
        self.actor = self.admin
        tid = self.post("book", self.start, review=True)["ticket"]
        ticket = self.db.get(SupportTicket, tid)
        ticket.status = TicketStatus.RESOLVED
        svc.on_resolution(self.db, ticket)
        self.db.commit()
        svc.process(self.db)
        dispatch, = [c.args[2] for c in self.send.call_args_list if c.args[1].kind == "dispatch"]
        self.assertIn(f"ticket #{tid}", dispatch[2])
        self.assertNotIn("Your one-hour", dispatch[2])
        self.clock.return_value = self.start + timedelta(hours=24, minutes=59)
        svc.process(self.db)
        self.assertFalse(any(c.args[1].kind == "review" for c in self.send.call_args_list))
        self.clock.return_value += timedelta(minutes=1)
        svc.process(self.db)
        svc.process(self.db)
        reviews = [c.args[2] for c in self.send.call_args_list if c.args[1].kind == "review"]
        self.assertEqual(len(reviews), 1)
        self.assertIn("https://bvtech.org/review/", reviews[0][2])

    def test_uncertain_review_blocks_second_review_for_same_person(self):
        for i in (1, 2):
            ticket = SupportTicket(id=i, client_id=1, created_by_user_id=self.admin.id,
                                   subject="Support", status=TicketStatus.RESOLVED)
            self.db.add(ticket)
            self.db.flush()
            svc.enqueue(self.db, "review", self.admin, i, state="consented")
            svc.on_resolution(self.db, ticket)
            self.db.commit()
        self.clock.return_value += timedelta(hours=25)
        self.send.side_effect = TimeoutError()
        svc.process(self.db)
        svc.process(self.db)
        self.send.assert_called_once()
        self.assertCountEqual([n.state for n in self.db.query(ServiceNotice)], ["uncertain", "skipped"])

    def test_bad_slot_cannot_stall_other_messages(self):
        self.db.add(ServiceWindow(slot="bad-time", client_id=1, invoice_id=1, confirmed_for=1,
                                  booked_by=self.admin.id))
        svc.enqueue(self.db, "reminder", self.admin, 1)
        svc.welcome(self.db, self.member)
        self.db.commit()
        self.assertEqual(svc.process(self.db), 1)
        self.send.assert_called_once()
        self.assertEqual(self.send.call_args.args[2][0], self.member.email)
        self.assertEqual(self.db.query(ServiceNotice).filter_by(kind="reminder").one().state, "skipped")

    def test_optional_windows_apps_role_and_publisher(self):
        path = "/api/service/software/1"
        npp, toys = "Notepad++.Notepad++", "Microsoft.PowerToys"
        self.actor = self.member
        self.assertEqual(self.client.get(software.MANIFEST_URL).status_code, 404)
        self.actor = self.staff
        self.assertTrue({toys, npp} <= {a["id"] for a in self.client.get(path).json()["catalog"]})
        self.assertEqual(self.client.put(path, json={"packages": [npp], "admin_packages": [toys],
                                                    "approved": True}).status_code, 200)
        self.db.add(Device(id=1, client_id=1, hostname="Pilot", platform="windows", health_score=82,
                           enroll_id="fixture", agent_key_hash="fixture", last_checkin=software.now()))
        self.db.commit()
        self.assertEqual(self.client.put(path + "/devices/1", json={"approved": True,
                          "user_id": self.admin.id}).status_code, 200)
        for self.actor, expected in ((self.member, [npp]), (self.admin, [npp, toys])):
            data = self.client.get(software.MANIFEST_URL).json()
            self.assertCountEqual(data["Sources"][0]["Packages"], [{"PackageIdentifier": k} for k in expected])

        def verified(*rows):
            self.db.query(DeviceSoftware).delete()
            for name, publisher in rows:
                self.db.add(DeviceSoftware(client_id=1, device_id=1, name=name, publisher=publisher,
                                           reported_at=software.now()))
            self.db.commit()
            status = self.client.get("/api/service/start").json()["software"]
            return {p["id"] for p in status["packages"] if p["verified"]}

        self.assertEqual(verified(("Notepad++ (64-bit x64)", "Other"), ("PowerToys (Preview)", "Other"),
                                  ("PowerToys (Preview) helper", "Microsoft Corporation"),
                                  ("Notepad++ Plugin", "Notepad++ Team")), set())
        for arch, cpu in (("64-bit x64", " x64"), ("ARM 64-bit", " ARM64"), ("32-bit x86", "")):
            self.assertEqual(verified((f"Notepad++ ({arch})", "Notepad++ Team"),
                                      (f"PowerToys (Preview){cpu}", "Microsoft Corporation")), {npp, toys})
