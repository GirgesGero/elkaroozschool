-- =============================================================================
-- EL KAROOZ SCHOOL — STAGE 2: PERFORMANCE, RLS CONSOLIDATION & CAPABILITIES RPC
-- Date: 2026-12-06
-- Purpose:
--   1. Create covering B-tree indexes for all 79 unindexed foreign keys in public.
--   2. Harden SECURITY DEFINER trigger functions & internal permit/reset tables.
--   3. Eliminate all auth_rls_initplan warnings ((SELECT auth.uid())) and
--      multiple_permissive_policies overlaps across public tables, while
--      tightening global gallery write guards.
--   4. Revoke unnecessary anon DML privileges on public tables (defense-in-depth).
--   5. Expose unified public.get_my_capabilities() RPC as single source of truth.
-- =============================================================================

-- =============================================================================
-- 1. COVERING INDEXES FOR ALL UNINDEXED FOREIGN KEYS
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_attendance_records_deleted_by ON public.attendance_records(deleted_by);
CREATE INDEX IF NOT EXISTS idx_attendance_records_recorded_by ON public.attendance_records(recorded_by);

CREATE INDEX IF NOT EXISTS idx_backup_records_created_by ON public.backup_records(created_by);
CREATE INDEX IF NOT EXISTS idx_backup_records_deleted_by ON public.backup_records(deleted_by);

CREATE INDEX IF NOT EXISTS idx_bible_books_testament_id ON public.bible_books(testament_id);
CREATE INDEX IF NOT EXISTS idx_bible_commentaries_source_id ON public.bible_commentaries(source_id);
CREATE INDEX IF NOT EXISTS idx_bible_content_versions_created_by ON public.bible_content_versions(created_by);
CREATE INDEX IF NOT EXISTS idx_bible_word_commentaries_source_id ON public.bible_word_commentaries(source_id);

CREATE INDEX IF NOT EXISTS idx_books_category_id ON public.books(category_id);
CREATE INDEX IF NOT EXISTS idx_books_created_by ON public.books(created_by);
CREATE INDEX IF NOT EXISTS idx_books_deleted_by ON public.books(deleted_by);
CREATE INDEX IF NOT EXISTS idx_books_group_id ON public.books(group_id);

CREATE INDEX IF NOT EXISTS idx_curriculum_days_created_by ON public.curriculum_days(created_by);
CREATE INDEX IF NOT EXISTS idx_curriculum_days_deleted_by ON public.curriculum_days(deleted_by);
CREATE INDEX IF NOT EXISTS idx_curriculum_days_published_by ON public.curriculum_days(published_by);
CREATE INDEX IF NOT EXISTS idx_curriculum_days_term_id ON public.curriculum_days(term_id);

CREATE INDEX IF NOT EXISTS idx_curriculum_entries_audio_asset_id ON public.curriculum_entries(audio_asset_id);
CREATE INDEX IF NOT EXISTS idx_curriculum_entries_created_by ON public.curriculum_entries(created_by);
CREATE INDEX IF NOT EXISTS idx_curriculum_entries_day_id ON public.curriculum_entries(day_id);
CREATE INDEX IF NOT EXISTS idx_curriculum_entries_deleted_by ON public.curriculum_entries(deleted_by);
CREATE INDEX IF NOT EXISTS idx_curriculum_entries_group_id ON public.curriculum_entries(group_id);
CREATE INDEX IF NOT EXISTS idx_curriculum_entries_published_by ON public.curriculum_entries(published_by);

CREATE INDEX IF NOT EXISTS idx_curriculum_revisions_changed_by ON public.curriculum_revisions(changed_by);

CREATE INDEX IF NOT EXISTS idx_curriculums_created_by ON public.curriculums(created_by);
CREATE INDEX IF NOT EXISTS idx_curriculums_deleted_by ON public.curriculums(deleted_by);

CREATE INDEX IF NOT EXISTS idx_daily_verse_dispatch_state_last_verse_id ON public.daily_verse_dispatch_state(last_verse_id);
CREATE INDEX IF NOT EXISTS idx_daily_verses_created_by ON public.daily_verses(created_by);
CREATE INDEX IF NOT EXISTS idx_daily_verses_deleted_by ON public.daily_verses(deleted_by);

CREATE INDEX IF NOT EXISTS idx_exam_grades_deleted_by ON public.exam_grades(deleted_by);
CREATE INDEX IF NOT EXISTS idx_exam_grades_graded_by ON public.exam_grades(graded_by);

CREATE INDEX IF NOT EXISTS idx_exams_created_by ON public.exams(created_by);
CREATE INDEX IF NOT EXISTS idx_exams_deleted_by ON public.exams(deleted_by);

CREATE INDEX IF NOT EXISTS idx_feed_posts_deleted_by ON public.feed_posts(deleted_by);

CREATE INDEX IF NOT EXISTS idx_gallery_albums_category_id ON public.gallery_albums(category_id);
CREATE INDEX IF NOT EXISTS idx_gallery_albums_created_by ON public.gallery_albums(created_by);
CREATE INDEX IF NOT EXISTS idx_gallery_albums_deleted_by ON public.gallery_albums(deleted_by);
CREATE INDEX IF NOT EXISTS idx_gallery_albums_group_id ON public.gallery_albums(group_id);

CREATE INDEX IF NOT EXISTS idx_gallery_items_album_id ON public.gallery_items(album_id);
CREATE INDEX IF NOT EXISTS idx_gallery_items_deleted_by ON public.gallery_items(deleted_by);
CREATE INDEX IF NOT EXISTS idx_gallery_items_group_id ON public.gallery_items(group_id);

CREATE INDEX IF NOT EXISTS idx_general_secretariat_members_appointed_by ON public.general_secretariat_members(appointed_by);
CREATE INDEX IF NOT EXISTS idx_general_secretariat_permissions_granted_by ON public.general_secretariat_permissions(granted_by);
CREATE INDEX IF NOT EXISTS idx_general_secretariat_permissions_permission_id ON public.general_secretariat_permissions(permission_id);

CREATE INDEX IF NOT EXISTS idx_group_secretariat_appointed_by ON public.group_secretariat(appointed_by);
CREATE INDEX IF NOT EXISTS idx_group_secretariat_group_id ON public.group_secretariat(group_id);

CREATE INDEX IF NOT EXISTS idx_import_history_created_by ON public.import_history(created_by);
CREATE INDEX IF NOT EXISTS idx_lecturers_deleted_by ON public.lecturers(deleted_by);

