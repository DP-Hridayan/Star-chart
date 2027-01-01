function determineBucketType(history) {
  const firstDate = new Date(history[0].date);
  const lastDate = new Date(history[history.length - 1].date);
  const ageDays = (lastDate - firstDate) / 86400000;
  
  if (ageDays < 90) return 'week';
  if (ageDays < 365) return 'month';
  if (ageDays < 1095) return 'month_year';
  return 'quarter';
}

function formatBucketKey(dateString, bucketType) {
  const dateObj = new Date(dateString);
  
  if (bucketType === 'week') {
    const dayOfWeek = dateObj.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const mondayDate = new Date(dateObj);
    mondayDate.setUTCDate(dateObj.getUTCDate() + diffToMonday);
    return mondayDate.toISOString().split('T')[0];
  }
  
  if (bucketType === 'month' || bucketType === 'month_year') {
    return dateString.slice(0, 7);
  }
  
  const quarter = Math.floor(dateObj.getUTCMonth() / 3) + 1;
  return `${dateObj.getUTCFullYear()}-Q${quarter}`;
}

function parseUtcDate(dateString) {
  return new Date(`${dateString}T00:00:00Z`);
}

function computeRecentDelta30d(validHistory) {
  if (validHistory.length < 2) return null;

  const latest = validHistory[validHistory.length - 1];
  const latestMs = parseUtcDate(latest.date).getTime();
  const targetMs = latestMs - 30 * 86400000;

  let reference = null;
  for (const entry of validHistory) {
    if (parseUtcDate(entry.date).getTime() <= targetMs) {
      reference = entry;
    } else {
      break;
    }
  }

  if (!reference) return null;

  const gapDays = Math.round((latestMs - parseUtcDate(reference.date).getTime()) / 86400000);
  if (gapDays > 45) return null;

  return latest.cumulative - reference.cumulative;
}

function aggregateIntoBuckets(history) {
  if (!history.length) {
    return { counts: [], timestamps: [], firstDate: null, lastDate: null, delta30d: null };
  }
  
  const currentDateString = new Date().toISOString().split('T')[0];
  const validHistory = history
    .filter((entry) => entry.date <= currentDateString)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.cumulative - b.cumulative));

  if (!validHistory.length) {
    return { counts: [], timestamps: [], firstDate: null, lastDate: null, delta30d: null };
  }
  
  const bucketType = determineBucketType(validHistory);
  const bucketMap = {};
  
  for (const entry of validHistory) {
    const key = formatBucketKey(entry.date, bucketType);
    const existing = bucketMap[key];
    if (!existing) {
      bucketMap[key] = { count: entry.cumulative, date: entry.date };
    } else {
      existing.count = Math.max(existing.count, entry.cumulative);
      if (entry.date > existing.date) {
        existing.date = entry.date;
      }
    }
  }
  
  const sortedBucketKeys = Object.keys(bucketMap).sort();
  if (!sortedBucketKeys.length) {
    return { counts: [], timestamps: [], firstDate: null, lastDate: null, delta30d: null };
  }

  const firstDate = bucketMap[sortedBucketKeys[0]].date;
  const lastDate = bucketMap[sortedBucketKeys[sortedBucketKeys.length - 1]].date;
  
  return {
    counts: sortedBucketKeys.map((key) => bucketMap[key].count),
    timestamps: sortedBucketKeys.map((key) => parseUtcDate(bucketMap[key].date).getTime()),
    firstDate,
    lastDate,
    delta30d: computeRecentDelta30d(validHistory),
  };
}

module.exports = {
  aggregateIntoBuckets,
  parseUtcDate,
};
