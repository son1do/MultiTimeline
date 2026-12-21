#!/usr/bin/env node
/**
 * Gemini-powered CodeQL Security Auto-Fix runner.
 *
 * 1. Fetches open CodeQL alerts on the default branch via GitHub REST API:
 *    - Priority 1 (always target): Security Critical & High
 *    - Priority 2 (optional, default enabled): Security Medium & Low
 *      (Gemini only patches easy/safe fixes such as ReDoS or missing validation,
 *       and skips false positives or large architectural changes)
 *    - Excluded: Code quality only (Note / Warning without security severity)
 * 2. Applies minimal patches with strict path, edit-size, and FD-safe write guards.
 * 3. Runs full project verification (typecheck / lint / test / build) and rolls back
 *    on any failure, retrying up to MAX_FIX_ROUNDS times with feedback.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const MAX_EDIT_FILES = 8;
const MAX_EDIT_LINES = 350;
const MAX_FIX_ROUNDS = 2;
const MAX_ALERTS_IN_PROMPT = 30;
const CONTEXT_RADIUS_LINES = 45;

const ALLOWED_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const FORBIDDEN_PATTERNS = [
  /(^|\/)\.env(\.|$)/i,
  /(^|\/)\.git(\/|$)/i,
  /(^|\/)\.github(\/|$)/i,
  /(^|\/)node_modules(\/|$)/i,
  /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/i,
  /(^|\/)(tsconfig.*\.json|vite\.config\..*|vitest\.config\..*|eslint\.config\..*)$/i,
];

function setGitHubOutput(key, value) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  const safe = String(value ?? "").replace(/\r?\n/g, " ").trim();
  fs.appendFileSync(outPath, `${key}=${safe}\n`, "utf8");
}

function appendStepSummary(markdown) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  fs.appendFileSync(summaryPath, `${markdown}\n`, "utf8");
}

export function isAllowedSecurityFixPath(relPath) {
  if (typeof relPath !== "string" || !relPath.trim()) return false;
  const normalized = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (normalized.startsWith("/") || normalized.includes("..") || /^[a-zA-Z]:/.test(normalized)) {
    return false;
  }
  for (const re of FORBIDDEN_PATTERNS) {
    if (re.test(normalized)) return false;
  }
  const ext = path.extname(normalized).toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
}

export function validateSecurityEditLimits(fileEdits) {
  if (!Array.isArray(fileEdits) || fileEdits.length === 0) {
    return { ok: false, reason: "修正案（edits）が空です。" };
  }
  const uniquePaths = new Set();
  let totalChangedLines = 0;
  for (const edit of fileEdits) {
    if (!edit?.path) {
      return { ok: false, reason: "path が未指定の編集があります。" };
    }
    uniquePaths.add(edit.path);
    const targetLines = String(edit.target ?? "").split(/\r?\n/).length;
    const replLines = String(edit.replacement ?? "").split(/\r?\n/).length;
    totalChangedLines += Math.max(targetLines, replLines);
  }
  if (uniquePaths.size > MAX_EDIT_FILES) {
    return { ok: false, reason: `変更ファイル数が上限 (${MAX_EDIT_FILES}) を超えています (${uniquePaths.size})。` };
  }
  if (totalChangedLines > MAX_EDIT_LINES) {
    return { ok: false, reason: `変更行数が上限 (${MAX_EDIT_LINES}) を超えています (${totalChangedLines})。` };
  }
  return { ok: true, reason: "" };
}

function detectPackageManager() {
  const envPm = process.env.PACKAGE_MANAGER?.trim().toLowerCase();
  if (envPm && ["npm", "pnpm", "yarn", "bun"].includes(envPm)) return envPm;
  if (fs.existsSync("pnpm-lock.yaml")) return "pnpm";
  if (fs.existsSync("yarn.lock")) return "yarn";
  if (fs.existsSync("bun.lock") || fs.existsSync("bun.lockb")) return "bun";
  return "npm";
}

function resolveVerifyCommands(pm) {
  if (!fs.existsSync("package.json")) return [];
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const scripts = pkg.scripts ?? {};
  const candidates = ["typecheck", "lint", "test", "build"];
  const runPrefix = pm === "yarn" ? ["yarn"] : [pm, "run"];
  return candidates
    .filter((name) => typeof scripts[name] === "string" && scripts[name].trim().length > 0)
    .map((name) => ({ name, cmd: runPrefix[0], args: [...runPrefix.slice(1), name] }));
}

function runVerification(steps) {
  const passed = [];
  for (const step of steps) {
    const res = spawnSync(step.cmd, step.args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, CI: "true" },
    });
    if (res.status !== 0) {
      const output = `${res.stdout ?? ""}\n${res.stderr ?? ""}`.slice(-6000);
      return { ok: false, failedStep: step.name, output, passed };
    }
    passed.push(step.name);
  }
  return { ok: true, failedStep: "", output: "", passed };
}

function rollbackTouchedFiles(touched) {
  if (touched.length === 0) return;
  spawnSync("git", ["checkout", "--", ...touched], { stdio: "inherit" });
}

async function fetchOpenSecurityAlerts({ repo, token, defaultBranch, includeMediumLow }) {
  const url = `https://api.github.com/repos/${repo}/code-scanning/alerts?state=open&ref=${encodeURIComponent(
    `refs/heads/${defaultBranch}`
  )}&per_page=100`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!res.ok) {
    throw new Error(`CodeQL アラート取得に失敗しました (${res.status} ${res.statusText})`);
  }
  const alerts = await res.json();
  if (!Array.isArray(alerts)) return [];

  const allowedSeverities = new Set(["critical", "high"]);
  if (includeMediumLow) {
    allowedSeverities.add("medium");
    allowedSeverities.add("low");
  }

  return alerts
    .filter((alert) => {
      const sev = String(alert?.rule?.security_severity_level ?? "").toLowerCase();
      return allowedSeverities.has(sev);
    })
    .map((alert) => ({
      number: alert.number,
      severity: String(alert.rule?.security_severity_level ?? "unknown").toLowerCase(),
      ruleId: alert.rule?.id ?? "unknown",
      ruleDescription: alert.rule?.description ?? "",
      message: alert.most_recent_instance?.message?.text ?? "",
      path: alert.most_recent_instance?.location?.path ?? "",
      startLine: alert.most_recent_instance?.location?.start_line ?? 1,
      endLine: alert.most_recent_instance?.location?.end_line ?? 1,
    }));
}

function buildSourceContexts(alerts) {
  const byFile = new Map();
  for (const a of alerts) {
    if (!a.path || !isAllowedSecurityFixPath(a.path)) continue;
    const list = byFile.get(a.path) ?? [];
    list.push(a);
    byFile.set(a.path, list);
  }

  const snippets = [];
  for (const [relPath, fileAlerts] of byFile.entries()) {
    const abs = path.resolve(process.cwd(), relPath);
    if (!fs.existsSync(abs)) continue;
    const lines = fs.readFileSync(abs, "utf8").split(/\r?\n/);
    const ranges = fileAlerts
      .map((a) => [
        Math.max(1, a.startLine - CONTEXT_RADIUS_LINES),
        Math.min(lines.length, a.endLine + CONTEXT_RADIUS_LINES),
      ])
      .sort((x, y) => x[0] - y[0]);

    const merged = [];
    for (const [s, e] of ranges) {
      if (merged.length === 0 || s > merged[merged.length - 1][1] + 5) {
        merged.push([s, e]);
      } else {
        merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
      }
    }

    const excerpt = merged
      .map(([s, e]) =>
        lines
          .slice(s - 1, e)
          .map((line, idx) => `${s + idx}: ${line}`)
          .join("\n")
      )
      .join("\n...\n");

    snippets.push(`### File: ${relPath}\n\`\`\`\n${excerpt}\n\`\`\``);
  }
  return snippets.join("\n\n");
}

function applySecurityEdits(fileEdits) {
  const limitCheck = validateSecurityEditLimits(fileEdits);
  if (!limitCheck.ok) {
    return { ok: false, error: limitCheck.reason, touched: [] };
  }
  const touched = [];
  for (const edit of fileEdits) {
    if (!isAllowedSecurityFixPath(edit.path)) {
      return { ok: false, error: `禁止または不正なパスです: ${edit.path}`, touched };
    }
    const abs = path.resolve(process.cwd(), edit.path);
    let fd;
    try {
      fd = fs.openSync(abs, "r+");
    } catch (err) {
      if (err && err.code === "ENOENT") {
        return { ok: false, error: `対象ファイルが存在しません: ${edit.path}`, touched };
      }
      throw err;
    }
    try {
      const cur = fs.readFileSync(fd, "utf8");
      if (!edit.target || !cur.includes(edit.target)) {
        return { ok: false, error: `target がファイル内に見つかりません: ${edit.path}`, touched };
      }
      const nextText = cur.replace(edit.target, String(edit.replacement ?? ""));
      const buf = Buffer.from(nextText, "utf8");
      fs.ftruncateSync(fd, 0);
      fs.writeSync(fd, buf, 0, buf.length, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (!touched.includes(edit.path)) touched.push(edit.path);
  }
  return { ok: true, error: "", touched };
}

async function askGeminiForSecurityPlan({ apiKey, alerts, sourceContext, previousFailure }) {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey });

  const models = [
    process.env.GEMINI_MODEL?.trim(),
    "gemini-4-hydrogen",
    "gemini-4-neon",
    "gemini-3.5-flash-lite",
  ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

  const alertSummary = alerts
    .slice(0, MAX_ALERTS_IN_PROMPT)
    .map(
      (a) =>
        `- #${a.number} [${a.severity.toUpperCase()}] (${a.ruleId}) ${a.path}:${a.startLine}-${a.endLine}: ${a.ruleDescription} | ${a.message}`
    )
    .join("\n");

  const prompt = [
    "あなたはセキュリティ専門のシニアソフトウェアエンジニアです。",
    "以下の GitHub CodeQL セキュリティアラートを最小差分で根本修正する JSON プランを返してください。",
    "",
    "【重要度別の修正方針】",
    "1. Critical / High: 必ず根本原因を修正してください（XSS、パストラバーサル、コマンドインジェクション、不正 URL/ホスト検証、プロトタイプ汚染、二重エスケープ、TOCTOU ファイル競合、暗号学的に弱い乱数など）。",
    "2. Medium / Low: 中身を見て判断してください。正規表現 ReDoS や入力・プロトコル・サイズ・マジックバイト検証の追加など『簡単に安全修正できるもの』は修正し、意図した仕様（誤検知）や実害のないもの・大規模変更が必要なものは無理に変更せず skipped_alerts へ理由付きで記載してください。",
    "3. 既存機能を壊さず、指示されたファイルのみ最小限の編集を行ってください。",
    "",
    "【オープンな CodeQL アラート】",
    alertSummary,
    "",
    "【該当ソースコード抜粋】",
    sourceContext,
    previousFailure
      ? `\n【前回ラウンドの検証失敗内容（これを解消してください）】\n${previousFailure}\n`
      : "",
    "",
    "以下の厳密な JSON のみを返してください（Markdown コードフェンス不要）:",
    "{",
    '  "commit_message": "英語・命令形・プレフィックスなしの1行コミットメッセージ",',
    '  "reason": "日本語で修正概要を簡潔に1〜2文",',
    '  "fixed_alerts": ["#1 (js/...) 修正内容"],',
    '  "skipped_alerts": ["#76 (js/...) 見送り理由（なければ空配列）"],',
    '  "edits": [',
    '    { "path": "src/example.ts", "target": "置換前の正確な文字列", "replacement": "置換後の文字列" }',
    "  ]",
    "}",
  ].join("\n");

  let lastError;
  for (const model of models) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        store: false,
      });
      const text = (interaction.outputs ?? [])
        .filter((o) => o.type === "text" && typeof o.text === "string")
        .map((o) => o.text)
        .join("\n")
        .trim();
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) {
        throw new Error(`モデル ${model} から有効な JSON が返りませんでした。`);
      }
      return JSON.parse(match[0]);
    } catch (err) {
      lastError = err;
      console.warn(`[security-autofix] model ${model} failed: ${err?.message ?? err}`);
    }
  }
  throw lastError ?? new Error("すべての Gemini モデル呼び出しに失敗しました。");
}

function readNpmHighCriticalCount() {
  const res = spawnSync("npm", ["audit", "--json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    const parsed = JSON.parse(res.stdout || "{}");
    const v = parsed?.metadata?.vulnerabilities ?? {};
    return {
      critical: Number(v.critical ?? 0),
      high: Number(v.high ?? 0),
    };
  } catch {
    return { critical: 0, high: 0 };
  }
}

function repairHighDependencyVulnerabilities(pm) {
  if (pm !== "npm" || !fs.existsSync("package-lock.json")) {
    return { repaired: false, summary: "", touched: [] };
  }
  const before = readNpmHighCriticalCount();
  const beforeTotal = before.critical + before.high;
  if (beforeTotal === 0) {
    return { repaired: false, summary: "", touched: [] };
  }

  console.log(
    `[security-autofix] Detected ${beforeTotal} High/Critical npm vulnerabilities (critical=${before.critical}, high=${before.high}); running non-breaking npm audit fix...`
  );
  // --force は破壊的ダウングレードを起こすため絶対に使用しない
  spawnSync("npm", ["audit", "fix", "--no-fund"], {
    encoding: "utf8",
    stdio: "inherit",
  });

  const statusRes = spawnSync(
    "git",
    ["status", "--porcelain", "package-lock.json", "package.json"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  );
  const touched = (statusRes.stdout || "")
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/).pop())
    .filter(Boolean);

  if (touched.length === 0) {
    return { repaired: false, summary: "", touched: [] };
  }

  const after = readNpmHighCriticalCount();
  const afterTotal = after.critical + after.high;
  if (afterTotal >= beforeTotal) {
    rollbackTouchedFiles(touched);
    return { repaired: false, summary: "", touched: [] };
  }

  return {
    repaired: true,
    summary: `npm audit fix (High/Critical: ${beforeTotal} -> ${afterTotal})`,
    touched,
  };
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const ghToken = process.env.GITHUB_TOKEN?.trim();
  const repo = process.env.GITHUB_REPOSITORY?.trim();
  const defaultBranch = process.env.DEFAULT_BRANCH?.trim() || "main";
  const includeMediumLow = process.env.INCLUDE_MEDIUM_LOW !== "false";
  const fixHighDeps = process.env.FIX_HIGH_DEPS !== "false";

  const pm = detectPackageManager();
  const verifySteps = resolveVerifyCommands(pm);

  let depResult = { repaired: false, summary: "", touched: [] };
  if (fixHighDeps) {
    depResult = repairHighDependencyVulnerabilities(pm);
    if (depResult.repaired) {
      const depVerify = runVerification(verifySteps);
      if (!depVerify.ok) {
        console.warn(
          `[security-autofix] Verification failed after npm audit fix on ${depVerify.failedStep}; rolling back lockfile changes.`
        );
        rollbackTouchedFiles(depResult.touched);
        depResult = { repaired: false, summary: "", touched: [] };
      }
    }
  }

  if (!apiKey || !ghToken || !repo) {
    if (depResult.repaired) {
      setGitHubOutput("fixed", "true");
      setGitHubOutput("commit_message", "fix high severity npm dependency vulnerabilities");
      setGitHubOutput("reason", `非破壊的な npm audit fix で High 以上の依存脆弱性を修正しました（${depResult.summary}）`);
      setGitHubOutput("fixed_alerts", depResult.summary);
      setGitHubOutput("skipped_alerts", "");
      setGitHubOutput("touched_files", depResult.touched.join(", "));
      setGitHubOutput("verified_steps", verifySteps.map((s) => s.name).join(", ") || "none");
      return;
    }
    console.log("必須環境変数（GEMINI_API_KEY / GITHUB_TOKEN / GITHUB_REPOSITORY）が未設定のためスキップします。");
    setGitHubOutput("fixed", "false");
    return;
  }

  const alerts = await fetchOpenSecurityAlerts({
    repo,
    token: ghToken,
    defaultBranch,
    includeMediumLow,
  });

  if (alerts.length === 0) {
    if (depResult.repaired) {
      setGitHubOutput("fixed", "true");
      setGitHubOutput("commit_message", "fix high severity npm dependency vulnerabilities");
      setGitHubOutput("reason", `非破壊的な npm audit fix で High 以上の依存脆弱性を修正しました（${depResult.summary}）`);
      setGitHubOutput("fixed_alerts", depResult.summary);
      setGitHubOutput("skipped_alerts", "");
      setGitHubOutput("touched_files", depResult.touched.join(", "));
      setGitHubOutput("verified_steps", verifySteps.map((s) => s.name).join(", ") || "none");
      return;
    }
    console.log("修正対象のオープンな CodeQL / 依存脆弱性アラートはありません。");
    appendStepSummary("### ✅ Security Auto-Fix: 対象アラートなし\nオープンな CodeQL（Critical / High / 対象 Medium・Low）および High 以上の依存脆弱性はありませんでした。");
    setGitHubOutput("fixed", "false");
    return;
  }

  const sourceContext = buildSourceContexts(alerts);
  if (!sourceContext.trim()) {
    if (depResult.repaired) {
      setGitHubOutput("fixed", "true");
      setGitHubOutput("commit_message", "fix high severity npm dependency vulnerabilities");
      setGitHubOutput("reason", `非破壊的な npm audit fix で High 以上の依存脆弱性を修正しました（${depResult.summary}）`);
      setGitHubOutput("fixed_alerts", depResult.summary);
      setGitHubOutput("skipped_alerts", "");
      setGitHubOutput("touched_files", depResult.touched.join(", "));
      setGitHubOutput("verified_steps", verifySteps.map((s) => s.name).join(", ") || "none");
      return;
    }
    console.log("編集許可対象のソースファイルに該当するアラートがありませんでした。");
    setGitHubOutput("fixed", "false");
    return;
  }

  let previousFailure = "";

  for (let round = 1; round <= MAX_FIX_ROUNDS; round++) {
    console.log(`[security-autofix] Round ${round}/${MAX_FIX_ROUNDS} (${alerts.length} alerts)`);
    const plan = await askGeminiForSecurityPlan({
      apiKey,
      alerts,
      sourceContext,
      previousFailure,
    });

    if (!Array.isArray(plan.edits) || plan.edits.length === 0) {
      if (depResult.repaired) {
        setGitHubOutput("fixed", "true");
        setGitHubOutput("commit_message", "fix high severity npm dependency vulnerabilities");
        setGitHubOutput("reason", `非破壊的な npm audit fix で High 以上の依存脆弱性を修正しました（${depResult.summary}）`);
        setGitHubOutput("fixed_alerts", depResult.summary);
        setGitHubOutput("skipped_alerts", (plan.skipped_alerts ?? []).join(" / "));
        setGitHubOutput("touched_files", depResult.touched.join(", "));
        setGitHubOutput("verified_steps", verifySteps.map((s) => s.name).join(", ") || "none");
        return;
      }
      console.log("Gemini により修正不要（すべて見送り）と判断されました。");
      appendStepSummary(
        `### ℹ️ CodeQL Security Auto-Fix: 修正見送り\n${(plan.skipped_alerts ?? []).join("\n") || "実害のある自動修正対象がありませんでした。"}`
      );
      setGitHubOutput("fixed", "false");
      return;
    }

    const applied = applySecurityEdits(plan.edits);
    if (!applied.ok) {
      rollbackTouchedFiles(applied.touched);
      previousFailure = `パッチ適用エラー: ${applied.error}`;
      console.warn(`[security-autofix] ${previousFailure}`);
      continue;
    }

    const verify = runVerification(verifySteps);
    if (verify.ok) {
      const allFixedAlerts = [
        ...(depResult.repaired ? [depResult.summary] : []),
        ...(plan.fixed_alerts ?? []),
      ];
      const allTouched = Array.from(new Set([...depResult.touched, ...applied.touched]));
      setGitHubOutput("fixed", "true");
      setGitHubOutput("commit_message", plan.commit_message || "fix CodeQL and dependency security alerts");
      setGitHubOutput(
        "reason",
        depResult.repaired
          ? `${plan.reason || "CodeQL セキュリティアラートを修正しました"}（＋ ${depResult.summary}）`
          : plan.reason || "CodeQL セキュリティアラートを自動修正しました"
      );
      setGitHubOutput("fixed_alerts", allFixedAlerts.join(" / "));
      setGitHubOutput("skipped_alerts", (plan.skipped_alerts ?? []).join(" / "));
      setGitHubOutput("touched_files", allTouched.join(", "));
      setGitHubOutput("verified_steps", verify.passed.join(", ") || "none");
      return;
    }

    rollbackTouchedFiles(applied.touched);
    previousFailure = `検証ステップ "${verify.failedStep}" が失敗:\n${verify.output}`;
    console.warn(`[security-autofix] Round ${round} verification failed on ${verify.failedStep}`);
  }

  if (depResult.repaired) {
    setGitHubOutput("fixed", "true");
    setGitHubOutput("commit_message", "fix high severity npm dependency vulnerabilities");
    setGitHubOutput("reason", `CodeQL 自動修正は検証失敗のため見送り、非破壊的な npm audit fix のみ適用しました（${depResult.summary}）`);
    setGitHubOutput("fixed_alerts", depResult.summary);
    setGitHubOutput("skipped_alerts", "CodeQL 自動修正は検証失敗によりロールバック");
    setGitHubOutput("touched_files", depResult.touched.join(", "));
    setGitHubOutput("verified_steps", verifySteps.map((s) => s.name).join(", ") || "none");
    return;
  }

  appendStepSummary(`### ❌ CodeQL Security Auto-Fix 失敗\n全 ${MAX_FIX_ROUNDS} ラウンドの検証に失敗したためロールバックしました。\n\n\`\`\`\n${previousFailure.slice(-2000)}\n\`\`\``);
  setGitHubOutput("fixed", "false");
  process.exitCode = 1;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([a-zA-Z]:)/, "$1"));

if (isDirectRun) {
  main().catch((err) => {
    console.error("[security-autofix] Fatal error:", err);
    setGitHubOutput("fixed", "false");
    process.exitCode = 1;
  });
}
