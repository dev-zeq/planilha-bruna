// Pure helpers for matching Strava recordings to the agenda. No DOM, no network.

// Recordings of one day, sorted by start time, are split into separate runs when the gap between
// the end of one and the start of the next is over 90 minutes (a morning and an evening run).
export function clusterRuns(daily) {
 const clusters = [];
 let group = [];
 for (const a of daily) {
  const prev = group[group.length - 1];
  const gap = prev ? (new Date(a.start_date).getTime() - (new Date(prev.start_date).getTime() + Number(prev.moving_seconds) * 1000)) / 60000 : 0;
  if (prev && (!Number.isFinite(gap) || gap > 90 || gap < -30)) { clusters.push(group); group = []; }
  group.push(a);
 }
 if (group.length) clusters.push(group);
 return clusters;
}

export const periodForHour = hour => hour < 12 ? 'Manhã' : hour < 18 ? 'Tarde' : 'Noite';

// The title of a new workout is the name Strava gave the longest recording of the run.
export function defaultTitle(rows) {
 const longest = [...rows].sort((a, b) => Number(b.distance_m) - Number(a.distance_m))[0];
 return (String(longest?.name ?? '').trim() || 'Corrida').slice(0, 160);
}

// A run that has no workout in the agenda: unlinked recordings on a day where the athlete has no
// workout still waiting for a result. Offers the latest run of the latest such day, never more
// than one at a time. Recordings under `minMeters` (a watch started by accident) are ignored.
export function suggestNewSession({activities, linkedIds, sessions, results, uid, minMeters = 100, hourOf = iso => new Date(iso).getHours()}) {
 if (!uid || !activities?.length) return null;
 const eligible = sessions.filter(s => !s.target_user_ids?.length || s.target_user_ids.includes(uid));
 const free = activities.filter(a => !linkedIds.has(String(a.activity_id)) && Number(a.distance_m) >= minMeters);
 const dates = [...new Set(free.map(a => a.local_date))].sort().reverse();
 for (const date of dates) {
  const waiting = eligible.filter(s => s.training_date === date && !results.some(r => r.session_id === s.id && r.user_id === uid));
  if (waiting.length) continue; // a workout is waiting: the normal suggestion or a manual choice handles it
  const daily = free.filter(a => a.local_date === date).sort((a, b) => new Date(a.start_date) - new Date(b.start_date));
  const clusters = clusterRuns(daily);
  const rows = clusters[clusters.length - 1];
  if (!rows || rows.length > 10) continue;
  return {date, rows, title: defaultTitle(rows), period: periodForHour(hourOf(rows[0].start_date))};
 }
 return null;
}
