import { useMemo, useState } from 'react';
import {
  Settings,
  Users,
  RotateCcw,
  Plus,
  X,
  Crown,
  Dice5,
  Trophy,
} from 'lucide-react';
import './App.css';
import {
  DEFAULT_TARGET,
  addRoundWithCap,
  createInitialPlayers,
  getLeadingIndexes,
  getTotals,
  parseStrictNonNegativeInteger,
  parseStrictPositiveInteger,
  removeRoundAtIndex,
  resetScoresKeepNames,
} from './gameLogic';

export default function App() {
  const [targetScore, setTargetScore] = useState(DEFAULT_TARGET);
  const [players, setPlayers] = useState(createInitialPlayers);
  const [showSettings, setShowSettings] = useState(false);
  const [newTarget, setNewTarget] = useState(String(DEFAULT_TARGET));
  const [winnerName, setWinnerName] = useState('');

  const totals = useMemo(() => getTotals(players), [players]);
  const leadingIndexes = useMemo(() => getLeadingIndexes(totals), [totals]);

  const maxRounds = useMemo(
    () => Math.max(3, ...players.map((player) => player.rounds.length)),
    [players],
  );

  const updatePlayerName = (playerId, name) => {
    setPlayers((current) => current.map((player) => (player.id === playerId ? { ...player, name } : player)));
  };

  const closeWinnerModal = () => {
    setPlayers((current) => resetScoresKeepNames(current));
    setWinnerName('');
  };

  const addPoints = (playerId) => {
    const player = players.find((item) => item.id === playerId);
    const value = window.prompt(`¿Cuántos puntos quieres agregar a ${player?.name ?? 'este jugador'}?`, '0');
    if (value === null) return;

    const parsed = parseStrictNonNegativeInteger(value);
    if (parsed === null) {
      window.alert('Pon un número entero válido, sin inventos raros.');
      return;
    }

    let reachedWinner = '';

    setPlayers((current) =>
      current.map((item) => {
        if (item.id !== playerId) return item;

        const result = addRoundWithCap(item.rounds, parsed, targetScore);
        if (result.reachedTarget) {
          reachedWinner = item.name;
        }

        return {
          ...item,
          rounds: result.rounds,
        };
      }),
    );

    if (reachedWinner) {
      setWinnerName(reachedWinner);
    }
  };

  const removeRound = (playerId, roundIndex) => {
    setPlayers((current) =>
      current.map((player) => {
        if (player.id !== playerId) return player;
        return {
          ...player,
          rounds: removeRoundAtIndex(player.rounds, roundIndex),
        };
      }),
    );
  };

  const resetBoard = () => {
    const confirmed = window.confirm('¿Reiniciamos todos los puntos?');
    if (!confirmed) return;
    setPlayers((current) => resetScoresKeepNames(current));
    setWinnerName('');
  };

  const applyTarget = () => {
    const parsed = parseStrictPositiveInteger(newTarget);
    if (parsed === null) {
      window.alert('El target tiene que ser un número entero válido.');
      return;
    }
    setTargetScore(parsed);
    setShowSettings(false);
  };

  return (
    <div className="app-shell">
      <div className="background-glow glow-a" />
      <div className="background-glow glow-b" />
      <div className="background-glow glow-c" />

      <div className="frame">
        <header className="topbar">
          <button
            className="top-icon-button"
            onClick={() => setShowSettings((prev) => !prev)}
            aria-label="Abrir configuración"
            title="Abrir configuración"
          >
            <Settings size={24} />
          </button>

          <div className="top-pills">
            <button
              className="score-target-pill"
              onClick={() => setShowSettings((prev) => !prev)}
              aria-label={`Abrir configuración de puntos meta. Meta actual ${targetScore}`}
            >
              {targetScore} <span>›</span>
            </button>
            <div className="players-pill" aria-label={`${players.length} jugadores en la partida`}>
              <Users size={18} />
              <span>{players.length}</span>
            </div>
          </div>
        </header>

        {showSettings && (
          <section className="settings-panel">
            <div className="settings-card">
              <label htmlFor="target-score-input">
                Puntos meta
                <input
                  id="target-score-input"
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                  inputMode="numeric"
                />
              </label>
              <button className="apply-button" onClick={applyTarget}>
                Aplicar
              </button>
            </div>
          </section>
        )}

        <main className="board-grid">
          {players.map((player, index) => {
            const total = totals[index];
            const isLeader = leadingIndexes.includes(index);

            return (
              <section key={player.id} className={`player-card player-${index + 1}`}>
                <div className="player-header glass">
                  <div className="player-header-row">
                    <input
                      aria-label={`Nombre del jugador ${index + 1}`}
                      className="player-name-input"
                      value={player.name}
                      onChange={(e) => updatePlayerName(player.id, e.target.value)}
                      maxLength={18}
                    />
                    <div className="big-zero">{total}</div>
                  </div>
                  <button
                    className="add-round-button"
                    onClick={() => addPoints(player.id)}
                    aria-label={`Agregar puntos a ${player.name}`}
                    title={`Agregar puntos a ${player.name}`}
                  >
                    <Plus size={28} />
                  </button>
                </div>

                <div className="rounds-list">
                  {Array.from({ length: maxRounds }, (_, roundIndex) => {
                    const roundValue = player.rounds[roundIndex];
                    return (
                      <div key={`${player.id}-${roundIndex}`} className="round-row">
                        <span className="round-index">{roundIndex + 1}</span>
                        <span className="round-value">{roundValue ?? 0}</span>
                        {roundValue !== undefined ? (
                          <button
                            className="delete-round-button"
                            onClick={() => removeRound(player.id, roundIndex)}
                            aria-label={`Eliminar ronda ${roundIndex + 1} de ${player.name}`}
                            title={`Eliminar ronda ${roundIndex + 1} de ${player.name}`}
                          >
                            <X size={18} />
                          </button>
                        ) : (
                          <span className="delete-round-placeholder" />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="player-total-row">
                  <div className="player-total-main">{total}</div>
                  <div className="player-total-target">/{targetScore}</div>
                  {isLeader && (
                    <div className="leader-badge">
                      <Crown size={14} /> Liderando
                    </div>
                  )}
                </div>
              </section>
            );
          })}

          <div className="center-art" aria-hidden="true">
            <div className="glass-stack glass-stack-back">
              <Dice5 size={120} />
            </div>
            <div className="glass-stack glass-stack-front">
              <Dice5 size={120} />
            </div>
            <div className="liquid-ring" />
          </div>
        </main>

        <footer className="footer-bar">
          <button
            className="footer-icon-button"
            onClick={resetBoard}
            aria-label="Reiniciar tablero"
            title="Reiniciar tablero"
          >
            <RotateCcw size={34} />
          </button>

          <button className="restart-button" onClick={resetBoard}>
            RESTART
          </button>

          <button className="premium-button" aria-label="Funciones premium próximamente" title="Funciones premium próximamente">
            Premium
          </button>
        </footer>
      </div>

      {winnerName && (
        <div className="winner-modal-backdrop" role="presentation">
          <div className="winner-modal" role="dialog" aria-modal="true" aria-labelledby="winner-title">
            <div className="winner-icon-wrap">
              <Trophy size={48} />
            </div>
            <h2 id="winner-title">¡Ganó {winnerName}!</h2>
            <p>
              Llegó a {targetScore} puntos. Se reinicia el tablero a 0 y se mantienen los nombres.
            </p>
            <button className="apply-button winner-confirm-button" onClick={closeWinnerModal}>
              Nueva partida
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
