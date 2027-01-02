const { getAllStargazers } = require('../src/github/stargazers');
const { buildChartSvg } = require('../src/chart/svg/generator');

const OWNER = 'DP-Hridayan';
const REPO = 'aShellYou';
const TARGET_REPO = `${OWNER}/${REPO}`;

module.exports = async function handler(req, res) {
  const repoParam = (req.query.repo || '').trim();
  if (repoParam && repoParam.toLowerCase() !== TARGET_REPO.toLowerCase()) {
    return res
      .status(403)
      .setHeader('Content-Type', 'text/plain')
      .send(`This instance only serves ${TARGET_REPO}`);
  }

  const token = process.env.GITHUB_TOKEN || '';
  const theme = req.query.theme === 'dark' ? 'dark' : 'light';

  try {
    const history = await getAllStargazers(OWNER, REPO, token);
    const svg = buildChartSvg(history, theme, TARGET_REPO);

    res
      .setHeader('Content-Type', 'image/svg+xml')
      .setHeader('Cache-Control', 'public, max-age=21600, stale-while-revalidate=86400')
      .status(200)
      .send(svg);
  } catch (err) {
    console.error(err);
    res.status(500).setHeader('Content-Type', 'text/plain').send(`Error: ${err.message}`);
  }
};
