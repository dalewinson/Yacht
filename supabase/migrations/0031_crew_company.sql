-- Give contacts a proper company field (separate from specialty), used to
-- suggest vendors on service log entries.
alter table public.crew add column if not exists company text;

notify pgrst, 'reload schema';
