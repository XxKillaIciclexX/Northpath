import fixedRewards from './reward-catalog.json' with { type: 'json' };
import items from './hosted-items.json' with { type: 'json' };
import creatures from './hosted-creatures.json' with { type: 'json' };
import hostedTames from './hosted-tames.json' with { type: 'json' };
import { describePlayerEffect, playerEffects } from './player-effects.mjs';

export const defaultItemQuantity = 5;
export const maxItemQuantity = 100;
export const defaultDinosaurLevel = 25;
export const maxDinosaurLevel = 150;
const legacyItemIds = new Map([['Stone', 'rose-stone'], ['Wood', 'wood-5'], ['Thatch', 'thatch-5']]);
const byCatalogId = new Map(items.map(entry => [entry.id, entry]));
const creaturesById = new Map(creatures.map(creature => [creature.id, creature]));
const legacyWild = new Set(fixedRewards.flatMap(reward => reward.creature ? [reward.creature] : []));

function creatureReward(id, tamed = false) {
  const { name, contentPack } = creaturesById.get(id);
  const mode = tamed ? 'Tamed' : 'Wild';
  return { id: mode.toLowerCase() + '-' + id.toLowerCase(), label: mode + ' ' + name, category: 'Dinosaurs',
    creature: id, creatureName: name, contentPack, tamed };
}

function asReward(item) {
  return { id: legacyItemIds.get(item.id) ?? 'item:' + item.id, label: item.name, category: 'Items',
    item: { catalogId: item.id, name: item.name, category: item.category, blueprint: item.blueprint.replace(/_C$/, '') } };
}

export const rewardCatalog = [
  ...fixedRewards.map(reward => {
    for (const [catalogId, id] of legacyItemIds) {
      if (reward.id === id) return { ...asReward(byCatalogId.get(catalogId)), label: reward.label };
    }
    return reward.creature ? { ...creatureReward(reward.creature), label: reward.label } : reward;
  }),
  ...items.filter(item => !legacyItemIds.has(item.id))
    .sort((first, second) => {
      if (first.id < second.id) return -1;
      if (first.id > second.id) return 1;
      return 0;
    })
    .map(asReward),
  ...creatures.filter(creature => !legacyWild.has(creature.id)).map(creature => creatureReward(creature.id)),
  ...hostedTames.tameable.map(id => creatureReward(id, true)),
  ...playerEffects.map(effect => ({ id: 'effect:' + effect.id, label: effect.label, category: 'Player effects', effect })),
];

export const rewardsById = new Map(rewardCatalog.map(reward => [reward.id, reward]));

export function hostedEffectReward(id) {
  const match = /^effect:([a-z-]+)(?::([1-9]\d{0,2}|all))?$/.exec(id);
  if (!match) return undefined;
  const [, effectId, input] = match;
  const effect = rewardsById.get('effect:' + effectId)?.effect;
  if (!effect) return undefined;
  const value = input === 'all' ? 'all' : input === undefined
    ? effect.parameter?.defaultValue ?? effect.parameter?.min
    : Number(input);
  try { return { effectId, value, ...describePlayerEffect(effectId, value) }; }
  catch { return undefined; }
}

const effectActions = {
  launch: 'launched the player',
  'force-poop': 'made the player poop',
  damage: 'damaged the player',
  heal: 'healed the player',
  freeze: 'froze the player',
  kill: 'killed the player',
  'force-sleep': 'put the player to sleep',
  'live-ping': "pinged where the player was looking",
  'random-buff': 'gave the player a random buff',
  'clear-inventory': "cleared the player's inventory",
};

export function hostedRewardAnnouncement(rewardId) {
  const effect = hostedEffectReward(rewardId);
  if (effect) return { reward: effect.label, action: effectActions[effect.effectId] };

  const entry = rewardsById.get(rewardId);
  if (entry?.creatureName) {
    const creature = entry.tamed ? 'tamed ' + entry.creatureName : entry.creatureName;
    const article = /^[aeiou]/i.test(creature) ? 'an' : 'a';
    return { reward: entry.creatureName, action: `spawned ${article} ${creature}` };
  }
  if (entry?.item) return { reward: entry.item.name, action: 'sent ' + entry.item.name };
}
