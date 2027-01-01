const { getTheme } = require('./theme');
const {
  escapeXml,
  calculateNiceScale,
  formatYAxisValue,
  computeMonotoneSegments,
  segmentsToPath,
  findXForYOnSegment,
} = require('./utils');
const { aggregateIntoBuckets, parseUtcDate } = require('../bucketing');
const { extractMilestones } = require('../milestones');

const SVG_WIDTH = 800;
const SVG_HEIGHT = 400;
const PADDING_LEFT = 56;
const PADDING_RIGHT = 32;
const PADDING_TOP = 80;
const PADDING_BOTTOM = 58;
const CHART_WIDTH = SVG_WIDTH - PADDING_LEFT - PADDING_RIGHT;
const CHART_HEIGHT = SVG_HEIGHT - PADDING_TOP - PADDING_BOTTOM;
const HEADER_PADDING_X = 24;
const FONT_FAMILY = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MIN_X_TICK_GAP = 78;

function formatMonthYear(dateObj, shortYear = true) {
  const month = MONTH_NAMES[dateObj.getUTCMonth()];
  const year = shortYear ? `'${String(dateObj.getUTCFullYear()).slice(-2)}` : dateObj.getUTCFullYear();
  return `${month} ${year}`;
}

function formatMonthDay(dateObj) {
  return `${MONTH_NAMES[dateObj.getUTCMonth()]} ${dateObj.getUTCDate()}`;
}

function formatDateRange(firstDateStr, lastDateStr) {
  if (!firstDateStr || !lastDateStr) return '';
  const start = parseUtcDate(firstDateStr);
  const end = parseUtcDate(lastDateStr);
  const spanDays = Math.round((end - start) / 86400000);
  if (spanDays < 1) return `${formatMonthDay(end)}, ${end.getUTCFullYear()}`;
  if (spanDays < 120) {
    return `${formatMonthDay(start)} – ${formatMonthDay(end)}, ${end.getUTCFullYear()}`;
  }
  return `${formatMonthYear(start, false)} – ${formatMonthYear(end, false)}`;
}

function generateEmptyStateSvg(theme, repoLabel) {
  const safeRepo = escapeXml(repoLabel);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_WIDTH}" height="${SVG_HEIGHT}" viewBox="0 0 ${SVG_WIDTH} ${SVG_HEIGHT}" role="img" aria-label="No star data found for ${safeRepo}">
  <title>No star data found for ${safeRepo}</title>
  <rect x="0.5" y="0.5" width="${SVG_WIDTH - 1}" height="${SVG_HEIGHT - 1}" rx="11.5" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1"/>
  <text x="${SVG_WIDTH / 2}" y="${SVG_HEIGHT / 2}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="14" fill="${theme.axisText}">No star data found for ${safeRepo}</text>
</svg>`;
}

function generateSvgStart(repoLabel, totalStars) {
  const safeRepo = escapeXml(repoLabel);
  const label = `${safeRepo} star history (${totalStars.toLocaleString()} stars)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_WIDTH}" height="${SVG_HEIGHT}" viewBox="0 0 ${SVG_WIDTH} ${SVG_HEIGHT}" role="img" aria-label="${label}">\n<title>${label}</title>`;
}

function generateSvgStyles(theme, pathLength) {
  return `<style>
  .ax{font:11px ${FONT_FAMILY};fill:${theme.axisText}}
  .ax-title{font:600 11px ${FONT_FAMILY};fill:${theme.mutedText};letter-spacing:0.03em}
  .ti{font:700 15px ${FONT_FAMILY};fill:${theme.titleText}}
  .st{font:700 17px ${FONT_FAMILY};fill:${theme.titleText}}
  .sub{font:11.5px ${FONT_FAMILY};fill:${theme.mutedText}}
  .delta{font:600 11.5px ${FONT_FAMILY};fill:${theme.accentText}}
  .ms{font:600 10px ${FONT_FAMILY};fill:${theme.pillText}}
  #ln{stroke-dasharray:${pathLength};stroke-dashoffset:${pathLength};animation:draw 1.4s cubic-bezier(.22,1,.36,1) forwards}
  @keyframes draw{to{stroke-dashoffset:0}}
  @media (prefers-reduced-motion:reduce){#ln{animation:none;stroke-dashoffset:0}}
</style>`;
}

