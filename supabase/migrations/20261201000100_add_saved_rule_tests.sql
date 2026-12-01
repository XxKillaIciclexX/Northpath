begin;

create function public.icepack_hosted_testable_rules(p_draft jsonb)
returns table (gift_id text, trigger_label text, reward_id text, kit_rewards text[], kit_name text,
    item_quantities jsonb, dinosaur_levels jsonb)
language sql immutable set search_path = '' as $$
    with recipes as (
        select r.*, count(*) over (partition by case when r.gift_id like 'event:like:%'
            then 'event:like' else r.gift_id end) as matches
        from public.icepack_hosted_gift_rewards(p_draft) r
    )
    select r.gift_id, case
        when r.gift_id like 'event:like:%' then 'Every ' || split_part(r.gift_id, ':', 3) || ' likes'
        when r.gift_id = 'event:follow' then 'New follower'
        when r.gift_id = 'event:super-fan' then 'Subscribe / Super Fan'
        else coalesce(nullif(left(btrim(rule.value ->> 'giftName'), 120), ''), 'Gift ' || r.gift_id)
    end, r.reward_id, r.kit_rewards, r.kit_name, r.item_quantities, r.dinosaur_levels
    from jsonb_array_elements(case when jsonb_typeof(p_draft -> 'rules') = 'array'
        then p_draft -> 'rules' else '[]'::jsonb end) as rule(value)
    join recipes r on r.gift_id = public.icepack_hosted_trigger_key(rule.value)
    where rule.value -> 'enabled' = 'true'::jsonb and r.matches = 1 and r.reward_id is not null
$$;

create function public.icepack_relay_dashboard(p_actor uuid, p_search text, p_supports_saved_rules boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
    select public.icepack_relay_dashboard(p_actor, p_search) || case when p_supports_saved_rules is true then
        jsonb_build_object('savedRules', coalesce((
            select jsonb_agg(jsonb_build_object('triggerId', recipe.gift_id, 'label', recipe.trigger_label,
                'revision', saved.revision, 'rewardId', recipe.reward_id, 'kitRewardIds', recipe.kit_rewards,
                'kitName', recipe.kit_name, 'itemQuantities', recipe.item_quantities, 'dinosaurLevels', recipe.dinosaur_levels)
                order by recipe.trigger_label, recipe.gift_id)
            from public.companion_drafts saved
            cross join lateral public.icepack_hosted_testable_rules(saved.draft) recipe
            where saved.user_id = p_actor and exists (select 1 from public.icepack_relay_access a
                where a.streamer_id = p_actor and a.state = 'approved')
        ), '[]'::jsonb)) else '{}'::jsonb end
$$;

create function public.icepack_relay_saved_rule_delivery(p_actor uuid, p_server uuid, p_request uuid,
    p_phase text, p_trigger text, p_revision uuid, p_survivor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved public.companion_drafts;
declare access public.icepack_relay_access;
declare recipe record;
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
    return public.icepack_relay_reward_delivery(p_actor, p_server, p_request, p_phase, recipe.reward_id,
        recipe.kit_rewards, recipe.kit_name, saved.revision, recipe.item_quantities, recipe.dinosaur_levels)
        || jsonb_build_object('rewardId', recipe.reward_id);
end;
$$;

revoke execute on function public.icepack_hosted_testable_rules(jsonb),
    public.icepack_relay_dashboard(uuid,text,boolean),
    public.icepack_relay_saved_rule_delivery(uuid,uuid,uuid,text,text,uuid,text) from public, anon, authenticated;
grant execute on function public.icepack_relay_dashboard(uuid,text,boolean),
    public.icepack_relay_saved_rule_delivery(uuid,uuid,uuid,text,text,uuid,text) to service_role;

commit;
