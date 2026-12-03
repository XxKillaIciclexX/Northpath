import { useEffect, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountDraft } from '../../companion/src/App';
import CompanionConnections, { useCompanionDevice } from './CompanionConnections';
import RelayRegistry, { type RegistryStatus } from './RelayRegistry';
import WindowsDownload from './WindowsDownload';

type SetupPage = 'rules' | 'settings';

function SetupStep({ title, ready = false, status, children }: { title: string; ready?: boolean; status: string; children: ReactNode }) {
  return <li className="space-y-2 py-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-medium text-white">{title}</h3>
      <span className={`pill ${ready ? '!text-emerald-300' : '!text-slate-300'}`}>{status}</span>
    </div>
    <div className="text-sm leading-6 text-slate-300">{children}</div>
  </li>;
}

function StreamerSetup({ connection, registry, client, userId, openPage }: {
  connection: ReturnType<typeof useCompanionDevice>; registry: RegistryStatus;
  client: SupabaseClient; userId: string; openPage: (page: SetupPage) => void;
}) {
  const [savedRules, setSavedRules] = useState<number | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function readDraft() {
      try {
        const { data, error } = await client.from('companion_drafts').select('draft').eq('user_id', userId)
          .abortSignal(signal).maybeSingle<{ draft: AccountDraft }>();
        if (signal.aborted) return;
        const rules = data?.draft?.rules;
        setSavedRules(error ? null : (Array.isArray(rules) ? rules.filter(rule => rule?.enabled &&
          (rule.trigger === 'like' || rule.trigger === 'follow' || rule.trigger === 'super-fan' || /^[1-9][0-9]{0,19}$/.test(rule.giftId))).length : 0));
      } catch {
        if (!signal.aborted) setSavedRules(null);
      }
    }
    void readDraft();
    return () => controller.abort();
  }, [client, userId]);

  const { device, online, statusError } = connection;
  const engineReady = online && device?.engine_online === true;
  const paired = Boolean(device);
  const survivorLinked = engineReady && device?.survivor_configured === true;
  const servers = registry?.linked ?? [];
  const approvedServers = servers.filter(server => server.state === 'approved');
  const [approved] = approvedServers;
  const [requested] = servers.filter(server => server.state === 'requested');
  const approvedCount = approvedServers.length;
  const rulesSaved = (savedRules ?? 0) > 0;
  const canTest = engineReady && survivorLinked && approvedCount === 1 && rulesSaved;

  return <section className="panel max-w-3xl p-5 md:p-6" aria-labelledby="streamer-setup-title">
    <h2 id="streamer-setup-title" className="font-semibold text-white">Set up your first ARK reward</h2>
    <ol className="mt-2 divide-y divide-slate-700">
      <SetupStep title="Connect the Windows app" ready={engineReady} status={statusError ? 'Status unavailable' : engineReady ? 'Connected'
        : device === undefined ? 'Checking' : paired ? 'Paired · Engine offline' : 'Pairing needed'}>
        {engineReady ? 'The Windows app and ARK Engine are connected.' : paired ? 'Open Operations Center and select Start Companion.'
          : 'Install the Windows app, select Start Companion, then paste the website pairing code below.'}
      </SetupStep>
      <SetupStep title="Get ARK server access" ready={approvedCount === 1} status={registry === undefined ? 'Checking' : registry === null ? 'Status unavailable'
        : approvedCount === 1 ? 'Approved' : approvedCount > 1 ? 'Multiple approvals' : requested ? 'Awaiting approval' : 'Access needed'}>
        {approvedCount === 1 ? `The owner of ${approved.name} approved survivor ${approved.survivorId}.`
          : approvedCount > 1 ? 'The Windows pilot requires one approved server for simulator tests. Ask the owners to leave only your test server approved.'
          : requested ? `Your request for ${requested.name} is pending. Use Refresh access below after the owner approves it.`
          : 'Find a server in the registry below and request access with your numeric Specimen Implant ID. Its owner approves the request.'}
      </SetupStep>
      <SetupStep title="Link your Survivor ID" ready={survivorLinked} status={survivorLinked ? 'Linked' : engineReady ? 'Survivor needed' : 'Waiting for engine'}>
        {survivorLinked ? 'The engine has loaded a Survivor ID. Confirm the approved survivor on the Windows test confirmation.'
          : 'In Operations Center, select Set Survivor ID and enter the same numeric ID you used in the access request.'}
      </SetupStep>
      <SetupStep title="Save a reward rule" ready={rulesSaved} status={savedRules === undefined ? 'Checking' : savedRules === null ? 'Status unavailable' : rulesSaved ? 'Saved to account' : 'Rule needed'}>
        <p>{rulesSaved ? 'Simulator Tests reads your saved rules when it starts. Restart the test session after editing and saving rules.'
          : 'For a first test, map Rose (gift ID 5655) to an item the owner allows, then save the rule to your account.'}</p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <button type="button" className="text-cyan-300 hover:underline" onClick={() => openPage('rules')}>Open Reward rules</button>
          <button type="button" className="text-cyan-300 hover:underline" onClick={() => openPage('settings')}>Open account draft settings</button>
        </div>
      </SetupStep>
      <SetupStep title="Test in TikFinity" status={canTest ? 'Ready for a test' : 'Setup needed'}>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Open TikFinity Desktop. Check its connection in Operations Center under <strong>Gift source</strong>.</li>
          <li>Keep Live Rewards off. Select <strong>Start Simulator Tests</strong> in Operations Center and confirm your server and survivor.</li>
          <li>In TikFinity, map <strong>Gift (specific gift) → Rose</strong> to <strong>Third-Party Action → Ice Pack Companion Simulator → Rose</strong>. Use <strong>Event Simulator → Simulate Gift</strong>.</li>
          <li>Check <strong>Gift source</strong> for the delivery result or the reason it was blocked. Verify the reward in ARK, then select <strong>Stop Simulator Tests</strong>.</li>
        </ol>
        <p className="mt-2">For a saved 25-like rule, map <strong>Likes (taps)</strong> to <strong>Likes batch</strong>. Two <strong>Simulate 15 Likes</strong> batches should deliver one reward and leave five likes toward the next reward.</p>
      </SetupStep>
    </ol>
  </section>;
}

export default function StreamerConnections({ client, userId, token, relayUrl, showSetup, openPage }: {
  client: SupabaseClient; userId: string; token: string; relayUrl?: string;
  showSetup: boolean; openPage: (page: SetupPage) => void;
}) {
  const connection = useCompanionDevice(client, userId);
  const [registry, setRegistry] = useState<RegistryStatus>();
  return <div className="space-y-5">
    {!connection.device && <WindowsDownload />}
    {showSetup && relayUrl && registry?.canRegister !== true &&
      <StreamerSetup connection={connection} registry={registry} client={client} userId={userId} openPage={openPage} />}
    <CompanionConnections client={client} userId={userId} connection={connection} />
    {relayUrl && <RelayRegistry token={token} relayUrl={relayUrl} onStatus={setRegistry} />}
  </div>;
}
