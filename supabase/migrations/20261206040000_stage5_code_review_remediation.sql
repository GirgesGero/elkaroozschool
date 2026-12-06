-- Stage 5 Remediation: Role alignment (supervisor / secretariat / mp3_tracks),
-- bulk import existing-trainee password sync & scalar normalization,
-- and notification cadence / trainee deep-link fixes.

-- -----------------------------------------------------------------------------
-- 1. public.feed_posts INSERT policy: replace defunct 'super_user' with 'supervisor'
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Create feed posts as self (Staff only, not Trainees)" ON public.feed_posts;
CREATE POLICY "Create feed posts as self (Staff only, not Trainees)"
  ON public.feed_posts FOR INSERT TO authenticated
  WITH CHECK (
    ((public.get_current_user_role())::text = ANY (ARRAY['admin', 'supervisor', 'servant', 'secretariat']))
    AND ((author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user())
  );

-- -----------------------------------------------------------------------------
-- 2. public.media_assets INSERT & UPDATE policies: include supervisor & General Secretariat
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authorized staff insert media assets" ON public.media_assets;
CREATE POLICY "Authorized staff insert media assets"
  ON public.media_assets FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_or_super_user()
    OR (
      (
        public.is_servant_or_secretariat()
        OR ((public.get_current_user_role())::text = 'supervisor')
        OR EXISTS (
          SELECT 1
          FROM public.general_secretariat_members gm
          WHERE gm.profile_id = (SELECT auth.uid())
            AND gm.is_active = true
        )
      )
      AND (
        (group_id = public.get_current_user_group())
        OR (group_id IS NULL)
        OR EXISTS (
          SELECT 1
          FROM public.general_secretariat_members gm
          WHERE gm.profile_id = (SELECT auth.uid())
            AND gm.is_active = true
        )
      )
      AND (uploaded_by = (SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "Owners and admins delete media assets" ON public.media_assets;
CREATE POLICY "Owners and admins delete media assets"
  ON public.media_assets FOR UPDATE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR (
      (uploaded_by = (SELECT auth.uid()))
      AND (
        (group_id = public.get_current_user_group())
        OR (group_id IS NULL)
        OR EXISTS (
          SELECT 1
          FROM public.general_secretariat_members gm
          WHERE gm.profile_id = (SELECT auth.uid())
            AND gm.is_active = true
        )
      )
    )
  )
  WITH CHECK (
    public.is_admin_or_super_user()
    OR (
      (uploaded_by = (SELECT auth.uid()))
      AND (
        (group_id = public.get_current_user_group())
        OR (group_id IS NULL)
        OR EXISTS (
          SELECT 1
          FROM public.general_secretariat_members gm
          WHERE gm.profile_id = (SELECT auth.uid())
            AND gm.is_active = true
        )
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 3. public.mp3_tracks write policies: require MANAGE_LECTURES or group secretariat
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Insert mp3 tracks" ON public.mp3_tracks;
CREATE POLICY "Insert mp3 tracks"
  ON public.mp3_tracks FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id)
    OR public.is_secretariat_of_group(group_id)
  );

DROP POLICY IF EXISTS "Update mp3 tracks" ON public.mp3_tracks;
CREATE POLICY "Update mp3 tracks"
  ON public.mp3_tracks FOR UPDATE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id)
    OR public.is_secretariat_of_group(group_id)
  )
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id)
    OR public.is_secretariat_of_group(group_id)
  );

DROP POLICY IF EXISTS "Delete mp3 tracks" ON public.mp3_tracks;
CREATE POLICY "Delete mp3 tracks"
  ON public.mp3_tracks FOR DELETE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id)
    OR public.is_secretariat_of_group(group_id)
  );