CREATE INDEX IF NOT EXISTS idx_lectures_created_by ON public.lectures(created_by);
CREATE INDEX IF NOT EXISTS idx_lectures_deleted_by ON public.lectures(deleted_by);

CREATE INDEX IF NOT EXISTS idx_marathon_question_revisions_changed_by ON public.marathon_question_revisions(changed_by);
CREATE INDEX IF NOT EXISTS idx_marathon_question_revisions_section_id ON public.marathon_question_revisions(section_id);
CREATE INDEX IF NOT EXISTS idx_marathon_questions_published_by ON public.marathon_questions(published_by);
CREATE INDEX IF NOT EXISTS idx_marathon_trainee_submissions_reopened_by ON public.marathon_trainee_submissions(reopened_by);

CREATE INDEX IF NOT EXISTS idx_marathons_created_by ON public.marathons(created_by);
CREATE INDEX IF NOT EXISTS idx_marathons_deleted_by ON public.marathons(deleted_by);

CREATE INDEX IF NOT EXISTS idx_media_assets_deleted_by ON public.media_assets(deleted_by);
CREATE INDEX IF NOT EXISTS idx_media_assets_group_id ON public.media_assets(group_id);

CREATE INDEX IF NOT EXISTS idx_mp3_tracks_created_by ON public.mp3_tracks(created_by);
CREATE INDEX IF NOT EXISTS idx_mp3_tracks_deleted_by ON public.mp3_tracks(deleted_by);
CREATE INDEX IF NOT EXISTS idx_mp3_tracks_group_id ON public.mp3_tracks(group_id);
CREATE INDEX IF NOT EXISTS idx_mp3_tracks_lecturer_id ON public.mp3_tracks(lecturer_id);

CREATE INDEX IF NOT EXISTS idx_notification_templates_updated_by ON public.notification_templates(updated_by);

CREATE INDEX IF NOT EXISTS idx_post_comments_deleted_by ON public.post_comments(deleted_by);
CREATE INDEX IF NOT EXISTS idx_post_comments_post_id ON public.post_comments(post_id);

CREATE INDEX IF NOT EXISTS idx_profiles_deleted_by ON public.profiles(deleted_by);
CREATE INDEX IF NOT EXISTS idx_profiles_role_id ON public.profiles(role_id);

CREATE INDEX IF NOT EXISTS idx_researches_category_id ON public.researches(category_id);
CREATE INDEX IF NOT EXISTS idx_researches_created_by ON public.researches(created_by);
CREATE INDEX IF NOT EXISTS idx_researches_deleted_by ON public.researches(deleted_by);
CREATE INDEX IF NOT EXISTS idx_researches_group_id ON public.researches(group_id);

CREATE INDEX IF NOT EXISTS idx_servant_permissions_granted_by ON public.servant_permissions(granted_by);
CREATE INDEX IF NOT EXISTS idx_servant_permissions_permission_id ON public.servant_permissions(permission_id);

CREATE INDEX IF NOT EXISTS idx_system_reset_gate_active_run_id ON public.system_reset_gate(active_run_id);
CREATE INDEX IF NOT EXISTS idx_system_reset_runs_actor_id ON public.system_reset_runs(actor_id);
CREATE INDEX IF NOT EXISTS idx_system_reset_runs_backup_id ON public.system_reset_runs(backup_id);
CREATE INDEX IF NOT EXISTS idx_system_reset_write_permits_run_id ON public.system_reset_write_permits(run_id);

CREATE INDEX IF NOT EXISTS idx_terms_deleted_by ON public.terms(deleted_by);
CREATE INDEX IF NOT EXISTS idx_terms_group_id ON public.terms(group_id);

CREATE INDEX IF NOT EXISTS idx_word_dictionary_mappings_dictionary_entry_id ON public.word_dictionary_mappings(dictionary_entry_id);


-- =============================================================================
-- 2. TRIGGER FUNCTION HARDENING & INTERNAL TABLES RLS POLICIES
-- =============================================================================
CREATE OR REPLACE FUNCTION public.guard_notification_update_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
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
$$;

REVOKE EXECUTE ON FUNCTION public.guard_notification_update_columns() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_profile_privilege_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_transfer_permitted boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.role_id IS DISTINCT FROM OLD.role_id THEN
    SELECT EXISTS (
      SELECT 1 FROM public.system_admin_role_change_permits p
      WHERE p.transaction_id = txid_current()
        AND (p.actor_id = auth.uid() OR (auth.uid() IS NULL AND session_user = 'postgres'))
        AND p.profile_id = OLD.id AND p.old_role_id = OLD.role_id
        AND p.new_role_id = NEW.role_id
    ) INTO v_transfer_permitted;
  END IF;

  IF auth.uid() IS NOT NULL AND NOT public.is_system_admin() AND NOT v_transfer_permitted
     AND (
       NEW.role_id IS DISTINCT FROM OLD.role_id
       OR NEW.group_id IS DISTINCT FROM OLD.group_id
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
       OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by
       OR NEW.username IS DISTINCT FROM OLD.username
     ) THEN
    RAISE EXCEPTION 'Sensitive profile fields may only be changed by the system administrator'
      USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_profile_privilege_columns() FROM PUBLIC, anon, authenticated;

-- Internal system tables: explicit policies eliminate rls_enabled_no_policy lints
DROP POLICY IF EXISTS "Admin read system reset runs" ON public.system_reset_runs;
CREATE POLICY "Admin read system reset runs"
  ON public.system_reset_runs FOR SELECT TO authenticated
  USING (public.is_system_admin());

DROP POLICY IF EXISTS "Admin read system reset gate" ON public.system_reset_gate;
CREATE POLICY "Admin read system reset gate"
  ON public.system_reset_gate FOR SELECT TO authenticated
  USING (public.is_system_admin());

DROP POLICY IF EXISTS "Deny direct client access" ON public.system_admin_role_change_permits;
CREATE POLICY "Deny direct client access"
  ON public.system_admin_role_change_permits FOR ALL TO authenticated, anon
  USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "Deny direct client access" ON public.system_reset_auth_delete_permits;
CREATE POLICY "Deny direct client access"
  ON public.system_reset_auth_delete_permits FOR ALL TO authenticated, anon
  USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "Deny direct client access" ON public.system_reset_run_assets;
CREATE POLICY "Deny direct client access"
  ON public.system_reset_run_assets FOR ALL TO authenticated, anon
  USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "Deny direct client access" ON public.system_reset_run_users;
