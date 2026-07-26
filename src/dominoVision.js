const DEFAULTS = {
  contrastThreshold: 52,
  minArea: 12,
  maxArea: 420,
  minDiameter: 8.5,
  maxDiameter: 30,
  minSurfaceCoverage: 0.58,
};

const rectSum = (integral, stride, left, top, right, bottom) =>
  integral[bottom * stride + right] - integral[top * stride + right]
  - integral[bottom * stride + left] + integral[top * stride + left];

const hasDominoFaceAround = (candidate, data, width, height, minimumCoverage) => {
  const innerRadius = Math.max(candidate.radius * 1.35, candidate.radius + 2);
  const outerRadius = Math.max(candidate.radius * 3.2, candidate.radius + 8);
  const left = Math.floor(candidate.x - outerRadius);
  const right = Math.ceil(candidate.x + outerRadius);
  const top = Math.floor(candidate.y - outerRadius);
  const bottom = Math.ceil(candidate.y + outerRadius);
  if (left < 0 || top < 0 || right >= width || bottom >= height) return false;

  let sampled = 0;
  let redSum = 0;
  let greenSum = 0;
  let blueSum = 0;
  let luminanceSum = 0;
  let luminanceSquaredSum = 0;
  const annulusIndexes = [];
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const distance = Math.hypot(x - candidate.x, y - candidate.y);
      if (distance < innerRadius || distance > outerRadius) continue;
      const pixelIndex = y * width + x;
      const offset = pixelIndex * 4;
      const red = data[offset];
      const green = data[offset + 1];
      const blue = data[offset + 2];
      sampled += 1;
      annulusIndexes.push(pixelIndex);
      redSum += red;
      greenSum += green;
      blueSum += blue;
      const luminance = (red + green + blue) / 3;
      luminanceSum += luminance;
      luminanceSquaredSum += luminance * luminance;
    }
  }

  if (!sampled) return false;
  const meanRed = redSum / sampled;
  const meanGreen = greenSum / sampled;
  const meanBlue = blueSum / sampled;
  const surfaceLuminance = luminanceSum / sampled;
  const variance = Math.max(0, luminanceSquaredSum / sampled - surfaceLuminance * surfaceLuminance);

  let supported = 0;
  for (const pixelIndex of annulusIndexes) {
    const offset = pixelIndex * 4;
    const colorDistance = Math.hypot(
      data[offset] - meanRed,
      data[offset + 1] - meanGreen,
      data[offset + 2] - meanBlue,
    );
    if (colorDistance <= 105) supported += 1;
  }

  let pipRed = 0;
  let pipGreen = 0;
  let pipBlue = 0;
  let pipSamples = 0;
  const coreRadius = Math.max(1, candidate.radius * 0.62);
  for (let y = Math.floor(candidate.y - coreRadius); y <= Math.ceil(candidate.y + coreRadius); y += 1) {
    for (let x = Math.floor(candidate.x - coreRadius); x <= Math.ceil(candidate.x + coreRadius); x += 1) {
      if (Math.hypot(x - candidate.x, y - candidate.y) > coreRadius) continue;
      const offset = (y * width + x) * 4;
      pipRed += data[offset];
      pipGreen += data[offset + 1];
      pipBlue += data[offset + 2];
      pipSamples += 1;
    }
  }
  const coreRed = pipRed / pipSamples;
  const coreGreen = pipGreen / pipSamples;
  const coreBlue = pipBlue / pipSamples;
  const coreLuminance = (coreRed + coreGreen + coreBlue) / 3;
  const coreChroma = Math.max(coreRed, coreGreen, coreBlue) - Math.min(coreRed, coreGreen, coreBlue);
  const contrast = candidate.polarity === 1
    ? surfaceLuminance - coreLuminance
    : coreLuminance - surfaceLuminance;
  const pipIsNeutralAndExtreme = coreChroma <= 58
    && (candidate.polarity === 1 ? coreLuminance <= 100 : coreLuminance >= 155);

  // Domino faces may be colored (the user's set is mottled red). What matters
  // is a dominant local face color surrounding a neutral, strongly contrasted
  // pip—not whether the face itself is black or white.
  return supported / sampled >= minimumCoverage
    && Math.sqrt(variance) <= 72
    && contrast >= 45
    && pipIsNeutralAndExtreme;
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
  const localRadius = Math.max(10, Math.min(14, Math.round(Math.min(width, height) / 28)));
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
  const deduplicated = candidates
    .sort((a, b) => b.area - a.area)
    .filter((candidate, index, sorted) =>
      !sorted.slice(0, index).some((accepted) =>
        Math.hypot(candidate.x - accepted.x, candidate.y - accepted.y)
          < 1.8 * Math.max(candidate.radius, accepted.radius),
      ),
    );

  // When several pips are visible, they form a spatially coherent domino
  // group. Remove isolated circular details elsewhere in the scene (such as
  // flowers, screw heads or UI dots) while preserving legitimate 1–2 pip shots.
  const grouped = deduplicated.length < 3
    ? deduplicated
    : deduplicated.filter((candidate) =>
      deduplicated.some((neighbor) =>
        neighbor !== candidate
        && Math.hypot(candidate.x - neighbor.x, candidate.y - neighbor.y)
          <= 9 * Math.max(candidate.radius, neighbor.radius),
      ),
    );

  return grouped.map(({ x, y, radius }) => ({ x, y, radius }));
}

