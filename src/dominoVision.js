const DEFAULTS = { contrastThreshold: 48, minArea: 10, maxArea: 650, minDiameter: 4, maxDiameter: 34 };

const rectSum = (integral, stride, left, top, right, bottom) =>
  integral[bottom * stride + right] - integral[top * stride + right]
  - integral[bottom * stride + left] + integral[top * stride + left];

// Finds compact, circular, locally contrasted blobs. Both black-on-white and
// white-on-black dominoes are supported and no image leaves the browser.
export function detectPips(imageData, options = {}) {
  const settings = { ...DEFAULTS, ...options };
  const { data, width, height } = imageData;
  if (!data || width < 3 || height < 3) return [];

  const size = width * height;
  const gray = new Uint8Array(size);
  const stride = width + 1;
  const integral = new Uint32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const value = Math.round(data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114);
      gray[y * width + x] = value;
      rowSum += value;
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + rowSum;
    }
  }

  const binary = new Uint8Array(size);
  const radius = Math.max(5, Math.min(14, Math.round(Math.min(width, height) / 28)));
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const left = Math.max(0, x - radius);
      const top = Math.max(0, y - radius);
      const right = Math.min(width, x + radius + 1);
      const bottom = Math.min(height, y + radius + 1);
      const mean = rectSum(integral, stride, left, top, right, bottom) / ((right - left) * (bottom - top));
      const value = gray[y * width + x];
      if (Math.abs(value - mean) >= settings.contrastThreshold) binary[y * width + x] = value < mean ? 1 : 2;
    }
  }

  const visited = new Uint8Array(size);
  const queue = new Int32Array(size);
  const pips = [];
  for (let start = 0; start < size; start += 1) {
    const polarity = binary[start];
    if (!polarity || visited[start]) continue;
    let head = 0;
    let tail = 1;
    let area = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;
    queue[0] = start;
    visited[start] = 1;
    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const y = Math.floor(index / width);
      area += 1; sumX += x; sumY += y;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      for (const neighbor of [index - 1, index + 1, index - width, index + width]) {
        if (neighbor >= 0 && neighbor < size && !visited[neighbor]
          && binary[neighbor] === polarity && Math.abs((neighbor % width) - x) <= 1) {
          visited[neighbor] = 1;
          queue[tail++] = neighbor;
        }
      }
    }
    const blobWidth = maxX - minX + 1;
    const blobHeight = maxY - minY + 1;
    const diameter = Math.max(blobWidth, blobHeight);
    const aspect = blobWidth / blobHeight;
    const fill = area / (blobWidth * blobHeight);
    if (area >= settings.minArea && area <= settings.maxArea
      && diameter >= settings.minDiameter && diameter <= settings.maxDiameter
      && aspect >= 0.55 && aspect <= 1.8 && fill >= 0.28 && fill <= 0.92) {
      pips.push({ x: sumX / area, y: sumY / area, radius: diameter / 2 });
    }
  }
  // Local thresholding can create a second, opposite-polarity halo around one
  // physical pip. Collapse candidates with the same center before counting.
  return pips
    .sort((a, b) => b.radius - a.radius)
    .filter((candidate, index, candidates) =>
      !candidates.slice(0, index).some((accepted) =>
        Math.hypot(candidate.x - accepted.x, candidate.y - accepted.y)
          < Math.max(candidate.radius, accepted.radius),
      ),
    );
}

export function getStableCount(history, nextCount, maxSamples = 5) {
  const nextHistory = [...history, nextCount].slice(-maxSamples);
  const sorted = [...nextHistory].sort((a, b) => a - b);
  return { history: nextHistory, count: sorted[Math.floor(sorted.length / 2)] };
}
