import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEffectAnnouncementCommand, buildPlayerEffectCommand, playerEffects, validEffectAnnouncement } from '../relay/player-effects.mjs';

const command = (effectId, value, playerId = '12345') => buildPlayerEffectCommand({ effectId, value, playerId });

test('all ten effects generate a command targeting the supplied survivor', () => {
  assert.equal(playerEffects.length, 10);
  assert.equal(new Set(playerEffects.map(entry => entry.id)).size, 10);
  for (const { id, parameter } of playerEffects) {
    const value = parameter?.allowAll ? '2' : undefined;
    assert.equal(command(id, value), `ScriptCommand IcePackEffect,${id},${value ?? parameter?.defaultValue ?? 0},12345`);
  }
});

test('inventory removal requires an explicit stack count or all', () => {
  assert.match(command('clear-inventory', '1'), /,1,12345$/);
  assert.match(command('clear-inventory', '100'), /,100,12345$/);
  assert.match(command('clear-inventory', 'all'), /,all,12345$/);
  for (const value of [undefined, null, '', '0', '101', '2.5', 'all,12345', 'all\n']) {
    assert.throws(() => command('clear-inventory', value), /requires a whole number/);
  }
});

test('unknown effects, invalid ranges, and invalid survivor IDs are blocked', () => {
  assert.throws(() => command('other'), /supported effect/);
  assert.throws(() => command('kill', 'all'), /takes no value/);
  assert.throws(() => command('damage', '-2'), /requires a whole number/);
  assert.throws(() => command('freeze', '16'), /requires a whole number/);
  assert.throws(() => command('live-ping', '10'), /takes no value/);
  for (const playerId of ['', '0', '4294967296', '12345,6', '12345\n']) {
    assert.throws(() => command('launch', undefined, playerId), /numeric Specimen Implant ID/);
  }
  assert.match(command('launch', undefined, '4294967295'), /,4294967295$/);
});

test('optional announcement text generates only a survivor-targeted message command', () => {
  assert.equal(validEffectAnnouncement(''), true);
  assert.equal(buildEffectAnnouncementCommand({ message: "  You're frozen, survivor! ", playerId: '12345' }),
    "ScriptCommand IcePackAnnounce,12345,You're frozen, survivor!");
  assert.throws(() => buildEffectAnnouncementCommand({ message: 'Hello', playerId: '12345,6' }), /Specimen Implant ID/);
  for (const message of [undefined, '', '  ', 'a\r\nb', 'a|b', 'a;b', '"quoted"', 'a'.repeat(201)]) {
    assert.throws(() => buildEffectAnnouncementCommand({ message, playerId: '12345' }), /Invalid effect announcement/);
  }
});
