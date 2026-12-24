-- Email the shop when someone uses the contact form.
insert into public.email_automations (key, name, description, category, delay_minutes, subject, heading, body, position) values
  ('staff_new_message', 'New message alert', 'Tells you when someone uses the contact form. Reply to it to answer them.', 'staff', 0,
   'Message from {{first_name}}', 'You have a new message', '', 115);

create function public.contact_message_received() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform queue_email('staff_new_message', (select coalesce(nullif(notification_email, ''), support_email) from store_settings),
                      jsonb_build_object('message_id', new.id, 'first_name', new.name), 'staff_new_message:' || new.id);
  return null;
end $$;
revoke execute on function public.contact_message_received() from public, anon, authenticated;
create trigger contact_message_received after insert on public.contact_messages
  for each row execute function public.contact_message_received();

-- Tags come from the subscriber and from the customer record with the same address. People who bought on
-- Shopify count as having ordered: the importer tags those customers "ordered-on-shopify".
create or replace function public.audience_members(p_audience jsonb) returns setof public.subscribers
language sql stable security definer set search_path = public, extensions as $$
  select s.* from subscribers s
  left join customers c on c.email = s.email
  cross join lateral (select s.tags || coalesce(c.tags, '{}') as tags) all_tags
  cross join lateral (
    select 'ordered-on-shopify' = any (all_tags.tags)
        or exists (select 1 from orders o where o.email = s.email and o.paid_at is not null) as has_ordered
  ) history
  where s.status = 'subscribed'
    and case coalesce(p_audience ->> 'type', 'all')
      when 'all' then true
      when 'customers' then history.has_ordered
      when 'never_ordered' then not history.has_ordered
      when 'tag' then (p_audience ->> 'tag') = any (all_tags.tags)
      else false end;
$$;
