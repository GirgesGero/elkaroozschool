<?php
namespace App\Middleware;

use App\Utils\AppRoot;

use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Firebase\JWT\JWK;
use App\Utils\Response;
use App\Services\ResetAccessGate;

class JwtAuthMiddleware {
    public static function extractBearerToken(): ?string {
        $allHeaders = function_exists('getallheaders') ? getallheaders() : [];
        $authHeader = $_SERVER['HTTP_AUTHORIZATION']
            ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
            ?? $_SERVER['REDIRECT_REDIRECT_HTTP_AUTHORIZATION']
            ?? $_SERVER['HTTP_X_AUTHORIZATION']
            ?? $allHeaders['Authorization']
            ?? $allHeaders['authorization']
            ?? $allHeaders['X-Authorization']
            ?? $allHeaders['x-authorization']
            ?? '';

        if (preg_match('/Bearer\s+(\S+)/i', $authHeader, $matches)) {
            return $matches[1];
        }
        return null;
    }

    public static function authenticate(?callable $profileResolver = null): array {
        // Shared hosts (Hostinger runs LiteSpeed) strip the Authorization header from
        // $_SERVER unless the vhost sets `CGIPassAuth On`. Every authenticated route then
        // answers UNAUTHORIZED no matter what token the client sent -- which is
        // indistinguishable, from the outside, from "the user is not logged in".
        //
        // Apache passes it through REDIRECT_HTTP_AUTHORIZATION when a rewrite has already
        // run, and some FastCGI setups expose it as HTTP_AUTHORIZATION only after a
        // rewrite. All fallbacks are checked in extractBearerToken().
        $jwt = self::extractBearerToken();
        if (!$jwt) {
            Response::error('المصادقة مطلوبة: التوكن غير موجود', 'UNAUTHORIZED', 401);
        }
        $config = require AppRoot::path('config/supabase.php');

        try {
            $claims = self::decodeAndVerifyClaims($jwt, $config);

            // Resolve mutable authorization state from the database on
                    // every API request. A still-valid JWT may contain the old
                    // admin claim immediately after a transfer; never trust that
                    // stale claim for PHP endpoints backed by service-role calls.
                    $userId = (string) ($claims['sub'] ?? '');
                    if ($userId === '') {
                        Response::error('رمز المصادقة لا يحتوي على هوية مستخدم صالحة', 'INVALID_TOKEN', 401);
                    }
                    if ($profileResolver !== null) {
                        // Explicit seam for deterministic authorization tests.
                        $profile = $profileResolver($userId);
                    } elseif (getenv('ENABLE_SELF_HOSTED_DB_API') === 'true') {
                        try {
                            $mysql = \App\Database\MySQL::getInstance();
                            $row = $mysql->fetchOne(
                                'SELECT id, role_id, group_id, is_active, deleted_at FROM profiles WHERE id = ? LIMIT 1',
                                [$userId]
                            );
                        } catch (\Throwable $dbErr) {
                            error_log('[JwtAuthMiddleware] DB lookup failed: ' . $dbErr->getMessage());
                            Response::error('تعذر التحقق من صلاحيات الحساب حاليًا', 'AUTHORIZATION_STATE_UNAVAILABLE', 503);
                        }
                        if ($row) {
                            $row['is_active'] = ((int)($row['is_active'] ?? 0) === 1) || ($row['is_active'] === true);
                        }
                        $profile = $row ?: null;
                    } else {
                        $profileRes = (new \App\Services\SupabaseClient())->query(
                            'profiles?id=eq.' . rawurlencode($userId) . '&select=id,role_id,group_id,is_active,deleted_at'
                        );
                        if (($profileRes['status'] ?? 0) !== 200) {
                            Response::error('تعذر التحقق من صلاحيات الحساب حاليًا', 'AUTHORIZATION_STATE_UNAVAILABLE', 503);
                        }
                        $profile = $profileRes['data'][0] ?? null;
                    }
                    if (!$profile || ($profile['deleted_at'] ?? null) !== null) {
                        Response::error('الحساب غير موجود أو لم يعد نشطًا', 'ACCOUNT_UNAVAILABLE', 401);
                    }
                    if (($profile['is_active'] ?? false) !== true) {
                        Response::error('الحساب موقوف. راجع إدارة المدرسة.', 'ACCOUNT_SUSPENDED', 403);
                    }
                    $claims['app_metadata'] = is_array($claims['app_metadata'] ?? null)
                        ? $claims['app_metadata'] : [];
                    $claims['app_metadata']['role'] = $profile['role_id'];
                    $claims['app_metadata']['group_id'] = $profile['group_id'];
                    $claims['app_metadata']['is_active'] = true;

                    $generalSecretariatPermissions = [];
                    $servantPermissions = [];
                    if ($profileResolver !== null) {
                        $rawPerms = $profile['general_secretariat_permissions'] ?? [];
                        if (is_array($rawPerms)) {
                            $generalSecretariatPermissions = array_values(array_filter(array_map('strval', $rawPerms)));
                        }
                        $rawServantPerms = $profile['servant_permissions'] ?? [];
                        if (is_array($rawServantPerms)) {
                            $servantPermissions = array_values(array_filter(array_map('strval', $rawServantPerms)));
                        }
                    } elseif (getenv('ENABLE_SELF_HOSTED_DB_API') === 'true' && $profile['role_id'] !== 'admin' && $profile['role_id'] !== 'trainee') {
                        $mysql = \App\Database\MySQL::getInstance();
                        $memberRow = $mysql->fetchOne(
                            'SELECT profile_id FROM general_secretariat_members WHERE profile_id = ? AND is_active = 1 LIMIT 1',
                            [$userId]
                        );
                        if ($memberRow) {
                            $permRows = $mysql->fetchAll(
                                'SELECT permission_id FROM general_secretariat_permissions WHERE profile_id = ?',
                                [$userId]
                            );
                            foreach ($permRows as $permRow) {
                                if (!empty($permRow['permission_id'])) {
                                    $generalSecretariatPermissions[] = (string) $permRow['permission_id'];
                                }
                            }
                        }
                        if (in_array($profile['role_id'], ['supervisor', 'servant', 'secretariat'], true)) {
                            $srvPermRows = $mysql->fetchAll(
                                'SELECT permission_id FROM servant_permissions WHERE profile_id = ?',
                                [$userId]
                            );
                            foreach ($srvPermRows as $permRow) {
                                if (!empty($permRow['permission_id'])) {
                                    $servantPermissions[] = (string) $permRow['permission_id'];
                                }
                            }
                        }
                    } elseif ($profile['role_id'] !== 'admin' && $profile['role_id'] !== 'trainee') {
                        $supabaseClient = new \App\Services\SupabaseClient();
                        $memberRes = $supabaseClient->query(
                            'general_secretariat_members?profile_id=eq.' . rawurlencode($userId) . '&is_active=eq.true&select=profile_id'
                        );
                        if (($memberRes['status'] ?? 0) === 200 && !empty($memberRes['data'])) {
                            $permRes = $supabaseClient->query(
                                'general_secretariat_permissions?profile_id=eq.' . rawurlencode($userId) . '&select=permission_id'
                            );
                            if (($permRes['status'] ?? 0) === 200 && is_array($permRes['data'])) {
                                foreach ($permRes['data'] as $permRow) {
                                    if (!empty($permRow['permission_id'])) {
                                        $generalSecretariatPermissions[] = (string) $permRow['permission_id'];
                                    }
                                }
                            }
                        }

                        if (in_array($profile['role_id'], ['supervisor', 'servant', 'secretariat'], true)) {
                            $srvPermRes = $supabaseClient->query(
                                'servant_permissions?profile_id=eq.' . rawurlencode($userId) . '&select=permission_id'
                            );
                            if (($srvPermRes['status'] ?? 0) === 200 && is_array($srvPermRes['data'])) {
                                foreach ($srvPermRes['data'] as $permRow) {
                                    if (!empty($permRow['permission_id'])) {
                                        $servantPermissions[] = (string) $permRow['permission_id'];
                                    }
                                }
                            }
                        }
                    }
                    $claims['app_metadata']['general_secretariat_permissions'] = $generalSecretariatPermissions;
                    $claims['app_metadata']['servant_permissions'] = $servantPermissions;

                    $storageConfig = require AppRoot::path('config/storage.php');
                    $cutoffFile = rtrim((string) $storageConfig['root_path'], '/\\\\')
                        . DIRECTORY_SEPARATOR . 'system_reset' . DIRECTORY_SEPARATOR . 'auth-cutoff.json';
                    $requestPath = parse_url((string) ($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH) ?: '';
                    $resetDecision = (new ResetAccessGate($cutoffFile))->decision($claims, $requestPath);
                    if ($resetDecision !== null) {
                        $status = $resetDecision === 'RESET_STATE_INVALID' ? 503
                            : ($resetDecision === 'RESET_IN_PROGRESS' ? 423 : 401);
                        Response::error(
                            $resetDecision === 'RESET_IN_PROGRESS'
                                ? 'إعادة ضبط النظام جارية؛ أعد المحاولة بعد انتهائها.'
                                : 'انتهت صلاحية الجلسة لهذا الإجراء. سجّل الدخول مجددًا.',
                            $resetDecision,
                            $status
                        );
                    }

                    // A suspended account keeps a cryptographically valid token
                    // until it expires. Supabase does not revoke access tokens on
                    // suspension, so without this check a disabled user stays
                    // operational for the remainder of the token lifetime.
                    // app_metadata.is_active is mirrored from profiles.is_active by
                    // migration 20261001130000_backfill_app_metadata_from_profiles.
                    $isActive = $claims['app_metadata']['is_active'] ?? true;
                    if ($isActive === false || $isActive === 'false' || $isActive === 0) {
                        Response::error(
                            'الحساب موقوف. راجع إدارة المدرسة.',
                            'ACCOUNT_SUSPENDED',
                            403
                        );
                    }

                    return [
                        'user_id' => $claims['sub'] ?? null,
                        'role' => $claims['app_metadata']['role'] ?? ($claims['role'] ?? 'trainee'),
                        'group_id' => $claims['app_metadata']['group_id'] ?? null,
                        'servant_permissions' => $servantPermissions,
                        'general_secretariat_permissions' => $generalSecretariatPermissions,
                        'email' => $claims['email'] ?? null,
                        'claims' => $claims
                    ];
        } catch (\Throwable $e) {
            // Fail closed on any invalid token, missing key, or signature mismatch.
            Response::error('رمز المصادقة غير صالح أو منتهي الصلاحية', 'INVALID_TOKEN', 401);
            exit;
        }
    }

    /**
     * Decodes and verifies JWT claims supporting both HS256 (symmetric secret) and
     * ES256 / RS256 (asymmetric keys via Supabase JWKS).
     */
    public static function decodeAndVerifyClaims(string $jwt, array $config): array {
        $parts = explode('.', $jwt);
        if (count($parts) !== 3) {
            throw new \InvalidArgumentException('Malformed JWT structure');
        }

        $headerJson = base64_decode(strtr($parts[0], '-_', '+/'), true);
        if ($headerJson === false) {
            throw new \InvalidArgumentException('Invalid JWT header base64');
        }

        $header = json_decode($headerJson, true);
        if (!is_array($header) || empty($header['alg'])) {
            throw new \InvalidArgumentException('Missing JWT algorithm');
        }

        $alg = (string)$header['alg'];
        $decoded = null;

        if ($alg === 'HS256') {
            $secret = trim((string)($config['jwt_secret'] ?? ''));
            if ($secret === '') {
                throw new \RuntimeException('JWT secret is not configured');
            }
            if (preg_match('#^https?://#i', $secret) === 1 || strlen($secret) < 32) {
                throw new \RuntimeException('Refusing HS256 verification: JWT secret must not be a URL and must be at least 32 bytes');
            }
            $decoded = JWT::decode($jwt, new Key($secret, 'HS256'));
        } elseif ($alg === 'ES256' || $alg === 'RS256') {
            $kid = (string)($header['kid'] ?? '');
            if ($kid === '') {
                throw new \InvalidArgumentException('Missing kid in asymmetric JWT header');
            }
            $supabaseUrl = (string)($config['url'] ?? '');
            $keys = self::resolveJwksKeys($supabaseUrl, $kid);
            if (!isset($keys[$kid])) {
                throw new \RuntimeException('Key ID not found in Supabase JWKS: ' . $kid);
            }
            $decoded = JWT::decode($jwt, $keys[$kid]);
        } else {
            throw new \InvalidArgumentException('Unsupported JWT algorithm: ' . $alg);
        }

        $claims = json_decode(json_encode($decoded), true);
        if (!is_array($claims)) {
            $claims = [];
        }
        $aud = $claims['aud'] ?? null;
        $validAud = is_array($aud)
            ? in_array('authenticated', $aud, true)
            : ($aud === 'authenticated');
        if (!$validAud) {
            throw new \UnexpectedValueException('Invalid or missing JWT audience claim');
        }
        $exp = $claims['exp'] ?? null;
        if (!is_int($exp) && !is_float($exp) && !ctype_digit((string)$exp)) {
            throw new \UnexpectedValueException('Missing JWT expiration claim');
        }
        if ((int)$exp <= time()) {
            throw new \UnexpectedValueException('Expired JWT token');
        }
        $expectedUrl = rtrim((string)($config['url'] ?? ''), '/');
        if ($expectedUrl !== '') {
            if (!isset($claims['iss']) || trim((string)$claims['iss']) === '') {
                throw new \UnexpectedValueException('Missing JWT issuer claim');
            }
            $iss = rtrim((string)$claims['iss'], '/');
            $selfHostedIss = rtrim((string)(getenv('APP_URL') ?: ''), '/');
            $validSelfHostedIss = getenv('ENABLE_SELF_HOSTED_DB_API') === 'true'
                && $selfHostedIss !== ''
                && $iss === $selfHostedIss;
            if ($iss !== $expectedUrl . '/auth/v1' && !$validSelfHostedIss) {
                throw new \UnexpectedValueException('Invalid JWT issuer claim');
            }
        }
        return $claims;
    }

    /**
     * Fetches and caches Supabase JWKS public keys with disk caching.
     */
    private static function resolveJwksKeys(string $supabaseUrl, string $requiredKid): array {
        $cacheDir = AppRoot::path('storage/cache/jwks');
        if (!is_dir($cacheDir)) {
            @mkdir($cacheDir, 0750, true);
        }
        $cacheFile = $cacheDir . DIRECTORY_SEPARATOR . 'supabase_jwks.json';

        $cachedData = null;
        if (is_file($cacheFile)) {
            $content = @file_get_contents($cacheFile);
            if ($content !== false && $content !== '') {
                $cachedData = json_decode($content, true);
            }
        }

        $cacheValid = is_array($cachedData)
            && isset($cachedData['keys'])
            && (filemtime($cacheFile) > (time() - 86400));

        if ($cacheValid) {
            try {
                $keys = JWK::parseKeySet($cachedData);
                if (isset($keys[$requiredKid])) {
                    return $keys;
                }
            } catch (\Throwable $e) {
                // Cache invalid or parse failed; will refresh below
            }
        }

        // Negative-cache cooldown prevents unknown-kid JWKS cache-busting DoS
        $missFile = $cacheDir . DIRECTORY_SEPARATOR . 'jwks_refresh.lock';
        if (is_file($missFile) && filemtime($missFile) > (time() - 60)) {
            if (is_array($cachedData) && !empty($cachedData['keys'])) {
                return JWK::parseKeySet($cachedData);
            }
            throw new \RuntimeException('JWKS refresh cooldown active for unknown kid');
        }
        @touch($missFile);

        // Fetch fresh JWKS from Supabase
        $jwksUrl = rtrim($supabaseUrl, '/') . '/auth/v1/.well-known/jwks.json';
        $freshData = null;

        if (function_exists('curl_init')) {
            $ch = curl_init($jwksUrl);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 5,
                CURLOPT_CONNECTTIMEOUT => 3,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_HTTPHEADER => ['Accept: application/json'],
            ]);
            $response = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($httpCode === 200 && is_string($response) && $response !== '') {
                $freshData = json_decode($response, true);
            }
        } else {
            $ctx = stream_context_create([
                'http' => [
                    'timeout' => 5,
                    'header' => "Accept: application/json\r\n",
                ],
            ]);
            $response = @file_get_contents($jwksUrl, false, $ctx);
            if (is_string($response) && $response !== '') {
                $freshData = json_decode($response, true);
            }
        }

        if (is_array($freshData) && !empty($freshData['keys'])) {
            $tmpFile = @tempnam($cacheDir, 'jwks_');
            if ($tmpFile !== false) {
                $written = @file_put_contents($tmpFile, json_encode($freshData));
                if ($written !== false) {
                    @rename($tmpFile, $cacheFile);
                } else {
                    @unlink($tmpFile);
                }
            }
            return JWK::parseKeySet($freshData);
        }

        if (is_array($cachedData) && !empty($cachedData['keys'])) {
            return JWK::parseKeySet($cachedData);
        }

        throw new \RuntimeException('Unable to fetch Supabase JWKS keys');
    }
}
