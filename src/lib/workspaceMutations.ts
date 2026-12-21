import type {
  DndSchedule,
  TimelineColumn,
  WorkspaceState,
} from '../../shared/types';

export function withUpdatedColumns(
  prev: WorkspaceState,
  nextColumns: TimelineColumn[]
): WorkspaceState {
  const presets = prev.presets ?? [];
  const activeId = prev.activePresetId;
  return {
    ...prev,
    columns: nextColumns,
    presets: presets.map((preset) =>
      preset.id === activeId ? { ...preset, columns: nextColumns } : preset
    ),
  };
}

export function withUpdatedHiddenAccounts(
  prev: WorkspaceState,
  nextHiddenIds: string[]
): WorkspaceState {
  const presets = prev.presets ?? [];
  const activeId = prev.activePresetId;
  return {
    ...prev,
    presets: presets.map((preset) =>
      preset.id === activeId ? { ...preset, hiddenAccountIds: nextHiddenIds } : preset
    ),
  };
}

function parseHhMmToMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

export function isTimeInDndSchedule(
  schedule: DndSchedule | undefined,
  nowMs: number
): boolean {
  if (!schedule?.enabled) {
    return false;
  }
  const startMin = parseHhMmToMinutes(schedule.startTime);
  const endMin = parseHhMmToMinutes(schedule.endTime);
  if (startMin === null || endMin === null || startMin === endMin) {
    return false;
  }
  const nowDate = new Date(nowMs);
  const currentMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  return currentMin >= startMin || currentMin < endMin;
}

export function openExternalUrl(url: string): void {
  if (window.desktop) {
    void window.desktop.openExternal(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