CREATE POLICY "Deny direct client access"
  ON public.system_reset_run_users FOR ALL TO authenticated, anon
  USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "Deny direct client access" ON public.system_reset_write_permits;
CREATE POLICY "Deny direct client access"
  ON public.system_reset_write_permits FOR ALL TO authenticated, anon
  USING (false) WITH CHECK (false);


-- =============================================================================
-- 3. RLS INITPLAN OPTIMIZATION & POLICY CONSOLIDATION
-- =============================================================================

-- 3.1 attendance_records
DROP POLICY IF EXISTS "Secretariat record attendance" ON public.attendance_records;
DROP POLICY IF EXISTS "Read attendance records in same group" ON public.attendance_records;
DROP POLICY IF EXISTS "Supervisor read attendance records in own group" ON public.attendance_records;
DROP POLICY IF EXISTS "Read attendance records" ON public.attendance_records;
DROP POLICY IF EXISTS "Secretariat insert attendance records" ON public.attendance_records;
DROP POLICY IF EXISTS "Secretariat update attendance records" ON public.attendance_records;
DROP POLICY IF EXISTS "Secretariat delete attendance records" ON public.attendance_records;

CREATE POLICY "Read attendance records"
  ON public.attendance_records FOR SELECT TO authenticated
  USING (
    (trainee_id = (SELECT auth.uid()))
    OR public.is_system_admin()
    OR public.is_secretariat_of_group(group_id)
    OR (
      (group_id = public.get_current_user_group())
      AND ((public.get_current_user_role())::text = ANY (ARRAY['servant', 'secretariat', 'supervisor', 'admin', 'super_user']))
    )
  );

CREATE POLICY "Secretariat insert attendance records"
  ON public.attendance_records FOR INSERT TO authenticated
  WITH CHECK (public.is_secretariat_of_group(group_id));

CREATE POLICY "Secretariat update attendance records"
  ON public.attendance_records FOR UPDATE TO authenticated
  USING (public.is_secretariat_of_group(group_id))
  WITH CHECK (public.is_secretariat_of_group(group_id));

CREATE POLICY "Secretariat delete attendance records"
  ON public.attendance_records FOR DELETE TO authenticated
  USING (public.is_secretariat_of_group(group_id));


-- 3.2 attendance_sessions
DROP POLICY IF EXISTS "Secretariat manage attendance sessions" ON public.attendance_sessions;
DROP POLICY IF EXISTS "Read attendance in same group" ON public.attendance_sessions;
DROP POLICY IF EXISTS "Read attendance sessions" ON public.attendance_sessions;
DROP POLICY IF EXISTS "Secretariat insert attendance sessions" ON public.attendance_sessions;
DROP POLICY IF EXISTS "Secretariat update attendance sessions" ON public.attendance_sessions;
DROP POLICY IF EXISTS "Secretariat delete attendance sessions" ON public.attendance_sessions;

CREATE POLICY "Read attendance sessions"
  ON public.attendance_sessions FOR SELECT TO authenticated
  USING (
    (group_id = public.get_current_user_group())
    OR public.is_secretariat_of_group(group_id)
    OR public.is_admin_or_super_user()
  );

CREATE POLICY "Secretariat insert attendance sessions"
  ON public.attendance_sessions FOR INSERT TO authenticated
  WITH CHECK (public.is_secretariat_of_group(group_id));

CREATE POLICY "Secretariat update attendance sessions"
  ON public.attendance_sessions FOR UPDATE TO authenticated
  USING (public.is_secretariat_of_group(group_id))
  WITH CHECK (public.is_secretariat_of_group(group_id));

CREATE POLICY "Secretariat delete attendance sessions"
  ON public.attendance_sessions FOR DELETE TO authenticated
  USING (public.is_secretariat_of_group(group_id));


-- 3.3 audit_logs (drop exact duplicate)
DROP POLICY IF EXISTS "Admin view audit logs" ON public.audit_logs;


-- 3.4 bible_content_versions (split FOR ALL so SELECT doesn't overlap public read)
DROP POLICY IF EXISTS "Manage bible versions" ON public.bible_content_versions;
DROP POLICY IF EXISTS "Admin insert bible versions" ON public.bible_content_versions;
DROP POLICY IF EXISTS "Admin update bible versions" ON public.bible_content_versions;
DROP POLICY IF EXISTS "Admin delete bible versions" ON public.bible_content_versions;

CREATE POLICY "Admin insert bible versions"
  ON public.bible_content_versions FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin update bible versions"
  ON public.bible_content_versions FOR UPDATE TO authenticated
  USING (public.is_admin_or_super_user())
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin delete bible versions"
  ON public.bible_content_versions FOR DELETE TO authenticated
  USING (public.is_admin_or_super_user());


-- 3.5 books
DROP POLICY IF EXISTS "Manage books with permission" ON public.books;
DROP POLICY IF EXISTS "Authenticated read books" ON public.books;
DROP POLICY IF EXISTS "Read books" ON public.books;
DROP POLICY IF EXISTS "Insert books with permission" ON public.books;
DROP POLICY IF EXISTS "Update books with permission" ON public.books;
DROP POLICY IF EXISTS "Delete books with permission" ON public.books;

CREATE POLICY "Read books"
  ON public.books FOR SELECT TO authenticated
  USING (
    (deleted_at IS NULL)
    OR public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id)
  );

CREATE POLICY "Insert books with permission"
  ON public.books FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id));

CREATE POLICY "Update books with permission"
  ON public.books FOR UPDATE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id))
  WITH CHECK (public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id));

CREATE POLICY "Delete books with permission"
  ON public.books FOR DELETE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id));


-- 3.6 categories (keep "Public read categories", split management writes)
DROP POLICY IF EXISTS "Read categories" ON public.categories;
DROP POLICY IF EXISTS "Manage categories" ON public.categories;
DROP POLICY IF EXISTS "Staff insert categories" ON public.categories;
DROP POLICY IF EXISTS "Staff update categories" ON public.categories;
DROP POLICY IF EXISTS "Staff delete categories" ON public.categories;

CREATE POLICY "Staff insert categories"
  ON public.categories FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.has_servant_permission('MANAGE_BOOKS'::character varying)
    OR public.has_servant_permission('MANAGE_LIBRARY'::character varying)
  );

CREATE POLICY "Staff update categories"
  ON public.categories FOR UPDATE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.has_servant_permission('MANAGE_BOOKS'::character varying)
    OR public.has_servant_permission('MANAGE_LIBRARY'::character varying)
  )
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.has_servant_permission('MANAGE_BOOKS'::character varying)
    OR public.has_servant_permission('MANAGE_LIBRARY'::character varying)
  );

