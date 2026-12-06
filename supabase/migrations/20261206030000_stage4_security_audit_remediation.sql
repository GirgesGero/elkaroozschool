-- =============================================================================
-- EL KAROOZ SCHOOL — STAGE 4: SECURITY AUDIT REMEDIATION (POST-AUDIT HARDENING)
-- Date: 2026-12-06
-- Purpose:
--   1. Re-attach trg_guard_profile_privilege_columns as a full BEFORE UPDATE
--      trigger on public.profiles (protecting role_id, group_id, is_active,
--      deleted_at, deleted_by, username for all updates).
--   2. Restrict create_trainee_profile strictly to system administrators and
--      group secretariat of the target group, and enforce username/password rules.
--   3. Prevent import_trainees_bulk_atomic from matching or updating non-trainee
--      (staff/admin) accounts and validate imported usernames.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Re-attach full BEFORE UPDATE privilege guard trigger on public.profiles
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_profiles_guard_privilege ON public.profiles;
DROP TRIGGER IF EXISTS trg_guard_profile_privilege_columns ON public.profiles;
CREATE TRIGGER trg_guard_profile_privilege_columns
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_profile_privilege_columns();

-- -----------------------------------------------------------------------------
-- 2. Restrict create_trainee_profile to Admin & Group Secretariat + Validate Input
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_trainee_profile(
    p_username character varying,
    p_full_name character varying,
    p_group_id smallint,
    p_birth_date date,
    p_phone character varying DEFAULT NULL::character varying,
    p_confession_father character varying DEFAULT NULL::character varying,
    p_church character varying DEFAULT NULL::character varying,
    p_address text DEFAULT NULL::text,
    p_password character varying DEFAULT NULL::character varying
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $function$
DECLARE
    v_user_id UUID;
    v_clean_username VARCHAR(64);
    v_email VARCHAR(255);
    v_trimmed_pass TEXT;
    v_actual_pass VARCHAR(128);
BEGIN
    IF NOT (
        public.is_system_admin()
        OR public.is_secretariat_of_group(p_group_id)
    ) THEN
        RAISE EXCEPTION 'غير مصرح لك بإضافة مخدومين في هذه الفرقة' USING ERRCODE = '42501';
    END IF;

    IF p_group_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.groups WHERE id = p_group_id) THEN
        RAISE EXCEPTION 'الفرقة الدراسية غير صالحة' USING ERRCODE = '22023';
    END IF;

    v_clean_username := lower(trim(COALESCE(p_username, '')));
    IF v_clean_username = '' THEN
        RAISE EXCEPTION 'اسم المستخدم مطلوب' USING ERRCODE = '22023';
    END IF;

    IF v_clean_username !~ '^[a-z0-9._-]{3,32}$' THEN
        RAISE EXCEPTION 'اسم المستخدم يجب أن يكون بين 3 و32 حرفاً (حروف إنجليزية وأرقام ونقاط وشرطات فقط)'
            USING ERRCODE = '22023';
    END IF;

    IF trim(COALESCE(p_full_name, '')) = '' THEN
        RAISE EXCEPTION 'الاسم بالكامل مطلوب' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = v_clean_username) THEN
        RAISE EXCEPTION 'اسم المستخدم مسجل بالفعل' USING ERRCODE = '23505';
    END IF;

    v_trimmed_pass := NULLIF(trim(COALESCE(p_password, '')), '');
    IF v_trimmed_pass IS NOT NULL AND length(v_trimmed_pass) < 8 THEN
        RAISE EXCEPTION 'كلمة المرور الابتدائية يجب ألا تقل عن 8 أحرف' USING ERRCODE = '22023';
    END IF;

    v_user_id := gen_random_uuid();
    v_email := v_clean_username || '@elkarooz-school.com';
    v_actual_pass := COALESCE(
        v_trimmed_pass,
        encode(extensions.gen_random_bytes(16), 'hex') || 'A1!'
    );

    INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at,
        confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        v_user_id, 'authenticated', 'authenticated', v_email,
        extensions.crypt(v_actual_pass, extensions.gen_salt('bf')),
        NOW(),
        jsonb_build_object(
            'provider', 'email',
            'providers', ARRAY['email'],
            'role', 'trainee',
            'role_id', 'trainee',
            'group_id', p_group_id,
            'is_active', true
        ),
        jsonb_build_object('username', v_clean_username, 'full_name', trim(p_full_name)),
        NOW(), NOW(),
        '', '', '', ''
    );

    INSERT INTO auth.identities (
        id, user_id, provider_id, identity_data, provider,
        last_sign_in_at, created_at, updated_at
    ) VALUES (
        gen_random_uuid(), v_user_id, v_user_id::text,
        jsonb_build_object(
            'sub', v_user_id::text,
            'email', v_email,
            'email_verified', true,
            'phone_verified', false
        ),
        'email', NOW(), NOW(), NOW()
    );

    INSERT INTO public.profiles (
        id, username, full_name, birth_date, phone,
        confession_father, church, role_id, group_id, address, is_active
    ) VALUES (
        v_user_id, v_clean_username, trim(p_full_name), p_birth_date, p_phone,
        p_confession_father, p_church, 'trainee', p_group_id, p_address, true
    );

    RETURN jsonb_build_object(
        'success', true,
        'status', 'SUCCESS',
        'id', v_user_id,
        'username', v_clean_username
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_trainee_profile(varchar, varchar, smallint, date, varchar, varchar, varchar, text, varchar) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_trainee_profile(varchar, varchar, smallint, date, varchar, varchar, varchar, text, varchar) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Harden import_trainees_bulk_atomic against staff/admin username overwrite
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.import_trainees_bulk_atomic(
    p_batch_json jsonb,
    p_filename character varying,
    p_file_storage_path text,
    p_dry_run boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $function$
DECLARE
    v_actor_id UUID := auth.uid();
    v_actor_role VARCHAR;
    v_actor_name VARCHAR;
    v_row JSONB;
    v_errors JSONB := '[]'::jsonb;
    v_new_count INT := 0;
    v_updated_count INT := 0;
    v_total_rows INT := 0;
    v_group_id SMALLINT;
    v_user_id UUID;
    v_existing_role VARCHAR;
    v_username VARCHAR;
    v_full_name VARCHAR;
    v_phone VARCHAR;
    v_father_name VARCHAR;
    v_birth_date DATE;
    v_address TEXT;
    v_auth_email VARCHAR;
    v_raw_password TEXT;
BEGIN
    IF NOT public.is_admin_or_super_user() THEN
        RAISE EXCEPTION 'Unauthorized: Only Admin can perform bulk import' USING ERRCODE = '42501';
    END IF;

    SELECT role_id, full_name INTO v_actor_role, v_actor_name
    FROM public.profiles WHERE id = v_actor_id;

    v_total_rows := COALESCE(jsonb_array_length(p_batch_json), 0);

    FOR i IN 0..(v_total_rows - 1) LOOP
        v_row := p_batch_json->i;
        v_username := TRIM(LOWER(COALESCE(v_row->>'username', '')));
        v_full_name := TRIM(COALESCE(v_row->>'full_name', ''));

        IF v_username = '' THEN
            v_errors := v_errors || jsonb_build_object('row', i + 1, 'error', 'اسم المستخدم مطلوب ولا يمكن أن يكون فارغاً');
        ELSIF LENGTH(v_username) < 3 THEN
            v_errors := v_errors || jsonb_build_object('row', i + 1, 'error', 'اسم المستخدم يجب ألا يقل عن 3 أحرف');
        ELSIF v_username !~ '^[a-z0-9._-]{3,32}$' THEN
            v_errors := v_errors || jsonb_build_object('row', i + 1, 'error', 'اسم المستخدم يجب أن يحتوي على أحرف إنجليزية وأرقام ونقاط فقط');
        ELSE
            SELECT role_id INTO v_existing_role
            FROM public.profiles
            WHERE lower(username) = v_username
            LIMIT 1;

            IF v_existing_role IS NOT NULL AND v_existing_role <> 'trainee' THEN
                v_errors := v_errors || jsonb_build_object(
                    'row', i + 1,
                    'error', 'اسم المستخدم محجوز لحساب إداري أو خادم ولا يمكن الكتابة فوقه في استيراد المتدربين'
                );
            END IF;
        END IF;

        IF v_full_name = '' THEN
            v_errors := v_errors || jsonb_build_object('row', i + 1, 'error', 'الاسم بالكامل مطلوب');
        END IF;

        IF v_row->>'group_name' IS NOT NULL AND TRIM(v_row->>'group_name') <> '' THEN
            SELECT id INTO v_group_id FROM public.groups WHERE name_ar = TRIM(v_row->>'group_name');
            IF v_group_id IS NULL THEN
                v_errors := v_errors || jsonb_build_object('row', i + 1, 'error', 'الفرقة الدراسية غير مسجلة بالنظام: ' || (v_row->>'group_name'));
            END IF;
        END IF;
    END LOOP;

    IF jsonb_array_length(v_errors) > 0 THEN
        INSERT INTO public.import_history (
            filename, original_file_storage_path, total_rows, new_accounts_count,
            updated_accounts_count, status, import_mode, import_type, error_details, created_by
        ) VALUES (
            p_filename, p_file_storage_path, v_total_rows, 0, 0, 'FAILED',
            CASE WHEN p_dry_run THEN 'DRY_RUN' ELSE 'IMPORT_EXECUTE' END,
            'TRAINEES', jsonb_build_object('errors', v_errors), v_actor_id
        );

        INSERT INTO public.audit_logs (
            actor_id, actor_name, actor_role, action, entity_type, entity_id, new_values
        ) VALUES (
            v_actor_id, COALESCE(v_actor_name, 'إدارة'), COALESCE(v_actor_role, 'admin'),
            CASE WHEN p_dry_run THEN 'IMPORT_TRAINEES_DRY_RUN_FAILED' ELSE 'IMPORT_TRAINEES_FAILED' END,
            'import_history', p_filename,
            jsonb_build_object('status', 'FAILED', 'errors_count', jsonb_array_length(v_errors), 'errors', v_errors)
        );

        RETURN jsonb_build_object(
            'success', false, 'status', 'FAILED', 'dry_run', p_dry_run,
            'total_rows', v_total_rows, 'errors', v_errors,
            'new_accounts', 0, 'updated_accounts', 0
        );
    END IF;

    IF p_dry_run THEN
        FOR i IN 0..(v_total_rows - 1) LOOP
            v_row := p_batch_json->i;
            v_username := TRIM(LOWER(v_row->>'username'));
            IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = v_username AND role_id = 'trainee') THEN
                v_updated_count := v_updated_count + 1;
            ELSE
                v_new_count := v_new_count + 1;
            END IF;
        END LOOP;

        INSERT INTO public.import_history (
            filename, original_file_storage_path, total_rows, new_accounts_count,
            updated_accounts_count, status, import_mode, import_type, created_by
        ) VALUES (
            p_filename, p_file_storage_path, v_total_rows, v_new_count, v_updated_count,
            'DRY RUN ONLY', 'DRY_RUN', 'TRAINEES', v_actor_id
        );

        RETURN jsonb_build_object(
            'success', true, 'status', 'DRY RUN ONLY', 'dry_run', true,
            'total_rows', v_total_rows, 'new_accounts', v_new_count,
            'updated_accounts', v_updated_count, 'errors', '[]'::jsonb
        );
    END IF;

    FOR i IN 0..(v_total_rows - 1) LOOP
        v_row := p_batch_json->i;
        v_username := TRIM(LOWER(v_row->>'username'));
        v_full_name := TRIM(v_row->>'full_name');
        v_phone := TRIM(COALESCE(v_row->>'phone', ''));
        v_father_name := TRIM(COALESCE(v_row->>'father_name', ''));
        v_birth_date := CASE
            WHEN v_row->>'birth_date' IS NOT NULL AND TRIM(v_row->>'birth_date') <> ''
                THEN (v_row->>'birth_date')::date
            ELSE NULL
        END;
        v_address := TRIM(COALESCE(v_row->>'address', ''));

        v_group_id := 1;
        IF v_row->>'group_name' IS NOT NULL AND TRIM(v_row->>'group_name') <> '' THEN
            SELECT id INTO v_group_id FROM public.groups WHERE name_ar = TRIM(v_row->>'group_name');
            v_group_id := COALESCE(v_group_id, 1);
        END IF;

        SELECT id, role_id INTO v_user_id, v_existing_role
        FROM public.profiles
        WHERE lower(username) = v_username
        LIMIT 1;

        IF v_user_id IS NOT NULL THEN
            IF v_existing_role <> 'trainee' THEN
                RAISE EXCEPTION 'غير مسموح بتعديل حساب غير متدرب أثناء الاستيراد (%)' , v_username
                    USING ERRCODE = '42501';
            END IF;

            UPDATE public.profiles
            SET full_name = v_full_name,
                phone = COALESCE(NULLIF(v_phone, ''), phone),
                confession_father = COALESCE(NULLIF(v_father_name, ''), confession_father),
                birth_date = COALESCE(v_birth_date, birth_date),
                address = COALESCE(NULLIF(v_address, ''), address),
                group_id = COALESCE(v_group_id, group_id),
                updated_at = NOW()
            WHERE id = v_user_id
              AND role_id = 'trainee';

            v_updated_count := v_updated_count + 1;
        ELSE
            v_user_id := gen_random_uuid();
            v_auth_email := v_username || '@elkarooz-school.com';
            v_raw_password := COALESCE(
                NULLIF(TRIM(v_row->>'password'), ''),
                encode(extensions.gen_random_bytes(12), 'hex') || 'A1!'
            );

            INSERT INTO auth.users (
                id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                raw_app_meta_data, raw_user_meta_data, created_at, updated_at
            ) VALUES (
                v_user_id,
                '00000000-0000-0000-0000-000000000000',
                'authenticated',
                'authenticated',
                v_auth_email,
                extensions.crypt(v_raw_password, extensions.gen_salt('bf')),
                NOW(),
                jsonb_build_object(
                    'provider', 'email',
                    'providers', ARRAY['email'],
                    'role', 'trainee',
                    'role_id', 'trainee',
                    'group_id', v_group_id,
                    'is_active', true
                ),
                jsonb_build_object('username', v_username, 'full_name', v_full_name),
                NOW(), NOW()
            );

            INSERT INTO auth.identities (
                id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
            ) VALUES (
                gen_random_uuid(),
                v_user_id::text,
                v_user_id,
                jsonb_build_object('sub', v_user_id::text, 'email', v_auth_email),
                'email', NOW(), NOW(), NOW()
            );

            INSERT INTO public.profiles (
                id, username, full_name, role_id, group_id, confession_father,
                phone, birth_date, address, is_active, created_at, updated_at
            ) VALUES (
                v_user_id, v_username, v_full_name, 'trainee', v_group_id, v_father_name,
                NULLIF(v_phone, ''), v_birth_date, NULLIF(v_address, ''), true, NOW(), NOW()
            );

            v_new_count := v_new_count + 1;
        END IF;
    END LOOP;

    INSERT INTO public.import_history (
        filename, original_file_storage_path, total_rows, new_accounts_count,
        updated_accounts_count, status, import_mode, import_type, created_by
    ) VALUES (
        p_filename, p_file_storage_path, v_total_rows, v_new_count, v_updated_count,
        'SUCCESS', 'IMPORT_EXECUTE', 'TRAINEES', v_actor_id
    );

    INSERT INTO public.audit_logs (
        actor_id, actor_name, actor_role, action, entity_type, entity_id, new_values
    ) VALUES (
        v_actor_id, COALESCE(v_actor_name, 'إدارة'), COALESCE(v_actor_role, 'admin'),
        'IMPORT_TRAINEES_SUCCESS', 'import_history', p_filename,
        jsonb_build_object('status', 'SUCCESS', 'total_rows', v_total_rows, 'new_accounts', v_new_count, 'updated_accounts', v_updated_count)
    );

    RETURN jsonb_build_object(
        'success', true, 'status', 'SUCCESS', 'dry_run', false,
        'total_rows', v_total_rows, 'new_accounts', v_new_count,
        'updated_accounts', v_updated_count, 'errors', '[]'::jsonb
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.import_trainees_bulk_atomic(jsonb, varchar, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_trainees_bulk_atomic(jsonb, varchar, text, boolean) TO authenticated, service_role;

COMMIT;
