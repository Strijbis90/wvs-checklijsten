-- Eerste databaseversie voor de controle- en checklistapplicatie.
-- Eenmalig uitvoeren in de Supabase SQL Editor, of lokaal via `supabase db reset`.
--
-- Vastgelegd in deze versie:
-- 1. Een gepubliceerde checklistversie en haar controlepunten zijn onveranderbaar.
-- 2. Rechten, zuiveringen, werkeenheden en checklijsten komen in audit_log.
-- 3. Afwijkingen (deviations) staan los van logboekregels.
-- 4. Schrijfrechten op checklijsten, logboek en afwijkingen volgen in fase 3.
--    De tabellen en de slot-triggers bestaan al, zodat historie niet later gerepareerd hoeft te worden.

-- ---------------------------------------------------------------------------
-- Hulpmiddelen
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.changed_fields(old_row jsonb, new_row jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  k text;
  old_part jsonb := '{}'::jsonb;
  new_part jsonb := '{}'::jsonb;
begin
  for k in
    select distinct key
    from (
      select jsonb_object_keys(coalesce(old_row, '{}'::jsonb)) as key
      union
      select jsonb_object_keys(coalesce(new_row, '{}'::jsonb))
    ) keys
  loop
    if old_row->k is distinct from new_row->k then
      old_part := old_part || jsonb_build_object(k, old_row->k);
      new_part := new_part || jsonb_build_object(k, new_row->k);
    end if;
  end loop;
  return jsonb_build_object('old', old_part, 'new', new_part);
end;
$$;

create or replace function public.is_central_admin()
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
      and role = 'central_admin'
      and active
  );
end;
$$;

create or replace function public.is_active_user()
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
      and active
  );
end;
$$;

create or replace function public.app_role()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return (select role from public.profiles where id = auth.uid());
end;
$$;

create or replace function public.current_work_unit_id()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return (select work_unit_id from public.profiles where id = auth.uid());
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

-- ---------------------------------------------------------------------------
-- Organisatie: werkeenheden, profielen, zuiveringen
-- ---------------------------------------------------------------------------

create table public.work_units (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_units_name_len check (char_length(trim(name)) between 1 and 120)
);

create unique index work_units_name_unique on public.work_units (lower(name));

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'employee',
  work_unit_id uuid references public.work_units (id) on delete restrict,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role check (role in ('central_admin', 'unit_admin', 'employee')),
  constraint profiles_email check (position('@' in email) > 1),
  constraint profiles_name_len check (char_length(full_name) <= 120),
  constraint profiles_central_no_unit check (
    role <> 'central_admin' or work_unit_id is null
  ),
  constraint profiles_active_assignment check (
    active = false
    or role = 'central_admin'
    or work_unit_id is not null
  )
);

create unique index profiles_email_unique on public.profiles (lower(email));
create index profiles_work_unit_idx on public.profiles (work_unit_id);
create index profiles_role_idx on public.profiles (role);

create table public.treatment_plants (
  id uuid primary key default gen_random_uuid(),
  work_unit_id uuid not null references public.work_units (id) on delete restrict,
  name text not null,
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint treatment_plants_name_len check (char_length(trim(name)) between 1 and 120)
);

create unique index treatment_plants_name_unique
  on public.treatment_plants (work_unit_id, lower(name));
create index treatment_plants_unit_idx on public.treatment_plants (work_unit_id);

-- ---------------------------------------------------------------------------
-- Checklijsten, versies, uitvoeringen
-- Een uitvoering wijst naar een versie. Antwoorden wijzen naar de punten
-- van die versie. Oude registraties blijven daardoor hun eigen punten houden.
-- ---------------------------------------------------------------------------

create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  treatment_plant_id uuid not null references public.treatment_plants (id) on delete restrict,
  name text not null,
  description text not null default '',
  frequency text not null,
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint checklists_frequency check (frequency in ('daily', 'weekly', 'monthly')),
  constraint checklists_name_len check (char_length(trim(name)) between 1 and 160)
);

