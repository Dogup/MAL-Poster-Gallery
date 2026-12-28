-- Install once in a dedicated Supabase project. No table or moderation role is client-writable.
begin;
create schema mpg;
revoke all on schema mpg from public,anon,authenticated;
create table mpg.moderators (uid uuid primary key references auth.users on delete cascade);
create table mpg.artists (
 uid uuid primary key references auth.users on delete cascade,
 alias text not null check (alias ~ '^[[:alnum:]_-]{3,24}$')
);
create unique index artist_alias on mpg.artists(lower(alias));
create function mpg.valid_code(v text) returns boolean language plpgsql immutable strict set search_path='' as $$
declare
 raw bytea; n int; c int := 65535; inner_code text; content jsonb;
begin
 if length(v) not between 64 and 1505 or v !~ '^MPG[12]-[A-Za-z0-9_-]+$' then return false; end if;
 raw := decode(translate(substr(v,6),'-_','+/')||repeat('=',(4-length(substr(v,6))%4)%4),'base64');
 n := length(raw);
 for i in 0..n-3 loop
   c := c # (get_byte(raw,i)<<8);
   for j in 1..8 loop
     c := ((c<<1) # (case when (c & 32768)<>0 then 4129 else 0 end)) & 65535;
   end loop;
 end loop;
 if c<>get_byte(raw,n-2)*256+get_byte(raw,n-1) then return false; end if;
 if left(v,4)='MPG1' then return n between 44 and 180; end if;
 content := convert_from(substring(raw from 1 for n-2),'UTF8')::jsonb;
 inner_code := content->>0;
 return coalesce(jsonb_typeof(content)='array' and left(inner_code,5)='MPG1-' and
   case when left(inner_code,5)='MPG1-' then mpg.valid_code(inner_code) else false end,false);
exception when others then return false;
end $$;
create table mpg.designs (
 id text primary key default gen_random_uuid()::text,
 artist uuid references mpg.artists on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 48),
 summary text not null default '' check(length(summary)<=360),
 tags text not null default '' check(length(tags)<=96),
 code text, parent text references mpg.designs on delete set null,
 status text not null default 'pending' check(status in ('pending','approved','rejected','removed')),
 reason text, featured boolean not null default false, week date,
 created timestamptz not null default now(), published timestamptz,
 check ((artist is null and code is null) or (artist is not null and code is not null and mpg.valid_code(code)))
);
create index studio_queue on mpg.designs(status,created);
create index studio_artist on mpg.designs(artist,created);
create unique index weekly on mpg.designs(week) where week is not null;
create unique index one_submission on mpg.designs(artist,code) where status in ('pending','approved');
insert into mpg.designs(id,title,status,featured,published) values
 ('crown','Ashen Crown','approved',true,now()),('sakura','Sakura Dreams','approved',true,now()),
 ('tokyo','Neo Tokyo','approved',true,now()),('frost','Frostbound','approved',true,now()),
 ('eclipse','Eclipse','approved',true,now()),('grimoire','Grimoire','approved',true,now()),
 ('manga','Monochrome','approved',true,now()),('ocean','Deep Ocean','approved',true,now());
create table mpg.reactions (
 design text references mpg.designs on delete cascade,
 uid uuid references auth.users on delete cascade,
 kind text check(kind in ('like','use')), created timestamptz not null default now(),
 primary key(design,uid,kind)
);
create table mpg.follows (
 uid uuid references auth.users on delete cascade, artist uuid references mpg.artists on delete cascade,
 primary key(uid,artist), check(uid<>artist)
);
create index followers on mpg.follows(artist);
create table mpg.flags (
 design text references mpg.designs on delete cascade, uid uuid references auth.users on delete cascade,
 reason text not null check(length(btrim(reason)) between 3 and 240), resolved boolean not null default false,
 created timestamptz not null default now(), primary key(design,uid)
);
create table mpg.inbox (
 id bigint generated always as identity primary key, uid uuid not null references auth.users on delete cascade,
 event text not null, design text references mpg.designs on delete cascade,
 seen boolean not null default false, created timestamptz not null default now()
);
create index parent_design on mpg.designs(parent);
create index inbox_design on mpg.inbox(design);
create index reactions_owner on mpg.reactions(uid);
create index flags_owner on mpg.flags(uid);
create index latest_notice on mpg.inbox(uid,id desc);
alter table mpg.moderators enable row level security;
alter table mpg.artists enable row level security;
alter table mpg.designs enable row level security;
alter table mpg.reactions enable row level security;
alter table mpg.follows enable row level security;
alter table mpg.flags enable row level security;
alter table mpg.inbox enable row level security;
revoke all on all tables in schema mpg from public,anon,authenticated;