CREATE POLICY "Staff delete categories"
  ON public.categories FOR DELETE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.has_servant_permission('MANAGE_BOOKS'::character varying)
    OR public.has_servant_permission('MANAGE_LIBRARY'::character varying)
  );


-- 3.7 curriculum_days & curriculum_entries
DROP POLICY IF EXISTS "Manage curriculum days in authorized scope" ON public.curriculum_days;
DROP POLICY IF EXISTS "Read curriculum days in authorized scope" ON public.curriculum_days;
DROP POLICY IF EXISTS "Insert curriculum days in authorized scope" ON public.curriculum_days;
DROP POLICY IF EXISTS "Update curriculum days in authorized scope" ON public.curriculum_days;
DROP POLICY IF EXISTS "Delete curriculum days in authorized scope" ON public.curriculum_days;

CREATE POLICY "Read curriculum days in authorized scope"
  ON public.curriculum_days FOR SELECT TO authenticated
  USING (
    ((group_id = public.get_current_user_group()) AND ((status)::text = 'PUBLISHED'::text) AND (deleted_at IS NULL))
    OR public.can_manage_curriculum(group_id)
  );

CREATE POLICY "Insert curriculum days in authorized scope"
  ON public.curriculum_days FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_curriculum(group_id));

CREATE POLICY "Update curriculum days in authorized scope"
  ON public.curriculum_days FOR UPDATE TO authenticated
  USING (public.can_manage_curriculum(group_id))
  WITH CHECK (public.can_manage_curriculum(group_id));

CREATE POLICY "Delete curriculum days in authorized scope"
  ON public.curriculum_days FOR DELETE TO authenticated
  USING (public.can_manage_curriculum(group_id));

DROP POLICY IF EXISTS "Manage curriculum entries in authorized scope" ON public.curriculum_entries;
DROP POLICY IF EXISTS "Read curriculum entries in authorized scope" ON public.curriculum_entries;
DROP POLICY IF EXISTS "Insert curriculum entries in authorized scope" ON public.curriculum_entries;
DROP POLICY IF EXISTS "Update curriculum entries in authorized scope" ON public.curriculum_entries;
DROP POLICY IF EXISTS "Delete curriculum entries in authorized scope" ON public.curriculum_entries;

CREATE POLICY "Read curriculum entries in authorized scope"
  ON public.curriculum_entries FOR SELECT TO authenticated
  USING (
    ((group_id = public.get_current_user_group()) AND ((status)::text = 'PUBLISHED'::text) AND (deleted_at IS NULL))
    OR public.can_manage_curriculum(group_id)
  );

CREATE POLICY "Insert curriculum entries in authorized scope"
  ON public.curriculum_entries FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_curriculum(group_id));

CREATE POLICY "Update curriculum entries in authorized scope"
  ON public.curriculum_entries FOR UPDATE TO authenticated
  USING (public.can_manage_curriculum(group_id))
  WITH CHECK (public.can_manage_curriculum(group_id));

CREATE POLICY "Delete curriculum entries in authorized scope"
  ON public.curriculum_entries FOR DELETE TO authenticated
  USING (public.can_manage_curriculum(group_id));


-- 3.8 curriculum_revisions
DROP POLICY IF EXISTS "Create curriculum revisions in own group" ON public.curriculum_revisions;
CREATE POLICY "Create curriculum revisions in own group"
  ON public.curriculum_revisions FOR INSERT TO authenticated
  WITH CHECK (
    (EXISTS (
      SELECT 1 FROM public.curriculum_entries e
      WHERE e.id = curriculum_revisions.entry_id AND public.can_manage_curriculum(e.group_id)
    ))
    AND (changed_by = (SELECT auth.uid()))
  );


-- 3.9 curriculums
DROP POLICY IF EXISTS "Manage curriculums with permission" ON public.curriculums;
DROP POLICY IF EXISTS "Read curriculums in same group or authorized delegate" ON public.curriculums;
DROP POLICY IF EXISTS "Insert curriculums with permission" ON public.curriculums;
DROP POLICY IF EXISTS "Update curriculums with permission" ON public.curriculums;
DROP POLICY IF EXISTS "Delete curriculums with permission" ON public.curriculums;

CREATE POLICY "Read curriculums in same group or authorized delegate"
  ON public.curriculums FOR SELECT TO authenticated
  USING (
    ((group_id = public.get_current_user_group()) AND (deleted_at IS NULL))
    OR public.can_manage_group_permission('MANAGE_CURRICULUM'::text, group_id)
    OR public.is_system_admin()
  );

CREATE POLICY "Insert curriculums with permission"
  ON public.curriculums FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_group_permission('MANAGE_CURRICULUM'::text, group_id));

CREATE POLICY "Update curriculums with permission"
  ON public.curriculums FOR UPDATE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_CURRICULUM'::text, group_id))
  WITH CHECK (public.can_manage_group_permission('MANAGE_CURRICULUM'::text, group_id));

CREATE POLICY "Delete curriculums with permission"
  ON public.curriculums FOR DELETE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_CURRICULUM'::text, group_id));


-- 3.10 daily_verses
DROP POLICY IF EXISTS "Admin manage daily verses" ON public.daily_verses;
DROP POLICY IF EXISTS "Admin insert daily verses" ON public.daily_verses;
DROP POLICY IF EXISTS "Admin update daily verses" ON public.daily_verses;
DROP POLICY IF EXISTS "Admin delete daily verses" ON public.daily_verses;

CREATE POLICY "Admin insert daily verses"
  ON public.daily_verses FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin update daily verses"
  ON public.daily_verses FOR UPDATE TO authenticated
  USING (public.is_admin_or_super_user())
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin delete daily verses"
  ON public.daily_verses FOR DELETE TO authenticated
  USING (public.is_admin_or_super_user());


-- 3.11 exam_grades
DROP POLICY IF EXISTS "Authorized staff manage exam grades" ON public.exam_grades;
DROP POLICY IF EXISTS "Read exam grades" ON public.exam_grades;
DROP POLICY IF EXISTS "Authorized staff insert exam grades" ON public.exam_grades;
DROP POLICY IF EXISTS "Authorized staff update exam grades" ON public.exam_grades;
DROP POLICY IF EXISTS "Authorized staff delete exam grades" ON public.exam_grades;

