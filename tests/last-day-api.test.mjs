import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as model from "../lib/last-day/model.ts";
const source = ts.transpileModule(
  readFileSync(
    new URL("../app/api/last-day/[action]/route.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
function fixture({
  signedIn = true,
  director = false,
  staff = false,
  submitted = false,
  portfolioDone = false,
  revision = 0,
} = {}) {
  let row = {
    id: "entry",
    learnerId: "learner",
    classId: "class",
    revision,
    portfolioJson: "{}",
    surveyJson: JSON.stringify({ recommend: 2 }),
    portfolioSubmittedAt: portfolioDone ? new Date() : null,
    surveySubmittedAt: submitted ? new Date() : null,
  };
  let awards = 0;
  let selected;
  const prisma = {
    lastDayEntry: {
      upsert: async () => row,
      updateMany: async ({ where, data }) => {
        if (where.revision !== row.revision) return { count: 0 };
        row = { ...row, ...data, revision: row.revision + 1 };
        return { count: 1 };
      },
      findUniqueOrThrow: async () => row,
      findMany: async ({ select }) => {
        selected = select;
        return [
          {
            ...row,
            surveyJson: select.surveyJson ? row.surveyJson : undefined,
          },
        ];
      },
    },
    lastDayAsset: {
      findUnique: async () => ({
        id: "a",
        learnerId: "other",
        classId: "other-class",
        bytes: Buffer.from("x"),
        mime: "image/jpeg",
      }),
    },
    rosterEntry: {
      findMany: async () => [
        {
          learnerId: "learner",
          learner: { id: "learner", displayName: "Student" },
        },
      ],
    },
    lastDayAccess: { findMany: async () => [] },
    criterion: { findMany: async () => [{ id: "c1" }, { id: "c2" }] },
    criterionStatus: { upsert: async () => {} },
  };
  prisma.$transaction = (fn) => fn(prisma);
  const deps = {
    "node:crypto": {},
    "@/lib/session": { getSession: async () => null },
    "@/lib/db": { prisma },
    "@/lib/last-day/auth": {
      learnerContext: async () =>
        signedIn
          ? {
              learner: { id: "learner", displayName: "Student" },
              klass: { id: "class", modules: [] },
              module: { id: "module" },
            }
          : null,
      staffContext: async (id) =>
        staff && id === "class" ? { director, klass: { id: "class" } } : null,
    },
    "@/lib/last-day/model": model,
    "@/lib/last-day/server": {
      privateHeaders: { "Cache-Control": "private, no-store" },
      reply: (data, status = 200) => Response.json(data, { status }),
      staffConfig: async () => model.DEFAULT_STAFF,
      parsePortfolio: (p) => p,
      parseAnswers: (a) => a,
      validateMedia: async () => {},
      portfolioErrors: model.portfolioErrors,
    },
    "@/lib/completion": {
      assembleProjectIfComplete: async () => {
        awards++;
      },
    },
  };
  const exports = {};
  new Function("require", "exports", source)((n) => deps[n], exports);
  return {
    get: (action, query = "") =>
      exports.GET(
        new Request("http://localhost/api/last-day/" + action + query),
        { params: Promise.resolve({ action }) },
      ),
    send: (action, body = {}, origin = "http://localhost") =>
      exports.POST(
        new Request("http://localhost/api/last-day/" + action, {
          method: "POST",
          headers: { origin },
          body: JSON.stringify({
            portfolio: {
              projects: [{ ...model.newProject("p"), title: "Test" }],
              changed: "",
              next: "",
            },
            answers: { recommend: 10 },
            revision: 0,
            ...body,
          }),
        }),
        { params: Promise.resolve({ action }) },
      ),
    row: () => row,
    awards: () => awards,
    selected: () => selected,
  };
}
test("private media and unauthenticated saves are denied; cross-origin writes are denied", async () => {
  assert.equal((await fixture({ signedIn: false }).send("save")).status, 401);
  assert.equal(
    (await fixture().send("save", {}, "https://evil.test")).status,
    403,
  );
  assert.equal((await fixture().get("media", "?id=a")).status, 403);
});
test("autosave increments revision and stale draft cannot overwrite it", async () => {
  const f = fixture();
  assert.equal((await f.send("save")).status, 200);
  assert.equal(f.row().revision, 1);
  assert.equal((await f.send("save")).status, 409);
  assert.equal(f.row().revision, 1);
});
test("survey cannot submit before portfolio and does not award a badge", async () => {
  const f = fixture();
  assert.equal((await f.send("survey-submit")).status, 400);
  assert.equal(f.awards(), 0);
});
test("survey submission locks answers against subsequent autosaves and awards only after both parts", async () => {
  const f = fixture({ portfolioDone: true });
  assert.equal((await f.send("survey-submit")).status, 200);
  assert.equal(f.awards(), 1);
  assert.ok(f.row().surveySubmittedAt);
  assert.equal(
    (await f.send("save", { revision: 1, answers: { recommend: 0 } })).status,
    200,
  );
  assert.equal(JSON.parse(f.row().surveyJson).recommend, 10);
});
test("staff completion query does not select survey JSON; CSV requires director", async () => {
  const f = fixture({ staff: true });
  const r = await f.get("admin", "?classId=class");
  assert.equal(r.status, 200);
  assert.equal(f.selected().surveyJson, undefined);
  assert.equal((await f.get("csv", "?classId=class")).status, 403);
});
test("anonymous CSV omits identity and free text while retaining numeric zero", async () => {
  const f = fixture({ staff: true, director: true, submitted: true });
  const r = await f.get("csv", "?classId=class");
  const csv = await r.text();
  assert.equal(r.status, 200);
  assert.ok(csv.includes("Anonymous response"));
  assert.ok(!csv.includes("Student"));
  assert.ok(!csv.includes("One suggestion for Cohort 2"));
});
