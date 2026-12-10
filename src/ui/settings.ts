const KEY = 'forge.uiScale';
export const UI_SCALES = [0.85, 1, 1.15, 1.3];

export function getUiScale(): number {
  const v = Number(localStorage.getItem(KEY));
  return UI_SCALES.includes(v) ? v : 1;
}
export function setUiScale(v: number): void {
  localStorage.setItem(KEY, String(v));
  applyUiScale();
}
export function applyUiScale(): void {
  document.documentElement.style.fontSize = `${14 * getUiScale()}px`;
}

const AUTO_KEY = 'forge.autosaveMin';
export const AUTOSAVE_OPTIONS = [0, 2, 5, 10];
/** autosave interval in minutes (0 = off); default 5 */
export function getAutosaveMinutes(): number {
  const raw = localStorage.getItem(AUTO_KEY);
  const v = raw === null ? 5 : Number(raw);
  return AUTOSAVE_OPTIONS.includes(v) ? v : 5;
}
export function setAutosaveMinutes(v: number): void {
  localStorage.setItem(AUTO_KEY, String(v));
}
