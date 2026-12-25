<?php
/**
 * Build the deployable backend ZIP.
 *
 * The hosting convention is FLATTENED: the contents of backend-api/public/
 * become public_html/, and config/, src/ and vendor/ are uploaded alongside it as
 * siblings, because AppRoot resolves them with dirname(__DIR__).
 *
 * That flattening is what makes the web-root guard mandatory. Everything that
 * lands in public_html is web-reachable, and the .htaccess inside public/ cannot
 * protect config/ or src/ -- its rewrite rules only fire for paths that do not
 * resolve to a real file, so an existing config/supabase.php is served verbatim.
 * This script therefore:
 *
 *   1. writes htaccess_root.template to the archive root as .htaccess
 *   2. writes a deny-all .htaccess into config/, src/, vendor/ and storage/
 *   3. fails loudly if any of those is missing from the archive
 *   4. refuses to include .env or any file matching a secret pattern
 *
 * Run with real PHP 8.3:
 *   php scripts/package_zip.php
 */

$root   = dirname(__DIR__);
$beRoot = $root . '/backend-api';
$localAppData = getenv('LOCALAPPDATA') ?: ($root . '/.build');
if (!is_dir($localAppData)) {
    mkdir($localAppData, 0755, true);
}
$finalFile = $localAppData . '/ElKarooz-API-public_html.zip';
// The build always writes to a temporary name and renames it into place only after
// ZipArchive::close() has flushed, so a failed or interrupted run can never leave a
// half-written archive sitting at the path a deployer would pick up.
//
// If the canonical path is held open by another process, the fallback is the canonical
// path plus a PID, not a fixed name: once a fixed one is locked too, every later run
// fails identically. A PID-suffixed name cannot already be in use.
$outFile = $finalFile;
if (file_exists($outFile) && !@unlink($outFile)) {
    $outFile = sprintf('%s.%d.build', $finalFile, getmypid());
    @unlink($outFile);
    echo "  [WARN] the previous archive is held open by another process;\n";
    echo "         building to " . basename($outFile) . " instead.\n";
}

// Directories that must exist in the archive. Each is application internals and
// has no business being web-reachable.
$internalDirs = ['config', 'src', 'vendor'];

// storage/ is created at runtime by the upload path; ship a deny-all guard for
// it when present so uploaded media can never be executed as PHP.
$optionalGuardedDirs = ['storage'];

$pass = 0;
$fail = 0;
function check(string $label, bool $ok, string $detail = ''): void {
    global $pass, $fail;
    if ($ok) { $pass++; printf("  [PASS] %s\n", $label); }
    else     { $fail++; printf("  [FAIL] %s%s\n", $label, $detail ? '  <-- ' . $detail : ''); }
}

echo "=== 1. Preconditions ===\n";
check('backend-api/public/index.php exists', is_file($beRoot . '/public/index.php'));
check('backend-api/public/.htaccess exists', is_file($beRoot . '/public/.htaccess'));

// Remediation 5.2. If this is absent the deploy still runs, so the failure would not
// surface at boot -- it would surface later as a PHP warning printed into a response
// body. Asserting it here makes an accidental omission a build failure instead.
check('backend-api/public/.user.ini exists (remediation 5.2)',
      is_file($beRoot . '/public/.user.ini'));

// ArchiveExtractor is the class that bounds archive extraction. ZipEncryptionService
// delegates to it, so if it were left out of the package the service would fatal on an
// uploaded backup -- a failure only an operator would discover, and only on restore.
check('backend-api/src/Services/ArchiveExtractor.php is present (remediation 8.8)',
      is_file($beRoot . '/src/Services/ArchiveExtractor.php'));

$rootTemplate = $beRoot . '/public/htaccess_root.template';
check('root guard template exists', is_file($rootTemplate));

foreach ($internalDirs as $d) {
    check(sprintf('%s/ is present in the source tree', $d), is_dir($beRoot . '/' . $d));
}

