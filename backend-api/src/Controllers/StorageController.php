<?php
namespace App\Controllers;

use App\Middleware\JwtAuthMiddleware;
use App\Middleware\RbacMiddleware;
use App\Middleware\GroupScopeMiddleware;
use App\Middleware\FileSecurityMiddleware;
use App\Services\StorageBridgeService;
use App\Services\AuditLogService;
use App\Utils\Response;

class StorageController {
    use SafeFailure;

    public function upload(): void {
        $user = JwtAuthMiddleware::authenticate();
        RbacMiddleware::requireRoles($user, ['admin', 'supervisor', 'servant', 'secretariat']);

        if (!isset($_FILES['file'])) {
            Response::error('يرجى اختيار ملف لرفعه', 'NO_FILE_PROVIDED', 400);
        }

        // Allowlist, not a denylist. Anything not listed falls through to the
        // gallery branch below, where an attacker-chosen folder_type is
        // interpolated into the destination path.
        $ALLOWED_FOLDERS = ['curriculum', 'lectures', 'books', 'research', 'mp3',
                            'users', 'feed', 'general', 'gallery'];
        $folderType = $_POST['folder_type'] ?? 'general';
        if (!in_array($folderType, $ALLOWED_FOLDERS, true)) {
            Response::error('نوع المجلد غير صالح', 'INVALID_FOLDER_TYPE', 400);
        }
        $groupId = isset($_POST['group_id']) ? (int)$_POST['group_id'] : (int)($user['group_id'] ?? 1);

        // Every folder type lives inside a group, so group scope is enforced
        // unconditionally. Previously only the "academic" list was checked,
        // which let a group-1 servant write into gallery/ and users/ for any
        // group — a real cross-group write, not just a hidden UI element.
        $crossGroupPermissionMap = [
            'curriculum' => 'MANAGE_CURRICULUM',
            'lectures' => 'MANAGE_LECTURES',
            'mp3' => 'MANAGE_LECTURES',
            'books' => 'MANAGE_BOOKS',
            'research' => 'MANAGE_BOOKS',
        ];
        GroupScopeMiddleware::enforceGroupScope(
            $user,
            $groupId,
            $crossGroupPermissionMap[$folderType] ?? null
        );

        // Enforce domain-level delegated permission for academic uploads even within own group.
        if (($user['role'] ?? 'trainee') !== 'admin' && isset($crossGroupPermissionMap[$folderType])) {
            $requiredPerm = $crossGroupPermissionMap[$folderType];
            $servantPerms = $user['servant_permissions'] ?? ($user['claims']['app_metadata']['servant_permissions'] ?? []);
            $hasServantPerm = is_array($servantPerms) && in_array($requiredPerm, $servantPerms, true);
            $hasGeneralPerm = GroupScopeMiddleware::hasGeneralSecretariatPermission($user, $requiredPerm);
            $isSecretariatAllowed = ($user['role'] ?? '') === 'secretariat'
                && in_array($folderType, ['curriculum', 'lectures', 'mp3'], true);

            if (!$hasServantPerm && !$hasGeneralPerm && !$isSecretariatAllowed) {
                Response::error('ممنوع: هذا المجلد يتطلب تفويضاً أكاديمياً خاصاً', 'PERMISSION_REQUIRED', 403);
            }
        }

        if (in_array($folderType, ['curriculum', 'lectures', 'books', 'research', 'mp3'], true)) {
            $targetSubDir = "academic/group_{$groupId}/{$folderType}";
        } elseif ($folderType === 'users') {
            // Same reason: user_role is interpolated into the path.
            $ALLOWED_USER_ROLES = ['trainees', 'servants', 'secretariat', 'admins'];
            $userRole = $_POST['user_role'] ?? 'trainees';
            if (!in_array($userRole, $ALLOWED_USER_ROLES, true)) {
                Response::error('نوع المستخدم غير صالح', 'INVALID_USER_ROLE', 400);
            }
            if ($userRole === 'admins' && ($user['role'] ?? '') !== 'admin') {
                Response::error('ممنوع: رفع ملفات الإدارة محصور على مدير النظام', 'FORBIDDEN', 403);
            }
            if (
                ($user['role'] ?? '') === 'supervisor'
                && empty($user['general_secretariat_permissions'])
                && $groupId !== (int)($user['group_id'] ?? 0)
            ) {
                Response::error('ممنوع: لا يمكنك رفع ملفات مستخدمين خارج فرقتك دون تفويض أمانة عامة', 'GROUP_SCOPE_VIOLATION', 403);
            }
            $targetSubDir = "users/{$userRole}/group_{$groupId}";
        } elseif ($folderType === 'feed') {
            $yearMonth = date('Y/m');
            $targetSubDir = "feed/group_{$groupId}/{$yearMonth}";
        } elseif ($folderType === 'gallery' || $folderType === 'general') {
            // TD 10.1 puts galleries under gallery/{album_id}, and gallery_items
            // carries a real album_id. Keying on folder_type alone collapsed both
            // 'general' and 'gallery' into the same directory via the old catch-all
            // else branch, so an album's images were never separated and
            // album_id was ignored on the write path.
            $ALLOWED_ALBUMS = ['general', 'gallery'];
            $albumId = (string)($_POST['album_id'] ?? $folderType);
            $isValidUuid = preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $albumId) === 1;
            if (!in_array($albumId, $ALLOWED_ALBUMS, true) && !$isValidUuid) {
                Response::error('معرّف الألبوم غير صالح', 'INVALID_ALBUM_ID', 400);
            }
            $targetSubDir = "gallery/group_{$groupId}/{$albumId}";
        } else {
            // Unreachable while the allowlist and the branches above agree, but a
            // future folder_type must fail loudly rather than land in a shared
            // directory by accident.
            Response::error('نوع المجلد غير مدعوم', 'UNSUPPORTED_FOLDER_TYPE', 400);
        }

