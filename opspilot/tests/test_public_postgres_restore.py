"""Rehearse pg_dump and two clean restores of an isolated synthetic Pulse database.

From opspilot, run python tests/test_public_postgres_restore.py as an unprivileged
Linux user with PostgreSQL server/client tools and the Pulse requirements. Uses
fresh private Unix sockets only. No remote service, DB URLs or input dump files.
CI discovery runs the same check when PostgreSQL 16+ is installed.
"""
from __future__ import annotations

import contextlib
import gzip
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import time
import unittest

ROLE = "pulse_fixture"
PORT = 5432  # Unix socket suffix only. TCP is disabled at server start.


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


class ScratchCluster:
    def __init__(self, folder, binaries):
        self.folder, self.bin = folder, binaries
        self.data, self.sock = folder / "data", folder / "socket"
        self.args = ["-h", str(self.sock), "-p", str(PORT), "-U", ROLE, "-w"]

    def tool(self, tool, *args, payload=None, timeout=60):
        # No host-specific environment, credentials, user scripts or service definitions.
        run = subprocess.run([str(self.bin / tool), *args], input=payload,
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                             cwd=self.folder, timeout=timeout, check=False)
        if run.returncode:
            raise RuntimeError(f"{tool} failed: {run.stderr.decode(errors='replace')[:350]}")
        return run.stdout

    def sql(self, name, command):
        return self.tool("psql", *self.args, "-X", "--set=ON_ERROR_STOP=on",
                         "-qAt", "-d", name, "-c", command).decode().strip()

    @contextlib.contextmanager
    def running(self):
        self.folder.mkdir(mode=0o700)
        self.sock.mkdir(mode=0o700)
        require(len(os.fsencode(self.sock)) < 86, "Use a shorter path for private sockets")
        self.tool("initdb", "-D", str(self.data), "-U", ROLE, "--encoding=UTF8",
                  "--locale=C", "--auth-local=trust", "--auth-host=reject")
        # Run in foreground, retaining the exact child process for reliable cleanup.
        with (self.folder / "server.log").open("wb") as log:
            server = subprocess.Popen([str(self.bin / "postgres"), "-D", str(self.data),
                       "-c", "listen_addresses=", "-c", f"unix_socket_directories={self.sock}",
                       "-c", "unix_socket_permissions=0700", "-c", "shared_buffers=16MB",
                       "-c", "max_connections=15", "-p", str(PORT)], cwd=self.folder,
                       stdin=subprocess.DEVNULL, stdout=log, stderr=log)
            try:
                deadline = time.monotonic() + 30
                while True:
                    require(server.poll() is None, "Local PostgreSQL failed to start")
                    require(time.monotonic() < deadline, "Local PostgreSQL did not become ready")
                    try:
                        version = self.sql("postgres", "SHOW server_version_num")
                        break
                    except RuntimeError:
                        time.sleep(.12)
                require(int(version) >= 160000, "This drill requires PostgreSQL 16 or newer")
                require(self.sql("postgres", "SHOW listen_addresses") == "", "TCP must be off")
                require(self.sql("postgres", "SELECT inet_server_addr() IS NULL") == "t",
                        "Database connection must be a Unix socket")
                self.version = self.sql("postgres", "SHOW server_version")
                yield self
            finally:
                if server.poll() is None:
                    # SIGINT is PostgreSQL fast shutdown. It acts only on this child.
                    server.send_signal(2)
                    try:
                        server.wait(timeout=20)
                    except subprocess.TimeoutExpired:
                        server.kill()
                        server.wait()
                        raise RuntimeError("Scratch DB did not stop cleanly")
                if server.returncode:
                    raise RuntimeError((self.folder / "server.log").read_text(errors="replace")[-1200:])