-- JSON is a projection. No login email, authentication UUID or reporter identity is returned.
create function public.mpg_workshop(op text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 admin boolean;
 target text := payload->>'id';
 source_id text := nullif(payload->>'parent','');
 why text := trim(payload->>'reason');
 artist_name text := trim(payload->>'alias');
 mode text := coalesce(payload->>'view','browse');
 d mpg.designs%rowtype;
 items jsonb; notices jsonb; totals jsonb;
 page_no int := greatest(0,least(10000,coalesce((payload->>'page')::int,0)));
 monday date := date_trunc('week',now() at time zone 'UTC')::date;
begin
 if octet_length(payload::text)>5000 then raise exception 'Invalid request'; end if;
 if actor is not null and not exists (select 1 from auth.identities where user_id=actor and provider='google') then
   raise exception 'Use Google sign-in';
 end if;
 admin := exists(select 1 from mpg.moderators where uid=actor);
 if actor is null and (op<>'list' or mode<>'browse') then raise exception 'Sign in first'; end if;
 if not admin and (op in ('approve','reject','remove','feature','week','dismiss') or mode in ('pending','reports','stats')) then
   raise exception 'Moderator access required';
 end if;
 if op='publish' then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(actor::text));
   if (select count(*) from mpg.designs where artist=actor and (status='pending' or created>now()-interval '24 hours'))>=8 then
     raise exception 'Submission limit reached';
   end if;
   if source_id is not null and not exists(select 1 from mpg.designs where id=source_id and status='approved') then
     raise exception 'Remix source unavailable';
   end if;
   if not exists(select 1 from mpg.artists where uid=actor) then
     if lower(artist_name) in ('bydogukan','admin','moderator','workshop','dogup') and not admin then raise exception 'Choose another artist name'; end if;
     insert into mpg.artists values(actor,artist_name);
   end if;
   insert into mpg.designs(artist,title,summary,tags,code,parent)
   values(actor,trim(payload->>'title'),coalesce(payload->>'summary',''),coalesce(payload->>'tags',''),payload->>'code',source_id)
   returning id into target;
   return jsonb_build_object('id',target,'status','pending');
 elsif op='read' then
   update mpg.inbox set seen=true where uid=actor and not seen and id<= (payload->>'through')::bigint;
 elsif op='list' then
   if mode not in ('browse','mine','following','pending','reports','stats','liked') then raise exception 'Unknown view'; end if;
   select coalesce(jsonb_agg(entry),'[]') into items from (
     select jsonb_build_object(
       'id',a.id,'title',a.title,'author',coalesce(u.alias,'byDogukan'),'mine',coalesce(a.artist=actor,false),
       'summary',a.summary,'tags',a.tags,'code',a.code,'parent',p.title,'credit',coalesce(pu.alias,'byDogukan'),
       'date',coalesce(a.published,a.created),'status',a.status,'featured',a.featured,'week',coalesce(a.week=monday,false),
       'reason',case when admin or a.artist=actor then a.reason end,
       'likes',(select count(*) from mpg.reactions where design=a.id and kind='like'),
       'uses',(select count(*) from mpg.reactions where design=a.id and kind='use'),
       'liked',exists(select 1 from mpg.reactions where design=a.id and uid=actor and kind='like'),
       'following',exists(select 1 from mpg.follows where uid=actor and artist=a.artist),
       'reports',case when admin then (select jsonb_agg(reason) from mpg.flags where design=a.id and not resolved) end
     ) entry
     from mpg.designs a left join mpg.artists u on u.uid=a.artist
     left join mpg.designs p on p.id=a.parent and p.status='approved' left join mpg.artists pu on pu.uid=p.artist
     where case mode
       when 'mine' then a.artist=actor
       when 'pending' then a.status='pending'
       when 'reports' then exists(select 1 from mpg.flags where design=a.id and not resolved)
       when 'following' then a.status='approved' and exists(select 1 from mpg.follows where uid=actor and artist=a.artist)
       when 'liked' then a.status='approved' and exists(select 1 from mpg.reactions where uid=actor and design=a.id and kind='like')
       when 'stats' then false
       else a.status='approved' end
     order by (a.week=monday) desc nulls last,coalesce(a.published,a.created) desc,a.id
     limit 40 offset page_no*40
   ) feed;
   select coalesce(jsonb_agg(n),'[]') into notices from (
     select i.id,i.event,i.seen,a.title,i.created from mpg.inbox i join mpg.designs a on a.id=i.design
     where i.uid=actor order by i.id desc limit 40
   ) n;
   if admin then
     select jsonb_build_object('pending',count(*) filter(where status='pending'),
       'approved',count(*) filter(where status='approved' and artist is not null),
       'reports',(select count(*) from mpg.flags where not resolved),
       'likes',(select count(*) from mpg.reactions where kind='like'),
       'uses',(select count(*) from mpg.reactions where kind='use'),
       'artists',(select count(*) from mpg.artists)) into totals from mpg.designs;
   end if;
   return jsonb_build_object('admin',admin,'items',items,'notices',notices,'totals',totals,
     'alias',(select alias from mpg.artists where uid=actor));
 else
   select * into d from mpg.designs where id=target for update;
   if not found then raise exception 'Unknown design'; end if;
   if op in ('approve','reject') then
     if d.status<>'pending' then raise exception 'Already reviewed'; end if;
     if op='reject' and coalesce(length(why),0) not between 3 and 240 then raise exception 'Give a reason'; end if;
     update mpg.designs set status=case when op='approve' then 'approved' else 'rejected' end,
       reason=case when op='reject' then why end,published=case when op='approve' then now() end where id=target;
     insert into mpg.inbox(uid,event,design) values(d.artist,case when op='approve' then 'approved' else 'rejected' end,target);
     if op='approve' then
       insert into mpg.inbox(uid,event,design) select uid,'following',target from mpg.follows where artist=d.artist;
     end if;
   elsif d.status<>'approved' then raise exception 'Theme is not public';
   elsif op='like' or op='use' then
     if op='like' and d.artist=actor then raise exception 'Cannot like own theme'; end if;
     insert into mpg.reactions(design,uid,kind) values(target,actor,op) on conflict do nothing;
     if found and op='like' and d.artist is not null and not exists(
       select 1 from mpg.inbox where uid=d.artist and design=target and event='liked' and created>now()-interval '1 hour'
     ) then insert into mpg.inbox(uid,event,design) values(d.artist,'liked',target); end if;
   elsif op='unlike' then delete from mpg.reactions where design=target and uid=actor and kind='like';
   elsif op='follow' and d.artist is not null then insert into mpg.follows values(actor,d.artist) on conflict do nothing;
   elsif op='unfollow' then delete from mpg.follows where uid=actor and artist=d.artist;
   elsif op='report' and d.artist is not null then
     insert into mpg.flags(design,uid,reason) values(target,actor,why);
   elsif op='dismiss' then update mpg.flags set resolved=true where design=target;
   elsif op='remove' and d.artist is not null then
     if coalesce(length(why),0) not between 3 and 240 then raise exception 'Give a reason'; end if;
     update mpg.designs set status='removed',reason=why,featured=false,week=null where id=target;
     update mpg.flags set resolved=true where design=target;
     insert into mpg.inbox(uid,event,design) values(d.artist,'removed',target);
   elsif op='feature' then update mpg.designs set featured=coalesce((payload->>'value')::boolean,false) where id=target;
   elsif op='week' then
     update mpg.designs set week=null where week=monday;
     update mpg.designs set week=monday where id=target;
   else raise exception 'Unsupported operation'; end if;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.mpg_workshop(text,jsonb) from public,anon,authenticated;
grant execute on function public.mpg_workshop(text,jsonb) to anon,authenticated;
commit;
