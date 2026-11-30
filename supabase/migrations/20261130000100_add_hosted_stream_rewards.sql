begin;

-- Parameterized effect IDs keep the exact action in a reserved delivery. The
-- owner's whitelist still has a single entry per effect, regardless of value.
create function public.icepack_hosted_effect_variants()
returns table (reward_id text, policy_id text, effect_value text)
language sql immutable set search_path = '' as $$
    with effects(id, min_value, max_value, default_value) as (values
        ('launch', null::integer, null::integer, null::integer),
        ('force-poop', null, null, null),
        ('damage', 1, 100, 25),
        ('heal', 1, 100, 25),
        ('freeze', 1, 15, 5),
        ('kill', null, null, null),
        ('force-sleep', 1, 15, 5),
        ('live-ping', null, null, null),
        ('random-buff', null, null, null),
        ('clear-inventory', 1, 100, 1)
    )
    select 'effect:' || id, 'effect:' || id, default_value::text from effects
    union all
    select 'effect:' || id || ':' || value, 'effect:' || id, value::text
        from effects cross join lateral generate_series(min_value, max_value) value
        where value <> default_value
    union all select 'effect:clear-inventory:all', 'effect:clear-inventory', 'all'
$$;

create function public.icepack_hosted_reward_policy_id(p_reward text)
returns text language sql immutable set search_path = '' as $$
    select case when p_reward like 'effect:%' then (
        select policy_id from public.icepack_hosted_effect_variants() where reward_id = p_reward
    ) else p_reward end
$$;

