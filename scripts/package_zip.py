#!/usr/bin/env python3
"""
Build and verify the deployable PHP backend ZIP archive (1:1 parity with scripts/package_zip.php).

The hosting convention is FLATTENED: the contents of backend-api/public/ become
public_html/, and config/, src/, vendor/ sit beside it so AppRoot resolves via dirname(__DIR__).
"""

from __future__ import annotations

import os
import re
import shutil
import sys
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BE_ROOT = ROOT / "backend-api"
LOCAL_APP_DATA = Path(os.environ.get("LOCALAPPDATA") or (ROOT / ".build"))
LOCAL_APP_DATA.mkdir(parents=True, exist_ok=True)
FINAL_FILE = LOCAL_APP_DATA / "ElKarooz-API-public_html.zip"

INTERNAL_DIRS = ["config", "src", "vendor"]
OPTIONAL_GUARDED_DIRS = ["storage"]

DENY_ALL_HTACCESS = (
    "<IfModule mod_authz_core.c>\n"
    "    Require all denied\n"
    "</IfModule>\n"
    "<IfModule !mod_authz_core.c>\n"
    "    Order allow,deny\n"
    "    Deny from all\n"
    "</IfModule>\n"
)

passed = 0
failed = 0


def check(label: str, ok: bool, detail: str = "") -> None:
    global passed, failed
    if ok:
        passed += 1
        print(f"  [PASS] {label}")
    else:
        failed += 1
        suffix = f"  <-- {detail}" if detail else ""
        print(f"  [FAIL] {label}{suffix}")