function generateSvgDefs(theme) {
  return `<defs>
  <linearGradient id="gr" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="${theme.gradTop}" stop-opacity="0.24"/>
    <stop offset="100%" stop-color="${theme.gradBot}" stop-opacity="0"/>
  </linearGradient>
  <clipPath id="cpArea"><rect x="${PADDING_LEFT}" y="${PADDING_TOP}" width="${CHART_WIDTH}" height="${CHART_HEIGHT}"/></clipPath>
  <clipPath id="cpLine"><rect x="${PADDING_LEFT - 4}" y="${PADDING_TOP - 6}" width="${CHART_WIDTH + 8}" height="${CHART_HEIGHT + 12}"/></clipPath>
</defs>`;
}

function generateBackground(theme) {
  return `<rect x="0.5" y="0.5" width="${SVG_WIDTH - 1}" height="${SVG_HEIGHT - 1}" rx="11.5" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1"/>`;
}

function generateHeader(theme, repoLabel, totalStars, firstDate, lastDate, delta30d) {
  const safeRepo = escapeXml(repoLabel);
  const dateRange = formatDateRange(firstDate, lastDate);
  const subtitle = dateRange ? `Star History · ${dateRange}` : 'Star History';
  const deltaText = delta30d !== null && delta30d > 0
    ? `+${delta30d.toLocaleString()} last 30d`
    : lastDate
      ? `Updated ${formatMonthDay(parseUtcDate(lastDate))}`
      : '';

  const parts = [
    `<text x="${HEADER_PADDING_X}" y="33" class="ti">${safeRepo}</text>`,
    `<text x="${HEADER_PADDING_X}" y="52" class="sub">${escapeXml(subtitle)}</text>`,
    `<text x="${SVG_WIDTH - HEADER_PADDING_X}" y="34" text-anchor="end" class="st">&#9733; ${totalStars.toLocaleString()}</text>`,
  ];
  if (deltaText) {
    const cls = delta30d !== null && delta30d > 0 ? 'delta' : 'sub';
    parts.push(`<text x="${SVG_WIDTH - HEADER_PADDING_X}" y="52" text-anchor="end" class="${cls}">${escapeXml(deltaText)}</text>`);
  }
  return parts.join('\n');
}

function addUtcMonths(year, month, offsetMonths) {
  return Date.UTC(year, month + offsetMonths, 1);
}

function generateAlignedMonthTicks(minTime, maxTime, stepMonths) {
  const startDate = new Date(minTime);
  const startYear = startDate.getUTCFullYear();
  const startMonth = startDate.getUTCMonth();
  const firstAlignedMonth = Math.floor(startMonth / stepMonths) * stepMonths + stepMonths;

  const ticks = [];
  for (let offset = firstAlignedMonth; ; offset += stepMonths) {
    const ts = addUtcMonths(startYear, 0, offset);
    if (ts >= maxTime) break;
    if (ts > minTime) {
      ticks.push(ts);
    }
  }
  return ticks;
}

