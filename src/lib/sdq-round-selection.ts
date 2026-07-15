type VisibleRound = {
  id: number;
  isCurrent: boolean;
};

export function selectVisibleSdqRound<T extends VisibleRound>(
  rounds: readonly T[],
  requestedRoundId: number | null,
) {
  if (requestedRoundId) {
    const requested = rounds.find((round) => round.id === requestedRoundId);
    if (requested) return requested;
  }

  return rounds.find((round) => round.isCurrent) ?? rounds[0] ?? null;
}
