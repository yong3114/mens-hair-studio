alter table public.appointments add column installation_deal_id uuid references public.deals(id);
create function public.check_booking_deal() returns trigger language plpgsql set search_path='' as $$
begin
 if new.installation_deal_id is not null and (
   new.service_type is distinct from 'New System Installation' or not exists(
    select from public.deals where id=new.installation_deal_id and customer_id=new.customer_id
   )) then raise exception 'Choose an installation deal for this client.'; end if;
 return new;
end $$;
create trigger check_booking_deal before insert or update of customer_id,service_type,installation_deal_id
on public.appointments for each row execute function public.check_booking_deal();

alter table public.payments add column receipt_request uuid unique, add column receipt_signature jsonb;
create function public.save_desk_receipt(p_request uuid,p_payload jsonb,p_deal uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare existing public.payments; pid uuid; signature jsonb:=jsonb_build_array(p_payload,p_deal);
begin
 if p_request is null then raise exception 'Receipt request required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into existing from public.payments where receipt_request=p_request;
 if found then
   if existing.receipt_signature is distinct from signature then raise exception 'Receipt details changed; review the saved payment.'; end if;
   return existing.id;
 end if;
 pid:=public.record_payment(p_payload,p_deal,case when p_deal is not null then (p_payload->>'amount')::numeric end);
 update public.payments set receipt_request=p_request,receipt_signature=signature where id=pid;
 return pid;
end $$;
revoke all on function public.save_desk_receipt(uuid,jsonb,uuid) from public,anon;
grant execute on function public.save_desk_receipt(uuid,jsonb,uuid) to authenticated;

create function public.export_business_snapshot() returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare t text; rows jsonb; data jsonb:='{}';
begin
 if public.studio_staff_role() is distinct from 'admin' then raise exception 'Administrator access required'; end if;
 foreach t in array array['profiles','leads','lead_followups','customers','appointments','consultations','deals','services','hair_systems','consumables','inventory_movements','payments','payment_allocations','credit_transactions','media','notifications','activity_log'] loop
   execute format('select coalesce(jsonb_agg(to_jsonb(r) order by id),''[]''::jsonb) from public.%I r',t) into rows;
   data:=data||jsonb_build_object(t,rows);
 end loop;
 return jsonb_build_object('exported_at',now(),'version','2026-12-08','data',data);
end $$;
revoke all on function public.export_business_snapshot() from public,anon;
grant execute on function public.export_business_snapshot() to authenticated;

create or replace function public.normalize_lead_stage() returns trigger language plpgsql set search_path='' as $$
begin
 if new.stage in ('follow_up','consultation_done') then new.stage:='contacted'; end if;
 if new.stage in ('signed','lost') then new.follow_up_date:=null; end if;
 return new;
end $$;
create or replace trigger trg_normalize_lead_stage before insert or update of stage,follow_up_date on public.leads
 for each row execute function public.normalize_lead_stage();

CREATE OR REPLACE FUNCTION public.complete_service(p_payload jsonb, p_consumptions jsonb DEFAULT '[]'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
declare
  sid uuid;
  service_status text;
  x jsonb;
  cid uuid;
  q numeric;
  available numeric;
  appointment_uuid uuid;
  service_name text;
  reserved_hs uuid;
  booked_deal uuid;
  candidates uuid[];
  installation_deal uuid;
  service_charge numeric;
  payment_amount numeric;
  allocation_amount numeric;
  payment_type text;
begin
  sid:=nullif(p_payload->>'service_id','')::uuid;
  appointment_uuid:=nullif(p_payload->>'appointment_id','')::uuid;
  service_name:=coalesce(p_payload->>'service_type','');
  service_charge:=greatest(coalesce(nullif(p_payload->>'service_price','')::numeric,nullif(p_payload->>'amount','')::numeric,0),0);

  if p_payload ? 'payment_amount' then
    payment_amount:=greatest(coalesce(nullif(p_payload->>'payment_amount','')::numeric,0),0);
  else
    payment_amount:=greatest(coalesce(nullif(p_payload->>'amount','')::numeric,0),0);
  end if;

  if sid is not null then
    select status into service_status from public.services where id=sid for update;
    if not found then raise exception 'Service not found'; end if;
    if service_status='completed' then raise exception 'Service already completed'; end if;
    if service_status='cancelled' then raise exception 'Cancelled service cannot be completed'; end if;

    update public.services set
      customer_id=(p_payload->>'customer_id')::uuid,
      appointment_id=appointment_uuid,
      service_type=service_name,
      technician_id=nullif(p_payload->>'technician_id','')::uuid,
      amount=service_charge,
      completed_at=coalesce(nullif(p_payload->>'completed_at','')::timestamptz,now()),
      next_maintenance_date=nullif(p_payload->>'next_maintenance_date','')::date,
      technical_notes=p_payload->>'technical_notes',
      customer_notes=p_payload->>'customer_notes',
      status='completed'
    where id=sid;
  else
    insert into public.services(customer_id,appointment_id,service_type,technician_id,amount,started_at,completed_at,next_maintenance_date,technical_notes,customer_notes,status)
    values(
      (p_payload->>'customer_id')::uuid,
      appointment_uuid,
      service_name,
      nullif(p_payload->>'technician_id','')::uuid,
      service_charge,
      coalesce(nullif(p_payload->>'started_at','')::timestamptz,now()),
      now(),
      nullif(p_payload->>'next_maintenance_date','')::date,
      p_payload->>'technical_notes',
      p_payload->>'customer_notes',
      'completed'
    )
    returning id into sid;
  end if;

  for x in select * from jsonb_array_elements(coalesce(p_consumptions,'[]'::jsonb)) loop
    cid:=(x->>'consumable_id')::uuid;
    q:=(x->>'qty')::numeric;
    if q<=0 then continue; end if;
    select qty into available from public.consumables where id=cid for update;
    if available is null then raise exception 'Consumable not found'; end if;
    if available<q then raise exception 'Insufficient consumable stock'; end if;
    update public.consumables set qty=qty-q where id=cid;
    insert into public.inventory_movements(item_type,item_id,movement_type,qty,reason,service_id)
    values('consumable',cid,'used',q,'Used in service',sid);
  end loop;

  if service_name='New System Installation' then
    if appointment_uuid is not null then
      select installation_deal_id into booked_deal from public.appointments
       where id=appointment_uuid and customer_id=(p_payload->>'customer_id')::uuid for update;
      if not found then raise exception 'Booking and client do not match.'; end if;
    end if;
    installation_deal:=nullif(p_payload->>'installation_deal_id','')::uuid;
    if booked_deal is not null and installation_deal is not null and booked_deal<>installation_deal then
      raise exception 'The selected deal differs from the booked deal. Review the booking.';
    end if;
    installation_deal:=coalesce(booked_deal,installation_deal);
    if installation_deal is null then
      select array_agg(id) into candidates from public.deals
       where customer_id=(p_payload->>'customer_id')::uuid and status in ('signed','system_reserved','system_ordered','ready_for_installation','installation_booked');
      if cardinality(candidates)>1 then raise exception 'Select the deal for this installation.'; end if;
      installation_deal:=candidates[1];
    end if;
    if installation_deal is not null then
      select hair_system_id into reserved_hs from public.deals where id=installation_deal
       and customer_id=(p_payload->>'customer_id')::uuid and status in ('signed','system_reserved','system_ordered','ready_for_installation','installation_booked') for update;
      if not found then raise exception 'This installation deal is no longer open for this client.'; end if;
      if reserved_hs is not null then
        perform 1 from public.hair_systems where id=reserved_hs and status in ('reserved','available')
         and (customer_id is null or customer_id=(p_payload->>'customer_id')::uuid) for update;
        if not found then raise exception 'The selected hair system is no longer available for this client.'; end if;
      end if;
      update public.appointments set installation_deal_id=installation_deal where id=appointment_uuid and installation_deal_id is null;
    end if;
  end if;

  if payment_amount>0 then
    allocation_amount:=0;
    if installation_deal is not null then
      select least(payment_amount,balance_amount) into allocation_amount
      from public.deals where id=installation_deal;
    end if;

    payment_type:=case when allocation_amount>0 and allocation_amount=payment_amount then 'balance' else 'sale' end;

    perform public.record_payment(
      jsonb_build_object(
        'customer_id',(p_payload->>'customer_id')::uuid,
        'service_id',sid,
        'type',payment_type,
        'method',coalesce(nullif(p_payload->>'payment_method',''),'Other'),
        'amount',payment_amount,
        'status',coalesce(nullif(p_payload->>'payment_status',''),'paid'),
        'notes',case when installation_deal is not null then 'Collected during installation service' else 'Collected during service' end
      ),
      case when allocation_amount>0 then installation_deal else null end,
      case when allocation_amount>0 then allocation_amount else null end
    );
  end if;

  if appointment_uuid is not null then
    update public.appointments set status='completed' where id=appointment_uuid;
  end if;

  if service_name='New System Installation' then
    update public.customers set lifecycle_stage='active'
    where id=(p_payload->>'customer_id')::uuid;

    if installation_deal is not null then
      update public.deals set status='installed',installed_at=now()
      where id=installation_deal;
    end if;

    if reserved_hs is not null then
      update public.hair_systems
      set status='installed',installed_date=current_date,customer_id=(p_payload->>'customer_id')::uuid
      where id=reserved_hs;

      insert into public.inventory_movements(item_type,item_id,movement_type,qty,reason,service_id)
      values('hair_system',reserved_hs,'installed',1,'Installed to client',sid);
    end if;
  end if;

  return sid;
end $function$;
