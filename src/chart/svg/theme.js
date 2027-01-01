const THEMES = {
  light: {
    bg: '#ffffff',
    border: '#d0d7de',
    grid: '#eaeef2',
    axis: '#d0d7de',
    axisText: '#57606a',
    titleText: '#1f2328',
    mutedText: '#656d76',
    line: '#0969da',
    gradTop: '#0969da',
    gradBot: '#ffffff',
    dot: '#0969da',
    dotHaloOpacity: '0.18',
    pillBg: '#f0f7ff',
    pillBorder: '#54aeff',
    pillText: '#0a3069',
    accentText: '#0969da',
  },
  dark: {
    bg: '#0d1117',
    border: '#30363d',
    grid: '#21262d',
    axis: '#30363d',
    axisText: '#8b949e',
    titleText: '#e6edf3',
    mutedText: '#8b949e',
    line: '#58a6ff',
    gradTop: '#58a6ff',
    gradBot: '#0d1117',
    dot: '#58a6ff',
    dotHaloOpacity: '0.22',
    pillBg: '#161b22',
    pillBorder: '#388bfd',
    pillText: '#c9d1d9',
    accentText: '#58a6ff',
  },
};

function getTheme(themeName) {
  return THEMES[themeName] || THEMES.light;
}

module.exports = {
  getTheme,
};
