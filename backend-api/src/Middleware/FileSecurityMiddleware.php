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

        // 2. Validate Extension against strict allowlist & disallow dangerous extensions
        $ext = strtolower(pathinfo((string)$file['name'], PATHINFO_EXTENSION));
        $allowedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'mp3', 'wav', 'csv', 'xlsx', 'zip'];
        if ($ext === '' || !in_array($ext, $allowedExtensions, true)) {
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

        // 4. Reject spoofed double-extension filenames like "shell.php.jpg"
        $baseName = (string)$file['name'];
        if (preg_match('/\.(php\d*|phtml|phar|phps|cgi|pl|py|sh|bash|exe|bat|cmd|js|vbs|svg|html?|htaccess|htpasswd|ini)\b/i', $baseName)) {
            Response::error('اسم الملف يحتوي على امتداد غير مسموح به لأسباب أمنية', 'BLOCKED_EXTENSION', 400);
        }
    }
}
