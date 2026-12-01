begin;

create or replace function public.icepack_hosted_trigger_key(p_rule jsonb)
returns text language sql immutable set search_path = '' as $$
    select case
        when p_rule ->> 'trigger' = 'like' then case
            when not (p_rule ? 'likeThreshold') then 'event:like:25'
            when p_rule -> 'likeThreshold' in ('25'::jsonb,'50'::jsonb,'100'::jsonb,'150'::jsonb,
                '250'::jsonb,'350'::jsonb,'500'::jsonb,'1000'::jsonb)
                then 'event:like:' || trunc((p_rule -> 'likeThreshold')::numeric)::text
        end
        when p_rule ->> 'trigger' in ('follow','super-fan') then 'event:' || (p_rule ->> 'trigger')
        when (not (p_rule ? 'trigger') or p_rule ->> 'trigger' = 'gift') and jsonb_typeof(p_rule -> 'giftId') = 'string'
            and p_rule ->> 'giftId' ~ '^[1-9][0-9]{0,19}$' then p_rule ->> 'giftId'
    end
$$;

create or replace function public.authorize_companion_draft_gift(
    p_device_secret text, p_server uuid, p_survivor text, p_gift text, p_token_hash text, p_event_hash text
) returns text language plpgsql security definer set search_path = '' as $$
declare device public.companion_devices;
declare server public.icepack_relay_servers;
declare saved public.companion_drafts;
declare recipe record;
begin
    if p_device_secret is null or p_device_secret !~ '^[0-9a-f]{64}$' then return 'stopped'; end if;
    select * into device from public.companion_devices
        where pairing_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_device_secret, 'UTF8')), 'hex')
        for share;
    if not found then return 'stopped'; end if;
    select * into server from public.icepack_relay_servers where id = p_server for update;
    if not found then return 'stopped'; end if;
    if p_token_hash is null and p_event_hash is null and p_gift is null then
        delete from public.companion_relay_tests
            where server_id = p_server and streamer_id = device.user_id and source = 'live_draft';
        update public.icepack_relay_deliveries
            set state = case state when 'pending' then 'cancelled' else 'unconfirmed' end
            where server_id = p_server and streamer_id = device.user_id and source = 'live_draft'
                and (state = 'pending' or (reward_id in ('starter-kit','custom-kit') and state = 'sending'));
        return 'stopped';
    end if;
    if not exists (select 1 from public.icepack_relay_access where server_id = p_server
        and streamer_id = device.user_id and state = 'approved' and survivor_id = p_survivor)
    then return 'stopped'; end if;
    if p_gift is null or p_gift !~ '^([1-9][0-9]{0,19}|event:(follow|super-fan|like:(25|50|100|150|250|350|500|1000)))$' or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
       or p_event_hash is null or p_event_hash !~ '^[0-9a-f]{64}$' then return 'ignored'; end if;
    select * into saved from public.companion_drafts where user_id = device.user_id;
    if not found then return 'ignored'; end if;

    select r.reward_id, r.kit_rewards, r.kit_name, r.item_quantities, r.dinosaur_levels into recipe from (
        select recipes.*, count(*) over () as matches
        from public.icepack_hosted_gift_rewards(saved.draft) recipes
        where gift_id = p_gift or (p_gift like 'event:like:%' and gift_id like 'event:like:%')
    ) r where r.matches = 1 and r.gift_id = p_gift;
    if not found or not public.icepack_hosted_recipe_allowed(server.reward_policy, server.allowed_reward_ids, server.max_item_quantities, server.max_dinosaur_levels,
        recipe.reward_id, recipe.kit_rewards, recipe.item_quantities, recipe.dinosaur_levels)
    then return 'ignored'; end if;

    insert into public.companion_relay_tests (
        token_hash, pairing_hash, server_id, streamer_id, survivor_id, request_id,
        source, draft_revision, reward_id, kit_reward_ids, kit_name, item_quantities, dinosaur_levels
    ) values (
        p_token_hash, device.pairing_hash, p_server, device.user_id, p_survivor, substr(p_event_hash, 1, 32)::uuid,
        'live_draft', saved.revision, recipe.reward_id, recipe.kit_rewards, recipe.kit_name, recipe.item_quantities, recipe.dinosaur_levels
    )
    on conflict (server_id, streamer_id) do update set token_hash = excluded.token_hash,
        pairing_hash = excluded.pairing_hash, survivor_id = excluded.survivor_id,
        request_id = excluded.request_id, expires_at = excluded.expires_at, source = excluded.source,
        draft_revision = excluded.draft_revision, reward_id = excluded.reward_id,
        kit_reward_ids = excluded.kit_reward_ids, kit_name = excluded.kit_name, item_quantities = excluded.item_quantities,
        dinosaur_levels = excluded.dinosaur_levels;
    return 'ready';
end;
$$;

create function public.get_companion_relay_test_target(p_device_secret text, p_supports_stream_events boolean, p_supports_like_thresholds boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
    select coalesce((
        select jsonb_build_object('paired', true, 'targets', coalesce((
            select jsonb_agg(jsonb_build_object('serverId', s.id, 'serverName', s.name, 'survivorId', a.survivor_id,
                'liveRoseEnabled', s.reward_policy = 'all_supported' or s.rose_whitelisted,
                'hostedGiftIds', coalesce((
                    select jsonb_agg(gift_id order by gift_id)
                    from (
                        select min(r.gift_id) as gift_id
                        from public.icepack_hosted_draft_rules(draft.draft) r
                        where (p_supports_stream_events or r.gift_id not like 'event:%')
                          and (p_supports_like_thresholds or r.gift_id not like 'event:like:%')
                        group by case when r.gift_id like 'event:like:%' then 'event:like' else r.gift_id end
                        having count(*) = 1 and min(r.reward_id) is not null
                    ) eligible
                ), '[]'::jsonb)))
            from public.icepack_relay_access a join public.icepack_relay_servers s on s.id = a.server_id
            where a.streamer_id = d.user_id and a.state = 'approved'
        ), '[]'::jsonb))
        from public.companion_devices d left join public.companion_drafts draft on draft.user_id = d.user_id
        where p_device_secret ~ '^[0-9a-f]{64}$'
          and d.pairing_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_device_secret, 'UTF8')), 'hex')
    ), '{"paired":false,"targets":[]}'::jsonb)
$$;

-- Older apps only support the original gift and follow/subscription keys.
create or replace function public.get_companion_relay_test_target(p_device_secret text, p_supports_stream_events boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
    select public.get_companion_relay_test_target(p_device_secret, p_supports_stream_events, false)
$$;

revoke execute on function public.get_companion_relay_test_target(text,boolean,boolean) from public, anon, authenticated;
grant execute on function public.get_companion_relay_test_target(text,boolean,boolean) to anon, authenticated;

commit;
