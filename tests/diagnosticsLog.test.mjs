import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSanitizedDiagnosticReport,
  clearDiagnosticEvents,
  recordDiagnosticEvent,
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
