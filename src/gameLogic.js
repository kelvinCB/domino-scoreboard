export const MAX_PLAYERS = 4;
export const DEFAULT_TARGET = 200;
export const DEFAULT_NAMES = ['Kelvin', 'Leti', 'Mami', 'Felo'];

export const createPlayer = (index) => ({
  id: globalThis.crypto?.randomUUID?.() ?? `player-${index + 1}`,
  name: DEFAULT_NAMES[index] ?? `Jugador ${index + 1}`,
  rounds: [],
});

export const createInitialPlayers = () =>
  Array.from({ length: MAX_PLAYERS }, (_, index) => createPlayer(index));

export const getTotals = (players) =>
  players.map((player) => player.rounds.reduce((sum, value) => sum + value, 0));

export const getLeadingIndexes = (totals) => {
  const max = Math.max(...totals);
  if (max <= 0) return [];
  return totals.flatMap((total, index) => (total === max ? [index] : []));
};

export const parseStrictPositiveInteger = (value) => {
  const normalized = String(value).trim();
  if (!/^\d+$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
};

export const parseStrictNonNegativeInteger = (value) => {
  const normalized = String(value).trim();
  if (!/^\d+$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed)) return null;
  return parsed;
};

export const removeRoundAtIndex = (rounds, roundIndex) => rounds.filter((_, index) => index !== roundIndex);

export const addRoundWithCap = (rounds, points, targetScore) => {
  const currentTotal = rounds.reduce((sum, value) => sum + value, 0);
  const remaining = Math.max(targetScore - currentTotal, 0);
  const appliedPoints = Math.min(points, remaining);
  return {
    rounds: [...rounds, appliedPoints],
    appliedPoints,
    reachedTarget: currentTotal + appliedPoints >= targetScore,
    total: currentTotal + appliedPoints,
  };
};

export const resetScoresKeepNames = (players) =>
  players.map((player) => ({
    ...player,
    rounds: [],
  }));