CREATE POLICY "Read exam grades"
  ON public.exam_grades FOR SELECT TO authenticated
  USING (
    (trainee_id = (SELECT auth.uid()))
    OR (
      (group_id = public.get_current_user_group())
      AND ((public.get_current_user_role())::text = ANY (ARRAY['servant', 'secretariat', 'supervisor', 'admin']))
    )
    OR public.can_manage_group_permission('GRADE_EXAMS'::text, group_id)
  );

CREATE POLICY "Authorized staff insert exam grades"
  ON public.exam_grades FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_group_permission('GRADE_EXAMS'::text, group_id));

CREATE POLICY "Authorized staff update exam grades"
  ON public.exam_grades FOR UPDATE TO authenticated
  USING (public.can_manage_group_permission('GRADE_EXAMS'::text, group_id))
  WITH CHECK (public.can_manage_group_permission('GRADE_EXAMS'::text, group_id));

CREATE POLICY "Authorized staff delete exam grades"
  ON public.exam_grades FOR DELETE TO authenticated
  USING (public.can_manage_group_permission('GRADE_EXAMS'::text, group_id));


-- 3.12 exams
DROP POLICY IF EXISTS "System admin manage exams" ON public.exams;
DROP POLICY IF EXISTS "Read exams in authorized scope" ON public.exams;
DROP POLICY IF EXISTS "System admin insert exams" ON public.exams;
DROP POLICY IF EXISTS "System admin update exams" ON public.exams;
DROP POLICY IF EXISTS "System admin delete exams" ON public.exams;

CREATE POLICY "Read exams in authorized scope"
  ON public.exams FOR SELECT TO authenticated
  USING (
    (group_id = public.get_current_user_group())
    OR public.can_manage_group_permission('GRADE_EXAMS'::text, group_id)
    OR public.is_system_admin()
  );

CREATE POLICY "System admin insert exams"
  ON public.exams FOR INSERT TO authenticated
  WITH CHECK (public.is_system_admin());

CREATE POLICY "System admin update exams"
  ON public.exams FOR UPDATE TO authenticated
  USING (public.is_system_admin())
  WITH CHECK (public.is_system_admin());

CREATE POLICY "System admin delete exams"
  ON public.exams FOR DELETE TO authenticated
  USING (public.is_system_admin());


-- 3.13 feed_posts (initPlan fix)
DROP POLICY IF EXISTS "Create feed posts as self (Staff only, not Trainees)" ON public.feed_posts;
CREATE POLICY "Create feed posts as self (Staff only, not Trainees)"
  ON public.feed_posts FOR INSERT TO authenticated
  WITH CHECK (
    ((public.get_current_user_role())::text = ANY (ARRAY['admin', 'super_user', 'servant', 'secretariat']))
    AND ((author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user())
  );

DROP POLICY IF EXISTS "Edit own feed post" ON public.feed_posts;
CREATE POLICY "Edit own feed post"
  ON public.feed_posts FOR UPDATE TO authenticated
  USING ((author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user())
  WITH CHECK ((author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user());


-- 3.14 gallery_albums & gallery_items (tighten global group_id IS NULL write guard + split)
DROP POLICY IF EXISTS "Manage gallery albums" ON public.gallery_albums;
DROP POLICY IF EXISTS "Read gallery albums in same group" ON public.gallery_albums;
DROP POLICY IF EXISTS "Insert gallery albums" ON public.gallery_albums;
DROP POLICY IF EXISTS "Update gallery albums" ON public.gallery_albums;
DROP POLICY IF EXISTS "Delete gallery albums" ON public.gallery_albums;

CREATE POLICY "Read gallery albums in same group"
  ON public.gallery_albums FOR SELECT TO authenticated
  USING (
    ((group_id IS NULL) OR (group_id = public.get_current_user_group()) OR public.is_admin_or_super_user() OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text))
    AND ((deleted_at IS NULL) OR public.is_admin_or_super_user() OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text))
  );

CREATE POLICY "Insert gallery albums"
  ON public.gallery_albums FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  );

CREATE POLICY "Update gallery albums"
  ON public.gallery_albums FOR UPDATE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  )
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  );

CREATE POLICY "Delete gallery albums"
  ON public.gallery_albums FOR DELETE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  );

DROP POLICY IF EXISTS "Manage gallery items" ON public.gallery_items;
DROP POLICY IF EXISTS "Read gallery items in same group" ON public.gallery_items;
DROP POLICY IF EXISTS "Insert gallery items" ON public.gallery_items;
DROP POLICY IF EXISTS "Update gallery items" ON public.gallery_items;
DROP POLICY IF EXISTS "Delete gallery items" ON public.gallery_items;

CREATE POLICY "Read gallery items in same group"
  ON public.gallery_items FOR SELECT TO authenticated
  USING (
    ((group_id IS NULL) OR (group_id = public.get_current_user_group()) OR public.is_admin_or_super_user() OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text))
    AND ((deleted_at IS NULL) OR public.is_admin_or_super_user() OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text))
  );

CREATE POLICY "Insert gallery items"
  ON public.gallery_items FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  );

CREATE POLICY "Update gallery items"
  ON public.gallery_items FOR UPDATE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  )
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  );

CREATE POLICY "Delete gallery items"
  ON public.gallery_items FOR DELETE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  );


-- 3.15 general_secretariat_members & general_secretariat_permissions (initPlan fix)
DROP POLICY IF EXISTS "Read own or manage general secretariat members" ON public.general_secretariat_members;
CREATE POLICY "Read own or manage general secretariat members"
  ON public.general_secretariat_members FOR SELECT TO authenticated
  USING ((profile_id = (SELECT auth.uid())) OR public.is_system_admin());

DROP POLICY IF EXISTS "Read own or manage general secretariat permissions" ON public.general_secretariat_permissions;
CREATE POLICY "Read own or manage general secretariat permissions"
  ON public.general_secretariat_permissions FOR SELECT TO authenticated
  USING ((profile_id = (SELECT auth.uid())) OR public.is_system_admin());


-- 3.16 group_secretariat
DROP POLICY IF EXISTS "Admin manage secretariat assignments" ON public.group_secretariat;
DROP POLICY IF EXISTS "Read own secretariat assignment" ON public.group_secretariat;
DROP POLICY IF EXISTS "Admin insert secretariat assignments" ON public.group_secretariat;
DROP POLICY IF EXISTS "Admin update secretariat assignments" ON public.group_secretariat;
DROP POLICY IF EXISTS "Admin delete secretariat assignments" ON public.group_secretariat;

