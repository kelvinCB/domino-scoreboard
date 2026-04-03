import { describe, expect, it } from 'vitest';
import {
  addRoundWithCap,
  getLeadingIndexes,
  getTotals,
  parseStrictNonNegativeInteger,
  parseStrictPositiveInteger,
  removeRoundAtIndex,
  resetScoresKeepNames,
} from './gameLogic';

describe('gameLogic', () => {
  it('suma correctamente las rondas por jugador', () => {
    const totals = getTotals([
      { rounds: [10, 20, 30] },
      { rounds: [5, 5] },
      { rounds: [] },
    ]);

    expect(totals).toEqual([60, 10, 0]);
  });

  it('rechaza inputs inválidos y acepta enteros no negativos completos', () => {
    expect(parseStrictNonNegativeInteger('25')).toBe(25);
    expect(parseStrictNonNegativeInteger('001')).toBe(1);
    expect(parseStrictNonNegativeInteger('10abc')).toBeNull();
    expect(parseStrictNonNegativeInteger('1.5')).toBeNull();
    expect(parseStrictNonNegativeInteger('-1')).toBeNull();
  });

  it('acepta solo target enteros positivos completos', () => {
    expect(parseStrictPositiveInteger('200')).toBe(200);
    expect(parseStrictPositiveInteger('0')).toBeNull();
    expect(parseStrictPositiveInteger('8x')).toBeNull();
  });

  it('elimina la ronda correcta sin tocar las demás', () => {
    expect(removeRoundAtIndex([10, 20, 30], 1)).toEqual([10, 30]);
  });

  it('marca todos los líderes en empate y ninguno si todos están en cero', () => {
    expect(getLeadingIndexes([20, 35, 35, 10])).toEqual([1, 2]);
    expect(getLeadingIndexes([0, 0, 0, 0])).toEqual([]);
  });

  it('cappea los puntos al target y marca ganador sin pasarse', () => {
    const result = addRoundWithCap([30, 40], 50, 100);
    expect(result.appliedPoints).toBe(30);
    expect(result.total).toBe(100);
    expect(result.reachedTarget).toBe(true);
    expect(result.rounds).toEqual([30, 40, 30]);
  });

  it('reinicia los scores manteniendo los nombres', () => {
    const players = [
      { name: 'Kelvin', rounds: [10, 20] },
      { name: 'Leti', rounds: [40] },
    ];

    expect(resetScoresKeepNames(players)).toEqual([
      { name: 'Kelvin', rounds: [] },
      { name: 'Leti', rounds: [] },
    ]);
  });
});
