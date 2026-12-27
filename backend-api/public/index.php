<?php
// backend-api/public/index.php
// Front Controller & Router for Hostinger PHP Backend

// Resolve the application root.
//
// This file is uploaded FLATTENED into public_html/ on shared hosting, so
// __DIR__ IS public_html and dirname(__DIR__) would point at the account root
// *above* the app. The previous code therefore looked for vendor/ and src/ one
// level too high and every request died with VENDOR_MISSING / a fatal require
// failure. Probe the flattened layout first, then the repo layout used in dev
// (backend-api/public/index.php), so both work.
$appRoot = __DIR__;
if (!is_file($appRoot . '/vendor/autoload.php') && is_file(dirname(__DIR__) . '/vendor/autoload.php')) {
    $appRoot = dirname(__DIR__);
}

// Composer autoloader MUST come first: JwtAuthMiddleware needs Firebase\JWT\*.
// The manual require_once list below only covers first-party App\ classes, so
// without this line every authenticated route fatal-errors with
// "Class Firebase\JWT\JWT not found".
$autoload = $appRoot . '/vendor/autoload.php';
if (!file_exists($autoload)) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => false,
        'error' => [
            'code' => 'VENDOR_MISSING',
            'message' => 'مكتبات Composer غير مثبتة على السيرفر. شغّل: composer install --no-dev',
        ],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}
require_once $autoload;

define('ELKAROOZ_APP_ROOT', $appRoot);

// In the flattened Hostinger layout appRoot is public_html, so the default
// private env file is the sibling .env one directory above it. The loader also
// refuses any configured env path that resolves back inside DOCUMENT_ROOT.
require_once $appRoot . '/src/Utils/Environment.php';
\App\Utils\Environment::load($appRoot);

// AppRoot resolves config/ and storage/ correctly under BOTH the repo layout
// (backend-api/public/index.php) and the flattened public_html layout, so every
// class must use it instead of dirname(__DIR__, 2).
require_once $appRoot . '/src/Utils/AppRoot.php';
require_once $appRoot . '/src/Controllers/SafeFailure.php';
require_once $appRoot . '/src/Utils/Response.php';
require_once $appRoot . '/src/Utils/Security.php';
require_once $appRoot . '/src/Services/ResetAccessGate.php';
require_once $appRoot . '/src/Middleware/CorsMiddleware.php';
require_once $appRoot . '/src/Middleware/JwtAuthMiddleware.php';
require_once $appRoot . '/src/Middleware/RbacMiddleware.php';
require_once $appRoot . '/src/Middleware/GroupScopeMiddleware.php';
require_once $appRoot . '/src/Middleware/FileSecurityMiddleware.php';
require_once $appRoot . '/src/Services/SupabaseClient.php';
require_once $appRoot . '/src/Services/DatabaseExportService.php';
require_once $appRoot . '/src/Services/DatabaseRestoreService.php';
require_once $appRoot . '/src/Services/AuditLogService.php';
require_once $appRoot . '/src/Services/StorageBridgeService.php';
require_once $appRoot . '/src/Services/ZipEncryptionService.php';
require_once $appRoot . '/src/Services/ExcelParserService.php';
require_once $appRoot . '/src/Services/BibleEncyclopediaService.php';
require_once $appRoot . '/src/Services/GoogleDriveService.php';
require_once $appRoot . '/src/Services/GoogleAppsScriptBridgeService.php';
require_once $appRoot . '/src/Services/SupabaseAuthAdminClient.php';
require_once $appRoot . '/src/Services/SystemResetStorageService.php';
require_once $appRoot . '/src/Controllers/AuthController.php';
require_once $appRoot . '/src/Controllers/StorageController.php';
require_once $appRoot . '/src/Controllers/BackupController.php';
require_once $appRoot . '/src/Controllers/RestoreController.php';
require_once $appRoot . '/src/Controllers/ImportController.php';
require_once $appRoot . '/src/Controllers/ExportController.php';
require_once $appRoot . '/src/Controllers/BibleController.php';
require_once $appRoot . '/src/Controllers/SystemResetController.php';
require_once $appRoot . '/src/Database/MySQL.php';
require_once $appRoot . '/src/Auth/MySQLAuthService.php';
require_once $appRoot . '/src/Controllers/AuthApiController.php';
require_once $appRoot . '/src/Controllers/DataApiController.php';
require_once $appRoot . '/src/Controllers/RpcApiController.php';
require_once $appRoot . '/src/Middleware/RateLimitMiddleware.php';

