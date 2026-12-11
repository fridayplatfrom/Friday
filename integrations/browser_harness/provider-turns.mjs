/** Provider-neutral turn correlation. These helpers never submit or retry input. */
export function matchingUserTurns(nodes, matches, baseline = new Set()) {
  const candidates = [...new Set(nodes)].filter(node => !baseline.has(node) && matches(node));
  // A website can expose both a bubble and its nested text as user selectors.
  // Keep the outer bubble; separate matching messages remain ambiguous.
  return candidates.filter(node => !candidates.some(other => other !== node && other.contains?.(node)));
}

export function uniqueUserTurn(nodes, matches, baseline) {
  const candidates = matchingUserTurns(nodes, matches, baseline);
  if (candidates.length > 1) {
    throw new Error('Website submission matches multiple user turns. Nothing was resubmitted; inspect the paired chat.');
  }
  return candidates[0] || null;
}

export function replyFollowsUser(user, reply, users) {
  if (!user || !reply) return false;
  const position = user.compareDocumentPosition(reply);
  // DISCONNECTED (1) can be combined with FOLLOWING (4). It is not ordering evidence.
  if ((position & 1) || !(position & 4)) return false;
  return !users.some(next => {
    if (next === user || user.contains?.(next) || next.contains?.(user)) return false;
    const afterUser = user.compareDocumentPosition(next);
    if ((afterUser & 1) || !(afterUser & 4)) return false;
    const beforeReply = next.compareDocumentPosition(reply);
    return next === reply || (!(beforeReply & 1) && !!(beforeReply & 4));
  });
}
