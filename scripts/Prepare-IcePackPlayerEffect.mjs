import { parseArgs } from 'node:util';
import { buildPlayerEffectCommand, playerEffects } from '../relay/player-effects.mjs';

const help = [
  'Usage: node scripts/Prepare-IcePackPlayerEffect.mjs --list',
  '       node scripts/Prepare-IcePackPlayerEffect.mjs --effect <id> --player-id <Specimen Implant ID> [--value <number|all>]',
  'Prints commands for the DevKit and RCON. Sends no commands.',
].join('\n');

try {
  const { values } = parseArgs({ options: {
    effect: { type: 'string' }, 'player-id': { type: 'string' }, value: { type: 'string' },
    list: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log(help);
  } else if (values.list) {
    if (values.effect || values['player-id'] || values.value !== undefined) throw new Error('Use --list by itself.');
    for (const { id, label, parameter } of playerEffects) {
      const range = parameter ? ` · ${parameter.min}–${parameter.max} ${parameter.unit}` : '';
      const defaultValue = parameter?.defaultValue ? ` (default ${parameter.defaultValue})` : '';
      console.log(`${id} · ${label}${range}${defaultValue}${parameter?.allowAll ? ' or all' : ''}`);
    }
  } else {
    const command = buildPlayerEffectCommand({ effectId: values.effect, value: values.value, playerId: values['player-id'] });
    console.log(`DevKit console\ncheat ${command}\n\nNitrado RCON\n${command}`);
  }
} catch (error) {
  console.error(error.message);
  console.error(help);
  process.exitCode = 1;
}
