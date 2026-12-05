import test from "node:test";
import assert from "node:assert/strict";
import {
  newProject,
  addProject,
  portfolioErrors,
  questions,
  DEFAULT_STAFF,
  score,
  surveyErrors,
  csvCell,
  shouldRestoreDraft,
} from "../lib/last-day/model.ts";
test("project cards have independent arrays, stable IDs, no fixed count, and immutable additions", () => {
  const first = { projects: [newProject("one")], changed: "", next: "" };
  let next = first;
  for (let i = 0; i < 200; i++) next = addProject(next, String(i));
  assert.equal(first.projects.length, 1);
  assert.equal(next.projects.length, 201);
  assert.equal(new Set(next.projects.map((p) => p.id)).size, 201);
  next.projects[1].contacts.push({ id: "a" });
  assert.equal(next.projects[0].contacts.length, 0);
  assert.equal(portfolioErrors(first)[0], "Give project 1 a title.");
  first.projects[0].title = "A project";
  assert.deepEqual(portfolioErrors(first), []);
  assert.equal(portfolioErrors({ ...first, projects: [] }).length, 1);
});
test("offline recovery only auto-restores dirty drafts based on the same server revision", () => {
  assert.equal(shouldRestoreDraft({ revision: 2, dirty: true }, 2), true);
  assert.equal(shouldRestoreDraft({ revision: 1, dirty: true }, 2), false);
  assert.equal(shouldRestoreDraft({ revision: 2, dirty: false }, 2), false);
});
test("survey scoring excludes skips, retains NPS zero, and uses matched growth pairs", () => {
  const s = score([
    { recommend: 0, before_0: 1, now_0: 4 },
    { recommend: 10, before_0: 2, now_0: 4 },
    { recommend: 9, now_0: 5 },
    { recommend: "na", before_0: 4 },
  ]);
  assert.equal(s.npsCount, 3);
  assert.ok(Math.abs(s.nps - 100 / 3) < 0.00001);
  assert.equal(s.changes[0].count, 2);
  assert.equal(s.changes[0].change, 2.5);
  const n = s.ratings.find((q) => q.id === "recommend");
  assert.equal(n.count, 3);
  assert.equal(n.distribution[0].count, 1);
  assert.equal(score([]).nps, null);
  assert.equal(score([]).changes[0].change, null);
});
test("validation accepts optional skips and rejects out-of-range and malformed ratings", () => {
  assert.deepEqual(surveyErrors({}, DEFAULT_STAFF), []);
  assert.deepEqual(
    surveyErrors({ recommend: 0, pace: "na" }, DEFAULT_STAFF),
    [],
  );
  for (const recommend of [-1, 11, 2.5, "9"])
    assert.equal(surveyErrors({ recommend }, DEFAULT_STAFF).length, 1);
  assert.equal(new Set(questions().map((q) => q.id)).size, questions().length);
  assert.equal(
    questions([{ id: "lead", label: "Coach Example" }]).find(
      (q) => q.id === "staff_lead_Respect",
    ).label,
    "Coach Example: respect",
  );
});
test("CSV neutralizes formulas and escapes quotes and line breaks", () => {
  assert.equal(csvCell("=SUM(A1)"), `"'=SUM(A1)"`);
  assert.equal(csvCell('a,"b"\nc'), '"a,""b""\nc"');
});