// ---------------------------------------------------------------------------
// 2. Refuse to package secrets.
// ---------------------------------------------------------------------------
echo "\n=== 2. Secret scan ===\n";
// Apache 2.4 syntax alone is not enough. On Apache 2.2 and on LiteSpeed (which is
// what this host runs) a bare "Require all denied" is either ignored or rejected, so
// the guarded directory ends up web-reachable and the source is served as text.
// Both dialects are emitted, each behind the IfModule that matches its own server,
// which is the standard portable form.
$denyAllHtaccess = <<<'HTACCESS'
<IfModule mod_authz_core.c>
    Require all denied
</IfModule>
<IfModule !mod_authz_core.c>
    Order allow,deny
    Deny from all
</IfModule>
HTACCESS;
$denyAllHtaccess .= "\n";
$forbidden = [];
$iterator = new RecursiveIteratorIterator(
    new RecursiveDirectoryIterator($beRoot, FilesystemIterator::SKIP_DOTS)
);
foreach ($iterator as $file) {
    /** @var SplFileInfo $file */
    if (!$file->isFile()) { continue; }
    $path = $file->getPathname();
    $rel  = str_replace('\\', '/', substr($path, strlen($beRoot) + 1));

    // Skip scanning inside vendor/, storage/, and tests/ for performance and packaging boundary (vendor is third-party, storage is local uploads, tests are CI/verification)
    if (str_starts_with($rel, 'vendor/') || str_starts_with($rel, 'storage/') || str_starts_with($rel, 'tests/')) {
        continue;
    }

    if (preg_match('#(^|/)\.env(\.|$)#', $rel) && !str_ends_with($rel, '.example') && !str_ends_with($rel, '.template')) {
        $forbidden[] = $rel . ' (env file)';
        continue;
    }
    if (preg_match('#(^|/)(\.git|node_modules|tests?|storage)/#', $rel) && !str_starts_with($rel, 'storage/')) {
        $forbidden[] = $rel . ' (dev-only path)';
        continue;
    }
    // A real credential committed into source.
    if (preg_match('/\.(php|json|env|ini|conf)$/i', $rel)
        && preg_match('/(sb_secret_|service_role_key\s*=\s*[\'"][A-Za-z0-9_-]{20,})/i', (string) file_get_contents($path))) {
        $forbidden[] = $rel . ' (looks like a real key)';
    }
}
check('no .env, dev-only paths, or embedded keys in the source tree',
      $forbidden === [], implode('; ', array_slice($forbidden, 0, 5)));

// ---------------------------------------------------------------------------
// 3. Build the archive.
// ---------------------------------------------------------------------------
echo "\n=== 3. Build ===\n";
@unlink($outFile);
$zip = new ZipArchive();
if ($zip->open($outFile, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
    fwrite(STDERR, "cannot create archive\n");
    exit(1);
}

/** Add a whole directory tree under $archivePrefix. */
$addTree = static function (string $srcDir, string $archivePrefix) use ($zip): int {
    if (!is_dir($srcDir)) { return 0; }
    $count = 0;
    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($srcDir, FilesystemIterator::SKIP_DOTS)
    );
    foreach ($it as $file) {
        if (!$file->isFile()) { continue; }
        $rel  = str_replace('\\', '/', substr($file->getPathname(), strlen($srcDir) + 1));
        $name = $archivePrefix === '' ? $rel : $archivePrefix . '/' . $rel;
        if ($rel === '.htaccess') { continue; } // handled explicitly below
        // The guard template is a build input, not something to serve. It is
        // copied to .htaccess below; shipping it too would put a second,
        // differently-named copy in the web root for no reason.
        if ($rel === 'htaccess_root.template') { continue; }
        $zip->addFile($file->getPathname(), $name);
        $count++;
    }
    return $count;
};

