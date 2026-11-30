// Colour theme. index.html applies the saved value before first paint.
const KEY = "qs-theme";

export const normalizeTheme = (value) => (value === "light" ? "light" : "dark");

export function getTheme() {
  try { return normalizeTheme(localStorage.getItem(KEY)); } catch { return "dark"; }
}

export function setTheme(theme) {
  const value = normalizeTheme(theme);
  document.documentElement.dataset.theme = value;
  try { localStorage.setItem(KEY, value); } catch { /* private mode: theme lasts for this page only */ }
  return value;
}
