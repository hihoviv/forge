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
