<?php
// backend-api/config/storage.php

return [
    'root_path' => dirname(__DIR__) . '/storage',
    'excluded_backup_roots' => ['backups', 'bible', 'bible-dataset', 'cache', 'system_reset', 'logs', 'temp'],
    'public_url' => getenv('STORAGE_PUBLIC_URL') ?: 'https://storage.elkarooz-school.com',
    'max_sizes' => [
        'avatar' => 10 * 1024 * 1024,      // 10 MB
        'users' => 10 * 1024 * 1024,       // 10 MB
        'feed' => 15 * 1024 * 1024,        // 15 MB
        'gallery' => 15 * 1024 * 1024,     // 15 MB
        'general' => 20 * 1024 * 1024,     // 20 MB
        'pdf' => 50 * 1024 * 1024,         // 50 MB
        'curriculum' => 50 * 1024 * 1024,  // 50 MB
        'books' => 50 * 1024 * 1024,       // 50 MB
        'research' => 50 * 1024 * 1024,    // 50 MB
        'lectures' => 150 * 1024 * 1024,   // 150 MB
        'mp3' => 150 * 1024 * 1024,        // 150 MB
        'backup' => 2048 * 1024 * 1024,    // 2 GB
    ],
    'allowed_mime_types' => [
        'image/jpeg', 'image/png', 'image/webp', 'image/gif',
        'application/pdf',
        'audio/mpeg', 'audio/mp3', 'audio/wav',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv', 'application/zip'
    ],
    'allowed_mimes_by_category' => [
        'avatar'     => ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
        'users'      => ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
        'feed'       => ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
        'gallery'    => ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
        'mp3'        => ['audio/mpeg', 'audio/mp3', 'audio/wav'],
        'lectures'   => ['application/pdf', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'image/jpeg', 'image/png', 'image/webp'],
        'curriculum' => ['application/pdf', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'image/jpeg', 'image/png', 'image/webp'],
        'books'      => ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
        'research'   => ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
        'pdf'        => ['application/pdf'],
        'general'    => ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'text/csv', 'text/plain', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ],
];