use App\Middleware\CorsMiddleware;
use App\Middleware\RateLimitMiddleware;
use App\Utils\Response;

// Handle CORS Pre-flight and headers
CorsMiddleware::handle();

$requestUri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$requestMethod = $_SERVER['REQUEST_METHOD'];

// Strip base prefix if hosted under subdirectory /api/
$path = preg_replace('#^/api#', '', $requestUri);
$path = rtrim($path, '/');
if (empty($path)) $path = '/';

// A request-entry check alone does not drain a mutation that already passed it.
// Hold a shared lease for each mutating request until PHP exits; reset start takes
// the exclusive lease, waits for those requests, writes the persistent gate, and
// only then opens the database barrier. Reset endpoints are managed explicitly.
if (in_array($requestMethod, ['POST', 'PUT', 'PATCH', 'DELETE'], true)
    && !in_array($path, ['/system-reset/preview', '/system-reset/execute'], true)) {
    $requestGate = new \App\Services\ResetAccessGate(
        \App\Utils\AppRoot::path('storage/system_reset/auth-cutoff.json')
    );
    try {
        $mutationLease = $requestGate->acquireMutationLease();
        register_shutdown_function(static function () use ($requestGate, $mutationLease): void {
            $requestGate->releaseLease($mutationLease);
        });
        $resetState = $requestGate->readState();
        if ($resetState !== null && in_array($resetState['status'], ['IN_PROGRESS', 'PARTIAL'], true)) {
            Response::error('توجد عملية إعادة ضبط جارية؛ تم إيقاف طلب الكتابة.', 'RESET_IN_PROGRESS', 423);
        }
    } catch (\Throwable) {
        Response::error('تعذر التحقق من قفل الكتابة؛ تم رفض الطلب احترازيًا.', 'RESET_STATE_UNAVAILABLE', 503);
    }
}

