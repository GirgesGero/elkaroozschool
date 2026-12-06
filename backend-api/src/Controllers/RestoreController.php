<?php
namespace App\Controllers;

use App\Middleware\JwtAuthMiddleware;
use App\Middleware\RbacMiddleware;
use App\Services\ZipEncryptionService;
use App\Services\BackupArchiveInspector;
use App\Services\AuditLogService;
use App\Utils\FsHelper;
use App\Utils\Response;

/**
 * Restore endpoints (SRS 25).
 *
 * Only the current system administrator may execute backups and restores.
 * method authenticates and authorises BEFORE touching the uploaded file — a denied
 * request must never make the server decrypt anything.
 */
class RestoreController {
    use SafeFailure;

    /**
     * POST /api/restore/preview — SRS 25.2 / 25.3.
     */
    public function preview(): void {
        $user = JwtAuthMiddleware::authenticate();
        RbacMiddleware::requireSystemAdmin($user);

        if (!isset($_FILES['backup_zip'])) {
            Response::error('يرجى اختيار ملف النسخة الاحتياطية', 'FILE_REQUIRED', 400);
        }
        $archiveFile = $_FILES['backup_zip'];
        if (($archiveFile['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) {
            Response::error('فشل رفع ملف النسخة الاحتياطية', 'UPLOAD_FAILED', 400);
        }
        $maxArchiveBytes = 2048 * 1024 * 1024;
        if ((int)($archiveFile['size'] ?? 0) <= 0 || (int)($archiveFile['size'] ?? 0) > $maxArchiveBytes) {
            Response::error('حجم ملف النسخة الاحتياطية يتجاوز الحد المسموح', 'ARCHIVE_TOO_LARGE', 413);
        }

        $password = $_POST['encryption_password'] ?? '';
        if (empty($password)) {
            Response::error('يرجى إدخال كلمة مرور فك التشفير', 'PASSWORD_REQUIRED', 400);
        }

        $extractDir = FsHelper::createPrivateStagingDir('elkarooz_preview_');

        try {
            ZipEncryptionService::extractEncryptedZip($_FILES['backup_zip']['tmp_name'], $extractDir, $password);

            $inspection = BackupArchiveInspector::inspect($extractDir);

            // SRS 25.2.5: never let a failed archive proceed. Report ALL failures,
            // not just the first, so the operator can fix the archive in one pass.
            if (!$inspection['valid']) {
                Response::error(
                    'فشل الفحص المسبق للاستعادة. لم يتم تعديل النظام.',
                    'PRE_RESTORE_VALIDATION_FAILED',
                    422,
                    ['checks' => $inspection['checks']]
                );
            }

            Response::success([
                'valid'    => true,
                'checks'   => $inspection['checks'],
                'manifest' => $inspection['manifest'],
                'summary'  => $inspection['summary'],
                'available_restore_modes' => [
                    'FILES_ONLY'    => (bool) $inspection['summary']['includes_files'],
                    'DATABASE_ONLY' => (bool) $inspection['summary']['includes_database'],
                    'FULL_SYSTEM'   => (bool) ($inspection['summary']['includes_files']
                                              || $inspection['summary']['includes_database']),
                ],
                // Stated explicitly so the operator can see, before confirming,
                // that MERGE only writes archived rows and TRUNCATE also deletes
                // rows created since the backup was taken.
                'truncate_options' => [
                    'MERGE'    => 'كتابة صفوف النسخة فقط — لا يحذف أي صف',
                    'TRUNCATE' => 'الجداول تصبح مطابقة للنسخة تماماً — يحذف ما أُضيف بعد النسخة',
                ],
                'default_truncate_mode' => 'MERGE',
            ], 'معاينة النسخة الاحتياطية جاهزة للتأكيد');
        } catch (\Exception $e) {
            AuditLogService::log(
                $user['user_id'],
                $user['claims']['user_metadata']['full_name'] ?? 'إدارة',
                $user['role'],
                'RESTORE_DECRYPT_OR_VALIDATION_FAILED',
                'storage',
                null,
                null,
                ['stage' => 'preview']
            );
            $this->refuse($e, 'RESTORE_PREVIEW_FAILED', 400);
        } finally {
            // The decrypted plaintext must not outlive the request. The previous
            // implementation unlinked one file then rmdir'd a directory still full of
            // extracted content: the rmdir failed silently and left decrypted backup
            // contents in the system temp directory.
            FsHelper::removeDirectoryQuietly($extractDir);
        }
    }

    /**
     * POST /api/restore/execute — SRS 25.1 / 25.4 / 25.5.
     *
     * Runs through AtomicRestoreService, which stages a safety backup before
     * touching anything and rolls back automatically on any failure.
     */
    public function execute(): void {
        $user = JwtAuthMiddleware::authenticate();
        RbacMiddleware::requireSystemAdmin($user);

        if (!isset($_FILES['backup_zip'])) {
            Response::error('يرجى اختيار ملف النسخة الاحتياطية', 'FILE_REQUIRED', 400);
        }
        $archiveFile = $_FILES['backup_zip'];
        if (($archiveFile['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) {
            Response::error('فشل رفع ملف النسخة الاحتياطية', 'UPLOAD_FAILED', 400);
        }
        $maxArchiveBytes = 2048 * 1024 * 1024;
        if ((int)($archiveFile['size'] ?? 0) <= 0 || (int)($archiveFile['size'] ?? 0) > $maxArchiveBytes) {
            Response::error('حجم ملف النسخة الاحتياطية يتجاوز الحد المسموح', 'ARCHIVE_TOO_LARGE', 413);
        }

        $password = $_POST['encryption_password'] ?? '';
        if (empty($password)) {
            Response::error('يرجى إدخال كلمة مرور فك التشفير', 'PASSWORD_REQUIRED', 400);
        }

        $mode = $_POST['restore_mode'] ?? 'FULL_SYSTEM';
        $allowedModes = ['DATABASE_ONLY', 'FILES_ONLY', 'FULL_SYSTEM'];
        if (!in_array($mode, $allowedModes, true)) {
            Response::error('نمط الاستعادة غير مدعوم', 'INVALID_RESTORE_MODE', 400, ['allowed' => $allowedModes]);
        }

        // SRS 25.3 requires explicit confirmation before execution.
        if (($_POST['confirm_restore'] ?? '') !== 'YES') {
            Response::error(
                'يجب تأكيد الاستعادة صراحةً (confirm_restore=YES) قبل التنفيذ',
                'CONFIRMATION_REQUIRED',
                400
            );
        }

        $extractDir = FsHelper::createPrivateStagingDir('elkarooz_restore_');

        try {
            ZipEncryptionService::extractEncryptedZip($_FILES['backup_zip']['tmp_name'], $extractDir, $password);

            // merge vs truncate is a destructive difference, so it is never
            // inferred. Default is merge (archived rows only); a true truncate
            // restore has to be asked for explicitly.
            $truncate = ($_POST['truncate_mode'] ?? 'MERGE') === 'TRUNCATE';

            $result = (new \App\Services\AtomicRestoreService())
                ->execute($extractDir, [
                    'restore_mode'  => $mode,
                    'truncate_mode' => $truncate,
                ], $user);

            AuditLogService::log(
                $user['user_id'],
                $user['claims']['user_metadata']['full_name'] ?? 'إدارة',
                $user['role'],
                'RESTORE_EXECUTE',
                'storage',
                null,
                null,
                ['mode' => $mode, 'safety_backup' => $result['safety_backup'] ?? null]
            );

            Response::success($result, 'تم تنفيذ الاستعادة الذرية بنجاح');
        } catch (\App\Services\RestoreFailedException $e) {
            AuditLogService::log(
                $user['user_id'],
                $user['claims']['user_metadata']['full_name'] ?? 'إدارة',
                $user['role'],
                'RESTORE_FAILED_ROLLED_BACK',
                'storage',
                null,
                null,
                ['mode' => $mode, 'rolled_back' => true]
            );

            Response::error(
                'فشلت الاستعادة وتم التراجع تلقائياً. النظام في حالته السابقة.',
                'RESTORE_FAILED_ROLLED_BACK',
                500,
                [
                    // reason / rollback_error are deliberately NOT forwarded: the
                    // exception text carries server paths. The audit log already holds
                    // it under this same event, keyed by user and timestamp.
                    'rolled_back'    => true,
                    'safety_backup'  => $e->safetyBackup,
                ]
            );
        } catch (\Exception $e) {
            AuditLogService::log(
                $user['user_id'],
                $user['claims']['user_metadata']['full_name'] ?? 'إدارة',
                $user['role'],
                'RESTORE_DECRYPT_OR_VALIDATION_FAILED',
                'storage',
                null,
                null,
                ['stage' => 'execute', 'mode' => $mode]
            );
            $this->refuse($e, 'RESTORE_FAILED', 400);
        } finally {
            FsHelper::removeDirectoryQuietly($extractDir);
        }
    }

}
