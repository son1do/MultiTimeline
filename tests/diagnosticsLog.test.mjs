import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSanitizedDiagnosticReport,
  clearDiagnosticEvents,
  getRecentWebviewErrors,
  recordDiagnosticEvent,
  recordWebviewError,
  sanitizeDiagnosticText,
} from '../src/lib/diagnosticsLog.ts';

test('sanitizes user paths, query strings, and emails in diagnostic reports', () => {
  clearDiagnosticEvents();
  const masked = sanitizeDiagnosticText(
    'Failed C:\\Users\\alice\\AppData loading https://x.com/home?token=secret123#frag for alice@example.com'
  );
  assert.equal(masked.includes('alice'), false);
  assert.equal(masked.includes('secret123'), false);
  assert.equal(masked.includes('C:\\Users\\<user>\\AppData'), true);
  assert.equal(masked.includes('https://x.com/home?<redacted>'), true);
  assert.equal(masked.includes('<redacted-email>'), true);

  recordDiagnosticEvent('error', 'x', 'Load failed at https://x.com/i/flow?s=20');
  const report = buildSanitizedDiagnosticReport({
    appVersion: '0.1.1',
    platform: 'win32',
    accountCount: 3,
    columnCount: 5,
    startupMs: 420,
  });
  assert.equal(report.includes('Version: 0.1.1'), true);
  assert.equal(report.includes('Startup: 420 ms'), true);
  assert.equal(report.includes('https://x.com/i/flow?<redacted>'), true);
  assert.equal(report.includes('s=20'), false);
});

test('keeps only last 5 structured webview errors and includes them in report', () => {
  clearDiagnosticEvents();
  for (let i = 1; i <= 7; i += 1) {
    recordWebviewError({
      kind: i % 2 === 0 ? 'crash' : 'load-fail',
      service: 'x',
      columnTitle: `Home ${i}`,
      code: i % 2 === 0 ? undefined : -105,
      reason: `ERR_${i} https://x.com/home?secret=${i}`,
    });
  }
  const recent = getRecentWebviewErrors();
  assert.equal(recent.length, 5);
  assert.equal(recent[0].columnTitle, 'Home 3');
  assert.equal(recent[4].columnTitle, 'Home 7');
  assert.equal(recent[4].reason.includes('secret=7'), false);

  const report = buildSanitizedDiagnosticReport({
    appVersion: '0.1.3',
    platform: 'win32',
    accountCount: 2,
    columnCount: 4,
    startupMs: 310,
  });
  assert.equal(report.includes('Recent WebView Errors (last 5):'), true);
  assert.equal(report.includes('column="Home 7"'), true);
  assert.equal(report.includes('column="Home 1"'), false);
});
