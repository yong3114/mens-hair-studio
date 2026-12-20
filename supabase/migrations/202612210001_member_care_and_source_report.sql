create or replace function studio_member.home_for(cid uuid) returns jsonb language plpgsql security invoker set search_path='' as $$

declare
 latest public.services%rowtype;
begin
 select service_type, completed_at, next_maintenance_date, customer_notes
 into latest.service_type, latest.completed_at, latest.next_maintenance_date, latest.customer_notes
 from public.services
 where customer_id=cid and status='completed'
 order by completed_at desc nulls last, created_at desc, id desc limit 1;
 return jsonb_build_object('name',(select coalesce(nullif(name,''),whatsapp_name) from public.customers where id=cid),
 'profile',(select jsonb_build_object('phone',phone,'email',email,'area',area) from public.customers where id=cid),
 'last_service',latest.completed_at,
 'care',case when latest.service_type is not null then jsonb_build_object('service',latest.service_type,'note',nullif(trim(latest.customer_notes),'')) end,
 'credit',(select coalesce(sum(case when type='use' then -amount else amount end),0) from public.credit_transactions where customer_id=cid),
 'deal_balance',(select coalesce(sum(balance_amount),0) from public.deals where customer_id=cid and status<>'cancelled'),
 'outstanding',(select coalesce(sum(amount),0) from public.payments where customer_id=cid and status='outstanding'),
 'points',studio_member.points(cid),
 'systems',(select coalesce(jsonb_agg(jsonb_build_object('code',code,'base',base,'colour',colour,'size',size,'density',density,'installed',installed_date,'days',(now() at time zone 'Asia/Kuala_Lumpur')::date-installed_date::date) order by installed_date desc),'[]') from public.hair_systems where customer_id=cid and status='installed'),
 'due',latest.next_maintenance_date,
 'visits',(select coalesce(jsonb_agg(jsonb_build_object('service',service_type,'starts',scheduled_at,'status',status) order by scheduled_at),'[]') from public.appointments where customer_id=cid and scheduled_at>=now() and status in ('tentative','confirmed','in_progress')),
 'slots',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'service',service,'starts',starts,'minutes',minutes) order by starts),'[]') from studio_member.available),
 'offers',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'cost',cost) order by cost),'[]') from studio_member.offers where active),
 'vouchers',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'used',used_at is not null)),'[]') from studio_member.vouchers where customer_id=cid));
end $$;


-- Each column measures activity in the selected Malaysian calendar month.
create function public.monthly_source_report(p_month date)
returns table(source text, enquiries bigint, attended bigint, signed bigint, net_paid numeric)
language plpgsql stable security invoker set search_path='' as $$
declare
 month_start timestamptz := date_trunc('month', p_month::timestamp) at time zone 'Asia/Kuala_Lumpur';
 month_end timestamptz := (date_trunc('month', p_month::timestamp) + interval '1 month') at time zone 'Asia/Kuala_Lumpur';
begin
 if public.studio_staff_role() is null then raise exception 'Staff access required'; end if;
 return query
 with events as (
   select l.id as lead, 1 as enquiry, 0 as visit, 0 as deal, 0::numeric as paid
   from public.leads l where l.created_at >= month_start and l.created_at < month_end
   union all
   select coalesce(v.lead_id,a.lead_id,c.source_lead_id),0,1,0,0
   from public.consultations v
   left join public.appointments a on a.id=v.appointment_id
   left join public.customers c on c.id=coalesce(v.customer_id,a.customer_id)
   where v.status='completed' and v.completed_at >= month_start and v.completed_at < month_end
   union all
   select coalesce(d.lead_id,c.source_lead_id),0,0,1,0
   from public.deals d left join public.customers c on c.id=d.customer_id
   where d.status<>'cancelled' and d.signed_at >= month_start and d.signed_at < month_end
   union all
   select c.source_lead_id,0,0,0,case when p.type='refund' then -p.amount else p.amount end
   from public.payments p left join public.customers c on c.id=p.customer_id
   where (p.status='paid' or (p.type='refund' and p.status='refunded'))
     and coalesce(p.paid_at,p.created_at) >= month_start and coalesce(p.paid_at,p.created_at) < month_end
 )
 select coalesce(nullif(trim(l.source),''),'Unattributed'),sum(e.enquiry),sum(e.visit),sum(e.deal),sum(e.paid)
 from events e left join public.leads l on l.id=e.lead
 group by 1 order by sum(e.paid) desc, sum(e.enquiry) desc, 1;
end $$;
revoke all on function public.monthly_source_report(date) from public,anon;
grant execute on function public.monthly_source_report(date) to authenticated;
