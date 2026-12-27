<?php
namespace App\Middleware;

use App\Utils\Response;

class GroupScopeMiddleware {
    public static function hasGeneralSecretariatPermission(array $user, ?string $permissionId): bool {
        if ($permissionId === null || $permissionId === '') {
            return false;
        }
        $perms = $user['general_secretariat_permissions'] ?? ($user['claims']['app_metadata']['general_secretariat_permissions'] ?? []);
        return is_array($perms) && in_array($permissionId, $perms, true);
    }

    public static function enforceGroupScope(
        array $user,
        int $targetGroupId,
        ?string $requiredCrossGroupPermission = null
    ): void {
        if ($targetGroupId <= 0) {
            Response::error('معرّف الفرقة الدراسية غير صالح', 'INVALID_GROUP_ID', 400);
        }

        $role = $user['role'] ?? 'trainee';

        // The current system administrator or an explicitly delegated General Secretariat
        // member for this operational domain has cross-group access.
        if ($role === 'admin' || self::hasGeneralSecretariatPermission($user, $requiredCrossGroupPermission)) {
            return;
        }

        if (
            $role === 'supervisor'
            && $requiredCrossGroupPermission === null
            && ($targetGroupId === (int)($user['group_id'] ?? 0) || !empty($user['general_secretariat_permissions']))
        ) {
            return;
        }

        $userGroupId = (int)($user['group_id'] ?? 0);
        if ($userGroupId !== $targetGroupId) {
            Response::error('ممنوع: لا يمكنك الوصول أو تعديل بيانات فرقة دراسية أخرى', 'GROUP_SCOPE_VIOLATION', 403);
        }
    }
}