create or replace function public.icepack_hosted_dinosaur_ids()
returns text[] language sql immutable set search_path = '' as $$
    select array['wild-dodo','wild-raptor','wild-rex']::text[] || array[
        -- Begin generated wild creature IDs
        'wild-carno', 'wild-dilo', 'wild-argentavis', 'wild-ankylosaurus', 'wild-parasaur', 'wild-triceratops',
        'wild-stegosaurus', 'wild-doedicurus', 'wild-pteranodon', 'wild-allosaurus', 'wild-sabertooth', 'wild-mammoth',
        'wild-spinosaurus', 'wild-castoroides', 'wild-achatina', 'wild-baryonyx', 'wild-iguanodon', 'wild-araneo',
        'wild-archaeopteryx', 'wild-arthropluera', 'wild-beelzebufo', 'wild-brontosaurus', 'wild-carbonemys', 'wild-chalicotherium',
        'wild-compy', 'wild-daeodon', 'wild-dimetrodon', 'wild-dimorphodon', 'wild-diplocaulus', 'wild-diplodocus',
        'wild-direbear', 'wild-direwolf', 'wild-dungbeetle', 'wild-equus', 'wild-gallimimus', 'wild-giganotosaurus',
        'wild-gigantopithecus', 'wild-hesperornis', 'wild-hyaenodon', 'wild-ichthyornis', 'wild-jerboa', 'wild-kairuku',
        'wild-kaprosuchus', 'wild-kentrosaurus', 'wild-lystrosaurus', 'wild-megalania', 'wild-megaloceros', 'wild-megalosaurus',
        'wild-megatherium', 'wild-mesopithecus', 'wild-microraptor', 'wild-moschops', 'wild-onyc', 'wild-otter',
        'wild-oviraptor', 'wild-ovis', 'wild-pachy', 'wild-pachyrhinosaurus', 'wild-paraceratherium', 'wild-pegomastax',
        'wild-pelagornis', 'wild-phiomia', 'wild-procoptodon', 'wild-pulmonoscorpius', 'wild-purlovia', 'wild-quetzal',
        'wild-sarco', 'wild-tapejara', 'wild-terrorbird', 'wild-therizinosaurus', 'wild-thylacoleo', 'wild-titanoboa',
        'wild-titanomyrma', 'wild-trilobite', 'wild-troodon', 'wild-tusoteuthis', 'wild-woollyrhino', 'wild-anglerfish',
        'wild-basilosaurus', 'wild-cnidaria', 'wild-coelacanth', 'wild-dunkleosteus', 'wild-electrophorus', 'wild-ichthyosaurus',
        'wild-leedsichthys', 'wild-liopleurodon', 'wild-manta', 'wild-megalodon', 'wild-mosasaurus', 'wild-piranha',
        'wild-plesiosaur', 'wild-sabertoothsalmon', 'wild-ammonite', 'wild-deathworm', 'wild-lymantria', 'wild-mantis',
        'wild-morellatops', 'wild-phoenix', 'wild-rockgolem', 'wild-thornydragon', 'wild-vulture', 'wild-wyvernfire',
        'wild-wyvernlightning', 'wild-wyvernpoison', 'wild-basilisk', 'wild-bulbdog', 'wild-featherlight', 'wild-glowtail',
        'wild-karkinos', 'wild-ravager', 'wild-rockdrake', 'wild-rollrat', 'wild-shinehorn', 'wild-reaper',
        'wild-enforcer', 'wild-gacha', 'wild-gasbags', 'wild-managarmr', 'wild-snowowl', 'wild-velonasaur',
        'wild-bison', 'wild-griffin', 'wild-megaraptor', 'wild-deinonychus', 'wild-icegolem', 'wild-chalkgolem',
        'wild-abyssaluseasy', 'wild-abyssalushard', 'wild-abyssalusmedium', 'wild-astralargentavis', 'wild-astralboaratos', 'wild-astralcarnotaurus',
        'wild-astraldeinosuchus', 'wild-astraldirewolf', 'wild-astralmammoth', 'wild-astralmegalodon', 'wild-astralmosasaur', 'wild-astralpulmonoscorpiusroyalty',
        'wild-astralraptor', 'wild-astralrockdrake', 'wild-astraltrex', 'wild-astraltusoteuthis', 'wild-boaratos', 'wild-caveminotaur',
        'wild-colossus', 'wild-enragedlightningrex', 'wild-enragedlightningtriceratops', 'wild-erymanthian', 'wild-grandtortugar', 'wild-hydraskostheunbrokenalpha',
        'wild-hydraskostheunbrokenbeta', 'wild-hydraskostheunbrokengamma', 'wild-kalydonios', 'wild-kirayli', 'wild-kroaratos', 'wild-lightningarthropluera',
        'wild-lightningcarnotaurus', 'wild-lightningchalicotherium', 'wild-lightningcorruptedwyvern', 'wild-lightningdilophosaur', 'wild-lightningdimorphodon', 'wild-lightninggiganotosaurus',
        'wild-lightninginfusedrex', 'wild-lightningparaceratherium', 'wild-lightningpteranodon', 'wild-lightningraptor', 'wild-lightningreaperking', 'wild-lightningrockdrake',
        'wild-lightningspino', 'wild-lightningstegosaurus', 'wild-lightningtriceratops', 'wild-minotarchos', 'wild-natrixthedeviousalpha', 'wild-natrixthedeviousbeta',
        'wild-natrixthedeviousgamma', 'wild-pulmonoscorpiusroyalty', 'wild-rhyniognathadrone', 'wild-shallociseasy', 'wild-shallocishard', 'wild-shallocismedium',
        'wild-skeletonpiercer', 'wild-skeletonsnarer', 'wild-skeletonwarden', 'wild-thanatos', 'wild-thodesthewidowmakeralpha', 'wild-thodesthewidowmakerbeta',
        'wild-thodesthewidowmakergamma', 'wild-trireme', 'wild-aberrantachatina', 'wild-aberrantanglerfish', 'wild-aberrantankylosaurus', 'wild-aberrantarthropluera',
        'wild-aberrantbaryonyx', 'wild-aberrantbeelzebufo', 'wild-aberrantcarbonemys', 'wild-aberrantcarnotaurus', 'wild-aberrantcnidaria', 'wild-aberrantcoelacanth',
        'wild-aberrantconcavenator', 'wild-aberrantdimetrodon', 'wild-aberrantdimorphodon', 'wild-aberrantdiplocaulus', 'wild-aberrantdiplodocus', 'wild-aberrantdirebear',
        'wild-aberrantdodo', 'wild-aberrantdoedicurus', 'wild-aberrantdungbeetle', 'wild-aberrantelectrophorus', 'wild-aberrantequus', 'wild-aberrantfasolasuchus',
        'wild-aberrantgigantopithecus', 'wild-aberrantgigantoraptor', 'wild-aberrantiguanodon', 'wild-aberrantlystrosaurus', 'wild-aberrantmanta', 'wild-aberrantmegalania',
        'wild-aberrantmegalosaurus', 'wild-aberrantmeganeura', 'wild-aberrantmoschops', 'wild-aberrantotter', 'wild-aberrantoviraptor', 'wild-aberrantovis',
        'wild-aberrantparaceratherium', 'wild-aberrantparasaur', 'wild-aberrantpiranha', 'wild-aberrantpulmonoscorpius', 'wild-aberrantpurlovia', 'wild-aberrantraptor',
        'wild-aberrantsalmon', 'wild-aberrantsarco', 'wild-aberrantspino', 'wild-aberrantstegosaurus', 'wild-aberranttitanoboa', 'wild-aberranttriceratops',
        'wild-aberranttrilobite', 'wild-acrocanthosaurus', 'wild-alphabasilisk', 'wild-alphacarnotaurus', 'wild-alphadeathworm', 'wild-alphafirewyvern',
        'wild-alphakarkinos', 'wild-alphaleedsichthys', 'wild-alphamegalodon', 'wild-alphamosasaur', 'wild-alphamosasaurcave', 'wild-alphanameless',
        'wild-alphapalaeoctopus', 'wild-alpharaptor', 'wild-alpharex', 'wild-alphasurfacereaperking', 'wild-alphatusoteuthis', 'wild-angler',
        'wild-archelon', 'wild-astrocetus', 'wild-attackdrone', 'wild-bloodstalker', 'wild-broodmothervalguero', 'wild-carcharodontosaurus',
        'wild-cat', 'wild-ceratosaurus', 'wild-coelacanthdeepsea', 'wild-concavenator', 'wild-corruptedarthropluera', 'wild-corruptedcarnotaurus',
        'wild-corruptedchalicotherium', 'wild-corrupteddilophosaur', 'wild-corrupteddimorphodon', 'wild-corruptedgiganotosaurus', 'wild-corruptedmastercontrolleralpha', 'wild-corruptedmastercontrollerbeta',
        'wild-corruptedmastercontrollergamma', 'wild-corruptedparaceratherium', 'wild-corruptedpteranodon', 'wild-corruptedraptor', 'wild-corruptedreaperking', 'wild-corruptedrex',
        'wild-corruptedrockdrake', 'wild-corruptedspino', 'wild-corruptedstegosaurus', 'wild-corruptedtriceratops', 'wild-corruptedwyvern', 'wild-cryolophosaurus',
        'wild-defender_character_bp-ea63fe71', 'wild-defenseunit', 'wild-deinosuchus', 'wild-deinotherium', 'wild-deserttitan', 'wild-direpolarbear',
        'wild-diseasedleech', 'wild-dodorex', 'wild-dragon', 'wild-dragonalpha', 'wild-dragonbeta', 'wild-dragongamma',
        'wild-dreadnoughtus', 'wild-endbossdronealpha', 'wild-endbossdronebeta', 'wild-endbossdronegamma', 'wild-endbosstankalpha', 'wild-endbosstankbeta',
        'wild-endbosstankgamma', 'wild-enragedcorruptedrex', 'wild-enragedcorruptedtriceratops', 'wild-eurypterid', 'wild-fasolasuchus', 'wild-ferox',
        'wild-foresttitan', 'wild-giantbeedrone', 'wild-giantbeequeen', 'wild-giganotosaurustekcave', 'wild-gigantoraptor', 'wild-grendelalpha',
        'wild-grendelbeta', 'wild-grendelgamma', 'wild-helicoprion', 'wild-hoverskiff', 'wild-icetitan', 'wild-icewyvern',
        'wild-icewormmale', 'wild-icewormqueen', 'wild-insectswarm', 'wild-kaprosuchus_character_bp_gen_outpost-40a45f4d', 'wild-kingtitan', 'wild-kingtitanalpha',
        'wild-kingtitanbeta', 'wild-kingtitangamma', 'wild-lamprey', 'wild-lavaelemental', 'wild-leech', 'wild-lightbug',
        'wild-magmasaur', 'wild-malfunctionedattackdrone', 'wild-malfunctioneddefenseunit', 'wild-manticore', 'wild-manticorealpha', 'wild-manticorebeta',
        'wild-manticoregamma', 'wild-marketdodo', 'wild-marketmesopithecus', 'wild-megachelon', 'wild-megalosaurustekcave', 'wild-meganeura',
        'wild-megapithecus', 'wild-megapithecusalpha', 'wild-megapithecusbeta', 'wild-megapithecusgamma', 'wild-megapithecuseasy', 'wild-megapithecushard',
        'wild-megapithecusmedium', 'wild-mek', 'wild-moedereasy', 'wild-moederhard', 'wild-moedermedium', 'wild-mosasauruscave',
        'wild-motorboat', 'wild-chupacabra_character_bp_surface-42401e39', 'wild-nameless', 'wild-nunatakalpha', 'wild-nunatakbeta', 'wild-nunatakgamma',
        'wild-oiljugbug', 'wild-overseeralpha', 'wild-overseerbeta', 'wild-overseerdragonformalpha', 'wild-overseerdragonformbeta', 'wild-overseerdragonformgamma',
        'wild-overseergamma', 'wild-overseergorillaformalpha', 'wild-overseergorillaformbeta', 'wild-overseergorillaformgamma', 'wild-overseerspiderformalpha', 'wild-overseerspiderformbeta',
        'wild-overseerspiderformgamma', 'wild-palaeoctopus', 'wild-parakeetfishschool', 'wild-polarbear', 'wild-purloviapolar', 'wild-quetzalcoatlus',
        'wild-reaperqueen', 'wild-rhyniognatha', 'wild-rockwell', 'wild-rockwellalpha', 'wild-rockwellbeta', 'wild-rockwellgamma',
        'wild-rubblegolem', 'wild-scout', 'wild-pteroteuthis_char_bp_surface-7531e7b7', 'wild-seeker', 'wild-shastasaurus', 'wild-superturkey',
        'wild-surfacereaperking', 'wild-xenomorph_character_bp_male_surface-fb43a6a4', 'wild-tekgiganotosaurus', 'wild-tekparasaurolophus', 'wild-tekquetzalcoatlus', 'wild-tekraptor',
        'wild-tekrex', 'wild-tekstegosaurus', 'wild-tektriceratops', 'wild-titanomyrmasoldier', 'wild-titanosaur', 'wild-tusoteuthiscave',
        'wild-unicorn', 'wild-waterjugbug', 'wild-woodenraft', 'wild-rhino_character_bp-83576b79', 'wild-xacrocanthosaurus', 'wild-xallosaurus',
        'wild-xankylosaurus', 'wild-xarchelon', 'wild-xargentavis', 'wild-xbasilosaurus', 'wild-xconcavenator', 'wild-xcryolophosaurus',
        'wild-xdeinosuchus', 'wild-xdunkleosteus', 'wild-xhelicoprion', 'wild-xichthyosaurus', 'wild-xmegalodon', 'wild-xmosasaurus',
        'wild-xotter', 'wild-xparaceratherium', 'wild-xparasaur', 'wild-xraptor', 'wild-xrex', 'wild-xrockelemental',
        'wild-xsabertooth', 'wild-rare_lunar_salmon_character_bp-0951e4be', 'wild-xsabertoothsalmon', 'wild-xspino', 'wild-xtapejara', 'wild-xtriceratops',
        'wild-xwoollyrhino', 'wild-xxiphactinus', 'wild-xyutyrannus', 'wild-xiphactinus', 'wild-yeti', 'wild-yiling',
        'wild-yutyrannus', 'wild-armadoggo', 'wild-cosmo', 'wild-oasisaur', 'wild-sir5rm8', 'wild-trainengine',
        'wild-zeppelin', 'wild-gargantar', 'wild-lumina', 'wild-umbra', 'wild-burrowbuck', 'wild-cerberax',
        'wild-dreadmare', 'wild-enigmasaur', 'wild-pyromane', 'wild-alphahulkingrevenant', 'wild-alphaossidon', 'wild-aureliax',
        'wild-autumndrakeling', 'wild-bloatedrevenant', 'wild-elderclaw', 'wild-gigadesmodus', 'wild-gloon', 'wild-hulkingrevenant',
        'wild-lostcarnotaurus', 'wild-lostceratosaurus', 'wild-lostcryolophosaurus', 'wild-lostdirebear', 'wild-lostking', 'wild-lostmalwyn',
        'wild-lostmegatherium', 'wild-lostossidon', 'wild-lostpulmonoscorpius', 'wild-lostqueenalpha', 'wild-lostqueenbeta', 'wild-lostqueengamma',
        'wild-lostraptor', 'wild-lostrex', 'wild-lostsabertooth', 'wild-lostspino', 'wild-losttherizinosaur', 'wild-lostthylacoleo',
        'wild-lostyutyrannus', 'wild-neophyte', 'wild-ossidon', 'wild-revenant', 'wild-revenantbrontosaurus', 'wild-revenantcarnotaurus',
        'wild-revenantdilophosaur', 'wild-revenantdimorphodon', 'wild-revenantiguanodon', 'wild-revenantmalwyn', 'wild-revenantmammoth', 'wild-revenantossidon',
        'wild-revenantparasaur', 'wild-revenantpteranodon', 'wild-revenantraptor', 'wild-revenantrex', 'wild-revenantsabertooth', 'wild-revenantspino',
        'wild-revenantstegosaurus', 'wild-revenanttherizinosaur', 'wild-revenanttroodon', 'wild-revenantveilwyn', 'wild-youngicefox_character_bp_corrupted_zombie_noclones-cb498d80', 'wild-revenantyutyrannus',
        'wild-revvenantdirewolf', 'wild-solwyn', 'wild-springdrakeling', 'wild-succumbedrevenantrex', 'wild-succumbedrevenanttherizinosaur', 'wild-summerdrakeling',
        'wild-thrallarcher', 'wild-thrallbountyhunter', 'wild-thrallcavalrycommander', 'wild-thralldeadeye', 'wild-thralldemolisher', 'wild-thrallenforcer',
        'wild-thrallforgemaster', 'wild-thrallgunslinger', 'wild-thrallherald', 'wild-thrallmarauder', 'wild-thrallmarksman', 'wild-thrallminiboss',
        'wild-thrallpiercer', 'wild-thrallscattershot', 'wild-thrallsnarer', 'wild-thrallsubjugator', 'wild-thrallwarden', 'wild-veilwyn',
        'wild-winterdrakeling', 'wild-galleon', 'wild-parrot', 'wild-tidepup', 'wild-maeguana', 'wild-desmodus'
        -- End generated wild creature IDs
    ]::text[] || array['tamed-dodo','tamed-raptor','tamed-rex','tamed-parasaur']::text[]
