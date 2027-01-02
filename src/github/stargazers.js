const { fetchFromGitHub } = require('./client');

const MAX_PER_PAGE = 30;
const MAX_PAGES = 100;
const CONCURRENCY = 10;
const SECONDS_PER_DAY = 86400;

function parseLinkPage(linkHeader, rel) {
  if (!linkHeader) return null;
  const parts = linkHeader.split(',');
  for (const part of parts) {
    if (!new RegExp(`rel="${rel}"`, 'i').test(part)) continue;
    const urlMatch = part.match(/<([^>]+)>/);
    if (!urlMatch) continue;
    try {
      const page = Number(new URL(urlMatch[1]).searchParams.get('page'));
      if (Number.isInteger(page) && page >= 1) return page;
    } catch {
      const pageMatch = urlMatch[1].match(/[?&]page=(\d+)/);
      if (pageMatch) return Number(pageMatch[1]);
    }
  }
  return null;
}

async function getStarHistoryPage(owner, repo, token, page) {
  const path = `/repos/${owner}/${repo}/stargazers/history?per_page=${MAX_PER_PAGE}&page=${page}`;
  const { data, headers } = await fetchFromGitHub(path, token);
  if (!Array.isArray(data)) {
    throw new Error(`GitHub API (stargazers/history): ${JSON.stringify(data)}`);
  }
  return { data, headers };
}

async function fetchPagesInBatches(owner, repo, token, pageNumbers) {
  const pages = [];
  for (let i = 0; i < pageNumbers.length; i += CONCURRENCY) {
    const batch = pageNumbers.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map((page) => getStarHistoryPage(owner, repo, token, page))
    );
    for (const res of results) {
      pages.push(res.data);
    }
  }
  return pages;
}

function buildCumulativeHistory(pages) {
  const weeksByTimestamp = new Map();
  for (const page of pages) {
    if (!Array.isArray(page)) {
      throw new Error(`GitHub API (page): ${JSON.stringify(page)}`);
    }
    for (const entry of page) {
      if (!entry || typeof entry.week !== 'number' || !Array.isArray(entry.days)) {
        continue;
      }
      if (!weeksByTimestamp.has(entry.week)) {
        weeksByTimestamp.set(entry.week, entry.days);
      }
    }
  }

  const dateCounts = {};
  for (const [weekStartSec, days] of weeksByTimestamp.entries()) {
    for (let dayIndex = 0; dayIndex < days.length; dayIndex++) {
      const count = Number(days[dayIndex]) || 0;
      if (count <= 0) continue;
      const date = new Date((weekStartSec + dayIndex * SECONDS_PER_DAY) * 1000)
        .toISOString()
        .split('T')[0];
      dateCounts[date] = (dateCounts[date] || 0) + count;
    }
  }

  let cumulative = 0;
  return Object.keys(dateCounts)
    .sort()
    .map((date) => {
      cumulative += dateCounts[date];
      return { date, cumulative };
    });
}

async function getAllStargazers(owner, repo, token) {
  const first = await getStarHistoryPage(owner, repo, token, 1);
  if (first.data.length === 0) {
    return [];
  }

  const allPages = [first.data];
  const lastPage = parseLinkPage(first.headers && first.headers.link, 'last');

  if (lastPage && lastPage > 1) {
    const cappedLast = Math.min(lastPage, MAX_PAGES);
    const remainingNumbers = Array.from(
      { length: cappedLast - 1 },
      (_, idx) => idx + 2
    );
    const remainingPages = await fetchPagesInBatches(owner, repo, token, remainingNumbers);
    allPages.push(...remainingPages);
  } else {
    let nextPage = parseLinkPage(first.headers && first.headers.link, 'next');
    while (nextPage && nextPage <= MAX_PAGES) {
      const res = await getStarHistoryPage(owner, repo, token, nextPage);
      if (res.data.length === 0) break;
      allPages.push(res.data);
      nextPage = parseLinkPage(res.headers && res.headers.link, 'next');
    }
  }

  return buildCumulativeHistory(allPages);
}

module.exports = {
  getAllStargazers,
  buildCumulativeHistory,
  parseLinkPage,
};
