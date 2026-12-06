-- =============================================================================
-- Migration: 20261206010000_stage1_critical_fixes_and_rpc_hardening.sql
-- Purpose (Stage 1 Local Remediation — NOT yet applied to live DB):
--   1. Fix create_trainee_profile column mismatch (birth_date, phone, church, address),
--      email domain alignment (@elkarooz-school.com), app_metadata.role, and return
--      contract ('success', true).
--   2. Harden import_trainees_bulk_atomic: remove hardcoded 'Trainee123!' password and
--      fabricated '2000-01-01' birth_date, populate app_metadata.role.
--   3. Fix get_trainee_full_profile schema mismatches (attendance_records.notes,
--      marathon_trainee_submissions.is_submitted/total_score/appreciation_grade) and
--      allow authorized General Secretariat members.
--   4. Align get_trainee_marathon_state with can_manage_marathon (secretariat & general
--      secretariat support).
--   5. Restrict dispatch_daily_verse_notification, trigger_birthday_notifications, and
--      trigger_absence_notification to service_role or system admin; fix '/profile'
--      action_url to '/notifications'.
--   6. Mitigate user enumeration in username_to_email(text) and fix LIMIT placement +
--      wildcard escaping in search_bible_content(text, integer).
--   7. Re-attach DELETE to trg_attendance_thursday_freeze, drop duplicate privilege-guard
--      trigger on profiles, drop direct hard-DELETE policies on feed_posts & post_comments,
--      and guard immutable columns on feed_posts/post_comments/notifications.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Fix create_trainee_profile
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
    v_caller_role VARCHAR(32);
    v_caller_group SMALLINT;
    v_user_id UUID;
    v_clean_username VARCHAR(64);
    v_email VARCHAR(255);
    v_actual_pass VARCHAR(128);
BEGIN
    v_caller_role := public.get_current_user_role();
    v_caller_group := public.get_current_user_group();

    IF NOT (
        public.is_admin_or_super_user()
        OR (v_caller_role IN ('supervisor', 'servant', 'secretariat') AND v_caller_group = p_group_id)
    ) THEN
        RAISE EXCEPTION 'غير مصرح لك بإضافة مخدومين في هذه الفرقة' USING ERRCODE = '42501';
    END IF;

    v_clean_username := lower(trim(COALESCE(p_username, '')));
    IF v_clean_username = '' THEN
        RAISE EXCEPTION 'اسم المستخدم مطلوب' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = v_clean_username) THEN
        RAISE EXCEPTION 'اسم المستخدم مسجل بالفعل' USING ERRCODE = '23505';
    END IF;

    v_user_id := gen_random_uuid();
    v_email := v_clean_username || '@elkarooz-school.com';
    v_actual_pass := COALESCE(
        NULLIF(trim(p_password), ''),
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
-- 2. Harden import_trainees_bulk_atomic (remove hardcoded password & fake date)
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
            IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = v_username) THEN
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

        SELECT id INTO v_user_id FROM public.profiles WHERE lower(username) = v_username;

        IF v_user_id IS NOT NULL THEN
            UPDATE public.profiles
            SET full_name = v_full_name,
                phone = COALESCE(NULLIF(v_phone, ''), phone),
                confession_father = COALESCE(NULLIF(v_father_name, ''), confession_father),
                birth_date = COALESCE(v_birth_date, birth_date),
                address = COALESCE(NULLIF(v_address, ''), address),
                group_id = COALESCE(v_group_id, group_id),
                updated_at = NOW()
            WHERE id = v_user_id;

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

