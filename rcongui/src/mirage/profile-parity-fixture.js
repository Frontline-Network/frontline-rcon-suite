// Opt-in synthetic data for comparing old functions with the new record.
export function applyProfileParityFixture(players, comments, logs = []) {
  if (new URLSearchParams(window.location.search).get('demo_profile_parity') !== '1') return;
  const player = players.find(p => p.player_id === '76561198000000001');
  if (!player) return;
  Object.assign(player, {
    names: [{ name: 'FLN_Raven', last_seen: '2026-01-05 13:15:00' }, { name: 'Former_Raven', last_seen: '2026-01-02T10:00:00Z' }],
    account: { name: new URLSearchParams(window.location.search).has('demo_long_record_name') ? 'FrontlineSpielleiter' : 'FLN_Raven', discord_id: '123456789012345678', country: 'DE', is_member: false, lang: 'fr' },
    soldier: { ...player.soldier, name: 'FLN_Raven', level: 80, clan_tag: 'FLN', platform: 'steam', eos_id: null },
    received_actions: [
      { id: 501, action_type: 'PUNISH', reason: 'Synthetic discipline alpha', by: 'Admin Alpha', time: '2026-01-04T10:00:00Z' },
      { id: 502, action_type: 'KICK', reason: 'Synthetic discipline beta', by: 'Admin Beta', time: '2026-01-03T10:00:00Z' },
      { id: 503, action_type: 'MESSAGE', reason: 'Synthetic guidance message', by: 'Admin Alpha', time: '2026-01-02T10:00:00Z' }],
    sessions: [
      { id: 601, start: '2026-01-05T10:00:00Z', end: '2026-01-05T11:00:00Z' },
      { id: 602, start: '2026-01-03T10:00:00Z', end: '2026-01-03T11:00:00Z' },
      { id: 603, start: '2026-01-01 10:00:00', end: null }],
    sessions_count: 3, total_playtime_seconds: 7200,
    watchlist: { is_watched: true, reason: 'Synthetic watch reason', count: 7, by: 'Admin Observer', modified: '2026-01-02T12:00:00Z' },
    vips: [{ server_number: 2, expiration: null }, { server_number: 3, expiration: '2030-01-01T12:00:00Z' }],
    flags: [{ flag: 'warning', comment: 'Synthetic marker' }]
  });
  delete player.comments; // Production profiles do not embed the note list.
  comments.set(player.player_id, [
    { id: 701, content: 'Synthetic note alpha', by: 'Admin Alpha', creation_time: '2026-01-04T09:00:00Z' },
    { id: 702, content: 'Synthetic note beta', by: 'Admin Beta', creation_time: '2026-01-02T09:00:00Z' }]);
  logs.splice(0, logs.length, ...Array.from({ length: 65 }, (_, i) => ({
    id: 2000 + i, player1_id: player.player_id, player1_name: 'FLN_Raven', player2_id: null, player2_name: null,
    type: i % 2 ? 'KILL' : 'CHAT[Team]', server: String(i % 3 ? 2 : 3), raw: `Synthetic parity event ${i}`,
    content: `Synthetic parity event ${i}`, weapon: '', event_time: new Date(Date.UTC(2026, 0, 1, i)).toISOString(),
    creation_time: new Date(Date.UTC(2026, 0, 1, i)).toISOString(), version: 1
  })));
  const offline = structuredClone(player);
  offline.player_id = '76561198000000999'; offline.names = [{ name: 'Offline_Parity', last_seen: '2026-01-01T12:00:00Z' }];
  offline.account.name = 'Offline_Parity';
  offline.soldier = { name: null, level: 0, clan_tag: null, platform: null, eos_id: null };
  players.push(offline);
}

export function selectDemoPlayerLogs(logs, playerId, fields) {
  const rows = logs.filter(row => row.player1_id === playerId || row.player2_id === playerId)
    .filter(row => !fields.action || (fields.exact_action ? row.type === fields.action : row.type.includes(fields.action)))
    .filter(row => !fields.server_filter || String(row.server) === String(fields.server_filter))
    .filter(row => (!fields.from || Date.parse(row.event_time) >= fields.from.valueOf()) && (!fields.till || Date.parse(row.event_time) <= fields.till.valueOf()))
    .sort((a, b) => (Date.parse(a.event_time) - Date.parse(b.event_time)) * (fields.time_sort === 'asc' ? 1 : -1));
  return rows.slice(0, fields.limit);
}