def check_drill(source, origin, recovery, metrics):
    from sqlalchemy import URL, create_engine, inspect, text
    from sqlalchemy.pool import NullPool

    fixture = source / "tests" / "test_public_restore_continuity.py"
    sys.path.insert(0, str(source))
    spec = importlib.util.spec_from_file_location("pulse_recovery_fixture", fixture)
    fixture_module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(fixture_module)
    metrics["fixture_sha256"] = hashlib.sha256(fixture.read_bytes()).hexdigest()
    metrics["tables_in_model"] = len(fixture_module.Base.metadata.tables)
    metrics["cases"] = []

    class RecoveryOnPostgres(fixture_module.RecoveryDrill):
        # Inherit the original test methods and all seed, timing and vault behavior.
        def setUp(self):
            nonce = secrets.token_hex(5)
            self.sources = {"test.db": (origin, "source_" + nonce),
                            "snapshot.db": (recovery, "baseline_" + nonce),
                            "restored.db": (recovery, "restored_" + nonce)}
            self.stats = {"test": self._testMethodName}
            metrics["cases"].append(self.stats)
            for cluster, name in self.sources.values():
                cluster.sql("postgres", "CREATE DATABASE " + name + " TEMPLATE template0")
            super().setUp()

        def database(self, path):
            cluster, name = self.sources[path.name]
            url = URL.create("postgresql+psycopg", username=ROLE, database=name,
                             query={"host": str(cluster.sock), "port": str(PORT)})
            engine = create_engine(url, poolclass=NullPool)
            self.addCleanup(engine.dispose)
            return engine

        def counts(self, path):
            engine = self.database(path)
            with engine.connect() as conn:
                names = set(inspect(conn).get_table_names(schema="public"))
                self.assertEqual(names, set(fixture_module.Base.metadata.tables))
                self.assertEqual(conn.scalar(text(
                    "SELECT COUNT(*) FROM pg_constraint WHERE NOT convalidated")), 0)
                sql = " UNION ALL ".join("SELECT '%s', count(*) FROM %s" % (
                    n, conn.dialect.identifier_preparer.quote(n)) for n in sorted(names))
                return dict(conn.execute(text(sql)).all())

        def copy(self, source_path, target_path):
            cluster, name = self.sources[target_path.name]
            self.assertEqual(cluster.sql(name, "SELECT count(*) FROM pg_tables WHERE schemaname='public'"), "0")
            if source_path == self.primary:
                self.before = self.counts(source_path)
                self.dump = source_path.parent / "synthetic.sql.gz"
                first, db = self.sources[source_path.name]
                start = time.monotonic()
                # Capture only our freshly-created, small fixture. Check pg_dump's own exit code.
                raw = first.tool("pg_dump", *first.args, "--format=plain", "--no-owner",
                                 "--no-privileges", "-d", db)
                self.assertIn(b"PostgreSQL database dump complete", raw)
                self.assertNotIn(self.probe.encode(), raw)
                with gzip.open(self.dump, "xb") as out:
                    out.write(raw)
                self.digest = hashlib.sha256(self.dump.read_bytes()).digest()
                self.stats.update(compressed_bytes=self.dump.stat().st_size,
                                  dump_seconds=round(time.monotonic() - start, 3))
            else:
                self.assertEqual(source_path, self.snapshot)
                self.assertEqual(target_path, self.restored)
            start = time.monotonic()
            self.assertEqual(hashlib.sha256(self.dump.read_bytes()).digest(), self.digest)
            with gzip.open(self.dump, "rb") as archiv:
                sql = archiv.read()  # Full read checks gzip CRC.
            cluster.tool("psql", *cluster.args, "-X", "--set=ON_ERROR_STOP=on",
                         "--single-transaction", "-d", name, "-f", "-", payload=sql)
            self.stats[target_path.stem + "_restore_seconds"] = round(time.monotonic() - start, 3)
            self.assertEqual(self.counts(target_path), self.before)
            self.stats["tables_checked"] = len(self.before)
            self.stats["rows_restored"] = sum(self.before.values())

    suite = unittest.defaultTestLoader.loadTestsFromTestCase(RecoveryOnPostgres)
    require(suite.countTestCases() >= 2, "Missing recovery assertions")
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    require(result.wasSuccessful() and not result.skipped, "Recovery assertions failed")
    metrics["assertion_suites_passed"] = result.testsRun


def postgres_bin():
    for major in (16, 17, 18, 19):
        folder = Path(f"/usr/lib/postgresql/{major}/bin")
        if all(os.access(folder / tool, os.X_OK) for tool in ("psql", "postgres", "initdb", "pg_dump")):
            return folder
    return None


class PostgresRestoreTest(unittest.TestCase):
    def test_isolated_restore(self):
        if not sys.platform.startswith("linux") or os.geteuid() == 0 or not postgres_bin():
            self.skipTest("Requires a non-root Linux runner with PostgreSQL 16+")
        result = subprocess.run([sys.executable, str(Path(__file__).resolve())],
                                stdin=subprocess.DEVNULL, capture_output=True, text=True,
                                timeout=120, env={"PATH": "/usr/bin:/bin", "LANG": "C"})
        self.assertEqual(result.returncode, 0, result.stderr[-3000:])
        evidence = json.loads(result.stdout)
        self.assertGreaterEqual(evidence["assertion_suites_passed"], 2)
        self.assertTrue(evidence["servers_stopped"] and evidence["scratch_deleted"])
        print("PostgreSQL recovery passed", evidence["version"], "tables", evidence["tables_in_model"])


def main():
    source = Path(__file__).resolve().parents[1]
    require(sys.platform.startswith("linux") and os.geteuid() != 0, "Run as a non-root Linux user")
    binaries = postgres_bin()
    require(binaries is not None, "Install PostgreSQL 16+ server and client tools")
    start = time.monotonic()
    metrics = {"database": "PostgreSQL", "network": "Unix sockets only", "data": "synthetic"}
    os.umask(0o077)
    sys.dont_write_bytecode = True
    # Keep the scratch cluster in a fresh 0700 subtree. Avoid importing any .env file.
    with tempfile.TemporaryDirectory(dir="/tmp", prefix="pulse-restore-") as folder:
        temp = Path(folder)
        with contextlib.chdir(temp):
            os.environ.clear()
            os.environ.update(PATH="/usr/bin:/bin", HOME=str(temp), LANG="C", TMPDIR=str(temp),
                              LC_ALL="C", TZ="UTC")
            tempfile.tempdir = str(temp)
            with ScratchCluster(temp / "a", binaries).running() as origin, \
                 ScratchCluster(temp / "b", binaries).running() as recovery:
                metrics.update(version=origin.version, independent_clusters=2)
                os.environ.update(SECRET_KEY=secrets.token_urlsafe(48),
                                  AGENT_ENROLL_SECRET=secrets.token_urlsafe(48),
                                  ENV="test", DATABASE_URL="sqlite://", PULSE_OUTBOUND="off")
                # The inherited tests instantiate all their sessions through database()
                # above. The unused global app engine points to empty in-memory SQLite.
                check_drill(source, origin, recovery, metrics)
    require(not temp.exists(), "Scratch folder cleanup failed")
    metrics.update(elapsed_seconds=round(time.monotonic() - start, 3),
                   scratch_deleted=True, servers_stopped=True)
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
