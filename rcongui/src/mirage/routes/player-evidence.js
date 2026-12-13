import { Response } from 'miragejs';
import { getDemoServerConnection } from '../demo-data';

export function registerPlayerEvidence(server, players) {
  // Match production's disabled default. Opt in only for dedicated UI fixtures.
  // Keep the selected fixture stable when profile tabs drop their query string.
  const fixtureMode = new URLSearchParams(window.location.search).get('demo_player_evidence');
  const quotaMode = new URLSearchParams(window.location.search).get('demo_evidence_quota');
  const mode = () => fixtureMode;
  const enabled = () => ['1', 'read', 'denied'].includes(mode());
  const canView = () => enabled() && mode() !== 'denied';
  const protect = (handler, write) => (schema, request) => {
    if (!enabled()) return new Response(404, {}, { error: 'Player evidence is not enabled' });
    if (!canView() || (write && mode() !== '1')) return new Response(403, {}, { error: 'Permission required' });
    return handler(schema, request);
  };
  const get = (path, handler) => server.get(path, protect(handler, false));
  const post = (path, handler) => server.post(path, protect(handler, true));
  const records = new Map();
  const now = () => new Date().toISOString();
  const actor = 'Frontline Admin';
  const serverNumber = () => getDemoServerConnection().server_number;
  const evt = (c, type, payload) => { c.revision++; c.updated_at = now(); c.events.push({ id: crypto.randomUUID(), created_at: now(), actor, event_type: type, payload }); };
  const all = () => [...records.values()].flat();
  const find = id => all().find(c => c.id === id);
  const seed = id => {
    if (!records.has(id)) {
      // Only the first demo player illustrates a case; the normal profile has no case.
      if (id !== players[0]?.player_id) { records.set(id, []); return records.get(id); }
      const c = { id: crypto.randomUUID(), target_id: id, server_number: serverNumber(), status: 'new', revision: 1,
        reason: 'Demonstration einer strukturierten Fallakte. Alle Angaben und Belege sind Beispieldaten.',
        case_details: { title: 'Beispiel: Auffälliger Spielername', category: 'name', occurred_at: now() },
        created_at: now(), updated_at: now(), assigned_to: null, events: [], evidence: [] };
      c.evidence.push({ id: crypto.randomUUID(), incident_id: c.id, kind: 'image', state: 'ready', created_by: actor, created_at: now(),
        details: { title: 'Demo: Referenzaufnahme', description: 'Beispieldatei für die Vorschau. Kein echter Moderationsbeleg.', demo_preview: '/updates/theme-collection.png' } });
      c.evidence.push({ id: crypto.randomUUID(), incident_id: c.id, kind: 'log', state: 'ready', created_by: actor, created_at: now(),
        details: { title: 'Gesicherter Verbindungsnachweis', lines: [{ id: 101, event_time: now(), server: String(serverNumber()), type: 'CONNECTED', raw: `${players.find(p => p.player_id === id)?.names?.[0]?.name || 'Demospieler'} connected (Demodatensatz)` }] } });
      evt(c, 'case_created', { title: c.case_details.title }); records.set(id, [c]);
    }
    return records.get(id);
  };
  server.get('/player-evidence/v1/capabilities', () => ({
    configured: enabled(),
    enabled: canView(), permissions: Object.fromEntries(['view','manage','upload','export','delete']
      .map(right => [right, canView() && (right === 'view' || mode() === '1')]))
  }));
  get('/player-evidence/v1/quota', () => {
    const additional = quotaMode === 'extra' || (quotaMode === 'after-purchase' && window.__demo_evidence_purchase_completed === true) ? 5_000_000_000 : 0;
    const used = quotaMode === 'full' ? 1_200_000_000 : 275_000_000;
    return { used, quota: 1_000_000_000 + additional, included: 1_000_000_000, additional, purchase_enabled: ['extra','after-purchase'].includes(quotaMode),
      available: Math.max(0, 1_000_000_000 + additional - used), image_limit: 20_000_000, video_limit: 500_000_000 };
  });
  get('/player-evidence/v1/cases', (_, req) => seed(req.queryParams.player_id));
  post('/player-evidence/v1/cases', (_, req) => {
    const data = JSON.parse(req.requestBody); const list = seed(req.queryParams.player_id);
    const c = { id: crypto.randomUUID(), target_id: req.queryParams.player_id, server_number: serverNumber(), status:'new', revision:1, reason:data.description || data.title,
      case_details:data, evidence:[], events:[], assigned_to:null, created_at:now(), updated_at:now() }; evt(c,'case_created',{title:data.title}); list.unshift(c); return c;
  });
  get('/player-evidence/v1/cases/:id', (_, req) => find(req.params.id) || new Response(404));
  post('/player-evidence/v1/cases/:id', (_, req) => {
    const c = find(req.params.id); const p = JSON.parse(req.requestBody);
    if (!c) return new Response(404);
    if (p.revision !== c.revision) return new Response(409, {}, {error:'Fall wurde geändert. Bitte neu laden.'});
    if (p.operation === 'claim') { c.status = 'claimed'; c.assigned_to = actor; }
    if (p.operation === 'unclaim' || p.operation === 'reopen') { c.status = 'new'; c.assigned_to = null; }
    if (['resolved','dismissed'].includes(p.operation)) c.status = p.operation;
    if (p.operation === 'edit') { c.case_details = {...c.case_details,...p}; c.reason=p.description; }
    evt(c,p.operation === 'note' ? 'case_note' : p.operation,p); return c;
  });
  post('/player-evidence/v1/cases/:id/evidence', (_, req) => {
    const c=find(req.params.id), p=JSON.parse(req.requestBody);
    if (!c) return new Response(404);
    if (!['link','log'].includes(p.kind)) return new Response(503, {}, {error:'Die Demo überträgt keine Dateien. Die produktive Ablage muss vom Betreiber verbunden werden.'});
    const e={id:crypto.randomUUID(),incident_id:c.id,kind:p.kind,state:'ready',created_by:actor,created_at:now(),details:p.kind==='link'?p:{title:'Protokollauszug',lines:[{id:101,server:String(serverNumber()),event_time:now(),type:'CONNECTED',raw:'Demospieler connected'}]}};
    c.evidence.push(e); evt(c,'evidence_added',{title:e.details.title}); return e;
  });
  post('/player-evidence/v1/evidence/:id/remove', (_, req) => {
    const c=all().find(c=>c.evidence.some(e=>e.id===req.params.id)); if (!c) return new Response(404);
    const e=c.evidence.find(e=>e.id===req.params.id); e.state='deleted';e.details.deleted_reason=JSON.parse(req.requestBody).reason;
    evt(c,'evidence_removed',{reason:e.details.deleted_reason}); return {deleted:true};
  });
  get('/player-evidence/v1/logs', () => [{ id:101,server:String(serverNumber()),event_time:now(),type:'CONNECTED',raw:'Demospieler connected' }]);
}
