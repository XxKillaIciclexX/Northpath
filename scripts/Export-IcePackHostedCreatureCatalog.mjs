import { readFile, writeFile } from 'node:fs/promises';
import reviewed from '../companion/src/reviewed-catalog.json' with { type: 'json' };
import taming from '../relay/hosted-tames.json' with { type: 'json' };

const check = process.argv[2] === '--check';
if (process.argv.length > (check ? 3 : 2)) throw Error('Use --check to verify the hosted creature catalog.');

const creatures = reviewed.dinosaurs.filter(creature => creature.enabled && creature.verified);
const tokens = creatures.map(creature => creature.id.toLowerCase());
if (new Set(tokens).size !== tokens.length || tokens.some(token => !/^[a-z][a-z0-9_-]*$/.test(token))) {
  throw Error('Hosted creatures need unique and valid spawn tokens.');
}

const knownCreatures = new Set(creatures.map(creature => creature.id));
const classified = [...taming.tameable, ...taming.untameable];
if (new Set(classified).size !== classified.length || classified.some(id => !knownCreatures.has(id))) {
  throw Error('Taming eligibility must reference distinct, verified catalog creatures.');
}

const catalogPath = new URL('../relay/hosted-creatures.json', import.meta.url);
const sqlPath = new URL('../supabase/migrations/20261205000200_expand_hosted_tamed_rewards.sql', import.meta.url);
const sql = await readFile(sqlPath, 'utf8');

function replaceCreatureIds(source, mode, ids) {
  const generatedBlock = new RegExp(String.raw`(-- Begin generated ${mode} creature IDs\n)[\s\S]*?(\n\s*-- End generated ${mode} creature IDs)`);
  if (!generatedBlock.test(source)) throw Error(`Could not locate the ${mode} creature IDs in the migration.`);
  const entries = ids.map(id => `'${mode}-${id.toLowerCase()}'`);
  const rows = [];
  for (let index = 0; index < entries.length; index += 6) rows.push('        ' + entries.slice(index, index + 6).join(', '));
  return source.replace(generatedBlock, (_, start, end) => start + rows.join(',\n') + end);
}

const legacy = new Set(['dodo', 'raptor', 'rex']);
const withWild = replaceCreatureIds(sql, 'wild', tokens.filter(token => !legacy.has(token)));
const updatedSql = replaceCreatureIds(withWild, 'tamed', taming.tameable);
const catalogRows = creatures.map(({ id, name, contentPack }) => '  ' + JSON.stringify({ id, name, contentPack }));
const updatedCatalog = '[\n' + catalogRows.join(',\n') + '\n]\n';
if (check) {
  if (await readFile(catalogPath, 'utf8') !== updatedCatalog || sql !== updatedSql) {
    throw Error('The hosted creature catalog differs from the reviewed catalog. Regenerate it.');
  }
} else {
  await writeFile(catalogPath, updatedCatalog);
  await writeFile(sqlPath, updatedSql);
}
console.log((check ? 'Verified ' : 'Exported ') + creatures.length + ' hosted wild creatures and ' + taming.tameable.length + ' hosted tames.');
