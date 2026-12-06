<?php
namespace App\Middleware;

use App\Utils\AppRoot;

use App\Utils\Response;
use App\Utils\Security;

class FileSecurityMiddleware {
    public static function validateUpload(array $file, string $category): void {
        $storageConfig = require AppRoot::path('config/storage.php');

        if ($file['error'] !== UPLOAD_ERR_OK) {
            Response::error('فشل رفع الملف: خطأ في نقل البيانات من العميل', 'UPLOAD_ERROR', 400);
        }

        // 1. Check max size (support both direct folder_type keys and legacy category aliases)
        $categoryAlias = match ($category) {
            'users' => 'avatar',
            'curriculum', 'books', 'research' => 'pdf',
            'lectures' => 'mp3',
            'gallery' => 'feed',
            default => $category,
        };
        $maxSize = $storageConfig['max_sizes'][$category]
            ?? $storageConfig['max_sizes'][$categoryAlias]
            ?? (20 * 1024 * 1024);
        if ($file['size'] > $maxSize) {
            $mbLimit = round($maxSize / (1024 * 1024));
            Response::error("حجم الملف يتجاوز الحد الأقصى المسموح به ({$mbLimit} ميجابايت)", 'FILE_TOO_LARGE', 400);
        }

        // 2. Validate Extension & Disallow executable files
        $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        $blockedExtensions = ['php', 'phtml', 'php3', 'php4', 'php5', 'php7', 'phps', 'cgi', 'pl', 'py', 'sh', 'exe', 'bat', 'cmd', 'js', 'vbs'];
        if (in_array($ext, $blockedExtensions)) {
            Response::error('نوع الملف غير مسموح به لأسباب أمنية', 'BLOCKED_EXTENSION', 400);
        }

        // 3. Validate MIME via Magic Bytes against category-specific allowlist
        $detectedMime = Security::detectMimeType($file['tmp_name']);
        $byCategory = $storageConfig['allowed_mimes_by_category'] ?? [];
        $allowedMimes = $byCategory[$category]
            ?? $byCategory[$categoryAlias]
            ?? ($storageConfig['allowed_mime_types'] ?? []);
        if (!in_array($detectedMime, $allowedMimes, true)) {
            Response::error("صيغة الملف غير مدعومة لهذا القسم ({$detectedMime})", 'UNSUPPORTED_MIME_TYPE', 400);
        }
    }
}
