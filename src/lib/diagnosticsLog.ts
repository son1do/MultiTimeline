export interface DiagnosticEvent {
  timestamp: number;
  level: 'error' | 'warn' | 'info';
  source: string;
  message: string;
}

export interface WebviewErrorRecord {
  timestamp: number;
  kind: 'crash' | 'load-fail';
  service: string;
  columnTitle: string;
  code?: number;
  reason: string;
}

const MAX_DIAGNOSTIC_EVENTS = 50;
const MAX_WEBVIEW_ERRORS = 5;
const diagnosticEvents: DiagnosticEvent[] = [];
const recentWebviewErrors: WebviewErrorRecord[] = [];

export function sanitizeDiagnosticText(input: string): string {
  return input
    .replace(/([a-zA-Z]:\\Users\\)[^\\\s/]+/g, '$1<user>')
    .replace(/(\/(?:Users|home)\/)[^/\s]+/g, '$1<user>')
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/gi, '$1?<redacted>')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<redacted-email>');
}

export function recordDiagnosticEvent(
  level: DiagnosticEvent['level'],
  source: string,
  message: string
): void {
  diagnosticEvents.push({
    timestamp: Date.now(),
    level,
    source: source.slice(0, 32),
    message: sanitizeDiagnosticText(message).slice(0, 280),
  });
  if (diagnosticEvents.length > MAX_DIAGNOSTIC_EVENTS) {
    diagnosticEvents.splice(0, diagnosticEvents.length - MAX_DIAGNOSTIC_EVENTS);
  }
}

export function recordWebviewError(
  entry: Omit<WebviewErrorRecord, 'timestamp'>
): void {
  const sanitizedColumn = sanitizeDiagnosticText(entry.columnTitle).slice(0, 48);
  const sanitizedReason = sanitizeDiagnosticText(entry.reason).slice(0, 200);
  const record: WebviewErrorRecord = {
    timestamp: Date.now(),
    kind: entry.kind,
    service: entry.service.slice(0, 32),
    columnTitle: sanitizedColumn,
    code: entry.code,
    reason: sanitizedReason,
  };
  recentWebviewErrors.push(record);
  if (recentWebviewErrors.length > MAX_WEBVIEW_ERRORS) {
    recentWebviewErrors.splice(0, recentWebviewErrors.length - MAX_WEBVIEW_ERRORS);
  }
  const codeSuffix = typeof record.code === 'number' ? ` (${record.code})` : '';
  recordDiagnosticEvent(
    'error',
    record.service,
    `${record.kind}${codeSuffix} [${record.columnTitle}]: ${record.reason}`
  );
}

export function getRecentWebviewErrors(): WebviewErrorRecord[] {
  return [...recentWebviewErrors];
}

export function getDiagnosticEvents(): DiagnosticEvent[] {
  return [...diagnosticEvents];
}

export function clearDiagnosticEvents(): void {
  diagnosticEvents.length = 0;
  recentWebviewErrors.length = 0;
}

export function buildSanitizedDiagnosticReport(meta: {
  appVersion?: string;
  platform?: string;
  accountCount: number;
  columnCount: number;
  startupMs: number | null;
}): string {
  const lines: string[] = [
    'MultiTimeline Diagnostic Report (Sanitized)',
    `Generated: ${new Date().toISOString()}`,
    `Version: ${meta.appVersion || 'unknown'}`,
    `Platform: ${meta.platform || 'unknown'}`,
    `Workspace: ${meta.accountCount} accounts, ${meta.columnCount} columns`,
    `Startup: ${meta.startupMs !== null ? `${meta.startupMs} ms` : 'n/a'}`,
    '',
  ];

  if (recentWebviewErrors.length > 0) {
    lines.push(`Recent WebView Errors (last ${recentWebviewErrors.length}):`);
    for (const err of recentWebviewErrors) {
      const codePart = typeof err.code === 'number' ? ` code=${err.code}` : '';
      lines.push(
        `- [${new Date(err.timestamp).toISOString()}] kind=${err.kind} service=${err.service} column="${err.columnTitle}"${codePart} reason=${err.reason}`
      );
    }
    lines.push('');
  }

  lines.push(`Recent Events (${diagnosticEvents.length}):`);

  if (diagnosticEvents.length === 0) {
    lines.push('- (no errors or warnings recorded in this session)');
  } else {
    for (const ev of diagnosticEvents) {
      lines.push(
        `- [${new Date(ev.timestamp).toISOString()}] [${ev.level.toUpperCase()}] [${ev.source}] ${ev.message}`
      );
    }
  }

  return lines.join('\n');
}