// Router Dispatcher
try {
    if ($path === '/' || $path === '/health') {
        Response::success([
            'service' => 'EL KAROOZ School Hostinger PHP API',
            'status' => 'ONLINE',
            'version' => '2.0.0',
            'timestamp' => gmdate('Y-m-d\TH:i:s\Z')
        ], 'خادم الواجهة البرمجية يعمل بكفاءة');
    }

    // Auth verification
    elseif ($path === '/auth/verify' && $requestMethod === 'GET') {
        // Cheap but auth-adjacent: keep credential stuffing slow without punishing a
        // user who mistypes a few times. 30/min per IP.
        RateLimitMiddleware::check('auth', 30, 60);
        (new \App\Controllers\AuthController())->verifySession();
    }

    // Optional Self-Hosted DB/Auth API (disabled by default when using Supabase Cloud)
    elseif (getenv('ENABLE_SELF_HOSTED_DB_API') === 'true' && $path === '/auth/login' && $requestMethod === 'POST') {
        RateLimitMiddleware::check('auth_login', 15, 60);
        (new \App\Controllers\AuthApiController())->login();
    }
    elseif (getenv('ENABLE_SELF_HOSTED_DB_API') === 'true' && $path === '/auth/refresh' && $requestMethod === 'POST') {
        RateLimitMiddleware::check('auth_refresh', 30, 60);
        (new \App\Controllers\AuthApiController())->refresh();
    }
    elseif (getenv('ENABLE_SELF_HOSTED_DB_API') === 'true' && $path === '/auth/logout' && $requestMethod === 'POST') {
        (new \App\Controllers\AuthApiController())->logout();
    }
    elseif (getenv('ENABLE_SELF_HOSTED_DB_API') === 'true' && $path === '/auth/me' && $requestMethod === 'GET') {
        $claims = \App\Middleware\JwtAuthMiddleware::authenticate();
        (new \App\Controllers\AuthApiController())->me($claims);
    }
    elseif (getenv('ENABLE_SELF_HOSTED_DB_API') === 'true' && $path === '/auth/change-password' && $requestMethod === 'POST') {
        RateLimitMiddleware::check('auth_change_password', 10, 300);
        $claims = \App\Middleware\JwtAuthMiddleware::authenticate();
        (new \App\Controllers\AuthApiController())->changePassword($claims);
    }

    // Optional Native Data API (disabled by default when using Supabase Cloud)
    elseif (getenv('ENABLE_SELF_HOSTED_DB_API') === 'true' && preg_match('#^/data/([a-zA-Z0-9_]+)(?:/([a-zA-Z0-9_-]+))?$#', $path, $matches)) {
        $table = $matches[1];
        $id = $matches[2] ?? null;
        $claims = \App\Middleware\JwtAuthMiddleware::authenticate();
        RateLimitMiddleware::check('data_' . $table, 120, 60);
        (new \App\Controllers\DataApiController())->handle($table, $requestMethod, $claims, $id);
    }

    // Optional Native RPC API (disabled by default when using Supabase Cloud)
    elseif (getenv('ENABLE_SELF_HOSTED_DB_API') === 'true' && preg_match('#^/rpc/([a-zA-Z0-9_]+)$#', $path, $matches) && $requestMethod === 'POST') {
        $functionName = $matches[1];
        $claims = \App\Middleware\JwtAuthMiddleware::authenticate();
        RateLimitMiddleware::check('rpc_' . $functionName, 120, 60);
        (new \App\Controllers\RpcApiController())->handle($functionName, $claims);
    }

    // Storage File Management
    elseif ($path === '/storage/upload' && $requestMethod === 'POST') {
        // Uploads consume disk and bandwidth. 20/min leaves room for a real bulk job
        // while stopping a single client from filling the quota.
        RateLimitMiddleware::check('storage_upload', 20, 60);
        (new \App\Controllers\StorageController())->upload();
    }
    elseif ($path === '/storage/delete' && $requestMethod === 'POST') {
        // Separate bucket from upload so file cleanup does not consume upload quota.
        RateLimitMiddleware::check('storage_delete', 20, 60);
        (new \App\Controllers\StorageController())->delete();
    }
    elseif (preg_match('#^/storage/file/([a-zA-Z0-9_-]+)$#', $path, $matches) && $requestMethod === 'GET') {
        // Streaming and media retrieval: 120/min per IP to support multi-chunk audio seeking and image loading.
        RateLimitMiddleware::check('stream', 120, 60);
        (new \App\Controllers\StorageController())->getFile($matches[1]);
    }

    // Administrator-only reset API. The controller re-checks the live DB role,
    // recent auth_time, backup checksum, and storage inventory on every request.
    elseif ($path === '/system-reset/preview' && $requestMethod === 'POST') {
        RateLimitMiddleware::check('system_reset_preview', 10, 60);
        (new \App\Controllers\SystemResetController())->preview();
    }
    elseif ($path === '/system-reset/execute' && $requestMethod === 'POST') {
        RateLimitMiddleware::check('system_reset_execute', 20, 60);
        (new \App\Controllers\SystemResetController())->execute();
    }

    // Backup & Restore Management
    elseif ($path === '/backup/create' && $requestMethod === 'POST') {
        // A backup is a full database export. 5 per 5 minutes: enough to take a few
        // before an operation and one after, not enough to loop it.
        RateLimitMiddleware::check('backup_create', 5, 300);
        (new \App\Controllers\BackupController())->create();
    }
    elseif ($path === '/backup/list' && $requestMethod === 'GET') {
        // Listing is a cheap metadata read, and the UI polls it.
        RateLimitMiddleware::check('backup_list', 60, 60);
        (new \App\Controllers\BackupController())->list();
    }
    elseif (preg_match('#^/backup/download/([0-9a-fA-F-]{36})$#', $path, $matches) && $requestMethod === 'GET') {
        RateLimitMiddleware::check('backup_download', 10, 300);
        (new \App\Controllers\BackupController())->download($matches[1]);
    }
    // SRS 26: an archive must be validated BEFORE it is ever uploaded to storage,
    // otherwise a corrupt file consumes space and a later restore attempt finds it.
    elseif ($path === '/backup/validate-zip' && $requestMethod === 'POST') {
        // Unzips the uploaded archive, so it costs real CPU and memory.
        RateLimitMiddleware::check('backup_validate', 10, 60);
        (new \App\Controllers\BackupController())->validateZip();
    }
    elseif ($path === '/backup/delete' && $requestMethod === 'POST') {
        RateLimitMiddleware::check('backup_delete', 30, 60);
        (new \App\Controllers\BackupController())->delete();
    }
    elseif ($path === '/restore/preview' && $requestMethod === 'POST') {
        // Preview reads a whole archive. Tight, because it is a preview and not an
        // operation, and because it is the cheapest way to learn the file format.
        RateLimitMiddleware::check('restore_preview', 10, 300);
        (new \App\Controllers\RestoreController())->preview();
    }
    // SRS 25.4/25.5: the missing execute path. Atomic (safety backup + auto rollback).
    elseif ($path === '/restore/execute' && $requestMethod === 'POST') {
        // The most destructive route here: it rewrites the database. Two per ten
        // minutes is deliberately tight -- an operator retries once, not in a loop.
        RateLimitMiddleware::check('restore_execute', 2, 600);
        (new \App\Controllers\RestoreController())->execute();
    }

    // Bulk Import & Export
    elseif ($path === '/import/trainees' && $requestMethod === 'POST') {
        // Parses a spreadsheet and writes many rows per run.
        RateLimitMiddleware::check('import_trainees', 10, 300);
        (new \App\Controllers\ImportController())->importTrainees();
    }
    elseif ($path === '/import/history' && $requestMethod === 'GET') {
        RateLimitMiddleware::check('import_history', 60, 60);
        (new \App\Controllers\ImportController())->history();
    }
    elseif ($path === '/export/data' && $requestMethod === 'GET') {
        // Dumps the whole database in one response. Expensive and highly compressible
        // by an attacker, so it gets one of the smallest budgets.
        RateLimitMiddleware::check('export', 5, 300);
        (new \App\Controllers\ExportController())->exportData();
    }

    // Bible Encyclopedia Endpoints
    elseif ($path === '/bible/manifest' && $requestMethod === 'GET') {
        RateLimitMiddleware::check('bible_read', 120, 60);
        (new \App\Controllers\BibleController())->manifest();
    }
    elseif ($path === '/bible/sections' && $requestMethod === 'GET') {
        RateLimitMiddleware::check('bible_read', 120, 60);
        (new \App\Controllers\BibleController())->sections();
    }
    elseif ($path === '/bible/section-articles' && $requestMethod === 'GET') {
        RateLimitMiddleware::check('bible_read', 120, 60);
        (new \App\Controllers\BibleController())->sectionArticles();
    }
    elseif ($path === '/bible/tree' && $requestMethod === 'GET') {
        RateLimitMiddleware::check('bible_read', 120, 60);
        (new \App\Controllers\BibleController())->sections();
    }
    elseif ($path === '/bible/article' && $requestMethod === 'GET') {
        RateLimitMiddleware::check('bible_read', 180, 60);
        (new \App\Controllers\BibleController())->article();
    }
    elseif ($path === '/bible/search' && $requestMethod === 'GET') {
        RateLimitMiddleware::check('bible_search', 120, 60);
        (new \App\Controllers\BibleController())->search();
    }
    elseif ($path === '/bible/stats' && $requestMethod === 'GET') {
        RateLimitMiddleware::check('bible_read', 120, 60);
        (new \App\Controllers\BibleController())->stats();
    }

    else {
        Response::error("المسار غير موجود ({$requestMethod} {$path})", 'ROUTE_NOT_FOUND', 404);
    }
} catch (\Throwable $e) {
    // The message goes to the server log, not to the caller.
    //
    // getMessage() is written for a developer looking at a stack trace. Returned to an
    // HTTP client it discloses whatever the failure happened to contain: a Supabase
    // URL and key from a config typo, a filesystem path from a failed include, a SQL
    // fragment, or -- if the throw came from a wrapped third-party call -- the remote
    // service's own error text. It also turns every failure into a stable fingerprint
    // an attacker can use to map the application's internals.
    //
    // The client gets a generic message plus a correlation id. The id is what makes
    // support possible: it appears in the response and in the log line, so a report of
    // "it failed, here is the id" can be matched to the real cause without exposing it.
    $errorId = substr(bin2hex(random_bytes(8)), 0, 16);

    error_log(sprintf(
        '[EL KAROOZ] %s unhandled in %s %s [ref=%s] %s in %s:%d',
        $errorId,
        $_SERVER['REQUEST_METHOD'] ?? '-',
        $path ?? '-',
        $errorId,
        $e->getMessage(),
        $e->getFile(),
        $e->getLine()
    ));

    Response::error(
        'حدث خطأ غير متوقع في الخادم. يرجى المحاولة لاحقاً أو التواصل مع الدعم مع ذكر رمز الخطأ: ' . $errorId,
        'INTERNAL_SERVER_ERROR',
        500
    );
}
