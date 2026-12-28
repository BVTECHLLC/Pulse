"""Local database only. No executable downloads, agent commands, email, or external calls."""
import unittest
from datetime import timedelta
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from unittest.mock import patch

from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import service_windows
from app.core.db import Base, get_db
from app.core.deps import current_user
from app.models import (AuditLog, Client, Device, DeviceSoftware, Document, Role,
                        ServiceNotice, SoftwareDevice, SoftwarePlan, User)
from app.services import client_service as svc, onboarding, software

PLAN = "/api/service/software/1"
PC = PLAN + "/devices/1"
START = "/api/service/start"
FILE = "/api/service/software/winget.json"
FIREFOX = "Mozilla.Firefox"
ZIP = "7zip.7zip"
CHOICES = {"approved": True, "packages": [FIREFOX], "admin_packages": [ZIP]}


class SoftwareTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine, expire_on_commit=False, autoflush=False)
        for cid in (1, 2):
            self.db.add(Client(id=cid, name=f"Test {cid}"))
        self.staff, self.admin, self.viewer, self.other, self.guest = [
            User(id=i+1, email=f"person{i}@example.org", password_hash="fixture", role=role, client_id=cid)
            for i, (role, cid) in enumerate(((Role.TECH, None), (Role.CLIENT_ADMIN, 1),
                                             (Role.CLIENT_VIEWER, 1), (Role.CLIENT_VIEWER, 2), (Role.GUEST, None)))]
        self.db.add_all([self.staff, self.admin, self.viewer, self.other, self.guest])
        self.pc = Device(id=1, client_id=1, hostname="Test1", platform="windows", health_score=0,
                         enroll_id="test", agent_key_hash="fixture", last_checkin=software.now())
        self.db.add_all([self.pc, Device(id=2, client_id=2, hostname="Other")])
        self.db.commit()
        self.user = self.staff
        app = FastAPI()
        app.include_router(service_windows.router)
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[current_user] = lambda: self.user
        self.c = TestClient(app)

    def tearDown(self):
        self.c.close()
        self.db.close()
        self.engine.dispose()

    def test_plan_and_manifest(self):
        self.user = self.admin
        self.assertEqual(self.c.get(FILE).status_code, 404)
        self.assertEqual(self.c.get(START).json()["apps"], [{"title": "BVTech training", "url": "/academy"}])
        for user in (self.admin, self.viewer, self.other, self.guest):
            self.user = user
            self.assertEqual(self.c.put(PLAN, json=CHOICES).status_code, 403)
            self.assertEqual(self.c.get(PLAN).status_code, 403)
            self.assertEqual(self.c.put(PC, json={"user_id": 2, "approved": True}).status_code, 403)
        self.user = self.staff
        self.assertEqual(self.c.get(FILE).status_code, 403)
        for bad in ({"approved": False}, {"approved": "yes"}, {"url": "https://example.org/"},
                    {"packages": ["unlisted"]}, {"admin_packages": [FIREFOX]}):
            self.assertIn(self.c.put(PLAN, json={**CHOICES, **bad}).status_code, (409, 422))
        choices = {**CHOICES, "company_portal": True}
        for _ in range(2):
            self.assertEqual(self.c.put(PLAN, json=choices).json(), {"revision": 1})
        self.assertEqual(self.db.query(AuditLog).filter_by(action="software.plan").count(), 1)
        self.assertEqual(self.c.put(PLAN, json=CHOICES).status_code, 409)
        self.assertEqual(self.db.query(ServiceNotice).count(), 0)
        self.user = self.other
        self.assertEqual(self.c.get(FILE).status_code, 404)
        self.assertEqual(self.c.get(START).json()["software"]["packages"], [])
        future = User(id=6, email="future@example.org", role=Role.CLIENT_VIEWER, client_id=1, password_hash="fixture")
        self.db.add(future)
        self.db.commit()
        for self.user, ids in [(self.admin, [FIREFOX, ZIP]), (self.viewer, [FIREFOX]), (future, [FIREFOX])]:
            r = self.c.get(START)
            self.assertEqual(len(r.json()["apps"]), 2)
            self.assertIn("no-store", r.headers["cache-control"])
            manifest = self.c.get(r.json()["software"]["manifest_url"])
            self.assertIn("no-store", manifest.headers["cache-control"])
            self.assertIn("BVTech-apps.json", manifest.headers["content-disposition"])
            src, = manifest.json()["Sources"]
            self.assertEqual(src["Packages"], [{"PackageIdentifier": key} for key in ids])
            self.assertEqual(src["SourceDetails"]["Argument"], "https://cdn.winget.microsoft.com/cache")
            self.assertNotIn("example.org", manifest.text)
        self.user.role = Role.CLIENT_ADMIN
        self.db.commit()
        self.assertEqual(len(self.c.get(FILE).json()["Sources"][0]["Packages"]), 2)
        self.db.get(Client, 1).is_active = False
        self.db.commit()
        for path in (START, FILE):
            self.assertEqual(self.c.get(path).status_code, 403)

    def test_evidence(self):
        def report(name, publisher, cid=1, did=1, at=None):
            self.db.add(DeviceSoftware(client_id=cid, device_id=did, name=name, publisher=publisher,
                                       version="1.0", reported_at=at or software.now()))
            self.db.commit()

        def verified():
            self.user = self.admin
            result = self.c.get(START).json()["software"]["packages"]
            self.user = self.staff
            return [p["id"] for p in result if p["verified"]]

        self.c.put(PLAN, json=CHOICES)
        report("Mozilla Firefox", "Mozilla")
        for user_id in (self.staff.id, self.other.id):
            self.assertEqual(self.c.put(PC, json={"approved": True, "user_id": user_id}).status_code, 404)
        for _ in range(2):
            self.assertEqual(self.c.put(PC, json={"approved": True, "user_id": 2}).status_code, 200)
        report("Mozilla Firefox Helper", "Mozilla")
        report("Mozilla Firefox (x86 en-US)", "Other")
        report("Mozilla Firefox (x64 fr)", "Mozilla", cid=2)
        report("Mozilla Firefox (x64 de)", "Mozilla", did=2)
        report("7-Zip", "Igor Pavlov", at=software.now()-timedelta(days=2))
        self.assertEqual(verified(), [])
        report("Mozilla Firefox (x64 en-US)", "Mozilla")
        self.assertEqual(verified(), [FIREFOX])
        report("7-Zip 25.01 (x64)", "Igor Pavlov")
        self.assertEqual(verified(), [FIREFOX, ZIP])
        with patch.object(software, "now", return_value=software.now()+timedelta(days=2)):
            self.assertEqual(verified(), [])
        self.user = self.viewer
        self.assertEqual(self.c.get(START).json()["software"]["devices"], [])
        self.user = self.staff
        body = {"approved": True, "user_id": 3}
        self.assertEqual(self.c.put(PC, json=body).status_code, 409)
        self.assertEqual(self.c.put(PC, json={**body, "previous_user_id": 2}).status_code, 200)
        self.assertEqual(verified(), [])
        self.assertEqual(self.c.get(PLAN).json()["devices"][0]["verified"], [])
        self.assertEqual(self.c.put(PC, json={"approved": True, "user_id": None,
                                              "previous_user_id": 3}).status_code, 200)
        self.assertIsNone(self.db.get(SoftwareDevice, 1))

    def test_real_checkin_and_guides(self):
        self.pc.health_score = None
        self.db.commit()
        self.assertEqual(self.c.put(PC, json={"approved": True, "user_id": 2}).status_code, 409)
        steps = {s["key"]: s["done"] for s in onboarding.wizard(self.db, self.db.get(Client, 1))["steps"]}
        self.assertTrue(steps["agent"])
        self.assertFalse(steps["telemetry"])
        self.user = self.viewer
        svc.seed_guides(self.db, 1)
        self.db.query(Document).filter_by(client_id=1, title=svc.GUIDES[0][0]).one().content = "Custom handoff"
        self.db.commit()
        self.assertEqual(self.c.get(START).json()["guides"][0]["body"], "Custom handoff")

    def test_migration(self):
        path = Path(__file__).resolve().parents[1]/"migrations/versions/f027aa27cc27_software_plans.py"
        spec = spec_from_file_location("software_migration", path)
        mod = module_from_spec(spec)
        spec.loader.exec_module(mod)
        with self.engine.begin() as conn:
            mod.op = Operations(MigrationContext.configure(conn))
            mod.upgrade()
            mod.downgrade()
            mod.upgrade()
            mod.upgrade()
            for model in (SoftwarePlan, SoftwareDevice):
                got = inspect(conn).get_columns(model.__tablename__)
                self.assertEqual({c["name"] for c in got}, set(model.__table__.columns.keys()))
