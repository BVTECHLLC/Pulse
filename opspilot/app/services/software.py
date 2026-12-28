"""Approved workstation apps and agent-reported evidence. No installers or credentials here."""
import re
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, or_, func

from ..models import CLIENT_ROLES, Device, DeviceSoftware, Role, SoftwareDevice, User

# Only identifiers in microsoft/winget-pkgs, no user-supplied commands, URLs or switches.
# Publisher and Add/Remove Programs name are evidence of presence, not a trust or patch verdict.
CATALOG = {
    "Mozilla.Firefox": ("Mozilla Firefox", ("mozilla", "mozilla corporation"),
                        re.compile(r"Mozilla Firefox(?: \d+(?:\.\d+)*)?(?: \((?:x86|x64|arm64) [a-z0-9-]+\))?", re.I)),
    "7zip.7zip": ("7-Zip", ("igor pavlov",),
                  re.compile(r"7-Zip(?: \d+(?:\.\d+)*)?(?: \((?:x86|x64|arm64|32-bit|64-bit)(?: edition)?\))?", re.I)),
    # Match the installer display names, including the underlying WiX package.
    # microsoft/PowerToys: installer/PowerToysSetupVNext/{Product,PowerToys}.wxs
    "Microsoft.PowerToys": ("Microsoft PowerToys", ("microsoft corporation",),
                            re.compile(r"PowerToys \(Preview\)(?: (?:x64|ARM64))?", re.I)),
    # notepad-plus-plus/notepad-plus-plus: PowerEditor/installer/nsisInclude/tools.nsh
    "Notepad++.Notepad++": ("Notepad++", ("notepad++ team",),
                            re.compile(r"Notepad\+\+ \((?:64-bit x64|ARM 64-bit|32-bit x86)\)", re.I)),
}
MANIFEST_URL = "/api/service/software/winget.json"


def now():
    return datetime.now(timezone.utc)


def packages_for(plan, user):
    if not (plan and user and user.is_active and user.client_id == plan.client_id and user.role in CLIENT_ROLES):
        return []
    choices = plan.packages + (plan.admin_packages if user.role == Role.CLIENT_ADMIN else [])
    return [key for key in CATALOG if key in choices]


def manifest(ids):
    # https://learn.microsoft.com/windows/package-manager/winget/import
    return {"$schema": "https://aka.ms/winget-packages.schema.2.0.json",
            "CreationDate": now().isoformat(),
            "Sources": [{"Packages": [{"PackageIdentifier": key} for key in CATALOG if key in ids],
                         "SourceDetails": {"Name": "winget",
                                           "Argument": "https://cdn.winget.microsoft.com/cache",
                                           "Identifier": "Microsoft.Winget.Source_8wekyb3d8bbwe",
                                           "Type": "Microsoft.PreIndexed.Package"}}]}


def eligible():
    return and_(Device.platform == "windows", Device.health_score.isnot(None),
                Device.enroll_id != "", Device.agent_key_hash != "")


def devices(db, cid, plan, users, *, person=None):
    """One inventory query across all eligible mapped machines, even for staff."""
    rows = db.query(Device.id, Device.hostname, SoftwareDevice.user_id, eligible().label("eligible")).outerjoin(
        SoftwareDevice, and_(SoftwareDevice.device_id == Device.id, SoftwareDevice.client_id == cid)
    ).filter(Device.client_id == cid, or_(eligible(), SoftwareDevice.user_id.isnot(None)))
    if person is not None:
        rows = rows.filter(SoftwareDevice.user_id == person.id)
    devices = {}
    for row in rows.order_by(Device.hostname, Device.id):
        ids = packages_for(plan, users.get(row.user_id))
        devices[row.id] = dict(id=row.id, hostname=row.hostname, user_id=row.user_id,
                               eligible=bool(row.eligible), expected=ids, verified=[])
    if plan and any(d["expected"] for d in devices.values()):
        clock = now()
        sw = DeviceSoftware
        owners = SoftwareDevice
        publishers = {p for _, names, _ in CATALOG.values() for p in names}
        evidence = db.query(sw.device_id, sw.name, sw.publisher).join(
            Device, Device.id == sw.device_id).join(owners, owners.device_id == Device.id).filter(
                sw.client_id == cid, Device.client_id == cid, owners.client_id == cid, eligible(),
                sw.reported_at >= clock - timedelta(hours=24), sw.reported_at <= clock,
                sw.reported_at >= owners.assigned_at, sw.reported_at >= plan.approved_at,
                func.lower(func.trim(sw.publisher)).in_(publishers))
        if person is not None:
            evidence = evidence.filter(owners.user_id == person.id)
        for row in evidence:
            device = devices.get(row.device_id)
            if not device:
                continue
            for key in device["expected"]:
                _, names, pattern = CATALOG[key]
                if (key not in device["verified"] and row.publisher.strip().lower() in names
                        and pattern.fullmatch(row.name.strip())):
                    device["verified"].append(key)
    return list(devices.values())


def personal(db, plan, user):
    ids = packages_for(plan, user)
    linked = devices(db, user.client_id, plan, {user.id: user}, person=user) if ids else []
    packages = [{"id": key, "title": CATALOG[key][0],
                 "verified": bool(linked) and all(key in d["verified"] for d in linked)}
                for key in ids]
    return {"packages": packages, "manifest_url": MANIFEST_URL if ids else None,
            "devices": [{"hostname": d["hostname"], "verified": d["verified"]} for d in linked]}


def team(db, cid, plan):
    users = db.query(User).filter(User.client_id == cid, User.is_active.is_(True),
                                  User.role.in_(CLIENT_ROLES)).order_by(User.email)
    people = {u.id: u for u in users}
    return {"catalog": [{"id": k, "title": v[0]} for k, v in CATALOG.items()],
            "packages": plan.packages if plan else [], "admin_packages": plan.admin_packages if plan else [],
            "microsoft365": bool(plan and plan.microsoft365), "company_portal": bool(plan and plan.company_portal),
            "revision": plan.revision if plan else 0,
            "people": [{"id": u.id, "email": u.email, "role": u.role.value,
                        "packages": packages_for(plan, u)} for u in people.values()],
            "devices": devices(db, cid, plan, people)}
