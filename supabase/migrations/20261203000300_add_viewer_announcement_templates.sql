begin;

create or replace function public.icepack_effect_announcement(p_action jsonb)
returns text language sql immutable set search_path = '' as $$
    select btrim(p_action ->> 'announcement')
    where p_action ->> 'type' in ('item', 'dinosaur', 'effect') and jsonb_typeof(p_action -> 'announcement') = 'string'
      and regexp_replace(p_action ->> 'announcement', '\{(viewer|reward|action)\}', '', 'g') collate "C" !~ '[^A-Za-z0-9 .,!?():_''-]'
      and char_length(p_action ->> 'announcement') <= 200
$$;

create or replace function public.icepack_claim_effect_announcement(
    p_actor uuid, p_server uuid, p_request uuid, p_reward text, p_announcement text
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    if p_announcement is null or p_reward in ('starter-kit', 'custom-kit') then return '{}'::jsonb; end if;
    update public.icepack_relay_deliveries as delivery set effect_announcement_claimed = true
    from public.icepack_relay_servers as server, public.icepack_relay_access as access
    where server.id = p_server
      and public.icepack_hosted_recipe_allowed(server.reward_policy, server.allowed_reward_ids,
          server.max_item_quantities, server.max_dinosaur_levels,
          p_reward, null, delivery.item_quantities, delivery.dinosaur_levels)
      and access.server_id = p_server and access.streamer_id = p_actor and access.state = 'approved'
      and access.survivor_id = delivery.survivor_at_reserve
      and delivery.server_id = p_server and delivery.streamer_id = p_actor and delivery.request_id = p_request
      and delivery.reward_id = p_reward and delivery.state = 'sending' and not delivery.effect_announcement_claimed
      and delivery.created_at > clock_timestamp() - interval '30 seconds';
    if found then return jsonb_build_object('announcement', p_announcement); end if;
    return '{}'::jsonb;
end;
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
      and recipe.reward_id not in ('starter-kit', 'custom-kit');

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
    if p_phase in ('dispatch', 'announce') and recipe.reward_id not in ('starter-kit', 'custom-kit') then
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

commit;
