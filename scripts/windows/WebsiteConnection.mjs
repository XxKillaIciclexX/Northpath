import { createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const website = 'https://northpath.ai';
const secretPattern = /^[0-9a-f]{64}$/;

function isPublicKey(key) {
  if (typeof key !== 'string' || key.length > 2048) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) return false;
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8')).role === 'anon';
  } catch {
    return false;
  }
}

async function deviceSecret(root) {
  const path = join(root, 'website-device.key');
  try {
    await writeFile(path, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  const secret = (await readFile(path, 'utf8')).trim();
  if (!secretPattern.test(secret)) throw Error('Windows website connection key is invalid');
  return secret;
}

export async function prepareWebsiteConnection(root, fetcher = fetch) {
  let config;
  try {
    const response = await fetcher(`${website}/companion-agent.json`, { redirect: 'error', signal: AbortSignal.timeout(3000) });
    if (!response.ok) return null;
    config = await response.json();
  } catch {
    return null;
  }

  const url = URL.canParse(config?.supabaseUrl) ? new URL(config.supabaseUrl) : null;
  const key = config?.publishableKey;
  if (!url || url.protocol !== 'https:' || url.href !== `${url.origin}/` || !isPublicKey(key)) return null;
  const secret = await deviceSecret(root);
  const pairingCode = createHash('sha256').update(secret).digest('hex');
  const relayUrl = URL.canParse(config.relayUrl) ? new URL(config.relayUrl) : null;
  const hostedTestEnabled = relayUrl?.protocol === 'https:' && relayUrl.href === relayUrl.origin + '/';

  async function rpc(name, body, signal) {
    const response = await fetcher(new URL(`/rest/v1/rpc/${name}`, url), {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, p_device_secret: secret }), redirect: 'error', signal,
    });
    if (!response.ok) throw Object.assign(new Error('Website connection request failed'), { status: response.status });
    return response.json();
  }

  async function readDraft() {
    const data = await rpc('read_paired_companion_draft', {}, AbortSignal.timeout(5000)).catch(() => {
      throw Error('Could not read the website draft. Check the paired draft migration in Supabase and try again.');
    });
    if (data?.paired !== true) throw Error('Pair this Operations Center with your Northpath account and wait for it to connect.');
    if (typeof data.revision !== 'string' || !data.draft) throw Error('Save a draft to your Northpath account first.');
    return { revision: data.revision, draft: data.draft };
  }

  const readSyncDraft = (revision = null) => rpc('read_companion_sync_draft', { p_known_revision: revision }, AbortSignal.timeout(5000));
  const reportSync = ({ account, enabled, revision = null, state = null }) =>
    rpc('report_companion_draft_sync', { p_account: account, p_enabled: enabled, p_revision: revision, p_state: state }, AbortSignal.timeout(5000));

  async function hostedTestTarget() {
    if (!hostedTestEnabled) return { enabled: false };
    const capabilities = [{ p_supports_stream_events: true, p_supports_like_thresholds: true }, { p_supports_stream_events: true }, {}];
    let status;
    for (const options of capabilities) {
      try {
        status = await rpc('get_companion_relay_test_target', options, AbortSignal.timeout(5000));
        break;
      } catch (error) {
        if (error.status !== 404) break;
      }
    }
    if (!status) throw Error('Hosted test setup is unavailable. Check the Companion relay migrations.');
    if (!status.paired) throw Error('Pair the Windows app to your streamer account in Northpath Connections.');
    if (status.targets?.length !== 1) throw Error('Get approval for one pilot server in Northpath Connections first.');
    const { serverId, serverName, survivorId, hostedGiftIds } = status.targets[0];
    return { enabled: true, serverId, serverName, survivorId,
      hostedGiftIds: Array.isArray(hostedGiftIds) ? hostedGiftIds.filter(id => id !== 'event:like') : [] };
  }

  async function armHostedTest(target, token) {
    const armed = await rpc('arm_companion_relay_test', {
      p_server: target.serverId, p_survivor: target.survivorId,
      p_token_hash: createHash('sha256').update(token).digest('hex'),
    }, AbortSignal.timeout(5000));
    if (armed !== true) throw Error('Check the approved server, Survivor ID, and owner reward policy in Northpath Connections before arming again.');
  }

  async function readSimulatorRules(target) {
    const result = await rpc('get_companion_simulator_rules', { p_server: target.serverId, p_survivor: target.survivorId },
      AbortSignal.timeout(5000)).catch(() => { throw Error('Install the TikFinity simulator migrations in Supabase.'); });
    if (!result?.revision || !Array.isArray(result.rules) || !result.rules.length) {
      throw Error('Save enabled hosted reward rules to your account and check your approved survivor.');
    }
    return result;
  }

  async function sendSimulatorReward(target, revision, triggerId, requestId, viewer) {
    try {
      const response = await fetcher(new URL('/v1/simulator-reward', relayUrl), {
        method: 'POST', headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId: target.serverId, survivorId: target.survivorId, revision, triggerId, requestId, viewer }),
        signal: AbortSignal.timeout(28000), redirect: 'error',
      });
      const result = await response.json();
      if (response.status === 404 && result?.error === 'Unknown relay route.') {
        return { state: 'blocked', message: 'Update the Northpath relay to enable TikFinity simulator tests.' };
      }
      if (response.status === 409 && /saved rules changed|linked survivor changed/i.test(result?.error ?? '')) {
        return { state: 'blocked', message: 'The saved rules or survivor changed. Stop and restart Simulator Tests.' };
      }
      if (!response.ok && typeof result?.error === 'string') return { state: 'blocked', message: result.error };
      if (result?.state === 'acknowledged') return { state: 'sent', message: 'ARK acknowledged the simulated reward. Verify it in game.' };
      if (result?.acknowledged > 0) return {
        state: 'unconfirmed', message: `ARK acknowledged ${result.acknowledged} of ${result.total} Kit steps. Check delivery history.`,
      };
    } catch { /* A lost response can follow delivery. */ }
    return { state: 'unconfirmed', message: 'Simulated reward delivery is unconfirmed. Check ARK and the owner’s delivery history.' };
  }

  function authorizeLiveGift(target, token, eventHash, giftId) {
    return rpc('authorize_companion_draft_gift', {
      p_server: target.serverId, p_survivor: target.survivorId, p_event_hash: eventHash, p_gift: giftId,
      p_token_hash: token ? createHash('sha256').update(token).digest('hex') : null,
    }, AbortSignal.timeout(5000));
  }

  async function sendHostedReward(token, live = false, viewer) {
    const label = live ? 'Hosted reward' : 'Hosted Rose test';
    try {
      const response = await fetcher(new URL(live ? '/v1/live-reward' : '/v1/desktop-test', relayUrl), {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(live ? { viewer } : {}), signal: AbortSignal.timeout(28000), redirect: 'error',
      });
      if ([401, 403].includes(response.status)) return { state: live ? 'stopped' : 'blocked', message: label + ' blocked. Check your pairing, server approval, and reward policy.' };
      if (response.status === 409) return { state: 'blocked', message: label + ' already submitted or cancelled.' };
      if (response.status === 429) return { state: 'blocked', message: label + ' blocked by the server cooldown or hourly limit.' };
      if (response.status === 502) return { state: 'blocked', message: 'The relay could not connect to the ARK server.' };
      const result = response.ok ? await response.json() : null;
      if (result?.state === 'acknowledged') return {
        state: 'sent', message: live ? 'ARK acknowledged the hosted reward. Verify it in game.' : 'ARK acknowledged the hosted Rose test. Check for 5 Stone.',
      };
      if (live && result?.acknowledged > 0) return {
        state: 'unconfirmed', message: 'ARK acknowledged ' + result.acknowledged + ' of ' + result.total + ' Kit steps. Check delivery history.',
      };
    } catch { /* A lost response can follow delivery. */ }
    return { state: 'unconfirmed', message: label + ' delivery is unconfirmed. Check ARK and the owner’s delivery history.' };
  }

  function start({ dashboardUrl, localToken, readSurvivorStatus, onPaired }) {
    const controller = new AbortController();
    const { signal } = controller;
    let timeout;
    let paired = false;
    let offline = false;
    let result;
    const requestSignal = () => AbortSignal.any([signal, AbortSignal.timeout(5000)]);

    const report = (name, body) => rpc(name, body, requestSignal());

    async function localStatus() {
      const response = await fetcher(new URL('/api/agent/status', dashboardUrl), { redirect: 'error', signal: requestSignal() });
      return response.ok ? response.json() : {};
    }

    async function preview() {
      const response = await fetcher(new URL('/api/agent/simulate/preview', dashboardUrl), {
        method: 'POST', headers: {
          Origin: dashboardUrl.origin, 'Content-Type': 'application/json', 'x-icepack-sync-token': localToken,
        },
        body: JSON.stringify({ id: '', name: 'Heart Me' }), redirect: 'error', signal: requestSignal(),
      });
      const data = await response.json();
      return response.ok && data.ok === true && data.previewOnly === true && data.message === 'The engine preview planned 25 Stone. No game command was sent.';
    }

    async function heartbeat() {
      try {
        if (result) {
          await report('finish_companion_preview', result);
          result = undefined;
        }
        let data;
        if (readSurvivorStatus) {
          const state = await Promise.resolve().then(readSurvivorStatus).catch(() => ({}));
          data = await report('report_companion_survivor', {
            p_engine_online: state.engineOnline === true,
            p_survivor_configured: state.engineOnline === true && state.survivorConfigured === true,
          });
        } else {
          const state = await localStatus().catch(() => ({}));
          const ready = state.engineOnline === true && state.customRulesMode === 'preview' && state.armState === false &&
            state.giftRconMode === 'off' && state.pending === 0 && state.customQueued === 0 && state.customInflight === false;
          data = await report('companion_device_heartbeat', { p_engine_online: state.engineOnline === true, p_preview_ready: ready });
        }
        if (data.paired === true && !paired) console.log('Website connected. Use Connections in the Northpath dashboard.');
        if (data.paired !== true && paired) console.log('Website disconnected. Pair again from the Northpath dashboard.');
        paired = data.paired === true;
        offline = false;
        if (paired && onPaired) onPaired();
        if (!readSurvivorStatus && paired && typeof data.preview_id === 'string') {
          result = { p_preview_id: data.preview_id, p_passed: await preview().catch(() => false) };
          await report('finish_companion_preview', result);
          result = undefined;
        }
      } catch {
        if (!signal.aborted && !offline) console.log('Website connection unavailable. Retrying…');
        offline = true;
      } finally {
        if (!signal.aborted) {
          timeout = setTimeout(() => void heartbeat(), 4000);
          timeout.unref();
        }
      }
    }

    void heartbeat();
    return () => { controller.abort(); clearTimeout(timeout); };
  }

  return {
    pairingCode, start, readDraft, readSyncDraft, reportSync, hostedTestTarget, armHostedTest, authorizeLiveGift,
    readSimulatorRules, sendSimulatorReward,
    sendHostedTest: token => sendHostedReward(token),
    sendLiveGift: (token, viewer) => sendHostedReward(token, true, viewer),
  };
}
