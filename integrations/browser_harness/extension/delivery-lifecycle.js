// Shared by the Harness relay and standalone MV3 controller. A lost start port
// is not permission to submit again; only the owner can end a delivery.
export function singleFlight(map, key, run) {
  if (map.has(key)) return map.get(key);
  const flight = Promise.resolve().then(run);
  map.set(key, flight);
  void flight.finally(() => { if (map.get(key) === flight) map.delete(key); }).catch(() => {});
  return flight;
}

export async function websiteDelivery({start, finished, isActive = () => true, onLost = () => {}}) {
  const terminal = Promise.resolve(finished).then(result => ({kind: 'terminal', result}));
  const started = Promise.resolve().then(() => {
    if (!isActive()) return {kind: 'terminal', result: {ok: true, cancelled: true}};
    return Promise.resolve(start()).then(result => ({kind: 'ack', result}));
  }).catch(error => ({kind: 'lost', error}));
  const outcome = await Promise.race([terminal, started]);
  if (outcome.kind === 'terminal') return outcome;
  if (!isActive()) return {kind: 'terminal', result: {ok: true, cancelled: true}};
  if (outcome.kind === 'lost') {
    await onLost(outcome.error);
    return terminal;
  }
  if (outcome.result?.ok && outcome.result.started) return terminal;
  return {kind: 'rejected', result: outcome.result};
}
