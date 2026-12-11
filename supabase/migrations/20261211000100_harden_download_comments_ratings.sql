-- Applied to Supabase project zero.
-- Preserve a backup before redacting the only exposed direct download URL.
create table if not exists public.items_link_redaction_backup (
  item_id bigint primary key, original_data jsonb not null,
  backed_up_at timestamptz not null default now()
);
insert into public.items_link_redaction_backup(item_id,original_data)
select i.id,i.data from public.items i
where i.id=371 and coalesce(i.data->'links'->0->>'u','') ~* '^https?://'
on conflict(item_id) do nothing;
update public.items i
set data=jsonb_set(i.data,'{links,0,u}',to_jsonb('@'::text),false)
where i.id=371 and coalesce(i.data->'links'->0->>'u','') ~* '^https?://'
and exists(select 1 from public.game_links g where g.item_id=i.id and g.links->>'L0'=i.data->'links'->0->>'u');

create table if not exists public.comment_post_limits(name_key text primary key,last_post_at timestamptz not null);
revoke all on table public.comment_post_limits from public,anon,authenticated;
alter table public.comment_post_limits enable row level security;

create or replace function public.add_comment(p_game text,p_name text,p_body text)
returns void language plpgsql security definer set search_path=public,pg_temp as $function$
declare v_game text:=btrim(coalesce(p_game,'')); v_name text:=btrim(coalesce(p_name,'')); v_body text:=btrim(coalesce(p_body,'')); v_rows integer;
begin
 if v_game='' or length(v_game)>200 then raise exception 'Invalid game'; end if;
 if v_name='' or length(v_name)>30 then raise exception 'Name must be 1-30 characters'; end if;
 if v_body='' or length(v_body)>500 then raise exception 'Comment must be 1-500 characters'; end if;
 if not exists(select 1 from public.items i where i.data->>'n'=v_game and coalesce(i.data->'archived','false'::jsonb)<>'true'::jsonb) then raise exception 'Game not found'; end if;
 insert into public.comment_post_limits(name_key,last_post_at) values(lower(v_name),now())
 on conflict(name_key) do update set last_post_at=excluded.last_post_at
 where public.comment_post_limits.last_post_at<now()-interval '20 seconds';
 get diagnostics v_rows=row_count;
 if v_rows=0 then raise exception 'Please wait before posting another comment'; end if;
 insert into public.comments(game,name,body) values(v_game,v_name,v_body);
end; $function$;

create or replace function public.rate_game(p_game text,p_uid text,p_stars integer,p_reaction integer)
returns void language plpgsql security definer set search_path=public,pg_temp as $function$
declare v_game text:=btrim(coalesce(p_game,'')); v_uid text:=btrim(coalesce(p_uid,''));
begin
 if v_game='' or length(v_game)>200 then raise exception 'Invalid game'; end if;
 if v_uid !~ '^[A-Za-z0-9-]{16,80}$' then raise exception 'Invalid visitor id'; end if;
 if p_stars is not null and p_stars not between 1 and 5 then raise exception 'Stars must be between 1 and 5'; end if;
 if p_reaction is not null and p_reaction not in(-1,0,1) then raise exception 'Invalid reaction'; end if;
 if p_stars is null and (p_reaction is null or p_reaction=0) then raise exception 'No rating supplied'; end if;
 if not exists(select 1 from public.items i where i.data->>'n'=v_game and coalesce(i.data->'archived','false'::jsonb)<>'true'::jsonb) then raise exception 'Game not found'; end if;
 insert into public.votes(game,uid,stars,reaction) values(v_game,v_uid,p_stars,nullif(p_reaction,0))
 on conflict(game,uid) do update set stars=case when p_stars is null then public.votes.stars else p_stars end,
 reaction=case when p_reaction is null then public.votes.reaction else nullif(p_reaction,0) end,updated_at=now();
end; $function$;

revoke all on function public.add_comment(text,text,text) from public;
grant execute on function public.add_comment(text,text,text) to anon,authenticated;
revoke all on function public.rate_game(text,text,integer,integer) from public;
grant execute on function public.rate_game(text,text,integer,integer) to anon,authenticated;
revoke insert,update,delete on table public.comments from public,anon,authenticated;
revoke insert,update,delete on table public.votes from public,anon,authenticated;
revoke select on table public.votes from public,anon,authenticated;
revoke all on table public.items_link_redaction_backup from public,anon,authenticated;
alter table public.items_link_redaction_backup enable row level security;
