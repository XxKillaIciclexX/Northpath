export const playerEffects = Object.freeze([
  { id: 'launch', label: 'Launch player' },
  { id: 'force-poop', label: 'Force poop' },
  { id: 'damage', label: 'Damage player', parameter: { unit: 'health points', min: 1, max: 100, defaultValue: 25 } },
  { id: 'heal', label: 'Heal player', parameter: { unit: 'health points', min: 1, max: 100, defaultValue: 25 } },
  { id: 'freeze', label: 'Freeze player', parameter: { unit: 'seconds', min: 1, max: 15, defaultValue: 5 } },
  { id: 'kill', label: 'Kill player' },
  { id: 'force-sleep', label: 'Force sleep', parameter: { unit: 'seconds', min: 1, max: 15, defaultValue: 5 } },
  { id: 'live-ping', label: 'Live Ping at aim point' },
  { id: 'random-buff', label: 'Give random buff' },
  { id: 'clear-inventory', label: 'Clear inventory', parameter: { unit: 'stacks', min: 1, max: 100, allowAll: true } },
]);

export const maxEffectAnnouncementLength = 200;
const unsupportedAnnouncementCharacters = /[^A-Za-z0-9 .,!?():_'-]/;
const announcementPlaceholder = /\{(viewer|reward|action)\}/g;

export function validEffectAnnouncement(value) {
  return typeof value === 'string' && value.length <= maxEffectAnnouncementLength && !unsupportedAnnouncementCharacters.test(value);
}

export function validEffectAnnouncementTemplate(value) {
  return typeof value === 'string' && value.length <= maxEffectAnnouncementLength &&
    validEffectAnnouncement(value.replace(announcementPlaceholder, ''));
}

function announcementValue(value, maxLength) {
  return typeof value === 'string' ? value.slice(0, maxLength).normalize('NFKD')
    .replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9 .,!?():_'-]+/g, ' ').replace(/ +/g, ' ').trim() : '';
}

export function renderEffectAnnouncement(template, { viewer, reward, action }, fallbackViewer) {
  if (!validEffectAnnouncementTemplate(template)) return '';
  const safeViewer = announcementValue(viewer, 80);
  const values = {
    viewer: /[A-Za-z0-9]/.test(safeViewer) ? safeViewer : fallbackViewer,
    reward: announcementValue(reward, maxEffectAnnouncementLength),
    action: announcementValue(action, maxEffectAnnouncementLength),
  };
  return template.replace(announcementPlaceholder, (_, key) => values[key]).slice(0, maxEffectAnnouncementLength).trim();
}

function commandValue(effect, suppliedValue) {
  const { parameter, label } = effect;
  if (!parameter) {
    if (suppliedValue !== undefined) throw new Error(`${label} takes no value.`);
    return 0;
  }

  if (parameter.allowAll && suppliedValue === 'all') return 'all';
  const value = suppliedValue ?? parameter.defaultValue;
  if (!/^[1-9]\d*$/.test(String(value)) || Number(value) < parameter.min || Number(value) > parameter.max) {
    const choices = parameter.allowAll ? ' or all' : '';
    throw new Error(`${label} requires a whole number from ${parameter.min} to ${parameter.max}${choices}.`);
  }
  return Number(value);
}

function effectSurvivorId(playerId) {
  const id = String(playerId);
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 4294967295) {
    throw new Error('Use a numeric Specimen Implant ID between 1 and 4294967295.');
  }
  return id;
}

export function buildPlayerEffectCommand({ effectId, value, playerId }) {
  const effect = playerEffects.find(entry => entry.id === effectId);
  if (!effect) throw new Error('Choose a supported effect ID. Use --list to see the options.');
  const id = effectSurvivorId(playerId);
  return `ScriptCommand IcePackEffect,${effect.id},${commandValue(effect, value)},${id}`;
}

export function buildEffectAnnouncementCommand({ playerId, message }) {
  if (!validEffectAnnouncement(message) || !message.trim()) throw new Error('Invalid effect announcement.');
  return `ScriptCommand IcePackAnnounce,${effectSurvivorId(playerId)},${message.trim()}`;
}

export function describePlayerEffect(effectId, value) {
  const effect = playerEffects.find(entry => entry.id === effectId);
  if (!effect) throw new Error('Choose a supported player effect.');
  const amount = commandValue(effect, value);
  const detail = amount === 'all' ? 'all stacks' : effect.parameter ? `${amount} ${effect.parameter.unit}` : '';
  return { label: effect.label, detail };
}
