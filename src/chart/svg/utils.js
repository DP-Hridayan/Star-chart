function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function calculateNiceScale(maxValue, targetIntervals = 4) {
  if (maxValue <= 0) {
    return { max: 100, step: 25, ticks: [0, 25, 50, 75, 100] };
  }

  const paddedMax = maxValue * 1.08;
  const rawStep = paddedMax / targetIntervals;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;

  const niceFactors = [1, 1.5, 2, 2.5, 4, 5, 8, 10];
  const factor = niceFactors.find((f) => f >= normalized) || 10;
  let step = factor * magnitude;

  if (step < 1) {
    step = 1;
  } else if (!Number.isInteger(step)) {
    step = Math.ceil(step);
  }

  const intervals = Math.ceil(paddedMax / step);
  const max = step * intervals;
  const ticks = Array.from({ length: intervals + 1 }, (_, i) => i * step);

  return { max, step, ticks };
}

function formatYAxisValue(value) {
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    const thousands = value / 1_000;
    return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}K`;
  }
  return String(value);
}

/**
 * Computes Fritsch–Carlson monotone cubic Hermite spline segments
 * converted to SVG cubic Bézier control points.
 * Prevents both overshoot and the horizontal-tangent "staircase" wave.
 */
function computeMonotoneSegments(xCoords, yCoords) {
  const n = xCoords.length;
  if (n <= 1) return [];

  const dx = [];
  const slopes = [];
  for (let i = 0; i < n - 1; i++) {
    const d = xCoords[i + 1] - xCoords[i];
    dx.push(d);
    slopes.push(d === 0 ? 0 : (yCoords[i + 1] - yCoords[i]) / d);
  }

  const tangents = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const a = tangents[i] / slopes[i];
    const b = tangents[i + 1] / slopes[i];
    const sumSq = a * a + b * b;
    if (sumSq > 9) {
      const tau = 3 / Math.sqrt(sumSq);
      tangents[i] = tau * a * slopes[i];
      tangents[i + 1] = tau * b * slopes[i];
    }
  }

  const segments = [];
  for (let i = 0; i < n - 1; i++) {
    const thirdDx = dx[i] / 3;
    segments.push({
      x0: xCoords[i],
      y0: yCoords[i],
      cp1x: xCoords[i] + thirdDx,
      cp1y: yCoords[i] + tangents[i] * thirdDx,
      cp2x: xCoords[i + 1] - thirdDx,
      cp2y: yCoords[i + 1] - tangents[i + 1] * thirdDx,
      x1: xCoords[i + 1],
      y1: yCoords[i + 1],
    });
  }

  return segments;
}

function segmentsToPath(xCoords, yCoords, segments) {
  if (!xCoords.length) return '';
  if (xCoords.length === 1) {
    return `M ${xCoords[0].toFixed(1)} ${yCoords[0].toFixed(1)}`;
  }

  const parts = [`M ${xCoords[0].toFixed(1)} ${yCoords[0].toFixed(1)}`];
  for (const s of segments) {
    parts.push(
      `C ${s.cp1x.toFixed(1)} ${s.cp1y.toFixed(1)} ${s.cp2x.toFixed(1)} ${s.cp2y.toFixed(1)} ${s.x1.toFixed(1)} ${s.y1.toFixed(1)}`
    );
  }
  return parts.join(' ');
}

function evalCubic(p0, p1, p2, p3, u) {
  const mt = 1 - u;
  return mt * mt * mt * p0 + 3 * mt * mt * u * p1 + 3 * mt * u * u * p2 + u * u * u * p3;
}

/**
 * Finds the exact X coordinate on a monotonic SVG cubic segment where y === targetY.
 * (SVG Y decreases as cumulative star count increases.)
 */
function findXForYOnSegment(seg, targetY) {
  if (seg.y0 === seg.y1) return seg.x0;
  let low = 0;
  let high = 1;
  const descendingY = seg.y1 < seg.y0;

  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    const y = evalCubic(seg.y0, seg.cp1y, seg.cp2y, seg.y1, mid);
    if ((descendingY && y > targetY) || (!descendingY && y < targetY)) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const u = (low + high) / 2;
  return evalCubic(seg.x0, seg.cp1x, seg.cp2x, seg.x1, u);
}

module.exports = {
  escapeXml,
  calculateNiceScale,
  formatYAxisValue,
  computeMonotoneSegments,
  segmentsToPath,
  findXForYOnSegment,
};
