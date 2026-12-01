-- EcoReport: schema, triggers and SQL functions for a plain PostgreSQL database (Neon).
-- Run once on an empty database: npm run db:schema
--
-- Access model (explain this in the viva):
--   * The browser never talks to the database. Only the Next.js server does, with one
--     DATABASE_URL, from server components, server actions and route handlers.
--   * Public pages read and write only through the 3 functions below, which never
--     return the reporter's name or contact:
--       submit_complaint             -> create a complaint, get a tracking ID back
--       get_complaint_by_tracking_id -> read ONE complaint (needs the exact ID)
--       get_public_complaints        -> anonymised rows for the public dashboard
--   * Admin pages and actions first check the signed session cookie in server code
--     (src/lib/auth.ts). Only they change a status or add an intervention.

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
create type public.complaint_type_enum as enum (
  'air_pollution', 'water_pollution', 'illegal_dumping',
  'noise', 'deforestation', 'other'
);

create type public.complaint_status_enum as enum (
  'submitted', 'under_review', 'action_taken', 'resolved', 'rejected'
);

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
-- Counter used to build tracking IDs like ECO-2026-0001.
-- shortcut: one global counter (does not restart each year), fine for a prototype.
create sequence public.complaint_seq;

create table public.complaints (
  id               uuid primary key default gen_random_uuid(),
  tracking_id      text not null unique,             -- filled by trigger below
  complaint_type   public.complaint_type_enum not null,
  description      text not null check (char_length(description) between 10 and 2000),
  location_text    text not null check (char_length(location_text) between 3 and 300),
  latitude         double precision check (latitude  between -90  and 90),
  longitude        double precision check (longitude between -180 and 180),
  complaint_date   date not null default current_date,
  status           public.complaint_status_enum not null default 'submitted',
  reporter_name    text not null check (char_length(reporter_name) between 2 and 100),
  reporter_contact text not null check (char_length(reporter_contact) between 3 and 100),
  -- Unused for now: photo upload is future scope (see README).
  photo_url        text check (photo_url is null or (photo_url ~ '^https?://' and char_length(photo_url) <= 500)),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- a map pin needs both coordinates, or neither
  constraint lat_lng_together check ((latitude is null) = (longitude is null))
);

create table public.interventions (
  id                uuid primary key default gen_random_uuid(),
  complaint_id      uuid not null references public.complaints(id) on delete cascade,
  action_taken      text not null check (char_length(action_taken) between 3 and 1000),
  department        text not null check (char_length(department) between 2 and 200),
  intervention_date date not null default current_date,
  remarks           text,
  created_at        timestamptz not null default now()
);

create table public.status_history (
  id           uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  old_status   public.complaint_status_enum,          -- null for the very first entry
  new_status   public.complaint_status_enum not null,
  changed_at   timestamptz not null default now()
);

-- Admin accounts. Create one with: npm run db:create-admin
-- Emails are stored in lower case, so the unique check ignores case.
create table public.admins (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  password_hash text not null,                       -- bcrypt, never the password itself
  created_at    timestamptz not null default now()
);

create index complaints_status_idx        on public.complaints (status);
create index complaints_date_idx          on public.complaints (complaint_date);
create index interventions_complaint_idx  on public.interventions (complaint_id);
create index status_history_complaint_idx on public.status_history (complaint_id);

-- ---------------------------------------------------------------------------
-- 3. Triggers
-- ---------------------------------------------------------------------------
-- 3a. Build the human-friendly tracking ID before a new row is stored.
create function public.set_tracking_id() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.tracking_id is null or new.tracking_id = '' then
    new.tracking_id := 'ECO-' || to_char(now(), 'YYYY') || '-'
                       || lpad(nextval('public.complaint_seq')::text, 4, '0');
  end if;
  return new;
end $$;

create trigger complaints_set_tracking_id
  before insert on public.complaints
  for each row execute function public.set_tracking_id();

-- 3b. Keep updated_at fresh on every update.
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger complaints_touch_updated_at
  before update on public.complaints
  for each row execute function public.touch_updated_at();

