/**
 * 2D Spatial D-Pad Navigation for Android TV & Smart TV Remotes.
 * Enables smooth directional focus (ArrowUp / ArrowDown / ArrowLeft / ArrowRight)
 * across buttons, links, and interactive tiles without needing a mouse.
 */

export interface AndroidTvBridgeApi {
  isAndroidTv?: () => boolean;
  getAppVersion?: () => string;
  getGithubRepo?: () => string;
  setGithubRepo?: (repo: string) => void;
  setServerUrl?: (url: string) => void;
  getServerUrl?: () => string;
  checkGithubApkUpdate?: () => void;
  downloadAndInstallApk?: (apkUrl: string) => void;
  openHomeLauncherSettings?: () => void;
}

declare global {
  interface Window {
    AndroidTvBridge?: AndroidTvBridgeApi;
  }
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.05;
}

export function moveSpatialFocus(direction: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'): boolean {
  const all = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isVisible);
  if (all.length === 0) return false;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !all.includes(active)) {
    all[0].focus();
    all[0].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    return true;
  }

  const from = active.getBoundingClientRect();
  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of all) {
    if (el === active) continue;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = cx - fromCx;
    const dy = cy - fromCy;

    let primary = 0;
    let secondary = 0;

    if (direction === 'ArrowRight') {
      if (dx <= 6) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (direction === 'ArrowLeft') {
      if (dx >= -6) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (direction === 'ArrowDown') {
      if (dy <= 6) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else {
      if (dy >= -6) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }

    // Weight secondary axis more heavily so horizontal/vertical rows stay aligned
    const score = primary + secondary * 2.4;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    return true;
  }
  return false;
}
