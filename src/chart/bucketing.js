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

function formatRelativeTimeLabel(entryDate, firstDate) {
  const bucketDate = parseUtcDate(entryDate);
  const elapsedDays = Math.round((bucketDate - firstDate) / 86400000);
  
  if (elapsedDays < 1) return 'Start';
  if (elapsedDays < 30) return elapsedDays === 1 ? '1 day' : `${elapsedDays} days`;
  
  const elapsedMonths = Math.round(elapsedDays / 30.44);
  return elapsedMonths === 1 ? '1 month' : `${elapsedMonths} months`;
}

function aggregateIntoBuckets(history) {
  if (!history.length) {
    return { counts: [], labels: [], timestamps: [] };
  }
  
  const currentDateString = new Date().toISOString().split('T')[0];
  const validHistory = history.filter((entry) => entry.date <= currentDateString);
  if (!validHistory.length) {
    return { counts: [], labels: [], timestamps: [] };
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
    return { counts: [], labels: [], timestamps: [] };
  }
  
  const firstDate = parseUtcDate(bucketMap[sortedBucketKeys[0]].date);
  
  return {
    counts: sortedBucketKeys.map((key) => bucketMap[key].count),
    labels: sortedBucketKeys.map((key) => formatRelativeTimeLabel(bucketMap[key].date, firstDate)),
    timestamps: sortedBucketKeys.map((key) => parseUtcDate(bucketMap[key].date).getTime()),
  };
}

module.exports = {
  aggregateIntoBuckets,
};
