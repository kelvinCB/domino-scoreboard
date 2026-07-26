const DEFAULTS = {
  contrastThreshold: 52,
  minArea: 12,
  maxArea: 420,
  minDiameter: 5,
  maxDiameter: 28,
  minSurfaceCoverage: 0.7,
};

const rectSum = (integral, stride, left, top, right, bottom) =>
  integral[bottom * stride + right] - integral[top * stride + right]
  - integral[bottom * stride + left] + integral[top * stride + left];

const isDominoSurface = (data, pixelIndex, polarity) => {
  const offset = pixelIndex * 4;
  const red = data[offset];
  const green = data[offset + 1];
  const blue = data[offset + 2];
  const brightness = (red + green + blue) / 3;
  const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
  return polarity === 1
    ? brightness >= 130 && chroma <= 62
    : brightness <= 92 && chroma <= 48;
};

const hasDominoFaceAround = (candidate, data, width, height, minimumCoverage) => {
  const innerRadius = Math.max(candidate.radius * 1.35, candidate.radius + 2);
  const outerRadius = Math.max(candidate.radius * 3.2, candidate.radius + 8);
  const left = Math.floor(candidate.x - outerRadius);
  const right = Math.ceil(candidate.x + outerRadius);
  const top = Math.floor(candidate.y - outerRadius);
  const bottom = Math.ceil(candidate.y + outerRadius);
  if (left < 0 || top < 0 || right >= width || bottom >= height) return false;

  let supported = 0;
  let sampled = 0;
  let luminanceSum = 0;
  let luminanceSquaredSum = 0;
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const distance = Math.hypot(x - candidate.x, y - candidate.y);
      if (distance < innerRadius || distance > outerRadius) continue;
      const pixelIndex = y * width + x;
      sampled += 1;
      if (isDominoSurface(data, pixelIndex, candidate.polarity)) supported += 1;
      const offset = pixelIndex * 4;
      const luminance = (data[offset] + data[offset + 1] + data[offset + 2]) / 3;
      luminanceSum += luminance;
      luminanceSquaredSum += luminance * luminance;
    }
  }

  if (!sampled || supported / sampled < minimumCoverage) return false;
  const mean = luminanceSum / sampled;
  const variance = Math.max(0, luminanceSquaredSum / sampled - mean * mean);
  // A real domino face is locally uniform; wood grain, reflections and edges
  // produce a much noisier annulus even when their center is circular.
  return Math.sqrt(variance) <= 38;
};

// Finds compact circular blobs only when they sit well inside a uniform,
// neutral domino face. Both dark-on-light and light-on-dark sets are supported.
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
  const localRadius = Math.max(6, Math.min(14, Math.round(Math.min(width, height) / 28)));
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const left = Math.max(0, x - localRadius);
      const top = Math.max(0, y - localRadius);
      const right = Math.min(width, x + localRadius + 1);
      const bottom = Math.min(height, y + localRadius + 1);
      const mean = rectSum(integral, stride, left, top, right, bottom) / ((right - left) * (bottom - top));
      const value = gray[y * width + x];
      if (Math.abs(value - mean) >= settings.contrastThreshold) binary[y * width + x] = value < mean ? 1 : 2;
    }
  }

  const visited = new Uint8Array(size);
  const queue = new Int32Array(size);
  const candidates = [];
  for (let start = 0; start < size; start += 1) {
    const polarity = binary[start];
    if (!polarity || visited[start]) continue;
    let head = 0;
    let tail = 1;
    let area = 0;
    let perimeter = 0;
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
      area += 1;
      sumX += x;
      sumY += y;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      let exposedSides = 0;
      for (const neighbor of [index - 1, index + 1, index - width, index + width]) {
        const connected = neighbor >= 0 && neighbor < size
          && binary[neighbor] === polarity && Math.abs((neighbor % width) - x) <= 1;
        if (!connected) {
          exposedSides += 1;
        } else if (!visited[neighbor]) {
          visited[neighbor] = 1;
          queue[tail++] = neighbor;
        }
      }
      perimeter += exposedSides;
    }

    const blobWidth = maxX - minX + 1;
    const blobHeight = maxY - minY + 1;
    const diameter = Math.max(blobWidth, blobHeight);
    const aspect = blobWidth / blobHeight;
    const fill = area / (blobWidth * blobHeight);
    const circularity = perimeter ? (4 * Math.PI * area) / (perimeter * perimeter) : 0;
    const candidate = {
      x: sumX / area,
      y: sumY / area,
      radius: diameter / 2,
      polarity,
      area,
    };
    if (area >= settings.minArea && area <= settings.maxArea
      && diameter >= settings.minDiameter && diameter <= settings.maxDiameter
      && aspect >= 0.68 && aspect <= 1.48
      && fill >= 0.42 && fill <= 0.88
      && circularity >= 0.48
      && hasDominoFaceAround(candidate, data, width, height, settings.minSurfaceCoverage)) {
      candidates.push(candidate);
    }
  }

  // Strong non-maximum suppression removes threshold halos and fragmented
  // re-detections without merging legitimately spaced domino pips.
  return candidates
    .sort((a, b) => b.area - a.area)
    .filter((candidate, index, sorted) =>
      !sorted.slice(0, index).some((accepted) =>
        Math.hypot(candidate.x - accepted.x, candidate.y - accepted.y)
          < 1.8 * Math.max(candidate.radius, accepted.radius),
      ),
    )
    .map(({ x, y, radius }) => ({ x, y, radius }));
}

export function getStableCount(history, nextCount, maxSamples = 7) {
  const nextHistory = [...history, nextCount].slice(-maxSamples);
  const sorted = [...nextHistory].sort((a, b) => a - b);
  return { history: nextHistory, count: sorted[Math.floor(sorted.length / 2)] };
}