def main() -> int:
    print("=== 1. Preconditions ===")
    check("backend-api/public/index.php exists", (BE_ROOT / "public" / "index.php").is_file())
    check("backend-api/public/.htaccess exists", (BE_ROOT / "public" / ".htaccess").is_file())
    check(
        "backend-api/public/.user.ini exists (remediation 5.2)",
        (BE_ROOT / "public" / ".user.ini").is_file(),
    )
    check(
        "backend-api/src/Services/ArchiveExtractor.php is present (remediation 8.8)",
        (BE_ROOT / "src" / "Services" / "ArchiveExtractor.php").is_file(),
    )
    root_template = BE_ROOT / "public" / "htaccess_root.template"
    check("root guard template exists", root_template.is_file())

    for d in INTERNAL_DIRS:
        check(f"{d}/ is present in the source tree", (BE_ROOT / d).is_dir())

    print("\n=== 2. Secret scan ===")
    forbidden: list[str] = []
    secret_re = re.compile(r"(sb_secret_|service_role_key\s*=\s*['\"][A-Za-z0-9_-]{20,})", re.IGNORECASE)
    env_re = re.compile(r"(^|/)\.env(\.|$)")
    dev_path_re = re.compile(r"(^|/)(\.git|node_modules|tests?|storage)/")

    for path in BE_ROOT.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(BE_ROOT).as_posix()
        if rel.startswith("vendor/") or rel.startswith("storage/") or rel.startswith("tests/"):
            continue
        if env_re.search(rel) and not rel.endswith(".example") and not rel.endswith(".template"):
            forbidden.append(f"{rel} (env file)")
            continue
        if dev_path_re.search(rel) and not rel.startswith("storage/"):
            forbidden.append(f"{rel} (dev-only path)")
            continue
        if re.search(r"\.(php|json|env|ini|conf)$", rel, re.IGNORECASE):
            content = path.read_text(encoding="utf-8", errors="ignore")
            if secret_re.search(content):
                forbidden.append(f"{rel} (looks like a real key)")

    check(
        "no .env, dev-only paths, or embedded keys in the source tree",
        len(forbidden) == 0,
        "; ".join(forbidden[:5]),
    )

    print("\n=== 3. Build ===")
    tmp_file = Path(f"{FINAL_FILE}.{os.getpid()}.build")
    if tmp_file.exists():
        tmp_file.unlink()

    with zipfile.ZipFile(tmp_file, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        def add_tree(src_dir: Path, archive_prefix: str) -> int:
            if not src_dir.is_dir():
                return 0
            count = 0
            for item in sorted(src_dir.rglob("*")):
                if not item.is_file():
                    continue
                rel = item.relative_to(src_dir).as_posix()
                if rel in (".htaccess", "htaccess_root.template"):
                    continue
                arcname = rel if archive_prefix == "" else f"{archive_prefix}/{rel}"
                zf.write(item, arcname)
                count += 1
            return count

        n_public = add_tree(BE_ROOT / "public", "")
        print(f"  added {n_public} files from public/")

        n_internal = sum(add_tree(BE_ROOT / d, d) for d in INTERNAL_DIRS)
        print(f"  added {n_internal} files from {', '.join(INTERNAL_DIRS)}")

        zf.writestr(".htaccess", root_template.read_bytes())
        print("  added .htaccess (root web-root guard)")

        zf.writestr("public/.htaccess", (BE_ROOT / "public" / ".htaccess").read_bytes())
        print("  added public/.htaccess")

        for d in [*INTERNAL_DIRS, *OPTIONAL_GUARDED_DIRS]:
            zf.writestr(f"{d}/.htaccess", DENY_ALL_HTACCESS.encode("utf-8"))
        print(f"  added deny-all guards: {', '.join([*INTERNAL_DIRS, *OPTIONAL_GUARDED_DIRS])}")

    shutil.move(str(tmp_file), str(FINAL_FILE))

    print("\n=== 4. Verify archive contents ===")
    with zipfile.ZipFile(FINAL_FILE, "r") as zf:
        names = zf.namelist()
        name_set = set(names)

        check("archive is non-empty", len(names) > 0, str(len(names)))
        mtime = FINAL_FILE.stat().st_mtime
        check("archive was freshly written (mtime is now)", (time.time() - mtime) < 120)
        check("root .htaccess is present", ".htaccess" in name_set)
        check("index.php is at the archive root", "index.php" in name_set)
        check("public/.htaccess is present", "public/.htaccess" in name_set)

        for d in INTERNAL_DIRS:
            check(f"{d}/.htaccess deny-all guard is present", f"{d}/.htaccess" in name_set)
            check(f"{d}/ actually has PHP in it", any(n.startswith(f"{d}/") for n in names))

        check("no .env in the archive", not any(re.search(r"(^|/)\.env", n) for n in names))
        check("private Hostinger env template is NOT packaged", "hostinger.env.example" not in name_set)
        check("environment loader is packaged", "src/Utils/Environment.php" in name_set)
        check("the guard template is NOT shipped at the web root", "htaccess_root.template" not in name_set)
        check("no .git in the archive", not any("/.git/" in n for n in names))

        index_body = zf.read("index.php").decode("utf-8", errors="replace")
        missing_requires = []
        for rel in re.findall(r"require_once\s+\$appRoot\s*\.\s*'([^']+)'", index_body):
            rel_norm = rel.replace("\\", "/").lstrip("/")
            if rel_norm not in name_set:
                missing_requires.append(rel_norm)

        check(
            "every class index.php requires is present in the archive",
            len(missing_requires) == 0,
            ", ".join(missing_requires[:6]),
        )
        env_pos = index_body.find("\\App\\Utils\\Environment::load($appRoot)")
        cors_pos = index_body.find("CorsMiddleware::handle()")
        check(
            "the private environment loader is wired into the front controller",
            env_pos != -1 and cors_pos != -1 and env_pos < cors_pos,
        )
        check(".user.ini is packaged at the archive root", ".user.ini" in name_set)
        check("SafeFailure.php is packaged", "src/Controllers/SafeFailure.php" in name_set)
        check(
            "ArchiveExtractor.php is packaged (remediation 8.8)",
            "src/Services/ArchiveExtractor.php" in name_set,
        )
        check(
            "the package ships DatabaseExportService with the BackupController that uses it",
            "src/Services/DatabaseExportService.php" in name_set
            and "src/Controllers/BackupController.php" in name_set,
        )
        check(
            "the packaged index.php requires DatabaseExportService",
            "src/Services/DatabaseExportService.php" in name_set
            and "DatabaseExportService" in index_body,
        )

        restore_svc = zf.read("src/Services/AtomicRestoreService.php").decode("utf-8", errors="replace")
        check("DatabaseRestoreService is packaged", "src/Services/DatabaseRestoreService.php" in name_set)
        check(
            "the packaged index.php requires DatabaseRestoreService",
            "src/Services/DatabaseRestoreService.php" in name_set
            and "DatabaseRestoreService" in index_body,
        )
        check(
            "the packaged AtomicRestoreService calls the real restore, not a refusal",
            "src/Services/AtomicRestoreService.php" in name_set
            and "DatabaseRestoreService" in restore_svc
            and "restore_sql_endpoint" not in restore_svc,
        )

        # Stage 1 checks inside packaged archive
        check(
            "Stage 1 GET /backup/download/{uuid} route is packaged in index.php",
            "#^/backup/download/" in index_body,
        )
        jwt_mw = zf.read("src/Middleware/JwtAuthMiddleware.php").decode("utf-8", errors="replace")
        check(
            "Stage 1 general_secretariat_permissions loading is packaged in JwtAuthMiddleware.php",
            "general_secretariat_permissions" in jwt_mw,
        )
        extractor_src = zf.read("src/Services/ArchiveExtractor.php").decode("utf-8", errors="replace")
        check(
            "Stage 4 isSafeArchiveMember guard is packaged in ArchiveExtractor.php",
            "isSafeArchiveMember" in extractor_src,
        )
        storage_ctrl_src = zf.read("src/Controllers/StorageController.php").decode("utf-8", errors="replace")
        check(
            "Stage 5 upload role & permission hardening is packaged in StorageController.php",
            "PERMISSION_REQUIRED" in storage_ctrl_src and "'mp3' => 'MANAGE_LECTURES'" in storage_ctrl_src,
        )
        incoming_fn = restore_svc.split("private function incomingFiles", 1)[1].split("private function rollback", 1)[0]
        check(
            "Stage 5 AtomicRestoreService incomingFiles uses $f->isLink() without undefined $item",
            "$f->isLink()" in incoming_fn and "$item->" not in incoming_fn,
        )
        import_ctrl_src = zf.read("src/Controllers/ImportController.php").decode("utf-8", errors="replace")
        check(
            "Stage 5 ImportController passes raw array_values($batch) without double json_encode",
            "array_values($batch)" in import_ctrl_src and "json_encode($batch" not in import_ctrl_src,
        )

    guard = root_template.read_text(encoding="utf-8")
    deny_pos = guard.find('<FilesMatch "\\.php$">')
    grant_pos = guard.find('<Files "index.php">')
    check("root guard denies all PHP", deny_pos != -1)
    check("root guard re-grants index.php", grant_pos != -1)
    check(
        "the deny comes BEFORE the grant (ordering is load-bearing)",
        deny_pos != -1 and grant_pos != -1 and deny_pos < grant_pos,
    )

    print(f"\n  archive: {FINAL_FILE}")
    print(f"  size:    {FINAL_FILE.stat().st_size} bytes, {len(names)} entries")

    repo_deploy_dir = ROOT / "deploy-packages"
    if failed == 0:
        repo_deploy_dir.mkdir(parents=True, exist_ok=True)
        repo_zip = repo_deploy_dir / "HOSTINGER_PUBLIC_HTML_READY_v3.zip"
        shutil.copy2(FINAL_FILE, repo_zip)
        print(f"  deployed copy: {repo_zip}")

    print(f"\n=== SUMMARY ===\n{passed} passed, {failed} failed")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