function buildCalendarXTicks(minTime, maxTime) {
  const timeRange = maxTime - minTime;
  if (timeRange <= 0) {
    const d = new Date(minTime);
    return {
      majorTicks: [{ x: PADDING_LEFT + CHART_WIDTH / 2, label: `${formatMonthDay(d)}, ${d.getUTCFullYear()}`, anchor: 'middle', verticalGuide: false }],
      minorTicks: [],
      axisTitle: 'Date',
    };
  }

  const startDate = new Date(minTime);
  const endDate = new Date(maxTime);
  const spanDays = timeRange / 86400000;
  const sameYear = startDate.getUTCFullYear() === endDate.getUTCFullYear();
  const axisTitle = sameYear ? `Date (${endDate.getUTCFullYear()})` : 'Date';

  let majorTimestamps;
  let minorTimestamps = [];
  let formatTick;

  if (spanDays >= 180) {
    formatTick = (d) => formatMonthYear(d, false);
    let majorStepMonths;
    let minorStepMonths;

    if (spanDays < 550) {
      majorStepMonths = 3;
      minorStepMonths = 1;
    } else if (spanDays < 1400) {
      majorStepMonths = 6;
      minorStepMonths = 3;
    } else if (spanDays < 2600) {
      majorStepMonths = 12;
      minorStepMonths = 6;
    } else {
      majorStepMonths = Math.max(24, Math.ceil((spanDays / 365.25) / 5) * 12);
      minorStepMonths = majorStepMonths / 2;
    }

    majorTimestamps = [minTime, ...generateAlignedMonthTicks(minTime, maxTime, majorStepMonths), maxTime];
    minorTimestamps = generateAlignedMonthTicks(minTime, maxTime, minorStepMonths);
  } else {
    formatTick = formatMonthDay;
    const tickCount = spanDays < 7 ? 2 : spanDays < 25 ? 4 : 5;
    majorTimestamps = Array.from({ length: tickCount }, (_, i) => minTime + (timeRange * i) / (tickCount - 1));
    for (let i = 0; i < majorTimestamps.length - 1; i++) {
      minorTimestamps.push((majorTimestamps[i] + majorTimestamps[i + 1]) / 2);
    }
  }

  const majorTicks = [];
  for (let i = 0; i < majorTimestamps.length; i++) {
    const ts = majorTimestamps[i];
    const x = PADDING_LEFT + ((ts - minTime) / timeRange) * CHART_WIDTH;
    const isFirst = i === 0;
    const isLast = i === majorTimestamps.length - 1;
    const anchor = isFirst ? 'start' : isLast ? 'end' : 'middle';
    const d = new Date(ts);
    const label = formatTick(d);
    const verticalGuide = !isFirst && !isLast && spanDays >= 180 && d.getUTCMonth() === 0;

    if (!isFirst && !isLast) {
      const prevX = majorTicks[majorTicks.length - 1].x;
      if (x - prevX < MIN_X_TICK_GAP || (PADDING_LEFT + CHART_WIDTH) - x < MIN_X_TICK_GAP) {
        continue;
      }
    }
    majorTicks.push({ x, label, anchor, verticalGuide });
  }

  if (majorTicks.length === 2 && majorTicks[1].label === majorTicks[0].label) {
    majorTicks[0].label = formatMonthDay(startDate);
    majorTicks[1].label = formatMonthDay(endDate);
  }

  const minorTicks = minorTimestamps
    .map((ts) => PADDING_LEFT + ((ts - minTime) / timeRange) * CHART_WIDTH)
    .filter((mx) => majorTicks.every((mt) => Math.abs(mt.x - mx) >= 14));

  return { majorTicks, minorTicks, axisTitle };
}

function generateGridAndAxes(theme, yTicks, xAxis, calculateYCoordinate) {
  const elements = [];
  const baselineY = PADDING_TOP + CHART_HEIGHT;

  for (const tick of xAxis.majorTicks) {
    if (tick.verticalGuide) {
      const xCoord = tick.x.toFixed(1);
      elements.push(
        `<line x1="${xCoord}" y1="${PADDING_TOP}" x2="${xCoord}" y2="${baselineY}" stroke="${theme.grid}" stroke-width="1" stroke-dasharray="3 3" opacity="0.7"/>`
      );
    }
  }

  for (const value of yTicks) {
    const yCoord = calculateYCoordinate(value).toFixed(1);
    if (value !== 0) {
      elements.push(
        `<line x1="${PADDING_LEFT}" y1="${yCoord}" x2="${PADDING_LEFT + CHART_WIDTH}" y2="${yCoord}" stroke="${theme.grid}" stroke-width="1" stroke-dasharray="3 3"/>`
      );
    }
    elements.push(
      `<text x="${PADDING_LEFT - 10}" y="${(calculateYCoordinate(value) + 4).toFixed(1)}" text-anchor="end" class="ax">${formatYAxisValue(value)}</text>`
    );
  }

  elements.push(
    `<line x1="${PADDING_LEFT}" y1="${baselineY}" x2="${PADDING_LEFT + CHART_WIDTH}" y2="${baselineY}" stroke="${theme.axis}" stroke-width="1.2"/>`
  );

  for (const mx of xAxis.minorTicks) {
    const xCoord = mx.toFixed(1);
    elements.push(
      `<line x1="${xCoord}" y1="${baselineY}" x2="${xCoord}" y2="${baselineY + 3}" stroke="${theme.axis}" stroke-width="1"/>`
    );
  }

  for (const tick of xAxis.majorTicks) {
    const xCoord = tick.x.toFixed(1);
    elements.push(
      `<line x1="${xCoord}" y1="${baselineY}" x2="${xCoord}" y2="${baselineY + 6}" stroke="${theme.axis}" stroke-width="1.2"/>`
    );
    elements.push(
      `<text x="${xCoord}" y="${baselineY + 20}" text-anchor="${tick.anchor}" class="ax">${escapeXml(tick.label)}</text>`
    );
  }

  elements.push(
    `<text x="${(PADDING_LEFT + CHART_WIDTH / 2).toFixed(1)}" y="${baselineY + 41}" text-anchor="middle" class="ax-title">${escapeXml(xAxis.axisTitle)}</text>`
  );

  return elements.join('\n');
}

