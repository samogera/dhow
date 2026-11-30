alter table verifications add column if not exists consent_at timestamptz, add column if not exists consent_by uuid references auth.users(id) on delete set null;