create index checklists_plant_idx on public.checklists (treatment_plant_id);

create table public.checklist_versions (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.checklists (id) on delete restrict,
  version_number integer not null,
  status text not null default 'draft',
  name text not null,
  description text not null default '',
  frequency text not null,
  created_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint checklist_versions_status check (status in ('draft', 'published')),
  constraint checklist_versions_frequency check (frequency in ('daily', 'weekly', 'monthly')),
  constraint checklist_versions_number check (version_number > 0),
  constraint checklist_versions_unique unique (checklist_id, version_number)
);

create unique index checklist_versions_one_draft
  on public.checklist_versions (checklist_id)
  where status = 'draft';
create index checklist_versions_checklist_idx
  on public.checklist_versions (checklist_id, version_number);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  checklist_version_id uuid not null references public.checklist_versions (id) on delete restrict,
  position integer not null,
  label text not null,
  help_text text not null default '',
  answer_type text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint checklist_items_position check (position > 0),
  constraint checklist_items_label check (char_length(trim(label)) between 1 and 300),
  constraint checklist_items_answer_type check (
    answer_type in ('checkbox', 'yes_no', 'number', 'text')
  ),
  constraint checklist_items_unique unique (checklist_version_id, position)
);

create index checklist_items_version_idx
  on public.checklist_items (checklist_version_id, position);

create table public.checklist_runs (
  id uuid primary key default gen_random_uuid(),
  checklist_version_id uuid not null references public.checklist_versions (id) on delete restrict,
  performed_by uuid references public.profiles (id) on delete set null,
  performer_name text not null default '',
  status text not null default 'in_progress',
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint checklist_runs_status check (status in ('in_progress', 'completed'))
);

create index checklist_runs_version_idx on public.checklist_runs (checklist_version_id);

create table public.checklist_answers (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.checklist_runs (id) on delete restrict,
  checklist_item_id uuid not null references public.checklist_items (id) on delete restrict,
  value_bool boolean,
  value_number numeric,
  value_text text,
  is_not_applicable boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint checklist_answers_unique unique (run_id, checklist_item_id),
  constraint checklist_answers_has_value check (
    is_not_applicable
    or value_bool is not null
    or value_number is not null
    or value_text is not null
  )
);

create index checklist_answers_run_idx on public.checklist_answers (run_id);

-- ---------------------------------------------------------------------------
-- Logboek en afwijkingen zijn twee begrippen.
-- Een afwijking kan later naar een logboekregel wijzen, maar is er geen.
-- ---------------------------------------------------------------------------

create table public.logbook_entries (
  id uuid primary key default gen_random_uuid(),
  treatment_plant_id uuid not null references public.treatment_plants (id) on delete restrict,
  occurred_at timestamptz not null default now(),
  subject text not null,
  body text not null,
  category text not null,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint logbook_subject_len check (char_length(trim(subject)) between 1 and 160)
);

create index logbook_entries_plant_idx
  on public.logbook_entries (treatment_plant_id, occurred_at desc);

create table public.logbook_attachments (
  id uuid primary key default gen_random_uuid(),
  logbook_entry_id uuid not null references public.logbook_entries (id) on delete restrict,
  file_name text not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create index logbook_attachments_entry_idx
  on public.logbook_attachments (logbook_entry_id);

create table public.deviations (
  id uuid primary key default gen_random_uuid(),
  treatment_plant_id uuid not null references public.treatment_plants (id) on delete restrict,
  checklist_answer_id uuid references public.checklist_answers (id) on delete restrict,
  logbook_entry_id uuid references public.logbook_entries (id) on delete restrict,
  title text not null,
  description text not null default '',
  status text not null default 'open',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deviations_status check (status in ('open', 'handled')),
  constraint deviations_title check (char_length(trim(title)) between 1 and 160)
);

create index deviations_plant_idx on public.deviations (treatment_plant_id);
create index deviations_logbook_idx on public.deviations (logbook_entry_id);
create index deviations_answer_idx on public.deviations (checklist_answer_id);

comment on table public.deviations is
  'Afwijking, los van het logboek. logbook_entry_id is een optionele koppeling.';

-- ---------------------------------------------------------------------------
-- Auditlog: alleen toevoegen, nooit wijzigen
-- ---------------------------------------------------------------------------

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id uuid not null,
  work_unit_id uuid references public.work_units (id) on delete set null,
  summary text not null,
  changes jsonb not null default '{}'::jsonb
);

