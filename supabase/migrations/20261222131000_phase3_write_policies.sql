-- Fase 3: schrijfrechten voor checklijsten, uitvoeringen, logboek en afwijkingen.
-- Gepubliceerde versies blijven onveranderbaar via de bestaande triggers.

create or replace function public.can_manage_plant(p_plant uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_unit uuid;
  v_plant_active boolean;
begin
  select work_unit_id, active
    into v_unit, v_plant_active
  from public.treatment_plants
  where id = p_plant;

  if v_unit is null or not v_plant_active then
    return false;
  end if;

  return public.is_central_admin()
    or (
      public.is_active_user()
      and public.app_role() = 'unit_admin'
      and v_unit = public.current_work_unit_id()
      and exists (
        select 1 from public.work_units
        where id = v_unit and active
      )
    );
end;
$$;

create or replace function public.can_work_plant(p_plant uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_unit uuid;
  v_plant_active boolean;
begin
  select work_unit_id, active
    into v_unit, v_plant_active
  from public.treatment_plants
  where id = p_plant;

  if v_unit is null or not v_plant_active then
    return false;
  end if;

  return public.can_read_unit(v_unit);
end;
$$;

create or replace function public.checklist_plant_id(p_checklist uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return (
    select treatment_plant_id
    from public.checklists
    where id = p_checklist
  );
end;
$$;

create or replace function public.version_plant_id(p_version uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return (
    select c.treatment_plant_id
    from public.checklist_versions v
    join public.checklists c on c.id = v.checklist_id
    where v.id = p_version
  );
end;
$$;

create or replace function public.run_plant_id(p_run uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return (
    select c.treatment_plant_id
    from public.checklist_runs r
    join public.checklist_versions v on v.id = r.checklist_version_id
    join public.checklists c on c.id = v.checklist_id
    where r.id = p_run
  );
end;
$$;

create or replace function public.create_checklist(
  p_plant_id uuid,
  p_name text,
  p_description text,
  p_frequency text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_checklist uuid;
begin
  if not public.can_manage_plant(p_plant_id) then
    raise exception 'Je hebt geen rechten voor deze actie.';
  end if;
  if p_frequency not in ('daily', 'weekly', 'monthly') then
    raise exception 'Kies een geldige frequentie.';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 1 then
    raise exception 'Vul een naam in.';
  end if;

  insert into public.checklists (
    treatment_plant_id, name, description, frequency, created_by
  ) values (
    p_plant_id, trim(p_name), trim(coalesce(p_description, '')), p_frequency, auth.uid()
  )
  returning id into v_checklist;

  insert into public.checklist_versions (
    checklist_id, version_number, status, name, description, frequency, created_by
  ) values (
    v_checklist, 1, 'draft', trim(p_name), trim(coalesce(p_description, '')), p_frequency, auth.uid()
  );

  return v_checklist;
end;
$$;

create or replace function public.create_next_draft(p_checklist_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plant uuid;
  v_source public.checklist_versions%rowtype;
  v_draft uuid;
  v_next integer;
begin
  v_plant := public.checklist_plant_id(p_checklist_id);
  if v_plant is null or not public.can_manage_plant(v_plant) then
    raise exception 'Je hebt geen rechten voor deze actie.';
  end if;

  if exists (
    select 1 from public.checklist_versions
    where checklist_id = p_checklist_id and status = 'draft'
  ) then
    raise exception 'Er is al een conceptversie.';
  end if;

  select * into v_source
  from public.checklist_versions
  where checklist_id = p_checklist_id and status = 'published'
  order by version_number desc
  limit 1;

  if v_source.id is null then
    raise exception 'Publiceer eerst de huidige versie.';
  end if;

  select coalesce(max(version_number), 0) + 1
    into v_next
  from public.checklist_versions
  where checklist_id = p_checklist_id;

  insert into public.checklist_versions (
    checklist_id, version_number, status, name, description, frequency, created_by
  ) values (
    p_checklist_id, v_next, 'draft', v_source.name, v_source.description, v_source.frequency, auth.uid()
  )
  returning id into v_draft;

  insert into public.checklist_items (
    checklist_version_id, position, label, help_text, answer_type
  )
  select v_draft, position, label, help_text, answer_type
  from public.checklist_items
  where checklist_version_id = v_source.id
  order by position;

  return v_draft;
end;
$$;

create or replace function public.publish_checklist_version(p_version_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_version public.checklist_versions%rowtype;
  v_plant uuid;
begin
  select * into v_version
  from public.checklist_versions
  where id = p_version_id;

  if v_version.id is null then
    raise exception 'Versie niet gevonden.';
  end if;
  if v_version.status is distinct from 'draft' then
    raise exception 'Alleen een conceptversie kan worden gepubliceerd.';
  end if;

  v_plant := public.checklist_plant_id(v_version.checklist_id);
  if not public.can_manage_plant(v_plant) then
    raise exception 'Je hebt geen rechten voor deze actie.';
  end if;

  if not exists (
    select 1 from public.checklist_items
    where checklist_version_id = p_version_id
  ) then
    raise exception 'Voeg eerst minstens één controlepunt toe.';
  end if;

  update public.checklist_versions
  set status = 'published'
  where id = p_version_id;

  update public.checklists
  set
    name = v_version.name,
    description = v_version.description,
    frequency = v_version.frequency
  where id = v_version.checklist_id;
end;
$$;

revoke all on function public.can_manage_plant(uuid) from public, anon;
revoke all on function public.can_work_plant(uuid) from public, anon;
revoke all on function public.checklist_plant_id(uuid) from public, anon;
revoke all on function public.version_plant_id(uuid) from public, anon;
revoke all on function public.run_plant_id(uuid) from public, anon;
revoke all on function public.create_checklist(uuid, text, text, text) from public, anon;
revoke all on function public.create_next_draft(uuid) from public, anon;
revoke all on function public.publish_checklist_version(uuid) from public, anon;

grant execute on function public.can_manage_plant(uuid) to authenticated, service_role;
grant execute on function public.can_work_plant(uuid) to authenticated, service_role;
grant execute on function public.checklist_plant_id(uuid) to authenticated, service_role;
grant execute on function public.version_plant_id(uuid) to authenticated, service_role;
grant execute on function public.run_plant_id(uuid) to authenticated, service_role;
grant execute on function public.create_checklist(uuid, text, text, text) to authenticated, service_role;
grant execute on function public.create_next_draft(uuid) to authenticated, service_role;
grant execute on function public.publish_checklist_version(uuid) to authenticated, service_role;

create policy checklists_insert on public.checklists
  for insert to authenticated
  with check (public.can_manage_plant(treatment_plant_id));

create policy checklists_update on public.checklists
  for update to authenticated
  using (public.can_manage_plant(treatment_plant_id))
  with check (public.can_manage_plant(treatment_plant_id));

create policy checklist_versions_insert on public.checklist_versions
  for insert to authenticated
  with check (
    status = 'draft'
    and public.can_manage_plant(public.checklist_plant_id(checklist_id))
  );

create policy checklist_versions_update on public.checklist_versions
  for update to authenticated
  using (
    status = 'draft'
    and public.can_manage_plant(public.checklist_plant_id(checklist_id))
  )
  with check (public.can_manage_plant(public.checklist_plant_id(checklist_id)));

create policy checklist_versions_delete on public.checklist_versions
  for delete to authenticated
  using (
    status = 'draft'
    and public.can_manage_plant(public.checklist_plant_id(checklist_id))
  );

create policy checklist_items_insert on public.checklist_items
  for insert to authenticated
  with check (public.can_manage_plant(public.version_plant_id(checklist_version_id)));

create policy checklist_items_update on public.checklist_items
  for update to authenticated
  using (public.can_manage_plant(public.version_plant_id(checklist_version_id)))
  with check (public.can_manage_plant(public.version_plant_id(checklist_version_id)));

create policy checklist_items_delete on public.checklist_items
  for delete to authenticated
  using (public.can_manage_plant(public.version_plant_id(checklist_version_id)));

create policy checklist_runs_insert on public.checklist_runs
  for insert to authenticated
  with check (
    performed_by = auth.uid()
    and public.can_work_plant(public.version_plant_id(checklist_version_id))
  );

create policy checklist_runs_update on public.checklist_runs
  for update to authenticated
  using (
    status = 'in_progress'
    and public.can_work_plant(public.version_plant_id(checklist_version_id))
  )
  with check (public.can_work_plant(public.version_plant_id(checklist_version_id)));

create policy checklist_answers_insert on public.checklist_answers
  for insert to authenticated
  with check (public.can_work_plant(public.run_plant_id(run_id)));

create policy checklist_answers_update on public.checklist_answers
  for update to authenticated
  using (public.can_work_plant(public.run_plant_id(run_id)))
  with check (public.can_work_plant(public.run_plant_id(run_id)));

create policy logbook_entries_insert on public.logbook_entries
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.can_work_plant(treatment_plant_id)
  );

create policy logbook_entries_update on public.logbook_entries
  for update to authenticated
  using (
    public.can_work_plant(treatment_plant_id)
    and (author_id = auth.uid() or public.can_manage_plant(treatment_plant_id))
  )
  with check (public.can_work_plant(treatment_plant_id));

create policy deviations_insert on public.deviations
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.can_work_plant(treatment_plant_id)
  );

create policy deviations_update on public.deviations
  for update to authenticated
  using (public.can_work_plant(treatment_plant_id))
  with check (public.can_work_plant(treatment_plant_id));
