-- Start a project → conversation → agreement → sign → pay → progress.

-- What the client asked for on the Start a project form.
alter table leads
  add column if not exists ref text unique,
  add column if not exists services text[],
  add column if not exists client_type text,
  add column if not exists country text,
  add column if not exists goals text,
  add column if not exists brief text,
  add column if not exists timeline text,
  add column if not exists budget_label text,
  add column if not exists budget_currency text,
  add column if not exists budget_kes_max numeric(14,2);

-- Every message to and from the client about a lead.
create table if not exists lead_messages (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  direction text not null check (direction in ('out', 'in')),
  subject text,
  body text not null,
  from_email text,
  to_email text,
  sent_by uuid references auth.users(id) on delete set null,
  provider_id text unique,
  created_at timestamptz not null default now()
);
create index if not exists lead_messages_lead on lead_messages (lead_id, created_at);
alter table lead_messages enable row level security;
create policy staff_all on lead_messages for all using (is_staff()) with check (is_staff());

-- The agreement the client signs before work and payment.
create table if not exists agreements (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references leads(id) on delete set null,
  client_id uuid not null references clients(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  deposit_invoice_id uuid references invoices(id) on delete set null,
  title text not null,
  scope text not null,
  items jsonb not null default '[]',
  total_kes numeric(14,2) not null check (total_kes >= 0),
  deposit_pct numeric(5,2) not null check (deposit_pct between 0 and 100),
  start_date date,
  end_date date,
  terms text not null,
  terms_hash text not null,
  status text not null default 'sent' check (status in ('sent', 'signed', 'cancelled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  viewed_at timestamptz,
  signed_name text,
  signed_title text,
  signed_email text,
  signed_at timestamptz,
  signed_ip text,
  signed_ua text,
  signature text,
  otp_hash text,
  otp_expires_at timestamptz,
  otp_tries int not null default 0
);
create index if not exists agreements_client on agreements (client_id, created_at desc);
alter table agreements enable row level security;
create policy staff_all on agreements for all using (is_staff()) with check (is_staff());

-- KRA eTIMS number, and the open checkout so one invoice can't be paid twice at once.
alter table invoices
  add column if not exists etims_number text,
  add column if not exists pay_ref text,
  add column if not exists pay_url text,
  add column if not exists pay_amount numeric(14,2),
  add column if not exists pay_started_at timestamptz;

-- Invoices raised under an agreement (deposit, then balance).
alter table invoices add column if not exists agreement_id uuid references agreements(id) on delete set null;
create index if not exists invoices_agreement on invoices (agreement_id);