create index audit_log_occurred_idx on public.audit_log (occurred_at desc);
create index audit_log_unit_idx on public.audit_log (work_unit_id, occurred_at desc);
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Regels die niet van de frontend afhangen
-- ---------------------------------------------------------------------------

create or replace function public.enforce_profile_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_is_admin boolean := false;
begin
  if v_actor is not null then
    select exists (
      select 1
      from public.profiles
      where id = v_actor
        and role = 'central_admin'
        and active
    ) into v_is_admin;
  end if;

  if tg_op = 'UPDATE' and v_actor is not null and not v_is_admin then
    if new.role is distinct from old.role
      or new.work_unit_id is distinct from old.work_unit_id
      or new.active is distinct from old.active
      or new.email is distinct from old.email
      or new.id is distinct from old.id
    then
      raise exception 'Alleen een centrale beheerder mag rol, werkeenheid of status wijzigen';
    end if;
  end if;

  if tg_op = 'UPDATE'
    and new.active = false
    and old.active = true
    and v_actor is not null
    and new.id = v_actor
  then
    raise exception 'Je kunt je eigen account niet deactiveren';
  end if;

  if tg_op = 'UPDATE'
    and old.role = 'central_admin'
    and old.active
    and (new.role is distinct from 'central_admin' or new.active = false)
  then
    if not exists (
      select 1
      from public.profiles
      where role = 'central_admin'
        and active
        and id <> old.id
    ) then
      raise exception 'Er moet minstens één actieve centrale beheerder blijven';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.enforce_plant_unit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
    and new.work_unit_id is distinct from old.work_unit_id
    and auth.uid() is not null
    and not public.is_central_admin()
  then
    raise exception 'Een zuivering kan niet naar een andere werkeenheid';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.enforce_checklist_plant()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'UPDATE' and new.treatment_plant_id is distinct from old.treatment_plant_id then
    raise exception 'Een checklijst blijft bij dezelfde zuivering';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.reject_direct_publish()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'published' then
    raise exception 'Publiceer een versie pas nadat de controlepunten zijn opgeslagen';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_version_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'published' then
      raise exception 'Gepubliceerde checklistversie is onveranderbaar';
    end if;
    return old;
  end if;

  if old.status = 'published' then
    raise exception 'Gepubliceerde checklistversie is onveranderbaar';
  end if;

  if new.checklist_id is distinct from old.checklist_id
    or new.version_number is distinct from old.version_number
  then
    raise exception 'Checklist en versienummer liggen vast';
  end if;

  if new.status = 'published' and old.status = 'draft' then
    new.published_at := coalesce(new.published_at, now());
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.enforce_item_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_version uuid;
  v_status text;
begin
  v_version := case
    when tg_op = 'DELETE' then old.checklist_version_id
    else new.checklist_version_id
  end;

  select status into v_status
  from public.checklist_versions
  where id = v_version;

  if v_status is distinct from 'draft' then
    raise exception 'Controlepunten van een gepubliceerde versie zijn onveranderbaar';
  end if;

  if tg_op = 'UPDATE' and new.checklist_version_id is distinct from old.checklist_version_id then
    raise exception 'Een controlepunt kan niet naar een andere versie';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.enforce_run_history()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_status text;
  v_name text;
