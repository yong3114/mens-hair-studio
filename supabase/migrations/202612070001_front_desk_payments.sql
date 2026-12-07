create or replace function studio_member.points(cid uuid) returns integer
language sql stable set search_path='' as $$
  select greatest(0, floor(coalesce((
    select sum(case
      when type='refund' and status in ('paid','refunded') then -amount
      when type<>'refund' and status='paid' then amount else 0 end)
    from public.payments where customer_id=cid
  ),0)) - coalesce((select sum(cost) from studio_member.vouchers where customer_id=cid),0))::integer
$$;

create function public.payment_register(p_search text, p_tab text, p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  with matched as (
    select p.*, jsonb_build_object('name',c.name,'whatsapp_name',c.whatsapp_name) as customers
    from public.payments p join public.customers c on c.id=p.customer_id
    where (p_tab='all' or (p_tab='refund' and p.type='refund') or p.status=p_tab)
      and strpos(lower(concat_ws(' ',c.name,c.whatsapp_name,p.type,p.method,p.status,p.reference)), lower(trim(coalesce(p_search,''))))>0
  ), counts as (
    select count(*) as total, least(greatest(1,p_page),greatest(1,ceil(count(*)/30.0)::int)) as page from matched
  ), visible as (
    select * from matched order by created_at desc,id desc limit 30 offset (select (page-1)*30 from counts)
  )
  select jsonb_build_object('matched',counts.total,'page',counts.page,
    'rows',coalesce((select jsonb_agg(to_jsonb(v) order by created_at desc,id desc) from visible v),'[]'),
    'transactions',totals.n,'paid',totals.paid,'due',totals.due,'refunds',totals.refunds)
  from counts cross join (select count(*) n,
    coalesce(sum(amount) filter(where status='paid' and type<>'refund'),0) paid,
    coalesce(sum(amount) filter(where status='outstanding'),0) due,
    coalesce(sum(amount) filter(where type='refund' and status in ('paid','refunded')),0) refunds
    from public.payments) totals
$$;
revoke all on function public.payment_register(text,text,integer) from public,anon;
grant execute on function public.payment_register(text,text,integer) to authenticated;

insert into studio_member.offers(title,cost)
select 'RM10 maintenance voucher',300
where not exists(select from studio_member.offers where active and cost=300 and lower(title) like '%rm10%');