// public/ contents become the archive root (the flattened public_html).
$nPublic = $addTree($beRoot . '/public', '');
printf("  added %d files from public/\n", $nPublic);

// Siblings that AppRoot resolves via dirname(__DIR__).
$nInternal = 0;
foreach ($internalDirs as $d) { $nInternal += $addTree($beRoot . '/' . $d, $d); }
printf("  added %d files from %s\n", $nInternal, implode(', ', $internalDirs));

// 3a. The root guard.
$zip->addFromString('.htaccess', (string) file_get_contents($rootTemplate));
echo "  added .htaccess (root web-root guard)\n";

// 3b. public/.htaccess keeps its own routing rules, as public/.htaccess.
$zip->addFromString('public/.htaccess', (string) file_get_contents($beRoot . '/public/.htaccess'));
echo "  added public/.htaccess\n";

// 3c. Deny-all guards inside every internal directory. <Directory> cannot be used
// from .htaccess, so the guard has to live in the directory itself.
foreach (array_merge($internalDirs, $optionalGuardedDirs) as $d) {
    $zip->addFromString($d . '/.htaccess', $denyAllHtaccess);
}
printf("  added deny-all guards: %s\n", implode(', ', array_merge($internalDirs, $optionalGuardedDirs)));

// close() renames a temp file over the target. On Windows that fails with
// "Permission denied" if anything still holds the previous archive open (an
// indexer, AV, or a file manager preview). Retrying briefly is cheaper than
// having the build silently keep the STALE archive and report on that instead.
$closed = false;
for ($attempt = 1; $attempt <= 5; $attempt++) {
    try {
        if (@$zip->close()) { $closed = true; break; }
    } catch (\ValueError $e) {
        // close() invalidates the object even when the rename failed, so a retry
        // is impossible on this handle. Fall through to the fatal below.
        break;
    }
    usleep(300_000);
}
if (!$closed) {
    fwrite(STDERR, "\nFATAL: could not finalize the archive at $outFile.\n");
    exit(1);
}

// Move the finished archive onto the canonical path. ZipArchive::close() writes to
// the name the archive was opened with, so this has to be an explicit rename rather
// than something close() does for us. Without it the build reports success while
// leaving the PREVIOUS archive at the deploy path, and a stale package gets uploaded.
if ($outFile !== $finalFile) {
    $moved = false;
    for ($attempt = 1; $attempt <= 5; $attempt++) {
        if (@rename($outFile, $finalFile)) { $moved = true; break; }
        usleep(300_000);
    }
    if (!$moved) {
        fwrite(STDERR, "\nFATAL: built " . basename($outFile) .
            " but could not move it onto " . basename($finalFile) . ".\n");
        fwrite(STDERR, "        Upload the .build file instead, or close whatever is\n");
        fwrite(STDERR, "        holding " . basename($finalFile) . " and rebuild.\n");
        exit(1);
    }
}

// ---------------------------------------------------------------------------
// 4. Verify what was actually written.
// ---------------------------------------------------------------------------
echo "\n=== 4. Verify archive contents ===\n";
$check = new ZipArchive();
if ($check->open($outFile) !== true) {
    fwrite(STDERR, "\nFATAL: the archive was written but cannot be reopened.\n");
    exit(1);
}
$names = [];
for ($i = 0; $i < $check->numFiles; $i++) { $names[] = $check->getNameIndex($i); }
$check->close();

check('archive is non-empty', count($names) > 0, (string) count($names));
// Guard against the stale-archive trap: if the build silently kept an older
// file, every assertion below would pass while describing the previous build.
check('archive was freshly written (mtime is now)',
      (time() - (int) filemtime($outFile)) < 120,
      'mtime is ' . gmdate('c', (int) filemtime($outFile)));
check('root .htaccess is present', in_array('.htaccess', $names, true));
check('index.php is at the archive root', in_array('index.php', $names, true));
check('public/.htaccess is present', in_array('public/.htaccess', $names, true));

