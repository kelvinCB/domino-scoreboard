import { describe, expect, it } from 'vitest';
import { detectPips, detectPipsMultiScale, getStableCount } from './dominoVision';

const createImage = (width = 200, height = 140, color = [122, 76, 42]) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    data.set([...color, 255], index * 4);
  }
  return { data, width, height };
};

const paintCircle = (image, centerX, centerY, radius, color) => {
  for (let y = centerY - radius; y <= centerY + radius; y += 1) {
    for (let x = centerX - radius; x <= centerX + radius; x += 1) {
      if ((x - centerX) ** 2 + (y - centerY) ** 2 <= radius ** 2) {
        image.data.set([...color, 255], (y * image.width + x) * 4);
      }
    }
  }
};

const paintRect = (image, left, top, right, bottom, color) => {
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) image.data.set([...color, 255], (y * image.width + x) * 4);
  }
};

const makeDominoScene = ({ inverted = false, colored = false, centers = [] } = {}) => {
  const image = createImage();
  const face = colored ? [178, 48, 38] : inverted ? [30, 30, 32] : [232, 230, 224];
  const pip = inverted ? [242, 242, 238] : [22, 22, 24];
  paintRect(image, 15, 15, 185, 125, face);
  if (colored) {
    for (let y = 20; y < 120; y += 9) {
      for (let x = 20; x < 180; x += 13) paintCircle(image, x, y, 2, [105, 44, 48]);
    }
  }
  centers.forEach(([x, y]) => paintCircle(image, x, y, 7, pip));
  return image;
};

describe('detectPips', () => {
  it('counts dark pips surrounded by a light domino face', () => {
    const centers = [[45, 40], [100, 40], [155, 40], [72, 92], [128, 92]];
    expect(detectPips(makeDominoScene({ centers }))).toHaveLength(5);
  });

  it('counts light pips surrounded by a dark domino face', () => {
    const centers = [[55, 45], [145, 45], [100, 92]];
    expect(detectPips(makeDominoScene({ inverted: true, centers }))).toHaveLength(3);
  });

  it('counts neutral light pips on a mottled red domino face', () => {
    const centers = [[45, 40], [100, 40], [155, 40], [72, 92], [128, 92]];
    const scene = makeDominoScene({ inverted: true, colored: true, centers });
    paintCircle(scene, 193, 132, 7, [245, 245, 240]);
    expect(detectPips(scene)).toHaveLength(5);
  });

  it('rejects circular table details without a neutral domino surface', () => {
    const scene = createImage();
    [[35, 30], [75, 65], [125, 35], [165, 90]].forEach(([x, y]) =>
      paintCircle(scene, x, y, 5, [35, 25, 18]));
    expect(detectPips(scene)).toHaveLength(0);
  });

  it('rejects edge details and reflection spots', () => {
    const scene = makeDominoScene({ centers: [[70, 65], [130, 65]] });
    paintCircle(scene, 16, 70, 5, [20, 20, 20]);
    paintCircle(scene, 100, 20, 5, [255, 255, 255]);
    expect(detectPips(scene)).toHaveLength(2);
  });

  it('rejects long divider and domino-edge shapes', () => {
    const scene = makeDominoScene();
    paintRect(scene, 25, 67, 175, 72, [30, 30, 30]);
    paintRect(scene, 176, 20, 181, 120, [30, 30, 30]);
    expect(detectPips(scene)).toHaveLength(0);
  });

  it('uses a reduced scale when nearby pips are too large at full size', () => {
    const scene = createImage(400, 280);
    paintRect(scene, 30, 30, 370, 250, [178, 48, 38]);
    const centers = [[90, 90], [200, 90], [310, 90], [145, 190], [255, 190]];
    centers.forEach(([x, y]) => paintCircle(scene, x, y, 20, [242, 242, 238]));
    expect(detectPips(scene)).toHaveLength(0);
    expect(detectPipsMultiScale(scene)).toHaveLength(5);
  });
});

it('stabilizes transient overcounts with a seven-frame median', () => {
  let state = { history: [], count: 0 };
  for (const count of [8, 8, 59, 8, 17, 8, 8]) state = getStableCount(state.history, count);
  expect(state.count).toBe(8);
});
