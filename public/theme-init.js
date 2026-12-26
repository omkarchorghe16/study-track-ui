// Before the first paint, so a saved light theme or palette never flashes the default. ThemeService keeps it after that.
// A file and not an inline script, because the content security policy allows no inline scripts.
document.documentElement.dataset.palette = 'midnight'; // kept when storage is blocked
try {
  const mode = localStorage.getItem('studytrack.theme');
  const light = mode === 'light' || (mode === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.documentElement.dataset.palette = localStorage.getItem('studytrack.palette') || 'midnight';
} catch {}