$$;

create or replace function public.icepack_hosted_reward_ids()
returns text[] language sql immutable set search_path = '' as $$
    select array['rose-stone','wood-5','thatch-5','wild-dodo','wild-raptor','wild-rex','starter-kit','custom-kit']::text[]
        || (public.icepack_hosted_item_ids())[4:]
        || (public.icepack_hosted_dinosaur_ids())[4:]
        || array(select reward_id from public.icepack_hosted_effect_variants())
$$;

create or replace function public.icepack_effective_rewards(p_policy text, p_rewards text[])
returns text[] language sql immutable set search_path = '' as $$
    select array(
        select id from unnest(case when p_policy = 'all_supported' then public.icepack_hosted_reward_ids()
            else p_rewards end) with ordinality as rewards(id, position)
        where id not like 'effect:%:%' order by position
    )
$$;

create or replace function public.icepack_reward_allowed(p_policy text, p_rewards text[], p_reward text, p_kit_rewards text[])
returns boolean language sql immutable set search_path = '' as $$
    select coalesce(public.icepack_hosted_reward_policy_id(p_reward) = any(effective.ids)
      and (p_reward <> 'starter-kit' or array['rose-stone','wild-dodo']::text[] <@ effective.ids) and (
        p_reward <> 'custom-kit' or (p_kit_rewards is not null and not exists (
            select 1 from unnest(p_kit_rewards) as steps(id)
            where (public.icepack_hosted_reward_policy_id(id) = any(effective.ids)) is not true
        ))
    ), false)
    from (select public.icepack_effective_rewards(p_policy, p_rewards) as ids) effective
