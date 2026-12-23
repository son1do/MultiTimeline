interface QueueEntry {
  id: string;
  priority: number;
  seq: number;
  granted: boolean;
  released: boolean;
  timerId: number | null;
  onGrant: () => void;
}

const MAX_CONCURRENT_WEBVIEW_LOADS = 3;
const LOAD_SLOT_FAILSAFE_MS = 8000;

let nextSeq = 1;
const activeEntries = new Set<QueueEntry>();
const pendingEntries: QueueEntry[] = [];

function pumpQueue(): void {
  while (activeEntries.size < MAX_CONCURRENT_WEBVIEW_LOADS && pendingEntries.length > 0) {
    pendingEntries.sort((a, b) => a.priority - b.priority || a.seq - b.seq);
    const next = pendingEntries.shift();
    if (!next || next.released) {
      continue;
    }
    next.granted = true;
    activeEntries.add(next);
    next.timerId = window.setTimeout(() => {
      next.timerId = null;
      if (activeEntries.delete(next)) {
        pumpQueue();
      }
    }, LOAD_SLOT_FAILSAFE_MS);
    next.onGrant();
  }
}

export function acquireWebviewLoadSlot(
  id: string,
  priority: number,
  onGrant: () => void
): () => void {
  const entry: QueueEntry = {
    id,
    priority,
    seq: nextSeq++,
    granted: false,
    released: false,
    timerId: null,
    onGrant,
  };

  pendingEntries.push(entry);
  pumpQueue();

  return () => {
    if (entry.released) {
      return;
    }
    entry.released = true;
    if (entry.timerId !== null) {
      window.clearTimeout(entry.timerId);
      entry.timerId = null;
    }
    if (activeEntries.delete(entry)) {
      pumpQueue();
      return;
    }
    const idx = pendingEntries.indexOf(entry);
    if (idx >= 0) {
      pendingEntries.splice(idx, 1);
    }
  };
}
