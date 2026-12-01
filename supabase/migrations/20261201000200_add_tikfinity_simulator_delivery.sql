begin;

create function public.get_companion_simulator_rules(p_device_secret text, p_server uuid, p_survivor text)
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('revision', saved.revision, 'rules', coalesce((
        select jsonb_agg(jsonb_build_object('triggerId', rule.gift_id, 'label', rule.trigger_label) order by rule.trigger_label, rule.gift_id)
        from public.icepack_hosted_testable_rules(saved.draft) rule
    ), '[]'::jsonb))
    from public.companion_devices device join public.companion_drafts saved on saved.user_id = device.user_id
    where p_device_secret ~ '^[0-9a-f]{64}$'
      and device.pairing_hash = encode(sha256(convert_to(p_device_secret, 'UTF8')), 'hex')
      and exists (select 1 from public.icepack_relay_access a where a.server_id = p_server and a.streamer_id = device.user_id
          and a.state = 'approved' and a.survivor_id = p_survivor)
$$;

create function public.icepack_relay_simulator_delivery(p_device_secret text, p_owner uuid, p_server uuid, p_request uuid,
    p_phase text, p_trigger text, p_revision uuid, p_survivor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid;
begin
    if p_device_secret is null or p_device_secret !~ '^[0-9a-f]{64}$' then
        return jsonb_build_object('error', 'Pair Windows Companion to Northpath first.', 'status', 403);
    end if;
    select user_id into actor from public.companion_devices
        where pairing_hash = encode(sha256(convert_to(p_device_secret, 'UTF8')), 'hex') for share;
    if not found then return jsonb_build_object('error', 'Pair Windows Companion to Northpath first.', 'status', 403); end if;
    perform 1 from public.icepack_relay_servers where id = p_server and owner_id = p_owner for update;
    if not found then return jsonb_build_object('error', 'Server unavailable.', 'status', 404); end if;
    return public.icepack_relay_saved_rule_delivery(actor, p_server, p_request, p_phase, p_trigger, p_revision, p_survivor)
        || jsonb_build_object('actor', actor, 'server', p_server, 'request', p_request);
end;
$$;

revoke execute on function public.get_companion_simulator_rules(text,uuid,text),
    public.icepack_relay_simulator_delivery(text,uuid,uuid,uuid,text,text,uuid,text) from public, anon, authenticated;
grant execute on function public.get_companion_simulator_rules(text,uuid,text) to anon, authenticated;
grant execute on function public.icepack_relay_simulator_delivery(text,uuid,uuid,uuid,text,text,uuid,text) to service_role;

commit;
