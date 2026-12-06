-- =============================================================================
-- Migration: 20261206010100_fix_attendance_session_columns_in_profile_rpcs.sql
-- Purpose:
--   Fix runtime 42703 column errors in get_trainee_attendance_summary(uuid) and
--   get_trainee_full_profile(uuid) where attendance_sessions was queried for
--   non-existent columns (deleted_at, lecture_id).
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_trainee_attendance_summary(p_trainee_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_group SMALLINT;
    v_caller_role VARCHAR(32);
    v_total_sessions INT := 0;
    v_present INT := 0;
    v_late INT := 0;
    v_excused INT := 0;
    v_absent INT := 0;
    v_percentage NUMERIC(5,2) := 0.00;
BEGIN
    SELECT group_id INTO v_group
    FROM public.profiles
    WHERE id = p_trainee_id AND deleted_at IS NULL;

    v_caller_role := public.get_current_user_role();

    IF NOT (
        (SELECT auth.uid()) = p_trainee_id
        OR public.is_admin_or_super_user()
        OR public.has_general_secretariat_permission('GRADE_EXAMS')
        OR public.has_general_secretariat_permission('MANAGE_MARATHON')
        OR (
            v_caller_role IN ('supervisor', 'servant', 'secretariat')
            AND v_group IS NOT NULL
            AND v_group = public.get_current_user_group()
        )
    ) THEN
        RAISE EXCEPTION 'غير مصرح لك بعرض سجل حضور هذا الدارس' USING ERRCODE = '42501';
    END IF;

    SELECT COUNT(*) INTO v_total_sessions
    FROM public.attendance_sessions s
    WHERE s.group_id = v_group;

    SELECT
        COUNT(*) FILTER (WHERE ar.status = 'PRESENT'),
        COUNT(*) FILTER (WHERE ar.status = 'LATE'),
        COUNT(*) FILTER (WHERE ar.status = 'EXCUSED'),
        COUNT(*) FILTER (WHERE ar.status = 'ABSENT')
    INTO v_present, v_late, v_excused, v_absent
    FROM public.attendance_records ar
    JOIN public.attendance_sessions s ON s.id = ar.session_id
    WHERE ar.trainee_id = p_trainee_id
      AND ar.deleted_at IS NULL;

    IF v_total_sessions > 0 THEN
        v_percentage := ROUND(((v_present + v_late)::numeric / v_total_sessions::numeric) * 100.0, 2);
    END IF;

    RETURN jsonb_build_object(
        'trainee_id', p_trainee_id,
        'group_id', v_group,
        'total_sessions', v_total_sessions,
        'present', v_present,
        'late', v_late,
        'excused', v_excused,
        'absent', v_absent,
        'attendance_percentage', v_percentage
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_trainee_attendance_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_trainee_attendance_summary(uuid) TO authenticated, service_role;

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
            NULL::text AS lecture_title,
            ar.status,
            ar.notes AS excuse_reason,
            ar.recorded_at
        FROM public.attendance_records ar
        JOIN public.attendance_sessions s ON s.id = ar.session_id
        WHERE ar.trainee_id = p_trainee_id AND ar.deleted_at IS NULL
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

COMMIT;