begin
  if tg_op = 'DELETE' then
    raise exception 'Registraties worden niet verwijderd';
  end if;

  select status into v_status
  from public.checklist_versions
  where id = new.checklist_version_id;

  if v_status is distinct from 'published' then
    raise exception 'Een uitvoering hoort bij een gepubliceerde versie';
  end if;

  if tg_op = 'INSERT' and new.performed_by is not null then
    select full_name into v_name from public.profiles where id = new.performed_by;
    new.performer_name := coalesce(nullif(new.performer_name, ''), v_name, '');
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'completed' then
      raise exception 'Afgeronde registratie is onveranderbaar';
    end if;
    if new.checklist_version_id is distinct from old.checklist_version_id
      or new.performed_by is distinct from old.performed_by
      or new.performer_name is distinct from old.performer_name
    then
      raise exception 'Versie en uitvoerder van een registratie liggen vast';
    end if;
    if new.status = 'completed' then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.enforce_answer_history()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_run_status text;
  v_version uuid;
  v_item_version uuid;
begin
  if tg_op = 'DELETE' then
    raise exception 'Registraties worden niet verwijderd';
  end if;

  select status, checklist_version_id
  into v_run_status, v_version
  from public.checklist_runs
  where id = new.run_id;

  if v_run_status is null then
    raise exception 'Uitvoering niet gevonden';
  end if;

  if tg_op = 'UPDATE' and (
    new.run_id is distinct from old.run_id
    or new.checklist_item_id is distinct from old.checklist_item_id
  ) then
    raise exception 'Een antwoord blijft bij dezelfde uitvoering en hetzelfde controlepunt';
  end if;

  if v_run_status = 'completed' then
    raise exception 'Afgeronde registratie is onveranderbaar';
  end if;

  select checklist_version_id into v_item_version
  from public.checklist_items
  where id = new.checklist_item_id;

  if v_item_version is distinct from v_version then
    raise exception 'Antwoord hoort niet bij de versie van deze uitvoering';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.enforce_deviation_links()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_plant uuid;
begin
  if new.logbook_entry_id is not null then
    select treatment_plant_id into v_plant
    from public.logbook_entries
    where id = new.logbook_entry_id;
    if v_plant is distinct from new.treatment_plant_id then
      raise exception 'Een afwijking kan alleen aan een logboekregel van dezelfde zuivering gekoppeld worden';
    end if;
  end if;

  if new.checklist_answer_id is not null then
    select c.treatment_plant_id into v_plant
    from public.checklist_answers a
    join public.checklist_runs r on r.id = a.run_id
    join public.checklist_versions v on v.id = r.checklist_version_id
    join public.checklists c on c.id = v.checklist_id
    where a.id = new.checklist_answer_id;
    if v_plant is distinct from new.treatment_plant_id then
      raise exception 'Een afwijking hoort bij de zuivering van de registratie';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.stamp_logbook_author()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_name text;
begin
  if new.author_id is not null and new.author_name = '' then
    select full_name into v_name from public.profiles where id = new.author_id;
    new.author_name := coalesce(v_name, '');
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.write_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_actor_email text;
  v_entity uuid;
  v_unit uuid;
  v_summary text;
  v_changes jsonb;
  v_action text := lower(tg_op);