$$;

create or replace function public.icepack_hosted_action_plan(p_action jsonb)
returns table (reward_id text, quantity integer, dinosaur_level integer)
language sql immutable set search_path = '' as $$
    select item.reward_id, item.quantity, null::integer
        from public.icepack_hosted_action(p_action) item where p_action ->> 'type' = 'item'
    union all
    select case when p_action -> 'tamed' = 'true'::jsonb then 'tamed-' else 'wild-' end || lower(p_action ->> 'catalogId'),
        null::integer, case when public.icepack_hosted_level_valid(p_action -> 'level') then (p_action -> 'level')::numeric::integer end
    where p_action ->> 'type' = 'dinosaur'
      and (case when p_action -> 'tamed' = 'true'::jsonb then 'tamed-' else 'wild-' end || lower(p_action ->> 'catalogId'))
        = any(public.icepack_hosted_dinosaur_ids())
      and p_action ->> 'announcement' = '' and p_action -> 'quantity' = '1'::jsonb
      and jsonb_typeof(p_action -> 'tamed') = 'boolean' and public.icepack_hosted_level_valid(p_action -> 'level')
    union all
    select variant.reward_id, null::integer, null::integer
    from public.icepack_hosted_effect_variants() variant
    where p_action ->> 'type' = 'effect' and p_action ->> 'announcement' = ''
      and variant.policy_id = 'effect:' || (p_action ->> 'effectId')
      and case
        when not (p_action ? 'effectValue') then variant.reward_id = variant.policy_id and variant.policy_id <> 'effect:clear-inventory'
        when jsonb_typeof(p_action -> 'effectValue') = 'number' then
            (p_action -> 'effectValue')::numeric = trunc((p_action -> 'effectValue')::numeric)
            and variant.effect_value = trunc((p_action -> 'effectValue')::numeric)::text
        when p_action -> 'effectValue' = '"all"'::jsonb then variant.effect_value = 'all'
        else false end
