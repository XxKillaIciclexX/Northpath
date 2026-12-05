begin;

-- NULL represents Unlimited. The existing hourly count comparison rejects
-- deliveries only when it reaches a configured limit.
alter table public.icepack_relay_servers
    alter column hourly_limit drop not null,
    drop constraint icepack_relay_servers_hourly_limit_check,
    add constraint icepack_relay_servers_hourly_limit_check check (hourly_limit > 0);

commit;