const downsampleImageData = (imageData, scale) => {
  const width = Math.max(1, Math.round(imageData.width * scale));
  const height = Math.max(1, Math.round(imageData.height * scale));
  const data = new Uint8ClampedArray(width * height * 4);
  const sourceWidth = imageData.width;
  const sourceHeight = imageData.height;

  for (let y = 0; y < height; y += 1) {
    const sourceTop = Math.floor(y / scale);
    const sourceBottom = Math.min(sourceHeight, Math.max(sourceTop + 1, Math.ceil((y + 1) / scale)));
    for (let x = 0; x < width; x += 1) {
      const sourceLeft = Math.floor(x / scale);
      const sourceRight = Math.min(sourceWidth, Math.max(sourceLeft + 1, Math.ceil((x + 1) / scale)));
      let red = 0;
      let green = 0;
      let blue = 0;
      let samples = 0;
      for (let sourceY = sourceTop; sourceY < sourceBottom; sourceY += 1) {
        for (let sourceX = sourceLeft; sourceX < sourceRight; sourceX += 1) {
          const sourceOffset = (sourceY * sourceWidth + sourceX) * 4;
          red += imageData.data[sourceOffset];
          green += imageData.data[sourceOffset + 1];
          blue += imageData.data[sourceOffset + 2];
          samples += 1;
        }
      }
      const targetOffset = (y * width + x) * 4;
      data[targetOffset] = red / samples;
      data[targetOffset + 1] = green / samples;
      data[targetOffset + 2] = blue / samples;
      data[targetOffset + 3] = 255;
    }
  }
  return { data, width, height };
};

// Nearby pips can exceed the detector's safe size range. Analyze reduced
// versions too, then use the scale that finds the most plausible pips.
export function detectPipsMultiScale(imageData, scales = [1, 0.65, 0.45, 0.35]) {
  let best = [];
  for (const scale of scales) {
    const scaledImage = scale === 1 ? imageData : downsampleImageData(imageData, scale);
    const detected = detectPips(scaledImage).map((pip) => ({
      x: pip.x / scale,
      y: pip.y / scale,
      radius: pip.radius / scale,
    }));
    if (detected.length > best.length) best = detected;
  }
  return best;
}

export function getStableCount(history, nextCount, maxSamples = 7) {
  const nextHistory = [...history, nextCount].slice(-maxSamples);
  const sorted = [...nextHistory].sort((a, b) => a - b);
  return { history: nextHistory, count: sorted[Math.floor(sorted.length / 2)] };
}