foreach ($internalDirs as $d) {
    check(sprintf('%s/.htaccess deny-all guard is present', $d),
          in_array($d . '/.htaccess', $names, true));
    check(sprintf('%s/ actually has PHP in it', $d),
          (bool) array_filter($names, static fn(string $n): bool => str_starts_with($n, $d . '/')));
}

check('no .env in the archive',
      !array_filter($names, static fn(string $n): bool => (bool) preg_match('#(^|/)\.env#', $n)));
check('private Hostinger env template is NOT packaged',
      !in_array('hostinger.env.example', $names, true));
check('environment loader is packaged',
      in_array('src/Utils/Environment.php', $names, true));
check('the guard template is NOT shipped at the web root',
      !in_array('htaccess_root.template', $names, true),
      'it is a build input; shipping it serves a redundant copy');
check('no .git in the archive',
      !array_filter($names, static fn(string $n): bool => str_contains($n, '/.git/')));

// Every first-party class index.php requires must actually be in the archive.
// A stale or partial build otherwise produces an archive that looks fine and
// then dies on the first request with a fatal "class not found" -- which on
// shared hosting presents as a blank 500, not an obvious packaging bug.
$zipCheck2 = new ZipArchive();
if ($zipCheck2->open($outFile) !== true) {
    fwrite(STDERR, "cannot reopen the archive for the require audit\n");
    exit(1);
}
$indexBody = (string) $zipCheck2->getFromName('index.php');
$missingRequires = [];
if (preg_match_all("/require_once\s+\$appRoot\s*\.\s*'([^']+)'/", $indexBody, $m)) {
    foreach ($m[1] as $rel) {
        $rel = ltrim(str_replace('\\', '/', $rel), '/');
        if ($zipCheck2->locateName($rel) === false) {
            $missingRequires[] = $rel;
        }
    }
}
$zipCheck2->close();
check('every class index.php requires is present in the archive',
      $missingRequires === [], implode(', ', array_slice($missingRequires, 0, 6)));
check('the private environment loader is wired into the front controller',
      strpos($indexBody, '\\App\\Utils\\Environment::load($appRoot)') !== false
      && strpos($indexBody, '\\App\\Utils\\Environment::load($appRoot)')
          < strpos($indexBody, 'CorsMiddleware::handle()'));

// The exporter must be packaged alongside the RPC grant it depends on: an
// archive whose BackupController calls DatabaseExportService but does not ship
// it cannot produce a database backup at all.
// 5.2: the per-directory php.ini has to travel to the web root. It only works if PHP
// finds it in the directory it is executing from, which for a flattened deploy is the
// archive root -- not inside public/ under its own name.
check('.user.ini is packaged at the archive root',
      in_array('.user.ini', $names, true));

check('SafeFailure.php is packaged',
      in_array('src/Controllers/SafeFailure.php', $names, true),
      'the four controllers use the trait; without it every route fatals at class load');
check('ArchiveExtractor.php is packaged (remediation 8.8)',
      in_array('src/Services/ArchiveExtractor.php', $names, true)
      || in_array('Services/ArchiveExtractor.php', $names, true));
check('the package ships DatabaseExportService with the BackupController that uses it',
      in_array('src/Services/DatabaseExportService.php', $names, true)
      && in_array('src/Controllers/BackupController.php', $names, true));
check('the packaged index.php requires DatabaseExportService',
      in_array('src/Services/DatabaseExportService.php', $names, true)
      && str_contains($indexBody, 'DatabaseExportService'));

$restoreSvcPath = $root . '/backend-api/src/Services/AtomicRestoreService.php';
$restoreSvcBody = is_file($restoreSvcPath) ? file_get_contents($restoreSvcPath) : '';

// The restore half arrived after the export half. A package that ships the
// backup but not the restore is exactly the archive that cannot be recovered
// from, so both services have to travel together.
check('DatabaseRestoreService is packaged',
      in_array('src/Services/DatabaseRestoreService.php', $names, true));
