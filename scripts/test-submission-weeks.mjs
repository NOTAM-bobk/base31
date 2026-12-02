import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const source = fs.readFileSync("lib/submission-weeks.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const module = { exports: {} };
new Function("module", "exports", compiled)(module, module.exports);
const { buildSubmissionWeeks, filterSubmissionsByWeek } = module.exports;

const anchor = Date.UTC(2026, 11, 2, 12);
const submissions = [
  { name: "This week", url: "https://current.example", tags: [], createdAt: Date.UTC(2026, 11, 2) },
  { name: "Previous week", url: "https://previous.example", tags: [], createdAt: Date.UTC(2026, 10, 25, 23, 59, 59, 999) },
  { name: "Older week", url: "https://older.example", tags: [], createdAt: Date.UTC(2026, 10, 18) },
];
const weeks = buildSubmissionWeeks(submissions, anchor);
assert.equal(weeks[0].id, "current");
assert.equal(weeks[0].count, 1);
assert.equal(weeks[1].count, 1);
assert.equal(weeks[2].count, 1);
assert.deepEqual(filterSubmissionsByWeek(submissions, weeks[1].id, weeks).map((entry) => entry.name), ["Previous week"]);
assert.equal(filterSubmissionsByWeek(submissions, "all", weeks).length, 3);
assert.ok(weeks[0].endMs - weeks[0].startMs + 1 === 7 * 24 * 60 * 60 * 1000);
console.log("Submission-week tests passed: 7-day buckets, boundaries, historical filtering and all-weeks view.");