-- 3c. Write a status_history row on insert (first status) and whenever status changes.
create function public.log_status_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.status_history (complaint_id, old_status, new_status)
    values (new.id, null, new.status);
  elsif new.status is distinct from old.status then
    insert into public.status_history (complaint_id, old_status, new_status)
    values (new.id, old.status, new.status);
  end if;
  return new;
end $$;

create trigger complaints_log_status_change
  after insert or update of status on public.complaints
  for each row execute function public.log_status_change();

-- ---------------------------------------------------------------------------
-- 4. Public functions. Each returns just what is safe to show.
--    Reporter name/contact are never returned.
-- ---------------------------------------------------------------------------

-- 4a. Create a complaint. Status/tracking_id can't be chosen by the caller.
create function public.submit_complaint(
  p_type             public.complaint_type_enum,
  p_description      text,
  p_location_text    text,
  p_latitude         double precision,
  p_longitude        double precision,
  p_date             date,
  p_reporter_name    text,
  p_reporter_contact text
) returns text
language plpgsql set search_path = '' as $$
declare
  v_tracking_id text;
begin
  -- +1 day tolerance so a reporter ahead of UTC (e.g. India) is not rejected.
  if p_date is not null and p_date > current_date + 1 then
    raise exception 'Complaint date cannot be in the future' using errcode = '22023';
  end if;

  -- Table CHECK constraints validate lengths and coordinates.
  insert into public.complaints (
    complaint_type, description, location_text, latitude, longitude,
    complaint_date, reporter_name, reporter_contact
  ) values (
    p_type, trim(p_description), trim(p_location_text), p_latitude, p_longitude,
    coalesce(p_date, current_date), trim(p_reporter_name), trim(p_reporter_contact)
  ) returning tracking_id into v_tracking_id;

  return v_tracking_id;
end $$;

-- 4b. Track ONE complaint by its exact tracking ID. Returns NULL if not found.
create function public.get_complaint_by_tracking_id(p_tracking_id text)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'complaint', jsonb_build_object(
      'tracking_id',    c.tracking_id,
      'complaint_type', c.complaint_type,
      'description',    c.description,
      'location_text',  c.location_text,
      'latitude',       c.latitude,
      'longitude',      c.longitude,
      'complaint_date', c.complaint_date,
      'status',         c.status,
      'created_at',     c.created_at,
      'updated_at',     c.updated_at
    ),
    'interventions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'action_taken',      i.action_taken,
        'department',        i.department,
        'intervention_date', i.intervention_date,
        'remarks',           i.remarks
      ) order by i.intervention_date, i.created_at)
      from public.interventions i where i.complaint_id = c.id
    ), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
        'old_status', h.old_status,
        'new_status', h.new_status,
        'changed_at', h.changed_at
      ) order by h.changed_at)
      from public.status_history h where h.complaint_id = c.id
    ), '[]'::jsonb)
  )
  from public.complaints c
  where c.tracking_id = upper(trim(p_tracking_id));
$$;

-- 4c. Anonymised rows for the landing-page counters and the public dashboard.
-- shortcut: capped at 5000 rows and aggregated in the app, fine at prototype
-- scale; move the aggregation into SQL if the table grows large.
create function public.get_public_complaints()
returns table (
  tracking_id    text,
  complaint_type public.complaint_type_enum,
  location_text  text,
  latitude       double precision,
  longitude      double precision,
  complaint_date date,
  status         public.complaint_status_enum,
  created_at     timestamptz,
  resolved_at    timestamptz
)
language sql stable set search_path = '' as $$
  select c.tracking_id, c.complaint_type, c.location_text, c.latitude, c.longitude,
         c.complaint_date, c.status, c.created_at,
         case when c.status = 'resolved' then
           (select max(h.changed_at) from public.status_history h
             where h.complaint_id = c.id and h.new_status = 'resolved')
         end
  from public.complaints c
  order by c.created_at desc
  limit 5000;
$$;
