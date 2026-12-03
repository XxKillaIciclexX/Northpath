begin;

alter table public.companion_relay_tests add column effect_announcement text;
alter table public.icepack_relay_deliveries add column effect_announcement_claimed boolean not null default false;

create function public.icepack_effect_announcement(p_action jsonb)
returns text language sql immutable set search_path = '' as $$
    select btrim(p_action ->> 'announcement')
    where p_action ->> 'type' = 'effect' and jsonb_typeof(p_action -> 'announcement') = 'string'
      and (p_action ->> 'announcement') collate "C" !~ '[^A-Za-z0-9 .,!?():_''-]'
      and char_length(p_action ->> 'announcement') <= 200
$$;

-- Both callers hold the same server lock as owner policy and reward dispatch.
-- Claim before sending because an RCON timeout can follow a successful notification.
create function public.icepack_claim_effect_announcement(
    p_actor uuid, p_server uuid, p_request uuid, p_reward text, p_announcement text
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    if p_announcement is null or p_reward not like 'effect:%' then return '{}'::jsonb; end if;
    update public.icepack_relay_deliveries as delivery set effect_announcement_claimed = true
    from public.icepack_relay_servers as server, public.icepack_relay_access as access
    where server.id = p_server
      and public.icepack_reward_allowed(server.reward_policy, server.allowed_reward_ids, p_reward, null)
      and access.server_id = p_server and access.streamer_id = p_actor and access.state = 'approved'
      and access.survivor_id = delivery.survivor_at_reserve
      and delivery.server_id = p_server and delivery.streamer_id = p_actor and delivery.request_id = p_request
      and delivery.reward_id = p_reward and delivery.state = 'sending' and not delivery.effect_announcement_claimed
      and delivery.created_at > clock_timestamp() - interval '30 seconds';
    if found then return jsonb_build_object('announcement', p_announcement); end if;
    return '{}'::jsonb;
end;
$$;

create or replace function public.icepack_hosted_gift_rewards(p_draft jsonb)
returns table (gift_id text, reward_id text, kit_rewards text[], kit_name text, item_quantities jsonb, dinosaur_levels jsonb) language sql immutable set search_path = '' as $$
    with kits as materialized (select * from public.icepack_hosted_kit_recipes(p_draft -> 'kits'))
    select public.icepack_hosted_trigger_key(rule),
        case when kit.kit_id is not null then 'custom-kit'
            when rule -> 'action' ->> 'type' = 'kit' then public.icepack_hosted_recipe(rule -> 'action', p_draft -> 'kits')
            else direct.reward_id end,
        kit.reward_ids, kit.kit_name,
        coalesce(kit.item_quantities, case when direct.quantity <> 5 then jsonb_build_object(direct.reward_id, direct.quantity)
            else '{}'::jsonb end),
        coalesce(kit.dinosaur_levels, case when direct.dinosaur_level <> 25
            then jsonb_build_object(direct.reward_id, direct.dinosaur_level) else '{}'::jsonb end)
    from jsonb_array_elements(case when jsonb_typeof(p_draft -> 'rules') = 'array' then p_draft -> 'rules' else '[]'::jsonb end) rule
    left join kits kit on kit.kit_id = rule -> 'action' ->> 'kitId'
        and rule -> 'action' ->> 'type' = 'kit' and rule -> 'action' ->> 'announcement' = ''
    left join lateral public.icepack_hosted_action_plan(case
        when public.icepack_effect_announcement(rule -> 'action') is not null
        then jsonb_set(rule -> 'action', '{announcement}', '""'::jsonb)
        else rule -> 'action' end) direct on true
    where rule -> 'enabled' = 'true'::jsonb
      and public.icepack_hosted_trigger_key(rule) is not null
$$;

create or replace function public.authorize_companion_draft_gift(
    p_device_secret text, p_server uuid, p_survivor text, p_gift text, p_token_hash text, p_event_hash text
) returns text language plpgsql security definer set search_path = '' as $$
declare device public.companion_devices;
declare server public.icepack_relay_servers;
declare saved public.companion_drafts;
declare recipe record;
declare announcement text;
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

    select nullif(public.icepack_effect_announcement(rule -> 'action'), '') into announcement
    from jsonb_array_elements(saved.draft -> 'rules') rule
    where rule -> 'enabled' = 'true'::jsonb and public.icepack_hosted_trigger_key(rule) = p_gift
      and recipe.reward_id like 'effect:%';

    insert into public.companion_relay_tests (
        token_hash, pairing_hash, server_id, streamer_id, survivor_id, request_id,
        source, draft_revision, reward_id, kit_reward_ids, kit_name, item_quantities, dinosaur_levels, effect_announcement
    ) values (
        p_token_hash, device.pairing_hash, p_server, device.user_id, p_survivor, substr(p_event_hash, 1, 32)::uuid,
        'live_draft', saved.revision, recipe.reward_id, recipe.kit_rewards, recipe.kit_name, recipe.item_quantities, recipe.dinosaur_levels, announcement
    )
    on conflict (server_id, streamer_id) do update set token_hash = excluded.token_hash,
        pairing_hash = excluded.pairing_hash, survivor_id = excluded.survivor_id,
        request_id = excluded.request_id, expires_at = excluded.expires_at, source = excluded.source,
        draft_revision = excluded.draft_revision, reward_id = excluded.reward_id,
        kit_reward_ids = excluded.kit_reward_ids, kit_name = excluded.kit_name, item_quantities = excluded.item_quantities,
        dinosaur_levels = excluded.dinosaur_levels, effect_announcement = excluded.effect_announcement;
    return 'ready';
end;
$$;

create or replace function public.icepack_relay_hosted_gift_delivery(p_token_hash text, p_owner uuid, p_phase text, p_request uuid, p_supports_quantities boolean, p_supports_levels boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare arm public.companion_relay_tests;
declare result jsonb;
begin
    select * into arm from public.companion_relay_tests where token_hash = p_token_hash and source = 'live_draft';
    if not found or (p_phase <> 'reserve' and arm.request_id is distinct from p_request) then
        return jsonb_build_object('error', 'Gift authorization changed or expired.', 'status', 403);
    end if;
    perform 1 from public.companion_devices
        where user_id = arm.streamer_id and pairing_hash = arm.pairing_hash for share;
    if not found then return jsonb_build_object('error', 'Pair Companion with Northpath again.', 'status', 403); end if;
    perform 1 from public.icepack_relay_servers where id = arm.server_id and owner_id = p_owner for update;
    if not found or not exists (select 1 from public.companion_relay_tests t
        where t.token_hash = p_token_hash and t is not distinct from arm and t.expires_at > clock_timestamp())
       or not exists (select 1 from public.icepack_relay_access where server_id = arm.server_id
        and streamer_id = arm.streamer_id and state = 'approved' and survivor_id = arm.survivor_id)
    then return jsonb_build_object('error', 'Gift approval changed or expired.', 'status', 403); end if;
    perform 1 from public.companion_drafts where user_id = arm.streamer_id and revision = arm.draft_revision for share;
    if not found then return jsonb_build_object('error', 'The saved Gift Rules changed during delivery.', 'status', 409); end if;
    if (p_supports_levels is not true and arm.dinosaur_levels <> '{}'::jsonb)
        or (p_supports_quantities is not true and not public.icepack_hosted_legacy_plan(arm.reward_id, arm.kit_reward_ids, arm.item_quantities)) then
        return jsonb_build_object('error', 'The relay needs an update for this reward.', 'status', 409);
    end if;
    if p_phase = 'announce' then
        return public.icepack_claim_effect_announcement(arm.streamer_id, arm.server_id, arm.request_id,
            arm.reward_id, arm.effect_announcement);
    end if;
    result := public.icepack_relay_reward_delivery(arm.streamer_id, arm.server_id, arm.request_id, p_phase, arm.reward_id,
        arm.kit_reward_ids, arm.kit_name, case when arm.reward_id = 'custom-kit' then arm.draft_revision end,
        arm.item_quantities, arm.dinosaur_levels);
    if p_phase = 'reserve' and not (result ? 'error') then
        update public.icepack_relay_deliveries set source = 'live_draft'
            where server_id = arm.server_id and streamer_id = arm.streamer_id and request_id = arm.request_id;
        result := result || jsonb_build_object('actor', arm.streamer_id, 'server', arm.server_id, 'request', arm.request_id, 'rewardId', arm.reward_id);
    end if;
    if p_phase = 'dispatch' and not (result ? 'error') and arm.effect_announcement is not null then
        result := result || jsonb_build_object('announceEffect', true);
    end if;
    return result;
end;
$$;

create or replace function public.icepack_relay_saved_rule_delivery(p_actor uuid, p_server uuid, p_request uuid,
    p_phase text, p_trigger text, p_revision uuid, p_survivor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved public.companion_drafts;
declare access public.icepack_relay_access;
declare recipe record;
declare announcement text;
declare result jsonb;
begin
    -- Keep the same lock order as saved Kit deliveries and owner changes.
    perform 1 from public.icepack_relay_servers where id = p_server for update;
    if not found then return jsonb_build_object('error', 'Server unavailable.', 'status', 404); end if;
    select * into access from public.icepack_relay_access where server_id = p_server and streamer_id = p_actor;
    if access.state is distinct from 'approved' then
        return jsonb_build_object('error', 'The server owner must approve your access.', 'status', 403);
    end if;
    if access.survivor_id is distinct from p_survivor then
        return jsonb_build_object('error', 'The linked survivor changed. Refresh access and confirm the new target.', 'status', 409);
    end if;
    select * into saved from public.companion_drafts where user_id = p_actor and revision = p_revision for share;
    if not found then
        return jsonb_build_object('error', 'Your saved rules changed. Refresh access and choose the rule again.', 'status', 409);
    end if;
    select * into recipe from public.icepack_hosted_testable_rules(saved.draft) where gift_id = p_trigger;
    if not found then
        return jsonb_build_object('error', 'Choose an enabled, supported saved rule with a unique trigger.', 'status', 409);
    end if;
    if p_phase in ('dispatch', 'announce') and recipe.reward_id like 'effect:%' then
        select nullif(public.icepack_effect_announcement(rule -> 'action'), '') into announcement
        from jsonb_array_elements(saved.draft -> 'rules') rule
        where rule -> 'enabled' = 'true'::jsonb and public.icepack_hosted_trigger_key(rule) = p_trigger;
    end if;
    if p_phase = 'announce' then
        return public.icepack_claim_effect_announcement(p_actor, p_server, p_request, recipe.reward_id, announcement);
    end if;
    result := public.icepack_relay_reward_delivery(p_actor, p_server, p_request, p_phase, recipe.reward_id,
        recipe.kit_rewards, recipe.kit_name, saved.revision, recipe.item_quantities, recipe.dinosaur_levels)
        || jsonb_build_object('rewardId', recipe.reward_id);
    if p_phase = 'dispatch' and not (result ? 'error') and announcement is not null then
        result := result || jsonb_build_object('announceEffect', true);
    end if;
    return result;
end;
$$;

revoke execute on function public.icepack_effect_announcement(jsonb),
    public.icepack_claim_effect_announcement(uuid,uuid,uuid,text,text) from public, anon, authenticated;

commit;
