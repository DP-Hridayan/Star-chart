const https = require('https');

function fetchFromGitHub(path, token, acceptHeader) {
  return new Promise((resolve, reject) => {
    const headers = {
      Accept: acceptHeader || 'application/vnd.github+json',
      'User-Agent': 'dp-star-chart/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const requestOptions = {
      hostname: 'api.github.com',
      path,
      headers,
    };

    const req = https.request(requestOptions, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        let data = null;
        if (body) {
          try {
            data = JSON.parse(body);
          } catch (error) {
            if (res.statusCode >= 200 && res.statusCode < 300) {
              return reject(new Error(`JSON parse error: ${body.slice(0, 200)}`));
            }
          }
        }

        if (res.statusCode < 200 || res.statusCode >= 300) {
          const message = (data && data.message) || body.slice(0, 200) || `HTTP ${res.statusCode}`;
          return reject(new Error(`GitHub API (${res.statusCode}): ${message}`));
        }

        resolve({ data, headers: res.headers });
      });
    });

    req.on('error', reject);
    req.end();
  });
}

module.exports = {
  fetchFromGitHub,
};