CREATE POLICY "Read own secretariat assignment"
  ON public.group_secretariat FOR SELECT TO authenticated
  USING ((profile_id = (SELECT auth.uid())) OR public.is_admin_or_super_user());

CREATE POLICY "Admin insert secretariat assignments"
  ON public.group_secretariat FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin update secretariat assignments"
  ON public.group_secretariat FOR UPDATE TO authenticated
  USING (public.is_admin_or_super_user())
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin delete secretariat assignments"
  ON public.group_secretariat FOR DELETE TO authenticated
  USING (public.is_admin_or_super_user());


-- 3.17 lecturers
DROP POLICY IF EXISTS "Admin manage lecturers" ON public.lecturers;
DROP POLICY IF EXISTS "Admin insert lecturers" ON public.lecturers;
DROP POLICY IF EXISTS "Admin update lecturers" ON public.lecturers;
DROP POLICY IF EXISTS "Admin delete lecturers" ON public.lecturers;

CREATE POLICY "Admin insert lecturers"
  ON public.lecturers FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin update lecturers"
  ON public.lecturers FOR UPDATE TO authenticated
  USING (public.is_admin_or_super_user())
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin delete lecturers"
  ON public.lecturers FOR DELETE TO authenticated
  USING (public.is_admin_or_super_user());


-- 3.18 lectures
DROP POLICY IF EXISTS "Manage lectures with permission" ON public.lectures;
DROP POLICY IF EXISTS "Read lectures in same group or authorized delegate" ON public.lectures;
DROP POLICY IF EXISTS "Insert lectures with permission" ON public.lectures;
DROP POLICY IF EXISTS "Update lectures with permission" ON public.lectures;
DROP POLICY IF EXISTS "Delete lectures with permission" ON public.lectures;

CREATE POLICY "Read lectures in same group or authorized delegate"
  ON public.lectures FOR SELECT TO authenticated
  USING (
    ((group_id = public.get_current_user_group()) AND (deleted_at IS NULL))
    OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id)
    OR public.is_system_admin()
  );

CREATE POLICY "Insert lectures with permission"
  ON public.lectures FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id));

CREATE POLICY "Update lectures with permission"
  ON public.lectures FOR UPDATE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id))
  WITH CHECK (public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id));

CREATE POLICY "Delete lectures with permission"
  ON public.lectures FOR DELETE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id));


-- 3.19 marathon_answers (drop redundant read policy covered by manage FOR ALL)
DROP POLICY IF EXISTS "Authorized staff read marathon answers" ON public.marathon_answers;


-- 3.20 marathon_question_revisions (initPlan fix)
DROP POLICY IF EXISTS "Insert marathon question revisions" ON public.marathon_question_revisions;
CREATE POLICY "Insert marathon question revisions"
  ON public.marathon_question_revisions FOR INSERT TO authenticated
  WITH CHECK (
    (changed_by = (SELECT auth.uid()))
    AND (EXISTS (
      SELECT 1
      FROM public.marathon_questions q
      JOIN public.marathons m ON m.id = q.marathon_id
      WHERE q.id = marathon_question_revisions.question_id
        AND public.can_manage_marathon(m.group_id)
    ))
  );


-- 3.21 marathon_questions & marathon_sections
DROP POLICY IF EXISTS "Manage marathon questions in authorized scope" ON public.marathon_questions;
DROP POLICY IF EXISTS "Read published marathon questions in own group" ON public.marathon_questions;
DROP POLICY IF EXISTS "Insert marathon questions in authorized scope" ON public.marathon_questions;
DROP POLICY IF EXISTS "Update marathon questions in authorized scope" ON public.marathon_questions;
DROP POLICY IF EXISTS "Delete marathon questions in authorized scope" ON public.marathon_questions;

CREATE POLICY "Read published marathon questions in own group"
  ON public.marathon_questions FOR SELECT TO authenticated
  USING (
    public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_questions.marathon_id))
    OR (
      ((status)::text = 'PUBLISHED'::text)
      AND EXISTS (
        SELECT 1 FROM public.marathons m
        WHERE m.id = marathon_questions.marathon_id
          AND m.group_id = public.get_current_user_group()
          AND m.deleted_at IS NULL
      )
    )
  );

CREATE POLICY "Insert marathon questions in authorized scope"
  ON public.marathon_questions FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_questions.marathon_id)));

CREATE POLICY "Update marathon questions in authorized scope"
  ON public.marathon_questions FOR UPDATE TO authenticated
  USING (public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_questions.marathon_id)))
  WITH CHECK (public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_questions.marathon_id)));

CREATE POLICY "Delete marathon questions in authorized scope"
  ON public.marathon_questions FOR DELETE TO authenticated
  USING (public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_questions.marathon_id)));

DROP POLICY IF EXISTS "Manage marathon sections in authorized scope" ON public.marathon_sections;
DROP POLICY IF EXISTS "Read published marathon sections in own group" ON public.marathon_sections;
DROP POLICY IF EXISTS "Insert marathon sections in authorized scope" ON public.marathon_sections;
DROP POLICY IF EXISTS "Update marathon sections in authorized scope" ON public.marathon_sections;
DROP POLICY IF EXISTS "Delete marathon sections in authorized scope" ON public.marathon_sections;

CREATE POLICY "Read published marathon sections in own group"
  ON public.marathon_sections FOR SELECT TO authenticated
  USING (
    public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_sections.marathon_id))
    OR (
      ((status)::text = 'PUBLISHED'::text)
      AND EXISTS (
        SELECT 1 FROM public.marathons m
        WHERE m.id = marathon_sections.marathon_id
          AND m.group_id = public.get_current_user_group()
          AND m.deleted_at IS NULL
      )
    )
  );

CREATE POLICY "Insert marathon sections in authorized scope"
  ON public.marathon_sections FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_sections.marathon_id)));

CREATE POLICY "Update marathon sections in authorized scope"
  ON public.marathon_sections FOR UPDATE TO authenticated
  USING (public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_sections.marathon_id)))
  WITH CHECK (public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_sections.marathon_id)));

CREATE POLICY "Delete marathon sections in authorized scope"
  ON public.marathon_sections FOR DELETE TO authenticated
  USING (public.can_manage_marathon((SELECT m.group_id FROM public.marathons m WHERE m.id = marathon_sections.marathon_id)));