$$;

create function public.icepack_hosted_trigger_key(p_rule jsonb)
returns text language sql immutable set search_path = '' as $$
    select case
        when p_rule ->> 'trigger' in ('like','follow','super-fan') then 'event:' || (p_rule ->> 'trigger')
        when (not (p_rule ? 'trigger') or p_rule ->> 'trigger' = 'gift') and jsonb_typeof(p_rule -> 'giftId') = 'string'
            and p_rule ->> 'giftId' ~ '^[1-9][0-9]{0,19}$' then p_rule ->> 'giftId'
    end
$$;

create or replace function public.icepack_hosted_levels_allowed(
    p_caps jsonb, p_reward text, p_kit_rewards text[], p_levels jsonb
) returns boolean language sql immutable set search_path = '' as $$
    select not exists (
        select 1 from unnest(case p_reward when 'starter-kit' then array['wild-dodo']::text[]
            when 'custom-kit' then p_kit_rewards else array[p_reward] end) as rewards(id)
        where coalesce((p_levels -> id)::numeric, 25) > coalesce(
            (p_caps -> id)::numeric, case when id like 'tamed-%' then (p_caps -> ('wild-' || substr(id, 7)))::numeric end
        )
    )
$$;

create or replace function public.icepack_hosted_kit_recipes(p_kits jsonb)
returns table (kit_id text, kit_name text, reward_ids text[], item_quantities jsonb, dinosaur_levels jsonb)
language sql immutable set search_path = '' as $$
    with unique_kits as (
        select kit, count(*) over (partition by kit ->> 'id') as matches
        from jsonb_array_elements(case when jsonb_typeof(p_kits) = 'array' then p_kits else '[]'::jsonb end) kit
    )
    select kit ->> 'id',
        coalesce(nullif(left(btrim(kit ->> 'name'), 120), ''), 'Custom Kit'),
        steps.ids, steps.quantities, steps.levels
    from unique_kits
    cross join lateral (
        select array_agg(reward_id order by position) as ids, count(*) as step_count,
            count(distinct reward_id) as distinct_count,
            count(*) filter (where dinosaur_level is not null) as creatures,
            coalesce(jsonb_object_agg(reward_id, quantity) filter (where reward_id is not null and quantity <> 5), '{}'::jsonb) as quantities,
            coalesce(jsonb_object_agg(reward_id, dinosaur_level)
                filter (where reward_id is not null and dinosaur_level <> 25), '{}'::jsonb) as levels
        from jsonb_array_elements(case when jsonb_typeof(kit -> 'entries') = 'array' then
            case when jsonb_array_length(kit -> 'entries') between 2 and 4 then kit -> 'entries' else '[]'::jsonb end
            else '[]'::jsonb end) with ordinality as entry(value, position)
        left join lateral public.icepack_hosted_action_plan(entry.value -> 'action') recipe on true
    ) steps
    where matches = 1 and jsonb_typeof(kit -> 'id') = 'string' and char_length(kit ->> 'id') between 1 and 120
        and steps.step_count between 2 and 4 and steps.distinct_count = steps.step_count and steps.creatures <= 1
        and (steps.ids <> array['rose-stone','wild-dodo']::text[] or steps.quantities <> '{}'::jsonb or steps.levels <> '{}'::jsonb)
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
    left join lateral public.icepack_hosted_action_plan(rule -> 'action') direct on true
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
    if p_gift is null or p_gift !~ '^([1-9][0-9]{0,19}|event:(like|follow|super-fan))$' or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
       or p_event_hash is null or p_event_hash !~ '^[0-9a-f]{64}$' then return 'ignored'; end if;
    select * into saved from public.companion_drafts where user_id = device.user_id;
    if not found then return 'ignored'; end if;

    select r.reward_id, r.kit_rewards, r.kit_name, r.item_quantities, r.dinosaur_levels into recipe from (
        select recipes.*, count(*) over () as matches
        from public.icepack_hosted_gift_rewards(saved.draft) recipes where gift_id = p_gift
    ) r where r.matches = 1;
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

