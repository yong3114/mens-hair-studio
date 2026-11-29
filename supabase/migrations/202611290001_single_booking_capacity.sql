-- Apply the new staffing rule from the local effective date, preserving historical overlaps.
alter table public.appointments add constraint studio_one_active_booking
 exclude using gist (tstzrange(blocked_start,blocked_end,'[)') with &&)
 where (status in ('tentative','confirmed','in_progress')
        and blocked_end > timestamptz '2026-11-29 00:00:00+08');

create or replace function public.confirm_visit_request(p_id uuid,p_start timestamptz,p_minutes int,p_staff uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare r studio_member.visit_requests; aid uuid;
begin perform studio_member.operator();
 select * into strict r from studio_member.visit_requests where id=p_id for update;
 if r.resolved_at is not null then return r.appointment_id; end if;
 if p_start is null or p_start<=now() or p_minutes is null or p_minutes not in(60,90,120) or not exists(select 1 from public.profiles where id=p_staff and active) then raise exception 'Choose a future time, duration and active staff member'; end if;
 insert into public.appointments(customer_id,assigned_user_id,service_type,scheduled_at,duration_min,location_type,status,notes) values(r.customer_id,p_staff,r.service,p_start,p_minutes,'studio','confirmed',concat_ws(E'\n','Contact: '||r.phone,case when r.passengers>0 then 'JB CIQ pickup: '||r.passengers||' passenger(s)' end,nullif(r.note,''))) returning id into aid;
 update studio_member.visit_requests set appointment_id=aid,resolved_at=now() where id=p_id;
 return aid;
exception when exclusion_violation then
 raise exception 'The studio is already booked during this time. Please choose another time.';
end $$;
