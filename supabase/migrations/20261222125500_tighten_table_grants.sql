-- Fase 2 afronden: tabelrechten terug naar wat de API nodig heeft.
-- TRUNCATE valt buiten RLS en hoort niet bij authenticated.
-- audit_log blijft alleen leesbaar.

revoke all on table
  public.work_units,
  public.profiles,
  public.treatment_plants,
  public.checklists,
  public.checklist_versions,
  public.checklist_items,
  public.checklist_runs,
  public.checklist_answers,
  public.logbook_entries,
  public.logbook_attachments,
  public.deviations,
  public.audit_log
from anon, authenticated, public;

grant select, insert, update, delete on table
  public.work_units,
  public.profiles,
  public.treatment_plants,
  public.checklists,
  public.checklist_versions,
  public.checklist_items,
  public.checklist_runs,
  public.checklist_answers,
  public.logbook_entries,
  public.logbook_attachments,
  public.deviations
to authenticated;

grant select on table public.audit_log to authenticated;

grant select, insert, update, delete on table
  public.work_units,
  public.profiles,
  public.treatment_plants,
  public.checklists,
  public.checklist_versions,
  public.checklist_items,
  public.checklist_runs,
  public.checklist_answers,
  public.logbook_entries,
  public.logbook_attachments,
  public.deviations,
  public.audit_log
to service_role;

revoke all on function public.rls_auto_enable() from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon, public;
alter default privileges in schema public revoke all on sequences from anon;