begin
  if tg_op = 'INSERT' then
    v_entity := new.id;
    v_changes := jsonb_build_object('new', to_jsonb(new) - 'updated_at');
  elsif tg_op = 'UPDATE' then
    v_entity := new.id;
    v_changes := public.changed_fields(
      to_jsonb(old) - 'updated_at',
      to_jsonb(new) - 'updated_at'
    );
    if v_changes->'old' = '{}'::jsonb and v_changes->'new' = '{}'::jsonb then
      return new;
    end if;
  else
    v_entity := old.id;
    v_changes := jsonb_build_object('old', to_jsonb(old) - 'updated_at');
  end if;

  if tg_table_name = 'work_units' then
    v_unit := coalesce(new.id, old.id);
    v_summary := case
      when tg_op = 'INSERT' then 'Werkeenheid toegevoegd'
      when tg_op = 'DELETE' then 'Werkeenheid verwijderd'
      when old.active and not new.active then 'Werkeenheid gedeactiveerd'
      when not old.active and new.active then 'Werkeenheid opnieuw geactiveerd'
      else 'Werkeenheid bijgewerkt'
    end;
  elsif tg_table_name = 'treatment_plants' then
    v_unit := coalesce(new.work_unit_id, old.work_unit_id);
    v_summary := case
      when tg_op = 'INSERT' then 'Zuivering toegevoegd'
      when tg_op = 'DELETE' then 'Zuivering verwijderd'
      when old.active and not new.active then 'Zuivering gedeactiveerd'
      when not old.active and new.active then 'Zuivering opnieuw geactiveerd'
      else 'Zuivering bijgewerkt'
    end;
  elsif tg_table_name = 'profiles' then
    v_unit := coalesce(new.work_unit_id, old.work_unit_id);
    v_summary := case
      when tg_op = 'INSERT' then 'Account aangemaakt'
      when tg_op = 'DELETE' then 'Account verwijderd'
      when old.active and not new.active then 'Gebruiker gedeactiveerd'
      when not old.active and new.active then 'Gebruiker opnieuw geactiveerd'
      when old.role is distinct from new.role
        or old.work_unit_id is distinct from new.work_unit_id
        then 'Gebruikersrechten gewijzigd'
      else 'Gebruiker bijgewerkt'
    end;
  elsif tg_table_name = 'checklists' then
    select work_unit_id into v_unit
    from public.treatment_plants
    where id = coalesce(new.treatment_plant_id, old.treatment_plant_id);
    v_summary := case
      when tg_op = 'INSERT' then 'Checklijst toegevoegd'
      when tg_op = 'DELETE' then 'Checklijst verwijderd'
      else 'Checklijst bijgewerkt'
    end;
  elsif tg_table_name = 'checklist_versions' then
    select tp.work_unit_id into v_unit
    from public.checklists c
    join public.treatment_plants tp on tp.id = c.treatment_plant_id
    where c.id = coalesce(new.checklist_id, old.checklist_id);
    v_summary := case
      when tg_op = 'INSERT' then 'Checklistversie toegevoegd'
      when tg_op = 'DELETE' then 'Checklistversie verwijderd'
      when old.status = 'draft' and new.status = 'published' then 'Checklistversie gepubliceerd'
      else 'Checklistversie bijgewerkt'
    end;
  elsif tg_table_name = 'checklist_items' then
    select tp.work_unit_id into v_unit
    from public.checklist_versions v
    join public.checklists c on c.id = v.checklist_id
    join public.treatment_plants tp on tp.id = c.treatment_plant_id
    where v.id = coalesce(new.checklist_version_id, old.checklist_version_id);
    v_summary := case
      when tg_op = 'INSERT' then 'Controlepunt toegevoegd'
      when tg_op = 'DELETE' then 'Controlepunt verwijderd'
      else 'Controlepunt bijgewerkt'
    end;
  else
    v_summary := tg_table_name || ' ' || v_action;
  end if;

  if v_actor is not null then
    select full_name, email into v_actor_name, v_actor_email
    from public.profiles
    where id = v_actor;
  end if;

  insert into public.audit_log (
    actor_id,
    actor_name,
    actor_email,
    action,
    entity_type,
    entity_id,
    work_unit_id,
    summary,
    changes
  ) values (
    v_actor,
    v_actor_name,
    v_actor_email,
    v_action,
    tg_table_name,
    v_entity,
    v_unit,
    v_summary,
    v_changes
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.audit_log_is_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Het auditlog kan niet worden gewijzigd';
end;
$$;

create or replace function public.record_auth_event(
  target_id uuid,
  event_action text,
  event_summary text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_unit uuid;
  v_name text;
  v_email text;
begin
  if auth.uid() is null or not public.is_central_admin() then
    raise exception 'Geen toegang';
  end if;

  if event_action not in ('auth_invite', 'auth_ban', 'auth_unban', 'auth_recovery') then
    raise exception 'Onbekende auth-actie';
  end if;

  select work_unit_id into v_unit from public.profiles where id = target_id;
  select full_name, email into v_name, v_email from public.profiles where id = auth.uid();

  insert into public.audit_log (
    actor_id,
    actor_name,
    actor_email,
    action,
    entity_type,
    entity_id,
    work_unit_id,
    summary,
    changes
  ) values (
    auth.uid(),
    v_name,
    v_email,
    event_action,
    'profiles',
    target_id,
    v_unit,
    event_summary,
    '{}'::jsonb
  );
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, work_unit_id, active)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    'employee',
    null,
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger profiles_enforce
  before update on public.profiles
  for each row execute function public.enforce_profile_rules();

create trigger profiles_audit
  after insert or update or delete on public.profiles
  for each row execute function public.write_audit();

create trigger work_units_touch
  before update on public.work_units
  for each row execute function public.touch_updated_at();

create trigger work_units_audit
  after insert or update or delete on public.work_units
  for each row execute function public.write_audit();

create trigger treatment_plants_enforce
  before insert or update on public.treatment_plants
  for each row execute function public.enforce_plant_unit();

create trigger treatment_plants_audit
  after insert or update or delete on public.treatment_plants
  for each row execute function public.write_audit();

create trigger checklists_enforce
  before insert or update or delete on public.checklists
  for each row execute function public.enforce_checklist_plant();

create trigger checklists_audit
  after insert or update or delete on public.checklists
  for each row execute function public.write_audit();

create trigger checklist_versions_insert
  before insert on public.checklist_versions
  for each row execute function public.reject_direct_publish();

create trigger checklist_versions_enforce
  before update or delete on public.checklist_versions
  for each row execute function public.enforce_version_immutable();

create trigger checklist_versions_audit
  after insert or update or delete on public.checklist_versions
  for each row execute function public.write_audit();

create trigger checklist_items_enforce
  before insert or update or delete on public.checklist_items
  for each row execute function public.enforce_item_immutable();

create trigger checklist_items_audit
  after insert or update or delete on public.checklist_items
  for each row execute function public.write_audit();

create trigger checklist_runs_enforce
  before insert or update or delete on public.checklist_runs
  for each row execute function public.enforce_run_history();

create trigger checklist_answers_enforce
  before insert or update or delete on public.checklist_answers
  for each row execute function public.enforce_answer_history();

create trigger logbook_entries_stamp
  before insert or update on public.logbook_entries
  for each row execute function public.stamp_logbook_author();

create trigger deviations_links
  before insert or update on public.deviations
  for each row execute function public.enforce_deviation_links();

create trigger audit_log_lock
  before update or delete on public.audit_log
  for each row execute function public.audit_log_is_append_only();

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.work_units enable row level security;
alter table public.profiles enable row level security;
alter table public.treatment_plants enable row level security;
alter table public.checklists enable row level security;
alter table public.checklist_versions enable row level security;
alter table public.checklist_items enable row level security;
alter table public.checklist_runs enable row level security;
alter table public.checklist_answers enable row level security;
alter table public.logbook_entries enable row level security;
alter table public.logbook_attachments enable row level security;
alter table public.deviations enable row level security;
alter table public.audit_log enable row level security;

create policy work_units_select on public.work_units
  for select to authenticated
  using (
    public.is_central_admin()
    or (
      public.is_active_user()
      and id = public.current_work_unit_id()
      and active
    )
  );

create policy work_units_insert on public.work_units
  for insert to authenticated
  with check (public.is_central_admin());

create policy work_units_update on public.work_units
  for update to authenticated
  using (public.is_central_admin())
  with check (public.is_central_admin());

create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_central_admin()
    or (
      public.is_active_user()
      and public.app_role() = 'unit_admin'
      and work_unit_id is not null
      and work_unit_id = public.current_work_unit_id()
    )
  );

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_central_admin())
  with check (id = auth.uid() or public.is_central_admin());