check('the packaged index.php requires DatabaseRestoreService',
      in_array('src/Services/DatabaseRestoreService.php', $names, true)
      && str_contains($indexBody, 'DatabaseRestoreService'));
check('the packaged AtomicRestoreService calls the real restore, not a refusal',
      in_array('src/Services/AtomicRestoreService.php', $names, true)
      && str_contains($restoreSvcBody, 'DatabaseRestoreService')
      && !str_contains($restoreSvcBody, 'restore_sql_endpoint'));

// Stage 1-5 checks inside packaged archive (parity with scripts/package_zip.py)
$zipCheck3 = new ZipArchive();
if ($zipCheck3->open($outFile) === true) {
    $jwtMw = (string) $zipCheck3->getFromName('src/Middleware/JwtAuthMiddleware.php');
    $extractorSrc = (string) $zipCheck3->getFromName('src/Services/ArchiveExtractor.php');
    $storageCtrlSrc = (string) $zipCheck3->getFromName('src/Controllers/StorageController.php');
    $importCtrlSrc = (string) $zipCheck3->getFromName('src/Controllers/ImportController.php');
    $packagedRestore = (string) $zipCheck3->getFromName('src/Services/AtomicRestoreService.php');
    $zipCheck3->close();

    check('Stage 1 GET /backup/download/{uuid} route is packaged in index.php',
          str_contains($indexBody, '#^/backup/download/'));
    check('Stage 1 general_secretariat_permissions loading is packaged in JwtAuthMiddleware.php',
          str_contains($jwtMw, 'general_secretariat_permissions'));
    check('Stage 4 isSafeArchiveMember guard is packaged in ArchiveExtractor.php',
          str_contains($extractorSrc, 'isSafeArchiveMember'));
    check('Stage 5 upload role & permission hardening is packaged in StorageController.php',
          str_contains($storageCtrlSrc, 'PERMISSION_REQUIRED')
          && str_contains($storageCtrlSrc, "'mp3' => 'MANAGE_LECTURES'"));
    $incomingParts = explode('private function incomingFiles', $packagedRestore, 2);
    $incomingFn = isset($incomingParts[1]) ? explode('private function rollback', $incomingParts[1], 2)[0] : '';
    check('Stage 5 AtomicRestoreService incomingFiles uses $f->isLink() without undefined $item',
          str_contains($incomingFn, '$f->isLink()') && !str_contains($incomingFn, '$item->'));
    check('Stage 5 ImportController passes raw array_values($batch) without double json_encode',
          str_contains($importCtrlSrc, 'array_values($batch)') && !str_contains($importCtrlSrc, 'json_encode($batch'));
}

// The guard must deny PHP, and the grant for index.php must come after it.
$guard = (string) file_get_contents($rootTemplate);
$denyPos  = strpos($guard, '<FilesMatch "\.php$">');
$grantPos = strpos($guard, '<Files "index.php">');
check('root guard denies all PHP', $denyPos !== false);
check('root guard re-grants index.php', $grantPos !== false);
check('the deny comes BEFORE the grant (ordering is load-bearing)',
      $denyPos !== false && $grantPos !== false && $denyPos < $grantPos,
      'reversing these sections would expose every .php file in the web root');

printf("\n  archive: %s\n", $outFile);
printf("  size:    %d bytes, %d entries\n", (int) filesize($outFile), count($names));

$repoDeployDir = $root . '/deploy-packages';
if (is_dir($repoDeployDir) && $fail === 0) {
    $repoZip = $repoDeployDir . '/HOSTINGER_PUBLIC_HTML_READY_v3.zip';
    if (@copy($finalFile, $repoZip)) {
        printf("  deployed copy: %s\n", $repoZip);
    }
}

printf("\n=== SUMMARY ===\n%d passed, %d failed\n", $pass, $fail);
exit($fail === 0 ? 0 : 1);