import { describe, expect, it } from 'vitest';
import { detectPips, getStableCount } from './dominoVision';

const makeScene = (centers, inverted = false) => {
  const width = 160;
  const height = 120;
  const background = inverted ? 25 : 235;
  const foreground = inverted ? 245 : 20;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    data.fill(background, index * 4, index * 4 + 3);
    data[index * 4 + 3] = 255;
  }
  for (const [centerX, centerY] of centers) {
    for (let y = centerY - 4; y <= centerY + 4; y += 1) {
      for (let x = centerX - 4; x <= centerX + 4; x += 1) {
        if ((x - centerX) ** 2 + (y - centerY) ** 2 <= 16) {
          data.fill(foreground, (y * width + x) * 4, (y * width + x) * 4 + 3);
        }
      }
    }
  }
  return { data, width, height };
};

describe('detectPips', () => {
  it('counts dark pips on a light surface', () => {
    expect(detectPips(makeScene([[30, 30], [80, 30], [130, 30], [55, 80], [105, 80]]))).toHaveLength(5);
  });

  it('counts light pips on a dark surface', () => {
    expect(detectPips(makeScene([[45, 35], [115, 35], [80, 85]], true))).toHaveLength(3);
  });

  it('rejects a large non-pip shape', () => {
    const scene = makeScene([]);
    for (let y = 20; y < 70; y += 1) {
      for (let x = 20; x < 90; x += 1) scene.data.fill(20, (y * scene.width + x) * 4, (y * scene.width + x) * 4 + 3);
    }
    expect(detectPips(scene)).toHaveLength(0);
  });
});

it('stabilizes a noisy count using the recent median', () => {
  let state = { history: [], count: 0 };
  for (const count of [8, 8, 19, 8, 8]) state = getStableCount(state.history, count);
  expect(state.count).toBe(8);
});