-- -----------------------------------------------------------------------------
-- 4. public.get_my_capabilities(): align effective_permissions for group secretariat
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_capabilities()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_is_admin boolean := false;
  v_is_group_sec boolean := false;
  v_is_gen_sec boolean := false;
  v_servant_perms text[] := ARRAY[]::text[];
  v_gen_sec_perms text[] := ARRAY[]::text[];
  v_effective_perms text[] := ARRAY[]::text[];
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'authenticated', false,
      'user_id', NULL,
      'role_id', NULL,
      'group_id', NULL,
      'is_active', false,
      'is_system_admin', false,
      'is_group_secretariat', false,
      'is_general_secretariat_member', false,
      'servant_permissions', '[]'::jsonb,
      'general_secretariat_permissions', '[]'::jsonb,
      'effective_permissions', '[]'::jsonb
    );
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles
  WHERE id = v_uid
    AND deleted_at IS NULL;

  IF NOT FOUND OR v_profile.is_active IS DISTINCT FROM true THEN
    RETURN jsonb_build_object(
      'authenticated', false,
      'user_id', v_uid,
      'role_id', v_profile.role_id,
      'group_id', v_profile.group_id,
      'is_active', COALESCE(v_profile.is_active, false),
      'is_system_admin', false,
      'is_group_secretariat', false,
      'is_general_secretariat_member', false,
      'servant_permissions', '[]'::jsonb,
      'general_secretariat_permissions', '[]'::jsonb,
      'effective_permissions', '[]'::jsonb
    );
  END IF;

  v_is_admin := ((v_profile.role_id)::text = 'admin');

  SELECT EXISTS (
    SELECT 1
    FROM public.group_secretariat gs
    WHERE gs.profile_id = v_uid
      AND gs.is_active = true
  ) INTO v_is_group_sec;

  SELECT EXISTS (
    SELECT 1
    FROM public.general_secretariat_members gm
    WHERE gm.profile_id = v_uid
      AND gm.is_active = true
  ) INTO v_is_gen_sec;

  SELECT COALESCE(array_agg(DISTINCT sp.permission_id::text ORDER BY sp.permission_id::text), ARRAY[]::text[])
  INTO v_servant_perms
  FROM public.servant_permissions sp
  WHERE sp.profile_id = v_uid;

  IF v_is_gen_sec THEN
    SELECT COALESCE(array_agg(DISTINCT gp.permission_id::text ORDER BY gp.permission_id::text), ARRAY[]::text[])
    INTO v_gen_sec_perms
    FROM public.general_secretariat_permissions gp
    WHERE gp.profile_id = v_uid;
  END IF;

  IF v_is_admin THEN
    v_effective_perms := ARRAY[
      'GRADE_EXAMS',
      'MANAGE_BOOKS',
      'MANAGE_CURRICULUM',
      'MANAGE_LECTURES',
      'MANAGE_MARATHON'
    ];
  ELSE
    SELECT COALESCE(array_agg(DISTINCT perm ORDER BY perm), ARRAY[]::text[])
    INTO v_effective_perms
    FROM (
      SELECT unnest(v_servant_perms) AS perm
      UNION
      SELECT unnest(v_gen_sec_perms) AS perm
      UNION
      SELECT unnest(
        CASE
          WHEN v_is_group_sec THEN ARRAY['MANAGE_CURRICULUM', 'MANAGE_LECTURES', 'MANAGE_MARATHON']
          ELSE ARRAY[]::text[]
        END
      ) AS perm
    ) u;
  END IF;

  RETURN jsonb_build_object(
    'authenticated', true,
    'user_id', v_profile.id,
    'role_id', v_profile.role_id,
    'group_id', v_profile.group_id,
    'is_active', v_profile.is_active,
    'is_system_admin', v_is_admin,
    'is_group_secretariat', v_is_group_sec,
    'is_general_secretariat_member', v_is_gen_sec,
    'servant_permissions', to_jsonb(v_servant_perms),
    'general_secretariat_permissions', to_jsonb(v_gen_sec_perms),
    'effective_permissions', to_jsonb(v_effective_perms)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_capabilities() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_capabilities() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. public.import_trainees_bulk_atomic: scalar normalization + existing-trainee password/metadata sync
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

    IF p_batch_json IS NOT NULL AND jsonb_typeof(p_batch_json) = 'string' THEN
        p_batch_json := (p_batch_json #>> '{}')::jsonb;
    END IF;

    IF p_batch_json IS NULL OR jsonb_typeof(p_batch_json) IS DISTINCT FROM 'array' THEN
        p_batch_json := '[]'::jsonb;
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

            v_raw_password := NULLIF(TRIM(COALESCE(v_row->>'password', '')), '');
            UPDATE auth.users
            SET encrypted_password = CASE
                    WHEN v_raw_password IS NOT NULL
                        THEN extensions.crypt(v_raw_password, extensions.gen_salt('bf'))
                    ELSE encrypted_password
                END,
                raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('group_id', v_group_id),
                raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_full_name),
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
-- 6. Daily verse every-other-day cadence & trainee pastoral notification deep link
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

    -- SRS 8.3: every-other-day cadence (send day -> rest day -> send day) unless forced by admin.
    IF NOT p_force_send AND v_last_date IS NOT NULL AND v_last_date >= (CURRENT_DATE - 1) THEN
        RETURN jsonb_build_object('success', false, 'reason', 'REST_DAY_OR_ALREADY_SENT', 'message', 'اليوم يوم راحة أو تم الإرسال بالفعل وفق دورة يوم بعد يوم');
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

    -- Trainees are denied /attendance by routeAccess; route their pastoral notification to /notifications.
    INSERT INTO public.notifications (
        recipient_id, category, title, body, action_url, is_read
    ) VALUES (
        p_trainee_id, 'PASTORAL', 'افتقاد ومحبة', v_final_msg, '/notifications', false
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