        FileSecurityMiddleware::validateUpload($_FILES['file'], $folderType);

        try {
            $rawResourceType = isset($_POST['resource_type']) ? (string)$_POST['resource_type'] : null;
            if (in_array($rawResourceType, ['BACKUP_ARCHIVE', 'IMPORT_FILE'], true)) {
                $rawResourceType = null;
            }
            $storage = new StorageBridgeService();
            $uploaded = $storage->saveUploadedFile($_FILES['file'], $targetSubDir, [
                'user' => $user,
                'folder_type' => $folderType,
                'group_id' => $groupId,
                'resource_type' => $rawResourceType,
                'resource_id' => $_POST['resource_id'] ?? null,
            ]);

            // Audit log the file upload
            AuditLogService::log(
                $user['user_id'],
                $user['claims']['user_metadata']['full_name'] ?? 'مستخدم',
                $user['role'],
                'FILE_UPLOAD',
                'storage',
                $uploaded['filename'],
                null,
                $uploaded
            );

            Response::success($uploaded, 'تم رفع الملف بنجاح');
        } catch (\Exception $e) {
            $this->refuse($e, 'UPLOAD_FAILED', 500);
        }
    }

    public function delete(): void {
        $user = JwtAuthMiddleware::authenticate();
        RbacMiddleware::requireSystemAdmin($user);

        $body = json_decode(file_get_contents('php://input'), true);
        $filePath = $body['file_path'] ?? '';

        if (!$filePath) {
            Response::error('مسار الملف مطلوب', 'PATH_REQUIRED', 400);
        }

        $storage = new StorageBridgeService();
        $deleted = $storage->deleteFile($filePath);

        if ($deleted) {
            AuditLogService::log(
                $user['user_id'],
                $user['claims']['user_metadata']['full_name'] ?? 'إدارة',
                $user['role'],
                'FILE_DELETE',
                'storage',
                $filePath
            );
            Response::success(null, 'تم حذف الملف بنجاح');
        } else {
            Response::error('الملف غير موجود أو تعذر حذفه', 'DELETE_FAILED', 404);
        }
    }

    /**
     * Stream a private media asset with authentication, group isolation, and HTTP Range support.
     */
    public function getFile(string $assetId): void {
        $user = JwtAuthMiddleware::authenticate();

        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $assetId)) {
            Response::error('معرف الملف غير صالح', 'INVALID_ASSET_ID', 400);
        }

        $supabase = new \App\Services\SupabaseClient();
        $res = $supabase->query('media_assets?id=eq.' . urlencode($assetId) . '&deleted_at=is.null');

        if ($res['status'] !== 200 || empty($res['data'])) {
            Response::error('الملف غير موجود', 'ASSET_NOT_FOUND', 404);
        }

        $asset = $res['data'][0];

        // Scope check
        $isAdmin = ($user['role'] === 'admin');
        $resourceType = $asset['resource_type'] ?? 'GENERAL';
        $isSystemAsset = in_array($resourceType, ['BACKUP_ARCHIVE', 'IMPORT_FILE'], true);

        if ($isSystemAsset && !$isAdmin) {
            Response::error('غير مصرح لك بالوصول لملفات النظام', 'FORBIDDEN', 403);
        }

        $isGlobal = ($asset['group_id'] === null);
        $isSameGroup = ($asset['group_id'] !== null && (int)$asset['group_id'] === (int)($user['group_id'] ?? 0));
        $isUploader = ($asset['uploaded_by'] === $user['user_id']);

        $resourcePermissionMap = [
            'CURRICULUM' => 'MANAGE_CURRICULUM',
            'LECTURE' => 'MANAGE_LECTURES',
            'LECTURES' => 'MANAGE_LECTURES',
            'BOOK' => 'MANAGE_BOOKS',
            'BOOKS' => 'MANAGE_BOOKS',
            'RESEARCH' => 'MANAGE_BOOKS',
        ];
        $hasCrossGroupDelegate = GroupScopeMiddleware::hasGeneralSecretariatPermission(
            $user,
            $resourcePermissionMap[strtoupper((string)$resourceType)] ?? null
        );

        if (!$isAdmin && !$isGlobal && !$isSameGroup && !$isUploader && !$hasCrossGroupDelegate) {
            Response::error('غير مصرح لك بالوصول لهذا الملف', 'FORBIDDEN', 403);
        }

        if (($asset['storage_provider'] ?? '') === 'GOOGLE_DRIVE') {
            try {
                $driveService = new \App\Services\GoogleDriveService();
                $range = $_SERVER['HTTP_RANGE'] ?? null;
                $driveService->streamFile(
                    (string)$asset['drive_file_id'],
                    $range,
                    (string)$asset['mime_type'],
                    (string)$asset['file_name'],
                    (int)$asset['file_size_bytes']
                );
                exit;
            } catch (\Exception $e) {
                $this->refuse($e, 'STREAM_FAILED', 500);
            }
        } elseif (($asset['storage_provider'] ?? '') === 'HOSTINGER_LOCAL') {
            try {
                $storage = new StorageBridgeService();
                $range = $_SERVER['HTTP_RANGE'] ?? null;
                $storage->streamLocalFile(
                    (string)$asset['drive_file_id'],
                    $range,
                    (string)$asset['mime_type'],
                    (string)$asset['file_name'],
                    (int)$asset['file_size_bytes'],
                    (string)($asset['checksum_sha256'] ?? '')
                );
                exit;
            } catch (\Exception $e) {
                $this->refuse($e, 'STREAM_FAILED', 500);
            }
        } else {
            // Unsupported storage provider
            Response::error('نوع موفر التخزين غير مدعوم للبث المباشر', 'UNSUPPORTED_PROVIDER', 400);
        }
    }
}
