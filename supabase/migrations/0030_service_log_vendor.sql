-- Add a vendor (company) field to service log entries, alongside the tech.
alter table public.service_log add column if not exists vendor text;

notify pgrst, 'reload schema';
