create function public.member_photo_records(p_key text, p_preview uuid default null)
returns table(id uuid, kind text, path text, service_id uuid, visit text, taken_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare cid uuid;
begin
 if p_preview is null then
  cid:=studio_member.ident(p_key);
 else
  perform studio_member.operator();
  cid:=p_preview;
 end if;
 return query select m.id,m.kind,m.storage_path,m.service_id,s.service_type,m.created_at
 from public.media m left join public.services s on s.id=m.service_id and s.customer_id=cid
 where m.customer_id=cid and m.kind in ('before','after')
   and split_part(m.storage_path,'/',1)=cid::text
   and substr(m.storage_path,length(cid::text)+2) ~ '^[a-zA-Z0-9_-]+[.][a-zA-Z0-9]+$'
 order by m.created_at desc,m.id;
end $$;
revoke all on function public.member_photo_records(text,uuid) from public;
grant execute on function public.member_photo_records(text,uuid) to anon,authenticated;
