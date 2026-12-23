-- Rol coordinator: ziet alle werkeenheden en beheert zuiveringen en checklijsten
-- zoals een werkeenheidbeheerder. Geen toegang tot gebruikers of het wijzigingenlog.

alter table public.profiles drop constraint profiles_role;
alter table public.profiles
  add constraint profiles_role check (
    role in ('central_admin', 'coordinator', 'unit_admin', 'employee')
  );

alter table public.profiles drop constraint profiles_central_no_unit;
alter table public.profiles
  add constraint profiles_central_no_unit check (
    role not in ('central_admin', 'coordinator') or work_unit_id is null
  );

alter table public.profiles drop constraint profiles_active_assignment;
alter table public.profiles
  add constraint profiles_active_assignment check (
    active = false
    or role in ('central_admin', 'coordinator')
    or work_unit_id is not null
  );

create or replace function public.is_coordinator()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'coordinator'
      and active
  );
end;
$$;

create or replace function public.can_read_unit(target uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return public.is_central_admin()
    or public.is_coordinator()
    or (
      public.is_active_user()
      and target is not null
      and target = public.current_work_unit_id()
      and exists (
        select 1
        from public.work_units
        where id = target
          and active
      )
    );
end;
$$;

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
      public.is_coordinator()
      and exists (
        select 1 from public.work_units
        where id = v_unit and active
      )
    )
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

drop policy if exists work_units_select on public.work_units;
create policy work_units_select on public.work_units
  for select to authenticated
  using (
    public.is_central_admin()
    or public.is_coordinator()
    or (
      public.is_active_user()
      and id = public.current_work_unit_id()
      and active
    )
  );

drop policy if exists treatment_plants_insert on public.treatment_plants;
create policy treatment_plants_insert on public.treatment_plants
  for insert to authenticated
  with check (
    public.is_active_user()
    and (
      public.is_central_admin()
      or (
        public.is_coordinator()
        and exists (
          select 1 from public.work_units w
          where w.id = work_unit_id and w.active
        )
      )
      or (
        public.app_role() = 'unit_admin'
        and work_unit_id = public.current_work_unit_id()
        and exists (
          select 1 from public.work_units w
          where w.id = work_unit_id and w.active
        )
      )
    )
  );

drop policy if exists treatment_plants_update on public.treatment_plants;
create policy treatment_plants_update on public.treatment_plants
  for update to authenticated
  using (
    public.is_active_user()
    and (
      public.is_central_admin()
      or public.is_coordinator()
      or (
        public.app_role() = 'unit_admin'
        and work_unit_id = public.current_work_unit_id()
      )
    )
  )
  with check (
    public.is_active_user()
    and (
      public.is_central_admin()
      or (
        public.is_coordinator()
        and exists (
          select 1 from public.work_units w
          where w.id = work_unit_id and w.active
        )
      )
      or (
        public.app_role() = 'unit_admin'
        and work_unit_id = public.current_work_unit_id()
        and exists (
          select 1 from public.work_units w
          where w.id = work_unit_id and w.active
        )
      )
    )
  );

drop policy if exists audit_log_select on public.audit_log;
create policy audit_log_select on public.audit_log
  for select to authenticated
  using (
    public.app_role() is distinct from 'coordinator'
    and public.can_read_unit(work_unit_id)
  );

revoke all on function public.is_coordinator() from public, anon;
grant execute on function public.is_coordinator() to authenticated, service_role;
