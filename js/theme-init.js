(() => {
  try {
    const mode = localStorage.getItem('fg-theme-mode') || 'auto';
    const systemDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const theme = mode === 'auto' ? (systemDark ? 'dark' : 'light') : mode;
    document.documentElement.dataset.themeMode = mode;
    document.documentElement.dataset.theme = theme;
  } catch (e) {
    document.documentElement.dataset.themeMode = 'auto';
    document.documentElement.dataset.theme = 'light';
  }
})();
