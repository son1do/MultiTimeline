import { app, screen } from 'electron';
import * as fsSync from 'node:fs';
import * as path from 'node:path';

const WINDOW_STATE_FILE_NAME = 'window-state.json';

export interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized: boolean;
}

const DEFAULT_WINDOW_STATE: WindowState = {
  width: 1480,
  height: 920,
  isMaximized: false,
};

function getWindowStatePath(): string {
  return path.join(app.getPath('userData'), WINDOW_STATE_FILE_NAME);
}

function isRectVisibleOnAnyDisplay(rect: {
  x: number;
  y: number;
  width: number;
  height: number;
}): boolean {
  const displays = screen.getAllDisplays();
  const minVisibleEdge = 80;
  return displays.some(({ workArea }) => {
    const overlapX =
      Math.min(rect.x + rect.width, workArea.x + workArea.width) -
      Math.max(rect.x, workArea.x);
    const overlapY =
      Math.min(rect.y + rect.height, workArea.y + workArea.height) -
      Math.max(rect.y, workArea.y);
    return overlapX >= minVisibleEdge && overlapY >= minVisibleEdge;
  });
}

export function loadWindowState(): WindowState {
  try {
    const raw = fsSync.readFileSync(getWindowStatePath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<WindowState>;
    const primaryWorkArea = screen.getPrimaryDisplay().workArea;
    const width = Math.max(
      780,
      Math.min(
        typeof parsed.width === 'number' && Number.isFinite(parsed.width)
          ? Math.round(parsed.width)
          : DEFAULT_WINDOW_STATE.width,
        primaryWorkArea.width
      )
    );
    const height = Math.max(
      540,
      Math.min(
        typeof parsed.height === 'number' && Number.isFinite(parsed.height)
          ? Math.round(parsed.height)
          : DEFAULT_WINDOW_STATE.height,
        primaryWorkArea.height
      )
    );
    const isMaximized = Boolean(parsed.isMaximized);

    if (
      typeof parsed.x === 'number' &&
      Number.isFinite(parsed.x) &&
      typeof parsed.y === 'number' &&
      Number.isFinite(parsed.y)
    ) {
      const candidate = {
        x: Math.round(parsed.x),
        y: Math.round(parsed.y),
        width,
        height,
      };
      if (isRectVisibleOnAnyDisplay(candidate)) {
        return { ...candidate, isMaximized };
      }
    }

    return { width, height, isMaximized };
  } catch {
    return { ...DEFAULT_WINDOW_STATE };
  }
}

export function saveWindowStateSync(state: WindowState): void {
  try {
    const targetPath = getWindowStatePath();
    fsSync.mkdirSync(path.dirname(targetPath), { recursive: true });
    fsSync.writeFileSync(targetPath, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Ignore disk write errors on shutdown
  }
}
