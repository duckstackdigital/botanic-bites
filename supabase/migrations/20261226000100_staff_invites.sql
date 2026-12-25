-- Owners invite people to the admin by email. The link in that email is signed by the Worker, so nothing stored here
-- is enough to use an invite.
set search_path = public, extensions;

create table public.staff_invites (
  id          uuid primary key default gen_random_uuid(),
  email       citext not null unique,
  expires_at  timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);

alter table public.staff_invites enable row level security;
revoke all on public.staff_invites from anon, authenticated;
grant select, insert, delete on public.staff_invites to authenticated;
grant all on public.staff_invites to service_role;
create policy "Owners manage invites" on public.staff_invites for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

insert into public.email_automations (key, name, description, category, delay_minutes, subject, heading, body, position) values
  ('staff_invite', 'Team invite', 'Sent when you invite someone to the admin.', 'staff', 0,
   'You are invited to help run Botanic Bites', 'Join the team', 'You have been invited to help run the Botanic Bites shop.', 130);