-- 3.22 marathon_trainee_answers & marathon_trainee_submissions (initPlan fix)
DROP POLICY IF EXISTS "Read own marathon answers" ON public.marathon_trainee_answers;
CREATE POLICY "Read own marathon answers"
  ON public.marathon_trainee_answers FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.marathon_trainee_submissions s
      WHERE s.id = marathon_trainee_answers.submission_id
        AND (
          (s.trainee_id = (SELECT auth.uid()))
          OR public.is_admin_or_super_user()
          OR public.can_manage_marathon(s.group_id)
        )
    )
  );

DROP POLICY IF EXISTS "Read own marathon submission" ON public.marathon_trainee_submissions;
CREATE POLICY "Read own marathon submission"
  ON public.marathon_trainee_submissions FOR SELECT TO authenticated
  USING (
    (trainee_id = (SELECT auth.uid()))
    OR public.is_admin_or_super_user()
    OR public.can_manage_marathon(group_id)
  );


-- 3.23 marathons (drop duplicate + split FOR ALL)
DROP POLICY IF EXISTS "Manage marathons in own group" ON public.marathons;
DROP POLICY IF EXISTS "Manage marathons with permission" ON public.marathons;
DROP POLICY IF EXISTS "Insert marathons with permission" ON public.marathons;
DROP POLICY IF EXISTS "Update marathons with permission" ON public.marathons;
DROP POLICY IF EXISTS "Delete marathons with permission" ON public.marathons;

CREATE POLICY "Insert marathons with permission"
  ON public.marathons FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_marathon(group_id));

CREATE POLICY "Update marathons with permission"
  ON public.marathons FOR UPDATE TO authenticated
  USING (public.can_manage_marathon(group_id))
  WITH CHECK (public.can_manage_marathon(group_id));

CREATE POLICY "Delete marathons with permission"
  ON public.marathons FOR DELETE TO authenticated
  USING (public.can_manage_marathon(group_id));


-- 3.24 media_assets (merge duplicate SELECT + initPlan fix)
DROP POLICY IF EXISTS "Admin and SuperUser read all media assets" ON public.media_assets;
DROP POLICY IF EXISTS "Authenticated users read own group or global media assets" ON public.media_assets;
DROP POLICY IF EXISTS "Read authorized media assets" ON public.media_assets;
DROP POLICY IF EXISTS "Authorized staff insert media assets" ON public.media_assets;
DROP POLICY IF EXISTS "Owners and admins delete media assets" ON public.media_assets;

CREATE POLICY "Read authorized media assets"
  ON public.media_assets FOR SELECT TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR (
      (deleted_at IS NULL)
      AND (
        (group_id IS NULL)
        OR (group_id = public.get_current_user_group())
        OR (uploaded_by = (SELECT auth.uid()))
      )
    )
  );

CREATE POLICY "Authorized staff insert media assets"
  ON public.media_assets FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_or_super_user()
    OR (
      public.is_servant_or_secretariat()
      AND ((group_id = public.get_current_user_group()) OR (group_id IS NULL))
      AND (uploaded_by = (SELECT auth.uid()))
    )
  );

CREATE POLICY "Owners and admins delete media assets"
  ON public.media_assets FOR UPDATE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR ((uploaded_by = (SELECT auth.uid())) AND (group_id = public.get_current_user_group()))
  )
  WITH CHECK (
    public.is_admin_or_super_user()
    OR ((uploaded_by = (SELECT auth.uid())) AND (group_id = public.get_current_user_group()))
  );


-- 3.25 mp3_tracks (consolidate 3 policies into 1 SELECT + write policies)
DROP POLICY IF EXISTS "Admin manage mp3 tracks" ON public.mp3_tracks;
DROP POLICY IF EXISTS "Manage mp3 tracks" ON public.mp3_tracks;
DROP POLICY IF EXISTS "Read mp3 tracks in same group" ON public.mp3_tracks;
DROP POLICY IF EXISTS "Insert mp3 tracks" ON public.mp3_tracks;
DROP POLICY IF EXISTS "Update mp3 tracks" ON public.mp3_tracks;
DROP POLICY IF EXISTS "Delete mp3 tracks" ON public.mp3_tracks;

CREATE POLICY "Read mp3 tracks in same group"
  ON public.mp3_tracks FOR SELECT TO authenticated
  USING (
    ((group_id = public.get_current_user_group()) OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id) OR public.is_admin_or_super_user())
    AND ((deleted_at IS NULL) OR public.is_admin_or_super_user())
  );

CREATE POLICY "Insert mp3 tracks"
  ON public.mp3_tracks FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  );

CREATE POLICY "Update mp3 tracks"
  ON public.mp3_tracks FOR UPDATE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  )
  WITH CHECK (
    public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  );

CREATE POLICY "Delete mp3 tracks"
  ON public.mp3_tracks FOR DELETE TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_LECTURES'::text, group_id)
    OR (public.is_servant_or_secretariat() AND (group_id = public.get_current_user_group()))
  );


-- 3.26 notifications (drop duplicates + initPlan fix)
DROP POLICY IF EXISTS "Read own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Update own notifications (read status)" ON public.notifications;
DROP POLICY IF EXISTS "Users update own notification read state" ON public.notifications;

CREATE POLICY "Users read own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (recipient_id = (SELECT auth.uid()));

CREATE POLICY "Users update own notification read state"
  ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_id = (SELECT auth.uid()))
  WITH CHECK (recipient_id = (SELECT auth.uid()));


-- 3.27 post_comments (initPlan fix)
DROP POLICY IF EXISTS "Insert post comments as self" ON public.post_comments;
CREATE POLICY "Insert post comments as self"
  ON public.post_comments FOR INSERT TO authenticated
  WITH CHECK ((author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user());

DROP POLICY IF EXISTS "Update own comment" ON public.post_comments;
CREATE POLICY "Update own comment"
  ON public.post_comments FOR UPDATE TO authenticated
  USING ((author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user())
  WITH CHECK ((author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user());


-- 3.28 post_images
DROP POLICY IF EXISTS "Manage post images" ON public.post_images;
DROP POLICY IF EXISTS "Read post images visible with parent post" ON public.post_images;
DROP POLICY IF EXISTS "Insert post images" ON public.post_images;
DROP POLICY IF EXISTS "Update post images" ON public.post_images;
DROP POLICY IF EXISTS "Delete post images" ON public.post_images;

CREATE POLICY "Read post images visible with parent post"
  ON public.post_images FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.feed_posts fp
      WHERE fp.id = post_images.post_id
        AND ((fp.deleted_at IS NULL) OR public.is_admin_or_super_user())
    )
  );

CREATE POLICY "Insert post images"
  ON public.post_images FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.feed_posts fp
      WHERE fp.id = post_images.post_id
        AND ((fp.author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user())
    )
  );