create policy treatment_plants_select on public.treatment_plants
  for select to authenticated
  using (public.can_read_unit(work_unit_id));

create policy treatment_plants_insert on public.treatment_plants
  for insert to authenticated
  with check (
    public.is_active_user()
    and (
      public.is_central_admin()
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

create policy treatment_plants_update on public.treatment_plants
  for update to authenticated
  using (
    public.is_active_user()
    and (
      public.is_central_admin()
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
        public.app_role() = 'unit_admin'
        and work_unit_id = public.current_work_unit_id()
        and exists (
          select 1 from public.work_units w
          where w.id = work_unit_id and w.active
        )
      )
    )
  );

-- Lezen van checklist- en logboektabellen is al begrensd per werkeenheid.
-- Schrijven komt pas in fase 3, via nieuwe policies. Zonder policy blokkeert RLS elke schrijfactie.

create policy checklists_select on public.checklists
  for select to authenticated
  using (
    exists (
      select 1
      from public.treatment_plants p
      where p.id = checklists.treatment_plant_id
        and public.can_read_unit(p.work_unit_id)
    )
  );

create policy checklist_versions_select on public.checklist_versions
  for select to authenticated
  using (
    exists (
      select 1
      from public.checklists c
      join public.treatment_plants p on p.id = c.treatment_plant_id
      where c.id = checklist_versions.checklist_id
        and public.can_read_unit(p.work_unit_id)
    )
  );

create policy checklist_items_select on public.checklist_items
  for select to authenticated
  using (
    exists (
      select 1
      from public.checklist_versions v
      join public.checklists c on c.id = v.checklist_id
      join public.treatment_plants p on p.id = c.treatment_plant_id
      where v.id = checklist_items.checklist_version_id
        and public.can_read_unit(p.work_unit_id)
    )
  );

create policy checklist_runs_select on public.checklist_runs
  for select to authenticated
  using (
    exists (
      select 1
      from public.checklist_versions v
      join public.checklists c on c.id = v.checklist_id
      join public.treatment_plants p on p.id = c.treatment_plant_id
      where v.id = checklist_runs.checklist_version_id
        and public.can_read_unit(p.work_unit_id)
    )
  );

create policy checklist_answers_select on public.checklist_answers
  for select to authenticated
  using (
    exists (
      select 1
      from public.checklist_runs r
      join public.checklist_versions v on v.id = r.checklist_version_id
      join public.checklists c on c.id = v.checklist_id
      join public.treatment_plants p on p.id = c.treatment_plant_id
      where r.id = checklist_answers.run_id
        and public.can_read_unit(p.work_unit_id)
    )
  );

create policy logbook_entries_select on public.logbook_entries
  for select to authenticated
  using (
    exists (
      select 1
      from public.treatment_plants p
      where p.id = logbook_entries.treatment_plant_id
        and public.can_read_unit(p.work_unit_id)
    )
  );

create policy logbook_attachments_select on public.logbook_attachments
  for select to authenticated
  using (
    exists (
      select 1
      from public.logbook_entries e
      join public.treatment_plants p on p.id = e.treatment_plant_id
      where e.id = logbook_attachments.logbook_entry_id
        and public.can_read_unit(p.work_unit_id)
    )
  );

create policy deviations_select on public.deviations
  for select to authenticated
  using (
    exists (
      select 1
      from public.treatment_plants p
      where p.id = deviations.treatment_plant_id
        and public.can_read_unit(p.work_unit_id)
    )
  );

create policy audit_log_select on public.audit_log
  for select to authenticated
  using (public.can_read_unit(work_unit_id));

-- ---------------------------------------------------------------------------
-- Rechten voor de API-rollen
-- ---------------------------------------------------------------------------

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
from anon, public;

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
to authenticated, service_role;

grant select on table public.audit_log to authenticated, service_role;

revoke all on function public.record_auth_event(uuid, text, text) from public;
grant execute on function public.record_auth_event(uuid, text, text) to authenticated;

grant execute on function
  public.is_central_admin(),
  public.is_active_user(),
  public.app_role(),
  public.current_work_unit_id(),
  public.can_read_unit(uuid)
to authenticated;

-- Eerste centrale beheerder, nadat het account in Authentication bestaat:
-- update public.profiles
-- set role = 'central_admin',
--     active = true,
--     work_unit_id = null,
--     full_name = 'Naam van de beheerder'
-- where email = 'jouw@adres';