function generateChartPaths(theme, areaPath, linePath, endX, endY) {
  const ex = endX.toFixed(1);
  const ey = endY.toFixed(1);
  return [
    `<path d="${areaPath}" fill="url(#gr)" clip-path="url(#cpArea)"/>`,
    `<path id="ln" d="${linePath}" fill="none" stroke="${theme.line}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" clip-path="url(#cpLine)"/>`,
    `<circle cx="${ex}" cy="${ey}" r="8" fill="${theme.dot}" fill-opacity="${theme.dotHaloOpacity}"/>`,
    `<circle cx="${ex}" cy="${ey}" r="4.5" fill="${theme.dot}" stroke="${theme.bg}" stroke-width="2"/>`,
  ].join('\n');
}

function rectsOverlap(a, b, pad = 4) {
  return !(
    a.x + a.w + pad < b.x ||
    b.x + b.w + pad < a.x ||
    a.y + a.h + pad < b.y ||
    b.y + b.h + pad < a.y
  );
}

function generateMilestoneMarkers(theme, milestones, segments, xCoords, yCoords, calculateYCoordinate, endX, endY) {
  const elements = [];
  const placedRects = [];
  const pillHeight = 18;
  const chartMinX = PADDING_LEFT + 2;
  const chartMaxX = PADDING_LEFT + CHART_WIDTH - 2;
  const chartMinY = PADDING_TOP + 2;
  const chartMaxY = PADDING_TOP + CHART_HEIGHT - 6;

  for (let idx = 0; idx < milestones.length; idx++) {
    const { index, threshold, label } = milestones[idx];
    const targetY = calculateYCoordinate(threshold);

    let markerX;
    let markerY = targetY;
    if (index === 0 || segments.length === 0) {
      markerX = xCoords[index];
      markerY = yCoords[index];
    } else {
      const seg = segments[index - 1];
      markerX = findXForYOnSegment(seg, targetY);
    }

    // Avoid colliding directly with the live endpoint dot
    if (Math.hypot(endX - markerX, endY - markerY) < 16) {
      continue;
    }

    const pillWidth = Math.max(38, Math.round(label.length * 6.4 + 14));
    const preferAbove = idx % 2 === 0;
    const isNearRightEdge = markerX > PADDING_LEFT + CHART_WIDTH - 76;

    const candidateAbove = () => {
      const offsetX = isNearRightEdge ? markerX - pillWidth - 4 : markerX - pillWidth / 2;
      const x = Math.max(chartMinX, Math.min(offsetX, chartMaxX - pillWidth));
      const y = Math.max(chartMinY, markerY - pillHeight - 10);
      return { x, y, w: pillWidth, h: pillHeight };
    };

    const candidateBelow = () => {
      const x = Math.max(chartMinX, Math.min(markerX - pillWidth / 2, chartMaxX - pillWidth));
      const y = Math.min(chartMaxY - pillHeight, markerY + 12);
      return { x, y, w: pillWidth, h: pillHeight };
    };

    let rect = preferAbove ? candidateAbove() : candidateBelow();
    const altRect = preferAbove ? candidateBelow() : candidateAbove();

    if (placedRects.some((r) => rectsOverlap(rect, r))) {
      if (!placedRects.some((r) => rectsOverlap(altRect, r))) {
        rect = altRect;
      }
    }

    // Also keep clear of endpoint halo
    const endRect = { x: endX - 10, y: endY - 10, w: 20, h: 20 };
    if (rectsOverlap(rect, endRect, 2)) {
      rect = candidateAbove();
      rect.x = Math.min(rect.x, endX - rect.w - 14);
    }

    placedRects.push(rect);

    const mx = markerX.toFixed(1);
    const my = markerY.toFixed(1);
    const textX = (rect.x + rect.w / 2).toFixed(1);
    const textY = (rect.y + 12.5).toFixed(1);

    elements.push(`<circle cx="${mx}" cy="${my}" r="3.8" fill="${theme.dot}" stroke="${theme.bg}" stroke-width="1.8"/>`);
    elements.push(`<rect x="${rect.x.toFixed(1)}" y="${rect.y.toFixed(1)}" width="${rect.w}" height="${rect.h}" rx="9" fill="${theme.pillBg}" stroke="${theme.pillBorder}" stroke-width="0.9"/>`);
    elements.push(`<text x="${textX}" y="${textY}" text-anchor="middle" class="ms">${escapeXml(label)}</text>`);
  }

  return elements.join('\n');
}