CREATE POLICY "Update post images"
  ON public.post_images FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.feed_posts fp
      WHERE fp.id = post_images.post_id
        AND ((fp.author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.feed_posts fp
      WHERE fp.id = post_images.post_id
        AND ((fp.author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user())
    )
  );

CREATE POLICY "Delete post images"
  ON public.post_images FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.feed_posts fp
      WHERE fp.id = post_images.post_id
        AND ((fp.author_id = (SELECT auth.uid())) OR public.is_admin_or_super_user())
    )
  );


-- 3.29 profiles (consolidate redundant SELECT/UPDATE policies + split Admin FOR ALL)
DROP POLICY IF EXISTS "Admin can manage all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Authenticated users can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own basic profile" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_admin" ON public.profiles;

CREATE POLICY "profiles_select_policy"
  ON public.profiles FOR SELECT TO authenticated
  USING (
    public.is_admin_or_super_user()
    OR (
      (deleted_at IS NULL)
      AND (
        (id = (SELECT auth.uid()))
        OR public.has_general_secretariat_permission('MANAGE_CURRICULUM'::text)
        OR public.has_general_secretariat_permission('MANAGE_LECTURES'::text)
        OR public.has_general_secretariat_permission('MANAGE_MARATHON'::text)
        OR public.has_general_secretariat_permission('GRADE_EXAMS'::text)
        OR public.has_general_secretariat_permission('MANAGE_BOOKS'::text)
        OR ((public.get_current_user_group() IS NOT NULL) AND (group_id = public.get_current_user_group()))
      )
    )
  );

CREATE POLICY "profiles_insert_admin"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "profiles_update_policy"
  ON public.profiles FOR UPDATE TO authenticated
  USING (
    ((SELECT auth.uid()) = id)
    OR public.is_admin_or_super_user()
    OR (((role_id)::text = 'trainee'::text) AND public.is_secretariat_of_group(group_id))
  )
  WITH CHECK (
    ((SELECT auth.uid()) = id)
    OR public.is_admin_or_super_user()
    OR (((role_id)::text = 'trainee'::text) AND public.is_secretariat_of_group(group_id))
  );

CREATE POLICY "profiles_delete_admin"
  ON public.profiles FOR DELETE TO authenticated
  USING (public.is_admin_or_super_user());


-- 3.30 push_subscriptions & reactions (initPlan fix)
DROP POLICY IF EXISTS "Manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Manage own push subscriptions"
  ON public.push_subscriptions FOR ALL TO authenticated
  USING (profile_id = (SELECT auth.uid()))
  WITH CHECK (profile_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Manage reactions" ON public.reactions;
CREATE POLICY "Manage reactions"
  ON public.reactions FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));


-- 3.31 researches
DROP POLICY IF EXISTS "Manage researches with permission" ON public.researches;
DROP POLICY IF EXISTS "Authenticated read researches" ON public.researches;
DROP POLICY IF EXISTS "Read researches" ON public.researches;
DROP POLICY IF EXISTS "Insert researches with permission" ON public.researches;
DROP POLICY IF EXISTS "Update researches with permission" ON public.researches;
DROP POLICY IF EXISTS "Delete researches with permission" ON public.researches;

CREATE POLICY "Read researches"
  ON public.researches FOR SELECT TO authenticated
  USING (
    (deleted_at IS NULL)
    OR public.is_admin_or_super_user()
    OR public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id)
  );

CREATE POLICY "Insert researches with permission"
  ON public.researches FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id));

CREATE POLICY "Update researches with permission"
  ON public.researches FOR UPDATE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id))
  WITH CHECK (public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id));

CREATE POLICY "Delete researches with permission"
  ON public.researches FOR DELETE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_BOOKS'::text, group_id));


-- 3.32 servant_permissions
DROP POLICY IF EXISTS "Manage servant permissions" ON public.servant_permissions;
DROP POLICY IF EXISTS "Admin manage servant permissions" ON public.servant_permissions;
DROP POLICY IF EXISTS "Servants read own permissions" ON public.servant_permissions;
DROP POLICY IF EXISTS "Admin insert servant permissions" ON public.servant_permissions;
DROP POLICY IF EXISTS "Admin update servant permissions" ON public.servant_permissions;
DROP POLICY IF EXISTS "Admin delete servant permissions" ON public.servant_permissions;

CREATE POLICY "Servants read own permissions"
  ON public.servant_permissions FOR SELECT TO authenticated
  USING ((profile_id = (SELECT auth.uid())) OR public.is_admin_or_super_user());

CREATE POLICY "Admin insert servant permissions"
  ON public.servant_permissions FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin update servant permissions"
  ON public.servant_permissions FOR UPDATE TO authenticated
  USING (public.is_admin_or_super_user())
  WITH CHECK (public.is_admin_or_super_user());

CREATE POLICY "Admin delete servant permissions"
  ON public.servant_permissions FOR DELETE TO authenticated
  USING (public.is_admin_or_super_user());


-- 3.33 terms
DROP POLICY IF EXISTS "Manage terms with permission" ON public.terms;
DROP POLICY IF EXISTS "Insert terms with permission" ON public.terms;
DROP POLICY IF EXISTS "Update terms with permission" ON public.terms;
DROP POLICY IF EXISTS "Delete terms with permission" ON public.terms;

CREATE POLICY "Insert terms with permission"
  ON public.terms FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_group_permission('MANAGE_CURRICULUM'::text, group_id));

CREATE POLICY "Update terms with permission"
  ON public.terms FOR UPDATE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_CURRICULUM'::text, group_id))
  WITH CHECK (public.can_manage_group_permission('MANAGE_CURRICULUM'::text, group_id));

CREATE POLICY "Delete terms with permission"
  ON public.terms FOR DELETE TO authenticated
  USING (public.can_manage_group_permission('MANAGE_CURRICULUM'::text, group_id));


-- 3.34 user_favorites
DROP POLICY IF EXISTS "Manage user favorites" ON public.user_favorites;
DROP POLICY IF EXISTS "Manage favorites" ON public.user_favorites;
CREATE POLICY "Manage favorites"
  ON public.user_favorites FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));


-- =============================================================================
-- 4. DEFENSE-IN-DEPTH GRANTS HARDENING
-- =============================================================================
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon;


-- =============================================================================
-- 5. UNIFIED CAPABILITIES RPC (SINGLE SOURCE OF TRUTH FOR FRONTEND & API)
-- =============================================================================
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