revoke execute on function public.icepack_hosted_effect_variants(),
    public.icepack_hosted_reward_policy_id(text), public.icepack_hosted_trigger_key(jsonb)
    from public, anon, authenticated;

create function public.get_companion_relay_test_target(p_device_secret text, p_supports_stream_events boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
    select coalesce((
        select jsonb_build_object('paired', true, 'targets', coalesce((
            select jsonb_agg(jsonb_build_object('serverId', s.id, 'serverName', s.name, 'survivorId', a.survivor_id,
                'liveRoseEnabled', s.reward_policy = 'all_supported' or s.rose_whitelisted,
                'hostedGiftIds', coalesce((
                    select jsonb_agg(gift_id order by gift_id)
                    from (
                        select r.gift_id
                        from public.icepack_hosted_draft_rules(draft.draft) r
                        where p_supports_stream_events or r.gift_id not like 'event:%'
                        group by r.gift_id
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

create or replace function public.get_companion_relay_test_target(p_device_secret text)
returns jsonb language sql stable security definer set search_path = '' as $$
    select public.get_companion_relay_test_target(p_device_secret, false)
$$;

revoke execute on function public.get_companion_relay_test_target(text,boolean) from public, anon, authenticated;
grant execute on function public.get_companion_relay_test_target(text,boolean) to anon, authenticated;

commit;
