begin;

create table public.companion_overlays (
    user_id uuid not null references auth.users (id) on delete cascade,
    id text not null check (char_length(id) between 1 and 160),
    public_id uuid not null unique default gen_random_uuid(),
    draft jsonb not null,
    revision uuid not null default gen_random_uuid(),
    published_hash text check (
        char_length(published_hash) <= 46000 and published_hash ~ '^#v=[123]&'
    ),
    published_revision uuid,
    primary key (user_id, id),
    check ((published_hash is null) = (published_revision is null)),
    check (case when jsonb_typeof(draft -> 'project') = 'object'
        and jsonb_typeof(draft -> 'rules') = 'array' then
        (draft -> 'version') is not distinct from '1'::jsonb
        and (draft -> 'project' ->> 'id') is not distinct from id
        and draft - array['version', 'project', 'rules', 'region'] = '{}'::jsonb
        and jsonb_array_length(draft -> 'rules') <= 500
        and octet_length(draft::text) <= 1000000
    else false end)
);

alter table public.companion_overlays enable row level security;
revoke all on table public.companion_overlays from public, anon, authenticated;
grant select on table public.companion_overlays to authenticated;

create policy "Read own Companion overlays" on public.companion_overlays
    for select to authenticated using (user_id = (select auth.uid()));

create function public.save_companion_overlay(p_id text, p_draft jsonb, p_revision uuid, p_publish text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
    owner_id uuid := auth.uid();
    saved public.companion_overlays;
begin
    if owner_id is null then
        raise exception 'Sign in to save an overlay' using errcode = '42501';
    end if;

    if p_revision is null then
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('companion_overlays:' || owner_id::text, 0));
        if exists (select 1 from public.companion_overlays where user_id = owner_id and id = p_id) then
            return null;
        end if;
        if (select count(*) from public.companion_overlays where user_id = owner_id) >= 30 then
            raise exception 'Overlay limit reached' using errcode = '54000';
        end if;
        insert into public.companion_overlays (user_id, id, draft, published_hash, published_revision)
        values (owner_id, p_id, p_draft, p_publish, case when p_publish is not null then pg_catalog.gen_random_uuid() end)
        returning * into saved;
    else
        update public.companion_overlays as overlay set draft = p_draft,
            revision = pg_catalog.gen_random_uuid(),
            published_hash = coalesce(p_publish, overlay.published_hash),
            published_revision = case when p_publish is distinct from overlay.published_hash and p_publish is not null
                then pg_catalog.gen_random_uuid() else overlay.published_revision end
        where user_id = owner_id and id = p_id and revision = p_revision
        returning * into saved;
    end if;
    if not found then return null; end if;
    return pg_catalog.to_jsonb(saved) - 'user_id';
end;
$$;

create function public.delete_companion_overlay(p_id text, p_revision uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
    delete from public.companion_overlays where user_id = auth.uid() and id = p_id and revision = p_revision;
    return found;
end;
$$;

create function public.read_published_companion_overlay(p_public_id uuid, p_revision uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
    select jsonb_build_object('revision', published_revision,
        'hash', case when published_revision is distinct from p_revision then published_hash end)
    from public.companion_overlays
    where public_id = p_public_id and published_hash is not null;
$$;

revoke execute on function public.save_companion_overlay(text, jsonb, uuid, text),
    public.delete_companion_overlay(text, uuid), public.read_published_companion_overlay(uuid, uuid)
    from public, anon, authenticated;
grant execute on function public.save_companion_overlay(text, jsonb, uuid, text),
    public.delete_companion_overlay(text, uuid) to authenticated;
grant execute on function public.read_published_companion_overlay(uuid, uuid) to anon, authenticated;

commit;