-- -----------------------------------------------------------------------------
-- 3. Fix get_trainee_full_profile schema mismatches & authorization
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_trainee_full_profile(p_trainee_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_profile RECORD;
    v_caller_role VARCHAR(32);
    v_attendance_summary JSONB;
    v_attendance_log JSONB;
    v_exam_grades JSONB;
    v_marathon_subs JSONB;
BEGIN
    SELECT p.*, g.name_ar AS group_name, r.name_ar AS role_name
    INTO v_profile
    FROM public.profiles p
    LEFT JOIN public.groups g ON g.id = p.group_id
    LEFT JOIN public.roles r ON r.id = p.role_id
    WHERE p.id = p_trainee_id AND p.deleted_at IS NULL;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'الدارس غير موجود');
    END IF;

    v_caller_role := public.get_current_user_role();

    IF NOT (
        (SELECT auth.uid()) = p_trainee_id
        OR public.is_admin_or_super_user()
        OR public.has_general_secretariat_permission('GRADE_EXAMS')
        OR public.has_general_secretariat_permission('MANAGE_MARATHON')
        OR (
            v_caller_role IN ('supervisor', 'servant', 'secretariat')
            AND v_profile.group_id IS NOT NULL
            AND v_profile.group_id = public.get_current_user_group()
        )
    ) THEN
        RAISE EXCEPTION 'غير مصرح لك بعرض ملف هذا الدارس' USING ERRCODE = '42501';
    END IF;

    SELECT public.get_trainee_attendance_summary(p_trainee_id) INTO v_attendance_summary;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_attendance_log
    FROM (
        SELECT
            ar.id,
            s.session_date,
            l.title AS lecture_title,
            ar.status,
            ar.notes AS excuse_reason,
            ar.recorded_at
        FROM public.attendance_records ar
        JOIN public.attendance_sessions s ON s.id = ar.session_id
        LEFT JOIN public.lectures l ON l.id = s.lecture_id
        WHERE ar.trainee_id = p_trainee_id AND ar.deleted_at IS NULL AND s.deleted_at IS NULL
        ORDER BY s.session_date DESC
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_exam_grades
    FROM (
        SELECT
            eg.id,
            e.title AS exam_title,
            e.exam_date,
            eg.graded_at,
            e.max_score,
            tm.name_ar AS term_name,
            eg.numeric_score,
            eg.appreciation_grade,
            eg.notes
        FROM public.exam_grades eg
        JOIN public.exams e ON e.id = eg.exam_id
        LEFT JOIN public.terms tm ON tm.id = e.term_id
        WHERE eg.trainee_id = p_trainee_id AND eg.deleted_at IS NULL AND e.deleted_at IS NULL
        ORDER BY e.exam_date DESC
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_marathon_subs
    FROM (
        SELECT
            ms.id,
            ms.marathon_id,
            m.title AS marathon_title,
            tm.name_ar AS term_name,
            ms.is_submitted,
            CASE WHEN m.is_active THEN 'PUBLISHED' ELSE 'ENDED' END AS status,
            ms.total_score AS score,
            ms.appreciation_grade,
            (
                SELECT count(*)
                FROM public.marathon_trainee_answers a
                WHERE a.submission_id = ms.id
            ) AS answered_questions,
            (
                SELECT count(*)
                FROM public.marathon_questions q
                WHERE q.marathon_id = m.id AND q.status = 'PUBLISHED'
            ) AS total_questions,
            ms.submitted_at
        FROM public.marathon_trainee_submissions ms
        JOIN public.marathons m ON m.id = ms.marathon_id
        LEFT JOIN public.terms tm ON tm.id = m.term_id
        WHERE ms.trainee_id = p_trainee_id AND m.deleted_at IS NULL
        ORDER BY ms.submitted_at DESC NULLS LAST, ms.created_at DESC
    ) t;

    RETURN jsonb_build_object(
        'profile', row_to_json(v_profile),
        'attendance_summary', v_attendance_summary,
        'attendance_log', v_attendance_log,
        'exam_grades', v_exam_grades,
        'marathon_submissions', v_marathon_subs
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_trainee_full_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_trainee_full_profile(uuid) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. Align get_trainee_marathon_state with can_manage_marathon
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_trainee_marathon_state(p_marathon_id uuid, p_trainee_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_actor_id uuid := auth.uid();
    v_actor_role varchar;
    v_actor_group_id smallint;
BEGIN
    IF auth.role() = 'service_role' THEN
        RETURN public._unsafe_get_trainee_marathon_state(p_marathon_id, p_trainee_id);
    END IF;

    IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
    END IF;

    SELECT p.role_id, p.group_id
      INTO v_actor_role, v_actor_group_id
      FROM public.profiles AS p
     WHERE p.id = v_actor_id
       AND p.is_active IS TRUE
       AND p.deleted_at IS NULL;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
    END IF;

    IF public.is_admin_or_super_user() THEN
        RETURN public._unsafe_get_trainee_marathon_state(p_marathon_id, p_trainee_id);
    END IF;

    IF v_actor_id = p_trainee_id
       AND EXISTS (
            SELECT 1
              FROM public.marathons AS m
             WHERE m.id = p_marathon_id
               AND m.group_id = v_actor_group_id
               AND m.deleted_at IS NULL
       ) THEN
        RETURN public._unsafe_get_trainee_marathon_state(p_marathon_id, p_trainee_id);
    END IF;

    IF EXISTS (
        SELECT 1
          FROM public.profiles AS trainee
          JOIN public.marathons AS m
            ON m.group_id = trainee.group_id
         WHERE trainee.id = p_trainee_id
           AND trainee.role_id = 'trainee'
           AND trainee.deleted_at IS NULL
           AND m.id = p_marathon_id
           AND m.deleted_at IS NULL
           AND public.can_manage_marathon(m.group_id)
    ) THEN
        RETURN public._unsafe_get_trainee_marathon_state(p_marathon_id, p_trainee_id);
    END IF;

    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
END;
$function$;

REVOKE ALL ON FUNCTION public.get_trainee_marathon_state(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_trainee_marathon_state(uuid, uuid) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. Restrict Notification Dispatch RPCs & Fix '/profile' deep link
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dispatch_daily_verse_notification(
    p_force_send boolean DEFAULT false,
    p_mode character varying DEFAULT 'SEQUENTIAL'::character varying
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_last_date DATE;
    v_verse RECORD;
    v_user RECORD;
    v_count INT := 0;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.is_system_admin() THEN
        RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
    END IF;

    SELECT last_dispatch_date INTO v_last_date
    FROM public.daily_verse_dispatch_state WHERE id = 1;

    IF NOT p_force_send AND v_last_date IS NOT NULL AND v_last_date = CURRENT_DATE THEN
        RETURN jsonb_build_object('success', false, 'reason', 'REST_DAY_OR_ALREADY_SENT', 'message', 'تم الإرسال اليوم بالفعل، غداً يوم راحة وفق دورة الإرسال');
    END IF;

    IF p_mode = 'RANDOM' THEN
        SELECT * INTO v_verse FROM public.daily_verses
        WHERE deleted_at IS NULL AND is_sent = false
        ORDER BY RANDOM() LIMIT 1;
    ELSE
        SELECT * INTO v_verse FROM public.daily_verses
        WHERE deleted_at IS NULL AND is_sent = false
        ORDER BY display_order ASC LIMIT 1;
    END IF;

    IF v_verse.id IS NULL THEN
        UPDATE public.daily_verses SET is_sent = false WHERE deleted_at IS NULL;
        IF p_mode = 'RANDOM' THEN
            SELECT * INTO v_verse FROM public.daily_verses WHERE deleted_at IS NULL ORDER BY RANDOM() LIMIT 1;
        ELSE
            SELECT * INTO v_verse FROM public.daily_verses WHERE deleted_at IS NULL ORDER BY display_order ASC LIMIT 1;
        END IF;
    END IF;

    IF v_verse.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No verses found in verse bank');
    END IF;

    FOR v_user IN (SELECT id FROM public.profiles WHERE is_active = true AND deleted_at IS NULL) LOOP
        INSERT INTO public.notifications (
            recipient_id, category, title, body, action_url, is_read
        ) VALUES (
            v_user.id, 'DAILY_VERSE', 'آية اليوم 📖 ' || v_verse.reference,
            v_verse.verse_text || ' (' || v_verse.reference || ')',
            '/bible', false
        );
        v_count := v_count + 1;
    END LOOP;

    UPDATE public.daily_verses
    SET is_sent = true, last_sent_date = CURRENT_DATE, updated_at = NOW()
    WHERE id = v_verse.id;

    INSERT INTO public.daily_verse_dispatch_state (id, last_dispatch_date, last_verse_id, mode)
    VALUES (1, CURRENT_DATE, v_verse.id, p_mode)
    ON CONFLICT (id) DO UPDATE
    SET last_dispatch_date = CURRENT_DATE, last_verse_id = v_verse.id, mode = p_mode;

    RETURN jsonb_build_object(
        'success', true,
        'verse_id', v_verse.id,
        'reference', v_verse.reference,
        'recipients_count', v_count
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.dispatch_daily_verse_notification(boolean, varchar) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_daily_verse_notification(boolean, varchar) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.trigger_birthday_notifications()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_today_month INT := EXTRACT(MONTH FROM CURRENT_DATE);
    v_today_day INT := EXTRACT(DAY FROM CURRENT_DATE);
    v_person RECORD;
    v_template TEXT;
    v_owner_msg TEXT;
    v_all_users RECORD;
    v_total_created INT := 0;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.is_system_admin() THEN
        RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
    END IF;

    SELECT template_body INTO v_template FROM public.notification_templates WHERE template_key = 'BIRTHDAY';
    IF v_template IS NULL THEN
        v_template := 'كل سنة وأنت طيب يا {{student_name}} بمناسبة عيد ميلادك المبارك!';
    END IF;

    FOR v_person IN (
        SELECT id, full_name, group_id FROM public.profiles
        WHERE is_active = true
          AND deleted_at IS NULL
          AND birth_date IS NOT NULL
          AND EXTRACT(MONTH FROM birth_date) = v_today_month
          AND EXTRACT(DAY FROM birth_date) = v_today_day
    ) LOOP
        v_owner_msg := REPLACE(v_template, '{{student_name}}', v_person.full_name);

        INSERT INTO public.notifications (
            recipient_id, category, title, body, action_url, is_read
        ) VALUES (
            v_person.id, 'BIRTHDAY', 'عيد ميلاد مبارك! 🎉', v_owner_msg, '/notifications', false
        );
        v_total_created := v_total_created + 1;

        FOR v_all_users IN (
            SELECT id FROM public.profiles WHERE is_active = true AND deleted_at IS NULL AND id != v_person.id
        ) LOOP
            INSERT INTO public.notifications (
                recipient_id, category, title, body, action_url, is_read
            ) VALUES (
                v_all_users.id, 'BIRTHDAY', 'عيد ميلاد اليوم 🎂',
                'اليوم عيد ميلاد ' || v_person.full_name || '، نتمنى له عاماً مباركاً في رعاية المسيح.',
                '/notifications', false
            );
            v_total_created := v_total_created + 1;
        END LOOP;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'total_notifications', v_total_created);
END;
$function$;

REVOKE ALL ON FUNCTION public.trigger_birthday_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trigger_birthday_notifications() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.trigger_absence_notification(p_trainee_id uuid, p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_trainee_name VARCHAR;
    v_group_id SMALLINT;
    v_template TEXT;
    v_final_msg TEXT;
    v_servant RECORD;
    v_sec RECORD;
    v_count INT := 0;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND NOT public.is_system_admin()
       AND NOT EXISTS (
           SELECT 1 FROM public.profiles tp
           WHERE tp.id = p_trainee_id
             AND tp.deleted_at IS NULL
             AND public.is_secretariat_of_group(tp.group_id)
       ) THEN
        RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
    END IF;

    SELECT full_name, group_id INTO v_trainee_name, v_group_id
    FROM public.profiles WHERE id = p_trainee_id AND deleted_at IS NULL;

    IF v_trainee_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Trainee not found');
    END IF;

    SELECT template_body INTO v_template FROM public.notification_templates WHERE template_key = 'PASTORAL';
    IF v_template IS NULL THEN
        v_template := 'وحشتنا يا {{student_name}}، لاحظنا إنك ما حضرتش المرة اللي فاتت، مستنيينك الجمعة الجاية';
    END IF;

    v_final_msg := REPLACE(v_template, '{{student_name}}', v_trainee_name);

    INSERT INTO public.notifications (
        recipient_id, category, title, body, action_url, is_read
    ) VALUES (
        p_trainee_id, 'PASTORAL', 'افتقاد ومحبة', v_final_msg, '/attendance', false
    );
    v_count := v_count + 1;

    FOR v_servant IN (
        SELECT id FROM public.profiles
        WHERE role_id = 'servant' AND group_id = v_group_id AND is_active = true AND deleted_at IS NULL
    ) LOOP
        INSERT INTO public.notifications (
            recipient_id, category, title, body, action_url, is_read
        ) VALUES (
            v_servant.id, 'PASTORAL', 'تنبيه غياب متدرب للفرقة',
            'المتدرب ' || v_trainee_name || ' تغيب عن جلسة الجمعة، يرجى الافتقاد والمتابعة.',
            '/attendance', false
        );
        v_count := v_count + 1;
    END LOOP;

    FOR v_sec IN (
        SELECT id FROM public.profiles
        WHERE role_id = 'secretariat' AND group_id = v_group_id AND is_active = true AND deleted_at IS NULL
    ) LOOP
        INSERT INTO public.notifications (
            recipient_id, category, title, body, action_url, is_read
        ) VALUES (
            v_sec.id, 'PASTORAL', 'تسجيل غياب متدرب',
            'تم تسجيل غياب المتدرب ' || v_trainee_name || ' بالفرقة.',
            '/attendance', false
        );
        v_count := v_count + 1;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'notifications_created', v_count, 'message', v_final_msg);
END;
$function$;

REVOKE ALL ON FUNCTION public.trigger_absence_notification(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trigger_absence_notification(uuid, uuid) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Mitigate user enumeration in username_to_email & fix search_bible_content
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.username_to_email(p_identifier text)
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_clean text := lower(trim(COALESCE(p_identifier, '')));
    v_email text;
BEGIN
    IF v_clean = '' THEN
        RETURN NULL;
    END IF;

    SELECT u.email INTO v_email
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.deleted_at IS NULL
      AND p.is_active
      AND (lower(p.username) = v_clean OR lower(u.email) = v_clean)
    LIMIT 1;

    -- Return a synthetic deterministic address when no account matches so callers
    -- cannot distinguish unknown usernames from wrong passwords via RPC response.
    IF v_email IS NULL THEN
        IF position('@' in v_clean) > 0 THEN
            RETURN v_clean;
        END IF;
        RETURN v_clean || '@elkarooz-school.com';
    END IF;

    RETURN v_email;
END;
$function$;

REVOKE ALL ON FUNCTION public.username_to_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.username_to_email(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.search_bible_content(p_query text, p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_clean_query TEXT := trim(COALESCE(p_query, ''));
    v_escaped TEXT;
    v_safe_limit INT := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
    v_verses JSONB;
BEGIN
    IF v_clean_query = '' THEN
        RETURN '[]'::jsonb;
    END IF;

    v_escaped := replace(replace(replace(v_clean_query, '\', '\\'), '%', '\%'), '_', '\_');

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_verses
    FROM (
        SELECT
            v.id AS verse_id,
            b.id AS book_id,
            b.name_ar AS book_name,
            c.chapter_number,
            v.verse_number,
            v.text_ar,
            v.source_url
        FROM public.bible_verses v
        JOIN public.bible_chapters c ON c.id = v.chapter_id
        JOIN public.bible_books b ON b.id = v.book_id
        WHERE v.text_clean ILIKE '%' || v_escaped || '%' ESCAPE '\'
           OR v.text_ar ILIKE '%' || v_escaped || '%' ESCAPE '\'
        ORDER BY b.order_index, c.chapter_number, v.verse_number
        LIMIT v_safe_limit
    ) t;

    RETURN v_verses;
END;
$function$;

REVOKE ALL ON FUNCTION public.search_bible_content(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_bible_content(text, integer) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 7. Trigger, Policy & Column-Integrity Hardening
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_attendance_thursday_freeze ON public.attendance_records;
CREATE TRIGGER trg_attendance_thursday_freeze
BEFORE INSERT OR UPDATE OR DELETE ON public.attendance_records
FOR EACH ROW EXECUTE FUNCTION public.check_attendance_thursday_lock();

DROP TRIGGER IF EXISTS trg_profiles_guard_privilege ON public.profiles;

DROP POLICY IF EXISTS "Delete own feed post" ON public.feed_posts;
DROP POLICY IF EXISTS "Delete own comment" ON public.post_comments;

CREATE OR REPLACE FUNCTION public.guard_feed_authorship()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.author_id IS DISTINCT FROM auth.uid()
           AND NOT public.is_admin_or_super_user() THEN
            RAISE EXCEPTION 'author_id must be your own account'
                USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.author_id IS DISTINCT FROM OLD.author_id
       AND NOT public.is_admin_or_super_user() THEN
        RAISE EXCEPTION 'author_id cannot be reassigned'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.created_at IS DISTINCT FROM OLD.created_at
       AND auth.role() IS DISTINCT FROM 'service_role'
       AND NOT public.is_admin_or_super_user() THEN
        RAISE EXCEPTION 'created_at cannot be modified'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_notification_update_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
    IF auth.role() = 'service_role' OR public.is_system_admin() THEN
        RETURN NEW;
    END IF;

    IF NEW.recipient_id IS DISTINCT FROM OLD.recipient_id
       OR NEW.category IS DISTINCT FROM OLD.category
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.body IS DISTINCT FROM OLD.body
       OR NEW.action_url IS DISTINCT FROM OLD.action_url
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Only notification read state may be updated'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_notification_update_columns ON public.notifications;
CREATE TRIGGER trg_guard_notification_update_columns
BEFORE UPDATE ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.guard_notification_update_columns();

COMMIT;