function calculatePathLength(xCoordinates, yCoordinates) {
  let pathLength = 60;
  for (let i = 1; i < xCoordinates.length; i++) {
    pathLength += Math.hypot(xCoordinates[i] - xCoordinates[i - 1], yCoordinates[i] - yCoordinates[i - 1]);
  }
  return Math.ceil(pathLength * 1.15);
}

function buildChartSvg(history, themeName, repoLabel) {
  const theme = getTheme(themeName);
  const { counts, timestamps, firstDate, lastDate, delta30d } = aggregateIntoBuckets(history);
  const dataPointsCount = counts.length;

  if (dataPointsCount === 0) {
    return generateEmptyStateSvg(theme, repoLabel);
  }

  const totalStars = counts[dataPointsCount - 1];
  const { max: yMaximum, ticks: yTicks } = calculateNiceScale(totalStars, 4);
  const minTime = timestamps[0];
  const maxTime = timestamps[dataPointsCount - 1];
  const timeRange = maxTime - minTime;

  const calculateXCoordinate = (index) =>
    dataPointsCount <= 1 || timeRange <= 0
      ? PADDING_LEFT + CHART_WIDTH / 2
      : PADDING_LEFT + ((timestamps[index] - minTime) / timeRange) * CHART_WIDTH;
  const calculateYCoordinate = (count) =>
    PADDING_TOP + CHART_HEIGHT - (count / yMaximum) * CHART_HEIGHT;

  const xCoordinates = counts.map((_, index) => calculateXCoordinate(index));
  const yCoordinates = counts.map((count) => calculateYCoordinate(count));
  const segments = computeMonotoneSegments(xCoordinates, yCoordinates);

  const linePathDefinition = segmentsToPath(xCoordinates, yCoordinates, segments);
  const areaPathDefinition = `${linePathDefinition} L ${xCoordinates[dataPointsCount - 1].toFixed(1)} ${(PADDING_TOP + CHART_HEIGHT).toFixed(1)} L ${xCoordinates[0].toFixed(1)} ${(PADDING_TOP + CHART_HEIGHT).toFixed(1)} Z`;

  const pathLength = calculatePathLength(xCoordinates, yCoordinates);
  const xTicks = buildCalendarXTicks(minTime, maxTime);
  const milestones = extractMilestones(counts);
  const endX = xCoordinates[dataPointsCount - 1];
  const endY = yCoordinates[dataPointsCount - 1];

  const svgParts = [
    generateSvgStart(repoLabel, totalStars),
    generateSvgStyles(theme, pathLength),
    generateSvgDefs(theme),
    generateBackground(theme),
    generateHeader(theme, repoLabel, totalStars, firstDate, lastDate, delta30d),
    generateGridAndAxes(theme, yTicks, xTicks, calculateYCoordinate),
    generateChartPaths(theme, areaPathDefinition, linePathDefinition, endX, endY),
    generateMilestoneMarkers(theme, milestones, segments, xCoordinates, yCoordinates, calculateYCoordinate, endX, endY),
    '</svg>',
  ];

  return svgParts.join('\n');
}

module.exports = {
  buildChartSvg,
};
