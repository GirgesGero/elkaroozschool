<?php
namespace App\Utils;

class Security {
    public static function generateUuidV4(): string {
        $data = random_bytes(16);
        $data[6] = chr(ord($data[6]) & 0x0f | 0x40); // version 4
        $data[8] = chr(ord($data[8]) & 0x3f | 0x80); // variant RFC 4122
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
    }

    private const MIME_TO_EXTENSION = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
        'application/pdf' => 'pdf',
        'audio/mpeg' => 'mp3',
        'audio/mp3' => 'mp3',
        'audio/wav' => 'wav',
        'audio/x-wav' => 'wav',
        'text/csv' => 'csv',
        'application/csv' => 'csv',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' => 'xlsx',
        'application/zip' => 'zip',
    ];

    public static function extensionForMime(string $mime): string {
        $normalized = strtolower(trim(explode(';', $mime, 2)[0]));
        return self::MIME_TO_EXTENSION[$normalized] ?? 'bin';
    }

    public static function isSafeInlineMime(string $mime): bool {
        $normalized = strtolower(trim(explode(';', $mime, 2)[0]));
        return in_array($normalized, [
            'image/jpeg',
            'image/png',
            'image/webp',
            'image/gif',
            'application/pdf',
            'audio/mpeg',
            'audio/mp3',
            'audio/wav',
            'audio/mp4',
            'video/mp4',
        ], true);
    }

    public static function sanitizeFilename(string $filename, ?string $verifiedMime = null): string {
        if ($verifiedMime !== null && $verifiedMime !== '') {
            $cleanExt = self::extensionForMime($verifiedMime);
            return self::generateUuidV4() . '.' . $cleanExt;
        }
        $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        // Strict allowlist fallback when no verified MIME is supplied
        $allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'mp3', 'wav', 'csv', 'xlsx', 'zip'];
        $cleanExt = in_array($ext, $allowedExts, true) ? $ext : 'bin';
        return self::generateUuidV4() . '.' . $cleanExt;
    }

    public static function detectMimeType(string $filePath): string {
        if (!file_exists($filePath)) {
            return 'application/octet-stream';
        }
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = finfo_file($finfo, $filePath);
        finfo_close($finfo);
        return $mime ?: 'application/octet-stream';
    }

    public static function sanitizeString(string $input): string {
        return htmlspecialchars(trim($input), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    public static function validateUuid(string $uuid): bool {
        return (bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $uuid);
    }

    public static function preventPathTraversal(string $path): string {
        // Recursively remove directory traversal characters and null bytes
        $path = str_replace(chr(0), '', $path);
        do {
            $prev = $path;
            $path = str_replace(['../', '..\\', './', '.\\', '..'], '', $path);
        } while ($path !== $prev);
        return ltrim($path, '/\\');
    }

    public static function constantTimeCompare(string $known, string $user): bool {
        return hash_equals($known, $user);
    }
}
