-- Fase 2 afronden: databasefuncties niet publiek uitvoerbaar.
-- RLS-hulpen blijven beschikbaar voor ingelogde gebruikers.
-- Triggerfuncties blijven intern; ze horen niet via de API.

revoke all on function public.app_role() from public, anon;
revoke all on function public.can_read_unit(uuid) from public, anon;
revoke all on function public.current_work_unit_id() from public, anon;
revoke all on function public.is_active_user() from public, anon;
revoke all on function public.is_central_admin() from public, anon;
revoke all on function public.record_auth_event(uuid, text, text) from public, anon;

grant execute on function public.app_role() to authenticated, service_role;
grant execute on function public.can_read_unit(uuid) to authenticated, service_role;
grant execute on function public.current_work_unit_id() to authenticated, service_role;
grant execute on function public.is_active_user() to authenticated, service_role;
grant execute on function public.is_central_admin() to authenticated, service_role;
grant execute on function public.record_auth_event(uuid, text, text) to authenticated, service_role;

revoke all on function public.enforce_profile_rules() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.write_audit() from public, anon, authenticated;
revoke all on function public.audit_log_is_append_only() from public, anon, authenticated;
revoke all on function public.changed_fields(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.enforce_answer_history() from public, anon, authenticated;
revoke all on function public.enforce_checklist_plant() from public, anon, authenticated;
revoke all on function public.enforce_deviation_links() from public, anon, authenticated;
revoke all on function public.enforce_item_immutable() from public, anon, authenticated;
revoke all on function public.enforce_plant_unit() from public, anon, authenticated;
revoke all on function public.enforce_run_history() from public, anon, authenticated;
revoke all on function public.enforce_version_immutable() from public, anon, authenticated;
revoke all on function public.reject_direct_publish() from public, anon, authenticated;
revoke all on function public.stamp_logbook_author() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
